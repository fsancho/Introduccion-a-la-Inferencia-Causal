/* =====================================================================
   repaso.js — EL REPASO ESPACIADO (PLAN.md §10.5). Lo carga md/tema.js en las páginas del códice.

   Tarjetas de dos clases:
     - un CONCEPTO del mapa (Mapa/conceptos.js): delante, su nombre («¿qué es?, ¿qué hace falta antes?»); detrás, su
       descripción, sus requisitos con su porqué y los enlaces a donde se explica y al mapa. El lector dice si lo sabía;
     - una PREGUNTA de autoevaluación publicada (las revisadas por el autor: Temas/<carpeta>/index.preguntas.js, que
       pinta md/autoevaluacion.js): la contesta, y acertar o no decide.
   El lector elige qué capítulos repasa (los que ya ha leído): sus conceptos y sus preguntas entran poco a poco, unas
   pocas NUEVAS cada día; las preguntas que contesta en «¿Lo has entendido?» entran solas. Cada tarjeta vuelve cuando
   está a punto de olvidarse (cajas de Leitner): si se recuerda, cada vez más tarde (2 días, 4, 8… hasta 128); si no,
   al día siguiente (y otra vez al final de la sesión). Con un CURSO (md/cursos.js lo apunta en sessionStorage), solo
   sus capítulos, sin las secciones que quita.

   Lo guarda el almacén del lector (md/almacen.js), módulo 'repaso':
     {capitulos: {carpeta: {si, cuando}},
      tarjetas: {'c:<concepto>' | 'p:<carpeta>/<pregunta>': {carpeta, ancla, caja, proxima, alta, ultima, veces}}}
   (fechas: proxima y alta, «AAAA-MM-DD» del lector; ultima, ISO). Al juntar dos copias, de cada tarjeta y de cada
   capítulo, lo más reciente.

   El botón «Repaso» de la barra del lector dice cuántas tocan hoy. API: window.libroRepaso = {abrir, respondida}.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen;
    if (!A || window.PAGINA_DEL_SISTEMA) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var RAIZ = new URL('../', document.currentScript.src).href;
    var MODULO = 'repaso';
    var INTERVALOS = [1, 2, 4, 8, 16, 32, 64, 128];      // días hasta el siguiente repaso, según la caja
    var NUEVAS_POR_DIA = 10;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function conFormulas(s) {
        return String(s || '').split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/).map(function (p, i) {
            if (i % 2 === 0) { return esc(p).replace(/`([^`\n]+)`/g, '<code>$1</code>'); }
            return p.slice(0, 2) === '$$' ? '\\[' + esc(p.slice(2, -2)) + '\\]' : '\\(' + esc(p.slice(1, -1)) + '\\)';
        }).join('');
    }
    // (en la cola común de md/autoevaluacion.js, que además carga MathJax si la página no lo tiene: dos dibujos a la
    //  vez dejaban las fórmulas en TeX)
    function formulas(nodos) {
        if (window.libroDibujarFormulas) { return window.libroDibujarFormulas(nodos); }
        if (window.MathJax && MathJax.typesetPromise) { MathJax.typesetPromise(nodos).catch(function () {}); }
    }
    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.appendChild(s);
        });
    }
    function fecha(d) {
        d = d || new Date();
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    function dentroDe(dias) { var d = new Date(); d.setDate(d.getDate() + dias); return fecha(d); }
    function carpetaActual() {
        var aqui = location.href.split(/[?#]/)[0];
        if (aqui.indexOf(RAIZ) !== 0) { return null; }
        var m = /^Temas\/([^/]+)\//.exec(decodeURIComponent(aqui.slice(RAIZ.length)));
        return m ? m[1] : null;
    }

    // ── Lo guardado ─────────────────────────────────────────────────────────────
    function estado() {
        var o = A.leer(MODULO, {}) || {};
        o.tarjetas = o.tarjetas || {}; o.capitulos = o.capitulos || {};
        return o;
    }
    A.fusion(MODULO, function (a, b) {
        a = a || {}; b = b || {};
        var r = {tarjetas: Object.assign({}, a.tarjetas), capitulos: Object.assign({}, a.capitulos)};
        Object.keys(b.tarjetas || {}).forEach(function (k) {
            var x = r.tarjetas[k], y = b.tarjetas[k];
            if (!x || (y.ultima || '') > (x.ultima || '')) { r.tarjetas[k] = y; }
        });
        Object.keys(b.capitulos || {}).forEach(function (k) {
            var x = r.capitulos[k], y = b.capitulos[k];
            if (!x || (y.cuando || '') > (x.cuando || '')) { r.capitulos[k] = y; }
        });
        return r;
    });
    A.describir(MODULO, function (o) {
        var ts = Object.keys((o && o.tarjetas) || {});
        if (!ts.length) { return ''; }
        var hoy = fecha(), k = ts.filter(function (c) { return (o.tarjetas[c].proxima || '') <= hoy; }).length;
        return tn(ts.length, '{n} tarjeta en el repaso', '{n} tarjetas en el repaso') +
               (k ? ' (' + tn(k, '{n} para hoy', '{n} para hoy') + ')' : '');
    });

    /** Califica una tarjeta: nota 0 = no la recordaba, 1 = más o menos, 2 = la sabía. */
    function calificar(clave, carpeta, ancla, nota) {
        var o = estado(), hoy = fecha();
        var tj = o.tarjetas[clave] || {carpeta: carpeta, ancla: ancla, caja: 0, alta: hoy, veces: 0};
        tj.caja = nota === 2 ? Math.min((tj.veces ? tj.caja : 0) + 1, INTERVALOS.length - 1) : nota === 0 ? 0 : tj.caja;
        tj.proxima = dentroDe(INTERVALOS[tj.caja]);
        tj.ultima = new Date().toISOString();
        tj.veces = (tj.veces || 0) + 1;
        o.tarjetas[clave] = tj;
        A.guardar(MODULO, o);
        pintarBoton();
        return tj;
    }

    // ── El curso del lector (solo sus capítulos, sin las secciones que quita) ──
    function cursoActivo() {
        try { return JSON.parse(sessionStorage.getItem('libro-curso') || 'null'); } catch (e) { return null; }
    }
    var filtroP = null;
    /** Promesa de {curso, vale(carpeta, ancla)}, o null sin curso. */
    function filtroCurso() {
        var c = cursoActivo();
        if (!c || !c.id) { return Promise.resolve(null); }
        if (filtroP) { return filtroP; }
        var curso = window.LIBRO_CURSO && window.LIBRO_CURSO.id === c.id ? Promise.resolve(window.LIBRO_CURSO)
            : cargarScript(RAIZ + 'Cursos/' + encodeURIComponent(c.id) + '/curso.js').then(function () { return window.LIBRO_CURSO; }, function () { return null; });
        var libro = window.LIBRO_MANIFIESTO ? Promise.resolve(window.LIBRO_MANIFIESTO)
            : cargarScript(RAIZ + 'libro.js').then(function () { return window.LIBRO_MANIFIESTO; }, function () { return null; });
        filtroP = Promise.all([curso, libro]).then(function (r) {
            var C = r[0], M = r[1];
            if (!C || C.id !== c.id || !M) { return null; }
            var carpetaDe = {}, orden = [], sin = {};
            (M.unidades || []).forEach(function (u) { carpetaDe[u.id] = String(u.pagina || '').split('/')[1]; });
            (C.itinerario || []).forEach(function (g) {
                (g.unidades || []).forEach(function (id) { if (carpetaDe[id]) { orden.push(carpetaDe[id]); } });
            });
            Object.keys(C.sin_detalle || {}).forEach(function (id) {
                sin[carpetaDe[id]] = (C.sin_detalle[id] || []).map(function (q) { return q.ancla; });
            });
            return {
                curso: c, orden: orden,
                vale: function (carpeta, ancla) {
                    if (orden.indexOf(carpeta) < 0) { return false; }
                    return !(sin[carpeta] || []).some(function (a) { return ancla && (ancla === a || ancla.indexOf(a + '/') === 0); });
                }
            };
        });
        return filtroP;
    }

    // ── Los datos: los conceptos del mapa y las preguntas de cada capítulo ─────
    var datosP = null;
    function cargarDatos() {
        if (!datosP) {
            datosP = (window.MAPA_DATOS ? Promise.resolve() : cargarScript(RAIZ + 'Mapa/conceptos.js').catch(function () {})).then(function () {
                var M = window.MAPA_DATOS || {unidades: [], conceptos: []};
                var capitulos = [], deUnidad = {}, porId = {};
                (M.unidades || []).forEach(function (u) {
                    var carpeta = String(u.pagina || '').split('/')[0];
                    if (!carpeta) { return; }
                    var cap = {carpeta: carpeta, titulo: u.titulo, numero: u.numero, conceptos: []};
                    capitulos.push(cap); deUnidad[u.id] = cap;
                });
                (M.conceptos || []).forEach(function (c) {
                    porId[c.id] = c;
                    var d = c.definido_en || {}, cap = deUnidad[d.unidad || c.unidad];
                    if (cap) { cap.conceptos.push(c); c._carpeta = cap.carpeta; c._ancla = d.ancla || ''; }
                });
                var porCarpeta = {};
                capitulos.forEach(function (c) { porCarpeta[c.carpeta] = c; });
                return {capitulos: capitulos, porCarpeta: porCarpeta, concepto: porId};
            });
        }
        return datosP;
    }
    var preguntasDe = {};
    function cargarPreguntas(carpeta) {
        if (!preguntasDe[carpeta]) {
            var LA = window.LibroAutoevaluacion;
            preguntasDe[carpeta] = LA && LA.preguntas ? LA.preguntas(carpeta).catch(function () { return null; }) : Promise.resolve(null);
        }
        return preguntasDe[carpeta];
    }

    /** Las tarjetas de hoy: las que tocan (de la más atrasada a la más reciente) y unas pocas nuevas, en el orden del
        libro. Promesa de {tarjetas, nuevas, D, filtro}. */
    function sesionDeHoy() {
        return Promise.all([cargarDatos(), filtroCurso()]).then(function (r) {
            var D = r[0], F = r[1], o = estado(), hoy = fecha();
            var vale = function (carpeta, ancla) { return !F || F.vale(carpeta, ancla); };
            var elegidos = Object.keys(o.capitulos).filter(function (c) { return o.capitulos[c].si && D.porCarpeta[c] && vale(c); });
            var pendientes = Object.keys(o.tarjetas).filter(function (k) {
                var tj = o.tarjetas[k];
                return (tj.proxima || '') <= hoy && vale(tj.carpeta, tj.ancla);
            });
            var carpetas = elegidos.slice();
            pendientes.forEach(function (k) { var c = o.tarjetas[k].carpeta; if (k[0] === 'p' && carpetas.indexOf(c) < 0) { carpetas.push(c); } });
            return Promise.all(carpetas.map(function (c) { return cargarPreguntas(c).then(function (p) { return [c, p]; }); })).then(function (ps) {
                var pregunta = {};
                ps.forEach(function (x) {
                    Object.keys(x[1] || {}).forEach(function (a) {
                        x[1][a].forEach(function (q) { pregunta['p:' + x[0] + '/' + q.id] = {q: q, carpeta: x[0], ancla: a}; });
                    });
                });
                var tarjeta = function (k) {
                    if (k.slice(0, 2) === 'c:') {
                        var c = D.concepto[k.slice(2)];
                        return c && c._carpeta ? {clave: k, tipo: 'concepto', c: c, carpeta: c._carpeta, ancla: c._ancla} : null;
                    }
                    var p = pregunta[k];
                    return p ? {clave: k, tipo: 'pregunta', q: p.q, carpeta: p.carpeta, ancla: p.ancla} : null;
                };
                pendientes.sort(function (a, b) { return (o.tarjetas[a].proxima || '').localeCompare(o.tarjetas[b].proxima || ''); });
                var hoyTarjetas = pendientes.map(tarjeta).filter(Boolean);
                // (las que ya no existen —un concepto que el autor quitó del mapa, una pregunta rehecha—, fuera)
                var cargadas = {};
                ps.forEach(function (x) { if (x[1]) { cargadas[x[0]] = true; } });
                var huerfanas = pendientes.filter(function (k) {
                    return !tarjeta(k) && (k.slice(0, 2) === 'c:' ? !!window.MAPA_DATOS : cargadas[o.tarjetas[k].carpeta]);
                });
                if (huerfanas.length) {
                    huerfanas.forEach(function (k) { delete o.tarjetas[k]; });
                    A.guardar(MODULO, o);
                    pintarBoton();
                }
                // las nuevas: de los capítulos elegidos, en el orden del libro (en cada capítulo, sus conceptos y sus
                // preguntas intercaladas), hasta las que quedan hoy
                var altasHoy = Object.keys(o.tarjetas).filter(function (k) { return o.tarjetas[k].alta === hoy; }).length;
                var quedan = Math.max(0, NUEVAS_POR_DIA - altasHoy), nuevas = [];
                var orden = F ? F.orden : D.capitulos.map(function (c) { return c.carpeta; });
                orden.filter(function (c) { return elegidos.indexOf(c) >= 0; }).forEach(function (c) {
                    var cs = D.porCarpeta[c].conceptos.map(function (x) { return 'c:' + x.id; });
                    var qs = Object.keys(pregunta).filter(function (k) { return pregunta[k].carpeta === c; });
                    var claves = [];
                    for (var i = 0; i < Math.max(cs.length, qs.length); i++) {
                        if (i < cs.length) { claves.push(cs[i]); }
                        if (i < qs.length) { claves.push(qs[i]); }
                    }
                    claves.forEach(function (k) {
                        if (nuevas.length >= quedan || o.tarjetas[k]) { return; }
                        var x = tarjeta(k);
                        if (x && vale(x.carpeta, x.ancla)) { x.nueva = true; nuevas.push(x); }
                    });
                });
                return {tarjetas: hoyTarjetas.concat(nuevas), nuevas: nuevas.length, D: D, filtro: F, elegidos: elegidos};
            });
        });
    }

    // ── El botón de la barra ────────────────────────────────────────────────────
    var boton = null;
    function ponerEstilo() {
        [['md/notas.css', 'notas'], ['md/repaso.css', 'repaso']].forEach(function (x) {
            if (document.querySelector('link[href$="' + x[0] + '"]')) { return; }
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = RAIZ + x[0]; document.head.appendChild(l);
        });
    }
    function ponerBoton() {
        if (boton || !A.barra) { return; }
        ponerEstilo();
        boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'lector-boton repaso-boton';
        boton.addEventListener('click', abrir);
        A.barra().insertBefore(boton, A.barra().firstChild);
        pintarBoton();
    }
    function pintarBoton() {
        if (!boton) { return; }
        var o = estado(), hoy = fecha();
        filtroCurso().then(function (F) {
            var n = Object.keys(o.tarjetas).filter(function (k) {
                var tj = o.tarjetas[k];
                return (tj.proxima || '') <= hoy && (!F || F.vale(tj.carpeta, tj.ancla));
            }).length;
            boton.innerHTML = window.libroIcono('repaso') + '<span class="lector-texto">' + esc(t('Repaso')) + '</span>' + (n ? ' <span class="repaso-cuantas">' + n + '</span>' : '');
            boton.title = n ? tn(n, '{n} tarjeta para repasar hoy', '{n} tarjetas para repasar hoy') : t('Repaso espaciado de lo que has leído');
        });
    }
    A.alCambiar(function (modulo) {
        if (modulo === MODULO || modulo === '*') { pintarBoton(); if (dialogo && dialogo.open && vista === 'inicio') { pintarInicio(); } }
    });

    // ── El diálogo ──────────────────────────────────────────────────────────────
    var dialogo = null, vista = 'inicio', sesion = null, pos = 0, repetidas = {}, hechas = 0, mostrada = false;
    function abrir() {
        ponerEstilo();
        if (!dialogo) {
            dialogo = document.createElement('dialog');
            dialogo.className = 'notas-dialogo repaso-dialogo md';
            dialogo.addEventListener('click', alPulsar);
            dialogo.addEventListener('change', alCambiar);
            dialogo.addEventListener('keydown', alTeclear);
            document.body.appendChild(dialogo);
        }
        vista = 'inicio';
        pintarInicio();
        if (!dialogo.open) { dialogo.showModal(); }
    }
    function cabecera() {
        return '<button type="button" class="notas-cerrar" data-a="cerrar" title="' + esc(t('Cerrar')) + '">×</button>' +
               '<h2 class="notas-h">' + window.libroIcono('repaso') + esc(t('Repaso')) + '</h2>';
    }
    function pintarInicio() {
        dialogo.innerHTML = cabecera() + '<p class="repaso-hoy">' + esc(t('Preparando el repaso…')) + '</p>';
        sesionDeHoy().then(function (S) {
            if (vista !== 'inicio') { return; }
            sesion = S;
            var o = estado(), aqui = carpetaActual(), h = [cabecera()];
            if (S.filtro) {
                h.push('<p class="repaso-curso">' + esc(t('Del curso «{curso}»: solo sus capítulos.', {curso: S.filtro.curso.corto || S.filtro.curso.id})) + '</p>');
            }
            var n = S.tarjetas.length;
            if (n) {
                h.push('<p class="repaso-hoy">' + (S.nuevas
                    ? tn(n, 'Hoy te toca <strong>{n}</strong> tarjeta ({nuevas} nueva).', 'Hoy te tocan <strong>{n}</strong> tarjetas ({nuevas} nuevas).', {nuevas: S.nuevas})
                    : tn(n, 'Hoy te toca <strong>{n}</strong> tarjeta.', 'Hoy te tocan <strong>{n}</strong> tarjetas.')) + '</p>');
                h.push('<div class="notas-acciones"><button type="button" class="notas-principal" data-a="empezar">' + window.libroIcono('ejecutar') + esc(t('Empezar')) + '</button></div>');
            } else {
                var manana = Object.keys(o.tarjetas).filter(function (k) { return (o.tarjetas[k].proxima || '') <= dentroDe(1); }).length;
                h.push('<p class="repaso-hoy">' + esc(S.elegidos.length || Object.keys(o.tarjetas).length
                    ? t('Nada que repasar hoy.') + (manana ? ' ' + tn(manana, 'Mañana: {n} tarjeta.', 'Mañana: {n} tarjetas.') : '')
                    : t('Elige abajo los capítulos que ya has leído para empezar a repasarlos.')) + '</p>');
            }
            // los capítulos
            h.push('<h3>' + esc(t('Qué repasar')) + '</h3>');
            h.push('<p class="notas-nota repaso-explica">' + esc(tn(NUEVAS_POR_DIA,
                'Los capítulos que ya has leído: sus conceptos y sus preguntas entran en el repaso, {n} nueva cada día como mucho.',
                'Los capítulos que ya has leído: sus conceptos y sus preguntas entran en el repaso, {n} nuevas cada día como mucho.')) + '</p>');
            var orden = S.filtro ? S.filtro.orden.map(function (c) { return S.D.porCarpeta[c]; }).filter(Boolean) : S.D.capitulos;
            h.push('<div class="repaso-capitulos">');
            orden.forEach(function (cap) {
                var si = !!(o.capitulos[cap.carpeta] && o.capitulos[cap.carpeta].si);
                var enRepaso = Object.keys(o.tarjetas).filter(function (k) { return o.tarjetas[k].carpeta === cap.carpeta; }).length;
                var detalles = [tn(cap.conceptos.length, '{n} concepto', '{n} conceptos')];
                if (enRepaso) { detalles.push(tn(enRepaso, '{n} ya en el repaso', '{n} ya en el repaso')); }
                if (cap.carpeta === aqui) { detalles.push(t('este capítulo')); }
                h.push('<label class="repaso-capitulo' + (cap.carpeta === aqui ? ' aqui' : '') + '"><input type="checkbox" data-c="' + esc(cap.carpeta) + '"' + (si ? ' checked' : '') + '> ' +
                       (cap.numero ? '<span class="repaso-num">' + esc(cap.numero) + '</span> ' : '') + conFormulas(cap.titulo) +
                       ' <span class="repaso-detalle">(' + esc(detalles.join(' · ')) + ')</span></label>');
            });
            h.push('</div>');
            h.push('<p class="notas-nota">' + esc(t('Cada tarjeta vuelve cuando estás a punto de olvidarla: si la recuerdas, cada vez más tarde (a los 2 días, a los 4, a los 8…); si no, al día siguiente. Las preguntas que contestas en «¿Lo has entendido?» entran solas. Se guarda en tu cuaderno, con sus copias.')) + '</p>');
            dialogo.innerHTML = h.join('');
            formulas([dialogo]);
        });
    }
    function empezar() {
        vista = 'sesion'; pos = 0; repetidas = {}; hechas = 0;
        pintarTarjeta();
    }
    function pintarTarjeta() {
        if (!sesion || pos >= sesion.tarjetas.length) { return pintarFin(); }
        var x = sesion.tarjetas[pos], cap = sesion.D.porCarpeta[x.carpeta] || {titulo: x.carpeta};
        mostrada = false;
        var h = [cabecera()];
        h.push('<div class="repaso-progreso"><span style="width:' + Math.round(100 * pos / sesion.tarjetas.length) + '%"></span></div>');
        h.push('<p class="repaso-tipo">' + esc(x.tipo === 'concepto' ? t('Concepto') : t('Pregunta')) + ' · ' + conFormulas(cap.titulo) +
               (x.nueva ? ' · <span class="repaso-nueva">' + esc(t('nueva')) + '</span>' : '') +
               '<span class="repaso-cuenta">' + (pos + 1) + ' / ' + sesion.tarjetas.length + '</span></p>');
        h.push('<div class="repaso-tarjeta"></div>');
        dialogo.innerHTML = h.join('');
        var caja = dialogo.querySelector('.repaso-tarjeta');
        if (x.tipo === 'concepto') {
            caja.innerHTML = '<div class="repaso-nombre">' + conFormulas(x.c.nombre) + '</div>' +
                '<p class="repaso-pide">' + esc(t('¿Qué es? ¿Qué hace falta saber antes para entenderlo?')) + '</p>' +
                '<div class="notas-acciones"><button type="button" class="notas-principal" data-a="mostrar">' + esc(t('Ver la respuesta')) + '</button>' +
                '<span class="notas-pista">' + esc(t('Espacio')) + '</span></div>';
        } else {
            var LA = window.LibroAutoevaluacion;
            var el = LA.pregunta(x.q, x.carpeta, x.ancla, function (acierto) {
                if (caja.querySelector('[data-a="siguiente"]')) { return; }
                calificar(x.clave, x.carpeta, x.ancla, acierto ? 2 : 0);
                if (!acierto) { repetir(x); }
                hechas++;
                var b = document.createElement('div');
                b.className = 'notas-acciones';
                b.innerHTML = '<button type="button" class="notas-principal" data-a="siguiente">' + esc(t('Siguiente →')) + '</button>';
                caja.appendChild(b);
                b.querySelector('button').focus();
            });
            caja.appendChild(el);
        }
        formulas([dialogo.querySelector('.repaso-tipo'), caja]);
        var primero = caja.querySelector('button');
        if (primero) { primero.focus(); }
    }
    function mostrarRespuesta() {
        var x = sesion.tarjetas[pos], c = x.c, D = sesion.D;
        if (mostrada) { return; }
        mostrada = true;
        var h = ['<div class="repaso-nombre">' + conFormulas(c.nombre) + '</div>', '<div class="repaso-def">' + conFormulas(c.descripcion) + '</div>'];
        var req = (c.requisitos || []).filter(function (r) { return D.concepto[r.id]; });
        if (req.length) {
            h.push('<p class="repaso-antes">' + esc(t('Antes hace falta:')) + '</p><ul class="repaso-requisitos">');
            req.forEach(function (r) {
                h.push('<li><strong>' + conFormulas(D.concepto[r.id].nombre) + '</strong>' +
                       (r.fuerza === 'recomendable' ? ' <span class="repaso-detalle">(' + esc(t('recomendable')) + ')</span>' : '') +
                       (r.por_que ? ': ' + conFormulas(r.por_que) : '') + '</li>');
            });
            h.push('</ul>');
        }
        var donde = RAIZ + 'Temas/' + encodeURIComponent(x.carpeta) + '/index.html' + (x.ancla ? '#' + x.ancla : '');
        h.push('<p class="repaso-enlaces"><a href="' + esc(donde) + '" target="_blank" rel="noopener">' + esc(t('Dónde se explica')) + '</a>' +
               '<a href="' + esc(RAIZ + 'Mapa/index.html#c=' + encodeURIComponent(c.id)) + '" target="_blank" rel="noopener">' + esc(t('En el mapa')) + '</a></p>');
        h.push('<div class="notas-acciones repaso-notas">' +
               '<button type="button" data-a="nota" data-n="0">✗ ' + esc(t('No lo recordaba')) + '</button>' +
               '<button type="button" data-a="nota" data-n="1">≈ ' + esc(t('Más o menos')) + '</button>' +
               '<button type="button" class="notas-principal" data-a="nota" data-n="2">✓ ' + esc(t('Lo sabía')) + '</button>' +
               '<span class="notas-pista">1 · 2 · 3</span></div>');
        var caja = dialogo.querySelector('.repaso-tarjeta');
        caja.innerHTML = h.join('');
        formulas([caja]);
        caja.querySelector('[data-n="2"]').focus();
    }
    function repetir(x) {
        // (lo que no se recordaba vuelve una vez al final de la sesión)
        if (repetidas[x.clave]) { return; }
        repetidas[x.clave] = true;
        sesion.tarjetas.push(Object.assign({}, x, {nueva: false}));
    }
    function pintarFin() {
        vista = 'fin';
        var o = estado();
        var manana = Object.keys(o.tarjetas).filter(function (k) { return (o.tarjetas[k].proxima || '') <= dentroDe(1); }).length;
        dialogo.innerHTML = cabecera() +
            '<p class="repaso-fin">✓ ' + esc(tn(hechas, 'Hecho por hoy: {n} tarjeta.', 'Hecho por hoy: {n} tarjetas.')) + '</p>' +
            '<p>' + esc(manana ? tn(manana, 'Mañana te toca {n}.', 'Mañana te tocan {n}.') : t('Mañana no te toca ninguna.')) + '</p>' +
            '<div class="notas-acciones"><button type="button" data-a="inicio">' + esc(t('Volver')) + '</button>' +
            '<button type="button" class="notas-principal" data-a="cerrar">' + esc(t('Cerrar')) + '</button></div>';
        pintarBoton();
    }

    function alPulsar(ev) {
        if (ev.target === dialogo) { dialogo.close(); return; }       // (fuera del recuadro)
        var b = ev.target.closest('[data-a]');
        if (!b || b.tagName === 'INPUT') { return; }
        var a = b.getAttribute('data-a');
        if (a === 'cerrar') { dialogo.close(); }
        else if (a === 'empezar') { empezar(); }
        else if (a === 'mostrar') { mostrarRespuesta(); }
        else if (a === 'nota') { notaConcepto(+b.getAttribute('data-n')); }
        else if (a === 'siguiente') { pos++; pintarTarjeta(); }
        else if (a === 'inicio') { vista = 'inicio'; pintarInicio(); }
    }
    function notaConcepto(n) {
        var x = sesion.tarjetas[pos];
        calificar(x.clave, x.carpeta, x.ancla, n);
        if (n === 0) { repetir(x); }
        hechas++; pos++;
        pintarTarjeta();
    }
    function alCambiar(ev) {
        var c = ev.target.getAttribute && ev.target.getAttribute('data-c');
        if (!c) { return; }
        var o = estado();
        o.capitulos[c] = {si: ev.target.checked, cuando: new Date().toISOString()};
        A.guardar(MODULO, o);
        pintarInicio();
    }
    function alTeclear(ev) {
        if (vista !== 'sesion' || !sesion || ev.target.tagName === 'INPUT') { return; }
        var x = sesion.tarjetas[pos];
        if (!x || x.tipo !== 'concepto') { return; }
        if (!mostrada && (ev.key === ' ' || ev.key === 'Enter')) { ev.preventDefault(); mostrarRespuesta(); }
        else if (mostrada && /^[123]$/.test(ev.key)) { ev.preventDefault(); notaConcepto(+ev.key - 1); }
    }

    // Tras dibujar la página (y lo que el almacén recupere de una copia)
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
    })(function () { A.listo.then(ponerBoton); });

    window.libroRepaso = {
        abrir: abrir,
        /** Una pregunta contestada en «¿Lo has entendido?» (md/autoevaluacion.js): entra en el repaso si no estaba, y
            cuenta como repaso si tocaba hoy. */
        respondida: function (carpeta, ancla, id, acierto) {
            var clave = 'p:' + carpeta + '/' + id, tj = estado().tarjetas[clave];
            if (tj && (tj.proxima || '') > fecha()) { return; }
            calificar(clave, carpeta, ancla || '', acierto ? 2 : 0);
        }
    };
})();
