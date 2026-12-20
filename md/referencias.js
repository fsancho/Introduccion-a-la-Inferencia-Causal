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
