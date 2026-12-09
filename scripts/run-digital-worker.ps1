$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "digital-worker.log"
"[$(Get-Date -Format o)] start" | Out-File -FilePath $log -Append -Encoding utf8
& node scripts/digital-worker.mjs 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
$code = $LASTEXITCODE
"[$(Get-Date -Format o)] done exit=$code" | Out-File -FilePath $log -Append -Encoding utf8
exit $code
