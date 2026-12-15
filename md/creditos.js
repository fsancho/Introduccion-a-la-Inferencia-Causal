/* =====================================================================
   creditos.js — el crédito visible de las imágenes de terceros
   (lo carga md/tema.js en todas las páginas)

   Los créditos están en el registro img/creditos.json; su parte pública,
   img/creditos.js (window.LIBRO_CREDITOS = {ruta desde la raíz: {autor, fuente,
   licencia, url_licencia}}), la genera herramientas/imagenes/generar_creditos.jl.
   Así las páginas no llevan los créditos escritos: si cambia el registro,
   cambian en todas.

   Tras dibujar la página, a cada imagen que esté en el registro le pone, en su
   esquina inferior derecha, una marca pequeña «i»; al pasar el ratón por ella (o
   al tocarla, o con el tabulador) se abre un globo con «Imagen: autor · licencia»
   (autor enlazado a la fuente, licencia a su texto; los enlaces se pueden pulsar).
   Así el crédito, que suele ser largo, no ensancha la leyenda ni la caja de las
   imágenes pequeñas. La imagen se envuelve en una caja con su anchura y su
   flotación, sin cambiar su tamaño ni su sitio. Al imprimir, el crédito sale
   debajo de la imagen, como texto.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var RAIZ = new URL('../', document.currentScript.src).href;       // la raíz del libro

    var hecho = false;
    trasDibujar(function () { if (!hecho) { hecho = true; empezar(); } });

    function trasDibujar(fn) {            // el mismo despachador que ejecutable.js, ayuda.js y cursos.js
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

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function empezar() {
        var imagenes = document.querySelectorAll('img');
        if (!imagenes.length) { return; }
        if (window.LIBRO_CREDITOS) { poner(imagenes); return; }
        var s = document.createElement('script');
        s.src = RAIZ + 'img/creditos.js';
        s.onload = function () { poner(document.querySelectorAll('img')); };
        document.head.append(s);
    }

    /** La ruta de la imagen desde la raíz del libro (la clave del registro), o null si está fuera. */
    function rutaDesdeRaiz(img) {
        var src = img.getAttribute('src');
        if (!src || /^(data:|https?:)/.test(src)) { return null; }
        var abs = new URL(src, document.baseURI).href.split(/[?#]/)[0];
        if (abs.indexOf(RAIZ) !== 0) { return null; }
        try { return decodeURIComponent(abs.slice(RAIZ.length)); } catch (e) { return abs.slice(RAIZ.length); }
    }

    function textoCredito(c) {
        var autor = c.autor || t('autor sin identificar');
        autor = c.fuente ? '<a href="' + esc(c.fuente) + '" target="_blank" rel="noopener">' + esc(autor) + '</a>' : esc(autor);
        var lic = c.licencia || t('licencia sin comprobar');
        // Solo la licencia corta (sin las explicaciones entre paréntesis del registro)
        lic = lic.replace(/\s*\(.*\)\s*$/, '') || lic;
        lic = c.url_licencia ? '<a href="' + esc(c.url_licencia) + '" target="_blank" rel="license noopener">' + esc(lic) + '</a>' : esc(lic);
        return t('Imagen: {autor} · {licencia}', {autor: autor, licencia: lic});
    }

    function poner(imagenes) {
        var creditos = window.LIBRO_CREDITOS || {};
        Array.prototype.forEach.call(imagenes, function (img) {
            if (img.dataset.credito) { return; }
            var ruta = rutaDesdeRaiz(img);
            var c = ruta && creditos[ruta];
            if (!c) { return; }
            img.dataset.credito = '1';

            // La marca «i» y su globo con el crédito
            var credito = document.createElement('span');
            credito.className = 'credito-imagen';
            credito.tabIndex = 0;
            credito.setAttribute('role', 'note');
            credito.setAttribute('aria-label', t('Créditos de la imagen'));
            credito.innerHTML = '<span class="credito-marca" aria-hidden="true">i</span>' +
                '<span class="credito-globo">' + textoCredito(c) + '</span>';
            // El globo se abre hacia el lado en el que hay sitio
            var orientar = function () {
                var r = credito.getBoundingClientRect();
                credito.classList.toggle('hacia-la-derecha', r.right < 300);
            };
            credito.addEventListener('mouseenter', orientar);
            credito.addEventListener('focus', orientar);

            // Envolver (el enlace de) la imagen en una caja con su anchura y su
            // flotación (si es una figura de markdeep, la flotación ya es de la figura)
            var figura = img.closest('.image');
            var pieza = img.parentElement && img.parentElement.tagName === 'A' ? img.parentElement : img;
            var caja = document.createElement('span');
            caja.className = 'imagen-creditada';
            var align = img.getAttribute('align');
            if (figura) {
                img.removeAttribute('align');
            } else if (align === 'right' || align === 'left') {
                caja.classList.add(align === 'right' ? 'a-la-derecha' : 'a-la-izquierda');
                img.removeAttribute('align');
            }
            var ancho = img.getAttribute('width');
            if (ancho) {
                if (/%$/.test(ancho)) {           // un % del texto: lo toma la caja; la imagen la llena
                    caja.style.width = ancho;
                    img.setAttribute('width', '100%');
                } else {
                    caja.style.width = /^\d+$/.test(ancho) ? ancho + 'px' : ancho;
                }
            }
            pieza.before(caja);
            caja.append(pieza, credito);
            requestAnimationFrame(orientar);
        });
    }
})();
