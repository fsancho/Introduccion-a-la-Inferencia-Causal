if (!window.libroSistemaCargado) { window.libroSistemaCargado = true;
/* idioma.js */
try {
// =====================================================================
// idioma.js — los textos que el sistema pone en las páginas, en el IDIOMA DEL CÓDICE (diseno/PLAN_IDIOMAS.md, en el
// repositorio del sistema)
//
// Lo carga tema.js antes que ningún otro script. El idioma es el de libro.toml ([libro] idioma, que llega en
// window.LIBRO.idioma); si no, el lang de la página; si no, español. Para probar o previsualizar otro: ?idioma=en en la
// dirección de la página, o <script>codiceIdioma = 'en';</script> antes de tema.js.
//
// En los scripts del sistema, cada texto visible pasa por t(), con el texto EN ESPAÑOL como clave:
//     var t = CODICE_IDIOMA.t, tn = CODICE_IDIOMA.tn;
//     t('Ejecutar')                                  → «Run», con el catálogo inglés
//     t('Línea {n} de {total}', {n: 3, total: 9})    → los huecos {nombre}, con sus datos
//     tn(k, '{n} bloque', '{n} bloques')             → singular o plural (la clave es el plural)
// El primer argumento es SIEMPRE un texto literal (no una variable ni una suma): así la comprobación de traducciones
// encuentra todos los textos leyendo el código. Puede llevar HTML; el catálogo lo repite.
//
// Los CATÁLOGOS, uno por idioma: md/idiomas/<código>.js. El español no tiene (es el texto de origen). Cada catálogo es
// un objeto JSON (comillas dobles, sin comas al final) dentro de una línea de JavaScript, para que lo lea también Julia:
//     (window.CODICE_TRADUCCIONES ||= {})["en"] = { "Ejecutar": "Run", "{n} bloques": {"one": "{n} block", "other": "{n} blocks"} };
// Un texto sin traducir sale en español: la página funciona igual, y la comprobación lo avisa.
//
// En una página HTML con texto fijo (las del servidor o del panel, no las de markdeep): cada elemento con el atributo
// data-t se traduce entero al cargar, con su contenido (el HTML, con los espacios seguidos y los saltos de línea
// juntados en uno, sin los de los extremos) como clave; data-t-title, data-t-placeholder… traducen ese atributo.
// La comprobación también los encuentra.
// =====================================================================
(function () {
    'use strict';
    var IDIOMA_ORIGEN = 'es';
    // (el de la página, si lo dice: <meta charset="utf-8" lang="en"> en la primera línea, o <html lang>)
    function langDeLaPagina() {
        var m = document.querySelector('meta[lang]');
        return (m && m.getAttribute('lang')) || document.documentElement.getAttribute('lang') || '';
    }
    var enLaDireccion = '';
    try { enLaDireccion = new URLSearchParams(location.search).get('idioma') || ''; } catch (e) { /* (sin URLSearchParams) */ }
    var pedido = enLaDireccion || window.codiceIdioma || (window.LIBRO && window.LIBRO.idioma) || langDeLaPagina() ||
                 IDIOMA_ORIGEN;
    var codigo = String(pedido).toLowerCase().split(/[-_]/)[0] || IDIOMA_ORIGEN;

    // (?idioma=: la página entera, como si fuera de ese idioma; también los textos que pone markdeep, «Figure»…, que
    //  los elige por el lang de la página)
    if (enLaDireccion) {
        var meta = document.querySelector('meta[lang]');
        if (meta) { meta.setAttribute('lang', codigo); }
        document.documentElement.setAttribute('lang', codigo);
    }

    var catalogos = window.CODICE_TRADUCCIONES = window.CODICE_TRADUCCIONES || {};
    if (codigo !== IDIOMA_ORIGEN && !catalogos[codigo] && document.currentScript && !window.libroScripts) {
        // (en las páginas del códice, el catálogo lo trae antes el cargador de tema.js)
        // (síncrono, como los demás scripts de tema.js: así está antes de que se dibuje nada. Por omisión, el catálogo
        //  del LECTOR, md/idiomas/; una página del autor —el panel, el Scriptorium— pide los suyos con
        //  window.codiceCatalogos = ['/carpeta/idiomas/', …], antes de este script: se juntan, y gana el último)
        var carpetas = window.codiceCatalogos || [document.currentScript.src.replace(/[^/]*$/, 'idiomas/')];
        carpetas.forEach(function (c, i) {
            if (i > 0) {   // (cada catálogo REEMPLAZA el objeto del idioma: se guarda el anterior para juntarlos)
                document.write('<script>(window.CODICE_ANTERIOR ||= []).push(window.CODICE_TRADUCCIONES[' +
                               JSON.stringify(codigo) + '] || {});<\/script>');
            }
            document.write('<script src="' + c + codigo + '.js"><\/script>');
            if (i > 0) {
                document.write('<script>window.CODICE_TRADUCCIONES[' + JSON.stringify(codigo) + '] = Object.assign(' +
                               'window.CODICE_ANTERIOR.pop(), window.CODICE_TRADUCCIONES[' + JSON.stringify(codigo) +
                               '] || {});<\/script>');
            }
        });
    }

    function rellenar(s, datos) {
        if (!datos) { return s; }
        return String(s).replace(/\{(\w+)\}/g, function (m, k) {
            return Object.prototype.hasOwnProperty.call(datos, k) ? datos[k] : m;
        });
    }
    function buscar(texto) {
        var c = catalogos[codigo];
        return c && Object.prototype.hasOwnProperty.call(c, texto) ? c[texto] : undefined;
    }
    var reglas = null;
    function forma(v, n) {            // (de una traducción con formas de plural, la que toca a n)
        try { reglas = reglas || new Intl.PluralRules(codigo); } catch (e) { reglas = {select: function (x) { return x === 1 ? 'one' : 'other'; }}; }
        return v[reglas.select(n)] || v.other || v.one;
    }
    function t(texto, datos) {
        var v = buscar(texto);
        if (v && typeof v === 'object') { v = v.other || v.one; }
        return rellenar(typeof v === 'string' && v ? v : texto, datos);
    }
    function tn(n, uno, varios, datos) {
        var d = Object.assign({n: n}, datos || {});
        var v = buscar(varios);
        if (v && typeof v === 'object') { return rellenar(forma(v, n), d); }
        if (typeof v === 'string' && v) { return rellenar(v, d); }
        return rellenar(n === 1 ? uno : varios, d);
    }

    // (con el cargador de tema.js, este script puede llegar con la página ya leída)
    function alLeerse(f) { if (document.readyState !== 'loading') { f(); } else { document.addEventListener('DOMContentLoaded', f); } }

    // Los textos que ponen las HOJAS DE ESTILO (content: …): variables CSS --t-…, con su traducción, en cuanto está
    // el catálogo (las hojas los usan con su texto en español detrás: content: var(--t-salida, "salida"))
    if (codigo !== IDIOMA_ORIGEN) {
        alLeerse(function () {
            var css = {'--t-avanzado': t('avanzado'), '--t-salida': t('salida'), '--t-texto-generado': t('texto generado')};
            var st = document.createElement('style');
            st.id = 'textos-idioma';
            st.textContent = ':root { ' + Object.keys(css).map(function (k) {
                return k + ': ' + JSON.stringify(css[k]) + ';';
            }).join(' ') + ' }';
            document.head.appendChild(st);
        });
    }

    // (los elementos data-t de una página HTML fija: ver arriba)
    var clave = function (s) { return String(s).replace(/\s+/g, ' ').trim(); };
    function traducirPagina(raiz) {
        if (codigo === IDIOMA_ORIGEN) { return; }
        // (cada elemento, una sola vez: se le quita la marca al traducirlo, así que llamarla de nuevo —p. ej., un script
        // que traduce la página antes de conectar sus controles, y luego DOMContentLoaded— no rehace nada)
        (raiz || document).querySelectorAll('[data-t]').forEach(function (e) {
            e.removeAttribute('data-t');
            e.innerHTML = t(clave(e.innerHTML));
        });
        (raiz || document).querySelectorAll('*').forEach(function (e) {
            Array.prototype.slice.call(e.attributes).forEach(function (a) {
                if (a.name.indexOf('data-t-') === 0) {
                    var nombre = a.name.slice(7);
                    e.removeAttribute(a.name);
                    if (e.hasAttribute(nombre)) { e.setAttribute(nombre, t(clave(e.getAttribute(nombre)))); }
                }
            });
        });
        if (document.documentElement.lang) { document.documentElement.lang = codigo; }
    }
    if (document.querySelector && codigo !== IDIOMA_ORIGEN) {
        alLeerse(function () {
            if (document.querySelector('[data-t]') || document.querySelector('[data-t-title], [data-t-placeholder], [data-t-aria-label]')) {
                traducirPagina();
            }
        });
    }

    window.CODICE_IDIOMA = {
        traducirPagina: traducirPagina,
        codigo: codigo,                // 'es', 'en'… (para Intl: toLocaleString(CODICE_IDIOMA.codigo))
        origen: codigo === IDIOMA_ORIGEN,
        t: t,
        tn: tn
    };
})();

} catch (e) { console.error(e); }
/* iconos.js */
try {
// =====================================================================
// iconos.js — los ICONOS DE LÍNEA de las herramientas del lector (la barra de arriba, las ventanas, los botones del
// código, las piezas, el mapa)
//
// Un solo juego, dibujado aquí: trazo fino, sin relleno y del color del texto que acompañan, para que no desentonen con
// el estilo sobrio de las páginas (los emojis traen sus colores, distintos en cada sistema). Nada de emojis en lo que
// el sistema pone en las páginas: si falta un icono, se añade a DIBUJOS (caja de 16 × 16).
//
//   libroIcono('cuaderno')                       → el <svg>, como texto HTML (con su hueco para el texto que sigue;
//                                                  libroIcono('cuaderno', true), si va solo)
//   libroIcono.poner(nodo, 'cuaderno', texto)    pone en el nodo el icono y su texto (sin texto, solo el icono)
//
// Los signos tipográficos (✓ ✗ → ← ↗ ▸) no son iconos: van en el texto. El tamaño y el grosor, en .ico (abajo).
// Lo carga md/tema.js, detrás de idioma.js, y también Mapa/index.html.
// =====================================================================
(function () {
    'use strict';

    var DIBUJOS = {
        // la barra del lector
        repaso:    '<path d="M13 6.2A5.3 5.3 0 1 0 13.3 9.4"/><path d="M13.3 3v3.4H9.9"/>',
        cuaderno:  '<path d="M4 2.2h8.6v11.6H4z"/><path d="M6.2 2.2v11.6M2.8 5h2M2.8 8h2M2.8 11h2"/>',
        notas:     '<path d="M3 13l.7-2.8 7.4-7.4 2.1 2.1-7.4 7.4z"/><path d="M9.6 4.3l2.1 2.1"/>',
        globo:     '<path d="M2.5 3h11v7.6H7.4L4.6 13v-2.4H2.5z"/>',
        subrayar:  '<path d="M2.5 13.8h11"/><path d="M5 10.8l5.6-7 2.2 1.8-5.6 7-2.6.5z"/>',
        // el asistente
        pregunta:  '<path d="M5.6 5.9a2.4 2.4 0 1 1 3.5 2.2c-.8.4-1.1.8-1.1 1.7"/><path d="M8 12.2v.1"/>',
        pluma:     '<path d="M2.6 13.4C5 8.300 8.400 4.200 13.400 2.600c-.6 4.600-3.400 7.600-8.200 8.200"/><path d="M8.600 7.400l-3.400 3.400"/>',
        candado:   '<path d="M3.600 7.200h8.800v6.200H3.600z"/><path d="M5.400 7.200V5a2.600 2.600 0 0 1 5.200 0v2.200"/>',
        copiar:    '<path d="M5.600 5.600h7.600v7.800H5.600z"/><path d="M10.400 5.600V2.600H2.800v7.800h2.800"/>',
        bajar:     '<path d="M8 2.400v7.800M4.800 7.200L8 10.400l3.200-3.200"/><path d="M2.800 13.400h10.400"/>',
        brujula:   '<circle cx="8" cy="8" r="5.700"/><path d="M10.400 5.600L9 9l-3.400 1.400L7 7z"/>',
        // el código
        ejecutar:  '<path d="M4.800 3l7.600 5-7.600 5z"/>',
        atras:     '<path d="M11.200 3L3.600 8l7.600 5z"/>',
        detener:   '<path d="M4 4h8v8H4z"/>',
        pausa:     '<path d="M5.400 3.200v9.600M10.600 3.200v9.600"/>',
        inicio:    '<path d="M12.400 3L5.800 8l6.600 5zM3.600 3v10"/>',
        deshacer:  '<path d="M6 3L3 6l3 3"/><path d="M3 6h6.400a3.500 3.500 0 0 1 0 7H6"/>',
        reiniciar: '<path d="M3 6.200A5.300 5.300 0 1 1 2.700 9.400"/><path d="M2.700 3v3.400h3.400"/>',
        aviso:     '<path d="M8 2.600l6 10.800H2z"/><path d="M8 6.600v3.200M8 11.600v.1"/>',
        ayuda:     '<circle cx="8" cy="8" r="5.700"/><circle cx="8" cy="8" r="2.300"/><path d="M4 4l2.400 2.400M9.600 9.600L12 12M12 4L9.600 6.400M6.400 9.600L4 12"/>',
        bombilla:  '<path d="M6 10.800C6 9.400 4 8.600 4 6.300a4 4 0 0 1 8 0c0 2.300-2 3.100-2 4.500z"/><path d="M6.200 12.600h3.600M7 14.200h2"/>',
        mezclar:   '<path d="M2.400 4.600h2.400l5.400 6.800h3.200M2.400 11.400h2.400l1.500-1.900M8.600 6.500l1.600-1.900h3.200"/><path d="M11.800 2.800l1.800 1.800-1.800 1.800M11.800 9.600l1.800 1.800-1.800 1.800"/>',
        // la página y la portada
        indice:    '<path d="M2.800 4.400h10.400M2.800 8h10.400M2.800 11.600h10.400"/>',
        imprimir:  '<path d="M4.600 6V2.600h6.800V6M4.600 11.400H2.600V6h10.800v5.400h-2"/><path d="M4.600 9.400h6.800v4H4.600z"/>',
        citar:     '<path d="M6.600 4.200C4.600 4.800 3.400 6.400 3.400 8.800v2.800h3.200V8.400H3.600M12.600 4.200c-2 .6-3.200 2.200-3.200 4.600v2.800h3.200V8.400H9.600"/>',
        curso:     '<path d="M8 3.200l6.400 2.900L8 9 1.600 6.100z"/><path d="M4.200 7.400v3.500c2.200 1.700 5.400 1.700 7.600 0V7.400M14.400 6.100v4"/>',
        proyecto:  '<path d="M2.400 13.600h11.200L2.400 2.400z"/><path d="M5.200 10.800h2.400L5.200 8.400z"/>',
        ejercicio: '<path d="M3.600 2.400h8.800v11.200H3.600z"/><path d="M5.800 5.400h4.400M5.800 8h4.400M5.800 10.600h2.600"/>',
        // el mapa
        libro:     '<path d="M8 4.200C6.400 3 4.400 2.800 2.200 3v9.200c2.200-.2 4.200 0 5.800 1.200 1.600-1.200 3.600-1.400 5.800-1.200V3C11.600 2.800 9.600 3 8 4.200z"/><path d="M8 4.200v9.200"/>',
        grafo:     '<circle cx="8" cy="3.600" r="1.600"/><circle cx="3.600" cy="12" r="1.600"/><circle cx="12.400" cy="12" r="1.600"/><path d="M7.300 5.100l-3 5.500M8.700 5.100l3 5.500M5.200 12h5.600"/>',
        enlace:    '<path d="M6.800 9.200a2.500 2.500 0 0 0 3.600 0l2.200-2.200a2.550 2.550 0 0 0-3.600-3.600L8 4.400"/><path d="M9.200 6.800a2.500 2.500 0 0 0-3.600 0L3.400 9a2.550 2.550 0 0 0 3.600 3.600l1-1"/>',
        guardar:   '<path d="M4 2.400h8v11.200l-4-3-4 3z"/>',
        // la presentación
        cuadricula:'<path d="M2.600 3h4.600v4H2.600zM8.800 3h4.600v4H8.800zM2.600 9h4.600v4H2.600zM8.800 9h4.600v4H8.800z"/>',
        pantalla:  '<path d="M2.600 6V2.600H6M10 2.600h3.400V6M13.400 10v3.400H10M6 13.400H2.600V10"/>'
    };

    function icono(nombre, solo) {
        var d = DIBUJOS[nombre];
        if (!d) { console.error('md/iconos.js: no hay un icono «' + nombre + '»'); return ''; }
        return '<svg class="ico ico-' + nombre + (solo ? ' solo' : '') + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + d + '</svg>';
    }
    icono.poner = function (nodo, nombre, texto) {
        nodo.textContent = texto || '';
        nodo.insertAdjacentHTML('afterbegin', icono(nombre, !texto));
        return nodo;
    };
    window.libroIcono = icono;

    // (el estilo va aquí, y al principio de <head>, para que lo tengan todas las páginas y cualquier hoja lo pueda cambiar)
    var estilo = document.createElement('style');
    estilo.textContent = 'svg.ico { display: inline-block; flex: none; width: 1.05em; height: 1.05em; vertical-align: -.16em; margin: 0 .35em 0 0; ' +
        'fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }' +
        ' svg.ico.solo { margin-right: 0; }';
    document.head.insertBefore(estilo, document.head.firstChild);
})();

} catch (e) { console.error(e); }
/* markdeep-plus.js */
try {
/* =====================================================================
   markdeep-plus.js — numeración automática y referencias cruzadas
   del sistema de códices (se configura para cada libro con libro.toml)
   Se carga JUSTO ANTES de markdeep. En el libro lo carga el tema md/tema.js
   (Markdeep 2); a mano sería, en la primera línea:
       <meta charset="utf-8" lang="es"><script src="..\..\md\markdeep-plus.js"></script><script src="...markdeep2.min.js" markdeep="2"></script><plaintext>
   (También funciona con Markdeep 1, cargándolo justo antes de markdeep.min.js.)

   Funciona como preprocesador: reescribe el texto fuente de la página
   (los nodos de texto del <body>) antes de que markdeep lo lea, así que
   markdeep, MathJax, el índice y los estilos ven números normales.

   SINTAXIS
   --------
   Bloques numerados (cualquier tipo de bloque !!!):
       !!!side:#              nota al margen con el siguiente número
       !!!side:#etiqueta      ídem, y se puede citar por su etiqueta
       !!!ejercicio:#         → título "Ejercicio 3"
       !!!ejemplo:# Recorrido → título "Ejemplo 2: Recorrido"
       !!!def:#sat Satisfactibilidad
                              → título "Definición 4: Satisfactibilidad"
   Cada tipo lleva su propio contador. Los bloques sin '#' no cambian
   (lo ya escrito, como !!!side:5, sigue funcionando igual).

   Llamadas a notas al margen (dentro del texto):
       $^#$                   número de la última nota al margen
       $^{#etiqueta}$         número de la nota con esa etiqueta

   Notas en línea (lo más cómodo para notas de una frase), donde se citan:
       texto ^[contenido de la nota, con $fórmulas$ y [enlaces](url)] texto
   Se cambia por la llamada y la nota se escribe como bloque !!!side al acabar
   el párrafo (o el bloque !!! o la lista en la que está, que no se parten).
   También en el título de un bloque (!!!ejercicio:# Logaritmos ^[nota]), igual
   que $^#$ y $^{#etiqueta}$: la nota sale al acabar el bloque. Y en el título
   de una sección (## Título ^[nota]): la nota, a su altura; el ancla de la
   sección y los índices, sin el número de la llamada.

   Colocación: en pantallas anchas, cada nota sale del texto y se coloca en la
   columna de notas a la altura de su llamada, sin solaparse con la anterior
   (colocarNotas, al final). Así no ocupa sitio en el texto y el bloque !!!side
   puede escribirse antes o después del párrafo. En pantallas estrechas, cada
   nota queda dentro del texto, donde se escribe.

   Referencias a cualquier bloque etiquetado (con enlace):
       [[#etiqueta]]          → "Definición 4"
       [[##etiqueta]]         → "4" (solo el número)
   Una etiqueta inexistente se muestra en rojo (y se avisa en la consola).

   Las leyendas NATIVAS de markdeep también se pueden citar así:
       ~~~~Julia                    ![Figura [arbol]: Árbol DPLL](img/a.png)
       ...
       ~~~~
       [Listado [bfs]: Búsqueda en anchura]
       ... en el [[#bfs]] ...       → "Listado 1" (lo numera markdeep)
   (Escribe las leyendas con la palabra en español: Listado, Figura, Tabla,
   Diagrama. Las etiquetas nativas no deben contener espacios.)

   Citas bibliográficas, autor-año (21-11-2026; registro Bibliografia/referencias.json):
       [@sutton2018]                → (Sutton y Barto, 2018)
       [@sutton2018, ejemplo 6.6]   → (Sutton y Barto, 2018, ejemplo 6.6)
       [@watkins1989; @watkins1992] → (Watkins, 1989; Watkins y Dayan, 1992)
       {@sutton2018}                → Sutton y Barto (2018)          (en el texto)
       {@sutton2018, cap. 6}        → Sutton y Barto (2018, cap. 6)
   Aquí solo se marcan (<span class="cita">); md/referencias.js, tras dibujar, pone
   el texto, el enlace a la lista de referencias del capítulo y la referencia
   completa al pasar el ratón.

   No se toca nada dentro de bloques de código (~~~ o ```) ni de `código`.

   Pestañas (antes era una modificación propia de markdeep 1.18):
       :::tabs
          :::tab:Título 1
             contenido en markdown (sangrado)
          :::tab:Título 2
             contenido
   El bloque termina en la primera línea no vacía con menos de 3 espacios
   de sangría (más la del propio :::tabs, que puede ir sangrado dentro de un
   bloque !!!). Estilo en newsmag2.css (.md .tabs). Funciona con cualquier
   versión de markdeep. Con `:::tabs sincronizadas`, el bloque va SINCRONIZADO:
   elegir una pestaña (p. ej. «Julia») elige la del mismo título en los demás
   bloques sincronizados de la página, y el navegador lo recuerda en las demás
   páginas (para elegir una vez, p. ej., el lenguaje de los fragmentos de
   código). Sin esa palabra, cada bloque es independiente.

   OPCIONES (opcionales, antes de cargar este script):
       <script>markdeepPlusOptions = {
           reiniciar: 1,        // reinicia los contadores en cada '#' (1) o '##' (2)
           prefijoSeccion: false, // true → "Ejercicio 2.3" (sección.número)
           nombres: { ejercicio: 'Ej.' },  // cambia el nombre de un tipo
           calendarios: false   // true → deja que markdeep haga calendarios ("schedule")
       };</script>

   Calendarios: markdeep convierte en un calendario dos o más párrafos seguidos
   cuya primera línea tiene un año y luego «: » (p. ej. «…en 2020 … [@x]: un…»).
   Salvo con calendarios: true, ese espacio se cambia por &nbsp; para evitarlo.
   ===================================================================== */

(function () {
'use strict';

function procesar() {
    'use strict';

    var opciones = window.markdeepPlusOptions || {};
    var t = window.CODICE_IDIOMA ? window.CODICE_IDIOMA.t : function (s) { return s; };   // (md/idioma.js)

    // Nombre que se muestra para cada tipo de bloque numerado.
    // Un tipo no listado usa su propio nombre con mayúscula inicial.
    var NOMBRES = {
        side: '',               // las notas al margen muestran solo el número
        ejercicio: t('Ejercicio'),
        ejemplo: t('Ejemplo'),
        def: t('Definición'),
        teorema: t('Teorema'),
        lema: t('Lema'),
        proposicion: t('Proposición'),
        corolario: t('Corolario'),
        principio: t('Principio'),
        observacion: t('Observación'),
        alg: t('Algoritmo'),
        demo: t('Demostración'),
        note: t('Nota'),
        att: t('Atención'),
        code: t('Código')
    };
    // Los tipos con su nombre en INGLÉS (!!!theorem, !!!exercise…: diseno/PLAN_IDIOMAS.md, fase 1) son ALIAS del de
    // siempre: la pasada A los cambia por él antes que nada, así que lo demás (contadores, clases, colores) no cambia.
    // COPIA de ALIAS_BLOQUES de herramientas/comun/Comun.jl: si cambia, en los dos (y en el editor, escribir.html).
    var ALIAS_BLOQUES = { definition: 'def', theorem: 'teorema', lemma: 'lema', proposition: 'proposicion',
                          corollary: 'corolario', principle: 'principio', remark: 'observacion', algorithm: 'alg',
                          example: 'ejemplo', exercise: 'ejercicio', proof: 'demo', advanced: 'avanzado' };
    var nombresUsuario = opciones.nombres || {};
    for (var k in nombresUsuario) { NOMBRES[k.toLowerCase()] = nombresUsuario[k]; }

    // Tipos que son ENUNCIADOS FORMALES: su título numerado se escribe como en los libros
    // (ver la sección 7 de newsmag2.css), no como «Definición 4: Satisfactibilidad»
    var FORMALES = { def: 1, teorema: 1, lema: 1, proposicion: 1, corolario: 1, principio: 1, observacion: 1, alg: 1,
                     ejemplo: 1, demo: 1 };
    // Una página puede añadir otros: markdeepPlusOptions = {formales: ['ejercicio']} (la hoja de
    // ejercicios: «Ej. 3 (Título).» en línea con el enunciado, sin caja)
    (opciones.formales || []).forEach(function (t) { FORMALES[String(t).toLowerCase()] = 1; });

    function nombreDe(tipo) {
        if (NOMBRES.hasOwnProperty(tipo)) { return NOMBRES[tipo]; }
        return tipo.charAt(0).toUpperCase() + tipo.slice(1);
    }

    // Caracteres válidos en una etiqueta (letras con tilde incluidas)
    var ETIQ = '[A-Za-z0-9_:\\-\\u00C0-\\u024F]+';
    var RE_BLOQUE    = new RegExp('^!!![ \\t]*([A-Za-z][\\w-]*)[ \\t]*:[ \\t]*#(' + ETIQ + ')?[ \\t]*(.*)$');
    var RE_DEMO      = /^([ \t]*)!!![ \t]*(demo)[ \t]*:?[ \t]*$/i;
    var RE_TITULO    = /^(#{1,6})[ \t]+\S/;
    var RE_AVANZADO  = /[ \t]*\{(?:avanzad[oa]|advanced)\}[ \t]*$/i;     // la marca de nivel al final de un título
    var RE_PASOS     = /[ \t]*\{(?:pasos|steps)\}[ \t]*$/i;               // una diapositiva paso a paso (md/presentacion.js)
    var RE_VALLA     = /^[ \t]*(~{3,}|`{3,})/;
    // (con los espacios de delante: la llamada va pegada a la palabra)
    var RE_NOTA_ULT  = /[ \t]*\$\^\{?#\}?\$/g;
    var RE_NOTA_ETIQ = new RegExp('[ \\t]*\\$\\^\\{?#(' + ETIQ + ')\\}?\\$', 'g');
    var RE_REF       = new RegExp('\\[\\[(#{1,2})(' + ETIQ + ')\\]\\]', 'g');
    // Leyendas nativas de markdeep (en español o, en un códice en inglés, en inglés): [Listado [x]: ...],
    // ![Figura [x]: ...](...), [Tabla [x]: ...], Diagrama [x]: ...  — markdeep las numera; aquí solo se registran
    // para que [[#x]] también las encuentre.
    var RE_NATIVA    = /(^|>|\[)\s*(Figura|Tabla|Listado|Diagrama|Figure|Table|Listing|Diagram)\s+\[([^\]]+?)\]:/gi;

    var contadores = {};    // tipo → último número usado
    var contadoresNativos = {}; // figura/tabla/listado/diagrama (markdeep no los reinicia)
    var etiquetas  = {};    // etiqueta → { tipo, numero }
    var ultimaNota = null;  // texto del número de la última nota al margen
    var ultimaNotaId = null; // identificador único de esa nota (los números pueden repetirse si se reinician)
    var idNota = 0;         // contador de notas de toda la página
    var notasPendientes = []; // notas en línea ^[...] que se escriben como bloque al acabar su párrafo
    var seccion    = [0, 0, 0, 0, 0, 0, 0];

    // Copia de la función con la que markdeep 2 nombra sus anclas (mangle, en markdeep2.min.js)
    function anclaMarkdeep(texto) {
        var t = texto.toLowerCase().replace(/[^\p{L}\p{N}_\s]/gu, '');
        var sinArticulos = t.replace(/(^|\s)(?:the|an|a)(?=\s|$)/g, '$1');
        if (sinArticulos.trim()) { t = sinArticulos; }
        return encodeURI(t.trim().replace(/\s+/g, '_'));
    }

    function escapar(s) {
        return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Número visible: "3" o, con prefijoSeccion, "2.3"
    function textoNumero(n) {
        if (opciones.prefijoSeccion && opciones.reiniciar) {
            var partes = seccion.slice(1, opciones.reiniciar + 1);
            return partes.join('.') + '.' + n;
        }
        return String(n);
    }

    // ---------- 1. Recoger los nodos de texto en orden de documento ----------
    var nodos = [];
    var paseador = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: function (nodo) {
            for (var p = nodo.parentNode; p && p !== document.body; p = p.parentNode) {
                var t = p.nodeName;
                if (t === 'SCRIPT' || t === 'STYLE' || t === 'CODE' || t === 'TEXTAREA') {
                    return NodeFilter.FILTER_REJECT;
                }
            }
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    while (paseador.nextNode()) { nodos.push(paseador.currentNode); }

    // Aplica f solo a los trozos de la línea que no son `código en línea`
    function fueraDeCodigo(linea, f) {
        var trozos = linea.split(/(`+[^`]*?`+)/);
        for (var i = 0; i < trozos.length; i += 2) { trozos[i] = f(trozos[i]); }
        return trozos.join('');
    }

    // ---------- 2. Recorrido de las líneas (dos pasadas) ----------
    // Pasada 1: numera los bloques y las llamadas $^#$ (dependen del orden).
    // Pasada 2: resuelve las referencias por etiqueta (pueden ir hacia delante).
    function recorrer(procesarLinea) {
        var valla = null;          // valla de código abierta, p. ej. "~~~~"
        var inicioDeLinea = true;  // ¿el nodo actual empieza al principio de una línea?
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf('!!!') < 0 && texto.indexOf('#') < 0 && texto.indexOf('~') < 0 &&
                texto.indexOf('`') < 0 && texto.indexOf('[') < 0 && texto.indexOf('{@') < 0 &&
                !notasPendientes.length) {
                if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
                return;
            }
            var lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                var alInicio = (i > 0) || inicioDeLinea;
                var m = alInicio ? RE_VALLA.exec(linea) : null;
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    // Como markdeep: cierra cualquier línea con solo 3 o más
                    // símbolos de la misma valla (sin texto detrás).
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                    continue;
                }
                if (valla !== null) { continue; }
                lineas[i] = procesarLinea(linea, alInicio);
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    }

    // ---------- Pasada T: TRAER un trozo de un capítulo, sin copiarlo (PLAN.md §10.8) ----------
    // Una línea sola con [[> #etiqueta]] se cambia por el bloque !!! (o la figura, la tabla, el listado) que lleva esa
    // etiqueta en el capítulo de la página (el index.html de su carpeta: lo natural en una presentación,
    // Temas/<Capítulo>/presentacion.html); [[> Otro_Capitulo#etiqueta]], de otro capítulo. Se lee su fuente al dibujar
    // la página, así que si el capítulo cambia, cambia lo traído. Conserva el NÚMERO que tiene en su capítulo
    // («Definición 4»), sin contar en los de esta página; las citas que lleva a otras etiquetas de su capítulo (y las
    // de esta página a una etiqueta que no está en ella) enlazan al capítulo. Con la sangría de la línea, cabe dentro
    // de una pestaña. Una etiqueta que no está sale en rojo. Un bloque ejecutable llega sin «live» (se ve, no se ejecuta).
    // (La fuente se lee con una petición SÍNCRONA, la única forma de tenerla antes de que markdeep lea la página; solo
    // en las páginas que traen algo o citan una etiqueta que no tienen.)
    var fijos = {};      // etiqueta traída → su número en su capítulo
    var origen = {};     // etiqueta citada en lo traído → el capítulo de donde viene ('' = el de la página)
    var fuentes = {};    // capítulo → {lineas, etiquetas} (o null, si no se ha podido leer)
    var RE_TRAER = new RegExp('^([ \\t]*)\\[\\[>[ \\t]*([^#\\]\\s]*)#(' + ETIQ + ')[ \\t]*\\]\\][ \\t]*$');
    var RE_SOLO_VALLA = /^[ \t]*(~{3,}|`{3,})[ \t]*$/;
    function rutaDe(cap) { return cap ? '../' + cap + '/index.html' : 'index.html'; }
    function fuente(cap) {
        if (fuentes.hasOwnProperty(cap)) { return fuentes[cap]; }
        var r = null;
        try {
            var x = new XMLHttpRequest();
            x.open('GET', rutaDe(cap), false);
            x.overrideMimeType('text/plain; charset=utf-8');
            x.send();
            if ((x.status === 200 || x.status === 0) && x.responseText) {
                var s = x.responseText.replace(/\r\n?/g, '\n');
                var k = s.indexOf('<plaintext>');
                var lineas = (k >= 0 ? s.slice(k + 11) : s).split('\n');
                r = {lineas: lineas, etiquetas: etiquetasDe(lineas)};
            }
        } catch (e) { console.warn('markdeep-plus: no se ha podido leer ' + rutaDe(cap) + ': ' + e); }
        return (fuentes[cap] = r);
    }
    // Las etiquetas de un capítulo, con su número, contado como lo cuenta la pasada 1 en su página (los bloques !!!
    // con #, cada tipo con su contador, fuera de las vallas de código y de otros bloques; las leyendas nativas)
    function sangriaDe(l) { return /^[ \t]*/.exec(l)[0].replace(/\t/g, '    ').length; }
    function etiquetasDe(lineas) {
        var cont = {}, nat = {}, r = {}, valla = null, pestanas = -1;
        lineas.forEach(function (l, i) {
            var m = RE_VALLA.exec(l);
            if (m) {
                if (valla === null) { valla = m[1]; }
                else if (m[1].charAt(0) === valla.charAt(0) && RE_SOLO_VALLA.test(l)) { valla = null; }
                return;
            }
            if (valla !== null || !l.trim()) { return; }
            var s = sangriaDe(l);
            if (/^[ \t]*:::tabs\b/.test(l)) { pestanas = s; return; }
            if (pestanas >= 0 && s <= pestanas && !/^[ \t]*:::tab\b/.test(l)) { pestanas = -1; }
            var b = (s === 0 || pestanas >= 0) ? RE_BLOQUE.exec(l.replace(/^[ \t]+/, '')) : null;
            if (b) {
                var tipo = b[1].toLowerCase();
                tipo = ALIAS_BLOQUES[tipo] || tipo;
                cont[tipo] = (cont[tipo] || 0) + 1;
                if (b[2]) { r[b[2]] = {tipo: tipo, numero: String(cont[tipo]), linea: i}; }
                return;
            }
            fueraDeCodigo(l, function (x) {
                x.replace(RE_NATIVA, function (todo, previo, tipoNat, et) {
                    var tp = tipoNat.toLowerCase();
                    nat[tp] = (nat[tp] || 0) + 1;
                    r[et] = {tipo: tp, palabra: tipoNat, numero: String(nat[tp]), nativa: true, linea: i,
                             ancla: tp + '_' + anclaMarkdeep(et)};
                    return todo;
                });
                return x;
            });
        });
        return r;
    }
    // Las líneas del trozo: el bloque con su cuerpo sangrado; la figura (su línea); la tabla con sus filas; el
    // listado o el diagrama con su valla de código
    function trozoDe(f, e) {
        var L = f.lineas, i = e.linea, fin, k;
        if (!e.nativa) {
            var s0 = sangriaDe(L[i]);
            fin = i + 1;
            while (fin < L.length && (!L[fin].trim() || sangriaDe(L[fin]) > s0)) { fin++; }
            while (fin > i + 1 && !L[fin - 1].trim()) { fin--; }
            return L.slice(i, fin);
        }
        if (/^(figura|figure)$/.test(e.tipo)) { return [L[i]]; }
        if (/^(tabla|table)$/.test(e.tipo)) {
            var ini = i;
            while (ini > 0 && /^[ \t]*\|/.test(L[ini - 1])) { ini--; }
            fin = i + 1;
            while (fin < L.length && /^[ \t]*\|/.test(L[fin])) { fin++; }
            return L.slice(ini, fin);
        }
        var j = i + 1;
        while (j < L.length && !L[j].trim()) { j++; }
        var m = RE_VALLA.exec(L[j] || '');
        if (m) {
            for (k = j + 1; k < L.length; k++) {
                if (RE_SOLO_VALLA.test(L[k]) && L[k].trim().charAt(0) === m[1].charAt(0)) { break; }
            }
            return L.slice(i, k + 1);
        }
        j = i - 1;
        while (j >= 0 && !L[j].trim()) { j--; }
        if (j > 0 && RE_SOLO_VALLA.test(L[j])) {
            for (k = j - 1; k >= 0 && !RE_VALLA.test(L[k]); k--) { /* hasta la valla que abre */ }
            if (k >= 0) { return L.slice(k, i + 1); }
        }
        return [L[i]];
    }
    // Las rutas relativas de lo traído de otro capítulo, desde esta página (las imágenes, los enlaces, las anclas)
    function rutasDesde(linea, cap) {
        var base = cap ? '../' + cap + '/' : '';
        return fueraDeCodigo(linea, function (x) {          // (no en el `código`: ahí son ejemplos)
            return x
                .replace(/\]\(#/g, '](' + rutaDe(cap) + '#')
                .replace(/(\]\(|\b(?:src|data-src|href)=")(?!#|[a-z][a-z0-9+.-]*:|\/|\.\.\/)/gi, function (todo, antes) {
                    return antes + base;
                });
        });
    }
    function traer(sangria, cap, etiqueta) {
        var f = fuente(cap), e = f && f.etiquetas[etiqueta];
        if (!e) {
            console.warn('markdeep-plus: no encuentro #' + etiqueta + ' en ' + rutaDe(cap));
            return sangria + '<span class="mdplus-error" style="color:#d00;font-weight:bold">??' +
                   escapar((cap ? cap : '') + '#' + etiqueta) + '</span>';
        }
        var lineas = trozoDe(f, e);
        var quitar = sangriaDe(lineas[0]);
        lineas = lineas.map(function (l) {
            var x = l.replace(/\t/g, '    ');
            x = x.slice(Math.min(quitar, sangriaDe(x)));
            // (un bloque ejecutable llega sin «live», coloreado: sus resultados guardados van por su orden en la página
            // que se escribe —guardar_resultados.jl no ve lo traído— y uno de más los descolocaría)
            x = x.replace(/^((?:~{3,}|`{3,})[ \t]*[^ \t]+)[ \t]+live\b.*$/i, '$1');
            // (las citas a otras etiquetas, al capítulo de donde viene, si en esta página no están)
            x.replace(RE_REF, function (todo, al, et) { if (!origen.hasOwnProperty(et)) { origen[et] = cap; } return todo; });
            return (x ? sangria + rutasDesde(x, cap) : x);
        });
        if (e.nativa) {
            // (la leyenda, con su número del capítulo y sin etiqueta: markdeep no la numera de nuevo)
            var re = new RegExp('(' + e.palabra + ')\\s+\\[' + etiqueta.replace(/[-]/g, '\\-') + '\\]:\\s*');
            lineas = lineas.map(function (l) { return l.replace(re, '**$1 ' + e.numero + '.** '); });
        } else {
            fijos[etiqueta] = e.numero;
        }
        return lineas.join('\n');
    }
    (function traerTrozos() {
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf('[[>') < 0) { return; }
            var lineas = texto.split('\n'), valla = null, cambio = false;
            for (var i = 0; i < lineas.length; i++) {
                var v = RE_VALLA.exec(lineas[i]);
                if (v) {
                    if (valla === null) { valla = v[1]; }
                    else if (v[1].charAt(0) === valla.charAt(0) && RE_SOLO_VALLA.test(lineas[i])) { valla = null; }
                    continue;
                }
                var m = valla === null && RE_TRAER.exec(lineas[i]);
                if (m) { lineas[i] = traer(m[1], m[2], m[3]); cambio = true; }
            }
            if (cambio) { nodo.nodeValue = lineas.join('\n'); }
        });
    })();
    // La cita a una etiqueta que no está en esta página: la de su capítulo, con un enlace a ella (o null)
    function citaDeFuera(etiqueta, almohadillas) {
        var cap = origen.hasOwnProperty(etiqueta) ? origen[etiqueta] : '';
        if (!cap && /(^|\/)index\.html?$/.test(location.pathname.replace(/\/$/, '/index.html'))) { return null; }  // (es la propia página)
        var f = fuente(cap), e = f && f.etiquetas[etiqueta];
        if (!e) { return null; }
        var nombre = e.nativa ? e.palabra.charAt(0).toUpperCase() + e.palabra.slice(1) : nombreDe(e.tipo);
        var texto = almohadillas === '##' ? e.numero : nombre + ' ' + e.numero;
        return '<a class="mdplus-ref mdplus-ref-fuera" href="' + escapar(rutaDe(cap) + '#' + (e.nativa ? e.ancla : 'mdp-' + etiqueta)) +
               '">' + texto + '</a>';
    }

    // ---------- Pasada A: los tipos de bloque en inglés, al de siempre ----------
    recorrer(function (linea, alInicio) {
        return !alInicio ? linea : linea.replace(/^([ \t]*!!![ \t]*)([A-Za-z][\w-]*)/, function (todo, antes, tipo) {
            var canonico = ALIAS_BLOQUES[tipo.toLowerCase()];
            return canonico ? antes + canonico : todo;
        });
    });

    // ---------- Pasada P: las PIEZAS INTERACTIVAS (PLAN.md §10.9; md/piezas.js) y las pausas de una presentación ----------
    // Una línea sola `:::pieza nombre k=v …` (en inglés, `:::widget`) pasa a ser, con su misma sangría (vale dentro de
    // un bloque !!! o de una pestaña), <div class="pieza" data-pieza="nombre" data-p="…">: los parámetros, en base64,
    // para que markdeep no toque sus fórmulas (`*`, `^`, `_`). Las monta md/piezas.js tras dibujar la página.
    (function piezas() {
        var RE_PIEZA = /^([ \t]*):::(?:pieza|widget)[ \t]+([A-Za-z_À-ɏ][\wÀ-ɏ-]*)(.*)$/;
        var valla = null, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf(':::') < 0 && texto.indexOf('. . .') < 0 && texto.indexOf('~') < 0 && texto.indexOf('`') < 0) {
                if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
                return;
            }
            var lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                if (!((i > 0) || inicioDeLinea)) { continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && (m = RE_PIEZA.exec(linea))) {
                    var p = btoa(unescape(encodeURIComponent(m[3].trim())));
                    lineas[i] = m[1] + '<div class="pieza" data-pieza="' + escapar(m[2]) + '" data-p="' + p + '"></div>';
                } else if (valla === null && /^[ \t]*\. \. \.[ \t]*$/.test(linea)) {
                    // (una PAUSA de una presentación, «. . .» —como en pandoc—: lo que sigue aparece al avanzar;
                    //  md/presentacion.js. En un capítulo no se ve)
                    lineas[i] = linea.replace(/\. \. \./, '<div class="pres-pausa"></div>');
                }
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0: entorno de pestañas ----------
    //   :::tabs
    //      :::tab:Título 1
    //         contenido (markdown, sangrado)
    //      :::tab:Título 2
    //         contenido
    // Produce el mismo HTML que la antigua versión modificada de markdeep 1.18:
    //   <div class="tabs"> (input radio + label + div.tab-content) por pestaña </div>
    // El estilo está en newsmag2.css (.md .tabs). El bloque puede ir SANGRADO, dentro de un
    // bloque !!! (un ejemplo, un ejercicio): su sangría, la de `:::tabs`, es la BASE, y el bloque
    // de pestañas termina en la primera línea no vacía con menos de base + 3 espacios de sangría.
    // El contenido se desangra hasta la base (en la columna 0 si `:::tabs` lo está), para que
    // markdeep lo trate como texto normal del bloque en que está (y los !!! de dentro se numeren
    // igual); el HTML que se escribe lleva también la base delante, para seguir dentro del bloque.
    (function pestanas() {
        var grupo = 0, indice = 0;
        var enPestanas = false, enPestana = false, sangria = null, base = '';
        var valla = null, inicioDeLinea = true, ultimoNodo = null;
        var RE_INICIO = /^([ \t]*):::tabs(?:[ \t]+(sincronizadas|synced))?[ \t]*$/;   // (en inglés, synced)

        function conBase(html) {
            return html.split('\n').map(function (l) { return l === '' ? '' : base + l; }).join('\n');
        }
        function cierre() {
            var s = conBase((enPestana ? '</div>\n' : '') + '</div>') + '\n\n';
            enPestanas = false; enPestana = false; sangria = null;
            return s;
        }
        function abrir(m) {
            grupo++; indice = 0; enPestanas = true; base = m[1];
            return base + '<div class="tabs' + (m[2] ? ' sincronizadas' : '') + '">';
        }

        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (!enPestanas && texto.indexOf(':::tabs') < 0) {
                // Seguir la pista de las vallas de código para no confundir ejemplos
                texto.split('\n').forEach(function (l, i) {
                    if ((i > 0 || inicioDeLinea) && RE_VALLA.test(l)) { valla = valla ? null : l; }
                });
                if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
                return;
            }
            var lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i], m;
                if (!((i > 0) || inicioDeLinea)) { continue; }   // continúa tras una etiqueta HTML
                if (!enPestanas) {
                    if (RE_VALLA.test(linea)) { valla = valla ? null : linea; continue; }
                    if (valla === null && (m = RE_INICIO.exec(linea))) { lineas[i] = abrir(m); }
                    continue;
                }
                var t = /^[ \t]*:::tab:(.*)$/.exec(linea);
                if (t) {
                    var id = 'mdptabs' + grupo + '-' + indice;
                    lineas[i] = conBase((enPestana ? '</div>\n' : '') +
                        '<input type="radio" name="mdptabs' + grupo + '" id="' + id + '"' +
                        (indice === 0 ? ' checked' : '') + ' />\n' +
                        // (solo se quitan espacios y tabuladores: los &nbsp; de relleno se conservan)
                        '<label for="' + id + '"> **' + t[1].replace(/^[ \t]+|[ \t]+$/g, '') + '** </label>\n' +
                        '<div class="tab-content" id="' + id + '-content">');
                    indice++; enPestana = true; sangria = null;
                    continue;
                }
                var blancos = /^[ \t]*/.exec(linea)[0].length;
                var vacia = linea.trim() === '' && i < lineas.length - 1;  // la última puede preceder a una etiqueta
                if (vacia) { lineas[i] = ''; continue; }
                if (blancos < base.length + 3 && linea.trim() !== '') {
                    lineas[i] = cierre() + linea;
                    if ((m = RE_INICIO.exec(linea))) {               // otro bloque justo después
                        lineas[i] = lineas[i].slice(0, lineas[i].length - linea.length) + abrir(m);
                    }
                    continue;
                }
                if (sangria === null && linea.trim() !== '') { sangria = blancos; }
                lineas[i] = base + linea.slice(Math.min(blancos, sangria === null ? blancos : sangria));
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
            ultimoNodo = nodo;
        });
        if (enPestanas && ultimoNodo) { ultimoNodo.nodeValue += '\n' + cierre(); }
    })();

    // ---------- Pasada 0 bis: que markdeep no confunda párrafos con un calendario ----------
    // Markdeep convierte en «schedule» (lista de fechas + calendario) dos o más párrafos
    // seguidos cuya primera línea lleva un año y, más adelante, dos puntos y un espacio
    // («…en 2020 … [@x]: un único modelo…»), aunque solo sea texto. En esas líneas, el
    // espacio tras los primeros dos puntos pasa a ser &nbsp; (se ve igual) y markdeep ya
    // no las reconoce. Con markdeepPlusOptions.calendarios = true se respetan.
    if (!opciones.calendarios) (function sinCalendarios() {
        // El mismo patrón que markdeep 2.01 (y 1.x) usa para la línea de una fecha
        var RE_FECHA = /^((?:[^\|<>\s\-\+\*\d].*[12]\d{3}(?!\d).*?|(?:[12]\d{3}(?!\.).*\d.*?)|(?:\d{1,3}(?!\.).*[12]\d{3}(?!\d).*?)):)[ \t]+(?=[^ \t\n])/;
        var pares = function (s, c) { return s.split(c).length % 2 === 1; };   // ¿fuera de $…$ o `…`?
        var valla = null, anteriorVacia = true, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i], alInicio = (i > 0) || inicioDeLinea;
                if (!alInicio) { continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && anteriorVacia) {
                    var f = RE_FECHA.exec(linea);
                    if (f && pares(f[1], '$') && pares(f[1], '`')) {
                        lineas[i] = f[1] + '&nbsp;' + linea.slice(f[0].length);
                    }
                }
                anteriorVacia = /^[ \t]*$/.test(linea);
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0 bis b: citas de UNA sola línea ----------
    // Markdeep 2.01 solo reconoce una cita («> texto», sin sangrar) si tiene dos líneas o más; con una, deja el «>» a la
    // vista. Una línea así, sola en su párrafo, recibe detrás otra vacía, «>», que no se ve.
    (function citasDeUnaLinea() {
        var valla = null, anteriorVacia = true, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i], alInicio = (i > 0) || inicioDeLinea;
                if (!alInicio) { anteriorVacia = false; continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) && /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && anteriorVacia && /^>[ \t]*[^ \t>]/.test(linea) &&
                           i + 1 < lineas.length && /^[ \t]*$/.test(lineas[i + 1])) {
                    lineas[i] = linea + '\n>';
                }
                anteriorVacia = /^[ \t]*$/.test(linea);
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0 ter: filas de imágenes que bloquearían la página ----------
    // Markdeep mira si cada línea es SOLO imágenes con una expresión regular que exige leyendas
    // de 100 caracteres como mucho y sin «]». Una leyenda de figura citable («Figura [x]: …») o
    // larga la hace fallar, pero antes prueba todas las maneras de repartir cada ruta entre sus
    // partes: el tiempo se multiplica por ~20 con cada imagen (con ocho, la página se quedaba
    // minuto y medio sin responder). En esas líneas (que markdeep dejaría igualmente como un
    // párrafo, y la pasada de las figuras de más abajo junta en una fila), un espacio de anchura
    // cero al principio hace que la expresión las descarte al instante.
    (function filasDeImagenes() {
        var IMAGEN = /[ \t]*!\[((?:[^\[\]\n]|\[[^\[\]\n]*\])*)\]\(([^)\n]*)\)/y;
        var bloquearia = function (linea) {
            var n = 0, mala = false, fin = 0;
            IMAGEN.lastIndex = 0;
            for (var m; (m = IMAGEN.exec(linea)); n++) {          // (al fallar, lastIndex vuelve a 0: fin guarda dónde iba)
                fin = IMAGEN.lastIndex;
                if (m[1].length > 100 || m[1].indexOf(']') >= 0) { mala = true; }
            }
            return n >= 2 && mala && /^[ \t]*$/.test(linea.slice(fin));
        };
        var valla = null, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                if (!((i > 0) || inicioDeLinea)) { continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && /^[ \t]*!\[/.test(linea) && bloquearia(linea)) {
                    lineas[i] = '​' + linea;
                }
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0 quater: el LENGUAJE de los bloques ejecutables ----------
    // Markdeep usa la primera palabra de la valla (`~~~~ Python live`) para colorear el código y la
    // descarta: el bloque queda como <div class="live"> sea del lenguaje que sea. Se añade a la
    // valla una clase más con el lenguaje, `lenguaje-python`, que lee md/ejecutable.js. Solo en las
    // vallas que abren un bloque (no en las que se MUESTRAN dentro de otro, como un ~~~~none).
    // Tras un EJERCICIO (`~~~~ Julia live ejercicio`), sus bloques de pruebas y de solución (`~~~~ Julia pruebas`,
    // `~~~~ Julia solucion`; en inglés, exercise, tests y solution) llevan la clase `ejercicio-pruebas` o
    // `ejercicio-solucion`: no se ven (md/newsmag2.css) y los usa md/ejercicios.js (como Julia/Servidor/src/bloques.jl).
    (function lenguajeDeLosBloques() {
        var RE_LIVE = /^([ \t]*(?:~{3,}|`{3,})[ \t]*)([A-Za-z][\w+#.-]*)((?:[ \t]+[\w-]+)*)[ \t]*$/;
        var valla = null, inicioDeLinea = true, trasEjercicio = false;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                if (!((i > 0) || inicioDeLinea)) { continue; }
                var m = RE_VALLA.exec(linea);
                if (!m) { continue; }
                if (valla === null) {
                    valla = m[1];
                    var b = RE_LIVE.exec(linea);
                    var vivo = b && /(^|[ \t])live([ \t]|$)/i.test(b[3]);
                    if (vivo && !/(^|[ \t])lenguaje-/.test(b[3])) {
                        lineas[i] = b[1] + b[2] + b[3] + ' lenguaje-' + b[2].toLowerCase().replace(/[^a-z0-9]/g, '');
                    }
                    var parte = !b || vivo ? null : /(^|[ \t])(pruebas|tests)([ \t]|$)/i.test(b[3]) ? 'pruebas'
                              : /(^|[ \t])(solucion|solution)([ \t]|$)/i.test(b[3]) ? 'solucion' : null;
                    if (parte && trasEjercicio && !/(^|[ \t])ejercicio-/.test(b[3])) {
                        lineas[i] = b[1] + b[2] + b[3] + ' ejercicio-' + parte;
                    }
                    trasEjercicio = vivo ? /(^|[ \t])(ejercicio|exercise)([ \t]|$)/i.test(b[3]) : !!(parte && trasEjercicio);
                } else if (m[1].charAt(0) === valla.charAt(0) && /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) {
                    valla = null;
                }
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // Llamada a una nota al margen: el número, con el identificador de la nota para colocarla
    // a su altura (ver colocarNotas, al final de este fichero)
    function llamada(id, numero) {
        return '<sup class="nota-llamada" data-nota="' + id + '">' + numero + '</sup>';
    }
    // Título de una nota: su número y una marca con su identificador
    function tituloNota(id, numero) {
        return numero + '<span class="nota-id" data-nota="' + id + '"></span>';
    }

    // Notas en línea: "texto ^[contenido de la nota] texto". Se cambian por la llamada y la nota
    // se escribe como bloque !!!side al acabar el párrafo (así markdeep procesa su contenido:
    // fórmulas, enlaces...). Corchetes equilibrados: ^[ver [1]] funciona. El `código en línea` no
    // cuenta (ni abre una nota ni sus corchetes cierran nada: ^[se escribe entre `^[` y `]`] funciona),
    // y una nota puede ocupar varias líneas del párrafo (unirNotasPartidas, antes de la pasada 1).
    function finDeCodigo(s, p) {        // posición tras el `código` que empieza en p (o tras sus `, si no se cierra)
        var n = /^`+/.exec(s.slice(p))[0].length;
        var k = s.indexOf(s.substr(p, n), p + n);
        return k < 0 ? p + n : k + n;
    }
    function cierreDeNota(s, k) {       // posición del ] que cierra el [ de s[k], o -1
        var nivel = 0;
        for (var j = k; j < s.length; ) {
            var c = s.charAt(j);
            if (c === '`') { j = finDeCodigo(s, j); continue; }
            if (c === '[') { nivel++; }
            else if (c === ']') { nivel--; if (nivel === 0) { return j; } }
            j++;
        }
        return -1;
    }
    // Recorre las notas de s fuera del código: alNota(k, j) con k en «^[» y j en su «]» (j = -1: sin cerrar)
    function cadaNota(s, alNota) {
        for (var p = 0; p < s.length; ) {
            var c = s.charAt(p);
            if (c === '`') { p = finDeCodigo(s, p); continue; }
            if (c === '^' && s.charAt(p + 1) === '[') {
                var j = cierreDeNota(s, p + 1);
                alNota(p, j);
                if (j < 0) { return; }
                p = j + 1;
                continue;
            }
            p++;
        }
    }
    function notasEnLinea(s, enBloque) {
        var salida = '', i = 0;
        cadaNota(s, function (k, j) {
            if (j < 0) { return; }                                // sin cerrar: se deja tal cual
            var contenido = s.slice(k + 2, j).trim();
            contadores.side = (contadores.side || 0) + 1;
            var numero = textoNumero(contadores.side);
            idNota++;
            // (siempre en la columna 0: markdeep no admite un bloque dentro de otro)
            notasPendientes.push({ enBloque: enBloque,
                                   texto: '!!!side:' + tituloNota(idNota, numero) + '\n   ' + contenido });
            salida += s.slice(i, k).replace(/[ \t]+$/, '') + llamada(idNota, numero);
            i = j + 1;
        });
        return salida + s.slice(i);
    }
    // Una nota que no se cierra en su línea sigue en las siguientes del mismo párrafo: se juntan en una (con un
    // espacio), para que la pasada 1, que va línea a línea, la vea entera. Fuera de las vallas de código.
    function sinCerrar(s) {
        var abierta = false;
        cadaNota(s, function (k, j) { if (j < 0) { abierta = true; } });
        return abierta;
    }
    (function unirNotasPartidas() {
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf('^[') < 0) { return; }
            var lineas = texto.split('\n'), valla = null, cambio = false;
            for (var i = 0; i < lineas.length; i++) {
                var m = RE_VALLA.exec(lineas[i]);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) && /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(lineas[i])) { valla = null; }
                    continue;
                }
                if (valla !== null || lineas[i].indexOf('^[') < 0) { continue; }
                // (hasta 30 líneas; nunca más allá de una línea vacía o una valla)
                for (var n = 0; n < 30 && sinCerrar(lineas[i]) && i + 1 < lineas.length &&
                                lineas[i + 1].trim() !== '' && !RE_VALLA.test(lineas[i + 1]); n++) {
                    lineas[i] = lineas[i].replace(/[ \t]+$/, '') + ' ' + lineas[i + 1].replace(/^[ \t]+/, '');
                    lineas.splice(i + 1, 1);
                    cambio = true;
                }
            }
            if (cambio) { nodo.nodeValue = lineas.join('\n'); }
        });
    })();
    function soltarNotas() {
        var s = notasPendientes.map(function (n) { return n.texto; }).join('\n\n');
        notasPendientes = [];
        return s;
    }
    var RE_LISTA = /^[ \t]*([*+-]|\d+[.)])[ \t]/;

    // La llamada $^#$: a la última nota al margen (!!!side) que se ha escrito antes
    function llamadaUltima() {
        if (ultimaNota === null) {
            console.warn('markdeep-plus: $^#$ sin ninguna nota al margen anterior');
            return '$^{?}$';
        }
        return llamada(ultimaNotaId, ultimaNota);
    }

    // Pasada 1
    recorrer(function (linea, alInicio) {
        // Las notas en línea pendientes se escriben como bloque al acabar su párrafo (línea vacía, o
        // lo que empieza otra cosa: un título, un bloque !!!, una valla de código o una lista; NO la
        // línea siguiente del mismo párrafo, que lo partiría: «…la etiqueta ^[nota]. Usando esta⏎misma
        // ventana…», el texto de un párrafo escrito en varias líneas, como el que viene de LaTeX);
        // las de un párrafo sangrado (dentro de un bloque !!!) o de una lista, al acabar el bloque
        // o la lista (primera línea sin sangría que no es de la lista), para no partirlos.
        var antes = '';
        if (notasPendientes.length && alInicio) {
            var vacia = linea.trim() === '';
            var sinSangria = !vacia && !/^[ \t]/.test(linea);
            var esLista = RE_LISTA.test(linea);
            var otraCosa = esLista || RE_TITULO.test(linea) || /^[ \t]*!!!/.test(linea) || RE_VALLA.test(linea);
            var listas = function (n) {      // ¿ya ha terminado el párrafo, bloque o lista de la nota?
                if (!n.enBloque) { return vacia || otraCosa; }
                if (n.enBloque === 'lista') { return sinSangria && !esLista; }
                return sinSangria;           // bloque sangrado: termina con cualquier línea sin sangría
            };
            if (notasPendientes.every(listas)) {
                if (vacia) { return linea + '\n' + soltarNotas() + '\n'; }
                antes = soltarNotas() + '\n\n';
            }
        }
        if (alInicio) {
            var tit = RE_TITULO.exec(linea);
            if (tit) {
                var nivel = tit[1].length;
                seccion[nivel]++;
                for (var j = nivel + 1; j < seccion.length; j++) { seccion[j] = 0; }
                if (opciones.reiniciar && nivel <= opciones.reiniciar) { contadores = {}; }
                // (una sección AVANZADA, «## Título {avanzado}» —PLAN.md §4—: la marca sale del texto y queda un <span>
                // VACÍO, que no cambia el ancla —como la llamada de una nota—; la etiqueta la pone el CSS, con ::after,
                // así que tampoco entra en el texto que leen el índice, las anclas o el mapa)
                // (una diapositiva PASO A PASO, «## Título {pasos}»: igual, un <span> vacío que lee md/presentacion.js)
                if (RE_PASOS.test(linea)) {
                    linea = linea.replace(RE_PASOS, '') + ' <span class="pres-pasos"></span>';
                }
                if (RE_AVANZADO.test(linea)) {
                    linea = linea.replace(RE_AVANZADO, '') +
                            ' <span class="nivel-avanzado" title="' + escapar(t('Sección avanzada: se puede dejar para una segunda lectura')) + '"></span>';
                }
                // (una nota en el título de una sección, «## Título ^[nota]», como en el texto: la llamada en el
                // título y la nota al margen, a su altura. La llamada, vacía: markdeep hace el ancla de la sección con
                // el texto del título, y con el número dentro cambiaba («…objetivo1…»); lo pone llamadasDeTitulos, al
                // acabar, solo en el título, no en los índices que lo copian)
                if (linea.indexOf('^[') >= 0) {
                    linea = notasEnLinea(linea, false).replace(/(<sup class="nota-llamada" data-nota="\d+")>([^<]*)<\/sup>/g,
                                                               '$1 data-numero="$2"></sup>');
                }
                return antes + linea;
            }
            // Una demostración sin título («!!!demo» o «!!!demo:»): «Demostración.», en negrita, como en los libros
            // (sin él, markdeep no pone la línea del título)
            var d = RE_DEMO.exec(linea);
            if (d) {
                return antes + d[1] + '!!!' + d[2] + ':<span class="bloque-etiqueta">' + nombreDe('demo') + '</span>';
            }
            var b = RE_BLOQUE.exec(linea);
            if (b) {
                var tipoOriginal = b[1], tipo = tipoOriginal.toLowerCase();
                var etiqueta = b[2], resto = b[3];
                // (un bloque TRAÍDO de su capítulo, [[> #etiqueta]], lleva su número de allí y no cuenta aquí)
                var fijo = etiqueta && fijos.hasOwnProperty(etiqueta);
                if (!fijo) { contadores[tipo] = (contadores[tipo] || 0) + 1; }
                var numero = fijo ? fijos[etiqueta] : textoNumero(contadores[tipo]);
                var ancla = '';
                var id = null;
                if (tipo === 'side') { id = ++idNota; }
                if (etiqueta) {
                    if (etiquetas[etiqueta]) {
                        console.warn('markdeep-plus: etiqueta repetida #' + etiqueta);
                    }
                    etiquetas[etiqueta] = { tipo: tipo, numero: numero, id: id };
                    ancla = '<a class="mdplus-ancla" id="mdp-' + escapar(etiqueta) + '"></a>';
                }
                // Las notas del TÍTULO de un bloque («!!!ejercicio:# Logaritmos ^[nota]», o la llamada $^#$ de un
                // !!!side anterior), como las del texto: la llamada en el título y la nota en línea, al margen, al
                // acabar el bloque (como las de su cuerpo sangrado). No en el título de una nota (!!!side).
                if (resto && tipo !== 'side') {
                    resto = fueraDeCodigo(resto, function (s) { return s.replace(RE_NOTA_ULT, llamadaUltima); });
                    if (resto.indexOf('^[') >= 0) { resto = notasEnLinea(resto, 'sangria'); }
                }
                var titulo;
                if (tipo === 'side') {
                    ultimaNota = numero;
                    ultimaNotaId = id;
                    titulo = tituloNota(id, numero);
                } else if (FORMALES.hasOwnProperty(tipo)) {
                    // Enunciados formales, al estilo de los libros: «Definición 4 (Satisfactibilidad).»
                    // (el número en negrita y el nombre entre paréntesis; el punto lo pone el CSS)
                    titulo = '<span class="bloque-etiqueta">' + nombreDe(tipo) + ' ' + numero + '</span>' +
                             (resto ? ' <span class="bloque-nombre">(' + resto + ')</span>' : '');
                } else {
                    titulo = nombreDe(tipo) + ' ' + numero + (resto ? ': ' + resto : '');
                }
                return antes + '!!!' + tipoOriginal + ':' + titulo + ancla;
            }
        }
        var enBloque = !alInicio ? false : RE_LISTA.test(linea) ? 'lista' : /^[ \t]/.test(linea) ? 'sangria' : false;
        var hecha = fueraDeCodigo(linea, function (s) {
            s.replace(RE_NATIVA, function (todo, previo, tipoNat, etiqueta) {
                var tipo = tipoNat.toLowerCase();
                var n = contadoresNativos[tipo] = (contadoresNativos[tipo] || 0) + 1;
                if (etiquetas[etiqueta]) {
                    console.warn('markdeep-plus: etiqueta repetida #' + etiqueta);
                }
                etiquetas[etiqueta] = {
                    tipo: tipo, numero: String(n), nativa: true,
                    // mismo nombre de ancla que genera markdeep (su función mangle: quita lo que no es letra,
                    // cifra o «_», como los guiones de «fig-uno», y los artículos ingleses sueltos)
                    ancla: tipo + '_' + anclaMarkdeep(etiqueta)
                };
                return todo;
            });
            return s.replace(RE_NOTA_ULT, llamadaUltima);
        });
        // (las notas en línea, sobre la línea entera: su contenido puede llevar `código`)
        return antes + (hecha.indexOf('^[') < 0 ? hecha : notasEnLinea(hecha, enBloque));
    });
    // Notas en línea del último párrafo de la página
    if (notasPendientes.length && nodos.length) {
        nodos[nodos.length - 1].nodeValue += '\n\n' + soltarNotas() + '\n';
    }
    // Una línea en blanco al final: markdeep hace flotar a la derecha una imagen que acaba la página sin ella detrás
    // (la última figura de un capítulo, la de la última diapositiva de una presentación)
    if (nodos.length) { nodos[nodos.length - 1].nodeValue += '\n\n'; }

    // Pasada 2
    function error(etiqueta) {
        console.warn('markdeep-plus: etiqueta desconocida #' + etiqueta);
        return '<span class="mdplus-error" style="color:#d00;font-weight:bold">??' + escapar(etiqueta) + '</span>';
    }
    // Citas bibliográficas: [@a, loc; @b] (entre paréntesis) y {@a, loc} (en el texto). Se marcan con la lista
    // «clave|localizador;…» y las rellena md/referencias.js (que tiene el registro). Lo que se ve si no se rellena
    // (sin JavaScript, o una clave que no existe) es la propia clave.
    var RE_CITA = /\[@([^\]\n]+)\]|\{@([^}\n]+)\}/g;
    function cita(todo, entreCorchetes, enTexto) {
        var partes = (entreCorchetes || enTexto).split(';').map(function (t) {
            var coma = t.indexOf(',');
            var clave = (coma < 0 ? t : t.slice(0, coma)).trim().replace(/^@/, '');
            var loc = coma < 0 ? '' : t.slice(coma + 1).trim();
            return { clave: clave, loc: loc };
        }).filter(function (p) { return /^[a-z][a-z0-9_-]*$/.test(p.clave); });
        if (!partes.length) { return todo; }
        var datos = partes.map(function (p) { return p.clave + '|' + p.loc.replace(/[|;"<>]/g, ''); }).join(';');
        return '<span class="cita" data-cita="' + escapar(datos) + '" data-forma="' + (enTexto ? 'texto' : 'parentesis') +
               '">' + escapar(partes.map(function (p) { return p.clave; }).join('; ')) + '</span>';
    }

    recorrer(function (linea) {
        return fueraDeCodigo(linea, function (s) {
            s = s.replace(RE_CITA, cita);
            s = s.replace(RE_NOTA_ETIQ, function (todo, etiqueta) {
                var e = etiquetas[etiqueta];
                if (!e) { return error(etiqueta); }
                return e.id ? llamada(e.id, e.numero) : '$^{' + e.numero + '}$';
            });
            return s.replace(RE_REF, function (todo, almohadillas, etiqueta) {
                var e = etiquetas[etiqueta];
                if (!e) { return citaDeFuera(etiqueta, almohadillas) || error(etiqueta); }
                if (e.nativa) {
                    // [[#x]]: se deja a markdeep ("Listado [x]" → "Listado 3", con enlace)
                    if (almohadillas === '#') {
                        return e.tipo.charAt(0).toUpperCase() + e.tipo.slice(1) + ' [' + etiqueta + ']';
                    }
                    return '<a class="mdplus-ref" href="#' + escapar(e.ancla) + '">' + e.numero + '</a>';
                }
                var texto = (almohadillas === '##' || e.tipo === 'side') ? e.numero
                                                                         : nombreDe(e.tipo) + ' ' + e.numero;
                return '<a class="mdplus-ref" href="#mdp-' + escapar(etiqueta) + '">' + texto + '</a>';
            });
        });
    });

    // Disponible para depurar desde la consola del navegador
    window.markdeepPlus = { etiquetas: etiquetas };
}

// ---------- Cuándo se ejecuta ----------
// Markdeep 1: este script va al final del <body>, justo antes de markdeep,
//   así que el texto ya está cargado y se procesa en el acto.
// Markdeep 2: el script va en la primera línea (antes de markdeep2.min.js) y el
//   documento llega después, dentro de <plaintext>. Se procesa en DOMContentLoaded:
//   este manejador se registra antes que el de markdeep y por eso corre primero.
//   (preRenderCallback no sirve: markdeep 2.01 lee el texto antes de llamarlo.)
//   Y markdeep 2 no se carga hasta que esto ha acabado: tema.js deja su línea de activación en
//   window.libroCargarMarkdeep, y se llama aquí (antes se cargaba asíncrono desde el principio, y si llegaba del caché
//   justo después de leerse el documento dibujaba la página antes que esto: pestañas, notas y piezas en crudo; pasaba
//   al recargar las páginas de un códice en inglés, 18-12-2026). Sin tema.js (markdeep 2 en su propia línea), nada.
var hecho = false;
function ejecutar() {
    if (hecho) { return; }
    hecho = true;
    try {
        var p = document.getElementsByTagName('plaintext')[0];
        if (p) { p.normalize(); }   // el navegador puede trocear textos largos en varios nodos
        procesar();
    } finally {
        if (window.libroCargarMarkdeep) { window.libroCargarMarkdeep(); }
    }
}
if (window.libroScripts) { window.libroScripts.then(ejecutar); }     // (cuando están todos y se ha leído el texto: tema.js)
else if (document.readyState !== 'loading') { ejecutar(); }
else { document.addEventListener('DOMContentLoaded', ejecutar); }

// ---------- Enlaces desde otra página a un sitio de esta (pagina.html#mdp-etiqueta, pagina.html#seccion) ----------
// El sitio no existe hasta que markdeep dibuja la página, así que el navegador no puede saltar a él al cargarla: se hace
// al terminar el dibujo. Y lo de antes sigue creciendo después (las fórmulas, las imágenes, las salidas): cada vez que
// cambia la altura de la página, se vuelve a él, hasta que el lector toca algo o pasan 12 segundos. Vale para un bloque
// numerado, para cualquier otro id escrito en la página (<a id="..."></a>) y para las secciones (markdeep salta a ellas,
// pero solo una vez: con muchas fórmulas delante, se quedaba más de una pantalla antes).
function irAlAncla() {
    var h = decodeURIComponent(location.hash.slice(1));
    if (!h) { return; }
    var sitio = function () {
        var e = document.getElementById(h);
        if (e) { return e.closest('.admonition') || e; }
        return Array.prototype.find.call(document.querySelectorAll('a.target[name]'), function (a) {
            var n = a.getAttribute('name');
            try { return n === h || decodeURIComponent(n) === h; } catch (x) { return false; }
        });
    };
    if (!sitio()) { return; }
    // (al recargar o al volver atrás, el navegador deja la página donde estaba el lector)
    var como = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (como && como.type !== 'navigate' && !document.getElementById(h)) { return; }
    var fin = false, mira = null, gestos = ['wheel', 'touchstart', 'mousedown', 'keydown', 'hashchange'];
    var ir = function () { var e = sitio(); if (e && !fin) { e.scrollIntoView(); } };
    var acabar = function () {
        fin = true;
        window.libroLlegando = false;
        if (mira) { mira.disconnect(); }
        gestos.forEach(function (g) { window.removeEventListener(g, acabar); });
    };
    gestos.forEach(function (g) { window.addEventListener(g, acabar, {passive: true}); });
    window.libroLlegando = true;                 // (la barra superior no reaparece mientras tanto: md/tema.js)
    ir();
    setTimeout(ir, 600);
    if (window.ResizeObserver) { mira = new ResizeObserver(ir); mira.observe(document.body); }
    setTimeout(acabar, 12000);
}
trasDibujar(irAlAncla);

// ---------- Notas al margen: cada una a la altura de su llamada ----------
// Con la columna de notas (pantallas anchas, ver newsmag2.css), cada nota (!!!side) sale del
// texto y se coloca con posición absoluta en esa columna, a la altura de la línea en la que está
// su llamada; si choca con la anterior, baja lo justo. Al no ocupar sitio en el texto, no empuja
// lo que viene después. Sin llamada, queda a la altura del sitio donde está escrita. Si la
// llamada no se ve (en una pestaña oculta), la nota tampoco. Se recoloca cuando cambia la altura
// del texto (fórmulas, imágenes, pestañas, salidas de los bloques ejecutables) o la ventana.
// En pantallas estrechas las notas vuelven a su sitio, dentro del texto.
// (solo en PANTALLA: al imprimir, las notas van dentro del texto, junto a su llamada)
var ANCHA = window.matchMedia ? window.matchMedia('screen and (min-width: 1101px)') : { matches: true };
var IMPRIMIENDO = false;
var SEPARACION_NOTAS = 8;   // px mínimos entre dos notas seguidas
var capaNotas = null, recolocando = false;

function notasDeLaPagina() {
    return Array.prototype.slice.call(document.querySelectorAll('.md .admonition.side'));
}

// Si la llamada (o el sitio) de una nota no se ve: sin caja (una pestaña oculta) o dentro de un
// desplegable cerrado (<details> sin abrir, fuera de su <summary>: Chrome le da caja aunque no se vea)
function noSeVe(e) {
    if (!e.getClientRects().length) { return true; }
    for (var d = e.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
        if (!d.open) {
            var resumen = d.querySelector(':scope > summary');
            if (!resumen || !resumen.contains(e)) { return true; }
        }
    }
    return false;
}

function colocarNotas() {
    var articulo = document.getElementById('article');
    if (!articulo) { return; }
    var notas = notasDeLaPagina();
    if (!notas.length) { return; }
    // Un hueco en el sitio de cada nota, para devolverla allí (o para colocar las que no tienen llamada)
    notas.forEach(function (n) {
        if (!n.hueco) {
            n.hueco = document.createElement('div');
            n.hueco.className = 'nota-hueco';
            n.parentNode.insertBefore(n.hueco, n);
            var marca = n.querySelector('.nota-id');
            n.idNota = marca ? marca.getAttribute('data-nota') : null;
        }
    });
    if (!ANCHA.matches || IMPRIMIENDO) {        // estrecha (o al imprimir): cada nota, en su sitio del texto
        notas.forEach(function (n) {
            if (n.classList.contains('nota-colocada')) {
                n.classList.remove('nota-colocada');
                n.style.top = ''; n.style.display = '';
                n.hueco.parentNode.insertBefore(n, n.hueco.nextSibling);
            }
        });
        articulo.style.minHeight = '';
        return;
    }
    if (!capaNotas || !capaNotas.isConnected) {
        capaNotas = document.createElement('div');
        capaNotas.className = 'capa-notas';
        articulo.appendChild(capaNotas);
    }
    var origen = articulo.getBoundingClientRect().top;
    // 1. La altura que querría cada nota: la de su llamada (o la de su sitio, si no tiene)
    var visibles = [];
    notas.forEach(function (n) {
        if (!n.classList.contains('nota-colocada')) {
            n.classList.add('nota-colocada');
            capaNotas.appendChild(n);
        }
        var llamada = n.idNota && document.querySelector('.nota-llamada[data-nota="' + n.idNota + '"]');
        var referencia = llamada || n.hueco;
        if (noSeVe(referencia)) { n.style.display = 'none'; return; }
        n.style.display = '';
        // la primera línea de la nota, a la altura de la línea de la llamada
        n.deseada = referencia.getBoundingClientRect().top - origen - (llamada ? 4 : 0);
        visibles.push(n);
    });
    // 2. De arriba abajo según esa altura (una llamada puede ir antes que la de una nota anterior):
    //    cada nota, en su sitio o, si choca con la de encima, justo debajo
    visibles.sort(function (a, b) { return a.deseada - b.deseada; });
    var abajo = -Infinity;
    visibles.forEach(function (n) {
        var y = Math.max(n.deseada, abajo + SEPARACION_NOTAS);
        n.style.top = Math.round(y) + 'px';
        abajo = y + n.offsetHeight;
    });
    // Si las últimas notas pasan del final del texto, el artículo crece para que no se corten
    var alto = abajo + 20;
    var actual = parseFloat(articulo.style.minHeight) || 0;
    if (alto > articulo.offsetHeight && Math.abs(alto - actual) > 1) { articulo.style.minHeight = alto + 'px'; }
}

function recolocarNotas() {
    if (recolocando) { return; }
    recolocando = true;
    requestAnimationFrame(function () { recolocando = false; colocarNotas(); });
}

function prepararNotas() {
    if (!notasDeLaPagina().length) { return; }
    colocarNotas();
    window.addEventListener('resize', recolocarNotas);
    // Al imprimir, las notas vuelven al texto (en el papel no hay columna de notas); después, al margen
    window.addEventListener('beforeprint', function () { IMPRIMIENDO = true; colocarNotas(); });
    window.addEventListener('afterprint', function () { IMPRIMIENDO = false; colocarNotas(); });
    if (ANCHA.addEventListener) { ANCHA.addEventListener('change', recolocarNotas); }
    document.addEventListener('change', recolocarNotas);      // pestañas (input radio)
    document.addEventListener('toggle', recolocarNotas, true); // desplegables (toggle no sube: en captura)
    window.addEventListener('load', recolocarNotas);           // imágenes
    if (window.ResizeObserver) {                               // fórmulas, salidas de los bloques...
        var articulo = document.getElementById('article');
        if (articulo) { new ResizeObserver(recolocarNotas).observe(articulo); }
    }
    if (window.MathJax && MathJax.startup && MathJax.startup.promise) {
        MathJax.startup.promise.then(recolocarNotas);
    }
    // Pasar el ratón por una llamada resalta su nota (y al revés)
    document.addEventListener('mouseover', function (e) {
        var l = e.target.closest && e.target.closest('.nota-llamada');
        var nota = e.target.closest && e.target.closest('.side');
        var id = l ? l.getAttribute('data-nota') : (nota && nota.idNota) || null;
        notasDeLaPagina().forEach(function (n) {
            n.classList.toggle('nota-resaltada', !!id && n.idNota === id);
        });
        document.querySelectorAll('.nota-llamada').forEach(function (ll) {
            ll.classList.toggle('llamada-resaltada', !!id && ll.getAttribute('data-nota') === id);
        });
    });
}
trasDibujar(prepararNotas);

// Las etiquetas de las leyendas, como en los libros: «Figura 2.» en lugar de «Figura 2:»
// (markdeep las escribe como <b>Figura&nbsp;2:</b> al principio de la leyenda)
trasDibujar(function () {
    document.querySelectorAll('.imagecaption > b:first-child, .tablecaption > b:first-child, .listingcaption > b:first-child')
        .forEach(function (b) { b.textContent = b.textContent.replace(/:\s*$/, '.'); });
});

// Las FIGURAS, centradas y con la leyenda de su ancho (01-12-2026).
// 1. Varias imágenes en una línea con la leyenda en la última («![](a) ![](b) ![Figura…](c)», como las deja el
//    importador de LaTeX): markdeep toma la última por una imagen «en el texto» y la hace flotar a la derecha (a veces
//    dentro del bloque siguiente), y deja las demás en un párrafo alineado a la izquierda. Aquí se juntan en UNA figura:
//    las imágenes en una fila centrada (que se parte si no cabe) y la leyenda debajo. Solo si el párrafo de antes no
//    tiene más que imágenes: una imagen que flota de verdad junto al texto se queda como está.
// 2. La leyenda, del ancho de la figura (la imagen o la fila), con un mínimo de 320 px para que una imagen pequeña no
//    deje una columna estrecha de texto. Se mide al cargar las imágenes y al cambiar el ancho de la ventana.
trasDibujar(function () {
    document.querySelectorAll('.md div.image').forEach(function (fig) {
        if (!/float\s*:\s*right/.test(fig.getAttribute('style') || '')) { return; }
        var p = fig.previousElementSibling;
        if (!p || p.tagName !== 'P') { return; }
        var piezas = [], anclas = [], soloImagenes = true;
        Array.prototype.forEach.call(p.childNodes, function (n) {
            if (n.nodeType === 3) { if (n.textContent.replace(/​/g, '').trim()) { soloImagenes = false; } return; }
            if (n.nodeType !== 1) { return; }
            if (n.matches('a.target')) { anclas.push(n); }
            else if (n.tagName === 'IMG' || n.querySelector('img')) { piezas.push(n); }
            else if (n.tagName !== 'BR') { soloImagenes = false; }
        });
        if (!soloImagenes || !piezas.length) { return; }
        var fila = document.createElement('div');
        fila.className = 'figura-fila';
        piezas.forEach(function (n) { fila.appendChild(n); });
        var propia = Array.prototype.find.call(fig.children, function (n) {
            return n.tagName !== 'CENTER' && (n.tagName === 'IMG' || n.querySelector('img'));
        });
        if (propia) { fila.appendChild(propia); }
        // El ancho de cada imagen («![](a.svg width=45%)») es su parte de la fila: en la fila, el porcentaje de la imagen
        // se calcularía sobre su propia pieza (que mide lo que la imagen) y saldría siempre a su tamaño natural.
        Array.prototype.forEach.call(fila.children, function (n) {
            var img = n.tagName === 'IMG' ? n : n.querySelector('img');
            var m = img && /^\s*([0-9.]+)\s*%\s*$/.exec(img.getAttribute('width') || '');
            if (!m) { return; }
            n.style.width = Math.min(100, parseFloat(m[1])) + '%';
            if (n !== img) { img.style.width = '100%'; }
        });
        var leyenda = fig.querySelector(':scope > center');
        fig.insertBefore(fila, leyenda);                                   // (la fila, y la leyenda debajo)
        anclas.forEach(function (a) { fig.insertBefore(a, fig.firstChild); });
        fig.removeAttribute('style');
        fig.classList.add('figura-grupo');
        p.remove();
    });

    // 3. Un párrafo con SOLO imágenes sin leyenda («![](a) ![](b)», una fila), centrado como una imagen suelta
    //    (markdeep centra la imagen sola de un párrafo, pero deja varias en un párrafo normal, a la izquierda).
    document.querySelectorAll('.md p').forEach(function (p) {
        var imagenes = 0, solo = true;
        Array.prototype.forEach.call(p.childNodes, function (n) {
            if (n.nodeType === 3) { if (n.textContent.replace(/​/g, '').trim()) { solo = false; } return; }
            if (n.nodeType !== 1 || n.matches('a.target') || n.tagName === 'BR') { return; }
            if (n.tagName === 'IMG' || (n.tagName === 'A' && n.children.length === 1 && n.firstElementChild.tagName === 'IMG')) {
                imagenes++;
            } else { solo = false; }
        });
        if (solo && imagenes > 1) { p.classList.add('fila-imagenes'); }
    });

    var medir = function (fig) {
        var leyenda = fig.querySelector(':scope > center > .imagecaption');
        var contenido = fig.querySelector(':scope > .figura-fila') || fig.querySelector('img');
        if (!leyenda || !contenido) { return; }
        var ancho = Math.max(contenido.getBoundingClientRect().width, 320);
        leyenda.style.maxWidth = 'min(100%, ' + Math.ceil(ancho) + 'px)';
    };
    var figuras = Array.prototype.filter.call(document.querySelectorAll('.md div.image'), function (fig) {
        return !/float\s*:/.test(fig.getAttribute('style') || '');        // (las que flotan junto al texto, no)
    });
    var observador = window.ResizeObserver ? new ResizeObserver(function (cambios) {
        cambios.forEach(function (c) { var f = c.target.closest('div.image'); if (f) { medir(f); } });
    }) : null;
    figuras.forEach(function (fig) {
        medir(fig);
        var contenido = fig.querySelector(':scope > .figura-fila') || fig.querySelector('img');
        if (observador && contenido) { observador.observe(contenido); }
    });
});

// El final de cada demostración, para el cuadrado (□) del CSS: el último párrafo con contenido (markdeep deja uno
// vacío al final), o el último punto de una lista; si acaba en otra cosa (una tabla, código), una línea propia. Si la
// demostración ya acaba en un cuadrado escrito a mano (■, □, ∎…, también $\square$), no se pone otro.
trasDibujar(function () {
    document.querySelectorAll('.md .demo').forEach(function (demo) {
        var ultimo = null;
        for (var n = demo.lastElementChild; n; n = n.previousElementSibling) {
            if (n.classList.contains('admonition-title')) { break; }
            if (n.textContent.trim() || n.querySelector('img, svg, mjx-container')) { ultimo = n; break; }
        }
        if (ultimo && /[■□∎▪▫◻◼⬛⬜]\s*$/.test(ultimo.textContent)) { return; }
        while (ultimo && /^(OL|UL)$/.test(ultimo.tagName) && ultimo.lastElementChild) { ultimo = ultimo.lastElementChild; }
        if (!ultimo || !/^(P|LI)$/.test(ultimo.tagName)) {
            var linea = document.createElement('p');
            linea.className = 'fin-demo-solo';
            demo.appendChild(linea);
            ultimo = linea;
        }
        ultimo.classList.add('fin-demo');
    });
});

// Apunta `fn` para cuando markdeep termine de dibujar la página. Markdeep solo llama a UNA
// función (postRenderCallback: con markdeep 2, la última que se registra), y la necesitan
// varios scripts (este y ejecutable.js). El primero que llega registra un único despachador
// que llama a todas las apuntadas en window.libroTrasDibujar. (La misma función está en
// ejecutable.js: no importa cuál de los dos se cargue antes.)
function trasDibujar(fn) {
    if (!window.libroTrasDibujar) {
        window.libroTrasDibujar = [];
        var despachar = function () {
            window.libroTrasDibujar.forEach(function (f) {
                try { f(); } catch (e) { console.error(e); }
            });
        };
        window.markdeepOptions = window.markdeepOptions || [];
        if (Array.isArray(window.markdeepOptions)) {                       // markdeep 2
            window.markdeepOptions.push({ postRenderCallback: despachar });
        } else {                                                            // markdeep 1
            var anterior = window.markdeepOptions.postRenderCallback;
            window.markdeepOptions.postRenderCallback = function () { if (anterior) { anterior(); } despachar(); };
        }
    }
    window.libroTrasDibujar.push(fn);
}

// Las llamadas de las notas de un título (vacías, con su número en data-numero: ver la pasada 1): el número, en el
// título; en los índices que copian el título (el del lado, el de la página), fuera.
trasDibujar(function llamadasDeTitulos() {
    document.querySelectorAll('sup.nota-llamada[data-numero]').forEach(function (s) {
        if (s.closest('h1, h2, h3, h4, h5, h6') && !s.closest('.tocTitle')) { s.textContent = s.getAttribute('data-numero'); }
        else { s.remove(); }
    });
});

// Una tabla sin cabecera: markdeep la exige, así que se escribe vacía (`|  |  |` antes de la raya, como hace el
// importador de LaTeX con un tabular sin rayas); esa fila no se ve (clase «sin-cabecera», en newsmag2.css).
trasDibujar(function () {
    document.querySelectorAll('table tr').forEach(function (tr) {
        var th = tr.querySelectorAll(':scope > th');
        if (th.length && Array.prototype.every.call(th, function (c) { return !c.textContent.trim(); })) {
            tr.classList.add('sin-cabecera');
        }
    });
});

// Pestañas SINCRONIZADAS (solo los bloques `:::tabs sincronizadas`: en los demás, unas «Ejemplo 1», «Ejemplo 2»… de
// bloques distintos no tienen nada que ver): al elegir una pestaña (p. ej. «Julia»), las de los demás bloques
// sincronizados de la página que tengan otra con ese mismo título pasan también a ella, y el navegador lo recuerda (localStorage) para las demás
// páginas del códice: el lector elige una vez, por ejemplo, el lenguaje en que quiere ver los fragmentos de código.
trasDibujar(function pestanasSincronizadas() {
    var CLAVE = 'codice.pestana';
    var titulo = function (input) {
        var l = document.querySelector('label[for="' + input.id + '"]');
        return l ? l.textContent.trim() : '';
    };
    var grupos = Array.prototype.slice.call(document.querySelectorAll('.md .tabs.sincronizadas'));
    if (grupos.length < 1) { return; }
    var elegir = function (nombre) {
        grupos.forEach(function (g) {
            g.querySelectorAll(':scope > input[type="radio"]').forEach(function (r) {
                if (!r.checked && titulo(r) === nombre) { r.checked = true; }
            });
        });
    };
    var guardada = null;
    try { guardada = localStorage.getItem(CLAVE); } catch (e) { /* sin almacenamiento (file://…) */ }
    if (guardada) { elegir(guardada); }
    grupos.forEach(function (g) {
        g.querySelectorAll(':scope > input[type="radio"]').forEach(function (r) {
            r.addEventListener('change', function () {
                if (!r.checked) { return; }
                var nombre = titulo(r);
                elegir(nombre);
                try { localStorage.setItem(CLAVE, nombre); } catch (e) { /* nada */ }
            });
        });
    });
});

// La señal para MathJax (su configuración, en markdeep2.min.js, espera a window.libroPaginaLista): cuando el
// despachador ha llamado a TODAS las funciones apuntadas (las de los scripts que se registran después, también: el
// setTimeout corre al acabar la vuelta entera). Si MathJax dibujaba antes, los retoques de esos scripts (numerar,
// mover notas, plegar...) dejaban fórmulas sin dibujar o con las extensiones a medias (\boldsymbol en rojo).
trasDibujar(function () { setTimeout(function () { window.libroPaginaLista = true; }, 0); });

// ---------- MathJax, con lo que el lector eligió en su menú ----------
// El menú de MathJax (botón derecho en una fórmula) tiene opciones de accesibilidad («Explorador», «Fórmulas plegables»), y
// las recuerda en el navegador para toda la web. MathJax las carga TARDE, cuando ya va a dibujar, y vuelve a dibujarlo todo:
// si su diccionario no ha llegado aún, falla («MathJax retry»), no avisa de que ha acabado y la página se quedaba tapada
// hasta los 20 s, con las fórmulas sin dibujar (visto el 27-12-2026). Pedidas desde el principio, las espera bien.
// Lo usa la configuración de MathJax de md/markdeep2.min.js (retocada) y la de aquí abajo. (Las dos, con input: ['tex']: la
// accesibilidad añade el lector de MathML, que al dibujar algo más —las preguntas— tomaba por fórmulas nuevas las copias
// ocultas para los lectores de pantalla, y las repetía dentro.)
window.libroMathJaxDelMenu = function () {
    var p = {};
    try { p = JSON.parse(localStorage.getItem('MathJax-Menu-Settings')) || {}; } catch (e) { /* sin almacenamiento */ }
    return (p.collapsible ? ['a11y/complexity'] : []).concat(p.explorer ? ['a11y/explorer'] : []);
};

// ---------- MathJax, si falla su descarga ----------
// Viene de internet en seis ficheros, y basta con que falle uno (un corte de un momento) para que no dibuje NADA: la
// página se quedaba con las fórmulas en TeX, \(…\), hasta recargarla. Al primer fallo se empieza de nuevo, con la misma
// configuración: de otro servidor, y si tampoco, del primero (por si ya ha vuelto). Solo cuando el navegador da el
// fallo, no por tardar: dos MathJax a la vez se estropean.
(function () {
    var OTROS = ['https://unpkg.com/mathjax@3.2.2/es5/', 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/'];
    var intento = 0, esperando = false;
    window.addEventListener('error', function (e) {
        var s = e.target;
        if (!s || s.tagName !== 'SCRIPT' || !/\/mathjax@3[^/]*\//.test(s.src) || esperando) { return; }
        if (intento >= OTROS.length) { window.libroSinFormulas = true; return; }      // (que se vea la página: md/tema.js)
        esperando = true;                              // (si fallan varios a la vez, un solo intento)
        setTimeout(function () {
            esperando = false;
            document.querySelectorAll('script[src*="/mathjax@3"]').forEach(function (x) { x.remove(); });
            window.MathJax = {
                loader: {load: ['input/tex', 'output/chtml', '[tex]/mathtools', '[tex]/boldsymbol', '[tex]/color', '[tex]/cancel'].concat(window.libroMathJaxDelMenu())},
                tex: {packages: {'[+]': ['mathtools', 'boldsymbol', 'color', 'cancel']}, tags: 'ams'},
                startup: {input: ['tex'], pageReady: function () {
                    return new Promise(function (ok) {
                        (function esperar() { if (window.libroPaginaLista) { ok(); } else { setTimeout(esperar, 50); } })();
                    }).then(function () { return MathJax.startup.defaultPageReady(); });
                }}
            };
            var n = document.createElement('script');
            n.src = OTROS[intento++] + 'tex-chtml.js';
            document.head.appendChild(n);
        }, intento ? 3000 : 800);
    }, true);
})();
})();

} catch (e) { console.error(e); }
/* servidor.js */
try {
// =====================================================================
// servidor.js — dónde está el SERVIDOR DEL CÓDICE (Julia/Servidor/arrancar.jl) que ejecuta los bloques
//
// window.libroServidor() → promesa de {url, salud} (salud: lo que responde /api/salud) o null si no hay ninguno.
// La comparten ejecutable.js (los bloques ejecutables) y asistente.js («Pregunta al libro»): se busca una vez por página.
//
//   - Si la página fija window.LIBRO_SERVIDOR, solo ese.
//   - Si la página la sirve un servidor de este ordenador (http://127.0.0.1:…), él mismo.
//   - Si no (la web del códice), el del lector: arrancar.jl abre el primer puerto libre entre el 8100 y el 8119 (en
//     algunos ordenadores el 8100 está ocupado, por otro programa o porque Windows lo reserva; y un lector puede tener
//     abiertos los servidores de varios códices). Vale el que dice ser de ESTE códice (salud.clave = LIBRO.clave, el
//     nombre en clave de libro.toml); a falta de ese, uno que no dice su clave (un paquete de prácticas anterior a
//     esto, siempre en el 8100). Primero se pregunta en el puerto de la última vez y en el 8100, para que lo habitual
//     no toque puertos cerrados; después, en los demás a la vez (un puerto cerrado responde al instante).
// Si cambia el rango, cambiarlo también en arrancar.jl (src/puertos.jl).
// =====================================================================
(function () {
    'use strict';
    var PUERTOS = [];
    for (var p = 8100; p <= 8119; p++) { PUERTOS.push(p); }
    var GUARDADO = 'libro-servidor-puerto';
    var promesa = null;

    /** Lo que responde /api/salud en `url`, o null (sin servidor, otra cosa, o más de `espera` ms). */
    function salud(url, espera) {
        var control = new AbortController();
        var reloj = setTimeout(function () { control.abort(); }, espera);
        return fetch(url + '/api/salud', {signal: control.signal})
            .then(function (r) { return r.json(); })
            .then(function (j) { return j && j.ok === true ? j : null; })
            .catch(function () { return null; })
            .then(function (j) { clearTimeout(reloj); return j; });
    }

    function clave() { return (window.LIBRO && window.LIBRO.clave) || ''; }
    var url = function (p) { return 'http://127.0.0.1:' + p; };
    function delLibro(j) { return j && j.clave === clave(); }

    function recordado() {
        try { return parseInt(sessionStorage.getItem(GUARDADO), 10) || null; } catch (e) { return null; }
    }
    function recordar(p) {
        try { sessionStorage.setItem(GUARDADO, String(p)); } catch (e) { /* sin sessionStorage: nada */ }
    }

    function buscar() {
        if (window.LIBRO_SERVIDOR) {
            return salud(window.LIBRO_SERVIDOR, 5000).then(function (j) {
                return j ? {url: window.LIBRO_SERVIDOR, salud: j} : null;
            });
        }
        var local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && location.protocol === 'http:';
        if (local) {
            return salud(location.origin, 5000).then(function (j) { return j ? {url: location.origin, salud: j} : null; });
        }
        var primeros = [recordado(), PUERTOS[0]].filter(function (p, i, a) {
            return PUERTOS.indexOf(p) >= 0 && a.indexOf(p) === i;
        });
        var sinClave = null;                               // (un servidor antiguo, por si no aparece el de este códice)
        var probar = function (k) {
            if (k >= primeros.length) { return null; }
            return salud(url(primeros[k]), 5000).then(function (j) {
                if (delLibro(j)) { return {puerto: primeros[k], salud: j}; }
                if (j && j.clave === undefined && !sinClave) { sinClave = {puerto: primeros[k], salud: j}; }
                return probar(k + 1);
            });
        };
        return Promise.resolve(probar(0)).then(function (hallado) {
            if (hallado) { return hallado; }
            var resto = PUERTOS.filter(function (p) { return primeros.indexOf(p) < 0; });
            return Promise.all(resto.map(function (p) { return salud(url(p), 5000); })).then(function (js) {
                for (var i = 0; i < js.length; i++) {
                    if (delLibro(js[i])) { return {puerto: resto[i], salud: js[i]}; }
                }
                for (i = 0; i < js.length && !sinClave; i++) {
                    if (js[i] && js[i].clave === undefined) { sinClave = {puerto: resto[i], salud: js[i]}; }
                }
                return sinClave;
            });
        }).then(function (h) {
            if (!h) { return null; }
            recordar(h.puerto);
            return {url: url(h.puerto), salud: h.salud};
        });
    }

    window.libroServidor = function () {
        if (!promesa) { promesa = buscar(); }
        return promesa;
    };
})();

} catch (e) { console.error(e); }
/* ejecutable.js */
try {
/* =====================================================================
   ejecutable.js — bloques de código que se pueden ejecutar desde la página
   del sistema de códices (se configura para cada libro con libro.toml)
   Lo carga el tema md/tema.js en todas las páginas; solo actúa si la página
   tiene algún bloque ejecutable:

       ~~~~Julia live
       include("Ejemplo.jl")
       suma_hasta(10)
       ~~~~

   (también sangrado, dentro de un !!!ejemplo, de una pestaña...).

   El LENGUAJE es la primera palabra de la valla (~~~~ Julia live, ~~~~ Python live,
   ~~~~ JS live): markdeep-plus.js lo deja en la clase lenguaje-… del bloque. Cada
   lenguaje tiene su ejecutor (EJECUTORES, abajo: Julia, en el servidor del códice;
   JavaScript y Python, en el propio navegador, md/ejecutor_javascript.js y
   md/ejecutor_python.js, con Pyodide, también sin servidor y en la web publicada; Python, en el
   servidor si este lo ejecuta —con uv: Julia/Servidor/src/python.jl—, con cualquier paquete) y su
   sesión: los bloques de un lenguaje no ven lo de otro. Un
   bloque de un lenguaje sin ejecutor se ve con su código, su resultado guardado si
   lo hay y un aviso.

   El código lo ejecuta el SERVIDOR DEL CURSO, que el alumno arranca en su
   ordenador (Julia/Servidor/arrancar.jl). Los bloques de una página
   comparten una SESIÓN, como un cuaderno: lo que define un bloque lo usan los
   siguientes. Si se ejecuta un bloque sin haber ejecutado los anteriores, se
   ejecutan antes ellos, en orden.

   Opciones de la página (en su primera línea, antes de tema.js):
       <script>libroLive = {folder: 'Julia/Librerias'};</script>
   folder: la carpeta (desde la raíz del libro) donde se buscan los include("...")
            del código: la de las librerías del libro ([codigo] librerias en
            libro.toml); los bloques las cargan sin ruta, include("Ejemplo.jl").

   Sin servidor: si junto a la página hay resultados guardados (index.html →
   index.salidas.js, los escribe Julia/Servidor/guardar_resultados.jl), se
   muestran bajo cada bloque; si no, una nota dice cómo arrancar el servidor.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };
    // Qué es cada nombre del índice de la ayuda (su `tipo`, en español), como lo ve el lector
    var CLASES = {'función': t('función'), 'tipo': t('tipo'), 'constante': t('constante')};
    // Los segundos con la coma decimal del idioma (en español, «1,25 s»)
    var COMA = (1.5).toLocaleString(I18N ? I18N.codigo : 'es').replace(/\d/g, '') || ',';
    function decimal(x) { return String(x).replace('.', COMA); }

    // La carpeta de las librerías del libro (libro.toml, que aplicar.jl escribe en md/tema.js)
    function LIBRERIAS() { return (window.LIBRO && window.LIBRO.librerias) || 'Julia/Librerias'; }
    // El nombre en clave del libro: el del paquete de prácticas (carpeta y .zip; libro.toml, como arriba)
    function CLAVE_LIBRO() { return (window.LIBRO && window.LIBRO.clave) || 'Libro'; }

    // ── Los lenguajes ────────────────────────────────────────────────────────────
    // Cómo se llama cada uno y cómo es su consola (modo `repl`); uno que no esté aquí se nombra por su clase
    var LENGUAJES = {
        julia:      {nombre: 'Julia',      prompt: 'julia> ', sigue: '       '},
        python:     {nombre: 'Python',     prompt: '>>> ',    sigue: '... '},
        javascript: {nombre: 'JavaScript', prompt: '> ',      sigue: '... '}
    };
    var SINONIMOS = {js: 'javascript', py: 'python', python3: 'python', jl: 'julia'};   // (los de src/bloques.jl)
    function lenguajeDe(div) {
        var m = /(?:^|\s)lenguaje-([a-z0-9]+)/.exec(div.className), l = m ? m[1] : 'julia';
        return SINONIMOS[l] || l;
    }
    function infoLenguaje(l) {
        return LENGUAJES[l] || {nombre: l.charAt(0).toUpperCase() + l.slice(1), prompt: '> ', sigue: '  '};
    }
    // QUIÉN ejecuta cada lenguaje: 'servidor', el servidor del códice (si su /api/salud lo cuenta entre sus
    // `lenguajes`; uno antiguo, sin esa lista, solo Julia), o 'navegador', un script de md/ (ejecutor_<lenguaje>.js)
    // que deja en window.LibroEjecutores[lenguaje] {sesion, ejecutar, reiniciar, detener}. Un lenguaje que no está
    // aquí no se ejecuta.
    var EJECUTORES = {julia: 'servidor', javascript: 'navegador', python: 'navegador'};
    var lenguajesDelServidor = ['julia'];
    function ejecutable(l, activo) {
        return EJECUTORES[l] === 'navegador' || (EJECUTORES[l] === 'servidor' && activo && lenguajesDelServidor.indexOf(l) >= 0);
    }
    // El lenguaje principal del códice (el primero de libro.toml, que aplicar.jl escribe en md/tema.js si hay varios)
    // y la carpeta de las librerías de cada uno, donde se buscan los include/import de sus bloques
    var OTROS = (window.LIBRO && window.LIBRO.lenguajes) || null;
    var PRINCIPAL = OTROS ? Object.keys(OTROS)[0] : 'julia';
    // Los MÓDULOS que solo funcionan con el servidor del códice ([codigo.<lenguaje>] solo_servidor de libro.toml, que
    // aplicar.jl escribe en md/tema.js: p. ej. dowhy, que Pyodide no instala). Si un bloque de la página importa uno,
    // ninguno de su lenguaje se ejecuta en el navegador (comparten la sesión): se ven sus resultados guardados y
    // «Ejecutar» pide el servidor, en vez de cargar el ejecutor del navegador para fallar
    var SOLO_SERVIDOR = (window.LIBRO && window.LIBRO.solo_servidor) || {};
    var soloServidorAqui = {};                 // lenguaje → los de esos módulos que importa la página
    function buscarSoloServidor() {
        Object.keys(SOLO_SERVIDOR).forEach(function (l) {
            var vistos = [];
            SOLO_SERVIDOR[l].forEach(function (m) {
                var e = m.replace(/[.]/g, '\\.');
                var re = new RegExp('^[ \\t]*(?:from[ \\t]+' + e + '\\b|import[ \\t]+(?:[\\w.]+[ \\t]*,[ \\t]*)*' + e + '\\b)', 'm');
                if (bloques.some(function (b) { return b.lenguaje === l && re.test(b.original); })) { vistos.push(m); }
            });
            if (vistos.length) { soloServidorAqui[l] = vistos; }
        });
    }
    function soloConServidor(b) { return EJECUTORES[b.lenguaje] === 'navegador' && !!soloServidorAqui[b.lenguaje]; }
    function notaSoloServidor(b, guardado) {
        return notaSinServidor((guardado ? t('Resultado guardado. ') : '') +
            t('Para ejecutarlo hace falta el servidor del códice, con Python (la página usa {modulos}, que no funciona en el navegador): ',
              {modulos: soloServidorAqui[b.lenguaje].join(', ')}));
    }
    function carpetaDe(l) {
        if (l === PRINCIPAL) { return opciones.folder || LIBRERIAS(); }
        // (sin declarar en libro.toml: <Lenguaje>/Librerias, como lenguajes_codigo de Julia/Servidor/src/configuracion.jl)
        return (OTROS && OTROS[l]) || (l.charAt(0).toUpperCase() + l.slice(1) + '/Librerias');
    }

    var AQUI = document.currentScript.src.replace(/[^/]*$/, '');      // la carpeta md/
    // cómo arrancar el servidor: en el idioma del códice si tiene su versión (Julia/Servidor/index.<código>.html)
    var GUIAS_TRADUCIDAS = ['en'];
    var IDIOMA_GUIA = window.CODICE_IDIOMA ? window.CODICE_IDIOMA.codigo : 'es';
    var GUIA = AQUI + '../Julia/Servidor/index.' +
               (GUIAS_TRADUCIDAS.indexOf(IDIOMA_GUIA) >= 0 ? IDIOMA_GUIA + '.' : '') + 'html';
    // Página servida por el propio servidor: él mismo; si no (web del libro), el del alumno en su ordenador, en el puerto
    // en que lo encuentre servidor.js (servidorActivo, abajo, lo deja aquí antes de la primera petición)
    var SERVIDOR = window.LIBRO_SERVIDOR || 'http://127.0.0.1:8100';

    // ── Esperar a que markdeep dibuje la página ──────────────────────────────────
    var hecho = false;
    function alTerminar() { if (hecho) { return; } hecho = true; empezar(); }
    trasDibujar(alTerminar);

    /**
     * Apunta `fn` para cuando markdeep termine de dibujar la página. Markdeep solo llama a UNA
     * función (postRenderCallback: con markdeep 2, la última que se registra), y la necesitan
     * varios scripts (este y markdeep-plus.js). El primero que llega registra un único
     * despachador que llama a todas las apuntadas en window.libroTrasDibujar. (La misma función
     * está en markdeep-plus.js: no importa cuál de los dos se cargue antes.)
     */
    function trasDibujar(fn) {
        if (!window.libroTrasDibujar) {
            window.libroTrasDibujar = [];
            var despachar = function () {
                window.libroTrasDibujar.forEach(function (f) {
                    try { f(); } catch (e) { console.error(e); }
                });
            };
            window.markdeepOptions = window.markdeepOptions || [];
            if (Array.isArray(window.markdeepOptions)) {                       // markdeep 2
                window.markdeepOptions.push({postRenderCallback: despachar});
            } else {                                                            // markdeep 1
                var anterior = window.markdeepOptions.postRenderCallback;
                window.markdeepOptions.postRenderCallback = function () { if (anterior) { anterior(); } despachar(); };
            }
        }
        window.libroTrasDibujar.push(fn);
    }

    // ── Utilidades ────────────────────────────────────────────────────────────────
    function el(etiqueta, atributos, hijos) {
        var e = document.createElement(etiqueta);
        Object.keys(atributos || {}).forEach(function (k) {
            if (k === 'texto') { e.textContent = atributos[k]; } else if (k !== 'icono') { e.setAttribute(k, atributos[k]); }
        });
        if (atributos && atributos.icono) { e.insertAdjacentHTML('afterbegin', window.libroIcono(atributos.icono)); }   // (md/iconos.js)
        (hijos || []).forEach(function (h) { if (h) { e.append(h); } });
        return e;
    }

    /** El código sin espacios al final de cada línea (para compararlo con los resultados guardados). */
    function normalizar(codigo) {
        return codigo.replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); })
                     .join('\n').replace(/^\n+|\n+$/g, '');
    }

    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = el('script', {src: src});
            s.onload = bien; s.onerror = mal;
            document.head.append(s);
        });
    }

    function peticion(ruta, datos) {
        return fetch(SERVIDOR + ruta, {
            method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(datos)
        }).then(function (r) { return r.json(); });
    }

    /** ¿Está el servidor en marcha? Devuelve su respuesta ({ok, version, paquete}) o null. */
    function servidorActivo() {
        return window.libroServidor().then(function (s) {
            if (!s) { return null; }
            SERVIDOR = s.url;
            return s.salud;
        });
    }

    // ── ¿Tiene el alumno las prácticas al día? ───────────────────────────────────
    // El servidor dice la fecha de su paquete de prácticas (`paquete`; vacía en la copia del
    // profesor) y la web publica la del último paquete en descargas/version.json (las dos las
    // escribe empaquetar.jl). Si la del alumno es anterior, se le avisa una vez por página.
    var DESCARGAS = AQUI + '../descargas/';

    function comprobarVersion(paquete) {
        if (!paquete) { return; }
        fetch(DESCARGAS + 'version.json', {cache: 'no-store'})
            .then(function (r) { return r.json(); })
            .then(function (web) {
                if (!web.paquete || web.paquete <= paquete) { return; }
                var fecha = function (p) {         // «2026-12-10T12:30» → «2026-12-10 a las 12:30»
                    var i = p.indexOf('T');
                    return i < 0 ? p : t('{dia} a las {hora}', {dia: p.slice(0, i), hora: p.slice(i + 1)});
                };
                var cerrar = el('button', {type: 'button', class: 'ej-aviso-cerrar', title: t('Cerrar'), texto: '×'});
                var aviso = el('div', {class: 'ej-aviso', role: 'status'}, [
                    cerrar,
                    el('strong', {texto: t('Hay prácticas nuevas. ')}),
                    document.createTextNode(t('Las tuyas son del {suyas} y en la web hay unas del {web}: algunos bloques podrían no funcionar. ',
                                              {suyas: fecha(paquete), web: fecha(web.paquete)})),
                    el('a', {href: DESCARGAS + CLAVE_LIBRO() + '-practicas.zip', texto: t('Descarga el paquete nuevo')}),
                    document.createTextNode(t(' y sustituye con él tu carpeta {carpeta} (tu trabajo en mis_practicas no se toca; ',
                                              {carpeta: CLAVE_LIBRO()})),
                    el('a', {href: AQUI + '../Julia/empieza.html#actualizar', texto: t('cómo hacerlo')}),
                    document.createTextNode(').')]);
                cerrar.addEventListener('click', function () { aviso.remove(); });
                document.body.append(aviso);
            })
            .catch(function () {});        // sin version.json (p. ej., página abierta como fichero): nada
    }

    // ── Estado de la página ───────────────────────────────────────────────────────
    var opciones = window.libroLive || {};
    var PAGINA = location.pathname;                      // cada página tiene su sesión en el servidor
    var bloques = [];                                    // {pre, original, editor, salida, estado, ...}
    var sesiones = {};                                   // la sesión de cada lenguaje (cambia si su ejecutor se reinicia)
    var ejecutados = new Set();                          // bloques ya ejecutados en esa sesión
    // Lo que COMPARTEN los bloques con los de otros lenguajes (compartir(nombre, valor) en Julia o Python…): nombre →
    // datos, lo último que se compartió con ese nombre. Al abrir la página, lo de los resultados guardados (así un
    // bloque de JavaScript dibuja lo que calculó Julia también sin servidor); después, lo que se ejecuta
    var compartido = {};
    var guardadosListos = null;                          // (la promesa de los resultados guardados)
    function recogerCompartido(r) { if (r && r.compartido) { Object.assign(compartido, r.compartido); } }
    var cola = Promise.resolve();                        // las ejecuciones van de una en una

    // ── Sin servidor: qué hacer ──────────────────────────────────────────────────
    /**
     * La nota que explica cómo ejecutar el bloque. Una página abierta como fichero no puede usar el
     * servidor (por seguridad, no acepta páginas de disco): se ofrece abrir esta misma página desde él.
     */
    function notaSinServidor(inicio) {
        var nodos = [document.createTextNode(inicio),
                     el('a', {href: GUIA, texto: t('arranca el servidor del libro')})];
        if (location.protocol === 'file:') {
            var raiz = AQUI.replace(/md\/$/, '');                               // la carpeta del libro
            var relativa = location.href.split('#')[0].slice(raiz.length);
            nodos.push(document.createTextNode(t(' y abre ')),
                       el('a', {href: 'http://127.0.0.1:8100/' + relativa, texto: t('esta página desde él')}),
                       document.createTextNode('.'));
        } else {
            nodos.push(document.createTextNode(t(' y recarga la página.')));
        }
        return el('div', {class: 'ej-guardado'}, nodos);
    }

    // ── Mostrar un resultado ─────────────────────────────────────────────────────
    // El aviso de los resultados guardados se muestra UNA vez por página, en el primer bloque
    // (en una página con decenas de bloques, repetirlo en todos era ruido)
    var avisoGuardados = null;
    function mostrar(b, r, guardado) {
        b.salida.textContent = '';
        if (guardado && (!avisoGuardados || avisoGuardados === b)) {
            avisoGuardados = b;
            b.salida.append(notaSinServidor(t('Resultados guardados: para ejecutar y modificar los bloques de esta página, ')));
        }
        if (r.consola) {                         // bloque en modo consola: una entrada por expresión
            r.consola.forEach(function (e) { mostrarPartes(b.salida, e, true, b.lenguaje); });
        } else {
            mostrarPartes(b.salida, r, false);
        }
        b.salida.hidden = !b.salida.childNodes.length;
        // En modo consola el código ya aparece en la salida (tras "julia>", ">>>"…): el bloque original
        // se oculta mientras haya resultado (el editor y "Reiniciar" lo vuelven a mostrar)
        if (b.consola) {
            b.conResultado = !!r.consola;
            if (!b.editando) { b.pre.hidden = b.conResultado; }
        }
    }

    /**
     * Lo que produjo un trozo de código: el texto que escribió, sus figuras, su valor y su error.
     * En modo consola, delante va el propio código tras el indicador de su lenguaje ("julia>", ">>>"…).
     */
    function mostrarPartes(destino, r, conCodigo, lenguaje) {
        if (conCodigo) {
            var lineas = r.codigo.split('\n'), info = infoLenguaje(lenguaje || 'julia');
            var pre = el('pre', {class: 'ej-entrada'});
            lineas.forEach(function (l, i) {
                pre.append(el('span', {class: 'ej-prompt', texto: i === 0 ? info.prompt : info.sigue}),
                           document.createTextNode(l + (i < lineas.length - 1 ? '\n' : '')));
            });
            destino.append(pre);
        }
        if (r.salida) { destino.append(el('pre', {class: 'ej-texto', texto: r.salida})); }
        (r.figuras || []).forEach(function (f) {
            var img = el('img', {class: 'ej-figura', src: 'data:' + f.tipo + ';base64,' + f.datos, alt: t('figura')});
            destino.append(img);
            if (f.plotly) { hacerInteractiva(img, f.plotly); }
        });
        (r.controles || []).forEach(function (c) { destino.append(c); });   // sus controles (deslizador, boton)
        (r.lienzos || []).forEach(function (c) { destino.append(c); });     // el lienzo vivo (bloques de JavaScript)
        if (r.valor) { destino.append(el('pre', {class: 'ej-valor', texto: r.valor})); }
        if (r.compartido && Object.keys(r.compartido).length) {
            destino.append(el('div', {class: 'ej-compartido', title: t('Lo leen los bloques de otros lenguajes de la página'),
                                      texto: t('⇄ comparte {nombres}', {nombres: Object.keys(r.compartido).join(', ')})}));
        }
        if (r.error) { destino.append(el('pre', {class: 'ej-error', texto: r.error})); }
    }

    /**
     * Bloques `~~~~ Julia live interactivo`: la figura llega también en el formato de Plotly y se
     * dibuja con plotly.js (girar en 3D, acercar, ver el valor de cada punto). plotly.js pesa mucho
     * (4,5 MB): se carga solo la primera vez que hace falta. Hasta entonces, o si no se puede cargar,
     * se ve la imagen.
     */
    var plotlyCargado = null;
    function hacerInteractiva(img, json) {
        if (!plotlyCargado) { plotlyCargado = window.Plotly ? Promise.resolve() : cargarScript(AQUI + 'plotly.min.js'); }
        plotlyCargado.then(function () {
            var fig = typeof json === 'string' ? JSON.parse(json) : json;
            var layout = fig.layout || {};
            // Varias gráficas juntas (juntar): las series con el mismo nombre (el dígito "3" en PCA y en
            // t-SNE) forman un grupo, con una sola entrada en la leyenda, que las oculta o muestra a la vez
            var vistos = {};
            (fig.data || []).forEach(function (s) {
                if (!s.name) { return; }
                s.legendgroup = s.name;
                if (vistos[s.name]) { s.showlegend = false; }
                if (s.showlegend !== false) { vistos[s.name] = true; }
            });
            var alto = layout.height || 400;
            var ancho = layout.width || 600;
            delete layout.width;                      // se adapta al ancho de la página (hasta su ancho original)
            layout.autosize = true;
            var div = el('div', {class: 'ej-figura ej-interactiva'});
            div.style.height = alto + 'px';
            div.style.maxWidth = ancho + 'px';
            img.replaceWith(div);
            return Plotly.newPlot(div, fig.data, layout, {responsive: true, displaylogo: false, locale: I18N ? I18N.codigo : 'es'});
        }).catch(function () {});                    // sin plotly.js: se queda la imagen
    }

    /**
     * El estado del bloque, junto a sus botones. Mientras está ocupado lleva delante un círculo que
     * gira; `extra` son nodos que se añaden detrás del texto (p. ej. un enlace).
     */
    function ponerEstado(b, texto, clase, extra) {
        b.estado.textContent = '';
        if (clase === 'ej-ocupado') { b.estado.append(el('span', {class: 'ej-giro', 'aria-hidden': 'true'})); }
        b.estado.append(document.createTextNode(texto));
        (extra || []).forEach(function (n) { b.estado.append(n); });
        if (b.marcaTiempo && b.marcaTiempo.textContent) { b.estado.append(b.marcaTiempo); }   // el cronómetro sigue
        b.estado.className = 'ej-estado ' + (clase || '');
    }

    /** Un enlace que lleva a otro bloque de la página (al que se está ejecutando, al que falló...). */
    function enlaceA(b, texto) {
        var a = el('a', {href: '#', class: 'ej-ir', texto: texto, title: t('Ir a ese bloque')});
        a.addEventListener('click', function (e) {
            e.preventDefault();
            b.pre.closest('.ej').scrollIntoView({behavior: 'smooth', block: 'center'});
        });
        return a;
    }

    /**
     * Cronómetro en el estado del bloque: a partir de 2 s añade " · N s", para que se vea que
     * sigue trabajando. Devuelve la función que lo para.
     */
    function cronometro(b) {
        var inicio = Date.now();
        var marca = b.marcaTiempo = el('span', {class: 'ej-tiempo'});      // ponerEstado la vuelve a poner
        var id = setInterval(function () {
            var s = Math.round((Date.now() - inicio) / 1000);
            if (s < 2) { return; }
            marca.textContent = t(' · {s} s', {s: s});
            if (!marca.isConnected) { b.estado.append(marca); }
        }, 1000);
        return function () { clearInterval(id); marca.remove(); b.marcaTiempo = null; };
    }

    function codigoDe(b) { return b.editando ? b.editor.value : b.original; }

    // ── Lo que puede haber quedado desfasado ──────────────────────────────────────
    // No hay actualización en cascada (como en un cuaderno de Jupyter): al volver a ejecutar un bloque, los
    // siguientes que ya se ejecutaron conservan su salida. Se marcan (los de su lenguaje, que usan su sesión; y
    // todos, si el bloque ha compartido algo en la pizarra) y el bloque ofrece ejecutarlos. Al editar un bloque, su
    // salida avisa de que el código ha cambiado.
    function marcarDesfasado(x, motivo, icono) {
        var aviso = x.salida.querySelector(':scope > .ej-desfasado');
        if (!motivo) {
            if (aviso) { aviso.remove(); }
            x.salida.classList.remove('ej-viejo');
            return;
        }
        if (!aviso) { aviso = el('div', {class: 'ej-desfasado'}); x.salida.prepend(aviso); }
        aviso.dataset.icono = icono;
        window.libroIcono.poner(aviso, icono, motivo);
        x.salida.classList.add('ej-viejo');
    }
    function marcarSiguientes(b, r) {
        var comparte = !!(r && r.compartido && Object.keys(r.compartido).length);
        var siguientes = bloques.filter(function (x) {
            return x.indice > b.indice && x.ejecutable && ejecutados.has(x.indice) && (x.lenguaje === b.lenguaje || comparte);
        });
        siguientes.forEach(function (x) {
            if (!x.enLote) { marcarDesfasado(x, t('Un bloque anterior se ha vuelto a ejecutar: este resultado puede haber quedado desfasado.'), 'aviso'); }
        });
        if (!siguientes.length || b.enLote) { return; }
        var n = siguientes.length;
        var boton = el('button', {type: 'button', class: 'ej-boton', icono: 'ejecutar', texto: tn(n, 'Ejecutarlo', 'Ejecutarlos'),
                                  title: t('Volver a ejecutar, en orden, los bloques siguientes que ya se habían ejecutado')});
        var aviso = el('div', {class: 'ej-siguientes'}, [
            document.createTextNode(tn(n, 'El bloque siguiente, que ya se había ejecutado, puede haber quedado desfasado (no se actualizan solos). ',
                                          'Los {n} bloques siguientes, que ya se habían ejecutado, pueden haber quedado desfasados (no se actualizan solos). ')),
            boton]);
        boton.addEventListener('click', function () {
            aviso.remove();
            siguientes.forEach(function (x) {
                if (x.salida.classList.contains('ej-viejo')) { x.enLote = true; ejecutar(x.indice); }
            });
        });
        b.salida.append(aviso);
    }
    function revisarEdicion(b) {
        if (b.codigoEjecutado === undefined || !b.salida.childNodes.length) { return; }
        var viejo = b.salida.querySelector(':scope > .ej-desfasado');
        if (codigoDe(b) !== b.codigoEjecutado) {
            marcarDesfasado(b, t('Has cambiado el código: esta salida es la del código de antes (ejecútalo para ver la nueva).'), 'notas');
        } else if (viejo && viejo.dataset.icono === 'notas') {
            marcarDesfasado(b, null);
        }
    }

    // ── Ejecutar ─────────────────────────────────────────────────────────────────
    function ejecutarUno(b) {
        marcarDesfasado(b, null);
        b.codigoEjecutado = codigoDe(b);
        ponerEstado(b, t('ejecutando…'), 'ej-ocupado');
        b.salida.hidden = false;
        b.salida.classList.add('ej-pendiente');
        return ejecutorDe(b.lenguaje).ejecutar(b)
            .then(function (r) {
                b.salida.classList.remove('ej-pendiente');
                recogerCompartido(r);
                mostrar(b, r, false);
                if (!r.detenido) { ofrecerExplicacion(b, r); }
                apuntarSesion(b.lenguaje, r.sesion || null);   // (si su ejecutor se ha reiniciado, lo ejecutado ya no está)
                if (r.detenido) {
                    ponerEstado(b, t('■ detenido'), 'ej-mal');
                } else if (r.error) {
                    ponerEstado(b, t('✗ error'), 'ej-mal');
                } else {
                    ejecutados.add(b.indice);
                    ponerEstado(b, t('✓ {s} s', {s: decimal(r.segundos)}), 'ej-bien');
                }
                if (!r.detenido && !b.sinAvisos) { marcarSiguientes(b, r); }
                b.enLote = b.sinAvisos = false;
                return !r.error;
            })
            .catch(function () {
                b.enLote = b.sinAvisos = false;
                b.salida.classList.remove('ej-pendiente');
                ponerEstado(b, EJECUTORES[b.lenguaje] === 'navegador' ? t('✗ no se ha podido ejecutar') : t('✗ sin conexión con el servidor'), 'ej-mal');
                return false;
            });
    }

    // ── Los ejecutores: el servidor del códice o uno del navegador, con las mismas cuatro operaciones ──
    function olvidar(l) { bloques.forEach(function (b) { if (b.lenguaje === l) { ejecutados.delete(b.indice); } }); }
    function apuntarSesion(l, s) { if (s !== sesiones[l]) { sesiones[l] = s; olvidar(l); } }
    // (en el servidor, cada lenguaje con su sesión: Julia y, si el servidor lo ejecuta, Python)
    function enServidor(l) {
        return {
            sesion: function () { return peticion('/api/sesion', {pagina: PAGINA, lenguaje: l}).then(function (r) { return r.sesion; }); },
            ejecutar: function (b, codigo) {      // (`codigo`: otro que el del bloque, en su sesión: las pruebas de un ejercicio)
                var datos = {pagina: PAGINA, carpeta: carpetaDe(l), codigo: codigo !== undefined ? codigo : codigoDe(b),
                             consola: b.consola, interactivo: b.interactivo, lenguaje: l};
                if (l === 'julia') { return peticion('/api/ejecutar', datos); }
                // (los demás lenguajes leen lo que han compartido los otros; si el bloque llama a julia(…), antes se
                //  ejecutan los bloques de Julia anteriores que falten, como desde el navegador)
                var antes = /\bjulia\s*\(/.test(datos.codigo) ? juliaAnteriores(b) : Promise.resolve(true);
                return Promise.all([antes, guardadosListos]).then(function () {
                    datos.compartido = compartido;
                    return peticion('/api/ejecutar', datos);
                });
            },
            reiniciar: function () { return peticion('/api/reiniciar', {pagina: PAGINA, lenguaje: l}).then(function (r) { return r.sesion; }); },
            detener: function () { return peticion('/api/detener', {}); }
        };
    }
    var enElServidor = {};
    var cargados = {};
    function enNavegador(l) {
        function cargar() {
            if (!cargados[l]) { cargados[l] = cargarScript(AQUI + 'ejecutor_' + l + '.js'); }
            return cargados[l].then(function () { return window.LibroEjecutores[l]; });
        }
        return {
            sesion: function () { return cargar().then(function (e) { return e.sesion(); }); },
            ejecutar: function (b, codigo) {      // (`codigo`: otro que el del bloque, en su sesión: las pruebas de un ejercicio)
                return Promise.all([cargar(), guardadosListos]).then(function (listos) {
                    var e = listos[0];
                    return e.ejecutar(codigo !== undefined ? codigo : codigoDe(b), {consola: b.consola, base: new URL('../' + carpetaDe(l) + '/', AQUI).href, bloque: b.indice,
                                                    compartido: compartido,
                                                    julia: function (codigo, variables) { return llamarJulia(b, codigo, variables); },
                                                    progreso: function (tx) { ponerEstado(b, tx, 'ej-ocupado'); }});
                });
            },
            reiniciar: function () { return cargar().then(function (e) { return e.reiniciar(); }); },
            detener: function () { return cargar().then(function (e) { return e.detener(); }); }
        };
    }
    // julia(código, variables) desde un bloque del navegador: en la sesión de Julia de la página, con su valor como
    // datos. Antes, los bloques de Julia ANTERIORES al que llama que falten (definen lo que se usa). Una llamada
    // tras otra (los deslizadores llaman muchas veces).
    var conServidor = false, colaJulia = Promise.resolve();
    function llamarJulia(b, codigo, variables) {
        var hecho = colaJulia.then(function () {
            if (!conServidor || lenguajesDelServidor.indexOf('julia') < 0) {
                throw new Error(t('julia(): para calcular con Julia hace falta el servidor del códice en marcha (julia Julia/Servidor/arrancar.jl); en la web publicada no lo hay'));
            }
            return juliaAnteriores(b).then(function (bien) {
                if (!bien) { throw new Error(t('julia(): ha fallado un bloque de Julia anterior de la página')); }
                return peticion('/api/ejecutar', {pagina: PAGINA, carpeta: carpetaDe('julia'), codigo: codigo, lenguaje: 'julia',
                                                  datos: true, variables: variables || {}});
            }).then(function (r) {
                apuntarSesion('julia', r.sesion || null);
                if (r.error) { throw new Error(r.error); }
                recogerCompartido(r);
                return r;
            });
        });
        colaJulia = hecho.catch(function () {});
        return hecho;
    }
    // Los bloques de Julia ANTERIORES a `b` que falten, en orden (definen lo que usa una llamada a julia(…)): si
    // todos van bien, true
    function juliaAnteriores(b) {
        var previos = bloques.filter(function (x) {
            return x.indice < b.indice && x.lenguaje === 'julia' && x.ejecutable && !ejecutados.has(x.indice);
        });
        return previos.reduce(function (p, x) {
            // (sin avisos de desfase: los pide un bloque posterior, que es quien va a usar lo que definen)
            return p.then(function (bien) { x.sinAvisos = true; return bien && ejecutarPrevio(x); });
        }, Promise.resolve(true));
    }
    var navegador = {};
    function ejecutorDe(l) {
        if (EJECUTORES[l] !== 'navegador') { return enElServidor[l] || (enElServidor[l] = enServidor(l)); }
        return navegador[l] || (navegador[l] = enNavegador(l));
    }

    // ── «¿Por qué falla?» ────────────────────────────────────────────────────────
    // Si el servidor del libro tiene un modelo de lenguaje (el llm.toml del alumno: /api/salud → asistente), bajo
    // un error aparece un botón que manda el código, el error y la AYUDA de las funciones de las librerías que se
    // usan en él (md/ayuda_julia.js) a /api/explicar; la respuesta se dibuja como las del asistente (md/asistente.js).
    var conAsistente = false;

    // Las librerías que carga la página (los include de sus bloques, y las que estas incluyen)
    function libreriasDeLaPagina(A) {
        var libs = new Set(), m, re = /include\(\s*"(?:[^"]*\/)?([^"\/]+\.jl)"\s*\)/g;
        bloques.forEach(function (b) {
            if (b.lenguaje !== 'julia') { return; }
            while ((m = re.exec(b.original)) !== null) { libs.add(m[1]); }
        });
        var cola = Array.from(libs);
        while (cola.length) {
            var l = cola.pop();
            ((A.librerias[l] || {}).incluye || []).forEach(function (x) { if (!libs.has(x)) { libs.add(x); cola.push(x); } });
        }
        return libs;
    }

    // La ayuda de las funciones y tipos de las librerías que aparecen en el texto (el código y el error), como
    // fragmentos numerables {ti, ru, tx, u}; como mucho 6, en el orden en que aparecen
    function ayudaPara(texto, A) {
        var libs = libreriasDeLaPagina(A), out = [], vistos = new Set(), m;
        var re = /(@?[A-Za-z_À-ɏΑ-ω][\wÀ-ɏΑ-ω!′]*)\s*\.?\(/g;
        while ((m = re.exec(texto)) !== null && out.length < 6) {
            var nombre = m[1], entradas = A.nombres[nombre];
            if (!entradas || vistos.has(nombre)) { continue; }
            vistos.add(nombre);
            var e = entradas.filter(function (x) { return libs.has(x.lib); })[0] || entradas[0];
            if (!e.doc) { continue; }
            out.push({ti: nombre, ru: e.lib + (e.tipo ? ' · ' + (CLASES[e.tipo] || e.tipo) : ''), tx: e.doc.slice(0, 1400), u: LIBRERIAS() + '/' + e.lib});
        }
        return out;
    }

    function ofrecerExplicacion(b, r) {
        var error = r.error, codigo = codigoDe(b);
        if (!error && r.consola) {                 // modo consola: el primer error, con la expresión que lo dio
            var e = r.consola.filter(function (x) { return x.error; })[0];
            // (va al modelo, como el resto de lo que le llega, en el idioma del códice)
            if (e) { error = t('En la expresión: {codigo}', {codigo: e.codigo}) + '\n' + e.error; }
        }
        // (la ayuda de las librerías y las instrucciones de «¿Por qué falla?» son, hoy, de Julia)
        if (b.lenguaje !== 'julia') { return; }
        if (!error || !conAsistente || !window.LibroAsistente || !window.LibroAsistente.pintarRespuesta) { return; }
        var boton = el('button', {type: 'button', class: 'ej-explicar', icono: 'ayuda', texto: t('¿Por qué falla?')});
        var caja = el('div', {class: 'ej-explicacion'}, [boton,
            el('span', {class: 'ej-explicar-nota', texto: t(' lo explica el modelo de tu servidor del libro (tu llm.toml)')})]);
        b.salida.append(caja);
        boton.addEventListener('click', function () {
            var t0 = Date.now();
            caja.textContent = '';
            var nota = el('p', {class: 'ej-explicar-nota', texto: t('Pensando en el error… {s} s', {s: 0})});
            caja.append(nota);
            var reloj = setInterval(function () {
                nota.textContent = t('Pensando en el error… {s} s', {s: Math.round((Date.now() - t0) / 1000)});
            }, 1000);
            var ayuda = window.LIBRO_AYUDA ? Promise.resolve() : cargarScript(AQUI + 'ayuda_julia.js');
            ayuda.catch(function () {}).then(function () {
                var frag = window.LIBRO_AYUDA ? ayudaPara(codigo + '\n' + error, window.LIBRO_AYUDA) : [];
                return peticion('/api/explicar', {codigo: codigo, error: error, pagina: PAGINA, fragmentos: frag})
                    .then(function (j) {
                        clearInterval(reloj);
                        if (j.error) { throw new Error(j.error); }
                        window.LibroAsistente.pintarRespuesta(caja, j, frag, t('Ayuda de las librerías que cita'),
                            t('Explicación de {modelo} ({s} s). Puede equivocarse: compruébala antes de cambiar el código.',
                              {modelo: j.modelo, s: decimal(j.segundos)}));
                    });
            }).catch(function (e) {
                clearInterval(reloj);
                nota.textContent = t('No se ha podido explicar el error: {mensaje}', {mensaje: e.message});
            });
        });
    }

    // Para «Explícame esto» (md/asistente.js): el bloque ejecutable en que está un nodo (su código, tal como está, y
    // el texto de su salida, si se ve) y la ayuda de las funciones de las librerías que aparecen en un código
    window.LibroEjecutable = {
        bloqueDe: function (nodo) {
            var caja = nodo && nodo.closest && nodo.closest('.ej');
            var b = caja && bloques.filter(function (x) { return x.pre.parentNode === caja; })[0];
            if (!b) { return null; }
            return {codigo: codigoDe(b), lenguaje: b.lenguaje,
                    salida: b.salida.hidden ? '' : b.salida.textContent.replace(/\s+\n/g, '\n').trim()};
        },
        ayuda: function (codigo) {
            var ayuda = window.LIBRO_AYUDA ? Promise.resolve() : cargarScript(AQUI + 'ayuda_julia.js');
            return ayuda.then(function () { return window.LIBRO_AYUDA ? ayudaPara(codigo, window.LIBRO_AYUDA) : []; },
                              function () { return []; });
        }
    };

    // Ejecuta un bloque ANTERIOR al que se ha pedido; true si se puede seguir con el siguiente. Un EJERCICIO que falla
    // no corta: su código es el del lector, a medio escribir (o el de partida, vacío). Salvo que haya reiniciado la
    // sesión (tiempo agotado): entonces ya no está lo que definieron los de antes.
    function ejecutarPrevio(b) {
        var habia = ejecutados.size;
        return ejecutarUno(b).then(function (bien) { return bien || (b.ejercicio && ejecutados.size >= habia); });
    }

    /** Ejecuta el bloque k, ejecutando antes los anteriores que aún no se hayan ejecutado en esta sesión. */
    function ejecutar(k) {
        var objetivo = bloques[k];                       // el bloque que ha pedido el alumno: el que está mirando
        if (objetivo.ocupado) { return cola; }           // ya está en marcha (o esperando turno)
        if (soloConServidor(objetivo)) {                 // (sin el servidor, no hay con qué: se dice y ya)
            ponerEstado(objetivo, t('✗ hace falta el servidor del códice'), 'ej-mal');
            if (!objetivo.salida.querySelector('.ej-solo-servidor')) {
                var nota = notaSoloServidor(objetivo, false);
                nota.classList.add('ej-solo-servidor');
                objetivo.salida.hidden = false;
                objetivo.salida.prepend(nota);
            }
            return cola;
        }
        objetivo.ocupado = true;
        objetivo.detener = false;
        botonComoDetener(objetivo, true);
        ponerEstado(objetivo, t('en espera…'), 'ej-ocupado');
        var pararCronometro = cronometro(objetivo);

        cola = cola.then(function () {
            return ejecutorDe(objetivo.lenguaje).sesion().then(function (s) {
                apuntarSesion(objetivo.lenguaje, s);
            }).then(function () {
                // (los de SU lenguaje: los de otro no comparten su sesión)
                var previos = bloques.slice(0, k).filter(function (b) {
                    return b.lenguaje === objetivo.lenguaje && b.ejecutable && !ejecutados.has(b.indice);
                });
                var n = previos.length;
                var fallido = null;
                var paso = Promise.resolve(true);
                // 1. Los anteriores pendientes, en orden; el bloque pedido va diciendo por cuál va
                previos.forEach(function (b, j) {
                    paso = paso.then(function (bien) {
                        if (!bien) {
                            ponerEstado(b, objetivo.detener ? t('no ejecutado (detenido)') : t('no ejecutado (falló un bloque anterior)'), 'ej-mal');
                            return false;
                        }
                        if (objetivo.detener) { return false; }        // "Detener" entre dos bloques
                        ponerEstado(objetivo, t('ejecutando antes los bloques anteriores: '), 'ej-ocupado',
                                    [enlaceA(b, t('{i} de {n}', {i: j + 1, n: n})), document.createTextNode('…')]);
                        return ejecutarPrevio(b).then(function (ok) { if (!ok) { fallido = b; } return ok; });
                    });
                });
                // 2. El bloque pedido
                return paso.then(function (bien) {
                    if (objetivo.detener) { ponerEstado(objetivo, t('■ detenido'), 'ej-mal'); return false; }
                    if (!bien) {
                        ponerEstado(objetivo, t('✗ no ejecutado: falló un bloque anterior ('), 'ej-mal',
                                    [enlaceA(fallido, t('verlo')), document.createTextNode(')')]);
                        return false;
                    }
                    return ejecutarUno(objetivo).then(function (ok) {
                        if (ok && n) {
                            objetivo.estado.append(document.createTextNode(
                                ' ' + tn(n, '(antes, {n} bloque anterior)', '(antes, {n} bloques anteriores)')));
                        }
                        return ok;
                    });
                });
            }).catch(function (e) {
                console.error(e);
                ponerEstado(objetivo, EJECUTORES[objetivo.lenguaje] === 'navegador' ? t('✗ no se ha podido ejecutar')
                                                                                    : t('✗ sin conexión con el servidor'), 'ej-mal');
            }).then(function () {
                pararCronometro();
                objetivo.ocupado = false;
                botonComoDetener(objetivo, false);
            });
        });
        return cola;
    }

    /** Mientras un bloque trabaja, su botón "Ejecutar" pasa a ser "Detener". */
    function botonComoDetener(b, si) {
        window.libroIcono.poner(b.botonEjecutar, si ? 'detener' : 'ejecutar', si ? t('Detener') : t('Ejecutar'));
        b.botonEjecutar.title = si ? t('Cortar la ejecución (se reinicia {lenguaje} y la sesión de la página empieza de cero)',
                                       {lenguaje: infoLenguaje(b.lenguaje).nombre}) : TITULO_EJECUTAR;
        b.botonEjecutar.disabled = false;
        b.botonEjecutar.classList.toggle('ej-detener', si);
    }

    /**
     * "Detener": no se ejecuta ningún bloque más de los pendientes y, si hay uno en marcha, el servidor
     * mata el proceso que ejecuta el código (no hay otra forma de cortar un cálculo) y arranca otro.
     */
    function detener(b) {
        if (!b.ocupado || b.detener) { return; }
        b.detener = true;
        b.botonEjecutar.disabled = true;
        ponerEstado(b, t('deteniendo…'), 'ej-ocupado');
        ejecutorDe(b.lenguaje).detener().catch(function () {});
    }

    function reiniciar(l) {
        cola = cola.then(function () {
            return ejecutorDe(l).reiniciar().then(function (s) {
                apuntarSesion(l, s); olvidar(l);
                bloques.forEach(function (b) {
                    if (!b.ejecutable || b.lenguaje !== l) { return; }    // (los de otro lenguaje no cambian)
                    b.salida.textContent = ''; b.salida.hidden = true; ponerEstado(b, '');
                    if (b.consola) { b.conResultado = false; if (!b.editando) { b.pre.hidden = false; } }
                });
            });
        });
    }

    // ── Editar ───────────────────────────────────────────────────────────────────
    function ajustarAltura(ta) {
        // (si no se ve —en una pestaña cerrada, un plegable—, no se puede medir: sus líneas)
        if (!ta.offsetParent) { ta.rows = Math.max(3, ta.value.split('\n').length + 1); return; }
        ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 4) + 'px';
    }

    function editar(b, sinFoco) {
        if (!b.editando) {
            b.editando = true;
            b.editor.value = b.original;
            b.editor.style.minHeight = b.pre.offsetHeight + 'px';
            b.pre.hidden = true;
            b.editor.hidden = false;
            ajustarAltura(b.editor);
            if (!sinFoco) { b.editor.focus(); }
            window.libroIcono.poner(b.botonEditar, 'deshacer', t('Original'));
            b.botonEditar.title = t('Volver al código original');
        } else {
            b.editando = false;
            b.pre.hidden = !!(b.consola && b.conResultado);     // en modo consola, el código ya está en la salida
            b.editor.hidden = true;
            window.libroIcono.poner(b.botonEditar, 'notas', t('Editar'));
            b.botonEditar.title = t('Modificar el código');
        }
        revisarEdicion(b);
    }

    function teclasEditor(b, e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.shiftKey)) { e.preventDefault(); ejecutar(b.indice); return; }
        if (e.key === 'Tab') {                                   // Tab: 4 espacios (no salta al siguiente control)
            e.preventDefault();
            var ta = b.editor, i = ta.selectionStart;
            ta.value = ta.value.slice(0, i) + '    ' + ta.value.slice(ta.selectionEnd);
            ta.selectionStart = ta.selectionEnd = i + 4;
        }
    }

    // ── Montar los bloques ───────────────────────────────────────────────────────
    var TITULO_EJECUTAR = t('Ejecutar (Ctrl+Enter en el editor). Si hace falta, antes se ejecutan los bloques anteriores');

    function boton(icono, texto, titulo, accion) {
        var b = el('button', {type: 'button', class: 'ej-boton', title: titulo, icono: icono, texto: texto});
        b.addEventListener('click', accion);
        return b;
    }

    function montar(div, indice, activo, partes) {
        var pre = div.closest('pre');
        var lenguaje = lenguajeDe(div);
        activo = ejecutable(lenguaje, activo);
        var b = {indice: indice, pre: pre, original: normalizar(div.textContent), editando: false,
                 lenguaje: lenguaje, ejecutable: activo,
                 // ~~~~ Julia live ejercicio: un ejercicio que se corrige solo, con sus pruebas y su solución (md/ejercicios.js)
                 ejercicio: div.classList.contains('ejercicio') || div.classList.contains('exercise'), partes: partes || null,
                 consola: div.classList.contains('repl'),       // ~~~~ Julia live repl: modo consola (cualquier lenguaje)
                 interactivo: div.classList.contains('interactivo') ||   // ~~~~ Julia live interactivo: figuras con plotly.js
                              div.classList.contains('interactive')};   // (en inglés, live interactive)
        var caja = el('div', {class: 'ej'});
        pre.replaceWith(caja);
        b.salida = el('div', {class: 'ej-salida'});
        b.salida.hidden = true;
        b.estado = el('span', {class: 'ej-estado'});
        if (activo) {
            b.editor = el('textarea', {class: 'ej-editor', spellcheck: 'false', autocapitalize: 'off'});
            b.editor.hidden = true;
            b.editor.addEventListener('input', function () { ajustarAltura(b.editor); revisarEdicion(b); });
            b.editor.addEventListener('keydown', function (e) { teclasEditor(b, e); });
            b.botonEditar = boton('notas', t('Editar'), t('Modificar el código'), function () { editar(b); });
            b.botonEjecutar = boton('ejecutar', t('Ejecutar'), TITULO_EJECUTAR,
                function () { if (b.ocupado) { detener(b); } else { ejecutar(indice); } });
            var barra = el('div', {class: 'ej-barra'}, [
                b.botonEjecutar,
                b.botonEditar,
                boton('reiniciar', t('Reiniciar'), t('Empezar de cero la sesión de {lenguaje} de esta página', {lenguaje: infoLenguaje(lenguaje).nombre}),
                      function () { reiniciar(lenguaje); }),
                b.estado]);
            // En modo consola la salida (que repite el código, tras "julia>") ocupa el sitio del
            // código cuando este se oculta: va antes de los botones, que quedan siempre debajo
            if (b.consola) { caja.append(pre, b.editor, b.salida, barra); }
            else           { caja.append(pre, b.editor, barra, b.salida); }
            pre.addEventListener('dblclick', function () { if (!b.editando) { editar(b); } });
        } else {
            caja.append(pre, b.salida);
        }
        bloques.push(b);
        return b;
    }

    // ── Los ejercicios que se corrigen solos: md/ejercicios.js, solo si la página tiene alguno ──
    function montarEjercicios() {
        var lista = bloques.filter(function (b) { return b.ejercicio; });
        if (!lista.length) { return; }
        // (lo que ejecutan, en la cola de la página, como todo lo demás)
        function enCola(f) { var hecho = cola.then(f); cola = hecho.catch(function () {}); return hecho; }
        var api = {
            ejecutarBloque: function (b) { return ejecutar(b.indice).then(function () { return ejecutados.has(b.indice); }); },
            ejecutarCodigo: function (b, codigo) { return enCola(function () { return ejecutorDe(b.lenguaje).ejecutar(b, codigo); }); },
            pruebasEnServidor: function (b, pruebas) {
                return enCola(function () {
                    return peticion('/api/pruebas', {pagina: PAGINA, carpeta: carpetaDe(b.lenguaje), pruebas: pruebas});
                });
            },
            enServidor: function (b) { return EJECUTORES[b.lenguaje] === 'servidor'; },
            conAsistente: function () { return conAsistente; },
            pista: function (mensaje) { return peticion('/api/pista', {mensaje: mensaje}); },
            codigoDe: codigoDe,
            ponerCodigo: function (b, codigo) {
                if (!b.editor) { return; }
                if (!b.editando) { editar(b, true); }
                b.editor.value = codigo;
                ajustarAltura(b.editor);
                revisarEdicion(b);
            },
            notaSinServidor: notaSinServidor
        };
        cargarScript(AQUI + 'ejercicios.js').then(function () {
            window.LibroEjercicios.montar(lista, api);
        }).catch(function (e) { console.error(e); });
    }

    function cargarEstilo() {
        document.head.append(el('link', {rel: 'stylesheet', href: AQUI + 'ejecutable.css'}));
    }

    /** Los resultados guardados junto a la página (index.html → index.salidas.js), si los hay. */
    function cargarGuardados() {
        var nombre = (location.pathname.split('/').pop() || 'index.html').replace(/\.html?$/i, '') + '.salidas.js';
        return cargarScript(nombre + '?v=' + encodeURIComponent(document.lastModified))
            .then(function () { return window.LIBRO_SALIDAS || null; })
            .catch(function () { return null; });
    }

    function empezar() {
        // Markdeep 2 pone la clase en un div que envuelve el listado y en otro dentro de su código: solo este
        var divs = Array.prototype.slice.call(document.querySelectorAll('pre code div.live'));
        if (!divs.length) { return; }
        cargarEstilo();
        // Las pruebas y la solución de cada ejercicio: los bloques marcados que lo siguen (md/markdeep-plus.js)
        var partes = new Map(), ultimo = null;
        document.querySelectorAll('pre code div.live, pre code div.ejercicio-pruebas, pre code div.ejercicio-solucion').forEach(function (d) {
            if (d.classList.contains('live')) { ultimo = d; return; }
            if (!ultimo) { return; }
            var p = partes.get(ultimo) || {};
            if (d.classList.contains('ejercicio-pruebas')) { if (p.pruebas === undefined) { p.pruebas = normalizar(d.textContent); } }
            else if (!p.solucion) { p.solucion = d.closest('pre'); }
            partes.set(ultimo, p);
        });
        var cargaGuardados = cargarGuardados();          // (a la vez que se busca el servidor)
        servidorActivo().then(function (salud) {
            var activo = salud !== null;
            conServidor = activo;
            conAsistente = activo && salud.asistente === true;
            if (activo && Array.isArray(salud.lenguajes)) { lenguajesDelServidor = salud.lenguajes; }
            // (Python: en el servidor si lo ejecuta —con todos sus paquetes—; si no, en el navegador, con Pyodide)
            if (lenguajesDelServidor.indexOf('python') >= 0) { EJECUTORES.python = 'servidor'; }
            divs.forEach(function (d, i) { montar(d, i, activo, partes.get(d)); });
            buscarSoloServidor();
            montarEjercicios();
            // Lo compartido en los resultados guardados (de los bloques cuyo código no ha cambiado), en orden: lo
            // que ya se haya compartido al ejecutar, manda
            guardadosListos = cargaGuardados.then(function (guardados) {
                var antes = {};
                bloques.forEach(function (b, i) {
                    var g = guardados && guardados.bloques && guardados.bloques[i];
                    if (g && g.resultado && g.resultado.compartido && normalizar(g.codigo) === b.original) {
                        Object.assign(antes, g.resultado.compartido);
                    }
                });
                Object.keys(antes).forEach(function (k) { if (!(k in compartido)) { compartido[k] = antes[k]; } });
                return guardados;
            });
            if (activo) { comprobarVersion(salud.paquete); }
            // Lo que no se puede ejecutar aquí (sin servidor, o de un lenguaje sin ejecutor): su resultado guardado. Y
            // los bloques que se ejecutan en el navegador también enseñan el suyo, si lo hay, hasta que se ejecutan (un
            // bloque de Python guardado con el servidor puede usar paquetes que el navegador no tiene)
            guardadosListos.then(function (guardados) {
                bloques.forEach(function (b, i) {
                    var g0 = guardados && guardados.bloques && guardados.bloques[i];
                    if (b.ejecutable && EJECUTORES[b.lenguaje] === 'navegador' && g0 && g0.resultado &&
                        normalizar(g0.codigo) === b.original && !ejecutados.has(b.indice) && b.salida.hidden) {
                        mostrar(b, g0.resultado, false);
                        var nota = soloConServidor(b) ? notaSoloServidor(b, true)
                            : el('div', {class: 'ej-guardado', texto: t('Resultado guardado: «Ejecutar» lo calcula de nuevo en tu navegador.')});
                        if (soloConServidor(b)) { nota.classList.add('ej-solo-servidor'); }
                        b.salida.prepend(nota);
                    }
                    if (b.ejecutable) { return; }
                    var g = guardados && guardados.bloques && guardados.bloques[i];
                    var sinEjecutor = !EJECUTORES[b.lenguaje];
                    if (g && g.resultado && normalizar(g.codigo) === b.original) {
                        mostrar(b, g.resultado, !sinEjecutor);
                    } else {
                        b.salida.hidden = false;
                    }
                    if (sinEjecutor) {
                        b.salida.prepend(el('div', {class: 'ej-guardado',
                            texto: b.salida.childNodes.length
                                ? t('Bloque de {lenguaje}: este códice todavía no ejecuta este lenguaje (el resultado es el guardado).',
                                    {lenguaje: infoLenguaje(b.lenguaje).nombre})
                                : t('Bloque de {lenguaje}: este códice todavía no ejecuta este lenguaje.',
                                    {lenguaje: infoLenguaje(b.lenguaje).nombre})}));
                    } else if (!(g && g.resultado && normalizar(g.codigo) === b.original)) {
                        b.salida.append(notaSinServidor(t('Bloque ejecutable: para probarlo (y modificarlo), ')));
                    }
                });
            });
        });
    }
})();

} catch (e) { console.error(e); }
/* ayuda.js */
try {
/* =====================================================================
   ayuda.js — la ayuda de las librerías del libro en los bloques de código
   del sistema de códices (se configura para cada libro con libro.toml)
   Lo carga md/tema.js en todas las páginas. Si los bloques de código de la página
   cargan alguna librería del libro (include("Ejemplo.jl"), include("../../Librerias/Ejemplo.jl")...),
   marca en ellos, con un subrayado de puntos, los nombres de las funciones y los tipos
   de esas librerías (y de las que ellas incluyen). Al pasar el ratón sobre uno (o al
   tocarlo), aparece un recuadro con su firma, su docstring y dónde está definido; con
   un clic, el recuadro se queda fijo hasta que se pulsa fuera o Esc. Sobre el nombre de
   una librería, en su include, se muestra su cabecera.
   Lo mismo con las librerías de Python (import ejemplo, from ejemplo import media) y de JavaScript
   (cargar("ejemplo.js")) del códice, en los bloques de su lenguaje: cada bloque solo ve las de su lenguaje.
   También cuentan las librerías citadas en el TEXTO como `código` (`Ejemplo.jl`, `ejemplo.py`): se marcan
   (con su cabecera) y sus funciones citadas en el texto también tienen ayuda; así la tienen
   las páginas sin bloques de código con include, como las pistas de los proyectos.

   Qué se marca: los nombres seguidos de "(" o de ".(" (llamadas), los tipos y las
   macros; nunca lo que está dentro de cadenas o de comentarios. Así, una variable que
   se llame como una función no se confunde con ella.

   El índice (md/ayuda_julia.js) lo genera herramientas/ayuda/generar_ayuda.jl a partir
   de los docstrings de las librerías del libro: hay que regenerarlo al cambiar una librería (lo hacen
   solos guardar_resultados.jl y empaquetar.jl).
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var AQUI = document.currentScript.src.replace(/[^/]*$/, '');      // la carpeta md/
    var CODIGO = AQUI + '../' + ((window.LIBRO && window.LIBRO.librerias) || 'Julia/Librerias') + '/';   // las librerías (libro.toml, vía tema.js)
    var RAIZ = AQUI + '../';                                          // la raíz del libro (prácticas)

    // ── Esperar a que markdeep dibuje la página (el mismo despachador que ejecutable.js) ──
    var hecho = false;
    trasDibujar(function () { if (!hecho) { hecho = true; empezar(); } });

    function trasDibujar(fn) {
        if (!window.libroTrasDibujar) {
            window.libroTrasDibujar = [];
            var despachar = function () {
                window.libroTrasDibujar.forEach(function (f) {
                    try { f(); } catch (e) { console.error(e); }
                });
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

    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.append(s);
        });
    }

    var RE_INCLUDE = /include\("([^"]+\.jl)"\)/g;
    // Lo que carga un bloque de Python (import a.b, c / from a.b import x: los módulos) y uno de JavaScript (cargar)
    var RE_IMPORT = /^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import\b|import[ \t]+([\w., \t]+))/gm;
    var RE_CARGAR = /\b(?:cargar|load)\(\s*["'`](?:\.\/)?([^"'`:]+\.js)["'`]/g;
    function base(ruta) { return ruta.split('/').pop(); }

    // Un `código` en línea que sea el nombre de un fichero de código: `Ejemplo.jl`, `ejemplo.py`, `ejemplo.js`
    var RE_FICHERO = /^([\wÀ-ɏ]+\.(?:jl|py|js))$/;

    // El lenguaje de un bloque de código: el de su bloque ejecutable (clase lenguaje-…, de markdeep-plus.js) o, en
    // uno que solo se muestra, el de su resaltado; si no, Julia
    var SINONIMOS = {js: 'javascript', py: 'python', python3: 'python', jl: 'julia'};
    function lenguajeDe(codigo) {
        var vivo = codigo.closest('[class*="lenguaje-"]');
        var m = vivo && /(?:^|\s)lenguaje-([a-z0-9]+)/.exec(vivo.className);
        if (!m) {
            var clases = codigo.className + ' ' + (codigo.parentElement ? codigo.parentElement.className : '');
            m = /(?:^|\s)(?:language-|lang-)?(python|py|javascript|js)(?:\s|$)/.exec(clases);
        }
        var l = m ? m[1] : 'julia';
        return SINONIMOS[l] || l;
    }
    // El lenguaje de una librería (las de Julia no lo llevan en el índice)
    function lenguajeLib(A, lib) { return (A.librerias[lib] && A.librerias[lib].lenguaje) || 'julia'; }
    // La librería de un módulo de Python (ejemplo, paquete.parte), o la de su paquete
    function libDeModulo(A, modulo) {
        var M = A.modulos || {}, partes = modulo.split('.');
        for (var k = partes.length; k > 0; k--) {
            var l = M[partes.slice(0, k).join('.')];
            if (l) { return l; }
        }
        return null;
    }
    // Lo que carga el texto de un bloque, según su lenguaje: las librerías de Julia por su nombre de fichero; las
    // de Python, por su módulo (se resuelven con el índice, A.modulos); las de JavaScript, por su ruta
    function cargadas(texto, lenguaje) {
        var r = [], m;
        if (lenguaje === 'python') {
            RE_IMPORT.lastIndex = 0;
            while ((m = RE_IMPORT.exec(texto)) !== null) {
                if (m[1]) { r.push({modulo: m[1]}); }
                else { m[2].split(',').forEach(function (x) { x = x.trim().split(/\s+/)[0]; if (x) { r.push({modulo: x}); } }); }
            }
        } else if (lenguaje === 'javascript') {
            RE_CARGAR.lastIndex = 0;
            while ((m = RE_CARGAR.exec(texto)) !== null) { r.push(m[1]); }
        } else {
            RE_INCLUDE.lastIndex = 0;
            while ((m = RE_INCLUDE.exec(texto)) !== null) { r.push(base(m[1])); }
        }
        return r;
    }

    function empezar() {
        var codigos = Array.prototype.slice.call(document.querySelectorAll('pre code'));
        var usadas = [];
        codigos.forEach(function (c) {
            c.dataset.ayudaLenguaje = lenguajeDe(c);
            usadas = usadas.concat(cargadas(c.textContent, c.dataset.ayudaLenguaje));
        });
        // También cuentan las librerías citadas en el TEXTO (`Ejemplo.jl`): así una página sin
        // bloques de código que las carguen (los proyectos, por ejemplo) tiene la ayuda de las
        // librerías que menciona y de sus funciones. (Lo que no sea una librería, se ignora.)
        var enLinea = Array.prototype.filter.call(document.querySelectorAll('code'), function (c) {
            return !c.closest('pre') && !c.children.length && RE_FICHERO.test(c.textContent.trim());
        });
        enLinea.forEach(function (c) { usadas.push(c.textContent.trim()); });
        if (!usadas.length) { return; }        // (una práctica citada también basta: se enlaza)
        cargarScript(AQUI + 'ayuda_julia.js?v=' + encodeURIComponent(document.lastModified)).then(function () {
            var A = window.LIBRO_AYUDA;
            if (!A) { return; }
            document.head.append(Object.assign(document.createElement('link'),
                                               {rel: 'stylesheet', href: AQUI + 'ayuda.css'}));
            // (los módulos de Python, ya con el índice: a su librería)
            usadas = usadas.map(function (u) { return typeof u === 'string' ? u : libDeModulo(A, u.modulo); })
                           .filter(Boolean);
            var libs = cierre(usadas, A);
            codigos.forEach(function (c) { marcar(c, A, libs); });
            // En el texto: `Ejemplo.jl` (una librería del libro) muestra su cabecera, como su include
            enLinea.forEach(function (c) {
                var lib = c.textContent.trim();
                if (!A.librerias[lib]) {                // (una de Python o JavaScript en una subcarpeta, por su nombre)
                    lib = Object.keys(A.librerias).filter(function (k) { return base(k) === lib && A.librerias[k].ruta; })[0] || lib;
                }
                if (A.librerias[lib]) { c.classList.add('ayuda-nombre'); c.dataset.lib = lib; }
                else if (A.practicas && A.practicas[lib] && !c.closest('a')) {
                    // una práctica (`Busquedas.jl`): un enlace a su fichero, y su cabecera al pasar el ratón
                    var a = document.createElement('a');
                    a.href = RAIZ + A.practicas[lib].ruta;
                    a.target = '_blank';
                    a.rel = 'noopener';
                    a.className = 'ayuda-practica nopreview';      // (nopreview: sin la vista previa de markdeep)
                    c.replaceWith(a);
                    a.append(c);
                    c.classList.add('ayuda-nombre');
                    c.dataset.practica = lib;
                }
            });
            // En el texto: un `código` en línea que sea exactamente el nombre de una función o un
            // tipo de las librerías de la página (con o sin argumentos: `ruta(per, a, b)`)
            Array.prototype.forEach.call(document.querySelectorAll('code'), function (c) {
                if (c.closest('pre') || c.closest('.ayuda-pop') || c.children.length) { return; }
                var m = /^(@?[A-Za-z_À-ɏΑ-ω][\wÀ-ɏΑ-ω!′]*)(\(.*\))?$/.exec(c.textContent.trim());
                if (m && definiciones(m[1], A, libs).length) {
                    c.classList.add('ayuda-nombre');
                    c.dataset.nombre = m[1];
                }
            });
            prepararRecuadro(A, libs);
        }).catch(function () {});
    }

    /** Las librerías cargadas y, recursivamente, las que ellas incluyen. */
    function cierre(usadas, A) {
        var libs = new Set(), pendientes = usadas.slice();
        while (pendientes.length) {
            var l = pendientes.pop();
            if (libs.has(l) || !A.librerias[l]) { continue; }
            libs.add(l);
            A.librerias[l].incluye.forEach(function (x) { pendientes.push(x); });
        }
        return libs;
    }

    /** Las definiciones de `nombre` en las librerías de la página (y, en un bloque, solo las de su lenguaje). */
    function definiciones(nombre, A, libs, lenguaje) {
        return (A.nombres[nombre] || []).filter(function (e) {
            return libs.has(e.lib) && (!lenguaje || lenguajeLib(A, e.lib) === lenguaje);
        });
    }
    // El enlace al código de una librería: las de Python y JavaScript llevan su ruta desde la raíz
    function enlaceLib(A, lib) {
        var L = A.librerias[lib];
        return L && L.ruta ? RAIZ + L.ruta : CODIGO + lib;
    }

    // ── Marcar los nombres en el código ────────────────────────────────────────────
    var RE_NOMBRE = /@?[A-Za-z_À-ɏΑ-ω][\wÀ-ɏΑ-ω!′]*/g;

    function marcar(codigo, A, libs) {
        var lenguaje = codigo.dataset.ayudaLenguaje || 'julia';
        var andador = document.createTreeWalker(codigo, NodeFilter.SHOW_TEXT);
        var nodos = [];
        while (andador.nextNode()) { nodos.push(andador.currentNode); }
        nodos.forEach(function (nodo) {
            var padre = nodo.parentElement;
            if (padre.closest('.hljs-comment')) { return; }
            if (padre.closest('.hljs-string')) {               // "Ejemplo.jl" en un include: la librería
                var s = nodo.textContent.trim();
                var lib = lenguaje === 'javascript' ? /^["'`](?:\.\/)?([^"'`]+\.js)["'`]$/.exec(s)    // ("ejemplo.js" en un cargar)
                                                    : /^"(?:[^"]*\/)?([^"\/]+\.jl)"$/.exec(s);
                if (lib && A.librerias[lib[1]] && /(include|cargar|load)\($/.test(textoAntes(padre))) {
                    envolver(nodo, 0, nodo.textContent.length, {lib: lib[1]});
                }
                return;
            }
            var tx = nodo.textContent, trozos = [], r;
            RE_NOMBRE.lastIndex = 0;
            while ((r = RE_NOMBRE.exec(tx)) !== null) {
                var nombre = r[0];
                var despues = tx.slice(r.index + nombre.length);
                var antes = tx.slice(0, r.index);
                // un módulo de Python en su import (import ejemplo, from paquete.parte import x): la librería
                var linea = lenguaje === 'python' ? textoAntes(nodo, 80) + antes : '';
                if (lenguaje === 'python' &&
                    /(?:^|\n)[ \t]*(?:from[ \t]+|import[ \t]+(?:[\w.]+(?:[ \t]+as[ \t]+\w+)?[ \t]*,[ \t]*)*)$/.test(linea)) {
                    var completo = (nombre + despues).match(/^[\w.]+/)[0], lm = libDeModulo(A, completo);
                    if (lm && libs.has(lm)) { trozos.push([r.index, r.index + completo.length, null, lm]); RE_NOMBRE.lastIndex = r.index + completo.length; }
                    continue;
                }
                var defs = definiciones(nombre, A, libs, lenguaje);
                if (!defs.length) { continue; }
                var esTipo = defs.some(function (e) { return e.tipo === 'tipo'; });
                var llamada = /^\.?\(/.test(despues) || (despues === '' && /^\.?\(/.test(textoDespues(nodo)));
                var anotacion = /(::|<:)\s*$/.test(antes) || (antes === '' && /(::|<:)\s*$/.test(textoAntes(nodo)));
                // (en Julia, los tipos se marcan siempre; en Python y JavaScript, una clase solo cuando se llama
                // a su constructor: su nombre puede ser también el de otra cosa)
                // (y en Python, lo que se trae con from ejemplo import media)
                var traido = lenguaje === 'python' && /(?:^|\n)[ \t]*from[ \t]+[\w.]+[ \t]+import[ \t]+[\w, \t()]*$/.test(linea);
                if (llamada || (esTipo && lenguaje === 'julia') || anotacion || traido || nombre[0] === '@') {
                    trozos.push([r.index, r.index + nombre.length, nombre]);
                }
            }
            for (var i = trozos.length - 1; i >= 0; i--) {         // de atrás adelante: los índices no cambian
                envolver(nodo, trozos[i][0], trozos[i][1], trozos[i][3] ? {lib: trozos[i][3]} : {nombre: trozos[i][2]});
            }
        });
    }

    // El texto inmediatamente anterior / posterior a un nodo dentro del bloque (para "include(" y "(")
    function textoAntes(n, cuanto) {
        var s = '';
        for (var p = n; p && s.length < (cuanto || 12); p = anterior(p)) { if (p !== n) { s = p.textContent + s; } }
        return s;
    }
    function textoDespues(n) {
        var s = '';
        for (var p = n; p && s.length < 3; p = siguiente(p)) { if (p !== n) { s += p.textContent; } }
        return s;
    }
    function anterior(n) {
        while (n && !n.previousSibling) { n = n.parentNode; if (n && n.tagName === 'CODE') { return null; } }
        return n ? n.previousSibling : null;
    }
    function siguiente(n) {
        while (n && !n.nextSibling) { n = n.parentNode; if (n && n.tagName === 'CODE') { return null; } }
        return n ? n.nextSibling : null;
    }

    function envolver(nodo, i, j, datos) {
        var tx = nodo.textContent;
        var span = document.createElement('span');
        span.className = 'ayuda-nombre';
        if (datos.nombre) { span.dataset.nombre = datos.nombre; } else { span.dataset.lib = datos.lib; }
        span.textContent = tx.slice(i, j);
        var resto = document.createTextNode(tx.slice(j));
        nodo.textContent = tx.slice(0, i);
        nodo.after(span, resto);
    }

    // ── El recuadro ─────────────────────────────────────────────────────────────────
    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    /** Un Markdown mínimo: bloques de código (sangrados o con ```), listas, títulos y `código`, **negrita**, *cursiva*. */
    function markdown(texto) {
        var html = [], lineas = texto.replace(/\r/g, '').split('\n'), i = 0;
        function enLinea(s) {
            return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>')
                         .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                         .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
                         .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
        }
        while (i < lineas.length) {
            var l = lineas[i];
            if (/^```/.test(l)) {
                var b = []; i++;
                while (i < lineas.length && !/^```/.test(lineas[i])) { b.push(lineas[i]); i++; }
                html.push('<pre>' + esc(b.join('\n')) + '</pre>'); i++; continue;
            }
            if (/^ {4}\S/.test(l)) {
                var c = [];
                while (i < lineas.length && (/^ {4}/.test(lineas[i]) || (lineas[i] === '' && /^ {4}/.test(lineas[i + 1] || '')))) {
                    c.push(lineas[i].slice(4)); i++;
                }
                html.push('<pre>' + esc(c.join('\n')) + '</pre>'); continue;
            }
            if (/^\s*[-*+] /.test(l)) {
                var items = [];
                while (i < lineas.length && (/^\s*[-*+] /.test(lineas[i]) || /^\s{2,}\S/.test(lineas[i]))) {
                    if (/^\s*[-*+] /.test(lineas[i])) { items.push(lineas[i].replace(/^\s*[-*+] /, '')); }
                    else { items[items.length - 1] += ' ' + lineas[i].trim(); }
                    i++;
                }
                html.push('<ul>' + items.map(function (x) { return '<li>' + enLinea(x) + '</li>'; }).join('') + '</ul>');
                continue;
            }
            if (/^#+ /.test(l)) { html.push('<p><strong>' + enLinea(l.replace(/^#+ /, '')) + '</strong></p>'); i++; continue; }
            if (l.trim() === '') { i++; continue; }
            var p = [];
            while (i < lineas.length && lineas[i].trim() !== '' && !/^(```| {4}\S|\s*[-*+] |#+ )/.test(lineas[i])) {
                p.push(lineas[i].trim()); i++;
            }
            html.push('<p>' + enLinea(p.join(' ')) + '</p>');
        }
        return html.join('');
    }

    // Las clases de nombre que escribe generar_ayuda.jl («tipo», «función», «constante»), en el idioma del códice
    var CLASES = {'tipo': t('tipo'), 'función': t('función'), 'constante': t('constante')};

    function contenido(objetivo, A, libs) {
        if (objetivo.dataset.practica) {
            var P = A.practicas[objetivo.dataset.practica];
            return '<div class="ayuda-cab"><code>' + esc(objetivo.dataset.practica) + '</code> <span class="ayuda-tipo">' + t('práctica') + '</span>' +
                   ' <a href="' + RAIZ + P.ruta + '" target="_blank" rel="noopener">' + t('abrir el fichero') + '</a></div>' +
                   '<pre class="ayuda-texto">' + esc(P.cabecera || t('(sin cabecera)')) + '</pre>' +
                   '<div class="ayuda-pie">' + esc(P.ruta) + '</div>';
        }
        if (objetivo.dataset.lib) {
            var L = A.librerias[objetivo.dataset.lib];
            return '<div class="ayuda-cab"><code>' + esc(objetivo.dataset.lib) + '</code> <span class="ayuda-tipo">' + t('librería') + '</span>' +
                   ' <a href="' + enlaceLib(A, objetivo.dataset.lib) + '" target="_blank" rel="noopener">' + t('ver el código') + '</a></div>' +
                   '<pre class="ayuda-texto">' + esc(L.cabecera || t('(sin cabecera)')) + '</pre>' +
                   (L.incluye.length ? '<div class="ayuda-pie">' + t('Carga también: {librerias}', {librerias:
                       L.incluye.map(function (x) { return '<code>' + esc(x) + '</code>'; }).join(', ')}) + '</div>' : '');
        }
        var nombre = objetivo.dataset.nombre;
        var bloque = objetivo.closest('code[data-ayuda-lenguaje]');
        return definiciones(nombre, A, libs, bloque ? bloque.dataset.ayudaLenguaje : null).map(function (e) {
            var firmas = e.firmas.length ? '<pre class="ayuda-firma">' + esc(e.firmas.join('\n')) + '</pre>' : '';
            var doc = e.doc ? markdown(e.doc) : '<p class="ayuda-sin">' + t('(sin documentación: mira su código)') + '</p>';
            return '<div class="ayuda-cab"><code>' + esc(nombre) + '</code> <span class="ayuda-tipo">' + esc(CLASES[e.tipo] || e.tipo) +
                   '</span></div>' + firmas + '<div class="ayuda-doc">' + doc + '</div>' +
                   '<div class="ayuda-pie">' + t('{fichero}, línea {linea}', {fichero: '<a href="' + enlaceLib(A, e.lib) +
                   '" target="_blank" rel="noopener">' + esc(e.lib) + '</a>', linea: e.linea}) + '</div>';
        }).join('<hr>');
    }

    function prepararRecuadro(A, libs) {
        var caja = document.createElement('div');
        caja.className = 'ayuda-pop';
        caja.hidden = true;
        document.body.append(caja);
        var actual = null, fijo = false, temporizador = null;

        function colocar(objetivo) {
            var r = objetivo.getBoundingClientRect();
            caja.style.left = '0px'; caja.style.top = '0px';
            caja.hidden = false;
            var ancho = caja.offsetWidth, alto = caja.offsetHeight;
            var x = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 12));
            var y = r.bottom + 6;
            if (y + alto > window.innerHeight - 8 && r.top - alto - 6 > 8) { y = r.top - alto - 6; }
            caja.style.left = (x + window.scrollX) + 'px';
            caja.style.top = (y + window.scrollY) + 'px';
        }
        function mostrar(objetivo) {
            if (actual !== objetivo) {
                caja.innerHTML = contenido(objetivo, A, libs);
                caja.scrollTop = 0;
                actual = objetivo;
            }
            colocar(objetivo);
        }
        function ocultar() { caja.hidden = true; caja.classList.remove('fijo'); fijo = false; actual = null; }
        function programar(fn, ms) { clearTimeout(temporizador); temporizador = setTimeout(fn, ms); }

        document.addEventListener('mouseover', function (e) {
            var o = e.target.closest && e.target.closest('.ayuda-nombre');
            if (o && !fijo) { programar(function () { mostrar(o); }, 350); }
            else if (e.target.closest && e.target.closest('.ayuda-pop')) { clearTimeout(temporizador); }
        });
        document.addEventListener('mouseout', function (e) {
            var o = e.target.closest && (e.target.closest('.ayuda-nombre') || e.target.closest('.ayuda-pop'));
            if (o && !fijo) {
                var a = e.relatedTarget;
                if (a && a.closest && (a.closest('.ayuda-pop') || a === actual)) { return; }
                programar(function () { if (!fijo) { ocultar(); } }, 250);
            }
        });
        document.addEventListener('click', function (e) {
            var o = e.target.closest && e.target.closest('.ayuda-nombre');
            if (o) {                                                    // clic en un nombre: fijar el recuadro
                clearTimeout(temporizador);
                if (fijo && actual === o) { ocultar(); return; }
                mostrar(o); fijo = true; caja.classList.add('fijo');
            } else if (!(e.target.closest && e.target.closest('.ayuda-pop'))) {
                ocultar();
            }
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { ocultar(); } });
        window.addEventListener('resize', function () { if (!caja.hidden && actual) { colocar(actual); } });
    }
})();

} catch (e) { console.error(e); }
/* cursos.js */
try {
/* =====================================================================
   cursos.js — la capa de los CURSOS sobre el libro
   (lo carga md/tema.js en todas las páginas; solo actúa donde hace falta)

   El libro es un recurso compartido; cada curso que lo usa es un ITINERARIO
   sobre él (Cursos/<id>/curso.json, con su página Cursos/<id>/index.html).

   - En la portada del libro, un <div class="cursos-registro"> se rellena con
     el registro de cursos (Cursos/cursos.js, que genera
     herramientas/cursos/actualizar_cursos.jl).
   - En la página de un curso, un <div class="curso-itinerario" data-curso="id">
     se rellena con su itinerario (Cursos/<id>/curso.js + libro.js): las
     tarjetas de los temas del libro, agrupadas como dice el curso. Además,
     la página apunta el curso en sessionStorage: mientras el alumno navegue
     por el libro, la barra superior (md/tema.js) le ofrece volver a su curso.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var AQUI = document.currentScript.src.replace(/[^/]*$/, '');      // la carpeta md/
    var RAIZ = AQUI + '../';

    var hecho = false;
    trasDibujar(function () { if (!hecho) { hecho = true; empezar(); } });

    function trasDibujar(fn) {            // el mismo despachador que ejecutable.js y ayuda.js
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

    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src + '?v=' + Date.now();          // siempre la versión actual (son ficheros pequeños)
            s.onload = bien; s.onerror = mal;
            document.head.append(s);
        });
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /** El pie de todas las páginas: autoría y licencias (LICENCIA.md). */
    function pieLicencia() {
        if (document.querySelector('.pie-licencia')) { return; }
        var pie = document.createElement('div');
        pie.className = 'pie-licencia';
        var L = window.LIBRO || {};                   // (los datos del libro: libro.toml, vía md/tema.js)
        // Una página cuyo texto no es del autor (p. ej. una traducción) lo declara con un elemento
        // <div class="licencia-pagina">...</div>: su contenido encabeza el pie, en lugar del habitual
        var propia = document.querySelector('.licencia-pagina');
        if (propia) {
            pie.innerHTML = propia.innerHTML + ' · ' + t('Código: {licencia}', {licencia: '<a href="' + RAIZ + 'LICENSE">' + esc(L.licencia_codigo || 'MIT') + '</a>'}) + ' · ' +
                '<a href="' + RAIZ + 'LICENCIA.md">' + t('Detalles y componentes de terceros') + '</a>';
            var markdeep0 = document.querySelector('.markdeepFooter');
            if (markdeep0) { markdeep0.before(pie); } else { document.body.append(pie); }
            return;
        }
        var derechos = [L.anio, L.autor].filter(Boolean).join(' ');
        var textos = L.licencia_textos_url ? '<a href="' + esc(L.licencia_textos_url) + '" rel="license">' + esc(L.licencia_textos) + '</a>'
                                           : esc(L.licencia_textos || '');
        pie.innerHTML = (derechos ? '© ' + esc(derechos) + ' · ' : '') + (textos ? t('Textos y figuras propias: {licencia}', {licencia: textos}) + ' · ' : '') +
            t('Código: {licencia}', {licencia: '<a href="' + RAIZ + 'LICENSE">' + esc(L.licencia_codigo || 'MIT') + '</a>'}) + ' · <a href="' + RAIZ + 'LICENCIA.md">' + t('Detalles y componentes de terceros') + '</a>';
        var markdeep = document.querySelector('.markdeepFooter');
        if (markdeep) { markdeep.before(pie); } else { document.body.append(pie); }
    }

    /** La página actual relativa a la raíz del libro («Temas/X/index.html»), o null si no es un capítulo. */
    function paginaCapitulo() {
        var raiz = new URL(RAIZ).href;
        var aqui = location.href.split('#')[0].split('?')[0];
        if (aqui.indexOf(raiz) !== 0) { return null; }
        var pagina = decodeURIComponent(aqui.slice(raiz.length));
        if (/\/$/.test(pagina) || pagina === '') { pagina += 'index.html'; }
        return /^Temas\//.test(pagina) ? pagina : null;
    }

    /** «Capítulo N» o «Apéndice A» (vacío si la unidad no lleva número). */
    function numeroUnidad(u) {
        if (!u.numero) { return ''; }
        return /^[0-9]+$/.test(u.numero) ? t('Capítulo {n}', {n: u.numero}) : t('Apéndice {letra}', {letra: u.numero});   // (un apéndice lleva una letra)
    }

    /** Encima del título de un capítulo: «Capítulo N · Parte X» («Apéndice A» si lleva letra), tomado del manifiesto (libro.js),
        que numera los capítulos en el orden de la portada (herramientas/mapa/actualizar_mapa.jl); y la navegación al
        capítulo anterior y al siguiente, arriba y al final. */
    function rotuloCapitulo() {
        var titulo = document.querySelector('#article h1');
        if (!titulo || document.querySelector('.capitulo-num')) { return; }
        var pagina = paginaCapitulo();
        if (!pagina) { return; }
        cargarScript(RAIZ + 'libro.js').then(function () {
            var L = window.LIBRO_MANIFIESTO;
            var u = L && L.unidades.filter(function (x) { return x.pagina === pagina; })[0];
            if (!u) { return; }
            if (u.numero) {
                var parte = L.bloques.filter(function (b) { return b.id === u.bloque; })[0];
                // («Parte I · …», o su nombre en el idioma del códice: «Part I · …»)
                var palabraParte = t('Parte');
                var esParte = parte && (/^Parte /.test(parte.titulo) || parte.titulo.indexOf(palabraParte + ' ') === 0);
                var nombreParte = esParte ? parte.titulo.split(' · ')[0] : '';
                var div = document.createElement('div');
                div.className = 'capitulo-num';
                div.textContent = numeroUnidad(u) + (/^[0-9]+$/.test(u.numero) && nombreParte ? ' · ' + nombreParte : '');
                titulo.before(div);
            }
            navegacion(L, u);
            presentacionesDe(u, titulo);
        }).catch(function () {});
    }

    /** Bajo el título del capítulo, sus PRESENTACIONES (las que apunta el manifiesto: herramientas/cursos/actualizar_cursos.jl;
        PLAN.md §10.8): «Ver la presentación», o una por título si tiene varias. */
    function presentacionesDe(u, titulo) {
        var lista = u.presentaciones || [];
        if (!lista.length || document.querySelector('.cap-presentaciones')) { return; }
        var div = document.createElement('div');
        div.className = 'cap-presentaciones';
        lista.forEach(function (p) {
            var a = document.createElement('a');
            a.href = RAIZ + p.pagina;
            window.libroIcono.poner(a, 'ejecutar', lista.length === 1 ? t('Ver la presentación') : p.titulo);
            a.title = t('Presentación: {titulo}', {titulo: p.titulo});
            div.append(a);
        });
        titulo.after(div);
    }

    /** El curso en el que está el alumno (lo apunta la página del curso en sessionStorage), o null. */
    function cursoActivo() {
        try { return JSON.parse(sessionStorage.getItem('libro-curso') || 'null'); } catch (e) { return null; }
    }

    /** Anterior y siguiente: en el orden del ITINERARIO del curso si el alumno viene de uno y este capítulo está en él
        (los extremos llevan a la página del curso); si no, en el orden del libro (los extremos llevan a la portada). */
    function navegacion(L, u) {
        if (document.querySelector('.cap-nav')) { return; }
        var porId = {};
        L.unidades.forEach(function (x) { porId[x.id] = x; });
        var portada = {href: RAIZ + 'index.html', titulo: t('Portada del libro'), num: ''};
        var enlace = function (x) { return x ? {href: RAIZ + x.pagina, titulo: x.titulo, num: numeroUnidad(x)} : null; };
        var conOrden = function (ids, extremo, rotulo) {
            var i = ids.indexOf(u.id);
            dibujarNavegacion(i > 0 ? enlace(porId[ids[i - 1]]) : extremo,
                              i < ids.length - 1 ? enlace(porId[ids[i + 1]]) : extremo, rotulo);
        };
        var libro = function () { conOrden(L.unidades.map(function (x) { return x.id; }), portada, ''); };
        var C = cursoActivo();
        if (!C || !C.id) { libro(); return; }
        cargarScript(RAIZ + 'Cursos/' + C.id + '/curso.js').then(function () {
            var curso = window.LIBRO_CURSO;
            var ids = [];
            (curso && curso.itinerario || []).forEach(function (g) {
                (g.unidades || []).forEach(function (id) { if (porId[id] && ids.indexOf(id) < 0) { ids.push(id); } });
            });
            if (ids.indexOf(u.id) < 0) { libro(); return; }
            var corto = curso.corto || C.corto || '';
            marcarQuitadas((curso.sin_detalle || {})[u.id] || [], corto);
            conOrden(ids, {href: RAIZ + (C.ruta || 'Cursos/' + C.id + '/index.html'), titulo: t('Página del curso {curso}', {curso: corto}), num: ''},
                     t('Itinerario de {curso}', {curso: corto}));
        }).catch(libro);
    }

    /** Las secciones que el curso QUITA de este capítulo (campo «sin» de curso.json; PLAN.md §4): no se esconden (el
        códice es de todos y el alumno curioso puede leerlas), se atenúan con un rótulo bajo su título, y su entrada del
        índice lateral, también. Markdeep envuelve cada sección en su elemento (.h2-section, .h3-section), con sus
        subsecciones dentro: se marca ese envoltorio. */
    function marcarQuitadas(quitadas, corto) {
        if (!quitadas.length || document.querySelector('.fuera-del-curso')) { return; }
        var comparable = function (a) {
            try { a = decodeURIComponent(a); } catch (e) { /* tal cual */ }
            return a.toLowerCase().replace(/ /g, '_');
        };
        var anclas = quitadas.map(function (q) { return comparable(q.ancla); });
        var dentro = function (a) {
            a = comparable(a);
            return anclas.some(function (q) { return a === q || a.indexOf(q + '/') === 0; });
        };
        Array.prototype.forEach.call(document.querySelectorAll('h2 > a.target[name], h3 > a.target[name]'), function (ancla) {
            if (anclas.indexOf(comparable(ancla.getAttribute('name'))) < 0) { return; }
            var titulo = ancla.parentElement, seccion = titulo.parentElement;
            if (!seccion || seccion.closest('.fuera-del-curso')) { return; }        // (ya va dentro de una quitada)
            seccion.classList.add('fuera-del-curso');
            var aviso = document.createElement('div');
            aviso.className = 'aviso-fuera-del-curso';
            aviso.textContent = corto ? t('No entra en {curso} · puedes leerla igualmente', {curso: corto})
                                   : t('No entra en tu curso · puedes leerla igualmente');
            titulo.after(aviso);
        });
        Array.prototype.forEach.call(document.querySelectorAll('a[href^="#"]'), function (a) {
            if (a.closest('#article h2, #article h3') || !dentro(a.getAttribute('href').slice(1))) { return; }
            a.classList.add('fuera-del-curso-indice');
            a.title = corto ? t('No entra en {curso}', {curso: corto}) : t('No entra en tu curso');
        });
        window.dispatchEvent(new Event('resize'));       // (las notas al margen, a la altura de su llamada otra vez)
    }

    /** Dibuja la navegación: una línea discreta arriba (sobre el rótulo del capítulo) y dos tarjetas al final. */
    function dibujarNavegacion(ant, sig, rotulo) {
        if (!ant && !sig) { return; }
        var titulo = document.querySelector('#article h1');
        var completo = function (x) { return (x.num ? x.num + ' · ' : '') + textoPlano(x.titulo); };   // (el title: sin fórmulas)
        var arriba = document.createElement('nav');
        arriba.className = 'cap-nav cap-nav-arriba';
        arriba.setAttribute('aria-label', t('Capítulos anterior y siguiente'));
        arriba.innerHTML = '<span class="ant">' + (ant ? '<a href="' + esc(ant.href) + '" rel="prev" title="' + esc(completo(ant)) +
                               '">‹ ' + esc(ant.titulo) + '</a>' : '') + '</span>' +
                           (rotulo ? '<span class="rot">' + esc(rotulo) + '</span>' : '') +
                           '<span class="sig">' + (sig ? '<a href="' + esc(sig.href) + '" rel="next" title="' + esc(completo(sig)) +
                               '">' + esc(sig.titulo) + ' ›</a>' : '') + '</span>';
        if (titulo) { (document.querySelector('.capitulo-num') || titulo).before(arriba); }
        var abajo = document.createElement('nav');
        abajo.className = 'cap-nav cap-nav-abajo';
        abajo.setAttribute('aria-label', t('Capítulos anterior y siguiente'));
        var tarjeta = function (x, clase, flecha) {
            if (!x) { return '<span class="' + clase + ' vacia"></span>'; }
            return '<a class="' + clase + '" href="' + esc(x.href) + '" rel="' + (clase === 'ant' ? 'prev' : 'next') + '">' +
                   '<span class="que">' + flecha + '</span>' + (x.num ? '<span class="num">' + esc(x.num) + '</span>' : '') +
                   '<span class="tit">' + esc(x.titulo) + '</span></a>';
        };
        abajo.innerHTML = (rotulo ? '<div class="rot">' + esc(rotulo) + '</div>' : '') +
            '<div class="tarjetas">' + tarjeta(ant, 'ant', t('← Anterior')) + tarjeta(sig, 'sig', t('Siguiente →')) + '</div>';
        var pie = document.querySelector('.pie-licencia') || document.querySelector('.markdeepFooter');
        if (pie) { pie.before(abajo); } else { document.body.append(abajo); }
        formulasEn([arriba, abajo]);
    }

    /** Un título con fórmulas ($\mathcal K(X)$) como texto: sin los $ ni las órdenes de LaTeX (K(X)). */
    function textoPlano(tx) {
        return String(tx).replace(/\$([^$]*)\$/g, function (_, f) { return f.replace(/\\[A-Za-z]+\s*/g, '').replace(/[{}]/g, ''); });
    }

    /** La navegación llega DESPUÉS del primer dibujo de MathJax (carga el manifiesto aparte): sus títulos con fórmulas se
        dibujan aquí. Si la página no tiene MathJax (no tiene fórmulas en el texto), se quedan como texto plano. */
    function formulasEn(nodos) {
        var titulos = [];
        nodos.forEach(function (n) {
            Array.prototype.forEach.call(n.querySelectorAll('a, .tit'), function (e) {
                if (!e.children.length && /\$[^$]+\$/.test(e.textContent)) { titulos.push(e); }
            });
        });
        if (!titulos.length) { return; }
        if (!window.MathJax) {
            titulos.forEach(function (e) { e.textContent = textoPlano(e.textContent); });
            return;
        }
        // (markdeep dibuja las fórmulas en línea con \( \): se pasan a esa forma)
        titulos.forEach(function (e) { e.textContent = e.textContent.replace(/\$([^$]+)\$/g, '\\($1\\)'); });
        var inicio = Date.now();
        (function esperar() {                 // (window.MathJax puede ser aún solo su configuración, mientras se descarga)
            var M = window.MathJax;
            if (M && M.startup && M.startup.promise) {
                M.startup.promise.then(function () { return M.typesetPromise(titulos); }).catch(function () {});
            } else if (Date.now() - inicio < 30000) {
                setTimeout(esperar, 100);
            }
        })();
    }

    function empezar() {
        pieLicencia();
        rotuloCapitulo();
        if (document.documentElement.classList.contains('portada')) {
            cargarScript(RAIZ + 'libro.js').then(function () { presentacionesEnTarjetas(window.LIBRO_MANIFIESTO); }).catch(function () {});
        }
        var registro = document.querySelector('.cursos-registro');
        var enlaces = document.querySelector('.cursos-enlaces');
        if (registro || enlaces) {
            cargarScript(RAIZ + 'Cursos/cursos.js').then(function () {
                if (registro) { dibujarRegistro(registro, window.LIBRO_CURSOS); }
                if (enlaces) { dibujarEnlaces(enlaces, window.LIBRO_CURSOS); }
            }).catch(function () { if (registro) { registro.textContent = t('(No se ha podido leer el registro de cursos.)'); } });
        }
        var itinerario = document.querySelector('.curso-itinerario[data-curso]');
        if (itinerario) {
            var id = itinerario.dataset.curso;
            Promise.all([cargarScript(RAIZ + 'libro.js'), cargarScript(RAIZ + 'Cursos/' + id + '/curso.js')])
                .then(function () {
                    dibujarItinerario(itinerario, window.LIBRO_MANIFIESTO, window.LIBRO_CURSO);
                    presentacionesEnTarjetas(window.LIBRO_MANIFIESTO);
                })
                .catch(function () { itinerario.textContent = t('(No se ha podido leer el itinerario del curso.)'); });
        }
    }

    /** En la PORTADA y en la página de un CURSO: en la tarjeta de cada capítulo que tiene presentaciones (el manifiesto,
        libro.js; PLAN.md §10.8), «Presentación» (o una por título, si tiene varias), que lleva a ella. La tarjeta es un
        enlace al capítulo: la píldora va dentro y, al pulsarla, lleva a la presentación en vez de al capítulo. */
    function presentacionesEnTarjetas(L) {
        if (!L || !L.unidades) { return; }
        var porCarpeta = {};
        L.unidades.forEach(function (u) {
            var m = /^Temas\/([^/]+)\//.exec(u.pagina || '');
            if (m && u.presentaciones && u.presentaciones.length) { porCarpeta[m[1]] = u.presentaciones; }
        });
        if (!Object.keys(porCarpeta).length) { return; }
        var raiz = new URL(RAIZ, location.href).href;
        Array.prototype.forEach.call(document.querySelectorAll('a.tarjeta'), function (a) {
            if (a.querySelector('.tarjeta-pres') || a.href.indexOf(raiz) !== 0) { return; }
            var m = /^Temas\/([^/]+)\/(index\.html)?$/.exec(decodeURIComponent(a.href.split(/[?#]/)[0].slice(raiz.length)));
            var lista = m && porCarpeta[m[1]];
            if (!lista) { return; }
            var caja = document.createElement('span');
            caja.className = 'tarjeta-pres';
            lista.forEach(function (p) {
                var b = document.createElement('span');
                b.className = 'tarjeta-pres-boton';
                b.setAttribute('role', 'link');
                b.tabIndex = 0;
                window.libroIcono.poner(b, 'ejecutar', lista.length === 1 ? t('Presentación') : p.titulo);
                b.title = t('Presentación: {titulo}', {titulo: p.titulo});
                var ir = function (e) { e.preventDefault(); e.stopPropagation(); location.href = RAIZ + p.pagina; };
                b.addEventListener('click', ir);
                b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { ir(e); } });
                caja.append(b);
            });
            a.append(caja);
        });
    }

    /** El registro: una tarjeta por curso que usa el libro. */
    function dibujarRegistro(div, R) {
        if (!R || !R.cursos.length) { div.textContent = t('Todavía no hay cursos registrados.'); return; }
        div.innerHTML = R.cursos.map(function (c) {
            return '<a class="tarjeta curso" href="' + esc(RAIZ + c.pagina) + '"><span class="num">' + window.libroIcono('curso', true) + '</span>' +
                   '<span class="tit">' + esc(c.titulo) + ' <span class="corto">' + esc(c.corto) + '</span></span>' +
                   '<span class="desc">' + esc(c.titulacion) + ' · ' + esc(c.institucion) + '</span>' +
                   '<span class="rel">' + esc(c.periodo) + ' · ' + esc(c.estado) + ' · ' + tn(c.unidades, '{n} capítulo del libro', '{n} capítulos del libro') + '</span></a>';
        }).join('');
    }

    /** Bajo el título de la portada: un acceso directo a la página de cada curso en marcha. */
    function dibujarEnlaces(div, R) {
        var activos = (R && R.cursos || []).filter(function (c) { return c.estado === 'en curso'; });
        if (!activos.length) { return; }
        div.innerHTML = t('Cursos en marcha: {cursos} (itinerario, horarios y evaluación)', {cursos: activos.map(function (c) {
            return '<a href="' + esc(RAIZ + c.pagina) + '">' + esc(c.corto) + '</a>';
        }).join(' · ')});
    }

    /** El itinerario de un curso: sus grupos, cada uno con las tarjetas de sus temas del libro. */
    function dibujarItinerario(div, L, C) {
        var porId = {};
        L.unidades.forEach(function (u) { porId[u.id] = u; });
        div.innerHTML = '<div class="temario temario-' + Math.min(C.itinerario.length, 3) + '">' +
            C.itinerario.map(function (g) {
                return '<div class="bloque"><div class="bloque-tit">' + esc(g.titulo) + '</div>' +
                    g.unidades.map(function (id) {
                        var u = porId[id];
                        if (!u) { return ''; }
                        // (las secciones que el curso quita de este capítulo, con su título: «Sin: …»)
                        var sin = ((C.sin_detalle || {})[id] || []).map(function (q) { return textoPlano(q.titulo); });
                        return '<a class="tarjeta" href="' + esc(RAIZ + u.pagina) + '"><span class="num">' + esc(u.numero) +
                               '</span><span class="tit">' + esc(u.titulo) + '</span><span class="desc">' +
                               esc(u.descripcion) + '</span>' +
                               (sin.length ? '<span class="sin-secciones">' + t('Sin: {secciones}', {secciones: esc(sin.join(' · '))}) + '</span>' : '') +
                               '</a>';
                    }).join('') + (g.nota ? '<div class="bloque-nota">' + esc(g.nota) + '</div>' : '') + '</div>';
            }).join('') + '</div>';
        // Los itinerarios del catálogo del mapa que recomienda el curso (campo opcional "itinerarios" de curso.json)
        if (C.itinerarios && C.itinerarios.length) {
            cargarScript(RAIZ + 'Mapa/itinerarios.js').then(function () {
                dibujarRecomendados(div, window.MAPA_ITINERARIOS || [], C.itinerarios);
            }).catch(function () {});
        }
        // El alumno navega desde aquí: la barra superior del libro le ofrecerá volver a su curso
        try {
            // (con el grupo de Hypothesis del curso, si tiene: md/anotaciones.js abre en él las anotaciones)
            sessionStorage.setItem('libro-curso', JSON.stringify({id: C.id, corto: C.corto, ruta: 'Cursos/' + C.id + '/index.html',
                                                                  grupo: C.hypothesis_grupo || undefined}));
        } catch (e) { /* sin almacenamiento: no pasa nada */ }
    }

    /** Los itinerarios recomendados por el curso: cada uno abre su curso montado (Mapa/curso.html), con el mismo
        aspecto que los apéndices de la portada. Los títulos pueden traer fórmulas sencillas ($A^*$): aquí, en texto. */
    function dibujarRecomendados(div, catalogo, ids) {
        var porId = {};
        catalogo.forEach(function (it) { porId[it.id] = it; });
        var sinFormulas = function (tx) {
            return String(tx).replace(/\$([^$]*)\$/g, function (m, x) { return x.replace(/\^\*/g, '*').replace(/[\\{}^]/g, ''); });
        };
        var lista = ids.map(function (id) { return porId[id]; }).filter(Boolean);
        if (!lista.length) { return; }
        var caja = document.createElement('div');
        caja.className = 'itinerarios-recomendados';
        caja.innerHTML = '<div class="apendices-tit">' + t('Itinerarios recomendados') + ' <span>' +
            t('cursos cortos montados con el <a href="{mapa}">mapa de conceptos</a>: lo necesario, en orden de estudio', {mapa: esc(RAIZ + 'Mapa/index.html')}) + '</span></div>' +
            '<div class="apendices">' + lista.map(function (it) {
                var proyecto = it.grupo === 'proyectos';
                return '<a class="apendice" href="' + esc(RAIZ + 'Mapa/curso.html#' + it.enlace) + '">' +
                       '<span class="ico">' + window.libroIcono(proyecto ? 'proyecto' : 'brujula', true) + '</span><span class="tit">' + esc(sinFormulas(it.titulo)) + '</span>' +
                       '<span class="rel">' + (proyecto ? t('antes del proyecto') : t('itinerario')) + '</span>' +
                       '<span class="desc">' + esc(it.descripcion || '') + '</span></a>';
            }).join('') + '</div>';
        div.appendChild(caja);
    }
})();

} catch (e) { console.error(e); }
/* plegables.js */
try {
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

} catch (e) { console.error(e); }
/* incrustados.js */
try {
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

} catch (e) { console.error(e); }
/* movil.js */
try {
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

} catch (e) { console.error(e); }
/* creditos.js */
try {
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

} catch (e) { console.error(e); }
/* referencias.js */
try {
/* =====================================================================
   referencias.js — las citas y las referencias bibliográficas de cada página
   (lo carga md/tema.js en todas las páginas)

   El registro es Bibliografia/referencias.json (CSL-JSON); su copia pública,
   Bibliografia/referencias.js (window.LIBRO_REFERENCIAS = {referencias: {id: …},
   uso: {id: [páginas]}}), la escribe herramientas/bibliografia/actualizar_bibliografia.jl.

   markdeep-plus.js marca las citas del texto ([@id, loc] y {@id, loc}) como
   <span class="cita" data-cita="id|loc;…" data-forma="parentesis|texto">. Tras
   dibujar la página, aquí:
     - cada cita se escribe en estilo autor-año, «(Sutton y Barto, 2018, ej. 6.6)»
       o «Sutton y Barto (2018)», enlazada a su entrada de la lista y con la
       referencia completa al pasar el ratón;
     - <div class="referencias" data-lecturas="id1,id2"> se rellena con dos listas:
       «Fuentes» (lo citado en la página, por orden alfabético) y «Para saber más»
       (las lecturas recomendadas que no se citan, con su nota). Las fuentes que
       además se recomiendan llevan también su nota. La nota es la de
       notas_por_capitulo[carpeta del capítulo], si la hay, o la general (nota).
     - con data-paginas="Temas/X/index.html,…" en vez de (o además de) data-lecturas,
       las lecturas son las de esas páginas (lecturas del registro público): así lo
       usa el curso de un itinerario (Mapa/curso.js), que junta texto de varios capítulos.
   Una clave que no está en el registro se ve en rojo.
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

    function trasDibujar(fn) {            // el mismo despachador que ejecutable.js, ayuda.js, cursos.js y creditos.js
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
        if (!document.querySelector('.cita, .referencias')) { return; }
        if (window.LIBRO_REFERENCIAS) { poner(); return; }
        var s = document.createElement('script');
        s.src = RAIZ + 'Bibliografia/referencias.js';
        s.onload = poner;
        s.onerror = function () { console.warn('referencias.js: no se ha podido leer Bibliografia/referencias.js'); };
        document.head.append(s);
    }

    // ---------------------------------------------------------------- formato
    var anio = function (r) { try { return r.issued['date-parts'][0][0]; } catch (e) { return t('s. f.'); } };
    var apellido = function (a) { return a.family || a.literal || ''; };
    var personas = function (r) { return r.author || r.editor || []; };

    /** «Sutton», «Sutton y Barto», «Russell et al.» (como en las citas autor-año). */
    function autorCorto(r) {
        var p = personas(r);
        if (!p.length) { return r.publisher || r.title || t('¿?'); }
        if (p.length === 1) { return apellido(p[0]); }
        if (p.length === 2) { return t('{a} y {b}', {a: apellido(p[0]), b: apellido(p[1])}); }
        return apellido(p[0]) + ' et al.';
    }

    /** «Sutton, R. S.» (apellido, iniciales). */
    function persona(a) {
        if (a.literal) { return a.literal; }
        var ini = (a.given || '').split(/[\s.]+/).filter(Boolean).map(function (n) {
            return n.split('-').map(function (x) { return x.charAt(0) + '.'; }).join('-');
        }).join(' ');
        return apellido(a) + (ini ? ', ' + ini : '');
    }

    /** Los autores de la lista: todos hasta 6; con más, los 6 primeros y «et al.». */
    function autoresLargos(r) {
        var p = personas(r).map(persona);
        var ed = !r.author && r.editor ? (r.editor.length > 1 ? ' (eds.)' : ' (ed.)') : '';
        if (!p.length) { return ''; }
        if (p.length > 6) { return p.slice(0, 6).join(', ') + ' et al.' + ed; }
        if (p.length === 1) { return p[0] + ed; }
        return t('{a} y {b}', {a: p.slice(0, -1).join(', '), b: p[p.length - 1]}) + ed;
    }

    /** El número de una edición como ordinal, en los idiomas que lo escriben pegado al número (en inglés, «2nd»,
     *  «3rd», «11th»); en español, el «.ª» lo pone el texto «({n}.ª ed.)». Si no es un número, tal cual. */
    function ordinal(n) {
        var idioma = window.CODICE_IDIOMA ? window.CODICE_IDIOMA.codigo : 'es';
        if (idioma !== 'en' || !/^\d+$/.test(n)) { return n; }
        var d = Number(n) % 100;
        return n + (d >= 11 && d <= 13 ? 'th' : ({1: 'st', 2: 'nd', 3: 'rd'}[d % 10] || 'th'));
    }

    /** La referencia completa en HTML (estilo autor-año, en español). */
    function referencia(r) {
        var partes = [];
        var autores = autoresLargos(r);
        partes.push((autores ? esc(autores) + ' ' : '') + '(' + esc(anio(r)) + ').');
        var titulo = esc(r.title || '');
        var ed = r.edition && String(r.edition) !== '1' ? ' ' + t('({n}.ª ed.)', {n: esc(ordinal(String(r.edition)))}) : '';
        var libro = ['book', 'thesis', 'report', 'software', 'manuscript', 'dataset'].indexOf(r.type) >= 0;
        if (libro) {
            partes.push('<i>' + titulo + '</i>' + ed + '.');
            var detalles = [r.genre, r['collection-title'], r.publisher].filter(Boolean).map(esc);
            if (detalles.length) { partes.push(detalles.join('. ') + '.'); }
        } else {
            partes.push(titulo + '.');
            var cont = r['container-title'] ? '<i>' + esc(r['container-title']) + '</i>' : '';
            if (r.type === 'chapter' || r.type === 'paper-conference') { cont = cont ? t('En {obra}', {obra: cont}) : ''; }
            var vol = r.volume ? ', ' + esc(r.volume) + (r.issue ? '(' + esc(r.issue) + ')' : '') : '';
            var pag = r.page ? ', ' + esc(String(r.page).replace('-', '–')) : '';
            if (cont) { partes.push(cont + vol + pag + '.'); }
            if (r.genre) { partes.push(esc(r.genre) + '.'); }          // (p. ej. unas diapositivas de un curso)
            if (r.type === 'webpage' && r.publisher) { partes.push(esc(r.publisher) + '.'); }
        }
        var enlaces = [];
        if (r.DOI) { enlaces.push('<a href="https://doi.org/' + esc(r.DOI) + '">doi:' + esc(r.DOI) + '</a>'); }
        var abierta = r.url_abierta || (r.acceso === 'abierto' ? r.URL : '');
        if (abierta) { enlaces.push('<a href="' + esc(abierta) + '">' + t('texto completo') + '</a> <span class="ref-abierta">' + t('acceso abierto') + '</span>'); }
        else if (r.URL && !r.DOI) { enlaces.push('<a href="' + esc(r.URL) + '">' + t('enlace') + '</a>'); }
        return partes.join(' ') + (enlaces.length ? ' ' + enlaces.join(' · ') : '');
    }

    /** La misma referencia, en texto plano (para el title de las citas). */
    function referenciaTexto(r) {
        var div = document.createElement('div');
        div.innerHTML = referencia(r);
        return div.textContent;
    }

    // ---------------------------------------------------------------- poner
    function poner() {
        var R = (window.LIBRO_REFERENCIAS || {}).referencias || {};
        var citadas = [];
        document.querySelectorAll('.cita[data-cita]').forEach(function (span) {
            var partes = span.dataset.cita.split(';').map(function (tx) {
                var i = tx.indexOf('|');
                return { clave: i < 0 ? tx : tx.slice(0, i), loc: i < 0 ? '' : tx.slice(i + 1) };
            });
            var enTexto = span.dataset.forma === 'texto';
            var trozos = partes.map(function (p) {
                var r = R[p.clave];
                if (!r) {
                    console.warn('referencias.js: referencia desconocida «' + p.clave + '»');
                    return '<span class="cita-error">' + esc(p.clave) + '?</span>';
                }
                citadas.indexOf(p.clave) < 0 && citadas.push(p.clave);
                var loc = p.loc ? ', ' + esc(p.loc) : '';
                var dentro = enTexto ? esc(autorCorto(r)) + ' (' + esc(anio(r)) + loc + ')'
                                     : esc(autorCorto(r)) + ', ' + esc(anio(r)) + loc;
                return '<a href="#ref-' + esc(p.clave) + '" title="' + esc(referenciaTexto(r)) + '">' + dentro + '</a>';
            });
            span.innerHTML = enTexto ? trozos.join('; ') : '(' + trozos.join('; ') + ')';
        });
        document.querySelectorAll('.referencias').forEach(function (div) { lista(div, R, citadas); });
        formulasEn(document.querySelectorAll('.referencias li'));
    }

    // Las listas llegan DESPUÉS del primer dibujo de MathJax (el registro se carga aparte): los títulos con fórmulas
    // («subgroups of $\mathrm{PSL}(2,\mathbb C)$») se dibujan aquí, como en cursos.js; sin MathJax en la página, sin los $.
    function formulasEn(nodos) {
        var con = Array.prototype.filter.call(nodos, function (n) { return /\$[^$]+\$/.test(n.textContent); });
        if (!con.length) { return; }
        var textos = function (n, cambio) {
            var w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), nodo;
            while ((nodo = w.nextNode())) { nodo.nodeValue = nodo.nodeValue.replace(/\$([^$]+)\$/g, cambio); }
        };
        if (!window.MathJax) {
            con.forEach(function (n) { textos(n, function (_, f) { return f.replace(/\\[A-Za-z]+\s*/g, '').replace(/[{}]/g, ''); }); });
            return;
        }
        con.forEach(function (n) { textos(n, function (_, f) { return '\\(' + f + '\\)'; }); });
        var inicio = Date.now();
        (function esperar() {                 // (window.MathJax puede ser aún solo su configuración, mientras se descarga)
            var M = window.MathJax;
            if (M && M.startup && M.startup.promise) {
                M.startup.promise.then(function () { return M.typesetPromise(con); }).catch(function () {});
            } else if (Date.now() - inicio < 30000) {
                setTimeout(esperar, 100);
            }
        })();
    }

    function orden(R) {
        return function (a, b) {
            var ra = R[a], rb = R[b];
            return (autorCorto(ra) + anio(ra)).localeCompare(autorCorto(rb) + anio(rb), I18N ? I18N.codigo : 'es');
        };
    }

    function lista(div, R, citadas) {
        var lecturas = (div.dataset.lecturas || '').split(',').map(function (s) { return s.trim(); })
            .filter(function (k) { return k && R[k]; });
        var porPagina = (window.LIBRO_REFERENCIAS || {}).lecturas || {};
        (div.dataset.paginas || '').split(',').forEach(function (p) {
            (porPagina[p.trim()] || []).forEach(function (k) { R[k] && lecturas.indexOf(k) < 0 && lecturas.push(k); });
        });
        var fuentes = citadas.slice().sort(orden(R));
        var mas = lecturas.filter(function (k) { return citadas.indexOf(k) < 0; }).sort(orden(R));
        // La nota de una lectura: la de este capítulo (notas_por_capitulo, por el nombre de su carpeta) o la general
        var carpeta = decodeURIComponent(location.pathname.replace(/\/[^/]*$/, '').split('/').pop());
        var notaDe = function (r) { return (r.notas_por_capitulo || {})[carpeta] || r.nota; };
        var entrada = function (k, conNota) {
            var r = R[k];
            return '<li id="ref-' + esc(k) + '">' + referencia(r) +
                   (conNota && notaDe(r) ? '<div class="ref-nota">' + esc(notaDe(r)) + '</div>' : '') + '</li>';
        };
        var h = '';
        if (fuentes.length) {
            h += '<div class="ref-grupo">' + t('Fuentes') + '</div><ul class="ref-lista">' +
                 fuentes.map(function (k) { return entrada(k, lecturas.indexOf(k) >= 0); }).join('') + '</ul>';
        }
        if (mas.length) {
            h += '<div class="ref-grupo">' + t('Para saber más') + '</div><ul class="ref-lista">' +
                 mas.map(function (k) { return entrada(k, true); }).join('') + '</ul>';
        }
        div.innerHTML = h || '<p class="ref-vacia">' + t('(Sin referencias todavía.)') + '</p>';
    }
})();

} catch (e) { console.error(e); }
/* copiar_formulas.js */
try {
// copiar_formulas.js — AL COPIAR un trozo de la página, las fórmulas salen en el TeX que las genera ($…$ en línea,
// $$…$$ aparte), no en los glifos que dibuja MathJax (que, pegados en un fichero de texto, se pierden o salen rotos).
//
// Escucha el evento «copy»: si la selección toca alguna fórmula, copia la selección (cloneContents), cambia cada
// fórmula por su TeX ENTERA (aunque la selección la corte a medias) y pone en el portapapeles el texto plano y el HTML.
// El TeX de cada fórmula lo da MathJax (MathJax.startup.document.getMathItemsWithin: su `math` y si va aparte), como
// hace el asistente con «Explícame esto» (md/asistente.js, formulas()). Si la selección no toca ninguna fórmula, o no
// hay MathJax, el navegador copia como siempre. Lo carga md/tema.js en todas las páginas.
(function () {
    'use strict';

    // Las fórmulas de la página: el elemento que dibuja MathJax → su TeX con sus delimitadores
    function formulas() {
        var m = new Map();
        try {
            MathJax.startup.document.getMathItemsWithin(document.body).forEach(function (it) {
                if (it.typesetRoot) m.set(it.typesetRoot, it.display ? '$$' + it.math.trim() + '$$' : '$' + it.math.trim() + '$');
            });
        } catch (e) { /* sin MathJax: no hay fórmulas */ }
        return m;
    }

    /** Un trozo de la página (un Range) como {texto, html}, con cada fórmula que toca en su TeX entero; null si no
        toca ninguna fórmula o no hay MathJax. Lo usan también las notas del lector (md/notas.js). */
    function conFormulas(rango, siempre) {
        var conMathJax = !!(window.MathJax && MathJax.startup && MathJax.startup.document);
        if (!conMathJax && !siempre) return null;
        // las fórmulas que toca la selección, en el orden de la página (la misma en que salen en la copia)
        var todas = !conMathJax ? [] : Array.prototype.filter.call(document.querySelectorAll('mjx-container'), function (c) {
            return rango.intersectsNode(c);
        });
        if (!todas.length && !siempre) return null;
        var tex = conMathJax ? formulas() : new Map();
        var copia = rango.cloneContents();
        var envoltorio = document.createElement('div');
        envoltorio.appendChild(copia);
        // si la selección empieza o acaba DENTRO de una fórmula, la copia no la lleva como mjx-container: se añade entera
        var dentro = function (n) { var e = n.nodeType === 1 ? n : n.parentElement; return e && e.closest('mjx-container'); };
        var inicio = dentro(rango.startContainer), fin = dentro(rango.endContainer);
        var copias = envoltorio.querySelectorAll('mjx-container');
        if (inicio && inicio === fin && !copias.length) {
            // (toda la selección dentro de una sola fórmula)
            envoltorio.textContent = tex.get(inicio) || inicio.textContent;
        } else {
            Array.prototype.forEach.call(copias, function (c, i) {
                var original = todas[i];
                c.replaceWith(document.createTextNode(original && tex.has(original) ? tex.get(original) : c.textContent));
            });
        }
        // fuera de la vista, para que innerText respete los saltos entre párrafos, listas y bloques
        envoltorio.style.cssText = 'position:fixed;left:-99999px;top:0;white-space:normal;';
        document.body.appendChild(envoltorio);
        var texto = envoltorio.innerText;
        var html = envoltorio.innerHTML;
        envoltorio.remove();
        return {texto: texto.replace(/\n{3,}/g, '\n\n').trim(), html: html};
    }

    /** El texto de un trozo de la página (con sus saltos de párrafo), con las fórmulas en TeX. */
    window.libroTextoConFormulas = function (rango) {
        return conFormulas(rango, true).texto;
    };

    function alCopiar(ev) {
        var sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount || !ev.clipboardData) return;
        // (en un campo de texto o un editor de código, lo de siempre)
        var activo = document.activeElement;
        if (activo && (/^(INPUT|TEXTAREA)$/.test(activo.tagName) || activo.isContentEditable)) return;
        var r = conFormulas(sel.getRangeAt(0));
        if (!r) return;
        ev.clipboardData.setData('text/plain', r.texto);
        ev.clipboardData.setData('text/html', r.html);
        ev.preventDefault();
    }

    document.addEventListener('copy', alCopiar);
})();

} catch (e) { console.error(e); }
/* almacen.js */
try {
/* =====================================================================
   almacen.js — LO DEL LECTOR, A SALVO: el almacén común de lo que el lector hace en un códice (lo acertado en
   «¿Lo has entendido?» y, más adelante, sus notas y subrayados) y «Mi cuaderno», con sus copias.
   Lo carga md/tema.js en todas las páginas, antes que los scripts que lo usan. PLAN.md §10.0.

   window.libroAlmacen:
     leer(modulo, defecto)     lo guardado por un módulo (p. ej. 'autoevaluacion') en ESTE códice, o `defecto`
     guardar(modulo, valor)    lo guarda (un valor JSON) y programa las copias
     fusion(modulo, f)         cómo juntar dos versiones de un módulo (f(local, otra) → valor) al recuperar o importar
                               una copia; sin ella, gana la más reciente
     describir(modulo, f)      f() → un texto corto para «Mi cuaderno» («12 preguntas acertadas»), o '' si no hay nada
     alCambiar(f)              f(modulo) cuando lo guardado cambia desde fuera (otra pestaña, una copia recuperada)
     listo                     promesa: lo guardado ya está (también lo recuperado del servidor, si hacía falta)
     exportar(), importar(o)   el cuaderno entero (todos los códices de esta web), como objeto JSON
     abrir()                   abre «Mi cuaderno»

   DÓNDE: en localStorage, una entrada por códice, 'codice:<clave>' (la clave de libro.toml, LIBRO.clave): los códices
   de una misma web (fsancho.github.io/…) comparten el almacenamiento del navegador y así no se pisan.
       {formato: 1, codice: {clave, titulo, web}, datos: {modulo: valor}, fechas: {modulo: 'ISO'}}

   LAS COPIAS (si se limpian los datos del navegador, localStorage desaparece):
     - el navegador, que no lo borre por su cuenta: navigator.storage.persist() (Chrome y Edge lo conceden solos;
       en Firefox lo pide el lector desde «Mi cuaderno», porque pregunta);
     - el SERVIDOR DEL CÓDICE, si el lector lo tiene en marcha: una copia en su carpeta personal
       (~/.codice/cuaderno/<clave>.json, Julia/Servidor/src/cuaderno.jl), que se recupera sola si el navegador
       empieza vacío. Solo si la página la sirve ese servidor o ya se ha hablado con él en esta sesión (la web no
       busca servidores en el ordenador del lector sin motivo);
     - un FICHERO, «Mi cuaderno» (mi-cuaderno-de-codices.json, con todos los códices): en Chrome y Edge se elige una
       vez y se guarda solo (File System Access API); en los demás navegadores, «Descargar una copia», con un aviso
       cuando la última es antigua. Con «Recuperar de una copia» vuelve todo.
   Nada sale del ordenador del lector: no hay copia en ninguna nube.
   ===================================================================== */

(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var AQUI = new URL('./', document.currentScript.src).href;        // md/
    var PREFIJO = 'codice:';
    var ULTIMA_COPIA = 'codices:ultima-copia';                          // (de esta web: el fichero lleva todos)
    var NOMBRE_FICHERO = 'mi-cuaderno-de-codices.json';
    var DIAS_AVISO = 14;

    // ── El almacén de este códice ────────────────────────────────────────────────
    function libro() { return window.LIBRO || {}; }
    function clave() { return libro().clave || 'codice'; }
    function claveLocal() { return PREFIJO + clave(); }
    function ahora() { return new Date().toISOString(); }
    function copia(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

    function vacio() {
        return {formato: 1, codice: {clave: clave(), titulo: libro().titulo || '', web: libro().web || ''},
                datos: {}, fechas: {}};
    }
    function valido(e) { return e && e.formato === 1 && e.datos && typeof e.datos === 'object'; }

    var entrada = null;
    function cargar() {
        if (entrada) { return entrada; }
        try { entrada = JSON.parse(localStorage.getItem(claveLocal())); } catch (e) { entrada = null; }
        if (!valido(entrada)) { entrada = vacio(); }
        entrada.fechas = entrada.fechas || {};
        if (!entrada.migrado) { migrar(entrada); }
        return entrada;
    }
    function escribir() {
        var e = cargar();
        e.codice = {clave: clave(), titulo: libro().titulo || e.codice.titulo || '', web: libro().web || e.codice.web || ''};
        try { localStorage.setItem(claveLocal(), JSON.stringify(e)); } catch (err) { /* sin almacenamiento */ }
    }
    function tieneDatos(e) { return Object.keys((e || cargar()).datos).length > 0; }

    // Lo que se guardaba antes de este almacén ('autoevaluacion:<carpeta>', sin códice): se copia (sin borrarlo, por
    // si es de otro códice de la misma web) una vez.
    function migrar(e) {
        e.migrado = true;
        try {
            var auto = e.datos.autoevaluacion || {}, hay = false;
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf('autoevaluacion:') === 0) {
                    var carpeta = k.slice('autoevaluacion:'.length);
                    if (!auto[carpeta]) { auto[carpeta] = JSON.parse(localStorage.getItem(k)); hay = true; }
                }
            }
            if (hay) { e.datos.autoevaluacion = auto; e.fechas.autoevaluacion = ahora(); }
            localStorage.setItem(claveLocal(), JSON.stringify(e));
        } catch (err) { /* sin almacenamiento */ }
    }

    var fusiones = {}, descripciones = {}, oyentes = [];
    function avisar(modulo) {
        oyentes.forEach(function (f) { try { f(modulo); } catch (e) { console.error(e); } });
        pintarBoton();
    }

    /** Junta otra entrada de este códice (de una copia) con la nuestra. Devuelve los módulos que han cambiado. */
    function juntar(otra) {
        var e = cargar(), cambiados = [];
        if (!valido(otra)) { return cambiados; }
        Object.keys(otra.datos).forEach(function (m) {
            var nuestro = e.datos[m], suyo = otra.datos[m], nuevo;
            if (nuestro === undefined) { nuevo = suyo; }
            else if (fusiones[m]) { nuevo = fusiones[m](copia(nuestro), copia(suyo)); }
            else { nuevo = String((otra.fechas || {})[m] || '') > String(e.fechas[m] || '') ? suyo : nuestro; }
            if (JSON.stringify(nuevo) !== JSON.stringify(nuestro)) {
                e.datos[m] = nuevo;
                e.fechas[m] = [String(e.fechas[m] || ''), String((otra.fechas || {})[m] || '')].sort().pop() || ahora();
                cambiados.push(m);
            }
        });
        if (cambiados.length) { escribir(); }
        return cambiados;
    }

    // Otra pestaña del mismo códice ha guardado algo
    window.addEventListener('storage', function (ev) {
        if (ev.key !== claveLocal()) { return; }
        entrada = null;
        avisar('*');
    });

    // ── Que el navegador no lo borre por su cuenta ───────────────────────────────
    var esFirefox = /firefox/i.test(navigator.userAgent);
    var persistente = null;                       // true/false, o null si el navegador no lo dice
    function mirarPersistencia() {
        if (!navigator.storage || !navigator.storage.persisted) { return Promise.resolve(null); }
        return navigator.storage.persisted().then(function (p) { persistente = p; return p; }, function () { return null; });
    }
    function pedirPersistencia() {
        if (!navigator.storage || !navigator.storage.persist) { return Promise.resolve(null); }
        return navigator.storage.persist().then(function (p) { persistente = p; return p; }, function () { return null; });
    }

    // ── La copia en el servidor del códice ───────────────────────────────────────
    var servidorCopia = {hora: null, error: null};
    function servidor() {
        if (!window.libroServidor) { return Promise.resolve(null); }
        var local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && location.protocol === 'http:';
        var visto = false;
        try { visto = !!sessionStorage.getItem('libro-servidor-puerto'); } catch (e) { /* nada */ }
        if (!local && !visto && !window.LIBRO_SERVIDOR) { return Promise.resolve(null); }
        return window.libroServidor().then(function (s) {
            return s && s.salud && s.salud.cuaderno === true ? s.url : null;
        }, function () { return null; });
    }
    function recuperarDelServidor() {
        return servidor().then(function (url) {
            if (!url) { return []; }
            return fetch(url + '/api/cuaderno', {method: 'POST', headers: {'Content-Type': 'application/json'},
                                                 body: JSON.stringify({accion: 'leer', clave: clave()})})
                .then(function (r) { return r.json(); })
                .then(function (j) { return j && j.entrada ? juntar(j.entrada) : []; })
                .catch(function () { return []; });
        });
    }
    function copiarAlServidor(alSalir) {
        if (!tieneDatos()) { return Promise.resolve(); }
        return servidor().then(function (url) {
            if (!url) { return; }
            return fetch(url + '/api/cuaderno', {method: 'POST', headers: {'Content-Type': 'application/json'},
                                                 keepalive: !!alSalir,
                                                 body: JSON.stringify({accion: 'guardar', clave: clave(), entrada: cargar()})})
                .then(function (r) { return r.json(); })
                .then(function (j) {
                    if (j && j.ok) { servidorCopia = {hora: new Date(), error: null}; }
                    else { servidorCopia.error = (j && j.error) || '?'; }
                })
                .catch(function (e) { servidorCopia.error = String(e); });
        });
    }

    // ── El fichero «Mi cuaderno» ────────────────────────────────────────────────
    // Chrome y Edge: el lector lo elige una vez y se guarda solo (su «asa», en IndexedDB). Al volver otro día el
    // navegador puede pedir permiso otra vez: hasta que el lector pulsa «Reconectar», las copias esperan.
    var conFichero = typeof window.showSaveFilePicker === 'function';
    var fichero = {asa: null, permiso: null, hora: null, error: null};

    function bd() {
        return new Promise(function (bien, mal) {
            var p = indexedDB.open('codices-cuaderno', 1);
            p.onupgradeneeded = function () { p.result.createObjectStore('asas'); };
            p.onsuccess = function () { bien(p.result); };
            p.onerror = function () { mal(p.error); };
        });
    }
    function bdPedir(modo, f) {
        return bd().then(function (db) {
            return new Promise(function (bien, mal) {
                var tx = db.transaction('asas', modo), r = f(tx.objectStore('asas'));
                tx.oncomplete = function () { bien(r && r.result); };
                tx.onerror = function () { mal(tx.error); };
            });
        });
    }
    function asaGuardada() {
        if (!conFichero || !window.indexedDB) { return Promise.resolve(null); }
        return bdPedir('readonly', function (s) { return s.get('fichero'); }).catch(function () { return null; });
    }
    function guardarAsa(asa) {
        return bdPedir('readwrite', function (s) { return s.put(asa, 'fichero'); }).catch(function () { /* nada */ });
    }
    function mirarFichero() {
        return asaGuardada().then(function (asa) {
            fichero.asa = asa || null;
            if (!asa) { fichero.permiso = null; return; }
            return asa.queryPermission({mode: 'readwrite'}).then(function (p) { fichero.permiso = p; },
                                                                function () { fichero.permiso = 'prompt'; });
        });
    }

    /** Todo lo de esta web, más lo que ya hubiera en `base` (el fichero, con códices de otras webs). */
    function cuadernoEntero(base) {
        var c = (base && base.tipo === 'cuaderno-de-codices' && base.codices) ? base : {codices: {}};
        var salida = {tipo: 'cuaderno-de-codices', formato: 1, guardado: ahora(), codices: Object.assign({}, c.codices)};
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf(PREFIJO) === 0) {
                    var e = JSON.parse(localStorage.getItem(k));
                    if (valido(e) && Object.keys(e.datos).length) { salida.codices[k.slice(PREFIJO.length)] = e; }
                }
            }
        } catch (err) { /* nada */ }
        return salida;
    }

    function leerFichero(asa) {
        return asa.getFile().then(function (f) { return f.text(); })
            .then(function (s) { try { return JSON.parse(s); } catch (e) { return null; } });
    }
    function escribirFichero() {
        if (!fichero.asa || fichero.permiso !== 'granted' || !tieneDatos()) { return Promise.resolve(); }
        var asa = fichero.asa;
        return leerFichero(asa).catch(function () { return null; }).then(function (antes) {
            // lo que haya en el fichero de ESTE códice (otro navegador, otro ordenador) se junta antes de escribir
            var suyo = antes && antes.codices && antes.codices[clave()];
            var cambiados = suyo ? juntar(suyo) : [];
            if (cambiados.length) { cambiados.forEach(avisar); }
            return asa.createWritable().then(function (w) {
                return w.write(JSON.stringify(cuadernoEntero(antes), null, 1)).then(function () { return w.close(); });
            });
        }).then(function () {
            fichero.hora = new Date(); fichero.error = null;
            apuntarCopia();
        }, function (e) { fichero.error = String(e && e.message || e); });
    }
    function elegirFichero() {
        return window.showSaveFilePicker({suggestedName: NOMBRE_FICHERO, id: 'codices-cuaderno',
                                          types: [{description: t('Mi cuaderno de códices'), accept: {'application/json': ['.json']}}]})
            .then(function (asa) {
                fichero.asa = asa; fichero.permiso = 'granted';
                return guardarAsa(asa).then(function () {
                    // si el fichero elegido ya era un cuaderno, lo suyo se junta (no se pierde al escribir)
                    return leerFichero(asa).catch(function () { return null; });
                }).then(function (antes) {
                    if (antes) { importar(antes); }
                    return escribirFichero();
                });
            });
    }
    function reconectar() {
        if (!fichero.asa) { return Promise.resolve(); }
        return fichero.asa.requestPermission({mode: 'readwrite'}).then(function (p) {
            fichero.permiso = p;
            if (p === 'granted') {
                return leerFichero(fichero.asa).catch(function () { return null; }).then(function (antes) {
                    if (antes) { importar(antes); }
                    return escribirFichero();
                });
            }
        });
    }

    // En los navegadores sin ese acceso: descargar una copia, y recordar cuándo
    function apuntarCopia() { try { localStorage.setItem(ULTIMA_COPIA, ahora()); } catch (e) { /* nada */ } }
    function ultimaCopia() { try { return localStorage.getItem(ULTIMA_COPIA); } catch (e) { return null; } }
    function descargar() {
        var b = new Blob([JSON.stringify(cuadernoEntero(), null, 1)], {type: 'application/json'});
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b); a.download = NOMBRE_FICHERO;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        apuntarCopia();
    }

    /** Junta un cuaderno (todos sus códices) con lo de este navegador. Devuelve cuántos módulos de ESTE códice cambian. */
    function importar(c) {
        if (!c || c.tipo !== 'cuaderno-de-codices' || !c.codices) { throw new Error(t('Ese fichero no es un cuaderno de códices.')); }
        var cambiados = [];
        Object.keys(c.codices).forEach(function (k) {
            var e = c.codices[k];
            if (!valido(e)) { return; }
            if (k === clave()) { cambiados = juntar(e); return; }
            // otro códice de esta misma web: se deja en su sitio para cuando se abra (él lo juntará con su fusión)
            try {
                var actual = JSON.parse(localStorage.getItem(PREFIJO + k));
                if (!valido(actual) || !Object.keys(actual.datos).length) { localStorage.setItem(PREFIJO + k, JSON.stringify(e)); }
                else {
                    Object.keys(e.datos).forEach(function (m) {
                        if (!(m in actual.datos) || String((e.fechas || {})[m] || '') > String((actual.fechas || {})[m] || '')) {
                            actual.datos[m] = e.datos[m]; actual.fechas = actual.fechas || {}; actual.fechas[m] = (e.fechas || {})[m];
                        }
                    });
                    localStorage.setItem(PREFIJO + k, JSON.stringify(actual));
                }
            } catch (err) { /* nada */ }
        });
        cambiados.forEach(avisar);
        return cambiados.length;
    }

    // ── Las copias, un poco después de cada cambio (y al salir de la página) ─────
    var reloj = null;
    function programarCopias() {
        clearTimeout(reloj);
        reloj = setTimeout(hacerCopias, 2500);
    }
    function hacerCopias(alSalir) {
        clearTimeout(reloj); reloj = null;
        return Promise.all([copiarAlServidor(alSalir), alSalir ? null : escribirFichero()]).then(pintarBoton);
    }
    window.addEventListener('pagehide', function () { if (reloj) { hacerCopias(true); } });

    // ── Al empezar ───────────────────────────────────────────────────────────────
    // Si este navegador no tiene nada de este códice (es la primera vez, o se han borrado sus datos), se busca en la
    // copia del servidor. Se espera como mucho unos segundos: los módulos esperan a `listo` para leer.
    var listo = new Promise(function (bien) {
        var hecho = false, fin = function () { if (!hecho) { hecho = true; bien(); } };
        setTimeout(fin, 4000);
        Promise.resolve().then(function () {
            cargar();
            mirarPersistencia().then(function (p) { if (p === false && !esFirefox && tieneDatos()) { pedirPersistencia(); } });
            mirarFichero().then(pintarBoton, function () { /* nada */ });
            // con datos: la copia del servidor, al día (si está a mano); sin ellos, se busca en ella
            if (tieneDatos()) { copiarAlServidor().then(pintarBoton); return []; }
            return recuperarDelServidor().then(function (cambiados) {
                if (cambiados.length) { recuperado = true; servidorCopia.hora = new Date(); }
                cambiados.forEach(avisar);
            });
        }).then(fin, fin);
    });
    var recuperado = false;

    // ── «Mi cuaderno» ─────────────────────────────────────────────────────────
    var estiloPuesto = false;
    function ponerEstilo() {
        if (estiloPuesto) { return; }
        estiloPuesto = true;
        var link = document.createElement('link');
        link.rel = 'stylesheet'; link.href = AQUI + 'cuaderno.css';
        document.head.appendChild(link);
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function haceDias(iso) { return iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : null; }
    function hora(d) { return d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}); }

    /** ¿Hay que llamar la atención del lector? (hay algo guardado y ninguna copia al día) */
    function faltaCopia() {
        if (!tieneDatos()) { return false; }
        if (fichero.asa) { return fichero.permiso !== 'granted'; }
        if (servidorCopia.hora) { return false; }
        var d = haceDias(ultimaCopia());
        return d === null || d >= DIAS_AVISO;
    }

    // Los botones del lector en la barra de arriba, a la derecha (los de este fichero y los de otros: md/notas.js);
    // si no hay barra, en una esquina
    var barraLector = null, ajustarBarra = function () {};
    function barra() {
        if (barraLector) { return barraLector; }
        ponerEstilo();
        barraLector = document.createElement('div');
        barraLector.className = 'lector-barra';
        var cab = document.getElementById('site_header');
        if (cab) {
            cab.appendChild(barraLector);
            // si el título y los botones se tocan (una pantalla estrecha, o un panel a la derecha —el de Hypothesis—
            // que aparta los botones), el título les deja su sitio a la derecha; se mide de nuevo cuando cambian los
            // botones o la ventana
            var titulo = cab.querySelector('ul');
            ajustarBarra = function () {
                if (!titulo) { return; }
                titulo.style.paddingRight = '';
                var texto = titulo.querySelector('a') || titulo, rt = texto.getBoundingClientRect(), rb = barraLector.getBoundingClientRect();
                if (barraLector.offsetWidth > 0 && rt.right + 8 > rb.left) {
                    var hueco = (titulo.getBoundingClientRect().right - rb.left + 8) + 'px';
                    titulo.style.paddingRight = hueco;
                }
            };
            if (window.ResizeObserver) { new ResizeObserver(ajustarBarra).observe(barraLector); }
            window.addEventListener('resize', ajustarBarra);
        } else { barraLector.classList.add('suelta'); document.body.appendChild(barraLector); }
        return barraLector;
    }

    var boton = null;
    function ponerBoton() {
        if (window.PAGINA_DEL_SISTEMA || boton) { return; }
        boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'lector-boton cuaderno-boton';
        boton.innerHTML = window.libroIcono('cuaderno') + '<span class="lector-texto">' + esc(t('Mi cuaderno')) + '</span><span class="cuaderno-punto" hidden></span>';
        boton.addEventListener('click', abrir);
        barra().appendChild(boton);
        pintarBoton();
    }
    function pintarBoton() {
        if (!boton) { return; }
        var falta = faltaCopia();
        boton.querySelector('.cuaderno-punto').hidden = !falta;
        boton.title = falta ? t('Lo que has hecho en el códice solo está en este navegador: haz una copia')
                            : t('Lo que has hecho en el códice y sus copias');
        if (dialogo && dialogo.open) { pintarDialogo(); }
    }

    var dialogo = null;
    function abrir() {
        ponerEstilo();
        if (!dialogo) {
            dialogo = document.createElement('dialog');
            dialogo.className = 'cuaderno-dialogo';
            dialogo.addEventListener('click', function (ev) {
                if (ev.target === dialogo) { dialogo.close(); return; }        // (fuera del recuadro)
                var b = ev.target.closest('[data-accion]');
                if (b) { accion(b.dataset.accion, b); }
            });
            document.body.appendChild(dialogo);
        }
        Promise.all([mirarPersistencia(), mirarFichero()]).then(pintarDialogo, pintarDialogo);
        pintarDialogo();
        if (!dialogo.open) { dialogo.showModal(); }
    }

    function pintarDialogo() {
        if (!dialogo) { return; }
        var e = cargar(), h = [];
        h.push('<button type="button" class="cuaderno-cerrar" data-accion="cerrar" title="' + esc(t('Cerrar')) + '">×</button>');
        h.push('<h2 class="cuaderno-h">' + window.libroIcono('cuaderno') + esc(t('Mi cuaderno')) + '</h2>');
        h.push('<p class="cuaderno-intro">' + esc(t('Lo que haces en este códice se guarda en este navegador. Si se borran sus datos (al limpiar la caché o el historial), se perdería: guarda una copia en tu ordenador y lo recuperarás.')) + '</p>');
        if (recuperado) { h.push('<p class="cuaderno-ok">' + esc(t('Se ha recuperado lo que tenías de la copia del servidor del códice.')) + '</p>'); }

        // lo guardado
        h.push('<h3>' + esc(t('En este códice')) + '</h3>');
        var lineas = Object.keys(e.datos).map(function (m) {
            var f = descripciones[m], texto = '';
            try { texto = f ? f(e.datos[m]) : ''; } catch (err) { texto = ''; }
            return texto;
        }).filter(Boolean);
        // (una descripción puede ser {texto, boton, alPulsar}: un botón al lado, p. ej. «Ver mis notas»)
        var botonesLista = [];
        h.push(lineas.length ? '<ul class="cuaderno-lista">' + lineas.map(function (s) {
            if (typeof s === 'string') { return '<li>' + esc(s) + '</li>'; }
            botonesLista.push(s.alPulsar);
            return '<li>' + esc(s.texto) + ' <button type="button" data-accion="lista" data-n="' + (botonesLista.length - 1) + '">' + esc(s.boton) + '</button></li>';
        }).join('') + '</ul>'
                             : '<p class="cuaderno-nada">' + esc(t('Todavía no hay nada guardado.')) + '</p>');

        // las copias
        h.push('<h3>' + esc(t('Copias')) + '</h3><ul class="cuaderno-copias">');
        if (persistente === true) {
            h.push('<li>✓ ' + esc(t('El navegador no lo borrará por su cuenta (aunque le falte espacio).')) + '</li>');
        } else if (persistente === false) {
            h.push('<li>' + esc(t('El navegador podría borrarlo si le falta espacio.')) +
                   ' <button type="button" data-accion="persistir">' + esc(t('Pedirle que lo conserve')) + '</button></li>');
        }
        if (conFichero) {
            if (fichero.asa && fichero.permiso === 'granted') {
                h.push('<li>✓ ' + esc(t('Se guarda solo en tu fichero «{nombre}»', {nombre: fichero.asa.name})) +
                       (fichero.hora ? ' (' + esc(t('a las {hora}', {hora: hora(fichero.hora)})) + ')' : '') +
                       (fichero.error ? ' <span class="cuaderno-error">' + esc(fichero.error) + '</span>' : '') + '</li>');
            } else if (fichero.asa) {
                h.push('<li class="cuaderno-falta">' + esc(t('Tu fichero «{nombre}» está esperando permiso para guardar.', {nombre: fichero.asa.name})) +
                       ' <button type="button" data-accion="reconectar">' + esc(t('Reconectar')) + '</button></li>');
            } else {
                h.push('<li' + (tieneDatos() ? ' class="cuaderno-falta"' : '') + '>' + esc(t('Guárdalo en un fichero de tu ordenador: se pondrá al día solo.')) +
                       ' <button type="button" data-accion="fichero">' + esc(t('Elegir el fichero…')) + '</button></li>');
            }
        } else {
            var d = haceDias(ultimaCopia());
            h.push('<li' + (faltaCopia() ? ' class="cuaderno-falta"' : '') + '>' +
                   esc(d === null ? t('Todavía no has descargado ninguna copia.')
                                  : d === 0 ? t('Última copia: hoy.') : tn(d, 'Última copia: hace {n} día.', 'Última copia: hace {n} días.')) +
                   ' <button type="button" data-accion="descargar">' + esc(t('Descargar una copia')) + '</button></li>');
        }
        if (servidorCopia.hora) {
            h.push('<li>✓ ' + esc(t('Copia en tu ordenador, con el servidor del códice (a las {hora}).', {hora: hora(servidorCopia.hora)})) + '</li>');
        }
        h.push('</ul>');

        h.push('<div class="cuaderno-acciones">' +
               (conFichero ? '<button type="button" data-accion="descargar">' + esc(t('Descargar una copia')) + '</button>' : '') +
               '<button type="button" data-accion="recuperar">' + esc(t('Recuperar de una copia…')) + '</button>' +
               (tieneDatos() ? '<button type="button" class="cuaderno-borrar" data-accion="borrar">' + esc(t('Borrar lo de este códice')) + '</button>' : '') +
               '</div>');
        h.push('<p class="cuaderno-nota">' + esc(t('Nada de esto sale de tu ordenador. El fichero lleva lo de todos los códices que lees en esta web; recuperarlo en otro navegador u ordenador lo junta con lo que allí haya.')) + '</p>');
        h.push('<p class="cuaderno-mensaje" role="status"></p>');
        dialogo.innerHTML = h.join('');
        dialogo.botonesLista = botonesLista;
    }

    function mensaje(s, error) {
        var p = dialogo && dialogo.querySelector('.cuaderno-mensaje');
        if (p) { p.textContent = s; p.classList.toggle('cuaderno-error', !!error); }
    }

    function accion(que, b) {
        var fallo = function (e) { if (!(e && e.name === 'AbortError')) { mensaje(String(e && e.message || e), true); } };
        if (que === 'cerrar') { dialogo.close(); return; }
        if (que === 'lista') { var f = dialogo.botonesLista[+b.dataset.n]; dialogo.close(); if (f) { f(); } return; }
        if (que === 'persistir') { pedirPersistencia().then(pintarDialogo); return; }
        if (que === 'fichero') { elegirFichero().then(pintarBoton, fallo); return; }
        if (que === 'reconectar') { reconectar().then(pintarBoton, fallo); return; }
        if (que === 'descargar') { descargar(); pintarBoton(); return; }
        if (que === 'recuperar') {
            var abrirFichero = conFichero
                ? window.showOpenFilePicker({id: 'codices-cuaderno', types: [{description: t('Mi cuaderno de códices'), accept: {'application/json': ['.json']}}]})
                    .then(function (asas) { return asas[0].getFile(); })
                : new Promise(function (bien) {
                    var i = document.createElement('input');
                    i.type = 'file'; i.accept = '.json,application/json';
                    i.addEventListener('change', function () { if (i.files[0]) { bien(i.files[0]); } });
                    i.click();
                });
            abrirFichero.then(function (f) { return f.text(); }).then(function (s) {
                var c;
                try { c = JSON.parse(s); } catch (e) { throw new Error(t('Ese fichero no es un cuaderno de códices.')); }
                var n = importar(c);
                pintarDialogo();
                mensaje(n ? t('Recuperado. Lo de este códice ya está en la página.') : t('La copia no tenía nada nuevo de este códice.'));
                programarCopias();
            }).catch(fallo);
            return;
        }
        if (que === 'borrar') {
            if (!confirm(t('¿Borrar de este navegador todo lo que has hecho en este códice? Las copias que hayas guardado no se tocan.'))) { return; }
            var mods = Object.keys(cargar().datos);
            entrada = vacio(); entrada.migrado = true;
            escribir();
            mods.forEach(avisar);
            pintarDialogo();
        }
    }

    window.libroAlmacen = {
        leer: function (modulo, defecto) {
            var v = cargar().datos[modulo];
            return v === undefined ? defecto : copia(v);
        },
        guardar: function (modulo, valor) {
            var e = cargar();
            e.datos[modulo] = copia(valor);
            e.fechas[modulo] = ahora();
            escribir();
            if (persistente === false && !esFirefox) { pedirPersistencia(); }
            programarCopias();
            pintarBoton();
        },
        fusion: function (modulo, f) { fusiones[modulo] = f; },
        describir: function (modulo, f) { descripciones[modulo] = f; },
        alCambiar: function (f) { oyentes.push(f); },
        listo: listo,
        exportar: function () { return cuadernoEntero(); },
        importar: importar,
        abrir: abrir,
        copiar: hacerCopias,
        barra: barra,                 // (el sitio de los botones del lector en la barra de arriba)
        ajustarBarra: function () { ajustarBarra(); },     // (tras moverla: que el título le deje sitio)
        esFicheroLocal: false
    };

    // El botón, cuando markdeep ha dibujado la página (el mismo despachador que los demás scripts de md/)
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
    })(function () { ponerBoton(); });
})();

} catch (e) { console.error(e); }
/* piezas.js */
try {
/* =====================================================================
   piezas.js — las PIEZAS INTERACTIVAS (PLAN.md §10.9): figuras con las que el lector juega (una función con sus
   deslizadores, una sucesión…), que el autor pone desde el texto, sin escribir código, en un capítulo o en una
   diapositiva. Lo carga md/tema.js en todas las páginas; solo hace algo donde hay piezas, y cada pieza se descarga
   cuando una página la usa (md/piezas/<nombre>.js).

       :::pieza funcion f="sin(a*x)" x=-5..5 a=1..3
       :::pieza sucesion a="(1 + 1/n)^n" n=1..40 y=0..3 limite=e
       :::pieza tangente f="x^3 - 3x" x=-3..3 a=-2..2@1 h=0.01..2
       :::pieza parametrica x="cos(3t)" y="sin(2t)" t=0..2pi      (o :::pieza polar r="1 + cos(t)")
       :::pieza pendientes f="x - y" x=-3..3 y=-3..3 h=0.1..1      (y′ = f(x, y), su solución y Euler)
       :::pieza geometria A=(0,0) B=(4,0) C=(1,3) poligonos="ABC" medidas="angulo(ABC)"   (puntos que se arrastran)
       :::pieza tabla                       (justo antes de una tabla: se ordena y se busca en ella; o datos="x.csv")
       :::pieza grafo nodos="A B C" aristas="A-B B-C"     (un editor de grafos; A>B dirigida, A-B:3 con peso)
       :::pieza grafo nodos="S A B" aristas="S-A:2 A-B:1 S-B:4" algoritmo=dijkstra desde=S   (paso a paso)
       :::pieza ordenar datos="5 2 8 1 9 3" algoritmo=burbuja                                (paso a paso)
       :::pieza escena t=0..2pi animar=t P="punto(cos(t), sin(t), rastro)" r="segmento((0, 0), P)"   (una figura descrita)

   (en UNA línea; en un códice en inglés, también :::widget). markdeep-plus la cambia por
   <div class="pieza" data-pieza="funcion" data-p="…"> (los parámetros, en base64: markdeep no los toca) y este
   fichero la monta tras dibujar la página.

   LOS PARÁMETROS: nombre=valor, separados por espacios; un valor con espacios, entre comillas.
     - un RANGO, «mín..máx», es un deslizador que empieza en el medio (o «mín..máx@inicio»); en una pieza que dibuja,
       el de su variable (x, n) es el tramo que se dibuja y el de «y», el alto (si no, se calcula);
     - una FÓRMULA, entre comillas, se escribe como en matemáticas: + - * / ^, paréntesis, 2x o 3sin(x) (el producto
       se puede omitir), pi (o π), e, y sin cos tan asin acos atan sinh cosh tanh exp ln log log2 log10 sqrt abs floor
       ceil round sign min max; puede usar los deslizadores por su nombre;
     - un número, una constante.
   Lo que entiende cada pieza, en su fichero (md/piezas/).

   PIEZAS PROPIAS de un códice: un script suyo (md/libro/…, en [web] scripts de libro.toml) hace
       libroPiezas.registrar('nombre', function (div, p, L) { … })
   con `div` el sitio de la pieza, `p` sus parámetros ({nombre: {texto, numero, rango: {min, max, inicio, paso}}}) y
   `L` esta librería: L.formula(texto, variables) (una función de JavaScript, o un error que dice qué no entiende),
   L.controles(div, p, nombres, alCambiar) (los deslizadores), L.grafica(div, opciones) (unos ejes con su lienzo),
   L.aviso(div, texto), L.leyenda(div, [[color, html], …]), L.bonita(fórmula) (en HTML, para leerla), L.pasos(div,
   mostrar) (un reproductor de pasos, para contar un algoritmo) y L.t (los textos en el idioma del códice).
   Para una pieza SENCILLA (unos parámetros y un dibujo), mejor libroPiezas.crear(nombre, {parametros, formulas,
   dibujar, leyenda}): pone los ejes, los deslizadores, el alto y la leyenda (md/piezas/GUIA.md y md/piezas/plantilla.js).
   Estilos: md/piezas.css.
   ===================================================================== */
(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var BASE = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
    // Las piezas del sistema (cada una, su fichero en md/piezas/, que se descarga al usarla)
    var CATALOGO = {funcion: 'funcion.js', sucesion: 'sucesion.js', tangente: 'tangente.js', parametrica: 'parametrica.js', pendientes: 'pendientes.js', geometria: 'geometria.js', tabla: 'tabla.js', grafo: 'grafo.js', ordenar: 'ordenar.js', escena: 'escena.js'};
    var ALIAS = {'function': 'funcion', sequence: 'sucesion', tangent: 'tangente', parametric: 'parametrica', polar: 'parametrica', slopefield: 'pendientes', slopes: 'pendientes', geometry: 'geometria', table: 'tabla', graph: 'grafo', sort: 'ordenar', sorting: 'ordenar', scene: 'escena'};
    // Las PROPIAS del códice, {nombre: fichero}: también se descargan al usarlas (LIBRO.piezas lo escribe
    // herramientas/configuracion/aplicar.jl, mirando qué registra cada script de [web] scripts que está en md/libro/piezas/)
    var PROPIAS = (window.LIBRO && LIBRO.piezas && LIBRO.piezas.propias) || {};
    var registradas = {}, esperando = {};

    // ── Los parámetros ──────────────────────────────────────────────────────────────────────────────────────────────
    function parametros(texto) {
        var p = {}, re = /([A-Za-z_À-ɏ][\wÀ-ɏ]*)\s*=\s*("(?:[^"\\]|\\.)*"|«[^»]*»|\S+)/g, m;
        while ((m = re.exec(texto))) {
            var v = m[2], entre = /^["«]/.test(v);
            if (entre) { v = v.slice(1, -1).replace(/\\"/g, '"'); }
            var x = {texto: v, comillas: entre};
            var r = !entre && /^([^.\s]+(?:\.\d+)?)\.\.([^@\s]+?)(?:@(\S+))?$/.exec(v);      // (-2pi..2pi@pi/2)
            if (r) {
                var min = numero(r[1]), max = numero(r[2]);
                if (isFinite(min) && isFinite(max) && max > min) {
                    var paso = Math.pow(10, Math.floor(Math.log10(max - min)) - 2);
                    // (n, k, m, i, j y N, con extremos enteros: un deslizador de enteros)
                    if (/^[nkmijN]$/.test(m[1]) && Number.isInteger(min) && Number.isInteger(max)) { paso = 1; }
                    var inicio = r[3] !== undefined ? numero(r[3]) : Math.round((min + max) / 2 / paso) * paso;
                    x.rango = {min: min, max: max, paso: paso, inicio: Math.min(max, Math.max(min, inicio))};
                }
            } else if (!entre && isFinite(numero(v))) {
                x.numero = numero(v);
            }
            p[m[1]] = x;
        }
        return p;
    }
    // (un número, o una cuenta sin variables: 2pi, -pi/2, e)
    function numero(s) {
        if (/^\s*$/.test(s)) { return NaN; }
        if (isFinite(Number(s))) { return Number(s); }
        try { return formula(s, [])({}); } catch (e) { return NaN; }
    }

    // ── Las fórmulas: un lector propio (no se evalúa texto libre: solo números, variables y las funciones de la lista) ─
    var FUNCIONES = {sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', asin: 'Math.asin', acos: 'Math.acos', atan: 'Math.atan',
                     sinh: 'Math.sinh', cosh: 'Math.cosh', tanh: 'Math.tanh', exp: 'Math.exp', ln: 'Math.log', log: 'Math.log',
                     log2: 'Math.log2', log10: 'Math.log10', sqrt: 'Math.sqrt', abs: 'Math.abs', floor: 'Math.floor',
                     ceil: 'Math.ceil', round: 'Math.round', sign: 'Math.sign', min: 'Math.min', max: 'Math.max',
                     sen: 'Math.sin', raiz: 'Math.sqrt'};
    var CONSTANTES = {pi: 'Math.PI', 'π': 'Math.PI', e: 'Math.E'};
    function formula(texto, variables) {
        var fichas = [], re = /\s*(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+|[A-Za-z_π][\w]*|\*\*|[-+*/^(),·×])/y, i = 0, s = String(texto);
        while (i < s.length) {
            if (/^\s*$/.test(s.slice(i))) { break; }
            re.lastIndex = i;
            var m = re.exec(s);
            if (!m) { throw new Error(t('No entiendo «{trozo}» en la fórmula {formula}', {trozo: s.slice(i).trim().slice(0, 8), formula: s})); }
            fichas.push(m[1] === '**' ? '^' : m[1] === '·' || m[1] === '×' ? '*' : m[1]);
            i = re.lastIndex;
        }
        var k = 0;
        function ver() { return fichas[k]; }
        function tomar(f) {
            if (fichas[k] !== f) { throw new Error(t('En la fórmula {formula} falta «{falta}»', {formula: s, falta: f})); }
            k++;
        }
        function esValor(f) { return f !== undefined && (/^[\d.]/.test(f) || /^[A-Za-z_π]/.test(f) || f === '('); }
        function suma() {
            var a = producto();
            while (ver() === '+' || ver() === '-') { var op = fichas[k++]; a = '(' + a + op + producto() + ')'; }
            return a;
        }
        function producto() {
            var a = signo();
            for (;;) {
                if (ver() === '*' || ver() === '/') { var op = fichas[k++]; a = '(' + a + op + signo() + ')'; }
                else if (esValor(ver())) { a = '(' + a + '*' + potencia() + ')'; }      // (2x, 3sin(x), (x+1)(x-1))
                else { return a; }
            }
        }
        function signo() {
            if (ver() === '-') { k++; return '(-' + signo() + ')'; }
            if (ver() === '+') { k++; return signo(); }
            return potencia();
        }
        function potencia() {
            var b = basico();
            if (ver() === '^') { k++; return 'Math.pow(' + b + ',' + signo() + ')'; }
            return b;
        }
        function basico() {
            var f = fichas[k++];
            if (f === undefined) { throw new Error(t('La fórmula {formula} está incompleta', {formula: s})); }
            if (/^[\d.]/.test(f)) { return '(' + Number(f) + ')'; }
            if (f === '(') { var d = suma(); tomar(')'); return '(' + d + ')'; }
            if (/^[A-Za-z_π]/.test(f)) {
                if (variables.indexOf(f) >= 0) { return 'v.' + f; }
                if (FUNCIONES[f] && ver() === '(') {
                    k++;
                    var args = [suma()];
                    while (ver() === ',') { k++; args.push(suma()); }
                    tomar(')');
                    return FUNCIONES[f] + '(' + args.join(',') + ')';
                }
                if (CONSTANTES[f]) { return CONSTANTES[f]; }
                // (xy, ax: dos letras juntas que son variables, como en matemáticas)
                if (f.split('').every(function (c) { return variables.indexOf(c) >= 0; })) {
                    return '(' + f.split('').map(function (c) { return 'v.' + c; }).join('*') + ')';
                }
                throw new Error(t('En la fórmula {formula}, «{nombre}» no es una variable ni una función conocida', {formula: s, nombre: f}));
            }
            throw new Error(t('No entiendo «{trozo}» en la fórmula {formula}', {trozo: f, formula: s}));
        }
        var codigo = suma();
        if (k < fichas.length) { throw new Error(t('No entiendo «{trozo}» en la fórmula {formula}', {trozo: fichas[k], formula: s})); }
        var fn = new Function('v', '"use strict"; return ' + codigo + ';');     // eslint-disable-line no-new-func
        return function (v) { try { return fn(v); } catch (e) { return NaN; } };
    }

    // ── Los deslizadores ────────────────────────────────────────────────────────────────────────────────────────────
    function formato(v, paso) {
        var d = Math.max(0, Math.min(6, -Math.floor(Math.log10(paso || 1))));
        var s = Number(v).toFixed(d);
        if (/^-0(\.0*)?$/.test(s)) { s = s.slice(1); }      // (nunca «-0,000»)
        return I18N && I18N.codigo !== 'en' ? s.replace('.', ',') : s;      // (la coma decimal, salvo en inglés)
    }
    // Las letras griegas escritas con su nombre (theta → θ), para leerlas: en la etiqueta de un deslizador y en bonita()
    var GRIEGAS = {alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
                   iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ', sigma: 'σ', tau: 'τ',
                   upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ',
                   Lambda: 'Λ', Xi: 'Ξ', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'};
    function griega(nombre) { return Object.prototype.hasOwnProperty.call(GRIEGAS, nombre) ? GRIEGAS[nombre] : nombre; }
    // Un deslizador por cada nombre (con su rango); devuelve los valores (que cambia al moverlos) y llama a alCambiar
    function controles(div, p, nombres, alCambiar) {
        var valores = {}, caja = document.createElement('div');
        caja.className = 'pieza-controles';
        nombres.forEach(function (n) {
            var r = p[n].rango;
            valores[n] = r.inicio;
            var l = document.createElement('label'), nom = document.createElement('span'), e = document.createElement('input'),
                o = document.createElement('output');
            l.className = 'pieza-control';
            nom.className = 'pieza-nombre';
            nom.textContent = griega(n.replace(/\d+$/, ''));          // (theta → θ)
            if (/\d+$/.test(n)) {                  // (x0, a1, theta0: con su número como subíndice)
                var sub = document.createElement('sub'); sub.textContent = /\d+$/.exec(n)[0]; nom.append(sub);
            }
            e.type = 'range'; e.min = r.min; e.max = r.max; e.step = r.paso; e.value = r.inicio;
            o.textContent = formato(r.inicio, r.paso);
            e.addEventListener('input', function () {
                valores[n] = Number(e.value);
                o.textContent = formato(valores[n], r.paso);
                alCambiar(valores);
            });
            l.append(nom, e, o);
            caja.append(l);
        });
        if (nombres.length) { div.append(caja); }
        return valores;
    }

    // ── Unos ejes con su lienzo ─────────────────────────────────────────────────────────────────────────────────────
    function bonitos(min, max, cuantos) {         // las marcas de un eje: números redondos
        var paso = Math.pow(10, Math.floor(Math.log10((max - min) / cuantos)));
        var r = (max - min) / cuantos / paso;
        paso *= r > 5 ? 10 : r > 2 ? 5 : r > 1 ? 2 : 1;
        var marcas = [];
        for (var v = Math.ceil(min / paso) * paso; v <= max + paso * 1e-9; v += paso) { marcas.push(Math.abs(v) < paso * 1e-9 ? 0 : v); }
        return {marcas: marcas, paso: paso};
    }
    var COLORES = ['var(--acento, #1d3a5f)', '#c0392b', '#2e7d32', '#8e44ad', '#d35400'];
    function color(i, el) {
        var c = COLORES[i % COLORES.length];
        if (c.indexOf('var(') === 0) { c = getComputedStyle(el).getPropertyValue('--acento').trim() || '#1d3a5f'; }
        return c;
    }
    // L.grafica(div, {proporcion}) → {lienzo, dibujar(limites {xmin, xmax, ymin, ymax}, pintar(g, a)), leyenda(lineas),
    //   lectura(f)}: pintar recibe el contexto 2D y `a` = {x(v), y(v)} (de los datos a la pantalla), {ancho, alto}
    function grafica(div, opciones) {
        opciones = opciones || {};
        var caja = document.createElement('div'), lienzo = document.createElement('canvas'), lee = document.createElement('div');
        caja.className = 'pieza-grafica';
        lee.className = 'pieza-lectura';
        caja.append(lienzo, lee);
        div.append(caja);
        var ultimo = null, leer = null, raton = null;
        var sinEjes = opciones.ejes === false;              // (sin ejes: ni rejilla, ni números, ni marco)
        var M = sinEjes ? {izq: 4, der: 4, arr: 4, aba: 4} : {izq: 44, der: 12, arr: 10, aba: 26};
        function medida() {
            var ancho = Math.max(200, Math.round(caja.clientWidth || 480));
            return {ancho: ancho, alto: Math.round(ancho * (opciones.proporcion || 0.56))};
        }
        function dibujar(lim, pintar) {
            ultimo = {lim: lim, pintar: pintar};
            var m = medida(), dpr = Math.max(2, window.devicePixelRatio || 1);
            if (lienzo.width !== m.ancho * dpr || lienzo.height !== m.alto * dpr) {
                lienzo.width = m.ancho * dpr; lienzo.height = m.alto * dpr;
                lienzo.style.aspectRatio = m.ancho + ' / ' + m.alto;     // (sin medidas fijas: al imprimir, encoge)
            }
            var g = lienzo.getContext('2d');
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, m.ancho, m.alto);
            var W = m.ancho - M.izq - M.der, H = m.alto - M.arr - M.aba;
            var a = {
                x: function (v) { return M.izq + (v - lim.xmin) / (lim.xmax - lim.xmin) * W; },
                y: function (v) { return M.arr + (lim.ymax - v) / (lim.ymax - lim.ymin) * H; },
                dx: function (px) { return lim.xmin + (px - M.izq) / W * (lim.xmax - lim.xmin); },
                ancho: m.ancho, alto: m.alto, lim: lim, M: M
            };
            // la rejilla y los ejes, con sus números
            if (sinEjes) {
                g.save(); g.beginPath(); g.rect(M.izq, M.arr, W, H); g.clip();
                pintar(g, a);
                if (raton !== null && leer) { leer(g, a, raton); }
                g.restore();
                return;
            }
            var bx = bonitos(lim.xmin, lim.xmax, Math.max(3, Math.round(W / 70))), by = bonitos(lim.ymin, lim.ymax, Math.max(3, Math.round(H / 45)));
            g.font = '11px system-ui, sans-serif';
            g.lineWidth = 1;
            g.strokeStyle = '#eceef2';
            g.fillStyle = '#888';
            bx.marcas.forEach(function (v) {
                var px = Math.round(a.x(v)) + 0.5;
                g.beginPath(); g.moveTo(px, M.arr); g.lineTo(px, M.arr + H); g.stroke();
                g.textAlign = 'center'; g.fillText(formato(v, bx.paso), px, M.arr + H + 15);
            });
            by.marcas.forEach(function (v) {
                var py = Math.round(a.y(v)) + 0.5;
                g.beginPath(); g.moveTo(M.izq, py); g.lineTo(M.izq + W, py); g.stroke();
                g.textAlign = 'right'; g.fillText(formato(v, by.paso), M.izq - 5, py + 4);
            });
            g.strokeStyle = '#9aa0a8';
            if (lim.ymin <= 0 && lim.ymax >= 0) { var y0 = Math.round(a.y(0)) + 0.5; g.beginPath(); g.moveTo(M.izq, y0); g.lineTo(M.izq + W, y0); g.stroke(); }
            if (lim.xmin <= 0 && lim.xmax >= 0) { var x0 = Math.round(a.x(0)) + 0.5; g.beginPath(); g.moveTo(x0, M.arr); g.lineTo(x0, M.arr + H); g.stroke(); }
            g.save();
            g.beginPath(); g.rect(M.izq, M.arr, W, H); g.clip();
            pintar(g, a);
            if (raton !== null && leer) { leer(g, a, raton); }
            g.restore();
            g.strokeStyle = '#c9ccd2';
            g.strokeRect(M.izq + 0.5, M.arr + 0.5, W, H);
        }
        function redibujar() { if (ultimo) { dibujar(ultimo.lim, ultimo.pintar); } }
        // (la posición del ratón, en píxeles del lienzo: la página puede estar escalada —una diapositiva—)
        function posicion(e) {
            var r = lienzo.getBoundingClientRect();
            return (e.clientX - r.left) * (lienzo.clientWidth / (r.width || 1));
        }
        lienzo.addEventListener('mousemove', function (e) { raton = posicion(e); redibujar(); });
        lienzo.addEventListener('mouseleave', function () { raton = null; lee.textContent = ''; redibujar(); });
        lienzo.addEventListener('touchmove', function (e) { if (e.touches[0]) { raton = posicion(e.touches[0]); redibujar(); } }, {passive: true});
        if (window.ResizeObserver) {
            var ancho = 0;
            new ResizeObserver(function () {
                if (caja.clientWidth && caja.clientWidth !== ancho) { ancho = caja.clientWidth; redibujar(); }
            }).observe(caja);
        }
        return {
            lienzo: lienzo, dibujar: dibujar, redibujar: redibujar,
            // proporcion(): alto / ancho del área de dibujo (sin los márgenes de los ejes), para la escala igual
            proporcion: function () { var m = medida(); return (m.alto - M.arr - M.aba) / (m.ancho - M.izq - M.der); },
            // lectura(f): f(g, a, px) pinta lo que está bajo el ratón y devuelve el texto de la lectura
            lectura: function (f) { leer = function (g, a, px) { lee.textContent = f(g, a, px) || ''; }; },
            color: function (i) { return color(i, div); }
        };
    }

    function aviso(div, texto) {
        var a = document.createElement('div');
        a.className = 'pieza-aviso';
        a.textContent = texto;
        div.append(a);
    }
    // Una fórmula para leerla (en HTML): x^2 → x², a*x → a·x, pi → π, sqrt → √
    function bonita(texto) {
        var h = String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        h = h.replace(/\*\*/g, '^').replace(/\s*\*\s*/g, '·').replace(/\bpi\b/g, 'π').replace(/\bsqrt\b/g, '√');
        // (theta → θ; y un nombre que acaba en cifras, con subíndice: y0 → y₀, omega1 → ω₁)
        h = h.replace(/(^|[^A-Za-z0-9])([A-Za-z]+)(\d*)(?![A-Za-z0-9(])/g, function (m, a, n, d) {
            return a + griega(n) + (d ? '<sub>' + d + '</sub>' : '');
        });
        for (var i = 0; i < 3; i++) {             // (los exponentes, de dentro afuera: 2^(n^2))
            h = h.replace(/\^\s*(\((?:[^()]|\([^()]*\))*\)|-?[\w.π\u0370-\u03ff]+)/g, function (m, e) {
                return '<sup>' + (e.charAt(0) === '(' ? e.slice(1, -1) : e) + '</sup>';
            });
        }
        return h;
    }
    // Una leyenda: [[color, html], …] (el texto, en HTML: para una fórmula, bonita(texto))
    function leyenda(div, lineas) {
        var l = document.createElement('div');
        l.className = 'pieza-leyenda';
        lineas.forEach(function (x) {
            var s = document.createElement('span'), m = document.createElement('span');
            m.className = 'pieza-muestra';
            m.style.background = x[0];
            var e = document.createElement('span');
            escribir(e, x[1]);
            s.append(m, e);
            l.append(s);
        });
        div.append(l);
        return l;
    }

    // Un REPRODUCTOR de pasos (para las piezas que cuentan un algoritmo paso a paso): ⏮ ◀ ▶ y «Animar», con «Paso k de
    // n». mostrar(k) dibuja el paso k (de 0 a n - 1). Devuelve {total(n) (otra cuenta de pasos; vuelve al primero),
    // ir(k), paso() (el de ahora), parar()}. Con el foco en sus botones, las flechas también avanzan y retroceden.
    function pasos(div, mostrar, opciones) {
        opciones = opciones || {};
        var pie = document.createElement('div');
        pie.className = 'pieza-controles pieza-pasos';
        var boton = function (icono, titulo, texto) {
            var b = document.createElement('button');
            b.type = 'button'; b.className = 'pieza-boton'; window.libroIcono.poner(b, icono, texto);
            if (titulo) { b.title = titulo; b.setAttribute('aria-label', titulo); }
            pie.append(b);
            return b;
        };
        var bInicio = boton('inicio', t('Al principio')), bAtras = boton('atras', t('Paso anterior')),
            bAdelante = boton('ejecutar', t('Paso siguiente')), bAnimar = boton('ejecutar', '', t('Animar'));
        var cuenta = document.createElement('span');
        cuenta.className = 'pieza-pasos-cuenta';
        pie.append(cuenta);
        div.append(pie);
        var k = 0, n = 1, reloj = null, ms = opciones.ms || 800;
        function ir(j) {
            k = Math.max(0, Math.min(n - 1, j));
            bInicio.disabled = bAtras.disabled = k === 0;
            bAdelante.disabled = k === n - 1;
            cuenta.textContent = t('Paso {k} de {n}', {k: k + 1, n: n});
            mostrar(k);
        }
        function parar() { if (reloj) { clearInterval(reloj); reloj = null; } window.libroIcono.poner(bAnimar, 'ejecutar', t('Animar')); }
        bInicio.addEventListener('click', function () { parar(); ir(0); });
        bAtras.addEventListener('click', function () { parar(); ir(k - 1); });
        bAdelante.addEventListener('click', function () { parar(); ir(k + 1); });
        bAnimar.addEventListener('click', function () {
            if (reloj) { parar(); return; }
            if (k >= n - 1) { ir(0); }
            window.libroIcono.poner(bAnimar, 'pausa', t('Parar'));
            reloj = setInterval(function () {
                if (!div.isConnected || k >= n - 1) { parar(); return; }
                ir(k + 1);
                if (k >= n - 1) { parar(); }
            }, ms);
        });
        pie.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight') { e.preventDefault(); parar(); ir(k + 1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); parar(); ir(k - 1); }
        });
        return {total: function (m) { parar(); n = Math.max(1, m); ir(0); }, ir: ir, paso: function () { return k; }, parar: parar};
    }

    // ── CREAR una pieza sencilla (md/piezas/GUIA.md, md/piezas/plantilla.js): quien la escribe (un autor, un modelo de
    // lenguaje) solo dice sus parámetros por omisión, sus fórmulas y cómo se dibuja; esto pone los ejes, los
    // deslizadores, el alto, la leyenda y los avisos.
    //   libroPiezas.crear('nombre', {
    //       parametros: 'f="x^2" n=1..20@4 a=0 x=-1..3',   // por omisión, con la sintaxis de la línea :::pieza (manda la línea)
    //       formulas: {f: ['x']},                          // cada fórmula y sus variables (además de los deslizadores)
    //       igualEscala: false,                            // (true: los dos ejes a la misma escala)
    //       alto: function (d) { return {min, max}; },     // (si no: el rango y= de la línea, o el que ocupan las fórmulas de x)
    //       dibujar: function (d) { … },                   // con los lápices de d (abajo)
    //       leyenda: function (d) { return [[0, 'texto'], …]; },  // (opcional; se rehace al mover un deslizador)
    //       tabla: function (d) { return {columnas: ['$i$', '$x_i$'], filas: [[1, 0.5], …], marcada: 0}; }
    //                                                      // (opcional: al lado de la gráfica; los números, con formato)
    //   });
    // d: d.v (los valores: deslizadores y constantes), d.f.f(x) (cada fórmula, con sus variables en orden), d.formula.f
    // (su texto), d.xmin d.xmax d.ymin d.ymax, d.color(i), d.formato(número), d.bonita(texto); los LÁPICES, en
    // coordenadas de la gráfica: d.curva(fn, desde, hasta, color), d.punto(x, y, color), d.segmento(x1, y1, x2, y2, color,
    // {discontinua, ancho}), d.flecha(x1, y1, x2, y2, color), d.poligono([[x, y], …], relleno, borde), d.texto(x, y,
    // texto, color); y d.g y d.ej para dibujar a mano (el contexto 2D y el paso a píxeles: ej.x(v), ej.y(v)).
    // En la leyenda y en la tabla, HTML sencillo y fórmulas TeX entre $…$ (MathJax las dibuja solo cuando cambian).
    // FÓRMULAS en los textos de una pieza (su leyenda, su tabla): `$…$` (y `$$…$$`) en TeX, que dibuja MathJax (el de la
    // página, con libroDibujarFormulas de autoevaluacion.js, que lo carga si hace falta y pone las peticiones en cola).
    // Un texto se reescribe solo si CAMBIA (lo que no cambia conserva su fórmula ya dibujada) y las fórmulas nuevas se
    // dibujan un momento después del último cambio: al arrastrar un deslizador, al soltarlo.
    function conTex(html) {
        return String(html).replace(/\$\$([^$]+)\$\$/g, '\\[$1\\]').replace(/\$([^$\n]+?)\$/g, '\\($1\\)');
    }
    var porDibujar = [], temporizador = null;
    // Un texto con fórmulas, en trozos: [texto, \(tex\), texto, …] (los pares, texto; los impares, fórmula)
    function trozosTex(html) { return html.split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/); }
    function escribir(el, html) {
        html = conTex(html);
        if (el.getAttribute('data-html') === html) { return; }
        // Si solo cambia el TEXTO de alrededor de las fórmulas (un número que se mueve al animar: «θ = 2,4»), se cambia
        // solo ese texto: las fórmulas, ya dibujadas, se quedan (rehacerlas en cada fotograma no las dejaría dibujarse)
        var antes = el.getAttribute('data-html'), nuevos = trozosTex(html);
        if (antes !== null && el.hasAttribute('data-trozos') && nuevos.length > 1 &&
            nuevos.every(function (s, i) { return i % 2 || !/[<>]/.test(s); })) {
            var viejos = trozosTex(antes), hijos = el.children;
            if (viejos.length === nuevos.length && hijos.length === nuevos.length &&
                nuevos.every(function (s, i) { return i % 2 === 0 || s === viejos[i]; })) {
                nuevos.forEach(function (s, i) { if (i % 2 === 0 && s !== viejos[i]) { hijos[i].innerHTML = s; } });
                el.setAttribute('data-html', html);
                return;
            }
        }
        if (el.hasAttribute('data-tex') && window.MathJax && MathJax.typesetClear) { try { MathJax.typesetClear([el]); } catch (e) { } }
        if (nuevos.length > 1 && nuevos.every(function (s, i) { return i % 2 || !/[<>]/.test(s); })) {
            // (en trozos, cada uno en su span, para poder cambiar luego solo el texto)
            el.innerHTML = nuevos.map(function (s) { return '<span>' + s + '</span>'; }).join('');
            el.setAttribute('data-trozos', '');
        } else {
            el.innerHTML = html;
            el.removeAttribute('data-trozos');
        }
        el.setAttribute('data-html', html);
        if (/\\\(|\\\[/.test(html)) {
            el.setAttribute('data-tex', '');
            if (porDibujar.indexOf(el) < 0) { porDibujar.push(el); }        // (una vez: dos, y MathJax la duplicaba)
            clearTimeout(temporizador);
            temporizador = setTimeout(function () {
                var lista = porDibujar.filter(function (e) { return e.isConnected; });
                porDibujar = [];
                if (lista.length && window.libroDibujarFormulas) { window.libroDibujarFormulas(lista); }
            }, 250);
        } else {
            el.removeAttribute('data-tex');
        }
    }

    // Una TABLA de datos junto a la gráfica: {columnas: [...], filas: [[...], ...], marcada: i}; los números, con
    // formato; los textos, HTML con fórmulas. Devuelve la función que la rehace con unos datos nuevos.
    function tablaDatos(caja, formatear) {
        var tabla = document.createElement('table'), cabeza = document.createElement('thead'), cuerpo = document.createElement('tbody');
        tabla.className = 'pieza-datos';
        tabla.append(cabeza, cuerpo);
        caja.append(tabla);
        var celda = function (x) { return typeof x === 'number' ? formatear(x) : (x === null || x === undefined ? '' : String(x)); };
        var filas = function (padre, n, cols, etiqueta) {
            while (padre.children.length > n) { padre.lastElementChild.remove(); }
            while (padre.children.length < n) { padre.append(document.createElement('tr')); }
            Array.prototype.forEach.call(padre.children, function (tr) {
                while (tr.children.length > cols) { tr.lastElementChild.remove(); }
                while (tr.children.length < cols) { tr.append(document.createElement(etiqueta)); }
            });
        };
        return function (datos) {
            datos = datos || {};
            var columnas = datos.columnas || [], lista = datos.filas || [];
            var n = Math.max(columnas.length, lista.reduce(function (m, f) { return Math.max(m, f.length); }, 0));
            filas(cabeza, columnas.length ? 1 : 0, n, 'th');
            if (columnas.length) { columnas.forEach(function (c, j) { escribir(cabeza.firstElementChild.children[j], celda(c)); }); }
            filas(cuerpo, lista.length, n, 'td');
            lista.forEach(function (f, i) {
                var tr = cuerpo.children[i];
                tr.classList.toggle('pieza-marcada', i === datos.marcada);
                for (var j = 0; j < n; j++) { escribir(tr.children[j], celda(f[j])); }
            });
            // (la fila marcada, a la vista dentro de su caja, sin mover la página)
            var m = cuerpo.children[datos.marcada];
            if (m && caja.scrollHeight > caja.clientHeight) {
                var r0 = caja.getBoundingClientRect(), rm = m.getBoundingClientRect();
                var arriba = rm.top - r0.top + caja.scrollTop - cabeza.offsetHeight, abajo = rm.bottom - r0.top + caja.scrollTop;
                if (arriba < caja.scrollTop) { caja.scrollTop = arriba; }
                else if (abajo > caja.scrollTop + caja.clientHeight) { caja.scrollTop = abajo - caja.clientHeight; }
            }
        };
    }

    // ANIMAR un deslizador (animar=t; en inglés, animate): un botón ▶ junto a él lo mueve solo, de su mínimo a su máximo
    // en `duracion` segundos (5 si no se dice) y vuelta a empezar (bucle=no: se para al final). Empieza PARADA (así se
    // imprime y se comprueba); se para al tocar el deslizador o al salir la pieza de la vista.
    function animacion(div, p, deslizadores) {
        var pa = p.animar || p.animate;
        if (!pa) { return; }
        var nombre = pa.texto, k = deslizadores.indexOf(nombre);
        if (k < 0) { throw new Error(t('Para animar «{nombre}», tiene que ser un deslizador (un rango, {nombre}=mín..máx)', {nombre: nombre})); }
        var etiqueta = div.querySelectorAll('.pieza-controles .pieza-control')[k], e = etiqueta.querySelector('input');
        var pd = p.duracion || p.duration, pb = p.bucle || p.loop;
        var duracion = pd && pd.numero > 0 ? pd.numero : 5, bucle = !(pb && /^(no|false|0)$/i.test(pb.texto));
        var r = p[nombre].rango, boton = document.createElement('button'), andando = false, pos = 0, antes = 0;
        boton.type = 'button'; boton.className = 'pieza-boton pieza-animar';
        var rotulo = function () { boton.classList.toggle('andando', andando); window.libroIcono.poner(boton, andando ? 'pausa' : 'ejecutar'); boton.title = andando ? t('Parar') : t('Animar'); };
        rotulo();
        etiqueta.insertBefore(boton, etiqueta.firstChild);
        function paso(ahora) {
            if (!andando) { return; }
            pos += (r.max - r.min) * Math.min(0.1, (ahora - antes) / 1000) / duracion;
            antes = ahora;
            if (pos > r.max) {
                if (bucle) { pos = r.min; } else { pos = r.max; andando = false; rotulo(); }
            }
            e.value = pos;
            e.dispatchEvent(new Event('input'));
            requestAnimationFrame(paso);
        }
        function parar() { andando = false; rotulo(); }
        boton.addEventListener('click', function () {
            andando = !andando; rotulo();
            if (andando) {
                pos = Number(e.value);
                if (pos >= r.max - r.paso / 2) { pos = r.min; }
                antes = performance.now();
                requestAnimationFrame(paso);
            }
        });
        e.addEventListener('pointerdown', parar);
        e.addEventListener('keydown', parar);
        if (window.IntersectionObserver) {
            new IntersectionObserver(function (es) { if (!es[0].isIntersecting) { parar(); } }).observe(div);
        }
    }

    function crear(nombre, def) {
        registrar(nombre, function (div, pLinea) {
            var p = parametros(def.parametros || '');
            Object.keys(pLinea).forEach(function (k) { p[k] = pLinea[k]; });       // (manda la línea)
            var vars = def.formulas || {};
            Object.keys(vars).forEach(function (k) {
                if (!p[k] || !p[k].comillas) {
                    throw new Error(t('La pieza «{pieza}» necesita la fórmula {nombre}="…"', {pieza: nombre, nombre: k}));
                }
            });
            var tramoX = p.x && p.x.rango ? p.x.rango : {min: -5, max: 5}, yFijo = p.y && p.y.rango ? p.y.rango : null;
            var deslizadores = Object.keys(p).filter(function (k) { return p[k].rango && k !== 'x' && k !== 'y'; });
            var constantes = Object.keys(p).filter(function (k) { return p[k].numero !== undefined; });
            var v = {};
            constantes.forEach(function (k) { v[k] = p[k].numero; });
            var f = {}, textos = {};
            Object.keys(vars).forEach(function (k) {
                var propias = vars[k], fn = formula(p[k].texto, propias.concat(deslizadores, constantes));
                textos[k] = p[k].texto;
                f[k] = function () {
                    var a = Object.assign({}, v);
                    for (var i = 0; i < propias.length; i++) { a[propias[i]] = arguments[i]; }
                    return fn(a);
                };
            });
            var lado = div, cajaTabla = null, rehacerTabla = null;
            if (def.tabla) {                                    // (la gráfica y su tabla, una junto a otra)
                div.classList.add('pieza-con-tabla');
                lado = document.createElement('div');
                lado.className = 'pieza-lado';
                div.append(lado);
            }
            var dato_ = function (a, b) { return p[a] || p[b]; };
            var pe = dato_('ejes', 'axes'), pesc = dato_('escala', 'scale');
            var ejes = pe ? !/^(no|false|0|sin|none)$/i.test(pe.texto) : def.ejes !== false;
            var igual = pesc ? /^(igual|equal|1)$/i.test(pesc.texto) : !!def.igualEscala;
            var grafica_ = grafica(lado, {proporcion: def.proporcion, ejes: ejes});
            if (def.tabla) {
                cajaTabla = document.createElement('div');
                cajaTabla.className = 'pieza-tabla-lado';
                lado.append(cajaTabla);
            }
            var cajaLeyenda = def.leyenda ? leyenda(div, []) : null;
            // (la tabla, al lado de la gráfica, tan alta como ella —debajo, la altura de piezas.css— y con la fila marcada a
            //  la vista; otra vez cuando la pieza cambia de tamaño: al montarse, la página aún no se ve y no hay medidas)
            var datosTabla = null;
            function ajustarTabla() {
                if (!datosTabla) { return; }
                rehacerTabla(datosTabla);
                var g_ = lado.firstElementChild;
                cajaTabla.style.maxHeight = g_.offsetHeight && cajaTabla.offsetTop < g_.offsetTop + 10 ? Math.max(160, g_.offsetHeight) + 'px' : '';
                rehacerTabla(datosTabla);
            }
            if (cajaTabla && window.ResizeObserver) { new ResizeObserver(function () { ajustarTabla(); }).observe(lado); }
            var valores = controles(div, p, deslizadores, dibujar), lim = null;
            animacion(div, p, deslizadores);
            function color_(i) { return typeof i === 'number' ? grafica_.color(i) : (i || grafica_.color(0)); }
            function alto(d) {
                if (yFijo) { return {min: yFijo.min, max: yFijo.max}; }
                if (def.alto) { return def.alto(d); }
                var ys = [];
                Object.keys(vars).forEach(function (k) {
                    if (vars[k].length !== 1) { return; }
                    for (var i = 0; i <= 200; i++) { var y = f[k](tramoX.min + (tramoX.max - tramoX.min) * i / 200); if (isFinite(y)) { ys.push(y); } }
                });
                if (!ys.length) { return {min: -1, max: 1}; }
                ys.sort(function (a, b) { return a - b; });
                var lo = Math.min(0, ys[Math.floor(ys.length * 0.02)]), hi = Math.max(0, ys[Math.ceil(ys.length * 0.98) - 1]);
                if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
                return {min: lo - (hi - lo) * 0.08, max: hi + (hi - lo) * 0.08};
            }
            function dibujar() {
                Object.keys(valores).forEach(function (k) { v[k] = valores[k]; });
                var d = {v: v, p: p, f: f, formula: textos, xmin: tramoX.min, xmax: tramoX.max, color: color_, formato: function (x) {
                    return formato(x, Math.abs(x) >= 100 || Number.isInteger(x) ? 1 : 0.001).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, ''); },
                         bonita: bonita};
                var a = alto(d), nuevo = {xmin: tramoX.min, xmax: tramoX.max, ymin: a.min, ymax: a.max};
                // (el alto automático solo crece, para que la gráfica no baile al mover un deslizador)
                if (lim && !yFijo && !def.alto) { nuevo.ymin = Math.min(nuevo.ymin, lim.ymin); nuevo.ymax = Math.max(nuevo.ymax, lim.ymax); }
                lim = nuevo;
                if (igual) {
                    var prop = grafica_.proporcion();          // (la del área de dibujo, sin los márgenes de los ejes)
                    var ancho = lim.xmax - lim.xmin, altoV = lim.ymax - lim.ymin, centro = (lim.ymin + lim.ymax) / 2;
                    if (altoV < ancho * prop) { lim.ymin = centro - ancho * prop / 2; lim.ymax = centro + ancho * prop / 2; }
                    else { var cx = (lim.xmin + lim.xmax) / 2; lim.xmin = cx - altoV / prop / 2; lim.xmax = cx + altoV / prop / 2; }
                }
                d.ymin = lim.ymin; d.ymax = lim.ymax; d.xmin = lim.xmin; d.xmax = lim.xmax;
                grafica_.dibujar(lim, function (g, ej) {
                    d.g = g; d.ej = ej;
                    var trazo = function (c, op) { g.strokeStyle = color_(c); g.lineWidth = (op && op.ancho) || 2; g.setLineDash(op && op.discontinua ? [6, 4] : []); };
                    d.curva = function (fn, desde, hasta, c, op) {
                        desde = desde === undefined ? lim.xmin : desde; hasta = hasta === undefined ? lim.xmax : hasta;
                        trazo(c, op); g.beginPath();
                        var n = Math.max(2, Math.round(Math.abs(ej.x(hasta) - ej.x(desde)))), antes = null;
                        for (var i = 0; i <= n; i++) {
                            var x = desde + (hasta - desde) * i / n, y = fn(x), py = ej.y(y);
                            if (!isFinite(y) || Math.abs(py) > 1e5 || (antes !== null && Math.abs(py - antes) > ej.alto * 1.5)) { antes = null; continue; }
                            if (antes === null) { g.moveTo(ej.x(x), py); } else { g.lineTo(ej.x(x), py); }
                            antes = py;
                        }
                        g.stroke(); g.setLineDash([]);
                    };
                    d.segmento = function (x1, y1, x2, y2, c, op) {
                        trazo(c, op); g.beginPath(); g.moveTo(ej.x(x1), ej.y(y1)); g.lineTo(ej.x(x2), ej.y(y2)); g.stroke(); g.setLineDash([]);
                    };
                    d.flecha = function (x1, y1, x2, y2, c, op) {
                        d.segmento(x1, y1, x2, y2, c, op);
                        var px = ej.x(x2), py = ej.y(y2), ang = Math.atan2(py - ej.y(y1), px - ej.x(x1));
                        g.fillStyle = color_(c); g.beginPath(); g.moveTo(px, py);
                        g.lineTo(px - 11 * Math.cos(ang - 0.4), py - 11 * Math.sin(ang - 0.4));
                        g.lineTo(px - 11 * Math.cos(ang + 0.4), py - 11 * Math.sin(ang + 0.4));
                        g.closePath(); g.fill();
                    };
                    d.punto = function (x, y, c, radio) {
                        g.fillStyle = color_(c); g.beginPath(); g.arc(ej.x(x), ej.y(y), radio || 4.5, 0, 2 * Math.PI); g.fill();
                    };
                    d.poligono = function (puntos, relleno, borde) {
                        if (!puntos.length) { return; }
                        g.beginPath();
                        puntos.forEach(function (q, i) { if (i) { g.lineTo(ej.x(q[0]), ej.y(q[1])); } else { g.moveTo(ej.x(q[0]), ej.y(q[1])); } });
                        g.closePath();
                        if (relleno !== null && relleno !== false) { g.globalAlpha = 0.22; g.fillStyle = color_(relleno); g.fill(); g.globalAlpha = 1; }
                        if (borde !== undefined && borde !== null && borde !== false) { trazo(borde, {ancho: 1.5}); g.stroke(); }
                    };
                    d.texto = function (x, y, s, c) {
                        g.fillStyle = color_(c === undefined ? '#333' : c); g.font = '13px system-ui, sans-serif';
                        g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(String(s), ej.x(x) + 5, ej.y(y) - 4);
                    };
                    def.dibujar(d);
                });
                if (cajaLeyenda) {                      // (cada línea se reescribe solo si cambia: sus fórmulas siguen dibujadas)
                    var lineas = def.leyenda(d) || [];
                    while (cajaLeyenda.children.length > lineas.length) { cajaLeyenda.lastElementChild.remove(); }
                    lineas.forEach(function (x, i) {
                        var s = cajaLeyenda.children[i];
                        if (!s) {
                            s = document.createElement('span');
                            var m = document.createElement('span');
                            m.className = 'pieza-muestra';
                            s.append(m, document.createElement('span'));
                            cajaLeyenda.append(s);
                        }
                        s.firstElementChild.style.background = color_(x[0]);
                        escribir(s.lastElementChild, x[1]);
                    });
                }
                if (cajaTabla) {
                    rehacerTabla = rehacerTabla || tablaDatos(cajaTabla, d.formato);
                    datosTabla = def.tabla(d);
                    ajustarTabla();
                }
            }
            dibujar();
        });
    }

    var L = {registrar: registrar, crear: crear, formula: formula, controles: controles, grafica: grafica, aviso: aviso, leyenda: leyenda, bonita: bonita,
             formato: formato, parametros: parametros, pasos: pasos, t: t};
    window.libroPiezas = L;

    function registrar(nombre, montar) {
        registradas[nombre] = montar;
        (esperando[nombre] || []).forEach(function (f) { f(); });
        delete esperando[nombre];
    }
    function cuando(nombre, f) {
        if (registradas[nombre]) { f(); return; }
        var primero = !esperando[nombre];
        (esperando[nombre] = esperando[nombre] || []).push(f);
        if (primero) {
            var falla = function () { (esperando[nombre] || []).forEach(function (g) { g(new Error('no se ha podido cargar')); }); };
            if (PROPIAS[nombre]) { comunes().then(function () { return traer(BASE + '../' + PROPIAS[nombre]); }).catch(falla); }
            else if (CATALOGO[nombre]) { traer(BASE + 'piezas/' + CATALOGO[nombre]).catch(falla); }
        }
    }
    function traer(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.append(s);
        });
    }
    // Lo que comparten las piezas propias (un fichero suyo que no registra ninguna): una vez, en su orden, antes que ellas
    var pedidos = null;
    function comunes() {
        pedidos = pedidos || ((window.LIBRO && LIBRO.piezas && LIBRO.piezas.comunes) || []).reduce(function (antes, f) {
            return antes.then(function () { return traer(BASE + '../' + f); });
        }, Promise.resolve());
        return pedidos;
    }

    // ── Montar las piezas de la página ──────────────────────────────────────────────────────────────────────────────
    function decodificar(b) {
        try { return decodeURIComponent(escape(atob(b))); } catch (e) { return ''; }
    }
    function montarTodas() {
        var divs = document.querySelectorAll('.pieza[data-pieza]:not(.pieza-montada)');
        if (!divs.length) { return; }
        if (!document.querySelector('link[href$="piezas.css"]')) {
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'piezas.css'; document.head.append(l);
        }
        Array.prototype.forEach.call(divs, function (div) {
            div.classList.add('pieza-montada');
            var nombre = div.getAttribute('data-pieza').toLowerCase();
            nombre = ALIAS[nombre] || nombre;
            var p = parametros(decodificar(div.getAttribute('data-p') || ''));
            if (!CATALOGO[nombre] && !PROPIAS[nombre] && !registradas[nombre] && !esperando[nombre]) {
                // (una pieza propia del códice puede registrarse un poco después: se espera un momento)
                setTimeout(function () {
                    if (!registradas[nombre]) {
                        aviso(div, t('No hay ninguna pieza «{nombre}». Las del sistema: {lista}.',
                                     {nombre: nombre, lista: Object.keys(CATALOGO).join(', ')}));
                    }
                }, 3000);
            }
            cuando(nombre, function (err) {
                if (err) { aviso(div, t('No se ha podido cargar la pieza «{nombre}».', {nombre: nombre})); return; }
                try { registradas[nombre](div, p, L); }
                catch (e) { aviso(div, e.message || String(e)); }
            });
        });
    }
    // (el despachador común: markdeep 2 solo llama a UN postRenderCallback)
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
    })(montarTodas);
})();

} catch (e) { console.error(e); }
/* itinera.js */
try {
/* =====================================================================
   itinera.js — LA BARRA DE UN ITINERARIO ENTRE CÓDICES
   (lo carga md/tema.js en todas las páginas; solo actúa si el lector llega desde un itinerario)

   Un itinerario entre códices es de una BIBLIOTECA (su pestaña Itinera: PLAN_ITINERARIOS_ENTRE_CODICES.md, en el
   repositorio del sistema). Sus enlaces traen a la página
       ?ruta=logica-para-la-ia&parada=3&de=codicarium.eu&hechas=1.2
   (`de`, la web de la biblioteca, sin https; con /en si es la versión inglesa), y abajo, fija, sale una barra: en qué
   parada está, la lectura anterior y la siguiente (aunque sean de otro códice), todas las paradas en un menú, la vuelta al
   itinerario y a la biblioteca, y dejarlo. Sigue ahí mientras el lector pasee por el códice (sessionStorage: esta pestaña).

   - Solo se hace caso a las bibliotecas del códice (LIBRO.bibliotecas: [portal] bibliotecas de libro.toml o, sin ella, la
     del sistema): nadie puede poner una barra suya en un códice con un enlace.
   - Los datos los publica la biblioteca, <de>/itinera-<id>.json, y se guardan con lo demás: en las páginas siguientes la
     barra se dibuja en el acto. Va en <html>, fuera de <body>: ni markdeep (que lo reescribe) ni el velo de carga la tocan.
   - Las paradas hechas viajan en los enlaces (`hechas`): la biblioteca y los códices son webs distintas, y no comparten
     lo que guarda el navegador. Al pasar de la última lectura de una parada a la siguiente, se da por hecha.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var CLAVE = 'codice-ruta';
    var AQUI = document.currentScript.src.replace(/[^/]*$/, '');      // la carpeta md/
    var RAIZ = new URL('../', AQUI).href;
    var E = null, barra = null, menu = null, hoja = null;                         // el estado: {ruta, de, parada, lectura, hechas, datos}

    var guardar = function () { try { sessionStorage.setItem(CLAVE, JSON.stringify(E)); } catch (e) { /* (solo esta página) */ } };
    var guardado = function () { try { return JSON.parse(sessionStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; } };
    var numeros = function (s) { return String(s || '').split('.').map(Number).filter(function (n) { return n > 0; }); };

    /** La web de la biblioteca `de`, si es una de las del códice; si no, null. (En el ordenador del autor, también una suya.) */
    function webDe(de) {
        if (!/^[\w.:-]+(\/[\w./-]*)?$/.test(de) || de.indexOf('..') >= 0) { return null; }
        var local = /^(127\.0\.0\.1|localhost)(:\d+)?$/;
        if (local.test(location.host) && local.test(de.split('/')[0])) { return 'http://' + de + '/'; }
        var web = 'https://' + de + '/';
        var suya = ((window.LIBRO || {}).bibliotecas || []).some(function (b) { return /^https:/.test(b) && web.indexOf(b.replace(/\/?$/, '/')) === 0; });
        return suya ? web : null;
    }

    /** Al llegar: lo que dice la dirección (y se quita de ella, para que un enlace copiado sea el de la página) o lo guardado. */
    function llegar() {
        var q = new URLSearchParams(location.search), antes = guardado();
        if (!q.get('ruta')) { return antes; }
        var ruta = q.get('ruta'), de = (q.get('de') || '').replace(/\/$/, ''), nuevo = null;
        if (/^[\w-]+$/.test(ruta) && webDe(de)) {
            nuevo = {ruta: ruta, de: de, parada: Math.max(1, parseInt(q.get('parada'), 10) || 1), lectura: 1, hechas: numeros(q.get('hechas')),
                     datos: antes && antes.ruta === ruta && antes.de === de ? antes.datos : null, pedir: true};
        }
        ['ruta', 'parada', 'de', 'hechas'].forEach(function (k) { q.delete(k); });
        var resto = q.toString();
        try { history.replaceState(history.state, '', location.pathname + (resto ? '?' + resto : '') + location.hash); } catch (e) { /* (file://) */ }
        return nuevo || antes;
    }

    // ── Las direcciones ──
    /** Una lectura de este códice, en la copia que se está leyendo (la web, o el servidor del lector). */
    function mia(u) {
        var web = String((window.LIBRO || {}).web || '').replace(/\/?$/, '/');
        return web.length > 1 && u.indexOf(web) === 0 ? RAIZ + u.slice(web.length) : u;
    }
    function partes(u) {
        var p = new URL(u, location.href), d = function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } };
        return {pagina: p.origin + d(p.pathname).replace(/\/index\.html$/, '/'), ancla: d(p.hash.slice(1)).toLowerCase()};
    }
    /** El enlace a la lectura `j` de la parada `k` (desde 1), con lo que hace falta para que la barra siga allí. */
    function enlace(k, j) {
        var u = mia(E.datos.paradas[k - 1].lecturas[j - 1].u).split('#');
        return u[0] + (u[0].indexOf('?') < 0 ? '?' : '&') + 'ruta=' + E.ruta + '&parada=' + k + '&de=' + E.de +
               (E.hechas.length ? '&hechas=' + E.hechas.join('.') : '') + (u[1] ? '#' + u[1] : '');
    }
    var itinerario = function () { return webDe(E.de) + 'itinera-' + E.ruta + '.html?hechas=' + (E.hechas.join('.') || '0'); };

    /** Si lo que se está viendo es una lectura de la parada (o de otra), es la actual. */
    function situar() {
        var aqui = partes(location.href), ps = E.datos.paradas;
        var en = function (k) {
            return ps[k - 1].lecturas.findIndex(function (x) { var p = partes(mia(x.u)); return p.pagina === aqui.pagina && p.ancla === aqui.ancla; }) + 1;
        };
        E.parada = Math.min(E.parada, ps.length);
        var j = en(E.parada);
        for (var k = 1; !j && k <= ps.length; k++) { j = en(k); if (j) { E.parada = k; } }
        if (j) { E.lectura = j; }
        E.lectura = Math.min(E.lectura, ps[E.parada - 1].lecturas.length);
        guardar();
    }
    function vecina(d) {
        var ps = E.datos.paradas, k = E.parada, j = E.lectura + d;
        if (j < 1) { k--; j = k ? ps[k - 1].lecturas.length : 0; }
        else if (j > ps[k - 1].lecturas.length) { k++; j = 1; }
        return k >= 1 && k <= ps.length ? {k: k, j: j} : null;
    }

    // ── La barra ──
    function nodo(tipo, clase, texto) {
        var n = document.createElement(tipo);
        if (clase) { n.className = clase; }
        if (texto) { n.textContent = texto; }
        return n;
    }
    /** Un enlace a una lectura: si es de esta misma página, solo se va a su sitio (sin volver a cargarla). */
    function aLectura(k, j, clase, texto) {
        var a = nodo('a', clase, texto), destino = E.datos.paradas[k - 1].lecturas[j - 1];
        a.href = enlace(k, j);
        a.addEventListener('click', function (e) {
            if (e.ctrlKey || e.metaKey || e.shiftKey || partes(mia(destino.u)).pagina !== partes(location.href).pagina) { return; }
            e.preventDefault();
            E.parada = k; E.lectura = j; guardar(); abrir(false);
            var ancla = mia(destino.u).split('#')[1] || '';
            if (ancla) { if (location.hash === '#' + ancla) { location.hash = ''; } location.hash = ancla; }
            else { history.pushState(null, '', location.pathname + location.search); window.scrollTo(0, 0); }
            pintar();
        });
        return a;
    }
    function hecha(k, si) {
        E.hechas = E.hechas.filter(function (n) { return n !== k; }).concat(si ? [k] : []).sort(function (a, b) { return a - b; });
        guardar();
    }
    function abrir(si) {
        if (!menu) { return; }
        menu.hidden = !si;
        barra.classList.toggle('abierta', si);
        barra.querySelector('.ruta-donde').setAttribute('aria-expanded', si ? 'true' : 'false');
        if (si) { var aqui = menu.querySelector('.aqui'); if (aqui) { menu.scrollTop = aqui.offsetTop - 100; } }
    }
    function pintarMenu() {
        menu.textContent = '';
        var arriba = nodo('p', 'ruta-salidas'), al = nodo('a', '', t('Página del itinerario')), bib = nodo('a', '', E.datos.biblioteca);
        al.href = itinerario(); bib.href = webDe(E.de);
        arriba.append(al, bib);
        var ol = nodo('ol');
        E.datos.paradas.forEach(function (p, i) {
            var k = i + 1, li = nodo('li', (k === E.parada ? 'aqui' : '') + (E.hechas.indexOf(k) >= 0 ? ' hecha' : ''));
            li.append(aLectura(k, 1, 'ruta-parada', p.titulo), nodo('small', '', p.codice));
            if (k === E.parada) {
                var ul = nodo('ul');
                p.lecturas.forEach(function (x, m) {
                    var l = nodo('li'), a = aLectura(k, m + 1, '', x.titulo);
                    if (m + 1 === E.lectura) { a.setAttribute('aria-current', 'true'); }
                    l.append(a); ul.append(l);
                });
                var rotulo = nodo('label'), caja = nodo('input');
                caja.type = 'checkbox'; caja.checked = E.hechas.indexOf(k) >= 0;
                caja.addEventListener('change', function () { hecha(k, caja.checked); pintar(); });
                rotulo.append(caja, ' ' + t('Parada hecha'));
                li.append(ul, rotulo);
            }
            ol.append(li);
        });
        menu.append(arriba, ol);
    }
    function pintar() {
        situar();
        var ps = E.datos.paradas, p = ps[E.parada - 1], ant = vecina(-1), sig = vecina(1), abierto = menu && !menu.hidden;
        if (!barra) {
            barra = nodo('nav', 'ruta-barra');
            menu = nodo('div', 'ruta-menu'); menu.id = 'ruta-menu'; menu.hidden = true;
            if (!hoja.sheet) {                                       // (que no asome sin su estilo)
                barra.style.visibility = 'hidden';
                hoja.addEventListener('load', function () { barra.style.visibility = ''; });
            }
            document.documentElement.append(barra);
            document.documentElement.classList.add('con-ruta');
            document.addEventListener('click', function (e) { if (!barra.contains(e.target)) { abrir(false); } });
            document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { abrir(false); barra.querySelector('.ruta-donde').focus(); } });
            window.addEventListener('hashchange', pintar);
        }
        barra.textContent = '';
        barra.setAttribute('aria-label', t('Itinerario: {titulo}', {titulo: E.datos.titulo}));
        var vuelta = nodo('a', 'ruta-vuelta', '↩ ' + E.datos.titulo);
        vuelta.href = itinerario(); vuelta.title = t('Página del itinerario');
        var casa = nodo('a', 'ruta-casa', E.datos.biblioteca);
        casa.href = webDe(E.de);
        var donde = nodo('button', 'ruta-donde');
        donde.type = 'button'; donde.setAttribute('aria-controls', 'ruta-menu'); donde.setAttribute('aria-expanded', 'false');
        donde.append(nodo('b', '', t('Parada {n} de {total}', {n: E.parada, total: ps.length})), nodo('span', '', p.titulo));
        donde.addEventListener('click', function () { abrir(menu.hidden); });
        var pasos = nodo('span', 'ruta-pasos'), a;
        if (ant) {
            a = aLectura(ant.k, ant.j, 'ruta-ant', '←');
            a.title = t('Anterior: {titulo}', {titulo: ps[ant.k - 1].lecturas[ant.j - 1].titulo}); a.setAttribute('aria-label', a.title);
            pasos.append(a);
        }
        if (sig) {
            var tit = sig.k === E.parada ? ps[sig.k - 1].lecturas[sig.j - 1].titulo : t('Parada {n}: {titulo}', {n: sig.k, titulo: ps[sig.k - 1].titulo});
            a = aLectura(sig.k, sig.j, 'ruta-sig');
            a.title = t('Siguiente: {titulo}', {titulo: tit}) + (ps[sig.k - 1].codice !== p.codice ? ' (' + ps[sig.k - 1].codice + ')' : '');
        } else {
            tit = t('Terminar el itinerario');
            a = nodo('a', 'ruta-sig'); a.href = itinerario();
        }
        a.append(nodo('span', '', tit), ' →');
        if (!sig || sig.k !== E.parada) {                            // (la última lectura de la parada: al seguir, está hecha)
            a.addEventListener('click', function () { hecha(sig ? sig.k - 1 : ps.length, true); a.href = sig ? enlace(sig.k, sig.j) : itinerario(); }, true);
        }
        pasos.append(a);
        var cerrar = nodo('button', 'ruta-cerrar', '×');
        cerrar.type = 'button'; cerrar.title = t('Dejar el itinerario'); cerrar.setAttribute('aria-label', cerrar.title);
        cerrar.addEventListener('click', function () {
            try { sessionStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
            window.removeEventListener('hashchange', pintar);
            barra.remove(); document.documentElement.classList.remove('con-ruta');
        });
        barra.append(casa, vuelta, donde, pasos, cerrar, menu);
        pintarMenu();
        if (abierto) { abrir(true); }
    }

    /** ¿Son los datos de un itinerario? (con direcciones de internet, y nada más) */
    function valen(d) {
        return d && typeof d.titulo === 'string' && Array.isArray(d.paradas) && d.paradas.length > 0 && d.paradas.every(function (p) {
            return Array.isArray(p.lecturas) && p.lecturas.length > 0 && p.lecturas.every(function (x) { return /^https?:\/\//.test(x.u); });
        });
    }

    if (window.presentacion || window.paginaDelSistema) { return; }
    E = llegar();
    if (!E || !E.ruta || !webDe(E.de)) { return; }
    hoja = document.createElement('link');
    hoja.rel = 'stylesheet'; hoja.href = AQUI + 'itinera.css';
    // (fuera de <head>, como la barra fuera de <body>: markdeep rehace los dos al dibujar, y con una copia de la hoja su `load` no
    // llegaba nunca: la barra se quedaba invisible si los datos llegaban después del dibujo)
    document.documentElement.append(hoja);
    if (valen(E.datos)) { pintar(); }
    if (E.pedir || !E.datos) {
        delete E.pedir;
        fetch(webDe(E.de) + 'itinera-' + E.ruta + '.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
            if (valen(d)) { E.datos = d; pintar(); }
        }).catch(function () { /* (sin la biblioteca, la página se lee igual) */ });
    }
})();

} catch (e) { console.error(e); }
}
