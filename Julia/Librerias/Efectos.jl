#=
Efectos.jl — estimación de efectos de tratamiento en cuatro pasos, como en el texto:

    1. Modelizar:  m = ModeloCausal(datos = d, grafo = g, tratamiento = :X, resultado = :Y)
    2. Identificar: estimando = identificar_efecto(m)
    3. Estimar:     e = estimar_efecto(m, estimando; metodo = :regresion_lineal)
    4. Refutar:     refutar_estimacion(m, estimando, e; metodo = :tratamiento_placebo)

La identificación usa solo el grafo (Grafos.jl): busca conjuntos de ajuste por la puerta
trasera, mediadores por la puerta delantera e instrumentos. La estimación usa solo los datos
(Estadistica.jl). Las variables del grafo que no son columnas de los datos son NO OBSERVADAS.
=#

# ─────────────────────────────────────────────────────────────────────────────
# 1. Modelizar
# ─────────────────────────────────────────────────────────────────────────────

"""
    ModeloCausal(; datos, grafo, tratamiento, resultado)

Un problema de estimación de un efecto causal: los datos (una tabla), la estructura causal
(un `DAG`) y las dos variables de interés.
"""
struct ModeloCausal
    datos::NamedTuple
    grafo::DAG
    tratamiento::Symbol
    resultado::Symbol
end
ModeloCausal(; datos, grafo, tratamiento, resultado) =
    ModeloCausal(datos, grafo, tratamiento, resultado)

"""
    observadas(m) -> Vector{Symbol}

Las variables del grafo que están en los datos.
"""
observadas(m::ModeloCausal) = [v for v in m.grafo.nodos if v in columnas(m.datos)]

"""
    no_observadas(m) -> Vector{Symbol}

Las variables del grafo que no están en los datos (latentes).
"""
no_observadas(m::ModeloCausal) = [v for v in m.grafo.nodos if !(v in columnas(m.datos))]

"""
    ver_modelo(m)

Escribe el modelo: las variables de interés y el grafo, nodo a nodo, con sus padres.
"""
function ver_modelo(m::ModeloCausal; io::IO = stdout)
    println(io, "Tratamiento: ", m.tratamiento, "   Resultado: ", m.resultado,
            "   (", filas(m.datos), " observaciones)")
    ver_grafo(m.grafo; io, latentes = no_observadas(m))
end

Base.show(io::IO, ::MIME"text/plain", m::ModeloCausal) = ver_modelo(m; io)

# ─────────────────────────────────────────────────────────────────────────────
# 2. Identificar
# ─────────────────────────────────────────────────────────────────────────────

"""
    EstimandoIdentificado

Lo que el grafo permite identificar: los conjuntos de ajuste por la puerta trasera, los
mediadores por la puerta delantera y los instrumentos (todos de variables observadas).
"""
struct EstimandoIdentificado
    tratamiento::Symbol
    resultado::Symbol
    puerta_trasera::Vector{Vector{Symbol}}
    puerta_delantera::Vector{Vector{Symbol}}
    instrumentos::Vector{Symbol}
end

"""
    identificar_efecto(m) -> EstimandoIdentificado

Busca en el grafo todas las formas de identificar el efecto de `m.tratamiento` sobre
`m.resultado` con las variables observadas: conjuntos (mínimos) que cumplen el criterio de la
puerta trasera, conjuntos que cumplen el de la puerta delantera, y variables instrumentales.
"""
function identificar_efecto(m::ModeloCausal)
    g, x, y, obs = m.grafo, m.tratamiento, m.resultado, observadas(m)
    return EstimandoIdentificado(x, y,
        conjuntos_puerta_trasera(g, x, y, obs),
        conjuntos_puerta_delantera(g, x, y, obs),
        instrumentos(g, x, y, obs))
end

llaves(V) = "{" * join(V, ", ") * "}"

