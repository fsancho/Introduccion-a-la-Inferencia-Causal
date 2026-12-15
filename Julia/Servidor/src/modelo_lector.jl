#=
modelo_lector.jl — configurar el modelo de lenguaje del LECTOR desde una página (módulo ModeloLector)

El asistente del lector («✍ Redactar una respuesta», «¿Por qué falla?») y los bloques que usan un modelo en directo
piden al modelo de cada persona, con su llm.toml (Julia/Servidor/llm/LLM.jl). Escribir ese fichero a mano (copiar
llm.toml.ejemplo, editar un TOML, saber dónde ponerlo) es donde se queda casi todo el que no es informático: la página
«Configurar el modelo de lenguaje» (Julia/Servidor/paginas/modelo.html, en /configurar-modelo) lo hace por él con
estas funciones: elegir el servicio, ver sus modelos, probarlo y guardarlo.

SEGURIDAD (hay una clave):
  · Solo se atienden desde las páginas del PROPIO servidor (http://127.0.0.1:<puerto>), nunca desde una web, ni siquiera
    la del códice (ServidorLibro.atender lo comprueba antes de llamar aquí): otra página de la misma web no puede
    cambiar a qué servicio se mandan las preguntas.
  · La clave nunca vuelve al navegador: solo se dice si hay una guardada.
  · Si cambia la dirección del servicio, la clave guardada NO se reutiliza (hay que escribirla otra vez): una dirección
    cambiada no puede llevarse la clave de otro servicio.

DÓNDE SE GUARDA: en el fichero que ya se esté usando (el mismo orden que LLM.jl: CODICE_LLM_CONFIG, mis_practicas/,
la raíz del códice, ~/.codice/); si no hay ninguno, en ~/.codice/llm.toml, en la carpeta personal: sirve para todos los
códices de esa persona y no se pierde al instalar un paquete de prácticas nuevo. Antes de reescribirlo se deja una
copia, ~/.codice/llm.toml.anterior, fuera de cualquier repositorio (al reescribirlo se pierden sus comentarios; los demás perfiles se conservan).
=#
module ModeloLector

using HTTP, JSON, TOML
using ..Idioma: t, tn          # (los textos que ve el lector, en el idioma del códice)

# Los servicios que se ofrecen (todos con la API compatible con OpenAI). Sin nombres de modelos: caducan cada pocos
# meses; la página pregunta al servicio cuáles tiene («Ver los modelos disponibles»). Una función, no una constante:
# sus nombres y notas, en el idioma del códice cuando se piden (los nombres propios de los servicios no se traducen).
servicios() = [
    Dict("id" => "ollama_local", "nombre" => t("Ollama, en este ordenador"), "url" => "http://127.0.0.1:11434/v1", "clave" => false,
         "nota" => t("Gratis y sin clave; las preguntas no salen de tu ordenador. Instálalo desde ollama.com y descarga un modelo (con «ollama pull»). Necesita un ordenador con bastante memoria."),
         "enlace" => "https://ollama.com/download"),
    Dict("id" => "institucional", "nombre" => t("El servidor de tu universidad o tu empresa"), "url" => "", "clave" => true,
         "nota" => t("Si tu institución ofrece modelos (con Open WebUI, Ollama, vLLM…) con la API compatible con OpenAI: pide allí la dirección y tu clave."),
         "enlace" => ""),
    Dict("id" => "openai", "nombre" => "OpenAI", "url" => "https://api.openai.com/v1", "clave" => true,
         "nota" => t("De pago por uso."), "enlace" => "https://platform.openai.com/api-keys"),
    Dict("id" => "anthropic", "nombre" => "Anthropic (Claude)", "url" => "https://api.anthropic.com/v1", "clave" => true,
         "nota" => t("De pago por uso (por su capa compatible con OpenAI)."), "enlace" => "https://console.anthropic.com/settings/keys"),
    Dict("id" => "gemini", "nombre" => "Google (Gemini)", "url" => "https://generativelanguage.googleapis.com/v1beta/openai", "clave" => true,
         "nota" => t("Con un nivel gratuito limitado."), "enlace" => "https://aistudio.google.com/apikey"),
    Dict("id" => "mistral", "nombre" => "Mistral", "url" => "https://api.mistral.ai/v1", "clave" => true,
         "nota" => t("Empresa europea; con un nivel gratuito limitado."), "enlace" => "https://console.mistral.ai/api-keys"),
    Dict("id" => "groq", "nombre" => "Groq", "url" => "https://api.groq.com/openai/v1", "clave" => true,
         "nota" => t("Modelos abiertos, muy rápidos; con un nivel gratuito limitado."), "enlace" => "https://console.groq.com/keys"),
    Dict("id" => "openrouter", "nombre" => "OpenRouter", "url" => "https://openrouter.ai/api/v1", "clave" => true,
         "nota" => t("Muchos modelos de distintas empresas con una sola clave; algunos, gratuitos."), "enlace" => "https://openrouter.ai/keys"),
    Dict("id" => "otro", "nombre" => t("Otro servicio compatible con OpenAI"), "url" => "", "clave" => true,
         "nota" => t("Escribe su dirección base (la que acaba antes de /chat/completions)."), "enlace" => ""),
]
const IDS = Set(s["id"] for s in servicios())
const VARIABLES = ["CODICE_LLM_PERFIL", "CODICE_LLM_URL", "CODICE_LLM_CLAVE", "CODICE_LLM_MODELO",
                   "LLAMUS_URL", "LLAMUS_API_KEY", "LLAMUS_MODEL", "LLAMUS_CHAT_MODEL"]

"Los ficheros de configuración posibles, en el orden en que los busca LLM.jl."
function ficheros(raiz)
    c = String[]
    haskey(ENV, "CODICE_LLM_CONFIG") && push!(c, ENV["CODICE_LLM_CONFIG"])
    append!(c, [joinpath(raiz, "mis_practicas", "llm.toml"), joinpath(raiz, "llm.toml"),
                joinpath(homedir(), ".codice", "llm.toml"), joinpath(homedir(), ".iajulia", "llm.toml")])
    return c
end
"El fichero que se usa ahora (el primero que existe), o nothing."
activo(raiz) = (fs = ficheros(raiz); i = findfirst(isfile, fs); i === nothing ? nothing : fs[i])

"Dónde se guarda: el fichero en uso (salvo el antiguo, ~/.iajulia) o, si no hay, ~/.codice/llm.toml."
function destino(raiz)
    f = activo(raiz)
    (f === nothing || f == joinpath(homedir(), ".iajulia", "llm.toml")) && return joinpath(homedir(), ".codice", "llm.toml")
    return f
end

base(url) = replace(rstrip(strip(string(url)), '/'), r"/chat/completions$" => "")

"La configuración guardada: (perfil, Dict con url, clave, modelo…) o (nothing, Dict()) si no hay o no se puede leer."
function guardada(raiz)
    f = activo(raiz)
    f === nothing && return (nothing, Dict{String, Any}())
    datos = try TOML.parsefile(f) catch; return (nothing, Dict{String, Any}()) end
    nombre = get(ENV, "CODICE_LLM_PERFIL", get(datos, "perfil", nothing))
    nombre !== nothing && haskey(datos, nombre) && datos[nombre] isa AbstractDict && return (string(nombre), Dict{String, Any}(datos[nombre]))
    return (nothing, Dict{String, Any}(k => v for (k, v) in datos if !(v isa AbstractDict)))
end

"""Lo que enseña la página (nunca la clave: solo si hay una)."""
function estado(raiz, titulo, modelo_libro, web)
    perfil, c = guardada(raiz)
    f = activo(raiz)
    return Dict("libro" => titulo, "web" => web, "fichero" => something(f, ""), "guardar_en" => destino(raiz),
                "perfil" => something(perfil, ""), "url" => base(get(c, "url", "")), "modelo" => string(get(c, "modelo", "")),
                "tiene_clave" => !isempty(string(get(c, "clave", ""))),
                "entorno" => [v for v in VARIABLES if !isempty(get(ENV, v, ""))],
                "modelo_libro" => modelo_libro, "servicios" => servicios())
end

"La clave que se usa: la escrita; si no se escribe, la guardada SOLO si la dirección es la misma."
function clave_para(raiz, url, clave)
    isempty(strip(string(clave))) || return strip(string(clave))
    _, c = guardada(raiz)
    return base(get(c, "url", "")) == base(url) ? string(get(c, "clave", "")) : ""
end

function comprobar_url(url)
    occursin(r"^https?://[^\s/]+", url) || error(t("La dirección tiene que empezar por http:// o https:// (por ejemplo, https://api.openai.com/v1)."))
    return url
end

"Un error del servicio explicado para el lector."
function explicar(estado_http, cuerpo)
    detalle = try
        j = JSON.parse(cuerpo); e = get(j, "error", j)
        string(e isa AbstractDict ? get(e, "message", e) : e)
    catch
        first(strip(cuerpo), 300)
    end
    estado_http in (401, 403) && return t("El servicio no acepta la clave (¿está bien copiada, sin espacios? ¿tiene saldo o permiso?). Dice: {detalle}"; detalle)
    estado_http == 404 && return t("El servicio no encuentra lo que se le pide: o la dirección no es la base de su API, o no tiene ese modelo. Dice: {detalle}"; detalle)
    estado_http == 429 && return t("El servicio dice que se ha superado el límite de uso (o que no queda saldo). Dice: {detalle}"; detalle)
    return t("El servicio ha respondido con un error ({estado}): {detalle}"; estado = estado_http, detalle)
end
function sin_conexion(url, e)
    local_ = occursin(r"//(127\.0\.0\.1|localhost):11434", url)
    return local_ ? t("No responde Ollama en este ordenador: ¿está instalado y en marcha? (en Windows y Mac, abre la aplicación Ollama)") :
                    t("No se puede contactar con {url}: ¿está bien escrita la dirección? ¿hay conexión a internet? ({error}"; url,
                      error = sprint(showerror, e; context = :limit => true) |> s -> first(s, 200))
end

function cabeceras(clave)
    h = ["Content-Type" => "application/json"]
    isempty(clave) || push!(h, "Authorization" => "Bearer " * clave)
    return h
end

"""Los modelos que ofrece el servicio (GET <url>/models): {modelos} o {error} (no todos los servicios la dan)."""
function modelos(raiz, d)
    url = comprobar_url(base(get(d, "url", "")))
    clave = clave_para(raiz, url, get(d, "clave", ""))
    r = try
        HTTP.get(url * "/models", cabeceras(clave); readtimeout = 20, connect_timeout = 10, retry = false, status_exception = false)
    catch e
        return Dict("error" => sin_conexion(url, e))
    end
    texto = String(r.body)
    200 <= r.status < 300 || return Dict("error" => explicar(r.status, texto) * " " * t("(si este servicio no da la lista, escribe el nombre del modelo a mano)"))
    ids = try
        sort!(unique([string(m["id"]) for m in get(JSON.parse(texto), "data", Any[]) if m isa AbstractDict && haskey(m, "id")]))
    catch
        String[]
    end
    isempty(ids) && return Dict("error" => t("El servicio no ha dado su lista de modelos: escribe el nombre a mano."))
    return Dict("modelos" => ids)
end

"""Una pregunta de prueba al modelo: {ok, respuesta, segundos} o {error}."""
function probar(raiz, d)
    url = comprobar_url(base(get(d, "url", "")))
    modelo = strip(string(get(d, "modelo", "")))
    isempty(modelo) && error(t("Falta el nombre del modelo."))
    clave = clave_para(raiz, url, get(d, "clave", ""))
    cuerpo = Dict("model" => modelo, "temperature" => 0,
                  "messages" => [Dict("role" => "user", "content" => "Responde solo con esta frase: «Hola, estoy listo para ayudarte con el libro.»")])
    t0 = time()
    r = try
        HTTP.post(url * "/chat/completions", cabeceras(clave), JSON.json(cuerpo); readtimeout = 180, connect_timeout = 10,
                  retry = false, status_exception = false)
    catch e
        return Dict("error" => sin_conexion(url, e))
    end
    texto = String(r.body)
    200 <= r.status < 300 || return Dict("error" => explicar(r.status, texto))
    respuesta = try
        string(something(JSON.parse(texto)["choices"][1]["message"]["content"], ""))
    catch
        return Dict("error" => t("El servicio ha respondido, pero no como la API compatible con OpenAI: ¿es la dirección base de su API? ({respuesta})";
                                   respuesta = first(texto, 200)))
    end
    respuesta = strip(replace(respuesta, r"(?s)^\s*<think>.*?</think>" => ""))
    return Dict("ok" => true, "respuesta" => first(respuesta, 400), "segundos" => round(time() - t0; digits = 1),
                "sin_clave" => isempty(clave))
end

"""Guarda la configuración (perfil = el servicio elegido) en `destino(raiz)`: {ok, fichero}."""
function guardar(raiz, d)
    url = comprobar_url(base(get(d, "url", "")))
    modelo = strip(string(get(d, "modelo", "")))
    isempty(modelo) && error(t("Falta el nombre del modelo."))
    servicio = string(get(d, "servicio", "otro"))
    nombre = servicio in IDS ? servicio : "otro"
    clave = clave_para(raiz, url, get(d, "clave", ""))
    f = destino(raiz)
    datos = isfile(f) ? (try TOML.parsefile(f) catch; error(t("No se puede leer {fichero} (¿está mal escrito?): arréglalo o bórralo y vuelve a guardar."; fichero = f)) end) :
                        Dict{String, Any}()
    anterior = get(datos, nombre, Dict())
    mismo = anterior isa AbstractDict && base(get(anterior, "url", "")) == url
    datos[nombre] = Dict{String, Any}("url" => url, "clave" => clave, "modelo" => modelo,
                                      "modelo_embeddings" => mismo ? string(get(anterior, "modelo_embeddings", "")) : "",
                                      "tiempo_limite" => mismo ? get(anterior, "tiempo_limite", 180) : 180)
    datos["perfil"] = nombre
    mkpath(dirname(f))
    # (por si acaso: lo que había, tal cual) FUERA de cualquier repositorio: junto al llm.toml de un códice, un
    # `git add -A` o «Guardar» se llevaría la clave (.gitignore solo ignora llm.toml)
    copia = joinpath(homedir(), ".codice", "llm.toml.anterior")
    isfile(f) && (mkpath(dirname(copia)); cp(f, copia; force = true); Sys.iswindows() || chmod(copia, 0o600))
    texto = sprint() do io
        println(io, "# El modelo de lenguaje para los códices (lo escribe la página «Configurar el modelo de lenguaje» de")
        println(io, "# cualquier códice; también se puede editar a mano: la plantilla, llm.toml.ejemplo). Tu clave es PERSONAL:")
        println(io, "# no compartas este fichero ni lo subas a ningún repositorio.\n")
        TOML.print(io, datos; sorted = false)
    end
    write(f, texto)
    Sys.iswindows() || chmod(f, 0o600)                         # (solo lo lee su dueño)
    return Dict("ok" => true, "fichero" => f)
end

end # module ModeloLector
