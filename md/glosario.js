/* =====================================================================
   glosario.js — EL GLOSARIO EMERGENTE (PLAN.md §10.4). Lo carga md/tema.js en las páginas del códice.

   Los términos del mapa de conceptos (el nombre de cada concepto y sus alias) se marcan en el texto con un subrayado
   discreto; al pasar el ratón (o al tocarlos), un globo con su definición, dónde se explica y el concepto en el mapa.
   Solo la PRIMERA aparición de cada concepto en cada sección, y nunca en la sección que lo explica (allí se está
   leyendo su definición). Donde un término no se usa con el sentido del concepto, el autor lo envuelve en
   <span class="sin-glosario">…</span> (en «Escribir», con el botón derecho: «No es del glosario»): no se marca, ni
   tampoco después en esa sección.

   Los datos los escribe herramientas/mapa/actualizar_mapa.jl a partir de Mapa/conceptos.json, en dos ficheros:
     Mapa/glosario_terminos.js   los términos y dónde se define cada concepto (pequeño: se carga en cada página)
     Mapa/glosario.js            el nombre y la descripción de cada concepto (solo al abrir el primer globo)
   La búsqueda va PALABRA A PALABRA (un índice por la primera palabra de cada término; el término más largo gana), no
   con una expresión regular de cientos de alternativas: rápida también en capítulos largos. Admite el plural sencillo
   de la última palabra (-s, -es); las siglas (un término en mayúsculas) solo casan en mayúsculas. Un término de una
   sola palabra («estado») es también una palabra corriente: solo se marca en los capítulos que el mapa relaciona con
   su concepto (los da el generador).

   El códice lo quita con [web] glosario = "no" (libro.toml); el lector, con «Ocultar el glosario» en el globo (y lo
   recupera en «Mis notas»: md/notas.js), y lo recuerda el almacén del lector (módulo 'glosario').
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen, L = window.LIBRO || {};
    if (window.PAGINA_DEL_SISTEMA || L.glosario === 'no') { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var RAIZ = new URL('../', document.currentScript.src).href;
    var FUERA = 'a, code, pre, kbd, h1, h2, h3, h4, h5, h6, script, style, textarea, input, button, select, nav, dialog, ' +
                'mjx-container, .glosario, .admonition-title, .autoeval, .ej, .ej-barra, .ej-salida, .asis-flotantes, ' +
                '.lector-barra, .indice-panel, .cap-nav, .capitulo-num, .subrayado-menu, .glosario-globo, .referencias, #site_header';
    var PALABRA = /[\p{L}\p{N}]+/gu;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function oculto() { return !!(A && (A.leer('glosario', {}) || {}).oculto); }
    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.appendChild(s);
        });
    }
    function paginaActual() {
        var aqui = location.href.split('#')[0].split('?')[0];
        if (aqui.indexOf(RAIZ) !== 0) { return ''; }
        var p = decodeURIComponent(aqui.slice(RAIZ.length));
        return (/\/$/.test(p) || p === '') ? p + 'index.html' : p;
    }

    // ── El índice de los términos ────────────────────────────────────────────────
    // por su primera palabra (en minúsculas): [{palabras, separadores, sigla, c}] del más largo al más corto
    var indice = null, lugares = [], aqui = '';
    function separar(s) {
        var palabras = [], seps = [], ultimo = -1, m;
        PALABRA.lastIndex = 0;
        while ((m = PALABRA.exec(s))) {
            if (ultimo >= 0) { seps.push(s.slice(ultimo, m.index).replace(/\s+/g, ' ')); }
            palabras.push(m[0]); ultimo = m.index + m[0].length;
        }
        return {palabras: palabras, seps: seps};
    }
    function preparar(datos) {
        indice = new Map();
        lugares = datos.lugares || [];
        aqui = paginaActual();
        var paginas = datos.paginas || [];
        (datos.terminos || []).forEach(function (par) {
            var s = separar(par[0]);
            if (!s.palabras.length) { return; }
            // (un término de una palabra, solo en los capítulos que el mapa relaciona con su concepto)
            if (par[2] && !par[2].some(function (k) { return paginas[k] === aqui; })) { return; }
            var sigla = s.palabras.length === 1 && par[0] === par[0].toUpperCase() && par[0].length <= 6;
            var e = {palabras: s.palabras.map(function (p) { return sigla ? p : p.toLowerCase(); }), seps: s.seps, sigla: sigla, c: par[1]};
            var k = e.palabras[0];
            if (!indice.has(k)) { indice.set(k, []); }
            indice.get(k).push(e);
        });
        indice.forEach(function (l) { l.sort(function (a, b) { return b.palabras.length - a.palabras.length; }); });
    }
    function casa(palabraTexto, palabraTermino, ultima, sigla) {
        if (sigla) { return palabraTexto === palabraTermino || (ultima && palabraTexto === palabraTermino + 's'); }
        var p = palabraTexto.toLowerCase();
        return p === palabraTermino || (ultima && (p === palabraTermino + 's' || p === palabraTermino + 'es'));
    }

    // ── Marcar el texto ──────────────────────────────────────────────────────────
    function raiz() { return document.getElementById('article') || document.querySelector('.md') || document.body; }
    var marcado = false;
    function marcar() {
        if (marcado || !indice || oculto()) { return; }
        marcado = true;
        if (!document.querySelector('link[href$="md/glosario.css"]')) {
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = RAIZ + 'md/glosario.css'; document.head.appendChild(l);
        }
        var seccion = '', vistos = {}, pendientes = [], silencio = false;
        var anclaDe = function (h) { var a = h.querySelector('a.target[name], a[name]'); return a ? a.getAttribute('name') : (h.id || ''); };
        (function recorrer(n) {
            if (n.nodeType === 3) {
                buscar(n);
                return;
            }
            if (n.nodeType !== 1) { return; }
            if (/^H[23]$/.test(n.tagName)) { seccion = anclaDe(n); vistos = {}; return; }
            if (n.matches(FUERA) || n.style.display === 'none') { return; }
            // (lo que el autor marca <span class="sin-glosario">…</span>: ahí el término no es el del concepto; no se
            //  marca, y cuenta como visto, para que tampoco se marque más adelante en la misma sección)
            var antes = silencio;
            if (n.classList.contains('sin-glosario')) { silencio = true; }
            for (var c = n.firstChild; c; c = c.nextSibling) { recorrer(c); }
            silencio = antes;
        })(raiz());

        function buscar(nodo) {
            var texto = nodo.data, ps = [], m;
            PALABRA.lastIndex = 0;
            while ((m = PALABRA.exec(texto))) { ps.push({p: m[0], i: m.index, f: m.index + m[0].length}); }
            for (var k = 0; k < ps.length; k++) {
                var cands = indice.get(ps[k].p.toLowerCase()) || indice.get(ps[k].p) || [];
                // (el plural de un término de una palabra: «agentes» → «agente»)
                if (!cands.length) {
                    var base = ps[k].p.toLowerCase().replace(/(es|s)$/, '');
                    cands = (indice.get(base) || []).concat(ps[k].p.toLowerCase().slice(-2) === 'es' ? indice.get(ps[k].p.toLowerCase().slice(0, -1)) || [] : []);
                }
                for (var j = 0; j < cands.length; j++) {
                    var e = cands[j], n = e.palabras.length, ok = k + n <= ps.length;
                    for (var q = 0; ok && q < n; q++) {
                        ok = casa(ps[k + q].p, e.palabras[q], q === n - 1, e.sigla) &&
                             (q === 0 || texto.slice(ps[k + q - 1].f, ps[k + q].i).replace(/\s+/g, ' ') === e.seps[q - 1]);
                    }
                    if (!ok) { continue; }
                    var lugar = lugares[e.c] || [];
                    // (la sección que lo explica —o su introducción, si se explica antes de la primera sección—)
                    var suya = lugar[0] === aqui && (lugar[1] === seccion ||
                               (lugar[1] && seccion && (lugar[1].indexOf(seccion + '/') === 0 || seccion.indexOf(lugar[1] + '/') === 0)));
                    if (!vistos[e.c] && !suya && !silencio) { pendientes.push({nodo: nodo, i: ps[k].i, f: ps[k + n - 1].f, c: e.c}); }
                    vistos[e.c] = true;
                    k += n - 1;
                    break;
                }
            }
        }
        // (al final y de atrás adelante: partir un texto no mueve lo que va antes en él)
        for (var i = pendientes.length - 1; i >= 0; i--) {
            var p = pendientes[i], r = document.createRange();
            r.setStart(p.nodo, p.i); r.setEnd(p.nodo, p.f);
            var span = document.createElement('span');
            span.className = 'glosario';
            span.setAttribute('data-c', p.c);
            span.tabIndex = 0;
            try { r.surroundContents(span); } catch (err) { /* nada */ }
        }
    }
    function quitar() {
        var padres = new Set();
        Array.prototype.forEach.call(document.querySelectorAll('span.glosario'), function (s) {
            var p = s.parentNode;
            while (s.firstChild) { p.insertBefore(s.firstChild, s); }
            p.removeChild(s); padres.add(p);
        });
        padres.forEach(function (p) { p.normalize(); });
        marcado = false;
    }

    // ── El globo ─────────────────────────────────────────────────────────────────
    var definiciones = null, globo = null, reloj = null, actual = null;
    function cargarDefiniciones() {
        if (!definiciones) {
            definiciones = window.LIBRO_GLOSARIO ? Promise.resolve(window.LIBRO_GLOSARIO)
                : cargarScript(RAIZ + 'Mapa/glosario.js').then(function () { return window.LIBRO_GLOSARIO || []; });
        }
        return definiciones;
    }
    function conFormulas(s) {
        var partes = String(s).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/);
        return partes.map(function (p, i) {
            if (i % 2 === 0) { return esc(p); }
            return p.slice(0, 2) === '$$' ? '\\[' + esc(p.slice(2, -2)) + '\\]' : '\\(' + esc(p.slice(1, -1)) + '\\)';
        }).join('');
    }
    function abrir(span) {
        var c = +span.getAttribute('data-c');
        actual = span;
        cargarDefiniciones().then(function (defs) {
            if (actual !== span) { return; }
            var d = defs[c], lugar = lugares[c] || [];
            if (!d) { return; }
            if (!globo) {
                globo = document.createElement('div');
                globo.className = 'glosario-globo';
                globo.setAttribute('role', 'tooltip');
                globo.addEventListener('mouseenter', function () { clearTimeout(reloj); });
                globo.addEventListener('mouseleave', programarCierre);
                globo.addEventListener('click', function (ev) {
                    if (ev.target.closest('[data-a="ocultar"]')) {
                        ev.preventDefault(); cerrar();
                        if (A) { A.guardar('glosario', {oculto: true}); }
                        quitar();
                    }
                });
                document.body.appendChild(globo);
            }
            var donde = lugar[0] ? RAIZ + encodeURI(lugar[0]) + (lugar[1] ? '#' + lugar[1] : '') : '';
            globo.innerHTML = '<div class="glosario-nombre">' + conFormulas(d[1]) + '</div>' +
                '<div class="glosario-def">' + conFormulas(d[2]) + '</div>' +
                '<div class="glosario-enlaces">' +
                (donde ? '<a href="' + esc(donde) + '">' + esc(t('Dónde se explica')) + '</a>' : '') +
                '<a href="' + esc(RAIZ + 'Mapa/index.html#c=' + encodeURIComponent(d[0])) + '">' + esc(t('En el mapa')) + '</a>' +
                '<a href="#" data-a="ocultar" class="glosario-ocultar">' + esc(t('Ocultar el glosario')) + '</a></div>';
            globo.hidden = false;
            var r = span.getBoundingClientRect(), ancho = globo.offsetWidth;
            var arriba = r.bottom + globo.offsetHeight + 12 > window.innerHeight && r.top > globo.offsetHeight + 12;
            globo.style.top = (window.scrollY + (arriba ? r.top - globo.offsetHeight - 6 : r.bottom + 6)) + 'px';
            globo.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - ancho - 8)) + 'px';
            // (en la cola común de md/autoevaluacion.js: dos dibujos de MathJax a la vez dejan las fórmulas en TeX)
            if (window.libroDibujarFormulas) { window.libroDibujarFormulas([globo]); }
            else if (window.MathJax && MathJax.typesetPromise) { MathJax.typesetPromise([globo]).catch(function () {}); }
        });
    }
    function cerrar() { clearTimeout(reloj); actual = null; if (globo) { globo.hidden = true; } }
    function programarCierre() { clearTimeout(reloj); reloj = setTimeout(cerrar, 350); }

    document.addEventListener('mouseover', function (ev) {
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (!s || s === actual) { return; }
        clearTimeout(reloj);
        reloj = setTimeout(function () { abrir(s); }, 300);       // (sin prisa: que no salte al pasar de largo)
    });
    document.addEventListener('mouseout', function (ev) {
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (s && !(ev.relatedTarget && s.contains(ev.relatedTarget))) { programarCierre(); }
    });
    document.addEventListener('click', function (ev) {          // (en una pantalla táctil, al tocarlo)
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (s) { if (actual !== s || !globo || globo.hidden) { abrir(s); } return; }
        if (globo && !globo.hidden && !ev.target.closest('.glosario-globo')) { cerrar(); }
    });
    document.addEventListener('focusin', function (ev) {      // (con el teclado: Tab hasta él)
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (s) { abrir(s); }
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { cerrar(); } });

    window.libroGlosario = {
        mostrar: function (si) { if (A) { A.guardar('glosario', {oculto: !si}); } if (si) { marcar(); } else { quitar(); cerrar(); } },
        visible: function () { return !oculto(); }
    };

    // Cuando la página está dibujada del todo (también las fórmulas: MathJax dibuja después de los demás scripts)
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
        var listo = A ? A.listo : Promise.resolve();
        var formulas = new Promise(function (bien) {
            var n = 0, tras = 0;
            (function esperar() {
                if (window.libroPaginaLista && window.MathJax && MathJax.startup && MathJax.startup.promise) {
                    MathJax.startup.promise.then(function () { setTimeout(bien, 0); }, bien);
                } else if (++n > 150 || (window.libroPaginaLista && ++tras > 15)) { bien(); }
                else { setTimeout(esperar, 100); }
            })();
        });
        Promise.all([listo, formulas, cargarScript(RAIZ + 'Mapa/glosario_terminos.js').catch(function () {})]).then(function () {
            if (!window.LIBRO_GLOSARIO_TERMINOS) { return; }      // (un códice sin mapa de conceptos)
            preparar(window.LIBRO_GLOSARIO_TERMINOS);
            marcar();
        });
    });
})();
