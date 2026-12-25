@echo off
chcp 65001 >nul
title Eysnter Blog Launcher
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch-blog.ps1" %*
if errorlevel 1 (
  echo.
  pause
) else (
  ping -n 4 127.0.0.1 >nul
)
