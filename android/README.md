# 月下人狼 Android 客户端

[下载签名 APK](../client/static/mobile/jinrou-1.0.0.apk) · [网页构建与发布](../docs/mobile.md)

安装包支持 Android 8.0 及以上，使用系统 WebView。需要联网，并建议保持系统 WebView 更新。安装不依赖 Google Play 或 Chrome 的 WebAPK 服务。应用只有联网权限，账号登录、聊天和对局沿用线上手机版。首次使用时需在 App 内登录，Chrome 的登录状态和草稿不会自动迁移。

## 代码与运行方式

- [MainActivity.java](src/icu/jinrou/android/MainActivity.java) 中的 `HOME` 指向 `https://www.jinrou.icu/app/rooms`。应用只在自身窗口内打开该站的 HTTPS 手机页面，点击外站链接时交给浏览器。没有原生 JS 权限桥或忽略证书校验的逻辑。
- [AndroidManifest.xml](AndroidManifest.xml) 定义包名、版本、权限和单实例入口。桌面图标沿用网站的月亮与狼图案。
- [mode.ts](../front/src/mobile/mode.ts) 根据 `JinrouAndroid/1` 标记选择布局。[mobile.coffee](../client/code/app/mobile.coffee) 隐藏安装入口并响应 `jinrou-back`。先关闭弹窗，再回到上一页，根页面返回时应用进入后台。标记只控制界面。
- 只创建一个 WebView，无额外轮询、常驻服务或定时下载。浏览器和 App 同时在线会各自建立连接。切至后台后，原网页连接可能在进程被系统挂起前保持一段时间。

## 构建

普通网页更新仍在 `front/` 运行 `npm run production-build`。只有修改原生代码或打包资源时才需重新构建 APK。

Windows 使用 PowerShell、JDK 17、Android SDK Platform 36、Build Tools 36.0.0。构建脚本直接调用 SDK 工具，无需网络下载依赖。如果配置过 `ANDROID_HOME` 和 `JAVA_HOME`，在仓库根目录运行 `./android/build.ps1`。也可以指定 Unity 安装附带的两个目录。

```powershell
$player = 'E:/Apps/UnityHub/6000.7.0f1/Editor/Data/PlaybackEngines/AndroidPlayer'
./android/build.ps1 -Sdk "$player/SDK" -Jdk "$player/OpenJDK"
```

脚本输出 `android/build/jinrou-<版本>.apk` 并校验签名和对齐。正式包使用包名 `icu.jinrou.android`。更新时增加清单中的 `versionCode`、`versionName`，沿用原签名，验证后把新 APK 复制到 `client/static/mobile/`，同步修改 [app.jade](../client/views/app.jade) 的下载链接和文件名。版本化文件名避免旧缓存。服务器只分发成品，不需要 JDK 或签名密钥。

## 签名与备份

本机已建立专用签名。默认目录为 `$HOME/.android/jinrou/`，包含 `release.p12` 和 `password.dpapi`。**均不可放进 Git、APK 或网站静态目录**。`-InitKey` 仅供新项目首次初始化，发行后不能用它替代原密钥。请核对[签名证书](https://developer.android.com/studio/publish/app-signing)的 SHA-256 指纹。

```text
3B:1A:21:03:52:A0:7A:F2:EC:5F:9E:B1:46:2B:B6:A0:5D:AE:CD:51:6A:2A:4B:F2:5A:05:CE:54:81:6C:0C:10
```

口令通过 [Windows DPAPI](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/convertfrom-securestring) 加密，单独复制这两个文件到新电脑可能无法解密。换机或重装系统前，使用当前 Windows 账号通过 [keytool](https://docs.oracle.com/en/java/javase/17/docs/specs/man/keytool.html) 导出带独立口令的离线副本。把目标设在安全的备份介质上，按提示输入新的备份密码，另存到密码管理器。以下示例沿用上面的 `$player`。

```powershell
$dir = Join-Path $HOME '.android/jinrou'
$backup = Read-Host '输入新的离线备份文件绝对路径（.p12）'
if (Test-Path -LiteralPath $backup) { throw '目标文件已存在' }
$pass = Get-Content "$dir/password.dpapi" | ConvertTo-SecureString
try {
  $env:JINROU_BACKUP_SOURCE = [PSCredential]::new('jinrou', $pass).GetNetworkCredential().Password
  & "$player/OpenJDK/bin/keytool.exe" -importkeystore -srckeystore "$dir/release.p12" '-srcstorepass:env' JINROU_BACKUP_SOURCE -destkeystore $backup -deststoretype PKCS12
} finally {
  Remove-Item Env:JINROU_BACKUP_SOURCE
}
```

恢复时，将备份复制到新电脑的专用目录并命名为 `release.p12`。在新账号下执行下面的命令重新保护备份密码。构建后先比对证书指纹，再发布更新。

```powershell
$dir = Join-Path $HOME '.android/jinrou'
Read-Host '输入备份密码' -AsSecureString | ConvertFrom-SecureString |
  Set-Content "$dir/password.dpapi" -Encoding ASCII
```
