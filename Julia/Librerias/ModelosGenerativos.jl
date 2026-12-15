#=
ModelosGenerativos.jl — modelos causales GENERATIVOS sobre un grafo: cada variable tiene un
MECANISMO causal que la genera a partir de sus padres y de un ruido propio. Con ellos se puede
muestrear la distribución observacional, la intervencional (cambiando mecanismos) y, si los
mecanismos son invertibles, calcular contrafactuales. (Lo que hace el módulo gcm de DoWhy.)

    mcp = ModeloCausalProbabilistico(grafo)
    asignar_mecanismos!(mcp, datos)                 # o asignar_mecanismo!(mcp, :X, …)
    ajustar!(mcp, datos)
    muestras_intervencionales(mcp, Dict(:X => x -> x + 4), 1000)

Mecanismos:
- `DistribucionEmpirica()`: para un nodo sin padres, muestrea sus valores observados.
- `RuidoAditivo(regresor)`: `X = f(padres) + N`, con `f` aprendida por un regresor
  (`RegresorLineal()`, `RegresorPolinomico(g)`) y el ruido `N` independiente de los padres,
  muestreado de los residuos. Es INVERTIBLE: `N = X - f(padres)`.
- `ClasificadorLogistico()`: para una variable binaria, `P(X = 1 | padres)` logística.
=#

# ─────────────────────────────────────────────────────────────────────────────
# Regresores
# ─────────────────────────────────────────────────────────────────────────────

abstract type Regresor end

"""
    RegresorLineal()

`f(padres) = b₀ + Σ bᵢ padreᵢ`, por mínimos cuadrados.
"""
mutable struct RegresorLineal <: Regresor
    b::Vector{Float64}
    RegresorLineal() = new(Float64[])
end

"""
    RegresorPolinomico(grado)

`f(padres) = b₀ + Σᵢ Σₖ bᵢₖ padreᵢᵏ` (potencias de cada padre hasta `grado`, sin productos),
por mínimos cuadrados.
"""
mutable struct RegresorPolinomico <: Regresor
    grado::Int
    b::Vector{Float64}
    RegresorPolinomico(grado::Int = 2) = new(grado, Float64[])
end

caracteristicas(::RegresorLineal, P) = hcat(ones(size(P, 1)), P)
caracteristicas(r::RegresorPolinomico, P) =
    hcat(ones(size(P, 1)), [P .^ k for k in 1:r.grado]...)

function ajustar!(r::Regresor, P::AbstractMatrix, x::AbstractVector)
    r.b = caracteristicas(r, P) \ x
    return r
end
predecir(r::Regresor, P::AbstractMatrix) = caracteristicas(r, P) * r.b

Base.show(io::IO, ::RegresorLineal) = print(io, "regresión lineal")
Base.show(io::IO, r::RegresorPolinomico) = print(io, "regresión polinómica de grado ", r.grado)

# ─────────────────────────────────────────────────────────────────────────────
# Mecanismos causales
# ─────────────────────────────────────────────────────────────────────────────

abstract type Mecanismo end

"""
    DistribucionEmpirica()

Mecanismo de un nodo raíz: sus valores se muestrean (con reemplazamiento) de los observados.
"""
mutable struct DistribucionEmpirica <: Mecanismo
    valores::Vector{Float64}
    DistribucionEmpirica() = new(Float64[])
end

"""
    RuidoAditivo(regresor = RegresorLineal())

Modelo de ruido aditivo (ANM): `X = f(padres) + N`. El ruido se muestrea de los residuos.
"""
mutable struct RuidoAditivo <: Mecanismo
    regresor::Regresor
    residuos::Vector{Float64}
    RuidoAditivo(regresor::Regresor = RegresorLineal()) = new(regresor, Float64[])
end

"""
    ClasificadorLogistico()

Mecanismo de una variable binaria: `P(X = 1 | padres) = 1 / (1 + exp(-(b₀ + b·padres)))`.
No es invertible.
"""
mutable struct ClasificadorLogistico <: Mecanismo
    b::Vector{Float64}
    ClasificadorLogistico() = new(Float64[])
end

Base.show(io::IO, ::DistribucionEmpirica) = print(io, "distribución empírica")
Base.show(io::IO, m::RuidoAditivo) = print(io, "ruido aditivo con ", m.regresor)
Base.show(io::IO, ::ClasificadorLogistico) = print(io, "clasificador logístico")

