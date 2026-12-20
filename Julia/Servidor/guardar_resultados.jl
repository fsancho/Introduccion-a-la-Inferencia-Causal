#=
guardar_resultados.jl — precalcula la salida de los bloques ejecutables de una página

    julia --project=. Julia/Servidor/guardar_resultados.jl Temas/<Capítulo>/index.html [otra.html …]

(desde la raíz del libro, con su entorno: hace falta Plots, no el servidor.)

Ejecuta, en orden y en una sesión nueva, todos los bloques `~~~~Julia live`
de cada página y, si el códice tiene Python y el ordenador uv, también los `~~~~ Python live` (con el núcleo de
Python del servidor, src/python.jl: con todos sus paquetes, también los que no hay en el navegador; con lo que
compartan los bloques de Julia, y su julia(…), en la sesión de Julia de la página). Los de otros lenguajes se apuntan
sin resultado. Escribe junto a la página sus resultados (texto y figuras):
index.html → index.salidas.js. Publícalo con la página: un alumno que no tenga el
servidor arrancado verá esas salidas bajo cada bloque (md/ejecutable.js las carga).

Vuelve a ejecutarlo cuando cambies los bloques de la página: un bloque cuyo código
ya no coincide con el guardado no muestra resultado (para no enseñar uno falso).

De paso, los EJERCICIOS (`~~~~ Julia live ejercicio`, con sus pruebas y su solución: src/ejercicios.jl; también los
de Python, con su núcleo, y los de JavaScript, con Node: src/ejercicios_javascript.js):
en otra sesión, ejecuta la página con la SOLUCIÓN en el sitio de cada ejercicio y, tras él, sus pruebas, y avisa si
la solución no las pasa (unas pruebas mal escritas no deben llegar al lector). Las pruebas y la solución de cada
ejercicio se guardan con su bloque: así el panel sabe que hay que volver a comprobarlo si cambian.

SOLO LOS EJERCICIOS, para otra herramienta (herramientas/ejercicios/proponer_ejercicios.jl comprueba así los que
propone un modelo, en una página provisional):

    julia --project=. Julia/Servidor/guardar_resultados.jl --ejercicios=<salida.json> pagina.html …

no escribe los .salidas.js ni pone al día la ayuda: escribe en <salida.json>, por página, lo que ha dado cada ejercicio,
`{"<pagina>": [{"bloque", "linea", "lenguaje", "estado", "avisos"}]}`, con estado «pasa», «falla» o «sin_comprobar».
=#

include(joinpath(@__DIR__, "src", "ejecutor.jl"))
using .Ejecutor

const RAIZ = normpath(joinpath(@__DIR__, "..", ".."))
include(joinpath(@__DIR__, "src", "configuracion.jl"))   # libro.toml: la carpeta de las librerías

# Los bloques ejecutables de una página, de cualquier lenguaje (src/bloques.jl: los mismos que ven la página y el
# panel, en el mismo orden). Este servidor ejecuta los de Julia; los demás se guardan sin resultado
include(joinpath(@__DIR__, "src", "bloques.jl"))
using .Bloques
include(joinpath(@__DIR__, "src", "ejercicios.jl"))
using .Ejercicios
include(joinpath(@__DIR__, "src", "python.jl"))
using .NucleoPython
# Python, con el núcleo del servidor, si el códice lo tiene y hay uv (si no, sus bloques se quedan sin resultado: el
# navegador del lector los ejecuta con Pyodide)
const CON_PYTHON = first(NucleoPython.disponible(configuracion_libro(RAIZ)))
const EJECUTA = CON_PYTHON ? ("julia", "python") : ("julia",)
# (los que se ejecutan EN EL NAVEGADOR del lector, también sin servidor: no necesitan resultado guardado)
const EN_EL_NAVEGADOR = ("javascript", "python")
const NUCLEO = Ref{Any}(nothing)

"El núcleo de Python (se lanza la primera vez que hace falta; la primera de todas, uv instala los paquetes)."
function nucleo()
    if NUCLEO[] === nothing || !NucleoPython.listo(NUCLEO[])
        println("  (preparando Python con uv: la primera vez descarga Python y los paquetes del códice)")
        NUCLEO[] = NucleoPython.lanzar(configuracion_libro(RAIZ))
        NucleoPython.esperar(NUCLEO[], 1800) || error("no se ha podido arrancar Python con uv: " * NUCLEO[].fallo)
    end
    return NUCLEO[]
