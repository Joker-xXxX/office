@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title OFFICE CHAT WORKER
color 0E

echo ============================================================
echo   OFFICE CHAT WORKER  (Codex + Gemini)
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 goto :no_python

if defined GITHUB_TOKEN goto :run
if defined OFFICE_CHAT_TOKEN goto :run
if exist "token.txt" goto :run

echo [X] GitHub 토큰이 없습니다.
echo.
echo     이 폴더에 메모장으로 token.txt 파일을 만들고
echo     GitHub 토큰(github_pat_... 또는 ghp_...) 한 줄만 붙여넣으세요.
echo     (또는 PowerShell 에서:  $env:GITHUB_TOKEN="토큰")
echo.
pause
exit /b 1

:run
echo [i] 시작합니다. 끄려면 이 창에서 Ctrl+C 를 누르세요.
echo.
python office_worker.py %*
set CODE=%ERRORLEVEL%
echo.
echo [i] 워커 종료 (코드 %CODE%)
pause
exit /b %CODE%

:no_python
echo [X] python 명령을 찾지 못했습니다.
echo     Python 설치 후 "Add python.exe to PATH" 를 체크하세요.
pause
exit /b 1
