@echo off
setlocal
cd /d "%~dp0"
for /f "delims=" %%P in ('python -c "import sys; print(sys.implementation.cache_tag)"') do set "TAG=%%P"
if not defined TAG goto failed
set "LIB=instance\deps-%TAG%"
if not exist "%LIB%\.ready" (
  echo Installing local CampusHire packages for the first run...
  python -m pip install --disable-pip-version-check --target "%LIB%" -r requirements.txt
  if errorlevel 1 goto failed
  echo Ready>"%LIB%\.ready"
)
python -B run.py --open
if errorlevel 1 goto failed
exit /b
:failed
echo CampusHire could not start. Check Python, the message above, and README.md.
pause
exit /b 1