@echo off
setlocal
cd /d "%~dp0"
node -e "if(+process.versions.node.split('.')[0]<24)process.exit(1)" || (echo Install Node.js 24 and reopen this window. & goto fail)
docker info >nul 2>&1 || (echo Start Docker Desktop and wait for the Linux engine. & goto fail)
if not defined LR3_COMPOSE_PROJECT set "LR3_COMPOSE_PROJECT=fitnutritionlr3"
if not defined LR3_DB_PORT set "LR3_DB_PORT=5433"
docker compose -p "%LR3_COMPOSE_PROJECT%" up -d --wait db || (echo Check the PostgreSQL port %LR3_DB_PORT%. & goto fail)
set "AI_ADVISOR_MODE=rules"
set "PRICE_DATA_MODE=external"
if not defined PRICE_AUTO_REFRESH set "PRICE_AUTO_REFRESH=1"
if not defined DATABASE_URL set "DATABASE_URL=postgresql://fns:fns@127.0.0.1:%LR3_DB_PORT%/fit_nutrition?schema=public"
if not defined PORT set "PORT=3443"
if not defined HTTP_REDIRECT_PORT set "HTTP_REDIRECT_PORT=5173"
set "HTTPS_ORIGIN=https://localhost:%PORT%"
set "TLS_PFX_PATH=%~dp0app\backend\.tls\localhost.pfx"
set "FRONTEND_DIST=%~dp0app\frontend\dist"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\local-tls.ps1" || goto fail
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
call npm.cmd run build || goto fail
cd ..\backend
echo Open %HTTPS_ORIGIN% after the server starts.
echo Certificate for local testing: app\backend\.tls\localhost.cer
node dist/main.js
if errorlevel 1 goto fail
exit /b 0
:fail
echo Setup stopped. See the error above.
pause
exit /b 1
