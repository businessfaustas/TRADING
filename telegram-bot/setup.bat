@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js LTS from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules\ethers (call npm install --omit=dev || (pause & exit /b 1))
node src\setup.js
pause
