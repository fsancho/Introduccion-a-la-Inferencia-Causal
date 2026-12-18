---
name: codice-figuras-y-piezas
description: Put into a chapter or a presentation of a codex a figure the reader plays with or that moves: the INTERACTIVE WIDGETS (:::widget function, sequence, tangent, parametric/polar, slopes, geometry, table, graph with its step-by-step algorithms, sort, scene: a figure described in the line that moves by itself with animate=t), JavaScript blocks with a live canvas (animations, controls, three.js), Julia figures (static or interactive with plotly), embedded pages and reproducible fixed figures. Use it to choose which one fits, write it right the first time and check it.
---

*English version of [SKILL.md](SKILL.md), for codices in English; if they disagree, the Spanish one rules.*

# Figures, animations and widgets in a codex

This skill belongs to the SYSTEM (it travels to each codex): nothing specific to one codex in it. Summary in
`herramientas/CONVENTIONS.md` (§2 and §3); the full reference of each widget, in the header of its file,
`md/piezas/<widget>.js` (in Spanish; the English names of the widgets are in `ALIAS` of `md/piezas.js`, and
those of their options, in the header of each file when it has them), the English guide in `md/piezas/GUIA.en.md`, and the
library in `md/piezas.js`. The chapter «Writing a chapter» of the system tutorial teaches them live.

## 1. What fits each case

| What is wanted | What to use |
|---|---|
| The reader moves a parameter and sees the effect (families of functions, a sequence and its limit, the tangent, a curve, a differential equation, a geometric construction) | a **widget** (one line, no code; no server; it prints with its initial values) |
| A graph to explore or change; an algorithm on it step by step (traversals, Dijkstra, Prim, Kruskal) | `:::widget graph` (with `algorithm=`) |
| A sorting algorithm step by step | `:::widget sort` |
| Some objects (points, segments, vectors, circles, polygons, curves, texts) that depend on sliders or MOVE BY THEMSELVES (a rolling wheel, a point running along a curve and leaving its trace) | `:::widget scene` (with `animate=t`), rather than a JS block |
| A long table to sort and search in | `:::widget table` |
| A figure computed by the CODEX'S CODE (its Julia libraries) | a `~~~~ Julia live` block that draws with Plots (its result is saved) |
| A 3D or very dense figure to rotate and zoom | `~~~~ Julia live interactive` (plotly; heavy: only if needed) |
| A custom animation or interaction (simulations, automata, WebGL) | a `~~~~ JS live` block with `canvas(width, height)`, between braces |
| Julia computes and the browser draws or attends to the reader | Julia `share("x", value)` + JS `shared.x`; or JS calls `julia(code, variables)` with `slider`/`button` |
| An application or simulator that already exists as a web page | an **embedded page** (`<div class="incrustado" …>`) |
| A fixed figure for the text | a REPRODUCIBLE figure: the chapter's `img/figuras.jl` + `img/creditos.json` |

Preference: the simplest thing that works. A widget rather than a JS block (no code to maintain, it works without a
server and on the published website); a JS block rather than an embedded page; nothing interactive if a fixed figure
tells it just as well. And don't overload: one well-chosen widget per section is worth more than five.

## 2. Widgets: how they are written

A LINE ON ITS OWN (`:::widget`, with the English names; in Spanish, `:::pieza`, with the Spanish ones: both work in
any codex):

    :::widget name parameter=value parameter="formula with spaces" …

- **Formulas** in quotes, as in mathematics: `+ - * / ^`, `2x`, `3sin(x)`, `pi`, `e`, and `sin cos tan asin acos
  atan sinh cosh tanh exp ln log log2 log10 sqrt abs floor ceil round sign min max`. Nothing else (free text is not
  evaluated).
- **Ranges** `min..max` (or `min..max@start`): a slider that starts in the middle (or at `start`); arithmetic is
  allowed, `-2pi..2pi@pi/2`. Those of `n k m i j N` with integer ends go one by one. The one of the widget's variable
  (`x`, `n`, `t`) is the stretch drawn, and the one of `y`, the height. A bare number, a constant. A name ending in
  digits comes out with a subscript (`y0` → y₀), and the name of a Greek letter, with the letter (`theta` → θ,
  `omega0` → ω₀), on the slider and in the legend.
