/* =====================================================================
   incrustados.js — una página web dentro de la página, que se carga al pulsar
   (lo carga md/tema.js en todas las páginas; solo actúa donde hace falta)

   Para una página aparte que el lector puede USAR sin salir del capítulo: un simulador exportado, una
   aplicación, una demostración. No se carga sola (puede pesar mucho y tardar en arrancar): primero se ve
   un cartel con un botón, y al pulsarlo se crea el <iframe>.

       <div class="incrustado" data-src="modelos/fuego.html" data-boton="Ejecutar el modelo" data-sobre-imagen></div>

   (en UNA línea: markdeep no reconoce una etiqueta partida en dos)

     - data-src: la página (ruta relativa al capítulo, o una URL).
     - data-sobre-imagen: el incrustado ocupa el sitio de la primera imagen que lo sigue, DENTRO de su
       figura (conserva su leyenda, su número y sus citas), y esa imagen es el cartel. Sin JavaScript (o
       al imprimir) se sigue viendo la imagen. Sin este atributo, el cartel es una franja con el botón.
     - data-boton: el texto del botón (por omisión, «Abrir aquí»).
     - data-titulo: el título del iframe (para los lectores de pantalla) y del enlace «en otra pestaña».
     - data-alto: el alto inicial del iframe en px (por omisión, 480).
     - data-nota: una línea en gris bajo el iframe (p. ej. de qué es o su licencia).

   ALTO: si la página incrustada avisa de su alto con
       parent.postMessage({alto: <px>}, '*')
   (al cargar y cada vez que cambie), el iframe se ajusta y no hay barra de desplazamiento. Se atiende
   cualquier mensaje con un número en `alto` que venga de ESE iframe (se compara su contentWindow), así
   que valen otros formatos que lo lleven, como {nlw: 'alto', alto, fichero}. Si no avisa, se queda
   con data-alto y se desplaza por dentro.
   Estilos: newsmag2.css, sección «Incrustados».
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var hecho = false;
    trasDibujar(function () { if (!hecho) { hecho = true; preparar(); } });
    window.incrustados = {preparar: preparar};

    function trasDibujar(fn) {            // el mismo despachador que ejecutable.js, ayuda.js, plegables.js...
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

    // los altos que avisan las páginas incrustadas (un solo escuchador para todas)
    var escuchando = false;
    function escuchar() {
        if (escuchando) { return; }
        escuchando = true;
        window.addEventListener('message', function (e) {
            var alto = e.data && typeof e.data === 'object' ? Number(e.data.alto) : NaN;
            if (!(alto > 0)) { return; }
            var marcos = document.querySelectorAll('.incrustado iframe');
            for (var i = 0; i < marcos.length; i++) {
                if (marcos[i].contentWindow === e.source) { marcos[i].style.height = Math.ceil(alto) + 'px'; }
            }
        });
    }

    function preparar() {
        var divs = document.querySelectorAll('div.incrustado[data-src]');
        for (var i = 0; i < divs.length; i++) { montar(divs[i]); }
    }

    /** La primera imagen que sigue al div en la página (para data-sobre-imagen). */
    function imagenSiguiente(div) {
        var imgs = document.querySelectorAll('img');
        for (var i = 0; i < imgs.length; i++) {
            if (div.compareDocumentPosition(imgs[i]) & Node.DOCUMENT_POSITION_FOLLOWING) { return imgs[i]; }
        }
        return null;
    }

    function montar(div) {
        if (div.dataset.montado) { return; }
        div.dataset.montado = '1';
        var src = div.getAttribute('data-src');
        var titulo = div.getAttribute('data-titulo') || '';
        var cartel = document.createElement('div');
        cartel.className = 'incrustado-cartel';

        if (div.hasAttribute('data-sobre-imagen')) {
            var img = imagenSiguiente(div);
            if (img) {
                // markdeep envuelve la imagen en un enlace a su fichero: se mueve el enlace entero y se
                // anula (si no, pulsar el cartel abriría la imagen)
                var sitio = img.parentNode.tagName === 'A' ? img.parentNode : img;
                sitio.parentNode.replaceChild(div, sitio);
                var copia = img.cloneNode(true);
                copia.removeAttribute('width');
                copia.style.width = '100%';
                copia.style.height = 'auto';
                cartel.appendChild(copia);
                cartel.classList.add('con-imagen');
            }
        }
        var boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'incrustado-boton';
        // (el icono ya lo pone la página: sin el ▶ que traiga el rótulo del autor)
        window.libroIcono.poner(boton, 'ejecutar', (div.getAttribute('data-boton') || t('Abrir aquí')).replace(/^\s*▶\s*/, ''));
        if (titulo) { boton.title = titulo; }
        cartel.appendChild(boton);
        div.appendChild(cartel);

        cartel.addEventListener('click', function (e) {
            e.preventDefault();
            abrir(div, src, titulo);
        });
    }

    function abrir(div, src, titulo) {
        escuchar();
        var marco = document.createElement('iframe');
        marco.src = src;
        marco.title = titulo || src;
        marco.style.height = (parseInt(div.getAttribute('data-alto'), 10) || 480) + 'px';
        var ancho = div.getBoundingClientRect().width;     // el del cartel
        div.innerHTML = '';
        div.classList.add('abierto');
        div.appendChild(marco);
        // Dentro de una figura con leyenda, markdeep ajusta la figura a su contenido: sin el cartel, encogería
        // hasta el ancho por omisión de un iframe (300 px). Se queda con el que tenía el cartel.
        if (ancho > 0 && div.getBoundingClientRect().width < ancho - 1) { div.style.width = Math.round(ancho) + 'px'; }
        var pie = document.createElement('div');
        pie.className = 'incrustado-pie';
        var nota = div.getAttribute('data-nota');
        if (nota) { pie.appendChild(document.createTextNode(nota + ' · ')); }
        var a = document.createElement('a');
        a.href = src; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = t('abrir en otra pestaña');
        pie.appendChild(a);
        div.appendChild(pie);
    }
})();
