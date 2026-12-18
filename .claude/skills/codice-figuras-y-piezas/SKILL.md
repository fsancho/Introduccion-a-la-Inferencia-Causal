---
name: codice-figuras-y-piezas
description: Poner en un capítulo o una presentación de un códice una figura con la que el lector juega o que se mueve: las PIEZAS INTERACTIVAS (:::pieza funcion, sucesion, tangente, parametrica/polar, pendientes, geometria, tabla, grafo con sus algoritmos paso a paso, ordenar, escena: una figura descrita en la línea que se mueve sola con animar=t), los bloques de JavaScript con lienzo vivo (animaciones, controles, three.js), las figuras de Julia (estáticas o interactivas con plotly), las páginas incrustadas y las figuras fijas reproducibles. Úsala para elegir cuál conviene, escribirla bien a la primera y comprobarla. — In English: interactive widgets (:::widget function, scene…), JavaScript live canvases, Julia figures, embedded pages and reproducible figures in a chapter or a presentation of a codex: choose, write and check them.
---

# Figuras, animaciones y piezas en un códice

**En un códice en inglés** (`[libro] idioma = "en"` en `libro.toml`), sigue en su lugar la versión inglesa, `SKILL.en.md`,
en esta misma carpeta: usa la sintaxis y los textos en inglés. / *In a codex in English, follow `SKILL.en.md` in
this folder instead.*

Esta skill es del SISTEMA (viaja a cada códice): nada propio de un códice en ella. Resumen en
`herramientas/CONVENCIONES.md` (§2 y §3); la referencia completa de cada pieza, en la cabecera de su fichero,
`md/piezas/<pieza>.js`, y la librería en `md/piezas.js`. El capítulo «Escribir un capítulo» del tutorial del sistema
las enseña en vivo.

## 1. Qué conviene en cada caso

| Lo que se quiere | Qué usar |
|---|---|
| Que el lector mueva un parámetro y vea el efecto (familias de funciones, una sucesión y su límite, la tangente, una curva, una ecuación diferencial, una construcción geométrica) | una **pieza** (una línea, sin código; sin servidor; se imprime con sus valores iniciales) |
| Un grafo que se explora o se cambia; un algoritmo sobre él paso a paso (recorridos, Dijkstra, Prim, Kruskal) | `:::pieza grafo` (con `algoritmo=`) |
| Un algoritmo de ordenación paso a paso | `:::pieza ordenar` |
| Unos objetos (puntos, segmentos, vectores, circunferencias, polígonos, curvas, textos) que dependen de deslizadores o se MUEVEN SOLOS (una rueda que gira, un punto que recorre una curva y deja su rastro) | `:::pieza escena` (con `animar=t`), antes que un bloque de JS |
| Una tabla larga que se ordena y en la que se busca | `:::pieza tabla` |
| Una figura que calcula el CÓDIGO DEL CÓDICE (sus librerías de Julia) | un bloque `~~~~ Julia live` que dibuja con Plots (su resultado se guarda) |
| Una figura 3D o muy densa que se gira y se acerca | `~~~~ Julia live interactivo` (plotly; pesa: solo si hace falta) |
| Una animación o una interacción a medida (simulaciones, autómatas, WebGL) | un bloque `~~~~ JS live` con `lienzo(ancho, alto)`, entre llaves |
| Julia calcula y el navegador dibuja o atiende al lector | Julia `compartir("x", valor)` + JS `compartido.x`; o JS llama a `julia(código, variables)` con `deslizador`/`boton` |
| Una aplicación o simulador que ya existe como página web | una **página incrustada** (`<div class="incrustado" …>`) |
| Una figura fija para el texto | una figura REPRODUCIBLE: `img/figuras.jl` del capítulo + `img/creditos.json` |

Preferencia: lo más sencillo que sirva. Una pieza antes que un bloque de JS (no hay código que mantener, funciona sin
servidor y en la web publicada); un bloque de JS antes que una página incrustada; nada interactivo si una figura fija
lo cuenta igual de bien. Y no recargar: una pieza bien elegida por sección vale más que cinco.

## 2. Las piezas: cómo se escriben

Una LÍNEA SOLA (en un códice en inglés, también `:::widget`, con los nombres en inglés que dice cada fichero):

    :::pieza nombre parámetro=valor parámetro="fórmula con espacios" …

- **Fórmulas** entre comillas, como en matemáticas: `+ - * / ^`, `2x`, `3sin(x)`, `pi`, `e`, y `sin cos tan asin acos
  atan sinh cosh tanh exp ln log log2 log10 sqrt abs floor ceil round sign min max`. Nada más (no se evalúa texto libre).
