#=
arrancar.jl — arranca el servidor que ejecuta los bloques de Julia de las páginas del libro

    julia Julia/Servidor/arrancar.jl          (el primer puerto libre entre el 8100 y el 8119)
    julia Julia/Servidor/arrancar.jl 8200     (ese puerto, y solo ese)

El puerto se elige AL EMPEZAR, antes de lo lento: si el 8100 está ocupado (otro programa, el servidor de otro códice, o
un puerto que Windows reserva), el siguiente libre; las páginas lo buscan en el mismo rango (md/servidor.js) y
reconocen el suyo por la clave del códice. Si el de esta copia ya está en marcha, se abre ese y no se arranca otro.

Variables de entorno (opcionales):
    CODICE_NO_NAVEGADOR=1     no abrir el navegador al terminar de arrancar
    CODICE_LIMITE=120         segundos máximos por ejecución (60 por defecto)
    CODICE_ORIGENES=...       otras webs a las que se permite ejecutar código (separadas por comas)
    CODICE_PANEL=1            lo ha arrancado el panel de mantenimiento: se para al recibir una línea por su entrada
                           (o al cerrarse el panel)
    CODICE_SIN_ACOMPANANTES=1 no lanzar los servidores acompañantes de libro.toml

Si libro.toml declara SERVIDORES ACOMPAÑANTES ([[servidores]]: otros programas que usan las páginas, como la aplicación
de otro proyecto con sus widgets), se lanzan aquí en segundo plano y se cierran al parar este (src/acompanantes.jl).

La primera vez instala los paquetes del servidor (HTTP y JSON) en su propio entorno
(esta carpeta) y los del libro en el entorno de la raíz: necesita internet y tarda
unos minutos. Después, arrancar lleva menos de un minuto (lo más lento es cargar Plots).
=#

# (las variables de entorno se llamaban IAJ_*: las que haya se copian a CODICE_*, que es lo que se lee, si no está ya)
for (k, v) in collect(ENV); startswith(k, "IAJ_") && !haskey(ENV, "CODICE_" * k[5:end]) && (ENV["CODICE_" * k[5:end]] = v); end
# Los mensajes de esta ventana, en el idioma del códice (src/idioma.jl, sin dependencias: antes que nada; también los
# de src/acompanantes.jl, que se incluye aquí y usa este t)
include(joinpath(@__DIR__, "src", "idioma.jl"))
using .Idioma
Idioma.cargar!(normpath(joinpath(@__DIR__, "..", "..")))
import Pkg
Base.exit_on_sigint(false)       # Ctrl+C llega como InterruptException: así se cierra el servidor con orden

# (cada paso, al momento, también si la salida va a un fichero o a otro programa —el panel, la prueba del paquete—,
#  que si no la reciben toda al final: si el arranque se queda parado, se sabe en qué paso)
paso(xs...) = (println(xs...); flush(stdout))
# (de qué códice es esta ventana, en su título y en la primera línea: si hay varias abiertas, se sabe cuál cerrar. Se lee
#  aquí directamente de libro.toml porque la configuración se carga después de instalar los paquetes)
import TOML
const TITULO_VENTANA = let tit = try
        string(TOML.parsefile(normpath(joinpath(@__DIR__, "..", "..", "libro.toml")))["libro"]["titulo"])
    catch
        ""
    end
    strip(replace(replace(tit, r"<[^>]*>" => " "), r"\s+" => " "))
end
if stdout isa Base.TTY       # (solo en una ventana propia: si la salida va a otro programa, la ventana no es suya)
    let tit = isempty(TITULO_VENTANA) ? t("Servidor del libro") : t("Códice: {titulo}"; titulo = TITULO_VENTANA)
        Sys.iswindows() ? ccall((:SetConsoleTitleW, "kernel32"), stdcall, Cint, (Cwstring,), tit) : print(stdout, "\e]0;", tit, "\a")
    end
end
paso(isempty(TITULO_VENTANA) ? t("Servidor del libro · arrancando (puede tardar un minuto; la primera vez, varios)") :
     t("Servidor del libro «{titulo}» · arrancando (puede tardar un minuto; la primera vez, varios)"; titulo = TITULO_VENTANA))

