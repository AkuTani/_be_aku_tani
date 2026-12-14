param(
    [switch]$NoReload,
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$venv = Join-Path $here "..\.venv"
$python = Join-Path $venv "Scripts\python.exe"
$requirements = Join-Path $here "requirements.txt"

if (-not (Test-Path $python)) {
    Write-Host "Membuat venv Python 3.12..."
    uv venv --python 3.12 $venv
}

Write-Host "Memastikan dependency terpasang..."
uv pip install --python $python -r $requirements

Push-Location $here
try {
    $arguments = @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$Port")
    if (-not $NoReload) {
        $arguments += "--reload"
    }
    & $python @arguments
}
finally {
    Pop-Location
}
