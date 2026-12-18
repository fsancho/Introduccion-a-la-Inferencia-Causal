#=
python.jl — PYTHON EN EL SERVIDOR DEL CÓDICE (PLAN.md §5, 3b): lanza el núcleo de Python (src/nucleo_python.py) con
uv y le pasa los bloques `~~~~ Python live`. Así un bloque de Python puede usar CUALQUIER paquete que se pueda instalar
(dowhy, PyTorch…), no solo los que corren en el navegador (md/ejecutor_python.js, Pyodide, que se usa cuando no hay
servidor o este no tiene Python).

Cuándo: si el códice tiene código de Python (`[codigo.python]` en libro.toml) y el ordenador tiene uv
(https://docs.astral.sh/uv/: un programa que descarga la versión de Python y los paquetes, en su caché, la primera
vez). Los paquetes, los de `[codigo.python] paquetes = ["dowhy", "matplotlib"]` (y la versión de Python, `python =
"3.12"`). `CODICE_SIN_PYTHON=1` lo apaga (el servidor deja Python al navegador); `CODICE_UV` dice dónde está uv si no
se encuentra solo.

El núcleo es un PROCESO HIJO, sin puerto: una línea JSON por petición por su entrada, una por respuesta por su
salida (el protocolo, en la cabecera de nucleo_python.py). Lo usan el servidor (ServidorLibro.jl: /api/ejecutar con
lenguaje "python", /api/sesion y /api/reiniciar) y guardar_resultados.jl (que guarda también las salidas de los
bloques de Python: la web publicada las enseña). Este fichero solo usa Base (guardar_resultados.jl se ejecuta con el
entorno del códice, que no tiene JSON.jl): lleva su propio JSON mínimo.
=#

module NucleoPython

export disponible, lanzar, ejecutar, sesion, reiniciar, matar, listo, leer_json, escribir_json

const NUCLEO = joinpath(@__DIR__, "nucleo_python.py")

# ───────────────────────── JSON mínimo (solo Base) ─────────────────────────

"Un texto JSON en valores de Julia: Dict{String, Any}, Vector{Any}, String, Int, Float64, Bool, nothing."
function leer_json(s::AbstractString)
    s = String(s)
    v, i = _valor(s, _blanco(s, 1))
    return v
end
_blanco(s, i) = (while i <= ncodeunits(s) && s[i] in (' ', '\t', '\n', '\r'); i = nextind(s, i); end; i)
function _valor(s, i)
    c = s[i]
    if c == '{'
        d = Dict{String, Any}()
        i = _blanco(s, i + 1)
        s[i] == '}' && return d, i + 1
        while true
            k, i = _cadena(s, _blanco(s, i))
            i = _blanco(s, i)
            s[i] == ':' || error("JSON: falta «:»")
            v, i = _valor(s, _blanco(s, i + 1))
            d[k] = v
            i = _blanco(s, i)
            s[i] == ',' && (i = _blanco(s, i + 1); continue)
            s[i] == '}' && return d, i + 1
            error("JSON: objeto mal cerrado")
        end
    elseif c == '['
        a = Any[]
        i = _blanco(s, i + 1)
        s[i] == ']' && return a, i + 1
        while true
            v, i = _valor(s, _blanco(s, i))
            push!(a, v)
            i = _blanco(s, i)
            s[i] == ',' && (i = i + 1; continue)
            s[i] == ']' && return a, i + 1
            error("JSON: lista mal cerrada")
        end
    elseif c == '"'
        return _cadena(s, i)
    elseif startswith(SubString(s, i), "true")
        return true, i + 4
    elseif startswith(SubString(s, i), "false")
        return false, i + 5
    elseif startswith(SubString(s, i), "null")
        return nothing, i + 4
    elseif startswith(SubString(s, i), "NaN")
        return nothing, i + 3
    else
        m = match(r"-?(?:\d+)(\.\d+)?([eE][-+]?\d+)?|-?Infinity", s, i)
        (m === nothing || m.offset != i) && error("JSON: valor no válido en la posición $i")
        t = m.match
        v = occursin("Infinity", t) ? nothing : (m.captures[1] === nothing && m.captures[2] === nothing ?
                                                 something(tryparse(Int, t), parse(Float64, t)) : parse(Float64, t))
        return v, i + ncodeunits(t)
    end