const RAIZ_CURSO = normpath(joinpath(@__DIR__, "..", ".."))
# La PÁGINA DE ARRANQUE (src/arranque.jl): en el navegador desde el primer segundo, en el puerto del servidor, cuenta en
# qué está y se va al códice cuando está listo (en vez de una ventana negra y nada en el navegador; la primera vez son
# minutos). Sin navegador (CODICE_NO_NAVEGADOR=1: lo arranca el panel, o una prueba), no hace nada.
include(joinpath(@__DIR__, "src", "puertos.jl"))
include(joinpath(@__DIR__, "src", "arranque.jl"))
const PUERTO_PEDIDO = isempty(ARGS) ? nothing : parse(Int, ARGS[1])
Arranque.empezar(RAIZ_CURSO, something(PUERTO_PEDIDO, primero_libre(PUERTOS_LIBRO)); perfil = :servidor, titulo = TITULO_VENTANA)
paso(t("[1/3] Comprobando los paquetes (la primera vez se instalan: necesita internet)…"))
Arranque.fase("paquetes")
try
    Pkg.activate(RAIZ_CURSO; io = devnull)      # el entorno del libro: lo usa el proceso que ejecuta el código
    Pkg.instantiate(; io = Arranque.salida(eco = true))
    Pkg.activate(@__DIR__; io = devnull)        # el entorno del servidor (HTTP, JSON)
    Pkg.instantiate(; io = Arranque.salida(eco = true))
catch e
    Arranque.fallo(e)
    rethrow()
end

# La web pública del libro (libro.toml, [web] url). En el paquete de prácticas de los alumnos no están las
# páginas (solo Julia/ y el entorno): al arrancar se abre esta web, cuyos bloques usan este servidor.
include(joinpath(@__DIR__, "src", "configuracion.jl"))
const CONFIGURACION_CURSO = configuracion_libro(RAIZ_CURSO)
const WEB_CURSO = dato(CONFIGURACION_CURSO, "web", "url")

include(joinpath(@__DIR__, "src", "acompanantes.jl"))

function abrir_navegador(url)
    try
        Sys.iswindows() ? run(`cmd /c start "" $url`; wait = false) :
        Sys.isapple()   ? run(`open $url`; wait = false) :
                          run(`xdg-open $url`; wait = false)
    catch
        println(t("Abre {url} en el navegador."; url))
    end
end

# Con las páginas en esta carpeta (la copia completa del libro), se abren desde este servidor;
# si no (el paquete de prácticas), se abre la web del libro
const PAGINAS_LOCALES = isfile(joinpath(RAIZ_CURSO, "index.html"))
Arranque.destino!(PAGINAS_LOCALES ? "/index.html" : WEB_CURSO)

# El puerto, antes de nada. Sin puerto pedido: si el servidor de ESTA copia del códice ya está en marcha en el rango (lo
# arrancó otra ventana o el panel; se reconoce por su identificador en /api/salud), se abre ese; si no, el primer puerto
# libre. (Un servidor recién arrancado tarda unos segundos en contestar su primera petición: de ahí la espera.)
function servidor_de_esta_copia()
    yo = identificador_libro(RAIZ_CURSO)
    for p in PUERTOS_LIBRO
        p == Arranque.puerto() && continue      # (el de la página de arranque: es este)
        puerto_libre(p) || responde("http://127.0.0.1:$p/api/salud", yo; espera = 10) && return p
    end
    return nothing
end
const YA_EN_MARCHA = PUERTO_PEDIDO === nothing ? servidor_de_esta_copia() : nothing
if YA_EN_MARCHA !== nothing
    url = "http://127.0.0.1:$YA_EN_MARCHA"
    println(t("El servidor de este códice ya está en marcha en {url}: se usa ese (esta ventana se puede cerrar)."; url))
    destino = PAGINAS_LOCALES ? url * "/index.html" : WEB_CURSO
    Arranque.abierta() ? Arranque.ir_a(destino) : isempty(get(ENV, "CODICE_NO_NAVEGADOR", "")) && abrir_navegador(destino)
    exit(0)
end
const PUERTO = Arranque.puerto() != 0 ? Arranque.puerto() :      # (el de la página de arranque, que lo tiene hasta abrir el servidor)
               PUERTO_PEDIDO === nothing ? primero_libre(PUERTOS_LIBRO) :
               puerto_libre(PUERTO_PEDIDO) ? PUERTO_PEDIDO : nothing
