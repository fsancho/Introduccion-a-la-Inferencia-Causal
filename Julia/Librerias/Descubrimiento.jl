#=
Descubrimiento.jl — descubrimiento causal a partir de datos, con los tres algoritmos del texto:

    pc(datos; α = 0.05)       →  CPDAG  (basado en tests de independencia)
    ges(datos)                →  CPDAG  (búsqueda voraz con la puntuación BIC)
    fci(datos; α = 0.05)      →  PAG    (tests de independencia, admite variables ocultas)

Los tres devuelven un GRAFO MIXTO: entre dos nodos puede no haber arista o haber una con una
MARCA en cada extremo: cola (-), punta de flecha (>) o círculo (o, «no se sabe»). Así,

    A --> B   dirigida            A --- B   no dirigida (CPDAG)
    A o-> B   en un PAG           A <-> B   bidirigida: una causa común oculta
=#

# ─────────────────────────────────────────────────────────────────────────────
# Grafos mixtos
# ─────────────────────────────────────────────────────────────────────────────

const NADA = '.'
const COLA = '-'
const FLECHA = '>'
const CIRCULO = 'o'

"""
    GrafoMixto(nombres)

Un grafo con marcas en los extremos de las aristas: `marca[i, j]` es la marca que la arista
`i — j` tiene en el extremo de `j` (`NADA` si no hay arista). Empieza sin aristas.
"""
struct GrafoMixto
    nombres::Vector{Symbol}
    marca::Matrix{Char}
end
GrafoMixto(nombres::Vector{Symbol}) = GrafoMixto(nombres, fill(NADA, length(nombres), length(nombres)))
Base.copy(g::GrafoMixto) = GrafoMixto(copy(g.nombres), copy(g.marca))
nnodos(g::GrafoMixto) = length(g.nombres)

adyacentes(g::GrafoMixto, i, j) = g.marca[i, j] != NADA
adyacentes(g::GrafoMixto, i) = [j for j in 1:nnodos(g) if g.marca[i, j] != NADA]
poner_arista!(g::GrafoMixto, i, j, en_i::Char, en_j::Char) = (g.marca[j, i] = en_i; g.marca[i, j] = en_j; g)
quitar_arista!(g::GrafoMixto, i, j) = poner_arista!(g, i, j, NADA, NADA)

"¿Es `i → j`?"
dirigida(g::GrafoMixto, i, j) = g.marca[i, j] == FLECHA && g.marca[j, i] == COLA
"¿Es `i — j` (sin dirigir)?"
no_dirigida(g::GrafoMixto, i, j) = g.marca[i, j] == COLA && g.marca[j, i] == COLA
orientar!(g::GrafoMixto, i, j) = poner_arista!(g, i, j, COLA, FLECHA)      # i → j

padres(g::GrafoMixto, i) = [j for j in 1:nnodos(g) if dirigida(g, j, i)]
vecinos(g::GrafoMixto, i) = [j for j in 1:nnodos(g) if no_dirigida(g, i, j)]

function texto_arista(g::GrafoMixto, i, j)
    a, b = g.nombres[i], g.nombres[j]
    mi, mj = g.marca[j, i], g.marca[i, j]
    mi == FLECHA && mj == COLA && return "$b --> $a"
    izquierda = mi == FLECHA ? "<" : mi == CIRCULO ? "o" : "-"
    derecha = mj == FLECHA ? ">" : mj == CIRCULO ? "o" : "-"
    return "$a $(izquierda)-$(derecha) $b"
end

"""
    aristas_texto(g) -> Vector{String}

Las aristas del grafo mixto, escritas como `A --> B`, `A --- B`, `A o-> B`…
"""
aristas_texto(g::GrafoMixto) =
    [texto_arista(g, i, j) for i in 1:nnodos(g) for j in i+1:nnodos(g) if adyacentes(g, i, j)]

Base.show(io::IO, g::GrafoMixto) = print(io, join(aristas_texto(g), ",  "))
Base.show(io::IO, ::MIME"text/plain", g::GrafoMixto) =
    foreach(a -> println(io, "  ", a), aristas_texto(g))

