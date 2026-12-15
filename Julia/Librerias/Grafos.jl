#=
Grafos.jl — grafos dirigidos acíclicos (DAGs) y lo que el texto hace con ellos: padres, hijos,
ancestros y descendientes, la d-separación y los criterios de identificación (puerta trasera,
puerta delantera y variable instrumental). En Julia puro, sin paquetes.

Un DAG se escribe con sus aristas, como en el texto:

    g = DAG(:U => :X, :U => :Y, :X => :M, :M => :Y)
=#

# ─────────────────────────────────────────────────────────────────────────────
# El tipo DAG
# ─────────────────────────────────────────────────────────────────────────────

"""
    DAG(aristas...; nodos = Symbol[]) -> DAG

Un grafo dirigido acíclico con nodos con nombre. Las aristas se dan como pares `:X => :Y`
(«X causa Y»); `nodos` añade nodos sueltos o fija su orden. Comprueba que no hay ciclos.
"""
struct DAG
    nodos::Vector{Symbol}
    padres::Dict{Symbol,Vector{Symbol}}
    function DAG(nodos::Vector{Symbol}, padres::Dict{Symbol,Vector{Symbol}})
        g = new(nodos, padres)
        orden_topologico(g)                 # da error si hay un ciclo
        return g
    end
end

function DAG(aristas::Pair{Symbol,Symbol}...; nodos::Vector{Symbol} = Symbol[])
    todos = copy(nodos)
    for (a, b) in aristas
        a in todos || push!(todos, a)
        b in todos || push!(todos, b)
    end
    padres = Dict(v => Symbol[] for v in todos)
    for (a, b) in aristas
        a in padres[b] || push!(padres[b], a)
    end
    return DAG(todos, padres)
end

"""
    padres(g, x) -> Vector{Symbol}

Los padres de `x`: los nodos con una arista hacia `x`.
"""
padres(g::DAG, x::Symbol) = g.padres[x]

"""
    hijos(g, x) -> Vector{Symbol}

Los hijos de `x`: los nodos a los que llega una arista desde `x`.
"""
hijos(g::DAG, x::Symbol) = [v for v in g.nodos if x in g.padres[v]]

"""
    aristas(g) -> Vector{Pair{Symbol,Symbol}}

Las aristas del grafo, `padre => hijo`.
"""
aristas(g::DAG) = [p => v for v in g.nodos for p in g.padres[v]]

"""
    ancestros(g, xs) -> Set{Symbol}

Los ancestros de los nodos `xs` (un nodo o varios), incluidos ellos mismos.
"""
function ancestros(g::DAG, xs)
    resultado = Set{Symbol}(xs isa Symbol ? [xs] : xs)
    pendientes = collect(resultado)
    while !isempty(pendientes)
        v = pop!(pendientes)
        for p in padres(g, v)
            p in resultado || (push!(resultado, p); push!(pendientes, p))
        end
    end
    return resultado
end

"""
    descendientes(g, xs) -> Set{Symbol}

Los descendientes de los nodos `xs`, incluidos ellos mismos.
"""
function descendientes(g::DAG, xs)
    resultado = Set{Symbol}(xs isa Symbol ? [xs] : xs)
    pendientes = collect(resultado)
    while !isempty(pendientes)
        v = pop!(pendientes)
        for h in hijos(g, v)
            h in resultado || (push!(resultado, h); push!(pendientes, h))
        end
    end
    return resultado
end

"""
    orden_topologico(g) -> Vector{Symbol}

Los nodos en un orden en que cada uno va después de sus padres (algoritmo de Kahn: se van
quitando los nodos sin padres pendientes). Si no se puede, el grafo tiene un ciclo: error.
"""
function orden_topologico(g::DAG)
    pendientes = Dict(v => length(g.padres[v]) for v in g.nodos)
    listos = [v for v in g.nodos if pendientes[v] == 0]
    orden = Symbol[]
    while !isempty(listos)
        v = popfirst!(listos)
        push!(orden, v)
        for h in g.nodos
            if v in g.padres[h]
                pendientes[h] -= 1
                pendientes[h] == 0 && push!(listos, h)
            end
        end
    end
    length(orden) == length(g.nodos) || error("El grafo tiene un ciclo: no es un DAG")
    return orden
