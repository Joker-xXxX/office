@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title OFFICE CHAT WORKER (자동 재시작)
color 0E

rem ---------------------------------------------------------------
rem  OFFICE CHAT 워커 상시 구동 - Windows (집 PC)
rem  워커가 끝나면(오류·크래시·Ctrl+C) 5초 뒤 자동으로 다시 켭니다.
rem
rem  사용법
rem    · 한 번 켜 두기  : run_forever_worker.bat 더블클릭
rem    · 로그인 시 자동 : setup_autostart_windows.bat 을 딱 한 번 실행
rem    · 자동 시작 해제 : remove_autostart_windows.bat
rem
rem  · 이미 워커가 돌고 있으면 워커가 종료 코드 3 으로 끝나고,
rem    이 창도 재시작하지 않고 안내만 남기고 끝납니다(같은 댓글에 두 번 답하지 않게).
rem  · 이 창을 닫으면 자동 재시작도 멈춥니다(워커는 Ctrl+C 로 끝납니다).
rem ---------------------------------------------------------------

set "PYTHON=python"
if exist ".venv\Scripts\python.exe" set "PYTHON=.venv\Scripts\python.exe"
if "%RESTART_SECONDS%"=="" set "RESTART_SECONDS=5"
rem 재시작 간격이 숫자가 아니면 5초로 - timeout 이 매번 실패해 창이 빙빙 도는 것을 막는다
echo %RESTART_SECONDS%| findstr /r "^[0-9][0-9]*$" >nul 2>&1
if errorlevel 1 set "RESTART_SECONDS=5"

if not exist "office_worker.py" goto :no_worker
where python >nul 2>nul
if errorlevel 1 if not exist "%PYTHON%" goto :no_python

if defined GITHUB_TOKEN goto :begin
if defined OFFICE_CHAT_TOKEN goto :begin
if exist "token.txt" goto :begin
goto :no_token

:begin
echo ============================================================
echo   OFFICE CHAT WORKER · 상시 구동 (자동 재시작)
echo ============================================================
echo   워커가 끝나면 %RESTART_SECONDS%초 뒤 다시 켭니다.
echo   완전히 끄려면 이 창을 닫으세요.
echo.

:loop
echo [%date% %time%] 워커 실행
"%PYTHON%" office_worker.py %*
set "CODE=%ERRORLEVEL%"

rem 3 = 이미 다른 워커가 실행 중(worker.lock). 이때는 재시작하지 않는다.
if "%CODE%"=="3" goto :already_running

echo [%date% %time%] 워커 종료 (코드 %CODE%) - %RESTART_SECONDS%초 뒤 다시 켭니다. >> worker.log
echo [%date% %time%] 워커 종료 (코드 %CODE%) - %RESTART_SECONDS%초 뒤 다시 켭니다.
timeout /t %RESTART_SECONDS% /nobreak >nul 2>&1
if errorlevel 1 ping -n %RESTART_SECONDS% 127.0.0.1 >nul 2>&1
goto :loop

:already_running
echo [%date% %time%] 이미 실행 중인 워커가 있어 재시작하지 않고 끝냅니다. >> worker.log
echo.
echo [안내] 이미 워커가 실행 중입니다 (worker.lock).
echo        같은 댓글에 두 번 답하지 않도록 이 창은 재시작하지 않고 끝냅니다.
echo        지금 떠 있는 워커 창을 쓰시면 됩니다.
timeout /t 10 /nobreak >nul 2>&1
exit /b 3

:no_worker
echo [X] office_worker.py 를 찾지 못했습니다.
echo     이 파일(run_forever_worker.bat)을 chat\worker 폴더에서 실행했는지 확인하세요.
echo     이 창은 30초 뒤 닫힙니다.
timeout /t 30 /nobreak >nul 2>&1
if errorlevel 1 ping -n 31 127.0.0.1 >nul 2>&1
exit /b 1

:no_python
echo [X] python 명령을 찾지 못했습니다.
echo     Python 설치 후 "Add python.exe to PATH" 를 체크하세요.
echo     또는 이 폴더에 .venv\Scripts\python.exe 가 있는지 확인하세요.
echo     이 창은 30초 뒤 닫힙니다.
timeout /t 30 /nobreak >nul 2>&1
if errorlevel 1 ping -n 31 127.0.0.1 >nul 2>&1
exit /b 1

:no_token
echo [X] GitHub 토큰이 없습니다.
echo.
echo     이 폴더에 메모장으로 token.txt 파일을 만들고
echo     GitHub 토큰(github_pat_... 또는 ghp_...) 한 줄만 붙여넣으세요.
echo     (또는 PowerShell 에서:  $env:GITHUB_TOKEN="토큰")
echo.
echo     이 창은 30초 뒤 닫힙니다.
timeout /t 30 /nobreak >nul 2>&1
if errorlevel 1 ping -n 31 127.0.0.1 >nul 2>&1
exit /b 1
