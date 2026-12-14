@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found on PATH. Install Node.js 24+ and try again.
  pause
  exit /b 1
)

if not exist "node_modules\vite\bin\vite.js" (
  call npm ci
  if errorlevel 1 (
    echo.
    echo Dependency install failed.
    pause
    exit /b 1
  )
)

node -e "const fs=require('fs'),p=require('path'),cp=require('child_process'),d=p.join('node_modules','.vite','lock');(async()=>{if(!fs.existsSync(d))process.exit(0);for(const f of fs.readdirSync(d)){if(!f.endsWith('.json'))continue;try{const r=JSON.parse(fs.readFileSync(p.join(d,f),'utf8'));if(r.command!=='dev'||!r.pid)continue;process.kill(r.pid,0);const u=(r.urls&&r.urls.local&&r.urls.local[0])||(r.urls&&r.urls.network&&r.urls.network[0]);if(!u||!/^https?:\/\//.test(u))continue;const res=await fetch(u,{signal:AbortSignal.timeout(1500)});if(res.ok){console.log('Sauna is already running at '+u);cp.spawn('cmd.exe',['/d','/c','start','',u],{detached:true,stdio:'ignore'}).unref();process.exit(10);}}catch{}}process.exit(0);})()"
if errorlevel 10 exit /b 0

node node_modules\vite\bin\vite.js --open
if errorlevel 1 (
  echo.
  echo Sauna server failed to start. See the error above.
  pause
  exit /b 1
)
