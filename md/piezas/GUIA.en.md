# Guide to making an interactive widget of a codex

*English version of [GUIA.md](GUIA.md); if they disagree, the Spanish one rules.*

For whoever makes a widget: the author, Claude Code (skill `codice-figuras-y-piezas`) or a language model asked to
(task «Propose an interactive widget (LLM)», `herramientas/piezas/proponer_pieza.jl`; PLAN.md §10.12). It is short on purpose: all that is needed to get a simple widget right the first time.

A WIDGET is a figure the reader plays with (sliders, draggable points, steps), which the author puts in a chapter or a
slide with ONE LINE, without programming. It works without a server, on the published website and when printed (with
its initial values).

## 1. First: does an existing widget do it?

Almost always the best choice: no code to review or maintain. Before writing a new widget, check whether what you want
to show can be done with one of these, choosing its parameters:

| Widget | For | Example |
|---|---|---|
| `function` | one or more functions of x with parameters | `:::widget function f="a*sin(b*x)" a=0..2 b=1..5 x=-6..6` |
| `sequence` | the terms of a sequence and its limit | `:::widget sequence a="(1 + 1/n)^n" n=1..40 limit=e` |
| `tangent` | the tangent at a point and the secant | `:::widget tangent f="x^3 - 3x" x=-3..3 a=-2..2@1 h=0.01..2` |
| `parametric` | a curve (x(t), y(t)) that is traced | `:::widget parametric x="cos(3t)" y="sin(2t)" t=0..2pi` |
| `polar` | a curve in polar coordinates r(t) | `:::widget polar r="1 + a*cos(t)" t=0..2pi a=0..2@1` |
| `slopefield` | slope field of y′ = f(x, y), its solution and Euler | `:::widget slopefield f="x - y" x=-3..3 y=-3..3 h=0.1..1` |
| `geometry` | draggable points, constructions and measures | `:::widget geometry A=(0,0) B=(4,0) C=(1,3) polygons="ABC" measures="angle(ABC)"` |
| `table` | a table that can be sorted and searched | `:::widget table` (on the line before the table) or `data="x.csv"` |
| `graph` | a graph that can be edited; an algorithm on it, step by step | `:::widget graph nodes="S A B" edges="S-A:2 A-B:1 S-B:4" algorithm=dijkstra from=S` |
| `sort` | a sorting algorithm, step by step | `:::widget sort data="5 2 8 1 9" algorithm=quick` |
| `scene` | a figure described in the line (points, segments, circles, curves, texts) that moves with its sliders or BY ITSELF (`animate=t`) | `:::widget scene t=0..2pi animate=t O="point(0, 0)" P="point(cos(t), sin(t), trace)" r="segment(O, P)"` |

All the parameters of each one, in the header of its file, `md/piezas/<widget>.js` (the files keep the system's Spanish
names: `funcion`, `sucesion`, `tangente`, `parametrica`, `pendientes`, `geometria`, `tabla`, `grafo`, `ordenar`,
`escena`; the Spanish names, and `:::pieza`, work too).

**The scene** is the first thing to look at before writing code: almost anything that would be a custom widget «that
draws some things whose coordinates depend on the sliders» fits in one line. Each object is a parameter with its name
and its construction in quotes, drawn in the order of the line: `point(x, y)` (its coordinates, `P.x` and `P.y`, can be
used in the formulas that follow), `segment(A, B)`, `arrow(A, B)`, `line(A, B)`, `circle(C, r)`, `polygon(A, B, C…)`,
`graph(formula of x)`, `curve(fx, fy, s, from, to)` and `text(A, 'P = ({P.x}, {P.y})')`; a point is given by its name
or as a pair, `(P.x, 0)`. At the end of each construction, its options: `color=1`, `width=3`, `dashed`, `fill=2`,
`label` (a point with its name beside it) and `trace` (a point that leaves its path as it moves). The widget: `x=` and
`y=` (what is shown, at the same scale unless `scale=free`), `axes=no`, `legend="$\theta$ = {t}; another line"` and, to
make it move by itself, `animate=t` (a ▶ button next to the slider `t`; `duration=5`, in seconds; `loop=no`). Example,
the cycloid:

    :::widget scene t=0..4pi animate=t duration=8 x=-1..14 y=-1..3 C="point(t, 1)" P="point(t - sin(t), 1 - cos(t), trace, color=1)" wheel="circle(C, 1)" spoke="segment(C, P)"

`animate=`, `axes=no` and `scale=equal|free` also work in any widget made with `crear` (§3).

## 2. The line of a widget

    :::widget name parameter=value parameter="value with spaces" …

A line on its own, with a blank line before and after. Each parameter is one of three things:

- **A formula**, in quotes. Written as in mathematics: `+ - * / ^`, parentheses, `2x` and `3sin(x)` (the product can
  be omitted), `pi` (or `π`), `e`, and ONLY these functions: `sin cos tan asin acos atan sinh cosh tanh exp ln log
  log2 log10 sqrt abs floor ceil round sign min max`. The letters in a formula must be its variables (`x`, `t`…), its
  sliders or its constants; otherwise the widget shows a warning in red in its place.
