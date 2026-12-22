@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
where node.exe >nul 2>nul
if errorlevel 1 (
  for /f "usebackq delims=" %%D in (`powershell -NoProfile -Command "Get-AppxPackage OpenAI.CodexPrimaryRuntime* | Sort-Object Version -Descending | Select-Object -First 1 -ExpandProperty InstallLocation"`) do set "PATH=%%D\dependencies\node\bin;%PATH%"
)
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS from https://nodejs.org and restart.
  pause
  exit /b 1
)
node run.cjs
set "rc=%ERRORLEVEL%"
pause
exit /b %rc%
