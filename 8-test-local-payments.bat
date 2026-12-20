@echo off
setlocal
title RJ's Marketplace - Step 8: Test payments on this computer (optional)
cd /d "%~dp0"

echo ==============================================================
echo   STEP 8 ^(optional^): TEST PAYMENTS ON THIS COMPUTER
echo   Starts the Stripe CLI listener ^(it forwards Connect webhooks
echo   to http://localhost:3000/api/stripe/webhook^) and the site,
echo   side by side. Test mode only.
echo ==============================================================
echo.

call :refresh_path
findstr /b /c:"STRIPE_SECRET_KEY=sk_test_" .env.local >nul 2>&1
if errorlevel 1 (
  echo [X] No Stripe test key in .env.local yet. Please run 7-stripe.bat first.
  goto stop
)

where stripe >nul 2>&1
if not errorlevel 1 goto have_cli
echo [1/4] Installing the Stripe CLI with winget...
winget install -e --id Stripe.StripeCli --accept-source-agreements --accept-package-agreements
call :refresh_path
set "PATH=%PATH%;%LOCALAPPDATA%\Microsoft\WinGet\Links"
where stripe >nul 2>&1
if errorlevel 1 (
  echo [X] The Stripe CLI did not install. Get it from https://docs.stripe.com/stripe-cli
  echo     then run this file again.
  goto stop
)
:have_cli
echo [1/4] OK - Stripe CLI found.

echo [2/4] Checking the Stripe CLI login...
set "WH="
for /f "usebackq delims=" %%s in (`stripe listen --print-secret 2^>nul`) do set "WH=%%s"
if not defined WH (
  echo       Your browser will open. Log in to Stripe ^(sandbox^) and click Allow.
  call stripe login
  for /f "usebackq delims=" %%s in (`stripe listen --print-secret 2^>nul`) do set "WH=%%s"
)
if not defined WH (
  echo [X] Stripe CLI login did not finish. Run this file again.
  goto stop
)
echo       OK - logged in. ^(The local webhook secret is used only in this window.^)

echo [3/4] Starting the Stripe listener in a second window...
start "Stripe listener (leave open)" cmd /k stripe listen --forward-connect-to localhost:3000/api/stripe/webhook --events checkout.session.completed,account.updated

echo [4/4] Starting the site at http://localhost:3000 ...
echo       To stop: close both windows.
set "STRIPE_WEBHOOK_SECRET=%WH%"
start "" cmd /c "timeout /t 8 /nobreak >nul & start "" http://localhost:3000"
call npm run dev

echo.
echo The site has stopped.
pause
exit /b 0

:refresh_path
for /f "usebackq delims=" %%p in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%p"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramFiles%\Git\cmd;%ProgramFiles%\GitHub CLI;%APPDATA%\npm;%LOCALAPPDATA%\Microsoft\WinGet\Links"
exit /b 0

:stop
echo.
pause
exit /b 1
