#=
Causal.jl — fichero de entrada de las librerías de inferencia causal del códice, en Julia
puro (sin paquetes: solo Random, LinearAlgebra y Statistics, que vienen con Julia).

    include("Causal.jl")

carga, en orden:
- Estadistica.jl         regresión, test Z de Fisher, remuestreo
- Grafos.jl              DAGs, d-separación, criterios de identificación
- Efectos.jl             modelizar, identificar, estimar y refutar (como DoWhy)
- ModelosGenerativos.jl  mecanismos causales, intervenciones y contrafactuales (como gcm)
- Descubrimiento.jl      PC, GES y FCI (como causal-learn)
=#
include(joinpath(@__DIR__, "Estadistica.jl"))
include(joinpath(@__DIR__, "Grafos.jl"))
include(joinpath(@__DIR__, "Efectos.jl"))
include(joinpath(@__DIR__, "ModelosGenerativos.jl"))
include(joinpath(@__DIR__, "Descubrimiento.jl"))
