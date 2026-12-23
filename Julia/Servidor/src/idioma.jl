# idioma.jl — los textos que el SERVIDOR DEL CÓDICE da al lector, en el idioma del códice (diseno/PLAN_IDIOMAS.md, en
# el repositorio del sistema; fase 1, paso 1.6). Lo mismo que md/idioma.js en las páginas, con los MISMOS catálogos
# (md/idiomas/<código>.js) y las mismas reglas:
#
#     t("Tiempo agotado")                                   → «Time out», con el catálogo inglés
#     t("Ha superado {s} s"; s = 60)                        → los huecos {nombre}, con sus datos
#     tn(n, "{n} bloque", "{n} bloques")                    → singular o plural (la clave es el plural)
#
# El primer texto es SIEMPRE un literal (sin $(…)): así la comprobación de traducciones (herramientas/idiomas/
# traducciones.jl) los encuentra todos leyendo el código.
#
# Sin dependencias (ni JSON ni TOML de fuera de Base): lo cargan el servidor, su proceso de trabajo (Ejecutor) y
# guardar_resultados.jl, que corre en el entorno del códice. Cada uno llama a `cargar!(raiz)` al arrancar: lee el idioma
# de libro.toml ([libro] idioma) y su catálogo. En español (el idioma de origen) no hay catálogo: el texto es la clave.
module Idioma

export t, tn, ta, tna, ta_luego, ta_dato

const ORIGEN = "es"
const CODIGO = Ref(ORIGEN)
const CATALOGO = Dict{String, Any}()

# ── Un lector mínimo del catálogo: un objeto JSON de cadenas (o de objetos {"one": …, "other": …}) ──
function _espacios(s, i)
    while i <= ncodeunits(s) && s[i] in (' ', '\t', '\n', '\r'); i = nextind(s, i); end
    return i
end
function _cadena(s, i)                    # s[i] es la comilla; devuelve (texto, siguiente)
    io = IOBuffer()
    i = nextind(s, i)
    while true
        c = s[i]
        if c == '"'
            return String(take!(io)), nextind(s, i)
        elseif c == '\\'
            i = nextind(s, i)
            e = s[i]
            if e == 'u'
                cp = parse(UInt32, s[nextind(s, i):nextind(s, i, 4)]; base = 16)
                i = nextind(s, i, 4)
                # (un par sustituto UTF-16: 😀)
                if 0xd800 <= cp <= 0xdbff && s[nextind(s, i)] == '\\' && s[nextind(s, i, 2)] == 'u'
                    bajo = parse(UInt32, s[nextind(s, i, 3):nextind(s, i, 6)]; base = 16)
                    cp = 0x10000 + ((cp - 0xd800) << 10) + (bajo - 0xdc00)
                    i = nextind(s, i, 6)
                end
                write(io, Char(cp))
            else
                write(io, get(Dict('n' => '\n', 't' => '\t', 'r' => '\r', 'b' => '\b', 'f' => '\f'), e, e))
            end
        else
            write(io, c)
        end
        i = nextind(s, i)
    end
end
function _objeto(s, i)                    # s[i] es «{»
    d = Dict{String, Any}()
    i = _espacios(s, nextind(s, i))
    s[i] == '}' && return d, nextind(s, i)
    while true
        k, i = _cadena(s, _espacios(s, i))
        i = _espacios(s, i)
        s[i] == ':' || error("catálogo: falta «:» tras $(repr(k))")
        i = _espacios(s, nextind(s, i))
        v, i = s[i] == '{' ? _objeto(s, i) : _cadena(s, i)
        d[k] = v
        i = _espacios(s, i)
        s[i] == '}' && return d, nextind(s, i)
        s[i] == ',' || error("catálogo: falta «,» tras $(repr(k))")
        i = nextind(s, i)
    end
end

"""
    leer_catalogo(ruta) -> Dict

Un catálogo md/idiomas/<código>.js: el objeto JSON de su asignación `(window.CODICE_TRADUCCIONES ||= {})[…] = {…};`.
"""
function leer_catalogo(ruta)
    s = read(ruta, String)
    k = findfirst("] = {", s)
    k === nothing && error("$ruta: no encuentro «] = {»")
    return first(_objeto(s, last(k)))
end

