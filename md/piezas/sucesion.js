/* =====================================================================
   La pieza «sucesion» (md/piezas.js; PLAN.md §10.9): los términos de una o varias sucesiones, como puntos, con un
   deslizador por cada parámetro y, si se quiere, la recta de su límite.

       :::pieza sucesion a="(1 + 1/n)^n" n=1..40 limite=e
       :::pieza sucesion a="r^n" r=-1.2..1.2@0.8 n=0..30 y=-2..2

   - Cada parámetro entre comillas es una sucesión de n (a, b…: el nombre que se quiera), con su color.
   - n=mín..máx, los términos que se dibujan (si no, 1..30); y=mín..máx, el alto (si no, el que necesitan).
   - limite=…, una recta horizontal de trazos (un número, o una fórmula de los parámetros entre comillas).
   - Cada otro rango es un deslizador; un número, una constante.
   Al pasar el ratón por encima, el término más cercano.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('sucesion', function (div, p, L) {
        var t = L.t, n = p.n && p.n.rango ? p.n.rango : {min: 1, max: 30};
        var n0 = Math.ceil(n.min), n1 = Math.floor(n.max);
        var yFijo = p.y && p.y.rango ? p.y.rango : null;
        var ESPECIALES = ['n', 'y', 'limite', 'limit'];
        var deslizadores = Object.keys(p).filter(function (k) { return p[k].rango && ESPECIALES.indexOf(k) < 0; });
        var constantes = Object.keys(p).filter(function (k) { return p[k].numero !== undefined && ESPECIALES.indexOf(k) < 0; });
        var nombres = Object.keys(p).filter(function (k) { return p[k].comillas && ESPECIALES.indexOf(k) < 0; });
        if (!nombres.length) {
            throw new Error(t('La pieza «{pieza}» necesita al menos una sucesión entre comillas, como {ejemplo}',
                              {pieza: 'sucesion', ejemplo: 'a="1/n"'}));
        }
        var variables = ['n'].concat(deslizadores, constantes);
        var sucesiones = nombres.map(function (k) { return {nombre: k, f: L.formula(p[k].texto, variables), texto: p[k].texto}; });
        var pl = p.limite || p.limit, limite = pl ? L.formula(pl.texto, variables) : null;
        var v = {};
        constantes.forEach(function (k) { v[k] = p[k].numero; });

        var grafica = L.grafica(div);
        L.leyenda(div, sucesiones.map(function (s, i) {
            return [grafica.color(i), '<i>' + s.nombre + '</i>(<i>n</i>) = ' + L.bonita(s.texto)];
        }).concat(limite ? [['#888', t('límite') + ' = ' + L.bonita(pl.texto)]] : []));
        var valores = L.controles(div, p, deslizadores, dibujar);
        var lim = null;

        function alto() {
            var ys = [];
            for (var k = n0; k <= n1; k++) {
                v.n = k;
                sucesiones.forEach(function (s) { var y = s.f(v); if (isFinite(y)) { ys.push(y); } });
            }
            if (limite) { var l = limite(v); if (isFinite(l)) { ys.push(l); } }
            if (!ys.length) { return {min: -1, max: 1}; }
            var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
            if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
            var m = (hi - lo) * 0.08;
            return {min: lo - m, max: hi + m};
        }
        function dibujar() {
            Object.keys(valores).forEach(function (k) { v[k] = valores[k]; });
            var xmin = n0 - 0.5, xmax = n1 + 0.5;
            if (yFijo) { lim = {xmin: xmin, xmax: xmax, ymin: yFijo.min, ymax: yFijo.max}; }
            else {
                var a = alto();
                lim = lim ? {xmin: xmin, xmax: xmax, ymin: Math.min(lim.ymin, a.min), ymax: Math.max(lim.ymax, a.max)}
                          : {xmin: xmin, xmax: xmax, ymin: a.min, ymax: a.max};
            }
            grafica.dibujar(lim, function (g, ej) {
                if (limite) {
                    var l = limite(v);
                    if (isFinite(l)) {
                        g.strokeStyle = '#888'; g.lineWidth = 1.5; g.setLineDash([6, 5]);
                        g.beginPath(); g.moveTo(ej.x(xmin), ej.y(l)); g.lineTo(ej.x(xmax), ej.y(l)); g.stroke();
                        g.setLineDash([]);
                    }
                }
                var r = Math.max(2, Math.min(4.5, (ej.ancho - 60) / (n1 - n0 + 1) / 3));
                sucesiones.forEach(function (s, i) {
                    g.fillStyle = grafica.color(i);
                    for (var k = n0; k <= n1; k++) {
                        v.n = k;
                        var y = s.f(v);
                        if (!isFinite(y)) { continue; }
                        g.beginPath(); g.arc(ej.x(k), ej.y(y), r, 0, 2 * Math.PI); g.fill();
                    }
                });
            });
        }
        grafica.lectura(function (g, ej, px) {
            var k = Math.round(ej.dx(px));
            if (k < n0 || k > n1) { return ''; }
            v.n = k;
            var partes = ['n = ' + k];
            sucesiones.forEach(function (s, i) {
                var y = s.f(v);
                if (!isFinite(y)) { return; }
                g.strokeStyle = grafica.color(i); g.lineWidth = 2;
                g.beginPath(); g.arc(ej.x(k), ej.y(y), 7, 0, 2 * Math.PI); g.stroke();
                partes.push(s.nombre + '(' + k + ') = ' + L.formato(y, Math.max(1e-4, (lim.ymax - lim.ymin) / 10000)));
            });
            return partes.join('   ');
        });
        dibujar();
    });
})();
