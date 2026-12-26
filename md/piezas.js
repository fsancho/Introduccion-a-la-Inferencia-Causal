/* =====================================================================
   piezas.js — las PIEZAS INTERACTIVAS (PLAN.md §10.9): figuras con las que el lector juega (una función con sus
   deslizadores, una sucesión…), que el autor pone desde el texto, sin escribir código, en un capítulo o en una
   diapositiva. Lo carga md/tema.js en todas las páginas; solo hace algo donde hay piezas, y cada pieza se descarga
   cuando una página la usa (md/piezas/<nombre>.js).

       :::pieza funcion f="sin(a*x)" x=-5..5 a=1..3
       :::pieza sucesion a="(1 + 1/n)^n" n=1..40 y=0..3 limite=e
       :::pieza tangente f="x^3 - 3x" x=-3..3 a=-2..2@1 h=0.01..2
       :::pieza parametrica x="cos(3t)" y="sin(2t)" t=0..2pi      (o :::pieza polar r="1 + cos(t)")
       :::pieza pendientes f="x - y" x=-3..3 y=-3..3 h=0.1..1      (y′ = f(x, y), su solución y Euler)
       :::pieza geometria A=(0,0) B=(4,0) C=(1,3) poligonos="ABC" medidas="angulo(ABC)"   (puntos que se arrastran)
       :::pieza tabla                       (justo antes de una tabla: se ordena y se busca en ella; o datos="x.csv")
       :::pieza grafo nodos="A B C" aristas="A-B B-C"     (un editor de grafos; A>B dirigida, A-B:3 con peso)
       :::pieza grafo nodos="S A B" aristas="S-A:2 A-B:1 S-B:4" algoritmo=dijkstra desde=S   (paso a paso)
       :::pieza ordenar datos="5 2 8 1 9 3" algoritmo=burbuja                                (paso a paso)
       :::pieza escena t=0..2pi animar=t P="punto(cos(t), sin(t), rastro)" r="segmento((0, 0), P)"   (una figura descrita)

   (en UNA línea; en un códice en inglés, también :::widget). markdeep-plus la cambia por
   <div class="pieza" data-pieza="funcion" data-p="…"> (los parámetros, en base64: markdeep no los toca) y este
   fichero la monta tras dibujar la página.

   LOS PARÁMETROS: nombre=valor, separados por espacios; un valor con espacios, entre comillas.
     - un RANGO, «mín..máx», es un deslizador que empieza en el medio (o «mín..máx@inicio»); en una pieza que dibuja,
       el de su variable (x, n) es el tramo que se dibuja y el de «y», el alto (si no, se calcula);
     - una FÓRMULA, entre comillas, se escribe como en matemáticas: + - * / ^, paréntesis, 2x o 3sin(x) (el producto
       se puede omitir), pi (o π), e, y sin cos tan asin acos atan sinh cosh tanh exp ln log log2 log10 sqrt abs floor
       ceil round sign min max; puede usar los deslizadores por su nombre;
     - un número, una constante.
   Lo que entiende cada pieza, en su fichero (md/piezas/).

   PIEZAS PROPIAS de un códice: un script suyo (md/libro/…, en [web] scripts de libro.toml) hace
       libroPiezas.registrar('nombre', function (div, p, L) { … })
   con `div` el sitio de la pieza, `p` sus parámetros ({nombre: {texto, numero, rango: {min, max, inicio, paso}}}) y
   `L` esta librería: L.formula(texto, variables) (una función de JavaScript, o un error que dice qué no entiende),
   L.controles(div, p, nombres, alCambiar) (los deslizadores), L.grafica(div, opciones) (unos ejes con su lienzo),
   L.aviso(div, texto), L.leyenda(div, [[color, html], …]), L.bonita(fórmula) (en HTML, para leerla), L.pasos(div,
   mostrar) (un reproductor de pasos, para contar un algoritmo) y L.t (los textos en el idioma del códice).
   Para una pieza SENCILLA (unos parámetros y un dibujo), mejor libroPiezas.crear(nombre, {parametros, formulas,
   dibujar, leyenda}): pone los ejes, los deslizadores, el alto y la leyenda (md/piezas/GUIA.md y md/piezas/plantilla.js).
   Estilos: md/piezas.css.
   ===================================================================== */
