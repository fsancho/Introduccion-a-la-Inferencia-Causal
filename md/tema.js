// =====================================================================
// tema.js — tema de Markdeep 2 para las páginas del libro
//
// Primera línea de cada página (ajustando la ruta relativa a md/):
//   <meta charset="utf-8" lang="es"><script src="../../md/tema.js" markdeep="2"></script><plaintext>
//
// Qué hace:
//   - carga md/idioma.js (los textos del sistema en el idioma del códice) y md/markdeep-plus.js (numeración
//     automática, referencias, pestañas)
//     ANTES que markdeep, para que pueda preprocesar el texto;
//   - carga md/servidor.js (dónde está el servidor del códice del lector) y md/ejecutable.js (bloques de Julia
//     ejecutables con ese servidor);
//   - carga md/ayuda.js (al pasar el ratón sobre una función de las librerías, su docstring);
//   - aplica md/newsmag2.css (el estilo del libro adaptado a Markdeep 2) y, detrás, el aspecto propio
//     del libro (su color de acento y sus hojas de estilo en md/libro/: libro.toml);
//   - pone la barra superior con el enlace a la portada del libro;
//   - quita los números de sección (como en las páginas de Markdeep 1);
//   - carga md/markdeep2.min.js (copia local de Markdeep 2.01).
// =====================================================================

// UNA PÁGINA DEL SISTEMA, no del libro (una página que viaja con el sistema y se escribe con markdeep: <script>paginaDelSistema = true;
// </script> antes de este fichero): sin «Pregunta al libro» ni la autoevaluación, que buscan en ESTE libro y no tienen
// que ver con ella; y, si la sirve el panel (/libro/…), la barra de arriba lleva de vuelta a él (CABECERA, abajo).
var PAGINA_DEL_SISTEMA = !!window.paginaDelSistema;
// UNA PRESENTACIÓN (<script>presentacion = true;</script> antes de este fichero; PLAN.md §10.8): la página se parte en
// diapositivas (md/presentacion.js), sin las herramientas del lector (el asistente, las notas, el avance…), que son
// para leer un capítulo, no para proyectarlo
var PRESENTACION = !!window.presentacion;

// LOS SCRIPTS DEL SISTEMA, en el orden en que se ejecutan (los carga el CARGADOR, abajo). Las dos listas las lee también
// herramientas/publicacion/publicar.jl, que hace de cada una UN fichero (md/sistema.js y md/lector.js) para la web
// publicada y pone en JUNTOS su versión: 28 peticiones menos por página. En el ordenador del autor, sueltos.
// 1. Sin estos no se puede dibujar la página:
//    idioma (los textos del sistema en el idioma del códice; el PRIMERO: lo usan todos), iconos (los de las herramientas
//    del lector), markdeep-plus (prepara el texto ANTES que markdeep), servidor (dónde está el del lector), ejecutable
//    (los bloques «live»), ayuda (los docstrings), cursos, plegables (código con <details>), incrustados (páginas dentro de
//    la página), movil (el índice en pantallas estrechas), creditos (de las imágenes), referencias (las citas),
//    copiar_formulas (en TeX), almacen (lo del lector: antes que los que guardan algo en él), piezas (las interactivas; cada
//    una se descarga solo si la página la usa) e itinera (la barra de un itinerario entre códices)
var SCRIPTS_SISTEMA = ['idioma.js', 'iconos.js', 'markdeep-plus.js', 'servidor.js', 'ejecutable.js', 'ayuda.js', 'cursos.js', 'plegables.js', 'incrustados.js', 'movil.js', 'creditos.js', 'referencias.js', 'copiar_formulas.js', 'almacen.js', 'piezas.js', 'itinera.js'];
// 2. Las herramientas del lector (en un capítulo; no en una presentación ni en una página del sistema). Si tardan, la
//    página se dibuja sin ellas y aparecen al llegar:
//    citar («Cómo citar»), descargas (PDF y EPUB, «Imprimir»), asistente («Pregunta al libro»), autoevaluacion («¿Lo has
//    entendido?»), notas, subrayados, anotaciones (Hypothesis), glosario (emergente), repaso (espaciado) y avance
var SCRIPTS_LECTOR = ['citar.js', 'descargas.js', 'asistente.js', 'autoevaluacion.js', 'notas.js', 'subrayados.js', 'anotaciones.js', 'glosario.js', 'repaso.js', 'avance.js'];
var JUNTOS = 'bb8b3df9e094bfda';

