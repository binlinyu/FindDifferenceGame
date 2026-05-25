@echo off
setlocal enabledelayedexpansion

cd /d "%~dp0.."
if errorlevel 1 (
    echo [ERROR] Cannot switch to project root
    pause
    exit /b 1
)

where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found in PATH
    pause
    exit /b 1
)

python --version

call :ensure Pillow   "from PIL import Image"  pillow
call :ensure NumPy    "import numpy"           numpy
call :ensure OpenCV   "import cv2"             opencv-python

echo.
echo ==================================================
echo     FindDifference Level Generator
echo ==================================================
echo.
echo   Input: original.jpg + altered.jpg (you make these)
echo   Output: levels_answers_plain.json + level-NNN.js
echo           + altered_marked.jpg (verify)
echo.
echo   Usage: enter level number, script detects diffs
echo   Example: 002 [Enter]
echo.

:loop
set "level_num="

set /p level_num="Level (Enter=quit): "
if "%level_num%"=="" goto done

echo.
echo --- level-%level_num% ---
python tools\generate_level.py %level_num%
if errorlevel 1 (
    echo [FAIL]
) else (
    echo [OK]
)
echo.
goto loop

:done
echo.
echo Done. Output: altered_checked.jpg, levels_answers_plain.json, level-NNN.js
pause
exit /b 0

:ensure
set "label=%~1"
set "test=%~2"
set "pkg=%~3"
python -c "%test%" >nul 2>&1
if errorlevel 1 (
    echo [INSTALL] %label% (%pkg%) ...
    python -m pip install %pkg% --quiet
    if errorlevel 1 (
        echo [WARN] %label% install failed
    ) else (
        echo [OK] %label% installed
    )
) else (
    echo [OK] %label%
)
exit /b 0
