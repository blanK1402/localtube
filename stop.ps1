<#
.SYNOPSIS
  Stops the API and the front end started by start.ps1.

.DESCRIPTION
  Looks at the processes listening on the app's ports. It stops a listener only when its command
  line is the API (uvicorn app.main:app) or Vite, together with the process tree under it. The
  PowerShell windows that started them are closed too. Other Python or Node processes are not
  touched.

.EXAMPLE
  .\stop.ps1             # stops them
  .\stop.ps1 -WhatIf     # only lists what would be stopped
#>
param(
  [int[]]$Ports = @(8100, 5174, 4173),
  [switch]$WhatIf
)
$ErrorActionPreference = 'Continue'
$ownPids = @($PID)
$patterns = @('app.main:app', 'vite')

function CommandLineOf($processId) {
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $processId" -ErrorAction SilentlyContinue
  if ($process) { return [string]$process.CommandLine } else { return '' }
}

function Matches($commandLine) {
  foreach ($pattern in $patterns) {
    if ($commandLine -like "*$pattern*") { return $true }
  }
  return $false
}

function StopTree($processId, $label) {
  if ($WhatIf) {
    Write-Host "would stop $label (pid $processId)" -ForegroundColor Yellow
    return
  }
  Write-Host "stopping $label (pid $processId)" -ForegroundColor Cyan
  & taskkill.exe /PID $processId /T /F | Out-Null
}

# 1. Listeners on the app's ports that belong to the API or Vite.
$found = @()
foreach ($port in $Ports) {
  $listeners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($listener in $listeners) {
    $processId = [int]$listener.OwningProcess
    if ($ownPids -contains $processId) { continue }
    $commandLine = CommandLineOf $processId
    if (Matches $commandLine) {
      $found += $processId
      StopTree $processId "port $port"
    } else {
      Write-Host "port $port belongs to pid $processId, not ours: left alone" -ForegroundColor DarkGray
    }
  }
}

# 2. The PowerShell windows that started them (start.ps1 runs them with -NoExit -Command).
$shells = Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue
foreach ($shell in $shells) {
  if ($ownPids -contains [int]$shell.ProcessId) { continue }
  $commandLine = [string]$shell.CommandLine
  if ($commandLine -notlike '*-NoExit*') { continue }
  if ($commandLine -like '*stop.ps1*') { continue }
  if (Matches $commandLine) {
    StopTree $shell.ProcessId 'start.ps1 window'
  }
}

if (-not $found -and -not $WhatIf) {
  Write-Host 'Nothing from LocalTube was running on ports ' ($Ports -join ', ') -ForegroundColor Green
} else {
  Write-Host 'Done.' -ForegroundColor Green
}
