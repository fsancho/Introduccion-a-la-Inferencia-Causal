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
convierte md/ejercicios.js, con las mismas reglas y las mismas marcas; y también este fichero (`lenguaje = "python"` o
"javascript", la MISMA traducción que md/ejercicios.js: si cambia una, la otra), para que guardar_resultados.jl
compruebe sus soluciones (Python, con el núcleo del servidor; JavaScript, con Node).

Solo Base.
=#

module Ejercicios

export pruebas_de, programa_pruebas, resultados_pruebas

const MARCA = '\u2063'
const RE_MARCA = Regex("^$(MARCA)([✓✗!]) (\\d+)(?: (.*))?\$")

"¿Sigue esta línea la prueba anterior? (empieza con espacios o cierra un bloque)"
continua(l) = startswith(l, r"[ \t]") || startswith(l, r"(end\b|[)\]}])")

# El comentario y las comillas de las cadenas de cada lenguaje (en Julia, solo las dobles: la simple es un carácter o la
# traspuesta)
comentario_de(lenguaje) = lenguaje == "javascript" ? "//" : "#"
comillas_de(lenguaje) = lenguaje == "javascript" ? "\"'`" : lenguaje == "python" ? "\"'" : "\""

"""
    pruebas_de(texto; lenguaje = "julia") -> Vector{NamedTuple{(:codigo, :etiqueta)}}

Las pruebas de un bloque de pruebas, en orden: su código y su nombre (el comentario al final de su primera línea).
"""
function pruebas_de(texto; lenguaje = "julia", comentario = comentario_de(lenguaje))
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
        codigo, etiqueta = sin_comentario(l, comentario, comillas_de(lenguaje))
        # (`@test f(1) == 1` vale igual; en Python, `assert f(1) == 1`)
        lenguaje == "julia" && (codigo = replace(codigo, r"^@test\s+" => ""))
        lenguaje == "python" && (codigo = replace(codigo, r"^assert\s+" => ""))
        push!(pruebas, (codigo = String(codigo), etiqueta = String(etiqueta)))
    end
    return pruebas
end

"El código y el comentario del final de una línea (si el comentario no está dentro de una cadena)."
function sin_comentario(l, comentario, comillas = "\"")
    dentro = nothing
    i = firstindex(l)
    while i <= lastindex(l)
        c = l[i]
        if dentro !== nothing
            c == '\\' ? (i = nextind(l, i)) : c == dentro && (dentro = nothing)
        elseif c in comillas
            dentro = c
        elseif startswith(SubString(l, i), comentario) && i > firstindex(l) && isspace(l[prevind(l, i)])
            return rstrip(SubString(l, firstindex(l), prevind(l, i))), strip(SubString(l, i + ncodeunits(comentario)))
        end
        i = nextind(l, i)
    end
    return l, ""
end

"""
    partir(codigo; lenguaje = "julia") -> (izquierda, operador, derecha) | nothing

Una prueba de UNA línea que es una comparación (`==`, `===`, `≈`; en JavaScript, `===` y `==`; en Python, `==`) fuera
de paréntesis y cadenas, partida en sus dos lados (para decir, si falla, qué ha dado y qué se esperaba). Si hay más de
una, o ninguna, `nothing`; también si va con otra condición (`a == b && c`): no es una comparación, sino un «y».
"""
function partir(codigo; lenguaje = "julia")
    occursin('\n', codigo) && return nothing
    ops = lenguaje == "javascript" ? ("===", "==") : lenguaje == "python" ? ("==",) : ("===", "==", "≈")
    enlaces = lenguaje == "python" ? (" and ", " or ", "not ") : ("&&", "||", " ? ")
    comillas = comillas_de(lenguaje)
    profundidad, dentro, cortes = 0, nothing, Tuple{Int, Int, String}[]
    s = codigo
    i = firstindex(s)
    while i <= lastindex(s)
        c = s[i]
        if dentro !== nothing
            c == '\\' ? (i = nextind(s, i)) : c == dentro && (dentro = nothing)
        elseif c in comillas
            dentro = c
        elseif c in "([{"
            profundidad += 1
        elseif c in ")]}"
            profundidad -= 1
        elseif profundidad == 0
            any(e -> startswith(SubString(s, i), e), enlaces) && return nothing
            antes = i > firstindex(s) ? s[prevind(s, i)] : ' '
            for op in ops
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
    programa_pruebas(texto; lenguaje = "julia") -> String

