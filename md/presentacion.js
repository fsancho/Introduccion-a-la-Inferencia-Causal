/* =====================================================================
   presentacion.js — LAS PRESENTACIONES de un códice (PLAN.md §10.8)

   Una presentación es una página más del códice, escrita como un capítulo: la misma primera línea (con
   `presentacion = true` antes de tema.js), el mismo markdeep y todo lo que el sistema añade (bloques !!!, fórmulas,
   citas, figuras, pestañas, bloques ejecutables). Vive junto a su capítulo (Temas/<Capítulo>/presentacion.html: sus
   imágenes, las mismas rutas) y la carga md/tema.js en vez de las herramientas del lector.

       <meta charset="utf-8" lang="es"><script>libroLive = {folder: 'Julia/Librerias'}; presentacion = true;</script><script src="../../md/tema.js" markdeep="2"></script><plaintext>
       # Título de la presentación
       Subtítulo, autor, fecha…            ← la portada: el título y lo que le sigue

       ## Una diapositiva                  ← cada sección (##) es una diapositiva, con su título
       - …
       !!!notas                            ← las notas del ponente (no se ven en la diapositiva)
           …
       ---                                 ← una raya (con una línea en blanco antes) empieza otra diapositiva sin título

   PASO A PASO: una línea sola «. . .» (entre líneas en blanco) es una PAUSA: lo que la sigue en la diapositiva aparece
   al avanzar; y con «## Título {pasos}», cada elemento de la diapositiva (y cada punto de sus listas) aparece de uno
   en uno. Lo que falta por aparecer ocupa ya su sitio (la diapositiva no salta ni se encoge al avanzar); la vista
   del ponente lo muestra tenue, y la vista general y el PDF, todo.

   Las subsecciones (###) quedan dentro de su diapositiva. Si lo que lleva una diapositiva no cabe, se encoge lo
   necesario (hasta un límite; a partir de ahí, se desplaza por dentro): el autor no tiene que medir nada.

   Opciones: `presentacion = {proporcion: '4:3'}` (por omisión, 16:9).

   El lector (el que presenta): → ↓ espacio AvPág (siguiente), ← ↑ RePág (anterior), Inicio, Fin; F, pantalla
   completa; O o Esc, la vista general (todas, en miniatura: se pulsa una para ir a ella); P, la vista del ponente
   (otra ventana con la diapositiva, la siguiente, las notas y el reloj, que sigue a la presentación y la mueve); con
   el ratón, la barra de abajo a la derecha; en una pantalla táctil, deslizando. Dentro de un editor de código, las
   teclas son del editor. La diapositiva va en la dirección (#/3): al recargar se vuelve a ella.
   Imprimir (Ctrl+P, «Guardar como PDF»): una diapositiva por hoja, sin las notas.

   Estilos: md/presentacion.css (y las hojas del códice, detrás, que pueden cambiarlos).
   ===================================================================== */