"""
    GrafoMixto(dag::DAG) -> GrafoMixto

El DAG como grafo mixto (todas sus aristas dirigidas).
"""
function GrafoMixto(d::DAG)
    g = GrafoMixto(copy(d.nodos))
    indice = Dict(v => i for (i, v) in enumerate(d.nodos))
    for (a, b) in aristas(d)
        orientar!(g, indice[a], indice[b])
    end
    return g
end

# ─────────────────────────────────────────────────────────────────────────────
# Algoritmo PC
# ─────────────────────────────────────────────────────────────────────────────

"""
    buscar_esqueleto(n, test, α) -> (adyacencia, separadores)

Fase de ELIMINACIÓN DE ARISTAS de PC (en su versión estable, PC-stable). Se parte del grafo
completo y, para tamaños `ℓ = 0, 1, 2…` de conjunto condicionante, se prueba cada arista
`X — Y` con los subconjuntos `S` de tamaño `ℓ` de los adyacentes de `X` (sin `Y`), y también
desde el lado de `Y`: si el test no rechaza `X ⫫ Y | S` (p-valor > α), la arista se quitará y
`S` es un separador. Las aristas se quitan al ACABAR cada tamaño, para que el resultado no
dependa del orden de las variables. Como separador de `(X, Y)` se guarda la unión de todos los
encontrados en ese tamaño (lo mismo que hace causal-learn).
"""
function buscar_esqueleto(n::Int, test, α::Real)
    adyacencia = trues(n, n)
    for i in 1:n
        adyacencia[i, i] = false
    end
    separadores = Dict{Tuple{Int,Int},Vector{Int}}()
    ℓ = 0
    while ℓ <= maximum(sum(adyacencia; dims = 2)) - 1
        quitar = Set{Tuple{Int,Int}}()
        for i in 1:n, j in findall(adyacencia[i, :])
            candidatos = setdiff(findall(adyacencia[i, :]), [j])
            length(candidatos) >= ℓ || continue
            for S in subconjuntos(candidatos, ℓ)
                if test(i, j, S) > α
                    push!(quitar, (min(i, j), max(i, j)))
                    union!(get!(separadores, (min(i, j), max(i, j)), Int[]), S)
                end
            end
        end
        for (i, j) in quitar
            adyacencia[i, j] = adyacencia[j, i] = false
            separadores[(j, i)] = separadores[(i, j)]
        end
        ℓ += 1
    end
    return adyacencia, separadores
end

"""
    v_estructuras(adyacencia, separadores) -> Vector{Tuple{Int,Int,Int}}

Los tripletes `X — Z — Y` con `X` e `Y` no adyacentes y `Z` fuera del separador de `(X, Y)`:
se orientan como v-estructuras, `X → Z ← Y`.
"""
function v_estructuras(adyacencia, separadores)
    n = size(adyacencia, 1)
    resultado = Tuple{Int,Int,Int}[]
    for z in 1:n, x in 1:n, y in x+1:n           # el nodo central, z, primero
        if adyacencia[x, z] && adyacencia[y, z] && !adyacencia[x, y] &&
           !(z in get(separadores, (x, y), Int[]))
            push!(resultado, (x, z, y))
        end
    end
    return resultado
end

"""
    es_ancestro(g, a, b) -> Bool

¿Hay un camino dirigido `a → … → b` en el grafo mixto?
"""
function es_ancestro(g::GrafoMixto, a::Int, b::Int)
    visitados = Set([a])
    pendientes = [a]
    while !isempty(pendientes)
        v = pop!(pendientes)
        v == b && return true
        for w in 1:nnodos(g)
            if dirigida(g, v, w) && !(w in visitados)
                push!(visitados, w); push!(pendientes, w)
            end
        end
    end
    return false
end