ajustar!(m::DistribucionEmpirica, P, x) = (m.valores = Float64.(x); m)
function ajustar!(m::RuidoAditivo, P, x)
    ajustar!(m.regresor, P, x)
    m.residuos = x .- predecir(m.regresor, P)
    return m
end
ajustar!(m::ClasificadorLogistico, P, x) = (m.b = regresion_logistica(P, Float64.(x)); m)

"""
    generar(mecanismo, P, rng) -> Vector{Float64}

Valores nuevos del nodo para las filas de `P` (los valores de sus padres, una columna por padre).
"""
generar(m::DistribucionEmpirica, P, rng) = rand(rng, m.valores, size(P, 1))
generar(m::RuidoAditivo, P, rng) = predecir(m.regresor, P) .+ rand(rng, m.residuos, size(P, 1))
generar(m::ClasificadorLogistico, P, rng) =
    Float64.(rand(rng, size(P, 1)) .< σ_logistica.(hcat(ones(size(P, 1)), P) * m.b))

"""
    ruido(mecanismo, P, x) -> Vector{Float64}

El ruido que, con los padres `P`, produjo los valores `x`: `N = x - f(P)`. Solo para
mecanismos invertibles (el de un nodo raíz es su propio valor).
"""
ruido(::DistribucionEmpirica, P, x) = Float64.(x)
ruido(m::RuidoAditivo, P, x) = x .- predecir(m.regresor, P)
ruido(::ClasificadorLogistico, P, x) = error("Un clasificador logístico no es invertible")

"""
    con_ruido(mecanismo, P, N) -> Vector{Float64}

Los valores que produce el mecanismo con los padres `P` y el ruido `N` dados.
"""
con_ruido(::DistribucionEmpirica, P, N) = N
con_ruido(m::RuidoAditivo, P, N) = predecir(m.regresor, P) .+ N

# ─────────────────────────────────────────────────────────────────────────────
# El modelo causal generativo
# ─────────────────────────────────────────────────────────────────────────────

"""
    ModeloGenerativo

Un grafo con un mecanismo causal por nodo. Se crea con `ModeloCausalProbabilistico(g)` (para
intervenciones) o `ModeloCausalEstructuralInvertible(g)` (también para contrafactuales: todos
sus mecanismos deben ser invertibles).
"""
struct ModeloGenerativo
    grafo::DAG
    mecanismos::Dict{Symbol,Mecanismo}
    invertible::Bool
end

"""
    ModeloCausalProbabilistico(grafo) -> ModeloGenerativo

Un modelo causal probabilístico (PCM): para muestrear distribuciones observacionales e
intervencionales.
"""
ModeloCausalProbabilistico(g::DAG) = ModeloGenerativo(g, Dict{Symbol,Mecanismo}(), false)

"""
    ModeloCausalEstructuralInvertible(grafo) -> ModeloGenerativo

Un SCM invertible: además de intervenciones, permite contrafactuales, porque de cada
observación se puede recuperar el ruido de cada variable.
"""
ModeloCausalEstructuralInvertible(g::DAG) = ModeloGenerativo(g, Dict{Symbol,Mecanismo}(), true)

"""
    asignar_mecanismo!(modelo, nodo, mecanismo)

Fija el mecanismo causal de un nodo.
"""
function asignar_mecanismo!(m::ModeloGenerativo, nodo::Symbol, mec::Mecanismo)
    m.invertible && mec isa ClasificadorLogistico &&
        error("Un SCM invertible no admite el mecanismo $mec para $nodo")
    m.mecanismos[nodo] = mec
    return m
end

valores_padres(m::ModeloGenerativo, datos, nodo) = matriz(datos, padres(m.grafo, nodo))