// EL LIBRO: título, carpeta de las librerías, nombre del paquete, autor y licencias. NO se cambia aquí: lo escribe, desde libro.toml, la tarea
// «Aplicar la configuración del libro» (herramientas/configuracion/aplicar.jl).
var LIBRO = {titulo: 'Introducción a la Inferencia Causal', librerias: 'Julia/Librerias', clave: 'InferenciaCausal', idioma: 'es', autor: 'Juan Baeza Ruiz-Henestrosa', anio: '2026', licencia_textos: 'CC BY-NC-SA 4.0', licencia_textos_url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es', licencia_codigo: 'MIT', web: 'https://fsancho.github.io/Introduccion-a-la-Inferencia-Causal/', asistente: 'un códice introductorio a la inferencia causal (modelos basados en grafos, supuestos, aprendizaje de modelos causales y variables no observadas), con ejemplos en Python y en Julia', lectores: 'Sus lectores conocen la estadística básica, pero no el razonamiento causal formal.', cita_autor: 'Baeza Ruiz-Henestrosa, Juan', edicion: '2026', bibliotecas: ['https://codicarium.eu/'], lenguajes: {julia: 'Julia/Librerias', python: 'Python/Librerias'}, solo_servidor: {python: ['dowhy']}};
window.LIBRO = LIBRO;
// LENGUAJES DE CÓDIGO propios de un libro (los bloques «~~~~ milenguaje» con color): un script propio (abajo) añade
//     (window.lenguajesCodigo ||= []).push({nombre: 'milenguaje', definicion: function (hljs) { return {…}; }});
// con la definición de highlight.js (https://highlightjs.readthedocs.io/en/latest/language-guide.html). markdeep trae
// highlight.js dentro (la variable global hljs, que nace al cargarlo, después de estos scripts): aquí se espera a que nazca
// y se le registran los lenguajes de la lista antes de que dibuje la página. Sin esto, un lenguaje que no conoce sale
// con un error en la consola y adivinado.
(function () {
    var lista = window.lenguajesCodigo = window.lenguajesCodigo || [];
    var registrar = function (h, l) {
        try { h.registerLanguage(l.nombre, l.definicion); } catch (e) { console.error('lenguaje ' + l.nombre + ': ' + e); }
    };
    var hljs;
    try {
        Object.defineProperty(window, 'hljs', {configurable: true, enumerable: true,
            get: function () { return hljs; },
            set: function (h) { hljs = h; if (h && h.registerLanguage) { lista.forEach(function (l) { registrar(h, l); }); } }});
    } catch (e) { /* (si no se puede, los bloques salen sin su color, como antes) */ }
    var meter = lista.push;                                   // (uno que llegue tarde, con hljs ya nacido)
    lista.push = function (l) { var n = meter.apply(lista, arguments); if (hljs && hljs.registerLanguage) { registrar(hljs, l); } return n; };
})();
// El icono de la pestaña del navegador (el del sistema)
document.head.appendChild(Object.assign(document.createElement('link'),
    {rel: 'icon', type: 'image/svg+xml', href: document.currentScript.src.replace(/[^/]*$/, 'icono.svg')}));

// EL CARGADOR. Los scripts se piden todos a la vez y se ejecutan en su orden, SIN PARAR LA LECTURA DE LA PÁGINA: antes se
// escribían con document.write, y uno solo que no llegara (la red, el servidor de la web) la dejaba en blanco para siempre.
//  - Los del sistema se esperan (12 s; el fichero junto se pide otra vez, y se esperan otros 12).
//  - Los del lector y los PROPIOS del códice (libro.toml, [web] scripts: rutas desde la raíz; p. ej. los widgets de otro
//    proyecto), como mucho 4 s más: si no están, se dibuja sin ellos, y hacen lo suyo cuando lleguen (libroTrasDibujar).
//    Las PIEZAS propias (LIBRO.piezas) no van aquí: las pide md/piezas.js en las páginas que las usan.
// window.libroScripts: la promesa de que están y de que se ha leído el texto; markdeep-plus la espera para empezar.
// Una página con sus propios scripts detrás, que necesitan estos ya cargados (Mapa/curso.html), pide lo de antes:
// <script>libroSincrono = true;</script> delante de este fichero.
(function () {
    var MD = document.currentScript.src.replace(/[^/]*$/, '');
    // (el catálogo del idioma va antes que idioma.js, que decide el idioma igual; el del códice va ya en el fichero junto)
    var pedido = '';
    try { pedido = new URLSearchParams(location.search).get('idioma') || ''; } catch (e) { /* (sin URLSearchParams) */ }
    var meta = document.querySelector('meta[lang]');
    var idioma = String(pedido || window.codiceIdioma || LIBRO.idioma || (meta && meta.getAttribute('lang')) || 'es').toLowerCase().split(/[-_]/)[0];
    var v = JUNTOS ? '?v=' + JUNTOS : '';
    var sistema = JUNTOS ? ['sistema.js' + v] : SCRIPTS_SISTEMA.slice();
    if (idioma !== 'es' && !window.codiceCatalogos && !(JUNTOS && idioma === LIBRO.idioma)) { sistema.unshift('idiomas/' + idioma + '.js'); }
    if (PRESENTACION) { sistema.push('presentacion.js'); }
    var lector = PAGINA_DEL_SISTEMA || PRESENTACION ? [] : JUNTOS ? ['lector.js' + v] : SCRIPTS_LECTOR.slice();
    var deMd = function (s) { return MD + s; };
    sistema = sistema.map(deMd);
    var luego = lector.map(deMd).concat((LIBRO.scripts || []).map(function (s) { return MD + '../' + s; }));
    if (window.libroSincrono) {
        sistema.concat(luego).forEach(function (s) { document.write('<script src="' + s + '"><\/script>'); });
        return;
    }
    // (pedidos ya, todos a la vez, y markdeep con ellos: ejecutarlos en orden no cuesta entonces nada)
    // (con una red lenta, primero lo que hace falta para dibujar)
    sistema.concat(MD + 'markdeep2.min.js', luego).forEach(function (s) {
        document.head.appendChild(Object.assign(document.createElement('link'),
            {rel: 'preload', as: 'script', fetchPriority: luego.indexOf(s) < 0 ? 'high' : 'low', href: s}));
    });
    // Ejecuta los de la lista en orden; el que falla o no llega en `plazo` ms se deja atrás (si llega, se ejecuta entonces)
    function enOrden(lista, plazo) {
        return lista.reduce(function (antes, src) {
            return antes.then(function () {
                return new Promise(function (seguir) {
                    var poner = function (u, alFallar) {
                        var reloj = setTimeout(alFallar, plazo), s = document.createElement('script');
                        s.onload = function () { clearTimeout(reloj); seguir(); };
                        s.onerror = function () { clearTimeout(reloj); alFallar(); };
                        s.src = u;
                        document.head.appendChild(s);
                    };
                    var dejar = function () { console.warn('codice: no ha llegado ' + src); seguir(); };
                    // (el fichero junto se puede pedir dos veces: el segundo que llega no hace nada)
                    poner(src, /\/sistema\.js\?v=/.test(src) ? function () { poner(src + '&otra=1', dejar); } : dejar);
                });
            });
        }, Promise.resolve());
    }
    var leida = new Promise(function (r) {
        if (document.readyState !== 'loading') { r(); } else { document.addEventListener('DOMContentLoaded', r); }
    });
    window.libroScripts = Promise.all([leida, enOrden(sistema, 12000).then(function () {
        return Promise.race([enOrden(luego, 4000), new Promise(function (r) { setTimeout(r, 4000); })]);
    })]);
    // (si markdeep-plus no ha llegado, markdeep se carga sin él: mejor un texto sin adornos que nada)
    window.libroScripts.then(function () { setTimeout(function () { window.libroCargarMarkdeep(); }, 1500); });
})();
// El ASPECTO propio de este libro (diseno/DIVISION.md, en el repositorio del sistema):
//  - el color de acento ([estilo] de libro.toml): «html:root» pesa más que el «:root» de las hojas del sistema, así que
//    gana sea cual sea el orden en que se carguen (los CSS de md/ y Mapa/ usan var(--acento), nunca el color fijo);
//  - sus hojas de estilo ([web] estilos, en md/libro/): tras newsmag2.css, en las opciones de markdeep (abajo).
if (LIBRO.acento) {
    document.write('<style id="estilo-libro">html:root { --acento: ' + LIBRO.acento + '; --acento-suave: ' +
                   (LIBRO.acento_suave || LIBRO.acento) + '; }<\/style>');
}
var HOJAS_DE_ESTILO = {'libro': 'newsmag2.css'};
(LIBRO.estilos || []).forEach(function (s, i) { HOJAS_DE_ESTILO['libro-propio-' + i] = '../' + s; });

// EL VELO DE CARGA: la página se dibuja por fases (el texto sin formato, markdeep con su estilo por defecto, las hojas
// del códice, las letras, los scripts que recolocan notas y paneles) y el lector no tiene por qué verlas. Mientras
// tanto, el cuerpo queda OCULTO (visibility, no display: markdeep y los scripts siguen midiendo y colocando todo) y en
// su lugar se ve un circulito de carga, que solo aparece si la espera pasa de medio segundo. Se descubre la página,
// con un fundido breve, cuando markdeep ha terminado (el despachador window.libroTrasDibujar), MathJax ha dibujado las
// fórmulas (si las hay: antes se veían en TeX un momento) y están cargadas las hojas de estilo y las letras; y, pase lo
// que pase, a los 8 s si el texto está dibujado y MathJax no llega, o a los 20 en cualquier caso (una página que falla no
// se queda en blanco).
(function () {
    var raiz = document.documentElement;
    raiz.classList.add('libro-cargando');
    raiz.setAttribute('aria-busy', 'true');
    var rueda = 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44" opacity="0">' +
        '<animate attributeName="opacity" from="0" to="1" begin="0.5s" dur="0.3s" fill="freeze"/>' +
        '<circle cx="22" cy="22" r="18" fill="none" stroke="#d9dce1" stroke-width="4"/>' +
        '<path d="M22 4a18 18 0 0 1 18 18" fill="none" stroke="#7d8591" stroke-width="4" stroke-linecap="round">' +
        '<animateTransform attributeName="transform" type="rotate" from="0 22 22" to="360 22 22" dur="0.9s" ' +
        'repeatCount="indefinite"/></path></svg>');
    document.write('<style id="velo-carga">' +
        'html.libro-cargando { background: #fff url("' + rueda + '") center 38vh / 44px no-repeat !important; }' +
        'html.libro-cargando body { visibility: hidden !important; }' +
        'html.libro-apareciendo body { animation: libro-aparece .35s ease-out; }' +
        '@keyframes libro-aparece { from { opacity: 0; } to { opacity: 1; } }' +
        '<\/style>');
    var descubierta = false;
    function descubrir() {
        if (descubierta) { return; }
        descubierta = true;
        raiz.classList.remove('libro-cargando');
        raiz.removeAttribute('aria-busy');
        raiz.classList.add('libro-apareciendo');
        setTimeout(function () { raiz.classList.remove('libro-apareciendo'); }, 500);
    }
    // (los plazos: sin MathJax no se espera más de 8 s, pero nunca antes de que el texto esté dibujado)
    var empieza = Date.now(), sinMathJax = function () { if (!(window.MathJax && window.MathJax.version)) { descubrir(); } };
    setTimeout(descubrir, 20000);
    // Cuando MathJax acaba con las fórmulas de la página (enseguida, si no las hay). Se mira en cada vuelta cuál es: si
    // falla su descarga, markdeep-plus lo pide otra vez y es otro (y si no hay manera, libroSinFormulas).
    function trasLasFormulas(seguir) {
        var visto = null, hecho = false, vueltas = 0;
        var fin = function () { if (!hecho) { hecho = true; seguir(); } };
        (function mirar() {
            if (hecho) { return; }
            var M = window.MathJax, pedido = M || document.querySelector('script[src*="/mathjax@"]');
            if (window.libroSinFormulas || (!pedido && ++vueltas > 3)) { fin(); return; }
            if (M && M !== visto && M.startup && M.startup.promise) { visto = M; M.startup.promise.then(fin, function () {}); }
            setTimeout(mirar, 40);
        })();
    }
    // ¿Están ya en la página, y cargadas, las hojas de estilo del códice (las que markdeep añade de HOJAS_DE_ESTILO)?
    var hojas = Object.keys(HOJAS_DE_ESTILO).map(function (k) { return HOJAS_DE_ESTILO[k].replace(/^(\.\.\/)+/, ''); });
    function hojasCargadas() {
        var enlaces = Array.prototype.slice.call(document.querySelectorAll('link[rel="stylesheet"]'));
        if (!enlaces.every(function (l) { return l.sheet; })) { return false; }
        return hojas.every(function (h) {
            return enlaces.some(function (l) { return (l.getAttribute('href') || '').split('?')[0].slice(-h.length) === h; });
        });
    }
    function cuandoEsteTodo() {
        var inicio = Date.now();
        (function mirar() {
            if (!hojasCargadas() && Date.now() - inicio < 6000) { setTimeout(mirar, 40); return; }
            var letras = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
            letras.then(function () {
                // dos fotogramas más: lo que los scripts recolocan tras dibujar (notas al margen, paneles) ya está en su sitio
                requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(descubrir, 60); }); });
            });
        })();
    }
    if (!window.libroTrasDibujar) {
        window.libroTrasDibujar = [];
        var despachar = function () {
            var lista = window.libroTrasDibujar;
            lista.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
            // (un script que llega con la página ya dibujada: lo suyo, en cuanto lo apunta)
            lista.push = function (f) {
                setTimeout(function () { try { f(); } catch (e) { console.error(e); } }, 0);
                return Array.prototype.push.apply(lista, arguments);
            };
        };
        window.markdeepOptions = window.markdeepOptions || [];
        if (Array.isArray(window.markdeepOptions)) {
            window.markdeepOptions.push({postRenderCallback: despachar});
        } else {
            var anterior = window.markdeepOptions.postRenderCallback;
            window.markdeepOptions.postRenderCallback = function () { if (anterior) { anterior(); } despachar(); };
        }
    }
    window.libroTrasDibujar.push(function () {
        setTimeout(sinMathJax, Math.max(3000, 8000 - (Date.now() - empieza)));
        trasLasFormulas(cuandoEsteTodo);
    });
})();
// Las hojas del libro tienen que ser las ÚLTIMAS, para ganar a igual especificidad; pero los scripts del sistema añaden
// las suyas cuando les toca (ejecutable.css al dibujar, asistente.css al abrirlo…). Cada vez que llega una hoja a <head>
// detrás de las del libro, estas vuelven al final.
if ((LIBRO.estilos || []).length && window.MutationObserver) {
    (function () {
        var esDelLibro = function (n) {
            var h = n.tagName === 'LINK' ? (n.getAttribute('href') || '') : '';
            return LIBRO.estilos.some(function (s) { return h.slice(-s.length - 1) === '/' + s; });
        };
        var alFinal = function () {
            var hojas = Array.prototype.filter.call(document.head.children, function (n) {
                return n.tagName === 'STYLE' || (n.tagName === 'LINK' && n.rel === 'stylesheet');
            });
            var primera = hojas.findIndex(esDelLibro);
            if (primera < 0 || hojas.slice(primera).every(esDelLibro)) { return; }    // ya están al final
            hojas.filter(esDelLibro).forEach(function (n) { document.head.appendChild(n); });
        };
        new MutationObserver(alFinal).observe(document.head, {childList: true});
    })();
}

