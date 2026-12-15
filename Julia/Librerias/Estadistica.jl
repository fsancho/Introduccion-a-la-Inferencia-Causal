#=
Estadistica.jl — lo mínimo de estadística que necesitan las demás librerías del códice:
la distribución normal, la regresión lineal y logística por mínimos cuadrados, la correlación
parcial con su test Z de Fisher y el remuestreo (bootstrap). Todo en Julia puro, sin paquetes:
solo las bibliotecas estándar Random, LinearAlgebra y Statistics.

Los datos son TABLAS: una NamedTuple de columnas, que se escribe y se lee sin más,

    datos = (X = x, M = m, Y = y)       # tres columnas
    datos.X, datos[:X]                   # una columna
    keys(datos)                          # sus nombres
=#

using Random, LinearAlgebra, Statistics

# ─────────────────────────────────────────────────────────────────────────────
# Tablas
# ─────────────────────────────────────────────────────────────────────────────

"""
    columnas(datos) -> Vector{Symbol}

Los nombres de las columnas de una tabla (una NamedTuple de vectores).
"""
columnas(datos::NamedTuple) = collect(keys(datos))

"""
    filas(datos) -> Int

El número de filas (de observaciones) de una tabla.
"""
filas(datos::NamedTuple) = length(first(datos))

"""
    matriz(datos, nombres = columnas(datos)) -> Matrix{Float64}

Las columnas `nombres` de la tabla, una al lado de otra, como una matriz `n × p`.
"""
matriz(datos::NamedTuple, nombres = columnas(datos)) =
    isempty(nombres) ? zeros(filas(datos), 0) :
    reduce(hcat, [Float64.(datos[c]) for c in nombres])

"""
    seleccionar_filas(datos, indices) -> NamedTuple

Una tabla con las filas `indices` de `datos` (en ese orden, con repeticiones si las hay).
"""
seleccionar_filas(datos::NamedTuple, indices) = map(col -> col[indices], datos)

"""
    con_columna(datos, nombre, valores) -> NamedTuple

Una copia de la tabla con una columna más (o con la columna `nombre` cambiada).
"""
con_columna(datos::NamedTuple, nombre::Symbol, valores) =
    merge(datos, NamedTuple{(nombre,)}((valores,)))

"""
    mostrar_tabla(datos; cuantas = 5)

Escribe las primeras filas de una tabla, con sus nombres de columna.
"""
function mostrar_tabla(datos::NamedTuple; cuantas::Int = 5, io::IO = stdout)
    nombres = columnas(datos)
    n = min(cuantas, filas(datos))
    anchos = [max(10, length(string(c)) + 2) for c in nombres]
    println(io, rpad("", 5), join(lpad.(string.(nombres), anchos)))
    for i in 1:n
        celdas = [lpad(formatear(datos[c][i]), a) for (c, a) in zip(nombres, anchos)]
        println(io, rpad(string(i), 5), join(celdas))
    end
end
formatear(x::Integer) = string(x)
formatear(x::Bool) = string(Int(x))
formatear(x::Real) = string(round(x; digits = 4))
formatear(x) = string(x)

# ─────────────────────────────────────────────────────────────────────────────
# La distribución normal
# ─────────────────────────────────────────────────────────────────────────────

"""
    erfc_aprox(x) -> Float64

Función de error complementaria, `erfc(x) = 1 - erf(x)`, con la aproximación de Chebyshev de
*Numerical Recipes* (error relativo menor que 1.2e-7 para todo `x`): suficiente para p-valores.
"""
function erfc_aprox(x::Real)
    z = abs(x)
    t = 1 / (1 + z / 2)
    polinomio = -z^2 - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
                t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
                t * (-0.82215223 + t * 0.17087277))))))))
    r = t * exp(polinomio)
    return x >= 0 ? r : 2 - r
end

"""
    Φ(z) -> Float64

Función de distribución de la normal estándar: `P(Z ≤ z)`.
"""
Φ(z::Real) = erfc_aprox(-z / sqrt(2)) / 2

"""
    p_valor_normal(z) -> Float64

P-valor bilateral de un estadístico que, bajo la hipótesis nula, sigue una normal estándar.
"""
p_valor_normal(z::Real) = 2 * (1 - Φ(abs(z)))