(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var OPC = typeof window.presentacion === 'object' && window.presentacion ? window.presentacion : {};
    var ANCHO = 800;             // (el texto del códice, a 18px, ocupa así 1/25 del alto: se lee bien proyectado)
    var ALTO = /^4:3$/.test(OPC.proporcion || '') ? 600 : 450;
    var MARGEN_X = 40, MARGEN_Y = 28;
    var ENCOGER_HASTA = 0.6;                  // lo más que se encoge el contenido para que quepa
    var PONENTE = /(^|[?&])ponente\b/.test(location.search.slice(1));
    var CANAL = 'codice-presentacion:' + location.pathname;

    // La hoja de estilo, ya (antes de que markdeep dibuje): así no hay un instante sin ella
    document.head.appendChild(Object.assign(document.createElement('link'),
        {rel: 'stylesheet', href: document.currentScript.src.replace(/[^/]*$/, 'presentacion.css')}));
    document.documentElement.classList.add('es-presentacion');
    document.documentElement.style.setProperty('--pres-ancho', ANCHO + 'px');
    document.documentElement.style.setProperty('--pres-alto', ALTO + 'px');
    document.documentElement.style.setProperty('--pres-margen', MARGEN_Y + 'px ' + MARGEN_X + 'px');
    document.head.appendChild(Object.assign(document.createElement('style'),
        {textContent: '@media print { @page { size: ' + ANCHO + 'px ' + ALTO + 'px; margin: 0; } }'}));

    var diapos = [];          // {marco, hoja, contenido, notas (HTML), titulo, pasos: [[elementos], …], paso}
    var actual = 0;
    var raiz, contador, panelNotas, reloj, inicioReloj = Date.now();
    var canal = null;

    (window.libroTrasDibujar = window.libroTrasDibujar || []).push(function () {
        if (!raiz) { montar(); }
    });

    function el(tag, atributos, hijos) {
        var e = document.createElement(tag);
        Object.keys(atributos || {}).forEach(function (k) {
            if (k === 'texto') { e.textContent = atributos[k]; } else { e.setAttribute(k, atributos[k]); }
        });
        (hijos || []).forEach(function (h) { e.append(h); });
        return e;
    }

    // ── Partir la página en diapositivas ──────────────────────────────────────────────────────────────────────────
    function vacio(n) {           // (markdeep deja párrafos vacíos y decoraciones entre los bloques)
        if (n.nodeType === 3) { return !n.textContent.trim(); }
        if (n.nodeType !== 1) { return true; }
        if (n.classList.contains('decoration')) { return true; }
        return n.tagName === 'P' && !n.textContent.trim() && !n.querySelector('img, svg, video, iframe, canvas, input, button');
    }
    function partir(seccion) {
        var lista = [], d = null;
        function nueva(clase) { d = {nodos: [], clase: clase || ''}; lista.push(d); }
        nueva('portada');
        Array.prototype.slice.call(seccion.childNodes).forEach(function (n) {
            if (n.nodeType === 1 && n.tagName === 'SECTION' && n.classList.contains('h2-section')) {
                nueva('');
                Array.prototype.slice.call(n.childNodes).forEach(function (m) {
                    if (m.nodeType === 1 && m.tagName === 'HR') { nueva('continuacion'); }
                    else if (!vacio(m)) { d.nodos.push(m); }
                });
            } else if (n.nodeType === 1 && n.tagName === 'HR') {
                nueva(lista.length === 1 ? 'portada' : 'continuacion');
            } else if (!vacio(n)) {
                d.nodos.push(n);
            }
        });
        return lista.filter(function (x) { return x.nodos.length; });
    }

    // Los PASOS de una diapositiva: grupos de elementos que aparecen al avanzar, en orden. Con {pasos} en el título,
    // cada elemento tras él (y cada punto de una lista); si no, lo que sigue a cada pausa (. . .), hasta la siguiente
    function pasosDe(c) {
        var hijos = Array.prototype.slice.call(c.children);
        var pausa = function (n) {
            return n.classList.contains('pres-pausa') ||
                   (n.tagName === 'P' && n.querySelector('.pres-pausa') && !n.textContent.trim());
        };
        var pasos = [];
        if (c.querySelector('.pres-pasos')) {
            var tras = false;
            hijos.forEach(function (n) {
                if (/^H[1-6]$/.test(n.tagName) && n.querySelector('.pres-pasos')) { tras = true; return; }
                if (!tras || pausa(n)) { return; }
                if (n.tagName === 'UL' || n.tagName === 'OL') {
                    Array.prototype.forEach.call(n.children, function (li) { if (li.tagName === 'LI') { pasos.push([li]); } });
                } else {
                    pasos.push([n]);
                }
            });
            return pasos;
        }
        var grupo = null;
        hijos.forEach(function (n) {
            if (pausa(n)) { grupo = []; pasos.push(grupo); return; }
            if (grupo) { grupo.push(n); }
        });
        return pasos.filter(function (g) { return g.length; });
    }
    // Lo que se ve de una diapositiva: sus primeros `paso` grupos
    function mostrarPasos(d) {
        d.pasos.forEach(function (g, i) {
            g.forEach(function (n) { n.classList.toggle('pres-oculto', i >= d.paso); });
        });
    }

    function montar() {
        var seccion = document.querySelector('.md section.h1-section');
        if (!seccion) { return; }
        var partes = partir(seccion);
        raiz = el('div', {class: 'presentacion', role: 'region', 'aria-label': t('Presentación')});
        partes.forEach(function (p, i) {
            var contenido = el('div', {class: 'pres-contenido'});
            var notas = [];
            p.nodos.forEach(function (n) { contenido.append(n); });
            contenido.querySelectorAll('.admonition.notas, .admonition.notes').forEach(function (a) {
                notas.push(a.innerHTML);
                a.remove();
            });
            var hoja = el('div', {class: 'pres-diapositiva ' + p.clase}, [contenido]);
            var marco = el('div', {class: 'pres-marco', 'data-n': String(i + 1)}, [hoja]);
            var tit = contenido.querySelector('h1, h2, h3');
            var d = {marco: marco, hoja: hoja, contenido: contenido, notas: notas.join(''),
                     titulo: tit ? tit.textContent.trim() : '', pasos: pasosDe(contenido), paso: 0};
            if (d.pasos.length) { marco.classList.add('con-pasos'); }
            marco.addEventListener('click', function () {
                if (raiz.classList.contains('general')) { general(false); ir(i, false, -1); }
            });
            diapos.push(d);
            raiz.append(marco);
            // (cuando algo cambia dentro —la salida de un bloque, una fórmula que se dibuja—, se vuelve a ajustar)
            if (window.MutationObserver) {
                var pendiente = null;
                new MutationObserver(function () {
                    clearTimeout(pendiente);
                    pendiente = setTimeout(function () { if (visible(d)) { ajustar(d); } }, 120);
                }).observe(contenido, {childList: true, subtree: true, characterData: true});
            }
        });
        if (!diapos.length) { return; }
        raiz.append(barra());
        if (PONENTE) { raiz.append(vistaPonente()); }
        document.body.append(raiz);
        document.documentElement.classList.add('presentando');
        if (PONENTE) { document.documentElement.classList.add('ponente'); document.title = t('Ponente') + ' · ' + document.title; }

        try {
            canal = new BroadcastChannel(CANAL);
            canal.onmessage = function (e) { if (e.data && typeof e.data.n === 'number') { ir(e.data.n, true, e.data.paso || 0); } };
        } catch (e) { canal = null; }

        document.addEventListener('keydown', teclado);
        window.addEventListener('resize', colocar);
        window.addEventListener('hashchange', function () {
            var n = deDireccion();
            if (n !== null && (n.n !== actual || n.paso !== diapos[actual].paso)) { ir(n.n, true, n.paso); }
        });
        tactil();
        window.addEventListener('beforeprint', antesDeImprimir);
        window.addEventListener('afterprint', despuesDeImprimir);
        var desde = deDireccion();
        ir(desde ? desde.n : 0, true, desde ? desde.paso : 0);
        // (las letras y las fórmulas llegan después: se vuelve a ajustar la que se ve)
        if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function () { colocar(); }); }
        setTimeout(colocar, 1500);
    }

    // ── Moverse ───────────────────────────────────────────────────────────────────────────────────────────────────
    // (la dirección: #/3, la diapositiva 3; #/3/2, con sus dos primeros pasos)
    function deDireccion() {
        var m = /^#\/(\d+)(?:\/(\d+))?$/.exec(location.hash);
        return m ? {n: Math.max(0, Math.min(diapos.length - 1, parseInt(m[1], 10) - 1)), paso: m[2] ? parseInt(m[2], 10) : 0} : null;
    }
    // Ir a la diapositiva n con sus `paso` primeros pasos a la vista (si no se dice, ninguno; -1, todos)
    function ir(n, sinAvisar, paso) {
        n = Math.max(0, Math.min(diapos.length - 1, n));
        actual = n;
        var d = diapos[n];
        d.paso = paso === -1 || paso > d.pasos.length ? d.pasos.length : Math.max(0, paso || 0);
        mostrarPasos(d);
        if (diapos[n + 1]) { diapos[n + 1].paso = 0; mostrarPasos(diapos[n + 1]); }
        diapos.forEach(function (d, i) {
            d.marco.classList.toggle('actual', i === n);
            d.marco.classList.toggle('siguiente', i === n + 1);
        });
        var h = '#/' + (n + 1) + (d.paso ? '/' + d.paso : '');
        if (location.hash !== h) { try { history.replaceState(null, '', h); } catch (e) { location.hash = h; } }
        if (contador) {
            contador.textContent = (n + 1) + ' / ' + diapos.length;
            contador.title = d.pasos.length ? t('Paso {paso} de {pasos}', {paso: d.paso, pasos: d.pasos.length}) : '';
            contador.classList.toggle('faltan-pasos', d.paso < d.pasos.length);
        }
        if (panelNotas) {
            panelNotas.innerHTML = diapos[n].notas || '<p class="pres-sin-notas">' + t('Sin notas') + '</p>';
            if (window.MathJax && MathJax.typesetPromise) { MathJax.typesetPromise([panelNotas]).catch(function () {}); }
        }
        colocar();
        if (!sinAvisar && canal) { canal.postMessage({n: n, paso: d.paso}); }
    }
    // Avanzar: el paso siguiente de la diapositiva, o la diapositiva siguiente; retroceder, al revés (a la anterior,
    // con todo a la vista)
    function avanzar() {
        var d = diapos[actual];
        if (d.paso < d.pasos.length) { ir(actual, false, d.paso + 1); } else { ir(actual + 1); }
    }
    function retroceder() {
        var d = diapos[actual];
        if (d.paso > 0) { ir(actual, false, d.paso - 1); } else if (actual > 0) { ir(actual - 1, false, -1); }
    }
    function teclado(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) { return; }
        var dentro = e.target && e.target.closest &&
            e.target.closest('textarea, input, select, [contenteditable=""], [contenteditable="true"], .cm-editor');
        if (dentro) { return; }
        var k = e.key;
        if (raiz.classList.contains('general')) {
            if (k === 'Escape' || k === 'o' || k === 'O') { general(false); e.preventDefault(); }
            return;
        }
        if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ') { avanzar(); }
        else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { retroceder(); }
        else if (k === 'Home') { ir(0); }
        else if (k === 'End') { ir(diapos.length - 1, false, -1); }
        else if (k === 'f' || k === 'F') { pantallaCompleta(); }
        else if (k === 'o' || k === 'O' || (k === 'Escape' && !document.fullscreenElement)) { general(true); }
        else if ((k === 'p' || k === 'P') && !PONENTE) { abrirPonente(); }
        else { return; }
        e.preventDefault();
    }
    function tactil() {
        var x0 = null, y0 = null;
        raiz.addEventListener('touchstart', function (e) {
            if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }
        }, {passive: true});
        raiz.addEventListener('touchend', function (e) {
            if (x0 === null || raiz.classList.contains('general')) { return; }
            var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
            x0 = null;
            if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { if (dx < 0) { avanzar(); } else { retroceder(); } }
        }, {passive: true});
    }
    function pantallaCompleta() {
        if (document.fullscreenElement) { document.exitFullscreen(); }
        else if (document.documentElement.requestFullscreen) { document.documentElement.requestFullscreen().catch(function () {}); }
    }
    function general(si) {
        raiz.classList.toggle('general', si);
        colocar();
        if (si) { diapos[actual].marco.scrollIntoView({block: 'center'}); }
    }
    function abrirPonente() {
        var url = location.pathname + '?ponente' + '#/' + (actual + 1);
        window.open(url, 'ponente:' + location.pathname, 'width=1200,height=760');
    }

    function boton(texto, titulo, accion, icono) {
        var b = el('button', {type: 'button', title: titulo, 'aria-label': titulo, texto: icono ? '' : texto});
        if (icono) { window.libroIcono.poner(b, icono); }
        b.addEventListener('click', function (e) { e.stopPropagation(); accion(); b.blur(); });
        return b;
    }
    function barra() {
        contador = el('span', {class: 'pres-contador'});
        var b = el('div', {class: 'pres-barra'}, [
            boton('‹', t('Diapositiva anterior (←)'), retroceder),
            contador,
            boton('›', t('Diapositiva siguiente (→)'), avanzar),
            boton('', t('Vista general (O)'), function () { general(!raiz.classList.contains('general')); }, 'cuadricula'),
            boton('', t('Pantalla completa (F)'), pantallaCompleta, 'pantalla')
        ]);
        if (!PONENTE) { b.append(boton('', t('Vista del ponente, en otra ventana (P)'), abrirPonente, 'ejercicio')); }
        // (la presentación de un capítulo, junto a él: Temas/<Capítulo>/presentacion*.html, la vuelta a su página)
        if (!PONENTE && /\/Temas\/[^/]+\/presentacion[^/]*\.html$/.test(location.pathname)) {
            b.append(boton('', t('Volver al capítulo'), function () { location.href = 'index.html'; }, 'deshacer'));
        }
        return b;
    }
    function vistaPonente() {
        panelNotas = el('div', {class: 'pres-notas'});
        reloj = el('span', {class: 'pres-reloj'});
        var hora = el('span', {class: 'pres-hora'});
        var reiniciar = boton('', t('Reiniciar el reloj'), function () { inicioReloj = Date.now(); pintar(); }, 'reiniciar');
        function dos(n) { return (n < 10 ? '0' : '') + n; }
        function pintar() {
            var s = Math.floor((Date.now() - inicioReloj) / 1000);
            reloj.textContent = dos(Math.floor(s / 3600)) + ':' + dos(Math.floor(s / 60) % 60) + ':' + dos(s % 60);
            var a = new Date();
            hora.textContent = dos(a.getHours()) + ':' + dos(a.getMinutes());
        }
        pintar();
        setInterval(pintar, 1000);
        return el('div', {class: 'pres-ponente'}, [
            el('div', {class: 'pres-tiempos'}, [reloj, reiniciar, hora]),
            el('div', {class: 'pres-rotulo', texto: t('Siguiente')}),
            el('div', {class: 'pres-rotulo pres-rotulo-notas', texto: t('Notas')}),
            panelNotas
        ]);
    }

    // ── Colocar y ajustar ─────────────────────────────────────────────────────────────────────────────────────────
    function visible(d) { return d.marco.offsetParent !== null || raiz.classList.contains('imprimiendo'); }
    // Un marco en (x, y), de w × h px de la ventana: la diapositiva, escalada para caber y centrada en él
    function encajar(d, x, y, w, h) {
        var s = Math.min(w / ANCHO, h / ALTO);
        var m = d.marco.style;
        m.left = Math.round(x + (w - ANCHO * s) / 2) + 'px';
        m.top = Math.round(y + (h - ALTO * s) / 2) + 'px';
        m.width = Math.round(ANCHO * s) + 'px';
        m.height = Math.round(ALTO * s) + 'px';
        d.hoja.style.transform = 'scale(' + s + ')';
    }
    function colocar() {
        if (!raiz) { return; }
        var W = window.innerWidth, H = window.innerHeight;
        diapos.forEach(function (d) { d.marco.removeAttribute('style'); d.hoja.style.transform = ''; });
        if (raiz.classList.contains('general')) {
            var k = Math.min(0.3, (W - 80) / 3 / ANCHO);
            diapos.forEach(function (d) {
                d.marco.style.width = Math.round(ANCHO * k) + 'px';
                d.marco.style.height = Math.round(ALTO * k) + 'px';
                d.hoja.style.transform = 'scale(' + k + ')';
            });
            diapos.forEach(ajustar);
            return;
        }
        var d = diapos[actual];
        if (PONENTE) {
            var arriba = 56;
            encajar(d, 16, arriba, W * 0.6 - 24, H - arriba - 16);
            if (diapos[actual + 1]) { encajar(diapos[actual + 1], W * 0.6 + 8, arriba + 24, W * 0.4 - 24, (H - arriba) * 0.36); }
            raiz.style.setProperty('--pres-notas-arriba', Math.round(arriba + 24 + (H - arriba) * 0.36 + 34) + 'px');
            ajustar(d);
            if (diapos[actual + 1]) { ajustar(diapos[actual + 1]); }
            return;
        }
        encajar(d, 0, 0, W, H);
        ajustar(d);
    }
    // Si el contenido no cabe en la diapositiva, se encoge (zoom: el texto se recoloca en el ancho que gana); si ni
    // así cabe, se desplaza por dentro. Se mide en unidades de la diapositiva (sin la escala de la ventana).
    function ajustar(d) {
        if (!visible(d)) { return; }
        var c = d.contenido, disponible = ALTO - 2 * MARGEN_Y;
        var escala = d.hoja.getBoundingClientRect().height / ALTO || 1;
        var alto = function () { return c.getBoundingClientRect().height / escala; };
        var z = 1;
        c.style.zoom = '';
        for (var i = 0; i < 4; i++) {
            var h = alto();
            if (h <= disponible + 1) { break; }
            z = Math.max(ENCOGER_HASTA, z * disponible / h * 0.98);
            c.style.zoom = String(z);
            if (z === ENCOGER_HASTA) { break; }
        }
        d.hoja.classList.toggle('desborda', alto() > disponible + 1);
    }

    // ── Imprimir: una diapositiva por hoja ────────────────────────────────────────────────────────────────────────
    function antesDeImprimir() {
        raiz.classList.add('imprimiendo');
        diapos.forEach(function (d) { d.marco.removeAttribute('style'); d.hoja.style.transform = ''; });
        diapos.forEach(ajustar);
    }
    function despuesDeImprimir() {
        raiz.classList.remove('imprimiendo');
        colocar();
    }

    window.libroPresentacion = {ir: function (n, paso) { ir(n - 1, false, paso); }, total: function () { return diapos.length; },
                                actual: function () { return actual + 1; }, paso: function () { return diapos[actual].paso; },
                                avanzar: avanzar, retroceder: retroceder};
})();
