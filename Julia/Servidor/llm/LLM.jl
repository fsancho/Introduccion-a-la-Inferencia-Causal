#============================================================================

LLM.jl — El cliente de modelos de lenguaje (LLM) del sistema

Lo que el sistema necesita para hablar con un modelo de lenguaje: el asistente del
lector («Pregunta al libro», «¿Por qué falla?»), las herramientas del panel que
proponen textos (conceptos, resúmenes, pegamento de itinerarios, preguntas…) y los
bloques ejecutables de cualquier códice que usen un modelo (`ModeloGrabado`). Sin
paquetes de agentes: solo JSON (para hablar con el servidor) y las bibliotecas
estándar Downloads (las peticiones), TOML (la configuración) y SHA (las grabaciones).

    include(joinpath(@__DIR__, "..", "..", "Julia", "Servidor", "llm", "LLM.jl"))   # (la ruta, según desde dónde)

    modelo = ModeloAPI()                          # el configurado en llm.toml
    pedir(modelo, "Resume en una frase qué es un códice.")

CONTENIDO
  1. Configuración ........... configuracion_llm, mostrar_configuracion
  2. Mensajes ................ sistema, usuario, asistente, RespuestaLLM, LlamadaHerramienta
  3. Modelos ................. Modelo, responder, pedir, incrustaciones
                               ModeloAPI (cualquier servidor con la API de OpenAI: Ollama,
                               vLLM, OpenAI, el de una institución…), ModeloGuion (respuestas
                               escritas de antemano), ModeloGrabado (graba y reproduce)
  4. Herramientas ............ Parametro, Herramienta, esquema (lo que el modelo sabe de ellas)
  5. Salida estructurada ..... Campo, buscar_json, validar_json, pedir_json

Un códice puede AMPLIARLO en su propia librería (cargándolo con `include` y añadiendo
sus modelos o sus agentes): el libro de Inteligencia Artificial, por ejemplo, añade un
LLM de juguete, la ejecución de herramientas, el bucle ReAct, la memoria y la
recuperación de fragmentos.

CÓMO SE ELIGE EL MODELO (sección 1): cada persona lo configura en su fichero
`llm.toml` (hay una plantilla en `llm.toml.ejemplo`, en la raíz del códice: cópiala a
`mis_practicas/llm.toml`) o con variables de entorno; la clave NUNCA se escribe en el
código.

LAS RESPUESTAS NO SON REPRODUCIBLES: el mismo mensaje puede dar respuestas
distintas, y no todos tenemos acceso al mismo modelo. Por eso los ejemplos de las
páginas usan `ModeloGrabado`, que guarda cada petición con su respuesta y la
reproduce después sin servidor, y `ModeloGuion`, cuyas respuestas se escriben a mano.

============================================================================#

using JSON
using Downloads
using TOML
using SHA


# (las variables de entorno se llamaban IAJ_*: las que haya se copian a CODICE_*, que es lo que se lee, si no está ya)
for (k, v) in collect(ENV); startswith(k, "IAJ_") && !haskey(ENV, "CODICE_" * k[5:end]) && (ENV["CODICE_" * k[5:end]] = v); end


#============================================================================
1. CONFIGURACIÓN
   Un perfil dice a qué servidor se le pide, con qué clave y qué modelos se
   usan. Se buscan, por este orden:
     - el fichero de la variable de entorno CODICE_LLM_CONFIG;
     - `mis_practicas/llm.toml` (el sitio para los alumnos: un paquete nuevo de
       prácticas sustituye todo salvo esa carpeta);
     - `llm.toml` en la raíz del libro;
     - `~/.codice/llm.toml` (en la carpeta personal; también la antigua, `~/.iajulia/llm.toml`).
   Dentro del fichero, `perfil = "..."` elige una sección. Las variables de
   entorno CODICE_LLM_URL, CODICE_LLM_CLAVE, CODICE_LLM_MODELO,
   CODICE_LLM_MODELO_EMBEDDINGS e CODICE_LLM_PERFIL tienen prioridad, y se aceptan
   también las LLAMUS_URL, LLAMUS_API_KEY, LLAMUS_MODEL y LLAMUS_EMBED_MODEL (las
   de las prácticas de la asignatura en la que nació el sistema).
============================================================================#

# La raíz del libro: la primera carpeta, subiendo desde la de este fichero, que
# tiene libro.toml (si no hay ninguna, dos niveles más arriba). Así sirve igual
# cargada desde el servidor, desde las herramientas o desde la librería de un
# códice que lo amplíe.
function _raiz_libro_llm(desde = @__DIR__)
    carpeta = desde
    for _ in 1:5
        isfile(joinpath(carpeta, "libro.toml")) && return carpeta
        carpeta = dirname(carpeta)
    end
    return normpath(joinpath(desde, "..", ".."))
end
const RAIZ_CURSO = _raiz_libro_llm()
# Las grabaciones de ModeloGrabado: en `modelos/llm` de la carpeta de prácticas del
# códice (la de `[codigo] practicas` en libro.toml; si no se puede leer, Julia/Practicas).
function _carpeta_practicas_llm(raiz)
    p = try
        get(get(TOML.parsefile(joinpath(raiz, "libro.toml")), "codigo", Dict()), "practicas", "Julia/Practicas")
    catch
        "Julia/Practicas"
    end
    return joinpath(raiz, split(string(p), r"[\\/]")...)
end
const CARPETA_GRABACIONES = joinpath(_carpeta_practicas_llm(RAIZ_CURSO), "modelos", "llm")