# ─────────────────────────────────────────────────────────────────────────────
# Regresión lineal por mínimos cuadrados
# ─────────────────────────────────────────────────────────────────────────────

"""
    AjusteLineal

El resultado de una regresión lineal: nombres de las variables (el primero, `:constante`),
coeficientes, sus errores estándar, los residuos y el R².
"""
struct AjusteLineal
    respuesta::Symbol
    nombres::Vector{Symbol}
    coeficientes::Vector{Float64}
    errores::Vector{Float64}
    residuos::Vector{Float64}
    r2::Float64
end

"""
    regresion_lineal(datos, y, xs) -> AjusteLineal

Ajusta por mínimos cuadrados el modelo `y = b₀ + b₁ x₁ + … + bₖ xₖ + ε` con las columnas
`xs` de la tabla. Los coeficientes resuelven las ecuaciones normales `(AᵀA) b = Aᵀ y`, donde `A`
es la matriz de diseño (una columna de unos y las `xs`); el operador `\\` de Julia las resuelve
de forma estable (por QR).
"""
function regresion_lineal(datos::NamedTuple, y::Symbol, xs::AbstractVector{Symbol})
    n = filas(datos)
    A = hcat(ones(n), matriz(datos, xs))
    v = Float64.(datos[y])
    b = A \ v
    residuos = v - A * b
    gl = n - size(A, 2)                                  # grados de libertad
    σ² = sum(abs2, residuos) / gl                        # varianza del ruido
    errores = sqrt.(diag(σ² * inv(A' * A)))              # errores estándar de b
    r2 = 1 - sum(abs2, residuos) / sum(abs2, v .- mean(v))
    return AjusteLineal(y, [:constante; xs], b, errores, residuos, r2)
end
regresion_lineal(datos::NamedTuple, y::Symbol, x::Symbol) = regresion_lineal(datos, y, [x])

"""
    coeficiente(ajuste, x) -> Float64

El coeficiente de la variable `x` en una regresión lineal.
"""
coeficiente(a::AjusteLineal, x::Symbol) = a.coeficientes[findfirst(==(x), a.nombres)]

"""
    predecir(ajuste, datos) -> Vector{Float64}

Los valores que predice la regresión para las filas de una tabla.
"""
function predecir(a::AjusteLineal, datos::NamedTuple)
    xs = a.nombres[2:end]
    return hcat(ones(filas(datos)), matriz(datos, xs)) * a.coeficientes
end

"""
    resumen(ajuste)

Escribe la tabla de una regresión lineal: coeficiente, error estándar, estadístico t y p-valor
(con la aproximación normal, buena para muestras grandes) de cada variable, y el R².
"""
function resumen(a::AjusteLineal; io::IO = stdout)
    println(io, "Regresión lineal: ", a.respuesta, " ~ ", join(a.nombres[2:end], " + "))
    println(io, "  n = ", length(a.residuos), ",  R² = ", round(a.r2; digits = 4))
    println(io, rpad("", 14), lpad("coef", 10), lpad("error", 10), lpad("t", 10), lpad("p", 10))
    for (k, nombre) in enumerate(a.nombres)
        t = a.coeficientes[k] / a.errores[k]
        println(io, rpad(string(nombre), 14),
                lpad(round(a.coeficientes[k]; digits = 4), 10),
                lpad(round(a.errores[k]; digits = 4), 10),
                lpad(round(t; digits = 2), 10),
                lpad(round(p_valor_normal(t); digits = 4), 10))
    end
end
Base.show(io::IO, ::MIME"text/plain", a::AjusteLineal) = resumen(a; io)

# ─────────────────────────────────────────────────────────────────────────────
# Regresión logística (para variables binarias)
# ─────────────────────────────────────────────────────────────────────────────

σ_logistica(t) = 1 / (1 + exp(-t))

"""
    regresion_logistica(X, y; iteraciones = 50) -> Vector{Float64}

Coeficientes `[b₀; b]` del modelo `P(y = 1 | x) = 1 / (1 + exp(-(b₀ + b·x)))`, ajustados por
máxima verosimilitud con el método de Newton (mínimos cuadrados reponderados): en cada paso,
`b ← b + (AᵀWA)⁻¹ Aᵀ(y - p)`, con `W = diag(p(1-p))`.
"""
function regresion_logistica(X::AbstractMatrix, y::AbstractVector; iteraciones::Int = 50)
    A = hcat(ones(size(X, 1)), X)
    b = zeros(size(A, 2))
    for _ in 1:iteraciones
        p = σ_logistica.(A * b)
        w = p .* (1 .- p) .+ 1e-9
        paso = (A' * (w .* A) + 1e-8I) \ (A' * (y .- p))
        b += paso
        maximum(abs, paso) < 1e-10 && break
    end
    return b
end

# ─────────────────────────────────────────────────────────────────────────────
# Independencia condicional: correlación parcial y test Z de Fisher
# ─────────────────────────────────────────────────────────────────────────────

"""
    correlacion_parcial(C, i, j, S) -> Float64

Correlación parcial de las variables `i` y `j` dado el conjunto `S`, a partir de la matriz de
correlaciones `C`. Si `P` es la inversa de la submatriz de `C` sobre `(i, j, S)`, entonces
`ρ(i, j | S) = -P₁₂ / √(P₁₁ P₂₂)`.
"""
function correlacion_parcial(C::AbstractMatrix, i::Int, j::Int, S)
    indices = [i; j; collect(S)]
    P = inv(C[indices, indices])
    return -P[1, 2] / sqrt(P[1, 1] * P[2, 2])
end

"""
    test_fisher_z(C, n, i, j, S) -> Float64

P-valor del test Z de Fisher de la hipótesis nula `i ⫫ j | S` en datos gaussianos (`C`, matriz
de correlaciones de una muestra de tamaño `n`). La transformación `z = ½ log((1+ρ)/(1-ρ))` de la
correlación parcial, multiplicada por `√(n - |S| - 3)`, es aproximadamente normal estándar si la
nula es cierta.
"""
function test_fisher_z(C::AbstractMatrix, n::Int, i::Int, j::Int, S)
    ρ = clamp(correlacion_parcial(C, i, j, S), -0.9999999, 0.9999999)
    z = sqrt(n - length(S) - 3) * atanh(ρ)          # atanh(ρ) = ½ log((1+ρ)/(1-ρ))
    return p_valor_normal(z)
end

"""
    TestFisherZ(datos)

Un test de independencia condicional listo para usar: `test(i, j, S)` devuelve el p-valor de
`i ⫫ j | S`, con `i`, `j` y `S` índices de columna de la tabla.
"""
struct TestFisherZ
    C::Matrix{Float64}
    n::Int
end
TestFisherZ(datos::NamedTuple) = TestFisherZ(cor(matriz(datos)), filas(datos))
(t::TestFisherZ)(i::Int, j::Int, S) = test_fisher_z(t.C, t.n, i, j, S)

# ─────────────────────────────────────────────────────────────────────────────
# Subconjuntos y remuestreo
# ─────────────────────────────────────────────────────────────────────────────

"""
    subconjuntos(v, k) -> Vector{Vector}

Todos los subconjuntos de `k` elementos de `v`, en orden.
"""
function subconjuntos(v::AbstractVector{T}, k::Int) where {T}
    k == 0 && return [T[]]
    k > length(v) && return Vector{T}[]
    resultado = Vector{T}[]
    for (i, x) in enumerate(v)
        for resto in subconjuntos(v[i+1:end], k - 1)
            push!(resultado, [x; resto])
        end
    end
    return resultado
end

"""
    todos_los_subconjuntos(v) -> Vector{Vector}

Todos los subconjuntos de `v`, de menor a mayor tamaño (el vacío, el primero).
"""
todos_los_subconjuntos(v::AbstractVector) = reduce(vcat, [subconjuntos(v, k) for k in 0:length(v)])

"""
    remuestra(datos) -> NamedTuple

Una muestra bootstrap: tantas filas como la tabla, elegidas al azar con reemplazamiento.
"""
remuestra(datos::NamedTuple; rng = Random.default_rng()) =
    seleccionar_filas(datos, rand(rng, 1:filas(datos), filas(datos)))

"""
    cuantil(v, q) -> Float64

El cuantil `q` (entre 0 y 1) de los valores `v`.
"""
cuantil(v::AbstractVector, q::Real) = quantile(v, q)
