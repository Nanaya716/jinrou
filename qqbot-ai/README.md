# QQBot 群聊 AI

独立 Node.js 进程。只在本机监听，游戏进程通过 HTTP 转发已授权群的文本。无需 Docker、Python、MongoDB 或 Redis。建议 Node 22.17，首次安装或更换系统后在本目录运行 `npm ci`。不要从 Windows 复制 node_modules 到 Linux。

## 本地试用

| 命令 | 行为 |
| --- | --- |
| `npm run demo` | 无需密钥。三句预设聊天，模型回答由本地模拟，实际运行 Mastra 和内存 SQLite |
| `npm run knowledge -- "猎人首夜能守吗"` | 不联网，显示这个问题会命中哪些资料。省略问题查看常驻基础知识 |
| `npm test` | 无需密钥，检查桥接、鉴权、限流、模拟代理、压缩、跨群隔离和 SQLite 重开 |
| `npm run chat` | 真实 OpenAI，会计费。终端模拟群友，不连接 QQ，退出后清空本次聊天 |
| `npm start` | 真实服务，连接本机桥接，持久化到独立数据库 |

真实模型调试时将 `.env.example` 复制为 `.env`，在本机填写 `OPENAI_API_KEY`。也可直接设置进程环境变量。已有配置要切换到默认模型，请设置 `QQBOT_AI_MODEL=gpt-6-luna` 并重启 AI 进程。聊天、观察和记忆压缩均使用 `reasoning_effort=none`。改用其他 Chat Completions 模型时不强制传入此参数。修改 `persona.md` 后重启。输入下面几行可以扮演不同群友。调试每行单独思考，跳过线上合批和冷却。

```text
阿晴：我喜欢短局
小林：今晚谁来？
阿晴：@05qbot 你还记得我喜欢什么吗？
/exit
```

