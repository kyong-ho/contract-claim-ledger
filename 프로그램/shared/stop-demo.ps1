param([string]$RunDirectory='')
$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
if (!$RunDirectory) { $RunDirectory=Join-Path $projectRoot '.demo-run' }
$RunDirectory=[IO.Path]::GetFullPath($RunDirectory)
if (!$RunDirectory.StartsWith($projectRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw '실행 기록 경로를 확인하세요.' }
$stateFile=Join-Path $RunDirectory 'instance.json'
if (!(Test-Path -LiteralPath $stateFile)) { exit 0 }
$state=Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
$recordedStarted=if ($state.startedAt -is [datetime]) { $state.startedAt.ToUniversalTime().ToString('o') } elseif ($state.startedAt -is [datetimeoffset]) { $state.startedAt.UtcDateTime.ToString('o') } else { [string]$state.startedAt }
$nodeProcess=Get-Process -Id $state.processId -ErrorAction SilentlyContinue
if ($nodeProcess) {
 $command=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$state.processId)
 $expectedScript=Join-Path $PSScriptRoot 'demo.cjs'
 if ($nodeProcess.StartTime.ToUniversalTime().ToString('o') -ne $recordedStarted -or $nodeProcess.Path -ne $state.executable -or $state.script -ne $expectedScript -or $command.CommandLine -notmatch [regex]::Escape($expectedScript)) { throw '이 실행 파일이 시작한 체험 프로그램인지 확인되지 않아 종료하지 않았습니다.' }
 Stop-Process -Id $nodeProcess.Id
}
Remove-Item -LiteralPath $stateFile