"""
    reglas_de_meek!(g) -> GrafoMixto

Orienta las aristas no dirigidas de un PDAG que se deducen de las ya orientadas, aplicando hasta
que no cambia nada las reglas de Meek (con R1–R3 basta cuando no hay conocimiento a priori):

- R1: `a → b — c`, con `a` y `c` no adyacentes  ⇒  `b → c` (si no, `a → b ← c` sería una
  v-estructura nueva);
- R2: `a → b → c` y `a — c`  ⇒  `a → c` (si no, habría un ciclo);
- R3: `a — b`, `a — c → b`, `a — d → b`, con `c` y `d` no adyacentes  ⇒  `a → b`.

Nunca se orienta `a → b` si `b` ya es ancestro de `a` (con datos finitos, las v-estructuras
pueden no ser coherentes, y eso crearía un ciclo).
"""
function reglas_de_meek!(g::GrafoMixto)
    n = nnodos(g)
    function orientar_si_se_puede!(a, b)
        es_ancestro(g, b, a) && return false
        orientar!(g, a, b)
        return true
    end
    cambia = true
    while cambia
        cambia = false
        # R1
        for b in 1:n, a in 1:n, c in 1:n
            if dirigida(g, a, b) && no_dirigida(g, b, c) && a != c && !adyacentes(g, a, c)
                orientar_si_se_puede!(b, c) && (cambia = true)
            end
        end
        # R2
        for a in 1:n, b in 1:n, c in 1:n
            if dirigida(g, a, b) && dirigida(g, b, c) && no_dirigida(g, a, c)
                orientar_si_se_puede!(a, c) && (cambia = true)
            end
        end
        # R3
        for a in 1:n, b in 1:n
            no_dirigida(g, a, b) || continue
            cs = [c for c in 1:n if no_dirigida(g, a, c) && dirigida(g, c, b)]
            if any(!adyacentes(g, c, d) for c in cs for d in cs if c < d)
                orientar_si_se_puede!(a, b) && (cambia = true)
            end
        end
    end
    return g
end

"""
    pc(datos; α = 0.05, test = TestFisherZ(datos)) -> GrafoMixto

El algoritmo PC: (1) grafo completo; (2) eliminación de aristas con tests de independencia
condicional (`buscar_esqueleto`); (3) orientación de las v-estructuras; (4) reglas de Meek.
Devuelve el CPDAG. `test(i, j, S)` da el p-valor de `i ⫫ j | S` (índices de columna); por
defecto, el test Z de Fisher.

Si dos v-estructuras piden orientar una misma arista en sentidos opuestos (un CONFLICTO, que
con datos finitos puede pasar), se respetan los colisionadores ya orientados: `x → z ← y` solo
se orienta si ninguna de sus dos aristas sale ya de `z`.
"""
function pc(datos::NamedTuple; α::Real = 0.05, test = TestFisherZ(datos))
    nombres = columnas(datos)
    adyacencia, separadores = buscar_esqueleto(length(nombres), test, α)
    g = GrafoMixto(nombres)
    for i in eachindex(nombres), j in i+1:length(nombres)
        adyacencia[i, j] && poner_arista!(g, i, j, COLA, COLA)
    end
    for (x, z, y) in v_estructuras(adyacencia, separadores)
        if !dirigida(g, z, x) && !dirigida(g, z, y)
            orientar!(g, x, z); orientar!(g, y, z)
        end
    end
    return reglas_de_meek!(g)
end

# ─────────────────────────────────────────────────────────────────────────────
# Del DAG al CPDAG y vuelta
# ─────────────────────────────────────────────────────────────────────────────

"""
    cpdag(g) -> GrafoMixto

El CPDAG de la clase de equivalencia de un DAG (dado como `DAG` o como grafo mixto con todas
sus aristas dirigidas): el esqueleto, con dirección solo en las v-estructuras y en lo que de
ellas deducen las reglas de Meek.
"""
cpdag(d::DAG) = cpdag(GrafoMixto(d))
function cpdag(d::GrafoMixto)
    n = nnodos(d)
    g = GrafoMixto(copy(d.nombres))
    for i in 1:n, j in i+1:n
        adyacentes(d, i, j) && poner_arista!(g, i, j, COLA, COLA)
    end
    for z in 1:n, x in 1:n, y in x+1:n
        if dirigida(d, x, z) && dirigida(d, y, z) && !adyacentes(d, x, y)
            orientar!(g, x, z); orientar!(g, y, z)
        end
    end
    return reglas_de_meek!(g)
end

