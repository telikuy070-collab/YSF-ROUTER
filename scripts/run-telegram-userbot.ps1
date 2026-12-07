$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "telegram.log"
"[$(Get-Date -Format o)] start" | Out-File -FilePath $log -Append -Encoding utf8
node scripts/telegram-userbot.mjs 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
"[$(Get-Date -Format o)] stopped" | Out-File -FilePath $log -Append -Encoding utf8
