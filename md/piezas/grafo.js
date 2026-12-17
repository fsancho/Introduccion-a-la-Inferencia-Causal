/* =====================================================================
   La pieza «grafo» (md/piezas.js; PLAN.md §10.9): un EDITOR DE GRAFOS. El lector arrastra los nodos, añade y quita
   nodos y aristas, y ve al momento qué grafo tiene (cuántos nodos y aristas, si es conexo, si tiene ciclos, si es un
   árbol; el grado y los vecinos del nodo marcado). Y el autor lo usa para DIBUJAR el grafo de su capítulo: «Copiar la
   línea» da la línea de la pieza con el grafo tal como está, con sus posiciones.

       :::pieza grafo nodos="A B C D E" aristas="A-B B-C C-D D-A A-C D-E"
       :::pieza grafo nodos="S A B T" aristas="S>A:4 S>B:2 B>A:1 A>T:3 B>T:5"
       :::pieza grafo nodos="A@20,30 B@80,30 C@50,80" aristas="A-B B-C" editable=no

   - nodos="…": sus nombres, separados por espacios; con @x,y, su sitio (en % del ancho y del alto: 0,0 arriba a la
     izquierda); los que no lo llevan, en círculo.
   - aristas="…": A-B (sin dirección), A>B (de A a B); con :peso, su peso (A-B:3). Una arista con un nodo que no está
     en la lista, lo añade.
   - editable=no: solo se arrastran los nodos (para mostrar un grafo, no para cambiarlo).
   Con el ratón: arrastrar un nodo lo mueve; doble clic en un hueco, un nodo nuevo; pulsar un nodo y luego otro, los
   une (o los separa, si ya lo estaban); pulsar una arista la marca; Supr (o «Borrar») quita lo marcado; doble clic en
   una arista con peso, cambiarlo. En inglés: :::widget graph, con nodes, edges y editable=no.

   PASO A PASO: con algoritmo=…, la pieza cuenta un algoritmo sobre el grafo, con un reproductor (⏮ ◀ ▶ «▶ Animar»):
   en cada paso, lo que hace en una frase, su estructura (la cola, la pila, los pendientes) y los nodos y las aristas
   coloreados según su estado. Si el lector cambia el grafo, el algoritmo vuelve a empezar sobre el nuevo.

       :::pieza grafo nodos="S A B C T" aristas="S-A S-B A-C B-C C-T" algoritmo=anchura desde=S
       :::pieza grafo nodos="S A B T" aristas="S-A:4 S-B:2 B-A:1 A-T:3 B-T:7" algoritmo=dijkstra desde=S hasta=T

   - algoritmo=anchura (bfs), profundidad (dfs), dijkstra, prim o kruskal (estos dos, sin dirección; sin pesos, cada
     arista pesa 1). Los vecinos se miran por orden de nombre.
   - desde=S: el nodo de partida (si no, el primero); hasta=T (en anchura, profundidad y dijkstra): se para al llegar a
     T y marca el camino. En inglés, algorithm=bfs|dfs|dijkstra|prim|kruskal, from y to.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('grafo', function (div, p, L) {
        var t = L.t, I18N = window.CODICE_IDIOMA;
        var tn = I18N && I18N.tn ? I18N.tn : function (n, uno, varios) { return t(n === 1 ? uno : varios, {n: n}); };
        function dato(nombres) { for (var i = 0; i < nombres.length; i++) { if (p[nombres[i]]) { return p[nombres[i]]; } } return null; }
        var dNodos = dato(['nodos', 'nodes']), dAristas = dato(['aristas', 'edges']), dEditable = dato(['editable']);
        var editable = !(dEditable && /^(no|false|0)$/i.test(dEditable.texto));
        var dAlg = dato(['algoritmo', 'algorithm']), dDesde = dato(['desde', 'from', 'start']), dHasta = dato(['hasta', 'to', 'goal']);
        var ALGORITMOS = {anchura: 'anchura', bfs: 'anchura', breadth: 'anchura', profundidad: 'profundidad', dfs: 'profundidad',
                          depth: 'profundidad', dijkstra: 'dijkstra', prim: 'prim', kruskal: 'kruskal'};
        var algoritmo = null;
        if (dAlg) {
            algoritmo = ALGORITMOS[dAlg.texto.toLowerCase()];
            if (!algoritmo) { throw new Error(t('No conozco el algoritmo «{alg}». Los que hay: anchura, profundidad, dijkstra, prim, kruskal.', {alg: dAlg.texto})); }
        }

        // ── el grafo: nodos {nombre, x, y} (x e y, de 0 a 1) y aristas {a, b, peso} ──
        var nodos = [], aristas = [], dirigido = false, conPesos = false;
        function nodo(n) { for (var i = 0; i < nodos.length; i++) { if (nodos[i].nombre === n) { return nodos[i]; } } return null; }
        (dNodos ? dNodos.texto.trim().split(/\s+/).filter(Boolean) : []).forEach(function (s) {
            var m = /^([^@]+)(?:@(-?[\d.]+),(-?[\d.]+))?$/.exec(s);
            if (!m) { throw new Error(t('No entiendo el nodo «{nodo}»', {nodo: s})); }
            if (!nodo(m[1])) { nodos.push({nombre: m[1], x: m[2] !== undefined ? Number(m[2]) / 100 : null, y: m[3] !== undefined ? Number(m[3]) / 100 : null}); }
        });
        (dAristas ? dAristas.texto.trim().split(/\s+/).filter(Boolean) : []).forEach(function (s) {
            var m = /^([^\-<>:]+)([-<>])([^:]+)(?::(.+))?$/.exec(s);
            if (!m) { throw new Error(t('No entiendo la arista «{arista}»: A-B, A>B o A-B:3', {arista: s})); }
            var a = m[1], b = m[3];
            if (m[2] === '<') { var c = a; a = b; b = c; }
            if (m[2] !== '-') { dirigido = true; }
            var peso = m[4] !== undefined ? Number(m[4].replace(',', '.')) : null;
            if (m[4] !== undefined && !isFinite(peso)) { throw new Error(t('El peso de la arista «{arista}» no es un número', {arista: s})); }
            if (peso !== null) { conPesos = true; }
            [a, b].forEach(function (n) { if (!nodo(n)) { nodos.push({nombre: n, x: null, y: null}); } });
            aristas.push({a: a, b: b, peso: peso});
        });
        [dDesde, dHasta].forEach(function (d) {
            if (d && algoritmo && !nodo(d.texto)) { throw new Error(t('No hay ningún nodo «{nodo}»', {nodo: d.texto})); }
        });
        // (los que no tienen sitio, en círculo)
        var sinSitio = nodos.filter(function (n) { return n.x === null || n.y === null; });
        sinSitio.forEach(function (n, i) {
            var ang = -Math.PI / 2 + 2 * Math.PI * i / sinSitio.length;
            n.x = 0.5 + 0.36 * Math.cos(ang); n.y = 0.5 + 0.4 * Math.sin(ang);
        });

        // ── el lienzo, la información, los botones ──
        var caja = document.createElement('div'), lienzo = document.createElement('canvas');
        caja.className = 'pieza-grafica pieza-grafo';
        caja.append(lienzo);
        div.append(caja);
        lienzo.tabIndex = 0;
        lienzo.style.touchAction = 'none';
        lienzo.setAttribute('aria-label', t('Un grafo que se puede cambiar'));
        var info = document.createElement('div');
        info.className = 'pieza-leyenda pieza-grafo-info';
        div.append(info);
        var pie = document.createElement('div');
        pie.className = 'pieza-controles';
        var bBorrar = document.createElement('button'), bCopiar = document.createElement('button');
        bBorrar.type = bCopiar.type = 'button';
        bBorrar.className = bCopiar.className = 'pieza-boton';
        bBorrar.textContent = t('Borrar');
        bCopiar.textContent = t('Copiar la línea');
        var ayuda = document.createElement('span');
        ayuda.className = 'pieza-grafo-ayuda';
        ayuda.textContent = editable
            ? t('Arrastra los nodos. Doble clic en un hueco: un nodo nuevo. Pulsa un nodo y luego otro: los une o los separa.')
            : t('Arrastra los nodos.');
        if (editable) { pie.append(bBorrar); }
        pie.append(bCopiar, ayuda);
        div.append(pie);
        var linea = document.createElement('code');
        linea.className = 'pieza-grafo-linea';
        linea.hidden = true;
        div.append(linea);
        var reproductor = null, pasosAlg = null, k = 0;
        if (algoritmo) {
            reproductor = L.pasos(div, function (j) { k = j; dibujar(); }, {ms: 900});
            pie.before(reproductor && div.lastChild);       // (el reproductor, antes de los botones del editor)
        }

        var R = 15, marcado = null;          // (marcado: {nodo} o {arista})
        var M = 24;                          // (el margen, para que los nodos del borde se vean enteros)
        function medida() {
            var ancho = Math.max(240, Math.round(caja.clientWidth || 480));
            return {ancho: ancho, alto: Math.round(ancho * 0.56)};
        }
        var aPx = function (n, m) { return {x: M + n.x * (m.ancho - 2 * M), y: M + n.y * (m.alto - 2 * M)}; };
        var AMBAR = '#f4c542';
        var COLOR = function (i) { var c = ['--acento', '#c0392b', '#2e7d32', '#8e44ad', '#d35400'][i];
            return c.charAt(0) === '-' ? (getComputedStyle(div).getPropertyValue('--acento').trim() || '#1d3a5f') : c; };

        function dibujar() {
            var m = medida(), dpr = Math.max(2, window.devicePixelRatio || 1), F = foto();
            if (lienzo.width !== m.ancho * dpr || lienzo.height !== m.alto * dpr) {
                lienzo.width = m.ancho * dpr; lienzo.height = m.alto * dpr;
                lienzo.style.aspectRatio = m.ancho + ' / ' + m.alto;
            }
            var g = lienzo.getContext('2d');
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, m.ancho, m.alto);
            g.strokeStyle = '#c9ccd2'; g.lineWidth = 1;
            g.strokeRect(0.5, 0.5, m.ancho - 1, m.alto - 1);
            // las aristas (con su flecha, si el grafo es dirigido, y su peso)
            aristas.forEach(function (e) {
                var a = aPx(nodo(e.a), m), b = aPx(nodo(e.b), m), sel = marcado && marcado.arista === e;
                var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
                // (si hay arista de ida y de vuelta, cada una se curva hacia su lado)
                var vuelta = dirigido && aristas.some(function (f) { return f.a === e.b && f.b === e.a; });
                var cx = (a.x + b.x) / 2 - (vuelta ? uy * 18 : 0), cy = (a.y + b.y) / 2 + (vuelta ? ux * 18 : 0);
                g.strokeStyle = sel ? COLOR(1) : '#555'; g.lineWidth = sel ? 3 : 1.8;
                g.setLineDash([]);
                if (F) {
                    if (F.arista === e) { g.strokeStyle = COLOR(1); g.lineWidth = 4; }
                    else if (F.arbol.indexOf(e) >= 0) { g.strokeStyle = COLOR(2); g.lineWidth = 4; }
                    else if (F.rech.indexOf(e) >= 0) { g.strokeStyle = '#bbb'; g.lineWidth = 1.5; g.setLineDash([5, 4]); }
                    else if (!sel) { g.strokeStyle = '#999'; g.lineWidth = 1.5; }
                }
                g.beginPath();
                if (e.a === e.b) { g.arc(a.x, a.y - R - 9, 10, 0, 2 * Math.PI); }          // (un lazo)
                else { g.moveTo(a.x, a.y); g.quadraticCurveTo(cx, cy, b.x, b.y); }
                g.stroke();
                g.setLineDash([]);
                if (dirigido && e.a !== e.b) {               // (la flecha, al borde del nodo de llegada)
                    var tx = b.x - cx, ty = b.y - cy, tn = Math.hypot(tx, ty) || 1;
                    tx /= tn; ty /= tn;
                    var px = b.x - tx * R, py = b.y - ty * R;
                    g.fillStyle = g.strokeStyle;
                    g.beginPath(); g.moveTo(px, py);
                    g.lineTo(px - tx * 11 - ty * 5, py - ty * 11 + tx * 5);
                    g.lineTo(px - tx * 11 + ty * 5, py - ty * 11 - tx * 5);
                    g.closePath(); g.fill();
                }
                if (e.peso !== null) {
                    var mx = e.a === e.b ? a.x : (a.x + 2 * cx + b.x) / 4, my = e.a === e.b ? a.y - R - 24 : (a.y + 2 * cy + b.y) / 4;
                    var s = L.formato(e.peso, Number.isInteger(e.peso) ? 1 : 0.01);
                    g.font = '12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
                    var w = g.measureText(s).width + 8;
                    g.fillStyle = '#fff'; g.fillRect(mx - w / 2, my - 8, w, 16);
                    g.fillStyle = sel || (F && F.arista === e) ? COLOR(1) : '#333'; g.fillText(s, mx, my);
                }
            });
            // los nodos
            nodos.forEach(function (n) {
                var q = aPx(n, m), sel = marcado && marcado.nodo === n;
                g.beginPath(); g.arc(q.x, q.y, R, 0, 2 * Math.PI);
                var fondo = sel ? COLOR(1) : COLOR(0), borde = '#fff', letra = '#fff';
                if (F) {                         // (paso a paso: el color dice su estado; el marcado, con un anillo)
                    var st = F.actual === n.nombre ? 'actual' : F.estado[n.nombre];
                    fondo = st === 'actual' ? COLOR(1) : st === 'visto' ? COLOR(0) : st === 'frontera' ? AMBAR : '#fff';
                    letra = st === 'visto' || st === 'actual' ? '#fff' : st === 'frontera' ? '#3b2f00' : COLOR(0);
                    borde = sel ? COLOR(1) : st ? '#fff' : COLOR(0);
                }
                g.fillStyle = fondo; g.fill();
                g.strokeStyle = borde; g.lineWidth = F && (sel || !F.estado[n.nombre]) ? 2.5 : 2; g.stroke();
                g.fillStyle = letra;
                g.font = (n.nombre.length > 2 ? '11px' : '14px') + ' Georgia, serif';
                g.textAlign = 'center'; g.textBaseline = 'middle';
                g.fillText(n.nombre, q.x, q.y + 1);
                var et = F && F.etiq[n.nombre];
                if (et !== undefined && et !== null) {           // (su número: el orden de visita, la distancia…)
                    g.font = 'bold 12px system-ui, sans-serif';
                    var w = g.measureText(et).width + 8, ex = q.x + R + 2, ey = q.y - R - 2;
                    g.fillStyle = '#fff'; g.strokeStyle = '#c9ccd2'; g.lineWidth = 1;
                    g.beginPath(); g.rect(ex - 2, ey - 8, w, 16); g.fill(); g.stroke();
                    g.fillStyle = '#333'; g.textAlign = 'left'; g.fillText(et, ex + 2, ey + 1);
                }
            });
            informar();
        }

        // ── lo que es el grafo, dicho en una línea ──
        function informar() {
            bBorrar.disabled = !marcado;
            var F = foto();
            if (F) {
                var claves = LEYENDA[algoritmo].map(function (x) {
                    return '<span class="pieza-grafo-clave"><span class="pieza-grafo-muestra" style="background:' + x[0] +
                           (x[0] === '#fff' ? ';border-color:' + COLOR(0) : '') + '"></span>' + x[1] + '</span>';
                }).join(' ');
                info.innerHTML = '<span class="pieza-grafo-paso">' + F.texto + '</span>' +
                                 (F.estructura ? '<br><span class="pieza-grafo-estructura">' + F.estructura + '</span>' : '') +
                                 '<br>' + claves;
                return;
            }
            var n = nodos.length, me = aristas.length, padre = {};
            nodos.forEach(function (x) { padre[x.nombre] = x.nombre; });
            var raiz = function (x) { while (padre[x] !== x) { x = padre[x] = padre[padre[x]]; } return x; };
            aristas.forEach(function (e) { padre[raiz(e.a)] = raiz(e.b); });
            var comp = nodos.filter(function (x) { return raiz(x.nombre) === x.nombre; }).length;
            var partes = [tn(n, '{n} nodo', '{n} nodos', {n: n}), tn(me, '{n} arista', '{n} aristas', {n: me})];
            if (n) {
                partes.push(comp === 1 ? t('conexo') : t('{n} componentes conexas', {n: comp}));
                var ciclos = dirigido ? hayCicloDirigido() : (me > n - comp || aristas.some(function (e) { return e.a === e.b; }));
                if (!dirigido && comp === 1 && !ciclos) { partes.push(t('es un árbol')); }
                else { partes.push(ciclos ? (dirigido ? t('con ciclos dirigidos') : t('con ciclos')) : (dirigido ? t('sin ciclos dirigidos') : t('sin ciclos'))); }
            }
            var html = partes.join(' · ');
            if (marcado && marcado.nodo) {
                var x = marcado.nodo.nombre;
                var vecinos = [], sale = 0, entra = 0;
                aristas.forEach(function (e) {
                    if (e.a === x) { sale++; if (vecinos.indexOf(e.b) < 0) { vecinos.push(e.b); } }
                    if (e.b === x) { entra++; if (!dirigido && vecinos.indexOf(e.a) < 0) { vecinos.push(e.a); } }
                });
                html += '<br>' + (dirigido
                    ? t('{nodo}: sale {s}, entra {e}; sucesores: {lista}', {nodo: '<b>' + esc(x) + '</b>', s: sale, e: entra, lista: vecinos.map(esc).join(', ') || '—'})
                    : t('{nodo}: grado {g}; vecinos: {lista}', {nodo: '<b>' + esc(x) + '</b>', g: sale + entra, lista: vecinos.map(esc).join(', ') || '—'}));
            }
            info.innerHTML = html;
            bBorrar.disabled = !marcado;
        }
        function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
        function hayCicloDirigido() {
            var color = {}, hay = false;
            function visitar(x) {
                color[x] = 1;
                aristas.forEach(function (e) {
                    if (hay || e.a !== x) { return; }
                    if (color[e.b] === 1) { hay = true; } else if (!color[e.b]) { visitar(e.b); }
                });
                color[x] = 2;
            }
            nodos.forEach(function (x) { if (!color[x.nombre] && !hay) { visitar(x.nombre); } });
            return hay;
        }

        // ── el ratón (y el dedo) ──
        function posicion(e) {
            var r = lienzo.getBoundingClientRect(), k = lienzo.clientWidth / (r.width || 1);
            return {x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k};
        }
        function nodoEn(q) {
            var m = medida(), mejor = null, min = R + 4;
            nodos.forEach(function (n) { var c = aPx(n, m), d = Math.hypot(c.x - q.x, c.y - q.y); if (d < min) { min = d; mejor = n; } });
            return mejor;
        }
        function aristaEn(q) {
            var m = medida(), mejor = null, min = 7;
            aristas.forEach(function (e) {
                var a = aPx(nodo(e.a), m), b = aPx(nodo(e.b), m), dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
                var k = l ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l)) : 0;
                var d = Math.hypot(a.x + k * dx - q.x, a.y + k * dy - q.y);
                if (d < min) { min = d; mejor = e; }
            });
            return mejor;
        }
        var arrastre = null;
        lienzo.addEventListener('pointerdown', function (e) {
            var q = posicion(e), n = nodoEn(q);
            if (n) {
                arrastre = {nodo: n, desde: q, movido: false};
                try { lienzo.setPointerCapture(e.pointerId); } catch (err) { /* (sin captura, también vale) */ }
                return;
            }
            var a = aristaEn(q);
            marcado = a ? {arista: a} : null;
            dibujar();
        });
        lienzo.addEventListener('pointermove', function (e) {
            var q = posicion(e);
            if (!arrastre) { lienzo.style.cursor = nodoEn(q) ? 'grab' : aristaEn(q) ? 'pointer' : 'default'; return; }
            if (!arrastre.movido && Math.hypot(q.x - arrastre.desde.x, q.y - arrastre.desde.y) < 4) { return; }
            arrastre.movido = true;
            var m = medida();
            arrastre.nodo.x = Math.min(1, Math.max(0, (q.x - M) / (m.ancho - 2 * M)));
            arrastre.nodo.y = Math.min(1, Math.max(0, (q.y - M) / (m.alto - 2 * M)));
            dibujar();
        });
        lienzo.addEventListener('pointerup', function () {
            if (!arrastre) { return; }
            var n = arrastre.nodo, movido = arrastre.movido;
            arrastre = null;
            if (movido) { return; }
            // un clic en un nodo: lo marca; con otro marcado, los une o los separa
            if (editable && marcado && marcado.nodo && marcado.nodo !== n) {
                var a = marcado.nodo.nombre, b = n.nombre;
                var i = aristas.findIndex(function (e) { return (e.a === a && e.b === b) || (!dirigido && e.a === b && e.b === a); });
                if (i >= 0) { aristas.splice(i, 1); } else { aristas.push({a: a, b: b, peso: conPesos ? 1 : null}); }
                marcado = null;
                recalcular();
            } else {
                marcado = marcado && marcado.nodo === n ? null : {nodo: n};
            }
            dibujar();
        });
        lienzo.addEventListener('pointercancel', function () { arrastre = null; });
        lienzo.addEventListener('dblclick', function (e) {
            if (!editable) { return; }
            var q = posicion(e);
            if (nodoEn(q)) { return; }
            var a = aristaEn(q);
            if (a) {
                if (a.peso === null) { return; }
                var nuevo = window.prompt(t('El peso de la arista {a}–{b}:', {a: a.a, b: a.b}), String(a.peso));
                if (nuevo !== null && isFinite(Number(nuevo.replace(',', '.'))) && nuevo.trim()) { a.peso = Number(nuevo.replace(',', '.')); recalcular(); dibujar(); }
                return;
            }
            var m = medida(), nombre = nuevoNombre();
            var n = {nombre: nombre, x: Math.min(1, Math.max(0, (q.x - M) / (m.ancho - 2 * M))), y: Math.min(1, Math.max(0, (q.y - M) / (m.alto - 2 * M)))};
            nodos.push(n);
            marcado = {nodo: n};
            recalcular();
            dibujar();
        });
        function nuevoNombre() {
            for (var i = 0; i < 26; i++) { var c = String.fromCharCode(65 + i); if (!nodo(c)) { return c; } }
            for (var k = 1; ; k++) { if (!nodo('N' + k)) { return 'N' + k; } }
        }
        function borrar() {
            if (!editable || !marcado) { return; }
            if (marcado.arista) { aristas.splice(aristas.indexOf(marcado.arista), 1); }
            else {
                var x = marcado.nodo.nombre;
                nodos.splice(nodos.indexOf(marcado.nodo), 1);
                aristas = aristas.filter(function (e) { return e.a !== x && e.b !== x; });
            }
            marcado = null;
            recalcular();
            dibujar();
        }
        lienzo.addEventListener('keydown', function (e) {
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); borrar(); }
            if (e.key === 'Escape') { marcado = null; dibujar(); }
        });
        bBorrar.addEventListener('click', borrar);

        // «Copiar la línea»: la pieza con el grafo de ahora (para pegarla en un capítulo)
        bCopiar.addEventListener('click', function () {
            var r = function (v) { return Math.round(v * 1000) / 10; };
            var s = ':::pieza grafo nodos="' + nodos.map(function (n) { return n.nombre + '@' + r(n.x) + ',' + r(n.y); }).join(' ') + '"' +
                    ' aristas="' + aristas.map(function (e) {
                        return e.a + (dirigido ? '>' : '-') + e.b + (e.peso !== null ? ':' + e.peso : '');
                    }).join(' ') + '"' + (editable ? '' : ' editable=no') +
                    (algoritmo ? ' algoritmo=' + algoritmo + (origen() ? ' desde=' + origen() : '') + (destino() ? ' hasta=' + destino() : '') : '');
            linea.textContent = s;
            linea.hidden = false;
            var hecho = function () { bCopiar.textContent = t('✓ Copiada'); setTimeout(function () { bCopiar.textContent = t('Copiar la línea'); }, 1800); };
            var aMano = function () {           // (sin portapapeles: la línea, seleccionada, para Ctrl+C)
                var sel = window.getSelection(), rg = document.createRange();
                rg.selectNodeContents(linea); sel.removeAllRanges(); sel.addRange(rg);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(s).then(hecho, aMano); } else { aMano(); }
        });

        // ── PASO A PASO: cada algoritmo deja una lista de FOTOS de su estado; el reproductor elige cuál se ve ──
        var LEYENDA = {
            anchura: [[AMBAR, t('en la cola')], [COLOR(1), t('el que se visita')], [COLOR(0), t('visitado')], [COLOR(2), t('por dónde se llegó')]],
            profundidad: [[AMBAR, t('en la pila')], [COLOR(1), t('el que se visita')], [COLOR(0), t('terminado')], [COLOR(2), t('por dónde se llegó')]],
            dijkstra: [[AMBAR, t('pendiente')], [COLOR(1), t('el que se fija')], [COLOR(0), t('distancia definitiva')], [COLOR(2), t('el mejor camino')]],
            prim: [['#fff', t('fuera del árbol')], [COLOR(0), t('en el árbol')], [COLOR(2), t('aristas del árbol')]],
            kruskal: [['#fff', t('sin unir')], [COLOR(0), t('unido')], [COLOR(2), t('aristas del árbol')]]
        };
        function foto() {
            if (!algoritmo) { return null; }
            if (!pasosAlg) { pasosAlg = calcularPasos(); reproductor.total(pasosAlg.length); }
            return pasosAlg[Math.min(k, pasosAlg.length - 1)];
        }
        function recalcular() { if (algoritmo) { pasosAlg = null; k = 0; foto(); } }
        function origen() {
            if (dDesde && nodo(dDesde.texto)) { return dDesde.texto; }
            return nodos.length ? nodos[0].nombre : null;
        }
        function destino() { return dHasta && nodo(dHasta.texto) ? dHasta.texto : null; }
        function nombre(x) { return '<b>' + esc(x) + '</b>'; }
        function nArista(e) { return esc(e.a) + (dirigido ? '→' : '–') + esc(e.b); }
        function peso(e) { return e.peso === null ? 1 : e.peso; }
        function num(v) { return v === Infinity ? '∞' : L.formato(v, Number.isInteger(v) ? 1 : 0.01).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, ''); }
        function vecinosDe(x) {               // [{n, e}], por orden de nombre
            var v = [];
            aristas.forEach(function (e) {
                if (e.a === x) { v.push({n: e.b, e: e}); }
                else if (!dirigido && e.b === x) { v.push({n: e.a, e: e}); }
            });
            return v.sort(function (p, q) { return String(p.n).localeCompare(String(q.n), undefined, {numeric: true}); });
        }
        function calcularPasos() {
            var P = [], estado = {}, arbol = [], rech = [], etiq = {}, actual = null, arista = null, estructura = '';
            var lista = function (xs) { return xs.length ? xs.map(esc).join(', ') : '—'; };
            function apuntar(texto) {
                P.push({estado: Object.assign({}, estado), arbol: arbol.slice(), rech: rech.slice(), etiq: Object.assign({}, etiq),
                        actual: actual, arista: arista, texto: texto, estructura: estructura});
            }
            var s = origen(), meta = destino(), padre = {};
            if (!s) { apuntar(t('El grafo no tiene nodos.')); return P; }
            function camino(x) {               // (las aristas de s a x, siguiendo los padres)
                var c = [], nombres = [x];
                while (padre[x]) { c.unshift(padre[x].e); x = padre[x].de; nombres.unshift(x); }
                return {aristas: c, nombres: nombres};
            }
            function noAlcanzados() {
                var fuera = nodos.filter(function (x) { return !estado[x.nombre]; }).map(function (x) { return x.nombre; });
                return fuera.length ? ' ' + t('No se llega a: {lista}.', {lista: lista(fuera)}) : '';
            }
            function llegada(x, coste) {
                var c = camino(x);
                arbol = c.aristas; actual = null; arista = null;
                apuntar(t('Hemos llegado a {nodo}. El camino: {camino}', {nodo: nombre(x), camino: c.nombres.map(esc).join(' → ')}) +
                        (coste !== undefined ? ' ' + t('(coste {d}).', {d: num(coste)}) : ' ' + t('({n} aristas).', {n: c.aristas.length})));
            }

            if (algoritmo === 'anchura') {
                var cola = [s], orden = 0;
                estado[s] = 'frontera';
                var verCola = function () { estructura = t('Cola: {lista}', {lista: lista(cola)}); };
                verCola();
                apuntar(t('Empezamos en {nodo}: lo ponemos en la cola.', {nodo: nombre(s)}));
                while (cola.length) {
                    var x = cola.shift();
                    actual = x; arista = null; etiq[x] = String(++orden); verCola();
                    apuntar(t('Sacamos {nodo} de la cola (el primero que entró) y lo visitamos.', {nodo: nombre(x)}));
                    if (x === meta) { estado[x] = 'visto'; llegada(x); return P; }
                    vecinosDe(x).forEach(function (v) {
                        arista = v.e;
                        if (!estado[v.n]) {
                            estado[v.n] = 'frontera'; cola.push(v.n); padre[v.n] = {de: x, e: v.e}; arbol.push(v.e); verCola();
                            apuntar(t('{nodo} es nuevo: a la cola (llegamos desde {desde}).', {nodo: nombre(v.n), desde: esc(x)}));
                        } else {
                            apuntar(t('{nodo} ya lo conocemos: nada que hacer.', {nodo: nombre(v.n)}));
                        }
                    });
                    estado[x] = 'visto';
                }
                actual = null; arista = null; verCola();
                apuntar((meta ? t('La cola se ha vaciado sin llegar a {nodo}.', {nodo: nombre(meta)}) : t('La cola se ha vaciado: hecho.')) + noAlcanzados());
            }

            else if (algoritmo === 'profundidad') {
                var pila = [], ord = 0, FIN = {};
                var verPila = function () { estructura = t('Pila: {lista}', {lista: lista(pila)}); };
                var visitar = function (x) {
                    pila.push(x); estado[x] = 'frontera'; actual = x; arista = null; etiq[x] = String(++ord); verPila();
                    apuntar(x === s ? t('Empezamos en {nodo}.', {nodo: nombre(x)}) : t('Visitamos {nodo}.', {nodo: nombre(x)}));
                    if (x === meta) { throw FIN; }
                    vecinosDe(x).forEach(function (v) {
                        actual = x; arista = v.e;
                        if (!estado[v.n]) {
                            padre[v.n] = {de: x, e: v.e}; arbol.push(v.e);
                            apuntar(t('{nodo} sin visitar: bajamos a él.', {nodo: nombre(v.n)}));
                            visitar(v.n);
                            actual = x;
                        } else {
                            apuntar(t('{nodo} ya visitado: seguimos.', {nodo: nombre(v.n)}));
                        }
                    });
                    pila.pop(); estado[x] = 'visto'; arista = null; verPila();
                    actual = pila.length ? pila[pila.length - 1] : null;
                    apuntar(t('{nodo}, terminado: no le quedan vecinos por ver.', {nodo: nombre(x)}) +
                            (pila.length ? ' ' + t('Volvemos a {nodo}.', {nodo: nombre(pila[pila.length - 1])}) : ''));
                };
                try { visitar(s); }
                catch (e) { if (e !== FIN) { throw e; } estado[meta] = 'visto'; llegada(meta); return P; }
                actual = null;
                apuntar((meta ? t('La pila se ha vaciado sin llegar a {nodo}.', {nodo: nombre(meta)}) : t('La pila se ha vaciado: hecho.')) + noAlcanzados());
            }

            else if (algoritmo === 'dijkstra') {
                var neg = aristas.filter(function (e) { return peso(e) < 0; })[0];
                if (neg) { apuntar(t('Dijkstra no vale con pesos negativos (la arista {arista} pesa {p}).', {arista: nArista(neg), p: num(peso(neg))})); return P; }
                var dist = {};
                nodos.forEach(function (x) { dist[x.nombre] = Infinity; etiq[x.nombre] = '∞'; });
                dist[s] = 0; etiq[s] = '0'; estado[s] = 'frontera';
                var pendientes = function () {
                    return nodos.filter(function (x) { return estado[x.nombre] === 'frontera'; })
                                .sort(function (p, q) { return dist[p.nombre] - dist[q.nombre]; }).map(function (x) { return x.nombre; });
                };
                var verPend = function () {
                    estructura = t('Pendientes: {lista}', {lista: pendientes().map(function (x) { return esc(x) + ' (' + num(dist[x]) + ')'; }).join(', ') || '—'});
                };
                verPend();
                apuntar(t('Empezamos en {nodo}, a distancia 0; los demás, a ∞ por ahora.', {nodo: nombre(s)}));
                for (;;) {
                    var pend = pendientes();
                    if (!pend.length) { break; }
                    var x = pend[0];
                    estado[x] = 'visto'; actual = x; arista = null; verPend();
                    apuntar(t('{nodo} es el pendiente más cercano ({d}): su distancia ya es definitiva.', {nodo: nombre(x), d: num(dist[x])}));
                    if (x === meta) { llegada(x, dist[x]); return P; }
                    vecinosDe(x).forEach(function (v) {
                        if (estado[v.n] === 'visto') { return; }
                        arista = v.e;
                        var nd = dist[x] + peso(v.e), antes = dist[v.n];
                        if (nd < antes) {
                            dist[v.n] = nd; etiq[v.n] = num(nd); estado[v.n] = 'frontera';
                            if (padre[v.n]) { arbol.splice(arbol.indexOf(padre[v.n].e), 1); }
                            padre[v.n] = {de: x, e: v.e}; arbol.push(v.e); verPend();
                            apuntar(t('Por {arista}: {d} + {p} = {nd}, mejor que {antes}: la anotamos.', {arista: nArista(v.e), d: num(dist[x]), p: num(peso(v.e)), nd: num(nd), antes: num(antes)}));
                        } else {
                            apuntar(t('Por {arista}: {d} + {p} = {nd}, no mejora {antes}.', {arista: nArista(v.e), d: num(dist[x]), p: num(peso(v.e)), nd: num(nd), antes: num(antes)}));
                        }
                    });
                }
                actual = null; arista = null; verPend();
                apuntar((meta ? t('No quedan pendientes y no hemos llegado a {nodo}.', {nodo: nombre(meta)}) : t('No quedan pendientes: cada número es la distancia más corta desde {nodo}.', {nodo: nombre(s)})) + noAlcanzados());
            }

            else {                                  // prim y kruskal: un árbol de peso mínimo
                if (dirigido) { apuntar(t('Este algoritmo es para grafos sin dirección (aristas A-B).')); return P; }
                var total = 0;
                if (algoritmo === 'prim') {
                    estado[s] = 'visto';
                    var salientes = function () {
                        return aristas.filter(function (e) { return (estado[e.a] === 'visto') !== (estado[e.b] === 'visto'); })
                                      .sort(function (p, q) { return peso(p) - peso(q); });
                    };
                    var verCand = function () {
                        estructura = t('Candidatas: {lista}', {lista: salientes().map(function (e) { return nArista(e) + ' (' + num(peso(e)) + ')'; }).join(', ') || '—'});
                    };
                    verCand();
                    apuntar(t('Empezamos el árbol en {nodo}.', {nodo: nombre(s)}));
                    for (;;) {
                        var c = salientes();
                        if (!c.length) { break; }
                        var e = c[0], nuevo = estado[e.a] === 'visto' ? e.b : e.a;
                        verCand();
                        arista = e; arbol.push(e); estado[nuevo] = 'visto'; total += peso(e);
                        apuntar(t('{arista} ({p}) es la más ligera de las que salen del árbol: entra, y con ella {nodo}. Peso total: {total}.', {arista: nArista(e), p: num(peso(e)), nodo: nombre(nuevo), total: num(total)}));
                    }
                } else {
                    var orden2 = aristas.slice().sort(function (p, q) { return peso(p) - peso(q); }), raiz = {};
                    nodos.forEach(function (x) { raiz[x.nombre] = x.nombre; });
                    var buscar = function (x) { while (raiz[x] !== x) { x = raiz[x] = raiz[raiz[x]]; } return x; };
                    var porMirar = orden2.slice();
                    var verLista = function () { estructura = t('Por mirar: {lista}', {lista: porMirar.map(function (e) { return nArista(e) + ' (' + num(peso(e)) + ')'; }).join(', ') || '—'}); };
                    verLista();
                    apuntar(t('Ordenamos las aristas por su peso, de menor a mayor.'));
                    for (var i = 0; i < orden2.length && arbol.length < nodos.length - 1; i++) {
                        var e2 = orden2[i];
                        porMirar.shift(); verLista(); arista = e2;
                        if (buscar(e2.a) === buscar(e2.b)) {
                            rech.push(e2);
                            apuntar(t('{arista} ({p}) une dos nodos que ya están unidos: haría un ciclo, la descartamos.', {arista: nArista(e2), p: num(peso(e2))}));
                        } else {
                            raiz[buscar(e2.a)] = buscar(e2.b); arbol.push(e2); estado[e2.a] = estado[e2.b] = 'visto'; total += peso(e2);
                            apuntar(t('{arista} ({p}) une dos partes distintas: la añadimos. Peso total: {total}.', {arista: nArista(e2), p: num(peso(e2)), total: num(total)}));
                        }
                    }
                }
                arista = null;
                if (algoritmo === 'prim') { verCand(); }
                apuntar(arbol.length === nodos.length - 1
                    ? t('Hecho: un árbol de peso mínimo, con peso total {total}.', {total: num(total)})
                    : t('El grafo no es conexo: no hay un árbol que llegue a todos los nodos.'));
            }
            return P;
        }

        if (window.ResizeObserver) {
            var ancho = 0;
            new ResizeObserver(function () { if (caja.clientWidth && caja.clientWidth !== ancho) { ancho = caja.clientWidth; dibujar(); } }).observe(caja);
        }
        dibujar();
    });
})();