end

"""
    quitar_aristas(g; salientes = Symbol[], entrantes = Symbol[]) -> DAG

Una copia del grafo sin las aristas que salen de los nodos `salientes` ni las que entran en
los nodos `entrantes`. Es lo que hace una intervención `do(X)` (quita las entrantes a `X`) y lo
que usan los criterios de identificación (quitar las salientes de `X` deja solo los caminos
por la puerta trasera).
"""
function quitar_aristas(g::DAG; salientes = Symbol[], entrantes = Symbol[])
    padres = Dict(v => (v in entrantes ? Symbol[] : [p for p in g.padres[v] if !(p in salientes)])
                  for v in g.nodos)
    return DAG(copy(g.nodos), padres)
end

function Base.show(io::IO, g::DAG)
    lista = join(["$a → $b" for (a, b) in aristas(g)], ", ")
    sueltos = [v for v in g.nodos if isempty(g.padres[v]) && isempty(hijos(g, v))]
    print(io, "DAG(", lista, isempty(sueltos) ? "" : "; sueltos: " * join(sueltos, ", "), ")")
end

"""
    ver_grafo(g)

Escribe el grafo nodo a nodo, con sus padres, en orden topológico.
"""
function ver_grafo(g::DAG; io::IO = stdout, latentes = Symbol[])
    for v in orden_topologico(g)
        marca = v in latentes ? " (no observada)" : ""
        ps = padres(g, v)
        println(io, "  ", v, marca, isempty(ps) ? "  (sin padres)" : "  ←  " * join(ps, ", "))
    end
end

# ─────────────────────────────────────────────────────────────────────────────
# d-separación
# ─────────────────────────────────────────────────────────────────────────────

conjunto(x::Symbol) = Set([x])
conjunto(xs) = Set{Symbol}(xs)

"""
    d_separados(g, X, Y, Z = Symbol[]) -> Bool

¿Están `X` e `Y` d-separados por `Z` en el DAG `g`? (`X`, `Y` y `Z`, un nodo o varios.)

Se usa el criterio del GRAFO MORAL ANCESTRAL (Lauritzen), equivalente a la definición por
caminos: (1) quedarse con los ancestros de `X ∪ Y ∪ Z`; (2) «casar» a los padres de cada nodo
(unirlos entre sí) y olvidar la dirección de las aristas; (3) quitar los nodos de `Z`.
`X` e `Y` están d-separados por `Z` si y solo si en ese grafo no dirigido no hay ningún
camino entre ellos.
"""
function d_separados(g::DAG, X, Y, Z = Symbol[])
    Xs, Ys, Zs = conjunto(X), conjunto(Y), conjunto(Z)
    # 1. El subgrafo ancestral
    A = ancestros(g, union(Xs, Ys, Zs))
    # 2. El grafo moral: aristas sin dirección entre padre e hijo y entre padres de un mismo hijo
    vecinos = Dict(v => Set{Symbol}() for v in A)
    for v in A
        ps = padres(g, v)
        for p in ps
            push!(vecinos[v], p); push!(vecinos[p], v)
        end
        for p in ps, q in ps
            p != q && push!(vecinos[p], q)
        end
    end
    # 3. Sin los nodos de Z, ¿hay un camino de X a Y?
    visitados = setdiff(Xs, Zs)
    pendientes = collect(visitados)
    while !isempty(pendientes)
        v = pop!(pendientes)
        v in Ys && return false
        for w in vecinos[v]
            if !(w in Zs) && !(w in visitados)
                push!(visitados, w); push!(pendientes, w)
            end
        end
    end
    return true
end

"""
    hay_camino_dirigido(g, x, y; evitando = Symbol[]) -> Bool

¿Hay un camino dirigido `x → … → y` que no pase por ningún nodo de `evitando`?
"""
function hay_camino_dirigido(g::DAG, x::Symbol, y::Symbol; evitando = Symbol[])
    visitados = Set([x])
    pendientes = [x]
    while !isempty(pendientes)
        v = pop!(pendientes)
        for h in hijos(g, v)
            h == y && return true
            if !(h in evitando) && !(h in visitados)
                push!(visitados, h); push!(pendientes, h)
            end
        end
    end
    return false
end

