#=
configuracion.jl — lee libro.toml, LA CONFIGURACIÓN DEL LIBRO (PLAN_PANEL.md, fase 6 bis): título, autor, web, modelos
de cada herramienta… Lo usan el servidor del libro (arrancar.jl, ServidorLibro.jl, asistente.jl) y las herramientas
de Julia (resúmenes, pegamento, usos, autoevaluación). Si falta libro.toml o le falta algo, valen los valores por
defecto de aquí (así un libro nuevo funciona antes de configurarlo).

    c = configuracion_libro(raiz)
    dato(c, "web", "url")              # → "https://…"
    dato(c, "modelos", "juez", "x")    # (con un valor por defecto propio)
=#
using TOML

const CONFIGURACION_POR_DEFECTO = Dict{String, Any}(
    "libro" => Dict{String, Any}("titulo" => "Mi libro", "subtitulo" => "", "autor" => "", "autor_url" => "", "anio" => "", "afiliacion" => "",
                                 "idioma" => "es", "nombre_clave" => "Libro", "licencia_textos" => "", "licencia_codigo" => "",
                                 "edicion" => ""),
    "web" => Dict{String, Any}("url" => "", "origenes" => String[], "excluir" => String[], "scripts" => String[], "estilos" => String[]),
    # (el aspecto: el color de acento de las páginas y del mapa; vacío = el del sistema, md/newsmag2.css)
    "estilo" => Dict{String, Any}("acento" => "", "acento_suave" => ""),
    "codigo" => Dict{String, Any}("lenguaje" => "julia", "librerias" => "Julia/Librerias", "practicas" => "Julia/Practicas",
                                  "proyectos" => "Julia/Proyectos"),
    "modelos" => Dict{String, Any}("generar" => "", "juez" => "", "pegamento" => "", "asistente" => ""),
    "asistente" => Dict{String, Any}("descripcion" => "un libro con librerías propias", "lectores" => ""))

"""
    configuracion_libro(raiz) -> Dict

La configuración del libro (libro.toml en la raíz `raiz`) sobre los valores por defecto: sección a sección, lo que diga
el fichero manda. Un libro.toml mal escrito es un error (con el motivo), no se ignora.
"""
function configuracion_libro(raiz)
    c = deepcopy(CONFIGURACION_POR_DEFECTO)
    f = joinpath(raiz, "libro.toml")
    isfile(f) || return c
    leido = try
        TOML.parsefile(f)
    catch err
        error("libro.toml no es válido: " * sprint(showerror, err))
    end
    for (seccion, valores) in leido
        if valores isa AbstractVector          # (las listas de tablas, como [[servidores]]: tal cual)
            c[seccion] = valores
            continue
        end
        valores isa AbstractDict || continue
        merge!(get!(c, seccion, Dict{String, Any}()), valores)
    end
    return c
end

"Un dato de la configuración: `dato(c, \"web\", \"url\")`; si falta o está vacío, `defecto`."
function dato(c, seccion, clave, defecto = "")
    v = get(get(c, seccion, Dict()), clave, nothing)
    return (v === nothing || v == "") ? defecto : v
end

"""
    carpeta_codigo(raiz, clave = "librerias") -> String

La ruta completa de una carpeta del código del libro según libro.toml (`[codigo]`: "librerias", "practicas" o
"proyectos"). Las herramientas la usan en vez de escribir la carpeta a mano (PLAN_PANEL.md, 6 bis, punto 4).
"""
carpeta_codigo(raiz, clave = "librerias") =
    normpath(joinpath(raiz, dato(configuracion_libro(raiz), "codigo", clave, CONFIGURACION_POR_DEFECTO["codigo"][clave])))

