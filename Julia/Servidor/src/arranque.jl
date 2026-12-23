#=
arranque.jl — LA PÁGINA DE ARRANQUE (paginas/arrancando.html): lo que se ve en el navegador desde el primer segundo,
mientras arranca un programa del sistema que tarda (unos segundos; la primera vez, minutos: descarga y compila los
paquetes), en vez de una ventana negra y nada en el navegador hasta que está listo. La usan:

  · el Scriptorium (biblioteca/biblioteca.jl, en el repositorio del sistema), en el idioma del autor;
  · el panel de un códice abierto directamente (herramientas/panel/panel.jl, panel.bat), en el idioma del autor (abierto
    desde el Scriptorium no hace falta: allí ya hay una página de espera, biblioteca/esperando.html);
  · el servidor del códice que arranca el lector (arrancar.jl; también en el paquete de prácticas de los alumnos), en el
    idioma del códice.

Solo usa lo que trae Julia de serie (Sockets y el módulo de idiomas, que no depende de nada), así que se carga lo
PRIMERO. El programa llama a `empezar` con su PERFIL (qué fases tiene, más abajo) y el puerto en que servirá: aquí se
sirven en él la página, su estado (/arranque) y los ficheros de los idiomas, y se abre el navegador. Después anuncia cada
fase con `fase`, pasa la salida de Pkg por `salida()` (la primera vez, descargar y compilar) y, justo antes de arrancar
su servidor de verdad en el MISMO puerto, llama a `terminar`. La página, que pregunta por /arranque cada poco, recibe
entonces la respuesta del programa de verdad (`{"listo": true}`; cada uno atiende esa ruta) y se va a su `destino`.

Si el programa ya estaba abierto, `ir_a(url)` hace que la página se vaya a él; si algo falla, `fallo(e)` lo muestra.
Sin navegador (CODICE_NO_NAVEGADOR=1: lo arranca otro programa, como el panel al servidor del códice, o el Scriptorium
al panel), no se sirve nada: nadie vería la página, y el puerto se abre solo cuando el programa está listo.

Mientras Julia carga y compila paquetes, el hilo principal no deja hueco y la página no recibe respuesta: lo dice, con
el reloj en marcha (un hilo aparte no lo evita: la carga de código lo para también; probado el 21-12-2026).
Seguridad: solo escucha en 127.0.0.1, solo atiende peticiones dirigidas a esa dirección y no hace nada: solo enseña el
estado del arranque. Las rutas /api/… no existen aquí (404): las páginas que buscan el servidor del códice por los
puertos (md/servidor.js) no lo confunden con él.
=#
module Arranque

using Sockets

include(joinpath(@__DIR__, "idioma.jl"))
using .Idioma: t
include(joinpath(@__DIR__, "velocidad.jl"))       # (velocidad_normal: que Windows no frene lo que no tiene ventana)

const RAIZ = Ref("")
const PUERTO = Ref(0)
const PERFIL = Ref(:servidor)
const TITULO = Ref("")
const DESTINO = Ref("/")
const SERVIDOR = Ref{Union{Nothing, Sockets.TCPServer}}(nothing)
const INICIO = Ref(time())
const FASES = Tuple{String, Float64}[]  # (las fases empezadas: su clave y cuándo)
const LINEAS = String[]                 # (la salida de Pkg y lo que se anuncia, para los detalles)
const ULTIMA = Ref("")
const IR = Ref("")                      # (si ya estaba abierto: a dónde se va la página)
const ERROR = Ref("")
const PREGUNTADO = Ref(0.0)             # (la última vez que la página preguntó)
const NAVEGADOR = Ref(false)            # (si se abrió el navegador en ella)
const VENTANA = Ref(false)              # (el Scriptorium abierto con su icono: sin ventana de consola que cerrar)

# ── Los PERFILES: las fases de cada programa, en orden ([clave, rótulo, detalle, ¿solo si aparece?]), lo que se ve
#    mientras tanto y el título. Los textos, con t(): en el idioma de la página (el del autor o el del códice) ──
function plan()
    p = PERFIL[]
    p == :scriptorium ? [
        ("julia", t("Arrancar Julia"), "", false),
        ("aplicacion", t("Registrar la versión de la aplicación (solo la primera vez)"), "", true),
        ("entorno", t("Preparar los paquetes de Julia"), t("La primera vez los descarga y los compila: puede tardar unos minutos."), false),
        ("paquetes", t("Cargar los paquetes (HTTP, JSON…)"), "", false),
        ("herramientas", t("Cargar las herramientas del sistema"), "", false),
        ("servidor", t("Abrir el Scriptorium"), "", false)] :
    p == :panel ? [
        ("julia", t("Arrancar Julia"), "", false),
        ("entorno", t("Preparar el entorno del panel"), t("La primera vez descarga y compila los paquetes: puede tardar unos minutos."), false),
        ("paquetes", t("Cargar los paquetes (HTTP, JSON)"), "", false),
        ("configuracion", t("Leer la configuración del códice"), "", false),
        ("tareas", t("Cargar las tareas y las reglas del estado"), "", false),
        ("herramientas", t("Cargar las herramientas"), "", false),
        ("editor", t("Cargar el editor de capítulos"), "", false),
        ("primera", t("Preparar la primera respuesta"), "", false)] : [
        ("julia", t("Arrancar Julia"), "", false),
        ("paquetes", t("Comprobar los paquetes"), t("La primera vez se instalan (necesita internet) y se compilan: puede tardar varios minutos."), false),
        ("trabajador", t("Arrancar el Julia que ejecuta el código y cargar Plots"), "", false),
        ("servidor", t("Abrir el servidor del códice"), "", false)]
