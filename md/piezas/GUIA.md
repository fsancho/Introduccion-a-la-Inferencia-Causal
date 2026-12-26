# Guía para hacer una pieza interactiva de un códice

Para quien hace una pieza: el autor, Claude Code (skill `codice-figuras-y-piezas`) o un modelo de lenguaje al que se
le pide (tarea «Proponer una pieza interactiva», `herramientas/piezas/proponer_pieza.jl`; PLAN.md §10.12). Es corta a propósito: todo lo necesario para hacer bien una pieza sencilla a la primera.

Una PIEZA es una figura con la que el lector juega (deslizadores, puntos que se arrastran, pasos), que el autor pone
en un capítulo o en una diapositiva con UNA LÍNEA, sin programar. Funciona sin servidor, en la web publicada y al
imprimir (con sus valores iniciales).

## 1. Primero: ¿sirve una pieza que ya existe?

Casi siempre es lo mejor: no hay código que revisar ni que mantener. Antes de escribir una pieza nueva, mira si lo
que se quiere mostrar se hace con una de estas, eligiendo sus parámetros:

| Pieza | Para | Ejemplo |
|---|---|---|
| `funcion` | una o varias funciones de x con parámetros | `:::pieza funcion f="a*sin(b*x)" a=0..2 b=1..5 x=-6..6` |
| `sucesion` | los términos de una sucesión y su límite | `:::pieza sucesion a="(1 + 1/n)^n" n=1..40 limite=e` |
| `tangente` | la tangente en un punto y la secante | `:::pieza tangente f="x^3 - 3x" x=-3..3 a=-2..2@1 h=0.01..2` |
| `parametrica` | una curva (x(t), y(t)) que se recorre | `:::pieza parametrica x="cos(3t)" y="sin(2t)" t=0..2pi` |
| `polar` | una curva en polares r(t) | `:::pieza polar r="1 + a*cos(t)" t=0..2pi a=0..2@1` |
| `pendientes` | campo de pendientes de y′ = f(x, y), su solución y Euler | `:::pieza pendientes f="x - y" x=-3..3 y=-3..3 h=0.1..1` |
| `geometria` | puntos que se arrastran, construcciones y medidas | `:::pieza geometria A=(0,0) B=(4,0) C=(1,3) poligonos="ABC" medidas="angulo(ABC)"` |
| `tabla` | una tabla que se ordena y en la que se busca | `:::pieza tabla` (en la línea antes de la tabla) o `datos="x.csv"` |
| `grafo` | un grafo que se edita; un algoritmo sobre él, paso a paso | `:::pieza grafo nodos="S A B" aristas="S-A:2 A-B:1 S-B:4" algoritmo=dijkstra desde=S` |
| `ordenar` | un algoritmo de ordenación, paso a paso | `:::pieza ordenar datos="5 2 8 1 9" algoritmo=rapida` |
| `escena` | una figura descrita en la línea (puntos, segmentos, circunferencias, curvas, textos) que se mueve con sus deslizadores o SOLA (`animar=t`) | `:::pieza escena t=0..2pi animar=t O="punto(0, 0)" P="punto(cos(t), sin(t), rastro)" r="segmento(O, P)"` |

Todos los parámetros de cada una, en la cabecera de su fichero, `md/piezas/<pieza>.js`. En un códice en inglés,
`:::widget` y los nombres en inglés que dice cada fichero.

