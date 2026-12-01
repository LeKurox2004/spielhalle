@echo off
title Spielhalle
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
if not exist node_modules call npm install --no-fund --no-audit
start "" http://localhost:3000
node server.js
pause
