/* =====================================================================
   anotaciones.js — ANOTACIONES PÚBLICAS Y DE GRUPO, con Hypothesis (https://web.hypothes.is/: abierto, gratuito, del
   estándar Web Annotation del W3C). PLAN.md §10.3. Lo carga md/tema.js en las páginas del códice.

   No las hacemos nosotros (necesitarían cuentas, un servidor y moderación): las pone Hypothesis, que es un servicio
   EXTERNO. Por eso:
     - solo si el códice lo activa: libro.toml, [anotaciones] hypothesis = "sí" (→ LIBRO.hypothesis, en md/tema.js);
     - y solo si el LECTOR lo acepta: el botón «Anotaciones» de la barra explica qué es y no carga nada de fuera
       hasta que el lector dice que sí; desde entonces se carga en todas las páginas del códice (lo recuerda el almacén
       del lector, md/almacen.js, módulo 'hypothesis'), hasta que lo desactiva (Hypothesis no se puede descargar de una
       página: se vuelve a abrir sin él).
   Las notas y los subrayados propios del lector (md/notas.js, md/subrayados.js) NO pasan por Hypothesis.

   GRUPOS: un curso puede tener el suyo (curso.json, "hypothesis_grupo": el identificador del grupo, el que va en su
   enlace de invitación, https://hypothes.is/groups/<identificador>/<nombre>). Quien llega al códice desde la página de
   ese curso (md/cursos.js lo apunta en sessionStorage) abre Hypothesis en ese grupo: las anotaciones de la asignatura.
   Hypothesis no tiene una opción documentada para elegir el grupo: se usa la de sus enlaces compartidos, la dirección
   «#annotations:group:<id>», que se pone un momento al cargarlo y se quita después.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen, L = window.LIBRO || {};
    if (!A || window.PAGINA_DEL_SISTEMA || !L.hypothesis) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var EMBED = 'https://hypothes.is/embed.js';
    var RAIZ = new URL('../', document.currentScript.src).href;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function activo() { return !!(A.leer('hypothesis', {}) || {}).activo; }
    function curso() {
        try { var c = JSON.parse(sessionStorage.getItem('libro-curso') || 'null'); return c && c.grupo ? c : null; }
        catch (e) { return null; }
    }

    // ── Cargar Hypothesis ────────────────────────────────────────────────────────
    var cargado = false;
    function cargar(abrirPanel) {
        if (cargado) { return; }
        cargado = true;
        var acento = getComputedStyle(document.documentElement).getPropertyValue('--acento').trim();
        window.hypothesisConfig = function () {
            var c = {openSidebar: !!abrirPanel, showHighlights: true};
            if (/^#[0-9a-f]{3,8}$/i.test(acento)) { c.branding = {accentColor: acento, ctaBackgroundColor: acento}; }
            return c;
        };
        // el grupo del curso: la dirección de los enlaces de Hypothesis, solo mientras arranca
        var c = curso(), hashAntes = location.hash;
        if (c && /^[A-Za-z0-9]+$/.test(c.grupo)) {
            history.replaceState(null, '', location.pathname + location.search + '#annotations:group:' + c.grupo);
            var devolver = function () {
                if (/^#annotations:/.test(location.hash)) { history.replaceState(null, '', location.pathname + location.search + hashAntes); }
            };
            document.body.addEventListener('hypothesis:layoutchange', devolver, {once: true});
            setTimeout(devolver, 8000);
        }
        // su globo de selección («Annotate», «Highlight») sale debajo del trozo: el del asistente y las notas, encima
        window.libroGloboArriba = true;
        // su panel, a la derecha, taparía los botones de la barra de arriba: se apartan lo que ocupe
        document.body.addEventListener('hypothesis:layoutchange', function (ev) {
            var l = ev.detail && ev.detail.sidebarLayout, b = A.barra && A.barra();
            if (!l || !b) { return; }
            // (Hypothesis ya estrecha la página para su panel; la barra de arriba puede quedar en parte debajo de él:
            //  los botones se apartan lo que tape, y el título se centra en lo que queda a la vista)
            var cab = document.getElementById('site_header');
            if (!cab) { return; }
            cab.style.paddingRight = '';
            var ancho = l.expanded ? l.width : (l.toolbarWidth || 40);
            var tapa = Math.max(0, Math.round(cab.getBoundingClientRect().right - (document.documentElement.clientWidth - ancho)));
            b.style.right = (16 + tapa) + 'px';
            cab.style.paddingRight = tapa ? tapa + 'px' : '';
            A.ajustarBarra();
        });
        var s = document.createElement('script');
        s.src = EMBED; s.async = true;
        s.onerror = function () { cargado = false; avisoFallo = true; pintar(); };
        document.head.appendChild(s);
        pintar();
    }
    var avisoFallo = false;

    // ── El botón y su explicación ───────────────────────────────────────────────
    var boton = null, dialogo = null;
    function ponerBoton() {
        if (boton || !A.barra) { return; }
        boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'lector-boton anotaciones-boton';
        boton.addEventListener('click', abrir);
        A.barra().insertBefore(boton, A.barra().firstChild);
        pintar();
    }
    function pintar() {
        if (!boton) { return; }
        boton.innerHTML = window.libroIcono('globo') + '<span class="lector-texto">' + esc(t('Anotaciones')) + '</span>';
        boton.title = activo() ? t('Anotaciones públicas y de grupo (Hypothesis): activadas') : t('Anotaciones públicas y de grupo, con Hypothesis');
        boton.classList.toggle('activo', activo());
    }

    function abrir() {
        if (!dialogo) {
            dialogo = document.createElement('dialog');
            dialogo.className = 'cuaderno-dialogo anotaciones-dialogo';      // (el aspecto del de «Mi cuaderno»)
            dialogo.addEventListener('click', function (ev) {
                if (ev.target === dialogo) { dialogo.close(); return; }
                var b = ev.target.closest('[data-a]');
                if (!b) { return; }
                var a = b.getAttribute('data-a');
                if (a === 'cerrar') { dialogo.close(); }
                else if (a === 'activar') { A.guardar('hypothesis', {activo: true}); dialogo.close(); cargar(true); }
                else if (a === 'desactivar') { A.guardar('hypothesis', {activo: false}); location.reload(); }
            });
            document.body.appendChild(dialogo);
        }
        var c = curso(), h = [];
        h.push('<button type="button" class="cuaderno-cerrar" data-a="cerrar" title="' + esc(t('Cerrar')) + '">×</button>');
        h.push('<h2 class="cuaderno-h">' + window.libroIcono('globo') + esc(t('Anotaciones públicas y de grupo')) + '</h2>');
        h.push('<p>' + esc(t('Con Hypothesis, un servicio abierto y gratuito, puedes anotar el texto y leer y responder lo que anotan otros lectores: en público o en un grupo (por ejemplo, el de tu asignatura). Para escribir hace falta una cuenta suya; para leer, no.')) + '</p>');
        if (c) { h.push('<p class="cuaderno-ok">' + esc(t('Vienes del curso «{curso}»: se abrirán las anotaciones de su grupo.', {curso: c.corto || c.id})) + '</p>'); }
        h.push('<p class="cuaderno-nota">' + esc(t('Hypothesis es un servicio externo (hypothes.is): al activarlo, se carga su programa en las páginas de este códice y lo que anotes allí se guarda en sus servidores, con su política de privacidad. Tus notas y subrayados de «Mis notas» no se le envían: siguen solo en tu ordenador.')) + '</p>');
        if (avisoFallo) { h.push('<p class="cuaderno-error">' + esc(t('No se ha podido cargar Hypothesis (¿sin conexión, o lo bloquea el navegador?).')) + '</p>'); }
        if (activo()) {
            h.push('<p>✓ ' + esc(t('Activadas en este navegador: el panel de Hypothesis está a la derecha de la página.')) + '</p>');
            h.push('<div class="cuaderno-acciones"><button type="button" data-a="desactivar">' + esc(t('Desactivarlas')) + '</button></div>');
        } else {
            h.push('<div class="cuaderno-acciones"><button type="button" data-a="activar">' + esc(t('Activarlas')) + '</button>' +
                   '<button type="button" data-a="cerrar">' + esc(t('Ahora no')) + '</button></div>');
        }
        dialogo.innerHTML = h.join('');
        if (!document.querySelector('link[href$="md/cuaderno.css"]')) {
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = RAIZ + 'md/cuaderno.css'; document.head.appendChild(l);
        }
        if (!dialogo.open) { dialogo.showModal(); }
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
            ponerBoton();
            // (ya aceptadas: tras dibujar las fórmulas, que Hypothesis ancla sobre el texto ya dibujado)
            if (activo()) { setTimeout(function () { cargar(false); }, 1500); }
        });
    });
})();
