@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\vite\bin\vite.js" (
 call npm.cmd ci || goto failed
)
call npm.cmd run ai || goto failed
exit /b 0
:failed
pause
exit /b 1