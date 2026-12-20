@echo off
setlocal
title RJ's Marketplace - Step 3: Email (optional bonus)
cd /d "%~dp0"

echo ==============================================================
echo   STEP 3 of 6: EMAIL THE SELLER (optional bonus)
echo   When a buyer sends a message, the seller gets a real email
echo   through Resend. Without this step messages are still saved -
echo   only the email is skipped. You can skip this file.
echo ==============================================================
echo.

call :refresh_path
where node >nul 2>&1
if errorlevel 1 (
  echo [X] Node.js is not installed. Please run 1-setup.bat first.
  goto stop
)

echo   --- Do this in your browser first ---
echo   1. Open https://resend.com and click "Sign up" ^(use "Continue with
echo      GitHub"^). It is free.
echo   2. In Resend, open "API Keys" and click "Create API key".
echo        Name:       rj-marketplace
echo        Permission: Sending access
echo   3. Click "Add" and COPY the key ^(it starts with re_^). Resend shows it
echo      only once.
echo.
echo   IMPORTANT ^(free plan^): Resend can only send to YOUR OWN email address
echo   ^(ravenlariosa@gmail.com^) until you verify a domain. So while testing,
echo   every "new message" email goes to your inbox, and the email says
echo   which seller it was meant for.
echo.
echo   The key is saved only in .env.local ^(private^) and in Vercel's hidden
echo   settings. It is never shown, and never uploaded to GitHub.
echo.
pause
echo.
call node scripts\email-setup.mjs
if errorlevel 1 goto fail_email

echo.
echo ==============================================================
echo   EMAIL DONE. Next: 4-run-local.bat to try it,
echo   or 5-publish.bat to put it online ^(it copies the key to Vercel^).
echo ==============================================================
echo.
pause
exit /b 0

:refresh_path
for /f "usebackq delims=" %%p in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%p"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramFiles%\Git\cmd;%ProgramFiles%\GitHub CLI;%APPDATA%\npm"
exit /b 0

:fail_email
echo.
echo     Nothing is broken - messages still save without email.
echo     Fix the step above and run 3-email.bat again.
goto stop

:stop
echo.
pause
exit /b 1
