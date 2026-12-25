"""Preserve MaiBot's reply target even when visible quotes are disabled."""
import re

from maibot_sdk import HookHandler, MaiBotPlugin


class QQReplyAnchor(MaiBotPlugin):
    async def on_load(self):
        pass

    async def on_unload(self):
        pass

    async def on_config_update(self, scope, config_data, version):
        pass

    @HookHandler("send_service.before_send", name="qq_reply_anchor")
    async def anchor(self, message, **kwargs):
        target = message.get("reply_to") or kwargs.get("reply_message_id") or ""
        info = message.get("message_info") or {}
        if (message.get("platform") != "qq" or not info.get("group_info")
                or not re.fullmatch(r"[0-9a-f]{16}", target)):
            return {"action": "continue"}
        extra = dict(info.get("additional_config") or {}, reply_anchor=target)
        updated = dict(message, message_info=dict(info, additional_config=extra))
        return {"action": "continue", "modified_kwargs": dict(kwargs, message=updated)}


def create_plugin():
    return QQReplyAnchor()
