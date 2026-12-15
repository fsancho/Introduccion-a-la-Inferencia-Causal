/* =====================================================================
   plegables.js — los bloques de código plegados
   (lo carga md/tema.js en todas las páginas; solo actúa donde hace falta)

   En los temas, un bloque de código largo se escribe plegado:

       !!!code:# Julia
          <details>
          Explicación del código...
          ~~~~Julia
          ...

   (un <details> sin <summary>, así que el navegador escribía «Detalles»).
   Este script lo convierte en un bloque que se abre y se cierra entero:

     - cerrado, es una franja con su título y, en gris y en una línea, el
       principio de su explicación como avance; pulsar en CUALQUIER parte de
       la franja lo abre;
     - abierto, se cierra pulsando en su cabecera (el título): el contenido
       se puede seleccionar, ejecutar o pulsar sin cerrarlo sin querer.

   Los <details> que tienen su propio <summary> (en otras partes) no se tocan.
   Estilos: sección 9 de newsmag2.css (.code.plegable).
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

    /** El principio de la explicación: el texto del <details> anterior al primer código. */
    function avance(detalles) {
        var texto = '';
        for (var n = detalles.firstChild; n && texto.length < 300; n = n.nextSibling) {
            if (n.nodeType === 1 && n.matches('pre, .linenumbers, .live, .listing, table, details')) { break; }
            texto += ' ' + (n.textContent || '');
        }
        texto = texto.replace(/\s+/g, ' ').trim();
        return texto;
    }

    function preparar() {
        document.querySelectorAll('.admonition.code').forEach(function (bloque) {
            var detalles = null;
            for (var i = 0; i < bloque.children.length; i++) {
                var h = bloque.children[i];
                if (h.tagName === 'DETAILS' && !h.querySelector(':scope > summary')) { detalles = h; break; }
            }
            if (!detalles) { return; }
            var titulo = bloque.querySelector(':scope > .admonition-title');

            // Un <summary> propio (en lugar del «Detalles» del navegador) con el avance
            var resumen = document.createElement('summary');
            resumen.className = 'plegable-avance';
            resumen.textContent = avance(detalles) || t('Ver el código');
            detalles.prepend(resumen);

            bloque.classList.add('plegable');
            // Los párrafos vacíos que markdeep deja entre el título y el <details> sobran
            Array.prototype.forEach.call(bloque.children, function (h) {
                if (h.tagName === 'P' && !h.children.length && !h.textContent.trim()) { h.classList.add('vacio'); }
            });
            var abrir = function (si) {
                detalles.open = si;
                bloque.classList.toggle('abierto', si);
                if (titulo) { titulo.setAttribute('aria-expanded', si ? 'true' : 'false'); }
            };
            abrir(detalles.open);
            if (titulo) {
                var flecha = document.createElement('span');
                flecha.className = 'plegable-flecha';
                flecha.setAttribute('aria-hidden', 'true');
                flecha.textContent = '▸';
                titulo.append(flecha);
                titulo.setAttribute('role', 'button');
                titulo.setAttribute('tabindex', '0');
                titulo.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(!detalles.open); }
                });
            }
            // El <summary> lo gestiona este script (si no, el navegador lo abriría y cerraría por su cuenta)
            resumen.addEventListener('click', function (e) { e.preventDefault(); });

            bloque.addEventListener('click', function (e) {
                if (window.getSelection && String(window.getSelection()).length > 0) { return; }   // seleccionando texto
                if (!detalles.open) {                              // cerrado: cualquier parte lo abre
                    if (e.target.closest('a')) { return; }
                    abrir(true);
                } else if (titulo && titulo.contains(e.target) && !e.target.closest('a, button')) {
                    abrir(false);                                  // abierto: solo la cabecera lo cierra
                }
            });
        });
    }
})();
