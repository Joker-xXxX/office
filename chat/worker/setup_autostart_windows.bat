@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem ---------------------------------------------------------------
rem  OFFICE CHAT 워커 - PC에 로그인하면 자동으로 켜지게 등록합니다.
rem  관리자 권한 없이 현재 사용자의 시작프로그램 폴더에
rem  office_chat_worker.vbs 를 만들어 두는 방식입니다.
rem
rem  사용법: setup_autostart_windows.bat 더블클릭 (딱 한 번)
rem
rem  · 등록되는 것은 run_forever_worker.bat 이라, 워커가 꺼지면 5초 뒤 스스로 다시 켜집니다.
rem  · 로그인만 하면 다시 뜨므로 PC를 재부팅해도 계속 돕니다(화면 잠금은 상관없음).
rem  · 워커 창은 최소화 상태로 뜹니다(작업 표시줄에서 확인 가능).
rem  · 해제: remove_autostart_windows.bat
rem ---------------------------------------------------------------

echo.
echo  [OFFICE CHAT] 로그인 시 자동 시작을 설정합니다 (관리자 권한 필요 없음)
echo.

if not exist "run_forever_worker.bat" goto :no_runner
if not exist "autostart\office_chat_worker.vbs" goto :no_template

if exist "token.txt" goto :register
if defined GITHUB_TOKEN goto :register
if defined OFFICE_CHAT_TOKEN goto :register
echo  [!] 아직 token.txt 가 없습니다.
echo      등록은 그대로 진행합니다.
echo      자동 시작 때 토큰이 없으면 워커 창이 안내만 띄우고 멈춥니다.
echo      이 폴더(chat\worker)에 token.txt 를 만들고 토큰 한 줄을 넣어 두면
echo      다음 로그인부터 정상으로 돕니다.
echo.

:register
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; try { $d=[Environment]::GetFolderPath('Startup'); $src='%~dp0autostart\office_chat_worker.vbs'; $dst=Join-Path $d 'office_chat_worker.vbs'; $text=[IO.File]::ReadAllText($src).Replace('__WORKER_DIR__','%~dp0'); [IO.File]::WriteAllText($dst,$text); if (Test-Path $dst) { Write-Host ('OK ' + $dst); exit 0 } else { exit 1 } } catch { Write-Host ('FAIL ' + $_.Exception.Message); exit 1 }"
if errorlevel 1 goto :failed

echo.
echo  [완료] 이제 PC에 로그인하면 워커가 자동으로 켜집니다 (창은 최소화).
echo    - 지금 바로 켜려면 run_forever_worker.bat 을 더블클릭하세요
echo    - 워커가 꺼지면 5초 뒤 스스로 다시 켜집니다
echo    - 자동 시작을 끄려면 remove_autostart_windows.bat
goto :quit

:no_runner
echo  [실패] run_forever_worker.bat 이 이 폴더에 없습니다.
echo         chat\worker 폴더 안에서 실행했는지 확인해 주세요.
goto :quit

:no_template
echo  [실패] autostart\office_chat_worker.vbs 가 없습니다.
echo         파일이 지워졌다면 git pull 로 다시 받아 주세요.
goto :quit

:failed
echo.
echo  [안내] 자동 등록에 실패했습니다. 직접 넣어도 됩니다.
echo    1) 탐색기 주소창에 붙여넣기:  %APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
echo    2) 이 폴더의 autostart\office_chat_worker.vbs 를 그 폴더로 복사
echo    3) 복사한 파일을 메모장으로 열어 __WORKER_DIR__ 를 아래 경로로 바꾸기
echo       %~dp0

:quit
echo.
pause
endlocal
exit /b 0
