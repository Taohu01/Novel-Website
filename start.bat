@echo off
rem Double-click to start the website. Opens two windows (backend + frontend) and the browser.
cd /d "%~dp0"
start "Website backend" cmd /k "cd /d "%~dp0backend" && npm run dev"
start "Website frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"
rem Open the browser once both answer (or after about a minute, so an error is visible).
set tries=0
:wait
set /a tries+=1
if %tries% gtr 60 goto open
timeout /t 1 /nobreak >nul
curl -s -f -m 2 -o nul http://localhost:5173/api/health || goto wait
:open
start "" http://localhost:5173
