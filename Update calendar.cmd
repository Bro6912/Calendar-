@echo off
chcp 65001 >nul
title Update calendar
where node >nul 2>nul || (echo This needs Node.js. Install it from https://nodejs.org and try again. & pause & exit /b 1)
node "%~dp0update-calendar.js"
pause
