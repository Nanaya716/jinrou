# QQ 群机器人

机器人沿用现有官方 QQ API 接入、AppID/AppSecret 和 `groupOpenIDs`，支持房间列表与开局通知。

## 可选的 AI 群聊

参见 [麦麦本地部署说明](../maibot-mac/README.md)。默认关闭。在 `qqbot.ai.groups` 授权的群，非业务聊天会经私有 SSH 隧道交给麦麦判断是否回复。AI 群内单独 @ 或 @ 房间列表仍返回房间列表。纯图片、带说明的图片和 @ 附图交给麦麦识别。

## QQ 群收发能力

按 2026-12-25 的官方文档核对。群主可以在手机 QQ 的群成员列表中点击机器人，分别设置**接收消息范围**和**允许主动发言**。两项独立，接收全群消息不代表可以定时推送。见[官方接入指南](https://bot.q.qq.com/wiki/)。

| 场景 | QQ 平台能力 | 本项目当前行为 |
| --- | --- | --- |
| 群成员 @ 机器人 | [群 @ 事件](https://bot.q.qq.com/wiki/develop/api-v2/autogen/event/group_at_message_create.html)的正文已去掉 @ 前缀 | 处理 `GROUP_AT_MESSAGE_CREATE`，回复原群。未启用 AI 时使绊子以外的 @ 默认返回房间列表 |
| 群成员没有 @ | 群主开启「接收所有消息」后，[全量事件](https://bot.q.qq.com/wiki/develop/api-v2/autogen/event/group_message_create.html)提供每条新消息的 ID，可用于被动回复 | 仅在 `qqbot.listenGroups` 列出的群处理免 @ 指令，默认关闭 |
| 定时或业务触发推送 | 需允许主动发言，受主动额度限制 | 每日推送与开局播报共用 `groupOpenIDs`。该配置只决定主动发送目标，不限制哪个群可以 @ 机器人 |

免 @ 业务指令仅匹配使绊子指令和 `/房间列表`。监听规则集中在 `server/qqbot/listeners.coffee`，按顺序匹配。同群同消息 ID 在进程内去重 60 分钟，最多保留 5000 条。按[运营规范](https://bot.q.qq.com/wiki/business/)避免刷屏，采集用户数据前需要告知用途、范围并获同意。

### 消息限制

- **被动回复**使用事件的 `d.id` 作为 `msg_id`。60 分钟内每条群消息最多回复 5 次。若机器人账号的管理员同时是该群群主或管理员，上限为 50 次。用同一群消息私聊回复发言人需要好友关系，并共享次数。相同 `msg_id + msg_seq` 重发会失败，多次回复时递增序号。麦麦的多段文字、表情和图片按原消息分别递增序号。本地防重记录与平台有效期独立。
- **主动推送**每群每分钟最多 20 条，每群每天最多 1000 条。机器人跨群合计每分钟最多 60 条（企业或个人认证）或 30 条（未认证）。群消息发送接口的 100 QPS 是另一层限制。项目没有主动限速队列，批量发群或短时间集中推送可能触发限频。
- **排查权限**可通过[机器人群内状态接口](https://bot.q.qq.com/wiki/develop/api-v2/autogen/api/v2_groups_group_openid_bot_state.get.html)查看 `recv_msg_setting` 和 `allow_proactive_msg`。项目目前未调用该接口，也未处理[接收范围变更](https://bot.q.qq.com/wiki/develop/api-v2/autogen/event/group_bot_recv_scope_change.html)和[主动消息开关变更](https://bot.q.qq.com/wiki/develop/api-v2/autogen/event/group_bot_proactive_msg_change.html)事件。
- **发送失败**可对照[群消息接口](https://bot.q.qq.com/wiki/develop/api-v2/autogen/api/v2_groups_group_openid_messages.post.html)检查主动限频（40034100）、主动权限（40034105）、被动回复过期或超次（40034128）、禁言（40054002）及 URL 限制（40054010）。Markdown 消息不同时传顶层 `content`。

### 代码入口

- `server/qqbot/client.coffee` 管理访问令牌、HTTPS 请求、WebSocket 鉴权、心跳、重连和群消息发送。
- `server/qqbot.coffee` 保留原有外部接口，负责指令分发、回复内容、按钮及目标群选择。
- `server/libs/qqbot-daily-casting.coffee` 负责每日调度及发送记录。

## 每日配役

启用 `qqbot.enable` 并配置目标群后，默认每天北京时间 **10:00** 推送一份配置：

- 配置总人数随机选择：**12–18 人合计 70%**、**19–30 人合计 30%**，每个区间内部等概率。不另加替身名额；指令指定人数时直接使用输入值。
- 使用黑暗火锅 **高安全性（high）** 原算法，默认公开职业、非化学、非两阵营、非败北村。
- 真实 `Human` 村人占比在 **10%–40%**：从 `ceil(人数×10%)` 到 `floor(人数×40%)` 的整数人数中均匀随机。例如 12 人配置为 2–4 村人，30 人为 3–12 村人；思念系等显示为村人的职业不计入。
- 占卜职业保底合入高安全性原有的选择步骤，**只占一个名额**：占卜师 **75%**、SP占卜师 **12.5%**、无谋占卜师 **12.5%**。已有三者之一时不再强行补另一名；后续正常随机抽取仍可能产生其他占卜职业，这些权重仅指保底步骤。
- 先固定村人数并预留一个村人阵营的占卜名额，交由高安全性原有步骤选定职业，其余名额按原算法生成，不在事后替换职业。新约束只作用于独立推荐（每日推送及使绊子指令），不改变实际游戏开局规则。
- 所有非村人阵营人数合计必须 **严格小于 `(人数-1)/2`**，狂人也计入；例如 9 人最多 3 人、18 人最多 8 人。按初始职业阵营统计，不预测游戏中转阵营。
- 每份名单先抽第三方限制：**90% 最多一种第三方阵营**（允许没有第三方及同阵营多个职业），**10% 不限制种类**，两种分支都满足上述人数上限。人狼不算第三方；`Others` 中各独立获胜职业分别算一种，同时属于两种第三方的职业占两种。
- 若限制分支首次抽到多种第三方，从已出现的阵营中等概率保留一种作为后续候选限制，再按高安全性重抽，不直接替换成品职业；重试保持原人数、村人数及限制分支。90% 指限制分支的概率，其余 10% 也可能自然只出现一种。
- 展示每个真实职业的名称及人数，不创建房间、不改变对局。
- 一次推送的所有目标群收到同一份名单。

无需新增依赖或配置字段即可启用。若需单独关闭每日推送，在现有本地配置的 `qqbot` 下添加：

```coffee
    dailyCasting: false
```

每日推送和指令回复均使用同一个单行模板，不添加日期标题：

```text
13人 - 使绊子 / 村人: 4 占卜师: 1 灵能者: 1 猎人: 1 共有者: 2 人狼: 2 低语狂人: 1 妖狐: 1
```

目标群复用 `groupOpenIDs`，兼容旧的单群 `groupOpenID`。每日消息使用纯文本，不改变既有开局播报的 Markdown 或按钮。

调度固定 `Asia/Shanghai`，不受服务器时区影响，启动时不补发错过的推送。MongoDB 自动使用新集合 `qqbot_daily_castings`，按北京时间日期和群 OpenID 记录发送状态；其 `_id` 唯一索引防止同一天重复发送，也适用于多实例。无需手动建表或索引。

为避免群消息重复，发送失败或进程在发送途中退出不会自动重试当天该群的推送。可在服务日志及集合中检查 `sending`、`sent`、`failed` 状态。服务必须在 10:00 运行且数据库可用。

## 使绊子指令

群里发送：

- `@机器人 /使绊子`：随机选择 12–30 人，返回高安全性火锅名单。
- `@机器人 /使绊子 9`：强制以指定总人数生成，允许 **6–40** 的整数（实际游戏开局下限及本站房间上限），不受随机推荐的 12–30 人范围和 70%/30% 权重限制。
- 也兼容 `@机器人 使绊子` 和全角斜线 `／使绊子`。

只回复触发指令的群，携带原消息的 `msg_id`，不会群发到其他目标群。对重复推送的指令事件按上述规则去重；未开启 AI 时，其他 @ 消息仍按原逻辑返回房间列表。配役回复使用纯文本，不附带房间列表按钮。

**以上手动 @ 用法只需部署代码，无需额外配置。** 若希望在 QQ 输入框输入 `/` 时出现“使绊子”入口，还需在[机器人管理端](https://q.qq.com/)的指令配置中添加：

- 指令名：`使绊子`
- 指令介绍：`生成高安全性火锅配置`
- 使用场景：QQ群
- 使用权限：所有人（或按群需求设定）

入口配置遵循管理端实际提供的发布流程。后端仍接收 `GROUP_AT_MESSAGE_CREATE`，无需增加 Intent 或新建 Webhook。普通群文本中的 `/使绊子` 若未通过面板或 @ 发给机器人，仅在开启全量接收并配置监听群后才会触发。

当前实现不调用指令面板管理 API，不会覆盖机器人的已有面板配置。

## 验证

```sh
node tests/random-casting.js
node tests/qqbot-daily-casting.js
node tests/qqbot.js
```

测试在本地生成配置并模拟数据库和 QQ 发送，不会连接 QQ 或发送群消息。算法抽取时另以 720 组固定随机序列对照原开局实现，涵盖原有安全等级、普通/手调/简易火锅，结果一致。

## 官方接入文档

群聊收发规则核对日期为 2026-12-25。

- [消息收发概述](https://bot.q.qq.com/wiki/develop/api-v2/server-inter/message/overview.html)：主动消息及群内主动发送开关。
- [发送群聊消息](https://bot.q.qq.com/wiki/develop/api-v2/autogen/api/v2_groups_group_openid_messages.post.html)：主动发送、纯文本、`msg_id` 和 `msg_seq`。
- [群 @ 机器人消息](https://bot.q.qq.com/wiki/develop/api-v2/autogen/event/group_at_message_create.html)：群事件、正文及消息 ID。
- [事件接入](https://bot.q.qq.com/wiki/develop/api-v2/dev-prepare/interface-framework/event-emit.html)：现有 WebSocket 与群消息 Intent。
- [官方变更记录](https://bot.q.qq.com/wiki/develop/api-v2/changelog.html)：指令面板管理 API 等新增能力。

本次功能沿用已可工作的 API 域名和网关接入，未迁移域名或更换事件传输方式。
