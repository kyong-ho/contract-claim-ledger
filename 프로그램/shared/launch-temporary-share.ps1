param([switch]$NoBrowser)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot));$run=Join-Path $root '.share-run';$sessionFile=Join-Path $run 'session.json'
New-Item -ItemType Directory -Path $run -Force | Out-Null
$nodeExe=$null
$runtimeFile=Join-Path $root '.runtime-node.txt'
if (Test-Path -LiteralPath $runtimeFile) { $nodeExe=([IO.File]::ReadAllText($runtimeFile)).Trim() }
if (!$nodeExe -or !(Test-Path -LiteralPath $nodeExe)) { $nodeExe=(Get-Command node -ErrorAction Stop).Source }
$version=& $nodeExe -p 'process.versions.node'
if ($LASTEXITCODE -ne 0 -or [int]($version.Split('.')[0]) -lt 24) { throw 'Node.js 24 이상 실행 경로를 확인해 주세요. 추가 설치는 하지 않습니다.' }
Set-Location -LiteralPath $root
function Protect-LocalFile([string]$filename) {
 $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 & icacls.exe $filename /inheritance:r /grant:r ('*'+$sid+':(F)') | Out-Null
 if($LASTEXITCODE -ne 0){throw '임시 비밀번호 파일의 접근 권한을 설정하지 못했습니다.'}
}
function Save-ProcessRecord($p,[string]$kind) { [ordered]@{processId=$p.Id;startedAt=$p.StartTime.ToUniversalTime().ToString('o');executable=$p.Path;project=$root}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $run ($kind+'-process.json')) -Encoding utf8 }
$alive=$false
try { $status=Invoke-RestMethod -Uri 'http://127.0.0.1:17869/api/status' -TimeoutSec 3; $saved=Get-Content -LiteralPath $sessionFile -Raw -Encoding UTF8|ConvertFrom-Json; $alive=!!$status.temporaryShare -and ([datetimeoffset]$status.temporaryShare.expiresAt).UtcDateTime -gt [datetime]::UtcNow -and $status.temporaryShare.expiresAt -eq $saved.expiresAt } catch {}
if($alive){try{$tunnel=Get-Content -LiteralPath (Join-Path $run 'tunnel-process.json') -Raw -Encoding UTF8|ConvertFrom-Json;$tp=Get-Process -Id $tunnel.processId -ErrorAction Stop;$expectedTime=if($tunnel.startedAt -is [datetime]){$tunnel.startedAt.ToUniversalTime().ToString('o')}else{[string]$tunnel.startedAt};$alive=$tp.Path -eq $tunnel.executable -and $tp.StartTime.ToUniversalTime().ToString('o') -eq $expectedTime}catch{$alive=$false}}
if (!$alive) {
 if ((Test-Path -LiteralPath (Join-Path $run 'server-process.json')) -or (Test-Path -LiteralPath (Join-Path $run 'tunnel-process.json'))) { & (Join-Path $PSScriptRoot 'stop-temporary-share.ps1') }
 $ssh=(Get-Command ssh.exe -ErrorAction Stop).Source;$keyscan=(Get-Command ssh-keyscan.exe -ErrorAction Stop).Source
 Write-Host '암호화된 임시 연결을 준비합니다. 추가 설치·공유기 설정은 하지 않습니다.'
 $keys=& $keyscan -T 8 -t ed25519 localhost.run 2>$null
 $verified=@()
 foreach ($line in $keys) { if ($line -notmatch ' ssh-ed25519 ') { continue }; $parts=$line.Split(' ');$raw=[Convert]::FromBase64String($parts[2]);$hash=[Security.Cryptography.SHA256]::Create();try{$fp='SHA256:'+([Convert]::ToBase64String($hash.ComputeHash($raw))).TrimEnd('=')}finally{$hash.Dispose()};if($fp -ne 'SHA256:pG6qrBxubYfWa1Zadu/V0NUgjEDiBds/7e2xzte/QNM'){throw '공식 연결 서버 키가 달라 중단했습니다.'};$verified+=$line }
 if (!$verified.Count) { throw '임시 연결 서버에 접속하지 못했습니다.' }
 [IO.File]::WriteAllText((Join-Path $run 'known_hosts'),($verified -join "`n")+"`n",(New-Object Text.UTF8Encoding($false)));[IO.File]::WriteAllText((Join-Path $run 'ssh_config'),'')
 $argsList=@('-T','-F','.share-run/ssh_config','-o','UserKnownHostsFile=.share-run/known_hosts','-o','GlobalKnownHostsFile=.share-run/known_hosts','-o','StrictHostKeyChecking=yes','-o','HostKeyAlgorithms=ssh-ed25519','-o','IdentitiesOnly=yes','-o','IdentityFile=none','-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ServerAliveInterval=30','-o','ServerAliveCountMax=3','-R','80:127.0.0.1:17869','nokey@localhost.run','--','--output','json')
 $p=Start-Process -FilePath $ssh -ArgumentList $argsList -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $run 'tunnel.stdout.log') -RedirectStandardError (Join-Path $run 'tunnel.stderr.log') -PassThru;Save-ProcessRecord $p 'tunnel'
 $address=$null
 for($i=0;$i -lt 160;$i++){if ($p.HasExited){throw '임시 연결이 종료됐습니다. tunnel.stderr.log를 확인하세요.'};try{$events=Get-Content -LiteralPath (Join-Path $run 'tunnel.stdout.log') -Encoding UTF8|ForEach-Object{try{$_|ConvertFrom-Json}catch{}};$address=($events|Where-Object{$_.type -eq 'run.localhost.tunnel.registered'}|Select-Object -Last 1).data.address}catch{};if($address){break};Start-Sleep -Milliseconds 250}
 if (!$address -or $address -notmatch '^[-a-z0-9.]+\.(lhr\.life|localhost\.run)$') { throw '공유 주소를 확인하지 못했습니다. 종료 파일로 임시 연결을 끝낸 후 다시 시작하세요.' }
 & $nodeExe 'shared/temporary-share.cjs' '--prepare' '.share-run/session.json' ('https://'+$address);if($LASTEXITCODE -ne 0){throw '임시 계정 정보를 준비하지 못했습니다.'};Protect-LocalFile $sessionFile
 $server=Start-Process -FilePath $nodeExe -ArgumentList @('shared/temporary-share.cjs','.share-run/session.json') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $run 'server.stdout.log') -RedirectStandardError (Join-Path $run 'server.stderr.log') -PassThru;Save-ProcessRecord $server 'server'
 for($i=0;$i -lt 40;$i++){try{$status=Invoke-RestMethod -Uri 'http://127.0.0.1:17869/api/status' -TimeoutSec 1;if($status.temporaryShare){$alive=$true;break}}catch{};Start-Sleep -Milliseconds 250}
 if(!$alive){throw '공유 프로그램 실행을 확인하지 못했습니다.'}
}
& $nodeExe 'shared/share-info.cjs';if($LASTEXITCODE -ne 0){throw '접속 안내 파일을 만들지 못했습니다.'}
$info=Join-Path $run '접속정보.html';Protect-LocalFile $info
$current=Get-Content -LiteralPath $sessionFile -Raw -Encoding UTF8|ConvertFrom-Json
Write-Host ('공유 주소: '+$current.publicOrigin);Write-Host '계정과 임시 비밀번호는 접속 안내에 있습니다. 이 PC는 켜 두세요.'
if(!$NoBrowser){Start-Process -FilePath $info}
