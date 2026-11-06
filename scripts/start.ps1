#Requires -Version 5.1
<#
.SYNOPSIS
  Build and start the complete VoyaPro stack: MongoDB, Mongo Express and the
  Next.js app (front-end and API in the same container).

.DESCRIPTION
  Run from anywhere; the script resolves the repository root itself.
  It copies .env.example to .env on first run, starts Docker Desktop when it
  is installed but stopped, runs docker compose up, then waits until
  /api/health answers before printing the URLs.

.PARAMETER NoBuild
  Reuse the existing image instead of rebuilding it.

.PARAMETER NoBrowser
  Do not open the app in the default browser.

.PARAMETER FollowLogs
  Follow the app container logs after startup (Ctrl+C detaches, containers
  keep running).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1

.EXAMPLE
  .\scripts\start.ps1 -NoBuild -NoBrowser -FollowLogs
#>
[CmdletBinding()]
param(
  [switch]$NoBuild,
  [switch]$NoBrowser,
  [switch]$FollowLogs
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

function Write-Step {
  param([string]$Message)
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok {
  param([string]$Message)
  Write-Host "    $Message" -ForegroundColor Green
}

function Write-Warn {
  param([string]$Message)
  Write-Host "    $Message" -ForegroundColor Yellow
}

function Fail {
  param([string]$Message)
  Write-Host "ERROR: $Message" -ForegroundColor Red
  exit 1
}

function Get-EnvFileValue {
  param([string]$Key)

  if (-not (Test-Path ".env")) { return "" }

  $pattern = "^\s*" + [regex]::Escape($Key) + "\s*="
  $line = Get-Content -Path ".env" |
    Where-Object { $_ -match $pattern } |
    Select-Object -Last 1
  if (-not $line) { return "" }

  $value = $line.Substring($line.IndexOf("=") + 1).Trim()
  if ($value.Length -ge 2) {
    if (
      ($value.StartsWith('"') -and $value.EndsWith('"')) -or
      ($value.StartsWith("'") -and $value.EndsWith("'"))
    ) {
      $value = $value.Substring(1, $value.Length - 2)
    }
  }
  return $value
}

function Get-Setting {
  param([string]$Key, [string]$Default)

  # Compose gives shell environment variables precedence over .env.
  $fromEnvironment = [Environment]::GetEnvironmentVariable($Key)
  if (-not [string]::IsNullOrWhiteSpace($fromEnvironment)) {
    return $fromEnvironment
  }

  $fromFile = Get-EnvFileValue -Key $Key
  if (-not [string]::IsNullOrWhiteSpace($fromFile)) {
    return $fromFile
  }

  return $Default
}

function Test-DockerDaemon {
  docker info 2>$null | Out-Null
  return ($LASTEXITCODE -eq 0)
}

Write-Step "Checking Docker"
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Fail "Docker is not installed. Install Docker Desktop: https://www.docker.com/products/docker-desktop/"
}

if (-not (Test-DockerDaemon)) {
  $desktopCandidates = @(
    (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"),
    (Join-Path $env:LOCALAPPDATA "Docker\Docker Desktop.exe")
  )
  $desktop = $desktopCandidates |
    Where-Object { Test-Path $_ } |
    Select-Object -First 1

  if ($desktop) {
    Write-Warn "Docker Desktop is not running. Starting it..."
    Start-Process -FilePath $desktop | Out-Null
    $deadline = (Get-Date).AddSeconds(180)
    while ((Get-Date) -lt $deadline) {
      Start-Sleep -Seconds 3
      if (Test-DockerDaemon) { break }
    }
  }

  if (-not (Test-DockerDaemon)) {
    Fail "Docker daemon is not reachable. Start Docker Desktop and retry."
  }
}
Write-Ok "Docker is running."

docker compose version 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Fail "Docker Compose v2 is required (the 'docker compose' command)."
}

Write-Step "Preparing configuration"
if (-not (Test-Path ".env")) {
  Copy-Item -Path ".env.example" -Destination ".env"
  Write-Warn "No .env found: created one from .env.example (development defaults)."
} else {
  Write-Ok "Using the existing .env file."
}

$appPort = Get-Setting -Key "APP_PORT" -Default "3000"
$mongoPort = Get-Setting -Key "MONGO_PORT" -Default "27017"
$mongoExpressPort = Get-Setting -Key "MONGO_EXPRESS_PORT" -Default "8081"
$mongoExpressUser = Get-Setting -Key "MONGO_EXPRESS_USER" -Default "admin"
$mongoExpressPassword = Get-Setting -Key "MONGO_EXPRESS_PASSWORD" -Default "voyapro_admin"
$adminEmail = Get-Setting -Key "DEFAULT_ADMIN_EMAIL" -Default "admin@admin.com"
$adminPassword = Get-Setting -Key "DEFAULT_ADMIN_PASSWORD" -Default "admin"

Write-Step "Starting containers (MongoDB, Mongo Express, app + API)"
$composeArgs = @("compose", "up", "-d", "--remove-orphans")
if (-not $NoBuild) {
  $composeArgs += "--build"
}

& docker @composeArgs
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  & docker compose ps
  Fail "docker compose up failed. Check the output above."
}

$appUrl = "http://localhost:$appPort"
$healthUrl = "$appUrl/api/health"

Write-Step "Waiting for the app to become healthy"
$deadline = (Get-Date).AddMinutes(4)
$healthy = $false
while ((Get-Date) -lt $deadline) {
  try {
    $response = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 3
    if ($response.StatusCode -eq 200) {
      $healthy = $true
      break
    }
  } catch {
    # The app is still compiling or MongoDB is not ready yet.
  }
  Start-Sleep -Seconds 2
}

if (-not $healthy) {
  Write-Host ""
  Write-Host "--- Container status ---" -ForegroundColor Yellow
  & docker compose ps
  Write-Host ""
  Write-Host "--- Last 60 app log lines ---" -ForegroundColor Yellow
  & docker compose logs --tail 60 app
  Fail "The app did not answer on $healthUrl within 4 minutes."
}
Write-Ok "The API answered on $healthUrl."

Write-Host ""
Write-Host "VoyaPro is running." -ForegroundColor Green
Write-Host "  App + API      : $appUrl"
Write-Host "  Sign in        : $appUrl/login"
Write-Host "  MongoDB        : localhost:$mongoPort"
Write-Host "  Mongo Express  : http://localhost:$mongoExpressPort ($mongoExpressUser / $mongoExpressPassword)"
Write-Host "  App logs       : docker compose logs -f app"
Write-Host "  Stop           : powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1"

if ($adminPassword -eq "admin") {
  Write-Host ""
  Write-Warn "Default admin account: $adminEmail / admin"
  Write-Warn "Change DEFAULT_ADMIN_PASSWORD before exposing this stack."
}

if (-not $NoBrowser) {
  try {
    Start-Process $appUrl | Out-Null
  } catch {
    Write-Warn "Could not open the browser automatically. Open $appUrl manually."
  }
}

if ($FollowLogs) {
  Write-Host ""
  Write-Step "Following app logs (Ctrl+C detaches; containers keep running)"
  & docker compose logs -f --tail 80 app
}
