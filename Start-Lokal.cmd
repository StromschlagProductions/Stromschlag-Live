@echo off
cd /d "%~dp0"
title STROMSCHLAG LIVE 0.1 DEV - SIMULATION
start "" "http://localhost:3000"
"%~dp0runtime\node.exe" "%~dp0src\server.js"
pause
