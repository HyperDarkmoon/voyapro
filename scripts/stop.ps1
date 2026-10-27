#Requires -Version 5.1
<#
.SYNOPSIS
  Stop the VoyaPro Docker stack.

.DESCRIPTION
  Runs docker compose down. The mongo_data volume is preserved unless
  -RemoveData is set, in which case all VoyaPro data is permanently deleted.

.PARAMETER RemoveData
  Also delete the mongo_data volume (irreversible). Prompts for confirmation.

.PARAMETER Force
  Skip the confirmation prompt for -RemoveData.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1

.EXAMPLE
  .\scripts\stop.ps1 -RemoveData
#>
[CmdletBinding()]
param(
  [switch]$RemoveData,
  [switch]$Force
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

function Fail {
  param([string]$Message)
  Write-Host "ERROR: $Message" -ForegroundColor Red
  exit 1
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Fail "Docker is not installed."
}

docker info 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Docker is not running: nothing to stop." -ForegroundColor Yellow
  exit 0
}

$composeArgs = @("compose", "down", "--remove-orphans")

if ($RemoveData) {
  if (-not $Force) {
    Write-Host "This deletes the mongo_data volume and all VoyaPro data permanently." -ForegroundColor Yellow
    $answer = Read-Host "Type 'yes' to continue"
    if ($answer -ne "yes") {
      Write-Host "Cancelled."
      exit 0
    }
  }
  $composeArgs += "--volumes"
  Write-Host "==> Stopping the stack and deleting data" -ForegroundColor Cyan
} else {
  Write-Host "==> Stopping the stack (data is kept)" -ForegroundColor Cyan
}

& docker @composeArgs
if ($LASTEXITCODE -ne 0) {
  Fail "docker compose down failed."
}

Write-Host "VoyaPro is stopped." -ForegroundColor Green
if (-not $RemoveData) {
  Write-Host "Restart with scripts\start.ps1."
}
