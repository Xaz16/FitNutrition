@echo off
setlocal
cd /d "%~dp0"
node -e "if(+process.versions.node.split('.')[0]<24)process.exit(1)" || (echo Install Node.js 24 and reopen this window. & goto fail)
docker info >nul 2>&1 || (echo Start Docker Desktop and wait for the Linux engine. & goto fail)
docker compose -p fitnutritionlr3 up -d --wait db || (echo Stop other PostgreSQL containers on port 5433. & goto fail)
set "AI_ADVISOR_MODE=rules"
set "PRICE_DATA_MODE=external"
set "PRICE_AUTO_REFRESH=1"
set "DATABASE_URL=postgresql://fns:fns@127.0.0.1:5433/fit_nutrition?schema=public"
set "PORT=3000"
set "API_URL=http://127.0.0.1:3000"
cd app\backend
if not exist .env node -e "require('fs').writeFileSync('.env','JWT_SECRET='+require('crypto').randomBytes(48).toString('hex')+'\nDATABASE_URL='+process.env.DATABASE_URL+'\n',{flag:'wx'})"
if not exist .env goto fail
if not exist node_modules\.bin\prisma.cmd call npm.cmd ci
if errorlevel 1 goto fail
call node_modules\.bin\prisma.cmd generate || goto fail
call npm.cmd run db:migrate || goto fail
call npm.cmd run db:seed || goto fail
call npm.cmd run prices:auchan || echo Existing Auchan prices retained.
call npm.cmd run prices:magnit || echo Some prices were not imported. Existing prices retained.
call npm.cmd run prices:taumart || echo Existing prices retained.
call npm.cmd run build || goto fail
cd ..\frontend
if not exist node_modules\.bin\vite.cmd call npm.cmd ci
if errorlevel 1 goto fail
start "Fit Nutrition API" /D "%~dp0app\backend" cmd.exe /k node dist/main.js
echo Open http://127.0.0.1:5173 after the API starts.
call npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort --open
if errorlevel 1 goto fail
exit /b 0
:fail
echo Setup stopped. See the error above.
pause
exit /b 1
