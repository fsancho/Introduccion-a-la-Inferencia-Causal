#=
ejecutor.jl — ejecuta los bloques de código de las páginas del libro

Se carga en el PROCESO DE TRABAJO (un Julia aparte que arranca el servidor, con el
entorno del libro), nunca en el del servidor: si un bloque se queda colgado, el
servidor mata ese proceso y arranca otro, sin caerse él.

También lo usa `guardar_resultados.jl` para precalcular las salidas de una página.

Cada página tiene su SESIÓN: un módulo de Julia propio donde se van ejecutando sus
bloques, como en un cuaderno (lo que define un bloque lo ven los siguientes).
De cada ejecución se devuelve:
  - la salida de texto (println, show, avisos y errores);
  - las figuras que se muestran con display(...) (Plots) y las animaciones (gif); en los
    bloques interactivos (`~~~~ Julia live interactivo`), cada figura de Plots lleva además su
    versión para Plotly (datos y maquetación en JSON), que la página dibuja con plotly.js: se
    puede girar (3D), acercar y consultar cada punto;
  - el valor de la última línea, como en el REPL (salvo si acaba en ';');
  - lo que el bloque COMPARTE con los bloques de otros lenguajes de la página, `compartir(nombre, valor)`
    (p. ej. unos puntos que calcula Julia y dibuja un bloque de JavaScript con three.js): «compartido»,
    nombre → datos simples (números, cadenas, vectores, diccionarios), que el servidor manda en JSON y
    guardar_resultados.jl guarda con el resultado (así lo usan también las páginas sin servidor).
=#

module Ejecutor

using Base64
import REPL      # REPL.softscope: las reglas de ámbito de la consola (y de VS Code), ver `ejecutar_texto`
# Los mensajes al lector, en el idioma del códice (quien carga el ejecutor llama a Ejecutor.Idioma.cargar!(raiz))
include("idioma.jl")
using .Idioma

"""
Ejecuta un texto de código en el módulo de la sesión con las reglas de ámbito de la consola de
Julia ("soft scope"), como VS Code al ejecutar celdas: así un bucle de primer nivel puede
modificar una variable global (`s = 0; for x in v; s += x; end`), que ejecutado como fichero
daría un error de variable no definida.
"""
ejecutar_texto(modulo, codigo, fichero) = Base.include_string(REPL.softscope, modulo, codigo, fichero)

"""Sesión de una página: su módulo, su identificador y su carpeta de trabajo."""
mutable struct Sesion
    modulo::Module
    id::String
    directorio::String      # carpeta temporal: allí se escriben los ficheros que cree el código (p. ej. los gif)
end

const SESIONES = Dict{String, Sesion}()     # página → sesión
const CONTADOR = Ref(0)                    # para dar nombres distintos a los módulos
const PROCESO = string(rand(UInt32), base = 36)   # distingue este proceso de trabajo de los siguientes
const INTERACTIVO = Ref(false)              # ¿el bloque que se ejecuta es interactivo?
const MAX_TEXTO = 30_000                   # caracteres de salida de texto que se devuelven como máximo

"""Prepara el proceso: carga Plots (lo más lento) para que la primera ejecución sea rápida."""
function preparar()
    ENV["GKSwstype"] = "nul"                # GR sin ventanas (las figuras solo se guardan)
    try
        Core.eval(Main, :(using Plots))
        Core.eval(Main, :(Plots.png(Plots.plot([1, 2]), tempname() * ".png")))   # compila el dibujo de una figura
    catch e
        @warn "No se ha podido cargar Plots" exception = e
    end
    return true
end

