@echo off
chcp 65001 >nul 2>&1
cd /d "C:\Users\midoo\WorkBuddy\2026-05-19-task-11\ai-todo-app"

echo.
echo ========================================
echo   AI Todo Center - Starting...
echo ========================================
echo.

REM Check node.exe
set "NODE_PATH=C:\Users\midoo\.workbuddy\binaries\node\versions\22.12.0\node.exe"
if not exist "%NODE_PATH%" (
    echo [ERROR] Node not found: %NODE_PATH%
    echo.
    echo Trying system node...
    where node >nul 2>&1
    if %errorlevel% == 0 (
        echo [OK] Found system node
        set "NODE_PATH=node"
    ) else (
        echo [ERROR] Node.js not installed.
        echo Please install Node.js: https://nodejs.org/
        pause
        exit /b 1
    )
)

echo [CHECK] node: %NODE_PATH%
echo.

REM Check server.js
if not exist "server.js" (
    echo [ERROR] server.js not found in current directory
    echo Current dir: %cd%
    pause
    exit /b 1
)
echo [CHECK] server.js: OK

REM Check node_modules
if not exist "node_modules\express" (
    echo [INFO] node_modules not found, installing...
    "%NODE_PATH%" npm install
    if %errorlevel% neq 0 (
        echo [ERROR] npm install failed
        pause
        exit /b 1
    )
)
echo [CHECK] node_modules: OK

REM Check .env
if not exist ".env" (
    echo [WARN] .env file missing, AI features will NOT work
) else (
    echo [CHECK] .env: OK
)

echo.
echo ========================================
echo   Starting server...
echo   Visit: http://localhost:3001
echo   Press Ctrl+C to stop
echo ========================================
echo.

"%NODE_PATH%" server.js

echo.
echo [Server stopped]
pause
