@echo off
rem Starts the game on http://localhost:8080 and opens the browser. Needs Node.js 20+.
cd /d "%~dp0"
node serve.mjs game --port 8080 --open
