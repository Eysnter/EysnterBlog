@echo off
chcp 65001 >nul
title Stop Eysnter Blog
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-blog.ps1"
ping -n 4 127.0.0.1 >nul
