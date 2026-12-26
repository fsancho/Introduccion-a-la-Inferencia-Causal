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
