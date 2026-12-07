param(
  [string]$TaskName = "YSF Telegram Userbot"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot "run-telegram-userbot.ps1"
if (-not (Test-Path $runner)) { throw "Runner not found: $runner" }
if (-not (Test-Path (Join-Path $root ".env.telegram.local"))) {
  throw "Run 'npm run telegram:login' first"
}

$action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$runner`"" `
  -WorkingDirectory $root

$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet `
  -MultipleInstances IgnoreNew `
  -StartWhenAvailable `
  -RestartCount 3 `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit (New-TimeSpan -Days 7)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Description "YSF Router Telegram MTProto userbot" `
  -Force | Out-Null

Write-Output "Scheduled task '$TaskName' installed: starts at user logon."
