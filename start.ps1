$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$local=Join-Path $PWD '.local'
$py="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe"
$env:PYTHONUTF8='1'
$env:ENVIRONMENT='development'
$env:PYTHONPATH=((Get-ChildItem ../.site-tools/uv-cache/archive-v0 -Directory).FullName -join ';')
$env:NODE_PATH=(Resolve-Path ../.site-tools/witch-storage/node_modules).Path
function Get-PreviewListener($port){
    foreach($line in (netstat.exe -ano -p TCP)){
        if($line -match "^\s*TCP\s+127\.0\.0\.1:$port\s+0\.0\.0\.0:0\s+\S+\s+(\d+)"){return $Matches[1]}
    }
}
function Start-PreviewService($name,$port,$dir,$exe,$parameters){
    $sock=New-Object Net.Sockets.TcpClient
    try {if($sock.ConnectAsync('127.0.0.1',$port).Wait(150) -and $sock.Connected){
        if((Get-Content "$local/$name.pid" -ErrorAction Ignore) -eq (Get-PreviewListener $port)){return}
        throw "Port in use $port"
    }} catch [System.AggregateException] {} finally {$sock.Dispose()}
    $proc=Start-Process -WindowStyle Hidden -FilePath $exe -ArgumentList $parameters -WorkingDirectory (Resolve-Path $dir).Path -PassThru -RedirectStandardOutput "$local/$name.log" -RedirectStandardError "$local/$name.err"
    $proc.Id|Set-Content "$local/$name.pid"
    for($i=0;$i -lt 100;$i++){
        if($proc.HasExited){Get-Content "$local/$name.err" -Tail 8;throw "$name stopped"}
        try {$tcp=[Net.Sockets.TcpClient]::new('127.0.0.1',$port);$tcp.Dispose();if($name -eq "db"){(Get-PreviewListener $port)|Set-Content "$local/db.pid"};return} catch {Start-Sleep -Milliseconds 300}
    }
    throw "$name timeout"
}
foreach($key in 'admin','storage','mysql','session'){
    if(!(Test-Path "$local/$key.txt")){[guid]::NewGuid().ToString('N')|Set-Content "$local/$key.txt" -Encoding ascii}
}
if(!(Test-Path "$local/data")){Push-Location $local;mysqld.exe --no-defaults --initialize-insecure --datadir=./data --log-error=init.err;Pop-Location}
Start-PreviewService db 15316 $local mysqld.exe '--no-defaults --standalone --datadir=./data --port=15316 --bind-address=127.0.0.1 --mysqlx=OFF --log-error=phase.err'
$dbpass=Get-Content "$local/mysql.txt"
if(!(Test-Path "$local/initialized")){
    $datadir=mysql.exe --no-defaults --host=127.0.0.1 --port=15316 -uroot -N -e "select @@datadir"
    if($datadir -notlike '*EysnterBlog-phase1*'){throw 'Wrong DB'}
    "ALTER USER 'root'@'localhost' IDENTIFIED BY '$dbpass'; CREATE DATABASE phase1 CHARACTER SET utf8mb4;"|mysql.exe --no-defaults --host=127.0.0.1 --port=15316 -uroot
    if($LASTEXITCODE){throw 'DB initialization failed'}
    New-Item "$local/initialized" -ItemType File|Out-Null
}
Start-PreviewService storage 19001 . node.exe 'storage.cjs'
$env:DATABASE_URL="mysql+pymysql://root:$dbpass@127.0.0.1:15316/phase3"
$env:MINIO_ENDPOINT='127.0.0.1:19001'
$env:MINIO_BUCKET_NAME='phase3-files'
$env:MINIO_ACCESS_KEY='phase1'
$env:MINIO_SECRET_KEY=Get-Content "$local/storage.txt"
$env:SECRET_KEY=Get-Content "$local/session.txt"
Start-PreviewService api 18001 backend $py '-m uvicorn preview:app --host 127.0.0.1 --port 18001'
$env:VITE_API_PROXY_TARGET='http://127.0.0.1:18001'
# Hidden Vite must stay up when the launching terminal closes stdin.
$oldCI=$env:CI
try {
    $env:CI='true'
    Start-PreviewService admin 15173 admin node.exe 'node_modules/vite/bin/vite.js --host 127.0.0.1 --port 15173 --strictPort'
} finally { $env:CI=$oldCI }
if(Test-Path web/dist-phase16/server/entry.mjs){
    $env:HOST='127.0.0.1'
    $env:PORT='13471'
    $env:ASTRO_NODE_LOGGING='disabled'
    Start-PreviewService web 13471 web 'C:/Users/ArixXue/AppData/Local/npm-cache/_npx/6c8cee3e279ffbe5/node_modules/node/bin/node.exe' 'dist-phase16/server/entry.mjs'
}