end
function _cadena(s, i)
    s[i] == '"' || error("JSON: se esperaba una cadena")
    io = IOBuffer()
    i += 1
    while true
        c = s[i]
        if c == '"'
            return String(take!(io)), i + 1
        elseif c == '\\'
            e = s[i + 1]
            if e == 'u'
                u = parse(UInt16, s[i+2:i+5]; base = 16)
                i += 6
                if 0xd800 <= u <= 0xdbff && i + 5 <= ncodeunits(s) && s[i] == '\\' && s[i + 1] == 'u'   # (pares sustitutos)
                    u2 = parse(UInt16, s[i+2:i+5]; base = 16)
                    print(io, Char(0x10000 + ((UInt32(u) - 0xd800) << 10) + (UInt32(u2) - 0xdc00)))
                    i += 6
                else
                    print(io, Char(u))
                end
                continue
            end
            print(io, get(Dict('n' => '\n', 't' => '\t', 'r' => '\r', 'b' => '\b', 'f' => '\f'), e, e))
            i += 2
        else
            print(io, c)
            i = nextind(s, i)
        end
    end
end

"Valores de Julia en JSON (diccionarios, vectores, cadenas, números, Bool, nothing)."
function escribir_json(io::IO, x)
    if x === nothing
        print(io, "null")
    elseif x isa Bool
        print(io, x)
    elseif x isa Integer
        print(io, x)
    elseif x isa AbstractFloat
        isfinite(x) ? print(io, x) : print(io, "null")
    elseif x isa Union{AbstractString, Symbol, AbstractChar}
        print(io, '"')
        for c in string(x)
            c == '"' ? print(io, "\\\"") : c == '\\' ? print(io, "\\\\") : c == '\n' ? print(io, "\\n") :
            c == '\r' ? print(io, "\\r") : c == '\t' ? print(io, "\\t") :
            c < ' ' ? print(io, "\\u", string(UInt16(c), base = 16, pad = 4)) : print(io, c)
        end
        print(io, '"')
    elseif x isa AbstractDict
        print(io, '{')
        for (k, (clave, valor)) in enumerate(x)
            k > 1 && print(io, ',')
            escribir_json(io, string(clave)); print(io, ':'); escribir_json(io, valor)
        end
        print(io, '}')
    else
        print(io, '[')
        for (k, v) in enumerate(x)
            k > 1 && print(io, ',')
            escribir_json(io, v)
        end
        print(io, ']')
    end
end
escribir_json(x) = sprint(escribir_json, x)

# ───────────────────────── uv y la orden que lanza el núcleo ─────────────────────────

"Dónde está uv: CODICE_UV, el PATH, o los sitios donde lo dejan sus instaladores (aunque el PATH no esté al día)."
function uv()
    e = get(ENV, "CODICE_UV", "")
    isempty(e) || return isfile(e) ? e : nothing
    p = Sys.which("uv")
    p === nothing || return p
    exe = Sys.iswindows() ? "uv.exe" : "uv"
    for c in (joinpath(homedir(), ".local", "bin", exe), joinpath(homedir(), ".cargo", "bin", exe))
        isfile(c) && return c
    end
    if Sys.iswindows()       # (winget: su carpeta de paquetes)
        base = joinpath(get(ENV, "LOCALAPPDATA", joinpath(homedir(), "AppData", "Local")), "Microsoft", "WinGet", "Packages")
        isdir(base) && for d in readdir(base)
            startswith(d, "astral-sh.uv") && isfile(joinpath(base, d, exe)) && return joinpath(base, d, exe)
        end
    end
    return nothing