end

function consejos()
    p = PERFIL[]
    p == :scriptorium ? [
        t("<b>¿Por qué tarda?</b> La primera vez, Julia descarga y compila lo que necesita. Las siguientes veces, el Scriptorium se abre en unos segundos."),
        t("El <b>Scriptorium</b> es tu biblioteca personal: desde él creas códices, abres el panel de cada uno y lo pones al día con el sistema."),
        t("Cada códice tiene su <b>panel</b>, que se abre desde aquí: en él se escribe, se revisa lo que propone un modelo y se publica."),
        VENTANA[] ? t("Para cerrar el Scriptorium, cierra esta ventana. Si tienes algún panel abierto, sigue en marcha hasta que lo cierres.") :
        t("Para cerrar el Scriptorium (y los paneles que hayas abierto desde él), cierra la ventana donde se arrancó.")] :
    p == :panel ? [
        t("<b>¿Por qué tarda?</b> Julia se prepara cada vez que se abre un panel: unos segundos. Solo la primera vez, o si cambian los paquetes, son minutos: los descarga y los compila."),
        t("El panel vigila que todo lo que se deriva del códice (salidas de los bloques, mapa, portada, créditos…) siga al día con lo que escribes: mira la página <b>Estado</b>."),
        t("Nada de lo que propone un modelo de lenguaje se publica sin pasar por <b>Revisiones</b>."),
        t("Para cerrar el panel, cierra la ventana donde se arrancó.")] : [
        t("<b>¿Por qué tarda?</b> La primera vez, Julia instala y compila los paquetes del códice. Las siguientes veces arranca en menos de un minuto."),
        t("Este servidor ejecuta los bloques de código de las páginas del códice: mientras su ventana esté abierta, el botón <b>Ejecutar</b> funciona."),
        t("Sin servidor, las páginas enseñan los resultados guardados de cada bloque; con él, puedes cambiar el código y volver a ejecutarlo."),
        t("Para pararlo, cierra la ventana donde se arrancó (o pulsa Ctrl+C en ella).")]
end

function titulo()
    p = PERFIL[]
    p == :scriptorium ? t("Abriendo el Scriptorium…") :
    p == :panel ? (isempty(TITULO[]) ? t("Abriendo el panel…") : t("Abriendo el panel de «{titulo}»…"; titulo = TITULO[])) :
                  (isempty(TITULO[]) ? t("Arrancando el servidor del códice…") : t("Arrancando el servidor de «{titulo}»…"; titulo = TITULO[]))
end

"Una línea para los detalles de la página (sin los códigos de color de la consola)."
function anotar(s)
    s = strip(replace(s, r"\e\[[0-9;?]*[A-Za-z]" => ""))
    isempty(s) && return
    push!(LINEAS, s)
    length(LINEAS) > 400 && deleteat!(LINEAS, 1:length(LINEAS) - 400)
    ULTIMA[] = s
end

"""
    fase(clave; consola = false)

Empieza una fase del arranque (una clave del perfil): la página la marca en curso. Con `consola`, se anuncia también en
la ventana (el Scriptorium; el panel y el servidor ya escriben sus pasos).
"""
function fase(clave; consola = false)
    push!(FASES, (clave, time() - INICIO[]))
    i = findfirst(f -> f[1] == clave, plan())
    texto = i === nothing ? clave : plan()[i][2] * "…"
    consola && (println("· ", texto); flush(stdout))
    anotar(texto)
    # (la fase que viene suele dejar a Julia sin poder contestar un rato: se espera a que la página la vea, como mucho
    #  un momento, para que diga en qué está mientras tanto)
    if SERVIDOR[] !== nothing && PREGUNTADO[] > 0
        t0 = time()
        while PREGUNTADO[] < t0 && time() - t0 < 0.8
            sleep(0.05)
        end
    end
