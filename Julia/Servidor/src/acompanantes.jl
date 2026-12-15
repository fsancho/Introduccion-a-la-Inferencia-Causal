#=
acompanantes.jl — los SERVIDORES ACOMPAÑANTES del libro: otros programas que arrancar.jl lanza junto al servidor del
libro y cierra al salir (p. ej., la aplicación de otro proyecto cuyos widgets usan las páginas). Así el lector arranca
UNA sola cosa. Se declaran en libro.toml, una tabla por acompañante (nada de ningún proyecto concreto en el sistema):

    [[servidores]]
    nombre = "Widgets"                                 # para los mensajes
    descripcion = "los widgets de las páginas"          # (opcional) para los mensajes y el LEEME del paquete
    carpeta = "Widgets"                                 # su carpeta, desde la raíz del libro (en el paquete, la misma)
    orden = ["julia", "web/start.jl"]                   # se ejecuta EN esa carpeta; "julia" = el Julia del libro
    entorno = { WIDGETS_SIN_NAVEGADOR = "1", WIDGETS_ORIGENES = "{web}" }   # (opcional) {web} = el origen de [web] url
    salud = "http://127.0.0.1:8000/api/health"          # responde 200 cuando está listo
    espera = 900                                        # (opcional) segundos máximos hasta que responda (600)
    # (opcional) un RANGO de puertos: se lanza en el primero libre, que se le pasa con {puerto} (en orden, entorno y
    # salud); si en el rango ya responde uno (y su salud contiene el texto de `reconocer`), se usa ese. Sin rango, el
    # puerto es el de `salud`, y si está ocupado por otro programa no se lanza (se avisa al momento).
    # puertos = [8000, 8009]
    # orden = ["julia", "web/start.jl", "{puerto}"]
    # salud = "http://127.0.0.1:{puerto}/api/health"
    # reconocer = "Widgets"                             # (opcional) texto que distingue su salud de la de otro programa
    # (opcional) qué lleva el paquete de prácticas (empaquetar.jl); sin esto, el acompañante no va en el paquete:
    paquete = { orden = ["julia", "distribucion/crear_zip.jl", "--destino", "{destino}"] }   # lo prepara él, o
    # paquete = { copiar = ["web", "src"] }                                                  # se copian esas rutas

Las páginas tienen que saber en qué puerto ha quedado: con un rango, que lo busquen en él (como hace md/servidor.js con
el servidor del códice).

Reglas: si `salud` ya responde al arrancar (el lector lo lanzó a mano), se usa ese y no se cierra al salir; si la
carpeta no existe (una copia del libro sin él), se avisa y se sigue; el libro NUNCA espera al acompañante ni se para si
este falla: se lanza en segundo plano, un vigilante avisa cuando está listo (o de que se ha parado, con su registro) y,
mientras tanto, las páginas hacen lo que hagan sin él. Su salida va a un registro en la carpeta temporal.
CODICE_SIN_ACOMPANANTES=1 arranca el libro sin ellos.

Los mensajes, en el idioma del códice: con el `t` de src/idioma.jl, que quien incluye este fichero tiene que haber
cargado antes (arrancar.jl: `include("src/idioma.jl"); using .Idioma`).
=#
import HTTP

"Un acompañante, ya leído y comprobado."
struct Acompanante
    nombre::String
    descripcion::String
    carpeta::String
    orden::Vector{String}
    entorno::Dict{String, String}
    salud::String                                  # (con {puerto} si tiene rango)
    espera::Float64
    puertos::Union{Nothing, UnitRange{Int}}        # el rango, o nothing (el puerto de `salud`)
    reconocer::String                              # texto que debe estar en su respuesta de salud ("" = cualquiera)
end

"El origen (esquema://servidor[:puerto]) de una URL; \"\" si no lo tiene."
function origen_url(url)
    m = match(r"^(https?://[^/]+)", String(url))
    return m === nothing ? "" : m.captures[1]
end