"""
    asignar_mecanismos!(modelo, datos; proporcion_prueba = 0.3) -> nothing

Elige un mecanismo para cada nodo a partir de los datos y escribe el resumen (no devuelve el
modelo, para que no se escriba otra vez al final de un bloque):
- un nodo sin padres: `DistribucionEmpirica`;
- una variable binaria (solo 0 y 1), en un modelo no invertible: `ClasificadorLogistico`;
- las demás: `RuidoAditivo` con el regresor (lineal o polinómico de grado 2 o 3) que menor error
  cuadrático da en una parte de los datos que se aparta para probar (`proporcion_prueba`). Uno
  más complejo solo se prefiere si mejora el error en más de un 1 %.
"""
function asignar_mecanismos!(m::ModeloGenerativo, datos::NamedTuple;
                             proporcion_prueba::Real = 0.3, io::IO = stdout,
                             rng = Random.default_rng())
    n = filas(datos)
    orden = randperm(rng, n)
    k = round(Int, (1 - proporcion_prueba) * n)
    entrena, prueba = orden[1:k], orden[k+1:end]
    for v in orden_topologico(m.grafo)
        x = Float64.(datos[v])
        if isempty(padres(m.grafo, v))
            asignar_mecanismo!(m, v, DistribucionEmpirica())
            println(io, "  ", rpad(string(v), ancho_nombres(m)), "distribución empírica (nodo sin padres)")
        elseif !m.invertible && all(t -> t == 0 || t == 1, x)
            asignar_mecanismo!(m, v, ClasificadorLogistico())
            println(io, "  ", rpad(string(v), ancho_nombres(m)), "clasificador logístico (variable binaria)")
        else
            P = valores_padres(m, datos, v)
            mejor, mejor_error, informe = nothing, Inf, String[]
            for r in (RegresorLineal(), RegresorPolinomico(2), RegresorPolinomico(3))
                ajustar!(r, P[entrena, :], x[entrena])
                error_prueba = mean(abs2, x[prueba] .- predecir(r, P[prueba, :]))
                push!(informe, "$r: $(round(error_prueba; sigdigits = 4))")
                if error_prueba < 0.99 * mejor_error
                    mejor, mejor_error = r, error_prueba
                end
            end
            asignar_mecanismo!(m, v, RuidoAditivo(typeof(mejor) == RegresorLineal ?
                               RegresorLineal() : RegresorPolinomico(mejor.grado)))
            println(io, "  ", rpad(string(v), ancho_nombres(m)), "ruido aditivo con ", mejor,
                    "   (error de prueba: ", join(informe, "; "), ")")
        end
    end
    return nothing
end

"""
    ajustar!(modelo, datos)

Ajusta el mecanismo de cada nodo con los datos: el de cada variable, a partir de los valores
de sus padres.
"""
function ajustar!(m::ModeloGenerativo, datos::NamedTuple)
    for v in m.grafo.nodos
        haskey(m.mecanismos, v) || error("El nodo $v no tiene mecanismo")
        ajustar!(m.mecanismos[v], valores_padres(m, datos, v), Float64.(datos[v]))
    end
    return m
end

"""
    muestras_intervencionales(modelo, intervenciones, n) -> NamedTuple

`n` muestras de la distribución intervenida. Las variables se generan en orden topológico, cada
una con su mecanismo a partir de los valores (ya intervenidos) de sus padres; a la variable
intervenida se le aplica después su intervención, una función de su valor: `x -> x + 4`
(desplazar), `x -> 8` (fijar, el `do` clásico), `x -> min(1.2x, 100)`…
"""
function muestras_intervencionales(m::ModeloGenerativo, intervenciones::Dict, n::Int;
                                   rng = Random.default_rng())
    valores = Dict{Symbol,Vector{Float64}}()
    for v in orden_topologico(m.grafo)
        P = isempty(padres(m.grafo, v)) ? zeros(n, 0) :
            reduce(hcat, [valores[p] for p in padres(m.grafo, v)])
        x = generar(m.mecanismos[v], P, rng)
        haskey(intervenciones, v) && (x = Float64.(intervenciones[v].(x)))
        valores[v] = x
    end
    nodos = m.grafo.nodos
    return NamedTuple{Tuple(nodos)}(Tuple(valores[v] for v in nodos))
end

"""
    muestras_observacionales(modelo, n) -> NamedTuple

`n` muestras de la distribución que el modelo atribuye a los datos (sin intervenir).
"""
muestras_observacionales(m::ModeloGenerativo, n::Int; rng = Random.default_rng()) =
    muestras_intervencionales(m, Dict(), n; rng)

"""
    muestras_contrafactuales(modelo, intervenciones, observados) -> NamedTuple

Contrafactuales de las filas `observados` (en un SCM invertible), en los tres pasos del texto:
1. ABDUCCIÓN: con cada observación, recuperar el ruido de cada variable, `N = x - f(padres)`;
2. ACCIÓN: aplicar la intervención;
3. PREDICCIÓN: volver a generar las variables en orden topológico con el MISMO ruido.
"""
function muestras_contrafactuales(m::ModeloGenerativo, intervenciones::Dict,
                                  observados::NamedTuple)
    m.invertible || error("Los contrafactuales necesitan un SCM invertible")
    orden = orden_topologico(m.grafo)
    # 1. Abducción
    N = Dict(v => ruido(m.mecanismos[v], valores_padres(m, observados, v), Float64.(observados[v]))
             for v in orden)
    # 2 y 3. Acción y predicción
    n = filas(observados)
    valores = Dict{Symbol,Vector{Float64}}()
    for v in orden
        P = isempty(padres(m.grafo, v)) ? zeros(n, 0) :
            reduce(hcat, [valores[p] for p in padres(m.grafo, v)])
        x = con_ruido(m.mecanismos[v], P, N[v])
        haskey(intervenciones, v) && (x = Float64.(intervenciones[v].(x)))
        valores[v] = x
    end
    nodos = m.grafo.nodos
    return NamedTuple{Tuple(nodos)}(Tuple(valores[v] for v in nodos))
