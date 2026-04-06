@echo off
title MediaGrab Server
color 0A
cls
echo.
echo  =============================================
echo    MediaGrab - YouTube ^& Reels Downloader
echo  =============================================
echo.
echo  [*] Starting server...
echo  [*] Once started, open your browser and go to:
echo.
echo       http://127.0.0.1:3000
echo.
echo  [*] Keep this window open while using the app.
echo  [*] Press Ctrl+C to stop the server.
echo.
echo  =============================================
echo.

cd /d "%~dp0"
node server.js

echo.
echo  [!] Server stopped.
pause
