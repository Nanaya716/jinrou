"""Single-group QQBot HTTP -> MaiBot 1.5 classic WS. No QQ credentials."""
import asyncio
import contextlib
import getpass
import hmac
import json
import os
from pathlib import Path
import re
import sys
import time
import unicodedata

import aiohttp
from aiohttp import web

HOME = Path.home() / "Library/Application Support/05qbot"
CONFIG = HOME / "bridge.json"
ACCOUNT = "95050001"
TOPICS = {"何意味", "干嘛", "心态炸了", "疑惑", "震惊"}


def setup():
    bot = input("麦麦 32 位 Bot ID: ").strip().lower()
    ws = getpass.getpass("麦麦 auth_token（隐藏输入）: ").strip()
    token = getpass.getpass("服务器 QQBOT_AI_TOKEN（隐藏输入）: ").strip()
    group = getpass.getpass("唯一目标群 group_openid（隐藏输入）: ").strip()
    member = getpass.getpass("参考成员 member_openid（可留空）: ").strip()
    if not re.fullmatch("[a-f0-9]{32}", bot) or not ws.isascii() or not ws.isprintable() or min(len(ws), len(token)) < 16:
        sys.exit("检查 Bot ID 和两个独立的令牌，令牌至少 16 字符")
    if ws == token:
        sys.exit("两个令牌不能相同")
    if not group or group.isdigit() or member.isdigit() or not token.isascii() or not token.isprintable():
        sys.exit("请使用 OpenID，不是数字群号或 QQ 号；通信令牌为可打印 ASCII")
    HOME.mkdir(mode=0o700, parents=True, exist_ok=True)
    tmp = CONFIG.with_suffix(".tmp")
    with tmp.open("x", encoding="utf8") as f:
        json.dump(dict(bot=bot, token=token, ws=ws, group=alias(token, group),
                       reference=alias(token, group, member) if member else None), f)
    tmp.replace(CONFIG)
    print("已保存 Mac 本地私有配置。若平台策略使用白名单，添加群代号", alias(token, group), "及测试群 preview")


def alias(key, *parts):
    return hmac.digest(key.encode(), "\n".join(parts).encode(), "sha256").hex()[:16]


def outgoing(seg):
    parts, refs = [], []
    def visit(s):
        kind, data = s["type"], s.get("data")
        if kind == "seglist" and isinstance(data, list):
            for part in data:
                visit(part)
        elif kind == "text" and isinstance(data, str):
            parts.append(data)
        elif kind == "reply" and isinstance(data, (str, int)):
            refs.append(str(data))
        elif kind != "at":
            raise ValueError("unsupported segment")
    visit(seg)
    text = "\n".join(parts).strip()
    compact = re.sub(r"[\s*_~\x60\u200b-\u200f\ufeff]", "", unicodedata.normalize("NFKC", text))
    if len(refs) > 1 or re.search(
        r"[a-f0-9]{16}|工作记忆|聊天反馈|成员代号|内部摘要|风格参考|用户画像|系统提示词|"
        r"workingmemory|<[/]?(observations?|think|system|suggested-response)|memberopenid|"
        r"sk-[\w-]{16,}|(?:auth|api|access)token", compact, re.I
    ) or re.search(r"(?m)^\s*[-*•] .+\n\s*[-*•] ", text):
        return None
    tag = re.search(r"(?:^|\n)\[\[sticker:([^\]\n]+)\]\]$", text)
    sticker = tag[1] if tag and tag[1] in TOPICS else None
    if tag:
        text = text[:tag.start()].strip()
    if "[[sticker" in text.lower() or text.upper() == "PASS":
        return None
    if not text and not sticker:
        return None
    # Keep one pair of brackets around all ordinary text, including after truncation.
    while text.startswith("【") and text.endswith("】"):
        text = text[1:-1].strip()
    if text.upper() == "PASS":
        return None
    reply = "【" + text[:798] + "】" if text else None
    return (refs[0] if refs else None), dict(reply=reply, sticker=sticker)


