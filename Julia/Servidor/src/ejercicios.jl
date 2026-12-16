#=
ejercicios.jl — los EJERCICIOS QUE SE CORRIGEN SOLOS (PLAN.md §10.7), del lado de Julia

Un ejercicio es un bloque ejecutable con la palabra `ejercicio` (en inglés, `exercise`) seguido de un bloque con sus
PRUEBAS y, si se quiere, otro con una SOLUCIÓN (no se ven en la página: md/ejercicios.js los usa):

    ~~~~ Julia live ejercicio
    function suma_cuadrados(n)
        # tu código
    end
    ~~~~

    ~~~~ Julia pruebas
    suma_cuadrados(1) == 1
    suma_cuadrados(3) == 14      # 1 + 4 + 9
    suma_cuadrados(0) == 0       # la suma vacía
    ~~~~

    ~~~~ Julia solucion
    suma_cuadrados(n) = sum(i^2 for i in 1:n; init = 0)
    ~~~~

Cada PRUEBA es una línea que tiene que dar `true` (una línea que empieza con espacios, o con `end`, `)`, `]` o `}`,
sigue la prueba anterior; las líneas de comentario no cuentan; el comentario al final de una prueba es su nombre). Si
la prueba es una comparación (`a == b`, `a ≈ b`), al fallar se dice qué ha dado y qué se esperaba.

Aquí, las pruebas de un bloque de Julia se convierten en un PROGRAMA que las evalúa una a una (cada una con su `try`:
un error, incluso de sintaxis, solo tumba la suya) y escribe una línea por prueba, con una marca invisible delante
(U+2063): `✓ i`, `✗ i obtenido<TAB>esperado` o `! i error`. Lo usan el servidor (/api/pruebas) y
guardar_resultados.jl (que comprueba que la solución del autor pasa sus pruebas). Las de JavaScript y Python las
convierte md/ejercicios.js, con las mismas reglas y las mismas marcas.

Solo Base.
=#

module Ejercicios

export pruebas_de, programa_pruebas, resultados_pruebas

const MARCA = '\u2063'
const RE_MARCA = Regex("^$(MARCA)([✓✗!]) (\\d+)(?: (.*))?\$")

"¿Sigue esta línea la prueba anterior? (empieza con espacios o cierra un bloque)"
continua(l) = startswith(l, r"[ \t]") || startswith(l, r"(end\b|[)\]}])")

"""
    pruebas_de(texto; comentario = "#") -> Vector{NamedTuple{(:codigo, :etiqueta)}}

Las pruebas de un bloque de pruebas, en orden: su código y su nombre (el comentario al final de su primera línea).
"""
function pruebas_de(texto; comentario = "#")
    pruebas = NamedTuple{(:codigo, :etiqueta), Tuple{String, String}}[]
    for l in split(replace(texto, "\r\n" => "\n"), '\n')
        l = rstrip(l)
        isempty(strip(l)) && continue
        if !isempty(pruebas) && continua(l)
            p = pruebas[end]
            pruebas[end] = (codigo = p.codigo * "\n" * l, etiqueta = p.etiqueta)
            continue
        end
        startswith(lstrip(l), comentario) && continue
        codigo, etiqueta = sin_comentario(l, comentario)
        codigo = replace(codigo, r"^@test\s+" => "")               # (`@test f(1) == 1` vale igual)
        push!(pruebas, (codigo = String(codigo), etiqueta = String(etiqueta)))
    end
    return pruebas
end

"El código y el comentario del final de una línea (si el comentario no está dentro de una cadena)."
function sin_comentario(l, comentario)
    dentro = false
    i = firstindex(l)
    while i <= lastindex(l)
        c = l[i]
        if c == '"'
            dentro = !dentro
        elseif c == '\\' && dentro
            i = nextind(l, i)
        elseif !dentro && startswith(SubString(l, i), comentario) && i > firstindex(l) && isspace(l[prevind(l, i)])
            return rstrip(SubString(l, firstindex(l), prevind(l, i))), strip(SubString(l, i + ncodeunits(comentario)))
        end
        i = nextind(l, i)
    end
    return l, ""
end

