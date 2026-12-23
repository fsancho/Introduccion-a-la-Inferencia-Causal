/* =====================================================================
   descargas.js — el códice para LLEVÁRSELO (PLAN.md §10.11): en la portada, en «Recursos», el códice entero en PDF
   (para imprimirlo) y en EPUB (para un lector de libros electrónicos), si libro.toml los pide ([web] edicion, que
   «Aplicar la configuración del códice» pone en window.LIBRO.descargas); y al pie de cada capítulo, «Imprimir», que
   lo imprime (o lo guarda en PDF) con el estilo de impresión de las páginas.

   Los ficheros, en descargas/<nombre en clave>.pdf y .epub: los hace herramientas/edicion/edicion.jl (tarea «Preparar
   el PDF y el EPUB del códice») y se publican con la web.
   ===================================================================== */
(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s) { return s; };
    var BASE = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
    var RAIZ = BASE.replace(/md\/$/, '');

    function aqui() { return location.href.split('#')[0].split('?')[0]; }
    function esPortada() { var a = aqui(); return !!RAIZ && (a === RAIZ || a === RAIZ + 'index.html'); }
    function esCapitulo() {
        var a = aqui();
        return !!RAIZ && a.indexOf(RAIZ) === 0 && /^Temas\/[^/]+\/(index\.html)?$/.test(a.slice(RAIZ.length));
    }

    // En la portada: una tarjeta por formato, al final de «Recursos» (si la portada tiene esa sección)
    function tarjetas() {
        var L = window.LIBRO || {}, formatos = L.descargas || [];
        var recursos = document.querySelector('.recursos');
        if (!formatos.length || !recursos || recursos.querySelector('.tarjeta-descarga')) { return; }
        var textos = {
            pdf: [t('El códice en PDF'), t('Entero, para imprimirlo o leerlo sin conexión')],
            epub: [t('El códice en EPUB'), t('Para un lector de libros electrónicos')]
        };
        formatos.forEach(function (f) {
            if (!textos[f]) { return; }
            var url = RAIZ + 'descargas/' + (L.clave || 'codice') + '.' + f;
            // (en la web, solo si está: si no se pudo preparar al publicar, sin tarjeta; desde el disco no se puede mirar)
            //  (si el servidor no admite HEAD, como el del códice, un GET que se corta al llegar la respuesta: sin descargarlo)
            if (/^https?:/.test(url)) {
                fetch(url, {method: 'HEAD'}).then(function (r) {
                    if (r.ok) { poner(f, url); return; }
                    if (r.status !== 405 && r.status !== 501) { return; }
                    var corte = window.AbortController ? new AbortController() : null;
                    return fetch(url, corte ? {signal: corte.signal} : {}).then(function (r2) {
                        if (corte) { corte.abort(); }
                        if (r2.ok) { poner(f, url); }
                    });
                }).catch(function () {});
            } else { poner(f, url); }
        });
        function poner(f, url) {
            if (recursos.querySelector('.tarjeta-descarga[data-formato="' + f + '"]')) { return; }
            var a = document.createElement('a');
            a.setAttribute('data-formato', f);
            a.className = 'tarjeta tarjeta-descarga';
            a.href = url;
            a.setAttribute('download', '');
            a.innerHTML = '<span class="num">' + window.libroIcono('bajar', true) + '</span><span class="tit"></span><span class="desc"></span>';
            a.querySelector('.tit').textContent = textos[f][0];
            a.querySelector('.desc').textContent = textos[f][1];
            // (en el orden de libro.toml, aunque las respuestas lleguen en otro)
            var tras = null;
            recursos.querySelectorAll('.tarjeta-descarga').forEach(function (x) {
                if (formatos.indexOf(x.getAttribute('data-formato')) < formatos.indexOf(f)) { tras = x; }
            });
            var primera = recursos.querySelector('.tarjeta-descarga');
            if (tras) { tras.after(a); } else if (primera) { primera.before(a); } else { recursos.appendChild(a); }
        }
    }

    // Al pie de un capítulo: «Imprimir» (md/cursos.js pone el pie al dibujar la página: se espera a que esté)
    function imprimir(intentos) {
        var pie = document.querySelector('.pie-licencia');
        if (!pie) { if (intentos > 0) { setTimeout(function () { imprimir(intentos - 1); }, 250); } return; }
        if (pie.querySelector('.pie-imprimir')) { return; }
        var a = document.createElement('a');
        a.href = '#';
        a.className = 'pie-imprimir';
        window.libroIcono.poner(a, 'imprimir', t('Imprimir'));
        a.title = t('Imprime el capítulo, o guárdalo en PDF, sin los botones de la pantalla');
        a.addEventListener('click', function (e) { e.preventDefault(); window.print(); });
        pie.append(' · ', a);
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
        if (esPortada()) { tarjetas(); }
        if (esCapitulo()) { imprimir(20); }
    });
})();