**La escena** es lo primero que hay que mirar antes de escribir código: casi todo lo que sería una pieza propia «que
dibuja unas cosas cuyas coordenadas dependen de los deslizadores» cabe en una línea. Cada objeto es un parámetro con su
nombre y su construcción entre comillas, y se dibujan en el orden de la línea: `punto(x, y)` (sus coordenadas, `P.x` y
`P.y`, valen en las fórmulas que siguen), `segmento(A, B)`, `flecha(A, B)`, `recta(A, B)`, `circulo(C, r)`,
`poligono(A, B, C…)`, `grafica(fórmula de x)`, `curva(fx, fy, s, desde, hasta)` y `texto(A, 'P = ({P.x}, {P.y})')`; un
punto se da por su nombre o como un par, `(P.x, 0)`. Al final de cada construcción, sus opciones: `color=1`, `ancho=3`,
`discontinua`, `relleno=2`, `nombre` (un punto con su nombre al lado) y `rastro` (un punto que deja su camino al
moverse). La pieza: `x=` e `y=` (lo que se ve, a la misma escala salvo `escala=libre`), `ejes=no`,
`leyenda="$\theta$ = {t}; otra línea"` y, para que se mueva sola, `animar=t` (un botón ▶ junto al deslizador `t`;
`duracion=5`, en segundos; `bucle=no`). Ejemplo, la cicloide:

    :::pieza escena t=0..4pi animar=t duracion=8 x=-1..14 y=-1..3 C="punto(t, 1)" P="punto(t - sin(t), 1 - cos(t), rastro, color=1)" rueda="circulo(C, 1)" radio="segmento(C, P)"

`animar=`, `ejes=no` y `escala=igual|libre` valen también en cualquier pieza hecha con `crear` (§3).

## 2. La línea de una pieza

    :::pieza nombre parámetro=valor parámetro="valor con espacios" …

Una línea sola, con una línea en blanco antes y después. Cada parámetro es una de tres cosas:

- **Una fórmula**, entre comillas. Se escribe como en matemáticas: `+ - * / ^`, paréntesis, `2x` y `3sin(x)` (el
  producto se puede omitir), `pi` (o `π`), `e`, y SOLO estas funciones: `sin cos tan asin acos atan sinh cosh tanh exp
  ln log log2 log10 sqrt abs floor ceil round sign min max`. Las letras de una fórmula tienen que ser sus variables
  (`x`, `t`…), sus deslizadores o sus constantes; si no, la pieza avisa en rojo en su sitio.
- **Un rango**, `mín..máx` o `mín..máx@inicio`: un DESLIZADOR que empieza en el medio (o en `inicio`). Se pueden
  escribir cuentas: `-2pi..2pi@pi/2`. Un deslizador con nombre de letra griega (`theta`, `alpha`, `omega0`…) se ve con
  la letra (θ, α, ω₀), también en las fórmulas de la leyenda. Los llamados `n k m i j N`, con extremos enteros, van de uno en uno.
  Dos rangos tienen un sentido fijo: `x=mín..máx` es lo que se ve en horizontal y `y=mín..máx` en vertical (si no
  se da `y`, la pieza calcula el alto).
- **Un número**: una constante, `a=2`.

## 3. Una pieza propia: `libroPiezas.crear`

Cuando ninguna sirve. La pieza es un fichero de JavaScript del códice, `md/libro/piezas/<nombre>.js`, que se descarga en las
páginas que la usan. Se declara en `[web] scripts` de `libro.toml` (`scripts = ["md/libro/piezas/<nombre>.js"]`). Dentro,
UNA llamada:

```js
libroPiezas.crear('nombre', {
    parametros: 'f="x^2" a=0 b=2 n=1..20@3 x=-0.5..2.5',  // por omisión, con la sintaxis de la línea (§2)
    formulas: {f: ['x']},                                   // cada fórmula y SUS variables
    igualEscala: false,                                     // true: los dos ejes a la misma escala (geometría, vectores)
    alto: function (d) { return {min: -1, max: 1}; },       // opcional: el alto (si no, y= o el de las fórmulas de x)
    dibujar: function (d) { /* … con los lápices de d … */ },
    leyenda: function (d) { return [[0, 'texto'], [1, 'otro']]; },  // opcional
    tabla: function (d) { return {columnas: ['$n$', '$a_n$'], filas: [[1, 0.5], [2, 0.75]], marcada: 1}; }  // opcional
});
```

Y en el capítulo: `:::pieza nombre` (con lo de `parametros`) o `:::pieza nombre f="sin(x)" n=1..50` (lo que se
escribe en la línea MANDA sobre `parametros`). En la línea (o en `parametros`) valen además, en cualquier pieza:
`animar=n` (el deslizador `n` se mueve solo al pulsar ▶; `duracion=5` segundos, `bucle=no`), `ejes=no` (sin ejes ni
rejilla) y `escala=igual|libre` (manda sobre `igualEscala`).