if PUERTO === nothing
    println()
    println(PUERTO_PEDIDO === nothing ? ayuda_puertos(PUERTOS_LIBRO) :
            t("El puerto {puerto} está ocupado en este ordenador (por otro programa, o porque Windows lo reserva)."; puerto = PUERTO_PEDIDO))
    println(t("El servidor del códice no puede arrancar."))
    exit(1)
end
PUERTO_PEDIDO === nothing && PUERTO != first(PUERTOS_LIBRO) &&
    println("      ", t("(el puerto {ocupado} está ocupado en este ordenador: se usa el {puerto}; las páginas lo encuentran solas)";
                          ocupado = first(PUERTOS_LIBRO), puerto = PUERTO))

# Los servidores acompañantes (libro.toml, [[servidores]]): se lanzan YA, en segundo plano, para que arranquen a la vez que
# este; ninguno hace esperar al libro
const ACOMPANANTES = lanzar_acompanantes(RAIZ_CURSO, CONFIGURACION_CURSO)
atexit(() -> cerrar_acompanantes(ACOMPANANTES; io = devnull))   # (también si el arranque falla)

const LIMITE = parse(Float64, get(ENV, "CODICE_LIMITE", "60"))
const URL = "http://127.0.0.1:$PUERTO"

include(joinpath(@__DIR__, "src", "ServidorLibro.jl"))

paso(t("[2/3] Arrancando Julia para ejecutar el código y cargando Plots…"))
Arranque.fase("trabajador")
t0 = time()
fetch(ServidorLibro.preparar_trabajador())
paso("      ", t("hecho ({s} s)"; s = round(Int, time() - t0)))
# Python (si el códice lo tiene): con uv, en segundo plano (la primera vez instala Python y los paquetes del códice); sin
# uv, los bloques de Python se ejecutan en el navegador, solo con los paquetes que funcionan allí (src/python.jl)
let (con_python, porque) = ServidorLibro.preparar_python()
    if con_python
        paso("      ", t("Python, con uv: se prepara en segundo plano (la primera vez descarga Python y los paquetes del códice)"))
    elseif porque == "no se encuentra uv"
        paso("      ", t("Los bloques de Python se ejecutarán en el navegador: para usar todos sus paquetes, instala uv (https://docs.astral.sh/uv/) y vuelve a arrancar"))
    end
end
# El puerto se abre cuando todo está listo: así ninguna página espera a medio arrancar (la de arranque lo deja justo antes)
Arranque.fase("servidor")
const PAGINA_ARRANQUE = Arranque.abierta()
Arranque.terminar()
servidor = ServidorLibro.iniciar(puerto = PUERTO, limite = LIMITE)

const INICIO = PAGINAS_LOCALES ? URL * "/index.html" : WEB_CURSO
if PAGINAS_LOCALES
    println(t("[3/3] Listo. El libro, con los bloques ejecutables, está en {url}"; url = URL))
    println("      ", t("(las páginas de la web del libro también pueden usarlo mientras esta ventana esté abierta)"))
else
    println(t("[3/3] Listo. Abre los temas en la web del libro: {web}"; web = WEB_CURSO))
    println("      ", t("Sus bloques de código se ejecutarán aquí mientras esta ventana esté abierta."))
end
isempty(ServidorLibro.VERSION_PAQUETE) || println("      ", t("Versión de las prácticas: {version}"; version = ServidorLibro.VERSION_PAQUETE))
println("      ", t("Tu modelo de lenguaje (para que el asistente redacte respuestas): {direccion}"; direccion = URL * "/configurar-modelo"))
paso("      ", t("Para pararlo: cierra esta ventana o pulsa Ctrl+C."))
isempty(get(ENV, "CODICE_NO_NAVEGADOR", "")) && !PAGINA_ARRANQUE && abrir_navegador(INICIO)   # (si no, la página de arranque se va sola)
# Arrancado desde el panel de mantenimiento (CODICE_PANEL=1): el panel lo para escribiendo una línea en su entrada, y si
# el panel se cierra (la entrada se acaba), se para también. Así se cierra con orden, con su proceso de trabajo.
if get(ENV, "CODICE_PANEL", "") == "1"
    @async begin
        try readline(stdin) catch end
        close(servidor)
    end
end
try
    wait(servidor)
catch e
    e isa InterruptException || rethrow()
finally
    println(t("Parando el servidor…"))
    close(servidor)
    ServidorLibro.cerrar()        # cierra con orden el Julia que ejecuta el código
    cerrar_acompanantes(ACOMPANANTES)
    println(t("Servidor parado."))
end
