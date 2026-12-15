/* =====================================================================
   ayuda.js — la ayuda de las librerías del libro en los bloques de código
   del sistema de códices (se configura para cada libro con libro.toml)
   Lo carga md/tema.js en todas las páginas. Si los bloques de código de la página
   cargan alguna librería del libro (include("Ejemplo.jl"), include("../../Librerias/Ejemplo.jl")...),
   marca en ellos, con un subrayado de puntos, los nombres de las funciones y los tipos
   de esas librerías (y de las que ellas incluyen). Al pasar el ratón sobre uno (o al
   tocarlo), aparece un recuadro con su firma, su docstring y dónde está definido; con
   un clic, el recuadro se queda fijo hasta que se pulsa fuera o Esc. Sobre el nombre de
   una librería, en su include, se muestra su cabecera.
   También cuentan las librerías citadas en el TEXTO como `código` (`Ejemplo.jl`): se marcan
   (con su cabecera) y sus funciones citadas en el texto también tienen ayuda; así la tienen
   las páginas sin bloques de código con include, como las pistas de los proyectos.

   Qué se marca: los nombres seguidos de "(" o de ".(" (llamadas), los tipos y las
   macros; nunca lo que está dentro de cadenas o de comentarios. Así, una variable que
   se llame como una función no se confunde con ella.

   El índice (md/ayuda_julia.js) lo genera herramientas/ayuda/generar_ayuda.jl a partir
   de los docstrings de las librerías del libro: hay que regenerarlo al cambiar una librería (lo hacen
   solos guardar_resultados.jl y empaquetar.jl).
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var AQUI = document.currentScript.src.replace(/[^/]*$/, '');      // la carpeta md/
    var CODIGO = AQUI + '../' + ((window.LIBRO && window.LIBRO.librerias) || 'Julia/Librerias') + '/';   // las librerías (libro.toml, vía tema.js)
    var RAIZ = AQUI + '../';                                          // la raíz del libro (prácticas)

    // ── Esperar a que markdeep dibuje la página (el mismo despachador que ejecutable.js) ──
    var hecho = false;
    trasDibujar(function () { if (!hecho) { hecho = true; empezar(); } });

    function trasDibujar(fn) {
        if (!window.libroTrasDibujar) {
            window.libroTrasDibujar = [];
            var despachar = function () {
                window.libroTrasDibujar.forEach(function (f) {
                    try { f(); } catch (e) { console.error(e); }
                });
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
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.append(s);
        });
    }

    var RE_INCLUDE = /include\("([^"]+\.jl)"\)/g;
    function base(ruta) { return ruta.split('/').pop(); }

    // Un `código` en línea que sea el nombre de un fichero de Julia: `Ejemplo.jl`
    var RE_FICHERO = /^([\wÀ-ɏ]+\.jl)$/;

    function empezar() {
        var codigos = Array.prototype.slice.call(document.querySelectorAll('pre code'));
        var texto = codigos.map(function (c) { return c.textContent; }).join('\n');
        var usadas = [], m;
        RE_INCLUDE.lastIndex = 0;
        while ((m = RE_INCLUDE.exec(texto)) !== null) { usadas.push(base(m[1])); }
        // También cuentan las librerías citadas en el TEXTO (`Ejemplo.jl`): así una página sin
        // bloques de código que las carguen (los proyectos, por ejemplo) tiene la ayuda de las
        // librerías que menciona y de sus funciones. (Lo que no sea una librería, se ignora.)
        var enLinea = Array.prototype.filter.call(document.querySelectorAll('code'), function (c) {
            return !c.closest('pre') && !c.children.length && RE_FICHERO.test(c.textContent.trim());
        });
        enLinea.forEach(function (c) { usadas.push(c.textContent.trim()); });
        if (!usadas.length) { return; }        // (una práctica citada también basta: se enlaza)
        cargarScript(AQUI + 'ayuda_julia.js?v=' + encodeURIComponent(document.lastModified)).then(function () {
            var A = window.LIBRO_AYUDA;
            if (!A) { return; }
            document.head.append(Object.assign(document.createElement('link'),
                                               {rel: 'stylesheet', href: AQUI + 'ayuda.css'}));
            var libs = cierre(usadas, A);
            codigos.forEach(function (c) { marcar(c, A, libs); });
            // En el texto: `Ejemplo.jl` (una librería del libro) muestra su cabecera, como su include
            enLinea.forEach(function (c) {
                var lib = c.textContent.trim();
                if (A.librerias[lib]) { c.classList.add('ayuda-nombre'); c.dataset.lib = lib; }
                else if (A.practicas && A.practicas[lib] && !c.closest('a')) {
                    // una práctica (`Busquedas.jl`): un enlace a su fichero, y su cabecera al pasar el ratón
                    var a = document.createElement('a');
                    a.href = RAIZ + A.practicas[lib].ruta;
                    a.target = '_blank';
                    a.rel = 'noopener';
                    a.className = 'ayuda-practica nopreview';      // (nopreview: sin la vista previa de markdeep)
                    c.replaceWith(a);
                    a.append(c);
                    c.classList.add('ayuda-nombre');
                    c.dataset.practica = lib;
                }
            });
            // En el texto: un `código` en línea que sea exactamente el nombre de una función o un
            // tipo de las librerías de la página (con o sin argumentos: `ruta(per, a, b)`)
            Array.prototype.forEach.call(document.querySelectorAll('code'), function (c) {
                if (c.closest('pre') || c.closest('.ayuda-pop') || c.children.length) { return; }
                var m = /^(@?[A-Za-z_À-ɏ][\wÀ-ɏ!]*)(\(.*\))?$/.exec(c.textContent.trim());
                if (m && definiciones(m[1], A, libs).length) {
                    c.classList.add('ayuda-nombre');
                    c.dataset.nombre = m[1];
                }
            });
            prepararRecuadro(A, libs);
        }).catch(function () {});
    }

    /** Las librerías cargadas y, recursivamente, las que ellas incluyen. */
    function cierre(usadas, A) {
        var libs = new Set(), pendientes = usadas.slice();
        while (pendientes.length) {
            var l = pendientes.pop();
            if (libs.has(l) || !A.librerias[l]) { continue; }
            libs.add(l);
            A.librerias[l].incluye.forEach(function (x) { pendientes.push(x); });
        }
        return libs;
    }

    /** Las definiciones de `nombre` en las librerías de la página. */
    function definiciones(nombre, A, libs) {
        return (A.nombres[nombre] || []).filter(function (e) { return libs.has(e.lib); });
    }

    // ── Marcar los nombres en el código ────────────────────────────────────────────
    var RE_NOMBRE = /@?[A-Za-z_À-ɏΑ-ω][\wÀ-ɏΑ-ω!′]*/g;

    function marcar(codigo, A, libs) {
        var andador = document.createTreeWalker(codigo, NodeFilter.SHOW_TEXT);
        var nodos = [];
        while (andador.nextNode()) { nodos.push(andador.currentNode); }
        nodos.forEach(function (nodo) {
            var padre = nodo.parentElement;
            if (padre.closest('.hljs-comment')) { return; }
            if (padre.closest('.hljs-string')) {               // "Ejemplo.jl" en un include: la librería
                var lib = /^"(?:[^"]*\/)?([^"\/]+\.jl)"$/.exec(nodo.textContent.trim());
                if (lib && A.librerias[lib[1]] && /include\($/.test(textoAntes(padre))) {
                    envolver(nodo, 0, nodo.textContent.length, {lib: lib[1]});
                }
                return;
            }
            var tx = nodo.textContent, trozos = [], r;
            RE_NOMBRE.lastIndex = 0;
            while ((r = RE_NOMBRE.exec(tx)) !== null) {
                var nombre = r[0], defs = definiciones(nombre, A, libs);
                if (!defs.length) { continue; }
                var despues = tx.slice(r.index + nombre.length);
                var antes = tx.slice(0, r.index);
                var esTipo = defs.some(function (e) { return e.tipo === 'tipo'; });
                var llamada = /^\.?\(/.test(despues) || (despues === '' && /^\.?\(/.test(textoDespues(nodo)));
                var anotacion = /(::|<:)\s*$/.test(antes) || (antes === '' && /(::|<:)\s*$/.test(textoAntes(nodo)));
                if (llamada || esTipo || anotacion || nombre[0] === '@') {
                    trozos.push([r.index, r.index + nombre.length, nombre]);
                }
            }
            for (var i = trozos.length - 1; i >= 0; i--) {         // de atrás adelante: los índices no cambian
                envolver(nodo, trozos[i][0], trozos[i][1], {nombre: trozos[i][2]});
            }
        });
    }

    // El texto inmediatamente anterior / posterior a un nodo dentro del bloque (para "include(" y "(")
    function textoAntes(n) {
        var s = '';
        for (var p = n; p && s.length < 12; p = anterior(p)) { if (p !== n) { s = p.textContent + s; } }
        return s;
    }
    function textoDespues(n) {
        var s = '';
        for (var p = n; p && s.length < 3; p = siguiente(p)) { if (p !== n) { s += p.textContent; } }
        return s;
    }
    function anterior(n) {
        while (n && !n.previousSibling) { n = n.parentNode; if (n && n.tagName === 'CODE') { return null; } }
        return n ? n.previousSibling : null;
    }
    function siguiente(n) {
        while (n && !n.nextSibling) { n = n.parentNode; if (n && n.tagName === 'CODE') { return null; } }
        return n ? n.nextSibling : null;
    }

    function envolver(nodo, i, j, datos) {
        var tx = nodo.textContent;
        var span = document.createElement('span');
        span.className = 'ayuda-nombre';
        if (datos.nombre) { span.dataset.nombre = datos.nombre; } else { span.dataset.lib = datos.lib; }
        span.textContent = tx.slice(i, j);
        var resto = document.createTextNode(tx.slice(j));
        nodo.textContent = tx.slice(0, i);
        nodo.after(span, resto);
    }

    // ── El recuadro ─────────────────────────────────────────────────────────────────
    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    /** Un Markdown mínimo: bloques de código (sangrados o con ```), listas, títulos y `código`, **negrita**, *cursiva*. */
    function markdown(texto) {
        var html = [], lineas = texto.replace(/\r/g, '').split('\n'), i = 0;
        function enLinea(s) {
            return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>')
                         .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                         .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
                         .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
        }
        while (i < lineas.length) {
            var l = lineas[i];
            if (/^```/.test(l)) {
                var b = []; i++;
                while (i < lineas.length && !/^```/.test(lineas[i])) { b.push(lineas[i]); i++; }
                html.push('<pre>' + esc(b.join('\n')) + '</pre>'); i++; continue;
            }
            if (/^ {4}\S/.test(l)) {
                var c = [];
                while (i < lineas.length && (/^ {4}/.test(lineas[i]) || (lineas[i] === '' && /^ {4}/.test(lineas[i + 1] || '')))) {
                    c.push(lineas[i].slice(4)); i++;
                }
                html.push('<pre>' + esc(c.join('\n')) + '</pre>'); continue;
            }
            if (/^\s*[-*+] /.test(l)) {
                var items = [];
                while (i < lineas.length && (/^\s*[-*+] /.test(lineas[i]) || /^\s{2,}\S/.test(lineas[i]))) {
                    if (/^\s*[-*+] /.test(lineas[i])) { items.push(lineas[i].replace(/^\s*[-*+] /, '')); }
                    else { items[items.length - 1] += ' ' + lineas[i].trim(); }
                    i++;
                }
                html.push('<ul>' + items.map(function (x) { return '<li>' + enLinea(x) + '</li>'; }).join('') + '</ul>');
                continue;
            }
            if (/^#+ /.test(l)) { html.push('<p><strong>' + enLinea(l.replace(/^#+ /, '')) + '</strong></p>'); i++; continue; }
            if (l.trim() === '') { i++; continue; }
            var p = [];
            while (i < lineas.length && lineas[i].trim() !== '' && !/^(```| {4}\S|\s*[-*+] |#+ )/.test(lineas[i])) {
                p.push(lineas[i].trim()); i++;
            }
            html.push('<p>' + enLinea(p.join(' ')) + '</p>');
        }
        return html.join('');
    }

    // Las clases de nombre que escribe generar_ayuda.jl («tipo», «función», «constante»), en el idioma del códice
    var CLASES = {'tipo': t('tipo'), 'función': t('función'), 'constante': t('constante')};

    function contenido(objetivo, A, libs) {
        if (objetivo.dataset.practica) {
            var P = A.practicas[objetivo.dataset.practica];
            return '<div class="ayuda-cab"><code>' + esc(objetivo.dataset.practica) + '</code> <span class="ayuda-tipo">' + t('práctica') + '</span>' +
                   ' <a href="' + RAIZ + P.ruta + '" target="_blank" rel="noopener">' + t('abrir el fichero') + '</a></div>' +
                   '<pre class="ayuda-texto">' + esc(P.cabecera || t('(sin cabecera)')) + '</pre>' +
                   '<div class="ayuda-pie">' + esc(P.ruta) + '</div>';
        }
        if (objetivo.dataset.lib) {
            var L = A.librerias[objetivo.dataset.lib];
            return '<div class="ayuda-cab"><code>' + esc(objetivo.dataset.lib) + '</code> <span class="ayuda-tipo">' + t('librería') + '</span>' +
                   ' <a href="' + CODIGO + objetivo.dataset.lib + '" target="_blank" rel="noopener">' + t('ver el código') + '</a></div>' +
                   '<pre class="ayuda-texto">' + esc(L.cabecera || t('(sin cabecera)')) + '</pre>' +
                   (L.incluye.length ? '<div class="ayuda-pie">' + t('Carga también: {librerias}', {librerias:
                       L.incluye.map(function (x) { return '<code>' + esc(x) + '</code>'; }).join(', ')}) + '</div>' : '');
        }
        var nombre = objetivo.dataset.nombre;
        return definiciones(nombre, A, libs).map(function (e) {
            var firmas = e.firmas.length ? '<pre class="ayuda-firma">' + esc(e.firmas.join('\n')) + '</pre>' : '';
            var doc = e.doc ? markdown(e.doc) : '<p class="ayuda-sin">' + t('(sin documentación: mira su código)') + '</p>';
            return '<div class="ayuda-cab"><code>' + esc(nombre) + '</code> <span class="ayuda-tipo">' + esc(CLASES[e.tipo] || e.tipo) +
                   '</span></div>' + firmas + '<div class="ayuda-doc">' + doc + '</div>' +
                   '<div class="ayuda-pie">' + t('{fichero}, línea {linea}', {fichero: '<a href="' + CODIGO + e.lib +
                   '" target="_blank" rel="noopener">' + esc(e.lib) + '</a>', linea: e.linea}) + '</div>';
        }).join('<hr>');
    }

    function prepararRecuadro(A, libs) {
        var caja = document.createElement('div');
        caja.className = 'ayuda-pop';
        caja.hidden = true;
        document.body.append(caja);
        var actual = null, fijo = false, temporizador = null;

        function colocar(objetivo) {
            var r = objetivo.getBoundingClientRect();
            caja.style.left = '0px'; caja.style.top = '0px';
            caja.hidden = false;
            var ancho = caja.offsetWidth, alto = caja.offsetHeight;
            var x = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 12));
            var y = r.bottom + 6;
            if (y + alto > window.innerHeight - 8 && r.top - alto - 6 > 8) { y = r.top - alto - 6; }
            caja.style.left = (x + window.scrollX) + 'px';
            caja.style.top = (y + window.scrollY) + 'px';
        }
        function mostrar(objetivo) {
            if (actual !== objetivo) {
                caja.innerHTML = contenido(objetivo, A, libs);
                caja.scrollTop = 0;
                actual = objetivo;
            }
            colocar(objetivo);
        }
        function ocultar() { caja.hidden = true; caja.classList.remove('fijo'); fijo = false; actual = null; }
        function programar(fn, ms) { clearTimeout(temporizador); temporizador = setTimeout(fn, ms); }

        document.addEventListener('mouseover', function (e) {
            var o = e.target.closest && e.target.closest('.ayuda-nombre');
            if (o && !fijo) { programar(function () { mostrar(o); }, 350); }
            else if (e.target.closest && e.target.closest('.ayuda-pop')) { clearTimeout(temporizador); }
        });
        document.addEventListener('mouseout', function (e) {
            var o = e.target.closest && (e.target.closest('.ayuda-nombre') || e.target.closest('.ayuda-pop'));
            if (o && !fijo) {
                var a = e.relatedTarget;
                if (a && a.closest && (a.closest('.ayuda-pop') || a === actual)) { return; }
                programar(function () { if (!fijo) { ocultar(); } }, 250);
            }
        });
        document.addEventListener('click', function (e) {
            var o = e.target.closest && e.target.closest('.ayuda-nombre');
            if (o) {                                                    // clic en un nombre: fijar el recuadro
                clearTimeout(temporizador);
                if (fijo && actual === o) { ocultar(); return; }
                mostrar(o); fijo = true; caja.classList.add('fijo');
            } else if (!(e.target.closest && e.target.closest('.ayuda-pop'))) {
                ocultar();
            }
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { ocultar(); } });
        window.addEventListener('resize', function () { if (!caja.hidden && actual) { colocar(actual); } });
    }
})();
