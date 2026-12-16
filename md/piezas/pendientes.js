/* =====================================================================
   La pieza «pendientes» (md/piezas.js; PLAN.md §10.9): el CAMPO DE PENDIENTES de una ecuación diferencial
   y′ = f(x, y), con la SOLUCIÓN que pasa por un punto que el lector elige (pulsando o arrastrando sobre la gráfica);
   y, si se quiere, el MÉTODO DE EULER con un paso h, para ver cuánto se separa de ella.

       :::pieza pendientes f="x - y" x=-3..3 y=-3..3
       :::pieza pendientes f="k*y*(1 - y)" k=0.5..3@1 x=0..6 y=-0.5..1.5 x0=0 y0=0.1 h=0.1..1@0.5

   - f="…": la pendiente, una fórmula de x y de y (el nombre, el que se quiera).
   - x=mín..máx e y=mín..máx: la parte del plano que se ve (si no, -3..3 las dos).
   - x0 e y0: el punto inicial (un número; o un rango, con su deslizador). Si no se dan, el centro del tramo de x y el
     de y. Pulsar o arrastrar sobre la gráfica lo mueve.
   - h=mín..máx: con él, también Euler desde el punto inicial, con ese paso (hacia la derecha).
   - Cualquier otro rango, un deslizador de un parámetro; un número, una constante.
   La solución se calcula con Runge-Kutta (de orden 4), hacia los dos lados, hasta que sale de la vista.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('pendientes', function (div, p, L) {
        var t = L.t;
        var nombres = Object.keys(p).filter(function (k) { return p[k].comillas; });
        if (!nombres.length) {
            throw new Error(t('La pieza «{pieza}» necesita la pendiente entre comillas, una fórmula de x y de y, como {ejemplo}',
                              {pieza: 'pendientes', ejemplo: 'f="x - y"'}));
        }
        var X = p.x && p.x.rango ? p.x.rango : {min: -3, max: 3};
        var Y = p.y && p.y.rango ? p.y.rango : {min: -3, max: 3};
        var conEuler = !!(p.h && p.h.rango);
        var especiales = ['x', 'y', 'h', 'x0', 'y0'];
        var parametros = Object.keys(p).filter(function (k) { return p[k].rango && especiales.indexOf(k) < 0; });
        var constantes = Object.keys(p).filter(function (k) { return p[k].numero !== undefined && especiales.indexOf(k) < 0; });
        var nombre = nombres[0], texto = p[nombre].texto;
        var f = L.formula(texto, ['x', 'y'].concat(parametros, constantes));
        var v = {};
        constantes.forEach(function (k) { v[k] = p[k].numero; });
        function pendiente(x, y) { v.x = x; v.y = y; return f(v); }
        // el punto inicial: un número, un rango (deslizador) o el centro
        function inicial(k, R) {
            if (p[k] && p[k].rango) { return p[k].rango.inicio; }
            if (p[k] && p[k].numero !== undefined) { return p[k].numero; }
            return (R.min + R.max) / 2;
        }
        var punto = {x0: inicial('x0', X), y0: inicial('y0', Y)};

        var grafica = L.grafica(div);
        var lineas = [[grafica.color(0), '<i>y</i>′ = ' + L.bonita(texto)], [grafica.color(1), '']];
        if (conEuler) { lineas.push([grafica.color(2), '']); }
        var leyenda = L.leyenda(div, lineas);
        var textos = Array.prototype.map.call(leyenda.children, function (s) { return s.lastChild; });
        var deslizadores = ['x0', 'y0'].filter(function (k) { return p[k] && p[k].rango; })
            .concat(conEuler ? ['h'] : [], parametros);
        var valores = L.controles(div, p, deslizadores, dibujar);
        var lim = {xmin: X.min, xmax: X.max, ymin: Y.min, ymax: Y.max}, ultimo = null;
        var cifras = function (y) { return L.formato(y, 0.01); };

        // la solución por (x0, y0), con Runge-Kutta 4, hacia un lado (dir = 1 o -1), hasta salir de la vista
        function solucion(x0, y0, dir) {
            var dx = dir * (X.max - X.min) / 500, x = x0, y = y0, res = [[x, y]], alto = Y.max - Y.min;
            for (var i = 0; i < 2000; i++) {
                var k1 = pendiente(x, y), k2 = pendiente(x + dx / 2, y + dx / 2 * k1),
                    k3 = pendiente(x + dx / 2, y + dx / 2 * k2), k4 = pendiente(x + dx, y + dx * k3);
                y += dx / 6 * (k1 + 2 * k2 + 2 * k3 + k4);
                x += dx;
                if (!isFinite(y)) { break; }
                res.push([x, y]);
                if (x > X.max || x < X.min || y > Y.max + alto || y < Y.min - alto) { break; }
            }
            return res;
        }
        // Euler, con paso h, desde (x0, y0) hacia la derecha
        function euler(x0, y0, h) {
            var x = x0, y = y0, res = [[x, y]];
            for (var i = 0; i < 1000 && x < X.max; i++) {
                var m = pendiente(x, y);
                if (!isFinite(m)) { break; }
                y += h * m; x += h;
                res.push([x, y]);
                if (Math.abs(y) > 1e6) { break; }
            }
            return res;
        }

        function dibujar() {
            Object.keys(valores).forEach(function (k) {
                if (k === 'x0' || k === 'y0') { punto[k] = valores[k]; } else { v[k] = valores[k]; }
            });
            var x0 = punto.x0, y0 = punto.y0, m0 = pendiente(x0, y0);
            textos[1].innerHTML = isFinite(m0)
                ? t('solución por ({x}, {y}), donde la pendiente es {m}', {x: cifras(x0), y: cifras(y0), m: cifras(m0)})
                : t('en ({x}, {y}) la pendiente no está definida', {x: cifras(x0), y: cifras(y0)});
            var malla = conEuler ? euler(x0, y0, valores.h) : null;
            if (conEuler) {
                textos[2].innerHTML = t('Euler con paso h = {h}', {h: L.formato(valores.h, p.h.rango.paso)});
            }
            grafica.dibujar(lim, function (g, ej) {
                ultimo = ej;
                var W = ej.ancho - ej.M.izq - ej.M.der, H = ej.alto - ej.M.arr - ej.M.aba;
                // el campo: un trazo por celda, con la pendiente en su centro (en píxeles: la escala de cada eje cuenta)
                var cols = Math.max(8, Math.round(W / 26)), filas = Math.max(6, Math.round(H / 26));
                var cw = W / cols, ch = H / filas, largo = Math.min(cw, ch) * 0.7;
                var ex = W / (X.max - X.min), ey = H / (Y.max - Y.min);
                g.strokeStyle = grafica.color(0); g.globalAlpha = 0.55; g.lineWidth = 1.3; g.lineCap = 'round';
                g.beginPath();
                for (var i = 0; i < cols; i++) {
                    for (var j = 0; j < filas; j++) {
                        var px = ej.M.izq + (i + 0.5) * cw, py = ej.M.arr + (j + 0.5) * ch;
                        var m = pendiente(X.min + (px - ej.M.izq) / ex, Y.max - (py - ej.M.arr) / ey);
                        if (!isFinite(m)) { continue; }
                        var ux = ex, uy = -m * ey, n = Math.hypot(ux, uy);
                        ux = ux / n * largo / 2; uy = uy / n * largo / 2;
                        g.moveTo(px - ux, py - uy); g.lineTo(px + ux, py + uy);
                    }
                }
                g.stroke();
                g.globalAlpha = 1;
                function linea(pts, color, grosor, raya) {
                    g.strokeStyle = color; g.lineWidth = grosor; g.lineJoin = 'round';
                    g.setLineDash(raya || []);
                    g.beginPath();
                    pts.forEach(function (q, k) { var a = ej.x(q[0]), b = ej.y(q[1]); if (k) { g.lineTo(a, b); } else { g.moveTo(a, b); } });
                    g.stroke();
                    g.setLineDash([]);
                }
                if (isFinite(m0)) {
                    var atras = solucion(x0, y0, -1).reverse(), adelante = solucion(x0, y0, 1);
                    linea(atras.concat(adelante.slice(1)), grafica.color(1), 2.4);
                }
                if (malla) {
                    linea(malla, grafica.color(2), 1.8, [6, 4]);
                    g.fillStyle = grafica.color(2);
                    malla.forEach(function (q) { g.beginPath(); g.arc(ej.x(q[0]), ej.y(q[1]), 2.6, 0, 2 * Math.PI); g.fill(); });
                }
                g.fillStyle = '#fff'; g.strokeStyle = grafica.color(1); g.lineWidth = 2;
                g.beginPath(); g.arc(ej.x(x0), ej.y(y0), 5, 0, 2 * Math.PI); g.fill(); g.stroke();
            });
        }

        // pulsar o arrastrar sobre la gráfica mueve el punto inicial (y sus deslizadores, si los tiene)
        var entradas = {};
        Array.prototype.forEach.call(div.querySelectorAll('.pieza-control'), function (l) {
            var n = l.querySelector('.pieza-nombre').textContent;
            if (n === 'x0' || n === 'y0') { entradas[n] = l.querySelector('input'); }
        });
        var lienzo = grafica.lienzo, arrastrando = false;
        function mover(e) {
            if (!ultimo) { return; }
            var r = lienzo.getBoundingClientRect(), k = lienzo.clientWidth / (r.width || 1);
            var px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
            var H = ultimo.alto - ultimo.M.arr - ultimo.M.aba;
            var nuevo = {x0: ultimo.dx(px), y0: Y.max - (py - ultimo.M.arr) / H * (Y.max - Y.min)};
            nuevo.x0 = Math.min(X.max, Math.max(X.min, nuevo.x0));
            nuevo.y0 = Math.min(Y.max, Math.max(Y.min, nuevo.y0));
            ['x0', 'y0'].forEach(function (n) {
                var en = entradas[n];
                if (en) {                     // (con deslizador: dentro de su rango, y él avisa)
                    var R = p[n].rango;
                    en.value = Math.min(R.max, Math.max(R.min, nuevo[n]));
                    en.dispatchEvent(new Event('input'));
                } else { punto[n] = nuevo[n]; }
            });
            if (!entradas.x0 || !entradas.y0) { dibujar(); }
        }
        lienzo.addEventListener('pointerdown', function (e) {
            arrastrando = true;
            try { lienzo.setPointerCapture(e.pointerId); } catch (err) { /* (sin captura, también vale) */ }
            mover(e);
        });
        lienzo.addEventListener('pointermove', function (e) { if (arrastrando) { mover(e); } });
        lienzo.addEventListener('pointerup', function () { arrastrando = false; });
        lienzo.addEventListener('pointercancel', function () { arrastrando = false; });
        lienzo.style.touchAction = 'none';            // (en una pantalla táctil, arrastrar mueve el punto, no la página)

        dibujar();
    });
})();
