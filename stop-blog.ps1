$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$local = Join-Path $root '.local'

Write-Host ""
Write-Host "================================================" -ForegroundColor Yellow
Write-Host "   停止 Eysnter Blog 本地服务" -ForegroundColor Yellow
Write-Host "================================================" -ForegroundColor Yellow
Write-Host ""

foreach ($name in 'web', 'admin', 'api', 'storage', 'db') {
    $pf = Join-Path $local "$name.pid"
    if (Test-Path $pf) {
        $p = (Get-Content $pf -ErrorAction SilentlyContinue | Select-Object -First 1)
        if ($p) { $p = $p.Trim() }
        if ($p -and (Get-Process -Id $p -ErrorAction SilentlyContinue)) {
            Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
            Write-Host "  [已停止] $name (PID $p)" -ForegroundColor Yellow
        } else {
            Write-Host "  [未运行] $name" -ForegroundColor DarkGray
        }
    } else {
        Write-Host "  [未运行] $name" -ForegroundColor DarkGray
    }
}

Write-Host ""
Write-Host "全部本地博客服务已安全停止。" -ForegroundColor Green