end

# ─────────────────────────────────────────────────────────────────────────────
# Evaluar el modelo
# ─────────────────────────────────────────────────────────────────────────────

"""
    distancia_ks(a, b) -> Float64

Estadístico de Kolmogorov-Smirnov: la mayor diferencia entre las funciones de distribución
empíricas de dos muestras (0, iguales; 1, sin solaparse).
"""
function distancia_ks(a::AbstractVector, b::AbstractVector)
    sa, sb = sort(a), sort(b)
    puntos = sort(unique([sa; sb]))
    Fa(t) = searchsortedlast(sa, t) / length(sa)
    Fb(t) = searchsortedlast(sb, t) / length(sb)
    return maximum(abs(Fa(t) - Fb(t)) for t in puntos)
end

"""
    divergencia_kl_gaussiana(A, B) -> Float64

Divergencia de Kullback-Leibler `KL(A ‖ B)` entre las normales multivariantes ajustadas a dos
muestras (matrices `n × k`): `½ [tr(Σ_B⁻¹ Σ_A) + (μ_B-μ_A)ᵀ Σ_B⁻¹ (μ_B-μ_A) - k + ln(det Σ_B / det Σ_A)]`.
Es una aproximación: compara medias y covarianzas, no la forma de las distribuciones.
"""
function divergencia_kl_gaussiana(A::AbstractMatrix, B::AbstractMatrix)
    μA, μB = vec(mean(A; dims = 1)), vec(mean(B; dims = 1))
    ΣA, ΣB = cov(A) + 1e-9I, cov(B) + 1e-9I
    k = size(A, 2)
    iB = inv(ΣB)
    return (tr(iB * ΣA) + (μB - μA)' * iB * (μB - μA) - k + logdet(ΣB) - logdet(ΣA)) / 2
end

"""
    violaciones_markov_local(g, test, nombres; α = 0.05) -> (violaciones, pruebas)

Cuántas de las independencias que el grafo implica por la PROPIEDAD DE MARKOV LOCAL (cada
variable es independiente de sus no descendientes dados sus padres) rechaza el test.
"""
function violaciones_markov_local(g::DAG, test, nombres; α::Real = 0.05)
    indice = Dict(v => i for (i, v) in enumerate(nombres))
    violaciones, pruebas = 0, 0
    for v in g.nodos
        ps = padres(g, v)
        for w in g.nodos
            (w == v || w in ps || w in descendientes(g, v)) && continue
            pruebas += 1
            test(indice[v], indice[w], [indice[p] for p in ps]) < α && (violaciones += 1)
        end
    end
    return violaciones, pruebas
end

"""
    evaluar_modelo(modelo, datos; mecanismos = true, estructura = true, divergencia_kl = true,
                   invertibilidad = false, muestras = 5000, permutaciones = 50)

Escribe una evaluación del modelo ajustado:
- MECANISMOS: para cada nodo, el R² de su mecanismo y la distancia de Kolmogorov-Smirnov entre
  los valores observados y los que genera el modelo (cerca de 0, bien).
- ESTRUCTURA: cuántas independencias de la propiedad de Markov local rechazan los datos (test Z
  de Fisher), comparado con lo que rechazan grafos con los MISMOS nodos permutados al azar. Si el
  grafo dado no viola menos que la mayoría de los permutados, los datos no lo apoyan.
- DIVERGENCIA KL entre los datos y una muestra del modelo (aproximación gaussiana).
- INVERTIBILIDAD: si el ruido de cada mecanismo de ruido aditivo es independiente de sus
  padres (test Z de Fisher de los residuos, y de su cuadrado, con cada padre).
"""
function evaluar_modelo(m::ModeloGenerativo, datos::NamedTuple; mecanismos::Bool = true,
                        estructura::Bool = true, divergencia_kl::Bool = true,
                        invertibilidad::Bool = false, muestras::Int = 5000,
                        permutaciones::Int = 50, io::IO = stdout, rng = Random.default_rng())
    nodos = m.grafo.nodos
    generados = muestras_observacionales(m, muestras; rng)
    if mecanismos
        println(io, "Mecanismos causales")
        for v in orden_topologico(m.grafo)
            x = Float64.(datos[v])
            mec = m.mecanismos[v]
            r2 = if mec isa RuidoAditivo
                1 - var(mec.residuos) / var(x)
            else
                NaN
            end
            println(io, "  ", rpad(string(v), ancho_nombres(m)), rpad(string(mec), 42),
                    isnan(r2) ? rpad("", 10) : "R² = " * rpad(string(round(r2; digits = 3)), 7),
                    "  KS = ", round(distancia_ks(x, generados[v]); digits = 3))
        end
    end
    if estructura
        test = TestFisherZ(seleccionar_columnas(datos, nodos))
        v_dado, total = violaciones_markov_local(m.grafo, test, nodos)
        mejores = 0
        for _ in 1:permutaciones
            σ = Dict(zip(nodos, shuffle(rng, nodos)))
            g_perm = DAG([σ[a] => σ[b] for (a, b) in aristas(m.grafo)]...; nodos = copy(nodos))
            v_perm, total_perm = violaciones_markov_local(g_perm, test, nodos)
            total_perm > 0 && v_perm / total_perm <= (total > 0 ? v_dado / total : 0) &&
                (mejores += 1)
        end
        p = (1 + mejores) / (1 + permutaciones)
        println(io, "Estructura causal")
        println(io, "  Independencias de Markov local rechazadas: $v_dado de $total")
        println(io, "  Grafos permutados que lo hacen igual o mejor: ",
                round(100 * mejores / permutaciones; digits = 1), " %  (p-valor = ",
                round(p; digits = 3), ")")
        println(io, "  ", p < 0.05 ? "Los datos no contradicen el grafo." :
                    "El grafo no explica los datos mejor que uno al azar: ¡ojo!")
    end
    if divergencia_kl
        kl = divergencia_kl_gaussiana(matriz(datos, nodos), matriz(generados, nodos))
        println(io, "Divergencia KL entre los datos y el modelo: ", round(kl; digits = 4),
                kl < 0.2 ? "  (pequeña: el modelo reproduce bien la distribución conjunta)" :
                           "  (grande: el modelo no reproduce bien la distribución conjunta)")
    end
    if invertibilidad
        println(io, "Invertibilidad (ruido independiente de los padres)")
        for v in nodos
            mec = m.mecanismos[v]
            mec isa RuidoAditivo || continue
            r = mec.residuos
            ps = padres(m.grafo, v)
            pvalores = Float64[]
            for p in ps
                pa = Float64.(datos[p])
                for (a, b) in ((r, pa), (r .^ 2, pa), (r, pa .^ 2))
                    C = cor(hcat(a, b))
                    push!(pvalores, test_fisher_z(C, length(r), 1, 2, Int[]))
                end
            end
            pmin = minimum(pvalores) * length(pvalores)       # corrección de Bonferroni
            println(io, "  ", rpad(string(v), ancho_nombres(m)), "p-valor = ", round(min(pmin, 1.0); digits = 3),
                    pmin < 0.05 ? "   el ruido depende de los padres: ¡ojo!" : "")
        end
    end
end

"""
    seleccionar_columnas(datos, nombres) -> NamedTuple

Una tabla con solo las columnas `nombres`, en ese orden.
"""
seleccionar_columnas(datos::NamedTuple, nombres) =
    NamedTuple{Tuple(nombres)}(Tuple(datos[c] for c in nombres))

ancho_nombres(m::ModeloGenerativo) = maximum(length ∘ string, m.grafo.nodos) + 3

function Base.show(io::IO, ::MIME"text/plain", m::ModeloGenerativo)
    println(io, m.invertible ? "Modelo causal estructural invertible" : "Modelo causal probabilístico",
            " (", length(m.grafo.nodos), " variables)")
    for v in orden_topologico(m.grafo)
        ps = padres(m.grafo, v)
        mec = haskey(m.mecanismos, v) ? string(m.mecanismos[v]) : "sin mecanismo"
        println(io, "  ", rpad(string(v), ancho_nombres(m)),
                rpad(isempty(ps) ? "(sin padres)" : "← " * join(ps, ", "), 28), mec)
    end
end