function Base.show(io::IO, ::MIME"text/plain", e::EstimandoIdentificado)
    x, y = e.tratamiento, e.resultado
    println(io, "Estimando: efecto causal medio (ATE) de $x sobre $y")
    println(io, "\n### Puerta trasera")
    if isempty(e.puerta_trasera)
        println(io, "  No hay ningún conjunto de ajuste válido con las variables observadas.")
    else
        for Z in e.puerta_trasera
            cond = isempty(Z) ? "" : " | " * join(Z, ", ")
            println(io, "  d/d$x E[$y$cond]   (ajuste por ", llaves(Z), ")")
        end
        Z = first(e.puerta_trasera)
        println(io, "  Hipótesis: no hay más causas comunes de $x e $y que las de ", llaves(Z),
                ": P($y | do($x), ", join(Z, ", "), ") = P($y | $x, ", join(Z, ", "), ")")
    end
    println(io, "\n### Variable instrumental")
    if isempty(e.instrumentos)
        println(io, "  No hay ninguna variable instrumental observada.")
    else
        Z = length(e.instrumentos) == 1 ? string(e.instrumentos[1]) : "Z"
        println(io, "  E[d$y/d$Z] / E[d$x/d$Z]   (", length(e.instrumentos) == 1 ? "instrumento " :
                    "Z = instrumentos ", llaves(e.instrumentos), ")")
        println(io, "  Hipótesis: cada instrumento influye en $x, y en $y solo a través de $x; " *
                    "no comparte causas con $y.")
    end
    println(io, "\n### Puerta delantera")
    if isempty(e.puerta_delantera)
        println(io, "  No hay ningún conjunto de mediadores válido.")
    else
        for M in e.puerta_delantera
            Ms = join(M, ", ")
            println(io, "  E[d$y/d$Ms · d$Ms/d$x]   (mediadores ", llaves(M), ")")
        end
        println(io, "  Hipótesis: los mediadores recogen todo el efecto de $x; " *
                    "no hay causas comunes de $x y los mediadores, ni de ellos e $y sin pasar por $x.")
    end
end

# ─────────────────────────────────────────────────────────────────────────────
# 3. Estimar
# ─────────────────────────────────────────────────────────────────────────────

#= Cada método es una función (datos, x, y, conjunto) -> efecto, que solo mira los datos:
así el remuestreo, el test de permutaciones y los refutadores la pueden repetir sobre datos
cambiados. El `conjunto` es el de ajuste, el de mediadores o el de instrumentos, según la
familia del método. =#

"""
    efecto_regresion_lineal(datos, x, y, Z) -> Float64

Ajuste por la puerta trasera con un modelo lineal: el coeficiente de `x` en la regresión de
`y` sobre `x` y el conjunto de ajuste `Z`.
"""
efecto_regresion_lineal(datos, x, y, Z) = coeficiente(regresion_lineal(datos, y, [x; Z]), x)

"""
    propension(datos, x, Z) -> Vector{Float64}

El *propensity score* de cada unidad: `P(x = 1 | Z)`, estimado con una regresión logística.
"""
function propension(datos, x, Z)
    isempty(Z) && return fill(mean(datos[x]), filas(datos))
    X = matriz(datos, Z)
    b = regresion_logistica(X, Float64.(datos[x]))
    return σ_logistica.(hcat(ones(size(X, 1)), X) * b)
end

"""
    efecto_ponderacion_propension(datos, x, y, Z) -> Float64

*Inverse propensity weighting* (IPW): cada tratado pesa `1/e(z)` y cada no tratado
`1/(1-e(z))`, con `e` la propensión, y el efecto es la diferencia de las medias ponderadas.
Solo para tratamiento binario.
"""
function efecto_ponderacion_propension(datos, x, y, Z)
    e = clamp.(propension(datos, x, Z), 0.01, 0.99)
    t, v = Float64.(datos[x]), Float64.(datos[y])
    w1, w0 = t ./ e, (1 .- t) ./ (1 .- e)
    return sum(w1 .* v) / sum(w1) - sum(w0 .* v) / sum(w0)
end

"""
    efecto_estratificacion_propension(datos, x, y, Z; estratos = 5) -> Float64

*Propensity-based stratification*: se reparten las unidades en estratos por los quintiles de la
propensión, se compara la media de tratados y no tratados en cada estrato y se promedia con el
peso de cada estrato. Solo para tratamiento binario.
"""
function efecto_estratificacion_propension(datos, x, y, Z; estratos::Int = 5)
    e = propension(datos, x, Z)
    t, v = Bool.(datos[x] .> 0.5), Float64.(datos[y])
    cortes = [cuantil(e, k / estratos) for k in 0:estratos]
    total, peso = 0.0, 0
    for k in 1:estratos
        en = (e .>= cortes[k]) .& (k == estratos ? (e .<= cortes[k+1]) : (e .< cortes[k+1]))
        tr, nt = en .& t, en .& .!t
        (any(tr) && any(nt)) || continue
        total += count(en) * (mean(v[tr]) - mean(v[nt]))
        peso += count(en)
    end
    return total / peso
