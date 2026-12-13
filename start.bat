@echo off
cd /d "%~dp0"
rem Build the content (assets/content.js and the Product pages) first. After changing content/, run: node scripts/build.mjs
node scripts\build.mjs || (pause & exit /b 1)
start http://localhost:5173
npx --yes serve -l 5173 .
