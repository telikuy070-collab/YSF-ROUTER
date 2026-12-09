param(
  [string]$TaskName = "YSF Telegram Userbot"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot "run-telegram-userbot.ps1"
if (-not (Test-Path $runner)) { throw "Runner not found: $runner" }
$envCandidates = @(
  $env:TELEGRAM_ENV_FILE,
  (Join-Path $env:USERPROFILE ".ysf\telegram.env"),
  (Join-Path $root ".env.telegram.local")
) | Where-Object { $_ }
if (-not ($envCandidates | Where-Object { Test-Path $_ })) {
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
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -RestartCount 10 `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Description "YSF Router Telegram MTProto userbot" `
  -Force | Out-Null

Write-Output "Scheduled task '$TaskName' installed: starts at user logon."