"""
    extension_dag(g) -> GrafoMixto

Un DAG de la clase de un PDAG (algoritmo de Dor y Tarsi): se busca un nodo `x` sin aristas que
salgan de él cuyos vecinos no dirigidos sean adyacentes a todos los demás adyacentes de `x`; se
orientan hacia `x` sus aristas no dirigidas y se quita `x`; y así hasta acabar.
"""
function extension_dag(g::GrafoMixto)
    resultado = copy(g)
    trabajo = copy(g)
    quedan = Set(1:nnodos(g))
    while !isempty(quedan)
        encontrado = false
        for x in quedan
            any(y -> dirigida(trabajo, x, y), quedan) && continue        # tiene hijos
            ady = [y for y in quedan if adyacentes(trabajo, x, y)]
            vec = [y for y in ady if no_dirigida(trabajo, x, y)]
            all(y -> all(z -> z == y || adyacentes(trabajo, y, z), ady), vec) || continue
            for y in vec
                orientar!(resultado, y, x)
            end
            for y in ady
                quitar_arista!(trabajo, x, y)
            end
            delete!(quedan, x)
            encontrado = true
            break
        end
        encontrado || error("El PDAG no tiene ninguna extensión a un DAG")
    end
    return resultado
end

# ─────────────────────────────────────────────────────────────────────────────
# Algoritmo GES
# ─────────────────────────────────────────────────────────────────────────────

"""
    PuntuacionBIC(datos; penalizacion = 1)

La puntuación BIC de un DAG gaussiano, que se descompone en una puntuación local por nodo:
`s(x, padres) = -n/2 · log σ̂²(x | padres) - penalizacion · |padres| · log(n)/2`, donde `σ̂²` es
la varianza residual de la regresión lineal de `x` sobre sus padres. Guarda las ya calculadas.
"""
struct PuntuacionBIC
    Σ::Matrix{Float64}
    n::Int
    penalizacion::Float64
    memoria::Dict{Tuple{Int,Vector{Int}},Float64}
end
PuntuacionBIC(datos::NamedTuple; penalizacion::Real = 1) =
    PuntuacionBIC(cov(matriz(datos); corrected = false), filas(datos), penalizacion, Dict())

function (s::PuntuacionBIC)(x::Int, P)
    P = sort(collect(P))
    get!(s.memoria, (x, P)) do
        σ² = isempty(P) ? s.Σ[x, x] : s.Σ[x, x] - s.Σ[x, P]' * (s.Σ[P, P] \ s.Σ[P, x])
        -s.n / 2 * log(σ²) - s.penalizacion * length(P) * log(s.n) / 2
    end
end

"""
    puntuacion(s, g) -> Float64

La puntuación de un DAG (o de cualquier DAG de la clase de un CPDAG): la suma de las locales.
"""
function puntuacion(s::PuntuacionBIC, g::GrafoMixto)
    d = extension_dag(g)
    return sum(s(x, padres(d, x)) for x in 1:nnodos(d))
end

es_clique(g::GrafoMixto, V) = all(adyacentes(g, a, b) for a in V for b in V if a < b)

"""
    hay_camino_semidirigido(g, desde, hasta, bloqueo) -> Bool

¿Hay un camino de `desde` a `hasta` cuyas aristas sean no dirigidas o dirigidas hacia delante,
sin pasar por los nodos de `bloqueo`?
"""
function hay_camino_semidirigido(g::GrafoMixto, desde, hasta, bloqueo)
    visitados = Set([desde])
    pendientes = [desde]
    while !isempty(pendientes)
        v = pop!(pendientes)
        for w in 1:nnodos(g)
            (dirigida(g, v, w) || no_dirigida(g, v, w)) || continue
            w == hasta && return true
            if !(w in visitados) && !(w in bloqueo)
                push!(visitados, w); push!(pendientes, w)
            end
        end
    end
    return false
end