"""
    partir(codigo) -> (izquierda, operador, derecha) | nothing

Una prueba de UNA línea que es una comparación (`==`, `===`, `≈`) fuera de paréntesis y cadenas, partida en sus dos
lados (para decir, si falla, qué ha dado y qué se esperaba). Si hay más de una, o ninguna, `nothing`.
"""
function partir(codigo)
    occursin('\n', codigo) && return nothing
    profundidad, dentro, cortes = 0, false, Tuple{Int, Int, String}[]
    s = codigo
    i = firstindex(s)
    while i <= lastindex(s)
        c = s[i]
        if dentro
            c == '\\' ? (i = nextind(s, i)) : c == '"' && (dentro = false)
        elseif c == '"'
            dentro = true
        elseif c in "([{"
            profundidad += 1
        elseif c in ")]}"
            profundidad -= 1
        elseif profundidad == 0
            antes = i > firstindex(s) ? s[prevind(s, i)] : ' '
            for op in ("===", "==", "≈")
                if startswith(SubString(s, i), op) && !(antes in "=!<>")
                    fin = i + ncodeunits(op)
                    despues = fin <= ncodeunits(s) ? s[fin] : ' '
                    if despues != '='
                        push!(cortes, (i, fin, op))
                        i = prevind(s, fin)
                    end
                    break
                end
            end
        end
        i = nextind(s, i)
    end
    length(cortes) == 1 || return nothing
    ini, fin, op = cortes[1]
    izq, der = strip(SubString(s, firstindex(s), prevind(s, ini))), strip(SubString(s, fin))
    (isempty(izq) || isempty(der)) && return nothing
    return (String(izq), op, String(der))
end

"""
    programa_pruebas(texto) -> String

El programa de Julia que evalúa, en la sesión de la página, las pruebas de un bloque de pruebas (ver arriba).
"""
function programa_pruebas(texto)
    io = IOBuffer()
    println(io, "let __ej_t = x -> (s = replace(repr(x), r\"\\s*\\n\\s*\" => \" \", '\\t' => ' '); length(s) > 300 ? first(s, 300) * \"…\" : s),")
    println(io, "    __ej_e = e -> (s = replace(sprint(showerror, e), r\"\\s*\\n\\s*\" => \" \", '\\t' => ' '); length(s) > 400 ? first(s, 400) * \"…\" : s),")
    println(io, "    __ej_v = c -> Core.eval(@__MODULE__, Meta.parse(c))")
    for (i, p) in enumerate(pruebas_de(texto))
        partes = partir(p.codigo)
        println(io, "    try")
        if partes === nothing
            println(io, "        __v = __ej_v(", repr(p.codigo), ")")
            println(io, "        __ok = __v === true")
            println(io, "        println(\"", MARCA, "\", __ok ? \"✓ \" : \"✗ \", ", i, ", __ok ? \"\" : \" \" * __ej_t(__v))")
        else
            izq, op, der = partes
            println(io, "        __a = __ej_v(", repr(izq), ")")
            println(io, "        __b = __ej_v(", repr(der), ")")
            println(io, "        __ok = (__a ", op, " __b) === true")
            println(io, "        println(\"", MARCA, "\", __ok ? \"✓ \" : \"✗ \", ", i, ", __ok ? \"\" : \" \" * __ej_t(__a) * \"\\t\" * __ej_t(__b))")
        end
        println(io, "    catch __e")
        println(io, "        println(\"", MARCA, "! \", ", i, ", \" \", __ej_e(__e))")
        println(io, "    end")
    end
    println(io, "end")
    println(io, "nothing")
    return String(take!(io))
end

"""
    resultados_pruebas(texto, salida) -> (pruebas, resto)

Lo que dijeron las pruebas de `texto` en la `salida` de su programa: una entrada por prueba
`{codigo, etiqueta, ok, obtenido?, esperado?, error?}` (sin línea suya, no se llegó a evaluar: `ok = false`, sin
más), y el resto de la salida (lo que escribió el código del lector mientras tanto).
"""
function resultados_pruebas(texto, salida)
    pruebas = pruebas_de(texto)
    r = [Dict{String, Any}("codigo" => p.codigo, "etiqueta" => p.etiqueta, "ok" => false) for p in pruebas]
    resto = String[]
    for l in split(salida, '\n')
        m = match(RE_MARCA, l)
        if m === nothing
            push!(resto, l)
            continue
        end
        i = parse(Int, m[2])
        1 <= i <= length(r) || continue
        d = r[i]
        if m[1] == "✓"
            d["ok"] = true
        elseif m[1] == "!"
            d["error"] = something(m[3], "")
        else
            partes = split(something(m[3], ""), '\t'; limit = 2)
            d["obtenido"] = String(partes[1])
            length(partes) == 2 && (d["esperado"] = String(partes[2]))
        end
        d["evaluada"] = true
    end
    return r, strip(join(resto, '\n'))
end

end # module