"""
    acompanantes(raiz, configuracion; io) -> Vector{Acompanante}

Los `[[servidores]]` de libro.toml, comprobados. Uno mal escrito se avisa en `io` y se salta (el libro arranca igual).
"""
function acompanantes(raiz, configuracion; io = stdout)
    lista = get(configuracion, "servidores", Any[])
    lista isa AbstractVector || (println(io, "      ", t("(libro.toml: «servidores» debe ser una lista de tablas [[servidores]]: no se lanza ninguno)")); return Acompanante[])
    web = origen_url(dato(configuracion, "web", "url"))
    out = Acompanante[]
    for (k, s) in enumerate(lista)
        nombre = string(get(s, "nombre", t("servidor {k}"; k)))
        problema = !(s isa AbstractDict) ? t("no es una tabla") :
                   !(get(s, "carpeta", nothing) isa AbstractString) ? t("falta «carpeta»") :
                   occursin("..", s["carpeta"]) || isabspath(s["carpeta"]) ? t("«carpeta» debe estar dentro del libro") :
                   !(get(s, "orden", nothing) isa AbstractVector) || isempty(s["orden"]) ? t("falta «orden» (una lista: [\"julia\", \"x.jl\"])") :
                   !(get(s, "salud", nothing) isa AbstractString) || !startswith(s["salud"], "http") ? t("falta «salud» (una URL)") :
                   haskey(s, "puertos") && !(s["puertos"] isa AbstractVector && length(s["puertos"]) == 2 &&
                                             all(p -> p isa Integer, s["puertos"]) && s["puertos"][1] <= s["puertos"][2]) ?
                       t("«puertos» debe ser [primero, último]") :
                   haskey(s, "puertos") && !occursin("{puerto}", s["salud"]) ? t("con «puertos», «salud» debe llevar {puerto}") :
                   !haskey(s, "puertos") && occursin("{puerto}", s["salud"] * join(string.(s["orden"]))) ?
                       t("{puerto} solo vale con «puertos»") : ""
        if !isempty(problema)
            println(io, "      ", t("(libro.toml, servidor «{nombre}»: {problema}; no se lanza)"; nombre, problema))
            continue
        end
        entorno = Dict{String, String}(string(c) => replace(string(v), "{web}" => web) for (c, v) in get(s, "entorno", Dict()))
        push!(out, Acompanante(nombre, string(get(s, "descripcion", "")), s["carpeta"], string.(s["orden"]), entorno,
                               s["salud"], Float64(get(s, "espera", 600)),
                               haskey(s, "puertos") ? (s["puertos"][1]:s["puertos"][2]) : nothing,
                               string(get(s, "reconocer", ""))))
    end
    return out
end

"¿Responde ya `url` (con un 200 y, si se da, con `reconocer` en la respuesta)? `espera`: segundos para leerla."
function responde(url, reconocer = ""; espera = 3)
    try
        r = HTTP.get(url; readtimeout = espera, connect_timeout = 2, retry = false, status_exception = false)
        return r.status == 200 && (isempty(reconocer) || occursin(reconocer, String(r.body)))
    catch
        return false
    end
end

"El puerto de una URL (http://127.0.0.1:8000/x → 8000; sin puerto, 80), o `nothing`."
function puerto_url(url)
    m = match(r"^https?://[^/:]+(?::(\d+))?", url)
    return m === nothing ? nothing : (m.captures[1] === nothing ? 80 : parse(Int, m.captures[1]))
end

con_puerto(texto, p) = replace(texto, "{puerto}" => string(p))

"La orden de un acompañante en el puerto `p`, con «julia» cambiado por el Julia que está corriendo."
orden_cmd(a::Acompanante, p) = Cmd(vcat(a.orden[1] == "julia" ? collect(Base.julia_cmd()) : [a.orden[1]],
                                        [con_puerto(x, p) for x in a.orden[2:end]]))

"""
    donde_lanzar(a) -> (:en_marcha, puerto) | (:lanzar, puerto) | (:ocupado, mensaje)

Con rango: si en él ya responde uno de los suyos, ese; si no, el primer puerto libre. Sin rango: el de su `salud`.
Un acompañante recién arrancado tarda en contestar su primera petición (compila): por eso se le espera 10 s, solo en
los puertos ocupados.
"""
function donde_lanzar(a::Acompanante)
    if a.puertos === nothing
        p = puerto_url(a.salud)
        responde(a.salud, a.reconocer; espera = 10) && return (:en_marcha, p)
        p === nothing || puerto_libre(p) || return (:ocupado, t("su puerto, el {puerto}, lo usa otro programa (o Windows lo reserva)"; puerto = p))
        return (:lanzar, p)
    end
    for p in a.puertos
        !puerto_libre(p) && responde(con_puerto(a.salud, p), a.reconocer; espera = 10) && return (:en_marcha, p)
    end
    p = primero_libre(a.puertos)
    p === nothing && return (:ocupado, t("están ocupados todos sus puertos, del {primero} al {ultimo}"; primero = first(a.puertos), ultimo = last(a.puertos)))
    return (:lanzar, p)