# Lo que se usa si el llm.toml no lo dice (la URL no tiene valor por defecto: sin ella no se pide nada)
const CONFIG_POR_DEFECTO = Dict(
    "url" => "",                               # la URL base de la API compatible con OpenAI
    "clave" => "",
    "modelo" => "gemma4:26b",
    "modelo_embeddings" => "bge-m3:567m",
    "tiempo_limite" => 180)

"Los ficheros de configuración posibles, en el orden en que se buscan."
function ficheros_configuracion()
    candidatos = String[]
    haskey(ENV, "CODICE_LLM_CONFIG") && push!(candidatos, ENV["CODICE_LLM_CONFIG"])
    push!(candidatos, joinpath(RAIZ_CURSO, "mis_practicas", "llm.toml"))
    push!(candidatos, joinpath(RAIZ_CURSO, "llm.toml"))
    push!(candidatos, joinpath(homedir(), ".codice", "llm.toml"), joinpath(homedir(), ".iajulia", "llm.toml"))
    return candidatos
end

"""
    configuracion_llm(; perfil = nothing) -> NamedTuple

La configuración que se usará para hablar con el servidor: `url` (base de la API),
`clave`, `modelo`, `modelo_embeddings`, `tiempo_limite` (segundos), `perfil` y de
dónde se ha leído (`origen`).
"""
function configuracion_llm(; perfil = nothing)
    conf = copy(CONFIG_POR_DEFECTO)
    origen = "valores por defecto"
    elegido = something(perfil, get(ENV, "CODICE_LLM_PERFIL", nothing), Some(nothing))
    for f in ficheros_configuracion()
        isfile(f) || continue
        datos = TOML.parsefile(f)
        nombre = something(elegido, get(datos, "perfil", nothing), Some(nothing))
        if nombre !== nothing
            haskey(datos, nombre) || error("El perfil \"$nombre\" no está en $f")
            merge!(conf, datos[nombre])
            elegido = nombre
        else                                            # un fichero sin perfiles: claves sueltas
            merge!(conf, filter(((k, v),) -> !(v isa AbstractDict), datos))
        end
        origen = f
        break
    end
    # Las variables de entorno mandan (las CODICE_LLM_* y, si no, las LLAMUS_*)
    for (clave, variables) in ["url" => ["CODICE_LLM_URL", "LLAMUS_URL"],
                               "clave" => ["CODICE_LLM_CLAVE", "LLAMUS_API_KEY"],
                               "modelo" => ["CODICE_LLM_MODELO", "LLAMUS_MODEL", "LLAMUS_CHAT_MODEL"],
                               "modelo_embeddings" => ["CODICE_LLM_MODELO_EMBEDDINGS", "LLAMUS_EMBED_MODEL"]]
        for v in variables
            if !isempty(get(ENV, v, ""))
                conf[clave] = ENV[v]
                endswith(origen, "variables de entorno") || (origen *= " + variables de entorno")
                break
            end
        end
    end
    # Hay quien da la URL completa del chat: nos quedamos con la base
    url = replace(rstrip(string(conf["url"]), '/'), r"/chat/completions$" => "")
    return (url = url, clave = string(conf["clave"]), modelo = string(conf["modelo"]),
            modelo_embeddings = string(conf["modelo_embeddings"]),
            tiempo_limite = Float64(conf["tiempo_limite"]), perfil = elegido, origen = origen)
end

"Muestra la configuración (sin la clave, de la que solo dice si está)."
function mostrar_configuracion(; perfil = nothing)
    c = configuracion_llm(; perfil)
    println("perfil:             ", something(c.perfil, "(ninguno)"))
    println("leída de:           ", c.origen)
    println("url:                ", isempty(c.url) ? "(sin definir)" : c.url)
    println("clave:              ", isempty(c.clave) ? "(sin definir)" : "definida (" * string(length(c.clave)) * " caracteres)")
    println("modelo:             ", c.modelo)
    println("modelo_embeddings:  ", c.modelo_embeddings)
    println("tiempo límite:      ", c.tiempo_limite, " s")
end


#============================================================================
2. MENSAJES
   Una conversación con un LLM es una lista de mensajes, cada uno con un ROL:
     - "system": las instrucciones generales (quién es el asistente, cómo debe
       responder); el usuario normalmente no las ve;
     - "user": lo que dice el usuario;
     - "assistant": lo que ha respondido el modelo;
     - "tool": el resultado de una herramienta que el modelo pidió usar.
   El modelo NO recuerda nada entre peticiones: en cada una se le envía la
   conversación completa. Usamos diccionarios, que es lo que viaja en JSON.
============================================================================#

const MensajeLLM = Dict{String, Any}

"Mensaje de sistema: las instrucciones generales."
sistema(texto) = MensajeLLM("role" => "system", "content" => string(texto))
"Mensaje del usuario."
usuario(texto) = MensajeLLM("role" => "user", "content" => string(texto))
"Mensaje del asistente (lo que respondió el modelo)."
asistente(texto) = MensajeLLM("role" => "assistant", "content" => string(texto))

"Una petición del modelo para usar una herramienta: su nombre y sus argumentos."
struct LlamadaHerramienta
    id::String
    nombre::String
    argumentos::Dict{String, Any}
end
LlamadaHerramienta(nombre::AbstractString, argumentos::AbstractDict) =
    LlamadaHerramienta("llamada_" * string(nombre), string(nombre), Dict{String, Any}(string(k) => v for (k, v) in argumentos))