La librería pone los ejes con sus números, un deslizador por cada rango (salvo `x` e `y`), el alto, la leyenda, la
tabla y los avisos de error; y vuelve a llamar a `dibujar`, `leyenda` y `tabla` cada vez que el lector mueve un
deslizador. Quien hace
la pieza solo escribe lo que la hace distinta.

### Lo que recibe `dibujar(d)`, `leyenda(d)` y `tabla(d)`

| | |
|---|---|
| `d.v.a`, `d.v.n`… | el valor de ahora de cada deslizador y de cada constante |
| `d.f.f(x)` | la fórmula `f` como función, con sus variables en el orden de `formulas` (`{g: ['x', 'y']}` → `d.f.g(x, y)`) |
| `d.formula.f` | el texto de la fórmula `f` (para la leyenda: `d.bonita(d.formula.f)`) |
| `d.xmin d.xmax d.ymin d.ymax` | lo que se ve |
| `d.formato(número)` | un número para leerlo (con la coma decimal del idioma, sin ceros de más) |
| `d.bonita(texto)` | una fórmula en HTML para leerla (`x^2` → x²) |
| `d.color(i)` | el color `i` |

### Los lápices (en coordenadas de la gráfica, no en píxeles)

| | |
|---|---|
| `d.curva(fn, desde, hasta, color, {ancho, discontinua})` | la gráfica de `fn(x)` (corta sola en las asíntotas) |
| `d.segmento(x1, y1, x2, y2, color, {ancho, discontinua})` | un segmento |
| `d.flecha(x1, y1, x2, y2, color, {ancho})` | un vector |
| `d.punto(x, y, color, radio)` | un punto |
| `d.poligono([[x, y], …], relleno, borde)` | un polígono (relleno translúcido; `null` para no rellenar o no bordear) |
| `d.texto(x, y, 'texto', color)` | un texto junto al punto (x, y) |

Los COLORES: un número, `0` el del códice, `1` rojo, `2` verde, `3` morado, `4` naranja (así casan con la leyenda), o
uno de CSS como `'#999'`. Para algo que los lápices no hacen, `d.g` (el contexto 2D del lienzo) y `d.ej` (`d.ej.x(v)` y
`d.ej.y(v)` pasan de la gráfica a píxeles).

### La leyenda, la tabla y las fórmulas

La LEYENDA: una lista de líneas `[color, texto en HTML]`; es el sitio de los NÚMEROS que cambian (un área, un error,
una pendiente). Se rehace con cada deslizador.

La TABLA (opcional): `tabla(d)` devuelve `{columnas: [...], filas: [[...], ...], marcada: i}`: los encabezados, las
filas (cada una, una lista de celdas: los números salen con `d.formato` solos; los textos, en HTML) y, si se quiere, la
fila `i` (desde 0) que se resalta, que la tabla pone a la vista. Va AL LADO de la gráfica (debajo, si no cabe: en el
móvil y al imprimir), tan alta como ella y con barra si tiene muchas filas. Para lo que se calcula paso a paso (los
términos de una suma, las iteraciones de un método, los valores de una tabla de verdad); no más de unos cientos de filas.

FÓRMULAS: en la leyenda y en la tabla, una fórmula TeX entre dólares, `'$\\Delta x$'` (en una cadena de JavaScript la
barra va DOBLE). Las dibuja MathJax cuando el texto cambia, un momento después: mejor la fórmula FIJA y el número que
cambia fuera, `'$S_n$ = ' + d.formato(s)`, que `'$S_n = ' + s + '$'`. En el lienzo (`d.texto`) no hay fórmulas.

## 4. Reglas

1. **Solo lo de esta guía.** Nada de `fetch`, `XMLHttpRequest`, `eval`, `new Function`, `localStorage`, `document.cookie`,
   `import`, temporizadores sin fin ni tocar la página fuera de la pieza: se ejecuta en el navegador de cada lector.
