/* =====================================================================
   subrayados.js — LOS SUBRAYADOS DEL LECTOR (PLAN.md §10.2). Lo carga md/tema.js en las páginas del códice, detrás de
   md/notas.js: cada nota (10.1) subraya su trozo en el texto, y «Subrayar», en el globo de la selección, guarda una
   nota sin comentario. Al pulsar un subrayado: su comentario, cambiarlo o quitarlo.

   LO DELICADO: que el subrayado siga en su sitio cuando el autor cambie la página. No se guarda la posición (cambia al
   añadir una coma arriba), sino el TEXTO, como el TextQuoteSelector del estándar Web Annotation del W3C:
       exacto   el trozo, en el «texto plano» de la página (abajo), con las fórmulas en su TeX ($…$, $$…$$)
       prefijo  lo que va justo antes (32 caracteres)        sufijo  lo que va justo después
       posPlano dónde estaba (solo para desempatar entre varias apariciones iguales)
   Al abrir la página se busca `exacto`; si aparece varias veces, gana la que mejor casa con prefijo y sufijo (y, a
   igualdad, la más cercana a donde estaba). Si no aparece (el autor ha retocado el trozo), se busca su principio y su
   final. Si tampoco, la nota queda HUÉRFANA: no se subraya nada, pero no se pierde («Mis notas» lo avisa).

   EL TEXTO PLANO de la página: el de #article, con los espacios seguidos como uno solo, cada fórmula como su TeX y sin
   lo que no es del texto (la barra, los botones, la navegación, los recuadros de la autoevaluación, las salidas de los
   bloques ejecutables, que cambian de una vez a otra). Se calcula igual al guardar y al buscar.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen, N = window.libroNotas;
    if (!A || !N || window.PAGINA_DEL_SISTEMA) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var CONTEXTO = 32;
    var FUERA = 'script, style, textarea, input, button, select, nav, #site_header, .cap-nav, .capitulo-num, .autoeval, ' +
                '.ej-barra, .ej-salida, .asis-flotantes, .lector-barra, .indice-panel, .subrayado-menu, dialog';

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function raiz() { return document.getElementById('article') || document.querySelector('.md') || document.body; }

    // ── El texto plano de la página ──────────────────────────────────────────────
    function formulas() {
        var m = new Map();
        try {
            MathJax.startup.document.getMathItemsWithin(raiz()).forEach(function (it) {
                if (it.typesetRoot) { m.set(it.typesetRoot, it.display ? '$$' + it.math.trim() + '$$' : '$' + it.math.trim() + '$'); }
            });
        } catch (e) { /* sin MathJax */ }
        return m;
    }
    /** {texto, mapa}: mapa[i] = [nodo de texto, desplazamiento] del carácter i (o [fórmula, -1]). Con `rango`, además
        {ini, fin}: dónde empieza y acaba ese rango en el texto plano (o null si no toca texto). */
    function plano(rango) {
        var trozos = [], mapa = [], espacio = true, tex = formulas(), ini = -1, fin = -1;
        function poner(c, nodo, k, dentro) {
            if (/\s/.test(c)) { if (espacio) { return; } c = ' '; espacio = true; } else { espacio = false; }
            if (dentro) { if (ini < 0) { ini = mapa.length; } fin = mapa.length + 1; }
            trozos.push(c); mapa.push([nodo, k]);
        }
        function recorrer(n) {
            if (n.nodeType === 3) {
                var toca = rango && rango.intersectsNode(n);
                for (var k = 0; k < n.data.length; k++) {
                    var dentro = toca && rango.comparePoint(n, k) >= 0 && rango.comparePoint(n, k + 1) <= 0;
                    poner(n.data[k], n, k, dentro);
                }
                return;
            }
            if (n.nodeType !== 1) { return; }
            if (n.matches(FUERA) || n.style.display === 'none') { return; }
            if (n.tagName === 'MJX-CONTAINER') {
                var s = tex.get(n);
                if (s === undefined) { return; }
                var toda = rango && rango.intersectsNode(n);
                poner(' ', n, -1, false);
                for (var i = 0; i < s.length; i++) { poner(s[i], n, -1, toda); }
                poner(' ', n, -1, false);
                return;
            }
            for (var c = n.firstChild; c; c = c.nextSibling) { recorrer(c); }
        }
        recorrer(raiz());
        var r = {texto: trozos.join(''), mapa: mapa};
        if (rango) { r.ini = ini; r.fin = fin; }
        return r;
    }
    function normal(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

    /** Lo que se guarda con una nota para volver a encontrar su trozo (o null si no está en el texto). */
    function selector(rango) {
        var p = plano(rango);
        if (p.ini < 0) { return null; }
        var exacto = p.texto.slice(p.ini, p.fin).trim();
        if (!exacto) { return null; }
        var ini = p.texto.indexOf(exacto, p.ini), fin = ini + exacto.length;
        return {exacto: exacto, prefijo: p.texto.slice(Math.max(0, ini - CONTEXTO), ini),
                sufijo: p.texto.slice(fin, fin + CONTEXTO), posPlano: ini};
    }

    // ── Encontrar el trozo de una nota ───────────────────────────────────────────
    function comunAlFinal(a, b) { var n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) { n++; } return n; }
    function comunAlPrincipio(a, b) { var n = 0; while (n < a.length && n < b.length && a[n] === b[n]) { n++; } return n; }
    function apariciones(texto, buscado) {
        var r = [], i = texto.indexOf(buscado);
        while (i >= 0 && r.length < 200) { r.push(i); i = texto.indexOf(buscado, i + 1); }
        return r;
    }
    /** [ini, fin) del trozo de la nota en el texto plano, o null. */
    function encontrar(n, texto) {
        // (las notas anteriores a los subrayados no tienen `exacto`: su cita, con los espacios normalizados)
        var exacto = n.exacto || normal(n.cita), prefijo = n.prefijo != null ? n.prefijo : normal(n.antes),
            sufijo = n.sufijo != null ? n.sufijo : normal(n.despues), pos = n.posPlano != null ? n.posPlano : null;
        if (!exacto) { return null; }
        var mejor = function (cands, largo) {
            var elegido = null, nota = -1;
            cands.forEach(function (i) {
                var f = i + largo(i);
                var p = comunAlFinal(texto.slice(Math.max(0, i - prefijo.length), i), prefijo) +
                        comunAlPrincipio(texto.slice(f, f + sufijo.length), sufijo);
                var d = pos == null ? 0 : Math.abs(i - pos) / (texto.length + 1);      // (menos de 1: solo desempata)
                if (p - d > nota) { nota = p - d; elegido = [i, f]; }
            });
            return elegido;
        };
        var cands = apariciones(texto, exacto);
        if (cands.length) { return mejor(cands, function () { return exacto.length; }); }
        // el autor ha retocado el trozo: su principio y su final, en orden y a una distancia parecida
        if (exacto.length < 40) { return null; }
        var cabeza = exacto.slice(0, 24), cola = exacto.slice(-24), maximo = Math.round(exacto.length * 1.5) + 40;
        var pares = [];
        apariciones(texto, cabeza).forEach(function (i) {
            var j = texto.indexOf(cola, i + cabeza.length);
            if (j >= 0 && j + cola.length - i <= maximo && j + cola.length - i >= exacto.length / 2) { pares.push([i, j + cola.length]); }
        });
        if (!pares.length) { return null; }
        var fines = {};
        pares.forEach(function (p) { fines[p[0]] = p[1]; });
        return mejor(pares.map(function (p) { return p[0]; }), function (i) { return fines[i] - i; });
    }

    // ── Subrayar ─────────────────────────────────────────────────────────────────
    function quitarTodos() {
        var padres = new Set();
        Array.prototype.forEach.call(document.querySelectorAll('mark.subrayado'), function (m) {
            var p = m.parentNode;
            while (m.firstChild) { p.insertBefore(m.firstChild, m); }
            p.removeChild(m);
            padres.add(p);
        });
        padres.forEach(function (p) { p.normalize(); });         // (los trozos de texto, juntos otra vez)
    }
    /** Envuelve los caracteres [ini, fin) del texto plano en <mark class="subrayado">. */
    function envolver(p, ini, fin, n) {
        var tramos = [], k = ini;
        while (k < fin) {
            var nodo = p.mapa[k][0];
            if (p.mapa[k][1] < 0) {                              // una fórmula: entera
                tramos.push({nodo: nodo});
                while (k < fin && p.mapa[k][0] === nodo) { k++; }
                continue;
            }
            var desde = p.mapa[k][1], hasta = desde;
            while (k < fin && p.mapa[k][0] === nodo) { hasta = p.mapa[k][1]; k++; }
            tramos.push({nodo: nodo, desde: desde, hasta: hasta + 1});
        }
        tramos.forEach(function (tr, i) {
            var m = document.createElement('mark');
            m.className = 'subrayado' + (n.comentario ? ' con-comentario' : '') + (i === 0 ? ' subrayado-ini' : '');
            m.setAttribute('data-nota', n.id);
            if (n.comentario) { m.title = n.comentario; }
            var r = document.createRange();
            if (tr.desde === undefined) { r.selectNode(tr.nodo); } else { r.setStart(tr.nodo, tr.desde); r.setEnd(tr.nodo, tr.hasta); }
            try { r.surroundContents(m); } catch (e) { /* (un tramo que no se puede envolver: se deja) */ }
        });
    }

    var huerfanas = {}, listo = false, ocultos = false;
    function aplicar() {
        if (!listo) { return; }
        quitarTodos();
        huerfanas = {};
        ocultos = !!(A.leer('subrayados', {}) || {}).ocultos;
        document.documentElement.classList.toggle('subrayados-ocultos', ocultos);
        var aqui = N.pagina();
        N.todas().filter(function (n) { return n.pagina === aqui; }).forEach(function (n) {
            var p = plano(), r = encontrar(n, p.texto);           // (de nuevo cada vez: envolver parte los textos)
            if (!r) { huerfanas[n.id] = true; return; }
            envolver(p, r[0], r[1], n);
        });
    }

    function ir(id) {
        var m = document.querySelector('mark.subrayado[data-nota="' + id + '"]');
        if (!m) { return false; }
        m.scrollIntoView({block: 'center', behavior: 'smooth'});
        var todos = document.querySelectorAll('mark.subrayado[data-nota="' + id + '"]');
        Array.prototype.forEach.call(todos, function (x) { x.classList.add('subrayado-destello'); });
        setTimeout(function () { Array.prototype.forEach.call(todos, function (x) { x.classList.remove('subrayado-destello'); }); }, 2200);
        return true;
    }

    // ── Al pulsar un subrayado ───────────────────────────────────────────────────
    var menu = null;
    function abrirMenu(mark) {
        var id = mark.getAttribute('data-nota');
        var n = N.todas().filter(function (x) { return x.id === id; })[0];
        if (!n) { return; }
        if (!menu) {
            menu = document.createElement('div');
            menu.className = 'subrayado-menu';
            menu.setAttribute('role', 'dialog');
            document.body.appendChild(menu);
            menu.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-a]');
                if (!b) { return; }
                var nid = menu.getAttribute('data-nota'), a = b.getAttribute('data-a');
                cerrarMenu();
                if (a === 'comentar') { N.editar(nid); }
                else if (a === 'quitar') { N.borrar(nid); }
                else if (a === 'notas') { N.abrir(true); }
            });
        }
        menu.setAttribute('data-nota', id);
        menu.innerHTML = (n.comentario ? '<p class="subrayado-comentario">' + esc(n.comentario).replace(/\n/g, '<br>') + '</p>' : '') +
            '<div class="subrayado-botones">' +
            '<button type="button" data-a="comentar">' + window.libroIcono('notas') + esc(n.comentario ? t('Cambiar el comentario') : t('Añadir un comentario')) + '</button>' +
            '<button type="button" data-a="quitar">' + esc(t('Quitar el subrayado')) + '</button>' +
            '<button type="button" data-a="notas">' + esc(t('Mis notas')) + '</button></div>';
        menu.hidden = false;
        var r = mark.getBoundingClientRect();
        menu.style.top = (window.scrollY + r.bottom + 6) + 'px';
        menu.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - menu.offsetWidth - 8)) + 'px';
    }
    function cerrarMenu() { if (menu) { menu.hidden = true; } }
    document.addEventListener('click', function (ev) {
        if (menu && !menu.hidden && !ev.target.closest('.subrayado-menu')) { cerrarMenu(); }
        var m = ev.target.closest && ev.target.closest('mark.subrayado');
        // (si el lector está seleccionando texto, no; ni sobre un enlace del texto subrayado)
        if (!m || ocultos || String(window.getSelection() || '').trim() || ev.target.closest('a')) { return; }
        abrirMenu(m);
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { cerrarMenu(); } });

    // «Subrayar» en el globo de la selección: una nota sin comentario, ya
    (window.libroAccionesSeleccion = window.libroAccionesSeleccion || []).push({
        que: 'subrayar', icono: 'subrayar', texto: t('Subrayar'), max: 20000,
        alPulsar: function (el) { N.nueva(el, false); }
    });

    window.libroSubrayados = {
        selector: selector,
        aplicar: aplicar,
        huerfana: function (id) { return !!huerfanas[id]; },
        ir: ir,
        mostrar: function (si) { A.guardar('subrayados', {ocultos: !si}); aplicar(); },
        visibles: function () { return !ocultos; }
    };

    // Cuando la página está dibujada del todo: markdeep, lo que el almacén recupere de una copia y las fórmulas
    // (MathJax dibuja después de los demás scripts: md/markdeep-plus.js, libroPaginaLista)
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
        var formulasListas = function () {
            return new Promise(function (bien) {
                var intentos = 0, trasLista = 0;
                (function esperar() {
                    if (window.libroPaginaLista && window.MathJax && MathJax.startup && MathJax.startup.promise) {
                        MathJax.startup.promise.then(function () { setTimeout(bien, 0); }, bien);
                    } else if (++intentos > 150 || (window.libroPaginaLista && ++trasLista > 15)) {
                        bien();                                   // (una página sin MathJax, o algo raro: adelante)
                    } else { setTimeout(esperar, 100); }
                })();
            });
        };
        Promise.all([A.listo, formulasListas()]).then(function () {
            listo = true;
            N.repintar();                                     // (aplica los subrayados y pone al día «Mis notas»)
            var m = /^#nota-(.+)$/.exec(location.hash);
            if (m) { setTimeout(function () { ir(decodeURIComponent(m[1])); }, 300); }
        });
    });
})();
