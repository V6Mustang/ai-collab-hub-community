@echo off
setlocal
set "AI_HUB_LANG=en"
set "nodeExe=%ProgramFiles%\nodejs\node.exe"
if defined ProgramW6432 set "nodeExe=%ProgramW6432%\nodejs\node.exe"
if not exist "%nodeExe%" (
  echo Install Node.js 24 or later for Windows x64 from https://nodejs.org/
  echo For a custom Node.js path, run node launcher.cjs Open in this folder.
  pause
  exit /b 1
)
"%nodeExe%" "%~dp0launcher.cjs" Open
if errorlevel 1 (
  pause
  exit /b 1
)
exit /b 0