"""
El idioma de un códice: `[libro] idioma` de su libro.toml (sin él, español). Sin TOML: basta con buscar la clave. La
variable de entorno CODICE_IDIOMA lo impone (para probar el servidor en otro idioma).
"""
function idioma_del_libro(raiz)
    forzado = get(ENV, "CODICE_IDIOMA", "")
    isempty(forzado) || return lowercase(first(split(forzado, r"[-_]")))
    f = joinpath(raiz, "libro.toml")
    isfile(f) || return ORIGEN
    seccion = ""
    for l in eachline(f)
        m = match(r"^\s*\[([^\]]+)\]", l)
        m !== nothing && (seccion = strip(m[1]); continue)
        seccion == "libro" || continue
        m = match(r"^\s*idioma\s*=\s*\"([A-Za-z_-]+)\"", l)
        m !== nothing && return lowercase(first(split(m[1], r"[-_]")))
    end
    return ORIGEN
end

"""
    cargar!(raiz; codigo = idioma_del_libro(raiz)) -> String

Pone el idioma y su catálogo (si no hay catálogo, los textos salen en español). Devuelve el código del idioma.
"""
function cargar!(raiz; codigo = idioma_del_libro(raiz))
    empty!(CATALOGO)
    CODIGO[] = codigo
    ruta = joinpath(raiz, "md", "idiomas", codigo * ".js")
    if codigo != ORIGEN && isfile(ruta)
        try
            merge!(CATALOGO, leer_catalogo(ruta))
        catch e
            @warn "No se ha podido leer el catálogo del idioma «$codigo»: los textos salen en español" exception = e
        end
    end
    return codigo
end

"El código del idioma en uso («es», «en»…)."
idioma() = CODIGO[]

function _rellenar(s, datos)
    isempty(datos) && return s
    # (en un diccionario, siempre del mismo tipo: con los datos tal cual, Julia compilaba el reemplazo otra vez para cada
    #  juego distinto de huecos, y al arrancar el panel eran un segundo)
    huecos = Dict{Symbol, Any}()
    for k in keys(datos); huecos[k] = datos[k]; end
    return _reemplazar(s, huecos)
end
function _reemplazar(s, datos::Dict{Symbol, Any})
    return replace(s, r"\{(\w+)\}" => m -> begin
        k = Symbol(m[2:end-1])
        haskey(datos, k) ? string(datos[k]) : m
    end)
end

function _t(cat, texto, datos)
    v = get(cat, texto, nothing)
    v isa AbstractDict && (v = get(v, "other", get(v, "one", nothing)))
    return _rellenar(v isa AbstractString && !isempty(v) ? String(v) : String(texto), datos)
end
function _tn(cat, n, uno, varios, datos)
    d = (; n = n, datos...)
    v = get(cat, varios, nothing)
    if v isa AbstractDict           # (inglés y la mayoría: «one» solo para 1)
        return _rellenar(String(get(v, n == 1 ? "one" : "other", get(v, "other", varios))), d)
    elseif v isa AbstractString && !isempty(v)
        return _rellenar(String(v), d)
    end
    return _rellenar(String(n == 1 ? uno : varios), d)
end

"El texto en el idioma del códice, con sus huecos `{nombre}` rellenos con los datos."
t(texto::AbstractString; datos...) = _t(CATALOGO, texto, datos)

"Singular o plural según `n` (la clave del catálogo es el plural); `{n}` se rellena solo."
tn(n, uno::AbstractString, varios::AbstractString; datos...) = _tn(CATALOGO, n, uno, varios, datos)

# ── El idioma del AUTOR (fase 2 de diseno/PLAN_IDIOMAS.md) ──────────────────────────────────────────────────────────
# Dos idiomas independientes: el del CÓDICE (t, tn: lo que ve el lector, y las páginas que escribe una herramienta) y
# el del AUTOR (ta, tna: el panel, el Scriptorium y los mensajes de las herramientas). Así, un autor hispanohablante
# puede escribir un códice en inglés, o al revés. El del autor es una preferencia PERSONAL, de la persona y no del
# códice: ~/.libros-vivos/preferencias.toml (`idioma = "en"`), que elige el Scriptorium; la variable de entorno
# CODICE_IDIOMA_AUTOR la impone (para probar). Sus textos tienen su propio catálogo, herramientas/idiomas/<código>.js
# (los del Scriptorium, biblioteca/idiomas/<código>.js), para que las páginas del lector no carguen los del autor.

"El fichero de las preferencias personales del autor (fuera de cualquier repositorio)."
preferencias_autor() = joinpath(homedir(), ".libros-vivos", "preferencias.toml")

