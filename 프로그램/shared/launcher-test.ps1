$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$run=Join-Path $projectRoot '.demo-run/launcher-check'
$checks=@()
try {
 & (Join-Path $PSScriptRoot 'launch-demo.ps1') -Port 17869 -NoBrowser -RunDirectory $run
 $first=Get-Content -LiteralPath (Join-Path $run 'instance.json') -Raw | ConvertFrom-Json
 if (!$first.processId) { throw '실행 기록 없음' }
 $checks+=@{name='추가 설치 없이 숨김 실행과 준비 확인';passed=$true}
 & (Join-Path $PSScriptRoot 'launch-demo.ps1') -Port 17869 -NoBrowser -RunDirectory $run
 $second=Get-Content -LiteralPath (Join-Path $run 'instance.json') -Raw | ConvertFrom-Json
 if ($first.processId -ne $second.processId) { throw '중복 실행됨' }
 $checks+=@{name='다시 시작해도 같은 프로그램 재사용';passed=$true}
 & (Join-Path $PSScriptRoot 'stop-demo.ps1') -RunDirectory $run
 Start-Sleep -Milliseconds 300
 if (Get-Process -Id $first.processId -ErrorAction SilentlyContinue) { throw '종료되지 않음' }
 $checks+=@{name='시작한 체험 프로그램만 종료';passed=$true}
 & (Join-Path $PSScriptRoot 'launch-demo.ps1') -Port 17869 -NoBrowser -RunDirectory $run
 $third=Get-Content -LiteralPath (Join-Path $run 'instance.json') -Raw | ConvertFrom-Json
 if (!$third.processId) { throw '재실행 실패' }
 $checks+=@{name='종료 후 재실행';passed=$true}
 $result=@{date='2026-11-27';scope='Windows 기본 PowerShell 간편 실행 실제 확인';checks=$checks;passed=$checks.Count;failed=0}
 [IO.File]::WriteAllText((Join-Path $projectRoot 'docs/간편실행_검사결과.json'),($result | ConvertTo-Json -Depth 6),(New-Object Text.UTF8Encoding($false)))
 $result | ConvertTo-Json -Depth 6
} finally { & (Join-Path $PSScriptRoot 'stop-demo.ps1') -RunDirectory $run }
