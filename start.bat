@echo off
cd /d "%~dp0"
start http://localhost:5173
npx --yes serve -l 5173 .