end

"""
    efecto_emparejamiento_propension(datos, x, y, Z) -> Float64

*Propensity score matching*: a cada unidad se le busca la unidad del otro grupo (tratado o no)
con la propensión más parecida, y el efecto es la media de las diferencias de resultado.
Solo para tratamiento binario.
"""
function efecto_emparejamiento_propension(datos, x, y, Z)
    e = propension(datos, x, Z)
    t, v = Bool.(datos[x] .> 0.5), Float64.(datos[y])
    tratados, controles = findall(t), findall(.!t)
    diferencias = Float64[]
    for i in eachindex(t)
        otros = t[i] ? controles : tratados
        j = otros[argmin(abs.(e[otros] .- e[i]))]
        push!(diferencias, t[i] ? v[i] - v[j] : v[j] - v[i])
    end
    return mean(diferencias)
end

"""
    efecto_wald(datos, x, y, Z) -> Float64

Estimador de Wald con un instrumento `Z[1]`: el cociente `cov(z, y) / cov(z, x)`, que es el
efecto de `z` sobre `y` dividido por su efecto sobre `x`.
"""
efecto_wald(datos, x, y, Z) = cov(datos[Z[1]], datos[y]) / cov(datos[Z[1]], datos[x])

"""
    efecto_dos_etapas(datos, x, y, Z) -> Float64

Mínimos cuadrados en dos etapas (2SLS) con los instrumentos `Z`: (1) se regresa `x` sobre los
instrumentos y se toma su predicción `x̂`, la parte de `x` que solo depende de ellos; (2) se
regresa `y` sobre `x̂`. El coeficiente de `x̂` es el efecto.
"""
function efecto_dos_etapas(datos, x, y, Z)
    primera = regresion_lineal(datos, x, Z)
    x̂ = predecir(primera, datos)
    return coeficiente(regresion_lineal(con_columna(datos, :x̂, x̂), y, [:x̂]), :x̂)
end

"""
    efecto_puerta_delantera(datos, x, y, M) -> Float64

Regresión lineal en dos pasos por la puerta delantera (un solo mediador `M[1]`): el efecto de
`x` sobre el mediador (regresión de `m` sobre `x`) por el efecto del mediador sobre `y`
(regresión de `y` sobre `m` y `x`: ajustar por `x` cierra la puerta trasera de `m` a `y`).
"""
function efecto_puerta_delantera(datos, x, y, M)
    m = M[1]
    a = coeficiente(regresion_lineal(datos, m, [x]), x)
    b = coeficiente(regresion_lineal(datos, y, [m, x]), m)
    return a * b
end

#= La tabla de los métodos: su función y de dónde sale su conjunto. =#
const METODOS = Dict(
    :regresion_lineal            => (efecto_regresion_lineal,            :puerta_trasera),
    :ponderacion_propension      => (efecto_ponderacion_propension,      :puerta_trasera),
    :estratificacion_propension  => (efecto_estratificacion_propension,  :puerta_trasera),
    :emparejamiento_propension   => (efecto_emparejamiento_propension,   :puerta_trasera),
    :wald                        => (efecto_wald,                        :instrumentos),
    :dos_etapas                  => (efecto_dos_etapas,                  :instrumentos),
    :puerta_delantera            => (efecto_puerta_delantera,            :puerta_delantera))

"""
    EstimacionCausal

El resultado de `estimar_efecto`: el valor, el método, el conjunto usado y, si se pidió, el
p-valor del test de permutaciones.
"""
struct EstimacionCausal
    valor::Float64
    metodo::Symbol
    conjunto::Vector{Symbol}
    p_valor::Union{Nothing,Float64}
end

