# Runs every automated check: backend tests; web lint, type check, tests and build; app type check, lint and tests.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot

function Invoke-Check([string] $Folder, [string] $Command, [string[]] $Arguments) {
    Push-Location (Join-Path $root $Folder)
    try {
        Write-Host "`n> $Folder`: $Command $Arguments" -ForegroundColor Cyan
        & $Command @Arguments
        if ($LASTEXITCODE -ne 0) { throw "$Command $Arguments failed in $Folder." }
    } finally {
        Pop-Location
    }
}

Invoke-Check backend mvn @('-B', '-q', 'verify')
Invoke-Check web npm @('run', 'lint')
Invoke-Check web npm @('test')
Invoke-Check web npm @('run', 'build')
Invoke-Check mobile npm @('run', 'typecheck')
Invoke-Check mobile npm @('run', 'lint')
Invoke-Check mobile npm @('test')
Write-Host "`nAll checks passed." -ForegroundColor Green