end

"Un bloque de Python en la sesión `id` (con lo compartido hasta ahí; su julia(…), en la sesión de Julia `id`)."
function ejecutar_python(id, codigo, carpeta_py, carpeta; consola, compartido)
    julia(c, variables) = (r = Ejecutor.ejecutar(id, c, carpeta; datos = true, variables);
                           Dict("datos" => get(r, "datos", nothing), "salida" => r["salida"], "error" => r["error"]))
    r = NucleoPython.ejecutar(nucleo(), id, codigo, carpeta_py; consola, compartido, limite = 300.0, julia)
    if r isa Symbol
        NucleoPython.matar(NUCLEO[]); NUCLEO[] = nothing
        return Dict{String, Any}("salida" => "", "valor" => nothing, "figuras" => [], "segundos" => 0,
                                 "error" => r === :tiempo ? "tiempo agotado (300 s)" : "Python se ha cerrado")
    end
    return r
end

"""La carpeta de prácticas de la página (opción libroLive = {folder: '…'}), o la de las librerías (libro.toml)."""
function carpeta_de(texto)
    m = match(r"libroLive\s*=\s*\{[^}]*folder\s*:\s*['\"]([^'\"]+)['\"]", texto)
    return m === nothing ? carpeta_codigo(RAIZ, "librerias") : normpath(joinpath(RAIZ, m.captures[1]))
end

# ── Un JSON mínimo (el entorno del libro no tiene JSON.jl) ──
function json(io, x)
    if x === nothing
        print(io, "null")
    elseif x isa Bool || x isa Number
        print(io, x)
    elseif x isa AbstractString
        print(io, '"')
        for c in x
            c == '"'  ? print(io, "\\\"") : c == '\\' ? print(io, "\\\\") :
            c == '\n' ? print(io, "\\n")  : c == '\r' ? print(io, "\\r")  :
            c == '\t' ? print(io, "\\t")  : c == '<'  ? print(io, "\\u003c") :   # (que no cierre el <script>)
            c < ' '   ? print(io, "\\u", string(UInt16(c), base = 16, pad = 4)) : print(io, c)
        end
        print(io, '"')
    elseif x isa AbstractDict
        print(io, '{')
        for (k, (clave, valor)) in enumerate(x)
            k > 1 && print(io, ',')
            json(io, string(clave)); print(io, ':'); json(io, valor)
        end
        print(io, '}')
    else                                   # vectores
        print(io, '[')
        for (k, v) in enumerate(x)
            k > 1 && print(io, ',')
            json(io, v)
        end
        print(io, ']')
    end
end