- **A range**, `min..max` or `min..max@start`: a SLIDER that starts in the middle (or at `start`). Arithmetic is
  allowed: `-2pi..2pi@pi/2`. A slider named after a Greek letter (`theta`, `alpha`, `omega0`…) is shown with the
  letter (θ, α, ω₀), also in the formulas of the legend. Those named `n k m i j N`, with integer ends, go one by one.
  Two ranges have a fixed meaning: `x=min..max` is what is shown horizontally and `y=min..max` vertically (if `y` is
  not given, the widget computes the height).
- **A number**: a constant, `a=2`.

## 3. A custom widget: `libroPiezas.crear`

When none will do. The widget is a JavaScript file of the codex, `md/libro/piezas/<name>.js`, downloaded in the pages
that use it. It is declared in `[web] scripts` in `libro.toml` (`scripts = ["md/libro/piezas/<name>.js"]`). Inside, ONE call (the API
uses the system's Spanish names, exactly as here):

```js
libroPiezas.crear('name', {
    parametros: 'f="x^2" a=0 b=2 n=1..20@3 x=-0.5..2.5',  // defaults, with the syntax of the line (§2)
    formulas: {f: ['x']},                                   // each formula and ITS variables
    igualEscala: false,                                     // true: both axes at the same scale (geometry, vectors)
    alto: function (d) { return {min: -1, max: 1}; },       // optional: the height (otherwise y= or that of the formulas of x)
    dibujar: function (d) { /* … with the pencils of d … */ },
    leyenda: function (d) { return [[0, 'text'], [1, 'another']]; },  // optional
    tabla: function (d) { return {columnas: ['$n$', '$a_n$'], filas: [[1, 0.5], [2, 0.75]], marcada: 1}; }  // optional
});
```

And in the chapter: `:::widget name` (with what is in `parametros`) or `:::widget name f="sin(x)" n=1..50` (what is
written in the line OVERRIDES `parametros`). In the line (or in `parametros`) these also work, in any widget:
`animate=n` (the slider `n` moves by itself when ▶ is pressed; `duration=5` seconds, `loop=no`), `axes=no` (no axes
or grid) and `scale=equal|free` (overrides `igualEscala`).

The library adds the axes with their numbers, one slider per range (except `x` and `y`), the height, the legend, the
table and the error warnings; and calls `dibujar`, `leyenda` and `tabla` again every time the reader moves a slider.
Whoever makes the widget only writes what makes it different.

### What `dibujar(d)`, `leyenda(d)` and `tabla(d)` receive

| | |
|---|---|
| `d.v.a`, `d.v.n`… | the current value of each slider and each constant |
| `d.f.f(x)` | the formula `f` as a function, with its variables in the order of `formulas` (`{g: ['x', 'y']}` → `d.f.g(x, y)`) |
| `d.formula.f` | the text of the formula `f` (for the legend: `d.bonita(d.formula.f)`) |
| `d.xmin d.xmax d.ymin d.ymax` | what is shown |
| `d.formato(number)` | a number for reading (with the decimal separator of the language, no extra zeros) |
| `d.bonita(text)` | a formula in HTML for reading (`x^2` → x²) |
| `d.color(i)` | the color `i` |

### The pencils (in graph coordinates, not pixels)

| | |
|---|---|
| `d.curva(fn, from, to, color, {ancho, discontinua})` | the graph of `fn(x)` (breaks by itself at asymptotes) |
| `d.segmento(x1, y1, x2, y2, color, {ancho, discontinua})` | a segment (`ancho`: width; `discontinua`: dashed) |
| `d.flecha(x1, y1, x2, y2, color, {ancho})` | a vector |
| `d.punto(x, y, color, radius)` | a point |
| `d.poligono([[x, y], …], fill, border)` | a polygon (translucent fill; `null` for no fill or no border) |
| `d.texto(x, y, 'text', color)` | a text next to the point (x, y) |

COLORS: a number, `0` the codex's, `1` red, `2` green, `3` purple, `4` orange (so they match the legend), or a CSS one
such as `'#999'`. For something the pencils do not do, `d.g` (the 2D context of the canvas) and `d.ej` (`d.ej.x(v)` and
`d.ej.y(v)` convert from graph to pixels).

### The legend, the table and formulas

The LEGEND: a list of lines `[color, text in HTML]`; it is the place for the NUMBERS that change (an area, an error,
a slope). It is redone with every slider.

The TABLE (optional): `tabla(d)` returns `{columnas: [...], filas: [[...], ...], marcada: i}`: the headers, the rows
(each one a list of cells: numbers are formatted with `d.formato` by themselves; texts, in HTML) and, if wanted, the
row `i` (from 0) to highlight, which the table scrolls into view. It goes BESIDE the graph (below, if it does not fit:
on a phone and when printed), as tall as it and with a scrollbar if it has many rows. For what is computed step by step
(the terms of a sum, the iterations of a method, the values of a truth table); no more than a few hundred rows.

FORMULAS: in the legend and the table, a TeX formula between dollars, `'$\\Delta x$'` (in a JavaScript string the
backslash is DOUBLE). MathJax draws them when the text changes, a moment later: better the FIXED formula and the
changing number outside, `'$S_n$ = ' + d.formato(s)`, than `'$S_n = ' + s + '$'`. On the canvas (`d.texto`) there are
no formulas.

## 4. Rules

1. **Only what is in this guide.** No `fetch`, `XMLHttpRequest`, `eval`, `new Function`, `localStorage`,
   `document.cookie`, `import`, endless timers or touching the page outside the widget: it runs in every reader's browser.
2. **Fast**: `dibujar` is called on every movement of a slider; no loops of millions (a few tens of thousands of
   operations at most).
3. **Initial values that already tell something**: they are what gets printed and what is seen by whoever touches nothing.
4. **Few sliders** (one to three): each one, a question the reader asks.
5. **Texts in the language of the codex**, and the names of the sliders as in the chapter (if the text calls the
   number of trapezoids `n`, so does the slider).
6. **The name of the widget**: lowercase, no spaces or accents; not that of one in §1 (nor its Spanish name).
7. **It must not blow up**: if a formula gives `NaN` or `Infinity` somewhere, the pencils skip it; no need to check,
   but do not divide by a slider that can be 0 without thinking.

## 5. Three complete examples

**With a formula**: the trapezoidal rule. It is `md/piezas/plantilla.js`, commented line by line (in Spanish, named
`trapecios`; copy it to start):

```js
libroPiezas.crear('trapezoids', {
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
        var trapezoids = function (n) {
            var h = (b - a) / n, s = (d.f.f(a) + d.f.f(b)) / 2;
            for (var i = 1; i < n; i++) { s += d.f.f(a + i * h); }
            return s * h;
        };
        var approx = trapezoids(d.v.n), integral = trapezoids(2000);
        return [[0, '<i>f</i>(<i>x</i>) = ' + d.bonita(d.formula.f)],
                [1, d.v.n + ' trapezoids: ' + d.formato(approx)],
                ['#999', 'integral ≈ ' + d.formato(integral) + '; error: ' + d.formato(Math.abs(approx - integral))]];
    }
});
```

In the chapter: `:::widget trapezoids f="sin(x)" a=0 b=pi n=1..30@4 x=-0.5..3.6`.

**Without formulas, with both axes at the same scale**: the sum of two vectors.

```js
libroPiezas.crear('vector_sum', {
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

**With a table beside it and formulas**: the left Riemann sum, rectangle by rectangle.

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
        var h = (d.v.b - d.v.a) / d.v.n, rows = [], sum = 0;
        for (var i = 0; i < d.v.n; i++) {
            var x = d.v.a + i * h, area = d.f.f(x) * h;
            sum += area;
            rows.push([i, x, d.f.f(x), area, sum]);
        }
        return {columnas: ['$i$', '$x_i$', '$f(x_i)$', '$f(x_i)\\,\\Delta x$', '$\\sum$'], filas: rows, marcada: d.v.n - 1};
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

In the chapter: `:::widget riemann` (or with another function: `:::widget riemann f="sqrt(x)" a=0 b=4 x=-0.3..4.3`).

## 6. Checking it

    julia --project=Julia/Servidor herramientas/piezas/comprobar_piezas.jl --codigo=md/libro/piezas/<name>.js --linea=':::widget <name> …'

It reviews the code (only what is in this guide; a free name) and mounts it in headless Chrome: it says whether it
fails to mount, whether it gives errors (and with which slider at which end), whether it draws nothing but the axes,
whether a slider changes nothing or is slow, whether animating it (▶) does not change the drawing; with
`--capturas=folder`, an image. Without options, it checks all the widgets in the pages of the codex (panel task
«Check the interactive widgets»).

## 7. Common mistakes

- Using in `dibujar` a formula that is not in `formulas` (`d.f.g` without `g: […]`), or giving its variables in another order.
- Writing in a formula a function that is not in the list of §2 (`ln(x)` yes; `Math.sin(x)` or `log1p(x)`, no).
- Making `x` or `y` sliders: they are what is shown. For a point that moves horizontally, another name (`a`, `x0`).
- Drawing in pixels with the pencils (they are graph coordinates) or in coordinates with `d.g` (it is pixels).
- Forgetting to add the file to `[web] scripts` in `libro.toml` (the widget would say there is no such widget).
- A TeX formula with a single backslash in JavaScript (`'$\frac{1}{2}$'` loses the backslash: `'$\\frac{1}{2}$'`),
  with unclosed braces, or in `d.texto` (the canvas does not draw formulas: they go in the legend or the table).
- A table whose rows do not have as many cells as there are columns, or with thousands of rows.

## 8. Beyond

For a widget with something `crear` does not give (dragging points with the mouse, steps of an algorithm),
`libroPiezas.registrar(name, function (div, p, L) { … })` with the full library (`L.grafica`, `L.controles`,
`L.pasos`…: the header of `md/piezas.js`), and as a model, a similar system widget (`md/piezas/tangente.js`,
`md/piezas/ordenar.js`). If the widget would serve any codex, better propose it for the system.