"""
    estimar_efecto(m, estimando; metodo, significacion = false, permutaciones = 200,
                   conjunto = nothing) -> EstimacionCausal

Estima el efecto causal medio identificado con el método pedido:

- por la puerta trasera: `:regresion_lineal`, `:ponderacion_propension`,
  `:estratificacion_propension`, `:emparejamiento_propension` (las tres últimas, con
  tratamiento binario);
- con instrumentos: `:wald`, `:dos_etapas`;
- por la puerta delantera: `:puerta_delantera`.

Usa el primer conjunto que dio la identificación (o `conjunto`, si se da). Con
`significacion = true` hace un test de PERMUTACIONES: baraja el tratamiento (rompiendo así
cualquier relación con el resultado), vuelve a estimar muchas veces y da la proporción de
efectos barajados al menos tan grandes como el estimado.
"""
function estimar_efecto(m::ModeloCausal, e::EstimandoIdentificado; metodo::Symbol,
                        significacion::Bool = false, permutaciones::Int = 200,
                        conjunto = nothing, rng = Random.default_rng())
    haskey(METODOS, metodo) || error("Método desconocido: $metodo. Los hay: $(keys(METODOS))")
    f, familia = METODOS[metodo]
    candidatos = familia == :puerta_trasera ? e.puerta_trasera :
                 familia == :puerta_delantera ? e.puerta_delantera :
                 (isempty(e.instrumentos) ? Vector{Symbol}[] : [e.instrumentos])
    if conjunto === nothing
        isempty(candidatos) && error("El efecto no se identifica por $familia en este grafo")
        conjunto = first(candidatos)
    end
    x, y = m.tratamiento, m.resultado
    valor = f(m.datos, x, y, conjunto)
    p = nothing
    if significacion
        barajados = [f(con_columna(m.datos, x, shuffle(rng, m.datos[x])), x, y, conjunto)
                     for _ in 1:permutaciones]
        p = (1 + count(abs.(barajados) .>= abs(valor))) / (1 + permutaciones)
    end
    return EstimacionCausal(valor, metodo, collect(conjunto), p)
end

function Base.show(io::IO, ::MIME"text/plain", e::EstimacionCausal)
    println(io, "Efecto causal estimado: ", round(e.valor; digits = 4))
    println(io, "  Método: ", e.metodo, ", con ", llaves(e.conjunto))
    e.p_valor === nothing ||
        println(io, "  Test de permutaciones: p-valor = ", round(e.p_valor; digits = 4))
end

"""
    intervalo_confianza(m, e; nivel = 0.95, remuestras = 200) -> Tuple{Float64,Float64}

Intervalo de confianza BOOTSTRAP del efecto: se vuelve a estimar en muchas muestras sacadas
con reemplazamiento de los datos y se toman los cuantiles `(1-nivel)/2` y `(1+nivel)/2`.
"""
function intervalo_confianza(m::ModeloCausal, e::EstimacionCausal; nivel::Real = 0.95,
                             remuestras::Int = 200, rng = Random.default_rng())
    f = METODOS[e.metodo][1]
    valores = [f(remuestra(m.datos; rng), m.tratamiento, m.resultado, e.conjunto)
               for _ in 1:remuestras]
    return (cuantil(valores, (1 - nivel) / 2), cuantil(valores, (1 + nivel) / 2))
end

# ─────────────────────────────────────────────────────────────────────────────
# 4. Refutar
# ─────────────────────────────────────────────────────────────────────────────

"""
    Refutacion

El resultado de un refutador: el efecto original, los efectos nuevos (uno por simulación) y
un p-valor, con su lectura.
"""
struct Refutacion
    nombre::String
    original::Float64
    nuevos::Vector{Float64}
    p_valor::Float64
    lectura::String
end

#= El p-valor de un refutador: ¿es el efecto original un valor «normal» entre los nuevos?
Con la aproximación normal: z = (original - media) / desviación de los nuevos. =#
function p_valor_refutacion(original, nuevos)
    s = std(nuevos)
    s == 0 && return original ≈ mean(nuevos) ? 1.0 : 0.0
    return p_valor_normal((original - mean(nuevos)) / s)
end

