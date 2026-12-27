# Top Note — arranca backend + frontend y abre el navegador
$root = $PSScriptRoot

# Backend NestJS (puerto 3001 — se lee de PORT en server/.env)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\server'; npm run start:dev" -WindowStyle Normal

# Frontend — modo completo (puerto 8000); antes, npm install en la raíz
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run build:full; python scripts/serve.py 8000 build/full" -WindowStyle Normal

# Esperar a que los servidores arranquen y abrir el navegador
Start-Sleep -Seconds 8
Start-Process "http://localhost:8000/topnote"
