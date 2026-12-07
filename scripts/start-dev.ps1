param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 5179,
    [switch]$Restart
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$python = Join-Path $root '.venv312\Scripts\python.exe'
$frontend = Join-Path $root 'frontend'
$logs = Join-Path $root '.local\logs'

if (-not (Test-Path -LiteralPath $python)) {
    throw "Python 3.12 environment is missing. Create .venv312 and install requirements first."
}
if (-not (Test-Path -LiteralPath (Join-Path $root '.env'))) {
    throw "Root .env is missing. Configure it from .env.example."
}
if (-not (Test-Path -LiteralPath (Join-Path $frontend '.env.local'))) {
    throw "Frontend .env.local is missing. Configure it from frontend/.env.example."
}
$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
New-Item -ItemType Directory -Path $logs -Force | Out-Null
$state = Join-Path $root '.local'

function Test-LocalPort([int]$Port) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $client.Connect('127.0.0.1', $Port)
        return $true
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

if ($Restart) {
    foreach ($service in @('backend', 'frontend')) {
        $pidFile = Join-Path $state "$service.pid"
        if (Test-Path -LiteralPath $pidFile) {
            $record = Get-Content -LiteralPath $pidFile -Raw | ConvertFrom-Json
            $process = Get-Process -Id ([int]$record.pid) -ErrorAction SilentlyContinue
            if ($process -and $process.StartTime.ToUniversalTime().Ticks -eq [long]$record.startTicks) {
                Stop-Process -Id $process.Id -Force
                Write-Host "Stopped TechCare $service process $($process.Id)."
            }
            Remove-Item -LiteralPath $pidFile
        }
    }
}

if (-not (Test-LocalPort $BackendPort)) {
    $process = Start-Process -FilePath $python -ArgumentList @('-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', "$BackendPort") -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logs 'backend.out.log') -RedirectStandardError (Join-Path $logs 'backend.err.log')
    @{ pid = $process.Id; startTicks = $process.StartTime.ToUniversalTime().Ticks } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $state 'backend.pid')
    Write-Host "Started backend process $($process.Id)."
} else {
    Write-Host "Backend port $BackendPort is already in use."
}
if (-not (Test-LocalPort $FrontendPort)) {
    $process = Start-Process -FilePath $npm -ArgumentList @('run', 'dev', '--', '--host', '127.0.0.1', '--port', "$FrontendPort", '--strictPort') -WorkingDirectory $frontend -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logs 'frontend.out.log') -RedirectStandardError (Join-Path $logs 'frontend.err.log')
    @{ pid = $process.Id; startTicks = $process.StartTime.ToUniversalTime().Ticks } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $state 'frontend.pid')
    Write-Host "Started frontend process $($process.Id)."
} else {
    Write-Host "Frontend port $FrontendPort is already in use."
}

foreach ($service in @(@{ Name = 'Backend'; Url = "http://127.0.0.1:$BackendPort/health" }, @{ Name = 'Frontend'; Url = "http://127.0.0.1:$FrontendPort/" })) {
    $ready = $false
    for ($attempt = 0; $attempt -lt 20; $attempt++) {
        try {
            $response = Invoke-WebRequest -Uri $service.Url -TimeoutSec 2 -UseBasicParsing
            if ($response.StatusCode -eq 200) { $ready = $true; break }
        } catch { Start-Sleep -Milliseconds 500 }
    }
    if ($ready) { Write-Host "$($service.Name) ready: $($service.Url)" }
    else { Write-Warning "$($service.Name) did not become ready. Check $logs." }
}
