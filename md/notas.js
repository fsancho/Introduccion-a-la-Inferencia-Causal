/* =====================================================================
   notas.js — EL BLOC DE NOTAS DEL LECTOR (PLAN.md §10.1). Lo carga md/tema.js en las páginas del códice.

   Al seleccionar un trozo del texto, el globo de «Pregunta sobre esto» (md/asistente.js) trae también «A mis
   notas»: el trozo se guarda tal cual (con las fórmulas en su TeX, como al copiar: md/copiar_formulas.js), con su
   capítulo, su sección y el texto de alrededor, y el lector le añade un comentario si quiere. «Mis notas», en la
   barra de arriba (y en «Mi cuaderno»), las muestra: las de este capítulo o las del códice entero, por capítulo y
   sección, con su enlace al texto; se editan, se borran, y se descargan o se copian en Markdown (para un resumen, o
   para llevárselas a un chat con un modelo de lenguaje).

   Y se puede PREGUNTAR sobre ellas al modelo del lector (md/asistente.js, `prepararNotas`): una pregunta suya, «¿Qué me
   falta para entenderlas?» (los requisitos, del mapa de conceptos) o «Ponme a prueba»; sin modelo, la misma petición se
   copia para un chat.

   Se guardan en el almacén del lector (md/almacen.js, módulo 'notas'), con sus copias: un fichero del lector y el
   servidor del códice. Formato: {id: nota}, y cada nota
       {id, pagina: 'Temas/X/index.html', capitulo, seccion, ancla, cita, antes, despues, comentario, pos, creada, cambiada}
   (antes y despues: el texto de alrededor, para encontrar la cita aunque el autor cambie la página: los subrayados de
   §10.2). Una nota borrada queda como {id, borrada: true, cambiada}: al juntar dos copias no revive.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen;
    if (!A || window.PAGINA_DEL_SISTEMA) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var RAIZ = new URL('../', document.currentScript.src).href;       // la raíz del códice
    var MODULO = 'notas';

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function ahora() { return new Date().toISOString(); }

    // ── Los datos ────────────────────────────────────────────────────────────────
    function todas() { return A.leer(MODULO, {}); }
    function vivas(o) {
        o = o || todas();
        return Object.keys(o).map(function (k) { return o[k]; }).filter(function (n) { return n && !n.borrada; });
    }
    function guardarNota(n) {
        var o = todas();
        n.cambiada = ahora();
        o[n.id] = n;
        A.guardar(MODULO, o);
        pintar();
    }
    function borrarNota(id) {
        var o = todas();
        if (!o[id]) { return; }
        o[id] = {id: id, borrada: true, cambiada: ahora()};
        A.guardar(MODULO, o);
        pintar();
    }
    // dos copias: de cada nota, la última versión (también si es su borrado)
    A.fusion(MODULO, function (a, b) {
        Object.keys(b || {}).forEach(function (id) {
            if (!a[id] || String((b[id] || {}).cambiada || '') > String(a[id].cambiada || '')) { a[id] = b[id]; }
        });
        return a;
    });
    A.describir(MODULO, function (o) {
        var n = vivas(o).length;
        return n ? {texto: tn(n, '{n} nota', '{n} notas'), boton: t('Ver mis notas'), alPulsar: function () { abrirNotas(false); }} : '';
    });
    A.alCambiar(function (m) { if (m === MODULO || m === '*') { pintar(); } });

    // ── Dónde está lo seleccionado ──────────────────────────────────────────────
    function paginaActual() {
        var aqui = location.href.split('#')[0].split('?')[0];
        if (aqui.indexOf(RAIZ) !== 0) { return location.pathname; }
        var p = decodeURIComponent(aqui.slice(RAIZ.length));
        return (/\/$/.test(p) || p === '') ? p + 'index.html' : p;
    }
    function tituloPagina() {
        var h = document.querySelector('#article h1, .md h1');
        return h ? h.textContent.trim() : document.title;
    }
    /** La sección de un nodo: el último encabezado (h2–h5) antes de él, con su ancla. */
    function seccionDe(nodo) {
        var hs = document.querySelectorAll('.md h2, .md h3, .md h4, .md h5'), h = null;
        for (var i = 0; i < hs.length; i++) {
            if (hs[i].compareDocumentPosition(nodo) & Node.DOCUMENT_POSITION_FOLLOWING) { h = hs[i]; } else { break; }
        }
        if (!h) { return {titulo: '', ancla: ''}; }
        var a = h.querySelector('a.target[name], a[name]');
        var copia = h.cloneNode(true);
        Array.prototype.forEach.call(copia.querySelectorAll('.nivel-avanzado, .nota-llamada, sup'), function (x) { x.remove(); });
        return {titulo: copia.textContent.replace(/ /g, ' ').trim(), ancla: a ? a.getAttribute('name') : (h.id || '')};
    }
    /** El texto de alrededor del trozo (para volver a encontrarlo) y su posición en la página (para ordenar). */
    function alrededor(rango) {
        var cuerpo = document.querySelector('#article, .md') || document.body;
        var r1 = document.createRange(), r2 = document.createRange();
        try {
            r1.setStart(cuerpo, 0); r1.setEnd(rango.startContainer, rango.startOffset);
            r2.setStart(rango.endContainer, rango.endOffset); r2.setEnd(cuerpo, cuerpo.childNodes.length);
        } catch (e) { return {antes: '', despues: '', pos: 0}; }
        var antes = String(r1), despues = String(r2);
        var limpio = function (s) { return s.replace(/\s+/g, ' '); };
        return {antes: limpio(antes.slice(-80)).slice(-48), despues: limpio(despues.slice(0, 80)).slice(0, 48), pos: antes.length};
    }

    // ── Una nota nueva ───────────────────────────────────────────────────────────
    /** Una nota del trozo seleccionado (el = {rango, nodo, texto}); con `conEditor`, se abre el recuadro del comentario
        (y no se guarda hasta «Guardar»); sin él, se guarda ya (un subrayado sin comentario: md/subrayados.js). */
    function nueva(el, conEditor) {
        var cita = window.libroTextoConFormulas ? window.libroTextoConFormulas(el.rango) : el.texto;
        var sec = seccionDe(el.nodo), cerca = alrededor(el.rango);
        var n = {id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                 pagina: paginaActual(), capitulo: tituloPagina(), seccion: sec.titulo, ancla: sec.ancla,
                 cita: cita, antes: cerca.antes, despues: cerca.despues, pos: cerca.pos,
                 comentario: '', creada: ahora()};
        // dónde está en el texto, para subrayarlo y volver a encontrarlo aunque la página cambie (md/subrayados.js)
        if (window.libroSubrayados) { Object.assign(n, window.libroSubrayados.selector(el.rango) || {}); }
        if (conEditor) { editar(n, true); } else { guardarNota(n); }
        try { window.getSelection().removeAllRanges(); } catch (e) { /* nada */ }
        return n;
    }
    (window.libroAccionesSeleccion = window.libroAccionesSeleccion || []).push({
        que: 'nota', icono: 'notas', texto: t('A mis notas'), max: 20000,
        alPulsar: function (el) { nueva(el, true); }
    });

    // Una cita con fórmulas: el TeX ($…$, $$…$$) dibujado con el MathJax de la página
    function citaHtml(s) {
        var partes = String(s).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/);
        return partes.map(function (p, i) {
            if (i % 2 === 0) { return esc(p); }
            return p.slice(0, 2) === '$$' ? '\\[' + esc(p.slice(2, -2)) + '\\]' : '\\(' + esc(p.slice(1, -1)) + '\\)';
        }).join('');
    }
    function dibujarFormulas(el) {
        if (window.libroDibujarFormulas) { window.libroDibujarFormulas([el]); }      // (en la cola común: md/autoevaluacion.js)
        else if (window.MathJax && MathJax.typesetPromise) { MathJax.typesetPromise([el]).catch(function () { /* nada */ }); }
    }

    var editor = null;
    /** El recuadro para escribir (o cambiar) el comentario de una nota. */
    function editar(n, nueva) {
        ponerEstilo();
        if (!editor) {
            editor = document.createElement('dialog');
            editor.className = 'notas-dialogo notas-editor';
            document.body.appendChild(editor);
            editor.addEventListener('click', function (ev) { if (ev.target === editor) { editor.close(); } });
        }
        editor.innerHTML =
            '<h2 class="notas-h">' + window.libroIcono('notas') + esc(nueva ? t('Nota nueva') : t('Tu nota')) + '</h2>' +
            '<p class="notas-donde">' + esc(n.capitulo) + (n.seccion ? ' › ' + esc(n.seccion) : '') + '</p>' +
            '<blockquote class="nota-cita">' + citaHtml(n.cita) + '</blockquote>' +
            '<textarea class="notas-comentario" rows="4" placeholder="' + esc(t('Tu comentario (opcional): con tus palabras, una duda, qué relacionas con esto…')) + '"></textarea>' +
            '<div class="notas-acciones"><button type="button" class="notas-principal" data-a="guardar">' + esc(t('Guardar')) + '</button>' +
            '<button type="button" data-a="cancelar">' + esc(t('Cancelar')) + '</button>' +
            '<span class="notas-pista">' + esc(t('Ctrl+Intro para guardar')) + '</span></div>';
        var ta = editor.querySelector('textarea');
        ta.value = n.comentario || '';
        var hecho = function () { n.comentario = ta.value.trim(); guardarNota(n); editor.close(); };
        editor.querySelector('[data-a="guardar"]').onclick = hecho;
        editor.querySelector('[data-a="cancelar"]').onclick = function () { editor.close(); };
        ta.onkeydown = function (ev) { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); hecho(); } };
        if (!editor.open) { editor.showModal(); }
        dibujarFormulas(editor.querySelector('.nota-cita'));
        ta.focus();
    }

    // ── «Mis notas» ───────────────────────────────────────────────────────────
    var estiloPuesto = false;
    function ponerEstilo() {
        if (estiloPuesto) { return; }
        estiloPuesto = true;
        var link = document.createElement('link');
        link.rel = 'stylesheet'; link.href = RAIZ + 'md/notas.css';
        document.head.appendChild(link);
    }

    var boton = null;
    function ponerBoton() {
        if (boton || !A.barra) { return; }
        ponerEstilo();
        boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'lector-boton notas-boton';
        boton.addEventListener('click', function () { abrirNotas(true); });
        A.barra().insertBefore(boton, A.barra().firstChild);
        pintar();
    }

    // El orden de los capítulos: el del manifiesto del códice (libro.js, que también carga md/cursos.js)
    var manifiesto = null;
    function cargarManifiesto() {
        if (window.LIBRO_MANIFIESTO) { return Promise.resolve(window.LIBRO_MANIFIESTO); }
        if (manifiesto) { return manifiesto; }
        manifiesto = new Promise(function (bien) {
            var s = document.createElement('script');
            s.src = RAIZ + 'libro.js';
            s.onload = function () { bien(window.LIBRO_MANIFIESTO || null); };
            s.onerror = function () { bien(null); };
            document.head.appendChild(s);
        });
        return manifiesto;
    }

    var dialogo = null, soloEste = true;
    function abrirNotas(esteCapitulo) {
        ponerEstilo();
        if (!dialogo) {
            dialogo = document.createElement('dialog');
            dialogo.className = 'notas-dialogo notas-lista';
            dialogo.addEventListener('click', alPulsar);
            document.body.appendChild(dialogo);
        }
        var aqui = paginaActual();
        soloEste = esteCapitulo && vivas().some(function (n) { return n.pagina === aqui; });
        cargarManifiesto().then(pintarDialogo);
        pintarDialogo();
        if (!dialogo.open) { dialogo.showModal(); }
    }

    /** Las notas que se ven, agrupadas: [{pagina, capitulo, secciones: [{titulo, ancla, notas}]}] en el orden del códice. */
    function agrupadas() {
        var aqui = paginaActual(), L = window.LIBRO_MANIFIESTO;
        var orden = {};
        ((L && L.unidades) || []).forEach(function (u, i) { orden['Temas/' + u.pagina] = i; orden[u.pagina] = i; });
        var lista = vivas().filter(function (n) { return !soloEste || n.pagina === aqui; });
        lista.sort(function (a, b) {
            var oa = a.pagina in orden ? orden[a.pagina] : 1e6, ob = b.pagina in orden ? orden[b.pagina] : 1e6;
            return oa - ob || (a.pagina < b.pagina ? -1 : a.pagina > b.pagina ? 1 : 0) || (a.pos || 0) - (b.pos || 0);
        });
        var grupos = [];
        lista.forEach(function (n) {
            var g = grupos[grupos.length - 1];
            if (!g || g.pagina !== n.pagina) { g = {pagina: n.pagina, capitulo: n.capitulo, secciones: []}; grupos.push(g); }
            var s = g.secciones[g.secciones.length - 1];
            if (!s || s.ancla !== n.ancla) { s = {titulo: n.seccion, ancla: n.ancla, notas: []}; g.secciones.push(s); }
            s.notas.push(n);
        });
        return grupos;
    }
    function enlace(pagina, ancla) { return RAIZ + encodeURI(pagina) + (ancla ? '#' + ancla : ''); }

    function pintarDialogo() {
        if (!dialogo) { return; }
        var aqui = paginaActual(), todasV = vivas();
        var enEste = todasV.filter(function (n) { return n.pagina === aqui; }).length;
        var h = [];
        h.push('<button type="button" class="notas-cerrar" data-a="cerrar" title="' + esc(t('Cerrar')) + '">×</button>');
        h.push('<h2 class="notas-h">' + window.libroIcono('notas') + esc(t('Mis notas')) + '</h2>');
        h.push('<div class="notas-pestanas" role="tablist">' +
               '<button type="button" role="tab" data-a="este" aria-selected="' + soloEste + '">' + esc(t('Este capítulo')) + ' (' + enEste + ')</button>' +
               '<button type="button" role="tab" data-a="todo" aria-selected="' + !soloEste + '">' + esc(t('Todo el códice')) + ' (' + todasV.length + ')</button></div>');
        var grupos = agrupadas();
        if (!grupos.length) {
            h.push('<p class="notas-vacio">' + esc(soloEste || !todasV.length
                ? t('Todavía no tienes notas aquí. Selecciona un trozo del texto y pulsa «A mis notas».')
                : t('No hay notas.')) + '</p>');
        }
        grupos.forEach(function (g) {
            h.push('<section class="notas-capitulo">');
            if (!soloEste) { h.push('<h3><a href="' + esc(enlace(g.pagina)) + '">' + esc(g.capitulo) + '</a></h3>'); }
            g.secciones.forEach(function (s) {
                if (s.titulo) { h.push('<h4><a href="' + esc(enlace(g.pagina, s.ancla)) + '" data-a="ir">' + esc(s.titulo) + '</a></h4>'); }
                s.notas.forEach(function (n) {
                    var perdida = n.pagina === aqui && window.libroSubrayados && window.libroSubrayados.huerfana(n.id);
                    h.push('<article class="nota' + (perdida ? ' nota-huerfana' : '') + '" data-id="' + esc(n.id) + '">' +
                           (perdida ? '<p class="nota-aviso">' + window.libroIcono('aviso') + esc(t('Ya no se encuentra en el texto (el autor lo ha cambiado): la nota se conserva.')) + '</p>' : '') +
                           '<blockquote class="nota-cita">' + citaHtml(n.cita) + '</blockquote>' +
                           (n.comentario ? '<p class="nota-comentario">' + esc(n.comentario).replace(/\n/g, '<br>') + '</p>' : '') +
                           '<div class="nota-pie"><span class="nota-fecha">' + esc(new Date(n.creada).toLocaleDateString()) + '</span>' +
                           (perdida ? '' : '<a class="nota-ir" data-a="ir" href="' + esc(enlace(n.pagina) + '#nota-' + n.id) + '">' + esc(t('Ir al texto')) + '</a>') +
                           '<button type="button" data-a="editar">' + esc(n.comentario ? t('Cambiar el comentario') : t('Añadir un comentario')) + '</button>' +
                           '<button type="button" data-a="borrar">' + esc(t('Borrar')) + '</button></div></article>');
                });
            });
            h.push('</section>');
        });
        h.push('<div class="notas-acciones">' +
               (grupos.length ? '<button type="button" data-a="markdown">' + esc(t('Descargar en Markdown')) + '</button>' +
                                '<button type="button" data-a="copiar">' + esc(t('Copiar en Markdown')) + '</button>' : '') +
               '<button type="button" data-a="cuaderno">' + window.libroIcono('cuaderno') + esc(t('Mi cuaderno')) + '</button>' +
               (window.libroSubrayados ? '<label class="notas-ver"><input type="checkbox" data-a="ver"' +
                    (window.libroSubrayados.visibles() ? ' checked' : '') + '> ' + esc(t('Ver los subrayados en el texto')) + '</label>' : '') +
               (window.libroGlosario ? '<label class="notas-ver"><input type="checkbox" data-a="glosario"' +
                    (window.libroGlosario.visible() ? ' checked' : '') + '> ' + esc(t('Glosario al pasar por un término')) + '</label>' : '') +
               '</div>');
        h.push('<p class="notas-nota">' + esc(t('Tus notas se guardan en tu cuaderno, con sus copias. En Markdown, para un resumen o para llevártelas a donde quieras.')) + '</p>');
        h.push('<p class="notas-mensaje" role="status"></p>');
        var foco = cajaPreguntar && cajaPreguntar.contains(document.activeElement) ? document.activeElement : null;
        if (cajaPreguntar) { cajaPreguntar.remove(); }                // (antes de borrar lo demás: así no se vacía)
        dialogo.innerHTML = h.join('');
        dibujarFormulas(dialogo);
        var caja = grupos.length ? preguntar() : null;
        if (caja) {
            var acciones = dialogo.querySelectorAll('.notas-acciones');
            dialogo.insertBefore(caja, acciones[acciones.length - 1]);
            if (foco) { foco.focus(); }
        }
    }

    // ── Preguntar sobre las notas ──
    // (una caja que se conserva entre repintados: lo escrito y la respuesta no se pierden al cambiar de pestaña)
    var cajaPreguntar = null;
    function notasALaVista() {
        var lista = [];
        agrupadas().forEach(function (g) { g.secciones.forEach(function (s) { s.notas.forEach(function (n) { lista.push(n); }); }); });
        return lista;
    }
    function preguntar() {
        var As = window.LibroAsistente;
        if (!As || !As.prepararNotas) { return null; }
        if (cajaPreguntar) { return cajaPreguntar; }
        var c = cajaPreguntar = document.createElement('section');
        c.className = 'notas-preguntar';
        c.innerHTML = '<h3>' + esc(t('Pregunta sobre estas notas')) + '</h3>' +
            '<textarea rows="2" maxlength="600" aria-label="' + esc(t('Tu pregunta sobre las notas')) + '" placeholder="' +
            esc(t('Una pregunta sobre lo que has anotado, o pulsa una de estas dos:')) + '"></textarea>' +
            '<div class="notas-acciones"><button type="button" class="notas-principal" data-q="pregunta">' + esc(t('Preguntar')) + '</button>' +
            '<button type="button" data-q="falta">' + esc(t('¿Qué me falta para entenderlas?')) + '</button>' +
            '<button type="button" data-q="examen">' + esc(t('Ponme a prueba')) + '</button></div>' +
            '<div class="notas-respuesta asis-redactar" hidden></div>';
        var campo = c.querySelector('textarea'), zona = c.querySelector('.notas-respuesta');
        c.addEventListener('click', function (ev) {
            var b = ev.target.closest('[data-q]');
            if (!b) { return; }
            var que = b.getAttribute('data-q'), texto = campo.value.trim(), notas = notasALaVista();
            if (que === 'pregunta' && !texto) { campo.focus(); return; }
            zona.hidden = false;
            zona.innerHTML = '';
            var titulo = document.createElement('div'), salida = document.createElement('div'), copiar = document.createElement('div');
            titulo.className = 'asis-grupo'; titulo.textContent = que === 'pregunta' ? texto : b.textContent;
            copiar.className = 'asis-acciones';
            copiar.appendChild(As.botonCopiarParaChat('notas', function () {
                return As.prepararNotas(notas, que, texto).then(function (p) { return p.mensaje; });
            }));
            zona.append(titulo, salida, copiar);
            As.hayModelo().catch(function () { return false; }).then(function (si) {
                if (si) { As.preguntarNotas(salida, notas, que, texto); return; }
                salida.innerHTML = '<p class="asis-nota">' + esc(t('Copia la petición, con tus notas y los fragmentos del libro, y pégala en el chat de un modelo de lenguaje que uses.')) + '</p>';
            });
        });
        campo.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); c.querySelector('[data-q="pregunta"]').click(); }
        });
        return c;
    }

    /** Las notas que se ven, en Markdown. */
    function markdown() {
        var L = window.LIBRO || {}, aqui = paginaActual(), grupos = agrupadas();
        var md = ['# ' + t('Mis notas') + ': ' + (L.titulo || '') +
                  (soloEste ? ' — ' + (grupos[0] ? grupos[0].capitulo : tituloPagina()) : ''), ''];
        var web = (L.web || '').replace(/\/?$/, '/');
        var url = function (p, a) { return (L.web ? web : RAIZ) + encodeURI(p) + (a ? '#' + a : ''); };
        grupos.forEach(function (g) {
            if (!soloEste) { md.push('## ' + g.capitulo, ''); }
            g.secciones.forEach(function (s) {
                if (s.titulo) { md.push((soloEste ? '## ' : '### ') + '[' + s.titulo + '](' + url(g.pagina, s.ancla) + ')', ''); }
                s.notas.forEach(function (n) {
                    md.push(n.cita.split('\n').map(function (l) { return '> ' + l; }).join('\n'), '');
                    if (n.comentario) { md.push(n.comentario, ''); }
                });
            });
        });
        return md.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
    }
    function mensaje(s) { var p = dialogo.querySelector('.notas-mensaje'); if (p) { p.textContent = s; } }

    function alPulsar(ev) {
        if (ev.target === dialogo) { dialogo.close(); return; }
        var b = ev.target.closest('[data-a]');
        if (!b) { return; }
        var a = b.getAttribute('data-a'), art = b.closest('.nota'), id = art && art.getAttribute('data-id');
        var o = todas();
        if (a === 'cerrar') { dialogo.close(); }
        else if (a === 'este' || a === 'todo') { soloEste = a === 'este'; pintarDialogo(); }
        else if (a === 'ir') {
            // en esta misma página: cerrar y bajar hasta la sección o el subrayado
            if (b.href.split('#')[0] === location.href.split('#')[0]) {
                dialogo.close();
                var m = /#nota-(.+)$/.exec(b.href);
                if (m && window.libroSubrayados) { ev.preventDefault(); window.libroSubrayados.ir(m[1]); }
            }
        }
        else if (a === 'editar' && o[id]) { dialogo.close(); editar(o[id], false); }
        else if (a === 'borrar' && o[id]) {
            if (confirm(t('¿Borrar esta nota?'))) { borrarNota(id); }
        }
        else if (a === 'markdown') {
            var blob = new Blob([markdown()], {type: 'text/markdown'});
            var e = document.createElement('a');
            e.href = URL.createObjectURL(blob);
            e.download = (soloEste ? 'mis-notas-' + paginaActual().split('/').slice(-2, -1)[0] : 'mis-notas') + '.md';
            document.body.appendChild(e); e.click(); e.remove();
            setTimeout(function () { URL.revokeObjectURL(e.href); }, 5000);
        }
        else if (a === 'copiar') {
            var texto = markdown();
            (navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject())
                .then(function () { mensaje(t('Copiadas: pégalas donde quieras.')); }, function () {
                    // sin portapapeles: el texto a la vista, para copiarlo a mano
                    var ta = document.createElement('textarea');
                    ta.className = 'notas-a-mano'; ta.value = texto; ta.rows = 8;
                    dialogo.querySelector('.notas-mensaje').replaceWith(ta);
                    ta.select();
                });
        }
        else if (a === 'cuaderno') { dialogo.close(); A.abrir(); }
        else if (a === 'ver' && window.libroSubrayados) { window.libroSubrayados.mostrar(b.checked); }
        else if (a === 'glosario' && window.libroGlosario) { window.libroGlosario.mostrar(b.checked); }
    }

    function pintar() {
        if (window.libroSubrayados) { window.libroSubrayados.aplicar(); }      // (los subrayados del texto, al día)
        if (boton) {
            var aqui = paginaActual(), vs = vivas();
            var n = vs.filter(function (x) { return x.pagina === aqui; }).length;
            boton.hidden = !vs.length;                // (sin ninguna nota, el botón no estorba: se empieza seleccionando)
            boton.innerHTML = window.libroIcono('notas') + '<span class="lector-texto">' + esc(t('Mis notas')) + '</span>' + (n ? ' <span class="notas-cuantas">' + n + '</span>' : '');
            boton.title = n ? tn(n, '{n} nota en este capítulo', '{n} notas en este capítulo') : t('Tus notas del códice');
        }
        if (dialogo && dialogo.open) { pintarDialogo(); }
    }

    // El botón, tras dibujar markdeep y lo que el almacén haya recuperado de una copia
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

    window.libroNotas = {
        abrir: abrirNotas,
        todas: function () { return vivas(); },
        nueva: nueva,
        editar: function (id) { var o = todas(); if (o[id] && !o[id].borrada) { editar(o[id], false); } },
        borrar: borrarNota,
        pagina: paginaActual,
        repintar: pintar
    };
})();
