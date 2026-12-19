@echo off
setlocal
cd /d "%~dp0"
if not exist index.html (
  echo Extract the prebuilt dashboard ZIP before running this file.
  pause
  exit /b 1
)
echo Serving YTTrack DEV at http://localhost:3000/ . Keep this window open.
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -m http.server 3000 --bind 127.0.0.1
) else (
  python -m http.server 3000 --bind 127.0.0.1
)
pause