function guardar(pagina)
    texto = read(pagina, String)
    codigos = bloques_de_pagina(texto)
    if isempty(codigos)
        println(pagina, ": no tiene bloques ejecutables")
        return
    end
    carpeta = carpeta_de(texto)
    id = "guardar:" * abspath(pagina)
    Ejecutor.reiniciar(id)
    CON_PYTHON && any(b -> b.lenguaje == "python", codigos) && NucleoPython.reiniciar(nucleo(), id)
    carpeta_py = something(get(Dict(lenguajes_codigo(RAIZ)), "python", nothing), Dict("librerias" => "Python/Librerias"))["librerias"]
    carpeta_py = normpath(joinpath(RAIZ, carpeta_py))
    compartido = Dict{String, Any}()           # (lo que comparten los bloques, para los de Python que vienen detrás)
    resultados = Dict{String, Any}[]
    sin_ejecutor = String[]
    for (k, (; codigo, lenguaje, consola, interactivo, ejercicio, pruebas, solucion)) in enumerate(codigos)
        # (un ejercicio guarda sus pruebas y su solución: si cambian, el panel pide volver a comprobarlo)
        extra = ejercicio ? Dict{String, Any}("ejercicio" => Dict("pruebas" => pruebas, "solucion" => solucion)) : Dict{String, Any}()
        # (un bloque de otro lenguaje se apunta con su código y sin resultado: así la página y el panel emparejan cada
        #  bloque con el suyo por su posición, y la página lo muestra sin salida)
        if !(lenguaje in EJECUTA)
            push!(resultados, merge(Dict{String, Any}("codigo" => codigo, "lenguaje" => lenguaje, "resultado" => nothing), extra))
            if lenguaje in EN_EL_NAVEGADOR
                println("  bloque $k ($lenguaje): se ejecuta en el navegador del lector, sin resultado guardado")
            else
                lenguaje in sin_ejecutor || push!(sin_ejecutor, lenguaje)
                println("  bloque $k ($lenguaje): este servidor no lo ejecuta, sin resultado guardado")
            end
            continue
        end
        r = lenguaje == "python" ? ejecutar_python(id, codigo, carpeta_py, carpeta; consola, compartido) :
                                   Ejecutor.ejecutar(id, codigo, carpeta; consola, interactivo)
        r isa AbstractDict && get(r, "compartido", nothing) isa AbstractDict && merge!(compartido, r["compartido"])
        delete!(r, "sesion")
        push!(resultados, merge(Dict{String, Any}("codigo" => codigo, "resultado" => r), extra))
        estado = r["error"] === nothing ? "bien" : "ERROR: " * first(split(r["error"], '\n'))
        if consola          # en modo consola, los errores van en cada expresión
            errores = [first(split(e["error"], '\n')) for e in r["consola"] if e["error"] !== nothing]
            estado = "consola, $(length(r["consola"])) expresiones" *
                     (isempty(errores) ? "" : "; con error: " * join(errores, " | "))
        end
        println("  bloque $k ($(lenguaje == "julia" ? "" : lenguaje * ", ")$(r["segundos"]) s): $estado")
    end
    salida = replace(pagina, r"\.html?$"i => "") * ".salidas.js"
    open(salida, "w") do io
        println(io, "// Resultados guardados de los bloques ejecutables de ", basename(pagina),
                " (Julia/Servidor/guardar_resultados.jl). No editar a mano.")
        print(io, "window.LIBRO_SALIDAS = ")
        json(io, Dict("bloques" => resultados))
        println(io, ";")
    end
    println(pagina, " → ", salida, " (", length(codigos), " bloques, ",
            round(filesize(salida) / 1024, digits = 1), " KB)")
    isempty(sin_ejecutor) || println("  (sin ejecutor en este códice: ", join(sin_ejecutor, ", "), ")")
    comprobar_ejercicios(pagina, codigos, carpeta, carpeta_py, compartido)
end

"Solo los ejercicios de una página (`--ejercicios=`): lo que ha dado cada uno, sin escribir sus salidas."
function solo_ejercicios(pagina)
    texto = read(pagina, String)
    codigos = bloques_de_pagina(texto)
    carpeta_py = something(get(Dict(lenguajes_codigo(RAIZ)), "python", nothing), Dict("librerias" => "Python/Librerias"))["librerias"]
    return comprobar_ejercicios(pagina, codigos, carpeta_de(texto), normpath(joinpath(RAIZ, carpeta_py)), Dict{String, Any}())
end

