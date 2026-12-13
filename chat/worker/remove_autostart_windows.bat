@echo off
chcp 65001 >nul
setlocal

rem ---------------------------------------------------------------
rem  OFFICE CHAT 워커 - 로그인 시 자동 시작을 끕니다.
rem  시작프로그램 폴더의 office_chat_worker.vbs 만 지웁니다.
rem  지금 돌고 있는 워커는 워커 창에서 Ctrl+C 로 끝내거나 창을 닫아 주세요.
rem ---------------------------------------------------------------

set "TARGET=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\office_chat_worker.vbs"
echo.
if exist "%TARGET%" goto :remove
echo  [안내] 자동 시작 파일이 없습니다 - 이미 꺼져 있는 상태입니다.
echo         경로: %TARGET%
goto :quit

:remove
del "%TARGET%" >nul 2>&1
if exist "%TARGET%" goto :failed
echo  [완료] 자동 시작을 껐습니다. 다음 로그인부터 워커가 자동으로 켜지지 않습니다.
goto :quit

:failed
echo  [실패] 자동 시작 파일을 지우지 못했습니다: %TARGET%
echo         탐색기에서 그 파일을 직접 지워 주세요.

:quit
echo.
echo  지금 돌고 있는 워커를 끄려면 워커 창에서 Ctrl+C 를 누르거나 창을 닫아 주세요.
echo.
pause
endlocal
exit /b 0
