@echo off
setlocal
title RJ's Marketplace - Step 7: Stripe payments (test mode)
cd /d "%~dp0"

echo ==============================================================
echo   STEP 7: STRIPE CONNECT PAYMENTS (SANDBOX / TEST MODE ONLY)
echo   Saves your Stripe TEST keys, adds the payments tables to
echo   Supabase, creates the Stripe webhook, gives Vercel the keys,
echo   then tests, scans and deploys the live site.
echo   Running it again is safe.
echo ==============================================================
echo.

call :refresh_path
for %%t in (node vercel) do (
  where %%t >nul 2>&1 || (
    echo [X] "%%t" is not installed yet. Please run 1-setup.bat first.
    goto stop
  )
)
findstr /b /c:"NEXT_PUBLIC_SUPABASE_URL=https" .env.local >nul 2>&1
if errorlevel 1 (
  echo [X] .env.local has no Supabase settings yet. Please run 2-supabase.bat first.
  goto stop
)
if not exist ".vercel\project.json" (
  echo [X] This folder is not on Vercel yet. Please run 5-publish.bat first.
  goto stop
)
if not exist "node_modules\stripe\" (
  echo Installing the new packages ^(npm install^)...
  call npm install || goto fail_npm
)

echo   --- First, in your browser ^(one time only^) ---
echo   1. Open https://dashboard.stripe.com/register and make a free account.
echo      Verify your email.
echo   2. Click "Go to sandbox" ^(test mode^).
echo      DO NOT click "Activate" or "Switch to live". No real money here.
echo   3. In the sandbox: More ^> Connect ^> Get started.
echo      Keep "Your merchants collect payments directly" ^> Continue.
echo      ^(Finish any short Connect setup questions Stripe shows.^)
echo   4. Open Developers ^> API keys ^(in the sandbox^). You will copy:
echo        Publishable key  pk_test_...   and   Secret key  sk_test_...
echo      Paste them in THIS window only - never in a chat.
echo.
echo   Press any key when you are ready to paste the keys.
pause >nul
echo.

call node scripts\stripe-setup.mjs
if errorlevel 1 goto fail_setup

echo.
echo   Checking the security rules with the public key ^(like any visitor^)...
call node scripts\privacy-check.mjs
if errorlevel 1 goto fail_privacy

echo.
echo [A] Running tests...
call npm test
if errorlevel 1 goto fail_test
echo [B] Building the site...
call npm run build
if errorlevel 1 goto fail_build
echo [C] Checking that no secret key is in the browser files...
call node scripts\bundle-scan.mjs
if errorlevel 1 goto fail_bundle

echo.
echo [D] Giving Vercel the Stripe + server keys ^(hidden, production^)...
call node scripts\vercel-env.mjs --only-stripe
if errorlevel 1 goto fail_vercel

echo.
echo [E] Deploying the live site with payments...
call node scripts\deploy.mjs
if errorlevel 1 goto fail_vercel

echo.
echo ==============================================================
echo   STRIPE DONE ^(test mode^). The live site now has:
echo     - "Sell with Stripe" for sellers, Buy Now on ready listings,
echo     - the webhook that saves orders and marks items SOLD.
echo   Next: tell Claude "7-stripe done" so it can test a purchase.
echo   Later, 6-update.bat saves everything to GitHub.
echo ==============================================================
echo.
pause
exit /b 0

:refresh_path
for /f "usebackq delims=" %%p in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%p"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramFiles%\Git\cmd;%ProgramFiles%\GitHub CLI;%APPDATA%\npm"
exit /b 0

:fail_npm
echo [X] "npm install" failed. Check your internet and try again.
goto stop
:fail_setup
echo.
echo     Nothing was uploaded. Fix the step above and run 7-stripe.bat again.
goto stop
:fail_privacy
echo.
echo [X] The privacy check found a problem ^(see above^). Nothing was deployed.
echo     Tell Claude, or run 7-stripe.bat again ^(it re-applies the rules^).
goto stop
:fail_test
echo.
echo [X] Tests failed, so nothing was deployed. Read the red lines above.
goto stop
:fail_build
echo.
echo [X] The build failed, so nothing was deployed. Read the error above.
goto stop
:fail_bundle
echo.
echo [X] STOPPED: a secret key was found in the browser files. Nothing was deployed.
goto stop
:fail_vercel
echo.
echo [X] Vercel step failed. Read the message above, then run 7-stripe.bat again.
goto stop

:stop
echo.
pause
exit /b 1
