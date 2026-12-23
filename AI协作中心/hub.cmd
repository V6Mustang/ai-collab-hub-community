@echo off
setlocal
set "nodeExe=%ProgramFiles%\nodejs\node.exe"
if defined ProgramW6432 set "nodeExe=%ProgramW6432%\nodejs\node.exe"
if not exist "%nodeExe%" (
  echo Please run node agent-cli.cjs in this directory with Node.js 24 or later.
  exit /b 1
)
"%nodeExe%" "%~dp0agent-cli.cjs" %*
exit /b %errorlevel%
