# Windows: JDK 17 + Android SDK platform/build-tools 36. No Maven or Play dependencies.
[CmdletBinding()]
param(
  [string] $Sdk = $env:ANDROID_HOME,
  [string] $Jdk = $env:JAVA_HOME,
  [string] $KeyDirectory = (Join-Path $HOME '.android/jinrou'),
  [switch] $InitKey
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$tools = Join-Path $Sdk 'build-tools/36.0.0'
$platform = Join-Path $Sdk 'platforms/android-36/android.jar'
$bin = Join-Path $Jdk 'bin'
$key = Join-Path $KeyDirectory 'release.p12'
$secret = Join-Path $KeyDirectory 'password.dpapi'
$out = Join-Path $PSScriptRoot 'build'
[xml]$manifest = Get-Content -LiteralPath "$PSScriptRoot/AndroidManifest.xml" -Raw -Encoding UTF8
$apk = Join-Path $out "jinrou-$($manifest.manifest.versionName).apk"

function Invoke-AndroidTool([string]$file) {
  & $file @args
  if ($LASTEXITCODE -ne 0) { throw "$file exited with $LASTEXITCODE" }
}

if ($InitKey -and (Test-Path $key)) { throw 'Signing key already exists.' }
if ($InitKey -and !(Test-Path $secret)) {
  New-Item -ItemType Directory -Force -Path $KeyDirectory | Out-Null
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $password = ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
  $password | ConvertFrom-SecureString | Set-Content -LiteralPath $secret -Encoding ASCII
}
if (!(Test-Path $secret)) { throw 'Missing signing credentials. Use -InitKey only for the first release.' }

$work = Join-Path $out ([Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path "$work/classes", "$work/dex" | Out-Null
Push-Location $PSScriptRoot
try {
  $password = Get-Content -LiteralPath $secret | ConvertTo-SecureString
  $env:JINROU_SIGN_PASSWORD = [PSCredential]::new('jinrou', $password).GetNetworkCredential().Password
  if ($InitKey) {
    Invoke-AndroidTool "$bin/keytool.exe" -genkeypair -alias jinrou -keyalg RSA -keysize 3072 -validity 12000 -dname 'CN=Jinrou Android' -storetype PKCS12 -keystore $key '-storepass:env' JINROU_SIGN_PASSWORD
  }
  if (!(Test-Path $key)) { throw "Missing keystore: $key" }

  Invoke-AndroidTool "$tools/aapt2.exe" compile --dir res -o "$work/res.zip"
  Invoke-AndroidTool "$tools/aapt2.exe" link -I $platform --manifest AndroidManifest.xml --java $work -o "$work/base.apk" "$work/res.zip"
  $sources = (Get-ChildItem -Path src,$work -Filter '*.java' -Recurse).FullName
  Invoke-AndroidTool "$bin/javac.exe" -encoding UTF-8 --release 8 -classpath $platform -d "$work/classes" @sources
  $classes = (Get-ChildItem -Path "$work/classes" -Filter '*.class' -Recurse).FullName
  Invoke-AndroidTool "$bin/java.exe" -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --release --min-api $manifest.manifest.'uses-sdk'.minSdkVersion --lib $platform --output "$work/dex" @classes
  Invoke-AndroidTool "$bin/jar.exe" uf "$work/base.apk" -C "$work/dex" classes.dex
  Invoke-AndroidTool "$tools/zipalign.exe" 4 "$work/base.apk" "$work/aligned.apk"
  $signer = "$tools/lib/apksigner.jar"
  Invoke-AndroidTool "$bin/java.exe" -jar $signer sign --ks $key --ks-pass env:JINROU_SIGN_PASSWORD --ks-key-alias jinrou --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk"
  Invoke-AndroidTool "$bin/java.exe" -jar $signer verify --verbose --print-certs "$work/signed.apk"
  Invoke-AndroidTool "$tools/zipalign.exe" -c 4 "$work/signed.apk"
  Copy-Item -LiteralPath "$work/signed.apk" -Destination $apk
  Get-FileHash -LiteralPath $apk -Algorithm SHA256 | Format-List
} finally {
  Remove-Item Env:JINROU_SIGN_PASSWORD -ErrorAction SilentlyContinue
  Pop-Location
  if ((Split-Path -Parent (Resolve-Path -LiteralPath $work).Path) -eq $out) {
    Remove-Item -LiteralPath $work -Force -Recurse
  }
}