- If something is wrong, the widget says so IN ITS PLACE, in red (and the page carries on).
- They work inside a `!!!` block or a tab (with its indentation) and on a slide.

The system's widgets (all the parameters, in the header of `md/piezas/<widget>.js`):

- `function`: `f="a*sin(b*x)" a=0..2 b=1..5 x=-6..6` — one or several functions of x (f, g, h…), each with its colour.
- `sequence`: `a="(1 + 1/n)^n" n=1..40 limit=e` — terms as points; `limit=` draws the line of the limit.
- `tangent`: `f="x^3 - 3x" x=-3..3 a=-2..2@1 h=0.01..2` — the tangent at `a` (it is dragged) and, with `h`, the secant.
- `parametric`: `x="cos(3t)" y="sin(2t)" t=0..2pi`; or `:::widget polar r="1 + cos(t)"` — traced with «▶ Trace».
- `slopes`: `f="x - y" x=-3..3 y=-3..3 h=0.1..1` — slope field of y′ = f(x, y), the solution through the point
  clicked (or `x0`, `y0`) and, with `h`, Euler.
- `geometry`: `A=(0,0) B=(4,0) C=(1,3) O="circumcenter(A,B,C)" polygons="ABC" circles="OA" measures="AB angle(ABC)"`
  — free points that are dragged (`step=0.5`, to a grid); constructed: `midpoint centroid circumcenter incenter
  orthocenter projection intersection reflection`; `segments`, `lines`; measures `AB angle(ABC) area(…) perimeter(…)`.
- `table`: on the line before a markdeep table (which prints the same) or `data="x.csv"`; `search=yes|no`.
- `graph`: `nodes="A B C" edges="A-B B>C:3"` (`-` undirected, `>` directed, `:weight`; `A@20,30` fixes the place in
  % of the width and height; `editable=no`). «Copy the line» gives the widget with the graph as it is: the quickest way
  to DRAW the graph of a chapter is to ask the author to place it with the mouse and paste that line.
  STEP BY STEP: `algorithm=bfs|dfs|dijkstra|prim|kruskal from=S to=T` (Prim and Kruskal, undirected; without weights,
  each edge weighs 1; neighbours, in name order).
- `sort`: `data="5 2 8 1 9" algorithm=bubble|insertion|selection|merge|quick` (or `n=12`: shuffled numbers, with
  «🔀 Other data»); up to 60.
- `scene`: `t=0..2pi animate=t O="point(0, 0)" P="point(cos(t), sin(t), trace)" r="segment(O, P)"` — each object, a
  parameter with its construction, drawn in order: `point(x, y)` (then `P.x`, `P.y` in the formulas),
  `segment(A, B)`, `arrow`, `line`, `circle(C, r)`, `polygon(A, B, C…)`, `graph(formula of x)`,
  `curve(fx, fy, s, from, to)`, `text(A, 'P = ({P.x}, {P.y})')`; a point, by its name or a pair `(P.x, 0)`;
  options `color=1 width=3 dashed fill=2 label trace`. The widget: `x=`, `y=` (same scale; `scale=free`),
  `axes=no`, `legend="$\theta$ = {t}; …"`. `animate=t` puts ▶ next to the slider `t` (`duration=5`, `loop=no`;
  it starts stopped: what is printed is the initial value). A scene rather than a widget of your own or a JS canvas.

