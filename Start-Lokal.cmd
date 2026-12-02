@echo off
cd /d "%~dp0"
title STROMSCHLAG LIVE 0.3 DEV
start "" "http://localhost:3000"
"%~dp0runtime\node.exe" "%~dp0src\server.js"
pause