// Barra superior: el título del libro enlaza a su portada. Si el alumno ha llegado desde
// la página de un curso (que lo apunta en sessionStorage: md/cursos.js), un segundo enlace
// le devuelve a su curso.
// Entrar en la portada del libro es SALIR del curso: allí no se muestra y se olvida.
var CABECERA = '- [' + LIBRO.titulo + ']($theme/../index.html)';
try {
    var RAIZ_LIBRO = new URL('../', document.currentScript.src).href;
    var AQUI_PAGINA = location.href.split(/[?#]/)[0];
    var EN_PORTADA = AQUI_PAGINA === RAIZ_LIBRO || AQUI_PAGINA === RAIZ_LIBRO + 'index.html';
    if (EN_PORTADA) {
        sessionStorage.removeItem('libro-curso');
        document.documentElement.classList.add('portada');   // la portada, como una cubierta (md/index.css)
    }
    var CURSO_ACTIVO = EN_PORTADA ? null : JSON.parse(sessionStorage.getItem('libro-curso') || 'null');
    if (CURSO_ACTIVO && CURSO_ACTIVO.corto && CURSO_ACTIVO.ruta) {
        CABECERA += ' · [↩ ' + CURSO_ACTIVO.corto + ']($theme/../' + CURSO_ACTIVO.ruta + ')';
    }
} catch (e) { /* sin almacenamiento: solo el libro */ }
// (una página del sistema que sirve el panel, en /libro/…: la barra lleva de vuelta al panel, no a la portada del libro)
if (PAGINA_DEL_SISTEMA && /^\/libro\//.test(location.pathname)) { CABECERA = '- [← Volver al panel](/)'; }

( window.markdeepOptions ||=[] ).push({

    stylesheets: HOJAS_DE_ESTILO,

    showSectionNumbers: false,
    tocDepth: 4,         // título (h1) + tres niveles de secciones, como en Markdeep 1

    // Barra superior: el libro (y el curso, si se viene de uno). $theme es la carpeta md/.
    site_header: {content: CABECERA},

    // Por ahora, solo modo claro (newsmag usa colores fijos).
    initialColorScheme: 'light',
    enableColorSchemeChoice: false,

});

// Barra superior que se esconde al bajar por la página y reaparece al subir
// (la clase la usa newsmag2.css). Se pone en <html> porque markdeep reescribe <body>.
(function () {
    var anterior = 0;
    window.addEventListener('scroll', function () {
        var y = window.scrollY;
        if (Math.abs(y - anterior) < 8) { return; }              // ignora movimientos mínimos
        // bajando y ya lejos del principio (o llegando a una sección por su enlace: taparía el título, md/markdeep-plus.js)
        var ocultar = (y > anterior || window.libroLlegando) && y > 80;
        document.documentElement.classList.toggle('cabecera-oculta', ocultar);
        anterior = y;
    }, {passive: true});
})();

// Mandatory activation line (la de markdeep 2: pone su script con data-theme = este fichero). No se ejecuta aquí, sino
// cuando markdeep-plus ha preparado el texto (window.libroCargarMarkdeep, que llama al acabar su DOMContentLoaded):
// markdeep se carga asíncrono, y si llegaba del caché entre el final del documento y DOMContentLoaded, lo dibujaba
// antes que markdeep-plus (pestañas, notas y piezas en crudo; pasaba al recargar las páginas de un códice en inglés,
// cuyo catálogo cambia los tiempos: 18-12-2026). Si markdeep-plus no la llama, se carga igual (el cargador, arriba).
((d,o,tema)=>{var hecho=false;window.libroCargarMarkdeep=()=>{if(hecho){return;}hecho=true;
// (si hay fórmulas, MathJax se va descargando ya: markdeep no lo pide hasta que ha dibujado el texto)
if(/\$|\\\(|\\begin\{/.test(d.body?d.body.textContent:'')){['tex-chtml','input/tex/extensions/mathtools','input/tex/extensions/boldsymbol','input/tex/extensions/color','input/tex/extensions/cancel','input/tex/extensions/enclose'].forEach((f)=>{
d.head.appendChild(Object.assign(d.createElement('link'),{rel:'preload',as:'script',href:'https://cdn.jsdelivr.net/npm/mathjax@3/es5/'+f+'.js'}));});}
d.head.appendChild(((m)=>{m.dataset.theme=tema;return m;})(Object.assign(d.createElement('script'),{src:o.find((e)=>e.markdeepPath)?.markdeepPath??tema.replace(/[^/]*$/,'markdeep2.min.js')})));};
if(!window.libroScripts){setTimeout(window.libroCargarMarkdeep,10000);}})(document,window.markdeepOptions,document.currentScript.src);
