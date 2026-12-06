$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "worker.log"

"[$(Get-Date -Format o)] start" | Out-File -FilePath $log -Append -Encoding utf8

node scripts/lalafo-worker.mjs 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
node scripts/enrich-leads.mjs 2>&1 | Out-File -FilePath $log -Append -Encoding utf8

"[$(Get-Date -Format o)] done" | Out-File -FilePath $log -Append -Encoding utf8
