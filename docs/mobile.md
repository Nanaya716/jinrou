# 月下人狼手机版

手机端和经典版共用 SocketStream 服务和前端构建命令。账号、房间、职业、实时消息以及个人设置都来自原项目。没有新增数据库表或 RPC。改动范围、回退和验证结果见[工程影响评估](mobile-impact.md)。

| 入口 | 用途 |
| --- | --- |
| `/app/`、`/app/rooms` | 进入 App 的活动房间列表 |
| `/app/login` | 登录、注册或作为游客观战 |
| `/app/room/123` | 打开指定房间 |
| `/app/tutorial/game` | 体验本地教学，游客也可进入 |
| `/mobile/preview.html` | 电脑上以 390 像素宽度打开实际 App。操作连接当前服务器 |
| `/mobile/preview.html#tutorial` | 电脑上直接预览手机教学局，按现有教学进度开始 |
| `/`、`/rooms`、`/room/123` | 使用原站布局，包括原有的手机布局 |

## 手机网页切换布局

在手机网页右上角打开菜单，点「切换到 App 布局」或「切换到经典布局」。切换会在当前标签页重新加载对应地址，保留房号、分页、查询参数和页内锚点。登录首页 `/` 对应 `/app/login`。切换前请保存表单，两个布局的发言草稿和笔记各自保留。普通网址仍然默认打开经典版，Android 安装包和独立窗口模式隐藏这个入口。

## 运行与发布

在已有项目环境中启动 MongoDB 和 Redis，沿用原来的 `config/`。在仓库根目录执行以下命令。

```sh
npm --prefix front run build
node app.js
```

开发时可用 `npm --prefix front run watch`。前端构建检查用 `npm --prefix front run test:manual-build`。正式前端构建沿用原命令。

```sh
cd front
npm run production-build
```

部署时同步前端产物、`client/code/`、`client/css/`、`client/views/`、`client/templates/`、`client/static/mobile/`、`client/static/sw.js` 和语言文件。SocketStream 在生产环境中可能沿用旧资源。更新 CoffeeScript 或 Jade 后，让生产服务以 `SS_ENV=production` 和 `SS_PACK=1` 重启一次以重新打包。反向代理需要让 `/app/` 下的页面走原站路由，并允许同源访问 `/mobile/` 和 `/sw.js`。保持 `ws.connect` 为空时，客户端连接页面所在的服务器。

手机样式源文件仍在 `client/static/mobile/`。Webpack 给 `app.css` 和 `game.css` 的发布文件加上内容哈希。修改样式后也要跑前端构建，让新脚本引用对应的 CSS，避免客户端沿用旧缓存。

## Android 安装包

在手机浏览器打开经典版或 App 布局，点右上角 ☰ 菜单中的「下载 Android 版（APK）」，打开下载的文件并按系统提示安装。电脑顶部导航不显示下载入口。App 需要可用的 Android 系统 WebView 和网络，首次打开请单独登录。WebView 与浏览器的本地存储相互独立。

[Android 源码与签名说明](../android/README.md)记录了打包和升级方式。网站发布使用仓库中的[签名安装包](../client/static/mobile/jinrou-1.0.0.apk)，服务器不需要安装 Android SDK。游戏界面和规则更新仍按原流程发布，原生代码变化时才需要更新 APK。

## iPhone 主屏幕安装

1. 发布后在 Safari 直接打开 `https://www.jinrou.icu/app/rooms`。电脑预览页不用于安装。
2. 点「共享」或从页面菜单进入「共享」，选择「添加到主屏幕」。如果有「作为网页 App 打开」开关，保持开启，再点「添加」。[Apple 操作说明](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/27/ios/27)
3. 从桌面「月下人狼」图标启动。若打开后仍是 Safari 标签页，检查上一步的开关。手机端菜单会提示这些步骤，不能替用户完成系统安装。

