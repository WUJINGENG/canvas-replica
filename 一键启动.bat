@echo off
setlocal enabledelayedexpansion
chcp 936 >nul
title CanvasReplica - 一键启动

rem ============================================================
rem  CanvasReplica 一键启动（结构照 CanvasStudio 的「一键启动.bat」）
rem  路径全部从本脚本位置推导，整个文件夹可以随便挪。
rem  后端路径可用环境变量 COSTPRO_BACKEND_V2 覆盖。
rem  端口：前端 5300 / 后端 3001 / 数据库 5432
rem
rem  数据库启动顺序：先试 pg_ctl（不需要管理员，不弹 UAC），
rem  失败再试系统服务（会弹一次 UAC 授权框）。
rem ============================================================

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
if not defined COSTPRO_BACKEND_V2 set "COSTPRO_BACKEND_V2=%ROOT%\..\CostPro-Backend-V2"
set "PGSVC=postgresql-x64-18"
set "PGDATA=D:\PostgreSQL\data"
set "PGCTL=D:\PostgreSQL\bin\pg_ctl.exe"
set "FE_PORT=5300"
set "BE_PORT=3001"

echo ==========================================
echo    CanvasReplica 一键启动
echo ==========================================
echo   前端 : %ROOT%   (端口 %FE_PORT%)
echo   后端 : %COSTPRO_BACKEND_V2%   (端口 %BE_PORT%)
echo.

call :ENSURE_PG
echo.
call :ENSURE_BACKEND
echo.
call :ENSURE_FRONTEND
echo.

rem 等后端就绪再开浏览器（首次启动后端要建表，慢几秒）
if defined PGREADY call :WAIT_PORT %BE_PORT% 20

echo 启动完成，浏览器稍后自动打开。
echo 关闭弹出的两个黑窗口 = 停止服务（也可以用「一键停止.bat」）。
start http://127.0.0.1:%FE_PORT%
echo.
echo （本窗口可以关掉）
pause
exit /b


rem ===== 1. PostgreSQL（5432）=====
:ENSURE_PG
set "PGREADY="
call :PORT_UP 5432
if defined PORTUP (
  set "PGREADY=1"
  echo [跳过] 数据库已在运行 5432
  exit /b
)
if not exist "%PGCTL%" (
  echo [警告] 找不到 pg_ctl：%PGCTL%
  goto :PG_BY_SERVICE
)
echo [启动] 数据库没起，用 pg_ctl 拉起（无需管理员）...
"%PGCTL%" start -D "%PGDATA%" -w -t 30 >nul 2>&1
call :WAIT_PORT 5432 15
if defined PORTUP (
  set "PGREADY=1"
  echo [完成] 数据库已启动
  exit /b
)

:PG_BY_SERVICE
echo [启动] 改试系统服务 %PGSVC%（会弹一次授权框）...
powershell -NoProfile -Command "Start-Process -FilePath net -ArgumentList 'start','%PGSVC%' -Verb RunAs -Wait" >nul 2>&1
call :WAIT_PORT 5432 20
if defined PORTUP (
  set "PGREADY=1"
  echo [完成] 数据库已启动
  exit /b
)
echo [警告] 数据库自动启动失败。手动开：Win+R 输入 services.msc，找到 %PGSVC% 点启动。
exit /b


rem ===== 2. 后端（3001）=====
:ENSURE_BACKEND
call :PORT_UP %BE_PORT%
if defined PORTUP (
  echo [跳过] 后端已在运行 http://127.0.0.1:%BE_PORT%
  exit /b
)
if not defined PGREADY (
  echo [跳过] 后端不启动 —— 数据库没就绪，起了也会崩。
  exit /b
)
if not exist "%COSTPRO_BACKEND_V2%\package.json" (
  echo [跳过] 找不到后端目录：%COSTPRO_BACKEND_V2%
  exit /b
)
echo [启动] 后端 ^(端口 %BE_PORT%^)
start "CanvasReplica-后端 :%BE_PORT%" cmd /k "cd /d "%COSTPRO_BACKEND_V2%" && npm start"
exit /b


rem ===== 3. 前端（5300）=====
rem package.json 的 dev 是默认端口，这里显式传 5300，和平时手动启动一致。
:ENSURE_FRONTEND
call :PORT_UP %FE_PORT%
if defined PORTUP (
  echo [跳过] 前端已在运行 http://127.0.0.1:%FE_PORT%
  exit /b
)
echo [启动] 前端 ^(端口 %FE_PORT%^)
start "CanvasReplica-前端 :%FE_PORT%" cmd /k "cd /d "%ROOT%" && npm run dev -- --host 127.0.0.1 --port %FE_PORT% --strictPort"
exit /b


rem ===== 工具：端口是否在监听（结果放 PORTUP）=====
:PORT_UP
set "PORTUP="
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%~1 " ^| findstr "LISTENING"') do set "PORTUP=1"
exit /b


rem ===== 工具：等端口就绪（%1=端口 %2=次数，结果放 PORTUP）=====
:WAIT_PORT
set "PORTUP="
for /l %%i in (1,1,%2) do (
  if not defined PORTUP (
    call :PORT_UP %1
    if not defined PORTUP ping -n 2 127.0.0.1 >nul
  )
)
exit /b
