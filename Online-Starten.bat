@echo off
title Spielhalle (online)
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;C:\Program Files (x86)\cloudflared;%PATH%"
if not exist node_modules call npm install --no-fund --no-audit
where cloudflared >nul 2>nul || winget install --id Cloudflare.cloudflared -e --accept-package-agreements --accept-source-agreements
start "Spielhalle Server" cmd /k node server.js
timeout /t 2 >nul
echo.
echo  Gleich erscheint unten ein Link "https://....trycloudflare.com"
echo  Den schickst du deinen Freunden. Fenster offen lassen!
echo.
cloudflared tunnel --url http://localhost:3000
pause