"""
Los ejercicios de la página: los que tienen pruebas y solución se comprueban (la página entera, en una sesión nueva,
con la solución en el sitio de cada ejercicio y sus pruebas detrás): los de Julia, con el servidor; los de Python, con
su núcleo (si hay uv); los de JavaScript, con Node (src/ejercicios_javascript.js). De los demás, se dice por qué no.
"""
function comprobar_ejercicios(pagina, codigos, carpeta, carpeta_py, compartido)
    any(b -> b.ejercicio, codigos) || return Dict{String, Any}[]
    println("  Ejercicios:")
    comprobable(b, l) = b.ejercicio && b.lenguaje == l && !isempty(b.pruebas) && !isempty(b.solucion)
    hay = Dict(l => any(b -> comprobable(b, l), codigos) for l in ("julia", "python", "javascript"))
    # (sin uv o sin Node, los de su lenguaje no se comprueban: se dice)
    hay["python"] && !CON_PYTHON && (hay["python"] = false)
    node = Sys.which("node")
    hay["javascript"] && node === nothing && (hay["javascript"] = false)
    id = "ejercicios:" * abspath(pagina)
    # Julia hace falta también si un bloque de Python de un ejercicio que se comprueba llama a julia(…)
    con_julia = hay["julia"] || hay["python"]
    con_julia && Ejecutor.reiniciar(id)
    hay["python"] && NucleoPython.reiniciar(nucleo(), id)
    compartido_py = Dict{String, Any}()
    pasos_js = Dict{String, Any}[]                 # (los de JavaScript, para Node, al final)
    nombres = Dict{Int, String}()
    avisos = Dict{Int, Vector{String}}()
    estados = Dict{Int, String}()                  # (pasa, falla; sin estado, sin comprobar)
    decir(k, texto) = push!(get!(avisos, k, String[]), texto)
    fallar(k, texto) = (estados[k] = "falla"; decir(k, texto))
    # (lo que comparten los bloques de Julia, para los de JavaScript: sin guardar(…) antes, se recoge aquí)
    ejecutar(b, codigo) = b.lenguaje == "julia" ?
        (r = Ejecutor.ejecutar(id, codigo, carpeta; consola = b.consola, interactivo = b.interactivo);
         get(r, "compartido", nothing) isa AbstractDict && merge!(compartido, r["compartido"]); r) :
        (r = ejecutar_python(id, codigo, carpeta_py, carpeta; consola = false, compartido = compartido_py);
         r isa AbstractDict && get(r, "compartido", nothing) isa AbstractDict && merge!(compartido_py, r["compartido"]); r)
    function informar(k, b, lista, error_pruebas)
        malas = filter(p -> !p["ok"], lista)
        if error_pruebas !== nothing
            fallar(k, "AVISO: las pruebas dan un error: " * first(split(error_pruebas, '\n')))
        elseif isempty(lista)
            fallar(k, "AVISO: el bloque de pruebas no tiene ninguna prueba")
        elseif isempty(malas)
            estados[k] = "pasa"
            decir(k, "la solución pasa sus $(length(lista)) pruebas")
        else
            fallar(k, "AVISO: la solución NO pasa $(length(malas)) de sus $(length(lista)) pruebas:")
            for p in malas
                decir(k, "  " * replace(p["codigo"], '\n' => " ") * (haskey(p, "error") ? "  → " * p["error"] :
                         haskey(p, "obtenido") ? "  → da " * p["obtenido"] * (haskey(p, "esperado") ? "; se esperaba " * p["esperado"] : "") :
                         "  → no se ha evaluado"))
            end
        end
    end
    for (k, b) in enumerate(codigos)
        l = b.lenguaje
        se_ejecuta = (l == "julia" && con_julia) || (l == "python" && hay["python"]) || (l == "javascript" && hay["javascript"])
        if !b.ejercicio
            if l == "javascript"
                hay["javascript"] && push!(pasos_js, Dict{String, Any}("k" => k, "tipo" => "bloque", "codigo" => b.codigo))
            elseif se_ejecuta
                ejecutar(b, b.codigo)
            end
            continue
        end
        nombres[k] = "    bloque $k (línea $(b.linea), $l)"
        if isempty(b.pruebas)
            decir(k, "AVISO: ejercicio sin bloque de pruebas (`~~~~ $l pruebas`, justo detrás)")
            se_ejecuta && l != "javascript" && ejecutar(b, b.codigo)
        elseif isempty(b.solucion)
            decir(k, "sin solución (`~~~~ $l solucion`): no se comprueba que sus pruebas sean correctas")
            if l == "javascript"
                hay["javascript"] && push!(pasos_js, Dict{String, Any}("k" => k, "tipo" => "bloque", "codigo" => b.codigo))
            elseif se_ejecuta
                ejecutar(b, b.codigo)
            end
        elseif l == "python" && !CON_PYTHON
            decir(k, "sin uv, su solución no se comprueba aquí (se comprueba en el navegador del lector)")
        elseif l == "javascript" && node === nothing
            decir(k, "sin Node, su solución no se comprueba aquí (se comprueba en el navegador del lector)")
        elseif l == "javascript"
            push!(pasos_js, Dict{String, Any}("k" => k, "tipo" => "solucion", "codigo" => b.solucion))
            push!(pasos_js, Dict{String, Any}("k" => k, "tipo" => "pruebas", "codigo" => programa_pruebas(b.pruebas; lenguaje = l),
                                              "texto" => b.pruebas))
        elseif !(l in ("julia", "python"))
            decir(k, "este servidor no ejecuta $l: su solución no se comprueba")
        else
            r = ejecutar(b, b.solucion)
            if r["error"] !== nothing
                fallar(k, "AVISO: la solución da un error: " * first(split(r["error"], '\n')))
                continue
            end
            r = ejecutar(b, programa_pruebas(b.pruebas; lenguaje = l))
            lista, _ = resultados_pruebas(b.pruebas, something(r["salida"], ""); lenguaje = l)
            informar(k, b, lista, r["error"])
        end
    end
    # Los de JavaScript, con Node: todos los pasos de la página en un mismo contexto
    if !isempty(pasos_js) && any(p -> p["tipo"] == "pruebas", pasos_js)
        f = tempname() * ".json"
        open(io -> json(io, Dict("librerias" => carpetas_codigo(RAIZ, "librerias")["javascript"], "compartido" => compartido,
                                 "pasos" => [Dict(k => v for (k, v) in p if k != "texto") for p in pasos_js])), f, "w")
        salida = try
            read(Cmd(`$node $(joinpath(@__DIR__, "src", "ejercicios_javascript.js")) $f`; dir = carpeta), String)
        catch e
            for p in pasos_js
                p["tipo"] == "pruebas" && fallar(p["k"], "AVISO: Node ha fallado: " * first(sprint(showerror, e), 200))
            end
            ""
        end
        rm(f; force = true)
        respuestas = Dict{Tuple{Int, String}, Any}()
        for linea in split(salida, '\n')
            isempty(strip(linea)) && continue
            r = NucleoPython.leer_json(linea)
            respuestas[(Int(r["k"]), r["tipo"])] = r
        end
        for p in pasos_js
            p["tipo"] == "pruebas" || continue
            k = p["k"]
            sol = get(respuestas, (k, "solucion"), nothing)
            pr = get(respuestas, (k, "pruebas"), nothing)
            if sol === nothing || pr === nothing
                haskey(avisos, k) || fallar(k, "AVISO: Node no ha dicho nada de este ejercicio")
            elseif sol["error"] !== nothing
                fallar(k, "AVISO: la solución da un error: " * first(split(sol["error"], '\n')))
            else
                lista, _ = resultados_pruebas(p["texto"], something(pr["salida"], ""); lenguaje = "javascript")
                informar(k, nothing, lista, pr["error"])
            end
        end
    end
    for k in sort(collect(keys(nombres)))
        for (i, a) in enumerate(get(avisos, k, String[]))
            println(i == 1 ? nombres[k] * ": " * a : "      " * a)
        end
    end
    return [Dict{String, Any}("bloque" => k, "linea" => codigos[k].linea, "lenguaje" => codigos[k].lenguaje,
                              "estado" => get(estados, k, "sin_comprobar"), "avisos" => get(avisos, k, String[]))
            for k in sort(collect(keys(nombres)))]