(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var BASE = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
    // Las piezas del sistema (cada una, su fichero en md/piezas/, que se descarga al usarla)
    var CATALOGO = {funcion: 'funcion.js', sucesion: 'sucesion.js', tangente: 'tangente.js', parametrica: 'parametrica.js', pendientes: 'pendientes.js', geometria: 'geometria.js', tabla: 'tabla.js', grafo: 'grafo.js', ordenar: 'ordenar.js', escena: 'escena.js'};
    var ALIAS = {'function': 'funcion', sequence: 'sucesion', tangent: 'tangente', parametric: 'parametrica', polar: 'parametrica', slopefield: 'pendientes', slopes: 'pendientes', geometry: 'geometria', table: 'tabla', graph: 'grafo', sort: 'ordenar', sorting: 'ordenar', scene: 'escena'};
    // Las PROPIAS del códice, {nombre: fichero}: también se descargan al usarlas (LIBRO.piezas lo escribe
    // herramientas/configuracion/aplicar.jl, mirando qué registra cada script de [web] scripts que está en md/libro/piezas/)
    var PROPIAS = (window.LIBRO && LIBRO.piezas && LIBRO.piezas.propias) || {};
    var registradas = {}, esperando = {};

    // ── Los parámetros ──────────────────────────────────────────────────────────────────────────────────────────────
    function parametros(texto) {
        var p = {}, re = /([A-Za-z_À-ɏ][\wÀ-ɏ]*)\s*=\s*("(?:[^"\\]|\\.)*"|«[^»]*»|\S+)/g, m;
        while ((m = re.exec(texto))) {
            var v = m[2], entre = /^["«]/.test(v);
            if (entre) { v = v.slice(1, -1).replace(/\\"/g, '"'); }
            var x = {texto: v, comillas: entre};
            var r = !entre && /^([^.\s]+(?:\.\d+)?)\.\.([^@\s]+?)(?:@(\S+))?$/.exec(v);      // (-2pi..2pi@pi/2)
            if (r) {
                var min = numero(r[1]), max = numero(r[2]);
                if (isFinite(min) && isFinite(max) && max > min) {
                    var paso = Math.pow(10, Math.floor(Math.log10(max - min)) - 2);
                    // (n, k, m, i, j y N, con extremos enteros: un deslizador de enteros)
                    if (/^[nkmijN]$/.test(m[1]) && Number.isInteger(min) && Number.isInteger(max)) { paso = 1; }
                    var inicio = r[3] !== undefined ? numero(r[3]) : Math.round((min + max) / 2 / paso) * paso;
                    x.rango = {min: min, max: max, paso: paso, inicio: Math.min(max, Math.max(min, inicio))};
                }
            } else if (!entre && isFinite(numero(v))) {
                x.numero = numero(v);
            }
            p[m[1]] = x;
        }
        return p;
    }
    // (un número, o una cuenta sin variables: 2pi, -pi/2, e)
    function numero(s) {
        if (/^\s*$/.test(s)) { return NaN; }
        if (isFinite(Number(s))) { return Number(s); }
        try { return formula(s, [])({}); } catch (e) { return NaN; }
    }

    // ── Las fórmulas: un lector propio (no se evalúa texto libre: solo números, variables y las funciones de la lista) ─
    var FUNCIONES = {sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', asin: 'Math.asin', acos: 'Math.acos', atan: 'Math.atan',
                     sinh: 'Math.sinh', cosh: 'Math.cosh', tanh: 'Math.tanh', exp: 'Math.exp', ln: 'Math.log', log: 'Math.log',
                     log2: 'Math.log2', log10: 'Math.log10', sqrt: 'Math.sqrt', abs: 'Math.abs', floor: 'Math.floor',
                     ceil: 'Math.ceil', round: 'Math.round', sign: 'Math.sign', min: 'Math.min', max: 'Math.max',
                     sen: 'Math.sin', raiz: 'Math.sqrt'};
    var CONSTANTES = {pi: 'Math.PI', 'π': 'Math.PI', e: 'Math.E'};
    function formula(texto, variables) {
        var fichas = [], re = /\s*(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+|[A-Za-z_π][\w]*|\*\*|[-+*/^(),·×])/y, i = 0, s = String(texto);
        while (i < s.length) {
            if (/^\s*$/.test(s.slice(i))) { break; }
            re.lastIndex = i;
            var m = re.exec(s);
            if (!m) { throw new Error(t('No entiendo «{trozo}» en la fórmula {formula}', {trozo: s.slice(i).trim().slice(0, 8), formula: s})); }
            fichas.push(m[1] === '**' ? '^' : m[1] === '·' || m[1] === '×' ? '*' : m[1]);
            i = re.lastIndex;
        }
        var k = 0;
        function ver() { return fichas[k]; }
        function tomar(f) {
            if (fichas[k] !== f) { throw new Error(t('En la fórmula {formula} falta «{falta}»', {formula: s, falta: f})); }
            k++;
        }
        function esValor(f) { return f !== undefined && (/^[\d.]/.test(f) || /^[A-Za-z_π]/.test(f) || f === '('); }
        function suma() {
            var a = producto();
            while (ver() === '+' || ver() === '-') { var op = fichas[k++]; a = '(' + a + op + producto() + ')'; }
            return a;
        }
        function producto() {
            var a = signo();
            for (;;) {
                if (ver() === '*' || ver() === '/') { var op = fichas[k++]; a = '(' + a + op + signo() + ')'; }
                else if (esValor(ver())) { a = '(' + a + '*' + potencia() + ')'; }      // (2x, 3sin(x), (x+1)(x-1))
                else { return a; }
            }
        }
        function signo() {
            if (ver() === '-') { k++; return '(-' + signo() + ')'; }
            if (ver() === '+') { k++; return signo(); }
            return potencia();
        }
        function potencia() {
            var b = basico();
            if (ver() === '^') { k++; return 'Math.pow(' + b + ',' + signo() + ')'; }
            return b;
        }
        function basico() {
            var f = fichas[k++];
            if (f === undefined) { throw new Error(t('La fórmula {formula} está incompleta', {formula: s})); }
            if (/^[\d.]/.test(f)) { return '(' + Number(f) + ')'; }
            if (f === '(') { var d = suma(); tomar(')'); return '(' + d + ')'; }
            if (/^[A-Za-z_π]/.test(f)) {
                if (variables.indexOf(f) >= 0) { return 'v.' + f; }
                if (FUNCIONES[f] && ver() === '(') {
                    k++;
                    var args = [suma()];
                    while (ver() === ',') { k++; args.push(suma()); }
                    tomar(')');
                    return FUNCIONES[f] + '(' + args.join(',') + ')';
                }
                if (CONSTANTES[f]) { return CONSTANTES[f]; }
                // (xy, ax: dos letras juntas que son variables, como en matemáticas)
                if (f.split('').every(function (c) { return variables.indexOf(c) >= 0; })) {
                    return '(' + f.split('').map(function (c) { return 'v.' + c; }).join('*') + ')';
                }
                throw new Error(t('En la fórmula {formula}, «{nombre}» no es una variable ni una función conocida', {formula: s, nombre: f}));
            }
            throw new Error(t('No entiendo «{trozo}» en la fórmula {formula}', {trozo: f, formula: s}));
        }
        var codigo = suma();
        if (k < fichas.length) { throw new Error(t('No entiendo «{trozo}» en la fórmula {formula}', {trozo: fichas[k], formula: s})); }
        var fn = new Function('v', '"use strict"; return ' + codigo + ';');     // eslint-disable-line no-new-func
        return function (v) { try { return fn(v); } catch (e) { return NaN; } };
    }

    // ── Los deslizadores ────────────────────────────────────────────────────────────────────────────────────────────
    function formato(v, paso) {
        var d = Math.max(0, Math.min(6, -Math.floor(Math.log10(paso || 1))));
        var s = Number(v).toFixed(d);
        if (/^-0(\.0*)?$/.test(s)) { s = s.slice(1); }      // (nunca «-0,000»)
        return I18N && I18N.codigo !== 'en' ? s.replace('.', ',') : s;      // (la coma decimal, salvo en inglés)
    }
    // Las letras griegas escritas con su nombre (theta → θ), para leerlas: en la etiqueta de un deslizador y en bonita()
    var GRIEGAS = {alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
                   iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ', sigma: 'σ', tau: 'τ',
                   upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ',
                   Lambda: 'Λ', Xi: 'Ξ', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'};
    function griega(nombre) { return Object.prototype.hasOwnProperty.call(GRIEGAS, nombre) ? GRIEGAS[nombre] : nombre; }
    // Un deslizador por cada nombre (con su rango); devuelve los valores (que cambia al moverlos) y llama a alCambiar
    function controles(div, p, nombres, alCambiar) {
        var valores = {}, caja = document.createElement('div');
        caja.className = 'pieza-controles';
        nombres.forEach(function (n) {
            var r = p[n].rango;
            valores[n] = r.inicio;
            var l = document.createElement('label'), nom = document.createElement('span'), e = document.createElement('input'),
                o = document.createElement('output');
            l.className = 'pieza-control';
            nom.className = 'pieza-nombre';
            nom.textContent = griega(n.replace(/\d+$/, ''));          // (theta → θ)
            if (/\d+$/.test(n)) {                  // (x0, a1, theta0: con su número como subíndice)
                var sub = document.createElement('sub'); sub.textContent = /\d+$/.exec(n)[0]; nom.append(sub);
            }
            e.type = 'range'; e.min = r.min; e.max = r.max; e.step = r.paso; e.value = r.inicio;
            o.textContent = formato(r.inicio, r.paso);
            e.addEventListener('input', function () {
                valores[n] = Number(e.value);
                o.textContent = formato(valores[n], r.paso);
                alCambiar(valores);
            });
            l.append(nom, e, o);
            caja.append(l);
        });
        if (nombres.length) { div.append(caja); }
        return valores;
    }

    // ── Unos ejes con su lienzo ─────────────────────────────────────────────────────────────────────────────────────
    function bonitos(min, max, cuantos) {         // las marcas de un eje: números redondos
        var paso = Math.pow(10, Math.floor(Math.log10((max - min) / cuantos)));
        var r = (max - min) / cuantos / paso;
        paso *= r > 5 ? 10 : r > 2 ? 5 : r > 1 ? 2 : 1;
        var marcas = [];
        for (var v = Math.ceil(min / paso) * paso; v <= max + paso * 1e-9; v += paso) { marcas.push(Math.abs(v) < paso * 1e-9 ? 0 : v); }
        return {marcas: marcas, paso: paso};
    }
    var COLORES = ['var(--acento, #1d3a5f)', '#c0392b', '#2e7d32', '#8e44ad', '#d35400'];
    function color(i, el) {
        var c = COLORES[i % COLORES.length];
        if (c.indexOf('var(') === 0) { c = getComputedStyle(el).getPropertyValue('--acento').trim() || '#1d3a5f'; }
        return c;
    }
    // L.grafica(div, {proporcion}) → {lienzo, dibujar(limites {xmin, xmax, ymin, ymax}, pintar(g, a)), leyenda(lineas),
    //   lectura(f)}: pintar recibe el contexto 2D y `a` = {x(v), y(v)} (de los datos a la pantalla), {ancho, alto}
    function grafica(div, opciones) {
        opciones = opciones || {};
        var caja = document.createElement('div'), lienzo = document.createElement('canvas'), lee = document.createElement('div');
        caja.className = 'pieza-grafica';
        lee.className = 'pieza-lectura';
        caja.append(lienzo, lee);
        div.append(caja);
        var ultimo = null, leer = null, raton = null;
        var sinEjes = opciones.ejes === false;              // (sin ejes: ni rejilla, ni números, ni marco)
        var M = sinEjes ? {izq: 4, der: 4, arr: 4, aba: 4} : {izq: 44, der: 12, arr: 10, aba: 26};
        function medida() {
            var ancho = Math.max(200, Math.round(caja.clientWidth || 480));
            return {ancho: ancho, alto: Math.round(ancho * (opciones.proporcion || 0.56))};
        }
        function dibujar(lim, pintar) {
            ultimo = {lim: lim, pintar: pintar};
            var m = medida(), dpr = Math.max(2, window.devicePixelRatio || 1);
            if (lienzo.width !== m.ancho * dpr || lienzo.height !== m.alto * dpr) {
                lienzo.width = m.ancho * dpr; lienzo.height = m.alto * dpr;
                lienzo.style.aspectRatio = m.ancho + ' / ' + m.alto;     // (sin medidas fijas: al imprimir, encoge)
            }
            var g = lienzo.getContext('2d');
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, m.ancho, m.alto);
            var W = m.ancho - M.izq - M.der, H = m.alto - M.arr - M.aba;
            var a = {
                x: function (v) { return M.izq + (v - lim.xmin) / (lim.xmax - lim.xmin) * W; },
                y: function (v) { return M.arr + (lim.ymax - v) / (lim.ymax - lim.ymin) * H; },
                dx: function (px) { return lim.xmin + (px - M.izq) / W * (lim.xmax - lim.xmin); },
                ancho: m.ancho, alto: m.alto, lim: lim, M: M
            };
            // la rejilla y los ejes, con sus números
            if (sinEjes) {
                g.save(); g.beginPath(); g.rect(M.izq, M.arr, W, H); g.clip();
                pintar(g, a);
                if (raton !== null && leer) { leer(g, a, raton); }
                g.restore();
                return;
            }
            var bx = bonitos(lim.xmin, lim.xmax, Math.max(3, Math.round(W / 70))), by = bonitos(lim.ymin, lim.ymax, Math.max(3, Math.round(H / 45)));
            g.font = '11px system-ui, sans-serif';
            g.lineWidth = 1;
            g.strokeStyle = '#eceef2';
            g.fillStyle = '#888';
            bx.marcas.forEach(function (v) {
                var px = Math.round(a.x(v)) + 0.5;
                g.beginPath(); g.moveTo(px, M.arr); g.lineTo(px, M.arr + H); g.stroke();
                g.textAlign = 'center'; g.fillText(formato(v, bx.paso), px, M.arr + H + 15);
            });
            by.marcas.forEach(function (v) {
                var py = Math.round(a.y(v)) + 0.5;
                g.beginPath(); g.moveTo(M.izq, py); g.lineTo(M.izq + W, py); g.stroke();
                g.textAlign = 'right'; g.fillText(formato(v, by.paso), M.izq - 5, py + 4);
            });
            g.strokeStyle = '#9aa0a8';
            if (lim.ymin <= 0 && lim.ymax >= 0) { var y0 = Math.round(a.y(0)) + 0.5; g.beginPath(); g.moveTo(M.izq, y0); g.lineTo(M.izq + W, y0); g.stroke(); }
            if (lim.xmin <= 0 && lim.xmax >= 0) { var x0 = Math.round(a.x(0)) + 0.5; g.beginPath(); g.moveTo(x0, M.arr); g.lineTo(x0, M.arr + H); g.stroke(); }
            g.save();
            g.beginPath(); g.rect(M.izq, M.arr, W, H); g.clip();
            pintar(g, a);
            if (raton !== null && leer) { leer(g, a, raton); }
            g.restore();
            g.strokeStyle = '#c9ccd2';
            g.strokeRect(M.izq + 0.5, M.arr + 0.5, W, H);
        }
        function redibujar() { if (ultimo) { dibujar(ultimo.lim, ultimo.pintar); } }
        // (la posición del ratón, en píxeles del lienzo: la página puede estar escalada —una diapositiva—)
        function posicion(e) {
            var r = lienzo.getBoundingClientRect();
            return (e.clientX - r.left) * (lienzo.clientWidth / (r.width || 1));
        }
        lienzo.addEventListener('mousemove', function (e) { raton = posicion(e); redibujar(); });
        lienzo.addEventListener('mouseleave', function () { raton = null; lee.textContent = ''; redibujar(); });
        lienzo.addEventListener('touchmove', function (e) { if (e.touches[0]) { raton = posicion(e.touches[0]); redibujar(); } }, {passive: true});
        if (window.ResizeObserver) {
            var ancho = 0;
            new ResizeObserver(function () {
                if (caja.clientWidth && caja.clientWidth !== ancho) { ancho = caja.clientWidth; redibujar(); }
            }).observe(caja);
        }
        return {
            lienzo: lienzo, dibujar: dibujar, redibujar: redibujar,
            // proporcion(): alto / ancho del área de dibujo (sin los márgenes de los ejes), para la escala igual
            proporcion: function () { var m = medida(); return (m.alto - M.arr - M.aba) / (m.ancho - M.izq - M.der); },
            // lectura(f): f(g, a, px) pinta lo que está bajo el ratón y devuelve el texto de la lectura
            lectura: function (f) { leer = function (g, a, px) { lee.textContent = f(g, a, px) || ''; }; },
            color: function (i) { return color(i, div); }
        };
    }

    function aviso(div, texto) {
        var a = document.createElement('div');
        a.className = 'pieza-aviso';
        a.textContent = texto;
        div.append(a);
    }
    // Una fórmula para leerla (en HTML): x^2 → x², a*x → a·x, pi → π, sqrt → √
    function bonita(texto) {
        var h = String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        h = h.replace(/\*\*/g, '^').replace(/\s*\*\s*/g, '·').replace(/\bpi\b/g, 'π').replace(/\bsqrt\b/g, '√');
        // (theta → θ; y un nombre que acaba en cifras, con subíndice: y0 → y₀, omega1 → ω₁)
        h = h.replace(/(^|[^A-Za-z0-9])([A-Za-z]+)(\d*)(?![A-Za-z0-9(])/g, function (m, a, n, d) {
            return a + griega(n) + (d ? '<sub>' + d + '</sub>' : '');
        });
        for (var i = 0; i < 3; i++) {             // (los exponentes, de dentro afuera: 2^(n^2))
            h = h.replace(/\^\s*(\((?:[^()]|\([^()]*\))*\)|-?[\w.π\u0370-\u03ff]+)/g, function (m, e) {
                return '<sup>' + (e.charAt(0) === '(' ? e.slice(1, -1) : e) + '</sup>';
            });
        }
        return h;
    }
    // Una leyenda: [[color, html], …] (el texto, en HTML: para una fórmula, bonita(texto))
    function leyenda(div, lineas) {
        var l = document.createElement('div');
        l.className = 'pieza-leyenda';
        lineas.forEach(function (x) {
            var s = document.createElement('span'), m = document.createElement('span');
            m.className = 'pieza-muestra';
            m.style.background = x[0];
            var e = document.createElement('span');
            escribir(e, x[1]);
            s.append(m, e);
            l.append(s);
        });
        div.append(l);
        return l;
    }

    // Un REPRODUCTOR de pasos (para las piezas que cuentan un algoritmo paso a paso): ⏮ ◀ ▶ y «Animar», con «Paso k de
    // n». mostrar(k) dibuja el paso k (de 0 a n - 1). Devuelve {total(n) (otra cuenta de pasos; vuelve al primero),
    // ir(k), paso() (el de ahora), parar()}. Con el foco en sus botones, las flechas también avanzan y retroceden.
    function pasos(div, mostrar, opciones) {
        opciones = opciones || {};
        var pie = document.createElement('div');
        pie.className = 'pieza-controles pieza-pasos';
        var boton = function (icono, titulo, texto) {
            var b = document.createElement('button');
            b.type = 'button'; b.className = 'pieza-boton'; window.libroIcono.poner(b, icono, texto);
            if (titulo) { b.title = titulo; b.setAttribute('aria-label', titulo); }
            pie.append(b);
            return b;
        };
        var bInicio = boton('inicio', t('Al principio')), bAtras = boton('atras', t('Paso anterior')),
            bAdelante = boton('ejecutar', t('Paso siguiente')), bAnimar = boton('ejecutar', '', t('Animar'));
        var cuenta = document.createElement('span');
        cuenta.className = 'pieza-pasos-cuenta';
        pie.append(cuenta);
        div.append(pie);
        var k = 0, n = 1, reloj = null, ms = opciones.ms || 800;
        function ir(j) {
            k = Math.max(0, Math.min(n - 1, j));
            bInicio.disabled = bAtras.disabled = k === 0;
            bAdelante.disabled = k === n - 1;
            cuenta.textContent = t('Paso {k} de {n}', {k: k + 1, n: n});
            mostrar(k);
        }
        function parar() { if (reloj) { clearInterval(reloj); reloj = null; } window.libroIcono.poner(bAnimar, 'ejecutar', t('Animar')); }
        bInicio.addEventListener('click', function () { parar(); ir(0); });
        bAtras.addEventListener('click', function () { parar(); ir(k - 1); });
        bAdelante.addEventListener('click', function () { parar(); ir(k + 1); });
        bAnimar.addEventListener('click', function () {
            if (reloj) { parar(); return; }
            if (k >= n - 1) { ir(0); }
            window.libroIcono.poner(bAnimar, 'pausa', t('Parar'));
            reloj = setInterval(function () {
                if (!div.isConnected || k >= n - 1) { parar(); return; }
                ir(k + 1);
                if (k >= n - 1) { parar(); }
            }, ms);
        });
        pie.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight') { e.preventDefault(); parar(); ir(k + 1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); parar(); ir(k - 1); }
        });
        return {total: function (m) { parar(); n = Math.max(1, m); ir(0); }, ir: ir, paso: function () { return k; }, parar: parar};
    }

    // ── CREAR una pieza sencilla (md/piezas/GUIA.md, md/piezas/plantilla.js): quien la escribe (un autor, un modelo de
    // lenguaje) solo dice sus parámetros por omisión, sus fórmulas y cómo se dibuja; esto pone los ejes, los
    // deslizadores, el alto, la leyenda y los avisos.
    //   libroPiezas.crear('nombre', {
    //       parametros: 'f="x^2" n=1..20@4 a=0 x=-1..3',   // por omisión, con la sintaxis de la línea :::pieza (manda la línea)
    //       formulas: {f: ['x']},                          // cada fórmula y sus variables (además de los deslizadores)
    //       igualEscala: false,                            // (true: los dos ejes a la misma escala)
    //       alto: function (d) { return {min, max}; },     // (si no: el rango y= de la línea, o el que ocupan las fórmulas de x)
    //       dibujar: function (d) { … },                   // con los lápices de d (abajo)
    //       leyenda: function (d) { return [[0, 'texto'], …]; },  // (opcional; se rehace al mover un deslizador)
    //       tabla: function (d) { return {columnas: ['$i$', '$x_i$'], filas: [[1, 0.5], …], marcada: 0}; }
    //                                                      // (opcional: al lado de la gráfica; los números, con formato)
    //   });
    // d: d.v (los valores: deslizadores y constantes), d.f.f(x) (cada fórmula, con sus variables en orden), d.formula.f
    // (su texto), d.xmin d.xmax d.ymin d.ymax, d.color(i), d.formato(número), d.bonita(texto); los LÁPICES, en
    // coordenadas de la gráfica: d.curva(fn, desde, hasta, color), d.punto(x, y, color), d.segmento(x1, y1, x2, y2, color,
    // {discontinua, ancho}), d.flecha(x1, y1, x2, y2, color), d.poligono([[x, y], …], relleno, borde), d.texto(x, y,
    // texto, color); y d.g y d.ej para dibujar a mano (el contexto 2D y el paso a píxeles: ej.x(v), ej.y(v)).
    // En la leyenda y en la tabla, HTML sencillo y fórmulas TeX entre $…$ (MathJax las dibuja solo cuando cambian).
    // FÓRMULAS en los textos de una pieza (su leyenda, su tabla): `$…$` (y `$$…$$`) en TeX, que dibuja MathJax (el de la
    // página, con libroDibujarFormulas de autoevaluacion.js, que lo carga si hace falta y pone las peticiones en cola).
    // Un texto se reescribe solo si CAMBIA (lo que no cambia conserva su fórmula ya dibujada) y las fórmulas nuevas se
    // dibujan un momento después del último cambio: al arrastrar un deslizador, al soltarlo.
    function conTex(html) {
        return String(html).replace(/\$\$([^$]+)\$\$/g, '\\[$1\\]').replace(/\$([^$\n]+?)\$/g, '\\($1\\)');
    }
    var porDibujar = [], temporizador = null;
    // Un texto con fórmulas, en trozos: [texto, \(tex\), texto, …] (los pares, texto; los impares, fórmula)
    function trozosTex(html) { return html.split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/); }
    function escribir(el, html) {
        html = conTex(html);
        if (el.getAttribute('data-html') === html) { return; }
        // Si solo cambia el TEXTO de alrededor de las fórmulas (un número que se mueve al animar: «θ = 2,4»), se cambia
        // solo ese texto: las fórmulas, ya dibujadas, se quedan (rehacerlas en cada fotograma no las dejaría dibujarse)
        var antes = el.getAttribute('data-html'), nuevos = trozosTex(html);
        if (antes !== null && el.hasAttribute('data-trozos') && nuevos.length > 1 &&
            nuevos.every(function (s, i) { return i % 2 || !/[<>]/.test(s); })) {
            var viejos = trozosTex(antes), hijos = el.children;
            if (viejos.length === nuevos.length && hijos.length === nuevos.length &&
                nuevos.every(function (s, i) { return i % 2 === 0 || s === viejos[i]; })) {
                nuevos.forEach(function (s, i) { if (i % 2 === 0 && s !== viejos[i]) { hijos[i].innerHTML = s; } });
                el.setAttribute('data-html', html);
                return;
            }
        }
        if (el.hasAttribute('data-tex') && window.MathJax && MathJax.typesetClear) { try { MathJax.typesetClear([el]); } catch (e) { } }
        if (nuevos.length > 1 && nuevos.every(function (s, i) { return i % 2 || !/[<>]/.test(s); })) {
            // (en trozos, cada uno en su span, para poder cambiar luego solo el texto)
            el.innerHTML = nuevos.map(function (s) { return '<span>' + s + '</span>'; }).join('');
            el.setAttribute('data-trozos', '');
        } else {
            el.innerHTML = html;
            el.removeAttribute('data-trozos');
        }
        el.setAttribute('data-html', html);
        if (/\\\(|\\\[/.test(html)) {
            el.setAttribute('data-tex', '');
            if (porDibujar.indexOf(el) < 0) { porDibujar.push(el); }        // (una vez: dos, y MathJax la duplicaba)
            clearTimeout(temporizador);
            temporizador = setTimeout(function () {
                var lista = porDibujar.filter(function (e) { return e.isConnected; });
                porDibujar = [];
                if (lista.length && window.libroDibujarFormulas) { window.libroDibujarFormulas(lista); }
            }, 250);
        } else {
            el.removeAttribute('data-tex');
        }
    }

    // Una TABLA de datos junto a la gráfica: {columnas: [...], filas: [[...], ...], marcada: i}; los números, con
    // formato; los textos, HTML con fórmulas. Devuelve la función que la rehace con unos datos nuevos.
    function tablaDatos(caja, formatear) {
        var tabla = document.createElement('table'), cabeza = document.createElement('thead'), cuerpo = document.createElement('tbody');
        tabla.className = 'pieza-datos';
        tabla.append(cabeza, cuerpo);
        caja.append(tabla);
        var celda = function (x) { return typeof x === 'number' ? formatear(x) : (x === null || x === undefined ? '' : String(x)); };
        var filas = function (padre, n, cols, etiqueta) {
            while (padre.children.length > n) { padre.lastElementChild.remove(); }
            while (padre.children.length < n) { padre.append(document.createElement('tr')); }
            Array.prototype.forEach.call(padre.children, function (tr) {
                while (tr.children.length > cols) { tr.lastElementChild.remove(); }
                while (tr.children.length < cols) { tr.append(document.createElement(etiqueta)); }
            });
        };
        return function (datos) {
            datos = datos || {};
            var columnas = datos.columnas || [], lista = datos.filas || [];
            var n = Math.max(columnas.length, lista.reduce(function (m, f) { return Math.max(m, f.length); }, 0));
            filas(cabeza, columnas.length ? 1 : 0, n, 'th');
            if (columnas.length) { columnas.forEach(function (c, j) { escribir(cabeza.firstElementChild.children[j], celda(c)); }); }
            filas(cuerpo, lista.length, n, 'td');
            lista.forEach(function (f, i) {
                var tr = cuerpo.children[i];
                tr.classList.toggle('pieza-marcada', i === datos.marcada);
                for (var j = 0; j < n; j++) { escribir(tr.children[j], celda(f[j])); }
            });
            // (la fila marcada, a la vista dentro de su caja, sin mover la página)
            var m = cuerpo.children[datos.marcada];
            if (m && caja.scrollHeight > caja.clientHeight) {
                var r0 = caja.getBoundingClientRect(), rm = m.getBoundingClientRect();
                var arriba = rm.top - r0.top + caja.scrollTop - cabeza.offsetHeight, abajo = rm.bottom - r0.top + caja.scrollTop;
                if (arriba < caja.scrollTop) { caja.scrollTop = arriba; }
                else if (abajo > caja.scrollTop + caja.clientHeight) { caja.scrollTop = abajo - caja.clientHeight; }
            }
        };
    }

    // ANIMAR un deslizador (animar=t; en inglés, animate): un botón ▶ junto a él lo mueve solo, de su mínimo a su máximo
    // en `duracion` segundos (5 si no se dice) y vuelta a empezar (bucle=no: se para al final). Empieza PARADA (así se
    // imprime y se comprueba); se para al tocar el deslizador o al salir la pieza de la vista.
    function animacion(div, p, deslizadores) {
        var pa = p.animar || p.animate;
        if (!pa) { return; }
        var nombre = pa.texto, k = deslizadores.indexOf(nombre);
        if (k < 0) { throw new Error(t('Para animar «{nombre}», tiene que ser un deslizador (un rango, {nombre}=mín..máx)', {nombre: nombre})); }
        var etiqueta = div.querySelectorAll('.pieza-controles .pieza-control')[k], e = etiqueta.querySelector('input');
        var pd = p.duracion || p.duration, pb = p.bucle || p.loop;
        var duracion = pd && pd.numero > 0 ? pd.numero : 5, bucle = !(pb && /^(no|false|0)$/i.test(pb.texto));
        var r = p[nombre].rango, boton = document.createElement('button'), andando = false, pos = 0, antes = 0;
        boton.type = 'button'; boton.className = 'pieza-boton pieza-animar';
        var rotulo = function () { boton.classList.toggle('andando', andando); window.libroIcono.poner(boton, andando ? 'pausa' : 'ejecutar'); boton.title = andando ? t('Parar') : t('Animar'); };
        rotulo();
        etiqueta.insertBefore(boton, etiqueta.firstChild);
        function paso(ahora) {
            if (!andando) { return; }
            pos += (r.max - r.min) * Math.min(0.1, (ahora - antes) / 1000) / duracion;
            antes = ahora;
            if (pos > r.max) {
                if (bucle) { pos = r.min; } else { pos = r.max; andando = false; rotulo(); }
            }
            e.value = pos;
            e.dispatchEvent(new Event('input'));
            requestAnimationFrame(paso);
        }
        function parar() { andando = false; rotulo(); }
        boton.addEventListener('click', function () {
            andando = !andando; rotulo();
            if (andando) {
                pos = Number(e.value);
                if (pos >= r.max - r.paso / 2) { pos = r.min; }
                antes = performance.now();
                requestAnimationFrame(paso);
            }
        });
        e.addEventListener('pointerdown', parar);
        e.addEventListener('keydown', parar);
        if (window.IntersectionObserver) {
            new IntersectionObserver(function (es) { if (!es[0].isIntersecting) { parar(); } }).observe(div);
        }
    }

    function crear(nombre, def) {
        registrar(nombre, function (div, pLinea) {
            var p = parametros(def.parametros || '');
            Object.keys(pLinea).forEach(function (k) { p[k] = pLinea[k]; });       // (manda la línea)
            var vars = def.formulas || {};
            Object.keys(vars).forEach(function (k) {
                if (!p[k] || !p[k].comillas) {
                    throw new Error(t('La pieza «{pieza}» necesita la fórmula {nombre}="…"', {pieza: nombre, nombre: k}));
                }
            });
            var tramoX = p.x && p.x.rango ? p.x.rango : {min: -5, max: 5}, yFijo = p.y && p.y.rango ? p.y.rango : null;
            var deslizadores = Object.keys(p).filter(function (k) { return p[k].rango && k !== 'x' && k !== 'y'; });
            var constantes = Object.keys(p).filter(function (k) { return p[k].numero !== undefined; });
            var v = {};
            constantes.forEach(function (k) { v[k] = p[k].numero; });
            var f = {}, textos = {};
            Object.keys(vars).forEach(function (k) {
                var propias = vars[k], fn = formula(p[k].texto, propias.concat(deslizadores, constantes));
                textos[k] = p[k].texto;
                f[k] = function () {
                    var a = Object.assign({}, v);
                    for (var i = 0; i < propias.length; i++) { a[propias[i]] = arguments[i]; }
                    return fn(a);
                };
            });
            var lado = div, cajaTabla = null, rehacerTabla = null;
            if (def.tabla) {                                    // (la gráfica y su tabla, una junto a otra)
                div.classList.add('pieza-con-tabla');
                lado = document.createElement('div');
                lado.className = 'pieza-lado';
                div.append(lado);
            }
            var dato_ = function (a, b) { return p[a] || p[b]; };
            var pe = dato_('ejes', 'axes'), pesc = dato_('escala', 'scale');
            var ejes = pe ? !/^(no|false|0|sin|none)$/i.test(pe.texto) : def.ejes !== false;
            var igual = pesc ? /^(igual|equal|1)$/i.test(pesc.texto) : !!def.igualEscala;
            var grafica_ = grafica(lado, {proporcion: def.proporcion, ejes: ejes});
            if (def.tabla) {
                cajaTabla = document.createElement('div');
                cajaTabla.className = 'pieza-tabla-lado';
                lado.append(cajaTabla);
            }
            var cajaLeyenda = def.leyenda ? leyenda(div, []) : null;
            // (la tabla, al lado de la gráfica, tan alta como ella —debajo, la altura de piezas.css— y con la fila marcada a
            //  la vista; otra vez cuando la pieza cambia de tamaño: al montarse, la página aún no se ve y no hay medidas)
            var datosTabla = null;
            function ajustarTabla() {
                if (!datosTabla) { return; }
                rehacerTabla(datosTabla);
                var g_ = lado.firstElementChild;
                cajaTabla.style.maxHeight = g_.offsetHeight && cajaTabla.offsetTop < g_.offsetTop + 10 ? Math.max(160, g_.offsetHeight) + 'px' : '';
                rehacerTabla(datosTabla);
            }
            if (cajaTabla && window.ResizeObserver) { new ResizeObserver(function () { ajustarTabla(); }).observe(lado); }
            var valores = controles(div, p, deslizadores, dibujar), lim = null;
            animacion(div, p, deslizadores);
            function color_(i) { return typeof i === 'number' ? grafica_.color(i) : (i || grafica_.color(0)); }
            function alto(d) {
                if (yFijo) { return {min: yFijo.min, max: yFijo.max}; }
                if (def.alto) { return def.alto(d); }
                var ys = [];
                Object.keys(vars).forEach(function (k) {
                    if (vars[k].length !== 1) { return; }
                    for (var i = 0; i <= 200; i++) { var y = f[k](tramoX.min + (tramoX.max - tramoX.min) * i / 200); if (isFinite(y)) { ys.push(y); } }
                });
                if (!ys.length) { return {min: -1, max: 1}; }
                ys.sort(function (a, b) { return a - b; });
                var lo = Math.min(0, ys[Math.floor(ys.length * 0.02)]), hi = Math.max(0, ys[Math.ceil(ys.length * 0.98) - 1]);
                if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
                return {min: lo - (hi - lo) * 0.08, max: hi + (hi - lo) * 0.08};
            }
            function dibujar() {
                Object.keys(valores).forEach(function (k) { v[k] = valores[k]; });
                var d = {v: v, p: p, f: f, formula: textos, xmin: tramoX.min, xmax: tramoX.max, color: color_, formato: function (x) {
                    return formato(x, Math.abs(x) >= 100 || Number.isInteger(x) ? 1 : 0.001).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, ''); },
                         bonita: bonita};
                var a = alto(d), nuevo = {xmin: tramoX.min, xmax: tramoX.max, ymin: a.min, ymax: a.max};
                // (el alto automático solo crece, para que la gráfica no baile al mover un deslizador)
                if (lim && !yFijo && !def.alto) { nuevo.ymin = Math.min(nuevo.ymin, lim.ymin); nuevo.ymax = Math.max(nuevo.ymax, lim.ymax); }
                lim = nuevo;
                if (igual) {
                    var prop = grafica_.proporcion();          // (la del área de dibujo, sin los márgenes de los ejes)
                    var ancho = lim.xmax - lim.xmin, altoV = lim.ymax - lim.ymin, centro = (lim.ymin + lim.ymax) / 2;
                    if (altoV < ancho * prop) { lim.ymin = centro - ancho * prop / 2; lim.ymax = centro + ancho * prop / 2; }
                    else { var cx = (lim.xmin + lim.xmax) / 2; lim.xmin = cx - altoV / prop / 2; lim.xmax = cx + altoV / prop / 2; }
                }
                d.ymin = lim.ymin; d.ymax = lim.ymax; d.xmin = lim.xmin; d.xmax = lim.xmax;
                grafica_.dibujar(lim, function (g, ej) {
                    d.g = g; d.ej = ej;
                    var trazo = function (c, op) { g.strokeStyle = color_(c); g.lineWidth = (op && op.ancho) || 2; g.setLineDash(op && op.discontinua ? [6, 4] : []); };
                    d.curva = function (fn, desde, hasta, c, op) {
                        desde = desde === undefined ? lim.xmin : desde; hasta = hasta === undefined ? lim.xmax : hasta;
                        trazo(c, op); g.beginPath();
                        var n = Math.max(2, Math.round(Math.abs(ej.x(hasta) - ej.x(desde)))), antes = null;
                        for (var i = 0; i <= n; i++) {
                            var x = desde + (hasta - desde) * i / n, y = fn(x), py = ej.y(y);
                            if (!isFinite(y) || Math.abs(py) > 1e5 || (antes !== null && Math.abs(py - antes) > ej.alto * 1.5)) { antes = null; continue; }
                            if (antes === null) { g.moveTo(ej.x(x), py); } else { g.lineTo(ej.x(x), py); }
                            antes = py;
                        }
                        g.stroke(); g.setLineDash([]);
                    };
                    d.segmento = function (x1, y1, x2, y2, c, op) {
                        trazo(c, op); g.beginPath(); g.moveTo(ej.x(x1), ej.y(y1)); g.lineTo(ej.x(x2), ej.y(y2)); g.stroke(); g.setLineDash([]);
                    };
                    d.flecha = function (x1, y1, x2, y2, c, op) {
                        d.segmento(x1, y1, x2, y2, c, op);
                        var px = ej.x(x2), py = ej.y(y2), ang = Math.atan2(py - ej.y(y1), px - ej.x(x1));
                        g.fillStyle = color_(c); g.beginPath(); g.moveTo(px, py);
                        g.lineTo(px - 11 * Math.cos(ang - 0.4), py - 11 * Math.sin(ang - 0.4));
                        g.lineTo(px - 11 * Math.cos(ang + 0.4), py - 11 * Math.sin(ang + 0.4));
                        g.closePath(); g.fill();
                    };
                    d.punto = function (x, y, c, radio) {
                        g.fillStyle = color_(c); g.beginPath(); g.arc(ej.x(x), ej.y(y), radio || 4.5, 0, 2 * Math.PI); g.fill();
                    };
                    d.poligono = function (puntos, relleno, borde) {
                        if (!puntos.length) { return; }
                        g.beginPath();
                        puntos.forEach(function (q, i) { if (i) { g.lineTo(ej.x(q[0]), ej.y(q[1])); } else { g.moveTo(ej.x(q[0]), ej.y(q[1])); } });
                        g.closePath();
                        if (relleno !== null && relleno !== false) { g.globalAlpha = 0.22; g.fillStyle = color_(relleno); g.fill(); g.globalAlpha = 1; }
                        if (borde !== undefined && borde !== null && borde !== false) { trazo(borde, {ancho: 1.5}); g.stroke(); }
                    };
                    d.texto = function (x, y, s, c) {
                        g.fillStyle = color_(c === undefined ? '#333' : c); g.font = '13px system-ui, sans-serif';
                        g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(String(s), ej.x(x) + 5, ej.y(y) - 4);
                    };
                    def.dibujar(d);
                });
                if (cajaLeyenda) {                      // (cada línea se reescribe solo si cambia: sus fórmulas siguen dibujadas)
                    var lineas = def.leyenda(d) || [];
                    while (cajaLeyenda.children.length > lineas.length) { cajaLeyenda.lastElementChild.remove(); }
                    lineas.forEach(function (x, i) {
                        var s = cajaLeyenda.children[i];
                        if (!s) {
                            s = document.createElement('span');
                            var m = document.createElement('span');
                            m.className = 'pieza-muestra';
                            s.append(m, document.createElement('span'));
                            cajaLeyenda.append(s);
                        }
                        s.firstElementChild.style.background = color_(x[0]);
                        escribir(s.lastElementChild, x[1]);
                    });
                }
                if (cajaTabla) {
                    rehacerTabla = rehacerTabla || tablaDatos(cajaTabla, d.formato);
                    datosTabla = def.tabla(d);
                    ajustarTabla();
                }
            }
            dibujar();
        });
    }

    var L = {registrar: registrar, crear: crear, formula: formula, controles: controles, grafica: grafica, aviso: aviso, leyenda: leyenda, bonita: bonita,
             formato: formato, parametros: parametros, pasos: pasos, t: t};
    window.libroPiezas = L;

    function registrar(nombre, montar) {
        registradas[nombre] = montar;
        (esperando[nombre] || []).forEach(function (f) { f(); });
        delete esperando[nombre];
    }
    function cuando(nombre, f) {
        if (registradas[nombre]) { f(); return; }
        var primero = !esperando[nombre];
        (esperando[nombre] = esperando[nombre] || []).push(f);
        if (primero) {
            var falla = function () { (esperando[nombre] || []).forEach(function (g) { g(new Error('no se ha podido cargar')); }); };
            if (PROPIAS[nombre]) { comunes().then(function () { return traer(BASE + '../' + PROPIAS[nombre]); }).catch(falla); }
            else if (CATALOGO[nombre]) { traer(BASE + 'piezas/' + CATALOGO[nombre]).catch(falla); }
        }
    }
    function traer(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.append(s);
        });
    }
    // Lo que comparten las piezas propias (un fichero suyo que no registra ninguna): una vez, en su orden, antes que ellas
    var pedidos = null;
    function comunes() {
        pedidos = pedidos || ((window.LIBRO && LIBRO.piezas && LIBRO.piezas.comunes) || []).reduce(function (antes, f) {
            return antes.then(function () { return traer(BASE + '../' + f); });
        }, Promise.resolve());
        return pedidos;
    }

    // ── Montar las piezas de la página ──────────────────────────────────────────────────────────────────────────────
    function decodificar(b) {
        try { return decodeURIComponent(escape(atob(b))); } catch (e) { return ''; }
    }
    function montarTodas() {
        var divs = document.querySelectorAll('.pieza[data-pieza]:not(.pieza-montada)');
        if (!divs.length) { return; }
        if (!document.querySelector('link[href$="piezas.css"]')) {
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'piezas.css'; document.head.append(l);
        }
        Array.prototype.forEach.call(divs, function (div) {
            div.classList.add('pieza-montada');
            var nombre = div.getAttribute('data-pieza').toLowerCase();
            nombre = ALIAS[nombre] || nombre;
            var p = parametros(decodificar(div.getAttribute('data-p') || ''));
            if (!CATALOGO[nombre] && !PROPIAS[nombre] && !registradas[nombre] && !esperando[nombre]) {
                // (una pieza propia del códice puede registrarse un poco después: se espera un momento)
                setTimeout(function () {
                    if (!registradas[nombre]) {
                        aviso(div, t('No hay ninguna pieza «{nombre}». Las del sistema: {lista}.',
                                     {nombre: nombre, lista: Object.keys(CATALOGO).join(', ')}));
                    }
                }, 3000);
            }
            cuando(nombre, function (err) {
                if (err) { aviso(div, t('No se ha podido cargar la pieza «{nombre}».', {nombre: nombre})); return; }
                try { registradas[nombre](div, p, L); }
                catch (e) { aviso(div, e.message || String(e)); }
            });
        });
    }
    // (el despachador común: markdeep 2 solo llama a UN postRenderCallback)
    (function trasDibujar(fn) {
        if (!window.libroTrasDibujar) {
            window.libroTrasDibujar = [];
            var despachar = function () {
                window.libroTrasDibujar.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
            };
            window.markdeepOptions = window.markdeepOptions || [];
            if (Array.isArray(window.markdeepOptions)) {
                window.markdeepOptions.push({postRenderCallback: despachar});
            } else {
                var anterior = window.markdeepOptions.postRenderCallback;
                window.markdeepOptions.postRenderCallback = function () { if (anterior) { anterior(); } despachar(); };
            }
        }
        window.libroTrasDibujar.push(fn);
    })(montarTodas);
})();