"""
    mejor_insercion(g, s) -> (mejora, x, y, T)

La mejor operación `Insertar(x, y, T)` de la fase hacia delante de GES (Chickering, 2002):
añadir `x → y` (con `x`, `y` no adyacentes) y orientar `t → y` para los `t` de `T`, un
subconjunto de los vecinos de `y` no adyacentes a `x`. Es válida si `NA ∪ T` es un clique
(`NA`: vecinos de `y` adyacentes a `x`) y todo camino semidirigido de `y` a `x` pasa por él.
La mejora es `s(y, NA ∪ T ∪ Pa(y) ∪ {x}) - s(y, NA ∪ T ∪ Pa(y))`.
"""
function mejor_insercion(g::GrafoMixto, s)
    mejor = (0.0, 0, 0, Int[])
    for x in 1:nnodos(g), y in 1:nnodos(g)
        (x == y || adyacentes(g, x, y)) && continue
        NA = [t for t in vecinos(g, y) if adyacentes(g, t, x)]
        T0 = [t for t in vecinos(g, y) if !adyacentes(g, t, x)]
        for T in todos_los_subconjuntos(T0)
            NAT = [NA; T]
            es_clique(g, NAT) || continue
            hay_camino_semidirigido(g, y, x, NAT) && continue
            base = [NAT; padres(g, y)]
            mejora = s(y, [base; x]) - s(y, base)
            mejora > mejor[1] && (mejor = (mejora, x, y, T))
        end
    end
    return mejor
end

"""
    mejor_borrado(g, s) -> (mejora, x, y, H)

La mejor operación `Borrar(x, y, H)` de la fase hacia atrás: quitar la arista `x — y` o `x → y`
y orientar `y → h` (y `x → h`, si era no dirigida) para los `h` de `H`, un subconjunto de `NA`.
Es válida si `NA ∖ H` es un clique. La mejora es
`s(y, (NA ∖ H) ∪ Pa(y) ∖ {x}) - s(y, (NA ∖ H) ∪ Pa(y) ∪ {x})`.
"""
function mejor_borrado(g::GrafoMixto, s)
    mejor = (0.0, 0, 0, Int[])
    for x in 1:nnodos(g), y in 1:nnodos(g)
        (dirigida(g, x, y) || no_dirigida(g, x, y)) || continue
        NA = [t for t in vecinos(g, y) if adyacentes(g, t, x)]
        for H in todos_los_subconjuntos(NA)
            resto = setdiff(NA, H)
            es_clique(g, resto) || continue
            base = [resto; setdiff(padres(g, y), [x])]
            mejora = s(y, base) - s(y, [base; x])
            mejora > mejor[1] && (mejor = (mejora, x, y, H))
        end
    end
    return mejor
end

"""
    ges(datos; puntuacion = PuntuacionBIC(datos), traza = false) -> GrafoMixto

El algoritmo GES: desde el grafo vacío, (1) fase HACIA DELANTE: mientras alguna inserción de
una arista mejore la puntuación, se hace la mejor y se vuelve al CPDAG de la nueva clase;
(2) fase HACIA ATRÁS: lo mismo con los borrados. Devuelve el CPDAG final. Con `traza = true`
escribe cada paso.
"""
function ges(datos::NamedTuple; puntuacion = PuntuacionBIC(datos), traza::Bool = false)
    g = GrafoMixto(columnas(datos))
    nombre(i) = g.nombres[i]
    while true                                   # fase hacia delante
        mejora, x, y, T = mejor_insercion(g, puntuacion)
        mejora > 0 || break
        orientar!(g, x, y)
        foreach(t -> orientar!(g, t, y), T)
        g = cpdag(extension_dag(g))
        traza && println("  + Insertar($(nombre(x)), $(nombre(y))",
                         isempty(T) ? "" : ", T = {$(join(nombre.(T), ", "))}",
                         ")   mejora ", round(mejora; digits = 2), "   →  ", g)
    end
    while true                                   # fase hacia atrás
        mejora, x, y, H = mejor_borrado(g, puntuacion)
        mejora > 0 || break
        quitar_arista!(g, x, y)
        for h in H
            orientar!(g, y, h)
            no_dirigida(g, x, h) && orientar!(g, x, h)
        end
        g = cpdag(extension_dag(g))
        traza && println("  − Borrar($(nombre(x)), $(nombre(y))",
                         isempty(H) ? "" : ", H = {$(join(nombre.(H), ", "))}",
                         ")   mejora ", round(mejora; digits = 2), "   →  ", g)
    end
    return g
end

# ─────────────────────────────────────────────────────────────────────────────
# Algoritmo FCI
# ─────────────────────────────────────────────────────────────────────────────

