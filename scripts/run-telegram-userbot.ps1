$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not $env:TELEGRAM_ENV_FILE) {
  $defaultEnv = Join-Path $env:USERPROFILE ".ysf\telegram.env"
  if (Test-Path $defaultEnv) { $env:TELEGRAM_ENV_FILE = $defaultEnv }
}
$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "telegram.log"
"[$(Get-Date -Format o)] start" | Out-File -FilePath $log -Append -Encoding utf8
& node scripts/telegram-userbot.mjs 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
$code = $LASTEXITCODE
"[$(Get-Date -Format o)] stopped exit=$code" | Out-File -FilePath $log -Append -Encoding utf8
exit $code
