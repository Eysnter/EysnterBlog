param(
    [switch]$NoBrowser,
    [switch]$FrontendOnly,
    [switch]$AdminOnly
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "   Eysnter Blog 一键启动器（前台 + 后台 + 后端）" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# 1. 若前台尚未构建，先自动构建一次 SSR 产物
$ssrEntry = Join-Path $root 'web\dist\server\entry.mjs'
if (!(Test-Path $ssrEntry)) {
    Write-Host "[1/3] 首次检测到前台未构建，正在构建 Astro SSR..." -ForegroundColor Yellow
    $node26 = 'C:\Users\ArixXue\AppData\Local\npm-cache\_npx\6c8cee3e279ffbe5\node_modules\node\bin\node.exe'
    $nodeExe = if (Test-Path $node26) { $node26 } else { 'node.exe' }
    $env:ASTRO_TELEMETRY_DISABLED = '1'
    Push-Location (Join-Path $root 'web')
    try {
        & $nodeExe './node_modules/astro/bin/astro.mjs' build
        if ($LASTEXITCODE -ne 0) { throw "前台 Astro 构建失败，退出码：$LASTEXITCODE" }
    } finally {
        Pop-Location
    }
}

# 2. 调用项目内置 start.ps1 拉起（或复用已运行的）全栈 5 项服务
Write-Host "[1/3] 正在启动本地全栈服务（MySQL / 存储 / API / 后台 / 前台）..." -ForegroundColor Green
& (Join-Path $root 'start.ps1')

# 3. 等待前后台 HTTP 真正就绪
function Wait-HttpReady {
    param(
        [string]$Name,
        [string]$Url,
        [int]$TimeoutSeconds = 30
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400) {
                Write-Host ("  [OK] {0,-10} -> {1} (HTTP {2})" -f $Name, $Url, $resp.StatusCode) -ForegroundColor Green
                return $true
            }
        } catch {
            Start-Sleep -Milliseconds 400
        }
    }
    Write-Host ("  [!!] {0,-10} -> {1} 响应超时" -f $Name, $Url) -ForegroundColor Red
    return $false
}

Write-Host "[2/3] 正在检查服务就绪状态..." -ForegroundColor Green
$apiOk   = Wait-HttpReady -Name '后端 API' -Url 'http://127.0.0.1:18001/public/dashboard'
$adminOk = Wait-HttpReady -Name '管理后台' -Url 'http://127.0.0.1:15173/'
$webOk   = Wait-HttpReady -Name '博客前台' -Url 'http://127.0.0.1:13471/'

Write-Host ""
Write-Host "------------------------------------------------" -ForegroundColor DarkGray
Write-Host "  博客前台：http://127.0.0.1:13471/" -ForegroundColor White
Write-Host "  站点统计：http://127.0.0.1:13471/dashboard/" -ForegroundColor White
Write-Host "  管理后台：http://127.0.0.1:15173/" -ForegroundColor White
Write-Host "  后端接口：http://127.0.0.1:18001/" -ForegroundColor DarkGray
Write-Host "------------------------------------------------" -ForegroundColor DarkGray

# 4. 自动跳转到默认浏览器
if (!$NoBrowser) {
    Write-Host "[3/3] 正在打开浏览器..." -ForegroundColor Cyan
    if (!$AdminOnly -and $webOk) {
        Start-Process 'http://127.0.0.1:13471/'
    }
    if (!$FrontendOnly -and $adminOk) {
        Start-Sleep -Milliseconds 300
        Start-Process 'http://127.0.0.1:15173/'
    }
} else {
    Write-Host "[3/3] 已跳过浏览器打开（-NoBrowser）" -ForegroundColor Yellow
}

if (-not ($apiOk -and $adminOk -and $webOk)) {
    Write-Host ""
    Write-Host "部分服务未就绪，请检查 .local\*.err 日志。" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "全部服务已启动完成！" -ForegroundColor Green
