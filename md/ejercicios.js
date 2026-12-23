/* =====================================================================
   ejercicios.js — EJERCICIOS QUE SE CORRIGEN SOLOS (PLAN.md §10.7)
   del sistema de códices. Lo carga md/ejecutable.js, solo en las páginas que tienen alguno.

   Un ejercicio es un bloque ejecutable con la palabra `ejercicio` (en inglés, `exercise`), seguido de sus PRUEBAS y,
   si se quiere, de una SOLUCIÓN, que no se ven en la página (md/markdeep-plus.js los marca y md/newsmag2.css los
   oculta):

       ~~~~ JS live ejercicio
       function sumaCuadrados(n) {
         // tu código
       }
       ~~~~

       ~~~~ JS pruebas
       sumaCuadrados(1) === 1
       sumaCuadrados(3) === 14      // 1 + 4 + 9
       ~~~~

       ~~~~ JS solucion
       function sumaCuadrados(n) { let s = 0; for (let i = 1; i <= n; i++) s += i * i; return s; }
       ~~~~

   Cada prueba es una línea que tiene que dar `true` (una línea que empieza con espacios, o con `end`, `)`, `]` o `}`,
   sigue la anterior; los comentarios solos no cuentan; el del final de una prueba es su nombre). Si es una
   comparación (`==`, `===`; en Julia también `≈`), al fallar se dice qué da y qué se esperaba; en JavaScript, dos
   listas u objetos son iguales si tienen el mismo contenido.

   El lector escribe en el bloque (se abre ya editable, y su versión se guarda en el almacén del lector, módulo
   'ejercicios', con lo resuelto) y pulsa «✓ Comprobar»: la página ejecuta su código (y antes, los bloques anteriores)
   y después las pruebas, en la misma sesión, y dice cuáles pasa. Las de Julia las prepara y las lee el servidor del
   códice (Julia/Servidor/src/ejercicios.jl, /api/pruebas); las de JavaScript y Python, esta página, con las MISMAS
   reglas y las mismas marcas. Si no las pasa: «¿Por qué no pasa?» (una pista del modelo del lector, sin la
   solución, si su servidor tiene uno) y «Copiar para un chat» (lo mismo, para pegarlo en el chat que use). Tras
   el primer intento, «Ver una solución», si el ejercicio la tiene.
   ===================================================================== */

