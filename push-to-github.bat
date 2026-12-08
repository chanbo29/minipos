@echo off
REM MiniPOS - build and push to GitHub (run from the project folder: double-click or "push-to-github.bat")
setlocal
cd /d "%~dp0"

where git >nul 2>nul
if errorlevel 1 (
  echo Git is not installed. Download it from https://git-scm.com/download/win and run this again.
  pause & exit /b 1
)

echo.
echo === 1/3  Building the frontend (npm run build) ===
call npm run build
if errorlevel 1 ( echo Build failed. & pause & exit /b 1 )

if exist .git goto commit
echo.
echo === First time: connecting this folder to GitHub ===
echo Create an EMPTY private repository on github.com first (no README), then copy its URL.
set /p REPO=Paste the repository URL (e.g. https://github.com/yourname/minipos.git): 
if "%REPO%"=="" ( echo No URL given. & pause & exit /b 1 )
git init -b main
git remote add origin %REPO%

:commit
git config user.email >nul 2>nul
if not errorlevel 1 goto save
echo.
echo Git needs your name and email once (shown on your commits).
set /p GNAME=Your name: 
set /p GEMAIL=Your GitHub email: 
git config --global user.name "%GNAME%"
git config --global user.email "%GEMAIL%"

:save
echo.
echo === 2/3  Saving the changes (git commit) ===
git add -A
set MSG=Update MiniPOS
set /p MSG=Short description of the change [Update MiniPOS]: 
git commit -m "%MSG%"
if errorlevel 1 echo (Nothing new to commit - pushing anyway)

echo.
echo === 3/3  Uploading to GitHub (git push) ===
git push -u origin main
if errorlevel 1 ( echo Push failed - check the URL and that you are signed in to GitHub. & pause & exit /b 1 )

echo.
echo Done. On the VPS run:  cd /www/wwwroot/minipos ^&^& bash deploy.sh
pause
