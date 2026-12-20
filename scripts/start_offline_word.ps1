$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Write-Host "Starting Offline Word Backend on http://127.0.0.1:8000 ..."
Start-Process -FilePath "$Root\backend\.venv\Scripts\python.exe" -ArgumentList "manage.py runserver 127.0.0.1:8000 --noreload" -WorkingDirectory "$Root\backend" -WindowStyle Hidden
Write-Host "Starting Offline Word Frontend on http://127.0.0.1:5173 ..."
Start-Process -FilePath "npm.cmd" -ArgumentList "run dev" -WorkingDirectory "$Root\frontend"
Write-Host "Open http://127.0.0.1:5173 in your browser."