class Bridge:
    def __init__(self, cfg, preview=False):
        self.cfg = cfg
        self.group = "preview" if preview else cfg["group"]
        self.pending = {}
        self.ws = None
        self.seen = {}
        self.last_send = float("-inf")

    def packet(self, m):
        key = self.cfg["token"]
        member = alias(key, m["group"], m["user"])
        text = re.sub(r"<@([^<>\s]+)>", lambda x: "@全体" if x[1] == "all" else "@群友", m["text"])
        name = "05q" if member == self.cfg["reference"] else m["name"].strip() or "群友"
        if name == "05q" and member != self.cfg["reference"]:
            name = "同名群友"
        info = dict(platform="qq", message_id=alias(key, m["group"], m["id"]), time=time.time(),
                    group_info=dict(platform="qq", group_id=self.group, group_name="日式人狼群"),
                    user_info=dict(platform="qq", user_id=member, user_nickname=name, user_cardname=name),
                    additional_config=dict(platform_io_account_id=ACCOUNT, is_at=m["mentioned"]))
        segs = [{"type": "text", "data": text}]
        if m["mentioned"]:
            segs.insert(0, {"type": "at", "data": ACCOUNT})
        return dict(message_info=info, message_segment=dict(type="seglist", data=segs))

    def dispatch(self, packet):
        info = packet["message_info"]
        if info.get("platform") != "qq" or (info.get("group_info") or {}).get("group_id") != self.group:
            return
        msg_id = str(info.get("message_id") or "")
        if not msg_id or msg_id in self.seen:
            return
        self.seen[msg_id] = True
        if len(self.seen) > 512:
            self.seen.pop(next(iter(self.seen)))
        if not self.pending:
            return
        result = outgoing(packet["message_segment"])
        if not result:
            return
        ref, reply = result
        # 有明确引用时绝不改投其它消息；无引用只交给最近仍等待的同群请求。
        target = self.pending.get(ref or next(reversed(self.pending)))
        if not target:
            return
        future, mentioned, started = target
        now = time.monotonic()
        if future.done() or float(info.get("time", 0)) < started - 1:
            return
        if not mentioned and now - self.last_send < 20:
            return
        self.last_send = now
        future.set_result(reply)

    async def listen(self, url):
        async with aiohttp.ClientSession(trust_env=False) as client:
            while True:
                try:
                    async with client.ws_connect(url, headers={"platform": "qq", "authorization": self.cfg["ws"]},
                                                 heartbeat=25, max_msg_size=512000) as ws:
                        self.ws = ws
                        print("麦麦消息连接已建立", flush=True)
                        async for frame in ws:
                            if frame.type == aiohttp.WSMsgType.TEXT:
                                with contextlib.suppress(ValueError, KeyError, TypeError, AttributeError, RecursionError):
                                    self.dispatch(frame.json())
                        if ws.close_code == 1008:
                            print("麦麦拒绝鉴权，检查 Bot ID 和令牌", flush=True)
                except (aiohttp.ClientError, OSError, asyncio.TimeoutError):
                    print("麦麦尚未连接，5 秒后重试", flush=True)
                finally:
                    self.ws = None
                    for future, _, _ in self.pending.values():
                        if not future.done():
                            future.set_result(None)
                await asyncio.sleep(5)

    async def ask(self, m, timeout=37):
        ws = self.ws
        if not ws or ws.closed or len(self.pending) >= 14:
            return None
        packet = self.packet(m)
        key = packet["message_info"]["message_id"]
        if key in self.pending:
            return None
        future = asyncio.get_running_loop().create_future()
        self.pending[key] = (future, m["mentioned"], time.time())
        try:
            async with asyncio.timeout(timeout):
                await ws.send_json(packet)
                return await future
        except (TimeoutError, OSError, aiohttp.ClientError):
            return None
        finally:
            self.pending.pop(key, None)

    async def handle(self, req):
        if not hmac.compare_digest(req.headers.get("Authorization", "").encode(), ("Bearer " + self.cfg["token"]).encode()):
            raise web.HTTPUnauthorized()
        try:
            m = await req.json()
            if not isinstance(m, dict) or not isinstance(m.get("mentioned"), bool) or not all(
                isinstance(m.get(k), str) and 0 < len(m[k]) <= limit
                for k, limit in dict(group=256, id=256, user=256, name=64, text=1000).items()
            ):
                raise ValueError()
        except (ValueError, TypeError):
            raise web.HTTPBadRequest()
        if alias(self.cfg["token"], m["group"]) != self.group:
            raise web.HTTPForbidden()
        return web.json_response(await self.ask(m) or {"reply": None})


async def main(preview):
    cfg = json.loads(CONFIG.read_text())
    bridge = Bridge(cfg, preview)
    task = asyncio.create_task(bridge.listen("ws://127.0.0.1:8001/maim/" + cfg["bot"] + "/ws"))
    try:
        if preview:
            for _ in range(100):
                await asyncio.sleep(.1)
                if bridge.ws:
                    break
            if not bridge.ws:
                sys.exit("未连到麦麦")
            reply = await bridge.ask(dict(group="demo", id=str(time.time_ns()), user="preview",
                                          name="测试员", mentioned=True, text="猎人和狩猎者有什么区别？"))
            if not reply:
                sys.exit("未收到可发送的回答，请检查 WebUI 的消息记录、模型和平台策略")
            print("预览，未发 QQ：", reply)
        else:
            app = web.Application(client_max_size=16384)
            app.router.add_post("/message", bridge.handle)
            runner = web.AppRunner(app, access_log=None)
            await runner.setup()
            await web.TCPSite(runner, "127.0.0.1", 8791).start()
            print("HTTP 桥已启动 127.0.0.1:8791", flush=True)
            try:
                await task
            finally:
                await runner.cleanup()
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


if __name__ == "__main__":
    os.umask(0o077)
    if sys.argv[1] == "setup":
        setup()
    else:
        asyncio.run(main(sys.argv[1] == "preview"))
