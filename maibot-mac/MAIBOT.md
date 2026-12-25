# 05qbot 在 Mac 上的麦麦设置

适用 MaiBot 1.5.0。QQ 网关和指令归 jinrou，麦麦处理聊天、识图、通讯录和记忆。

## 1. 打开本机控制台

按部署说明准备依赖，在包目录运行 `./05qbot.command mai`，保留该终端。打开 <http://127.0.0.1:8001/>，用终端临时密码登录并设置固定密码。不要分享含登录令牌的链接。

在「麦麦设置 → 公共设置」确认只监听 `127.0.0.1`，可保留 `::1`，端口为 `8001`。1.5.0 的 `HTTP_HOST` 或 `WEBUI_HOST` 环境变量可能追加监听地址。改完重启宿主，执行 `lsof -nP -iTCP:8001 -sTCP:LISTEN`，不应出现 `*:8001` 或局域网地址。

## 2. 配置消息服务

在麦麦中选择目标 Bot，用 `./05qbot.command list` 核对实例 ID。

| 设置 | 值 |
| --- | --- |
| 机器人身份 | `bot.nickname` 填 `05qbot`，`bot.platform` 填 `qq`，`bot.qq_account` 填字符串 `95050001` |
| 经典消息服务 | `maim_message.enabled = true`，`maim_message.enable_api_server = false` |
| 经典认证令牌 | 生成独立的随机值，添加至 maim_message.auth_token，服务器使用同一值 |
| 适配器策略 | 允许平台 qq 的目标群，账号与服务器私有配置的 account 一致 |
| QQ 插件 | 保留未登录状态，避免与 jinrou 同时接入同一账号 |

按照 [部署说明](README.md) 配置服务器私有文件。

## 3. 配置 GPT

在 [模型管理](https://docs.maibot.chat/manual/configuration/model-config) 新建提供商，客户端选 `openai`，Base URL 填 `https://api.openai.com/v1`，密钥只在 Mac 本机填写。初次测试可把 `max_retry` 设为 1，避免失败重试挤占回复时间。

1. 添加文本模型，模型名称和标识符均填 `gpt-6-luna`，类型为 `llm`，关闭「发送 temperature 参数」。
2. 在模型的额外参数 `extra_params` 填入 `{"body":{"reasoning_effort":"none"}}`。若 UI 单独提供 Body 编辑框，仅在该框填 `{"reasoning_effort":"none"}`。[Luna 的 Chat Completions 工具调用](https://developers.openai.com/api/docs/models/gpt-6-luna)要求使用此值。提供商的「推理内容解析模式」只影响响应解析，不能代替请求参数。
3. 开启模型视觉能力，分配 planner、replyer、vlm、utils、fast_model、learner 和 memory。使用无隐私测试图片核对回复。


## 4. 行为和数据

在麦麦设置中管理机器人昵称、别名、群聊查看频率、提及回复、人设和表达学习。使用通讯录核对群友显示名。沿用现有工作区，切勿覆盖已使用的记忆库。需要模型分配和人设示例时参见[配置模板](CONFIG.md)。
