#=
asistente.jl — el motor con modelo de lenguaje del asistente del lector (PLAN_ASISTENTE.md, fase 2)

La página (md/asistente.js) busca en el índice del libro y manda aquí la pregunta con los FRAGMENTOS del libro que
mejor la responden (numerados). Este módulo pide a un modelo de lenguaje, con la configuración del propio alumno
(su llm.toml: LLAMUS), una respuesta breve que use solo esos fragmentos y cite cada afirmación con su número.

· LLM.jl (Julia/Servidor/llm) se carga la PRIMERA vez que se pregunta, no al arrancar el servidor.
· El modelo: la variable de entorno CODICE_ASISTENTE_MODELO, si no el de libro.toml ([modelos] asistente) y si no el del llm.toml.
· La política del libro (PLAN_ASISTENTE.md §5) va en las instrucciones: citar siempre, decir cuándo el libro no
  trata algo, y en los ejercicios y proyectos ayudar a plantearlos sin dar la solución completa.
· «¿Por qué falla?» (explicar_error): cuando un bloque ejecutable da un error, md/ejecutable.js manda el código, el
  error y la ayuda de las funciones de las librerías que usa, y el modelo explica el error y el arreglo mínimo.
· «Explícame esto» (explicar_seleccion): un trozo que el lector selecciona, con lo que lo rodea en la página, su forma
  original (fórmulas en LaTeX, el código entero), el orden de lectura y fragmentos del libro; puede añadir lo que no
  está en el libro, marcado «Fuera del libro:», y seguir con «más sencillo», «con un ejemplo» o los requisitos.
=#
module Asistente

import JSON
using ..Idioma: t          # (lo que se manda al modelo, en el idioma del códice, como lo que copia la página para un chat)
import ..Idioma

include("configuracion.jl")                # libro.toml: cómo se presenta el libro y qué modelo usa el asistente
const CONFIGURACION = configuracion_libro(normpath(joinpath(@__DIR__, "..", "..", "..")))
const PRESENTACION = let desc = strip(string(dato(CONFIGURACION, "asistente", "descripcion")))
    t("Eres el asistente del libro «{titulo}»{descripcion}."; titulo = dato(CONFIGURACION, "libro", "titulo"),
      descripcion = isempty(desc) ? "" : ", " * desc)
end

const LLM_JL = normpath(joinpath(@__DIR__, "..", "llm", "LLM.jl"))   # (el cliente de modelos del sistema)
const CARGADO = Ref(false)
const CERROJO = ReentrantLock()

const MAX_PREGUNTA = 600          # caracteres
const MAX_FRAGMENTOS = 10
const MAX_FRAGMENTO = 1500        # caracteres por fragmento

# Las instrucciones: md/asistente_instrucciones.js (las mismas que copia la página para un chat; JSON estricto tras el «=»),
# o, en un códice en otro idioma, las de md/idiomas/asistente_<código>.js, si las hay (las mismas claves)
const FICHERO_INSTRUCCIONES = normpath(joinpath(@__DIR__, "..", "..", "..", "md", "asistente_instrucciones.js"))
fichero_instrucciones(codigo) = normpath(joinpath(@__DIR__, "..", "..", "..", "md", "idiomas", "asistente_$codigo.js"))
function leer_instrucciones()
    f = fichero_instrucciones(Idioma.idioma())
    usar = Idioma.idioma() != "es" && isfile(f) ? f : FICHERO_INSTRUCCIONES
    s = read(usar, String)
    ini = findnext('{', s, last(something(findfirst("window.LIBRO_INSTRUCCIONES =", s), findfirst("] = {", s))) - 1)
    d = JSON.parse(s[ini:findlast('}', s)])
    lectores = strip(string(dato(CONFIGURACION, "asistente", "lectores")))
    texto(v) = strip(replace(join(v, "\n"), " {lectores}" => isempty(lectores) ? "" : " " * lectores,
                                            "{presentacion}" => PRESENTACION))
    # (si el fichero de un idioma aún no las tiene: las de los ejercicios, las de un error; las de las notas, las de una pregunta)
    return (pregunta = texto(d["pregunta"]), seleccion = texto(d["seleccion"]), error = texto(d["error"]),
            ejercicio = texto(get(d, "ejercicio", d["error"])), notas = texto(get(d, "notas", d["pregunta"])),
            seguimientos = Dict(String(k) => texto(v) for (k, v) in d["seguimientos"]))
end
const TEXTOS = leer_instrucciones()
const INSTRUCCIONES = TEXTOS.pregunta

function cargar!()
    CARGADO[] && return
    lock(CERROJO) do
        CARGADO[] || (Base.include(@__MODULE__, LLM_JL); CARGADO[] = true)
    end
