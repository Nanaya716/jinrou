# 05qbot 在 Mac 上的麦麦设置

适用 [MaiBot 1.5.0](https://pypi.org/project/maibot/1.5.0/)。保留服务器的 QQ 官方连接、固定指令与群白名单，麦麦只接收桥转来的群聊。先关闭旧 Windows 启动器，使用全新麦麦工作区。不要导入旧 SQLite、聊天反馈或群友资料。

## 1. 打开本机控制台

按部署说明准备依赖，在包目录运行 `./05qbot.command mai`，保留该终端。打开 <http://127.0.0.1:8001/>，用终端临时密码登录并设置固定密码。不要分享含登录令牌的链接。

在「麦麦设置 → 公共设置」确认只监听 `127.0.0.1`，可保留 `::1`，端口为 `8001`。1.5.0 的 `HTTP_HOST` 或 `WEBUI_HOST` 环境变量可能追加监听地址。改完重启宿主，执行 `lsof -nP -iTCP:8001 -sTCP:LISTEN`，不应出现 `*:8001` 或局域网地址。

## 2. 设置桥接

选中目标 Bot。通过 [宿主的实例列表](https://docs.maibot.chat/manual/multi-bot-host) 获取完整的 32 位十六进制 Bot ID，也可以在麦麦工作区运行 `maibot host list --directory .`。如果界面里找不到某个字段，进入该 Bot 的配置文件 `config/bot_config.toml`，在已有的对应节中修改，避免重复创建节名。

| 设置 | 值 |
| --- | --- |
| 机器人身份 | `bot.nickname` 填 `05qbot`，`bot.platform` 填 `qq`，`bot.qq_account` 填字符串 `95050001` |
| 经典消息服务 | `maim_message.enabled = true`，`maim_message.enable_api_server = false` |
| 旧版认证令牌 | 用 `openssl rand -hex 32` 生成一个独立随机值，添加为 `maim_message.auth_token` 字符串列表中的一项 |
| 适配器策略 | 在聊天页确认允许平台 `qq` 的目标群，账号与桥的 `platform_io_account_id`、@ 目标统一用 `95050001` |
| QQ 插件 | 在插件管理里停用 QQ 官方机器人和 OneBot 适配器。不要在麦麦里再次填写 QQ AppSecret |

第二个终端进入部署包目录运行 `./05qbot.command setup`。按提示填写 Bot ID、上一步新生成的旧版认证令牌原文、原游戏服务使用的 `QQBOT_AI_TOKEN`。接下来填写目标群 group_openid 和可选的参考成员 member_openid。不要把 OpenAI 密钥填在这三个位置。桥连接 [经典 WebSocket](https://docs.maibot.chat/develop/adapters/protocol) 的 `ws://127.0.0.1:8001/maim/<bot_id>/ws`，认证令牌不带 Bearer 前缀。

## 3. 配置 GPT

在 [模型管理](https://docs.maibot.chat/manual/configuration/model-config) 新建提供商，客户端选 `openai`，Base URL 填 `https://api.openai.com/v1`，密钥只在 Mac 本机填写。初次测试可把 `max_retry` 设为 1，避免失败重试挤占回复时间。

1. 添加文本模型，模型名称和标识符均填 `gpt-6-luna`，类型为 `llm`，关闭「发送 temperature 参数」。
2. 在模型的额外参数 `extra_params` 填入 `{"body":{"reasoning_effort":"none"}}`。若 UI 单独提供 Body 编辑框，仅在该框填 `{"reasoning_effort":"none"}`。[Luna 的 Chat Completions 工具调用](https://developers.openai.com/api/docs/models/gpt-6-luna)要求使用此值。提供商的「推理内容解析模式」只影响响应解析，不能代替请求参数。
3. 在「功能分配」中将 `planner`、`replyer`、`utils`、`fast_model`、`learner`、`memory` 分配到该模型。先测试一轮带工具调用的真实对话，只有模型列表加载成功还不够。真实推理和嵌入都会消耗额度。

## 4. 调整人设、消息和记忆

将本包 `persona.md` 的内容按用途填入 [人格设置](https://docs.maibot.chat/manual/configuration/bot-config) 的性格 `personality`、行为 `behavior_style`、语言风格 `reply_style`，保存并选用。仅将 Markdown 放在目录里不会自动导入。

- 关闭「启用回复分割」即 `response_splitter.enable = false`。建议 `chat.group_quote_frequency = "never"`、`chat.enable_reply_at = false`，每次尽量只发一条。
- 测试时将 `chat.inevitable_at_reply = true`，`chat.talk_value = 0.5`。后者调的是查看机会，并非回复比例。保留群内正常接话，清空新实例的定时发言任务，不启用主动问候、定时群发、桌宠探索和跨会话 Focus。不要依赖提示词阻断后台消息，联调时验证桥对无请求输出的处理。
- 可启用 `chat.use_token_limit = true`，设 `chat.max_context_tokens = 16000`。这是触发历史裁切的阈值，单次调用仍可能超出。
- 初次联调保持 `a_memorix.plugin.enabled = false`。确认没有内部信息外泄、完成群内告知与征得同意后，再按需启用[长期记忆](https://docs.maibot.chat/manual/configuration/amemorix-config)。先新增 `text-embedding-3-small`，类型设为 `embedding`，分配给同名嵌入任务。在 `a_memorix.embedding` 设置 `model_name = "auto"`、`dimension = 1536`、`dimension_request_mode = "explicit"`，对应[默认输出维度](https://developers.openai.com/api/docs/guides/embeddings)。确认检索成功后再积累长期数据，后续更换模型或维度可能需要重建向量。

## 5. 上线前检查

保存配置并重启麦麦，在第二个终端运行 `./05qbot.command preview`。仅使用虚构群友和测试消息，检查普通闲聊、直接 @、沉默及拒绝公开内部记录的场景。出现内部摘要、成员代号、调试内容或多次回复时先停止排查。WebSocket 关闭码 1008 优先核对令牌和完整 Bot ID，1013 优先核对 Bot 运行状态和经典服务开关。

预览通过后退出预览，再按部署说明运行 `./05qbot.command live`，使用 Mac 上已验证的 SSH 别名 `jinrou`。确保服务器端口 8791 没有被其他客户端占用。不要让 Mac 和 Windows 同时接管。
