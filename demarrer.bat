@echo off
REM =====================================================================
REM  Demarre l'application EEAD en local : back-end + front + navigateur
REM  Double-cliquer sur ce fichier. Fermer les deux fenetres noires pour arreter.
REM =====================================================================
cd /d %~dp0
start "EEAD - Back-end (laisser ouvert)" cmd /k "cd /d %~dp0EEAD && php artisan serve --host=127.0.0.1 --port=8000"
start "EEAD - Front (laisser ouvert)" cmd /k "cd /d %~dp0 && npm run dev"
echo Demarrage en cours... le navigateur va s'ouvrir.
timeout /t 6 /nobreak >nul
start "" http://localhost:5173