"""
    incluir(modulo, cargados, ruta)

El `include` de una sesión. Como cada bloque suele empezar cargando su librería
(`include("Ejemplo.jl")`), un fichero que ya se cargó en la sesión y no ha cambiado
desde entonces no se vuelve a cargar (si se ha modificado, sí).
"""
function incluir(modulo::Module, cargados::Dict{String, Float64}, ruta::AbstractString)
    actual = Base.source_path(nothing)                     # el fichero (o bloque) que hace el include
    base = actual === nothing ? pwd() : dirname(actual)
    completa = normpath(isabspath(ruta) ? ruta : joinpath(base, ruta))
    fecha = isfile(completa) ? mtime(completa) : 0.0
    get(cargados, completa, -1.0) == fecha && return nothing
    resultado = Base.include(modulo, completa)
    cargados[completa] = fecha
    return resultado
end

"""
Hace que este proceso ignore el Ctrl+C de la consola. Lo llama el servidor en su proceso de
trabajo: Ctrl+C llega a TODOS los procesos de la ventana, y el de trabajo debe cerrarlo el
servidor con orden, no morir por su cuenta (lo que llenaba la consola de errores al pararlo).
(No lo llama guardar_resultados.jl, que sí debe poder pararse con Ctrl+C.)
"""
function ignorar_ctrl_c()
    if Sys.iswindows()
        # SetConsoleCtrlHandler(NULL, TRUE): el proceso deja de recibir Ctrl+C
        ccall((:SetConsoleCtrlHandler, "kernel32"), stdcall, Cint, (Ptr{Cvoid}, Cint), C_NULL, 1)
    else
        ccall(:signal, Ptr{Cvoid}, (Cint, Ptr{Cvoid}), 2, Ptr{Cvoid}(1))      # SIGINT → SIG_IGN
    end
    return nothing
end

"""La sesión de una página (se crea la primera vez)."""
function sesion(pagina::String)
    return get!(SESIONES, pagina) do
        CONTADOR[] += 1
        # Un módulo nuevo (con Base), con su `eval` y su `include` (el de `incluir`)
        modulo = Module(Symbol("Sesion_", CONTADOR[]))
        cargados = Dict{String, Float64}()
        Core.eval(modulo, :(eval(x) = Core.eval($modulo, x)))
        Core.eval(modulo, :(include(ruta) = $incluir($modulo, $cargados, ruta)))
        Core.eval(modulo, :(compartir(nombre, valor; digitos = 6) = $compartir(nombre, valor; digitos)))
        # (en inglés, share: diseno/PLAN_IDIOMAS.md, fase 1, paso 1.5)
        Core.eval(modulo, :(share(name, value; digits = 6) = $compartir(name, value; digitos = digits)))
        Sesion(modulo, PROCESO * "-" * string(CONTADOR[]), mktempdir())
    end
end

"""Identificador de la sesión de una página (la crea si no existe)."""
id_sesion(pagina::String) = sesion(pagina).id

"""Olvida la sesión de una página: la siguiente ejecución empieza de cero."""
function reiniciar(pagina::String)
    delete!(SESIONES, pagina)
    return id_sesion(pagina)
end

# ───────────────────────── Compartir datos con los bloques de otros lenguajes ─────────────────────────
const COMPARTIDO = Dict{String, Any}()      # lo que comparte el bloque en curso: nombre → datos
const MAX_COMPARTIDO = 2_000_000            # números, como mucho, en lo que comparte un bloque

"""
    compartir(nombre, valor; digitos = 6) -> nothing

Deja `valor` a los bloques de OTROS lenguajes de la página (los de JavaScript lo leen en `compartido.nombre`;
los de Python, en `compartido["nombre"]`), en datos simples: los números, redondeados a `digitos` cifras
significativas; los vectores, tuplas y conjuntos, listas; una MATRIZ, la lista de sus FILAS (una matriz n×3 de
puntos, n puntos [x, y, z]); una NamedTuple o un diccionario, un objeto con sus claves; cualquier otra
estructura, un objeto con sus campos. Lo compartido viaja con el resultado del bloque y se guarda con él.
"""
function compartir(nombre, valor; digitos::Integer = 6)
    cuenta = Ref(0)
    COMPARTIDO[string(nombre)] = a_datos(valor, digitos, cuenta)
    return nothing
