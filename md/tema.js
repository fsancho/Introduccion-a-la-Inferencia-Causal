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

// idioma.js, el PRIMERO: los textos del sistema en el idioma del códice (t(), CODICE_IDIOMA; y su catálogo,
// md/idiomas/<código>.js), que usan todos los demás
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'idioma.js') + '"><\/script>');
// iconos.js: los iconos de línea (libroIcono('cuaderno')) que ponen los demás en las herramientas del lector
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'iconos.js') + '"><\/script>');
// markdeep-plus.js se carga de forma síncrona: así registra su preprocesado
// antes de que markdeep2.min.js (que se carga después, abajo) lea el documento.
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'markdeep-plus.js') + '"><\/script>');
// servidor.js: dónde está el servidor del códice del lector (entre los puertos 8100 y 8119); lo usan los dos siguientes
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'servidor.js') + '"><\/script>');
// ejecutable.js: los bloques ~~~~Julia live (los ejecuta el servidor del libro,
// Julia/Servidor). En una página sin esos bloques no hace nada.
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'ejecutable.js') + '"><\/script>');
// ayuda.js: al pasar el ratón sobre una función de las librerías del libro en un bloque
// de código, su docstring (índice md/ayuda_julia.js, de herramientas/ayuda/generar_ayuda.jl)
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'ayuda.js') + '"><\/script>');

// cursos.js: la capa de los cursos sobre el libro (registro en la portada, itinerario
// en la página de cada curso, en Cursos/<id>/)
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'cursos.js') + '"><\/script>');
// plegables.js: los bloques de código con <details> se abren y cierran enteros
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'plegables.js') + '"><\/script>');
// incrustados.js: <div class="incrustado" data-src="…">, una página (un simulador, una aplicación) que se carga al
// pulsar, en el sitio de una imagen si se quiere (data-sobre-imagen); se ajusta a su alto si la página lo avisa
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'incrustados.js') + '"><\/script>');
// movil.js: en pantallas estrechas (sin índice lateral), un botón «Índice» con el índice de la página
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'movil.js') + '"><\/script>');
// creditos.js: «Imagen: autor · licencia» en un globo sobre las imágenes de terceros (registro
// img/creditos.json → img/creditos.js, de herramientas/imagenes/generar_creditos.jl)
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'creditos.js') + '"><\/script>');
// referencias.js: las citas autor-año ([@id], {@id}) y la lista de referencias de cada capítulo
// (registro Bibliografia/referencias.json → referencias.js, de herramientas/bibliografia/actualizar_bibliografia.jl)
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'referencias.js') + '"><\/script>');
// copiar_formulas.js: al copiar un trozo de la página, las fórmulas salen en su TeX ($…$, $$…$$), no en glifos
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'copiar_formulas.js') + '"><\/script>');
// almacen.js: lo que el lector hace en el códice (lo acertado, sus notas…), por códice y con sus copias («Mi
// cuaderno»: un fichero de su ordenador, el servidor del códice). Antes que los scripts que guardan algo en él
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'almacen.js') + '"><\/script>');
// UNA PÁGINA DEL SISTEMA, no del libro (una página que viaja con el sistema y se escribe con markdeep: <script>paginaDelSistema = true;
// </script> antes de este fichero): sin «Pregunta al libro» ni la autoevaluación, que buscan en ESTE libro y no tienen
// que ver con ella; y, si la sirve el panel (/libro/…), la barra de arriba lleva de vuelta a él (CABECERA, abajo).
var PAGINA_DEL_SISTEMA = !!window.paginaDelSistema;
// piezas.js: las piezas interactivas (`:::pieza funcion f="sin(a*x)" a=1..3`: una figura con sus deslizadores), en los
// capítulos y en las presentaciones; cada pieza se descarga solo si la página la usa (md/piezas/). PLAN.md §10.9
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'piezas.js') + '"><\/script>');
// UNA PRESENTACIÓN (<script>presentacion = true;</script> antes de este fichero; PLAN.md §10.8): la página se parte en
// diapositivas (md/presentacion.js), sin las herramientas del lector (el asistente, las notas, el avance…), que son
// para leer un capítulo, no para proyectarlo
var PRESENTACION = !!window.presentacion;
if (PRESENTACION) {
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'presentacion.js') + '"><\/script>');
}
if (!PAGINA_DEL_SISTEMA && !PRESENTACION) {
    // citar.js: «Cómo citar» en el pie (la cita del códice y la del capítulo, en texto y en BibTeX). PLAN.md §10.10
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'citar.js') + '"><\/script>');
    // descargas.js: el PDF y el EPUB del códice en la portada ([web] edicion) y «Imprimir» al pie de un capítulo. §10.11
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'descargas.js') + '"><\/script>');
    // asistente.js: «Pregunta al libro» (botón abajo a la derecha, o Ctrl+K): busca en el índice del libro
    // (md/asistente_indice.js, de herramientas/asistente/indice.jl; se descarga al abrirlo). PLAN_ASISTENTE.md, fase 1
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'asistente.js') + '"><\/script>');
    // autoevaluacion.js: «¿Lo has entendido?» al final de cada sección (Temas/<capítulo>/index.preguntas.js, de
    // herramientas/asistente/preguntas.jl; solo las revisadas; ?autor muestra también el borrador). PLAN_ASISTENTE.md, fase 5
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'autoevaluacion.js') + '"><\/script>');
    // notas.js: el bloc de notas del lector («A mis notas» al seleccionar un trozo; «Mis notas»), en el almacén
    // del lector (almacen.js). PLAN.md §10.1
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'notas.js') + '"><\/script>');
    // subrayados.js: cada nota subraya su trozo en el texto (y «Subrayar»), anclado por su texto y su contexto, no por
    // su posición: sigue en su sitio aunque el autor cambie la página. PLAN.md §10.2
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'subrayados.js') + '"><\/script>');
    // anotaciones.js: anotaciones públicas y de grupo con Hypothesis, si el códice las activa ([anotaciones] de
    // libro.toml) y el lector las acepta (un servicio externo: no se carga nada de fuera hasta entonces). PLAN.md §10.3
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'anotaciones.js') + '"><\/script>');
    // glosario.js: el glosario emergente (los términos del mapa de conceptos, con su definición en un globo; se quita
    // con [web] glosario = "no"). PLAN.md §10.4
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'glosario.js') + '"><\/script>');
    // repaso.js: el repaso espaciado (conceptos del mapa y preguntas de autoevaluación, con su fecha de repaso, en el
    // almacén del lector). PLAN.md §10.5
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'repaso.js') + '"><\/script>');
    // avance.js: tu avance (las secciones leídas, en el índice, al final del capítulo y en la portada; lo que se domina,
    // para el mapa). PLAN.md §10.6
    document.write('<script src="' +
        document.currentScript.src.replace(/[^/]*$/, 'avance.js') + '"><\/script>');
}