(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };
    var MARCA = '⁣';
    var MODULO = 'ejercicios';
    var A = window.libroAlmacen;

    // ── Las pruebas (las mismas reglas que Julia/Servidor/src/ejercicios.jl) ───────────────────────────────────────
    function comentarioDe(lenguaje) { return lenguaje === 'javascript' ? '//' : '#'; }
    function continua(l) { return /^[ \t]/.test(l) || /^(end\b|[)\]}])/.test(l); }

    /** Las pruebas de un bloque de pruebas: [{codigo, etiqueta}]. */
    function pruebasDe(texto, lenguaje) {
        var com = comentarioDe(lenguaje), r = [];
        texto.replace(/\r/g, '').split('\n').forEach(function (l) {
            l = l.replace(/\s+$/, '');
            if (!l.trim()) { return; }
            if (r.length && continua(l)) { r[r.length - 1].codigo += '\n' + l; return; }
            if (l.trim().indexOf(com) === 0) { return; }
            var x = sinComentario(l, com, lenguaje);
            r.push({codigo: x[0].replace(lenguaje === 'julia' ? /^@test\s+/ : lenguaje === 'python' ? /^assert\s+/ : /^$/, ''),
                    etiqueta: x[1]});
        });
        return r;
    }
    // (las comillas de las cadenas: en Julia, solo las dobles —la simple es un carácter o la traspuesta—)
    function comillas(lenguaje) { return lenguaje === 'javascript' ? '"\'`' : lenguaje === 'python' ? '"\'' : '"'; }
    function sinComentario(l, com, lenguaje) {
        var dentro = null, q = comillas(lenguaje);
        for (var i = 0; i < l.length; i++) {
            var c = l[i];
            if (dentro) {
                if (c === '\\') { i++; } else if (c === dentro) { dentro = null; }
            } else if (q.indexOf(c) >= 0) {
                dentro = c;
            } else if (l.substr(i, com.length) === com && i > 0 && /\s/.test(l[i - 1])) {
                return [l.slice(0, i).replace(/\s+$/, ''), l.slice(i + com.length).trim()];
            }
        }
        return [l, ''];
    }
    /** Una prueba de una línea que es UNA comparación, en sus dos lados: [izquierda, operador, derecha] o null. */
    function partir(codigo, lenguaje) {
        if (codigo.indexOf('\n') >= 0) { return null; }
        var ops = lenguaje === 'javascript' ? ['===', '=='] : lenguaje === 'python' ? ['=='] : ['===', '==', '≈'];
        var prof = 0, dentro = null, cortes = [];
        for (var i = 0; i < codigo.length; i++) {
            var c = codigo[i];
            if (dentro) { if (c === '\\') { i++; } else if (c === dentro) { dentro = null; } continue; }
            if (comillas(lenguaje).indexOf(c) >= 0) { dentro = c; continue; }
            if ('([{'.indexOf(c) >= 0) { prof++; continue; }
            if (')]}'.indexOf(c) >= 0) { prof--; continue; }
            if (prof !== 0) { continue; }
            var antes = i > 0 ? codigo[i - 1] : ' ';
            for (var k = 0; k < ops.length; k++) {
                var op = ops[k];
                if (codigo.substr(i, op.length) === op && '=!<>'.indexOf(antes) < 0) {
                    if (codigo[i + op.length] !== '=') { cortes.push([i, i + op.length, op]); i += op.length - 1; }
                    break;
                }
            }
        }
        if (cortes.length !== 1) { return null; }
        var izq = codigo.slice(0, cortes[0][0]).trim(), der = codigo.slice(cortes[0][1]).trim();
        return izq && der ? [izq, cortes[0][2], der] : null;
    }

    /** El programa que evalúa las pruebas en la sesión de la página (JavaScript o Python). */
    function programa(texto, lenguaje) {
        var pruebas = pruebasDe(texto, lenguaje), q = JSON.stringify, L = [];
        if (lenguaje === 'javascript') {
            L.push('(async () => {',
                   '  const __ej_t = (x) => { let s; try { s = (typeof x === "string" || (x !== null && typeof x === "object")) ? JSON.stringify(x) : String(x); } catch (e) { s = String(x); }',
                   '    s = String(s).replace(/\\s*\\n\\s*/g, " ").replace(/\\t/g, " "); return s.length > 300 ? s.slice(0, 300) + "…" : s; };',
                   '  const __ej_v = (c) => (0, eval)("(" + c + "\\n)");',
                   '  const __ej_igual = (a, b) => a === b || (a !== null && b !== null && typeof a === "object" && typeof b === "object" && JSON.stringify(a) === JSON.stringify(b));',
                   '  const __ej_e = (e) => String(e && e.message !== undefined ? (e.name ? e.name + ": " : "") + e.message : e).replace(/\\s*\\n\\s*/g, " ");');
            pruebas.forEach(function (p, j) {
                var i = j + 1, x = partir(p.codigo, lenguaje);
                L.push('  try {');
                if (x) {
                    L.push('    const __a = await __ej_v(' + q(x[0]) + '), __b = await __ej_v(' + q(x[2]) + ');',
                           '    const __ok = ' + (x[1] === '===' ? '__ej_igual(__a, __b)' : '(__a == __b) || __ej_igual(__a, __b)') + ';',
                           '    console.log("' + MARCA + '" + (__ok ? "✓ " : "✗ ") + ' + i + ' + (__ok ? "" : " " + __ej_t(__a) + "\\t" + __ej_t(__b)));');
                } else {
                    L.push('    const __v = await __ej_v(' + q(p.codigo) + '), __ok = __v === true;',
                           '    console.log("' + MARCA + '" + (__ok ? "✓ " : "✗ ") + ' + i + ' + (__ok ? "" : " " + __ej_t(__v)));');
                }
                L.push('  } catch (__e) { console.log("' + MARCA + '! ' + i + ' " + __ej_e(__e)); }');
            });
            L.push('})()');
        } else {                                                   // Python
            L.push('def __ej_pruebas():',
                   '    import sys',
                   '    def t(x):',
                   '        s = " ".join(repr(x).split("\\n")).replace("\\t", " ")',
                   '        return s[:300] + "…" if len(s) > 300 else s',
                   '    def v(c):',
                   '        return eval(compile("(" + c + "\\n)", "<prueba>", "eval"), globals())',
                   '    def bien(x):',
                   '        if x is True:',
                   '            return True',
                   '        np = sys.modules.get("numpy")',
                   '        if np is not None and isinstance(x, (np.bool_, np.ndarray)):',
                   '            return bool(np.all(x))',
                   '        return False');
            pruebas.forEach(function (p, j) {
                var i = j + 1, x = partir(p.codigo, lenguaje);
                L.push('    try:');
                if (x) {
                    L.push('        a = v(' + q(x[0]) + ')', '        b = v(' + q(x[2]) + ')', '        ok = bien(a == b)',
                           '        print("' + MARCA + '" + ("✓ " if ok else "✗ ") + "' + i + '" + ("" if ok else " " + t(a) + "\\t" + t(b)))');
                } else {
                    L.push('        x = v(' + q(p.codigo) + ')', '        ok = bien(x)',
                           '        print("' + MARCA + '" + ("✓ " if ok else "✗ ") + "' + i + '" + ("" if ok else " " + t(x)))');
                }
                L.push('    except Exception as e:',
                       '        print("' + MARCA + '! ' + i + ' " + type(e).__name__ + ": " + " ".join(str(e).split("\\n")))');
            });
            L.push('__ej_pruebas()', 'del __ej_pruebas');
        }
        return L.join('\n');
    }

    /** Lo que dijeron las pruebas en la salida de su programa: {pruebas: [{codigo, etiqueta, ok, …}], resto}. */
    function leer(texto, lenguaje, salida) {
        var r = pruebasDe(texto, lenguaje).map(function (p) { return {codigo: p.codigo, etiqueta: p.etiqueta, ok: false}; });
        var resto = [], re = new RegExp('^' + MARCA + '([✓✗!]) (\\d+)(?: (.*))?$');
        String(salida || '').split('\n').forEach(function (l) {
            var m = re.exec(l);
            if (!m) { resto.push(l); return; }
            var d = r[Number(m[2]) - 1];
            if (!d) { return; }
            d.evaluada = true;
            if (m[1] === '✓') { d.ok = true; }
            else if (m[1] === '!') { d.error = m[3] || ''; }
            else { var x = (m[3] || '').split('\t'); d.obtenido = x[0]; if (x.length > 1) { d.esperado = x.slice(1).join('\t'); } }
        });
        return {pruebas: r, resto: resto.join('\n').trim()};
    }

    // ── Lo guardado (almacén del lector, módulo 'ejercicios': {carpeta: {id: {codigo, ok, f, n, pasa, total, t}}}) ──
    function rutaRelativa() {
        var raiz = new URL('../', document.currentScript ? document.currentScript.src : location.href).href;
        var aqui = location.href.split(/[?#]/)[0];
        return aqui.indexOf(raiz) === 0 ? decodeURIComponent(aqui.slice(raiz.length)) : '';
    }
    var RUTA = rutaRelativa();
    var CARPETA = (/^Temas\/([^/]+)\//.exec(RUTA) || [])[1] || RUTA || location.pathname;
    function estado() { return (A && A.leer(MODULO, {})) || {}; }
    function guardado(id) { return (estado()[CARPETA] || {})[id] || null; }
    function guardar(id, cambios) {
        if (!A) { return; }
        var o = estado(), c = o[CARPETA] = o[CARPETA] || {};
        c[id] = Object.assign({}, c[id] || {}, cambios, {f: new Date().toISOString()});
        A.guardar(MODULO, o);
    }
    if (A) {
        A.fusion(MODULO, function (a, b) {
            var r = JSON.parse(JSON.stringify(a || {}));
            Object.keys(b || {}).forEach(function (c) {
                r[c] = r[c] || {};
                Object.keys(b[c] || {}).forEach(function (id) {
                    var x = r[c][id], y = b[c][id];
                    var nuevo = !x || (y.f || '') > (x.f || '') ? Object.assign({}, y) : x;
                    nuevo.ok = !!((x && x.ok) || y.ok);             // (resuelto en cualquiera de las copias)
                    nuevo.n = Math.max((x && x.n) || 0, y.n || 0);
                    r[c][id] = nuevo;
                });
            });
            return r;
        });
        A.describir(MODULO, function (o) {
            var resueltos = 0, intentados = 0;
            Object.keys(o || {}).forEach(function (c) {
                Object.keys(o[c] || {}).forEach(function (id) { if (o[c][id].n) { intentados++; } if (o[c][id].ok) { resueltos++; } });
            });
            if (!intentados && !resueltos) { return ''; }
            return {texto: tn(resueltos, '{n} ejercicio resuelto', '{n} ejercicios resueltos') + ' (' +
                           tn(intentados, '{n} intentado', '{n} intentados') + ')',
                    boton: t('Mis ejercicios (Markdown)'), alPulsar: descargar};
        });
    }

    /** Los ejercicios del lector en Markdown: los de cada capítulo, con su estado y su código (para entregarlos). */
    function markdown() {
        var o = estado(), L = window.LIBRO || {}, M = window.LIBRO_MANIFIESTO;
        var h = ['# ' + t('Mis ejercicios de «{titulo}»', {titulo: L.titulo || document.title}), '', '_' + new Date().toLocaleDateString() + '_', ''];
        var orden = M && M.unidades ? M.unidades.map(function (u) { return (/Temas\/([^/]+)\//.exec(u.pagina) || [])[1]; }) : [];
        var carpetas = Object.keys(o).sort(function (a, b) {
            var i = orden.indexOf(a), j = orden.indexOf(b);
            return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j) || (a < b ? -1 : 1);
        });
        carpetas.forEach(function (c) {
            var u = M && M.unidades ? M.unidades.filter(function (x) { return x.pagina.indexOf('Temas/' + c + '/') === 0; })[0] : null;
            var ids = Object.keys(o[c] || {}).filter(function (id) { return o[c][id].n || o[c][id].ok; });
            if (!ids.length) { return; }
            h.push('## ' + (u ? u.titulo : c), '');
            ids.forEach(function (id) {
                var e = o[c][id];
                h.push('### ' + (e.t || id) + ' — ' + (e.ok ? t('✓ resuelto') : t('sin resolver')) +
                       (e.total ? ' (' + t('pasa {pasa} de {total} pruebas', {pasa: e.pasa || 0, total: e.total}) + ')' : ''), '');
                if (e.codigo) { h.push('```' + (e.lenguaje || ''), e.codigo, '```', ''); }
            });
        });
        return h.join('\n');
    }
    function descargar() {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([markdown()], {type: 'text/markdown;charset=utf-8'}));
        a.download = t('mis-ejercicios') + '-' + ((window.LIBRO && window.LIBRO.clave) || 'codice') + '.md';
        document.body.append(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }

    // ── En la página ─────────────────────────────────────────────────────────────
    var NOMBRES = {julia: 'Julia', python: 'Python', javascript: 'JavaScript'};
    function anclaDe(nodo) {
        var s = nodo.closest('section');
        while (s) {
            var h = s.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5');
            var a = h && (h.querySelector('a.target[name], a[name]') ||
                          (h.previousElementSibling && h.previousElementSibling.matches('a.target[name]') ? h.previousElementSibling : null));
            if (a) { return a.getAttribute('name'); }
            s = s.parentElement && s.parentElement.closest('section');
        }
        return '';
    }
    function tituloDe(caja, n) {
        var adm = caja.closest('.admonition'), ti = adm && adm.querySelector('.admonition-title');
        if (!ti) { return t('Ejercicio {n}', {n: n}); }
        var c = ti.cloneNode(true);
        c.querySelectorAll('.ej-resuelto, sup, .nota-llamada').forEach(function (x) { x.remove(); });
        return c.textContent.replace(/\s+/g, ' ').trim() || t('Ejercicio {n}', {n: n});
    }
    /** El enunciado: el texto del recuadro !!! del ejercicio (sin el código), o los párrafos que lo preceden. */
    function enunciado(caja) {
        var adm = caja.closest('.admonition'), partes = [];
        function texto(n) {
            if (window.libroTextoConFormulas) {
                var r = document.createRange(); r.selectNodeContents(n);
                try { return window.libroTextoConFormulas(r); } catch (e) { /* (como texto) */ }
            }
            return n.textContent;
        }
        var nodos = adm ? Array.prototype.slice.call(adm.children)
            : (function () {
                var r = [], p = caja.previousElementSibling;
                while (p && r.length < 3 && !p.matches('h1, h2, h3, h4, h5, .ej')) { r.unshift(p); p = p.previousElementSibling; }
                return r;
            })();
        nodos.forEach(function (n) {
            if (n.matches('.ej, pre.listing, .ej-pruebas, .admonition-title') || n.querySelector('.ej')) {
                if (n.querySelector && n.querySelector('.ej') && !n.matches('.ej')) {
                    Array.prototype.forEach.call(n.children, function (m) { if (!m.matches('.ej, pre.listing, .ej-pruebas')) { partes.push(texto(m)); } });
                }
                return;
            }
            partes.push(texto(n));
        });
        var s = partes.join('\n').replace(/\n{3,}/g, '\n\n').trim();
        return s.length > 2500 ? s.slice(0, 2500) + '…' : s;
    }

    function el(etiqueta, atributos, hijos) {
        var e = document.createElement(etiqueta);
        Object.keys(atributos || {}).forEach(function (k) {
            if (k === 'texto') { e.textContent = atributos[k]; } else if (k !== 'icono') { e.setAttribute(k, atributos[k]); }
        });
        if (atributos && atributos.icono) { e.insertAdjacentHTML('afterbegin', window.libroIcono(atributos.icono)); }   // (md/iconos.js)
        (hijos || []).forEach(function (h) { if (h) { e.append(typeof h === 'string' ? document.createTextNode(h) : h); } });
        return e;
    }

    var porSeccion = {};
    function montarUno(b, api) {
        var caja = b.pre.closest('.ej');
        if (!caja || !b.partes || b.partes.pruebas === undefined) {
            if (caja) { caja.classList.add('ej-ejercicio'); }
            return;                                     // (un ejercicio sin pruebas es un bloque más)
        }
        var ancla = anclaDe(caja);
        porSeccion[ancla] = (porSeccion[ancla] || 0) + 1;
        var id = ancla + '#' + porSeccion[ancla];
        var nombre = tituloDe(caja, porSeccion[ancla]);
        var pruebas = b.partes.pruebas, solucion = b.partes.solucion || null;
        var total = (b.lenguaje === 'julia' ? pruebasDe(pruebas, 'julia') : pruebasDe(pruebas, b.lenguaje)).length;
        caja.classList.add('ej-ejercicio');
        var g = guardado(id);

        var resultado = el('div', {class: 'ej-pruebas', 'aria-live': 'polite'});
        resultado.hidden = true;
        caja.append(resultado);
        var adm = caja.closest('.admonition'), marca = null;
        function marcarResuelto(si) {
            var ti = adm && adm.querySelector('.admonition-title');
            if (!ti) { return; }
            if (si && !marca) { marca = el('span', {class: 'ej-resuelto', texto: t('✓ Resuelto')}); ti.append(' ', marca); }
        }
        marcarResuelto(g && g.ok);

        if (!b.ejecutable) {            // (Julia sin el servidor del códice: se ve el ejercicio, pero no se comprueba)
            resultado.hidden = false;
            resultado.append(api.notaSinServidor(t('✓ Ejercicio que se corrige solo: para comprobar tu solución, ')));
            ofrecerSolucion();
            return;
        }

        // Se abre ya para escribir: con la versión del lector, si la hay
        api.ponerCodigo(b, g && g.codigo && g.codigo !== b.original ? g.codigo : b.original);
        if (g && g.codigo && g.codigo !== b.original) {
            caja.insertBefore(el('div', {class: 'ej-tuya', texto: t('Tu última versión (con «Original» vuelves a la del libro).')}), caja.firstChild);
        }
        var espera = null;
        b.editor.addEventListener('input', function () {
            clearTimeout(espera);
            espera = setTimeout(function () { guardar(id, {codigo: b.editor.value, lenguaje: b.lenguaje, t: nombre}); }, 800);
        });

        var boton = el('button', {type: 'button', class: 'ej-boton ej-comprobar', texto: t('✓ Comprobar'),
                                  title: t('Ejecutar tu código y pasarle las pruebas del ejercicio')});
        caja.querySelector('.ej-barra').append(boton);
        boton.addEventListener('click', comprobar);
        b.editor.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && e.altKey) { e.preventDefault(); comprobar(); }
        });

        function comprobar() {
            if (boton.disabled) { return; }
            boton.disabled = true;
            var codigo = api.codigoDe(b);
            resultado.hidden = false;
            resultado.className = 'ej-pruebas ej-comprobando';
            resultado.textContent = t('Comprobando…');
            api.ejecutarBloque(b).then(function (bien) {
                if (!bien) {
                    return {fallo: t('Tu código no se ha podido ejecutar (mira su salida, arriba): corrígelo y vuelve a comprobarlo.')};
                }
                if (b.lenguaje === 'julia' && api.enServidor(b)) {
                    return api.pruebasEnServidor(b, pruebas);
                }
                return api.ejecutarCodigo(b, programa(pruebas, b.lenguaje)).then(function (r) {
                    var x = leer(pruebas, b.lenguaje, r.salida);
                    return Object.assign({}, r, {pruebas: x.pruebas, salida: x.resto});
                });
            }).then(function (r) {
                pintar(r, codigo);
            }).catch(function (e) {
                pintar({fallo: t('No se ha podido comprobar: {error}', {error: e && e.message ? e.message : e})}, codigo);
            }).then(function () { boton.disabled = false; });
        }

        function pintar(r, codigo) {
            resultado.textContent = '';
            var lista = r.pruebas || [], pasa = lista.filter(function (p) { return p.ok; }).length;
            var ok = !r.fallo && !r.error && lista.length > 0 && pasa === lista.length;
            var previo = guardado(id) || {};
            guardar(id, {codigo: codigo, lenguaje: b.lenguaje, t: nombre, ok: !!(previo.ok || ok), n: (previo.n || 0) + 1,
                         pasa: pasa, total: lista.length || total});
            if (ok) { marcarResuelto(true); }
            resultado.className = 'ej-pruebas ' + (ok ? 'ej-pruebas-bien' : 'ej-pruebas-mal');
            if (r.fallo || r.error) {
                resultado.append(el('p', {class: 'ej-pruebas-titulo', texto: r.fallo || t('Las pruebas no se han podido ejecutar: {error}', {error: r.error})}));
            } else {
                resultado.append(el('p', {class: 'ej-pruebas-titulo', texto: ok
                    ? tn(lista.length, '✓ ¡Bien! Pasa la prueba.', '✓ ¡Bien! Pasa las {n} pruebas.')
                    : t('✗ Pasa {pasa} de {total} pruebas.', {pasa: pasa, total: lista.length})}));
                var ul = el('ul', {class: 'ej-pruebas-lista'});
                lista.forEach(function (p) {
                    var li = el('li', {class: p.ok ? 'ej-prueba-bien' : 'ej-prueba-mal'}, [
                        el('span', {class: 'ej-prueba-marca', texto: p.ok ? '✓' : '✗'}), ' ',
                        el('code', {texto: p.codigo}),
                        p.etiqueta ? el('span', {class: 'ej-prueba-nombre', texto: ' — ' + p.etiqueta}) : null]);
                    if (!p.ok) {
                        var det = p.error !== undefined ? t('error: {error}', {error: p.error})
                                : p.obtenido !== undefined && p.esperado !== undefined ? t('da {obtenido}; se esperaba {esperado}', {obtenido: p.obtenido, esperado: p.esperado})
                                : p.obtenido !== undefined ? t('da {obtenido} (y tenía que dar true)', {obtenido: p.obtenido})
                                : t('no se ha llegado a evaluar');
                        li.append(el('div', {class: 'ej-prueba-detalle', texto: det}));
                    }
                    ul.append(li);
                });
                resultado.append(ul);
                if (r.salida) { resultado.append(el('pre', {class: 'ej-texto', texto: r.salida})); }
            }
            if (!ok) { ofrecerPista(r, codigo); }
            ofrecerSolucion();
        }

        // «¿Por qué no pasa?» (el modelo del servidor del lector) y «Copiar para un chat» (cualquier lector)
        function ofrecerPista(r, codigo) {
            var As = window.LibroAsistente;
            if (!As || !As.botonCopiarParaChat) { return; }
            var frag = null;
            function fragmentos() {
                if (frag) { return frag; }
                frag = b.lenguaje === 'julia' && window.LibroEjecutable && window.LibroEjecutable.ayuda
                    ? window.LibroEjecutable.ayuda(codigo).catch(function () { return []; }) : Promise.resolve([]);
                return frag;
            }
            function mensaje(fr) {
                var lista = r.pruebas || [], malas = lista.filter(function (p) { return !p.ok; });
                var u = [t('Página del libro: {pagina}', {pagina: As.enlaceWeb ? As.enlaceWeb(RUTA) : location.href}),
                         t('Ejercicio: {nombre}', {nombre: nombre})];
                var enun = enunciado(caja);
                if (enun) { u.push('', t('Enunciado:'), '"""', enun, '"""'); }
                u.push('', t('Código del lector ({lenguaje}):', {lenguaje: NOMBRES[b.lenguaje] || b.lenguaje}),
                       '```' + b.lenguaje, codigo, '```', '');
                if (r.fallo || r.error) {
                    u.push(r.fallo || t('Las pruebas no se han podido ejecutar: {error}', {error: r.error}));
                    var salida = b.salida && !b.salida.hidden ? b.salida.textContent.replace(/\s+\n/g, '\n').trim() : '';
                    if (salida) { u.push(t('Su salida:'), '```', salida.slice(0, 1500), '```'); }
                } else {
                    u.push(t('Pasa {pasa} de {total} pruebas. Las que no pasa:', {pasa: lista.length - malas.length, total: lista.length}));
                    malas.forEach(function (p) {
                        u.push('- `' + p.codigo.replace(/\n/g, ' ') + '`' + (p.etiqueta ? ' (' + p.etiqueta + ')' : '') + ': ' +
                               (p.error !== undefined ? t('error: {error}', {error: p.error})
                                : p.obtenido !== undefined && p.esperado !== undefined ? t('da {obtenido}; se esperaba {esperado}', {obtenido: p.obtenido, esperado: p.esperado})
                                : p.obtenido !== undefined ? t('da {obtenido} (y tenía que dar true)', {obtenido: p.obtenido}) : t('no se ha llegado a evaluar')));
                    });
                }
                if (fr.length) {
                    u.push('', t('Ayuda de las funciones de las librerías que aparecen en el código:'), '');
                    fr.forEach(function (f, k) { u.push('[' + (k + 1) + '] ' + f.ti + ' — ' + f.ru, f.tx, ''); });
                }
                return u.join('\n');
            }
            var zona = el('div', {class: 'ej-explicacion'});
            if (api.conAsistente()) {
                var pedir = el('button', {type: 'button', class: 'ej-explicar', icono: 'ayuda', texto: t('¿Por qué no pasa?')});
                zona.append(pedir, el('span', {class: 'ej-explicar-nota', texto: t(' una pista del modelo de tu servidor del libro (tu llm.toml), sin la solución')}), ' ');
                pedir.addEventListener('click', function () {
                    var respuesta = el('div', {class: 'ej-pista'}), t0 = Date.now();
                    zona.append(respuesta);
                    pedir.disabled = true;
                    var nota = el('p', {class: 'ej-explicar-nota', texto: t('Pensando en tu código… {s} s', {s: 0})});
                    respuesta.append(nota);
                    var reloj = setInterval(function () {
                        nota.textContent = t('Pensando en tu código… {s} s', {s: Math.round((Date.now() - t0) / 1000)});
                    }, 1000);
                    fragmentos().then(function (fr) {
                        return api.pista(mensaje(fr)).then(function (j) {
                            clearInterval(reloj);
                            if (j.error) { throw new Error(j.error); }
                            As.pintarRespuesta(respuesta, j, fr, t('Ayuda de las librerías que cita'),
                                t('Pista de {modelo} ({s} s). Puede equivocarse.', {modelo: j.modelo, s: j.segundos}));
                        });
                    }).catch(function (e) {
                        clearInterval(reloj);
                        nota.textContent = t('No se ha podido pedir la pista: {error}', {error: e.message});
                        pedir.disabled = false;
                    });
                });
            }
            zona.append(As.botonCopiarParaChat('ejercicio', function () { return fragmentos().then(mensaje); }));
            resultado.append(zona);
        }

        function ofrecerSolucion() {
            if (!solucion || resultado.querySelector('.ej-ver-solucion') || caja.querySelector('.ej-solucion')) { return; }
            var ver = el('button', {type: 'button', class: 'ej-boton ej-ver-solucion', icono: 'bombilla', texto: t('Ver una solución'),
                                    title: t('Antes, inténtalo: equivocarse también enseña')});
            ver.addEventListener('click', function () {
                ver.remove();
                var c = el('div', {class: 'ej-solucion'}, [el('p', {class: 'ej-solucion-titulo', texto: t('Una solución (puede haber otras):')})]);
                solucion.style.display = 'block';
                c.append(solucion);
                caja.append(c);
            });
            resultado.hidden = false;
            resultado.append(el('div', {class: 'ej-solucion-zona'}, [ver]));
        }
    }

    window.LibroEjercicios = {
        montar: function (bloques, api) {
            bloques.forEach(function (b) {
                try { montarUno(b, api); } catch (e) { console.error(e); }
            });
        },
        // (para las pruebas y las herramientas)
        pruebasDe: pruebasDe, partir: partir, programa: programa, leer: leer, markdown: markdown
    };
})();