end

function contar!(n)
    n[] += 1
    n[] > MAX_COMPARTIDO && error(t("demasiados datos para otro lenguaje (más de {max} números): redúcelos antes";
                                     max = MAX_COMPARTIDO))
    return nothing
end
a_datos(x::Bool, d, n) = x
a_datos(x::Integer, d, n) = (contar!(n); typemin(Int) <= x <= typemax(Int) ? Int(x) : Float64(x))
a_datos(x::AbstractFloat, d, n) = (contar!(n); isfinite(x) ? round(Float64(x); sigdigits = d) : nothing)
a_datos(x::Real, d, n) = a_datos(float(x), d, n)
a_datos(x::Complex, d, n) = [a_datos(real(x), d, n), a_datos(imag(x), d, n)]
a_datos(::Union{Nothing, Missing}, d, n) = nothing
a_datos(x::Union{AbstractString, Symbol, AbstractChar}, d, n) = string(x)
a_datos(x::Union{AbstractVector, Tuple, AbstractSet}, d, n) = Any[a_datos(v, d, n) for v in x]
a_datos(x::AbstractArray, d, n) = Any[a_datos(collect(selectdim(x, 1, i)), d, n) for i in axes(x, 1)]   # filas
a_datos(x::NamedTuple, d, n) = Dict{String, Any}(string(k) => a_datos(v, d, n) for (k, v) in pairs(x))
a_datos(x::AbstractDict, d, n) = Dict{String, Any}(string(k) => a_datos(v, d, n) for (k, v) in x)
a_datos(x::Union{Type, Function, Module}, d, n) = string(x)         # (sus campos no son datos)
a_datos(x::Pair, d, n) = Any[a_datos(first(x), d, n), a_datos(last(x), d, n)]
function a_datos(x, d, n)
    T = typeof(x)
    (isstructtype(T) && fieldcount(T) > 0) || return string(x)
    return Dict{String, Any}(string(f) => a_datos(getfield(x, f), d, n) for f in fieldnames(T))
end

# ───────────────────────── Llamadas desde JavaScript: julia(código, variables) ─────────────────────────
# Un bloque de JavaScript puede pedir a la sesión de Julia de la página que calcule algo
# (`await julia("lorenz(ρ = r)", {r: 20})`): las VARIABLES llegan como datos JSON y se definen en la sesión
# antes de ejecutar el código (`de_datos`), y el VALOR del código vuelve como datos (`a_datos`), no como texto.
const DATOS = Ref(false)                    # ¿la ejecución en curso devuelve su valor como datos?
const DIGITOS_DATOS = 10                    # cifras significativas del valor devuelto como datos

"""
    de_datos(x)

Lo que llega de JavaScript (JSON ya leído), en valores de Julia: las listas de números, vectores con su tipo
(`Vector{Int}`, `Vector{Float64}`); una lista de FILAS de números de la misma longitud, una MATRIZ (al revés
que `compartir`: los puntos [x, y] que llegan como lista, una matriz n×2); un objeto, un `Dict{String, Any}`;
`null`, `nothing`.
"""
de_datos(x) = x
de_datos(x::AbstractDict) = Dict{String, Any}(string(k) => de_datos(v) for (k, v) in x)
function de_datos(x::AbstractVector)
    v = estrechar(Any[de_datos(e) for e in x])
    if v isa Vector{Any} && !isempty(v) && all(e -> e isa Union{Vector{Int}, Vector{Float64}}, v) &&
       !isempty(v[1]) && all(e -> length(e) == length(v[1]), v)
        T = all(e -> e isa Vector{Int}, v) ? Int : Float64
        return T[v[i][j] for i in eachindex(v), j in eachindex(v[1])]   # filas iguales de números: una matriz
    end
    return v