end

# ── La salida de Pkg (lo que hace la primera vez: descargar, compilar): a los detalles de la página ──
struct Salida <: IO
    resto::IOBuffer
    eco::Bool
end
function lineas_hechas!(io::Salida)
    s = String(take!(io.resto))
    partes = split(s, r"\r\n|\n|\r")
    foreach(anotar, partes[1:end-1])
    write(io.resto, partes[end])
end
function Base.unsafe_write(io::Salida, p::Ptr{UInt8}, n::UInt)
    io.eco && unsafe_write(stdout, p, n)
    unsafe_write(io.resto, p, n); lineas_hechas!(io); n
end
Base.write(io::Salida, b::UInt8) = (io.eco && write(stdout, b); write(io.resto, b); b in (0x0a, 0x0d) && lineas_hechas!(io); 1)
Base.isopen(::Salida) = true
"La salida de Pkg, para la página (y, con `eco`, también en la ventana, como hasta ahora)."
salida(; eco = false) = Salida(IOBuffer(), eco)

# ── El servidor mínimo: la página, su estado y los ficheros de los idiomas ──
function json(d)
    esc(s) = replace(string(s), '\\' => "\\\\", '"' => "\\\"", '\n' => "\\n", '\r' => "", '\t' => " ", r"[\x00-\x1f]" => "")
    valor(v) = v isa Bool ? string(v) : v isa Number ? string(v) :
               v isa Union{AbstractVector, Tuple} ? "[" * join(valor.(v), ",") * "]" :
               v isa AbstractDict ? json(v) : "\"" * esc(v) * "\""
    return "{" * join(["\"$k\":" * valor(v) for (k, v) in d], ",") * "}"
end

function estado()
    PREGUNTADO[] = time()
    Dict("titulo" => titulo(), "consejos" => consejos(), "destino" => DESTINO[],
         "plan" => [Dict("clave" => c, "rotulo" => r, "detalle" => d, "opcional" => o) for (c, r, d, o) in plan()],
         "fases" => [Dict("clave" => c, "desde" => round(s; digits = 1)) for (c, s) in FASES],
         "segundos" => round(Int, time() - INICIO[]), "ultima" => ULTIMA[],
         "salida" => join(LINEAS[max(1, end-150):end], "\n"), "ir" => IR[], "error" => ERROR[], "ventana" => VENTANA[])
end

function pagina()
    html = read(joinpath(@__DIR__, "..", "paginas", "arrancando.html"), String)
    # (md/idioma.js con el catálogo de los textos del lector, en el idioma de la página: el del autor o el del códice)
    s = "<script>codiceIdioma = \"$(Idioma.idioma())\"; codiceCatalogos = [\"/sistema/md/idiomas/\"];</script>" *
        "<script src=\"/sistema/md/idioma.js\"></script>"
    m = match(r"<head[^>]*>"i, html)
    return m === nothing ? s * html : html[1:m.offset + ncodeunits(m.match) - 1] * s * html[m.offset + ncodeunits(m.match):end]
end

function responder(sock, estado_http, tipo, cuerpo)
    datos = cuerpo isa AbstractString ? codeunits(String(cuerpo)) : cuerpo
    write(sock, "HTTP/1.1 $estado_http\r\nContent-Type: $tipo\r\nContent-Length: $(length(datos))\r\n" *
                "Cache-Control: no-store\r\nConnection: close\r\n\r\n")
    write(sock, datos)
end

function atender(sock)
    try
        lineas = String[]
        while !eof(sock) && length(lineas) < 100
            l = readline(sock)                  # (sin el «\r\n»; la línea vacía acaba la cabecera)
            isempty(l) && break
            push!(lineas, l)
        end
        isempty(lineas) && return
        partes = split(first(lineas), ' ')
        length(partes) >= 2 || return
        ruta = String(first(split(partes[2], '?')))
        host = ""
        for l in lineas
            m = match(r"^host:\s*(\S+)"i, l)
            m === nothing || (host = m[1])
        end
        if !(host in ("127.0.0.1:$(PUERTO[])", "localhost:$(PUERTO[])"))
            responder(sock, "403 Forbidden", "text/plain; charset=utf-8", "Host")
        elseif ruta == "/arranque"
            responder(sock, "200 OK", "application/json; charset=utf-8", json(estado()))
        elseif startswith(ruta, "/sistema/")
            m = match(r"^/sistema/(md/idioma\.js|md/idiomas/[a-z]{2,3}\.js)$", ruta)
            f = m === nothing ? "" : joinpath(RAIZ[], m[1])
            isfile(f) ? responder(sock, "200 OK", "text/javascript; charset=utf-8", read(f)) :
                        responder(sock, "404 Not Found", "text/plain", "")
        elseif startswith(ruta, "/api/") || ruta in ("/quien", "/favicon.ico")
            # (nada de lo que buscan las páginas, el Scriptorium o el panel para saber quién escucha: aún no hay nadie)
            responder(sock, "404 Not Found", "text/plain", "")
        else
            # (cualquier otra ruta, también la portada, mientras arranca: esta página, que se irá a su destino al acabar)
            responder(sock, "200 OK", "text/html; charset=utf-8", pagina())
        end
    catch
    finally
        close(sock)
    end
