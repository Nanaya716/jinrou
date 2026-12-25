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
  "account": "<麦麦平台账号>",
  "group": "<群代号>",
  "groupName": "<群显示名>"
}
```

群代号沿用旧配置的 group。新部署按 server/qqbot/bridge.js 的 alias 生成群代号，输入为群 OpenID。可选的 reference 与 reservedName 配对使用，锁定经过核实的成员代号与保留昵称，防止同名冒充。其余人物资料在麦麦通讯录维护。服务器不需要模型密钥、WebUI 密码或记忆库。

## 验证和边界

- 用 `node tests/qqbot.js` 验证固定指令和图片路由。用 `node --test tests/qqbot-bridge.js tests/qqbot-media.js` 验证本地模拟网关、图片和发信接口。测试不向 QQ 发消息。
- 每条消息最多取 3 张 QQ 附件，每张最多 5 MiB。只取支持的 QQ 域名和图片格式，不访问正文链接。下载失败时保留文字，纯图失败则跳过。识图会把图片交给麦麦配置的模型，保存策略由麦麦管理。
- 首条消息建立长连接，断线后下条消息再连。最多 14 条待处理，单条发送给麦麦后等 37 秒。只接受同群未过期回复，有引用则精确匹配，无引用匹配最后一个等待请求。无待处理请求时不发言。回复频率由麦麦控制。
