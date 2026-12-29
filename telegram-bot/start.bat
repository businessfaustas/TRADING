@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js LTS from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules\ethers (call npm install --omit=dev || (pause & exit /b 1))
if not exist data\config.json node src\setup.js
node src\main.js
pause
