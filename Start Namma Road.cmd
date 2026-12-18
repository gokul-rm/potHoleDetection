@echo off
setlocal
cd /d "%~dp0"
set "PY=.venv\Scripts\python.exe"
if exist "%PY%" goto check
python -m venv .venv || goto failed
:check
"%PY%" -c "import backend,waitress,serial" 2>nul || "%PY%" -m pip install -r requirements.txt || goto failed
if not exist instance\pothole.onnx "%PY%" -m backend model || goto failed
if not exist node_modules\.bin\vite.cmd call npm ci || goto failed
call npm run build || goto failed
"%PY%" -m backend --open
:failed
pause
