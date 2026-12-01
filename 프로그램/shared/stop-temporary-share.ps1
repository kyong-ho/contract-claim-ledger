$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$run=Join-Path $root '.share-run'
foreach ($kind in @('tunnel','server')) {
 $file=Join-Path $run ($kind+'-process.json')
 if (!(Test-Path -LiteralPath $file)) { continue }
 $record=Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json
 $p=Get-Process -Id $record.processId -ErrorAction SilentlyContinue
 if ($p) {
  $started=if ($record.startedAt -is [datetime]) { $record.startedAt.ToUniversalTime().ToString('o') } else { [string]$record.startedAt }
  $command=(Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$record.processId)).CommandLine
  $expected=if ($kind -eq 'tunnel') { 'nokey@localhost.run' } else { 'shared/temporary-share.cjs' }
  if ($p.StartTime.ToUniversalTime().ToString('o') -ne $started -or $p.Path -ne $record.executable -or $command -notmatch [regex]::Escape($expected)) { throw '이 프로그램이 실행한 임시 공유인지 확인되지 않아 종료하지 않았습니다.' }
  Stop-Process -Id $p.Id
 }
 Remove-Item -LiteralPath $file
}
foreach ($name in @('session.json','접속정보.html')) { $file=Join-Path $run $name; if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file } }
Write-Host '외부 임시 공유를 종료했습니다. 기존 PC 체험과 실제 저장소는 변경하지 않았습니다.'
