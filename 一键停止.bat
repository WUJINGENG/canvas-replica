@echo off
setlocal enabledelayedexpansion
chcp 936 >nul
title CanvasReplica - 一键停止

rem ============================================================
rem  只停本项目端口上的进程（5300 前端 / 3001 后端），
rem  其它 Node 服务一律不碰。数据库不动（系统服务）。
rem  netstat 对同一进程会列出 IPv4/IPv6 两行，这里按 PID 去重。
rem ============================================================

set "STOPPED=0"

echo ==========================================
echo    CanvasReplica 一键停止
echo ==========================================
echo.

call :KILL_PORT 3001 "后端"
call :KILL_PORT 5300 "前端"

echo.
if "%STOPPED%"=="1" (
  echo 已停止。再启动请运行「一键启动.bat」。
) else (
  echo 没有需要停止的服务。
)
echo.
pause
exit /b

:KILL_PORT
set "PORT=%~1"
set "NAME=%~2"
set "FOUND="
set "LAST="
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
  if not "%%a"=="!LAST!" (
    set "LAST=%%a"
    set "FOUND=1"
    echo [停止] %NAME% PID=%%a
    taskkill /PID %%a /F >nul 2>&1
    set "STOPPED=1"
  )
)
if not defined FOUND echo [信息] %NAME% 没在运行 %PORT%
exit /b
