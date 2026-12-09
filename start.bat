@echo off
rem Double-click to start the website. Opens two windows (backend + frontend) and the browser.
cd /d "%~dp0"
start "Website backend" cmd /k "cd /d "%~dp0backend" && npm run dev"
start "Website frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"
timeout /t 4 /nobreak >nul
start "" http://localhost:5173
