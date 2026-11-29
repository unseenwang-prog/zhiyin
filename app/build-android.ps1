#requires -Version 7.0
[CmdletBinding()]
param(
    [string] $SdkRoot = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else {
        Join-Path $env:USERPROFILE 'Tools/ZhiyinAndroidSdk'
    })
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$android = Join-Path $PSScriptRoot 'android'
$project = Split-Path $PSScriptRoot
$tools = Join-Path $SdkRoot 'build-tools/36.0.0'
$platform = Join-Path $SdkRoot 'platforms/android-36/android.jar'
$aapt = Join-Path $tools 'aapt2.exe'
$d8 = Join-Path $tools 'lib/d8.jar'
$zipalign = Join-Path $tools 'zipalign.exe'
$signer = Join-Path $tools 'lib/apksigner.jar'
foreach ($file in @($platform, $aapt, $d8, $zipalign, $signer)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing Android SDK component: $file" }
}

$manifest = Join-Path $android 'AndroidManifest.xml'
$metadata = [xml](Get-Content -Raw -LiteralPath $manifest)
$version = $metadata.DocumentElement.GetAttribute('android:versionName')
$minApi = $metadata.manifest.'uses-sdk'.GetAttribute('android:minSdkVersion')
$signing = Join-Path $env:LOCALAPPDATA 'Zhiyin/signing'
$key = Join-Path $signing 'zhiyin-release.p12'
$protectedPassword = Join-Path $signing 'store-password.dpapi'
$existingKey = Test-Path -LiteralPath $key
if ($existingKey -ne (Test-Path -LiteralPath $protectedPassword)) {
    throw "Restore the paired signing files in $signing before building an update."
}

$tempRoot = (Resolve-Path -LiteralPath ([System.IO.Path]::GetTempPath())).Path
$stage = New-Item -ItemType Directory -Path (Join-Path $tempRoot ('zhiyin-build-' + [guid]::NewGuid().ToString('N')))
try {
    $work = $stage.FullName
    $web = Join-Path $work 'assets'
    $classes = Join-Path $work 'classes'
    $dex = Join-Path $work 'dex'
    $res = Join-Path $work 'res'
    $localManifest = Join-Path $work 'AndroidManifest.xml'
    $compiled = Join-Path $work 'resources.zip'
    $unsigned = Join-Path $work 'unsigned.apk'
    $aligned = Join-Path $work 'aligned.apk'
    $signed = Join-Path $work 'signed.apk'
    $null = New-Item -ItemType Directory -Path $classes, $dex
    & node (Join-Path $PSScriptRoot 'build-web.js') $web
    Copy-Item -LiteralPath (Join-Path $android 'res') -Destination $res -Recurse
    Copy-Item -LiteralPath $manifest -Destination $localManifest
    $iconDir = New-Item -ItemType Directory -Path (Join-Path $res 'drawable-nodpi')
    Copy-Item -LiteralPath (Join-Path $project 'miniprogram/assets/general.png') `
        -Destination (Join-Path $iconDir.FullName 'launcher_art.png')
    & $aapt compile --dir $res -o $compiled
    & $aapt link -I $platform --manifest $localManifest -o $unsigned $compiled

    & javac --release 8 -Xlint:-options -encoding UTF-8 -classpath $platform -d $classes `
        (Join-Path $android 'java/app/zhiyin/campus/MainActivity.java')
    $classFiles = @(Get-ChildItem -LiteralPath $classes -Filter '*.class' -Recurse -File | Select-Object -ExpandProperty FullName)
    & java -cp $d8 com.android.tools.r8.D8 --release --min-api $minApi --lib $platform --output $dex @classFiles
    & jar --update --file $unsigned -C $work assets -C $dex classes.dex
    & $zipalign -f 4 $unsigned $aligned

    try {
        if ($existingKey) {
            $password = Get-Content -Raw -LiteralPath $protectedPassword | ConvertTo-SecureString
            $env:ZHIYIN_KEYSTORE_PASSWORD = [System.Net.NetworkCredential]::new('', $password).Password
        } else {
            $null = New-Item -ItemType Directory -Force -Path $signing
            $env:ZHIYIN_KEYSTORE_PASSWORD = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
            $newKey = Join-Path $work 'zhiyin-release.p12'
            & keytool -genkeypair -keystore $newKey -storetype PKCS12 -alias zhiyin `
                -storepass:env ZHIYIN_KEYSTORE_PASSWORD -keyalg RSA -keysize 2048 -validity 12000 `
                -dname 'CN=Zhiyin Android, O=Zhiyin' -noprompt
            $env:ZHIYIN_KEYSTORE_PASSWORD | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString |
                Set-Content -LiteralPath $protectedPassword -NoNewline
            Copy-Item -LiteralPath $newKey -Destination $key
        }
        & java -jar $signer sign --ks $key --ks-key-alias zhiyin --ks-pass env:ZHIYIN_KEYSTORE_PASSWORD `
            --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false --out $signed $aligned
    } finally {
        Remove-Item -LiteralPath 'Env:ZHIYIN_KEYSTORE_PASSWORD' -ErrorAction SilentlyContinue
    }

    & java -jar $signer verify --verbose --print-certs $signed
    & $zipalign -c 4 $signed
    $dist = New-Item -ItemType Directory -Force -Path (Join-Path $project 'dist')
    $apk = Join-Path $dist.FullName "zhiyin-$version-android.apk"
    Copy-Item -LiteralPath $signed -Destination $apk -Force
    Get-FileHash -LiteralPath $apk -Algorithm SHA256
} finally {
    $actualStage = (Resolve-Path -LiteralPath $stage.FullName -ErrorAction SilentlyContinue).Path
    if ($actualStage -and [System.IO.Path]::GetDirectoryName($actualStage) -eq $tempRoot.TrimEnd('\') `
        -and [System.IO.Path]::GetFileName($actualStage) -match '^zhiyin-build-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $actualStage -Recurse -Force
    }
}
