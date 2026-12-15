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
