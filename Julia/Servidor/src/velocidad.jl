#=
velocidad.jl — QUE WINDOWS NO FRENE LOS PROCESOS SIN VENTANA. Windows 11 manda a los núcleos lentos, y a menos
velocidad («modo de eficiencia»), los programas que no tienen una ventana a la vista: justo los de este sistema cuando el
Scriptorium se abre con su icono. Compilar tardaba allí más del triple (medido el 23-12-2026: 35 s en vez de 10).
`velocidad_normal()` pide para este proceso la velocidad de siempre; `velocidad_normal(pid)`, para uno que se acaba de
lanzar (no se hereda: cada proceso, el suyo). Fuera de Windows, o si no se puede, no hace nada.
Solo usa Base: se incluye en el módulo que lo necesite (arranque.jl, ServidorLibro.jl).
=#
struct FrenoDeEnergia            # (PROCESS_POWER_THROTTLING_STATE)
    version::UInt32
    que::UInt32                  # 1: la velocidad de ejecución
    frenar::UInt32               # 0: que no se frene
end
function velocidad_normal(pid::Integer = getpid())
    Sys.iswindows() || return false
    try
        proceso = ccall((:OpenProcess, "kernel32"), stdcall, Ptr{Cvoid}, (UInt32, Cint, UInt32), 0x0200, 0, pid)
        proceso == C_NULL && return false
        hecho = ccall((:SetProcessInformation, "kernel32"), stdcall, Cint, (Ptr{Cvoid}, Cint, Ref{FrenoDeEnergia}, UInt32),
                      proceso, 4, FrenoDeEnergia(1, 1, 0), sizeof(FrenoDeEnergia))
        ccall((:CloseHandle, "kernel32"), stdcall, Cint, (Ptr{Cvoid},), proceso)
        return hecho != 0
    catch
        return false
    end
end
