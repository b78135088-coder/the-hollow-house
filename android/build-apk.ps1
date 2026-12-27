# Builds THE HOLLOW HOUSE Android APK:
#   1. `npm run build` (Vite production build -> dist/)
#   2. Gradle syncs dist/ into android/app/src/main/assets/www (unused FBX variants excluded)
#   3. Gradle assembles, R8-minifies, shrinks resources and signs the release APK
#   4. The signed APK is copied to dist-apk/TheHollowHouse-<version>.apk
#
# Requirements: JDK 17, Android SDK (platform 35 + build-tools 35.0.0), Node.js.
# Usage:
#   powershell -ExecutionPolicy Bypass -File android/build-apk.ps1
#   powershell -ExecutionPolicy Bypass -File android/build-apk.ps1 -Jdk "C:\path\to\jdk17" -Sdk "C:\path\to\android-sdk"
param(
  [string]$Jdk = $env:JAVA_HOME,
  [string]$Sdk = $env:ANDROID_HOME,
  [string]$Gradle = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

function Find-First($candidates) { foreach ($c in $candidates) { if ($c -and (Test-Path $c)) { return $c } } return '' }

if (-not $Jdk) {
  $Jdk = Find-First @(
    'C:\Users\b7813\AppData\Local\Android\toolchain\jdk-17.0.21.1+2',
    'C:\Program Files\Eclipse Adoptium\jdk-17*', 'C:\Program Files\Java\jdk-17*'
  )
  if (-not $Jdk) { $d = Get-ChildItem 'C:\Program Files\Eclipse Adoptium','C:\Program Files\Java' -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '17' } | Select-Object -First 1; if ($d) { $Jdk = $d.FullName } }
}
if (-not $Sdk) {
  $Sdk = Find-First @('C:\Users\b7813\AppData\Local\Android\sdk', "$env:LOCALAPPDATA\Android\Sdk")
}
if (-not $Jdk -or -not (Test-Path (Join-Path $Jdk 'bin\java.exe'))) { throw "JDK 17 not found. Pass -Jdk <path> or set JAVA_HOME." }
if (-not $Sdk -or -not (Test-Path $Sdk)) { throw "Android SDK not found. Pass -Sdk <path> or set ANDROID_HOME." }
if (-not $Gradle) {
  $local = Find-First @('C:\Users\b7813\AppData\Local\Android\toolchain\gradle-8.9\bin\gradle.bat')
  if ($local) { $Gradle = $local } else { $Gradle = Join-Path $PSScriptRoot 'gradlew.bat' }
}

$env:JAVA_HOME = $Jdk
$env:ANDROID_HOME = $Sdk
$env:ANDROID_SDK_ROOT = $Sdk
$env:Path = (Join-Path $Jdk 'bin') + ';' + $env:Path
Set-Content -Path (Join-Path $PSScriptRoot 'local.properties') -Value ("sdk.dir=" + ($Sdk -replace '\\', '\\')) -Encoding ascii

Write-Host '== 1/3 Vite build =='
Push-Location $root
& npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'vite build failed' }
Pop-Location

Write-Host '== 2/3 Gradle assembleRelease =='
Push-Location $PSScriptRoot
& $Gradle assembleRelease --console=plain
$code = $LASTEXITCODE
Pop-Location
if ($code -ne 0) { throw 'gradle assembleRelease failed' }

$apk = Join-Path $PSScriptRoot 'app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $apk)) { throw "APK not found at $apk (was it signed? check the keystore)" }
$version = (Select-String -Path (Join-Path $PSScriptRoot 'app\build.gradle') -Pattern "versionName '([^']+)'").Matches[0].Groups[1].Value
$outDir = Join-Path $root 'dist-apk'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$out = Join-Path $outDir ("TheHollowHouse-v{0}.apk" -f $version)
Copy-Item $apk $out -Force

# Verify the copied APK: zip-aligned and signed (v2+) with the release key. Fails instead of leaving
# an unsigned or misaligned APK behind if the keystore is missing.
$bt = Get-ChildItem (Join-Path $Sdk 'build-tools') -Directory -ErrorAction SilentlyContinue | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if ($bt) {
  $zipalign = Join-Path $bt.FullName 'zipalign.exe'
  $apksigner = Join-Path $bt.FullName 'apksigner.bat'
  if (Test-Path $zipalign) {
    & $zipalign -c 4 $out | Out-Null
    if ($LASTEXITCODE -ne 0) { Remove-Item $out -Force -ErrorAction SilentlyContinue; throw 'zipalign check failed' }
  }
  if (Test-Path $apksigner) {
    $sig = & $apksigner verify --verbose $out 2>&1
    $sigCode = $LASTEXITCODE
    if ($sigCode -ne 0) { Remove-Item $out -Force -ErrorAction SilentlyContinue; throw ("APK signature verification failed (missing/incorrect release keystore?): " + ($sig -join ' ')) }
    ($sig | Select-String -Pattern 'Verified using v2 scheme|Number of signers').Line | ForEach-Object { Write-Host ("   " + $_.Trim()) }
  }
  if (-not (Test-Path $apksigner)) { Write-Warning 'apksigner not found - signature check skipped' }
} else { Write-Warning 'build-tools not found - APK alignment/signature check skipped' }

$mb = [math]::Round((Get-Item $out).Length / 1MB, 2)
Write-Host "== 3/3 Done: $out ($mb MB, signed) =="