end
"El tipo más estrecho de una lista: enteros, `Vector{Int}`; números, `Vector{Float64}`; textos, `Vector{String}`."
function estrechar(v::Vector{Any})
    isempty(v) && return v
    all(e -> e isa Integer && !(e isa Bool), v) && return Int[e for e in v]
    all(e -> e isa Real && !(e isa Bool), v) && return Float64[e for e in v]
    all(e -> e isa AbstractString, v) && return String[e for e in v]
    return v
end

"""Define en la sesión de la página las variables que manda JavaScript (nombres de Julia válidos)."""
function definir_variables(pagina::String, variables::AbstractDict)
    s = sesion(pagina)
    for (k, v) in variables
        nombre = string(k)
        Base.isidentifier(nombre) || error(t("julia(): «{nombre}» no vale como nombre de variable de Julia"; nombre))
        Core.eval(s.modulo, :($(Symbol(nombre)) = $(QuoteNode(de_datos(v)))))
    end
end

# ───────────────────────── Figuras: lo que se muestra con display(...) ─────────────────────────

"""
Una pantalla para `display`: en lugar de abrir una ventana, guarda cada figura. Lo que no
es una figura (una matriz, un tablero...) lo escribe como texto en la salida del bloque,
como el REPL. (La pantalla de texto de Julia escribiría en la consola del proceso, que el
alumno no ve.)
"""
struct Captura <: AbstractDisplay
    figuras::Vector{Dict{String, String}}
    modulo::Module
end

function Base.display(d::Captura, x)
    figura = como_figura(x)
    if figura === nothing
        show(IOContext(stdout, :limit => true, :displaysize => (30, 100), :module => d.modulo),
             MIME("text/plain"), x)
        println()
    else
        push!(d.figuras, figura)
    end
    return nothing
end
Base.display(d::Captura, ::MIME, x) = display(d, x)

"""Si `x` es una figura (o una animación), su imagen en base64; si no, `nothing`."""
function como_figura(x)
    # Animación de Plots (lo que devuelven gif(...) y animar(...)): el fichero .gif
    if hasproperty(x, :filename) && x.filename isa AbstractString &&
       endswith(lowercase(x.filename), ".gif") && isfile(x.filename)
        return Dict("tipo" => "image/gif", "datos" => base64encode(read(x.filename)))
    end
    if showable(MIME("image/png"), x)
        figura = Dict("tipo" => "image/png", "datos" => base64encode(repr(MIME("image/png"), x)))
        INTERACTIVO[] && (json = como_plotly(x)) !== nothing && (figura["plotly"] = json)
        return figura
    end
    return nothing
end

"""
La figura de Plots `x` en el formato de Plotly: `{"data": [...], "layout": {...}}`, o `nothing`
si `x` no es una figura de Plots. No hace falta ningún paquete más: el backend `plotly` viene
con Plots, y sus funciones sirven para una figura hecha con GR (se cargan sin cambiar de backend).
Se llama después de dibujar el PNG, que deja la figura preparada (márgenes, ejes...).
"""
function como_plotly(x)
    T = typeof(x)
    (nameof(T) === :Plot && nameof(parentmodule(T)) === :Plots) || return nothing
    Plots = parentmodule(T)
    try
        # (sin el aviso de que faltan PlotlyBase y PlotlyKaleido: solo sirven para guardar PNG con Plotly)
        Base.CoreLogging.with_logger(Base.CoreLogging.NullLogger()) do
            Base.invokelatest(Plots._initialize_backend, Plots.PlotlyBackend())
        end
        # (las funciones del backend se acaban de definir: hay que buscarlas en el "mundo" más reciente)
        json = Base.invokelatest() do
            Plots.JSON.json(Dict("data" => Plots.plotly_series(x), "layout" => Plots.plotly_layout(x)))
        end
        # Para dibujar sobran las 16 cifras decimales: con 6, el JSON pesa la mitad
        return replace(json, r"(\.\d{6})\d+" => s"\1")
    catch e
        @warn "No se ha podido convertir la figura a Plotly; se muestra como imagen" exception = e
        return nothing
    end
end

# ───────────────────────── Ejecutar un bloque ─────────────────────────

"""¿Acaba el código en ';'? (entonces, como en el REPL, no se muestra el valor)"""
function acaba_en_punto_y_coma(codigo)
    lineas = [replace(l, r"#.*$" => "") for l in split(codigo, '\n')]   # sin comentarios de línea
    texto = rstrip(join(lineas, '\n'))
    return endswith(texto, ';')
end

"""
El valor de la última línea como texto, como lo escribe el REPL (abreviado si es largo).
`:module`: los tipos de la sesión se escriben sin el nombre del módulo (`UISResult`, no `Sesion_1.UISResult`).
"""
function como_texto(x, modulo)
    io = IOBuffer()
    contexto = IOContext(io, :limit => true, :displaysize => (30, 100), :color => false, :module => modulo)
    show(contexto, MIME("text/plain"), x)
    return String(take!(io))
end

# (la marca «(en la línea N del bloque)», en el idioma del códice, para quitarla donde no vale)
function linea_del_bloque_re()
    m = split(t("(en la línea {n} del bloque)"), "{n}")
    return Regex("\\n  " * join(map(x -> replace(x, r"[\\^\$.|?*+()\[\]{}]" => s -> "\\" * s), m), "\\d+"))
end

"""El mensaje de un error, con la línea del bloque donde ocurrió (sin la pila completa)."""
function mensaje_de_error(e, pila, fichero)
    e isa LoadError && return mensaje_de_error(e.error, pila, fichero)
    io = IOBuffer()
    # invokelatest: el mensaje de un MethodError busca los métodos parecidos y consulta nombres
    # que acaba de definir el bloque; sin él, Julia ≥ 1.12 avisa de un acceso «en un mundo anterior».
    Base.invokelatest(showerror, IOContext(io, :limit => true), e)
    for marco in stacktrace(pila)
        if string(marco.file) == fichero
            print(io, "\n  ", t("(en la línea {n} del bloque)"; n = marco.line))
            break
        end
    end
    return String(take!(io))
end

"""Recorta un texto demasiado largo."""
recortar(s) = length(s) <= MAX_TEXTO ? s :
              first(s, MAX_TEXTO) * "\n… " * t("(salida recortada: {n} caracteres)"; n = length(s))

"""
El valor de un trozo de código ya ejecutado, para mostrarlo: si es una figura, se añade a
`figuras` y se devuelve `nothing`; si no, su texto (como el REPL). `nothing` si acaba en ';'.
"""
function presentar_valor(valor, codigo, s::Sesion, figuras)
    (valor === nothing || acaba_en_punto_y_coma(codigo)) && return nothing
    # invokelatest: con lo que acaba de definir el bloque, p. ej. sus propios `show`
    figura = cd(() -> Base.invokelatest(como_figura, valor), s.directorio)
    if figura !== nothing
        push!(figuras, figura)
        return nothing
    end
    return Base.invokelatest(como_texto, valor, s.modulo)
end

"""
    trozos(codigo) -> Vector{String}

Divide el código en sus expresiones de primer nivel, cada una con su texto (y los comentarios
que la acompañan), como las escribiría alguien en la consola: `x = 1`, una función entera...
Si hay un error de sintaxis, el último trozo es el resto del código (al ejecutarlo, dará el error).
"""
function trozos(codigo::String)
    lista = String[]
    pos = 1
    while pos <= ncodeunits(codigo)
        ex, siguiente = Meta.parse(codigo, pos; greedy = true, raise = false)
        if ex isa Expr && ex.head in (:error, :incomplete)
            push!(lista, codigo[pos:end])
            break
        end
        texto = strip(codigo[pos:prevind(codigo, siguiente)], '\n')
        isempty(strip(texto)) || push!(lista, texto)
        ex === nothing && break
        pos = siguiente
    end
    return lista
end

"""
    ejecutar(pagina, codigo, carpeta; consola = false) -> Dict

Ejecuta `codigo` en la sesión de `pagina`. `carpeta` es la carpeta (absoluta) en la que se
buscan los `include` del código, como si el bloque fuera un fichero de esa carpeta (la de las
librerías del libro: `include("Ejemplo.jl")`).

Con `interactivo = true` (los bloques `~~~~ Julia live interactivo`), las figuras de Plots llevan
también su versión para Plotly (ver `como_plotly`).

Con `consola = true` (los bloques `~~~~ Julia live repl`), el código se ejecuta expresión
por expresión, como si se escribiera en la consola de Julia, y se devuelve, en "consola", el
texto, la salida, las figuras, el valor y el error de cada una (un error no detiene las demás).
"""
function ejecutar(pagina::String, codigo::String, carpeta::String; consola::Bool = false, interactivo::Bool = false,
                  datos::Bool = false, variables = nothing)
    INTERACTIVO[] = interactivo
    DATOS[] = datos
    empty!(COMPARTIDO)
    try
        if variables isa AbstractDict && !isempty(variables)
            try
                definir_variables(pagina, variables)
            catch e
                return Dict{String, Any}("salida" => "", "valor" => nothing, "figuras" => Dict{String, String}[],
                                         "error" => sprint(showerror, e), "segundos" => 0.0, "sesion" => id_sesion(pagina))
            end
        end
        r = consola ? ejecutar_consola(pagina, codigo, carpeta) : ejecutar_normal(pagina, codigo, carpeta)
        isempty(COMPARTIDO) || (r["compartido"] = copy(COMPARTIDO))      # (solo si comparte algo)
        return r
    finally
        INTERACTIVO[] = false
        DATOS[] = false
        empty!(COMPARTIDO)
    end
end

function ejecutar_normal(pagina::String, codigo::String, carpeta::String)
    s = sesion(pagina)
    fichero = joinpath(carpeta, "bloque_de_la_pagina.jl")   # nombre con el que Julia ve el bloque
    figuras = Dict{String, String}[]
    valor = nothing
    error = nothing
    datos = nothing                       # (el valor como datos, si lo pide JavaScript: julia(…))
    salida_fichero = tempname()
    t0 = time()
    open(salida_fichero, "w") do io
        redirect_stdout(io) do
            redirect_stderr(io) do
                pantalla = Captura(figuras, s.modulo)
                pushdisplay(pantalla)
                try
                    # SOURCE_PATH: así un include relativo se busca en `carpeta`;
                    # cd: los ficheros que cree el código (gif...) van a la carpeta temporal de la sesión.
                    valor = task_local_storage(:SOURCE_PATH, fichero) do
                        cd(s.directorio) do
                            ejecutar_texto(s.modulo, codigo, fichero)
                        end
                    end
                    if DATOS[]
                        # Para JavaScript: el valor, como datos (y nada que mostrar)
                        datos = acaba_en_punto_y_coma(codigo) ? nothing :
                                Base.invokelatest(a_datos, valor, DIGITOS_DATOS, Ref(0))
                        valor = nothing
                    else
                        # El valor de la última línea: si es una figura, se dibuja; si no, se escribe.
                        valor = presentar_valor(valor, codigo, s, figuras)
                    end
                catch e
                    error = mensaje_de_error(e, catch_backtrace(), fichero)
                    valor = nothing
                finally
                    popdisplay(pantalla)
                end
            end
        end
    end
    salida = read(salida_fichero, String)
    rm(salida_fichero; force = true)
    limpiar = limpiador(fichero, s)
    salida = limpiar_salida(limpiar, salida)
    r = Dict{String, Any}(
        "salida"  => recortar(salida),
        "valor"   => valor === nothing ? nothing : recortar(limpiar(valor)),
        "figuras" => figuras,
        "error"   => limpiar(error),
        "segundos" => round(time() - t0, digits = 2),
        "sesion"  => s.id,
    )
    DATOS[] && (r["datos"] = datos)
    return r
end

"""
Sin rutas del disco en los mensajes: el bloque se llama "bloque" y la carpeta temporal no se
ve, ni el nombre del módulo de la sesión (Main.Sesion_3.PropositionalLogic.FormulaPL →
PropositionalLogic.FormulaPL, como en el REPL; :module en como_texto solo lo quita de los
tipos definidos en la propia sesión; ni «in `Main.Sesion_2`» al final de un UndefVarError, que
además cambiaría el resultado guardado según cuántas páginas se ejecutan en el mismo proceso).
"""
limpiador(fichero, s::Sesion) = t -> t === nothing ? nothing :
    replace(t, fichero => "bloque", s.directorio * Base.Filesystem.path_separator => "",
            r"\bMain\.Sesion_\d+\." => "", r" in `Main\.Sesion_\d+`" => "")

limpiar_salida(limpiar, salida) = replace(limpiar(salida), r"\[ Info: Saved animation to [^\n]*\n" => "")

"""
El modo consola de `ejecutar`: cada expresión de primer nivel se ejecuta por separado y de cada
una se guarda su texto, lo que escribe, sus figuras, su valor (salvo si acaba en ';') y su error.
"""
function ejecutar_consola(pagina::String, codigo::String, carpeta::String)
    s = sesion(pagina)
    fichero = joinpath(carpeta, "bloque_de_la_pagina.jl")
    figuras = Dict{String, String}[]
    entradas = Dict{String, Any}[]
    tramos = Tuple{Int, Int}[]          # dónde empieza y acaba, en el fichero de salida, lo que escribe cada una
    salida_fichero = tempname()
    t0 = time()
    open(salida_fichero, "w") do io
        redirect_stdout(io) do
            redirect_stderr(io) do
                pantalla = Captura(figuras, s.modulo)
                pushdisplay(pantalla)
                try
                    for trozo in trozos(codigo)
                        flush(io)
                        inicio, n_figuras = position(io), length(figuras)
                        valor, error = nothing, nothing
                        try
                            valor = task_local_storage(:SOURCE_PATH, fichero) do
                                cd(() -> ejecutar_texto(s.modulo, trozo, fichero), s.directorio)
                            end
                            valor = presentar_valor(valor, trozo, s, figuras)
                        catch e
                            # (sin "en la línea N del bloque": contaría desde el principio de la expresión)
                            error = replace(mensaje_de_error(e, catch_backtrace(), fichero), linea_del_bloque_re() => "")
                            valor = nothing
                        end
                        flush(io)
                        push!(tramos, (inicio, position(io)))
                        push!(entradas, Dict{String, Any}("codigo" => trozo, "valor" => valor, "error" => error,
                                                          "figuras" => figuras[n_figuras+1:end]))
                    end
                finally
                    popdisplay(pantalla)
                end
            end
        end
    end
    texto = read(salida_fichero)
    rm(salida_fichero; force = true)
    limpiar = limpiador(fichero, s)
    for (entrada, (a, b)) in zip(entradas, tramos)
        entrada["salida"] = recortar(limpiar_salida(limpiar, String(texto[a+1:b])))
        entrada["valor"] = entrada["valor"] === nothing ? nothing : recortar(limpiar(entrada["valor"]))
        entrada["error"] = limpiar(entrada["error"])
    end
    return Dict{String, Any}(
        "consola"  => entradas,
        "salida"   => "", "valor" => nothing, "figuras" => Dict{String, String}[],
        # como en la consola, un error se muestra en su expresión y no detiene nada: el bloque no
        # "falla" (un error puede ser parte de lo que se enseña, p. ej. un índice fuera de rango)
        "error"    => nothing,
        "segundos" => round(time() - t0, digits = 2),
        "sesion"   => s.id,
    )
end

end # module Ejecutor