"""
La respuesta de un modelo:
- `texto`: lo que dice;
- `llamadas`: las herramientas que pide usar (vacío si no pide ninguna);
- `pensamiento`: su razonamiento interno, si el modelo lo da por separado (*thinking*);
- `tokens_entrada`, `tokens_salida`: lo que ha costado (si el servidor lo informa);
- `segundos`: lo que ha tardado.
"""
struct RespuestaLLM
    texto::String
    llamadas::Vector{LlamadaHerramienta}
    pensamiento::String
    tokens_entrada::Int
    tokens_salida::Int
    segundos::Float64
end
RespuestaLLM(texto::AbstractString; llamadas = LlamadaHerramienta[], pensamiento = "") =
    RespuestaLLM(string(texto), llamadas, string(pensamiento), 0, 0, 0.0)

function Base.show(io::IO, r::RespuestaLLM)
    isempty(r.pensamiento) || println(io, "[pensamiento] ", r.pensamiento)
    for l in r.llamadas
        println(io, "[pide la herramienta] ", l.nombre, "(", JSON.json(l.argumentos), ")")
    end
    print(io, r.texto)
end

"El mensaje del asistente que hay que añadir a la conversación tras una respuesta (con sus llamadas)."
function mensaje_de(r::RespuestaLLM)
    m = asistente(r.texto)
    if !isempty(r.llamadas)
        m["tool_calls"] = [Dict("id" => l.id, "type" => "function",
                                "function" => Dict("name" => l.nombre, "arguments" => json_canonico(l.argumentos)))
                           for l in r.llamadas]
    end
    return m
end

"El mensaje con el resultado de una herramienta, para devolvérselo al modelo."
resultado_herramienta(l::LlamadaHerramienta, contenido) =
    MensajeLLM("role" => "tool", "tool_call_id" => l.id, "name" => l.nombre, "content" => string(contenido))


#============================================================================
3. MODELOS
   Todos los modelos responden a la misma función:

       responder(modelo, mensajes; herramientas, temperatura, formato_json) -> RespuestaLLM

   y el resto de la librería solo usa esa función, así que da igual qué modelo
   haya detrás: uno de verdad (ModeloAPI), uno grabado (ModeloGrabado) o uno
   con las respuestas escritas a mano (ModeloGuion); y los que añada un códice.
============================================================================#

"""
    Modelo

El tipo abstracto de todos los modelos de lenguaje: `ModeloAPI`, `ModeloGuion` y
`ModeloGrabado` (y los que añada la librería de un códice).
Todos responden a la misma función, `responder(modelo, mensajes; ...)`, así que el
resto de la librería funciona igual con cualquiera de ellos.
"""
abstract type Modelo end

"""
    pedir(modelo, texto; sistema = nothing, temperatura = 0.2) -> String

Lo más sencillo: una pregunta suelta (con instrucciones de sistema opcionales) y el
texto de la respuesta.
"""
function pedir(modelo::Modelo, texto; sistema = nothing, temperatura = 0.2, formato_json = false)
    mensajes = sistema === nothing ? [usuario(texto)] : [MensajeLLM("role" => "system", "content" => string(sistema)), usuario(texto)]
    return responder(modelo, mensajes; temperatura, formato_json).texto
end

# Separa el razonamiento de la respuesta cuando el modelo lo escribe entre <think> y </think>
"""
    separar_pensamiento(texto) -> (pensamiento, respuesta)

Separa el razonamiento de la respuesta cuando el modelo lo escribe entre `<think>` y
`</think>` (o solo con la etiqueta de cierre). Si no hay etiquetas, el pensamiento es "".
"""
function separar_pensamiento(texto::AbstractString)
    m = match(r"(?s)^\s*(?:<think>)?(.*?)</think>(.*)$", texto)
    m === nothing && return ("", String(texto))
    return (String(strip(m.captures[1])), String(strip(m.captures[2])))
end


# ---------------------------------------------------------------------------
# 3.1 Un modelo de verdad, a través de una API compatible con OpenAI
# ---------------------------------------------------------------------------

"""
    ModeloAPI(; perfil = nothing, modelo = nothing, url = nothing, clave = nothing)

Un modelo al que se le pide por la API de *chat completions* compatible con OpenAI
(la que ofrecen Ollama, vLLM, OpenAI y casi todos). Lo que no se dé se toma
de la configuración (`configuracion_llm`).
"""
struct ModeloAPI <: Modelo
    url::String
    clave::String
    modelo::String
    modelo_embeddings::String
    tiempo_limite::Float64
end
function ModeloAPI(; perfil = nothing, modelo = nothing, url = nothing, clave = nothing, modelo_embeddings = nothing)
    c = configuracion_llm(; perfil)
    m = ModeloAPI(something(url, c.url), something(clave, c.clave), something(modelo, c.modelo),
                  something(modelo_embeddings, c.modelo_embeddings), c.tiempo_limite)
    isempty(m.url) && error("No hay URL del servidor de modelos. Configúralo en la página «Configurar el modelo de lenguaje» " *
                            "del servidor del libro (http://127.0.0.1:<su puerto>/configurar-modelo), o copia llm.toml.ejemplo " *
                            "(en la raíz del libro) a mis_practicas/llm.toml y complétalo, o define la variable de entorno CODICE_LLM_URL.")
    return m
end
Base.show(io::IO, m::ModeloAPI) = print(io, "ModeloAPI(", m.modelo, " en ", m.url, ")")

