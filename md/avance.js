/* =====================================================================
   avance.js — TU AVANCE (PLAN.md §10.6). Lo cargan md/tema.js (las páginas del códice) y Mapa/index.html.

   En la página de un capítulo, apunta las SECCIONES LEÍDAS: una sección cuenta como leída cuando el lector ha llegado a
   su final y la ha tenido en pantalla un rato razonable para su longitud (una cuarta parte de lo que se tarda en leerla
   a 250 palabras por minuto, entre 4 y 90 segundos). Las marca con ✓ en el índice de la página y, al final del
   capítulo, dice cuántas lleva («Marcar todo como leído» / «Desmarcar»). En la portada, una barrita en cada capítulo
   visitado. En «📓 Mi cuaderno», el resumen y su descarga en Markdown.

   En el MAPA (Mapa/mapa.js), window.libroAvance.dominio() dice de cada concepto si se DOMINA (2: una pregunta suya
   acertada, en «¿Lo has entendido?» o en el repaso, su tarjeta del repaso recordada al menos dos veces seguidas, o
   un ejercicio resuelto en su sección: md/ejercicios.js),
   se ha LEÍDO (1: la sección que lo explica) o no (0).

   Lo guarda el almacén del lector (md/almacen.js), módulo 'avance':
     {capitulos: {carpeta: {titulo, total, secciones: {ancla: {t: título, f: 'ISO', i: su posición, no?: true}}}}}
   (la intro del capítulo, antes de la primera sección, con el ancla ''; «no»: desmarcada). Al juntar dos copias, de
   cada sección, lo más reciente.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen;
    if (!A) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var RAIZ = new URL('../', document.currentScript.src).href;
    var MODULO = 'avance';
    var PALABRAS_POR_MINUTO = 250, FRACCION = 0.25, MINIMO = 4, MAXIMO = 90;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.appendChild(s);
        });
    }
    function rutaRelativa() {
        var aqui = location.href.split(/[?#]/)[0];
        return aqui.indexOf(RAIZ) === 0 ? decodeURIComponent(aqui.slice(RAIZ.length)) : null;
    }
    function carpetaActual() {
        var m = /^Temas\/([^/]+)\/(index\.html?)?$/.exec(rutaRelativa() || '');
        return m ? m[1] : null;
    }

    // ── Lo guardado ─────────────────────────────────────────────────────────────
    function estado() {
        var o = A.leer(MODULO, {}) || {};
        o.capitulos = o.capitulos || {};
        return o;
    }
    function capitulo(o, carpeta) {
        var c = o.capitulos[carpeta] = o.capitulos[carpeta] || {};
        c.secciones = c.secciones || {};
        return c;
    }
    function leidas(carpeta, o) {
        var c = (o || estado()).capitulos[carpeta], r = {};
        Object.keys((c && c.secciones) || {}).forEach(function (a) { if (!c.secciones[a].no) { r[a] = c.secciones[a]; } });
        return r;
    }
    A.fusion(MODULO, function (a, b) {
        a = a || {}; b = b || {};
        var r = {capitulos: JSON.parse(JSON.stringify(a.capitulos || {}))};
        Object.keys(b.capitulos || {}).forEach(function (k) {
            var x = r.capitulos[k] = r.capitulos[k] || {secciones: {}}, y = b.capitulos[k] || {};
            x.secciones = x.secciones || {};
            if (!x.titulo) { x.titulo = y.titulo; }
            x.total = Math.max(x.total || 0, y.total || 0) || undefined;
            Object.keys(y.secciones || {}).forEach(function (s) {
                var p = x.secciones[s], q = y.secciones[s];
                if (!p || (q.f || '') > (p.f || '')) { x.secciones[s] = q; }
            });
        });
        return r;
    });
    A.describir(MODULO, function (o) {
        var n = 0, caps = 0;
        Object.keys((o && o.capitulos) || {}).forEach(function (c) {
            var k = Object.keys(leidas(c, o)).length;
            n += k; if (k) { caps++; }
        });
        if (!n) { return ''; }
        return {texto: tn(n, '{n} sección leída', '{n} secciones leídas') + ' (' + tn(caps, '{n} capítulo', '{n} capítulos') + ')',
                boton: t('⬇ Mi avance (Markdown)'), alPulsar: descargar};
    });

    function marcar(carpeta, ancla, titulo, si, i) {
        var o = estado(), c = capitulo(o, carpeta);
        c.secciones[ancla] = {t: titulo || '', f: new Date().toISOString(), i: i};
        if (!si) { c.secciones[ancla].no = true; }
        A.guardar(MODULO, o);
        if (CARPETA === carpeta && secciones.length) { pintarCapitulo(); }
    }

    // ── El avance en Markdown (para guardarlo o llevarlo a un chat) ─────────────
    function markdown() {
        var o = estado(), L = window.LIBRO || {}, M = window.LIBRO_MANIFIESTO;
        var h = ['# ' + t('Mi avance en «{titulo}»', {titulo: L.titulo || ''}), '', '_' + new Date().toLocaleDateString() + '_', ''];
        var acertadas = 0, ae = A.leer('autoevaluacion', {}) || {};
        Object.keys(ae).forEach(function (c) { Object.keys(ae[c] || {}).forEach(function (q) { if (ae[c][q] === true) { acertadas++; } }); });
        var tarjetas = Object.keys(((A.leer('repaso', {}) || {}).tarjetas) || {}).length;
        var resueltos = 0, ej = A.leer('ejercicios', {}) || {};
        Object.keys(ej).forEach(function (c) { Object.keys(ej[c] || {}).forEach(function (id) { if (ej[c][id].ok) { resueltos++; } }); });
        if (acertadas) { h.push('- ' + tn(acertadas, '{n} pregunta acertada en «¿Lo has entendido?»', '{n} preguntas acertadas en «¿Lo has entendido?»')); }
        if (tarjetas) { h.push('- ' + tn(tarjetas, '{n} tarjeta en el repaso', '{n} tarjetas en el repaso')); }
        if (resueltos) { h.push('- ' + tn(resueltos, '{n} ejercicio resuelto', '{n} ejercicios resueltos')); }
        if (acertadas || tarjetas || resueltos) { h.push(''); }
        var orden = M && M.unidades ? M.unidades.map(function (u) { return String(u.pagina || '').split('/')[1]; }) : [];
        var carpetas = Object.keys(o.capitulos).sort(function (a, b) {
            var i = orden.indexOf(a), j = orden.indexOf(b);
            return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j);
        });
        carpetas.forEach(function (c) {
            var ls = leidas(c, o), n = Object.keys(ls).length, cap = o.capitulos[c];
            if (!n) { return; }
            var web = (L.web || '').replace(/\/?$/, '/');
            var url = (L.web ? web : RAIZ) + 'Temas/' + c + '/index.html';
            h.push('## [' + (cap.titulo || c) + '](' + url + ')' + (cap.total ? ' — ' + n + '/' + cap.total : ''), '');
            Object.keys(ls).sort(function (a, b) { return (ls[a].i || 0) - (ls[b].i || 0); }).forEach(function (a) {
                h.push('- ✓ ' + (a ? '[' + (ls[a].t || a) + '](' + url + '#' + a + ')' : (ls[a].t || t('Introducción'))) +
                       ' (' + new Date(ls[a].f).toLocaleDateString() + ')');
            });
            h.push('');
        });
        return h.join('\n');
    }
    function descargar() {
        var b = new Blob([markdown()], {type: 'text/markdown'});
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = t('mi-avance') + '-' + ((window.LIBRO || {}).clave || 'codice') + '.md';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }

    // ── Lo que se domina (para el mapa) ─────────────────────────────────────────
    /** Promesa de {id: 0|1|2} para los conceptos de M (window.MAPA_DATOS): 2, lo domina; 1, lo ha leído; 0, no. */
    function dominio(M) {
        M = M || window.MAPA_DATOS || {unidades: [], conceptos: []};
        var o = estado(), ae = A.leer('autoevaluacion', {}) || {}, rep = ((A.leer('repaso', {}) || {}).tarjetas) || {};
        var carpetaDe = {};
        (M.unidades || []).forEach(function (u) { carpetaDe[u.id] = String(u.pagina || '').split('/')[0]; });
        // las preguntas acertadas (en el texto o en el repaso), por capítulo
        var acertadas = {};
        Object.keys(ae).forEach(function (c) {
            Object.keys(ae[c] || {}).forEach(function (q) { if (ae[c][q] === true) { (acertadas[c] = acertadas[c] || {})[q] = true; } });
        });
        Object.keys(rep).forEach(function (k) {
            var m = /^p:([^/]+)\/(.+)$/.exec(k);
            if (m && rep[k].caja >= 1) { (acertadas[m[1]] = acertadas[m[1]] || {})[m[2]] = true; }
        });
        var LA = window.LibroAutoevaluacion;
        var cargas = Object.keys(acertadas).map(function (c) {
            return LA && LA.preguntas ? LA.preguntas(c).then(function (p) { return [c, p]; }, function () { return [c, null]; }) : Promise.resolve([c, null]);
        });
        return Promise.all(cargas).then(function (ps) {
            var practicado = {};
            ps.forEach(function (x) {
                Object.keys(x[1] || {}).forEach(function (a) {
                    x[1][a].forEach(function (q) {
                        if (acertadas[x[0]][q.id]) { (q.conceptos || []).forEach(function (id) { practicado[id] = true; }); }
                    });
                });
            });
            // (los ejercicios resueltos, md/ejercicios.js: {carpeta: {"ancla#n": {ok}}}; uno resuelto en la sección de un
            //  concepto, o en una de sus subsecciones, lo da por dominado)
            var ej = A.leer('ejercicios', {}) || {}, resueltos = {};
            Object.keys(ej).forEach(function (c) {
                Object.keys(ej[c] || {}).forEach(function (id) {
                    if (ej[c][id] && ej[c][id].ok) { (resueltos[c] = resueltos[c] || []).push(id.replace(/#\d+$/, '')); }
                });
            });
            function ejercicioResuelto(carpeta, ancla) {
                return (resueltos[carpeta] || []).some(function (a) { return a === ancla || (ancla && a.indexOf(ancla + '/') === 0); });
            }
            var r = {};
            (M.conceptos || []).forEach(function (c) {
                var d = c.definido_en || {}, carpeta = carpetaDe[d.unidad || c.unidad];
                var tarjeta = rep['c:' + c.id];
                if (practicado[c.id] || (tarjeta && tarjeta.caja >= 2) || (carpeta && ejercicioResuelto(carpeta, d.ancla || ''))) { r[c.id] = 2; return; }
                var ls = carpeta ? leidas(carpeta, o) : {};
                r[c.id] = (d.ancla || '') in ls ? 1 : 0;
            });
            return r;
        });
    }

    window.libroAvance = {leidas: leidas, marcar: marcar, dominio: dominio, markdown: markdown, descargar: descargar,
                          alCambiar: function (f) { A.alCambiar(function (m) { if (m === MODULO || m === '*') { f(); } }); }};

    // ── En la página de un capítulo: apuntar lo leído ───────────────────────────
    var secciones = [], CARPETA = null;
    function anclaDe(h) {
        var a = h.querySelector('a.target[name], a[name]');
        if (a) { return a.getAttribute('name'); }
        var p = h.previousElementSibling;
        return p && p.matches('a.target[name]') ? p.getAttribute('name') : null;
    }
    function textoTitulo(h) {
        var c = h.cloneNode(true);
        c.querySelectorAll('a.target, .etiqueta-avanzada, sup, .nota-llamada').forEach(function (x) { x.remove(); });
        return c.textContent.replace(/\s+/g, ' ').trim();
    }
    function prepararCapitulo() {
        var art = document.getElementById('article');
        if (!art) { return; }
        var hs = Array.prototype.filter.call(art.querySelectorAll('h1, h2, h3'), function (h) {
            return !h.closest('.admonition, .autoeval, dialog, .incrustado');
        });
        var h1 = hs.filter(function (h) { return h.tagName === 'H1'; })[0];
        var lista = [];
        if (h1) { lista.push({ancla: '', h: h1, titulo: textoTitulo(h1)}); }
        hs.forEach(function (h) {
            if (h.tagName === 'H1') { return; }
            var a = anclaDe(h);
            if (a !== null) { lista.push({ancla: a, h: h, titulo: textoTitulo(h)}); }
        });
        lista.forEach(function (s, i) {
            s.i = i;
            var r = document.createRange();
            r.setStartAfter(s.h);
            var sig = lista[i + 1];
            if (sig) { r.setEndBefore(sig.h); } else { r.setEndAfter(art.lastChild); }
            var palabras = (r.toString().match(/\S+/g) || []).length;
            s.necesario = Math.min(MAXIMO, Math.max(MINIMO, Math.round(palabras / PALABRAS_POR_MINUTO * 60 * FRACCION)));
            s.tiempo = 0;
            s.siguiente = sig ? sig.h : null;
        });
        secciones = lista;
        var o = estado(), c = capitulo(o, CARPETA);
        var titulo = h1 ? textoTitulo(h1) : CARPETA;
        if (c.total !== lista.length || c.titulo !== titulo) { c.total = lista.length; c.titulo = titulo; A.guardar(MODULO, o); }
        pintarCapitulo();
        setInterval(vigilar, 1000);
    }
    function finDe(s) {
        if (s.siguiente) { return s.siguiente.getBoundingClientRect().top; }
        var pie = document.querySelector('.avance-pie');
        return pie ? pie.getBoundingClientRect().top : document.getElementById('article').getBoundingClientRect().bottom;
    }
    function vigilar() {
        if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]') || !document.getElementById('article')) { return; }
        var alto = window.innerHeight, ls = leidas(CARPETA), cambio = false;
        secciones.forEach(function (s) {
            if (s.ancla in ls || !s.h.isConnected || (s.siguiente && !s.siguiente.isConnected)) { return; }
            var arriba = s.h.getBoundingClientRect().top, abajo = finDe(s);
            if (abajo > 0 && arriba < alto) { s.tiempo++; }                   // (en pantalla)
            if (abajo <= alto && s.tiempo >= s.necesario) {                  // (ha llegado al final, con su tiempo)
                marcar(CARPETA, s.ancla, s.titulo, true, s.i);
                cambio = true;
            }
        });
        if (cambio) { pintarCapitulo(); }
    }
    function pintarCapitulo() {
        if (!CARPETA) { return; }
        ponerEstilo();
        var ls = leidas(CARPETA), n = 0;
        secciones.forEach(function (s) { if (s.ancla in ls) { n++; } });
        // ✓ en el índice de la página (una sección con subsecciones, cuando también están leídas todas ellas: la suya sola
        //  es lo que va de su título al de la primera subsección, a veces una entradilla)
        Array.prototype.forEach.call(document.querySelectorAll('.longTOC a[href^="#"], .shortTOC a[href^="#"]'), function (a) {
            var ancla = a.getAttribute('href').slice(1);
            a.classList.toggle('avance-leida', ancla in ls && secciones.every(function (s) {
                return s.ancla.indexOf(ancla + '/') !== 0 || s.ancla in ls;
            }));
        });
        // el pie del capítulo
        var pie = document.querySelector('.avance-pie');
        if (!pie) {
            pie = document.createElement('div');
            pie.className = 'avance-pie';
            pie.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-a]');
                if (!b) { return; }
                var si = b.getAttribute('data-a') === 'todo';
                var o = estado(), c = capitulo(o, CARPETA), ahora = new Date().toISOString();
                secciones.forEach(function (s) { c.secciones[s.ancla] = si ? {t: s.titulo, f: ahora, i: s.i} : {t: s.titulo, f: ahora, i: s.i, no: true}; });
                A.guardar(MODULO, o);
                pintarCapitulo();
            });
            var abajo = document.querySelectorAll('#article .cap-nav');
            var ultima = abajo.length > 1 ? abajo[abajo.length - 1] : null;
            if (ultima) { ultima.parentNode.insertBefore(pie, ultima); } else { document.getElementById('article').appendChild(pie); }
        }
        var total = secciones.length;
        pie.innerHTML = '<span class="avance-barra" aria-hidden="true"><span style="width:' + (total ? Math.round(100 * n / total) : 0) + '%"></span></span> ' +
            '<span class="avance-texto">' + esc(n === total && total ? t('✓ Has leído todo este capítulo.')
                : tn(total, 'Has leído {leidas} de {n} sección de este capítulo.', 'Has leído {leidas} de {n} secciones de este capítulo.', {leidas: n})) + '</span> ' +
            (n < total ? '<button type="button" data-a="todo">' + esc(t('Marcar todo como leído')) + '</button>' : '') +
            (n ? '<button type="button" data-a="nada">' + esc(t('Desmarcar')) + '</button>' : '');
        pie.title = t('Una sección cuenta como leída cuando llegas a su final tras un rato en ella. Se guarda en tu cuaderno.');
    }

    // ── En la portada: una barrita en cada capítulo visitado ───────────────────
    function pintarPortada() {
        var o = estado();
        Array.prototype.forEach.call(document.querySelectorAll('a.tarjeta[href*="Temas/"]'), function (a) {
            var m = /Temas\/([^/]+)\//.exec(a.getAttribute('href'));
            var c = m && o.capitulos[decodeURIComponent(m[1])];
            var vieja = a.querySelector('.avance-barra');
            if (vieja) { vieja.remove(); }
            if (!c || !c.total) { return; }
            var n = Object.keys(leidas(decodeURIComponent(m[1]), o)).length;
            if (!n) { return; }
            ponerEstilo();
            var b = document.createElement('span');
            b.className = 'avance-barra avance-tarjeta';
            b.title = tn(c.total, '{leidas} de {n} sección leída', '{leidas} de {n} secciones leídas', {leidas: n});
            b.innerHTML = '<span style="width:' + Math.round(100 * Math.min(n, c.total) / c.total) + '%"></span>';
            a.appendChild(b);
        });
    }

    var estiloPuesto = false;
    function ponerEstilo() {
        if (estiloPuesto || document.querySelector('link[href$="md/avance.css"]')) { return; }
        estiloPuesto = true;
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = RAIZ + 'md/avance.css'; document.head.appendChild(l);
    }

    if (window.PAGINA_DEL_SISTEMA || !window.markdeepOptions && !window.libroTrasDibujar && !document.querySelector('script[markdeep]')) {
        return;                         // (el mapa: solo la API)
    }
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
    })(function () {
        A.listo.then(function () {
            CARPETA = carpetaActual();
            var ruta = rutaRelativa();
            if (CARPETA) {
                // (tras las fórmulas: cambian la altura de las secciones)
                var M = window.MathJax;
                (M && M.startup && M.startup.promise ? M.startup.promise : Promise.resolve()).then(prepararCapitulo, prepararCapitulo);
                A.alCambiar(function (m) { if (m === MODULO || m === '*') { pintarCapitulo(); } });
            } else if (ruta === '' || ruta === 'index.html') {
                setTimeout(pintarPortada, 0);
                A.alCambiar(function (m) { if (m === MODULO || m === '*') { pintarPortada(); } });
            }
        });
    });
})();
