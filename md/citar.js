/* =====================================================================
   citar.js — CÓMO CITAR el códice (PLAN.md §10.10): «Citar» en el pie de las páginas abre la cita del códice y, en
   un capítulo, la del capítulo, en texto y en BibTeX, para copiarlas.

   Los datos, de window.LIBRO (md/tema.js, que escribe «Aplicar la configuración del códice» desde libro.toml): el
   título, el autor como «Apellidos, Nombre» (cita_autor; [cita] apellidos), el año, la edición, la web y el DOI ([cita]
   doi, el de Zenodo). Lo mismo, para GitHub y Zenodo, en CITATION.cff. Estilos: md/citar.css.
   ===================================================================== */
(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var BASE = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
    var RAIZ = BASE.replace(/md\/$/, '');

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    // «García López, Ana María» → «García López, A. M.» (y «Ana María García López», sin cita_autor, tal cual)
    function autorCorto(L) {
        if (!L.cita_autor) { return L.autor || ''; }
        var p = L.cita_autor.split(/,\s*/);
        if (p.length < 2) { return p[0]; }
        return p[0] + ', ' + p[1].split(/[\s-]+/).filter(Boolean).map(function (n) { return n.charAt(0) + '.'; }).join(' ');
    }
    // La dirección de la página en la web publicada (si el códice la tiene; si no, la de aquí)
    function direccion(L) {
        var aqui = location.href.split('#')[0].split('?')[0];
        if (L.web && RAIZ && aqui.indexOf(RAIZ) === 0) {
            return L.web.replace(/\/?$/, '/') + aqui.slice(RAIZ.length).replace(/index\.html$/, '');
        }
        return aqui;
    }
    function capitulo() {
        var aqui = location.href.split('#')[0].split('?')[0];
        var m = RAIZ && aqui.indexOf(RAIZ) === 0 && /^Temas\/([^/]+)\/(index\.html)?$/.exec(aqui.slice(RAIZ.length));
        var h1 = document.querySelector('#article h1, .md h1');
        if (!m || !h1) { return null; }
        var copia = h1.cloneNode(true);
        copia.querySelectorAll('sup, .nivel-avanzado, .capitulo-num').forEach(function (n) { n.remove(); });
        return {carpeta: m[1], titulo: copia.textContent.replace(/\s+/g, ' ').trim()};
    }
    function clave(L, extra) {
        var base = (L.clave || 'codice').toLowerCase().replace(/[^a-z0-9]+/g, '') + (L.anio || '').slice(0, 4);
        return base + (extra ? '-' + extra.toLowerCase().replace(/[^a-z0-9]+/g, '') : '');
    }
    function bibtex(tipo, k, campos) {
        return '@' + tipo + '{' + k + ',\n' + campos.filter(function (c) { return c[1]; }).map(function (c) {
            return '  ' + c[0] + ' = {' + c[1] + '}';
        }).join(',\n') + '\n}';
    }

    // Las citas de esta página: [{titulo, texto, bibtex}]
    function citas() {
        var L = window.LIBRO || {};
        var anio = (L.anio || '').slice(0, 4) || t('s. f.');
        var enlace = L.doi ? 'https://doi.org/' + L.doi : (L.web || direccion(L));
        var autor = autorCorto(L);
        var lista = [];
        var c = capitulo();
        if (c) {
            lista.push({titulo: t('Este capítulo'),
                        texto: autor + ' (' + anio + '). ' + c.titulo + '. ' + t('En {libro}', {libro: L.titulo || ''}) + '. ' + direccion(L),
                        bibtex: bibtex('incollection', clave(L, c.carpeta), [
                            ['author', L.cita_autor || L.autor], ['title', c.titulo], ['booktitle', L.titulo], ['year', anio],
                            ['edition', L.edicion !== anio ? L.edicion : ''], ['doi', L.doi], ['url', direccion(L)]])});
        }
        lista.push({titulo: t('El códice'),
                    texto: autor + ' (' + anio + '). ' + (L.titulo || '') + '. ' + enlace,
                    bibtex: bibtex('book', clave(L), [
                        ['author', L.cita_autor || L.autor], ['title', L.titulo], ['year', anio],
                        ['edition', L.edicion !== anio ? L.edicion : ''], ['doi', L.doi], ['url', L.web || direccion(L)]])});
        return lista;
    }

    function copiar(area, boton) {
        area.select();
        var hecho = function () { boton.textContent = t('✓ Copiada'); setTimeout(function () { boton.textContent = t('Copiar'); }, 1500); };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(area.value).then(hecho, function () { /* (queda seleccionada: Ctrl+C) */ });
        } else {
            try { if (document.execCommand('copy')) { hecho(); } } catch (e) { /* (queda seleccionada: Ctrl+C) */ }
        }
    }

    function abrir() {
        if (!document.querySelector('link[href$="citar.css"]')) {
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'citar.css'; document.head.append(l);
        }
        var viejo = document.querySelector('.citar-fondo');
        if (viejo) { viejo.remove(); }
        var fondo = document.createElement('div');
        fondo.className = 'citar-fondo';
        var caja = document.createElement('div');
        caja.className = 'citar-caja';
        caja.setAttribute('role', 'dialog');
        caja.setAttribute('aria-label', t('Cómo citar'));
        caja.innerHTML = '<button type="button" class="citar-cerrar" aria-label="' + esc(t('Cerrar')) + '">×</button>' +
            '<h3 class="citar-titulo">' + esc(t('Cómo citar')) + '</h3>';
        citas().forEach(function (c) {
            var s = document.createElement('section');
            s.innerHTML = '<div class="citar-rotulo">' + esc(c.titulo) + '</div>';
            [[t('Texto'), c.texto, 3], ['BibTeX', c.bibtex, c.bibtex.split('\n').length]].forEach(function (f) {
                var fila = document.createElement('div');
                fila.className = 'citar-fila';
                var area = document.createElement('textarea');
                area.readOnly = true; area.rows = Math.min(9, f[2]); area.value = f[1];
                area.setAttribute('aria-label', c.titulo + ' · ' + f[0]);
                var b = document.createElement('button');
                b.type = 'button'; b.textContent = t('Copiar');
                b.addEventListener('click', function () { copiar(area, b); });
                fila.innerHTML = '<span class="citar-formato">' + esc(f[0]) + '</span>';
                fila.append(area, b);
                s.append(fila);
            });
            caja.append(s);
        });
        var L = window.LIBRO || {};
        if (!L.doi) {
            var n = document.createElement('p');
            n.className = 'citar-nota';
            n.textContent = t('Este códice aún no tiene DOI: se cita por su dirección.');
            caja.append(n);
        }
        fondo.append(caja);
        document.body.append(fondo);
        var cerrar = function () { fondo.remove(); document.removeEventListener('keydown', tecla); };
        var tecla = function (e) { if (e.key === 'Escape') { cerrar(); } };
        fondo.addEventListener('click', function (e) { if (e.target === fondo) { cerrar(); } });
        caja.querySelector('.citar-cerrar').addEventListener('click', cerrar);
        document.addEventListener('keydown', tecla);
        caja.querySelector('button:not(.citar-cerrar)').focus();
    }

    // El enlace, en el pie (md/cursos.js lo pone al dibujar la página: se espera a que esté)
    function ponerEnlace(intentos) {
        var pie = document.querySelector('.pie-licencia');
        if (!pie) { if (intentos > 0) { setTimeout(function () { ponerEnlace(intentos - 1); }, 250); } return; }
        if (pie.querySelector('.pie-citar')) { return; }
        var a = document.createElement('a');
        a.href = '#';
        a.className = 'pie-citar';
        window.libroIcono.poner(a, 'citar', t('Cómo citar'));
        a.addEventListener('click', function (e) { e.preventDefault(); abrir(); });
        pie.append(' · ', a);
    }
    window.libroCitar = {abrir: abrir, citas: citas};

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
    })(function () { ponerEnlace(20); });
})();