- **Rangos** `mín..máx` (o `mín..máx@inicio`): un deslizador que empieza en el medio (o en `inicio`); valen cuentas,
  `-2pi..2pi@pi/2`. Los de `n k m i j N` con extremos enteros van de uno en uno. El de la variable de la pieza (`x`,
  `n`, `t`) es el tramo que se dibuja, y el de `y`, el alto. Un número solo, una constante. Un nombre que acaba en
  cifras sale con subíndice (`y0` → y₀), y el de una letra griega, con la letra (`theta` → θ, `omega0` → ω₀), en
  el deslizador y en la leyenda.
- Si algo está mal, la pieza lo dice EN SU SITIO, en rojo (y la página sigue).
- Valen dentro de un bloque `!!!` o de una pestaña (con su sangría) y en una diapositiva.

Las piezas del sistema (todos los parámetros, en la cabecera de `md/piezas/<pieza>.js`):

- `funcion`: `f="a*sin(b*x)" a=0..2 b=1..5 x=-6..6` — una o varias funciones de x (f, g, h…), cada una con su color.
- `sucesion`: `a="(1 + 1/n)^n" n=1..40 limite=e` — términos como puntos; `limite=` traza la recta del límite.
- `tangente`: `f="x^3 - 3x" x=-3..3 a=-2..2@1 h=0.01..2` — la tangente en `a` (se arrastra) y, con `h`, la secante.
- `parametrica`: `x="cos(3t)" y="sin(2t)" t=0..2pi`; o `:::pieza polar r="1 + cos(t)"` — se recorre con «▶ Recorrer».
- `pendientes`: `f="x - y" x=-3..3 y=-3..3 h=0.1..1` — campo de pendientes de y′ = f(x, y), la solución por el punto
  que se pulsa (o `x0`, `y0`) y, con `h`, Euler.
- `geometria`: `A=(0,0) B=(4,0) C=(1,3) O="circuncentro(A,B,C)" poligonos="ABC" circulos="OA" medidas="AB angulo(ABC)"`
  — puntos libres que se arrastran (`paso=0.5`, a una rejilla); construidos: `medio baricentro circuncentro incentro
  ortocentro proyeccion corte simetrico`; `segmentos`, `rectas`; medidas `AB angulo(ABC) area(…) perimetro(…)`.
- `tabla`: en la línea de antes de una tabla de markdeep (que se imprime igual) o `datos="x.csv"`; `buscar=sí|no`.
- `grafo`: `nodos="A B C" aristas="A-B B>C:3"` (`-` sin dirección, `>` dirigida, `:peso`; `A@20,30` fija el sitio en
  % del ancho y del alto; `editable=no`). «Copiar la línea» da la pieza con el grafo tal como está: la forma más
  rápida de DIBUJAR el grafo de un capítulo es pedir al autor que lo coloque con el ratón y pegue esa línea.
  PASO A PASO: `algoritmo=anchura|profundidad|dijkstra|prim|kruskal desde=S hasta=T` (Prim y Kruskal, sin dirección;
  sin pesos, cada arista pesa 1; los vecinos, por orden de nombre).
- `ordenar`: `datos="5 2 8 1 9" algoritmo=burbuja|insercion|seleccion|mezcla|rapida` (o `n=12`: números
  desordenados, con «🔀 Otros datos»); hasta 60.
- `escena`: `t=0..2pi animar=t O="punto(0, 0)" P="punto(cos(t), sin(t), rastro)" r="segmento(O, P)"` — cada objeto, un
  parámetro con su construcción, dibujados en orden: `punto(x, y)` (luego `P.x`, `P.y` en las fórmulas),
  `segmento(A, B)`, `flecha`, `recta`, `circulo(C, r)`, `poligono(A, B, C…)`, `grafica(fórmula de x)`,
  `curva(fx, fy, s, desde, hasta)`, `texto(A, 'P = ({P.x}, {P.y})')`; un punto, por su nombre o un par `(P.x, 0)`;
  opciones `color=1 ancho=3 discontinua relleno=2 nombre rastro`. La pieza: `x=`, `y=` (misma escala; `escala=libre`),
  `ejes=no`, `leyenda="$\theta$ = {t}; …"`. `animar=t` pone ▶ junto al deslizador `t` (`duracion=5`, `bucle=no`;
  empieza parada: lo impreso es el valor inicial). Una escena antes que una pieza propia o un lienzo de JS.