"""
    posible_ancestro(g, v, x) -> Bool

¿Puede `v` ser ancestro de `x`? Es decir: ¿hay un camino potencialmente dirigido de `v` a `x`
(sin punta de flecha hacia atrás ni cola hacia delante en ninguna arista)?
"""
function posible_ancestro(g::GrafoMixto, v::Int, x::Int)
    v == x && return true
    visitados = Set([v])
    pendientes = [v]
    while !isempty(pendientes)
        a = pop!(pendientes)
        for b in adyacentes(g, a)
            pot_dirigida(g, a, b) || continue
            b == x && return true
            b in visitados || (push!(visitados, b); push!(pendientes, b))
        end
    end
    return false
end

"""
    possible_d_sep(g, x, y) -> Vector{Int}

Possible-D-SEP(x, y): los nodos `v` a los que llega desde `x`, sin pasar por `y`, un camino en
el que cada nodo intermedio `b` (con vecinos `a` y `c` en el camino) es un colisionador
(`a *→ b ←* c`) o forma un triángulo con `a` y `c`. Entre ellos están los posibles separadores
de `x` e `y`. Como basta buscar separadores entre los POSIBLES ANCESTROS de `x` o de `y`, solo
se guardan los nodos que pueden serlo (los adyacentes de `x`, siempre).
"""
function possible_d_sep(g::GrafoMixto, x::Int, y::Int)
    resultado = Set{Int}()
    visitados = Set{Tuple{Int,Int}}()
    pendientes = Tuple{Int,Int}[]
    for b in adyacentes(g, x)
        b == y && continue
        push!(resultado, b); push!(visitados, (x, b)); push!(pendientes, (x, b))
    end
    while !isempty(pendientes)
        a, b = pop!(pendientes)
        for c in adyacentes(g, b)
            (c == a || c == x || c == y || (b, c) in visitados) && continue
            colisionador = g.marca[a, b] == FLECHA && g.marca[c, b] == FLECHA
            if colisionador || adyacentes(g, a, c)
                push!(visitados, (b, c)); push!(pendientes, (b, c))
                (posible_ancestro(g, c, x) || posible_ancestro(g, c, y)) && push!(resultado, c)
            end
        end
    end
    return sort(collect(resultado))
end

function orientar_v_estructuras_pag!(g::GrafoMixto, separadores)
    n = nnodos(g)
    for z in 1:n, x in 1:n, y in x+1:n
        if adyacentes(g, x, z) && adyacentes(g, y, z) && !adyacentes(g, x, y) &&
           !(z in get(separadores, (x, y), Int[]))
            g.marca[x, z] = FLECHA          # x *→ z ←* y
            g.marca[y, z] = FLECHA
        end
    end
end

# Las reglas de Zhang (2008). Notación: «*» es cualquier marca.

"¿Es la arista `a — b` «potencialmente dirigida» de `a` a `b` (sin flecha en `a` ni cola en `b`)?"
pot_dirigida(g, a, b) = adyacentes(g, a, b) && g.marca[b, a] != FLECHA && g.marca[a, b] != COLA

"""
    camino_pd_no_cubierto(g, camino, fin) -> Bool

¿Se puede alargar `camino` hasta `fin` con un camino potencialmente dirigido y NO CUBIERTO
(cada dos nodos a distancia dos en el camino, no adyacentes)?
"""
function camino_pd_no_cubierto(g::GrafoMixto, camino::Vector{Int}, fin::Int)
    actual = camino[end]
    actual == fin && return true
    for w in adyacentes(g, actual)
        (w in camino || !pot_dirigida(g, actual, w)) && continue
        length(camino) >= 2 && adyacentes(g, camino[end-1], w) && continue
        camino_pd_no_cubierto(g, [camino; w], fin) && return true
    end
    return false
end

"""
    camino_discriminante(g, b, c) -> Union{Nothing,Tuple{Int,Int}}

Busca un camino discriminante `⟨θ, …, a, b, c⟩` para `b`: `θ` no adyacente a `c`, y cada nodo
entre `θ` y `b` es un colisionador en el camino y padre de `c`. Devuelve `(θ, a)` o `nothing`.
"""
function camino_discriminante(g::GrafoMixto, b::Int, c::Int)
    for a in adyacentes(g, b)
        (a != c && g.marca[b, a] == FLECHA && dirigida(g, a, c)) || continue
        r = extender_discriminante(g, [b, a], c)
        r === nothing || return (r, a)
    end
    return nothing
