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
   Lo mismo con las librerías de Python (import ejemplo, from ejemplo import media) y de JavaScript
   (cargar("ejemplo.js")) del códice, en los bloques de su lenguaje: cada bloque solo ve las de su lenguaje.
   También cuentan las librerías citadas en el TEXTO como `código` (`Ejemplo.jl`, `ejemplo.py`): se marcan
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
    // Lo que carga un bloque de Python (import a.b, c / from a.b import x: los módulos) y uno de JavaScript (cargar)
    var RE_IMPORT = /^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import\b|import[ \t]+([\w., \t]+))/gm;
    var RE_CARGAR = /\b(?:cargar|load)\(\s*["'`](?:\.\/)?([^"'`:]+\.js)["'`]/g;
    function base(ruta) { return ruta.split('/').pop(); }

    // Un `código` en línea que sea el nombre de un fichero de código: `Ejemplo.jl`, `ejemplo.py`, `ejemplo.js`
    var RE_FICHERO = /^([\wÀ-ɏ]+\.(?:jl|py|js))$/;

    // El lenguaje de un bloque de código: el de su bloque ejecutable (clase lenguaje-…, de markdeep-plus.js) o, en
    // uno que solo se muestra, el de su resaltado; si no, Julia
    var SINONIMOS = {js: 'javascript', py: 'python', python3: 'python', jl: 'julia'};
    function lenguajeDe(codigo) {
        var vivo = codigo.closest('[class*="lenguaje-"]');
        var m = vivo && /(?:^|\s)lenguaje-([a-z0-9]+)/.exec(vivo.className);
        if (!m) {
            var clases = codigo.className + ' ' + (codigo.parentElement ? codigo.parentElement.className : '');
            m = /(?:^|\s)(?:language-|lang-)?(python|py|javascript|js)(?:\s|$)/.exec(clases);
        }
        var l = m ? m[1] : 'julia';
        return SINONIMOS[l] || l;
    }
    // El lenguaje de una librería (las de Julia no lo llevan en el índice)
    function lenguajeLib(A, lib) { return (A.librerias[lib] && A.librerias[lib].lenguaje) || 'julia'; }
    // La librería de un módulo de Python (ejemplo, paquete.parte), o la de su paquete
    function libDeModulo(A, modulo) {
        var M = A.modulos || {}, partes = modulo.split('.');
        for (var k = partes.length; k > 0; k--) {
            var l = M[partes.slice(0, k).join('.')];
            if (l) { return l; }
        }
        return null;
    }
    // Lo que carga el texto de un bloque, según su lenguaje: las librerías de Julia por su nombre de fichero; las
    // de Python, por su módulo (se resuelven con el índice, A.modulos); las de JavaScript, por su ruta
    function cargadas(texto, lenguaje) {
        var r = [], m;
        if (lenguaje === 'python') {
            RE_IMPORT.lastIndex = 0;
            while ((m = RE_IMPORT.exec(texto)) !== null) {
                if (m[1]) { r.push({modulo: m[1]}); }
                else { m[2].split(',').forEach(function (x) { x = x.trim().split(/\s+/)[0]; if (x) { r.push({modulo: x}); } }); }
            }
        } else if (lenguaje === 'javascript') {
            RE_CARGAR.lastIndex = 0;
            while ((m = RE_CARGAR.exec(texto)) !== null) { r.push(m[1]); }
        } else {
            RE_INCLUDE.lastIndex = 0;
            while ((m = RE_INCLUDE.exec(texto)) !== null) { r.push(base(m[1])); }
        }
        return r;
    }

    function empezar() {
        var codigos = Array.prototype.slice.call(document.querySelectorAll('pre code'));
        var usadas = [];
        codigos.forEach(function (c) {
            c.dataset.ayudaLenguaje = lenguajeDe(c);
            usadas = usadas.concat(cargadas(c.textContent, c.dataset.ayudaLenguaje));
        });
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
            // (los módulos de Python, ya con el índice: a su librería)
            usadas = usadas.map(function (u) { return typeof u === 'string' ? u : libDeModulo(A, u.modulo); })
                           .filter(Boolean);
            var libs = cierre(usadas, A);
            codigos.forEach(function (c) { marcar(c, A, libs); });
            // En el texto: `Ejemplo.jl` (una librería del libro) muestra su cabecera, como su include
            enLinea.forEach(function (c) {
                var lib = c.textContent.trim();
                if (!A.librerias[lib]) {                // (una de Python o JavaScript en una subcarpeta, por su nombre)
                    lib = Object.keys(A.librerias).filter(function (k) { return base(k) === lib && A.librerias[k].ruta; })[0] || lib;
                }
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
                var m = /^(@?[A-Za-z_À-ɏΑ-ω][\wÀ-ɏΑ-ω!′]*)(\(.*\))?$/.exec(c.textContent.trim());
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

    /** Las definiciones de `nombre` en las librerías de la página (y, en un bloque, solo las de su lenguaje). */
    function definiciones(nombre, A, libs, lenguaje) {
        return (A.nombres[nombre] || []).filter(function (e) {
            return libs.has(e.lib) && (!lenguaje || lenguajeLib(A, e.lib) === lenguaje);
        });
    }
    // El enlace al código de una librería: las de Python y JavaScript llevan su ruta desde la raíz
    function enlaceLib(A, lib) {
        var L = A.librerias[lib];
        return L && L.ruta ? RAIZ + L.ruta : CODIGO + lib;
    }

    // ── Marcar los nombres en el código ────────────────────────────────────────────
    var RE_NOMBRE = /@?[A-Za-z_À-ɏΑ-ω][\wÀ-ɏΑ-ω!′]*/g;

    function marcar(codigo, A, libs) {
        var lenguaje = codigo.dataset.ayudaLenguaje || 'julia';
        var andador = document.createTreeWalker(codigo, NodeFilter.SHOW_TEXT);
        var nodos = [];
        while (andador.nextNode()) { nodos.push(andador.currentNode); }
        nodos.forEach(function (nodo) {
            var padre = nodo.parentElement;
            if (padre.closest('.hljs-comment')) { return; }
            if (padre.closest('.hljs-string')) {               // "Ejemplo.jl" en un include: la librería
                var s = nodo.textContent.trim();
                var lib = lenguaje === 'javascript' ? /^["'`](?:\.\/)?([^"'`]+\.js)["'`]$/.exec(s)    // ("ejemplo.js" en un cargar)
                                                    : /^"(?:[^"]*\/)?([^"\/]+\.jl)"$/.exec(s);
                if (lib && A.librerias[lib[1]] && /(include|cargar|load)\($/.test(textoAntes(padre))) {
                    envolver(nodo, 0, nodo.textContent.length, {lib: lib[1]});
                }
                return;
            }
            var tx = nodo.textContent, trozos = [], r;
            RE_NOMBRE.lastIndex = 0;
            while ((r = RE_NOMBRE.exec(tx)) !== null) {
                var nombre = r[0];
                var despues = tx.slice(r.index + nombre.length);
                var antes = tx.slice(0, r.index);
                // un módulo de Python en su import (import ejemplo, from paquete.parte import x): la librería
                var linea = lenguaje === 'python' ? textoAntes(nodo, 80) + antes : '';
                if (lenguaje === 'python' &&
                    /(?:^|\n)[ \t]*(?:from[ \t]+|import[ \t]+(?:[\w.]+(?:[ \t]+as[ \t]+\w+)?[ \t]*,[ \t]*)*)$/.test(linea)) {
                    var completo = (nombre + despues).match(/^[\w.]+/)[0], lm = libDeModulo(A, completo);
                    if (lm && libs.has(lm)) { trozos.push([r.index, r.index + completo.length, null, lm]); RE_NOMBRE.lastIndex = r.index + completo.length; }
                    continue;
                }
                var defs = definiciones(nombre, A, libs, lenguaje);
                if (!defs.length) { continue; }
                var esTipo = defs.some(function (e) { return e.tipo === 'tipo'; });
                var llamada = /^\.?\(/.test(despues) || (despues === '' && /^\.?\(/.test(textoDespues(nodo)));
                var anotacion = /(::|<:)\s*$/.test(antes) || (antes === '' && /(::|<:)\s*$/.test(textoAntes(nodo)));
                // (en Julia, los tipos se marcan siempre; en Python y JavaScript, una clase solo cuando se llama
                // a su constructor: su nombre puede ser también el de otra cosa)
                // (y en Python, lo que se trae con from ejemplo import media)
                var traido = lenguaje === 'python' && /(?:^|\n)[ \t]*from[ \t]+[\w.]+[ \t]+import[ \t]+[\w, \t()]*$/.test(linea);
                if (llamada || (esTipo && lenguaje === 'julia') || anotacion || traido || nombre[0] === '@') {
                    trozos.push([r.index, r.index + nombre.length, nombre]);
                }
            }
            for (var i = trozos.length - 1; i >= 0; i--) {         // de atrás adelante: los índices no cambian
                envolver(nodo, trozos[i][0], trozos[i][1], trozos[i][3] ? {lib: trozos[i][3]} : {nombre: trozos[i][2]});
            }
        });
    }

    // El texto inmediatamente anterior / posterior a un nodo dentro del bloque (para "include(" y "(")
    function textoAntes(n, cuanto) {
        var s = '';
        for (var p = n; p && s.length < (cuanto || 12); p = anterior(p)) { if (p !== n) { s = p.textContent + s; } }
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
                   ' <a href="' + enlaceLib(A, objetivo.dataset.lib) + '" target="_blank" rel="noopener">' + t('ver el código') + '</a></div>' +
                   '<pre class="ayuda-texto">' + esc(L.cabecera || t('(sin cabecera)')) + '</pre>' +
                   (L.incluye.length ? '<div class="ayuda-pie">' + t('Carga también: {librerias}', {librerias:
                       L.incluye.map(function (x) { return '<code>' + esc(x) + '</code>'; }).join(', ')}) + '</div>' : '');
        }
        var nombre = objetivo.dataset.nombre;
        var bloque = objetivo.closest('code[data-ayuda-lenguaje]');
        return definiciones(nombre, A, libs, bloque ? bloque.dataset.ayudaLenguaje : null).map(function (e) {
            var firmas = e.firmas.length ? '<pre class="ayuda-firma">' + esc(e.firmas.join('\n')) + '</pre>' : '';
            var doc = e.doc ? markdown(e.doc) : '<p class="ayuda-sin">' + t('(sin documentación: mira su código)') + '</p>';
            return '<div class="ayuda-cab"><code>' + esc(nombre) + '</code> <span class="ayuda-tipo">' + esc(CLASES[e.tipo] || e.tipo) +
                   '</span></div>' + firmas + '<div class="ayuda-doc">' + doc + '</div>' +
                   '<div class="ayuda-pie">' + t('{fichero}, línea {linea}', {fichero: '<a href="' + enlaceLib(A, e.lib) +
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