# Un modelo razonador puede pasar más de 20 segundos "pensando" sin enviar ni un byte, y
# Downloads, por defecto, cancela una transferencia que se queda 20 s sin datos. Usamos un
# descargador propio sin ese límite (el tiempo máximo lo fija `tiempo_limite`).
const DESCARGADOR = Ref{Any}(nothing)
"""
    descargador() -> Downloads.Downloader

El descargador que usan las peticiones a la API: uno propio, creado la primera vez,
SIN el corte por 20 s sin recibir datos que Downloads aplica por defecto (un modelo
razonador puede pensar más tiempo antes de responder). El límite total es el
`tiempo_limite` de la configuración.
"""
function descargador()
    if DESCARGADOR[] === nothing
        d = Downloads.Downloader()
        try                         # (si la versión de Downloads no lo permite, se queda el de siempre)
            d.easy_hook = (easy, info) -> Downloads.Curl.setopt(easy, Downloads.Curl.CURLOPT_LOW_SPEED_TIME, 0)
        catch
        end
        DESCARGADOR[] = d
    end
    return DESCARGADOR[]
end

"Envía un JSON por POST y devuelve el JSON de la respuesta (o un error claro)."
function peticion_json(m::ModeloAPI, ruta::AbstractString, cuerpo)
    cabeceras = ["Content-Type" => "application/json"]
    isempty(m.clave) || push!(cabeceras, "Authorization" => "Bearer " * m.clave)
    salida = IOBuffer()
    r = try
        Downloads.request(m.url * ruta; method = "POST", headers = cabeceras,
                          input = IOBuffer(JSON.json(cuerpo)), output = salida,
                          timeout = m.tiempo_limite, throw = false, downloader = descargador())
    catch e
        error("No se ha podido contactar con el servidor de modelos (" * m.url * "): " * sprint(showerror, e))
    end
    texto = String(take!(salida))
    r isa Downloads.RequestError &&
        error("No se ha podido contactar con el servidor de modelos (" * m.url * "): " * r.message)
    200 <= r.status < 300 ||
        error("El servidor de modelos ha respondido con un error (" * string(r.status) * "): " * first(texto, 500))
    return JSON.parse(texto)
end

"""
    responder(modelo, mensajes; herramientas = Herramienta[], temperatura = 0.2,
              formato_json = false, max_tokens = nothing, parar = nothing) -> RespuestaLLM

LA función de todos los modelos: recibe la conversación (`mensajes`, creados con
`sistema`, `usuario`, `asistente`...) y devuelve la respuesta del modelo (`RespuestaLLM`:
texto, llamadas a herramientas, pensamiento, tokens y segundos). Opciones: las
`herramientas` que puede pedir; la `temperatura` (0 = la más probable siempre);
`formato_json = true` para obligar a responder con un objeto JSON; `max_tokens`; y
`parar`, textos en los que el modelo debe detenerse (como "Observación:" en ReAct).
Para `ModeloAPI`, es una petición POST a /chat/completions de la API compatible con OpenAI.
"""
function responder(m::ModeloAPI, mensajes; herramientas = Herramienta[], temperatura = 0.2,
                   formato_json = false, max_tokens = nothing, parar = nothing)
    cuerpo = Dict{String, Any}("model" => m.modelo, "messages" => mensajes, "temperature" => temperatura)
    parar === nothing || (cuerpo["stop"] = parar)           # textos en los que el modelo debe detenerse
    isempty(herramientas) || (cuerpo["tools"] = [esquema(h) for h in herramientas])
    formato_json && (cuerpo["response_format"] = Dict("type" => "json_object"))
    max_tokens === nothing || (cuerpo["max_tokens"] = max_tokens)
    t0 = time()
    datos = peticion_json(m, "/chat/completions", cuerpo)
    return respuesta_de_json(datos, time() - t0)
end

"Convierte el JSON de una respuesta de *chat completions* en una `RespuestaLLM`."
function respuesta_de_json(datos, segundos = 0.0)
    mensaje = datos["choices"][1]["message"]
    contenido = something(get(mensaje, "content", nothing), "")
    # El razonamiento puede venir en un campo aparte o dentro del texto, entre <think> y </think>
    pensamiento = something(get(mensaje, "reasoning_content", nothing), get(mensaje, "reasoning", nothing), "")
    if isempty(pensamiento)
        pensamiento, contenido = separar_pensamiento(contenido)
    end
    llamadas = LlamadaHerramienta[]
    for (k, l) in enumerate(something(get(mensaje, "tool_calls", nothing), []))
        f = l["function"]
        args = f["arguments"]
        args = args isa AbstractString ? (isempty(strip(args)) ? Dict{String, Any}() : JSON.parse(args)) : args
        push!(llamadas, LlamadaHerramienta(string(get(l, "id", "llamada_$k")), f["name"], Dict{String, Any}(args)))
    end
    uso = something(get(datos, "usage", nothing), Dict())
    return RespuestaLLM(String(strip(contenido)), llamadas, String(strip(pensamiento)),
                     Int(get(uso, "prompt_tokens", 0)), Int(get(uso, "completion_tokens", 0)), segundos)
end

"""
    incrustaciones(modelo, textos) -> Vector{Vector{Float64}}

Los vectores (*embeddings*) que el modelo de embeddings del servidor asigna a cada texto.
"""
function incrustaciones(m::ModeloAPI, textos::AbstractVector)
    datos = peticion_json(m, "/embeddings", Dict("model" => m.modelo_embeddings, "input" => collect(String, textos)))
    return [Float64.(d["embedding"]) for d in sort(datos["data"]; by = d -> get(d, "index", 0))]
