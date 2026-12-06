@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies...
  call pnpm install
  if errorlevel 1 (
    echo Failed to install dependencies.
    pause
    exit /b 1
  )
)

echo Starting 三国策略 dev server...
call pnpm dev --open
if errorlevel 1 (
  echo Dev server exited with an error.
  pause
  exit /b 1
)
