@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "CONTRACT_NODE=node"
if exist "%~dp0.runtime-node.txt" for /f "usebackq delims=" %%N in ("%~dp0.runtime-node.txt") do set "CONTRACT_NODE=%%N"
echo 개발 확인 주소: http://127.0.0.1:17866
"%CONTRACT_NODE%" shared\server.cjs
pause
