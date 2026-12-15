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
rem  数据库由 Windows 服务 postgresql-x64-18 托管，
rem  数据目录与服务相同：D:\PostgreSQL\data。
rem  只在 5432 没在听时 net start；不再用当前用户的 pg_ctl start，
rem  避免和服务抢同一份数据目录，也避免关机时进程被硬杀、下次崩溃恢复。
rem ============================================================

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
if not defined COSTPRO_BACKEND_V2 set "COSTPRO_BACKEND_V2=%ROOT%\..\CostPro-Backend-V2"
set "PGSVC=postgresql-x64-18"
set "PGDATA=D:\PostgreSQL\data"
set "PGCTL=D:\PostgreSQL\bin\pg_ctl.exe"
set "PGISREADY=D:\PostgreSQL\bin\pg_isready.exe"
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
echo 关闭弹出的两个黑窗口 = 停止前后端（也可以用「一键停止.bat」）。
echo 数据库由系统服务托管，关这两个窗口不会停库。
start http://127.0.0.1:%FE_PORT%
echo.
echo （本窗口可以关掉）
pause
exit /b


rem ===== 1. PostgreSQL（5432）=====
:ENSURE_PG
set "PGREADY="
rem pg_isready 才分得清"端口在监听"和"真的能连"：恢复模式下端口也会监听，但会拒绝连接（57P03）。
call :PG_ACCEPTING
if defined PGOK (
  set "PGREADY=1"
  echo [跳过] 数据库已就绪 5432
  exit /b
)
call :PORT_UP 5432
if defined PORTUP (
  echo [等待] 5432 已在监听，但数据库还在启动或恢复中，等它就绪...
) else (
  echo [检查] 数据库没在跑，尝试用 Windows 服务 %PGSVC% 拉起 ...
  net start %PGSVC% >nul 2>&1
  if errorlevel 1 (
    echo [检查] 需要管理员权限，会弹一下授权框...
    powershell -NoProfile -Command "Start-Process -FilePath net -ArgumentList 'start','%PGSVC%' -Verb RunAs -Wait" >nul 2>&1
  )
)
call :WAIT_PG 60
if defined PGOK (
  set "PGREADY=1"
  echo [完成] 数据库已就绪，可以连接
  exit /b
)
echo [错误] 等了 60 秒，数据库仍不接受连接，已跳过启动后端，否则后端会因连不上数据库而退出。
echo     请用管理员 PowerShell 执行：
echo       Restart-Service %PGSVC%
echo     再用下面命令确认显示 accepting connections，然后重新双击本脚本：
echo       "%PGISREADY%" -h 127.0.0.1 -p 5432
echo     若 5432 被旧的用户会话 postgres 占着，先停掉再启动服务：
echo       "%PGCTL%" stop -D "%PGDATA%" -m fast
echo       net start %PGSVC%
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

rem ===== 工具：数据库是不是真的能连上（用 pg_isready，没有它就退回只看端口），结果在 PGOK =====
:PG_ACCEPTING
set "PGOK="
if exist "%PGISREADY%" (
  "%PGISREADY%" -h 127.0.0.1 -p 5432 -t 3 >nul 2>&1
  if not errorlevel 1 set "PGOK=1"
) else (
  call :PORT_UP 5432
  if defined PORTUP set "PGOK=1"
)
exit /b


rem ===== 工具：等数据库能连上：%1=最多等待秒数，每秒探测一次，结果在 PGOK =====
:WAIT_PG
set "PGOK="
for /l %%i in (1,1,%1) do (
  if not defined PGOK (
    call :PG_ACCEPTING
    if not defined PGOK ping -n 2 127.0.0.1 >nul
  )
)
exit /b