end

# ---------------------------------------------------------------------------
# 3.2 Un modelo con las respuestas escritas a mano
# ---------------------------------------------------------------------------

"""
    ModeloGuion(respuestas...)

Un "modelo" que da, una tras otra, las respuestas que se le dan al crearlo. Cada una
puede ser un texto, una `RespuestaLLM` (por ejemplo, con llamadas a herramientas: ver
`pide`) o una función `mensajes -> texto o RespuestaLLM`, que puede mirar lo que se le ha
enviado. Sirve para entender el bucle de un agente sin ningún modelo, y para probarlo.
"""
mutable struct ModeloGuion <: Modelo
    respuestas::Vector{Any}
    siguiente::Int
    recibidos::Vector{Vector{MensajeLLM}}           # lo que se le ha enviado en cada petición
    # (constructor interno: así no se confunde con el de tres campos cuando hay tres respuestas)
    ModeloGuion(respuestas...) = new(collect(Any, respuestas), 1, Vector{MensajeLLM}[])
end

"Una respuesta de guion que pide usar una herramienta: `pide(\"calculadora\", expresion = \"2+2\")`."
pide(nombre; argumentos...) = RespuestaLLM(""; llamadas = [LlamadaHerramienta(nombre, Dict(string(k) => v for (k, v) in argumentos))])

function responder(m::ModeloGuion, mensajes; kw...)
    push!(m.recibidos, deepcopy(collect(MensajeLLM, mensajes)))
    m.siguiente > length(m.respuestas) && error("ModeloGuion: se ha acabado el guion (", length(m.respuestas), " respuestas)")
    r = m.respuestas[m.siguiente]
    m.siguiente += 1
    r isa Function && (r = r(mensajes))
    return r isa RespuestaLLM ? r : RespuestaLLM(string(r))
end


# ---------------------------------------------------------------------------
# 3.3 Un modelo grabado: reproduce respuestas guardadas
# ---------------------------------------------------------------------------

"""
    ModeloGrabado(nombre; real = nothing, carpeta = CARPETA_GRABACIONES)

Un modelo que REPRODUCE respuestas grabadas en el fichero `nombre.json` de la
`carpeta`. Cada petición (los mensajes, las herramientas, la temperatura...) se
identifica por un resumen (*hash* SHA-256) de su contenido; si está grabada, se
devuelve su respuesta sin contactar con ningún servidor. Si no lo está:
  - si hay un modelo `real` (o la variable de entorno CODICE_LLM_GRABAR vale "1", y
    entonces se usa `ModeloAPI()`), se le pide la respuesta y se GRABA;
  - si no, pero el usuario tiene configurado un modelo (su `llm.toml`), se le pide
    la respuesta EN DIRECTO, sin grabarla (así se pueden cambiar los prompts de los
    ejemplos y ver qué responde el modelo de verdad);
  - si no hay nada configurado, es un error.
Así, los ejemplos del tema dan siempre la misma respuesta, y se pueden seguir sin
acceso a ningún modelo.
Con temperatura > 0, un modelo real puede responder distinto a la MISMA petición. Para
conservar esa variabilidad, la 2.ª, 3.ª... vez que se repite una petición idéntica (con
temperatura > 0) se graba como una respuesta distinta, y al reproducir se devuelven en
el mismo orden (si se piden más de las grabadas, se vuelve a empezar por la primera).
"""
mutable struct ModeloGrabado <: Modelo
    fichero::String
    real::Union{Modelo, Nothing}
    grabaciones::Dict{String, Any}
    nuevas::Int
    veces::Dict{String, Int}            # cuántas veces se ha hecho cada petición (con temperatura > 0)
    directo::Any                        # el modelo configurado para lo no grabado (missing: sin mirar aún)
end
function ModeloGrabado(nombre::AbstractString; real = nothing, carpeta = CARPETA_GRABACIONES)
    fichero = joinpath(carpeta, nombre * ".json")
    grabaciones = isfile(fichero) ? JSON.parsefile(fichero) : Dict{String, Any}()
    if real === nothing && get(ENV, "CODICE_LLM_GRABAR", "") == "1"
        real = ModeloAPI()
    end
    return ModeloGrabado(fichero, real, grabaciones, 0, Dict{String, Int}(), missing)
end
Base.show(io::IO, m::ModeloGrabado) =
    print(io, "ModeloGrabado(", basename(m.fichero), ", ", length(m.grabaciones), " respuestas grabadas",
          m.real === nothing ? "" : ", graba con $(m.real)", ")")

# El JSON de una petición con las claves ORDENADAS: el orden en que Julia recorre un
# diccionario puede cambiar entre versiones, y la clave de una grabación no debe cambiar.
"""
    json_canonico(x) -> String

El JSON de `x` con las claves de los diccionarios ORDENADAS. Así, la misma petición da
siempre el mismo texto (y la misma clave de grabación), aunque cambie el orden en que
Julia recorre los diccionarios entre versiones.
"""
json_canonico(x::AbstractDict) = "{" * join([JSON.json(string(k)) * ":" * json_canonico(x[k]) for k in sort(collect(keys(x)); by = string)], ",") * "}"
json_canonico(x::AbstractVector) = "[" * join(json_canonico.(x), ",") * "]"
json_canonico(x) = JSON.json(x)

