# jinrou 直连 MaiBot

QQ 官方网关由 jinrou 独占。服务器先处理固定游戏指令和事件去重，再把白名单群的闲聊通过 SSH 反向隧道送到 Mac 的 MaiBot 1.5.0。Mac 只运行麦麦和 SSH，无需 Python 兼容桥或 8791 端口。

## Mac

1. 运行 `./05qbot.command install` 和 `./05qbot.command mai`。已有安装沿用工作区。按[麦麦设置](MAIBOT.md)配置模型和消息服务，按[配置说明](CONFIG.md)选择性应用模板。
2. 在 Mac 的 `~/Library/Application Support/05qbot/ssh-target` 中写一行已经核验主机密钥的 SSH 目标。使用受限账号，允许反向 Unix 套接字转发并有权访问下述私有目录。
3. 在服务器完成配置后执行 `./05qbot.command tunnel`。隧道将远端私有套接字转到本机 127.0.0.1:8001。这个端口也服务 WebUI，只有受信任的服务器账号才能访问套接字，禁止开放到公网。保持 WebUI 认证开启。SSH 退出后由进程管理器重启，勿同时开多个隧道。

## jinrou 服务器

使用 Node 22 和项目已安装的 ws。设置 `qqbot.ai.enable`、`qqbot.ai.groups` 与 `QQBOT_AI_TOKEN`。迁移时保留原 token，它用来生成群和成员代号。更换会导致麦麦无法关联原有聊天流和记忆。

在仓库外创建 `/srv/jinrou/shared/maim`（权限 0700），其中 `config.json`（权限 0600）由服务账号读取。文件结构如下，示例值需替换。

```json
{
  "bot": "<麦麦实例 ID>",
  "ws": "<麦麦经典消息认证令牌>",
  "socket": "/srv/jinrou/shared/maim/gateway.sock",
  "media": {"emojiEdge": 256, "emojiQuality": 86, "emojiBytes": 300000, "downloadTimeoutMs": 5000},
  "account": "<麦麦平台账号>",
  "group": "<群代号>",
  "groupName": "<群显示名>"
}
```

群代号沿用旧配置的 group。新部署按 server/qqbot/bridge.js 的 alias 生成群代号，输入为群 OpenID。成员昵称按 QQ 事件转发，匿名成员代号只用于关联同一账号。人物资料、称呼和学习偏好由麦麦维护。服务器不需要模型密钥、WebUI 密码或记忆库。

## 验证和边界

- 用 `node tests/qqbot.js` 验证固定指令和图片路由。用 `node --test tests/qqbot-bridge.js tests/qqbot-media.js` 验证本地模拟网关、图片和发信接口。测试不向 QQ 发消息。
- 不按文字长度或附件张数丢弃消息，每张最多下载 16 MiB，超过 5 MiB 或接近消息帧容量时等比缩到最长边 1600 像素以内再转发。只取支持的 QQ 域名和图片格式，不访问正文链接。下载失败时保留文字，纯图失败则跳过。识图会把图片交给麦麦配置的模型，保存策略由麦麦管理。
- 首条消息建立长连接，断线后下条消息再连。按 QQ 被动回复的 60 分钟有效期保留原消息关联，文字、普通图片和表情共用递增序号，次数由 QQ 判断。有引用时精确匹配，不改投其他消息。没有引用时关联同群最新消息。进程重启会清空内存中的关联。回复频率由麦麦控制。

## 原生表情包

从麦麦 WebUI 的表情管理页上传并注册素材，设置情绪与内容标签。图库只保存在麦麦本机。将本目录下的 `qq_reply_anchor` 复制到麦麦工作区的 `plugins/`，用于在不显示引用时关联同一轮的正文和表情。QQ 网关标记为表情的附件进入麦麦的表情收集流程，普通图片保留为图片。

在 jinrou 仓库根目录通过 npm ci 安装锁定依赖（含 sharp 的平台可选包）。日常优先使用原生 emoji 数据，按原比例缩小至长边不超过 256 像素，不放大、不补边、不裁切，动图取首帧。表情每张最多 300,000 字节。普通图片走独立的 image 消息，直传上限内的 PNG/JPEG 保留原始大小，过大或其他支持格式先转换再传。表情发送时机由麦麦决定，转发层不限制表情间隔或每轮张数。配图缺失或超限不影响同轮正文。


## QQ 接口回执

Mac 的 maim-message 0.6.8 默认在写入 WebSocket 后就报告成功。在该虚拟环境的 site-packages 目录运行 `patch -p1 < /绝对路径/maibot-mac/qq-receipts.patch`，重启麦麦实例。升级后先核对版本及补丁是否已应用。仅 QQ 连接显式协商 receipts=1 时等待回执。全部消息段得到 QQ 接口确认后才返回成功，拒绝、断线或 60 秒未确认均不报告成功。未确认不等于未送达，不自动重发。部分成功时已送达的消息无法回滚。

文字格式由麦麦的人设和表达风格决定。media 下的参数依次是表情长边、JPEG 质量、表情字节上限、图片下载超时毫秒数，修改服务器私有配置后重启 jinrou 生效。普通图片与表情仍受 QQ 直传体积及解码安全保护。
