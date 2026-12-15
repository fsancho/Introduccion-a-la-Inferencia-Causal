@echo off
title julia Julia/Servidor/arrancar.jl ...
rem Arranca el servidor del libro (ejecuta los bloques de Julia de las paginas).
rem Doble clic en este fichero; para pararlo, cierra la ventana o pulsa Ctrl+C.
cd /d "%~dp0..\.."
julia Julia/Servidor/arrancar.jl %*
pause
