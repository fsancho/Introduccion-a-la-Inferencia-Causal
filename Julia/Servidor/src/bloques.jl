#=
bloques.jl — los BLOQUES EJECUTABLES de una página (el texto fuente de markdeep), de cualquier lenguaje

    ~~~~ Julia live              (también con comillas: ```` Python live)
    ~~~~ Julia live repl         modo consola: expresión a expresión
    ~~~~ Julia live interactivo  figuras con plotly.js (en inglés, también live interactive)
    ~~~~ Julia linenumbers live  (como en markdeep, `live` es una clase más y puede ir con otras)

La primera palabra de la valla es el LENGUAJE (`lenguaje_normalizado`: «JS» y «JavaScript» son el mismo). Las páginas
lo leen igual (md/markdeep-plus.js le añade a la valla la clase `lenguaje-…`, que lee md/ejecutable.js): así una
página, el servidor y el panel ven los MISMOS bloques, en el mismo orden.

Solo Base: lo incluyen el servidor (guardar_resultados.jl, en el entorno del códice), el panel y las herramientas.
=#

module Bloques

export bloques_de_pagina, lenguaje_normalizado, LENGUAJE_PRINCIPAL

"El lenguaje de los códices que no dicen otro (libro.toml, `[codigo] lenguaje`)."
const LENGUAJE_PRINCIPAL = "julia"

# Los nombres con que se puede escribir un lenguaje en la valla → su nombre en el sistema
const SINONIMOS = Dict("js" => "javascript", "py" => "python", "python3" => "python", "jl" => "julia")

"""
    lenguaje_normalizado(nombre) -> String

El lenguaje de una valla como lo nombra el sistema: en minúsculas, sin signos, y los sinónimos unificados
(`JS` → `javascript`, `py` → `python`).
"""
function lenguaje_normalizado(nombre)
    n = replace(lowercase(strip(string(nombre))), r"[^a-z0-9]" => "")
    return get(SINONIMOS, n, n)
end

# La valla que ABRE un bloque ejecutable: lenguaje, palabras (live entre ellas)
const RE_LIVE = r"^([ \t]*)(~{3,}|`{3,})[ \t]*([A-Za-z][\w+#.-]*)((?:[ \t]+[\w-]+)*)[ \t]*$"
const RE_VALLA = r"^[ \t]*(~{3,}|`{3,})(.*)$"

"""
    bloques_de_pagina(texto) -> Vector{NamedTuple}

Los bloques ejecutables de una página, en orden: `(codigo, lenguaje, consola, interactivo, linea)`, con el código sin
la sangría de su valla, `consola` en los `live repl`, `interactivo` en los `live interactivo` y `linea` la de su valla.
Las vallas que van DENTRO de otro bloque (un `~~~~none` que muestra cómo se escribe un bloque ejecutable) no cuentan:
como en markdeep, un bloque se cierra con una valla del mismo carácter, igual o más larga, sin nada detrás.
"""
function bloques_de_pagina(texto)
    lineas = split(replace(texto, "\r\n" => "\n"), '\n')
    bloques = NamedTuple{(:codigo, :lenguaje, :consola, :interactivo, :linea), Tuple{String, String, Bool, Bool, Int}}[]
    i = 1
    while i <= length(lineas)
        m = match(RE_VALLA, lineas[i])
        if m === nothing
            i += 1
            continue
        end
        valla = m.captures[1]
        cierra(l) = (s = strip(l); !isempty(s) && all(==(valla[1]), s) && length(s) >= length(valla))
        b = match(RE_LIVE, lineas[i])
        palabras = b === nothing ? String[] : lowercase.(split(b.captures[4]))
        inicio = i
        i += 1
        cuerpo = String[]
        while i <= length(lineas) && !cierra(lineas[i])
            push!(cuerpo, lineas[i])
            i += 1
        end
        i += 1
        "live" in palabras || continue
        sangria = length(b.captures[1])
        # (quitar la sangría de la valla, si la línea la tiene)
        codigo = [length(l) >= sangria && all(isspace, l[1:sangria]) ? l[sangria+1:end] : lstrip(l) for l in cuerpo]
        push!(bloques, (codigo = join(rstrip.(codigo), '\n'), lenguaje = lenguaje_normalizado(b.captures[3]),
                        consola = "repl" in palabras, interactivo = "interactivo" in palabras || "interactive" in palabras, linea = inicio))
    end
    return bloques
end

end # module
