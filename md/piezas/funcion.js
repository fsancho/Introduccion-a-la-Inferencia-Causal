/* =====================================================================
   La pieza «funcion» (md/piezas.js; PLAN.md §10.9): la gráfica de una o varias funciones de x, con un deslizador por
   cada parámetro.

       :::pieza funcion f="a*sin(b*x)" a=0..2 b=1..5 x=-6..6
       :::pieza funcion f="x^2" g="2x - 1" x=-3..3 y=-2..9

   - Cada parámetro entre comillas es una FUNCIÓN de x (f, g, h…: el nombre que se quiera), con su color.
   - x=mín..máx, el tramo que se dibuja (si no, -5..5); y=mín..máx, el alto (si no, el que necesitan las funciones
     con los valores iniciales, y crece si al mover un deslizador no caben).
   - Cada otro rango, «a=mín..máx» (o «a=mín..máx@inicio»), es un deslizador; un número, «c=2», una constante.
   Al pasar el ratón por encima, el valor de cada función en ese punto.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('funcion', function (div, p, L) {
        var t = L.t, x = p.x && p.x.rango ? p.x.rango : {min: -5, max: 5};
        var yFijo = p.y && p.y.rango ? p.y.rango : null;
        var deslizadores = Object.keys(p).filter(function (k) { return p[k].rango && k !== 'x' && k !== 'y'; });
        var constantes = Object.keys(p).filter(function (k) { return p[k].numero !== undefined; });
        var nombres = Object.keys(p).filter(function (k) { return p[k].comillas; });
        if (!nombres.length) {
            throw new Error(t('La pieza «{pieza}» necesita al menos una función entre comillas, como {ejemplo}',
                              {pieza: 'funcion', ejemplo: 'f="sin(a*x)"'}));
        }
        var variables = ['x'].concat(deslizadores, constantes);
        var funciones = nombres.map(function (n) { return {nombre: n, f: L.formula(p[n].texto, variables), texto: p[n].texto}; });
        var v = {};
        constantes.forEach(function (k) { v[k] = p[k].numero; });

        var grafica = L.grafica(div);
        L.leyenda(div, funciones.map(function (f, i) {
            return [grafica.color(i), '<i>' + f.nombre + '</i>(<i>x</i>) = ' + L.bonita(f.texto)];
        }));
        var valores = L.controles(div, p, deslizadores, dibujar);
        var lim = null;

        // (el alto que necesitan las funciones: sin los picos de una asíntota, que lo aplastarían todo)
        function alto() {
            var ys = [];
            for (var i = 0; i <= 200; i++) {
                v.x = x.min + (x.max - x.min) * i / 200;
                funciones.forEach(function (f) { var y = f.f(v); if (isFinite(y)) { ys.push(y); } });
            }
            if (!ys.length) { return {min: -1, max: 1}; }
            ys.sort(function (a, b) { return a - b; });
            var lo = ys[Math.floor(ys.length * 0.02)], hi = ys[Math.ceil(ys.length * 0.98) - 1];
            if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
            var m = (hi - lo) * 0.08;
            return {min: lo - m, max: hi + m};
        }

        function dibujar() {
            Object.keys(valores).forEach(function (k) { v[k] = valores[k]; });
            if (yFijo) { lim = {xmin: x.min, xmax: x.max, ymin: yFijo.min, ymax: yFijo.max}; }
            else {
                var a = alto();
                lim = lim ? {xmin: x.min, xmax: x.max, ymin: Math.min(lim.ymin, a.min), ymax: Math.max(lim.ymax, a.max)}
                          : {xmin: x.min, xmax: x.max, ymin: a.min, ymax: a.max};
            }
            grafica.dibujar(lim, function (g, ej) {
                var W = ej.ancho - ej.M.izq - ej.M.der;
                g.lineWidth = 2.2;
                g.lineJoin = 'round';
                funciones.forEach(function (f, i) {
                    g.strokeStyle = grafica.color(i);
                    g.beginPath();
                    var antes = null;
                    for (var px = 0; px <= W; px += 1) {
                        v.x = x.min + (x.max - x.min) * px / W;
                        var y = f.f(v), py = ej.y(y);
                        // (se corta donde la función no existe o salta: una asíntota no es una raya vertical)
                        if (!isFinite(y) || Math.abs(py) > 1e5 || (antes !== null && Math.abs(py - antes) > ej.alto * 1.5)) {
                            antes = null; continue;
                        }
                        if (antes === null) { g.moveTo(ej.M.izq + px, py); } else { g.lineTo(ej.M.izq + px, py); }
                        antes = py;
                    }
                    g.stroke();
                });
            });
        }
        grafica.lectura(function (g, ej, px) {
            var xv = ej.dx(px);
            if (xv < x.min || xv > x.max) { return ''; }
            g.strokeStyle = 'rgba(0,0,0,.25)';
            g.lineWidth = 1;
            g.setLineDash([4, 4]);
            g.beginPath(); g.moveTo(px, ej.M.arr); g.lineTo(px, ej.alto - ej.M.aba); g.stroke();
            g.setLineDash([]);
            v.x = xv;
            var partes = ['x = ' + L.formato(xv, (x.max - x.min) / 1000)];
            funciones.forEach(function (f, i) {
                var y = f.f(v);
                if (!isFinite(y)) { return; }
                g.fillStyle = grafica.color(i);
                g.beginPath(); g.arc(px, ej.y(y), 4, 0, 2 * Math.PI); g.fill();
                partes.push(f.nombre + ' = ' + L.formato(y, Math.max(1e-3, (lim.ymax - lim.ymin) / 1000)));
            });
            return partes.join('   ');
        });
        dibujar();
    });
})();