end
function extender_discriminante(g::GrafoMixto, camino::Vector{Int}, c::Int)
    actual = camino[end]
    for w in adyacentes(g, actual)
        (w in camino || w == c || g.marca[w, actual] != FLECHA) && continue
        adyacentes(g, w, c) || return w                       # θ encontrado
        if g.marca[actual, w] == FLECHA && dirigida(g, w, c)  # w, colisionador y padre de c
            r = extender_discriminante(g, [camino; w], c)
            r === nothing || return r
        end
    end
    return nothing
end

"""
    reglas_de_zhang!(g, separadores) -> GrafoMixto

Aplica, hasta que no cambia nada, las reglas de orientación de FCI (Zhang, 2008), sin las de
sesgo de selección (R5–R7):

- R1: `a *→ b o—* c`, `a`, `c` no adyacentes  ⇒  `b → c`;
- R2: `a → b *→ c` o `a *→ b → c`, y `a *—o c`  ⇒  `a *→ c`;
- R3: `a *→ b ←* c`, `a *—o d o—* c`, `a`, `c` no adyacentes, `d *—o b`  ⇒  `d *→ b`;
- R4: camino discriminante `⟨θ, …, a, b, c⟩` y `b o—* c`: si `b` está en el separador de
  `(θ, c)`, `b → c`; si no, `a ↔ b ↔ c`;
- R8: `a → b → c` o `a —o b → c`, y `a o→ c`  ⇒  `a → c`;
- R9: `a o→ c` y un camino potencialmente dirigido no cubierto `⟨a, b, …, c⟩` con `b` y `c`
  no adyacentes  ⇒  `a → c`;
- R10: `a o→ c`, `b → c ← d`, y caminos potencialmente dirigidos no cubiertos de `a` a `b` y
  de `a` a `d` que empiezan por nodos `μ ≠ ω` no adyacentes  ⇒  `a → c`.
"""
function reglas_de_zhang!(g::GrafoMixto, separadores)
    n = nnodos(g)
    cambia = true
    while cambia
        cambia = false
        for a in 1:n, b in adyacentes(g, a), c in adyacentes(g, b)
            c == a && continue
            # R1
            if g.marca[a, b] == FLECHA && g.marca[c, b] == CIRCULO && !adyacentes(g, a, c)
                poner_arista!(g, b, c, COLA, FLECHA); cambia = true
            end
            # R2
            if adyacentes(g, a, c) && g.marca[a, c] == CIRCULO &&
               ((dirigida(g, a, b) && g.marca[b, c] == FLECHA) ||
                (g.marca[a, b] == FLECHA && dirigida(g, b, c)))
                g.marca[a, c] = FLECHA; cambia = true
            end
        end
        # R3
        for b in 1:n, d in adyacentes(g, b)
            g.marca[d, b] == CIRCULO || continue
            as = [a for a in adyacentes(g, b) if a != d && g.marca[a, b] == FLECHA &&
                  adyacentes(g, a, d) && g.marca[a, d] == CIRCULO]
            if any(!adyacentes(g, a, c) for a in as for c in as if a < c)
                g.marca[d, b] = FLECHA; cambia = true
            end
        end
        # R4
        for b in 1:n, c in adyacentes(g, b)
            g.marca[c, b] == CIRCULO || continue
            r = camino_discriminante(g, b, c)
            r === nothing && continue
            θ, a = r
            if b in get(separadores, (θ, c), Int[])
                poner_arista!(g, b, c, COLA, FLECHA)
            else
                poner_arista!(g, a, b, FLECHA, FLECHA)
                poner_arista!(g, b, c, FLECHA, FLECHA)
            end
            cambia = true
        end
        # R8, R9 y R10: aristas a o→ c
        for a in 1:n, c in adyacentes(g, a)
            (g.marca[a, c] == FLECHA && g.marca[c, a] == CIRCULO) || continue
            orientar = false
            # R8
            for b in adyacentes(g, a)
                if dirigida(g, b, c) &&
                   (dirigida(g, a, b) || (g.marca[a, b] == CIRCULO && g.marca[b, a] == COLA))
                    orientar = true
                end
            end
            # R9
            if !orientar
                for b in adyacentes(g, a)
                    (b != c && !adyacentes(g, b, c) && pot_dirigida(g, a, b)) || continue
                    if camino_pd_no_cubierto(g, [a, b], c)
                        orientar = true; break
                    end
                end
            end
            # R10
            if !orientar
                ps = [p for p in adyacentes(g, c) if p != a && dirigida(g, p, c)]
                for β in ps, θ in ps
                    β < θ || continue
                    for μ in adyacentes(g, a), ω in adyacentes(g, a)
                        (μ != ω && μ != c && ω != c && !adyacentes(g, μ, ω)) || continue
                        (pot_dirigida(g, a, μ) && pot_dirigida(g, a, ω)) || continue
                        if camino_pd_no_cubierto(g, [a, μ], β) && camino_pd_no_cubierto(g, [a, ω], θ)
                            orientar = true
                        end
                    end
                end
            end
            if orientar
                g.marca[c, a] = COLA; cambia = true
            end
        end
    end
    return g
