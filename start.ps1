# One-command launcher for TriageX (Backend :8000 + Frontend :5173)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; uvicorn main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host "TriageX starting -> Frontend: http://localhost:5173 | Backend: http://localhost:8000/docs" -ForegroundColor Green
