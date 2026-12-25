@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title LexMet - Repair Gemini collection
set "LEXMET_APP=%LOCALAPPDATA%\TokenUsage\app"
if defined TOKEN_USAGE_DATA_DIR set "LEXMET_APP=%TOKEN_USAGE_DATA_DIR%\app"
set "LEXMET_STABLE=%LEXMET_APP%\token-usage-collector.mjs"
if not exist "%LEXMET_STABLE%" goto unpaired
set "LEXMET_BOOT="
if exist "%LEXMET_APP%\node-path" set /p "LEXMET_BOOT=" < "%LEXMET_APP%\node-path"
if defined LEXMET_BOOT if not exist "%LEXMET_BOOT%" set "LEXMET_BOOT="
if not defined LEXMET_BOOT for %%N in (node.exe) do set "LEXMET_BOOT=%%~$PATH:N"
if not defined LEXMET_BOOT if exist "%ProgramFiles%\nodejs\node.exe" set "LEXMET_BOOT=%ProgramFiles%\nodejs\node.exe"
if not defined LEXMET_BOOT if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "LEXMET_BOOT=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined LEXMET_BOOT if exist "%LOCALAPPDATA%\Volta\bin\node.exe" set "LEXMET_BOOT=%LOCALAPPDATA%\Volta\bin\node.exe"
if not defined LEXMET_BOOT goto missingnode
set "LEXMET_STAGE=%LEXMET_APP%\repair-%RANDOM%-%RANDOM%"
mkdir "%LEXMET_STAGE%" || goto failed
set "LEXMET_NEW=%LEXMET_STAGE%\token-usage-collector.mjs"
set "LEXMET_HASH=563d7cfe7975e6452fb691af26d892315f7cad86adde097e107afdcd79998d6a"
echo Downloading the official LexMet collector...
echo Signed updates default to on. To disable, run token-usage.cmd auto-update off in the app folder.
curl.exe -q --fail --silent --show-error --proto "=https" --connect-timeout 20 --max-time 120 --output "%LEXMET_NEW%" "https://www.lexmet.com/collector/token-usage-collector.mjs"
if errorlevel 1 goto cleanupfailed
"%LEXMET_BOOT%" -e "const fs=require('node:fs'), crypto=require('node:crypto'); if(crypto.createHash('sha256').update(fs.readFileSync(process.argv[1])).digest('hex')!==process.argv[2]) throw Error('Collector checksum mismatch')" "%LEXMET_NEW%" "%LEXMET_HASH%"
if errorlevel 1 goto cleanupfailed
"%LEXMET_BOOT%" "%LEXMET_NEW%" resolve-runtime --antigravity > "%LEXMET_STAGE%\runtime.txt"
if errorlevel 1 goto cleanupfailed
set /p "LEXMET_NODE=" < "%LEXMET_STAGE%\runtime.txt"
if not exist "%LEXMET_NODE%" goto cleanupfailed
"%LEXMET_NODE%" "%LEXMET_NEW%" repair-antigravity --check
if errorlevel 1 goto cleanupfailed
"%LEXMET_NODE%" -e "const fs=require('node:fs'); const [src,dst,hash]=process.argv.slice(1); if(!fs.existsSync(dst+'.before-repair')) fs.copyFileSync(dst,dst+'.before-repair',fs.constants.COPYFILE_EXCL); fs.renameSync(src,dst); fs.writeFileSync(dst+'.sha256',hash+'  token-usage-collector.mjs\n')" "%LEXMET_NEW%" "%LEXMET_STABLE%" "%LEXMET_HASH%"
if errorlevel 1 goto cleanupfailed
del /q "%LEXMET_STAGE%\runtime.txt"
rmdir "%LEXMET_STAGE%"
"%LEXMET_NODE%" "%LEXMET_STABLE%" repair-antigravity
if errorlevel 1 goto failed
echo Repair complete. View your next sync at https://www.lexmet.com/devices
if not defined LEXMET_NO_PAUSE pause
exit /b 0
:cleanupfailed
if exist "%LEXMET_NEW%" del /q "%LEXMET_NEW%"
if exist "%LEXMET_STAGE%\runtime.txt" del /q "%LEXMET_STAGE%\runtime.txt"
rmdir "%LEXMET_STAGE%" 2>nul
goto failed
:unpaired
echo This Windows account needs an existing LexMet collector. Pair it at https://www.lexmet.com/connect?source=antigravity
goto failed
:missingnode
echo Node.js is required. See https://www.lexmet.com/connect?source=antigravity
:failed
echo Review the message above or open https://www.lexmet.com/devices
pause
exit /b 1