2. **Rápida**: `dibujar` se llama con cada movimiento del deslizador; nada de bucles de millones (unas decenas de miles
   de operaciones, como mucho).
3. **Valores iniciales que ya cuentan algo**: son lo que se imprime y lo que ve quien no toca nada.
4. **Pocos deslizadores** (de uno a tres): cada uno, una pregunta que el lector se hace.
5. **Los textos en el idioma del códice**, y los nombres de los deslizadores, como en el capítulo (si el texto llama `n`
   al número de trapecios, el deslizador también).
6. **El nombre de la pieza**: minúsculas, sin espacios ni tildes; que no sea el de una del §1.
7. **Que no reviente**: si una fórmula da `NaN` o `Infinity` en algún punto, los lápices lo saltan; no hace falta
   comprobarlo, pero sí no dividir entre un deslizador que puede valer 0 sin pensarlo.

## 5. Tres ejemplos completos

**Con una fórmula**: la regla del trapecio. Es `md/piezas/plantilla.js`, comentada línea a línea (cópiala para
empezar):

```js
libroPiezas.crear('trapecios', {
    parametros: 'f="x^2" a=0 b=2 n=1..20@3 x=-0.5..2.5',
    formulas: {f: ['x']},
    dibujar: function (d) {
        var a = d.v.a, b = d.v.b, n = d.v.n, h = (b - a) / n;
        for (var i = 0; i < n; i++) {
            var x0 = a + i * h, x1 = x0 + h;
            d.poligono([[x0, 0], [x0, d.f.f(x0)], [x1, d.f.f(x1)], [x1, 0]], 1, 1);
        }
        d.curva(d.f.f, d.xmin, d.xmax, 0);
    },
    leyenda: function (d) {
        var a = d.v.a, b = d.v.b;
        var trapecios = function (n) {
            var h = (b - a) / n, s = (d.f.f(a) + d.f.f(b)) / 2;
            for (var i = 1; i < n; i++) { s += d.f.f(a + i * h); }
            return s * h;
        };
        var aprox = trapecios(d.v.n), integral = trapecios(2000);
        return [[0, '<i>f</i>(<i>x</i>) = ' + d.bonita(d.formula.f)],
                [1, d.v.n + ' trapecios: ' + d.formato(aprox)],
                ['#999', 'integral ≈ ' + d.formato(integral) + '; error: ' + d.formato(Math.abs(aprox - integral))]];
    }
});
```

En el capítulo: `:::pieza trapecios f="sin(x)" a=0 b=pi n=1..30@4 x=-0.5..3.6`.

**Sin fórmulas, con los ejes a la misma escala**: la suma de dos vectores.

```js
libroPiezas.crear('suma_vectores', {
    parametros: 'ux=-3..3@2 uy=-3..3@1 vx=-3..3@-1 vy=-3..3@2 x=-5..5 y=-4..4',
    igualEscala: true,
    dibujar: function (d) {
        var ux = d.v.ux, uy = d.v.uy, vx = d.v.vx, vy = d.v.vy;
        d.segmento(ux, uy, ux + vx, uy + vy, '#bbb', {discontinua: true});
        d.segmento(vx, vy, ux + vx, uy + vy, '#bbb', {discontinua: true});
        d.flecha(0, 0, ux, uy, 0);
        d.flecha(0, 0, vx, vy, 1);
        d.flecha(0, 0, ux + vx, uy + vy, 2, {ancho: 3});
        d.texto(ux, uy, 'u', 0);
        d.texto(vx, vy, 'v', 1);
        d.texto(ux + vx, uy + vy, 'u + v', 2);
    },
    leyenda: function (d) {
        return [[2, 'u + v = (' + d.formato(d.v.ux + d.v.vx) + ', ' + d.formato(d.v.uy + d.v.vy) + ')']];
    }
});
```

**Con una tabla al lado y fórmulas**: la suma de Riemann por la izquierda, rectángulo a rectángulo.

