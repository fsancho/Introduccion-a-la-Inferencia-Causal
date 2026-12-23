/* =====================================================================
   La pieza «ordenar» (md/piezas.js; PLAN.md §10.9): un algoritmo de ORDENACIÓN, PASO A PASO. Los datos son barras; en
   cada paso se ven las que se comparan y las que se mueven, lo que ya está en su sitio y, en una frase, lo que hace el
   algoritmo, con la cuenta de comparaciones y de intercambios. Se avanza con el reproductor (⏮ ◀ ▶ «Animar»).

       :::pieza ordenar datos="5 2 8 1 9 3 7" algoritmo=burbuja
       :::pieza ordenar n=12 algoritmo=rapida

   - datos="…": los números, separados por espacios; o n=…: los números del 1 al n, desordenados (con «Otros
     datos», otros). Si no hay ni uno ni otro, n=10. Hasta 60 números.
   - algoritmo=burbuja, insercion, seleccion, mezcla o rapida (en inglés, algorithm=bubble, insertion, selection,
     merge, quick). La rápida toma como pivote el último de cada tramo; la mezcla, de arriba abajo.
   En inglés: :::widget sort.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('ordenar', function (div, p, L) {
        var t = L.t;
        function dato(nombres) { for (var i = 0; i < nombres.length; i++) { if (p[nombres[i]]) { return p[nombres[i]]; } } return null; }
        var dDatos = dato(['datos', 'data']), dN = dato(['n']), dAlg = dato(['algoritmo', 'algorithm']);
        var ALGORITMOS = {burbuja: 'burbuja', bubble: 'burbuja', insercion: 'insercion', 'inserción': 'insercion', insertion: 'insercion',
                          seleccion: 'seleccion', 'selección': 'seleccion', selection: 'seleccion', mezcla: 'mezcla', merge: 'mezcla',
                          mergesort: 'mezcla', rapida: 'rapida', 'rápida': 'rapida', quick: 'rapida', quicksort: 'rapida'};
        var algoritmo = ALGORITMOS[(dAlg ? dAlg.texto : 'burbuja').toLowerCase()];
        if (!algoritmo) { throw new Error(t('No conozco el algoritmo «{alg}». Los que hay: burbuja, insercion, seleccion, mezcla, rapida.', {alg: dAlg.texto})); }
        var MAX = 60, datos;
        if (dDatos) {
            datos = dDatos.texto.trim().split(/[\s;]+/).filter(Boolean).map(function (s) {
                var v = Number(s.replace(/,$/, '').replace(',', '.'));
                if (!isFinite(v)) { throw new Error(t('«{dato}» no es un número', {dato: s})); }
                return v;
            });
            if (datos.length < 2) { throw new Error(t('Para ordenar hacen falta al menos dos números')); }
            if (datos.length > MAX) { throw new Error(t('Son demasiados números: como mucho, {n}', {n: MAX})); }
        }
        var n = dDatos ? datos.length : Math.max(2, Math.min(MAX, Math.round(dN && dN.numero ? dN.numero : 10)));
        function barajar() {
            var a = [];
            for (var i = 1; i <= n; i++) { a.push(i); }
            for (var j = n - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), c = a[j]; a[j] = a[r]; a[r] = c; }
            return a;
        }
        if (!dDatos) { datos = barajar(); }

        var caja = document.createElement('div'), lienzo = document.createElement('canvas');
        caja.className = 'pieza-grafica pieza-ordenar';
        caja.append(lienzo);
        div.append(caja);
        lienzo.setAttribute('role', 'img');
        var info = document.createElement('div');
        info.className = 'pieza-leyenda pieza-grafo-info';
        div.append(info);
        var pasosAlg = [], k = 0;
        var reproductor = L.pasos(div, function (j) { k = j; dibujar(); }, {ms: 500});
        if (!dDatos) {
            var otros = document.createElement('button');
            otros.type = 'button'; otros.className = 'pieza-boton';
            window.libroIcono.poner(otros, 'mezclar', t('Otros datos'));
            otros.addEventListener('click', function () { datos = barajar(); calcular(); });
            div.lastChild.append(otros);
        }

        var AMBAR = '#f4c542';
        function COLOR(i) {
            var c = ['--acento', '#c0392b', '#2e7d32', '#8e44ad'][i];
            return c.charAt(0) === '-' ? (getComputedStyle(div).getPropertyValue('--acento').trim() || '#1d3a5f') : c;
        }
        function num(v) { return L.formato(v, Number.isInteger(v) ? 1 : 0.01).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, ''); }

        // ── los pasos: cada uno, una foto de los datos con sus marcas ──
        function calcularPasos(a) {
            var P = [], hechos = {}, comps = 0, movs = 0, rango = null, corte = null;
            a = a.slice();
            var escribe = algoritmo === 'mezcla';
            function apuntar(texto, marcas, extra) {
                P.push({a: a.slice(), marcas: marcas || {}, hechos: Object.assign({}, hechos), rango: rango, corte: corte, texto: texto,
                        cuenta: (escribe ? t('Comparaciones: {c} · escrituras: {m}', {c: comps, m: movs})
                                         : t('Comparaciones: {c} · intercambios: {m}', {c: comps, m: movs})) + (extra ? ' · ' + extra : '')});
            }
            function cambiar(i, j) { var c = a[i]; a[i] = a[j]; a[j] = c; movs++; }
            var b = function (v) { return '<b>' + num(v) + '</b>'; };
            var N = a.length, i, j;
            apuntar(t('Los datos, sin ordenar.'));

            if (algoritmo === 'burbuja') {
                for (i = 0; i < N - 1; i++) {
                    var cambio = false;
                    for (j = 0; j < N - 1 - i; j++) {
                        comps++;
                        var m = {};
                        if (a[j] > a[j + 1]) {
                            cambiar(j, j + 1); cambio = true; m[j] = m[j + 1] = 'mueve';
                            apuntar(t('{x} > {y}: los cambiamos.', {x: b(a[j + 1]), y: b(a[j])}), m);
                        } else {
                            m[j] = m[j + 1] = 'compara';
                            apuntar(t('{x} ≤ {y}: se quedan como están.', {x: b(a[j]), y: b(a[j + 1])}), m);
                        }
                    }
                    hechos[N - 1 - i] = true;
                    if (!cambio) {
                        for (j = 0; j < N; j++) { hechos[j] = true; }
                        apuntar(t('Una pasada entera sin cambios: ya está ordenada.'));
                        break;
                    }
                    apuntar(t('Fin de la pasada: {x}, el mayor de los que quedaban, ya está en su sitio.', {x: b(a[N - 1 - i])}));
                }
            }

            else if (algoritmo === 'insercion') {
                for (i = 1; i < N; i++) {
                    rango = [0, i];
                    var m0 = {}; m0[i] = 'mueve';
                    apuntar(t('Tomamos {x} y lo metemos en su sitio entre los de su izquierda, que ya están ordenados.', {x: b(a[i])}), m0);
                    for (j = i; j > 0; j--) {
                        comps++;
                        var m2 = {};
                        if (a[j - 1] > a[j]) {
                            cambiar(j - 1, j); m2[j - 1] = 'mueve'; m2[j] = 'compara';
                            apuntar(t('{y} > {x}: {x} pasa a su izquierda.', {x: b(a[j - 1]), y: b(a[j])}), m2);
                        } else {
                            m2[j] = 'mueve'; m2[j - 1] = 'compara';
                            apuntar(t('{y} ≤ {x}: {x} ya está en su sitio.', {x: b(a[j]), y: b(a[j - 1])}), m2);
                            break;
                        }
                    }
                }
                rango = null;
            }

            else if (algoritmo === 'seleccion') {
                for (i = 0; i < N - 1; i++) {
                    var menor = i, m3 = {};
                    m3[i] = 'pivote';
                    apuntar(t('Buscamos el menor desde la posición {i}; por ahora, {x}.', {i: i + 1, x: b(a[i])}), m3);
                    for (j = i + 1; j < N; j++) {
                        comps++;
                        var m4 = {};
                        if (a[j] < a[menor]) {
                            menor = j; m4[menor] = 'pivote';
                            apuntar(t('{y}: un nuevo menor.', {y: b(a[j])}), m4);
                        } else {
                            m4[menor] = 'pivote'; m4[j] = 'compara';
                            apuntar(t('{y} ≥ {x}: el menor sigue siendo {x}.', {x: b(a[menor]), y: b(a[j])}), m4);
                        }
                    }
                    var m5 = {};
                    if (menor !== i) { cambiar(i, menor); m5[i] = m5[menor] = 'mueve'; }
                    hechos[i] = true;
                    apuntar(t('El menor, {x}, va a la posición {i}: ya está en su sitio.', {x: b(a[i]), i: i + 1}), m5);
                }
                hechos[N - 1] = true;
            }

            else if (algoritmo === 'mezcla') {
                var mezclar = function (lo, hi) {
                    if (hi <= lo) { return; }
                    var mid = Math.floor((lo + hi) / 2);
                    mezclar(lo, mid); mezclar(mid + 1, hi);
                    rango = [lo, hi];
                    var izq = a.slice(lo, mid + 1), der = a.slice(mid + 1, hi + 1), pos = lo;
                    var resto = function () {             // (lo que falta, en su sitio provisional: primero la izquierda)
                        izq.concat(der).forEach(function (v, q) { a[pos + q] = v; });
                    };
                    var faltan = function () { return t('Izquierda: {i} · derecha: {d}', {i: izq.map(num).join(', ') || '—', d: der.map(num).join(', ') || '—'}); };
                    var m6 = {};
                    m6[lo] = m6[mid + 1] = 'compara';
                    var tramo = function (x, y) { return x === y ? String(x) : x + '–' + y; };
                    apuntar(t('Mezclamos dos mitades ya ordenadas: las posiciones {i} y {d}.', {i: tramo(lo + 1, mid + 1), d: tramo(mid + 2, hi + 1)}), m6, faltan());
                    while (izq.length && der.length) {
                        comps++;
                        var mm = {}, v, de;
                        if (izq[0] <= der[0]) { v = izq.shift(); de = der[0]; } else { v = der.shift(); de = izq[0]; }
                        a[pos] = v; movs++; mm[pos] = 'mueve'; pos++;
                        resto();
                        apuntar(t('{x} va antes que {y}: lo escribimos.', {x: b(v), y: b(de)}), mm, faltan());
                    }
                    if (izq.length || der.length) {
                        var mq = {}, quedan = izq.concat(der);
                        quedan.forEach(function (w) { a[pos] = w; movs++; mq[pos] = 'mueve'; pos++; });
                        izq = []; der = [];
                        apuntar(t('Lo que queda de una mitad ya está ordenado: va detrás.'), mq, faltan());
                    }
                    if (lo === 0 && hi === N - 1) { for (var q = 0; q < N; q++) { hechos[q] = true; } }
                };
                mezclar(0, N - 1);
                rango = null;
            }

            else if (algoritmo === 'rapida') {
                var rapida = function (lo, hi) {
                    if (lo > hi) { return; }
                    if (lo === hi) { hechos[lo] = true; return; }
                    rango = [lo, hi];
                    var piv = a[hi], frontera = lo, m7 = {};
                    corte = lo;                          // (la raya entre los menores y los demás)
                    m7[hi] = 'pivote';
                    apuntar(t('Pivote: {p}, el último del tramo. Los menores que él irán a su izquierda.', {p: b(piv)}), m7);
                    for (var jj = lo; jj < hi; jj++) {
                        comps++;
                        var m8 = {};
                        m8[hi] = 'pivote';
                        if (a[jj] < piv) {
                            if (frontera !== jj) { cambiar(frontera, jj); m8[frontera] = m8[jj] = 'mueve'; } else { m8[jj] = 'compara'; }
                            apuntar(t('{x} < {p}: a la parte de los menores.', {x: b(a[frontera]), p: b(piv)}), m8);
                            frontera++; corte = frontera;
                        } else {
                            m8[jj] = 'compara';
                            apuntar(t('{x} ≥ {p}: se queda en la parte de los mayores.', {x: b(a[jj]), p: b(piv)}), m8);
                        }
                    }
                    var m9 = {};
                    corte = null;
                    if (frontera !== hi) { cambiar(frontera, hi); m9[frontera] = m9[hi] = 'mueve'; }
                    hechos[frontera] = true;
                    apuntar(t('El pivote {p} va entre las dos partes: ya está en su sitio.', {p: b(piv)}), m9);
                    rapida(lo, frontera - 1); rapida(frontera + 1, hi);
                };
                rapida(0, N - 1);
                rango = null;
            }

            for (i = 0; i < N; i++) { hechos[i] = true; }
            apuntar(t('Ordenada.'));
            return P;
        }

        function calcular() { pasosAlg = calcularPasos(datos); reproductor.total(pasosAlg.length); }

        var LEYENDA = [[AMBAR, t('se comparan')], [COLOR(1), t('se mueve')]]
            .concat(algoritmo === 'rapida' ? [[COLOR(3), t('el pivote')]] : algoritmo === 'seleccion' ? [[COLOR(3), t('el menor hasta ahora')]] : [])
            .concat([[COLOR(2), t('en su sitio')]]);

        function dibujar() {
            var F = pasosAlg[Math.min(k, pasosAlg.length - 1)];
            if (!F) { return; }
            var ancho = Math.max(240, Math.round(caja.clientWidth || 480)), alto = Math.round(ancho * 0.4);
            var dpr = Math.max(2, window.devicePixelRatio || 1);
            if (lienzo.width !== ancho * dpr || lienzo.height !== alto * dpr) {
                lienzo.width = ancho * dpr; lienzo.height = alto * dpr;
                lienzo.style.aspectRatio = ancho + ' / ' + alto;
            }
            var g = lienzo.getContext('2d');
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, ancho, alto);
            var a = F.a, N = a.length, M = 10, abajo = 20;
            var min = Math.min(0, Math.min.apply(null, a)), max = Math.max(0, Math.max.apply(null, a));
            if (max === min) { max = min + 1; }
            var paso = (ancho - 2 * M) / N, w = Math.max(2, paso * 0.8);
            var y = function (v) { return M + (alto - M - abajo) * (max - v) / (max - min); };
            g.strokeStyle = '#c9ccd2'; g.lineWidth = 1;
            g.beginPath(); g.moveTo(M, y(0) + 0.5); g.lineTo(ancho - M, y(0) + 0.5); g.stroke();
            for (var i = 0; i < N; i++) {
                var x = M + i * paso + (paso - w) / 2, marca = F.marcas[i];
                var color = marca === 'mueve' ? COLOR(1) : marca === 'compara' ? AMBAR : marca === 'pivote' ? COLOR(3)
                          : F.hechos[i] ? COLOR(2) : COLOR(0);
                g.globalAlpha = marca || F.hechos[i] ? 1 : (F.rango && (i < F.rango[0] || i > F.rango[1]) ? 0.2 : 0.45);
                g.fillStyle = color;
                var y0 = y(0), y1 = y(a[i]);
                g.fillRect(x, Math.min(y0, y1), w, Math.max(1, Math.abs(y1 - y0)));
                g.globalAlpha = 1;
                if (paso >= 16) {
                    g.fillStyle = '#333'; g.font = (paso >= 26 ? '12px' : '10px') + ' system-ui, sans-serif';
                    g.textAlign = 'center'; g.textBaseline = 'middle';
                    g.fillText(num(a[i]), x + w / 2, alto - abajo / 2);
                }
            }
            if (F.corte !== null && F.corte !== undefined) {
                var xc = M + F.corte * paso;
                g.strokeStyle = '#777'; g.lineWidth = 1.5; g.setLineDash([4, 4]);
                g.beginPath(); g.moveTo(xc, M - 6); g.lineTo(xc, alto - abajo); g.stroke();
                g.setLineDash([]);
            }
            if (F.rango) {                       // (el tramo en el que se trabaja, subrayado)
                g.strokeStyle = '#777'; g.lineWidth = 2;
                var x0 = M + F.rango[0] * paso + 2, x1 = M + (F.rango[1] + 1) * paso - 2;
                g.beginPath(); g.moveTo(x0, alto - 2); g.lineTo(x1, alto - 2); g.stroke();
            }
            lienzo.setAttribute('aria-label', a.map(num).join(', '));
            info.innerHTML = '<span class="pieza-grafo-paso">' + F.texto + '</span><br><span class="pieza-grafo-estructura">' + F.cuenta + '</span><br>' +
                LEYENDA.map(function (x) {
                    return '<span class="pieza-grafo-clave"><span class="pieza-grafo-muestra pieza-ordenar-muestra" style="background:' + x[0] + '"></span>' + x[1] + '</span>';
                }).join(' ');
        }

        calcular();
        if (window.ResizeObserver) {
            var anchoVisto = 0;
            new ResizeObserver(function () { if (caja.clientWidth && caja.clientWidth !== anchoVisto) { anchoVisto = caja.clientWidth; dibujar(); } }).observe(caja);
        }
    });
})();