end

"Un acompañante lanzado: su proceso y su registro (para cerrarlo al salir)."
struct Lanzado
    acompanante::Acompanante
    proceso::Base.Process
    registro::IOStream
end

"""
    lanzar_acompanantes(raiz, configuracion; io) -> Vector{Lanzado}

Lanza en segundo plano los acompañantes que no están ya en marcha y deja a cada uno un vigilante que avisa en `io`
cuando responde (o si se para, o si tarda más de su `espera`). No espera a ninguno.
"""
function lanzar_acompanantes(raiz, configuracion; io = stdout)
    lanzados = Lanzado[]
    get(ENV, "CODICE_SIN_ACOMPANANTES", "") == "1" && return lanzados
    for a in acompanantes(raiz, configuracion; io)
        que = isempty(a.descripcion) ? a.nombre : "$(a.nombre) ($(a.descripcion))"
        dir = normpath(joinpath(raiz, a.carpeta))
        if !isdir(dir)
            println(io, "      ", t("{que} no se arranca: no está su carpeta ({carpeta}). Las páginas funcionarán sin él."; que, carpeta = a.carpeta))
            continue
        end
        estado, p = donde_lanzar(a)
        if estado == :en_marcha
            println(io, "      ", t("{que} ya está en marcha (puerto {puerto}): se usa ese."; que, puerto = p))
            continue
        elseif estado == :ocupado
            println(io, "      ✗ ", t("{que} no se arranca: {motivo}. Las páginas funcionarán sin él."; que, motivo = p))
            a.puertos === nothing || println(io, replace(ayuda_puertos(a.puertos), r"^"m => "        "))
            continue
        end
        salud = con_puerto(a.salud, p)
        entorno = Dict(c => con_puerto(v, p) for (c, v) in a.entorno)
        fichero = joinpath(tempdir(), "libro-" * replace(lowercase(a.nombre), r"[^a-z0-9]+" => "_") * ".log")
        registro = open(fichero, "w")
        proceso = try
            run(pipeline(Cmd(orden_cmd(a, p); dir, env = merge(Dict{String, String}(ENV), entorno)); stdout = registro, stderr = registro); wait = false)
        catch e
            close(registro)
            println(io, "      ", t("{que} no se ha podido lanzar: {error}"; que, error = sprint(showerror, e)))
            continue
        end
        println(io, "      ", t("{que}: arrancando en segundo plano en el puerto {puerto} (la primera vez puede tardar varios minutos; registro: {fichero})";
                              que, puerto = p, fichero))
        push!(lanzados, Lanzado(a, proceso, registro))
        t0 = time()
        @async begin                   # el vigilante: solo avisa, nunca para el libro
            while true
                sleep(2)
                if responde(salud, a.reconocer)
                    println(io, "      ✓ ", t("{nombre} listo en el puerto {puerto} ({s} s)."; nombre = a.nombre, puerto = p, s = round(Int, time() - t0)))
                    break
                elseif !process_running(proceso)
                    println(io, "      ✗ ", t("{nombre} se ha parado (código {codigo}): mira su registro, {fichero}. El libro sigue sin él.";
                                      nombre = a.nombre, codigo = proceso.exitcode, fichero))
                    break
                elseif time() - t0 > a.espera
                    println(io, "      ✗ ", t("{nombre} no responde tras {s} s: mira su registro, {fichero}. El libro sigue sin él.";
                                      nombre = a.nombre, s = round(Int, a.espera), fichero))
                    break
                end
            end
        end
    end
    return lanzados
end

"Cierra los acompañantes que lanzó este arranque (los que ya estaban en marcha no se tocan)."
function cerrar_acompanantes(lanzados; io = stdout)
    # (se puede llamar dos veces: al parar y, por si el arranque falló, al salir de Julia)
    for l in lanzados
        process_running(l.proceso) && (println(io, t("Parando {nombre}…"; nombre = l.acompanante.nombre)); kill(l.proceso))
        try wait(l.proceso) catch end
        close(l.registro)
    end
end