end

isempty(ARGS) && println("Uso: julia --project=. Julia/Servidor/guardar_resultados.jl [--ejercicios=salida.json] pagina.html …")
const SOLO_EJERCICIOS = let i = findfirst(a -> startswith(a, "--ejercicios="), ARGS)
    i === nothing ? nothing : String(split(ARGS[i], "="; limit = 2)[2])
end
const PAGINAS = filter(a -> !startswith(a, "--"), ARGS)

# De paso, la ayuda emergente de las librerías (md/ayuda_julia.js), si alguna ha cambiado
# (en otro proceso: carga todas las librerías)
SOLO_EJERCICIOS === nothing && try
    run(`$(Base.julia_cmd()) --project=$RAIZ $(joinpath(RAIZ, "herramientas", "ayuda", "generar_ayuda.jl")) --si-hace-falta`)
catch e
    println("(No se ha podido actualizar la ayuda de las librerías: ", sprint(showerror, e), ")")
end

Ejecutor.Idioma.cargar!(RAIZ)            # (los mensajes que se guardan, en el idioma del códice)
Ejecutor.preparar()
if SOLO_EJERCICIOS === nothing
    foreach(guardar, PAGINAS)
else
    resultados = Dict{String, Any}()
    for p in PAGINAS
        resultados[p] = try
            solo_ejercicios(p)
        catch e
            [Dict{String, Any}("bloque" => 0, "linea" => 0, "lenguaje" => "", "estado" => "falla",
                               "avisos" => ["AVISO: " * first(sprint(showerror, e), 300)])]
        end
    end
    open(io -> json(io, resultados), SOLO_EJERCICIOS, "w")
end
NucleoPython.matar(NUCLEO[])
