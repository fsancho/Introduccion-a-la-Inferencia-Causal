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
   Estilos: md/piezas.css.
   ===================================================================== */
(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var BASE = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
    // Las piezas del sistema (cada una, su fichero en md/piezas/, que se descarga al usarla)
    var CATALOGO = {funcion: 'funcion.js', sucesion: 'sucesion.js', tangente: 'tangente.js', parametrica: 'parametrica.js', pendientes: 'pendientes.js', geometria: 'geometria.js', tabla: 'tabla.js', grafo: 'grafo.js', ordenar: 'ordenar.js'};
    var ALIAS = {'function': 'funcion', sequence: 'sucesion', tangent: 'tangente', parametric: 'parametrica', polar: 'parametrica', slopefield: 'pendientes', slopes: 'pendientes', geometry: 'geometria', table: 'tabla', graph: 'grafo', sort: 'ordenar', sorting: 'ordenar'};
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
            nom.textContent = n.replace(/\d+$/, '');
            if (/\d+$/.test(n)) {                  // (x0, a1: con su número como subíndice)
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
        var M = {izq: 44, der: 12, arr: 10, aba: 26};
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
        for (var i = 0; i < 3; i++) {             // (los exponentes, de dentro afuera: 2^(n^2))
            h = h.replace(/\^\s*(\((?:[^()]|\([^()]*\))*\)|-?[\w.π]+)/g, function (m, e) {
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
            e.innerHTML = x[1];
            s.append(m, e);
            l.append(s);
        });
        div.append(l);
        return l;
    }

    // Un REPRODUCTOR de pasos (para las piezas que cuentan un algoritmo paso a paso): ⏮ ◀ ▶ y «▶ Animar», con «Paso k de
    // n». mostrar(k) dibuja el paso k (de 0 a n - 1). Devuelve {total(n) (otra cuenta de pasos; vuelve al primero),
    // ir(k), paso() (el de ahora), parar()}. Con el foco en sus botones, las flechas también avanzan y retroceden.
    function pasos(div, mostrar, opciones) {
        opciones = opciones || {};
        var pie = document.createElement('div');
        pie.className = 'pieza-controles pieza-pasos';
        var boton = function (texto, titulo) {
            var b = document.createElement('button');
            b.type = 'button'; b.className = 'pieza-boton'; b.textContent = texto;
            if (titulo) { b.title = titulo; b.setAttribute('aria-label', titulo); }
            pie.append(b);
            return b;
        };
        var bInicio = boton('⏮', t('Al principio')), bAtras = boton('◀', t('Paso anterior')),
            bAdelante = boton('▶', t('Paso siguiente')), bAnimar = boton(t('▶ Animar'));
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
        function parar() { if (reloj) { clearInterval(reloj); reloj = null; } bAnimar.textContent = t('▶ Animar'); }
        bInicio.addEventListener('click', function () { parar(); ir(0); });
        bAtras.addEventListener('click', function () { parar(); ir(k - 1); });
        bAdelante.addEventListener('click', function () { parar(); ir(k + 1); });
        bAnimar.addEventListener('click', function () {
            if (reloj) { parar(); return; }
            if (k >= n - 1) { ir(0); }
            bAnimar.textContent = t('⏸ Parar');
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

    var L = {registrar: registrar, formula: formula, controles: controles, grafica: grafica, aviso: aviso, leyenda: leyenda, bonita: bonita,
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
        if (primero && CATALOGO[nombre]) {
            var s = document.createElement('script');
            s.src = BASE + 'piezas/' + CATALOGO[nombre];
            s.onerror = function () { (esperando[nombre] || []).forEach(function (g) { g(new Error('no se ha podido cargar')); }); };
            document.head.append(s);
        }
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
            if (!CATALOGO[nombre] && !registradas[nombre] && !esperando[nombre]) {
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
