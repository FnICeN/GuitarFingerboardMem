@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22.12 or later.
  pause
  exit /b 1
)
if not exist "node_modules\vite\package.json" (
  call npm.cmd ci --registry=https://registry.npmjs.org
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node scripts/start.mjs
if errorlevel 1 pause