"""
    refutar_estimacion(m, estimando, e; metodo, simulaciones = 100, ...) -> Refutacion

Pone a prueba una estimación. Los métodos:

- `:causa_comun_aleatoria`: añade al conjunto de ajuste una variable aleatoria independiente
  de todo. Un buen modelo no cambia: p-valor alto.
- `:subconjunto`: estima con una parte (`fraccion`, el 80 %) de los datos. Un efecto estable no
  depende de casos concretos: p-valor alto.
- `:tratamiento_placebo`: cambia el tratamiento por una permutación aleatoria suya (un
  placebo). El efecto nuevo debe ser casi cero, y el original, muy distinto de él: p-valor bajo.
- `:causa_comun_no_observada`: simula una variable oculta `U` relacionada con el tratamiento
  (con fuerza `fuerza_tratamiento`) que afecta linealmente al resultado (`fuerza_resultado`), y
  estima sin ella.
  No tiene p-valor: muestra cuánto se movería el efecto con un confusor de esa fuerza (véase
  también `sensibilidad_causa_no_observada`).
"""
function refutar_estimacion(m::ModeloCausal, est::EstimandoIdentificado, e::EstimacionCausal;
                            metodo::Symbol, simulaciones::Int = 100, fraccion::Real = 0.8,
                            fuerza_tratamiento::Real = 0.1, fuerza_resultado::Real = 0.1,
                            rng = Random.default_rng())
    f, familia = METODOS[e.metodo]
    x, y, d, n = m.tratamiento, m.resultado, m.datos, filas(m.datos)
    if metodo == :causa_comun_aleatoria
        familia == :puerta_trasera || error("Solo para los métodos de la puerta trasera")
        nuevos = [f(con_columna(d, :W_aleatoria, randn(rng, n)), x, y, [e.conjunto; :W_aleatoria])
                  for _ in 1:simulaciones]
        p = p_valor_refutacion(e.valor, nuevos)
        return Refutacion("Añadir una causa común aleatoria", e.valor, nuevos, p,
                          p > 0.05 ? "el efecto no cambia (bien)" : "el efecto cambia: ¡ojo!")
    elseif metodo == :subconjunto
        k = round(Int, fraccion * n)
        nuevos = [f(seleccionar_filas(d, randperm(rng, n)[1:k]), x, y, e.conjunto)
                  for _ in 1:simulaciones]
        p = p_valor_refutacion(e.valor, nuevos)
        return Refutacion("Usar un subconjunto de los datos", e.valor, nuevos, p,
                          p > 0.05 ? "el efecto no cambia (bien)" : "el efecto cambia: ¡ojo!")
    elseif metodo == :tratamiento_placebo
        nuevos = [f(con_columna(d, x, shuffle(rng, d[x])), x, y, e.conjunto)
                  for _ in 1:simulaciones]
        p = p_valor_refutacion(e.valor, nuevos)
        return Refutacion("Tratamiento placebo", e.valor, nuevos, p,
                          p < 0.05 ? "el placebo no tiene efecto y el original sí (bien)" :
                                     "el original no se distingue del placebo: ¡ojo!")
    elseif metodo == :causa_comun_no_observada
        nuevos = [f(con_confusor(d, x, y, fuerza_tratamiento, fuerza_resultado, rng),
                    x, y, e.conjunto) for _ in 1:simulaciones]
        return Refutacion("Añadir una causa común no observada (fuerzas $fuerza_tratamiento " *
                          "y $fuerza_resultado)", e.valor, nuevos, NaN,
                          "así se movería el efecto con un confusor oculto de esa fuerza")
    end
    error("Refutador desconocido: $metodo")
end

#= Los datos con un confusor oculto simulado: una variable U relacionada con el tratamiento
(U = κₓ·t̃ + ruido, con t̃ el tratamiento estandarizado: es como si U lo causara) que se suma al
resultado con fuerza κᵧ (en desviaciones típicas del resultado). El tratamiento no cambia. Si
alguna de las dos fuerzas es 0, U no confunde y el efecto no se mueve. =#
function con_confusor(d, x, y, κx, κy, rng)
    t = Float64.(d[x])
    U = κx .* (t .- mean(t)) ./ std(t) .+ randn(rng, length(t))
    return con_columna(d, y, d[y] .+ κy * std(d[y]) .* U)
end

