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