可选的 `QQBOT_AI_PROXY` 只接受本机 HTTP 代理地址，填写代理软件实际配置的 HTTP 或混合端口。默认不显式设置代理。所有模型请求包括记忆压缩都用同一个客户端。此配置不会改变游戏或 QQ 的 HTTP 客户端。系统级 TUN 等设置另计。代理测试只核实 CONNECT 目标，不验证外部服务可用性。使用前检查 [OpenAI 支持地区](https://help.openai.com/en/articles/5347006-openai-api-supported-countries-and-territories)。

## 性格、用语与表情包

修改后重启 AI 服务。四个文件可以分别调整。

- [persona.md](persona.md) 设定身份和没有样本时的默认性格。第一句用“你的名字是05qbot。”的格式，模型和终端演示会共用这个名字。
- [expression.md](expression.md) 设定如何参考指定成员的语气、句式及接梗习惯，仅对绑定群生效。
- [behavior.md](behavior.md) 决定什么场合接话。合批和冷却仍由 `inbox.js` 控制。
- [sticker-style.md](sticker-style.md) 设定何时配图、何时单发一张图。

可选的本地文件 `qqbot-ai/style-reference.json` 包含 `group_openid` 和 `member_openid` 两个字符串字段。使用同一 QQ 机器人收到的群消息事件中的群 OpenID 和作者 member_openid，不能填数字群号、QQ 号或昵称。该文件已由 Git 忽略，部署时单独安全同步，勿发到群里。游戏侧仍需单独开启 `ai.enable` 并在 `ai.groups` 里填写群 OpenID。

仅在两个标识都匹配时，才把该成员的后续发言标为风格样本。模型使用群内代号，并在记忆压缩时归纳语言习惯。先取得该成员的同意。不会导入历史 QQ 记录。删除参考文件并重启可停止标记，但不会删除已有记忆。`npm run chat` 使用模拟身份，不会匹配真实绑定。

## 本站知识库

启动时从仓库读取 [职业手册](../manual/ja/jobs)、[职业中文名](../language/ja/roles.yaml) 和 [房间规则](../language/ja/rules.yaml)。部署请保留这些文件与 `qqbot-ai` 的相对位置，并在 AI 目录执行 `npm ci`。不需要读取游戏源码、连接游戏数据库或提供额外 API 密钥。

- [基础知识](knowledge/base.md)随人格一起提供给回复模型。使用本站的中文职业名、常规胜负判定和场外交流限制。
- [玩法和村规](knowledge/play.md)、[房间操作](knowledge/rooms.md)、[特殊模式与配役](knowledge/modes.md)、[站内功能](knowledge/site.md)按需查询。专题格式为 `## 标题|关键词|另一个关键词`，下一行写正文。修改后重启 AI 服务。
- 按本批群聊的发言从新到旧匹配，优先完整长名称。每批最多补充 4 条、合计 1400 个 UTF-16 单元。没有额外检索模型或向量库费用，随请求发出的资料会计入输入。查询按文字匹配，冷门简称或省略职业名的追问可能漏匹配。
- 资料只为当次回答提供参考。群聊和回答仍按原有记忆机制处理。手册可能滞后于游戏版本，复杂交互请以实际房规和 GM 确认为准。固定村规详见 [本站公认禁止行为](../manual/non-action.jade)。

## 接真实 QQ 群

可选的[表情包图库](stickers/README.md)按主题文件夹配置。默认回复文字，非常合适时可追加一张图或单独发图。单图用原消息第 1 次被动回复，图文分别用第 1 和第 2 次。终端调试仅显示选中的主题。

1. 先告知群成员哪些信息会保存、发往模型及用途，取得同意后再加入白名单。需要普通群聊时，由群主开启全量消息。
2. 给 AI 和游戏进程分别设置同一随机 `QQBOT_AI_TOKEN`（建议 32 个随机字节的十六进制字符串）。只有 AI 进程需要 OpenAI 密钥，游戏进程不会自动读取本目录的 .env。
3. 在游戏本地配置的已有 `qqbot` 下加入以下字段，保留原有鉴权配置。重启对应进程时生效。

```coffee
    ai:
      enable: true
      groups: ['目标群的group_openid']
      port: 8791
```

4. 在本目录启动 `npm start`。监听地址固定为 `127.0.0.1`，游戏配置的端口与 `QQBOT_AI_PORT` 一致。先用单个测试群验证。将 `ai.enable` 设为 false 并重启游戏服务可恢复原有分发逻辑。

`listenGroups` 控制免 @ 业务指令，`ai.groups` 控制闲聊，`groupOpenIDs` 控制主动推送。业务指令优先，无权限的普通指令不会转给模型。空 @ 或 @ 房间列表仍返回房间列表。AI 回复使用原群消息 ID。AI 繁忙、离线或超时时闲聊静默，原有业务指令仍可用。

## 记忆与开销

- 收到同群首条普通消息后等待 8 秒，收到 @ 时提前处理。每群最多保留最近 24 条，正文合计不超过 4000 个 UTF-16 单元，超过范围移除最旧消息。数量增多不会提前触发普通聊天判断。模型可以输出 PASS 保持沉默。回复后 45 秒内跳过普通聊天，@ 可跳过冷却。全局一次处理一批，每分钟最多 8 批。超限、繁忙或冷却时不回复，保留有限的近期内容，等有新消息再判断。连续 2 分钟没有新消息会丢弃未处理的缓存。最多同时跟踪 16 个群。单条输入最多 1000 个 Unicode 码点。
- 旁听判断也会产生费用。服务单实例运行，滚动 24 小时默认最多发起 200 次模型 HTTP 请求，包含失败和记忆处理。正式服务将请求时间保存在独立数据目录的 requests.json，重启继续计数。调试命令只在本次进程内计数。请另设提供商侧用量提醒，这不是金额上限。
- 每群独立一个 Mastra thread 和 resource。群和成员的 OpenID 转成群内代号，昵称及聊天正文仍会发给模型。工作记忆按代号整理公开偏好和关系，属于同群共享信息，可能有误。没有独立的人际关系图谱或个人隐私隔离功能。
- [观察式记忆](https://mastra.ai/docs/memory/observational-memory)在约 6000 个消息 token 后提取观察，在约 4000 个观察 token 后进一步合并，阈值不等同于单次请求上限。关闭了向量检索。压缩上下文不会删除历史记录。
- 数据默认在本目录 `data/memory.db`，可用 `QQBOT_AI_DATA` 指向独立的持久化目录。限制文件访问权限，停服后备份整个目录。没有自动清理策略，需跟踪磁盘使用。AI 的 .env 和记忆文件均不应入库或打包进镜像。
- 启动脚本限制 V8 老生代为 160 MiB，进程总内存还包含原生库和 SQLite 缓存。上线时建议单独的 systemd 单元，配置 `Restart=on-failure`、`RestartSec=5` 和环境变量 `QQBOT_AI_RECYCLE_MIB=300`（每 10 秒检查一次，达到阈值后停止接收请求，处理完当前批次后退出，退出码 75）。先用 `MemoryHigh=320M`、`MemoryMax=400M` 试运行并观察整机 MemAvailable 和 Swap。进程超限可能被停止。
