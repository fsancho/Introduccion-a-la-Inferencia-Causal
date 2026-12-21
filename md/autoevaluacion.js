/* =====================================================================
   autoevaluacion.js — «¿Lo has entendido?»: preguntas de autoevaluación al final de cada sección
   (lo carga md/tema.js en todas las páginas; PLAN_ASISTENTE.md, fase 5)

   Las preguntas están junto a la página (index.html → index.preguntas.js, window.LIBRO_PREGUNTAS =
   {secciones: {ancla: [pregunta, ...]}}), las escribe herramientas/asistente/preguntas.jl y solo lleva las
   REVISADAS por el autor. Tras dibujar la página, al final de cada sección que tiene preguntas (justo antes del
   encabezado siguiente) pone un recuadro plegable. Tres tipos:
     - opcion:   cuatro botones; al elegir, se marca la correcta y se explica por qué (y qué error refleja la elegida);
     - codigo:   lo mismo, con un fragmento de Julia («¿qué devuelve?»);
     - numerica: una casilla (admite coma decimal) con su tolerancia; tras un fallo, se puede ver la solución.
   Cada explicación enlaza al principio de la sección («Repasa la sección»). Lo acertado se recuerda en el almacén del
   lector (md/almacen.js, con sus copias: «📓 Mi cuaderno»), para mostrar «2 de 3» en el recuadro.

   MODO AUTOR (?autor en la dirección; ?autor=0 lo quita; se recuerda, igual que en el mapa): carga además el
   BORRADOR (herramientas/asistente/preguntas/<carpeta>.js, que no se publica) y muestra todas, con su estado
   (revisada o no, comprobada, dudosa, fallo) y la nota de la comprobación automática.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var RAIZ = new URL('../', document.currentScript.src).href;       // la raíz del libro
    var AQUI = new URL('./', document.currentScript.src).href;        // md/

    var hecho = false;
    trasDibujar(function () {
        if (hecho) { return; }
        hecho = true;
        // (lo guardado, también lo que el almacén recupere de una copia si este navegador empieza vacío)
        if (window.libroAlmacen) { window.libroAlmacen.listo.then(empezar); } else { empezar(); }
    });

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

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function guardado(clave, defecto) {
        try { var v = localStorage.getItem(clave); return v === null ? defecto : JSON.parse(v); } catch (e) { return defecto; }
    }
    function guardar(clave, valor) {
        try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* sin almacenamiento */ }
    }

    // ¿Modo autor? (?autor lo activa, ?autor=0 lo quita; se recuerda en este navegador)
    function modoAutor() {
        try {
            var q = new URLSearchParams(location.search);
            if (q.has('autor')) { localStorage.setItem('libro-autor', q.get('autor') === '0' ? '0' : '1'); }
            return localStorage.getItem('libro-autor') === '1';
        } catch (e) { return false; }
    }

    function cargarScript(src) {
        return new Promise(function (ok, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = ok; s.onerror = mal;
            document.head.appendChild(s);
        });
    }

    // La carpeta de la página dentro de Temas/ (Temas/<carpeta>/index.html), o null
    function carpetaDeLaPagina() {
        var ruta = location.href.split(/[?#]/)[0];
        if (ruta.indexOf(RAIZ) !== 0) { return null; }
        // (la portada enlaza la carpeta, «Temas/X/», sin index.html)
        var m = /^Temas\/([^/]+)\/(index\.html?)?$/.exec(decodeURIComponent(ruta.slice(RAIZ.length)) || '');
        return m ? m[1] : null;
    }

    // ---------------------------------------------------------------- cargar las preguntas de un capítulo
    // Las preguntas publicadas (Temas/<carpeta>/index.preguntas.js) y, en modo autor, el borrador. Todas asignan la misma
    // variable global, así que se cargan de una en una (cola). Devuelve {ancla: {preguntas, desfasada}} y si es borrador.
    var cola = Promise.resolve();
    var V = '?v=' + encodeURIComponent(document.lastModified);
    function cargarCarpeta(carpeta, autor) {
        var trabajo = cola.then(function () {
            window.LIBRO_PREGUNTAS = undefined; window.LIBRO_PREGUNTAS_BORRADOR = undefined;
            var url = autor ? RAIZ + 'herramientas/asistente/preguntas/' + encodeURIComponent(carpeta) + '.js'
                            : RAIZ + 'Temas/' + encodeURIComponent(carpeta) + '/index.preguntas.js';
            return cargarScript(url + V).then(function () {
                var d = autor ? window.LIBRO_PREGUNTAS_BORRADOR : window.LIBRO_PREGUNTAS;
                if (!d || !d.secciones) { return null; }
                var secciones = {};
                Object.keys(d.secciones).forEach(function (ancla) {
                    var s = d.secciones[ancla];        // (publicas: lista; borrador: {titulo, desfasada, preguntas})
                    secciones[ancla] = Array.isArray(s) ? {preguntas: s, desfasada: false} : {preguntas: s.preguntas || [], desfasada: !!s.desfasada};
                });
                return {secciones: secciones, borrador: autor};
            }, function () {
                // (sin borrador, p. ej. en la web publicada: las publicadas)
                return autor ? cargarCarpetaYa(carpeta) : null;
            });
        });
        cola = trabajo.catch(function () {});
        return trabajo;
    }
    function cargarCarpetaYa(carpeta) {
        window.LIBRO_PREGUNTAS = undefined;
        return cargarScript(RAIZ + 'Temas/' + encodeURIComponent(carpeta) + '/index.preguntas.js' + V).then(function () {
            var d = window.LIBRO_PREGUNTAS;
            if (!d || !d.secciones) { return null; }
            var secciones = {};
            Object.keys(d.secciones).forEach(function (a) { secciones[a] = {preguntas: d.secciones[a], desfasada: false}; });
            return {secciones: secciones, borrador: false};
        }, function () { return null; });
    }

    var estiloPuesto = false;
    function ponerEstilo() {
        if (estiloPuesto) { return; }
        estiloPuesto = true;
        var link = document.createElement('link');
        link.rel = 'stylesheet'; link.href = AQUI + 'autoevaluacion.css';
        document.head.appendChild(link);
    }

    // El progreso (lo acertado) se guarda por capítulo: el mismo en la página del capítulo y en los cursos
    // (en el almacén del lector, md/almacen.js: módulo 'autoevaluacion', {carpeta: {id: true|false}}, con sus copias;
    // sin él, en localStorage, como antes)
    var almacen = window.libroAlmacen;
    var progresos = {};
    function progresoDe(carpeta) {
        if (!progresos[carpeta]) {
            progresos[carpeta] = {carpeta: carpeta, datos: almacen ? (almacen.leer('autoevaluacion', {})[carpeta] || {})
                                                                  : guardado('autoevaluacion:' + carpeta, {})};
        }
        return progresos[carpeta];
    }
    function guardarProgreso(p) {
        if (!almacen) { guardar('autoevaluacion:' + p.carpeta, p.datos); return; }
        var todo = almacen.leer('autoevaluacion', {});
        todo[p.carpeta] = p.datos;
        almacen.guardar('autoevaluacion', todo);
    }
    if (almacen) {
        // dos copias (este navegador y una recuperada): lo acertado en cualquiera de las dos queda acertado
        almacen.fusion('autoevaluacion', function (a, b) {
            Object.keys(b || {}).forEach(function (c) {
                a[c] = a[c] || {};
                Object.keys(b[c] || {}).forEach(function (id) {
                    if (a[c][id] !== true && (b[c][id] === true || !(id in a[c]))) { a[c][id] = b[c][id]; }
                });
            });
            return a;
        });
        almacen.describir('autoevaluacion', function (todo) {
            var n = 0, caps = 0;
            Object.keys(todo || {}).forEach(function (c) {
                var k = Object.keys(todo[c] || {}).filter(function (id) { return todo[c][id] === true; }).length;
                n += k; if (k) { caps++; }
            });
            return n ? tn(n, '{n} pregunta acertada en «¿Lo has entendido?»', '{n} preguntas acertadas en «¿Lo has entendido?»') +
                       ' (' + tn(caps, '{n} capítulo', '{n} capítulos') + ')' : '';
        });
        // lo recuperado de una copia (o lo de otra pestaña), en los recuadros ya puestos
        almacen.alCambiar(function (modulo) {
            if (modulo !== 'autoevaluacion' && modulo !== '*') { return; }
            var todo = almacen.leer('autoevaluacion', {});
            Object.keys(progresos).forEach(function (c) {
                var d = progresos[c].datos;
                Object.keys(d).forEach(function (k) { delete d[k]; });
                Object.assign(d, todo[c] || {});
            });
        });
    }

    function empezar() {
        var autor = modoAutor();
        var carpeta = carpetaDeLaPagina();
        if (carpeta) { empezarCapitulo(carpeta, autor); return; }
        // Un curso de itinerario (Mapa/curso.html, de Mapa/curso.js) marca dónde van las preguntas
        if (document.querySelector('.autoeval-sitio, .autoeval-concepto')) { empezarCurso(autor); }
    }

    // La página de un capítulo: un recuadro al final de cada sección que tiene preguntas
    function empezarCapitulo(carpeta, autor) {
        cargarCarpeta(carpeta, autor).then(function (datos) {
            if (!datos) { return; }
            ponerEstilo();
            Object.keys(datos.secciones).forEach(function (ancla) {
                var s = datos.secciones[ancla];
                if (!s.preguntas.length) { return; }
                var p = puntoDeInsercion(ancla);
                if (!p) { console.warn('autoevaluacion: no encuentro la sección', ancla); return; }
                var caja = crearCaja(s.preguntas, {
                    titulo: t('¿Lo has entendido?'), autor: datos.borrador, desfasada: s.desfasada,
                    progreso: progresoDe(carpeta), repaso: function () { return '#' + ancla; },
                    ancla: function () { return ancla; }
                });
                p.padre.insertBefore(caja, p.antes);
            });
            dibujarFormulas(document.querySelectorAll('.autoeval'));
        });
    }

    // Un curso de itinerario: tras cada sección, sus preguntas («¿Lo has entendido?»); en cada concepto de «Antes de
    // seguir», hasta dos preguntas de ese concepto («¿Lo recuerdas?»). Las de cada capítulo, cargadas una vez.
    var MAX_RECUERDO = 2;
    function empezarCurso(autor) {
        var sitios = Array.prototype.slice.call(document.querySelectorAll('.autoeval-sitio'));
        var conceptos = Array.prototype.slice.call(document.querySelectorAll('.autoeval-concepto'));
        var carpetaDe = function (el) { return (el.getAttribute('data-pagina') || '').split('/')[0]; };
        var carpetas = [];
        sitios.concat(conceptos).forEach(function (el) { var c = carpetaDe(el); if (c && carpetas.indexOf(c) < 0) { carpetas.push(c); } });
        var cargas = {};
        carpetas.forEach(function (c) { cargas[c] = cargarCarpeta(c, autor); });
        var capitulo = function (c, ancla) { return RAIZ + 'Temas/' + c + '/index.html#' + ancla; };

        sitios.forEach(function (sitio) {
            var c = carpetaDe(sitio);
            cargas[c].then(function (datos) {
                if (!datos) { sitio.remove(); return; }
                var anclas = (sitio.getAttribute('data-anclas') || '').split(/\s+/).filter(Boolean);
                var preguntas = [], desfasada = false, deAncla = {};
                anclas.forEach(function (a) {
                    var s = datos.secciones[a];
                    if (!s) { return; }
                    desfasada = desfasada || s.desfasada;
                    s.preguntas.forEach(function (q) { preguntas.push(q); deAncla[q.id] = a; });
                });
                if (!preguntas.length) { sitio.remove(); return; }
                ponerEstilo();
                // «Repasa la sección»: al principio de la sección en este mismo curso
                var seccion = sitio.closest('section');
                var objetivo = seccion && seccion.querySelector('a.target[name]');
                var aqui = objetivo ? '#' + objetivo.getAttribute('name') : null;
                sitio.replaceWith(crearCaja(preguntas, {
                    titulo: t('¿Lo has entendido?'), autor: datos.borrador, desfasada: desfasada, progreso: progresoDe(c),
                    repaso: function (q) { return aqui || capitulo(c, deAncla[q.id]); }, ancla: function (q) { return deAncla[q.id]; }
                }));
                dibujarFormulas(document.querySelectorAll('.autoeval'));
            });
        });

        conceptos.forEach(function (marca) {
            var c = carpetaDe(marca), id = marca.getAttribute('data-concepto');
            cargas[c].then(function (datos) {
                if (!datos) { marca.remove(); return; }
                var elegidas = [], deAncla = {};
                Object.keys(datos.secciones).forEach(function (a) {
                    datos.secciones[a].preguntas.forEach(function (q) {
                        if ((q.conceptos || []).indexOf(id) >= 0) { elegidas.push(q); deAncla[q.id] = a; }
                    });
                });
                if (!elegidas.length) { marca.remove(); return; }
                // primero las de «recordar» y «aplicar» (lo mínimo para seguir), luego las demás
                var orden = {recordar: 0, aplicar: 1, analizar: 2};
                elegidas.sort(function (x, y) { return (orden[x.nivel] || 1) - (orden[y.nivel] || 1); });
                ponerEstilo();
                var caja = crearCaja(elegidas.slice(0, MAX_RECUERDO), {
                    titulo: t('¿Lo recuerdas?'), mini: true, autor: datos.borrador, progreso: progresoDe(c),
                    repaso: function (q) { return capitulo(c, deAncla[q.id]); }, textoRepaso: t('↗ Repásalo en su capítulo'),
                    ancla: function (q) { return deAncla[q.id]; }
                });
                marca.replaceWith(caja);
                dibujarFormulas([caja]);
            });
        });
    }

    // ---------------------------------------------------------------- para otras páginas (el mapa de conceptos)
    // LibroAutoevaluacion.ponerConcepto(contenedor, pagina, id, max) añade al contenedor un recuadro «¿Lo entiendes?»
    // con hasta `max` preguntas del concepto `id` (de las de su capítulo, `pagina` = «Carpeta/index.html») y devuelve
    // una promesa con cuántas hay en total (0 = no añade nada). El contenedor necesita la clase «md» (los estilos).
    window.LibroAutoevaluacion = {
        ponerConcepto: function (contenedor, pagina, id, max) {
            var c = String(pagina || '').split('/')[0];
            if (!c) { return Promise.resolve(0); }
            var autor = modoAutor();
            return cargarCarpeta(c, autor).then(function (datos) {
                if (!datos) { return 0; }
                var elegidas = [], deAncla = {};
                Object.keys(datos.secciones).forEach(function (a) {
                    datos.secciones[a].preguntas.forEach(function (q) {
                        if ((q.conceptos || []).indexOf(id) >= 0) { elegidas.push(q); deAncla[q.id] = a; }
                    });
                });
                if (!elegidas.length || !contenedor.isConnected) { return elegidas.length; }
                ponerEstilo();
                var caja = crearCaja(elegidas.slice(0, max || 3), {
                    titulo: t('¿Lo entiendes?'), mini: true, autor: datos.borrador, progreso: progresoDe(c),
                    repaso: function (q) { return RAIZ + 'Temas/' + c + '/index.html#' + deAncla[q.id]; },
                    textoRepaso: t('↗ Repásalo en su capítulo'), ancla: function (q) { return deAncla[q.id]; }
                });
                contenedor.appendChild(caja);
                caja.addEventListener('toggle', function () { if (caja.open) { dibujarFormulas([caja]); } });
                return elegidas.length;
            });
        },
        // Para el repaso espaciado (md/repaso.js): las preguntas PUBLICADAS de un capítulo ({ancla: [pregunta]}, o null)
        // y una pregunta suelta, que apunta lo acertado como las demás y avisa con alResponder(acierto)
        preguntas: function (carpeta) {
            return cargarCarpeta(carpeta, false).then(function (d) {
                if (!d) { return null; }
                var r = {};
                Object.keys(d.secciones).forEach(function (a) { r[a] = d.secciones[a].preguntas; });
                return r;
            });
        },
        pregunta: function (q, carpeta, ancla, alResponder) {
            ponerEstilo();
            var p = progresoDe(carpeta);
            var el = pregunta(q, 0, RAIZ + 'Temas/' + carpeta + '/index.html#' + ancla, t('↗ Repásalo en su capítulo'), false, function (acierto) {
                if (acierto) { p.datos[q.id] = true; } else if (p.datos[q.id] !== true) { p.datos[q.id] = false; }
                guardarProgreso(p);
                alResponder(acierto);
            });
            return el;
        },
        formulas: function (nodos) { dibujarFormulas(nodos); }
    };

    // ---------------------------------------------------------------- dónde va el recuadro
    // El ancla de una sección es un <a class="target" name="…"> justo antes de su encabezado; el recuadro va al final
    // de la sección: antes del siguiente encabezado (con su ancla), o al final del contenedor.
    function puntoDeInsercion(ancla) {
        var objetivo = null;
        document.querySelectorAll('a.target[name], a[name]').forEach(function (a) {
            if (!objetivo && a.getAttribute('name') === ancla) { objetivo = a; }
        });
        if (!objetivo) { return null; }
        var h = objetivo.nextElementSibling;
        if (!h || !/^H[1-6]$/.test(h.tagName)) { h = objetivo.parentElement && /^H[1-6]$/.test(objetivo.parentElement.tagName) ? objetivo.parentElement : objetivo; }
        var n = h.nextElementSibling;
        while (n) {
            // markdeep 2 envuelve cada sección en un <section>: si la sección tiene subsecciones, el recuadro va antes de
            // la primera (el texto propio acaba ahí); si no, al final de su <section>
            if (n.tagName === 'SECTION') { return {padre: n.parentElement, antes: n, encabezado: h}; }
            if (/^H[1-4]$/.test(n.tagName)) {
                var antes = n.previousElementSibling;
                return {padre: n.parentElement, antes: antes && antes.matches('a.target') ? antes : n, encabezado: h};
            }
            if (n.matches('a.target') && n.nextElementSibling && /^H[1-4]$/.test(n.nextElementSibling.tagName)) {
                return {padre: n.parentElement, antes: n, encabezado: h};
            }
            n = n.nextElementSibling;
        }
        return {padre: h.parentElement, antes: null, encabezado: h};
    }

    // ---------------------------------------------------------------- el recuadro
    // o = {titulo, mini, autor, desfasada, progreso: {carpeta, datos}, repaso: q → href, textoRepaso, ancla: q → su sección}
    function crearCaja(preguntas, o) {
        var progreso = o.progreso.datos;
        var caja = document.createElement('details');
        caja.className = 'autoeval' + (o.mini ? ' autoeval-mini' : '');
        var resumen = document.createElement('summary');
        caja.appendChild(resumen);
        if (o.autor && o.desfasada) {
            caja.appendChild(nodo('<p class="autoeval-autor">' + t('⚠ Sección cambiada desde que se generaron: preguntas DESFASADAS.') + '</p>'));
        }
        function actualizarResumen() {
            var bien = preguntas.filter(function (q) { return progreso[q.id] === true; }).length;
            resumen.innerHTML = '<span class="autoeval-titulo">' + esc(o.titulo) + '</span> ' +
                '<span class="autoeval-cuenta">' + tn(preguntas.length, '{n} pregunta', '{n} preguntas') +
                (bien ? ' · ' + (bien === preguntas.length ? (preguntas.length > 1 ? t('✓ todas acertadas') : t('✓ acertada')) : tn(bien, '{n} acertada', '{n} acertadas')) : '') +
                '</span>';
        }
        actualizarResumen();
        preguntas.forEach(function (q, i) {
            caja.appendChild(pregunta(q, i, o.repaso(q), o.textoRepaso, o.autor, function (acierto) {
                if (acierto) { progreso[q.id] = true; } else if (progreso[q.id] !== true) { progreso[q.id] = false; }
                guardarProgreso(o.progreso);
                actualizarResumen();
                // (la pregunta entra en el repaso espaciado del lector —md/repaso.js—; las del borrador, no)
                if (!o.autor && window.libroRepaso && o.ancla) { window.libroRepaso.respondida(o.progreso.carpeta, o.ancla(q), q.id, acierto); }
            }));
        });
        return caja;
    }

    function nodo(html) {
        var d = document.createElement('div');
        d.innerHTML = html;
        return d.firstElementChild;
    }

    // Texto con un Markdown mínimo: `código`, **negrita**, *cursiva*, fórmulas $…$ y $$…$$ (para MathJax: \( \), \[ \])
    function texto(tx) {
        var guardadas = [];
        function aparte(s) { guardadas.push(s); return '\u0000' + (guardadas.length - 1) + '\u0000'; }
        var h = String(tx || '');
        h = h.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, function (_, c) { return aparte('<pre class="autoeval-codigo">' + esc(c.replace(/\s+$/, '')) + '</pre>'); });
        h = h.replace(/`([^`\n]+)`/g, function (_, c) { return aparte('<code>' + esc(c) + '</code>'); });
        h = h.replace(/\$\$([\s\S]+?)\$\$/g, function (_, m) { return aparte('\\[' + esc(m) + '\\]'); });
        h = h.replace(/\$([^$\n]+?)\$/g, function (_, m) { return aparte('\\(' + esc(m) + '\\)'); });
        h = esc(h).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
        h = h.replace(/\u0000(\d+)\u0000/g, function (_, k) { return guardadas[+k]; });
        return h.split(/\n{2,}/).map(function (p) {
            return /^<pre/.test(p) ? p : '<p>' + p.replace(/\n/g, '<br>') + '</p>';
        }).join('');
    }

    // (el separador decimal del idioma del códice: «,» en español, «.» en inglés)
    var COMA_DECIMAL = (1.5).toLocaleString(I18N ? I18N.codigo : 'es').indexOf(',') >= 0;
    function numero(s) {
        var tx = String(s).trim().replace(/\s/g, '');
        // (con punto decimal, «1,000» o «12,345.6» llevan comas de MILES: se quitan; una coma suelta, «3,14», se toma
        //  como decimal, por si el lector la usa)
        if (!COMA_DECIMAL && /^[-+]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(tx)) { tx = tx.replace(/,/g, ''); }
        tx = tx.replace(',', '.');
        return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(tx) ? parseFloat(tx) : NaN;
    }
    function conComa(x) {
        // (con el separador decimal del idioma del códice: coma en español)
        return (Math.round(x * 1e6) / 1e6).toLocaleString(I18N ? I18N.codigo : 'es', {maximumFractionDigits: 6, useGrouping: false});
    }

    var ETIQUETAS_ESTADO = {ok: t('✔ comprobada'), dudosa: t('⚠ dudosa'), fallo: t('✗ fallo')};
    // (el tipo y el nivel de una pregunta se guardan con su nombre en español; al autor, en su idioma)
    var TIPOS = {opcion: t('opción múltiple'), numerica: t('numérica'), codigo: t('de código')};
    var NIVELES = {recordar: t('recordar'), comprender: t('comprender'), aplicar: t('aplicar'), analizar: t('analizar'),
                   evaluar: t('evaluar'), crear: t('crear')};

    function pregunta(q, i, repasoHref, textoRepaso, autor, alResponder) {
        var div = document.createElement('div');
        div.className = 'autoeval-pregunta';
        var html = '<div class="autoeval-enunciado"><span class="autoeval-num">' + (i + 1) + '.</span>' + texto(q.enunciado) + '</div>';
        if (q.codigo) { html += '<pre class="autoeval-codigo">' + esc(q.codigo) + '</pre>'; }
        if (autor) {
            html += '<div class="autoeval-autor">' +
                '<span class="autoeval-estado ' + esc(q.comprobacion_estado || '') + '">' + esc(ETIQUETAS_ESTADO[q.comprobacion_estado] || q.comprobacion_estado || '') + '</span> ' +
                (q.revisado ? '<span class="autoeval-revisada">' + t('revisada') + '</span> ' : '<span class="autoeval-sin-revisar">' + t('sin revisar') + '</span> ') +
                esc(TIPOS[q.tipo] || q.tipo) + (q.nivel ? ' · ' + esc(NIVELES[q.nivel] || q.nivel) : '') + (q.reparada ? ' · ' + t('reparada') : '') +
                (q.conceptos && q.conceptos.length ? ' · ' + esc(q.conceptos.join(', ')) : '') +
                (q.comprobacion_nota ? '<br>' + esc(q.comprobacion_nota) : '') + '</div>';
        }
        div.innerHTML = html;
        var explicacion = document.createElement('div');
        explicacion.className = 'autoeval-explicacion';
        explicacion.hidden = true;
        var externo = !/^#/.test(repasoHref);
        var repasar = '<p class="autoeval-repasar"><a href="' + esc(repasoHref) + '"' + (externo ? ' target="_blank" rel="noopener"' : '') + '>' +
            esc(textoRepaso || (externo ? t('↗ Repasa la sección en su capítulo') : t('↑ Repasa la sección'))) + '</a></p>';

        function explicar(acierto, extra) {
            explicacion.innerHTML = '<p class="autoeval-veredicto ' + (acierto ? 'bien' : 'mal') + '">' +
                (acierto ? t('✓ Correcto.') : t('✗ No es correcto.')) + '</p>' + (extra || '') + texto(q.explicacion) + (acierto ? '' : repasar);
            explicacion.hidden = false;
            dibujarFormulas([explicacion]);
        }

        if (q.tipo === 'numerica') {
            var fila = nodo('<div class="autoeval-numerica"><input type="text" inputmode="decimal" placeholder="' + t('Tu respuesta') + '" aria-label="' + t('Tu respuesta') + '">' +
                '<button type="button">' + t('Comprobar') + '</button> <button type="button" class="autoeval-ver" hidden>' + t('Ver la solución') + '</button></div>');
            var entrada = fila.querySelector('input'), boton = fila.querySelectorAll('button')[0], ver = fila.querySelectorAll('button')[1];
            var comprobar = function () {
                var x = numero(entrada.value);
                if (isNaN(x)) { entrada.classList.add('mal'); return; }
                var acierto = Math.abs(x - q.respuesta) <= (q.tolerancia || 1e-6) + 1e-12;
                entrada.classList.toggle('bien', acierto); entrada.classList.toggle('mal', !acierto);
                if (acierto) { explicar(true, '<p>' + t('La respuesta es <strong>{respuesta}</strong>.', {respuesta: conComa(q.respuesta)}) + '</p>'); }
                else { explicacion.hidden = true; ver.hidden = false; }
                alResponder(acierto);
            };
            boton.addEventListener('click', comprobar);
            entrada.addEventListener('keydown', function (e) { if (e.key === 'Enter') { comprobar(); } });
            ver.addEventListener('click', function () {
                explicar(false, '<p>' + t('La respuesta es <strong>{respuesta}</strong>.', {respuesta: conComa(q.respuesta)}) + '</p>');
                ver.hidden = true;
            });
            div.appendChild(fila);
        } else {
            var lista = document.createElement('div');
            lista.className = 'autoeval-opciones';
            (q.opciones || []).forEach(function (o, k) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'autoeval-opcion';
                // (el texto, en un solo elemento: el botón es flex y si no cada trozo y cada fórmula serían una columna)
                b.innerHTML = '<span class="autoeval-letra">' + 'ABCD'[k] + '</span><span class="autoeval-texto">' +
                    (q.tipo === 'codigo' ? '<code>' + esc(o) + '</code>' : texto(o).replace(/^<p>|<\/p>$/g, '')) + '</span>';
                b.addEventListener('click', function () {
                    var acierto = k + 1 === q.correcta;
                    lista.querySelectorAll('button').forEach(function (x, j) {
                        x.classList.remove('bien', 'mal', 'elegida');
                        if (j + 1 === q.correcta) { x.classList.add('bien'); }
                    });
                    b.classList.add('elegida');
                    if (!acierto) { b.classList.add('mal'); }
                    var err = !acierto && q.errores && q.errores[k] ? '<p class="autoeval-error"><strong>' + 'ABCD'[k] + ':</strong> ' +
                        texto(q.errores[k]).replace(/^<p>|<\/p>$/g, '') + '</p>' : '';
                    explicar(acierto, err);
                    alResponder(acierto);
                });
                lista.appendChild(b);
            });
            div.appendChild(lista);
        }
        div.appendChild(explicacion);
        return div;
    }

    // ---------------------------------------------------------------- fórmulas
    var mathjax = null;
    function conMathJax() {
        if (window.MathJax && MathJax.typesetPromise) { return Promise.resolve(); }
        if (mathjax) { return mathjax; }
        mathjax = new Promise(function (ok, mal) {
            // Solo se carga si NADIE lo ha pedido: si markdeep ya ha puesto su configuración (window.MathJax sin
            // startup) o su <script>, está en camino y basta con esperarlo. Cargarlo dos veces rompía MathJax
            // («Cannot set property Package…») y las extensiones que carga solo (\boldsymbol, \color) salían en rojo.
            if (!window.MathJax && !document.querySelector('script[src*="mathjax"]')) {
                window.MathJax = {loader: {load: ['input/tex', 'output/chtml', '[tex]/mathtools', '[tex]/boldsymbol', '[tex]/color', '[tex]/cancel']},
                                  tex: {packages: {'[+]': ['mathtools', 'boldsymbol', 'color', 'cancel']}, tags: 'ams'}};
                var s = document.createElement('script');
                s.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-chtml.js';     // el mismo que markdeep
                s.onerror = mal;
                document.head.appendChild(s);
            }
            (function esperar() {
                if (window.MathJax && MathJax.startup && MathJax.startup.promise) { MathJax.startup.promise.then(ok, mal); }
                else { setTimeout(esperar, 100); }
            })();
        });
        return mathjax;
    }
    // Las fórmulas de lo que se añade a la página, EN COLA: MathJax 3 no admite dos typesetPromise a la vez (con la
    // red lenta o la página aún dibujándose, el segundo dejaba las fórmulas en TeX: \(…\)). Cada uno se encadena a
    // MathJax.startup.promise, como recomienda MathJax, y si algo queda sin dibujar se reintenta una vez. La usan
    // también el repaso y el glosario (window.libroDibujarFormulas).
    function dibujarFormulas(nodos) {
        var lista = Array.prototype.slice.call(nodos || []).filter(Boolean);
        if (!lista.length) { return Promise.resolve(); }
        return conMathJax().then(function () { return encolar(lista); }).catch(function () {});
    }
    function encolar(lista) {
        var M = window.MathJax;
        var vivos = function () { return lista.filter(function (n) { return n.isConnected; }); };
        var hacer = function () { var v = vivos(); return v.length ? M.typesetPromise(v) : null; };
        var sinDibujar = function () { return vivos().some(function (n) { return /\\\(|\\\[/.test(n.textContent); }); };
        var p = (M.startup && M.startup.promise ? M.startup.promise : Promise.resolve())
            .then(hacer)
            .then(function () { if (sinDibujar()) { return new Promise(function (r) { setTimeout(r, 300); }).then(hacer); } })
            .catch(function (e) { console.warn('MathJax:', e); });
        if (M.startup) { M.startup.promise = p; }
        return p;
    }
    window.libroDibujarFormulas = dibujarFormulas;
})();