# ─────────────────────────────────────────────────────────────────────────────
# Criterios de identificación
# ─────────────────────────────────────────────────────────────────────────────

"""
    criterio_puerta_trasera(g, x, y, Z) -> Bool

¿Cumple `Z` el criterio de la puerta trasera para el par `(x, y)`?
1. Ningún nodo de `Z` es descendiente de `x`.
2. `Z` bloquea todos los caminos entre `x` e `y` que entran en `x`, es decir: `x` e `y` están
   d-separados por `Z` en el grafo sin las aristas que salen de `x`.
"""
function criterio_puerta_trasera(g::DAG, x::Symbol, y::Symbol, Z)
    isempty(intersect(conjunto(Z), descendientes(g, x))) || return false
    return d_separados(quitar_aristas(g; salientes = [x]), x, y, Z)
end

"""
    criterio_puerta_delantera(g, x, y, M) -> Bool

¿Cumple `M` el criterio de la puerta delantera para el par `(x, y)`?
1. `M` intercepta todos los caminos dirigidos de `x` a `y`.
2. No hay caminos por la puerta trasera de `x` a `M` abiertos (con el conjunto vacío).
3. Todos los caminos por la puerta trasera de `M` a `y` quedan bloqueados por `x`.
"""
function criterio_puerta_delantera(g::DAG, x::Symbol, y::Symbol, M)
    Ms = conjunto(M)
    isempty(Ms) && return false
    hay_camino_dirigido(g, x, y; evitando = Ms) && return false                  # 1
    d_separados(quitar_aristas(g; salientes = [x]), x, Ms) || return false       # 2
    for m in Ms                                                                  # 3
        d_separados(quitar_aristas(g; salientes = [m]), m, y, [x]) || return false
    end
    return true
end

"""
    es_instrumento(g, z, x, y) -> Bool

¿Es `z` una variable instrumental para el efecto de `x` sobre `y`?
1. `z` no es independiente de `x` (están d-conectadas).
2. `z` es independiente de todo lo que afecta a `y` sin pasar por `x`: `z` e `y` están
   d-separadas en el grafo sin las aristas que salen de `x`.
"""
es_instrumento(g::DAG, z::Symbol, x::Symbol, y::Symbol) =
    z != x && z != y && !d_separados(g, z, x) &&
    d_separados(quitar_aristas(g; salientes = [x]), z, y)

"""
    conjuntos_puerta_trasera(g, x, y, observadas) -> Vector{Vector{Symbol}}

Los conjuntos de ajuste MÍNIMOS (ninguno contiene a otro) que cumplen el criterio de la puerta
trasera, formados solo por variables observadas. Se buscan entre los subconjuntos de las
observadas que no son descendientes de `x`, de menor a mayor tamaño.
"""
function conjuntos_puerta_trasera(g::DAG, x::Symbol, y::Symbol, observadas)
    candidatas = [v for v in g.nodos if v in observadas && v != y && !(v in descendientes(g, x))]
    validos = Vector{Symbol}[]
    for Z in todos_los_subconjuntos(candidatas)
        any(V -> issubset(V, Z), validos) && continue      # ya hay uno más pequeño dentro
        criterio_puerta_trasera(g, x, y, Z) && push!(validos, Z)
    end
    return validos
end

"""
    conjuntos_puerta_delantera(g, x, y, observadas) -> Vector{Vector{Symbol}}

Los conjuntos mínimos de variables observadas que cumplen el criterio de la puerta delantera.
"""
function conjuntos_puerta_delantera(g::DAG, x::Symbol, y::Symbol, observadas)
    candidatas = [v for v in g.nodos if v in observadas && v != x && v != y]
    validos = Vector{Symbol}[]
    for M in todos_los_subconjuntos(candidatas)
        isempty(M) && continue
        any(V -> issubset(V, M), validos) && continue
        criterio_puerta_delantera(g, x, y, M) && push!(validos, M)
    end
    return validos
end

"""
    instrumentos(g, x, y, observadas) -> Vector{Symbol}

Las variables observadas que son instrumentos para el efecto de `x` sobre `y`.
"""
instrumentos(g::DAG, x::Symbol, y::Symbol, observadas) =
    [z for z in g.nodos if z in observadas && es_instrumento(g, z, x, y)]