"""
    lenguajes_codigo(raiz) -> Vector{Pair{String, Dict{String, String}}}

Los lenguajes del código del códice, el PRINCIPAL primero (`[codigo] lenguaje`, con las carpetas de `[codigo]`) y
después los demás, cada uno con su subtabla (`[codigo.python] librerias = "Python/Librerias"`…; lo que falte, en
`<Lenguaje>/Librerias`, `/Practicas` y `/Proyectos`). Las carpetas, relativas a la raíz. Un códice sin subtablas
tiene un solo lenguaje: el de siempre.
"""
function lenguajes_codigo(raiz)
    cod = get(configuracion_libro(raiz), "codigo", Dict{String, Any}())
    defecto = CONFIGURACION_POR_DEFECTO["codigo"]
    principal = lowercase(string(something(get(cod, "lenguaje", nothing), defecto["lenguaje"])))
    carpetas(d, base) = Dict(k => string(something(get(d, k, nothing), base * "/" * uppercasefirst(k)))
                             for k in ("librerias", "practicas", "proyectos"))
    lista = Pair{String, Dict{String, String}}[principal => Dict(k => string(dato(Dict("c" => cod), "c", k, defecto[k]))
                                                                 for k in ("librerias", "practicas", "proyectos"))]
    for (l, d) in sort!(collect(cod); by = first)
        d isa AbstractDict || continue
        l = lowercase(l)
        l == principal && continue
        push!(lista, l => carpetas(d, uppercasefirst(l)))
    end
    return lista
end

"""
    solo_navegador(raiz) -> Bool

¿Se ejecuta TODO el código del códice en el navegador del lector, sin instalar nada? Lo es un códice cuyo único lenguaje
es JavaScript (`[codigo] lenguaje = "javascript"`, sin otros declarados) y sin servidores acompañantes: no necesita
paquete de prácticas (publicar.jl no lo hace ni lo publica).
"""
solo_navegador(raiz) = first.(lenguajes_codigo(raiz)) == ["javascript"] &&
                       isempty(get(configuracion_libro(raiz), "servidores", Any[]))

# ── Las librerías y lo que cargan ──
# Las librerías de un libro pueden estar en un solo nivel (Julia/Librerias/Busqueda.jl, que carga include("Grafos.jl")) o en
# subcarpetas, con un fichero de ENTRADA arriba (Julia/Librerias/PropositionalLogic.jl, que carga
# include(joinpath(@__DIR__, "PropositionalLogic", "src", "PropositionalLogic.jl")), y este, sus ficheros). Lo que
# carga cada fichero lo resuelve SIEMPRE esta función: la usan la ayuda, el panel (huellas) y la comprobación de choques.

"""
    incluidos(fichero) -> Vector{String}

Los ficheros de Julia que `fichero` carga con `include` (rutas completas; solo los que existen, sin repetir): las formas
`include("x.jl")` (relativa a la carpeta de `fichero`, como hace Julia) e `include(joinpath(@__DIR__, "a", "b.jl"))`.
No cuenta las de los comentarios.
"""
function incluidos(fichero)
    isfile(fichero) || return String[]
    codigo = replace(read(fichero, String), r"(?s)#=.*?=#" => "", r"#[^\n]*" => "")
    dir = dirname(abspath(fichero))
    rutas = String[]
    for m in eachmatch(r"include\(\s*\"([^\"]+\.jl)\"\s*\)", codigo)
        push!(rutas, joinpath(dir, m.captures[1]))
    end
    for m in eachmatch(r"include\(\s*joinpath\(\s*@__DIR__\s*((?:,\s*\"[^\"]*\"\s*)+)\)\s*\)", codigo)
        push!(rutas, joinpath(dir, [x.captures[1] for x in eachmatch(r"\"([^\"]*)\"", m.captures[1])]...))
    end
    return unique(filter(isfile, normpath.(rutas)))
end

"""
    ficheros_julia(carpeta) -> Vector{String}

Todos los ficheros `.jl` de `carpeta` y de sus subcarpetas (rutas completas, en orden), salvo los de las carpetas
`_antiguos` y `_to_delete`.
"""
function ficheros_julia(carpeta)
    r = String[]
    isdir(carpeta) || return r
    for (d, dirs, fs) in walkdir(carpeta)
        filter!(x -> !(x in ("_antiguos", "_to_delete")), dirs)
        append!(r, [joinpath(d, f) for f in fs if endswith(f, ".jl")])
    end
    return sort(r)
