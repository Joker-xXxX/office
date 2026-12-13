' OFFICE CHAT worker - start the supervisor (run_forever_worker.bat) when the user logs in.
' setup_autostart_windows.bat copies this file into the Startup folder and fills in
' the worker folder path below, so moving the folder only needs setup once more.
' ASCII only on purpose (wscript reads .vbs in the system code page).
Option Explicit

Dim fso, sh, bat
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

bat = "__WORKER_DIR__run_forever_worker.bat"

If Not fso.FileExists(bat) Then
  WScript.Quit 0
End If

sh.CurrentDirectory = fso.GetParentFolderName(bat)
' 7 = minimized, no focus: the worker keeps running in the taskbar without covering the screen.
' 0 (hidden) would hide startup errors too, so 7 is on purpose.
sh.Run """" & bat & """", 7, False