end

function puerto_libre(p)
    try
        close(Sockets.listen(Sockets.ip"127.0.0.1", p)); return true
    catch
        return false
    end
end

"El primer puerto libre de `puertos` (o el primero, si no hay ninguno)."
function primero_libre(puertos)
    i = findfirst(puerto_libre, collect(puertos))
    return i === nothing ? first(puertos) : puertos[i]
end

"""
    empezar(raiz, puerto; perfil, titulo = "", idioma_autor = false, navegador, abridor) -> Bool

Sirve la página de arranque en `puerto` y abre el navegador en ella. `perfil`: `:scriptorium`, `:panel` o `:servidor`
(sus fases); con `idioma_autor`, la página sale en el idioma del autor (si no, en el del códice de `raiz`). Sin
navegador (CODICE_NO_NAVEGADOR=1), o si el puerto no está libre, no hace nada y devuelve `false`. `abridor(url)`: quién abre
la página, si no es el navegador de siempre (la ventana propia del Scriptorium; `ventana`, para que la página lo sepa).
"""
function empezar(raiz, puerto; perfil, titulo = "", idioma_autor = false,
                 navegador = get(ENV, "CODICE_NO_NAVEGADOR", "") in ("", "0"), abridor = abrir, ventana = false)
    velocidad_normal()
    VENTANA[] = ventana
    RAIZ[] = raiz; PERFIL[] = perfil; TITULO[] = titulo; PUERTO[] = puerto
    push!(FASES, ("julia", 0.0))
    try Idioma.cargar!(raiz; codigo = idioma_autor ? Idioma.idioma_del_autor() : Idioma.idioma_del_libro(raiz)) catch end
    navegador || return false
    try
        srv = Sockets.listen(Sockets.ip"127.0.0.1", puerto)
        SERVIDOR[] = srv
        @async while isopen(srv)
            sock = try accept(srv) catch; break end
            @async atender(sock)
        end
        abridor("http://127.0.0.1:$puerto/")
        NAVEGADOR[] = true
        return true
    catch
        SERVIDOR[] = nothing
        return false            # (sin la página, el arranque sigue como antes: solo en la ventana)
    end
end

function abrir(url)
    try
        Sys.iswindows() ? run(`cmd /c start "" $url`; wait = false) : Sys.isapple() ? run(`open $url`; wait = false) :
                          run(`xdg-open $url`; wait = false)
    catch
    end
end

"¿Hay una página de arranque abierta? Entonces el programa no abre otra pestaña al acabar: es ella la que se va."
abierta() = SERVIDOR[] !== nothing && (NAVEGADOR[] || PREGUNTADO[] > 0)

"El puerto de la página (para que el programa lo salte al buscar si ya estaba abierto), o 0."
puerto() = SERVIDOR[] === nothing ? 0 : PUERTO[]

"A dónde se va la página cuando el programa está listo (por defecto, «/» de su puerto)."
destino!(url) = (DESTINO[] = url)

"""
Antes de terminar, se sigue sirviendo hasta que la página pregunte (lo que tiene que saber ya está en su estado), como
mucho `plazo` segundos: el navegador puede no haberla cargado todavía. Sin página abierta, no se espera.
"""
function esperar_a_la_pagina(plazo)
    abierta() || return
    t0 = time()
    while PREGUNTADO[] < t0 && time() - t0 < plazo
        sleep(0.2)
    end
    sleep(0.5)                          # (que le dé tiempo a llevarse la respuesta)
end

"""
Cierra el servidor de la página, justo antes de que el programa arranque el suyo en el mismo puerto (antes, que la página
sepa su destino).
"""
function terminar()
    SERVIDOR[] === nothing && return
    esperar_a_la_pagina(1.5)
    srv = SERVIDOR[]
    SERVIDOR[] = nothing
    try close(srv) catch end
end

"Ya estaba abierto en `url`: la página se va a él."
ir_a(url) = (IR[] = url; esperar_a_la_pagina(15))

"Algo ha fallado al arrancar: se cuenta en la página (el error completo sigue en la ventana)."
function fallo(e)
    ERROR[] = sprint(showerror, e)
    anotar(ERROR[])
    esperar_a_la_pagina(20)
end

end # module Arranque