end

"La subtabla [codigo.python] de la configuración del códice (un Dict), o nothing si el códice no tiene Python."
function de_python(configuracion)
    cod = get(configuracion, "codigo", Dict{String, Any}())
    lowercase(string(get(cod, "lenguaje", "julia"))) == "python" && return cod
    for (k, v) in cod
        lowercase(string(k)) == "python" && v isa AbstractDict && return v
    end
    return nothing
end

"""
    disponible(configuracion) -> (sí o no, por qué no)

¿Ejecuta el servidor los bloques de Python? Si el códice tiene Python, hay uv y no se ha apagado (CODICE_SIN_PYTHON).
"""
function disponible(configuracion)
    de_python(configuracion) === nothing && return false, "el códice no tiene código de Python"
    isempty(get(ENV, "CODICE_SIN_PYTHON", "")) || return false, "CODICE_SIN_PYTHON"
    uv() === nothing && return false, "no se encuentra uv"
    return true, ""
end

"Los paquetes de Python del códice ([codigo.python] paquetes) y su versión de Python ([codigo.python] python)."
function paquetes(configuracion)
    py = something(de_python(configuracion), Dict{String, Any}())
    return [string(p) for p in get(py, "paquetes", Any[])], string(get(py, "python", "3.12"))
end

"La orden que lanza el núcleo: uv run, con la versión de Python y los paquetes del códice (sin proyecto: un entorno en la caché de uv)."
function orden(configuracion)
    lista, version = paquetes(configuracion)
    con = reduce(vcat, [["--with", p] for p in lista]; init = String[])
    return `$(uv()) run --no-project --quiet --python $version $con python -u $NUCLEO`
end

# ───────────────────────── El proceso ─────────────────────────

mutable struct Nucleo
    proceso::Base.Process
    mensajes::Channel{Any}        # lo que contesta, ya leído
    listo::Bool
    version::String
    numero::Int
    fallo::String                 # si no ha arrancado: por qué (lo que escribió uv)
    registro::String              # fichero con lo que escribe en su salida de errores
end

listo(n) = n !== nothing && n.listo && process_running(n.proceso)

"""
    lanzar(configuracion; textos = Dict()) -> Nucleo

Lanza el núcleo (en segundo plano: la primera vez uv descarga Python y los paquetes, y puede tardar minutos). Lo que
escriba en su salida de errores (uv al instalar; avisos de las librerías nativas) va a un fichero temporal: si no
llega a arrancar, `fallo` dice por qué. `textos`: los mensajes del núcleo para el lector, ya traducidos.
"""
function lanzar(configuracion; textos = Dict{String, String}())
    registro = tempname() * "_python.log"
    entorno = copy(ENV)
    entorno["MPLBACKEND"] = "Agg"; entorno["TQDM_DISABLE"] = "1"; entorno["PYTHONUTF8"] = "1"
    entorno["PYTHONIOENCODING"] = "utf-8"; entorno["PYTHONDONTWRITEBYTECODE"] = "1"
    entorno["CODICE_TEXTOS_PYTHON"] = escribir_json(textos)
    proceso = open(pipeline(setenv(orden(configuracion), entorno); stderr = registro), "r+")
    n = Nucleo(proceso, Channel{Any}(64), false, "", 0, "", registro)
    @async try
        while !eof(proceso)
            linea = readline(proceso)
            isempty(strip(linea)) && continue
            m = try
                leer_json(linea)
            catch
                continue
            end
            if m isa AbstractDict && get(m, "listo", false) === true
                n.version = string(get(m, "version", ""))
                n.listo = true
            else
                put!(n.mensajes, m)
            end
        end
    catch
    finally
        n.listo = false
        n.fallo = try
            strip(read(registro, String))
        catch
            ""
        end
        close(n.mensajes)
    end
    return n
end

