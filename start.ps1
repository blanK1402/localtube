<#
.SYNOPSIS
  Starts everything LocalTube needs: the API and the front end for the phone (PWA).

.DESCRIPTION
  Opens one window for the API (uvicorn, all interfaces, port 8100) and one for the front end.
  The phone opens the URL that is printed at the end.

.EXAMPLE
  .\start.ps1                    # API + front end in dev mode (phone, HTTPS on 5174)
  .\start.ps1 -Preview           # API + production build served on 4173 (phone, HTTPS)
#>
param(
  [switch]$Preview,
  [int]$ApiPort = 8100
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$python = Join-Path $root '.venv\Scripts\python.exe'
$fe = Join-Path $root 'fe'
$certs = Join-Path $fe 'certs'

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Warn($text) { Write-Host "!! $text" -ForegroundColor Yellow }
function Fail($text) { Write-Host "XX $text" -ForegroundColor Red; exit 1 }

# ---- 1. Requirements -------------------------------------------------------------------------
Step 'Checking requirements'
if (-not (Test-Path $python)) { Fail "No virtual environment: run 'python -m venv .venv' and 'pip install -r requirements.txt'." }
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { Fail 'pnpm is not in the PATH.' }
if (-not (Test-Path (Join-Path $fe 'node_modules'))) {
  Step 'Installing front-end dependencies (slow on this network)'
  Push-Location $fe
  try { pnpm install } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { Fail 'pnpm install failed.' }
}
$haveCerts = (Test-Path (Join-Path $certs 'local-cert.pem')) -and (Test-Path (Join-Path $certs 'local-key.pem'))
if (-not $haveCerts) {
  Warn "No HTTPS certificate in fe\certs: the phone cannot install the PWA (see the README). The front end runs on plain HTTP."
}
if (Get-NetTCPConnection -LocalPort $ApiPort -State Listen -ErrorAction SilentlyContinue) {
  Warn "Port $ApiPort is already in use: the API is probably running. Not starting a second one."
  $apiRunning = $true
} else {
  $apiRunning = $false
}

# ---- 1b. Database check (the database is started by hand) ------------------------------------
$dbPort = 5434
$envFile = Join-Path $root '.env'
if (Test-Path $envFile) {
  $line = Get-Content $envFile | Where-Object { $_ -match '^\s*DB_PORT\s*=' } | Select-Object -First 1
  if ($line) { $dbPort = [int](($line -split '=', 2)[1].Trim()) }
}
$pgIsReady = 'C:\Program Files\PostgreSQL\18\bin\pg_isready.exe'

function Test-Database {
  if (Test-Path $pgIsReady) {
    & $pgIsReady -h 127.0.0.1 -p $dbPort -q | Out-Null
    return ($LASTEXITCODE -eq 0)
  }
  $tcp = New-Object System.Net.Sockets.TcpClient
  try { $tcp.Connect('127.0.0.1', $dbPort); return $true } catch { return $false } finally { $tcp.Close() }
}

Step "Checking PostgreSQL on port $dbPort"
if (Test-Database) {
  Write-Host 'Database is up.' -ForegroundColor Green
  Step 'Applying migrations'
  Push-Location $root
  try { & $python -m alembic upgrade head } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { Warn 'alembic upgrade head failed: the API may not work. Check the message above.' }
} else {
  Warn "PostgreSQL does not answer on port $dbPort. Start the database by hand; the API will not work until then."
}

# ---- 2. API ----------------------------------------------------------------------------------
if (-not $apiRunning) {
  Step "Starting the API on port $ApiPort (all interfaces)"
  $apiCommand = "Set-Location '$root'; & '$python' -m uvicorn app.main:app --host 0.0.0.0 --port $ApiPort"
  Start-Process powershell -ArgumentList @('-NoExit', '-Command', $apiCommand) | Out-Null
}

Step 'Waiting for the API'
$healthy = $false
for ($i = 0; $i -lt 60 -and -not $healthy; $i++) {
  try {
    Invoke-RestMethod -Uri "http://127.0.0.1:$ApiPort/api/v1/health" -TimeoutSec 2 | Out-Null
    $healthy = $true
  } catch {
    Start-Sleep -Seconds 1
  }
}
if (-not $healthy) { Warn "The API did not answer on port $ApiPort. Check its window; the front end starts anyway." }
else { Write-Host 'API is up.' -ForegroundColor Green }

# ---- 3. Front end for the phone --------------------------------------------------------------
if ($Preview) {
  Step 'Building the front end for the phone (production)'
  Push-Location $fe
  try { pnpm build } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { Fail 'pnpm build failed.' }
  $port = 4173
  $frontCommand = "Set-Location '$fe'; `$env:PREVIEW_HTTPS = '1'; npx vite preview --host --port $port"
  $frontTitle = 'preview'
} else {
  $port = 5174
  $frontCommand = "Set-Location '$fe'; pnpm dev"
  $frontTitle = 'dev'
}
if (-not $haveCerts -and $Preview) {
  $frontCommand = "Set-Location '$fe'; npx vite preview --host --port $port"
}

Step "Starting the front end ($frontTitle) on port $port"
Start-Process powershell -ArgumentList @('-NoExit', '-Command', $frontCommand) | Out-Null

# ---- 4. Addresses ----------------------------------------------------------------------------
Step 'Addresses'
$addresses = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object -ExpandProperty IPAddress
foreach ($address in $addresses) {
  Write-Host "  Phone (PWA):  https://${address}:$port" -ForegroundColor Green
  Write-Host "  API:          http://${address}:$ApiPort/docs"
}
Write-Host "`nPick the address the phone can reach (same network as this PC)." -ForegroundColor Gray