"""
    idioma_del_autor() -> String

El idioma en que trabaja el autor: CODICE_IDIOMA_AUTOR, si está; si no, `idioma` de ~/.libros-vivos/preferencias.toml;
si no, español.
"""
function idioma_del_autor()
    forzado = get(ENV, "CODICE_IDIOMA_AUTOR", "")
    isempty(forzado) || return lowercase(first(split(forzado, r"[-_]")))
    f = preferencias_autor()
    isfile(f) || return ORIGEN
    for l in eachline(f)
        m = match(r"^\s*idioma\s*=\s*\"([A-Za-z_-]*)\"", l)
        m !== nothing && return isempty(m[1]) ? ORIGEN : lowercase(first(split(m[1], r"[-_]")))
    end
    return ORIGEN
end

const CODIGO_AUTOR = Ref(ORIGEN)
const CATALOGO_AUTOR = Dict{String, Any}()

"""
    cargar_autor!(raiz; codigo = idioma_del_autor(), catalogos = ["herramientas/idiomas"]) -> String

Pone el idioma del autor y sus catálogos (las carpetas, desde `raiz`; si un texto está en varios, gana el último).
"""
function cargar_autor!(raiz; codigo = idioma_del_autor(), catalogos = [joinpath("herramientas", "idiomas")])
    empty!(CATALOGO_AUTOR)
    CODIGO_AUTOR[] = codigo
    codigo == ORIGEN && return codigo
    for c in catalogos
        ruta = joinpath(raiz, c, codigo * ".js")
        isfile(ruta) || continue
        try
            merge!(CATALOGO_AUTOR, leer_catalogo(ruta))
        catch e
            @warn "No se ha podido leer el catálogo $ruta: esos textos salen en español" exception = e
        end
    end
    return codigo
end

"El código del idioma del autor («es», «en»…)."
idioma_autor() = CODIGO_AUTOR[]

"""
    al_dia_autor!(raiz; catalogos) -> String

Vuelve a cargar el idioma del autor si ha cambiado su preferencia (el Scriptorium la cambia con el panel abierto):
lo llaman el panel y el Scriptorium en cada página que sirven. Lee un fichero pequeño: no cuesta.
"""
function al_dia_autor!(raiz; catalogos = [joinpath("herramientas", "idiomas")])
    c = idioma_del_autor()
    c == CODIGO_AUTOR[] || cargar_autor!(raiz; codigo = c, catalogos = catalogos)
    return CODIGO_AUTOR[]
end

"""
    con_idioma_autor(html, idioma_js, carpetas) -> String

Una página del AUTOR (el panel, el Scriptorium) con md/idioma.js en el idioma del autor y sus catálogos: al principio
de su `<head>`, `codiceIdioma` y `codiceCatalogos` (las carpetas, como URL que acaban en «/») y el script, que sirve
`idioma_js`. Así, en sus scripts, `CODICE_IDIOMA.t('…')`, y los `data-t` de su HTML, salen en el idioma del autor.
"""
function con_idioma_autor(html, idioma_js, carpetas)
    s = "<script>codiceIdioma = \"$(CODIGO_AUTOR[])\"; codiceCatalogos = [" * join(["\"$c\"" for c in carpetas], ", ") *
        "];</script><script src=\"$idioma_js\"></script>"
    m = match(r"<head[^>]*>"i, html)
    m === nothing && return s * html
    k = m.offset + ncodeunits(m.match)
    return html[1:prevind(html, k)] * s * html[k:end]
end

"El texto en el idioma del AUTOR (panel, Scriptorium, mensajes de las herramientas); como `t`."
ta(texto::AbstractString; datos...) = _t(CATALOGO_AUTOR, texto, datos)

"""
    ta_dato(texto) -> String

Un texto que viene de DATOS (los nombres y descripciones de tareas.json y piezas.json), en el idioma del autor. No es
un literal en el código: la comprobación de traducciones encuentra esos textos leyendo los ficheros de datos
(herramientas/idiomas/traducciones.jl, `DEFINICIONES`). Si no tiene traducción, sale tal cual.
"""
ta_dato(texto::AbstractString) = _t(CATALOGO_AUTOR, texto, ())

"""
    ta_luego(texto) -> String

Marca un texto para el AUTOR que se escribe en unos DATOS (una tabla constante, como el esquema de la página
«Configuración») y se traduce más tarde, al mandarlo a la página, con `ta_dato`. Devuelve el texto tal cual: solo sirve
para que la comprobación de traducciones lo encuentre (como `ta`, con un literal).
"""
ta_luego(texto::AbstractString) = String(texto)

"Singular o plural en el idioma del AUTOR; como `tn`."
tna(n, uno::AbstractString, varios::AbstractString; datos...) = _tn(CATALOGO_AUTOR, n, uno, varios, datos)

end # module Idioma