end
llamar(f::Symbol, args...; kw...) = Base.invokelatest(getfield(@__MODULE__, f), args...; kw...)

"""¿Hay un modelo configurado? (sin cargar LLM.jl): una dirección del servicio en el entorno o en el llm.toml que se usa
(no basta con que exista el fichero: uno sin dirección haría que el asistente ofreciera redactar y fallara)."""
function disponible(raiz, guardada)
    for v in ("CODICE_LLM_URL", "LLAMUS_URL", "CODICE_LLM_CLAVE", "LLAMUS_API_KEY")
        isempty(get(ENV, v, "")) || return true
    end
    _, c = guardada(raiz)                # (ModeloLector.guardada: el perfil del fichero que se usa)
    return !isempty(strip(string(get(c, "url", ""))))
end

"""
    destino(raiz, guardada) -> String

ADÓNDE van las peticiones al modelo del lector: el nombre del servidor de su dirección (`api.openai.com`,
`localhost`…), o "" si no hay. Para el aviso de privacidad de «Pregunta al libro» (md/asistente.js); nunca la clave.
"""
function destino(raiz, guardada)
    url = ""
    for v in ("CODICE_LLM_URL", "LLAMUS_URL")
        isempty(get(ENV, v, "")) || (url = ENV[v]; break)
    end
    if isempty(url)
        _, c = guardada(raiz)
        url = strip(string(get(c, "url", "")))
    end
    m = match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://(?:[^@/]*@)?([^/:?#]+)", url)
    return m === nothing ? "" : String(m.captures[1])
end

recortar(s, n) = (s = strip(string(s)); length(s) <= n ? s : first(s, n) * "…")

"""
    preguntar(pregunta, pagina, fragmentos) -> Dict

`fragmentos`: vector de diccionarios {ti, ru, tx} (título, ruta capítulo › sección, texto), en el orden en que la
página los numera. Devuelve {respuesta, modelo, segundos, tokens_entrada, tokens_salida}.
"""
function preguntar(pregunta, pagina, fragmentos)
    pregunta = recortar(pregunta, MAX_PREGUNTA)
    isempty(pregunta) && error("falta la pregunta")
    isempty(fragmentos) && error("faltan los fragmentos del libro")
    cargar!()
    texto = IOBuffer()
    for (k, f) in enumerate(first(fragmentos, MAX_FRAGMENTOS))
        println(texto, "[", k, "] ", recortar(get(f, "ti", ""), 200), " — ", recortar(get(f, "ru", ""), 200))
        println(texto, recortar(get(f, "tx", ""), MAX_FRAGMENTO), "\n")
    end
    usuario = (isempty(pagina) ? "" : t("El lector está en la página: {pagina}"; pagina) * "\n\n") *
              t("Fragmentos del libro:") * "\n\n" * String(take!(texto)) * t("Pregunta del lector: {pregunta}"; pregunta)
    return pedir(INSTRUCCIONES, usuario)
end

# Una petición al modelo (el de CODICE_ASISTENTE_MODELO o el del llm.toml) con unas instrucciones y un mensaje
function pedir(instrucciones, usuario)
    nombre = get(ENV, "CODICE_ASISTENTE_MODELO", dato(CONFIGURACION, "modelos", "asistente"))   # (variable, libro.toml o llm.toml)
    modelo = isempty(nombre) ? llamar(:ModeloAPI) : llamar(:ModeloAPI; modelo = nombre)
    mensajes = [Dict("role" => "system", "content" => instrucciones), Dict("role" => "user", "content" => usuario)]
    r = llamar(:responder, modelo, mensajes; temperatura = 0.2)
    return Dict("respuesta" => strip(r.texto), "modelo" => modelo.modelo, "segundos" => round(r.segundos, digits = 1),
                "tokens_entrada" => r.tokens_entrada, "tokens_salida" => r.tokens_salida)
end

# ------------------------------------------------------------------ «¿Por qué falla?» (los bloques ejecutables)
const MAX_CODIGO = 4000
const MAX_ERROR = 2500

const INSTRUCCIONES_ERROR = TEXTOS.error