A widget the system does not have, the codex's OWN: follow `md/piezas/GUIA.en.md` (short; the English version of
`md/piezas/GUIA.md`, the one a language model uses to propose them with the task «Propose an interactive widget»,
`herramientas/piezas/proponer_pieza.jl`, whose proposals the author reviews, live, in the tray; if you write the widget
yourself, there is no need to go through it). The usual way is `libroPiezas.crear('name', {parametros, formulas,
dibujar, leyenda})` in `md/libro/piezas/<name>.js` (added to `[web] scripts` of `libro.toml`): the library puts the
axes, sliders, height and legend, and the widget only draws with its pens (`d.curva`, `d.punto`, `d.segmento`,
`d.flecha`, `d.poligono`, `d.texto`). In it, `animate=n`, `axes=no` and `scale=equal|free` work on the line. With
`tabla(d)` it carries a table of values beside it (`{columnas, filas, marcada}`), and in the legend and the table TeX
formulas between `$…$` work (with the double backslash in JavaScript strings). To start, copy
`md/piezas/plantilla.js` (the trapezoidal rule, commented). If it needs more (dragging, steps),
`libroPiezas.registrar` with the full API (header of `md/piezas.js`). If it would serve any codex, propose it to the
author for the system: it is done in its repository, not here.

## 3. JavaScript blocks with a canvas (animation and interaction)

    ~~~~ JS live
    {
        const g = canvas(600, 300);            // a <canvas> shown under the block
        let t = 0;
        slider("speed", {min: 0, max: 5, value: 1, step: 0.1}, v => { … });
        (function frame() { … g.getContext('2d') …; t++; requestAnimationFrame(frame); })();
    }
    ~~~~

- BETWEEN BRACES if it animates or handles events: the blocks of a page share the global space, and another block that
  redefines `g` would make the animation draw on its canvas.
- `load("x.js")` for libraries, `import("url").then(…)` for ES modules (three.js for WebGL).
- It works without a server and on the published website; what depends on Julia (`julia(…)`) needs the server: the
  block must look right without it (with what is shared and saved).
- Details: `md/ejecutor_javascript.js` and the tutorial's chapter «Runnable code».

## 4. Julia figures and fixed figures

- In a `~~~~ Julia live` block, the Plots figure is its result; it is saved with `guardar_resultados.jl` (the panel
  warns when it has to be redone). Under ~15 s, with a seed if there is randomness, data with `joinpath(@__DIR__, …)`.
- `~~~~ Julia live interactive`: plotly (rotate, zoom); only for 3D or dense figures, because it weighs in the outputs
  file and in the PDF.
- Fixed figure: better ONE'S OWN and REPRODUCIBLE, generated by the chapter's `img/figuras.jl`; each image, in
  `img/creditos.json` (origin, author, licence). Someone else's, only with a checked licence.

## 5. Embedded pages

    <div class="incrustado" data-src="path.html" data-boton="▶ Open the simulator" data-sobre-imagen></div>

On ONE line; it is not loaded until the button is pressed; with `data-sobre-imagen`, it takes the place of the image
that follows it (which stays as a poster and when printing). Options: `md/incrustados.js`.

## 6. Checking

0. `julia --project=Julia/Servidor herramientas/piezas/comprobar_piezas.jl` (all the codex's widgets; or
   `--linea=':::widget …'`, and `--codigo=md/libro/piezas/x.js` for one of your own, which also reviews its code;
   `--capturas=folder` leaves an image of each to look at; in the panel, task «Check the interactive widgets»): it
   mounts each widget in headless Chrome and says whether it does not mount, gives errors (with which slider), draws
   nothing, whether a slider does nothing or is slow, whether animating it (▶) changes nothing.
1. Open the page (the chapter, or the slide) and check that the widget draws without a red warning, that its sliders do
   what is expected and that the initial values already tell something (it is what is printed and what someone who
   does not touch it sees). If you have a way of opening it yourself in a browser, do it; if not, tell the author
   exactly what to look at.
2. In those with an algorithm, step through to the end: the result must be what the text says.
3. Julia blocks: `guardar_resultados.jl` (or «Bring up to date» in the panel). New figures: in `img/creditos.json`.
4. When printing (or in the codex's PDF) the figure of the moment remains, without buttons: it must make sense that
   way.

## Maintaining this skill

It is maintained by the system repository: when adding or changing a widget (or the API of the JavaScript blocks), this
skill is updated in the same change and propagated. If while using it in a codex something is missing or there is a
new pitfall, tell the author so it can be brought to the system.
