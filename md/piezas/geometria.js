/* =====================================================================
   La pieza «geometria» (md/piezas.js; PLAN.md §10.9): una figura de geometría plana con PUNTOS QUE SE ARRASTRAN; lo
   que se construye a partir de ellos (puntos medios, circuncentros, cortes…) y lo que se mide (longitudes, ángulos,
   áreas) sigue al momento.

       :::pieza geometria A=(0,0) B=(4,0) C=(1,3) O="circuncentro(A,B,C)" poligonos="ABC" circulos="OA" medidas="AB angulo(ABC) area(ABC)"
       :::pieza geometria A=(-2,-1) B=(3,0) P=(0,2) H="proyeccion(P,A,B)" rectas="AB" segmentos="PH" medidas="PH" paso=0.5

   - PUNTOS LIBRES: un nombre en mayúscula (A, B, P1…) con sus coordenadas, A=(0,0); se arrastran. paso=0.5 los
     lleva a la rejilla de ese paso.
   - PUNTOS CONSTRUIDOS, entre comillas: medio(A,B), baricentro(A,B,C), circuncentro(A,B,C), incentro(A,B,C),
     ortocentro(A,B,C), proyeccion(P,A,B) (el pie de la perpendicular de P a la recta AB), corte(A,B,C,D) (las rectas
     AB y CD) y simetrico(P,A,B) (P reflejado en la recta AB). Pueden usar otros construidos antes.
   - LO QUE SE DIBUJA, cada cosa separada por espacios: poligonos="ABC ABD", segmentos="AB CD", rectas="AB" (de borde a
     borde), circulos="OA" (centro O, por A).
   - medidas="AB angulo(ABC) area(ABCD) perimetro(ABC)": en la leyenda, al momento (el ángulo, en B).
   - x=mín..máx e y=mín..máx: la parte del plano que se ve (si no, la que ocupan los puntos); los ejes, a la MISMA escala.
   En inglés: :::widget geometry, con polygons, segments, lines, circles, measures, step y midpoint, centroid,
   circumcenter, incenter, orthocenter, projection, intersection, reflection, angle, area, perimeter.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('geometria', function (div, p, L) {
        var t = L.t;
        function dato(nombres) { for (var i = 0; i < nombres.length; i++) { if (p[nombres[i]]) { return p[nombres[i]]; } } return null; }
        function lista(nombres) { var d = dato(nombres); return d ? d.texto.trim().split(/\s+/).filter(Boolean) : []; }
        function numero(s) { var v = L.formula(s, [])({}); if (!isFinite(v)) { throw new Error(t('No entiendo «{trozo}» en la fórmula {formula}', {trozo: s, formula: s})); } return v; }
        function letras(s) { return String(s).match(/[A-Z][0-9]*/g) || []; }

        // ── los puntos: libres (con sus coordenadas) y construidos (con su construcción) ──
        var libres = {}, construidos = [];
        Object.keys(p).forEach(function (k) {
            if (!/^[A-Z][0-9]*$/.test(k)) { return; }
            var m = /^\(\s*([^,]+),\s*([^)]+)\)$/.exec(p[k].texto.trim());
            if (m && !/^[a-z]/i.test(p[k].texto.trim())) { libres[k] = {x: numero(m[1]), y: numero(m[2])}; return; }
            var c = /^\s*([A-Za-zÀ-ɏ]+)\s*\(([^)]*)\)\s*$/.exec(p[k].texto);
            if (!c) { throw new Error(t('No entiendo el punto {punto}: «{texto}»', {punto: k, texto: p[k].texto})); }
            construidos.push({nombre: k, como: c[1].toLowerCase(), de: c[2].split(',').map(function (s) { return s.trim(); })});
        });
        var CONSTRUCCIONES = {
            medio: [2, function (a, b) { return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; }],
            baricentro: [3, function (a, b, c) { return {x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3}; }],
            circuncentro: [3, circuncentro],
            incentro: [3, function (a, b, c) {
                var la = dist(b, c), lb = dist(a, c), lc = dist(a, b), s = la + lb + lc;
                return {x: (la * a.x + lb * b.x + lc * c.x) / s, y: (la * a.y + lb * b.y + lc * c.y) / s};
            }],
            ortocentro: [3, function (a, b, c) {
                var o = circuncentro(a, b, c);
                return {x: a.x + b.x + c.x - 2 * o.x, y: a.y + b.y + c.y - 2 * o.y};
            }],
            proyeccion: [3, proyeccion],
            corte: [4, function (a, b, c, d) {
                var den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
                if (Math.abs(den) < 1e-12) { return {x: NaN, y: NaN}; }          // (paralelas)
                var u = a.x * b.y - a.y * b.x, w = c.x * d.y - c.y * d.x;
                return {x: (u * (c.x - d.x) - (a.x - b.x) * w) / den, y: (u * (c.y - d.y) - (a.y - b.y) * w) / den};
            }],
            simetrico: [3, function (q, a, b) { var h = proyeccion(q, a, b); return {x: 2 * h.x - q.x, y: 2 * h.y - q.y}; }]
        };
        var EN = {midpoint: 'medio', centroid: 'baricentro', circumcenter: 'circuncentro', incenter: 'incentro',
                  orthocenter: 'ortocentro', projection: 'proyeccion', intersection: 'corte', reflection: 'simetrico'};
        function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
        function circuncentro(a, b, c) {
            var d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
            if (Math.abs(d) < 1e-12) { return {x: NaN, y: NaN}; }                // (alineados)
            var a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y;
            return {x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
                    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d};
        }
        function proyeccion(q, a, b) {
            var dx = b.x - a.x, dy = b.y - a.y, n = dx * dx + dy * dy;
            if (n < 1e-24) { return {x: a.x, y: a.y}; }
            var k = ((q.x - a.x) * dx + (q.y - a.y) * dy) / n;
            return {x: a.x + k * dx, y: a.y + k * dy};
        }
        // (cada construcción, comprobada antes de dibujar nada: un error se dice en su sitio)
        var conocidos = Object.keys(libres);
        construidos.forEach(function (c) {
            c.como = EN[c.como] || c.como;
            var k = CONSTRUCCIONES[c.como];
            if (!k) {
                throw new Error(t('No conozco la construcción «{nombre}». Las que hay: {lista}',
                                  {nombre: c.como, lista: Object.keys(CONSTRUCCIONES).join(', ')}));
            }
            if (c.de.length !== k[0]) {
                throw new Error(t('{construccion} necesita {n} puntos', {construccion: c.como + '(…)', n: k[0]}));
            }
            c.de.forEach(function (n) {
                if (conocidos.indexOf(n) < 0) { throw new Error(t('En {que}, el punto «{punto}» no existe (o se define después)', {que: c.nombre, punto: n})); }
            });
            conocidos.push(c.nombre);
        });
        var puntos = {};
        function calcular() {
            Object.keys(libres).forEach(function (k) { puntos[k] = libres[k]; });
            construidos.forEach(function (c) {
                puntos[c.nombre] = CONSTRUCCIONES[c.como][1].apply(null, c.de.map(function (n) { return puntos[n]; }));
            });
        }
        if (!conocidos.length) {
            throw new Error(t('La pieza «{pieza}» necesita al menos un punto, como {ejemplo}', {pieza: 'geometria', ejemplo: 'A=(0,0)'}));
        }
        // ── lo que se dibuja y lo que se mide (sus puntos, comprobados) ──
        function comprobar(que, cosas, minimo) {
            return cosas.map(function (s) {
                var ns = letras(s);
                if (ns.length < minimo) { throw new Error(t('En {que}, «{cosa}» necesita {n} puntos', {que: que, cosa: s, n: minimo})); }
                ns.forEach(function (n) { if (conocidos.indexOf(n) < 0) { throw new Error(t('En {que}, el punto «{punto}» no existe (o se define después)', {que: que, punto: n})); } });
                return ns;
            });
        }
        var poligonos = comprobar('poligonos', lista(['poligonos', 'poligono', 'polygons', 'polygon']), 3);
        var segmentos = comprobar('segmentos', lista(['segmentos', 'segments']), 2);
        var rectas = comprobar('rectas', lista(['rectas', 'lines']), 2);
        var circulos = comprobar('circulos', lista(['circulos', 'circles']), 2);
        var medidas = lista(['medidas', 'measures']).map(function (s) {
            var m = /^([A-Za-z]+)\((.*)\)$/.exec(s), que = m ? m[1].toLowerCase() : 'distancia';
            que = {angle: 'angulo', perimeter: 'perimetro'}[que] || que;
            if (['angulo', 'area', 'perimetro', 'distancia'].indexOf(que) < 0) {
                throw new Error(t('No sé medir «{cosa}»: AB, angulo(ABC), area(ABC) o perimetro(ABC)', {cosa: s}));
            }
            var ns = comprobar('medidas', [m ? m[2] : s], que === 'distancia' ? 2 : 3)[0];
            return {que: que, ns: ns};
        });
        var paso = dato(['paso', 'step']);
        paso = paso && paso.numero > 0 ? paso.numero : 0;

        // ── la vista: la que piden x e y, o la de los puntos; a la misma escala en los dos ejes ──
        var grafica = L.grafica(div, {proporcion: 0.62});
        calcular();
        var lim = (function () {
            var xs = [], ys = [];
            Object.keys(puntos).forEach(function (k) { if (isFinite(puntos[k].x) && isFinite(puntos[k].y)) { xs.push(puntos[k].x); ys.push(puntos[k].y); } });
            var X = p.x && p.x.rango, Y = p.y && p.y.rango;
            var xmin = X ? X.min : Math.min.apply(null, xs), xmax = X ? X.max : Math.max.apply(null, xs);
            var ymin = Y ? Y.min : Math.min.apply(null, ys), ymax = Y ? Y.max : Math.max.apply(null, ys);
            var lado = Math.max(xmax - xmin, ymax - ymin, 1);
            if (!X) { xmin -= lado * 0.35; xmax += lado * 0.35; }
            if (!Y) { ymin -= lado * 0.35; ymax += lado * 0.35; }
            var ancho = Math.max(200, grafica.lienzo.parentNode.clientWidth || 480);
            var ratio = (ancho - 56) / (ancho * 0.62 - 36), sx = xmax - xmin, sy = ymax - ymin;
            if (sx / sy < ratio) { var cx = (xmin + xmax) / 2; sx = sy * ratio; xmin = cx - sx / 2; xmax = cx + sx / 2; }
            else { var cy = (ymin + ymax) / 2; sy = sx / ratio; ymin = cy - sy / 2; ymax = cy + sy / 2; }
            return {xmin: xmin, xmax: xmax, ymin: ymin, ymax: ymax};
        })();
        // (los ángulos, cada uno con el color de su arco; lo demás, con el de la figura)
        var nAngulos = 0;
        medidas.forEach(function (m) { m.color = m.que === 'angulo' ? grafica.color(4 + nAngulos++) : grafica.color(0); });
        var leyenda = medidas.length ? L.leyenda(div, medidas.map(function (m) { return [m.color, '']; })) : null;
        var textos = leyenda ? Array.prototype.map.call(leyenda.children, function (s) { return s.lastChild; }) : [];
        var cifras = function (y) { return L.formato(y, 0.01); };
        var nombre = function (ns) { return ns.map(function (n) { return '<i>' + n.replace(/(\d+)$/, '<sub>$1</sub>') + '</i>'; }).join(''); };
        function medir(m) {
            var q = m.ns.map(function (n) { return puntos[n]; });
            if (q.some(function (x) { return !isFinite(x.x) || !isFinite(x.y); })) { return '—'; }
            if (m.que === 'distancia') { return dist(q[0], q[1]); }
            if (m.que === 'angulo') {
                var a1 = Math.atan2(q[0].y - q[1].y, q[0].x - q[1].x), a2 = Math.atan2(q[2].y - q[1].y, q[2].x - q[1].x);
                var d = Math.abs(a1 - a2) * 180 / Math.PI;
                return d > 180 ? 360 - d : d;
            }
            var s = 0, per = 0;
            q.forEach(function (a, i) { var b = q[(i + 1) % q.length]; s += a.x * b.y - b.x * a.y; per += dist(a, b); });
            return m.que === 'area' ? Math.abs(s) / 2 : per;
        }

        var ultimo = null, arrastrado = null, cerca = null;
        function dibujar() {
            calcular();
            medidas.forEach(function (m, i) {
                var v = medir(m), n = nombre(m.ns), valor = typeof v === 'number' ? cifras(v) : v;
                textos[i].innerHTML = m.que === 'distancia' ? n + ' = ' + valor
                    : m.que === 'angulo' ? '∠' + n + ' = ' + (typeof v === 'number' ? L.formato(v, 0.1) + '°' : v)
                    : m.que === 'area' ? t('área de {figura} = {valor}', {figura: n, valor: valor})
                    : t('perímetro de {figura} = {valor}', {figura: n, valor: valor});
            });
            grafica.dibujar(lim, function (g, ej) {
                ultimo = ej;
                var P = function (n) { return puntos[n]; }, bien = function (q) { return isFinite(q.x) && isFinite(q.y); };
                var c0 = grafica.color(0);
                g.lineJoin = 'round';
                poligonos.forEach(function (ns) {
                    if (!ns.every(function (n) { return bien(P(n)); })) { return; }
                    g.beginPath();
                    ns.forEach(function (n, i) { var q = P(n); if (i) { g.lineTo(ej.x(q.x), ej.y(q.y)); } else { g.moveTo(ej.x(q.x), ej.y(q.y)); } });
                    g.closePath();
                    g.globalAlpha = 0.1; g.fillStyle = c0; g.fill(); g.globalAlpha = 1;
                    g.strokeStyle = c0; g.lineWidth = 2; g.stroke();
                });
                g.lineWidth = 1.8; g.strokeStyle = c0;
                segmentos.forEach(function (ns) {
                    var a = P(ns[0]), b = P(ns[1]);
                    if (!bien(a) || !bien(b)) { return; }
                    g.beginPath(); g.moveTo(ej.x(a.x), ej.y(a.y)); g.lineTo(ej.x(b.x), ej.y(b.y)); g.stroke();
                });
                g.lineWidth = 1.2; g.strokeStyle = grafica.color(3);
                rectas.forEach(function (ns) {
                    var a = P(ns[0]), b = P(ns[1]);
                    if (!bien(a) || !bien(b) || dist(a, b) < 1e-12) { return; }
                    var k = 4 * Math.max(lim.xmax - lim.xmin, lim.ymax - lim.ymin) / dist(a, b);
                    g.beginPath();
                    g.moveTo(ej.x(a.x - k * (b.x - a.x)), ej.y(a.y - k * (b.y - a.y)));
                    g.lineTo(ej.x(a.x + k * (b.x - a.x)), ej.y(a.y + k * (b.y - a.y)));
                    g.stroke();
                });
                g.lineWidth = 1.6; g.strokeStyle = grafica.color(2);
                circulos.forEach(function (ns) {
                    var o = P(ns[0]), a = P(ns[1]);
                    if (!bien(o) || !bien(a)) { return; }
                    var r = dist(o, a) * (ej.x(1) - ej.x(0));
                    g.beginPath(); g.arc(ej.x(o.x), ej.y(o.y), r, 0, 2 * Math.PI); g.stroke();
                });
                // los ángulos medidos: un arco en su vértice
                medidas.forEach(function (m, i) {
                    if (m.que !== 'angulo') { return; }
                    var a = P(m.ns[0]), b = P(m.ns[1]), c = P(m.ns[2]);
                    if (![a, b, c].every(bien)) { return; }
                    var a1 = Math.atan2(-(a.y - b.y), a.x - b.x), a2 = Math.atan2(-(c.y - b.y), c.x - b.x);
                    var d = a2 - a1;
                    while (d <= -Math.PI) { d += 2 * Math.PI; }
                    while (d > Math.PI) { d -= 2 * Math.PI; }
                    g.strokeStyle = m.color; g.lineWidth = 1.8;
                    g.beginPath(); g.arc(ej.x(b.x), ej.y(b.y), 20, a1, a1 + d, d < 0); g.stroke();
                });
                // los puntos, con su nombre: los libres, grandes (se arrastran); los construidos, pequeños
                g.font = 'italic 14px Georgia, serif';
                Object.keys(puntos).forEach(function (n) {
                    var q = puntos[n];
                    if (!bien(q)) { return; }
                    var X = ej.x(q.x), Y = ej.y(q.y), libre = n in libres;
                    g.beginPath(); g.arc(X, Y, libre ? (n === cerca || n === arrastrado ? 7 : 5.5) : 3.5, 0, 2 * Math.PI);
                    g.fillStyle = libre ? grafica.color(1) : '#555'; g.fill();
                    if (libre) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
                    g.fillStyle = '#222';
                    g.fillText(n, X + 7, Y - 7);
                });
            });
        }

        // ── arrastrar los puntos libres ──
        var lienzo = grafica.lienzo;
        lienzo.style.touchAction = 'none';
        function aDatos(e) {
            var r = lienzo.getBoundingClientRect(), k = lienzo.clientWidth / (r.width || 1);
            var px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
            var H = ultimo.alto - ultimo.M.arr - ultimo.M.aba;
            return {px: px, py: py, x: ultimo.dx(px), y: lim.ymax - (py - ultimo.M.arr) / H * (lim.ymax - lim.ymin)};
        }
        function masCerca(d) {
            var mejor = null, min = 14;
            Object.keys(libres).forEach(function (n) {
                var dd = Math.hypot(ultimo.x(libres[n].x) - d.px, ultimo.y(libres[n].y) - d.py);
                if (dd < min) { min = dd; mejor = n; }
            });
            return mejor;
        }
        lienzo.addEventListener('pointerdown', function (e) {
            if (!ultimo) { return; }
            arrastrado = masCerca(aDatos(e));
            if (arrastrado) {
                try { lienzo.setPointerCapture(e.pointerId); } catch (err) { /* (sin captura, también vale) */ }
                e.preventDefault();
            }
        });
        lienzo.addEventListener('pointermove', function (e) {
            if (!ultimo) { return; }
            var d = aDatos(e);
            if (arrastrado) {
                var x = Math.min(lim.xmax, Math.max(lim.xmin, d.x)), y = Math.min(lim.ymax, Math.max(lim.ymin, d.y));
                if (paso) { x = Math.round(x / paso) * paso; y = Math.round(y / paso) * paso; }
                libres[arrastrado] = {x: x, y: y};
                dibujar();
            } else {
                var c = masCerca(d);
                lienzo.style.cursor = c ? 'grab' : 'crosshair';
                if (c !== cerca) { cerca = c; dibujar(); }
            }
        });
        function soltar() { if (arrastrado) { arrastrado = null; dibujar(); } }
        lienzo.addEventListener('pointerup', soltar);
        lienzo.addEventListener('pointercancel', soltar);
        lienzo.addEventListener('pointerleave', function () { if (cerca && !arrastrado) { cerca = null; dibujar(); } });
        dibujar();
    });
})();