"""
    clave_peticion(peticion) -> String

La clave con la que se graba una petición en un `ModeloGrabado`: el resumen SHA-256 de
su JSON canónico (`json_canonico`). Cualquier cambio en la petición (un carácter de un
mensaje, la temperatura...) da otra clave.
"""
clave_peticion(peticion) = bytes2hex(sha256(json_canonico(peticion)))

"""
    guardar_grabaciones(m::ModeloGrabado)

Escribe todas las grabaciones del modelo en su fichero JSON (creando la carpeta si no existe).
"""
function guardar_grabaciones(m::ModeloGrabado)
    mkpath(dirname(m.fichero))
    open(m.fichero, "w") do io
        JSON.print(io, m.grabaciones, 1)
    end
end

# El modelo configurado por el usuario (su llm.toml o sus variables de entorno), si lo hay
"""
    modelo_directo(m::ModeloGrabado) -> ModeloAPI o nothing

El modelo configurado por el usuario (su `llm.toml` o sus variables de entorno), al que
un `ModeloGrabado` pide EN DIRECTO, sin grabar, lo que no tiene grabado; `nothing` si no
hay ninguno configurado. Se mira una sola vez.
"""
function modelo_directo(m::ModeloGrabado)
    if m.directo === missing
        m.directo = try
            isempty(configuracion_llm().url) ? nothing : ModeloAPI()
        catch
            nothing
        end
    end
    return m.directo
end

# `f(modelo)` pide la respuesta a un modelo de verdad (solo si la petición no está grabada)
"""
    grabado(f, m::ModeloGrabado, peticion)

Lo que hace un `ModeloGrabado` con cada petición: si está grabada, devuelve la respuesta
guardada; si no, se la pide (con `f(modelo)`) al modelo `real` y la GRABA o, si no hay
modelo real, al modelo configurado por el usuario, sin grabarla (`modelo_directo`); si
tampoco lo hay, da un error que explica cómo configurarlo.
"""
function grabado(f::Function, m::ModeloGrabado, peticion)
    clave = clave_peticion(peticion)
    haskey(m.grabaciones, clave) && return m.grabaciones[clave]["respuesta"]
    if m.real === nothing
        directo = modelo_directo(m)
        directo === nothing && error("Esta petición no está grabada en ", basename(m.fichero),
            " y no hay ningún modelo configurado. Para usar uno, configúralo en la página «Configurar el modelo de ",
            "lenguaje» del servidor del libro (http://127.0.0.1:<su puerto>/configurar-modelo) o copia llm.toml.ejemplo a ",
            "mis_practicas/llm.toml y complétalo (las respuestas se piden en directo, sin grabarse); ",
            "para grabarla, usa ModeloGrabado(\"...\"; real = ModeloAPI()) o CODICE_LLM_GRABAR=1.")
        m.nuevas == 0 && println("(Petición no grabada: se pide en directo a ", directo, ", sin grabarla.)")
        m.nuevas += 1
        return f(directo)
    end
    respuesta = f(m.real)
    m.grabaciones[clave] = Dict("peticion" => peticion, "respuesta" => respuesta,
                                "modelo" => string(m.real))
    m.nuevas += 1
    guardar_grabaciones(m)
    return respuesta
end

function responder(m::ModeloGrabado, mensajes; herramientas = Herramienta[], temperatura = 0.2,
                   formato_json = false, max_tokens = nothing, parar = nothing)
    peticion = Dict{String, Any}("mensajes" => mensajes, "herramientas" => [esquema(h) for h in herramientas],
                                 "temperatura" => temperatura, "formato_json" => formato_json)
    parar === nothing || (peticion["parar"] = parar)
    if temperatura > 0                       # la n-ésima repetición de una petición es otra grabación
        base = clave_peticion(peticion)
        n = m.veces[base] = get(m.veces, base, 0) + 1
        if n > 1 && m.real === nothing      # reproduciendo: la n-ésima grabada (o se vuelve a empezar)
            grabadas = 1
            while haskey(m.grabaciones, clave_peticion(merge(peticion, Dict("repeticion" => grabadas + 1))))
                grabadas += 1
            end
            n = mod1(n, grabadas)
        end
        n > 1 && (peticion["repeticion"] = n)
    end
    datos = grabado(m, peticion) do modelo
        r = responder(modelo, mensajes; herramientas, temperatura, formato_json, max_tokens, parar)
        Dict("texto" => r.texto, "pensamiento" => r.pensamiento, "tokens_entrada" => r.tokens_entrada,
             "tokens_salida" => r.tokens_salida, "segundos" => r.segundos,
             "llamadas" => [Dict("id" => l.id, "nombre" => l.nombre, "argumentos" => l.argumentos) for l in r.llamadas])
    end
    llamadas = [LlamadaHerramienta(l["id"], l["nombre"], Dict{String, Any}(l["argumentos"])) for l in datos["llamadas"]]
    return RespuestaLLM(datos["texto"], llamadas, datos["pensamiento"], datos["tokens_entrada"],
                     datos["tokens_salida"], datos["segundos"])
end

function incrustaciones(m::ModeloGrabado, textos::AbstractVector)
    datos = grabado(m, Dict("incrustaciones" => collect(String, textos))) do modelo
        incrustaciones(modelo, textos)
    end
    return [Float64.(v) for v in datos]
end