end

"La ruta de un fichero desde la carpeta de las librerías, con «/» (en las de un solo nivel, su nombre)."
ruta_libreria(fichero, carpeta) = replace(relpath(fichero, carpeta), '\\' => '/')

# ── Las librerías de Python y de JavaScript (PLAN.md, §5, fase 4) ──
# Un códice puede tener, además de las de Julia, librerías de Python (módulos `x.py` y paquetes `x/__init__.py`, que
# los bloques importan: `import x`, `from x import f`) y de JavaScript (ficheros `x.js` que los bloques cargan con
# `cargar("x.js")`). Lo que carga cada código lo resuelven SIEMPRE estas funciones: la ayuda, el panel (huellas) y las
# prácticas.

const EXTENSION_LENGUAJE = Dict("julia" => ".jl", "python" => ".py", "javascript" => ".js")

"""
    carpetas_codigo(raiz, clave = "librerias") -> Dict{String, String}

La carpeta (ruta completa) de `clave` ("librerias", "practicas" o "proyectos") de cada lenguaje con herramientas:
Julia, Python y JavaScript. La de libro.toml (`[codigo]` para el principal, `[codigo.<lenguaje>]` para los demás) o, si
el códice no declara ese lenguaje, la de siempre: `Python/Librerias`, `Javascript/Librerias`… (exista o no).
"""
function carpetas_codigo(raiz, clave = "librerias")
    declarados = Dict(lenguajes_codigo(raiz))
    return Dict(l => normpath(joinpath(raiz, haskey(declarados, l) ? declarados[l][clave] :
                                             uppercasefirst(l) * "/" * uppercasefirst(clave)))
                for l in ("julia", "python", "javascript"))
end

"""
    ficheros_codigo(carpeta, extension) -> Vector{String}

Todos los ficheros con esa extensión (".jl", ".py", ".js") de `carpeta` y de sus subcarpetas (rutas completas, en
orden), salvo los de `_antiguos`, `_to_delete`, `__pycache__` y `node_modules`.
"""
function ficheros_codigo(carpeta, extension)
    r = String[]
    isdir(carpeta) || return r
    for (d, dirs, fs) in walkdir(carpeta)
        filter!(x -> !(x in ("_antiguos", "_to_delete", "__pycache__", "node_modules")), dirs)
        append!(r, [joinpath(d, f) for f in fs if endswith(f, extension)])
    end
    return sort(r)
end

# El código de Python sin comentarios ni cadenas (para buscar sus import sin confundirse con un ejemplo escrito en un
# docstring); las cadenas se cambian por "" y se conservan los saltos de línea
function _python_sin_texto(codigo)
    codigo = replace(codigo, r"(?s)(\"\"\"|''')(.*?)\1" => s -> "\"\"" * repeat("\n", count(==('\n'), s)))
    return replace(codigo, r"\"(?:[^\"\\\n]|\\.)*\"|'(?:[^'\\\n]|\\.)*'" => "\"\"", r"#[^\n]*" => "")
end