Una pieza que el sistema no tiene, PROPIA del códice: sigue `md/piezas/GUIA.md` (corta; la misma que usa un modelo
de lenguaje para proponerlas con la tarea «Proponer una pieza interactiva», `herramientas/piezas/proponer_pieza.jl`,
cuyas propuestas el autor revisa, vivas, en la bandeja; si la pieza la escribes tú, no hace falta pasar por ella). Lo normal es `libroPiezas.crear('nombre', {parametros, formulas, dibujar, leyenda})`
en `md/libro/piezas/<nombre>.js` (añadido a `[web] scripts` de `libro.toml`): la librería pone ejes, deslizadores,
alto y leyenda, y la pieza solo dibuja con sus lápices (`d.curva`, `d.punto`, `d.segmento`, `d.flecha`,
`d.poligono`, `d.texto`). Valen en ella `animar=n`, `ejes=no` y `escala=igual|libre` en la línea. Con `tabla(d)` lleva al lado una tabla de valores (`{columnas, filas, marcada}`), y en la
leyenda y la tabla valen fórmulas TeX entre `$…$` (con la barra doble en las cadenas de JavaScript). Para empezar, copia `md/piezas/plantilla.js` (la regla del trapecio, comentada). Si
necesita más (arrastrar, pasos), `libroPiezas.registrar` con la API completa (cabecera de
`md/piezas.js`). Si serviría a cualquier códice, propónsela al autor para el sistema: se hace en su repositorio, no
aquí.

## 3. Bloques de JavaScript con lienzo (animaciones e interacción)

    ~~~~ JS live
    {
        const g = lienzo(600, 300);            // un <canvas> que se ve bajo el bloque
        let t = 0;
        deslizador("velocidad", {min: 0, max: 5, valor: 1, paso: 0.1}, v => { … });
        (function cuadro() { … g.getContext('2d') …; t++; requestAnimationFrame(cuadro); })();
    }
    ~~~~

- ENTRE LLAVES si anima o atiende eventos: los bloques de una página comparten el espacio global, y otro bloque que
  redefina `g` haría que la animación dibujara en su lienzo.
- `cargar("x.js")` para librerías, `import("url").then(…)` para módulos ES (three.js para WebGL).
- Funciona sin servidor y en la web publicada; lo que depende de Julia (`julia(…)`) necesita el servidor: el bloque
  debe verse bien sin él (con lo compartido y guardado).
- Detalles: `md/ejecutor_javascript.js` y el capítulo «Julia y JavaScript juntos» del tutorial.

## 4. Figuras de Julia y figuras fijas

- En un bloque `~~~~ Julia live`, la figura de Plots es su resultado; se guarda con `guardar_resultados.jl` (el panel
  avisa cuando hay que rehacerlo). Menos de ~15 s, con semilla si hay azar, datos con `joinpath(@__DIR__, …)`.
- `~~~~ Julia live interactivo`: plotly (girar, acercar); solo para 3D o figuras densas, porque pesa en el fichero de
  salidas y en el PDF.
- Figura fija: mejor PROPIA y REPRODUCIBLE, generada por `img/figuras.jl` del capítulo; cada imagen, en
  `img/creditos.json` (origen, autor, licencia). Una ajena, solo con licencia comprobada.

## 5. Páginas incrustadas

    <div class="incrustado" data-src="ruta.html" data-boton="▶ Abrir el simulador" data-sobre-imagen></div>

En UNA línea; no se carga hasta que se pulsa; con `data-sobre-imagen`, ocupa el sitio de la imagen que la sigue (que
queda como cartel y al imprimir). Opciones: `md/incrustados.js`.

## 6. Comprobar

0. `julia --project=Julia/Servidor herramientas/piezas/comprobar_piezas.jl` (todas las piezas del códice; o
   `--linea=':::pieza …'`, y `--codigo=md/libro/piezas/x.js` para una propia, que revisa además su código;
   `--capturas=carpeta` deja una imagen de cada una para mirarla): monta cada pieza en Chrome sin ventana y dice si
   no se monta, si da errores (con qué deslizador), si no dibuja nada, si un deslizador no hace nada o tarda, si al animarla (▶) no cambia.
1. Abrir la página (el capítulo, o la diapositiva) y mirar que la pieza se dibuja sin aviso rojo, que sus deslizadores
   hacen lo esperado y que los valores iniciales cuentan ya algo (es lo que se imprime y lo que ve quien no toca).
   Si tienes forma de abrirla tú en un navegador, hazlo; si no, dile al autor exactamente qué mirar.
2. En las de algoritmo, recorrer los pasos hasta el final: que el resultado sea el que dice el texto.
3. Bloques de Julia: `guardar_resultados.jl` (o «Poner al día» en el panel). Figuras nuevas: en `img/creditos.json`.
4. Al imprimir (o en el PDF del códice) queda la figura del momento, sin botones: que se entienda así.

## Mantener esta skill

La mantiene el repositorio del sistema: al añadir o cambiar una pieza (o la API de los bloques de JavaScript), se
actualiza esta skill en el mismo cambio y se propaga. Si al usarla en un códice falta algo o hay un escollo nuevo,
díselo al autor para llevarlo al sistema.
