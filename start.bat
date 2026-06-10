@echo off
set NODE=C:\Users\midoo\.workbuddy\binaries\node\versions\22.12.0\node.exe
set APPDIR=C:\Users\midoo\WorkBuddy\2026-05-19-task-11\ai-todo-app

cd /d "%APPDIR%"

if not exist "%NODE%" (
    echo [ERROR] node.exe not found
    pause
    exit /b
)

if not exist "server.js" (
    echo [ERROR] server.js not found
    pause
    exit /b
)

if not exist "node_modules\express" (
    echo [ERROR] node_modules missing
    pause
    exit /b
)

echo.
echo =========================================
echo   AI Todo App Starting...
echo =========================================
echo.
echo Visit: http://localhost:3001
echo Press Ctrl+C to stop
echo.

"%NODE%" server.js

echo.
echo [Server stopped]
pause
