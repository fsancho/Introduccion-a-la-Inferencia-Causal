#=
cuaderno.jl — la copia de «Mi cuaderno» en el ordenador del lector (PLAN.md §10.0; la página: md/almacen.js)

Lo que el lector hace en un códice (lo acertado, sus notas…) vive en su navegador. Si este se limpia, se perdería: con
el servidor del códice en marcha, la página deja aquí una copia, en su carpeta personal, y la recupera sola si un día
el navegador empieza vacío.

    ~/.codice/cuaderno/<clave>.json        (la clave del códice, libro.toml; CODICE_CUADERNO cambia la carpeta)

Un fichero por códice: los servidores de dos códices pueden estar en marcha a la vez sin pisarse. Antes de escribir,
la versión anterior queda en <clave>.anterior.json. Solo se guarda lo de ESTE códice (la clave la pone el servidor,
no la página) y lo que parece una entrada del almacén; nunca una vacía encima de una con datos.
=#
module Cuaderno

using JSON

const LIMITE = 5_000_000            # bytes de una entrada (las notas de un curso entero caben de sobra)

carpeta() = get(ENV, "CODICE_CUADERNO", joinpath(homedir(), ".codice", "cuaderno"))
nombre(clave) = replace(String(clave), r"[^A-Za-z0-9_-]" => "_")
fichero(clave) = joinpath(carpeta(), nombre(clave) * ".json")

valida(e) = e isa AbstractDict && get(e, "formato", nothing) == 1 && get(e, "datos", nothing) isa AbstractDict

"""La copia guardada de este códice (un Dict), o `nothing`."""
function leer(clave)
    f = fichero(clave)
    isfile(f) || return nothing
    e = try JSON.parsefile(f) catch; nothing end
    return valida(e) ? e : nothing
end

"""Pone `nuevo` en lugar de `destino` de una vez, sin borrar antes el destino (como reemplazar_fichero del sistema)."""
function reemplazar(nuevo, destino)
    inicio = time()
    while true
        try
            Base.Filesystem.rename(nuevo, destino)
            return
        catch err
            (err isa Base.IOError && time() - inicio < 10) || rethrow()
            sleep(0.2)
        end
    end
end

"""Guarda la entrada `e` de este códice. Devuelve un Dict para la página (`ok` o `error`)."""
function guardar(clave, e)
    valida(e) || return Dict("ok" => false, "error" => "entrada no válida")
    isempty(e["datos"]) && return Dict("ok" => false, "error" => "vacía")     # (nunca borra una copia con datos)
    texto = JSON.json(e)
    sizeof(texto) > LIMITE && return Dict("ok" => false, "error" => "demasiado grande")
    mkpath(carpeta())
    f = fichero(clave)
    isfile(f) && cp(f, joinpath(carpeta(), nombre(clave) * ".anterior.json"); force = true)
    tmp = f * ".tmp"
    write(tmp, texto)
    reemplazar(tmp, f)
    return Dict("ok" => true)
end

"""Lo que pide la página: {accion: "leer"} o {accion: "guardar", entrada}."""
function atender(clave, d)
    a = string(get(d, "accion", ""))
    a == "leer" && return Dict("entrada" => leer(clave))
    a == "guardar" && return guardar(clave, get(d, "entrada", nothing))
    return Dict("error" => "acción desconocida")
end

end # module
