@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>&1 || goto neednode
if not exist "node_modules\vite\bin\vite.js" (
  call npm.cmd ci || goto failed
)
if not exist ".models\bpe.vocab" (
  call npm.cmd run model || goto failed
)
call npm.cmd run dev -- --host 127.0.0.1 --open
if errorlevel 1 goto failed
exit /b 0
:neednode
echo Install Node.js 24 with npm, then reopen this launcher.
:failed
pause
exit /b 1
