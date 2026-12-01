@echo off
chcp 65001 >nul
start "" /b "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0프로그램\shared\launch-demo.ps1"
exit /b