function Base.show(io::IO, ::MIME"text/plain", r::Refutacion)
    println(io, "Refutador: ", r.nombre)
    println(io, "  Efecto estimado: ", round(r.original; digits = 4))
    println(io, "  Efecto nuevo:    ", round(mean(r.nuevos); digits = 4),
            "   (entre ", round(minimum(r.nuevos); digits = 4), " y ",
            round(maximum(r.nuevos); digits = 4), " en ", length(r.nuevos), " simulaciones)")
    isnan(r.p_valor) || println(io, "  p-valor: ", round(r.p_valor; digits = 4))
    println(io, "  Lectura: ", r.lectura)
end

"""
    sensibilidad_causa_no_observada(m, estimando, e; fuerzas = [0, 0.05, 0.1, 0.2, 0.5])

Escribe una tabla con el efecto estimado (media de 20 simulaciones) para cada combinación de
fuerzas del confusor oculto sobre el tratamiento (filas) y sobre el resultado (columnas).
"""
function sensibilidad_causa_no_observada(m::ModeloCausal, est::EstimandoIdentificado,
                                         e::EstimacionCausal;
                                         fuerzas = [0.0, 0.05, 0.1, 0.2, 0.5],
                                         simulaciones::Int = 20, io::IO = stdout,
                                         rng = Random.default_rng())
    println(io, "Efecto estimado con un confusor oculto (filas: fuerza sobre ",
            m.tratamiento, "; columnas: sobre ", m.resultado, ")")
    println(io, lpad("", 8), join(lpad.(string.(fuerzas), 10)))
    for κx in fuerzas
        valores = [mean(refutar_estimacion(m, est, e; metodo = :causa_comun_no_observada,
                       fuerza_tratamiento = κx, fuerza_resultado = κy,
                       simulaciones, rng).nuevos) for κy in fuerzas]
        println(io, lpad(string(κx), 8), join(lpad.(string.(round.(valores; digits = 3)), 10)))
    end
end

# ─────────────────────────────────────────────────────────────────────────────
# Datos de ejemplo
# ─────────────────────────────────────────────────────────────────────────────

"""
    datos_lineales(; efecto = 10, n = 1000, causas_comunes = 5, instrumentos = 2,
                   tratamiento_binario = true, rng) -> (datos, grafo)

Datos sintéticos de un SCM lineal, para practicar: causas comunes `W0, W1, …` (normales),
instrumentos `Z0, Z1, …` (binarios), un tratamiento `v0` y un resultado `y` con
`y = efecto · v0 + Σ cᵢ Wᵢ + ruido`. Devuelve la tabla y su DAG. (Como el conjunto de datos de
ejemplo que usa DoWhy.)
"""
function datos_lineales(; efecto::Real = 10, n::Int = 1000, causas_comunes::Int = 5,
                        instrumentos::Int = 2, tratamiento_binario::Bool = true,
                        rng = Random.default_rng())
    W = [Symbol("W$i") for i in 0:causas_comunes-1]
    Z = [Symbol("Z$i") for i in 0:instrumentos-1]
    cols = Dict{Symbol,Vector{Float64}}()
    for w in W
        cols[w] = randn(rng, n) .+ 2rand(rng)
    end
    for z in Z
        cols[z] = Float64.(rand(rng, n) .< 0.5)
    end
    a = 0.5 .+ rand(rng, causas_comunes)               # efecto de cada W sobre v0
    b = 0.5 .+ rand(rng, instrumentos)                 # efecto de cada Z sobre v0
    c = 1 .+ 2 .* rand(rng, causas_comunes)            # efecto de cada W sobre y
    lineal = sum((a[i] .* (cols[W[i]] .- mean(cols[W[i]])) for i in eachindex(W)); init = zeros(n)) .+
             sum((b[i] .* (cols[Z[i]] .- 0.5) for i in eachindex(Z)); init = zeros(n))
    v0 = tratamiento_binario ? Float64.(rand(rng, n) .< σ_logistica.(lineal)) :
                               lineal .+ randn(rng, n)
    y = efecto .* v0 .+ sum((c[i] .* cols[W[i]] for i in eachindex(W)); init = zeros(n)) .+
        randn(rng, n)
    nombres = Tuple([W; Z; :v0; :y])
    datos = NamedTuple{nombres}(Tuple([[cols[w] for w in W]; [cols[z] for z in Z]; [v0]; [y]]))
    grafo = DAG([w => :v0 for w in W]..., [w => :y for w in W]..., [z => :v0 for z in Z]...,
                :v0 => :y)
    return datos, grafo
end