El programa que evalúa, en la sesión de la página, las pruebas de un bloque de pruebas (ver arriba), en su lenguaje.
"""
function programa_pruebas(texto; lenguaje = "julia")
    lenguaje == "python" && return programa_python(texto)
    lenguaje == "javascript" && return programa_javascript(texto)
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

# Las cadenas, como literales de JavaScript y de Python (JSON: vale en los dos)
function literal(x)
    io = IOBuffer(); print(io, '"')
    for c in x
        c == '"' ? print(io, "\\\"") : c == '\\' ? print(io, "\\\\") : c == '\n' ? print(io, "\\n") :
        c == '\r' ? print(io, "\\r") : c == '\t' ? print(io, "\\t") :
        c < ' ' ? print(io, "\\u", string(UInt16(c), base = 16, pad = 4)) : print(io, c)
    end
    print(io, '"'); return String(take!(io))
end

"El programa de Python que evalúa las pruebas (el mismo que escribe md/ejercicios.js)."
function programa_python(texto)
    L = ["def __ej_pruebas():",
         "    import sys",
         "    def t(x):",
         "        s = \" \".join(repr(x).split(\"\\n\")).replace(\"\\t\", \" \")",
         "        return s[:300] + \"…\" if len(s) > 300 else s",
         "    def v(c):",
         "        return eval(compile(\"(\" + c + \"\\n)\", \"<prueba>\", \"eval\"), globals())",
         "    def bien(x):",
         "        if x is True:",
         "            return True",
         "        np = sys.modules.get(\"numpy\")",
         "        if np is not None and isinstance(x, (np.bool_, np.ndarray)):",
         "            return bool(np.all(x))",
         "        return False"]
    for (i, p) in enumerate(pruebas_de(texto; lenguaje = "python"))
        x = partir(p.codigo; lenguaje = "python")
        push!(L, "    try:")
        if x !== nothing
            append!(L, ["        a = v($(literal(x[1])))", "        b = v($(literal(x[3])))", "        ok = bien(a == b)",
                        "        print(\"$MARCA\" + (\"✓ \" if ok else \"✗ \") + \"$i\" + (\"\" if ok else \" \" + t(a) + \"\\t\" + t(b)))"])
        else
            append!(L, ["        x = v($(literal(p.codigo)))", "        ok = bien(x)",
                        "        print(\"$MARCA\" + (\"✓ \" if ok else \"✗ \") + \"$i\" + (\"\" if ok else \" \" + t(x)))"])
        end
        append!(L, ["    except Exception as e:",
                    "        print(\"$(MARCA)! $i \" + type(e).__name__ + \": \" + \" \".join(str(e).split(\"\\n\")))"])
    end
    append!(L, ["__ej_pruebas()", "del __ej_pruebas"])
    return join(L, "\n")
end

"El programa de JavaScript que evalúa las pruebas (el mismo que escribe md/ejercicios.js): una promesa."
function programa_javascript(texto)
    L = ["(async () => {",
         "  const __ej_t = (x) => { let s; try { s = (typeof x === \"string\" || (x !== null && typeof x === \"object\")) ? JSON.stringify(x) : String(x); } catch (e) { s = String(x); }",
         "    s = String(s).replace(/\\s*\\n\\s*/g, \" \").replace(/\\t/g, \" \"); return s.length > 300 ? s.slice(0, 300) + \"…\" : s; };",
         "  const __ej_v = (c) => (0, eval)(\"(\" + c + \"\\n)\");",
         "  const __ej_igual = (a, b) => a === b || (a !== null && b !== null && typeof a === \"object\" && typeof b === \"object\" && JSON.stringify(a) === JSON.stringify(b));",
         "  const __ej_e = (e) => String(e && e.message !== undefined ? (e.name ? e.name + \": \" : \"\") + e.message : e).replace(/\\s*\\n\\s*/g, \" \");"]
    for (i, p) in enumerate(pruebas_de(texto; lenguaje = "javascript"))
        x = partir(p.codigo; lenguaje = "javascript")
        push!(L, "  try {")
        if x !== nothing
            append!(L, ["    const __a = await __ej_v($(literal(x[1]))), __b = await __ej_v($(literal(x[3])));",
                        "    const __ok = " * (x[2] == "===" ? "__ej_igual(__a, __b)" : "(__a == __b) || __ej_igual(__a, __b)") * ";",
                        "    console.log(\"$MARCA\" + (__ok ? \"✓ \" : \"✗ \") + $i + (__ok ? \"\" : \" \" + __ej_t(__a) + \"\\t\" + __ej_t(__b)));"])
        else
            append!(L, ["    const __v = await __ej_v($(literal(p.codigo))), __ok = __v === true;",
                        "    console.log(\"$MARCA\" + (__ok ? \"✓ \" : \"✗ \") + $i + (__ok ? \"\" : \" \" + __ej_t(__v)));"])
        end
        push!(L, "  } catch (__e) { console.log(\"$(MARCA)! $i \" + __ej_e(__e)); }")
    end
    push!(L, "})()")
    return join(L, "\n")
end

"""
    resultados_pruebas(texto, salida; lenguaje = "julia") -> (pruebas, resto)

Lo que dijeron las pruebas de `texto` en la `salida` de su programa: una entrada por prueba
`{codigo, etiqueta, ok, obtenido?, esperado?, error?}` (sin línea suya, no se llegó a evaluar: `ok = false`, sin
más), y el resto de la salida (lo que escribió el código del lector mientras tanto).
"""
function resultados_pruebas(texto, salida; lenguaje = "julia")
    pruebas = pruebas_de(texto; lenguaje)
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