```js
libroPiezas.crear('riemann', {
    parametros: 'f="x^2" a=0 b=2 n=1..30@5 x=-0.3..2.3',
    formulas: {f: ['x']},
    dibujar: function (d) {
        var h = (d.v.b - d.v.a) / d.v.n;
        for (var i = 0; i < d.v.n; i++) {
            var x0 = d.v.a + i * h, y = d.f.f(x0);
            d.poligono([[x0, 0], [x0, y], [x0 + h, y], [x0 + h, 0]], 1, 1);
        }
        d.curva(d.f.f, d.xmin, d.xmax, 0);
    },
    tabla: function (d) {
        var h = (d.v.b - d.v.a) / d.v.n, filas = [], suma = 0;
        for (var i = 0; i < d.v.n; i++) {
            var x = d.v.a + i * h, area = d.f.f(x) * h;
            suma += area;
            filas.push([i, x, d.f.f(x), area, suma]);
        }
        return {columnas: ['$i$', '$x_i$', '$f(x_i)$', '$f(x_i)\\,\\Delta x$', '$\\sum$'], filas: filas, marcada: d.v.n - 1};
    },
    leyenda: function (d) {
        var h = (d.v.b - d.v.a) / d.v.n, s = 0;
        for (var i = 0; i < d.v.n; i++) { s += d.f.f(d.v.a + i * h) * h; }
        return [[0, '$f(x) = x^2$'],
                [1, '$\\sum_{i=0}^{n-1} f(x_i)\\,\\Delta x$ = ' + d.formato(s)],
                ['#999', '$\\int_0^2 x^2\\,dx = 8/3$']];
    }
});
```

En el capítulo: `:::pieza riemann` (o con otra función: `:::pieza riemann f="sqrt(x)" a=0 b=4 x=-0.3..4.3`).

## 6. Comprobarla

    julia --project=Julia/Servidor herramientas/piezas/comprobar_piezas.jl --codigo=md/libro/piezas/<nombre>.js --linea=':::pieza <nombre> …'

Revisa el código (solo lo de esta guía; un nombre libre) y la monta en Chrome sin ventana: dice si no se monta, si
da errores (y con qué deslizador en qué extremo), si no dibuja nada más que los ejes, si un deslizador no cambia nada
o tarda, si al animarla (▶) no cambia el dibujo; con `--capturas=carpeta`, una imagen. Sin opciones, comprueba todas las piezas de las páginas del códice
(tarea «Comprobar las piezas interactivas» del panel).

## 7. Errores frecuentes

- Usar en `dibujar` una fórmula que no está en `formulas` (`d.f.g` sin `g: […]`), o darle las variables en otro orden.
- Escribir en una fórmula una función que no está en la lista del §2 (`ln(x)` sí; `Math.sin(x)` o `log1p(x)`, no).
- Poner `x` o `y` como deslizadores: son lo que se ve. Para un punto que se mueve en horizontal, otro nombre (`a`, `x0`).
- Dibujar en píxeles con los lápices (son coordenadas de la gráfica) o en coordenadas con `d.g` (son píxeles).
- Olvidar añadir el fichero a `[web] scripts` de `libro.toml` (la pieza diría «No hay ninguna pieza…»).
- Una fórmula TeX con la barra sencilla en JavaScript (`'$\frac{1}{2}$'` pierde la barra: `'$\\frac{1}{2}$'`), con
  las llaves sin cerrar, o en `d.texto` (el lienzo no dibuja fórmulas: van en la leyenda o en la tabla).
- Una tabla cuyas filas no tienen tantas celdas como columnas, o con miles de filas.

## 8. Más allá

Para una pieza con algo que `crear` no da (arrastrar puntos con el ratón, pasos de un algoritmo),
`libroPiezas.registrar(nombre, function (div, p, L) { … })` con la librería completa (`L.grafica`, `L.controles`,
`L.pasos`…: la cabecera de `md/piezas.js`), y como modelo, una pieza del sistema parecida (`md/piezas/tangente.js`,
`md/piezas/ordenar.js`). Si la pieza serviría a cualquier códice, mejor proponerla para el sistema.