"""
    importados_python(codigo, carpeta; desde = nothing) -> Vector{String}

Los ficheros de las librerías de Python (las de `carpeta`) que importa `codigo`: `import x`, `import x.y as z, w`,
`from x import f` y, si `desde` es el fichero que lo contiene, también los relativos (`from .x import f`,
`from . import x`). Un módulo es `x.py`; un paquete, TODOS los ficheros de su carpeta (`x/__init__.py` y los demás). Los
módulos que no son del códice (numpy, la biblioteca estándar) no cuentan.
"""
function importados_python(codigo, carpeta; desde = nothing)
    rutas = String[]
    function modulo(nombre, base)
        partes = split(nombre, '.')
        p = joinpath(base, partes...)
        if isdir(p) && isfile(joinpath(p, "__init__.py"))
            append!(rutas, ficheros_codigo(p, ".py"))
        elseif isfile(p * ".py")
            push!(rutas, p * ".py")
        end
        # (y los paquetes que lo contienen: `import a.b` ejecuta también a/__init__.py)
        for k in 1:length(partes)-1
            i = joinpath(base, partes[1:k]..., "__init__.py")
            isfile(i) && push!(rutas, i)
        end
    end
    texto = _python_sin_texto(codigo)
    for m in eachmatch(r"(?m)^[ \t]*import[ \t]+([^\n;]+)", texto)
        for parte in split(m.captures[1], ',')
            n = match(r"^\s*([A-Za-z_][\w.]*)", parte)
            n === nothing || modulo(n.captures[1], carpeta)
        end
    end
    for m in eachmatch(r"(?m)^[ \t]*from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+\(?([^\n;)]+)", texto)
        puntos, nombre = m.captures[1], m.captures[2]
        if isempty(puntos)
            modulo(nombre, carpeta)
        elseif desde !== nothing                # relativo: desde la carpeta del fichero, subiendo un nivel por punto
            base = dirname(abspath(desde))
            for _ in 2:length(puntos); base = dirname(base); end
            if isempty(nombre)                  # from . import x, y
                for parte in split(m.captures[3], ',')
                    n = match(r"^\s*([A-Za-z_]\w*)", parte)
                    n === nothing || modulo(n.captures[1], base)
                end
            else
                modulo(nombre, base)
            end
        end
    end
    return unique(filter(isfile, normpath.(rutas)))
end

"""
    cargados_javascript(codigo, carpeta) -> Vector{String}

Los ficheros de las librerías de JavaScript (las de `carpeta`) que carga `codigo` con `cargar("x.js")` (o `load`, su
nombre en inglés), con la ruta relativa a esa carpeta, como en la página. Las direcciones web no cuentan.
"""
function cargados_javascript(codigo, carpeta)
    texto = replace(codigo, r"(?s)/\*.*?\*/" => "", r"(?m)^\s*//[^\n]*" => "")
    rutas = [joinpath(carpeta, m.captures[1]) for m in eachmatch(r"\b(?:cargar|load)\(\s*[\"'`]([^\"'`:]+\.js)[\"'`]", texto)]
    return unique(filter(isfile, normpath.(rutas)))
end

"""
    cargados(fichero, carpetas) -> Vector{String}

Lo que carga un fichero de código según su lenguaje (por su extensión): los `include` de Julia (`incluidos`), los
`import` de Python o los `cargar` de JavaScript. `carpetas` es el de `carpetas_codigo(raiz)`.
"""
function cargados(fichero, carpetas)
    endswith(fichero, ".jl") && return incluidos(fichero)
    isfile(fichero) || return String[]
    endswith(fichero, ".py") && return importados_python(read(fichero, String), carpetas["python"]; desde = fichero)
    endswith(fichero, ".js") && return cargados_javascript(read(fichero, String), carpetas["javascript"])
    return String[]
end

"""
    cierre_cargados(iniciales, carpetas) -> Vector{String}

Los ficheros `iniciales` y todo lo que cargan, a cualquier profundidad (sin repetir, en orden).
"""
function cierre_cargados(iniciales, carpetas)
    pendientes, vistos = collect(String, iniciales), Set{String}()
    while !isempty(pendientes)
        f = normpath(pop!(pendientes))
        (f in vistos || !isfile(f)) && continue
        push!(vistos, f)
        append!(pendientes, cargados(f, carpetas))
    end
    return sort(collect(vistos))
end

"""
    identificador_libro(raiz) -> String

Un identificador corto de la copia del libro que está en `raiz` (de su carpeta, sin mayúsculas ni separador final): lo
dan el servidor del libro (/api/salud) y el panel (/quien) para que un panel reconozca a los de SU libro cuando hay
varios abiertos en este ordenador, sin enseñar la ruta.
"""
function identificador_libro(raiz)
    texto = lowercase(replace(rstrip(abspath(raiz), ['/', '\\']), '\\' => '/'))
    h = 0xcbf29ce484222325                       # FNV-1a de 64 bits: estable entre versiones y procesos (no como hash())
    for b in codeunits(texto)
        h = (h ⊻ b) * 0x100000001b3
    end
    return string(h; base = 16, pad = 16)[1:12]
end
