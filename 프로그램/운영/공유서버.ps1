param([switch]$CheckOnly,[string]$ConfigFile)
$ErrorActionPreference='Stop'
try {
 $projectRoot=Split-Path -Parent $PSScriptRoot
 $configFile=if ($ConfigFile) { $ConfigFile } else { Join-Path $PSScriptRoot '공유서버설정.json' }
 $config=Get-Content -LiteralPath $configFile -Raw -Encoding UTF8 | ConvertFrom-Json
 $nodeExe=[string]$config.NodeCommand
 if (!$nodeExe) { $nodeExe='node' }
 $nodeVersion=& $nodeExe -p 'process.versions.node'
 if ($LASTEXITCODE -ne 0 -or [int]($nodeVersion.Split('.')[0]) -lt 24) { throw '회사 서버에서 Node.js 24 이상 실행 경로를 확인해 주세요. 이 도구는 프로그램을 설치하지 않습니다.' }
 $checked=& $nodeExe (Join-Path $projectRoot 'shared/runtime-config.cjs') $configFile
 if ($LASTEXITCODE -ne 0) { throw '위 설정 오류를 고친 뒤 다시 실행하세요.' }
 $runtime=$checked | ConvertFrom-Json
 Write-Host ('외부 접속 주소: '+$runtime.publicOrigin)
 Write-Host ('내부 연결 주소: http://127.0.0.1:'+$runtime.port)
 Write-Host ('공용 저장 폴더: '+$runtime.dataDirectory)
 if ($CheckOnly) { Write-Host '실행 설정 확인 완료. 서버 실행·네트워크 연결·폴더 생성은 하지 않았습니다.'; exit 0 }
 $previous=@{}
 foreach ($name in @('HOST','PORT','PUBLIC_ORIGIN','CONTRACT_DATA_DIR')) { $previous[$name]=[Environment]::GetEnvironmentVariable($name,'Process') }
 try {
  $env:HOST='127.0.0.1';$env:PORT=[string]$runtime.port;$env:PUBLIC_ORIGIN=[string]$runtime.publicOrigin;$env:CONTRACT_DATA_DIR=[string]$runtime.dataDirectory
  Write-Host '종료할 때는 Ctrl+C를 누르세요. 외부 HTTPS 연결은 회사 서버 담당자가 구성해야 합니다.'
  & $nodeExe (Join-Path $projectRoot 'shared/server.cjs')
  $serverExit=$LASTEXITCODE
 } finally { foreach ($name in $previous.Keys) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') } }
 exit $serverExit
} catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }
