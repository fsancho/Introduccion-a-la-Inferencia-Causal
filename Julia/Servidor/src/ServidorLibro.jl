#=
ServidorLibro.jl — el servidor que ejecuta los bloques de Julia de las páginas del libro

Escucha SOLO en este ordenador (127.0.0.1) y hace dos cosas:

  1. Sirve las páginas del libro (su carpeta raíz): abriendo
     http://127.0.0.1:8100/Temas/... los bloques ejecutables funcionan.
  2. Ejecuta los bloques (rutas /api/...), en un PROCESO DE TRABAJO aparte
     (Distributed) con el entorno del libro. Si un bloque tarda más del límite,
     se mata ese proceso y se arranca otro: el servidor sigue funcionando.

Seguridad: el código se ejecuta de verdad en el ordenador del alumno, así que
solo se aceptan peticiones de las páginas del propio servidor y de la web del
libro (ORIGENES). Cualquier otra web que intente mandar código recibe un 403.
No se aceptan páginas abiertas como fichero (origen "null"): ese origen también
lo tienen los iframes aislados de cualquier web.

Rutas:
  GET  /api/salud              → {ok, version, paquete, libro, clave, asistente, lenguajes}   (paquete: fecha del paquete de prácticas, o "";
                                  libro: identificador_libro de esta copia, para que el panel reconozca el suyo;
                                  clave: el nombre en clave del códice (libro.toml), para que sus páginas reconozcan
                                  su servidor entre los de los puertos 8100–8119 (md/servidor.js);
                                  asistente: si hay un modelo de lenguaje configurado, llm.toml;
                                  lenguajes: los de los bloques que ejecuta, ["julia"]: un bloque de otro lenguaje no se
                                  le manda —md/ejecutable.js—)
  POST /api/preguntar {pregunta, pagina, fragmentos} → {respuesta, modelo, segundos, tokens_entrada, tokens_salida}
                                  (el asistente del lector: responde con el modelo del llm.toml citando los fragmentos)
  POST /api/explicar {codigo, error, pagina, fragmentos} → lo mismo: explica el error de un bloque ejecutable
  POST /api/pista {mensaje} → lo mismo: «¿Por qué no pasa?», una pista para un ejercicio que no pasa sus pruebas (el
                                  mensaje lo prepara la página, md/ejercicios.js: el mismo que copia para un chat)
  POST /api/notas {mensaje} → lo mismo: una pregunta sobre las notas del lector (el mensaje lo prepara la página,
                                  md/asistente.js: el mismo que copia para un chat)
  POST /api/explicar-seleccion {seleccion, ruta, entorno, bloque, codigo, orden, pregunta, seguimiento, anterior,
       fragmentos} → lo mismo: «Explícame esto», un trozo seleccionado con su contexto (Asistente.explicar_seleccion)
                                  («¿Por qué falla?»; fragmentos = la ayuda de las funciones de las librerías que usa)
  POST /api/sesion   {pagina, lenguaje?}  → {sesion}  (identificador de la sesión de la página; sin lenguaje, la de Julia)
  POST /api/ejecutar {pagina, carpeta, codigo, consola, interactivo, lenguaje, datos?, variables?, compartido?} → {salida, valor, figuras, error, segundos, sesion, compartido?, datos?}
                               (con consola = true, además "consola": una entrada por expresión. Con lenguaje "python",
                                en el NÚCLEO DE PYTHON, si el códice lo tiene (src/python.jl): `compartido`, lo que han
                                compartido los bloques de otros lenguajes; su julia(…), en la sesión de Julia de la página)
  POST /api/pruebas {pagina, carpeta, pruebas} → lo mismo que /api/ejecutar y, además, "pruebas": cómo ha ido cada una
                               (las de un ejercicio que se corrige solo, en la sesión de la página: src/ejercicios.jl)
  POST /api/reiniciar {pagina, lenguaje?} → {sesion}
  POST /api/detener            → {detenido}         (corta la ejecución en curso: se reinicia Julia, o Python)
  GET  /configurar-modelo      → la página para configurar el modelo de lenguaje del lector (paginas/modelo.html)
  GET  /api/modelo/estado, POST /api/modelo/modelos|probar|guardar {servicio, url, clave, modelo}
                               (solo desde las páginas de este servidor: modelo_lector.jl)
  POST /api/cuaderno {accion: "leer"|"guardar", entrada?} → {entrada} | {ok}
                               (la copia de «Mi cuaderno» de este códice en la carpeta personal del lector: cuaderno.jl)
=#

module ServidorLibro

using Distributed
using HTTP
using JSON

const VERSION_SERVIDOR = "0.1.0"
# La carpeta del libro, acabada en separador: así "Libro2/..." no pasa por estar "dentro" de "Libro"
const RAIZ = rstrip(normpath(joinpath(@__DIR__, "..", "..", "..")), ['/', '\\']) * Base.Filesystem.path_separator
const EJECUTOR = joinpath(@__DIR__, "ejecutor.jl")
include("configuracion.jl")                # libro.toml: título, web, orígenes… (PLAN_PANEL.md, fase 6 bis)
const CONFIGURACION = configuracion_libro(RAIZ)
include("idioma.jl")                       # los mensajes al lector, en el idioma del códice (t, tn)
include("velocidad.jl")                    # velocidad_normal: que Windows no frene el proceso que ejecuta el código
using .Idioma
Idioma.cargar!(RAIZ)
include("ejercicios.jl")                   # módulo Ejercicios: las pruebas de los ejercicios (/api/pruebas)
using .Ejercicios
include("asistente.jl")                    # módulo Asistente: /api/preguntar (PLAN_ASISTENTE.md, fase 2)
include("modelo_lector.jl")                # módulo ModeloLector: /configurar-modelo y /api/modelo/... (el llm.toml del lector)
include("cuaderno.jl")                     # módulo Cuaderno: /api/cuaderno (la copia de lo del lector, PLAN.md §10.0)
include("python.jl")                       # módulo NucleoPython: los bloques de Python, con el Python del ordenador (uv)
const PAGINA_MODELO = normpath(joinpath(@__DIR__, "..", "paginas", "modelo.html"))
const LIMITE_SEGUNDOS = Ref(60.0)          # tiempo máximo de una ejecución
# Versión del paquete de prácticas (la fecha en que se generó: la escribe empaquetar.jl en el
# fichero VERSION). En la copia del profesor no existe: "" (las páginas no avisan de nada).
const VERSION_PAQUETE = let f = joinpath(@__DIR__, "..", "VERSION")
    isfile(f) ? String(strip(read(f, String))) : ""
end
const PUERTO = Ref(8100)

"""Orígenes (páginas) a los que se permite ejecutar código: el de la web del códice, los de `[web] origenes` y este."""
function origenes_permitidos()
    p = PUERTO[]
    lista = vcat(String.(dato(CONFIGURACION, "web", "origenes", String[])), ["http://127.0.0.1:$p", "http://localhost:$p"])   # (libro.toml)
    web = match(r"^(https?://[^/?#]+)", string(dato(CONFIGURACION, "web", "url", "")))
    web === nothing || push!(lista, web[1])   # (sin repetirla en `origenes`: si falta allí, la web no podría usarlo)
    extra = get(ENV, "CODICE_ORIGENES", "")                 # otros, separados por comas
    append!(lista, filter(!isempty, strip.(split(extra, ','))))
    return lista
end

# ───────────────────────── El proceso de trabajo ─────────────────────────

const TRABAJADOR = Ref(0)                  # id del proceso de trabajo (0: ninguno)
const CERROJO = ReentrantLock()            # una ejecución cada vez
const PREPARADO = Ref{Task}()              # tarea que arranca el proceso de trabajo

"""Arranca un proceso de trabajo con el entorno del libro y le carga el ejecutor."""
function arrancar_trabajador()
    w = only(addprocs(1; exeflags = `--project=$RAIZ`, env = ["GKSwstype" => "nul"]))
    velocidad_normal(remotecall_fetch(getpid, w))
    # (`; nothing`: que no se devuelva el módulo, que el servidor no conoce)
    remotecall_fetch(Core.eval, w, Main, :(include($EJECUTOR); nothing))
    remotecall_fetch(Core.eval, w, Main, :(Ejecutor.ignorar_ctrl_c(); Ejecutor.Idioma.cargar!($RAIZ); Ejecutor.preparar(); nothing))
    TRABAJADOR[] = w
    return w
end

"""Arranca el proceso de trabajo en segundo plano (si no lo está ya)."""
function preparar_trabajador()
    if !isassigned(PREPARADO) || istaskdone(PREPARADO[])
        TRABAJADOR[] = 0
        PREPARADO[] = @async arrancar_trabajador()
    end
    return PREPARADO[]
end

"""El proceso de trabajo, esperando a que esté listo."""
function trabajador()
    TRABAJADOR[] != 0 && TRABAJADOR[] in workers() && return TRABAJADOR[]
    tarea = preparar_trabajador()
    return fetch(tarea)
end

"""Mata el proceso de trabajo (aunque esté ocupado) y arranca otro."""
function matar_trabajador()
    w = TRABAJADOR[]
    TRABAJADOR[] = 0
    if w != 0
        proceso = try
            Distributed.worker_from_id(w).config.process
        catch
            nothing
        end
        # Primero rmprocs (sin esperar): marca el proceso como "terminando", y así Distributed no
        # informa de una caída inesperada al cortarse la conexión. Luego se mata: si está ocupado
        # (p. ej. en un bucle sin fin) no atendería la petición de salir.
        try
            rmprocs(w; waitfor = 0)
        catch
        end
        proceso === nothing || try
            kill(proceso)
        catch
        end
    end
    preparar_trabajador()
end

"""Cierra el proceso de trabajo con orden (al parar el servidor)."""
function cerrar()
    NucleoPython.matar(PYTHON[])
    PYTHON[] = nothing
    TRABAJADOR[] = 0
    for p in workers()
        p == 1 && continue
        try
            rmprocs(p; waitfor = 5)
        catch
        end
    end
    return nothing
end

# ───────────────────────── El núcleo de Python (src/python.jl) ─────────────────────────
# Si el códice tiene código de Python y el ordenador tiene uv, los bloques de Python se ejecutan aquí (con cualquier
# paquete), no en el navegador. Se lanza al arrancar, en segundo plano: la primera vez uv instala Python y los paquetes
# del códice, y puede tardar minutos; mientras, un bloque de Python espera (hasta el límite) o avisa.
const PYTHON = Ref{Any}(nothing)            # el núcleo (NucleoPython.Nucleo), o nothing
const CERROJO_PY = ReentrantLock()          # una ejecución de Python cada vez
const CON_PYTHON = Ref(false)               # ¿ejecuta este servidor los bloques de Python?
const DETENER_PY = Ref(false)
const EN_CURSO_PY = Ref(false)

"Los mensajes del núcleo de Python para el lector, ya en el idioma del códice."
textos_python() = Dict("variablesDiccionario" => t("julia(código, variables): las variables van en un diccionario, {nombre: valor}"),
                       "recortada" => t("(salida recortada: {n} caracteres)"),
                       "linea" => t("línea {n}"))

"Lanza el núcleo de Python (si el códice lo tiene y hay uv), sin esperarlo. Devuelve si lo hay y, si no, por qué."
function preparar_python()
    si, porque = NucleoPython.disponible(CONFIGURACION)
    CON_PYTHON[] = si
    si || return false, porque
    PYTHON[] = NucleoPython.lanzar(CONFIGURACION; textos = textos_python())
    return true, ""
end

"Un resultado de error con la forma del de /api/ejecutar."
error_ejecucion(mensaje; detenido = false, segundos = 0) =
    Dict("error" => mensaje, "detenido" => detenido, "sesion" => "", "salida" => "", "valor" => nothing, "figuras" => [],
         "segundos" => segundos)

"""Una petición al núcleo de Python, `f(núcleo, límite)`, con su cerrojo y el límite de tiempo. Si no está listo
(instalando, la primera vez), espera hasta el límite; si se pasa del límite o se detiene, se mata y se lanza otro."""
function en_python(f; limite = LIMITE_SEGUNDOS[])
    lock(CERROJO_PY) do
        n = PYTHON[]
        n === nothing && return error_ejecucion(t("Este servidor no ejecuta Python."))
        if !NucleoPython.listo(n)
            if !process_running(n.proceso)
                # (se cerró o no llegó a arrancar: lo que dijo uv, y otro intento para la próxima vez)
                motivo = isempty(n.fallo) ? "" : "\n" * last(n.fallo, 1500)
                preparar_python()
                return error_ejecucion(t("No se ha podido arrancar Python para este códice (con uv).") * motivo)
            end
            NucleoPython.esperar(n, limite) ||
                return error_ejecucion(t("Python se está preparando (la primera vez, uv descarga Python y los paquetes del códice: puede tardar unos minutos). Vuelve a ejecutar el bloque en un momento."))
        end
        DETENER_PY[] = false
        EN_CURSO_PY[] = true
        r = try
            f(n, limite)
        finally
            EN_CURSO_PY[] = false
        end
        if r isa Symbol
            detenido = r === :detenido
            DETENER_PY[] = false
            NucleoPython.matar(n)
            preparar_python()
            r === :cerrado && return error_ejecucion(t("Python se ha cerrado durante la ejecución y se ha reiniciado."))
            return error_ejecucion(detenido ? t("Detenido. Se ha reiniciado Python y la sesión de la página empieza de cero.") :
                                   t("Tiempo agotado: la ejecución ha superado {s} s. Se ha reiniciado Python y la sesión de la página empieza de cero.";
                                     s = round(Int, limite)); detenido, segundos = detenido ? 0 : limite)
        end
        return r
    end
end

const EN_CURSO = Ref(false)                # ¿hay una ejecución en marcha?
const DETENER = Ref(false)                 # el alumno ha pulsado "Detener" (ruta /api/detener)

"""
Pide que se corte la ejecución en curso (si la hay). No espera al cerrojo, que lo tiene esa
ejecución: solo levanta la bandera que vigila `en_el_trabajador`.
"""
function detener()
    EN_CURSO_PY[] && (DETENER_PY[] = true; return true)
    EN_CURSO[] || return false
    DETENER[] = true
    return true
end

"""Llama a una función del ejecutor en el proceso de trabajo, con límite de tiempo."""
function en_el_trabajador(expr; limite = LIMITE_SEGUNDOS[])
    lock(CERROJO) do
        w = trabajador()
        DETENER[] = false
        EN_CURSO[] = true
        # Se espera a una tarea LOCAL: preguntar a un Future remoto si está listo exige que el
        # proceso de trabajo conteste, y si está en un bucle sin fin no contesta nunca.
        futuro = @async remotecall_fetch(Core.eval, w, Main, expr)
        try
            timedwait(() -> istaskdone(futuro) || DETENER[], limite; pollint = 0.05)
        finally
            EN_CURSO[] = false
        end
        if !istaskdone(futuro)
            # Tiempo agotado o "Detener": se mata el proceso de trabajo (no hay otra forma de cortar
            # un cálculo de Julia en marcha) y se arranca otro
            detenido = DETENER[]
            DETENER[] = false
            matar_trabajador()
            mensaje = detenido ? t("Detenido. Se ha reiniciado Julia y la sesión de la página empieza de cero.") :
                      t("Tiempo agotado: la ejecución ha superado {s} s. Se ha reiniciado Julia y la sesión de la página empieza de cero.";
                        s = round(Int, limite))
            return Dict("error" => mensaje,
                        "detenido" => detenido, "sesion" => "", "salida" => "", "valor" => nothing,
                        "figuras" => [], "segundos" => detenido ? 0 : limite)
        end
        try
            return fetch(futuro)
        catch e
            # El proceso de trabajo ha muerto (p. ej. por falta de memoria): se arranca otro
            matar_trabajador()
            return Dict("error" => t("Julia se ha detenido durante la ejecución y se ha reiniciado: {error}";
                                     error = sprint(showerror, e; context = :limit => true)),
                        "sesion" => "", "salida" => "", "valor" => nothing, "figuras" => [], "segundos" => 0)
        end
    end
end

# ───────────────────────── Peticiones ─────────────────────────

respuesta_json(x; estado = 200) = HTTP.Response(estado, ["Content-Type" => "application/json; charset=utf-8"], JSON.json(x))

"""Cabeceras CORS para un origen permitido (también la que pide Chrome para llegar a 127.0.0.1 desde una web)."""
function cabeceras_cors(req, origen)
    h = ["Access-Control-Allow-Origin" => origen, "Vary" => "Origin",
         "Access-Control-Allow-Methods" => "GET, POST", "Access-Control-Allow-Headers" => "Content-Type",
         "Access-Control-Max-Age" => "600"]
    HTTP.header(req, "Access-Control-Request-Private-Network") == "true" &&
        push!(h, "Access-Control-Allow-Private-Network" => "true")
    return h
end

"""La carpeta de prácticas que pide la página, comprobando que está dentro del libro. Si no existe (un códice sin
librerías: su paquete no trae la carpeta), la raíz del libro: los bloques que no cargan nada se ejecutan igual."""
function carpeta_de(texto)
    c = normpath(joinpath(RAIZ, String(texto)))
    startswith(c, RAIZ) || error("carpeta no válida: $texto")
    return isdir(c) ? c : RAIZ
end

"Los lenguajes de los bloques que ejecuta este servidor (los demás, el navegador: md/ejecutable.js)."
lenguajes_ejecuta() = CON_PYTHON[] ? ["julia", "python"] : ["julia"]

function api(req, ruta)
    ruta == "/api/salud" && return respuesta_json(Dict("ok" => true, "version" => VERSION_SERVIDOR,
                                                       "paquete" => VERSION_PAQUETE,
                                                       "libro" => identificador_libro(RAIZ),     # (para el panel)
                                                       "clave" => string(dato(CONFIGURACION, "libro", "nombre_clave")),   # (para las páginas: la de md/tema.js)
                                                       "asistente" => Asistente.disponible(RAIZ, ModeloLector.guardada),
                                                       "asistente_destino" => Asistente.destino(RAIZ, ModeloLector.guardada),   # (el aviso de privacidad)
                                                       "lenguajes" => lenguajes_ejecuta(),
                                                       "cuaderno" => true))        # (guarda la copia de md/almacen.js)
    if startswith(ruta, "/api/modelo/")             # el modelo de lenguaje del lector (solo desde este servidor: atender)
        ruta == "/api/modelo/estado" && return respuesta_json(ModeloLector.estado(RAIZ, string(dato(CONFIGURACION, "libro", "titulo")),
                                                                                  string(dato(CONFIGURACION, "modelos", "asistente")),
                                                                                  string(dato(CONFIGURACION, "web", "url"))))
        req.method == "POST" || return HTTP.Response(405)
        d = JSON.parse(String(req.body))
        ruta == "/api/modelo/modelos" && return respuesta_json(ModeloLector.modelos(RAIZ, d))
        ruta == "/api/modelo/probar" && return respuesta_json(ModeloLector.probar(RAIZ, d))
        ruta == "/api/modelo/guardar" && return respuesta_json(ModeloLector.guardar(RAIZ, d))
        return HTTP.Response(404)
    end
    req.method == "POST" || return HTTP.Response(405)
    ruta == "/api/detener" && return respuesta_json(Dict("detenido" => detener()))
    datos = JSON.parse(String(req.body))
    if ruta == "/api/cuaderno"                      # «Mi cuaderno»: la copia de lo del lector (solo de ESTE códice)
        return respuesta_json(Cuaderno.atender(string(dato(CONFIGURACION, "libro", "nombre_clave")), datos))
    end
    if ruta == "/api/preguntar"                     # el asistente del lector (no usa el proceso de trabajo)
        frag = [Dict(String(k) => string(v) for (k, v) in f) for f in get(datos, "fragmentos", []) if f isa AbstractDict]
        return respuesta_json(Asistente.preguntar(String(get(datos, "pregunta", "")), String(get(datos, "pagina", "")), frag))
    end
    if ruta == "/api/explicar-seleccion"            # «Explícame esto»: un trozo seleccionado, con su contexto
        return respuesta_json(Asistente.explicar_seleccion(datos))
    end
    if ruta == "/api/pista"                         # «¿Por qué no pasa?» de un ejercicio (tampoco usa el trabajador)
        return respuesta_json(Asistente.pista_ejercicio(String(get(datos, "mensaje", ""))))
    end
    if ruta == "/api/notas"                         # una pregunta sobre las notas del lector (tampoco usa el trabajador)
        return respuesta_json(Asistente.responder_notas(String(get(datos, "mensaje", ""))))
    end
    if ruta == "/api/explicar"                      # «¿Por qué falla?» de un bloque ejecutable (tampoco usa el trabajador)
        frag = [Dict(String(k) => string(v) for (k, v) in f) for f in get(datos, "fragmentos", []) if f isa AbstractDict]
        return respuesta_json(Asistente.explicar_error(String(get(datos, "codigo", "")), String(get(datos, "error", "")),
                                                       String(get(datos, "pagina", "")), frag))
    end
    pagina = String(get(datos, "pagina", ""))
    isempty(pagina) && return respuesta_json(Dict("error" => "falta la página"); estado = 400)
    # (sin `lenguaje`, Julia: las páginas de antes no lo mandan)
    lenguaje = lowercase(string(get(datos, "lenguaje", "julia")))
    if lenguaje == "python" && CON_PYTHON[] && ruta in ("/api/sesion", "/api/reiniciar", "/api/ejecutar")
        return respuesta_json(python(ruta, pagina, datos))
    end
    if ruta == "/api/sesion"
        return respuesta_json(Dict("sesion" => en_el_trabajador(:(Ejecutor.id_sesion($pagina)))))
    elseif ruta == "/api/reiniciar"
        return respuesta_json(Dict("sesion" => en_el_trabajador(:(Ejecutor.reiniciar($pagina)))))
    elseif ruta == "/api/pruebas"                   # las pruebas de un ejercicio de Julia, tras ejecutar el ejercicio
        carpeta = carpeta_de(get(datos, "carpeta", dato(CONFIGURACION, "codigo", "librerias", CONFIGURACION_POR_DEFECTO["codigo"]["librerias"])))
        pruebas = String(get(datos, "pruebas", ""))
        programa = programa_pruebas(pruebas)
        r = en_el_trabajador(:(Ejecutor.ejecutar($pagina, $programa, $carpeta)))
        lista, resto = resultados_pruebas(pruebas, something(get(r, "salida", ""), ""))
        r["pruebas"] = lista
        r["salida"] = resto
        return respuesta_json(r)
    elseif ruta == "/api/ejecutar"
        lenguaje == "julia" ||
            return respuesta_json(Dict("error" => t("Este servidor solo ejecuta bloques de {lenguajes}; este bloque es de {lenguaje}.";
                                                    lenguajes = join(lenguajes_ejecuta(), ", "), lenguaje)); estado = 400)
        carpeta = carpeta_de(get(datos, "carpeta", dato(CONFIGURACION, "codigo", "librerias", CONFIGURACION_POR_DEFECTO["codigo"]["librerias"])))
        codigo = String(get(datos, "codigo", ""))
        consola = get(datos, "consola", false) === true        # bloques ~~~~ Julia live repl
        interactivo = get(datos, "interactivo", false) === true    # bloques ~~~~ Julia live interactivo
        # Una llamada desde un bloque de JavaScript, julia(código, variables): el valor vuelve como datos
        como_datos = get(datos, "datos", false) === true
        variables = get(datos, "variables", nothing)
        variables = variables isa AbstractDict ? plano(variables) : nothing
        return respuesta_json(en_el_trabajador(:(Ejecutor.ejecutar($pagina, $codigo, $carpeta;
                                                                   consola = $consola, interactivo = $interactivo,
                                                                   datos = $como_datos, variables = $variables))))
    end
    return HTTP.Response(404)
end

"""Las peticiones de Python (sesión, reiniciar, ejecutar), en el núcleo de Python. Su `julia(código, variables)` se
calcula en la sesión de Julia de la página, en el proceso de trabajo (con su valor como datos)."""
function python(ruta, pagina, datos)
    ruta == "/api/sesion" && return Dict("sesion" => en_python((n, l) -> NucleoPython.sesion(n, pagina)))
    ruta == "/api/reiniciar" && return Dict("sesion" => en_python((n, l) -> NucleoPython.reiniciar(n, pagina)))
    carpeta = carpeta_de(get(datos, "carpeta", "Python/Librerias"))
    carpeta_julia = carpeta_de(dato(CONFIGURACION, "codigo", "librerias", CONFIGURACION_POR_DEFECTO["codigo"]["librerias"]))
    codigo = String(get(datos, "codigo", ""))
    consola = get(datos, "consola", false) === true
    compartido = get(datos, "compartido", nothing)
    compartido = compartido isa AbstractDict ? plano(compartido) : Dict{String, Any}()
    function de_julia(c, variables)
        vars = variables isa AbstractDict ? plano(variables) : Dict{String, Any}()
        r = en_el_trabajador(:(Ejecutor.ejecutar($pagina, $c, $carpeta_julia; datos = true, variables = $vars)))
        return Dict("datos" => get(r, "datos", nothing), "salida" => get(r, "salida", ""), "error" => get(r, "error", nothing))
    end
    return en_python((n, limite) -> NucleoPython.ejecutar(n, pagina, codigo, carpeta; consola, compartido, limite,
                                                          detener = () -> DETENER_PY[], julia = de_julia))
end

"JSON leído (JSON.Object…) en diccionarios y vectores de Base: así viaja al proceso de trabajo, que no carga JSON."
plano(x::AbstractDict) = Dict{String, Any}(string(k) => plano(v) for (k, v) in x)
plano(x::AbstractVector) = Any[plano(v) for v in x]
plano(x) = x

"Escapa un texto para meterlo en HTML."
escapar_html(s) = replace(string(s), "&" => "&amp;", "<" => "&lt;", ">" => "&gt;", "\"" => "&quot;")

"""
    pagina_error(estado, titulo, texto)

Una respuesta de error como una página mínima con el aspecto del libro (fondo blanco, título en
el color de acento) y un enlace a la portada, en lugar de un texto suelto. `texto` es HTML.
"""
function pagina_error(estado, titulo, texto)
    html = """<!doctype html><html lang="$(Idioma.idioma())"><head><meta charset="utf-8"><title>$(escapar_html(titulo))</title>
<style>body{margin:0;font-family:Palatino,Georgia,serif;color:#333;background:#fff}
header{border-bottom:1px solid #ddd;padding:.5em 1em;text-align:center;font-size:1.6em;color:#1d3a5f}
main{max-width:640px;margin:3em auto;padding:0 1em;text-align:center}
h1{color:#1d3a5f;font-weight:normal;font-size:1.8em}.codigo{color:#999;font-size:.9em}
a{color:#1d5a8e}code{background:#f2f2f4;padding:0 .3em;border-radius:3px}</style></head>
<body><header>$(escapar_html(dato(CONFIGURACION, "libro", "titulo")))</header><main><h1>$(escapar_html(titulo))</h1>
<p>$texto</p><p><a href="/">$(t("Ir a la portada del libro"))</a></p><p class="codigo">$(t("Error {estado} · servidor del libro"; estado))</p></main></body></html>"""
    return HTTP.Response(estado, ["Content-Type" => "text/html; charset=utf-8"], html)
end

const TIPOS = Dict(".html" => "text/html; charset=utf-8", ".htm" => "text/html; charset=utf-8",
                   ".js" => "text/javascript; charset=utf-8", ".css" => "text/css; charset=utf-8",
                   ".svg" => "image/svg+xml", ".png" => "image/png", ".jpg" => "image/jpeg",
                   ".jpeg" => "image/jpeg", ".gif" => "image/gif", ".webp" => "image/webp",
                   ".pdf" => "application/pdf", ".jl" => "text/plain; charset=utf-8",
                   ".md" => "text/plain; charset=utf-8", ".txt" => "text/plain; charset=utf-8",
                   ".csv" => "text/plain; charset=utf-8", ".json" => "application/json",
                   ".ico" => "image/x-icon", ".woff2" => "font/woff2")

"""Un fichero de la carpeta del libro (las páginas, sus imágenes, md/...)."""
function fichero(ruta)
    rel = HTTP.URIs.unescapeuri(ruta)
    camino = normpath(joinpath(RAIZ, lstrip(rel, '/')))
    startswith(camino, RAIZ) || return HTTP.Response(403)
    # archivar/: material retirado que no se distribuye ni se sirve
    startswith(lowercase(camino), lowercase(joinpath(RAIZ, "archivar"))) && return HTTP.Response(404)
    # llm.toml: la configuración del modelo de lenguaje, con la clave personal (nunca se sirve)
    lowercase(basename(camino)) == "llm.toml" && return HTTP.Response(404)
    isdir(camino) && (camino = joinpath(camino, "index.html"))
    isfile(camino) || return pagina_error(404, t("Esta página no existe"), t("No hay nada en <code>{ruta}</code>."; ruta = escapar_html(rel)))
    tipo = get(TIPOS, lowercase(splitext(camino)[2]), "application/octet-stream")
    return HTTP.Response(200, ["Content-Type" => tipo, "Cache-Control" => "no-cache"], read(camino))
end

"""Atiende una petición."""
function atender(req::HTTP.Request)
    # Solo peticiones dirigidas a 127.0.0.1/localhost (evita que otra web se haga pasar por este servidor)
    host = HTTP.header(req, "Host", "")
    p = PUERTO[]
    host in ("127.0.0.1:$p", "localhost:$p") || return HTTP.Response(403, "Host no permitido")
    ruta = String(first(split(req.target, '?')))
    if startswith(ruta, "/api/")
        origen = HTTP.header(req, "Origin", "")
        # Sin cabecera Origin: no es un navegador (p. ej. curl desde este ordenador)
        permitido = isempty(origen) || origen in origenes_permitidos()
        permitido || return HTTP.Response(403, t("Origen no permitido: {origen}"; origen))
        # La configuración del modelo del lector (con su clave): solo desde las páginas de ESTE servidor, nunca desde
        # una web, ni siquiera la del códice (modelo_lector.jl)
        startswith(ruta, "/api/modelo/") && !(isempty(origen) || origen in ("http://127.0.0.1:$p", "http://localhost:$p")) &&
            return HTTP.Response(403, t("La configuración del modelo solo se cambia desde {direccion}";
                                        direccion = "http://127.0.0.1:$p/configurar-modelo"))
        cors = isempty(origen) ? Pair{String, String}[] : cabeceras_cors(req, origen)
        req.method == "OPTIONS" && return HTTP.Response(204, cors)
        res = try
            api(req, ruta)
        catch e
            respuesta_json(Dict("error" => sprint(showerror, e)); estado = 400)
        end
        foreach(c -> HTTP.setheader(res, c), cors)
        return res
    end
    req.method == "GET" || return HTTP.Response(405)
    # (la página de arranque, src/arranque.jl, pregunta esto hasta que el servidor abre su puerto: entonces se va al códice)
    ruta == "/arranque" && return respuesta_json(Dict("listo" => true))
    # La página para configurar el modelo de lenguaje del lector (va en el paquete de prácticas: empaquetar.jl). Sin
    # que la incruste ninguna otra página (que no pueda disfrazarla dentro de otra web)
    ruta == "/configurar-modelo" && return HTTP.Response(200, ["Content-Type" => "text/html; charset=utf-8", "Cache-Control" => "no-cache",
                                                               "X-Frame-Options" => "DENY", "Content-Security-Policy" => "frame-ancestors 'none'"],
                                                         # (__IDIOMA__: el idioma del códice, para md/idioma.js)
                                                         replace(read(PAGINA_MODELO, String), "__IDIOMA__" => Idioma.idioma()))
    return fichero(ruta)
end

"""
Atiende una conexión (lo que hace HTTP.jl por defecto, salvo una cosa): si el navegador
cierra la conexión antes de recibir la respuesta (cerró la pestaña, recargó...), no es
un error del servidor y no se llena la consola con la traza.
"""
function atender_conexion(http::HTTP.Stream)
    peticion = http.message
    peticion.body = read(http)
    HTTP.closeread(http)
    res = atender(peticion)
    try
        HTTP.setstatus(http, res.status)
        foreach(h -> HTTP.setheader(http, h), res.headers)
        HTTP.startwrite(http)
        write(http, res.body)
    catch e
        e isa Base.IOError || rethrow()
    end
    return nothing
end

"""
    iniciar(; puerto = 8100, limite = 60) -> servidor

Arranca el servidor (en segundo plano). El proceso de trabajo se arranca con `preparar_trabajador()`.
"""
function iniciar(; puerto = 8100, limite = 60)
    PUERTO[] = puerto
    LIMITE_SEGUNDOS[] = limite
    return HTTP.serve!(atender_conexion, "127.0.0.1", puerto; stream = true, verbose = false)
end

end # module ServidorLibro