新版以 [Safari 15.4 引入的原生弹窗和动态视口](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/) 为兼容起点。缺少 `dialog.showModal` 的浏览器会转到同一站点的经典入口。普通 Safari 的[下拉刷新行为](https://bugs.webkit.org/show_bug.cgi?id=275947)和主屏幕模式可能不同。页面内只阻止已在顶端的单指向下拉动，不拦截系统返回、输入编辑、选择文字和双指缩放。

## Android 浏览器主屏幕安装（可选）

1. 发布后用 Android 版 Chrome 直接打开 `https://www.jinrou.icu/app/rooms`。电脑预览页带有内嵌窗口，不用它安装。
2. 在游戏右上角菜单点「添加到主屏幕」。若未出现系统提示，使用 [Chrome 的安装菜单](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=zh-Hans)，选择「安装并创建快捷方式」或「添加到主屏幕」，再选「安装」。
3. 点击桌面上的「月下人狼」。应用以独立窗口打开房间列表。若仍有地址栏，请检查添加的是应用还是普通网址快捷方式。

开发时也可用已授权的 Android 测试机通过 USB 访问本机。启动本地服务后，在安装了 Android Platform Tools 的电脑上运行 `adb reverse tcp:8800 tcp:8800`，然后用手机 Chrome 打开 `http://localhost:8800/app/rooms`。测试后可用 `adb reverse --remove tcp:8800` 取消这条转发。[Android 本机端口转发说明](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server)

App 页面使用 [Chrome 的滚动边界设置](https://developer.chrome.com/blog/overscroll-behavior) 避免下拉刷新。需要更新房间列表时点击刷新按钮。双指缩放、复制文字和系统返回操作仍然可用。游戏需要联网，Service Worker 只在 `/app/` 的页面导航失败时返回重连提示，用户主动重试时才刷新，不缓存身份、对局或 RPC 数据。

## 源码位置

新界面从 [front/src/mobile/](../front/src/mobile/) 开始看。它复用 `front/src/pages/` 中的业务组件和状态。以下路径均从仓库根目录算起。

| 修改内容 | 对应源码 |
| --- | --- |
| 入口和响应式断点 | [mode.ts](../front/src/mobile/mode.ts)、[index.ts](../front/src/index.ts)、[media.tsx](../front/src/common/media.tsx) |
| 启动、App 路由前缀、导航和安装 | [entry.coffee](../client/code/app/entry.coffee)、[mobile.coffee](../client/code/app/mobile.coffee)、[mobile.jade](../client/templates/mobile.jade) |
| iPhone 边界手势、状态栏和桌面图标 | [iphone.coffee](../client/code/app/iphone.coffee)、[icon-180.png](../client/static/mobile/icon-180.png) |
| 通用样式、滚动条、对局弹窗和紧凑发言栏 | [app.css](../client/static/mobile/app.css)、[game.css](../client/static/mobile/game.css)、[game-styles.ts](../front/src/mobile/game-styles.ts) |
| 安装清单、离线提示、电脑预览 | [manifest.json](../client/static/mobile/manifest.json)、[sw.js](../client/static/sw.js)、[preview.html](../client/static/mobile/preview.html) |
| 手机登录、房间列表、建房、我的 | [login.tsx](../front/src/mobile/login.tsx)、[rooms.tsx](../front/src/mobile/rooms.tsx)、[new-room-styles.ts](../front/src/mobile/new-room-styles.ts)、[account-styles.ts](../front/src/mobile/account-styles.ts) |
| 房名与村规、等待开局操作 | [game.coffee](../client/code/pages/game/game.coffee)、[mobile.coffee](../client/code/app/mobile.coffee)、[RoomControls](../front/src/pages/game-view/room-controls/index.tsx) |
| 对局主界面、玩家和行动入口 | [component.tsx](../front/src/pages/game-view/component.tsx)、[game-tools.tsx](../front/src/mobile/game-tools.tsx) |
| 通用弹窗、玩家卡片、职业和投票表单 | [sheet.tsx](../front/src/mobile/sheet.tsx)、[roster.tsx](../front/src/mobile/roster.tsx)、[actions.tsx](../front/src/mobile/actions.tsx)、[共用表单](../front/src/pages/game-view/job-forms/) |
| 发言、键盘补全、草稿 | [speech-options.tsx](../front/src/mobile/speech-options.tsx)、[suggestions.ts](../front/src/mobile/suggestions.ts)、[draft.ts](../front/src/pages/game-view/speak-form/draft.ts) |
| 身份栏、聊天记录 | [job-info](../front/src/pages/game-view/job-info/)、[logs](../front/src/pages/game-view/logs/) |

## 维护边界

- 经典入口和鼠标设备使用 600 像素断点，触屏 PWA 使用 960 像素，Android 安装包按屏幕长边保留手机版布局。App 专用组件样式使用 `appPhone`，通用的 `phone` 也会影响经典手机页面。编译后输出到 `client/static/front-assets/`，直接修改上表中的源文件即可。
- App 和经典版均通过 [app.coffee](../client/code/app/app.coffee) 处理登录和路由。房号跳转和列表入口共用原进房流程，密码、匿名等限制仍由服务器处理。
- 手机房名保持一行，点击可看全名和房间说明，村规可单独打开。等待开局时，加入或准备按钮与玩家名单同排，其他操作放在「房间操作」中。两版共用 `RoomControls` 的权限判断、按钮和确认流程。
- 玩家名单是居中弹窗，保留两列卡片，超过八人时可按昵称查找。放大镜切换发言筛选，其他玩家的记录变淡。投票和职业行动使用同一个 `Form` 生成提交参数，收起弹层时保留未提交的选择。
- 发言草稿和笔记使用独立的 App 键，区分账号和房间。经典版继续使用原键，不把历史文字自动填进另一个房间。发言频道的最近房间索引也分开保存。
- App 发言框下方一行直接调整发言种类、字体样式和多行模式。记录范围、遗言、笔记和服务器启用的上报功能在发言选项里。App 不显示分享页脚，经典版保持原布局。
- App 隐藏滚动条，仍可用触摸和滚轮滚动。聊天记录单独滚动，规则面板为独立浮层。保留原有日志分块、引用、筛选和个人配色。默认正文为 15 像素，行高为字号的 1.24 倍。
- 线性图标来自 Lucide，授权说明在 [icons.svg](../client/static/mobile/icons.svg) 内。安装图标沿用原站标志。Android 自适应图标由 [图标矢量源文件](../client/static/mobile/icon-maskable.svg) 导出为 `icon-maskable-512.png`，主体放在图标中央的[安全区域](https://web.dev/articles/maskable-icon)。