#============================================================================
4. HERRAMIENTAS
   El modelo no puede hacer nada por sí mismo, solo escribir texto: lo que hace
   es PEDIR que se use una herramienta (con su nombre y sus argumentos), y es el
   programa el que decide si la ejecuta. Para que el modelo sepa qué
   herramientas hay, se le envía la descripción de cada una (su ESQUEMA):
   nombre, para qué sirve y qué parámetros tiene, con su tipo. Aquí solo está
   esa descripción (la necesita `responder`); ejecutarlas y el bucle de un
   agente son cosa de la librería del códice que los use.
============================================================================#

"""
    Parametro(nombre, tipo, descripcion = ""; obligatorio = true, opciones = nothing)

Un parámetro de una herramienta. `tipo` es `:texto`, `:numero`, `:entero` o
`:booleano`; `opciones`, si se da, es la lista de valores permitidos.
"""
struct Parametro
    nombre::String
    tipo::Symbol
    descripcion::String
    obligatorio::Bool
    opciones::Union{Nothing, Vector{Any}}
end
Parametro(nombre, tipo::Symbol, descripcion = ""; obligatorio = true, opciones = nothing) =
    Parametro(string(nombre), tipo, string(descripcion), obligatorio, opciones === nothing ? nothing : collect(Any, opciones))

"""
    Herramienta(funcion, nombre, descripcion, parametros...; escritura = false)

Una herramienta: la `funcion` que la implementa (recibe los parámetros en orden, con
`nothing` en los opcionales que no se den), su nombre y su descripción (que leerá el
modelo) y sus parámetros. `escritura = true` marca las que CAMBIAN algo (borrar,
enviar, comprar...): antes de ejecutarlas se puede pedir confirmación.
Se escribe cómodamente con `do`:

    Herramienta("longitud", "Cuenta las letras de un texto", Parametro("texto", :texto)) do texto
        string(length(texto))
    end
"""
struct Herramienta
    funcion::Function
    nombre::String
    descripcion::String
    parametros::Vector{Parametro}
    escritura::Bool
end
Herramienta(funcion::Function, nombre, descripcion, parametros::Parametro...; escritura = false) =
    Herramienta(funcion, string(nombre), string(descripcion), collect(parametros), escritura)
Base.show(io::IO, h::Herramienta) =
    print(io, "Herramienta ", h.nombre, "(", join([p.nombre for p in h.parametros], ", "), ")",
          h.escritura ? " [escritura]" : "")

const TIPOS_JSON = Dict(:texto => "string", :numero => "number", :entero => "integer", :booleano => "boolean")

"""
    esquema(herramienta) -> Dict

La descripción de la herramienta en el formato que entienden las APIs de los modelos
(un esquema JSON de sus parámetros). Es lo único que el modelo sabe de ella.
"""
function esquema(h::Herramienta)
    propiedades = Dict{String, Any}()
    for p in h.parametros
        d = Dict{String, Any}("type" => TIPOS_JSON[p.tipo], "description" => p.descripcion)
        p.opciones === nothing || (d["enum"] = p.opciones)
        propiedades[p.nombre] = d
    end
    return Dict("type" => "function",
                "function" => Dict("name" => h.nombre, "description" => h.descripcion,
                                   "parameters" => Dict("type" => "object", "properties" => propiedades,
                                                        "required" => [p.nombre for p in h.parametros if p.obligatorio])))
end


#============================================================================
5. SALIDA ESTRUCTURADA
   Para que un programa pueda USAR lo que dice un modelo (y no solo
   mostrarlo), se le pide la respuesta en un formato fijo, normalmente un
   objeto JSON con unos campos. El modelo no siempre obedece, así que hay que
   VALIDAR la respuesta y, si no es válida, devolverle el error y pedirle que
   la corrija. Ojo: la validación comprueba la FORMA, no que el contenido sea
   VERDAD.
============================================================================#

# Lo que se le dice al modelo aquí (el formato que se le pide y, si su respuesta no vale, los errores) va en el
# idioma del CÓDICE, el de las instrucciones que le acompañan: `[libro] idioma` de libro.toml (CODICE_IDIOMA lo
# impone, para probar). Su traducción, `"llm.…" = """…"""` en herramientas/idiomas/modelos_<código>.toml, como las
# instrucciones de las herramientas del panel (herramientas/comun/instrucciones_modelo.jl, que aquí no se carga:
# LLM.jl lo usan también las páginas, y el paquete de prácticas no la lleva; sí lleva los modelos_<código>.toml, que
# copia empaquetar.jl). Sin traducción, en español.
const _TRADUCCIONES_LLM = Dict{String, Dict{String, Any}}()
function _idioma_llm(raiz = RAIZ_CURSO)
    codigo = get(ENV, "CODICE_IDIOMA", "")
    if isempty(codigo)
        codigo = try
            string(get(get(TOML.parsefile(joinpath(raiz, "libro.toml")), "libro", Dict()), "idioma", "es"))
        catch
            "es"
        end
    end
    return lowercase(first(split(codigo, r"[-_]")))
end
function _instrucciones_llm(nombre, texto)
    codigo = _idioma_llm()
    codigo == "es" && return String(texto)
    tabla = get!(_TRADUCCIONES_LLM, codigo) do
        f = joinpath(RAIZ_CURSO, "herramientas", "idiomas", "modelos_$codigo.toml")
        try isfile(f) ? TOML.parsefile(f) : Dict{String, Any}() catch; Dict{String, Any}() end
    end
    v = get(tabla, nombre, "")
    return v isa AbstractString && !isempty(strip(v)) ? String(v) : String(texto)
end

