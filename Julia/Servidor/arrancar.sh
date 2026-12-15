#!/bin/sh
# Arranca el servidor del libro (ejecuta los bloques de Julia de las paginas).
# Para pararlo, pulsa Ctrl+C.
cd "$(dirname "$0")/../.." || exit 1
exec julia Julia/Servidor/arrancar.jl "$@"
