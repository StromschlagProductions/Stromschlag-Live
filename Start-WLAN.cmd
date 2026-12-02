@echo off
cd /d "%~dp0"
title STROMSCHLAG LIVE 0.3 DEV - Privates WLAN
 echo Dieses Programm gibt die Bedienung im lokalen Netzwerk frei.
 echo Nur im privaten Veranstaltungs-WLAN verwenden.
 echo Keine Portweiterleitung am Router einrichten.
choice /C JN /N /M "Lokalen Netzwerkzugriff einschalten? [J/N] "
if errorlevel 2 exit /b
start "" "http://localhost:3000"
"%~dp0runtime\node.exe" "%~dp0src\server.js" --lan
pause
