@echo off
chcp 65001 >nul 2>&1
echo ========================================
echo   AI待办中心 - 启动诊断
echo ========================================
echo.

set "NODE=C:\Users\midoo\.workbuddy\binaries\node\versions\22.12.0\node.exe"
set "APP_DIR=C:\Users\midoo\WorkBuddy\2026-05-19-task-11\ai-todo-app"

cd /d "%APP_DIR%"
echo [1] 当前目录: %cd%

if exist "%NODE%" (
    echo [2] node.exe: 存在
) else (
    echo [2] node.exe: 不存在!
    goto :end
)

if exist "server.js" (
    echo [3] server.js: 存在
) else (
    echo [3] server.js: 不存在!
    goto :end
)

if exist "node_modules\express" (
    echo [4] node_modules: 存在
) else (
    echo [4] node_modules: 不存在!
    goto :end
)

echo.
echo [5] 测试 node 是否能运行...
"%NODE%" -e "console.log('Node版本:', process.version, '架构:', process.arch)"
if %errorlevel% neq 0 (
    echo [错误] node.exe 无法运行!
    goto :end
)

echo.
echo [6] 测试 better-sqlite3 模块...
"%NODE%" -e "try { require('better-sqlite3'); console.log('better-sqlite3: OK'); } catch(e) { console.log('better-sqlite3 错误:', e.message); }"
if %errorlevel% neq 0 (
    echo [警告] better-sqlite3 加载失败
)

echo.
echo [7] 启动服务...
"%NODE%" server.js

:end
echo.
pause
