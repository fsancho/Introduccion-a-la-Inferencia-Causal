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
