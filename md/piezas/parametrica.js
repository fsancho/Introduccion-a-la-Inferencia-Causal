/* =====================================================================
   La pieza «parametrica» (md/piezas.js; PLAN.md §10.9): una CURVA PARAMÉTRICA, (x(t), y(t)), o en POLARES, r(t), que
   el lector recorre: un deslizador lleva el punto a lo largo de la curva (lo ya recorrido, marcado) y «Recorrer»
   la traza de principio a fin.

       :::pieza parametrica x="cos(3t)" y="sin(2t)" t=0..2pi
       :::pieza polar r="1 + a*cos(t)" t=0..2pi a=0..2@1
       :::pieza parametrica x="t - sin(t)" y="1 - cos(t)" t=0..4pi

   - x="…" e y="…", fórmulas de t; o r="…", la distancia al origen en el ángulo t (polares: x = r·cos t, y = r·sin t).
     «:::pieza polar» es la misma pieza (en inglés, «parametric»).
   - t=mín..máx: el tramo de t (si no, 0..2pi); su deslizador empieza al final (la curva entera).
   - caja=mín..máx: la parte del plano que se ve (la misma en los dos ejes); si no, la que ocupa la curva. Los dos
     ejes van siempre a la MISMA ESCALA: una circunferencia es redonda.
   - Cualquier otro rango, un deslizador de un parámetro; un número, una constante.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('parametrica', function (div, p, L) {
        var t = L.t;
        var polar = !!(p.r && p.r.comillas);
        if (!polar && !(p.x && p.x.comillas && p.y && p.y.comillas)) {
            throw new Error(t('La pieza «{pieza}» necesita x="…" e y="…" entre comillas (o r="…", en polares), como {ejemplo}',
                              {pieza: 'parametrica', ejemplo: 'x="cos(3t)" y="sin(2t)"'}));
        }
        var T = p.t && p.t.rango ? p.t.rango : {min: 0, max: 2 * Math.PI};
        var pasoT = (T.max - T.min) / 1000;          // (así, el final del deslizador es justo el de t)
        var caja = p.caja && p.caja.rango ? p.caja.rango : null;
        var parametros = Object.keys(p).filter(function (k) { return p[k].rango && k !== 't' && k !== 'caja'; });
        var constantes = Object.keys(p).filter(function (k) { return p[k].numero !== undefined; });
        var variables = ['t'].concat(parametros, constantes);
        var fx, fy, textos;
        if (polar) {
            var fr = L.formula(p.r.texto, variables);
            fx = function (v) { return fr(v) * Math.cos(v.t); };
            fy = function (v) { return fr(v) * Math.sin(v.t); };
            textos = '<i>r</i>(<i>t</i>) = ' + L.bonita(p.r.texto);
        } else {
            fx = L.formula(p.x.texto, variables);
            fy = L.formula(p.y.texto, variables);
            textos = '<i>x</i>(<i>t</i>) = ' + L.bonita(p.x.texto) + ', &nbsp;<i>y</i>(<i>t</i>) = ' + L.bonita(p.y.texto);
        }
        var v = {};
        constantes.forEach(function (k) { v[k] = p[k].numero; });

        var grafica = L.grafica(div, {proporcion: 0.62});
        var leyenda = L.leyenda(div, [[grafica.color(0), textos], [grafica.color(1), '']]);
        var lectura = leyenda.children[1].lastChild;
        // (el deslizador del recorrido, «t», y los de los parámetros)
        var controlesP = {t: {rango: {min: T.min, max: T.max, paso: pasoT, inicio: T.max}}};
        parametros.forEach(function (k) { controlesP[k] = p[k]; });
        var valores = L.controles(div, controlesP, ['t'].concat(parametros), function () { dibujar(true); });
        var lim = null, N = 1200;

        function puntos() {         // la curva entera: [[x, y] o null (un corte)]
            var res = [];
            for (var i = 0; i <= N; i++) {
                v.t = T.min + (T.max - T.min) * i / N;
                var x = fx(v), y = fy(v);
                res.push(isFinite(x) && isFinite(y) ? [x, y] : null);
            }
            return res;
        }
        // la parte del plano que se ve, a la misma escala en los dos ejes (la de la proporción del lienzo)
        function limites(pts) {
            var xmin, xmax, ymin, ymax;
            if (caja) { xmin = ymin = caja.min; xmax = ymax = caja.max; }
            else {
                var xs = [], ys = [];
                pts.forEach(function (q) { if (q) { xs.push(q[0]); ys.push(q[1]); } });
                if (!xs.length) { return {xmin: -1, xmax: 1, ymin: -1, ymax: 1}; }
                xs.sort(function (a, b) { return a - b; }); ys.sort(function (a, b) { return a - b; });
                var r = function (a, q) { return a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))]; };
                xmin = r(xs, 0.005); xmax = r(xs, 0.995); ymin = r(ys, 0.005); ymax = r(ys, 0.995);
                var m = Math.max(xmax - xmin, ymax - ymin, 1e-9) * 0.08;
                xmin -= m; xmax += m; ymin -= m; ymax += m;
            }
            var ancho = Math.max(200, grafica.lienzo.parentNode.clientWidth || 480);
            var W = ancho - 56, H = ancho * 0.62 - 36, ratio = W / H;
            var sx = xmax - xmin, sy = ymax - ymin;
            if (sx / sy < ratio) { var cx = (xmin + xmax) / 2; sx = sy * ratio; xmin = cx - sx / 2; xmax = cx + sx / 2; }
            else { var cy = (ymin + ymax) / 2; sy = sx / ratio; ymin = cy - sy / 2; ymax = cy + sy / 2; }
            return {xmin: xmin, xmax: xmax, ymin: ymin, ymax: ymax};
        }
        var cifras = function (y) { return L.formato(y, 0.001); };

        function dibujar(cambio) {
            Object.keys(valores).forEach(function (k) { if (k !== 't') { v[k] = valores[k]; } });
            var pts = puntos();
            // (al mover un parámetro, la vista crece si la curva no cabe; al recorrerla, no se mueve)
            var nuevo = limites(pts);
            if (!lim || caja) { lim = nuevo; }
            else if (cambio) {
                var dentro = nuevo.xmin >= lim.xmin && nuevo.xmax <= lim.xmax && nuevo.ymin >= lim.ymin && nuevo.ymax <= lim.ymax;
                if (!dentro) { lim = nuevo; }
            }
            var tc = valores.t, hasta = Math.round((tc - T.min) / (T.max - T.min) * N);
            v.t = tc;
            var px = fx(v), py = fy(v);
            lectura.innerHTML = isFinite(px) && isFinite(py)
                ? t('t = {t}: el punto ({x}, {y})', {t: cifras(tc), x: cifras(px), y: cifras(py)})
                : t('t = {t}: la curva no está definida', {t: cifras(tc)});
            grafica.dibujar(lim, function (g, ej) {
                function trazo(desde, a, color, grosor) {
                    g.strokeStyle = color; g.lineWidth = grosor; g.lineJoin = 'round';
                    g.beginPath();
                    var antes = null;
                    for (var i = desde; i <= a; i++) {
                        var q = pts[i];
                        if (!q) { antes = null; continue; }
                        var X = ej.x(q[0]), Y = ej.y(q[1]);
                        if (antes && Math.hypot(X - antes[0], Y - antes[1]) > ej.alto) { antes = null; }      // (un salto)
                        if (antes) { g.lineTo(X, Y); } else { g.moveTo(X, Y); }
                        antes = [X, Y];
                    }
                    g.stroke();
                }
                g.globalAlpha = 0.25;
                trazo(0, N, grafica.color(0), 1.5);                  // (la curva entera, tenue)
                g.globalAlpha = 1;
                trazo(0, hasta, grafica.color(0), 2.4);              // (lo recorrido)
                if (isFinite(px) && isFinite(py)) {
                    var c = grafica.color(1);
                    if (polar) {                                     // (el radio, del origen al punto)
                        g.strokeStyle = c; g.lineWidth = 1; g.setLineDash([4, 4]);
                        g.beginPath(); g.moveTo(ej.x(0), ej.y(0)); g.lineTo(ej.x(px), ej.y(py)); g.stroke();
                        g.setLineDash([]);
                    }
                    g.fillStyle = '#fff'; g.strokeStyle = c; g.lineWidth = 2;
                    g.beginPath(); g.arc(ej.x(px), ej.y(py), 5, 0, 2 * Math.PI); g.fill(); g.stroke();
                }
            });
        }

        // «Recorrer»: el punto va de principio a fin (unos 4 segundos)
        var entrada = null;
        Array.prototype.forEach.call(div.querySelectorAll('.pieza-control'), function (l) {
            if (l.querySelector('.pieza-nombre').textContent === 't') { entrada = l.querySelector('input'); }
        });
        if (entrada) {
            entrada.step = 'any';                   // (sin pasos: llega justo al final de t)
            var boton = document.createElement('button'), animando = null;
            boton.type = 'button';
            boton.className = 'pieza-boton';
            window.libroIcono.poner(boton, 'ejecutar', t('Recorrer'));
            entrada.closest('.pieza-control').after(boton);
            var parar = function () { animando = null; window.libroIcono.poner(boton, 'ejecutar', t('Recorrer')); };
            boton.addEventListener('click', function () {
                if (animando) { parar(); return; }
                var inicio = performance.now(), desde = Number(entrada.value) >= T.max - pasoT ? T.min : Number(entrada.value);
                var dur = 4000 * (T.max - desde) / (T.max - T.min), yo = {};
                animando = yo;
                window.libroIcono.poner(boton, 'pausa', t('Parar'));
                (function paso(ahora) {
                    if (animando !== yo) { return; }
                    var k = Math.min(1, (ahora - inicio) / Math.max(dur, 1));
                    entrada.value = desde + (T.max - desde) * k;
                    entrada.dispatchEvent(new Event('input'));
                    if (k < 1 && div.isConnected) { requestAnimationFrame(paso); } else { parar(); }
                })(inicio);
            });
            // (mover el deslizador a mano para la animación)
            entrada.addEventListener('pointerdown', parar);
        }
        dibujar(false);
    });
})();
