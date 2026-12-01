param([int]$Port=17868,[switch]$NoBrowser,[string]$RunDirectory='')
$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
if (!$RunDirectory) { $RunDirectory=Join-Path $projectRoot '.demo-run' }
$RunDirectory=[IO.Path]::GetFullPath($RunDirectory)
if (!$RunDirectory.StartsWith($projectRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw '실행 기록은 프로젝트 폴더 안에만 저장합니다.' }
$url='http://127.0.0.1:'+$Port
$hash=[Security.Cryptography.SHA256]::Create()
try { $projectId=([BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($projectRoot.ToLowerInvariant())))).Replace('-','').ToLowerInvariant() } finally { $hash.Dispose() }
function Test-DemoReady {
 try { $status=Invoke-RestMethod -Uri ($url+'/api/status') -TimeoutSec 2 -UseBasicParsing; return ($status.demo.projectId -eq $projectId) } catch { return $false }
}
$launchLock=New-Object Threading.Mutex($false,('Local\ContractDemo_'+$projectId+'_'+$Port))
$hasLock=$false
try {
 try { $hasLock=$launchLock.WaitOne(15000) } catch [Threading.AbandonedMutexException] { $hasLock=$true }
 if (!$hasLock) { throw '체험 프로그램을 시작하는 중입니다. 잠시 후 다시 눌러 주세요.' }
 if (!(Test-DemoReady)) {
  $candidates=@()
  $runtimeFile=Join-Path $projectRoot '.runtime-node.txt'
  if (Test-Path -LiteralPath $runtimeFile) { $candidates+=([IO.File]::ReadAllText($runtimeFile)).Trim() }
  $nodeCommand=Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCommand) { $candidates+=$nodeCommand.Source }
  $nodeExe=$null
  foreach ($candidate in ($candidates | Select-Object -Unique)) {
   if (!$candidate -or !(Test-Path -LiteralPath $candidate)) { continue }
   try { $versionString=(& $candidate -p 'process.versions.node' 2>$null | Select-Object -Last 1); if ($LASTEXITCODE -eq 0 -and [int]($versionString.Split('.')[0]) -ge 24) { $nodeExe=$candidate; break } } catch {}
  }
  if (!$nodeExe) { throw '이 PC의 실행 프로그램 경로를 찾지 못했습니다. Codex에서 실행 경로 수정을 요청해 주세요. 추가 설치는 하지 않습니다.' }
  New-Item -ItemType Directory -Path $RunDirectory -Force | Out-Null
  $demoScript=Join-Path $PSScriptRoot 'demo.cjs'
  $previousPort=$env:CONTRACT_DEMO_PORT
  try {
   $env:CONTRACT_DEMO_PORT=[string]$Port
   $nodeProcess=Start-Process -FilePath $nodeExe -ArgumentList ('"'+$demoScript+'"') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $RunDirectory 'demo.stdout.log') -RedirectStandardError (Join-Path $RunDirectory 'demo.stderr.log') -PassThru
  } finally { $env:CONTRACT_DEMO_PORT=$previousPort }
  $ready=$false
  for ($n=0;$n -lt 50;$n++) {
   if (Test-DemoReady) { $ready=$true; break }
   if ($nodeProcess.HasExited) { break }
   Start-Sleep -Milliseconds 200
  }
  if (!$ready -or $nodeProcess.HasExited) { if (!$nodeProcess.HasExited) { $nodeProcess.Kill() }; throw '체험 화면을 시작하지 못했습니다. 같은 주소의 다른 실행 창이 있는지 확인해 주세요.' }
  @{processId=$nodeProcess.Id;startedAt=$nodeProcess.StartTime.ToUniversalTime().ToString('o');executable=$nodeExe;script=$demoScript;port=$Port} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $RunDirectory 'instance.json') -Encoding UTF8
 }
 if (!$NoBrowser) { Start-Process -FilePath $url | Out-Null }
 if ($NoBrowser) { Write-Output ('READY '+$url) }
} catch {
 if ($NoBrowser) { throw }
 Add-Type -AssemblyName PresentationFramework
 [Windows.MessageBox]::Show($_.Exception.Message,'설계·감리 체험 실행') | Out-Null
 exit 1
} finally {
 if ($hasLock) { $launchLock.ReleaseMutex() }
 $launchLock.Dispose()
}
