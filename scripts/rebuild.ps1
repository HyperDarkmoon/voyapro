#Requires -Version 5.1
<#
.SYNOPSIS
  Rebuild and start the VoyaPro Docker stack, preserving MongoDB data.
.DESCRIPTION
  Run from any directory after Docker Desktop is ready. Builds images before
  updating containers, then waits for service health checks. Does not stop the
  stack first, delete volumes, prune Docker data, or change your .env file.
.PARAMETER NoCache
  Rebuild all image layers instead of reusing the Docker build cache.
.PARAMETER WaitTimeout
  Maximum number of seconds to wait for healthy services after startup.
.EXAMPLE
  .\scripts\rebuild.ps1
.EXAMPLE
  .\scripts\rebuild.ps1 -NoCache -WaitTimeout 300
#>
[CmdletBinding()]
param(
  [switch]$NoCache,
  [ValidateRange(30, 1800)]
  [int]$WaitTimeout = 180
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$result = 0

function Invoke-Docker {
  param([Parameter(Mandatory = $true)][string[]]$DockerArguments)
  & docker @DockerArguments
  if ($LASTEXITCODE -ne 0) {
    throw "docker $($DockerArguments -join ' ') failed (exit $LASTEXITCODE). See the output above."
  }
}

Push-Location -LiteralPath $repoRoot
try {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker CLI was not found. Install/start Docker Desktop first.'
  }
  if (-not (Test-Path -LiteralPath (Join-Path $repoRoot '.env') -PathType Leaf)) {
    throw 'No .env file found. Configure .env from .env.example before rebuilding.'
  }

  Write-Host 'Checking Docker Desktop and Compose configuration...' -ForegroundColor Cyan
  Invoke-Docker -DockerArguments @('info', '--format', '{{.ServerVersion}}')
  Invoke-Docker -DockerArguments @('compose', 'config', '--quiet')

  Write-Host 'Building VoyaPro images (existing containers keep running)...' -ForegroundColor Cyan
  $buildArguments = @('compose', 'build')
  if ($NoCache) { $buildArguments += '--no-cache' }
  Invoke-Docker -DockerArguments $buildArguments

  Write-Host 'Updating containers and waiting for service health checks...' -ForegroundColor Cyan
  Invoke-Docker -DockerArguments @('compose', 'up', '--detach', '--wait', '--wait-timeout', "$WaitTimeout")
  Invoke-Docker -DockerArguments @('compose', 'ps')
  Write-Host 'Rebuild complete. Use the published app port shown above (normally http://localhost:3000).' -ForegroundColor Green
}
catch {
  Write-Host "Rebuild failed: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'Check Docker Desktop is fully running, then rerun this script. MongoDB volumes have not been removed.'
  $result = 1
}
finally {
  Pop-Location
}

exit $result
