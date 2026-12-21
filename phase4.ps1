$ErrorActionPreference='Stop';$node='C:/Users/ArixXue/AppData/Local/npm-cache/_npx/6c8cee3e279ffbe5/node_modules/node/bin/node.exe';$env:HOST='127.0.0.1';$env:PORT='13472';$env:ASTRO_NODE_LOGGING='disabled'
if(Test-Path .local/memory4.csv){Copy-Item .local/memory4.csv .local/previous4.csv -Force;Set-Content .local/memory4.csv -Value '' -NoNewline}
$time=[Diagnostics.Stopwatch]::StartNew()
$web=Start-Process -FilePath $node -ArgumentList '--max-old-space-size=768 dist-phase3/server/entry.mjs' -WorkingDirectory (Resolve-Path web).Path -WindowStyle Hidden -PassThru -RedirectStandardError .local/phase4-web.err -RedirectStandardOutput .local/phase4-web.log
try{
$web.ProcessorAffinity=3
while(!$web.HasExited -and $time.ElapsedMilliseconds -lt 15000){try{$sock=[Net.Sockets.TcpClient]::new('127.0.0.1',13472);$sock.Dispose();break}catch{Start-Sleep -Milliseconds 40}}
if($web.HasExited){throw 'Failed startup'}
$time.ElapsedMilliseconds|Set-Content .local/cold4.txt
$load=Start-Process -FilePath $node -ArgumentList 'phase4.mjs' -WorkingDirectory $PWD -WindowStyle Hidden -PassThru -RedirectStandardError .local/phase4.err -RedirectStandardOutput .local/phase4.log
$net=netstat.exe -ano -p TCP
$ids=@($web.Id)+@(foreach($port in 18001,19001,15316,3088,3306){$line=$net -match ":$port\s+0\.0\.0\.0:0\s+\S+\s+\d+\s*$"|Select-Object -First 1;if(!$line){throw "Missing $port"};[int]($line.Trim() -split '\s+')[-1]})
while(!$load.HasExited){$values=foreach($id in $ids){[math]::Round((Get-Process -Id $id).WorkingSet64/1MB,1)};$values -join ','|Add-Content .local/memory4.csv;Start-Sleep -Milliseconds 250}
Get-Content .local/cold4.txt,.local/phase4.log;Get-Content .local/phase4.err -Tail 9
}finally{if(!$web.HasExited){$web.Kill()}}