"""
    Campo(nombre, tipo = :texto; descripcion = "", opciones = nothing)

Un campo de la salida estructurada: `:texto`, `:numero`, `:entero`, `:booleano`, o una
lista de `opciones` permitidas.
"""
struct Campo
    nombre::String
    tipo::Symbol
    descripcion::String
    opciones::Union{Nothing, Vector{Any}}
end
Campo(nombre, tipo::Symbol = :texto; descripcion = "", opciones = nothing) =
    Campo(string(nombre), tipo, string(descripcion), opciones === nothing ? nothing : collect(Any, opciones))

"""
    buscar_json(texto) -> Dict o nothing

El primer objeto JSON (entre llaves equilibradas) que aparezca en el texto, aunque
vaya rodeado de explicaciones o de marcas de código; `nothing` si no hay ninguno válido.
"""
function buscar_json(texto::AbstractString)
    inicio = findfirst('{', texto)
    inicio === nothing && return nothing
    nivel, en_cadena, escapado = 0, false, false
    for i in inicio:lastindex(texto)
        isvalid(texto, i) || continue
        c = texto[i]
        if en_cadena
            escapado ? (escapado = false) : c == '\\' ? (escapado = true) : c == '"' && (en_cadena = false)
        elseif c == '"'
            en_cadena = true
        elseif c == '{'
            nivel += 1
        elseif c == '}'
            nivel -= 1
            if nivel == 0
                try
                    obj = JSON.parse(texto[inicio:i])
                    return obj isa AbstractDict ? Dict{String, Any}(obj) : nothing
                catch
                    return nothing
                end
            end
        end
    end
    return nothing
end

"""
    validar_json(objeto, campos) -> Vector{String}

Los errores del objeto respecto a los campos esperados (vacío si es válido).
"""
function validar_json(obj, campos::AbstractVector{Campo})
    obj === nothing && return [_instrucciones_llm("llm.sin_json", "la respuesta no contiene un objeto JSON válido")]
    errores = String[]
    anotar(texto, c, huecos...) = push!(errores, replace(texto, "{campo}" => c.nombre, huecos...))
    for c in campos
        if !haskey(obj, c.nombre)
            anotar(_instrucciones_llm("llm.falta_campo", "falta el campo \"{campo}\""), c)
            continue
        end
        v = obj[c.nombre]
        if c.opciones !== nothing
            v in c.opciones || anotar(_instrucciones_llm("llm.no_es_opcion", "\"{campo}\" debe ser uno de: {opciones} (es {valor})"), c,
                                      "{opciones}" => join(c.opciones, ", "), "{valor}" => repr(v))
        elseif c.tipo == :numero && !(v isa Number)
            anotar(_instrucciones_llm("llm.no_es_numero", "\"{campo}\" debe ser un número"), c)
        elseif c.tipo == :entero && !(v isa Integer)
            anotar(_instrucciones_llm("llm.no_es_entero", "\"{campo}\" debe ser un número entero"), c)
        elseif c.tipo == :booleano && !(v isa Bool)
            anotar(_instrucciones_llm("llm.no_es_booleano", "\"{campo}\" debe ser true o false"), c)
        elseif c.tipo == :texto && !(v isa AbstractString)
            anotar(_instrucciones_llm("llm.no_es_texto", "\"{campo}\" debe ser un texto"), c)
        end
    end
    return errores
end

"""
    describir_campo(c::Campo) -> String

Una línea que describe un campo de la salida estructurada en el prompt de `pedir_json`:
su nombre y su tipo, o sus opciones permitidas.
"""
describir_campo(c::Campo) = "- \"$(c.nombre)\": " *
    (c.opciones !== nothing ? replace(_instrucciones_llm("llm.uno_de", "uno de {opciones}"), "{opciones}" => join(JSON.json.(c.opciones), ", ")) :
                              TIPOS_JSON[c.tipo]) *
    (isempty(c.descripcion) ? "" : " (" * c.descripcion * ")")

"""
    pedir_json(modelo, instruccion, campos; reintentos = 2, temperatura = 0.0) ->
        (valor, intentos, errores)

Pide al modelo un objeto JSON con los `campos` dados, lo valida y, si no es válido,
le devuelve los errores y le pide que lo corrija (hasta `reintentos` veces más).
Devuelve el objeto (o `nothing` si no lo consigue), cuántos intentos han hecho falta y
los errores de cada intento fallido.
"""
function pedir_json(modelo::Modelo, instruccion, campos::AbstractVector{Campo}; reintentos::Int = 2, temperatura = 0.0)
    formato = _instrucciones_llm("llm.formato", "Responde SOLO con un objeto JSON, sin ningún otro texto, con estos campos:") * "\n" *
              join(describir_campo.(campos), "\n")
    mensajes = [sistema(formato), usuario(instruccion)]
    errores = Vector{String}[]
    for intento in 1:reintentos + 1
        r = responder(modelo, mensajes; temperatura, formato_json = true)
        obj = buscar_json(r.texto)
        problemas = validar_json(obj, campos)
        isempty(problemas) && return (valor = obj, intentos = intento, errores = errores)
        push!(errores, problemas)
        push!(mensajes, asistente(r.texto))
        push!(mensajes, usuario(replace(_instrucciones_llm("llm.reintento",
                                    "Tu respuesta no es válida: {problemas}. Repite la respuesta corregida, solo el objeto JSON."),
                                    "{problemas}" => join(problemas, "; "))))
    end
    return (valor = nothing, intentos = reintentos + 1, errores = errores)
end
