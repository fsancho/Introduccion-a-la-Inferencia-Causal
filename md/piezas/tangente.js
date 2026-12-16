/* =====================================================================
   La pieza «tangente» (md/piezas.js; PLAN.md §10.9): una función de x y su RECTA TANGENTE en un punto que el lector
   mueve (con su deslizador o arrastrándolo sobre la gráfica); y, si se quiere, la SECANTE que se acerca a ella.

       :::pieza tangente f="x^3 - 3x" x=-3..3 a=-2..2@1
       :::pieza tangente f="sin(x)" x=-2pi..2pi a=-2pi..2pi@1 h=0.01..2@1.5

   - La función, entre comillas (f="…": el nombre que se quiera); x=mín..máx, el tramo (si no, -5..5); y=mín..máx, el
     alto (si no, el que necesita la función).
   - a=mín..máx[@inicio]: el PUNTO de tangencia (si no se da, cualquier punto del tramo).
   - h=mín..máx[@inicio]: con él, también la secante por a y a + h; al acercar h a 0, se ve llegar a la tangente.
   - Cualquier otro rango, un deslizador de un parámetro de la función (f="k*x^2" k=0.5..3); un número, una constante.
   La leyenda da la pendiente de cada recta (la derivada, calculada con números); donde no hay derivada, lo dice.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('tangente', function (div, p, L) {
        var t = L.t, x = p.x && p.x.rango ? p.x.rango : {min: -5, max: 5};
        var yFijo = p.y && p.y.rango ? p.y.rango : null;
        var nombres = Object.keys(p).filter(function (k) { return p[k].comillas; });
        if (!nombres.length) {
            throw new Error(t('La pieza «{pieza}» necesita una función entre comillas, como {ejemplo}',
                              {pieza: 'tangente', ejemplo: 'f="x^3 - 3x"'}));
        }
        // el punto: a (si no se da, todo el tramo, desde un tercio)
        if (!(p.a && p.a.rango)) {
            var paso = Math.pow(10, Math.floor(Math.log10(x.max - x.min)) - 2);
            p.a = {rango: {min: x.min, max: x.max, paso: paso, inicio: Math.round((x.min + (x.max - x.min) / 3) / paso) * paso}};
        }
        var conSecante = !!(p.h && p.h.rango);
        var deslizadores = Object.keys(p).filter(function (k) { return p[k].rango && k !== 'x' && k !== 'y'; });
        var parametros = deslizadores.filter(function (k) { return k !== 'a' && k !== 'h'; });
        var constantes = Object.keys(p).filter(function (k) { return p[k].numero !== undefined; });
        var nombre = nombres[0], texto = p[nombre].texto;
        var f = L.formula(texto, ['x'].concat(parametros, constantes));
        var v = {};
        constantes.forEach(function (k) { v[k] = p[k].numero; });
        function en(xv) { v.x = xv; return f(v); }

        var grafica = L.grafica(div);
        var leyenda = L.leyenda(div, [[grafica.color(0), '<i>' + nombre + '</i>(<i>x</i>) = ' + L.bonita(texto)],
                                      [grafica.color(1), ''], [grafica.color(2), '']]);
        var textos = Array.prototype.map.call(leyenda.children, function (s) { return s.lastChild; });
        if (!conSecante) { leyenda.children[2].style.display = 'none'; }
        // (los deslizadores, en este orden: el punto, la secante y los parámetros)
        var orden = ['a'].concat(conSecante ? ['h'] : [], parametros);
        var valores = L.controles(div, p, orden, dibujar);
        var lim = null, ultimo = null;

        // la derivada, con números (diferencia centrada; si a un lado y al otro no coinciden, no hay derivada)
        function derivada(xv) {
            var e = (x.max - x.min) * 1e-6;
            var y0 = en(xv), d1 = (en(xv + e) - y0) / e, d2 = (y0 - en(xv - e)) / e;
            if (!isFinite(y0) || !isFinite(d1) || !isFinite(d2)) { return NaN; }
            if (Math.abs(d1 - d2) > 1e-3 * Math.max(1, Math.abs(d1), Math.abs(d2))) { return NaN; }      // (un pico: |x| en 0)
            return (d1 + d2) / 2;
        }
        function alto() {
            var ys = [];
            for (var i = 0; i <= 200; i++) { var y = en(x.min + (x.max - x.min) * i / 200); if (isFinite(y)) { ys.push(y); } }
            if (!ys.length) { return {min: -1, max: 1}; }
            ys.sort(function (a, b) { return a - b; });
            var lo = ys[Math.floor(ys.length * 0.02)], hi = ys[Math.ceil(ys.length * 0.98) - 1];
            if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
            var m = (hi - lo) * 0.12;
            return {min: lo - m, max: hi + m};
        }
        var cifras = function (y) { return L.formato(y, 0.001); };

        function dibujar() {
            Object.keys(valores).forEach(function (k) { v[k] = valores[k]; });
            var a = valores.a, h = conSecante ? valores.h : 0;
            if (yFijo) { lim = {xmin: x.min, xmax: x.max, ymin: yFijo.min, ymax: yFijo.max}; }
            else {
                var r = alto();
                lim = lim ? {xmin: x.min, xmax: x.max, ymin: Math.min(lim.ymin, r.min), ymax: Math.max(lim.ymax, r.max)}
                          : {xmin: x.min, xmax: x.max, ymin: r.min, ymax: r.max};
            }
            var fa = en(a), m = derivada(a), fb = conSecante ? en(a + h) : NaN;
            var ms = conSecante && h !== 0 ? (fb - fa) / h : NaN;
            // la leyenda, con los números de ahora
            textos[1].innerHTML = !isFinite(fa) ? t('{nombre} no está definida en a = {a}', {nombre: '<i>' + nombre + '</i>', a: cifras(a)})
                : !isFinite(m) ? t('{nombre} no es derivable en a = {a}', {nombre: '<i>' + nombre + '</i>', a: cifras(a)})
                : t('tangente en a = {a}: pendiente {derivada} = {m}', {a: cifras(a), m: cifras(m),
                                                                        derivada: '<i>' + nombre + '</i>′(<i>a</i>)'});
            if (conSecante) {
                textos[2].innerHTML = isFinite(ms) ? t('secante con a + h = {b}: pendiente {cociente} = {m}',
                    {b: cifras(a + h), m: cifras(ms), cociente: '(<i>' + nombre + '</i>(<i>a</i>+<i>h</i>) − <i>' + nombre + '</i>(<i>a</i>))/<i>h</i>'}) : '';
            }
            grafica.dibujar(lim, function (g, ej) {
                ultimo = ej;
                var W = ej.ancho - ej.M.izq - ej.M.der;
                g.lineJoin = 'round';
                // la función
                g.lineWidth = 2.2;
                g.strokeStyle = grafica.color(0);
                g.beginPath();
                var antes = null;
                for (var px = 0; px <= W; px += 1) {
                    var y = en(x.min + (x.max - x.min) * px / W), py = ej.y(y);
                    if (!isFinite(y) || Math.abs(py) > 1e5 || (antes !== null && Math.abs(py - antes) > ej.alto * 1.5)) { antes = null; continue; }
                    if (antes === null) { g.moveTo(ej.M.izq + px, py); } else { g.lineTo(ej.M.izq + px, py); }
                    antes = py;
                }
                g.stroke();
                // una recta por (x0, y0) con pendiente k, de un lado a otro
                function recta(x0, y0, k) {
                    g.beginPath();
                    g.moveTo(ej.x(x.min), ej.y(y0 + k * (x.min - x0)));
                    g.lineTo(ej.x(x.max), ej.y(y0 + k * (x.max - x0)));
                    g.stroke();
                }
                function punto(px2, py2, c) {
                    g.fillStyle = '#fff'; g.strokeStyle = c; g.lineWidth = 2;
                    g.beginPath(); g.arc(px2, py2, 5, 0, 2 * Math.PI); g.fill(); g.stroke();
                }
                if (conSecante && isFinite(ms) && isFinite(fb)) {
                    g.lineWidth = 1.6; g.strokeStyle = grafica.color(2); g.setLineDash([6, 4]);
                    recta(a, fa, ms);
                    g.setLineDash([]);
                    punto(ej.x(a + h), ej.y(fb), grafica.color(2));
                }
                if (isFinite(fa)) {
                    if (isFinite(m)) { g.lineWidth = 1.8; g.strokeStyle = grafica.color(1); recta(a, fa, m); }
                    punto(ej.x(a), ej.y(fa), grafica.color(1));
                }
            });
        }

        // arrastrar el punto sobre la gráfica (mueve también su deslizador)
        var entrada = null;
        Array.prototype.forEach.call(div.querySelectorAll('.pieza-control'), function (l) {
            if (l.querySelector('.pieza-nombre').textContent === 'a') { entrada = l.querySelector('input'); }
        });
        var lienzo = grafica.lienzo, arrastrando = false;
        function mover(e) {
            if (!ultimo || !entrada) { return; }
            var r = lienzo.getBoundingClientRect();
            var xv = ultimo.dx((e.clientX - r.left) * (lienzo.clientWidth / (r.width || 1)));
            var ra = p.a.rango;
            xv = Math.min(ra.max, Math.max(ra.min, Math.round(xv / ra.paso) * ra.paso));
            if (Number(entrada.value) !== xv) { entrada.value = xv; entrada.dispatchEvent(new Event('input')); }
        }
        lienzo.addEventListener('pointerdown', function (e) {
            arrastrando = true;
            try { lienzo.setPointerCapture(e.pointerId); } catch (err) { /* (sin captura, también vale) */ }
            mover(e);
        });
        lienzo.addEventListener('pointermove', function (e) { if (arrastrando) { mover(e); } });
        lienzo.addEventListener('pointerup', function () { arrastrando = false; });
        lienzo.addEventListener('pointercancel', function () { arrastrando = false; });

        grafica.lectura(function (g, ej, px) {
            var xv = ej.dx(px);
            if (xv < x.min || xv > x.max) { return ''; }
            var y = en(xv);
            if (!isFinite(y)) { return 'x = ' + cifras(xv); }
            g.fillStyle = grafica.color(0);
            g.beginPath(); g.arc(px, ej.y(y), 3.5, 0, 2 * Math.PI); g.fill();
            return 'x = ' + cifras(xv) + '   ' + nombre + ' = ' + cifras(y);
        });
        dibujar();
    });
})();