"Espera a que el núcleo esté listo (como mucho `limite` s): true, o false si no ha llegado (o se ha cerrado)."
function esperar(n::Nucleo, limite)
    timedwait(() -> n.listo || !process_running(n.proceso), Float64(limite); pollint = 0.1)
    return listo(n)
end

function mandar(n::Nucleo, x)
    write(n.proceso, escribir_json(x) * "\n")
    flush(n.proceso)
end

"""Mata el núcleo (aunque esté ocupado), con lo que haya lanzado: uv lanza Python, y en Windows matar uv no lo mata
(seguiría calculando y con los ficheros abiertos)."""
function matar(n)
    n === nothing && return
    try
        if Sys.iswindows() && process_running(n.proceso)
            run(pipeline(`taskkill /F /T /PID $(getpid(n.proceso))`; stdout = devnull, stderr = devnull); wait = true)
        end
    catch
    end
    try
        kill(n.proceso)
    catch
    end
end

"""
    pedir(n, peticion; limite, detener = () -> false, julia = nothing) -> Dict | :tiempo | :detenido | :cerrado

Manda una petición y espera su respuesta. Mientras, si el bloque llama a `julia(…)`, `julia(código, variables)`
lo calcula (y devuelve {datos, salida, error}). Si pasa el `limite` o `detener()` dice que se pare, :tiempo o
:detenido (quien llama mata el núcleo: un cálculo de Python en marcha no se puede cortar de otra forma).
"""
function pedir(n::Nucleo, peticion::AbstractDict; limite = 60.0, detener = () -> false, julia = nothing)
    n.numero += 1
    id = n.numero
    mandar(n, merge(peticion, Dict("id" => id)))
    final = time() + limite
    while true
        quedan = final - time()
        quedan <= 0 && return :tiempo
        timedwait(() -> isready(n.mensajes) || !isopen(n.mensajes) || detener(), quedan; pollint = 0.05)
        detener() && return :detenido
        isready(n.mensajes) || (isopen(n.mensajes) ? continue : return :cerrado)
        m = take!(n.mensajes)
        m isa AbstractDict || continue
        if haskey(m, "julia")
            r = julia === nothing ? Dict("error" => "julia(): no disponible aquí") :
                try
                    julia(string(m["codigo"]), get(m, "variables", Dict{String, Any}()))
                catch e
                    Dict("error" => sprint(showerror, e))
                end
            mandar(n, Dict("op" => "julia", "julia" => m["julia"], "datos" => get(r, "datos", nothing),
                           "salida" => string(something(get(r, "salida", ""), "")), "error" => get(r, "error", nothing)))
            final = time() + limite           # (el tiempo de Julia no cuenta para el bloque)
            continue
        end
        get(m, "id", nothing) == id && return m
    end
end

"Ejecuta un bloque en la sesión de `pagina` (ver `pedir`): el resultado, con la forma del de /api/ejecutar, o un Symbol."
function ejecutar(n::Nucleo, pagina, codigo, carpeta; consola = false, compartido = Dict{String, Any}(), kw...)
    r = pedir(n, Dict("op" => "ejecutar", "pagina" => pagina, "codigo" => codigo, "carpeta" => carpeta,
                      "consola" => consola, "compartido" => compartido); kw...)
    return r isa AbstractDict ? r["resultado"] : r
end

"La sesión de `pagina` (su identificador)."
function sesion(n::Nucleo, pagina; limite = 10.0)
    r = pedir(n, Dict("op" => "sesion", "pagina" => pagina); limite)
    return r isa AbstractDict ? string(r["sesion"]) : ""
end

"Olvida la sesión de `pagina`: la siguiente ejecución empieza de cero (su identificador nuevo)."
function reiniciar(n::Nucleo, pagina; limite = 10.0)
    r = pedir(n, Dict("op" => "reiniciar", "pagina" => pagina); limite)
    return r isa AbstractDict ? string(r["sesion"]) : ""
end

end # module NucleoPython
