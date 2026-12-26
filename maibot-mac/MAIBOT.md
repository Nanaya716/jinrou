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

1. 常规任务沿用 openai 客户端，名称和模型标识符为 `gpt-6-luna`，额外参数为 `{"body":{"reasoning_effort":"none"}}`。用于 memory、learner、utils、fast_model 和 vlm。
2. 用相同服务地址和本机凭据另建 openai_responses 提供商。模型名称为 `gpt-6-luna-low`，模型标识符仍为 `gpt-6-luna`，额外参数为 `{"body":{"reasoning":{"effort":"low"}}}`。仅分配给 planner 与 replyer。两份配置均开启视觉能力，关闭发送 temperature，使用相同单价。
3. [Luna 在 Chat Completions 下调用工具需要 none](https://developers.openai.com/api/docs/models/gpt-6-luna)。先测试 Responses 的看图和工具调用，再应用分配。若要回退，在模型管理中将 planner 和 replyer 切回 `gpt-6-luna`。

## 4. 行为和数据

在麦麦设置中管理机器人昵称、别名、群聊查看频率、提及回复、人设和表达学习。使用通讯录核对群友显示名。沿用现有工作区，切勿覆盖已使用的记忆库。需要模型分配和人设示例时参见[配置模板](CONFIG.md)。
