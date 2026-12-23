/* =====================================================================
   movil.js — el índice de la página en pantallas estrechas
   (lo carga md/tema.js en todas las páginas)

   Markdeep oculta el índice lateral (#main_nav) cuando la ventana es estrecha
   (un móvil, o una ventana pequeña). Entonces aparece abajo a la izquierda un
   botón «Índice» que abre un panel con el mismo índice; al pulsar una sección,
   el panel se cierra. El botón solo se ve mientras el índice lateral está
   oculto (se comprueba al cambiar el tamaño de la ventana).
   Estilos: sección 16 de newsmag2.css.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var hecho = false;
    trasDibujar(function () { if (!hecho) { hecho = true; preparar(); } });

    function trasDibujar(fn) {            // el mismo despachador que ejecutable.js, ayuda.js, cursos.js...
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
    }

    function preparar() {
        var nav = document.getElementById('main_nav');
        var toc = nav && nav.querySelector('.longTOC');
        if (!toc || !toc.querySelector('a')) { return; }

        var boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'indice-boton';
        window.libroIcono.poner(boton, 'indice', t('Índice'));
        boton.setAttribute('aria-expanded', 'false');

        var fondo = document.createElement('div');
        fondo.className = 'indice-fondo';

        var panel = document.createElement('nav');
        panel.className = 'indice-panel';
        panel.setAttribute('aria-label', t('Índice de la página'));
        var cabecera = document.createElement('div');
        cabecera.className = 'indice-cabecera';
        cabecera.innerHTML = '<span>' + t('Índice') + '</span><button type="button" class="indice-cerrar" aria-label="' + t('Cerrar') + '">×</button>';
        var copia = toc.cloneNode(true);
        copia.className = 'indice-lista';
        panel.append(cabecera, copia);
        document.body.append(fondo, panel, boton);

        var abrir = function (si) {
            document.documentElement.classList.toggle('indice-abierto', si);
            boton.setAttribute('aria-expanded', si ? 'true' : 'false');
        };
        boton.addEventListener('click', function () { abrir(!document.documentElement.classList.contains('indice-abierto')); });
        fondo.addEventListener('click', function () { abrir(false); });
        cabecera.querySelector('.indice-cerrar').addEventListener('click', function () { abrir(false); });
        copia.addEventListener('click', function (e) { if (e.target.closest('a')) { abrir(false); } });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { abrir(false); } });

        // El botón, solo mientras el índice lateral está oculto
        var actualizar = function () {
            var oculto = getComputedStyle(nav).display === 'none';
            boton.hidden = !oculto;
            if (!oculto) { abrir(false); }
        };
        actualizar();
        window.addEventListener('resize', actualizar);
    }
})();