// EL LIBRO: título, carpeta de las librerías, nombre del paquete, autor y licencias. NO se cambia aquí: lo escribe, desde libro.toml, la tarea
// «Aplicar la configuración del libro» (herramientas/configuracion/aplicar.jl).
var LIBRO = {titulo: 'Introducción a la Inferencia Causal', librerias: 'Julia/Librerias', clave: 'InferenciaCausal', idioma: 'es', autor: 'Juan Baeza Ruiz-Henestrosa', anio: '2026', licencia_textos: 'CC BY-NC-SA 4.0', licencia_textos_url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es', licencia_codigo: 'MIT', web: 'https://fsancho.github.io/Introduccion-a-la-Inferencia-Causal/', asistente: 'un códice introductorio a la inferencia causal (modelos basados en grafos, supuestos, aprendizaje de modelos causales y variables no observadas), con ejemplos en Python y en Julia', lectores: 'Sus lectores conocen la estadística básica, pero no el razonamiento causal formal.', cita_autor: 'Baeza Ruiz-Henestrosa, Juan', edicion: '2026', bibliotecas: ['https://codicarium.eu/'], lenguajes: {julia: 'Julia/Librerias', python: 'Python/Librerias'}, solo_servidor: {python: ['dowhy']}};
window.LIBRO = LIBRO;
// itinera.js: la barra de un itinerario ENTRE CÓDICES, de una biblioteca, si el lector viene de uno (la dirección lo dice,
// y se quita de ella: antes de que la lean los demás)
document.write('<script src="' +
    document.currentScript.src.replace(/[^/]*$/, 'itinera.js') + '"><\/script>');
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
// Los scripts PROPIOS de este libro (libro.toml, [web] scripts: rutas desde la raíz; p. ej. los widgets de otro
// proyecto), tras los del sistema y antes de markdeep, en todas las páginas. Vacío en un libro que no los tiene.
(LIBRO.scripts || []).forEach(function (s) {
    document.write('<script src="' + document.currentScript.src.replace(/[^/]*$/, '../' + s) + '"><\/script>');
});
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
// que pase, a los 8 s (una página que falla no se queda en blanco), o a los 20 si MathJax ya ha llegado y está en ello.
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
    setTimeout(function () { if (!(window.MathJax && window.MathJax.version)) { descubrir(); } }, 8000);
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
    window.libroTrasDibujar.push(function () { trasLasFormulas(cuandoEsteTodo); });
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
// cuyo catálogo cambia los tiempos: 18-12-2026). Si markdeep-plus no la llama en 10 s, se carga igual.
((d,o,tema)=>{var hecho=false;window.libroCargarMarkdeep=()=>{if(hecho){return;}hecho=true;
// (si hay fórmulas, MathJax se va descargando ya: markdeep no lo pide hasta que ha dibujado el texto)
if(/\$|\\\(|\\begin\{/.test(d.body?d.body.textContent:'')){['tex-chtml','input/tex/extensions/mathtools','input/tex/extensions/boldsymbol','input/tex/extensions/color','input/tex/extensions/cancel','input/tex/extensions/enclose'].forEach((f)=>{
d.head.appendChild(Object.assign(d.createElement('link'),{rel:'preload',as:'script',href:'https://cdn.jsdelivr.net/npm/mathjax@3/es5/'+f+'.js'}));});}
d.head.appendChild(((m)=>{m.dataset.theme=tema;return m;})(Object.assign(d.createElement('script'),{src:o.find((e)=>e.markdeepPath)?.markdeepPath??tema.replace(/[^/]*$/,'markdeep2.min.js')})));};
setTimeout(window.libroCargarMarkdeep,10000);})(document,window.markdeepOptions,document.currentScript.src);
