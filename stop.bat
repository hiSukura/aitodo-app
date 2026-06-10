@echo off
echo Stopping AI Todo App (port 3001)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :3001') do (
    taskkill /PID %%a /F >nul 2>&1
    echo Process %%a killed.
)
echo Done.
pause