end

"""
    fci(datos; α = 0.05, test = TestFisherZ(datos)) -> GrafoMixto

El algoritmo FCI: (1) el esqueleto como en PC; (2) se orientan las v-estructuras con marcas
de círculo en lo demás; (3) para cada arista `x — y` que queda, se vuelve a buscar un separador
entre los subconjuntos de Possible-D-SEP(x, y) y de Possible-D-SEP(y, x);
(4) se borran las marcas, se vuelven a orientar las v-estructuras y se aplican las reglas de
Zhang. Devuelve el PAG: una arista `A <-> B` indica una causa común no observada; `A o-> B`,
que `B` no causa `A` pero no se sabe si `A` causa `B` o tienen una causa común oculta.
"""
function fci(datos::NamedTuple; α::Real = 0.05, test = TestFisherZ(datos))
    nombres = columnas(datos)
    n = length(nombres)
    adyacencia, separadores = buscar_esqueleto(n, test, α)
    g = GrafoMixto(nombres)
    for i in 1:n, j in i+1:n
        adyacencia[i, j] && poner_arista!(g, i, j, CIRCULO, CIRCULO)
    end
    orientar_v_estructuras_pag!(g, separadores)
    # Separadores entre los Possible-D-SEP de cada arista (desde sus dos extremos)
    for x in 1:n, y in 1:n
        (x != y && adyacentes(g, x, y)) || continue
        for (a, b) in ((x, y), (y, x))
            adyacentes(g, x, y) || break
            candidatos = possible_d_sep(g, a, b)
            for ℓ in 0:length(candidatos), S in subconjuntos(candidatos, ℓ)
                if test(x, y, S) > α
                    quitar_arista!(g, x, y)
                    separadores[(x, y)] = separadores[(y, x)] = S
                    break
                end
            end
        end
    end
    # Reorientar
    for i in 1:n, j in i+1:n
        adyacentes(g, i, j) && poner_arista!(g, i, j, CIRCULO, CIRCULO)
    end
    orientar_v_estructuras_pag!(g, separadores)
    return reglas_de_zhang!(g, separadores)
end

# ─────────────────────────────────────────────────────────────────────────────
# Tests de independencia «oráculo» (para comprobar los algoritmos)
# ─────────────────────────────────────────────────────────────────────────────

"""
    TestOraculo(dag, observadas)

Un test de independencia «perfecto», que responde con la d-separación en el DAG verdadero
(p-valor 1 si `i ⫫ j | S`, 0 si no). Con él, PC y FCI dan exactamente el CPDAG o el PAG de la
estructura: sirve para comprobarlos sin el ruido de una muestra.
"""
struct TestOraculo
    dag::DAG
    observadas::Vector{Symbol}
end
(t::TestOraculo)(i::Int, j::Int, S) =
    d_separados(t.dag, t.observadas[i], t.observadas[j], t.observadas[collect(S)]) ? 1.0 : 0.0

"""
    tabla_vacia_de(nombres) -> NamedTuple

Una tabla sin filas con esas columnas: para llamar a `pc` o `fci` con un `TestOraculo`.
"""
tabla_vacia_de(nombres) = NamedTuple{Tuple(nombres)}(Tuple(Float64[] for _ in nombres))