"""
    explicar_error(codigo, error, pagina, fragmentos) -> Dict

Explica el error de un bloque ejecutable. `fragmentos`: la ayuda de las funciones de las librerías que aparecen en el
código, como en `preguntar` ({ti, ru, tx}). Devuelve lo mismo que `preguntar`.
"""
function explicar_error(codigo, error, pagina, fragmentos)
    codigo = recortar(codigo, MAX_CODIGO)
    error = recortar(error, MAX_ERROR)
    (isempty(codigo) || isempty(error)) && Base.error("faltan el código o el error")
    cargar!()
    texto = IOBuffer()
    for (k, f) in enumerate(first(fragmentos, MAX_FRAGMENTOS))
        println(texto, "[", k, "] ", recortar(get(f, "ti", ""), 200), " — ", recortar(get(f, "ru", ""), 200))
        println(texto, recortar(get(f, "tx", ""), MAX_FRAGMENTO), "
")
    end
    ayuda = String(take!(texto))
    usuario = (isempty(pagina) ? "" : t("Página del libro: {pagina}"; pagina) * "\n\n") *
              t("Código del bloque:") * "\n```julia\n$codigo\n```\n\n" * t("Error de Julia:") * "\n```\n$error\n```\n\n" *
              (isempty(ayuda) ? t("(No hay ayuda de funciones de las librerías del libro para este código.)") :
                                t("Ayuda de las funciones de las librerías que aparecen en el código:") * "\n\n" * ayuda)
    return pedir(INSTRUCCIONES_ERROR, usuario)
end

# ------------------------------------------------------------------ «¿Por qué no pasa?» (los ejercicios)
const MAX_MENSAJE_EJERCICIO = 9000

"""
    pista_ejercicio(mensaje) -> Dict

Una pista para un ejercicio que no pasa sus pruebas (md/ejercicios.js). El `mensaje` lo prepara la página (el
enunciado, el código, las pruebas que no pasa y la ayuda de las librerías): el MISMO que copia para un chat con
«Copiar para un chat». Devuelve lo mismo que `preguntar`.
"""
function pista_ejercicio(mensaje)
    mensaje = recortar(mensaje, MAX_MENSAJE_EJERCICIO)
    isempty(mensaje) && error("falta el ejercicio")
    cargar!()
    return pedir(TEXTOS.ejercicio, mensaje)
end

# ------------------------------------------------------------------ las notas del lector («Mis notas», md/notas.js)
const MAX_MENSAJE_NOTAS = 24000

"""
    responder_notas(mensaje) -> Dict

Una pregunta del lector sobre SUS NOTAS. El `mensaje` lo prepara la página (`nucleo.prepararNotas`, md/asistente.js: las
notas, los fragmentos del libro relacionados y lo que pide), el MISMO que copia para un chat. Devuelve lo mismo que
`preguntar`.
"""
function responder_notas(mensaje)
    mensaje = strip(mensaje)
    isempty(mensaje) && error("faltan las notas")
    length(mensaje) > MAX_MENSAJE_NOTAS && error("demasiado texto")     # (la página ya lo recorta: la petición va al final)
    cargar!()
    return pedir(TEXTOS.notas, mensaje)
end

# ------------------------------------------------------------------ «Explícame esto» (un trozo seleccionado)
const MAX_SELECCION = 1500
const MAX_ENTORNO = 3000
const MAX_SALIDA = 1500
const MAX_ANTERIOR = 2500

const INSTRUCCIONES_SELECCION = TEXTOS.seleccion

const SEGUIMIENTOS = TEXTOS.seguimientos

texto_de(d, k, n) = (v = get(d, k, ""); v isa AbstractString ? recortar(v, n) : "")
lista_de(d, k) = (v = get(d, k, nothing); v isa AbstractVector ? [recortar(string(x), 100) for x in first(v, 60)] : String[])

"""
    explicar_seleccion(datos) -> Dict

Explica un trozo seleccionado del libro («Explícame esto», md/asistente.js). `datos`: el JSON de la página:
`seleccion` (el trozo, con las fórmulas en LaTeX), `ruta`, `entorno` (el texto que lo rodea), `bloque` {tipo, titulo}
(el bloque !!! en que está), `codigo` {codigo, salida}, `orden` {capitulo, anteriores, posteriores}, `pregunta` (la duda
del lector, si la hay), `seguimiento` (sencillo, ejemplo, requisitos) con `anterior` (la explicación que se sigue), y
`fragmentos` como en `preguntar` (con `posterior` si son de un capítulo posterior). Devuelve lo mismo que `preguntar`.
"""
function explicar_seleccion(datos)
    seleccion = texto_de(datos, "seleccion", MAX_SELECCION)
    isempty(seleccion) && error("falta el trozo seleccionado")
    seguimiento = texto_de(datos, "seguimiento", 20)
    isempty(seguimiento) || haskey(SEGUIMIENTOS, seguimiento) || error("no sé seguir así: $seguimiento")
    cargar!()
    u = IOBuffer()
    pagina = texto_de(datos, "pagina", 300)
    isempty(pagina) || println(u, t("Página del libro: {pagina}"; pagina))
    ruta = texto_de(datos, "ruta", 400)
    isempty(ruta) || println(u, t("Dónde está el trozo: {ruta}"; ruta))
    b = get(datos, "bloque", nothing)
    if b isa AbstractDict && !isempty(texto_de(b, "tipo", 40))
        tipo, titulo = texto_de(b, "tipo", 40), texto_de(b, "titulo", 300)
        println(u, isempty(titulo) ? t("Está dentro de un recuadro del libro de tipo «{tipo}»"; tipo) :
                                     t("Está dentro de un recuadro del libro de tipo «{tipo}»: {titulo}"; tipo, titulo))
    end
    o = get(datos, "orden", nothing)
    if o isa AbstractDict && !isempty(texto_de(o, "capitulo", 200))
        # el CURSO que sigue el lector (si lo sigue): con él, el orden es el de su itinerario
        cu = get(o, "curso", nothing)
        en_curso = false
        if cu isa AbstractDict && !isempty(texto_de(cu, "titulo", 200))
            en_curso = !isempty(texto_de(cu, "esta", 5))
            de = join(filter(!isempty, [texto_de(cu, "titulacion", 200), texto_de(cu, "institucion", 200)]), ", ")
            println(u, "\n", t("El lector sigue el curso «{curso}»{de}."; curso = texto_de(cu, "titulo", 200),
                               de = isempty(de) ? "" : " ($de)"), " ",
                    en_curso ? t("El orden de lectura es el de su curso.") : t("Este capítulo no está en su curso."))
        end
        ant, pos, fuera = lista_de(o, "anteriores"), lista_de(o, "posteriores"), lista_de(o, "fuera")
        println(u, "\n", t("Orden de lectura: el lector está en el capítulo «{capitulo}»."; capitulo = texto_de(o, "capitulo", 200)), " ",
                !isempty(ant) ? t("Ya ha leído (van antes): {lista}."; lista = join(ant, "; ")) :
                en_curso ? t("Es el primero de su curso.") : t("Es el primero del libro."),
                isempty(pos) ? "" : " " * t("Aún no ha leído (van después): {lista}."; lista = join(pos, "; ")),
                isempty(fuera) ? "" : " " * t("Su curso no lleva: {lista}."; lista = join(fuera, "; ")))
    end
    entorno = texto_de(datos, "entorno", MAX_ENTORNO)
    isempty(entorno) || print(u, "\n", t("Texto que rodea al trozo:"), "\n\"\"\"\n", entorno, "\n\"\"\"\n")
    print(u, "\n", t("Trozo seleccionado:"), "\n\"\"\"\n", seleccion, "\n\"\"\"\n")
    c = get(datos, "codigo", nothing)
    if c isa AbstractDict && !isempty(texto_de(c, "codigo", MAX_CODIGO))
        print(u, "\n", t("El trozo está en este bloque de código:"), "\n```julia\n", texto_de(c, "codigo", MAX_CODIGO), "\n```\n")
        salida = texto_de(c, "salida", MAX_SALIDA)
        isempty(salida) || print(u, t("Su salida:"), "\n```\n", salida, "\n```\n")
    end
    frag = [f for f in get(datos, "fragmentos", []) if f isa AbstractDict]
    if !isempty(frag)
        println(u, "\n", t("Fragmentos del libro relacionados:"), "\n")
        for (k, f) in enumerate(first(frag, MAX_FRAGMENTOS))
            println(u, "[", k, "] ", texto_de(f, "ti", 200), " — ", texto_de(f, "ru", 200),
                    isempty(texto_de(f, "posterior", 5)) ? "" : " " * t("(de un capítulo posterior)"),
                    isempty(texto_de(f, "fuera", 5)) ? "" : " " * t("(de un capítulo que no está en su curso)"))
            println(u, texto_de(f, "tx", MAX_FRAGMENTO), "\n")
        end
    end
    anterior = texto_de(datos, "anterior", MAX_ANTERIOR)
    isempty(anterior) || print(u, "\n", t("Tu explicación anterior:"), "\n\"\"\"\n", anterior, "\n\"\"\"\n")
    pregunta = texto_de(datos, "pregunta", MAX_PREGUNTA)
    isempty(pregunta) || println(u, "\n", t("Lo que preguntó el lector sobre este trozo: {pregunta}"; pregunta))
    println(u, "\n", isempty(seguimiento) ? (isempty(pregunta) ? t("Explícale este trozo.") : t("Respóndele.")) :
                                            SEGUIMIENTOS[seguimiento])
    return pedir(INSTRUCCIONES_SELECCION, String(take!(u)))
end

end # module Asistente
