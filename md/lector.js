/* citar.js */
try {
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

} catch (e) { console.error(e); }
/* descargas.js */
try {
/* =====================================================================
   descargas.js — el códice para LLEVÁRSELO (PLAN.md §10.11): en la portada, en «Recursos», el códice entero en PDF
   (para imprimirlo) y en EPUB (para un lector de libros electrónicos), si libro.toml los pide ([web] edicion, que
   «Aplicar la configuración del códice» pone en window.LIBRO.descargas); y al pie de cada capítulo, «Imprimir», que
   lo imprime (o lo guarda en PDF) con el estilo de impresión de las páginas.

   Los ficheros, en descargas/<nombre en clave>.pdf y .epub: los hace herramientas/edicion/edicion.jl (tarea «Preparar
   el PDF y el EPUB del códice») y se publican con la web.
   ===================================================================== */
(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s) { return s; };
    var BASE = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
    var RAIZ = BASE.replace(/md\/$/, '');

    function aqui() { return location.href.split('#')[0].split('?')[0]; }
    function esPortada() { var a = aqui(); return !!RAIZ && (a === RAIZ || a === RAIZ + 'index.html'); }
    function esCapitulo() {
        var a = aqui();
        return !!RAIZ && a.indexOf(RAIZ) === 0 && /^Temas\/[^/]+\/(index\.html)?$/.test(a.slice(RAIZ.length));
    }

    // En la portada: una tarjeta por formato, al final de «Recursos» (si la portada tiene esa sección)
    function tarjetas() {
        var L = window.LIBRO || {}, formatos = L.descargas || [];
        var recursos = document.querySelector('.recursos');
        if (!formatos.length || !recursos || recursos.querySelector('.tarjeta-descarga')) { return; }
        var textos = {
            pdf: [t('El códice en PDF'), t('Entero, para imprimirlo o leerlo sin conexión')],
            epub: [t('El códice en EPUB'), t('Para un lector de libros electrónicos')]
        };
        formatos.forEach(function (f) {
            if (!textos[f]) { return; }
            var url = RAIZ + 'descargas/' + (L.clave || 'codice') + '.' + f;
            // (en la web, solo si está: si no se pudo preparar al publicar, sin tarjeta; desde el disco no se puede mirar)
            //  (si el servidor no admite HEAD, como el del códice, un GET que se corta al llegar la respuesta: sin descargarlo)
            if (/^https?:/.test(url)) {
                fetch(url, {method: 'HEAD'}).then(function (r) {
                    if (r.ok) { poner(f, url); return; }
                    if (r.status !== 405 && r.status !== 501) { return; }
                    var corte = window.AbortController ? new AbortController() : null;
                    return fetch(url, corte ? {signal: corte.signal} : {}).then(function (r2) {
                        if (corte) { corte.abort(); }
                        if (r2.ok) { poner(f, url); }
                    });
                }).catch(function () {});
            } else { poner(f, url); }
        });
        function poner(f, url) {
            if (recursos.querySelector('.tarjeta-descarga[data-formato="' + f + '"]')) { return; }
            var a = document.createElement('a');
            a.setAttribute('data-formato', f);
            a.className = 'tarjeta tarjeta-descarga';
            a.href = url;
            a.setAttribute('download', '');
            a.innerHTML = '<span class="num">' + window.libroIcono('bajar', true) + '</span><span class="tit"></span><span class="desc"></span>';
            a.querySelector('.tit').textContent = textos[f][0];
            a.querySelector('.desc').textContent = textos[f][1];
            // (en el orden de libro.toml, aunque las respuestas lleguen en otro)
            var tras = null;
            recursos.querySelectorAll('.tarjeta-descarga').forEach(function (x) {
                if (formatos.indexOf(x.getAttribute('data-formato')) < formatos.indexOf(f)) { tras = x; }
            });
            var primera = recursos.querySelector('.tarjeta-descarga');
            if (tras) { tras.after(a); } else if (primera) { primera.before(a); } else { recursos.appendChild(a); }
        }
    }

    // Al pie de un capítulo: «Imprimir» (md/cursos.js pone el pie al dibujar la página: se espera a que esté)
    function imprimir(intentos) {
        var pie = document.querySelector('.pie-licencia');
        if (!pie) { if (intentos > 0) { setTimeout(function () { imprimir(intentos - 1); }, 250); } return; }
        if (pie.querySelector('.pie-imprimir')) { return; }
        var a = document.createElement('a');
        a.href = '#';
        a.className = 'pie-imprimir';
        window.libroIcono.poner(a, 'imprimir', t('Imprimir'));
        a.title = t('Imprime el capítulo, o guárdalo en PDF, sin los botones de la pantalla');
        a.addEventListener('click', function (e) { e.preventDefault(); window.print(); });
        pie.append(' · ', a);
    }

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
    })(function () {
        if (esPortada()) { tarjetas(); }
        if (esCapitulo()) { imprimir(20); }
    });
})();

} catch (e) { console.error(e); }
/* asistente.js */
try {
/* =====================================================================
   asistente.js — «Pregunta al libro»: el asistente del lector, fase 1 (PLAN_ASISTENTE.md)

   Sin servidor y sin modelo de lenguaje: busca en el ÍNDICE del libro (md/asistente_indice.js, que genera
   herramientas/asistente/indice.jl: conceptos del mapa con su resumen y sus requisitos, el texto de las
   secciones, las funciones de las librerías y los enunciados de ejercicios y proyectos, SIN las pistas de
   solución) y muestra lo que mejor responde a la pregunta, con enlaces.

   · Botón fijo «Pregunta al libro» (abajo a la derecha: a la izquierda está el «Índice» de movil.js) o
     Ctrl/⌘ + K; Esc cierra. Si aparece el aviso de paquete nuevo de ejecutable.js, el botón sube por encima.
   · El índice (~3 MB) se descarga solo la primera vez que se abre.
   · Búsqueda léxica BM25 (sin modelo): títulos, alias y nombres de función pesan más; lo de la página
     actual, algo más.
   · Cada concepto enlaza a su ITINERARIO (Mapa/curso.html#o=id, con cuántos conceptos y capítulos reúne) y los
     itinerarios del catálogo del mapa son resultados; si la pregunta pide un camino («qué necesito para…») y nombra
     un concepto, su itinerario sale destacado arriba.
   · Al SELECCIONAR un trozo del texto aparece «Pregunta sobre esto»: el panel se abre con el fragmento (y su
     sección, que pesa más en la búsqueda); la duda es opcional. Con modelo, también «Explícame esto», que lo explica
     con lo que lo rodea, su forma original y el orden de lectura (el de su CURSO, si llegó desde la página de uno:
     cuál es, y qué capítulos no lleva) (explicarSeleccion), y deja seguir con «Más
     sencillo», «Con un ejemplo» y «¿Qué necesito saber antes?».
   · Con modelo («Redactar una respuesta», fase 2), de los conceptos que NOMBRA la pregunta se mandan, delante de los
     demás fragmentos, su ficha, la sección donde se explica y sus requisitos según el MAPA DE CONCEPTOS, con el porqué
     de cada relación (fase 6: fragmentosConMapa).
   · El núcleo (LibroAsistente.crearBuscador) no toca la página: se puede probar con Node.
   ===================================================================== */

(function () {
    'use strict';

    // Los textos, en el idioma del códice (md/idioma.js; sin él —en Node, o una página sin idioma.js—, en español)
    var I18N = typeof window !== 'undefined' ? window.CODICE_IDIOMA : null, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    // ------------------------------------------------------------ núcleo: normalizar y buscar
    // La búsqueda depende del IDIOMA DEL CÓDICE (el de sus textos y el de las preguntas de sus lectores): las palabras
    // vacías, cómo se reduce una palabra a su raíz y cómo se reconoce qué pide la pregunta (un camino, ponerse a prueba).
    // Una tabla por idioma (IDIOMAS_BUSQUEDA, abajo); un idioma sin tabla busca palabra a palabra, sin quitar nada.
    var VACIAS_ES = new Set(('a al algo algun alguna algunas alguno algunos ante antes aqui asi aun cada como con contra ' +
        'cual cuales cuando de del desde donde dos durante e el ella ellas ello ellos en entre era es esa esas ese eso ' +
        'esos esta estan estas este esto estos fue fueron ha han hay hasta la las le les lo los mas me mi mis mucho muy ' +
        'nada ni no nos o os otra otras otro otros para pero poco por porque que quien se sea segun ser si sin sino ' +
        'sobre son su sus tambien tan tanto te tiene tienen todo todos tu un una unas uno unos y ya yo usar usa ' +
        'hace hacer puedo puede explica explicar sirve significa diferencia libro necesito necesita entender ' +
        'entiendo saber quiero funciona funcionan resuelvo resolver ejemplo algun cosa').split(' '));
    var VACIAS_EN = new Set(('a about after again all also am an and any are as at be been before being both but by can ' +
        'could did do does doing done each for from get gets had has have having he her here his how i if in into is it ' +
        'its just me more most much my no not now of on once only or other our out over own same she should so some such ' +
        'than that the their them then there these they this those through to too under until up very was we were what ' +
        'when where which while who whom why will with would you your use used using uses make makes mean means meaning ' +
        'difference book need needs understand know want work works solve solving example thing explain explained ' +
        'tell show please').split(' '));

    function normalizar(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    }
    // Raíz muy simple: quita plurales y algún sufijo frecuente (búsqueda ≈ búsquedas, heurística ≈ heurísticas)
    function raizEs(p) {
        if (p.length > 5 && /(ciones|siones)$/.test(p)) return p.slice(0, -5);
        if (p.length > 4 && /(cion|sion)$/.test(p)) return p.slice(0, -3);
        if (p.length > 4 && /es$/.test(p) && !/[aeiou]es$/.test(p)) return p.slice(0, -2);
        if (p.length > 3 && /s$/.test(p)) return p.slice(0, -1);
        return p;
    }
    // (en inglés: plurales y las terminaciones -ing y -ed: «searches» ≈ «search», «learning» ≈ «learn»)
    function raizEn(p) {
        if (p.length > 4 && /ies$/.test(p)) return p.slice(0, -3) + 'y';
        if (p.length > 4 && /(ches|shes|sses|xes|zes)$/.test(p)) return p.slice(0, -2);
        if (p.length > 5 && /ing$/.test(p)) return p.slice(0, -3);
        if (p.length > 4 && /ed$/.test(p) && !/eed$/.test(p)) return p.slice(0, -2);
        if (p.length > 3 && /s$/.test(p) && !/(ss|us|is)$/.test(p)) return p.slice(0, -1);
        return p;
    }
    var NUNCA = /(?!)/;
    var IDIOMAS_BUSQUEDA = {
        es: {vacias: VACIAS_ES, raiz: raizEs,
             // ¿Busca un CAMINO para aprender algo? («qué necesito para…», «quiero entender…», «por dónde empiezo…»)
             ruta: /necesit|aprend|entend|estudi|empez|empiez|llegar|antes de|requisit|itinerari|ruta|camino para|base para|prepar/,
             // ¿Pide preguntas para comprobar lo que sabe? («ponme a prueba sobre…», «pregúntame…», «examíname de…»)
             prueba: /pon(me|nos)? a prueba|ponerme a prueba|preguntame|examiname|evaluame|autoevalua|comprueba (si|lo que)|comprobar (si|lo que)|preguntas (de|sobre|para) (repaso|practicar|comprobar|autoevaluacion)|quiero practicar|practicar con preguntas|test (de|sobre)|quiz/},
        en: {vacias: VACIAS_EN, raiz: raizEn,
             ruta: /\bneed|\blearn|understand|\bstud(y|ie)|\bstart|\bbegin|get to\b|before\b|prerequisite|\bpath\b|\broute\b|road to|basis for|prepar/,
             prueba: /quiz me|test me|ask me|examine me|assess me|self-?assess|check (if|whether|what) i|questions (to|for|about|on) (review|revise|practi[cs]e|check|self-?assessment)|i want to practi[cs]e|practi[cs]e with questions|test (on|about)|\bquiz/}
    };
    var BUSQUEDA = IDIOMAS_BUSQUEDA[I18N ? I18N.codigo : 'es'] ||
                   {vacias: new Set(), raiz: function (p) { return p; }, ruta: NUNCA, prueba: NUNCA};
    var VACIAS = BUSQUEDA.vacias, raiz = BUSQUEDA.raiz;
    function fichas(texto) {
        var out = [], nt = normalizar(texto);
        // Las palabras con guion cuentan también juntas: «Q-learning» → qlearning (y learning), «k-medias» → kmedias
        (nt.match(/[a-z0-9]+(?:-[a-z0-9]+)+/g) || []).forEach(function (p) { out.push(raiz(p.replace(/-/g, ''))); });
        (nt.match(/[a-z0-9_!]+/g) || []).forEach(function (p) {
            p = p.replace(/!+$/, '');
            if (p.length < 2 || VACIAS.has(p)) return;
            out.push(raiz(p));
        });
        return out;
    }

    // Campos de cada documento y su peso. `us`: los USOS de funciones y conceptos (los problemas en que se usan, con
    // palabras corrientes: herramientas/asistente/usos.jl), para encontrar por el problema y no solo por el método
    var CAMPOS = [['ti', 3], ['al', 3], ['fi', 2], ['ru', 1], ['tx', 1], ['re', 1], ['us', 1]];
    var EXTRA_TIPO = {c: 1.35, s: 1.0, f: 1.0, e: 0.85, p: 0.85, i: 1.2};   // i: itinerarios del catálogo del mapa

    function crearBuscador(docs) {
        var tf = [], lon = [], df = new Map(), total = 0;
        docs.forEach(function (d, i) {
            var m = new Map(), n = 0;
            CAMPOS.forEach(function (c) {
                fichas(d[c[0]]).forEach(function (f) { m.set(f, (m.get(f) || 0) + c[1]); n += c[1]; });
            });
            m.forEach(function (_, f) { df.set(f, (df.get(f) || 0) + 1); });
            tf.push(m); lon.push(n); total += n;
        });
        var media = total / Math.max(1, docs.length), N = docs.length, k1 = 1.4, b = 0.7;

        function buscar(pregunta, opciones) {
            opciones = opciones || {};
            var q = Array.from(new Set(fichas(pregunta)));
            if (!q.length) return [];
            var qn = normalizar(pregunta).trim();
            var res = [];
            for (var i = 0; i < N; i++) {
                var m = tf[i], s = 0, hits = 0;
                for (var j = 0; j < q.length; j++) {
                    var f = m.get(q[j]);
                    if (!f) continue;
                    hits++;
                    var idf = Math.log(1 + (N - df.get(q[j]) + 0.5) / (df.get(q[j]) + 0.5));
                    s += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * lon[i] / media));
                }
                if (!s) continue;
                var d = docs[i];
                s *= (EXTRA_TIPO[d.t] || 1) * (0.6 + 0.4 * hits / q.length);   // que estén todas las palabras
                var ti = normalizar(d.ti);
                if (ti === qn || (d.al && normalizar(d.al).split(/,\s*/).indexOf(qn) >= 0)) s *= 2.2;   // el nombre exacto
                else if (qn.length > 3 && ti.indexOf(qn) >= 0) s *= 1.4;
                if (opciones.pagina && d.p === opciones.pagina) s *= 1.15;
                if (opciones.seccion && d.t === 's' && normalizar(d.ti) === opciones.seccion) s *= 1.4;   // donde está leyendo
                res.push({doc: d, puntos: s});
            }
            res.sort(function (x, y) { return y.puntos - x.puntos; });
            return res;
        }
        // Para el mapa (fase 6): cada concepto por su id y el primer trozo de cada sección por su enlace
        var porId = new Map(), primerTrozo = new Map();
        docs.forEach(function (d) {
            if (d.t === 'c' && d.id) porId.set(d.id, d);
            if (d.t === 's' && !primerTrozo.has(d.u)) primerTrozo.set(d.u, d);
        });
        return {buscar: buscar, fichas: fichas,
                concepto: function (id) { return porId.get(id); },
                trozoDe: function (u) { return primerTrozo.get(u); }};
    }

    // El trozo de texto (unas 32 palabras) donde más palabras de la pregunta aparecen
    function fragmento(texto, q, palabras) {
        palabras = palabras || 32;
        var p = String(texto || '').split(/\s+/);
        if (p.length <= palabras) return p.join(' ');
        var marca = p.map(function (w) { var f = fichas(w); return f.length && q.indexOf(f[0]) >= 0 ? 1 : 0; });
        var mejor = 0, ini = 0, suma = 0;
        for (var i = 0; i < p.length; i++) {
            suma += marca[i];
            if (i >= palabras) suma -= marca[i - palabras];
            if (i >= palabras - 1 && suma > mejor) { mejor = suma; ini = i - palabras + 1; }
        }
        return (ini > 0 ? '… ' : '') + p.slice(ini, ini + palabras).join(' ') + (ini + palabras < p.length ? ' …' : '');
    }

    // Los fragmentos que se mandan al modelo (motor con modelo, fase 2): los mejores resultados, sin repetir sección
    // ni documento, con su texto completo (el concepto, con su resumen; la función, con su firma). Como mucho `max`.
    // La misma selección la usa la evaluación (herramientas/asistente/evaluar.mjs).
    function fragmentosPara(resultados, max) {
        max = max || 8;
        var out = [], vistos = new Set();
        for (var i = 0; i < resultados.length && out.length < max; i++) {
            var d = resultados[i].doc, clave = d.t === 's' ? d.u : d.t + '|' + d.u + '|' + d.ti;
            if (vistos.has(clave)) continue;
            vistos.add(clave);
            var tx = d.t === 'c' ? (d.tx + (d.re ? ' ' + d.re : '') + (d.rq && d.rq.length ? ' (Requisitos: ' + d.rq.join(', ') + '.)' : ''))
                   : d.t === 'f' ? ((d.fi || '') + '\n' + (d.tx || ''))
                   : d.tx;
            if (d.us) tx += ' (' + t('Usos típicos: {usos}', {usos: d.us}) + ')';
            out.push({ti: d.ti, ru: d.ru, tx: tx, u: d.u, t: d.t});
        }
        return out;
    }

    // ------------------------------------------------------------ el mapa de conceptos como contexto (fase 6)
    // Los conceptos que NOMBRA la pregunta (su nombre o un alias, tal cual, con palabras completas) entre los 60 mejores
    // resultados: como mucho `max`, en el orden en que aparecen en la pregunta. Si dos nombres se solapan en el texto
    // («Q-learning con una red» y «Q-learning»), gana el más largo; a igual longitud, el nombre a un alias y, después,
    // el mejor resultado de la búsqueda.
    function nombresDe(d) {
        return [d.ti].concat(d.al ? d.al.split(/,\s*/) : []).map(function (n) {
            return normalizar(n).replace(/\s*\(.*\)$/, '').trim();      // «Búsqueda A* (A estrella)» → «búsqueda a*»
        });
    }
    function conceptosNombrados(res, pregunta, max) {
        var texto = normalizar(pregunta), hallados = [];
        res.slice(0, 60).forEach(function (r, k) {
            var d = r.doc, mejor = null;
            if (d.t !== 'c') return;
            nombresDe(d).forEach(function (n, i) {
                if (n.length < 2) return;
                // una sola palabra («consistente», alias de un concepto de CSP) ancla solo si el concepto está entre
                // los primeros resultados: si no, una pregunta sobre heurísticas anclaría un concepto de otro capítulo
                if (!/\s/.test(n) && k >= 12) return;
                var m = new RegExp('(^|[^a-z0-9])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').exec(texto);
                if (m && (!mejor || n.length > mejor.largo)) mejor = {largo: n.length, ini: m.index + m[1].length, nombre: i === 0};
            });
            if (mejor) hallados.push({doc: d, largo: mejor.largo, ini: mejor.ini, fin: mejor.ini + mejor.largo, nombre: mejor.nombre, k: k});
        });
        hallados.sort(function (x, y) { return y.largo - x.largo || (y.nombre - x.nombre) || x.k - y.k; });
        var elegidos = [];
        hallados.forEach(function (h) {
            if (elegidos.length >= max) return;
            if (elegidos.some(function (e) { return h.ini < e.fin && e.ini < h.fin; })) return;
            if (elegidos.some(function (e) { return e.doc.id === h.doc.id; })) return;
            elegidos.push(h);
        });
        elegidos.sort(function (x, y) { return x.ini - y.ini; });
        return elegidos.map(function (h) { return h.doc; });
    }

    function recortar(s, n) { s = String(s || ''); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; }

    // El fragmento «Mapa de conceptos» de un concepto: sus requisitos necesarios, cada uno con su capítulo, el porqué
    // de la relación (del mapa) y una descripción breve. Cabe en un fragmento (el servidor corta a 1500 caracteres).
    var MAX_REQUISITOS = 6;
    function fragmentoMapa(b, c) {
        var lineas = (c.rqi || []).slice(0, MAX_REQUISITOS).map(function (p) {
            var r = b.concepto(p[0]);
            if (!r) return null;
            var capitulo = String(r.ru || '').split(' › ')[0];
            return (p[1] ? t('- Necesita «{concepto}» ({capitulo}): {porque}', {concepto: r.ti, capitulo: capitulo, porque: recortar(p[1], 220)})
                         : t('- Necesita «{concepto}» ({capitulo}).', {concepto: r.ti, capitulo: capitulo})) +
                   ' [«' + r.ti + '»: ' + recortar(r.tx, 140) + ']';
        }).filter(Boolean);
        if (!lineas.length) return null;
        return {ti: t('Mapa de conceptos: requisitos de «{concepto}»', {concepto: c.ti}), ru: t('Mapa de conceptos del libro'),
                tx: t('Según el mapa de conceptos del libro, para entender «{concepto}» hace falta antes:', {concepto: c.ti}) + '\n' + lineas.join('\n'),
                u: 'Mapa/index.html#c=' + encodeURIComponent(c.id), t: 'm'};
    }

    // Los fragmentos que se mandan al modelo, CON el mapa: primero, de cada concepto que nombra la pregunta (como mucho
    // 2), su ficha, la sección donde se explica y sus requisitos según el mapa; después, los mejores resultados de la
    // búsqueda (fragmentosPara), sin repetir, hasta `max`. Sin conceptos nombrados, lo mismo que fragmentosPara.
    // La misma selección la usa la evaluación (herramientas/asistente/evaluar.mjs; --sin-mapa compara con la de antes).
    var MAX_ANCLADOS = 2;
    // `extra`: más conceptos que anclar si queda sitio (los que define la sección de un trozo seleccionado), detrás
    // de los que nombra la pregunta
    function fragmentosConMapa(b, res, pregunta, max, extra) {
        max = max || 8;
        var anclados = conceptosNombrados(res, pregunta, MAX_ANCLADOS);
        (extra || []).forEach(function (c) {
            if (anclados.length < MAX_ANCLADOS && !anclados.some(function (a) { return a.id === c.id; })) anclados.push(c);
        });
        if (!anclados.length) return fragmentosPara(res, max);
        var primero = [], mapa = [];
        anclados.forEach(function (c) {
            primero.push(c);
            // la sección donde se explica: el trozo de ella que mejor puntúa en la búsqueda o, si no sale, el primero
            var trozo = null;
            for (var i = 0; i < res.length && !trozo; i++) if (res[i].doc.t === 's' && res[i].doc.u === c.u) trozo = res[i].doc;
            trozo = trozo || b.trozoDe(c.u);
            if (trozo) primero.push(trozo);
            var m = fragmentoMapa(b, c);
            if (m) mapa.push(m);
        });
        var delante = fragmentosPara(primero.map(function (d) { return {doc: d}; }), primero.length);
        var vistos = new Set(delante.map(function (f) { return f.t === 's' ? f.u : f.t + '|' + f.u + '|' + f.ti; }));
        var resto = fragmentosPara(res.filter(function (r) {
            var d = r.doc;
            return !vistos.has(d.t === 's' ? d.u : d.t + '|' + d.u + '|' + d.ti);
        }), Math.max(0, max - delante.length - mapa.length));
        return delante.concat(mapa, resto);
    }

    var nucleo = {crearBuscador: crearBuscador, fichas: fichas, normalizar: normalizar, fragmento: fragmento,
                  fragmentosPara: fragmentosPara, fragmentosConMapa: fragmentosConMapa, conceptosNombrados: conceptosNombrados};
    if (typeof window !== 'undefined') window.LibroAsistente = nucleo;
    if (typeof module !== 'undefined') module.exports = nucleo;
    if (typeof document === 'undefined') return;          // (en Node: solo el núcleo)

    // ------------------------------------------------------------ la página
    var RAIZ = new URL('../', document.currentScript.src).href;
    var MD = document.currentScript.src.replace(/[^/]*$/, '');
    var pagina = decodeURIComponent(location.href.split('#')[0].split('?')[0]).replace(decodeURIComponent(RAIZ), '');
    var buscador = null, cargando = null, panel = null, entrada = null, zona = null, redactarYa = false;
    var contexto = null, chip = null;    // el trozo del texto seleccionado sobre el que se pregunta: {texto, seccion}

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function enlace(u) { return new URL(u, RAIZ).href; }
    // Un enlace a OTRA página se abre en una pestaña nueva (así no se pierde lo que muestra el asistente);
    // uno a la misma página solo baja a la sección, y el panel sigue abierto
    function destino(u) {
        return u.split('#')[0] === pagina ? '' : ' target="_blank" rel="noopener"';
    }
    function a(u, clase, dentro, titulo) {
        return '<a class="' + clase + '" href="' + esc(enlace(u)) + '"' + destino(u) +
               (titulo ? ' title="' + esc(titulo) + '"' : '') + '>' + dentro + '</a>';
    }
    function resaltar(texto, q) {
        return esc(texto).replace(/[^\s.,;:()¿?¡!«»"]+/g, function (w) {
            var f = fichas(w.replace(/&[a-z]+;/g, ''));
            return f.length && q.indexOf(f[0]) >= 0 ? '<mark>' + w + '</mark>' : w;
        });
    }

    function cargarIndice() {
        if (buscador) return Promise.resolve(buscador);
        if (cargando) return cargando;
        cargando = new Promise(function (ok, mal) {
            var s = document.createElement('script');
            s.src = MD + 'asistente_indice.js';
            s.onload = function () {
                buscador = crearBuscador((window.LIBRO_ASISTENTE || {}).docs || []);
                ok(buscador);
            };
            s.onerror = function () { mal(new Error(t('no se ha podido leer md/asistente_indice.js'))); };
            document.head.appendChild(s);
        });
        return cargando;
    }

    // Las preguntas de ejemplo salen de los conceptos del PROPIO códice (de su índice): ningún códice ve las de otro.
    // Unos nombres de conceptos, repartidos por el libro (siempre los mismos), y, para el que tiene la cadena de
    // requisitos más larga, «¿Qué necesito para entender «…»?». Sin conceptos, los títulos de las secciones.
    function ejemplosDelLibro() {
        var docs = (window.LIBRO_ASISTENTE || {}).docs || [];
        var cs = docs.filter(function (d) { return d.t === 'c' && d.ti; });
        if (!cs.length) return docs.filter(function (d) { return d.t === 's' && d.ti; })
            .filter(function (d, i, v) { return v.findIndex(function (x) { return x.ti === d.ti; }) === i; })
            .slice(0, 5).map(function (d) { return d.ti; });
        var n = Math.min(5, cs.length), paso = cs.length / n, elegidos = [];
        for (var i = 0; i < n; i++) elegidos.push(cs[Math.floor(i * paso)]);
        var largo = cs.reduce(function (m, d) { return (d.it && d.it[0]) > ((m.it && m.it[0]) || 1) ? d : m; }, {});
        var lista = elegidos.filter(function (d) { return d !== largo; }).map(function (d) { return d.ti; });
        if (largo.ti) lista.push(t('¿Qué necesito para entender «{concepto}»?', {concepto: largo.ti}));
        return lista;
    }

    function pintarAyuda() {
        var ejemplos = buscador ? ejemplosDelLibro() : [];
        if (!buscador) cargarIndice().then(function () { if (zona.querySelector('.asis-ayuda')) pintarAyuda(); }, function () {});
        zona.innerHTML = '<p class="asis-nota asis-ayuda">' +
            t('Escribe una duda o un tema. El asistente busca en el libro (conceptos, secciones, funciones de las librerías y enunciados de ejercicios) y te enlaza lo que mejor responde.') + '</p>' +
            (ejemplos.length ? '<p class="asis-nota">' + t('Por ejemplo:') + ' ' + ejemplos.map(function (e) {
                return '<button type="button" class="asis-ejemplo">' + esc(e) + '</button>';
            }).join(' ') + '</p>' : '');
        zona.querySelectorAll('.asis-ejemplo').forEach(function (bt) {
            bt.addEventListener('click', function () { entrada.value = bt.textContent; preguntar(); });
        });
        zona.appendChild(botonesLibro());
        // Privacidad: qué sale del navegador y adónde (PLAN_ASISTENTE.md, «Privacidad»)
        var priv = document.createElement('p');
        priv.className = 'asis-nota asis-privacidad';
        zona.appendChild(priv);
        hayModelo().catch(function () { return false; }).then(function (si) {
            var texto = !si ? t('La búsqueda se hace en tu navegador: lo que escribes no sale de él, y el asistente no guarda nada.')
                : destinoModelo ? t('La búsqueda se hace en tu navegador. «Redactar» y «Explícame esto» mandan tu pregunta y los fragmentos del libro, a través de tu servidor del códice, al modelo que has configurado ({destino}); lo que haga con ellos depende de ese servicio. El asistente no guarda las conversaciones.', {destino: destinoModelo})
                : t('La búsqueda se hace en tu navegador. «Redactar» y «Explícame esto» mandan tu pregunta y los fragmentos del libro, a través de tu servidor del códice, al modelo que has configurado; lo que haga con ellos depende de ese servicio. El asistente no guarda las conversaciones.');
            window.libroIcono.poner(priv, 'candado', texto);
        });
    }

    // ¿La pregunta busca un CAMINO para aprender algo? (en el idioma del códice: IDIOMAS_BUSQUEDA, arriba)
    var INTENCION_RUTA = BUSQUEDA.ruta;

    // El enlace al curso que monta el mapa (Mapa/curso.html) con un itinerario hasta el concepto
    function itinerarioDe(d) {
        if (!d.id || !d.it || d.it[0] < 2) return '';
        return a('Mapa/curso.html#o=' + encodeURIComponent(d.id), 'asis-itin', window.libroIcono('brujula') + t('Itinerario para llegar aquí'),
                 t('Un curso montado con lo que hace falta para «{concepto}»', {concepto: d.ti})) +
               ' <span class="asis-ruta">' + tn(d.it[1], '{conceptos} conceptos de {n} capítulo', '{conceptos} conceptos de {n} capítulos',
                                               {conceptos: d.it[0]}) + '</span>';
    }

    function grupo(titulo, items) {
        return items.length ? '<h4 class="asis-grupo">' + titulo + '</h4>' + items.join('') : '';
    }

    function pintar(res, q) {
        var vistos = new Set(), por = {c: [], s: [], f: [], ep: [], i: []};
        res.forEach(function (r, k) {
            var d = r.doc, clave = d.t + '|' + d.u + '|' + d.ti;
            if (vistos.has(clave)) return;
            vistos.add(clave);
            var g = d.t === 'e' || d.t === 'p' ? 'ep' : d.t;
            if (g === 'i' && k >= 12) return;                 // un itinerario, solo si está entre lo mejor
            var max = {c: 3, s: 5, f: 3, ep: 3, i: 2}[g];
            if (por[g].length >= max) return;
            if (g === 's' && por.s.some(function (x) { return x.u === d.u; })) return;   // un trozo por sección
            por[g].push(d);
        });
        var html = '';
        var texto = normalizar(entrada ? entrada.value : '');
        // «Ponme a prueba sobre X»: preguntas de autoevaluación del concepto (las del recuadro «¿Lo has entendido?»
        // de su capítulo; md/autoevaluacion.js). El concepto: el que nombra la pregunta o, si no, el primero encontrado.
        var prueba = null;
        if (INTENCION_PRUEBA.test(texto) && window.LibroAutoevaluacion) {
            prueba = conceptoNombrado(res, texto, function (d) { return true; }) ||
                     (res.filter(function (r) { return r.doc.t === 'c'; })[0] || {}).doc || null;
            if (prueba) {
                html += '<div class="asis-prueba md" id="asis-prueba"><h4 class="asis-grupo">' +
                    t('Ponte a prueba: {concepto}', {concepto: esc(prueba.ti)}) + '</h4></div>';
            }
        }
        // Si la pregunta pide un camino Y nombra un concepto (su nombre o un alias, tal cual), el itinerario hasta él,
        // destacado arriba. Si nombra varios, el de nombre más largo («Q-learning con una red» antes que «Q-learning»).
        var meta = !prueba && INTENCION_RUTA.test(texto) ? conceptoNombrado(res, texto, itinerarioDe) : null;
        if (meta) {
            html += '<div class="asis-ruta-destacada">' +
                    t('Para llegar a <strong>{concepto}</strong>: {itinerario}', {concepto: esc(meta.ti), itinerario: itinerarioDe(meta)}) +
                    '<br><span class="asis-ruta">' +
                    t('El curso reúne, en orden de estudio, las secciones que hacen falta (completas las más cercanas; el resto, en resumen).') +
                    '</span></div>';
        }
        html += grupo(t('Conceptos'), por.c.map(function (d) {
            return '<div class="asis-res"><a class="asis-tit" href="' + esc(enlace(d.u)) + '"' + destino(d.u) + '>' + esc(d.ti) + '</a>' +
                '<div class="asis-ruta">' + esc(d.ru) + '</div>' +
                '<div class="asis-txt">' + resaltar(d.tx, q) + '</div>' +
                (d.rq && d.rq.length ? '<div class="asis-req">' + t('Necesita: {lista}', {lista: d.rq.map(esc).join(', ')}) + '</div>' : '') +
                (d.re ? '<details class="asis-mas"><summary>' + t('Lo mínimo para usarlo') + '</summary>' + resaltar(d.re, q) + '</details>' : '') +
                (itinerarioDe(d) ? '<div class="asis-itinerario">' + itinerarioDe(d) + '</div>' : '') +
                '</div>';
        }));
        html += grupo(t('Itinerarios'), por.i.map(function (d) {
            return '<div class="asis-res">' + a(d.u, 'asis-tit', window.libroIcono('brujula') + esc(d.ti)) +
                '<div class="asis-ruta">' + esc(d.ru) + ' · ' +
                tn(d.it[1], '{conceptos} conceptos de {n} capítulos', '{conceptos} conceptos de {n} capítulos', {conceptos: d.it[0]}) + '</div>' +
                '<div class="asis-txt">' + resaltar(d.tx, q) + '</div></div>';
        }));
        html += grupo(t('En el libro'), por.s.map(function (d) {
            return '<div class="asis-res"><a class="asis-tit" href="' + esc(enlace(d.u)) + '"' + destino(d.u) + '>' + esc(d.ti) + '</a>' +
                '<div class="asis-ruta">' + esc(d.ru) + '</div>' +
                '<div class="asis-txt">' + resaltar(fragmento(d.tx, q), q) + '</div></div>';
        }));
        html += grupo(t('En las librerías'), por.f.map(function (d) {
            return '<div class="asis-res"><a class="asis-tit" href="' + esc(enlace(d.u)) + '"' + destino(d.u) + '><code>' + esc(d.ti) + '</code></a>' +
                ' <span class="asis-ruta">' + esc(d.ru) + '</span>' +
                (d.fi ? '<pre class="asis-firma">' + esc(d.fi) + '</pre>' : '') +
                (d.tx ? '<div class="asis-txt">' + resaltar(fragmento(d.tx, q, 26), q) + '</div>' : '') + '</div>';
        }));
        html += grupo(t('Ejercicios y proyectos'), por.ep.map(function (d) {
            return '<div class="asis-res"><a class="asis-tit" href="' + esc(enlace(d.u)) + '"' + destino(d.u) + '>' + esc(d.ti) + '</a>' +
                '<div class="asis-ruta">' + esc(d.ru) + '</div>' +
                '<div class="asis-txt">' + resaltar(fragmento(d.tx, q, 26), q) + '</div></div>';
        }));
        zona.innerHTML = html || '<p class="asis-nota">' +
            t('No he encontrado nada en el libro con esas palabras. Prueba con otras (el nombre de un algoritmo, de un concepto o de una función).') + '</p>';
        var hueco = document.getElementById('asis-prueba');
        if (hueco) {
            var pagina = String(prueba.u || '').replace(/^Temas\//, '').split('#')[0];
            window.LibroAutoevaluacion.ponerConcepto(hueco, pagina, prueba.id, 5).then(function (n) {
                var caja = hueco.querySelector('details.autoeval');
                if (caja) { caja.open = true; caja.dispatchEvent(new Event('toggle')); }
                if (!n) {
                    hueco.insertAdjacentHTML('beforeend', '<p class="asis-nota">' +
                        t('Aún no hay preguntas de autoevaluación de este concepto. Prueba con otro, o mira los recuadros «¿Lo has entendido?» al final de las secciones de su capítulo.') + '</p>');
                } else if (n > 5) {
                    hueco.insertAdjacentHTML('beforeend', '<p class="asis-nota">' +
                        t('Hay {n} preguntas de este concepto: el resto, en {enlace}.', {n: n, enlace: a(prueba.u, 'asis-tit', t('su capítulo'))}) + '</p>');
                }
            }).catch(function () { hueco.remove(); });
        }
    }

    // ¿Pide preguntas para comprobar lo que sabe? (en el idioma del códice: IDIOMAS_BUSQUEDA, arriba)
    var INTENCION_PRUEBA = BUSQUEDA.prueba;

    // El concepto que NOMBRA la pregunta (su nombre o un alias, tal cual) entre los resultados, el de nombre más largo,
    // entre los que cumplen `valido`; o null
    function conceptoNombrado(res, texto, valido) {
        var meta = null, largo = 0;
        res.slice(0, 60).forEach(function (r) {
            var d = r.doc;
            if (d.t !== 'c' || !valido(d)) return;
            [d.ti].concat(d.al ? d.al.split(/,\s*/) : []).forEach(function (n) {
                n = normalizar(n).replace(/\s*\(.*\)$/, '').trim();      // «Búsqueda A* (A estrella)» → «búsqueda a*»
                if (n.length < 2 || n.length <= largo) return;
                var re = new RegExp('(^|[^a-z0-9])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])');
                if (re.test(texto)) { meta = d; largo = n.length; }
            });
        });
        return meta;
    }

    // ------------------------------------------------------------ motor con modelo: el servidor del libro (fase 2)
    // Como ejecutable.js: si la página la sirve el propio servidor, él; si no (la web del libro), el del alumno, en el
    // puerto en que lo encuentre servidor.js (hayModelo, abajo, lo deja aquí antes de preguntarle nada)
    var SERVIDOR = window.LIBRO_SERVIDOR || 'http://127.0.0.1:8100';
    var servidor = null;                 // promesa: ¿hay servidor con modelo configurado? (true/false)
    var conServidor = false;             // ¿hay servidor (aunque no tenga modelo)? Entonces se puede configurar uno
    var destinoModelo = '';                 // (adónde van las peticiones al modelo: /api/salud, para el aviso de privacidad)
    function hayModelo() {
        if (servidor) return servidor;
        if (!window.libroServidor) return (servidor = Promise.resolve(false));
        servidor = window.libroServidor().then(function (s) {
            if (!s) return false;
            SERVIDOR = s.url;
            nucleo.servidor = s.url;
            conServidor = true;
            destinoModelo = String(s.salud.asistente_destino || '');
            return s.salud.asistente === true;
        });
        return servidor;
    }
    // La página del servidor para configurar el modelo de lenguaje (Julia/Servidor/paginas/modelo.html): se abre desde
    // él, nunca desde la web, que no puede tocar esa configuración
    function enlaceModelo(texto) {
        return '<a href="' + SERVIDOR + '/configurar-modelo" target="_blank" rel="noopener">' + texto + '</a>';
    }

    // La respuesta del modelo: Markdown mínimo, fórmulas para MathJax y citas [n] enlazadas a los fragmentos.
    // Devuelve {html, citados} (los números de fragmento que cita, en orden de aparición).
    // El párrafo de lo que el modelo añade y no sale del libro empieza por esta marca (las instrucciones de su idioma,
    // md/idiomas/asistente_<código>.js, la piden en él; la española vale siempre)
    var MARCA_FUERA = new RegExp('^\\s*(<strong>)?\\s*(Fuera del libro|' +
                                 t('Fuera del libro').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')\\b');
    function respuestaHTML(texto, frag) {
        var guardadas = [], citados = [];
        function guardar(s) { guardadas.push(s); return '\u0000' + (guardadas.length - 1) + '\u0000'; }
        var h = String(texto);
        // 1. Código y fórmulas, aparte (que el resto del formato no los toque). MathJax, como lo configura
        //    markdeep, reconoce \( \) y \[ \], no $: se traducen.
        h = h.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, function (_, c) { return guardar('<pre class="asis-firma">' + esc(c) + '</pre>'); });
        h = h.replace(/`([^`\n]+)`/g, function (_, c) { return guardar('<code>' + esc(c) + '</code>'); });
        h = h.replace(/\$\$([\s\S]+?)\$\$/g, function (_, m) { return guardar('\\[' + esc(m) + '\\]'); });
        h = h.replace(/\$([^$\n]+?)\$/g, function (_, m) { return guardar('\\(' + esc(m) + '\\)'); });
        // 2. El texto
        h = esc(h).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/(^|\n)\s*[*-]\s+/g, '$1• ')
            // (la cursiva, *así*: pegada a lo que marca, y con un espacio o un signo a cada lado)
            .replace(/(^|[\s(«"“¡¿])\*(?=\S)([^*\n]*?\S)\*(?=$|[\s.,;:!?)»"”])/g, '$1<em>$2</em>');
        h = h.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, function (m, lista) {
            return lista.split(/\s*,\s*/).map(function (n) {
                var f = frag[+n - 1];
                if (!f) return '[' + n + ']';
                if (citados.indexOf(+n) < 0) citados.push(+n);
                return a(f.u, 'asis-cita', '[' + n + ']', f.ti + ' — ' + f.ru);
            }).join('');
        });
        h = h.replace(/\u0000(\d+)\u0000/g, function (_, k) { return guardadas[+k]; });
        var html = h.split(/\n{2,}/).map(function (p) {
            if (/^<pre/.test(p)) return p;
            // lo que el modelo añade y no sale del libro («Explícame esto»), en un párrafo marcado aparte
            // (la marca, en el idioma de las instrucciones del modelo: «Fuera del libro», «Outside the book»)
            var fuera = MARCA_FUERA.test(p);
            return '<p' + (fuera ? ' class="asis-fuera"' : '') + '>' + p.replace(/\n/g, '<br>') + '</p>';
        }).join('');
        return {html: html, citados: citados};
    }

    // MathJax: el que carga markdeep (con su configuración); si la página no tiene fórmulas no lo ha cargado
    var mathjax = null;
    function conMathJax() {
        if (window.MathJax && MathJax.typesetPromise) return Promise.resolve();
        if (mathjax) return mathjax;
        mathjax = new Promise(function (ok, mal) {
            // Solo se carga si NADIE lo ha pedido (ver autoevaluacion.js: cargarlo dos veces rompía MathJax)
            if (!window.MathJax && !document.querySelector('script[src*="mathjax"]')) {
                window.MathJax = {loader: {load: ['input/tex', 'output/chtml', '[tex]/mathtools', '[tex]/boldsymbol', '[tex]/color', '[tex]/cancel']},
                                  tex: {packages: {'[+]': ['mathtools', 'boldsymbol', 'color', 'cancel']}, tags: 'ams'}};
                var s = document.createElement('script');
                s.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-chtml.js';     // el mismo que markdeep
                s.onerror = mal;
                document.head.appendChild(s);
            }
            (function esperar() {
                if (window.MathJax && MathJax.startup && MathJax.startup.promise) MathJax.startup.promise.then(ok, mal);
                else setTimeout(esperar, 100);
            })();
        });
        return mathjax;
    }

    // Una respuesta del modelo ({respuesta, ...}) en `caja`: el texto con sus citas, las fuentes que cita (numeradas
    // como en la respuesta), una nota al pie y las fórmulas dibujadas. También la usa «¿Por qué falla?» (ejecutable.js).
    function pintarRespuesta(caja, j, frag, rotulo, pie) {
        var r = respuestaHTML(j.respuesta, frag);
        var fuentes = r.citados.sort(function (x, y) { return x - y; }).map(function (n) {
            var f = frag[n - 1];
            return '<li value="' + n + '">' + a(f.u, 'asis-tit', esc(f.ti)) + ' <span class="asis-ruta">' + esc(f.ru) + '</span></li>';
        }).join('');
        caja.innerHTML = '<div class="asis-respuesta">' + r.html + '</div>' +
            (fuentes ? '<div class="asis-fuentes"><div class="asis-grupo">' + esc(rotulo) + '</div><ol>' + fuentes + '</ol></div>' : '') +
            '<div class="asis-ruta">' + esc(pie) + '</div>';
        dibujar([caja]);
    }
    // Dibuja las fórmulas de esos elementos, en la cola común de md/autoevaluacion.js (dos dibujos de MathJax a la vez
    // dejan las fórmulas en TeX)
    function dibujar(nodos) {
        if (!nodos.length) return;
        if (window.libroDibujarFormulas) { window.libroDibujarFormulas(nodos); return; }
        conMathJax().then(function () { return MathJax.typesetPromise(nodos); }).catch(function () {});
    }
    nucleo.pintarRespuesta = pintarRespuesta;
    nucleo.servidor = SERVIDOR;

    function redactar(caja, texto, frag) {
        var t0 = Date.now(), reloj;
        caja.innerHTML = '<p class="asis-nota">' +
            tn(frag.length, 'Redactando una respuesta a partir de {n} fragmentos del libro…', 'Redactando una respuesta a partir de {n} fragmentos del libro…') +
            ' <span class="asis-reloj">0 s</span></p>';
        reloj = setInterval(function () {
            var r = caja.querySelector('.asis-reloj');
            if (r) r.textContent = Math.round((Date.now() - t0) / 1000) + ' s';
        }, 1000);
        fetch(SERVIDOR + '/api/preguntar', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({pregunta: texto, pagina: pagina, fragmentos: frag})
        }).then(function (r) { return r.json(); }).then(function (j) {
            clearInterval(reloj);
            if (j.error) throw new Error(j.error);
            pintarRespuesta(caja, j, frag, t('Fuentes de esta respuesta'),
                t('Redactada por {modelo} ({segundos} s) solo con fragmentos del libro. Puede equivocarse: compruébalo en las fuentes.',
                  {modelo: j.modelo, segundos: j.segundos}));
        }).catch(function (e) {
            clearInterval(reloj);
            caja.innerHTML = '<p class="asis-nota">' + t('No se ha podido redactar la respuesta: {error}', {error: esc(e.message)}) + '</p>';
        });
    }

    // ------------------------------------------------------------ «Explícame esto»: un trozo seleccionado, con su contexto
    // Al modelo no le basta el trozo: se le manda (1) lo que lo rodea (el párrafo y el anterior, o el bloque !!! entero si
    // es corto; y capítulo › sección › subsección), (2) el trozo en su forma ORIGINAL (las fórmulas en LaTeX, no los
    // glifos de MathJax; si es código, el bloque entero, su salida y la ayuda de las funciones de las librerías que usa)
    // y (4) el ORDEN DE LECTURA (Temas/indice.json: qué capítulos van antes y después; los fragmentos de capítulos
    // posteriores van marcados). El servidor (Asistente.explicar_seleccion) permite añadir lo que no está en el libro,
    // marcado «Fuera del libro». Tras cada explicación: «Más sencillo», «Con un ejemplo» y «¿Qué necesito saber antes?».

    // Las fórmulas de la página: el elemento que dibuja MathJax → su TeX ($…$ o $$…$$)
    function formulas() {
        var m = new Map();
        try {
            MathJax.startup.document.getMathItemsWithin(document.body).forEach(function (it) {
                if (it.typesetRoot) m.set(it.typesetRoot, it.display ? '$$' + it.math + '$$' : '$' + it.math + '$');
            });
        } catch (e) { /* sin MathJax: no hay fórmulas */ }
        return m;
    }
    var BLOQUE_HTML = /^(P|DIV|LI|UL|OL|BR|H\d|TR|PRE|BLOCKQUOTE|DD|DT|TABLE)$/;
    // El texto de un rango de la página con las fórmulas en TeX (y saltos de línea entre bloques)
    function textoOriginal(rango, tex) {
        var raiz = rango.commonAncestorContainer, el = raiz.nodeType === 1 ? raiz : raiz.parentElement, out = [];
        var dentro = el && el.closest('mjx-container');
        if (dentro) return tex.get(dentro) || dentro.textContent;
        (function visitar(n) {
            if (!rango.intersectsNode(n)) return;
            if (n.nodeType === 3) {
                out.push(n.data.slice(n === rango.startContainer ? rango.startOffset : 0,
                                      n === rango.endContainer ? rango.endOffset : n.data.length));
                return;
            }
            if (n.nodeType !== 1 || /^(SCRIPT|STYLE|BUTTON|TEXTAREA)$/.test(n.tagName)) return;
            if (tex.has(n)) { out.push(tex.get(n)); return; }
            if (n.tagName === 'MJX-CONTAINER') { out.push(n.textContent); return; }
            for (var c = n.firstChild; c; c = c.nextSibling) visitar(c);
            if (BLOQUE_HTML.test(n.tagName)) out.push('\n');
        })(raiz);
        return out.join('').replace(/[ \t ]+/g, ' ').replace(/ *\n[\s]*/g, '\n').trim();
    }
    function textoDe(el, tex) {
        var r = document.createRange();
        r.selectNodeContents(el);
        return textoOriginal(r, tex);
    }
    function limpiarTitulo(s) { return String(s || '').replace(/^\s*[\d.]+\s+/, '').replace(/\s+/g, ' ').trim(); }

    // Capítulo › sección › subsección del nodo: los encabezados que lo contienen
    function rutaDe(nodo) {
        var hs = document.querySelectorAll('h1, h2, h3, h4, h5'), pila = [];
        for (var i = 0; i < hs.length; i++) {
            if (!(hs[i].compareDocumentPosition(nodo) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
            var nivel = +hs[i].tagName[1];
            while (pila.length && pila[pila.length - 1].nivel >= nivel) pila.pop();
            pila.push({nivel: nivel, titulo: limpiarTitulo(hs[i].textContent)});
        }
        var ruta = pila.map(function (p) { return p.titulo; });
        if (!pila.length || pila[0].nivel > 1) ruta.unshift(limpiarTitulo(document.title));
        return ruta.filter(Boolean).join(' › ');
    }

    // Lo que rodea al nodo: el bloque !!! entero si es corto; si no, su párrafo (o lista) y el anterior
    var PARRAFO = 'p, li, dd, dt, td, th, blockquote, pre, .ej';
    function entornoDe(nodo, tex) {
        var bloque = nodo.closest('.admonition');
        if (bloque) {
            var todo = textoDe(bloque, tex);
            if (todo.length <= 2500) return todo;
        }
        var el = nodo.closest(PARRAFO);
        if (!el) return '';
        if (el.tagName === 'LI') el = el.closest('ul, ol') || el;
        if (el.tagName === 'TD' || el.tagName === 'TH') el = el.closest('table') || el;
        var codigo = el.closest('.ej, pre');
        if (codigo) el = codigo;                    // (el código ya va entero aparte: de él, solo el párrafo de antes)
        var partes = codigo ? [] : [textoDe(el, tex)];
        // (markdeep envuelve los listados en un div: el párrafo de antes es hermano del envoltorio)
        while (!el.previousElementSibling && el.parentElement && !el.parentElement.matches('section, .admonition, body, .md'))
            el = el.parentElement;
        var ant = el.previousElementSibling;
        while (ant && !ant.textContent.trim() && ant.tagName === 'P') ant = ant.previousElementSibling;   // (markdeep deja <p></p>)
        if (ant && /^(P|UL|OL|BLOCKQUOTE)$/.test(ant.tagName)) partes.unshift(recortarInicio(textoDe(ant, tex), 1200));
        return recortar(partes.join('\n\n'), 3000);
    }
    function recortarInicio(s, n) { return s.length <= n ? s : '…' + s.slice(s.length - n).replace(/^\S*\s+/, ''); }

    // El bloque !!! en que está el nodo: su tipo (def, teorema, ejercicio…) y su título
    function bloqueDe(nodo, tex) {
        var b = nodo.closest('.admonition');
        if (!b) return null;
        var tipo = Array.prototype.filter.call(b.classList, function (c) { return c !== 'admonition'; })[0] || '';
        var tit = b.querySelector('.admonition-title');
        return {tipo: tipo, titulo: tit ? textoDe(tit, tex) : ''};
    }

    // El trozo para ENSEÑARLO («Sobre: …»), con sus fórmulas dibujadas y sin partir ninguna al recortarlo. Las fórmulas se
    // marcan al leerlas de la página, no se buscan entre dólares: en un bloque de código, `$x` no es una fórmula.
    var MAX_CITA = 140;
    function citaDe(rango, tex) {
        var lista = [], marcas = new Map();
        tex.forEach(function (f, el) {
            marcas.set(el, '\u0000' + lista.length + '\u0000');
            lista.push(f.replace(/^(\$\$?)([\s\S]*)\1$/, '$2'));
        });
        var partes = textoOriginal(rango, marcas).replace(/[ \t\n\r]+/g, ' ').split('\u0000'), html = '', largo = 0;
        for (var i = 0; i < partes.length; i++) {               // (las impares, el número de una fórmula)
            var formula = i % 2 ? lista[+partes[i]] : null, queda = Math.max(0, MAX_CITA - largo);
            // lo que ocupa una fórmula, más o menos: cada orden de TeX, un signo; las llaves y los índices, nada
            var n = formula === null ? partes[i].length : formula.replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}_^\s]/g, '').length;
            if (n > queda && html) return html + (formula === null ? esc(partes[i].slice(0, queda)) : '') + '…';
            if (n > queda && formula === null) return esc(partes[i].slice(0, queda)) + '…';
            html += formula === null ? esc(partes[i]) : '<span class="asis-formula">\\(' + esc(enLinea(formula)) + '\\)</span>';
            largo += n;
        }
        return html;
    }
    // Una fórmula centrada, para ponerla en una línea de texto: sin su número ni su etiqueta (repetida, MathJax da un
    // error), y los entornos que solo valen centrados, por los que valen dentro de otra fórmula
    function enLinea(f) {
        return f.replace(/\\(label|tag\*?)\s*\{[^{}]*\}|\\(nonumber|notag)(?![a-zA-Z])/g, '')
                .replace(/\\(begin|end)\{(equation|displaymath|math)\*?\}/g, '')
                .replace(/\\(begin|end)\{(align|eqnarray|flalign)\*?\}/g, '\\$1{aligned}')
                .replace(/\\(begin|end)\{(gather|multline)\*?\}/g, '\\$1{gathered}');
    }

    // Todo lo que se manda de una selección (su rango, el nodo en que empieza y su texto, tal como se ve)
    function contextoDe(rango, nodo, txt) {
        var tex = formulas();
        var c = {texto: txt, seccion: seccionDe(nodo), original: recortar(textoOriginal(rango, tex), 1500),
                 cita: citaDe(rango, tex), ruta: rutaDe(nodo), entorno: entornoDe(nodo, tex), bloque: bloqueDe(nodo, tex), codigo: null};
        var ej = window.LibroEjecutable && window.LibroEjecutable.bloqueDe(nodo);
        var pre = nodo.closest('pre');
        if (ej) c.codigo = ej;
        else if (pre) c.codigo = {codigo: pre.textContent.trim(), salida: ''};
        return c;
    }

    // El orden de lectura (Temas/indice.json): el capítulo de esta página, los de antes y los de después. Si el lector
    // sigue un CURSO (lo apunta su página, md/cursos.js, en sessionStorage), el orden es el del curso: los capítulos de
    // su itinerario, en su orden, y aparte los del libro que el curso no lleva (`fuera`); y va el curso, para el modelo
    var orden = null;
    function cursoDelLector() {
        var c = null;
        try { c = JSON.parse(sessionStorage.getItem('libro-curso') || 'null'); } catch (e) { /* sin almacenamiento */ }
        if (!c || !c.id) return Promise.resolve(null);
        var leer = function (global, ruta) {
            return window[global] ? Promise.resolve(window[global])
                : cargarScriptInstr(RAIZ + ruta).then(function () { return window[global]; }, function () { return null; });
        };
        var curso = window.LIBRO_CURSO && window.LIBRO_CURSO.id === c.id ? Promise.resolve(window.LIBRO_CURSO)
            : cargarScriptInstr(RAIZ + 'Cursos/' + encodeURIComponent(c.id) + '/curso.js').then(function () { return window.LIBRO_CURSO; },
                                                                                               function () { return null; });
        return Promise.all([curso, leer('LIBRO_MANIFIESTO', 'libro.js')]).then(function (r) {
            var C = r[0], M = r[1];
            if (!C || C.id !== c.id || !M) return null;
            var carpetaDe = {};
            (M.unidades || []).forEach(function (u) { carpetaDe[u.id] = String(u.pagina || '').split('/')[1]; });
            var carpetas = [];
            (C.itinerario || []).forEach(function (g) {
                (g.unidades || []).forEach(function (id) {
                    var k = carpetaDe[id];
                    if (k && carpetas.indexOf(k) < 0) carpetas.push(k);
                });
            });
            return carpetas.length ? {titulo: C.titulo || C.id, titulacion: C.titulacion || '', institucion: C.institucion || '',
                                      carpetas: carpetas} : null;
        }).catch(function () { return null; });
    }
    function ordenLectura() {
        if (orden) return orden;
        var indice = fetch(RAIZ + 'Temas/indice.json').then(function (r) { return r.ok ? r.json() : null; });
        orden = Promise.all([indice, cursoDelLector()]).then(function (r) {
            var j = r[0], curso = r[1], caps = [];
            ((j && j.partes) || []).forEach(function (p) { (p.capitulos || []).forEach(function (c) { caps.push(c); }); });
            var titulo = function (c) { return String(c.titulo || c.carpeta).replace(/<[^>]*>/g, ''); };
            var m = /^Temas\/([^\/]+)\//.exec(pagina), porCarpeta = {};
            caps.forEach(function (c) { porCarpeta[c.carpeta] = c; });
            if (!m || !porCarpeta[m[1]]) return null;
            // (con curso, si esta página está en él: su orden; si no está, el del libro, diciendo que el curso no la lleva)
            var enCurso = curso && curso.carpetas.indexOf(m[1]) >= 0;
            var lista = enCurso ? curso.carpetas.filter(function (k) { return porCarpeta[k]; }).map(function (k) { return porCarpeta[k]; }) : caps;
            var pos = {}, k = -1, fuera = {};
            lista.forEach(function (c, i) { pos[c.carpeta] = i; if (c.carpeta === m[1]) k = i; });
            if (enCurso) caps.forEach(function (c) { if (!(c.carpeta in pos)) fuera[c.carpeta] = true; });
            return {capitulo: titulo(lista[k]), anteriores: lista.slice(0, k).map(titulo), posteriores: lista.slice(k + 1).map(titulo),
                    fuera: caps.filter(function (c) { return fuera[c.carpeta]; }).map(titulo),
                    curso: curso ? {titulo: curso.titulo, titulacion: curso.titulacion, institucion: curso.institucion,
                                    esta: enCurso ? 'sí' : ''} : null,
                    pos: pos, k: k, carpetasFuera: fuera};
        }).catch(function () { return null; });
        return orden;
    }
    function marcarPosteriores(frag, o) {
        frag.forEach(function (f) {
            var m = /^Temas\/([^\/#]+)\//.exec(f.u || '');
            if (!o || !m) return;
            if (o.carpetasFuera[m[1]]) f.fuera = 'sí';                // (un capítulo que su curso no lleva)
            else if (o.pos[m[1]] > o.k) f.posterior = 'sí';
        });
    }

    // «¿Qué necesito saber antes?»: los requisitos (mapa) de los conceptos que nombra el trozo o, si no nombra
    // ninguno, de los primeros que encuentra la búsqueda; delante de lo demás
    function fragmentosRequisitos(b, res, busqueda) {
        var conceptos = conceptosNombrados(res, busqueda, MAX_ANCLADOS);
        if (!conceptos.length) conceptos = res.filter(function (r) { return r.doc.t === 'c'; }).slice(0, MAX_ANCLADOS)
                                              .map(function (r) { return r.doc; });
        var mapa = conceptos.map(function (c) { return fragmentoMapa(b, c); }).filter(Boolean);
        var ya = new Set(mapa.map(function (f) { return f.u; }));
        return mapa.concat(fragmentosConMapa(b, res, busqueda, 6).filter(function (f) { return !ya.has(f.u); })).slice(0, 7);
    }

    var SEGUIMIENTOS = [['sencillo', t('Más sencillo')], ['ejemplo', t('Con un ejemplo')], ['requisitos', t('¿Qué necesito saber antes?')]];

    // Los fragmentos y los datos de la explicación de un trozo (c: contextoDe): lo que se manda al servidor y lo que se
    // copia para un chat. `pregunta`: la duda del lector (puede faltar); `seguimiento`: sencillo, ejemplo o requisitos
    // Los conceptos que el mapa dice DEFINIDOS en una sección de esta página (por su título), aunque el trozo no los nombre
    function conceptosDeSeccion(seccion) {
        var s = normalizar(seccion || '');
        if (!s) return [];
        return ((window.LIBRO_ASISTENTE || {}).docs || []).filter(function (d) {
            return d.t === 'c' && d.p === pagina && normalizar(String(d.ru || '').split('›').pop()) === s;
        });
    }
    // Lo que se busca para un trozo: sus palabras y las de la duda; si tiene muy pocas (una fórmula sola, un nombre),
    // también lo que lo rodea
    function busquedaDe(c, pregunta) {
        var pocas = normalizar(c.texto).split(' ').filter(function (w) { return w.length > 2; }).length < 3;
        return (pregunta ? pregunta + ' ' : '') + c.texto + (pocas && c.entorno ? ' ' + recortar(c.entorno, 400) : '');
    }
    function prepararSeleccion(c, pregunta, seguimiento) {
        var busqueda = busquedaDe(c, pregunta);
        var ayuda = c.codigo && window.LibroEjecutable ? window.LibroEjecutable.ayuda(c.codigo.codigo) : Promise.resolve([]);
        return Promise.all([cargarIndice(), ordenLectura(), ayuda]).then(function (r) {
            var b = r[0], o = r[1];
            var res = b.buscar(busqueda, {pagina: pagina, seccion: normalizar(c.seccion)}).slice(0, 200);
            var frag = (seguimiento === 'requisitos' ? fragmentosRequisitos(b, res, busqueda)
                        : fragmentosConMapa(b, res, busqueda, 6, conceptosDeSeccion(c.seccion)));
            var ayuda = r[2].slice(0, 3), conAyuda = new Set(ayuda.map(function (f) { return f.ti; }));
            frag = ayuda.concat(frag.filter(function (f) { return !(f.t === 'f' && conAyuda.has(f.ti)); })).slice(0, 10);
            marcarPosteriores(frag, o);
            return {frag: frag, datos: {pagina: pagina, seleccion: c.original || c.texto, ruta: c.ruta, entorno: c.entorno,
                    bloque: c.bloque, codigo: c.codigo, pregunta: pregunta || '',
                    orden: o && {capitulo: o.capitulo, anteriores: o.anteriores, posteriores: o.posteriores, fuera: o.fuera, curso: o.curso},
                    seguimiento: seguimiento || '', fragmentos: frag}};
        });
    }

    // Pide la explicación de un trozo (c: contextoDe) y la dibuja en `caja`; `anterior`: la explicación que se sigue
    function explicarSeleccion(caja, c, pregunta, seguimiento, anterior) {
        var t0 = Date.now(), reloj, frag = [];
        caja.innerHTML = '<p class="asis-nota">' + (seguimiento ? t('Pensándolo otra vez…') : t('Explicando el trozo seleccionado…')) +
            ' <span class="asis-reloj">0 s</span></p>';
        reloj = setInterval(function () {
            var r = caja.querySelector('.asis-reloj');
            if (r) r.textContent = Math.round((Date.now() - t0) / 1000) + ' s';
        }, 1000);
        prepararSeleccion(c, pregunta, seguimiento).then(function (p) {
            frag = p.frag;
            p.datos.anterior = anterior || '';
            return fetch(SERVIDOR + '/api/explicar-seleccion', {
                method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(p.datos)
            });
        }).then(function (r) { return r.json(); }).then(function (j) {
            clearInterval(reloj);
            if (j.error) throw new Error(j.error);
            pintarRespuesta(caja, j, frag, t('Fuentes de esta explicación'),
                t('Explicada por {modelo} ({segundos} s) con el texto que rodea al trozo y fragmentos del libro; lo marcado «Fuera del libro» no sale de él. Puede equivocarse: compruébalo en las fuentes.',
                  {modelo: j.modelo, segundos: String(j.segundos).replace('.', (1.5).toLocaleString(I18N ? I18N.codigo : 'es').charAt(1))}));
            var seguir = document.createElement('div');
            seguir.className = 'asis-seguir';
            seguir.innerHTML = SEGUIMIENTOS.map(function (s) {
                return '<button type="button" data-seguir="' + s[0] + '">' + esc(s[1]) + '</button>';
            }).join(' ');
            caja.appendChild(seguir);
            seguir.addEventListener('click', function (e) {
                var bt = e.target.closest('button[data-seguir]');
                if (!bt) return;
                seguir.remove();
                var nueva = document.createElement('div');
                nueva.className = 'asis-redactar asis-explicacion';
                nueva.innerHTML = '<div class="asis-grupo">' + esc(bt.textContent) + '</div>';
                var dentro = document.createElement('div');
                nueva.appendChild(dentro);
                var ancla = caja.closest('.asis-redactar') || caja;     // (una tras otra, sin anidarse)
                ancla.parentNode.insertBefore(nueva, ancla.nextSibling);
                explicarSeleccion(dentro, c, pregunta, bt.getAttribute('data-seguir'), j.respuesta);
                nueva.scrollIntoView({block: 'nearest', behavior: 'smooth'});
            });
        }).catch(function (e) {
            clearInterval(reloj);
            caja.innerHTML = '<p class="asis-nota">' + t('No se ha podido explicar: {error}', {error: esc(e.message)}) + '</p>';
        });
    }

    // ------------------------------------------------------------ «Copiar para un chat»
    // Para cualquier lector (con modelo, sin él y sin servidor): la misma petición que el servidor manda al modelo
    // —las instrucciones de md/asistente_instrucciones.js, que son las suyas, y el mismo mensaje— en UN texto que se
    // pega en el chat que use. Los fragmentos llevan su enlace a la web del códice (libro.toml, [web] url), para que
    // las citas [n] se puedan comprobar desde el chat.
    // (en el idioma del códice: md/idiomas/asistente_<código>.js, si lo hay; si no, las españolas, que siempre están)
    var instrucciones = null;
    function cargarScriptInstr(src) {
        return new Promise(function (ok, mal) {
            var s = document.createElement('script');
            s.src = src;
            s.onload = ok;
            s.onerror = mal;
            document.head.appendChild(s);
        });
    }
    function cargarInstrucciones() {
        if (instrucciones) return instrucciones;
        var codigo = I18N ? I18N.codigo : 'es';
        var delIdioma = function () { return (window.LIBRO_INSTRUCCIONES_IDIOMAS || {})[codigo]; };
        var espanolas = function () {
            return window.LIBRO_INSTRUCCIONES ? Promise.resolve(window.LIBRO_INSTRUCCIONES)
                : cargarScriptInstr(MD + 'asistente_instrucciones.js').then(function () { return window.LIBRO_INSTRUCCIONES; });
        };
        instrucciones = (codigo === 'es' ? espanolas()
            : delIdioma() ? Promise.resolve(delIdioma())
            : cargarScriptInstr(MD + 'idiomas/asistente_' + codigo + '.js').then(function () { return delIdioma() || espanolas(); },
                                                                                 espanolas))
            .catch(function () {
                instrucciones = null;
                throw new Error(t('no se han podido leer las instrucciones del asistente'));
            });
        return instrucciones;
    }
    function rellenar(lineas) {
        var L = window.LIBRO || {}, desc = L.asistente ? ', ' + L.asistente : '';
        return lineas.join('\n').replace(' {lectores}', L.lectores ? ' ' + L.lectores : '')
            .replace('{presentacion}', t('Eres el asistente del libro «{titulo}»{descripcion}.', {titulo: L.titulo || document.title, descripcion: desc})).trim();
    }
    // El enlace de un fragmento: a la web publicada si el códice tiene una; si no, a donde se está leyendo
    function enlaceWeb(u) {
        var L = window.LIBRO || {};
        return L.web ? L.web.replace(/\/?$/, '/') + u : enlace(u);
    }
    function textoFragmentos(frag) {
        return frag.slice(0, 10).map(function (f, k) {
            return '[' + (k + 1) + '] ' + recortar(f.ti, 200) + ' — ' + recortar(f.ru, 200) +
                (f.posterior ? ' ' + t('(de un capítulo posterior)') : '') + (f.fuera ? ' ' + t('(de un capítulo que no está en su curso)') : '') + '\n' + enlaceWeb(f.u) + '\n' + recortar(f.tx, 1500);
        }).join('\n\n');
    }
    // El mensaje de una pregunta (como Asistente.preguntar)
    function mensajePregunta(pregunta, frag) {
        return t('El lector está en la página: {pagina}', {pagina: enlaceWeb(pagina)}) + '\n\n' + t('Fragmentos del libro:') + '\n\n' +
            textoFragmentos(frag) + '\n\n' + t('Pregunta del lector: {pregunta}', {pregunta: pregunta});
    }
    // El mensaje de un trozo seleccionado (como Asistente.explicar_seleccion)
    function mensajeSeleccion(d, I) {
        var u = [t('Página del libro: {pagina}', {pagina: enlaceWeb(pagina)})];
        if (d.ruta) u.push(t('Dónde está el trozo: {ruta}', {ruta: d.ruta}));
        if (d.bloque && d.bloque.tipo) u.push(d.bloque.titulo
            ? t('Está dentro de un recuadro del libro de tipo «{tipo}»: {titulo}', {tipo: d.bloque.tipo, titulo: d.bloque.titulo})
            : t('Está dentro de un recuadro del libro de tipo «{tipo}»', {tipo: d.bloque.tipo}));
        if (d.orden && d.orden.curso) u.push('\n' + lineaCurso(d.orden.curso));
        if (d.orden) u.push('\n' + t('Orden de lectura: el lector está en el capítulo «{capitulo}».', {capitulo: d.orden.capitulo}) + ' ' +
            (d.orden.anteriores.length ? t('Ya ha leído (van antes): {lista}.', {lista: d.orden.anteriores.join('; ')})
                : d.orden.curso && d.orden.curso.esta ? t('Es el primero de su curso.') : t('Es el primero del libro.')) +
            (d.orden.posteriores.length ? ' ' + t('Aún no ha leído (van después): {lista}.', {lista: d.orden.posteriores.join('; ')}) : '') +
            (d.orden.fuera && d.orden.fuera.length ? ' ' + t('Su curso no lleva: {lista}.', {lista: d.orden.fuera.join('; ')}) : ''));
        if (d.entorno) u.push('\n' + t('Texto que rodea al trozo:') + '\n"""\n' + d.entorno + '\n"""');
        u.push('\n' + t('Trozo seleccionado:') + '\n"""\n' + d.seleccion + '\n"""');
        if (d.codigo && d.codigo.codigo) {
            u.push('\n' + t('El trozo está en este bloque de código:') + '\n```julia\n' + d.codigo.codigo + '\n```');
            if (d.codigo.salida) u.push(t('Su salida:') + '\n```\n' + recortar(d.codigo.salida, 1500) + '\n```');
        }
        if (d.fragmentos.length) u.push('\n' + t('Fragmentos del libro relacionados:') + '\n\n' + textoFragmentos(d.fragmentos));
        if (d.pregunta) u.push('\n' + t('Lo que preguntó el lector sobre este trozo: {pregunta}', {pregunta: d.pregunta}));
        u.push('\n' + (d.seguimiento ? rellenar(I.seguimientos[d.seguimiento]) : d.pregunta ? t('Respóndele.') : t('Explícale este trozo.')));
        return u.join('\n');
    }
    // El curso que sigue el lector (como en Asistente.explicar_seleccion)
    function lineaCurso(c) {
        var de = [c.titulacion, c.institucion].filter(Boolean).join(', ');
        return t('El lector sigue el curso «{curso}»{de}.', {curso: c.titulo, de: de ? ' (' + de + ')' : ''}) + ' ' +
            (c.esta ? t('El orden de lectura es el de su curso.') : t('Este capítulo no está en su curso.'));
    }
    function paraChat(I, clave, mensaje) {
        return rellenar(I[clave]) + '\n\n' + rellenar(I.chat) + '\n\n----------\n\n' + mensaje;
    }
    // Para otros scripts (md/ejercicios.js): el botón «Copiar para un chat» de una petición con las instrucciones
    // `clave` y el mensaje que devuelve `obtener` (o su promesa)
    nucleo.botonCopiarParaChat = function (clave, obtener) {
        return botonCopiar(function () {
            return Promise.all([cargarInstrucciones(), obtener()]).then(function (x) { return paraChat(x[0], clave, x[1]); });
        });
    };
    // ── Las notas del lector (md/notas.js) ──
    // De unas notas ({capitulo, seccion, pagina, ancla, cita, comentario}) y lo que pide el lector —'falta' (¿qué me falta
    // para entenderlas?), 'examen' (pregúntame sobre ellas) o 'pregunta', con su texto—, los fragmentos del libro
    // relacionados y el mensaje para el modelo: {frag, mensaje}. Los fragmentos: los de la pregunta y, por turnos, los de
    // cada nota (con 'falta', los requisitos, según el mapa, de los conceptos que nombra cada una).
    var MAX_TEXTO_NOTAS = 9000, MAX_FRAG_NOTAS = 9;
    nucleo.prepararNotas = function (notas, que, pregunta) {
        return cargarIndice().then(function (b) {
            var frag = [], vistos = new Set();
            function poner(f) {
                if (!f || frag.length >= MAX_FRAG_NOTAS || vistos.has(f.u + '|' + f.ti)) return;
                vistos.add(f.u + '|' + f.ti); frag.push(f);
            }
            if (que === 'pregunta') {
                fragmentosConMapa(b, b.buscar(pregunta, {pagina: pagina}).slice(0, 200), pregunta, 4).forEach(poner);
            }
            var porNota = notas.map(function (n) {
                var texto = recortar(n.cita, 600) + ' ' + recortar(n.comentario, 400);
                var res = b.buscar(texto, {pagina: n.pagina, seccion: normalizar(n.seccion)}).slice(0, 200);
                return que === 'falta' ? fragmentosRequisitos(b, res, texto).slice(0, 3) : fragmentosConMapa(b, res, texto, 3);
            });
            for (var k = 0; k < 3; k++) porNota.forEach(function (fs) { poner(fs[k]); });
            // las notas, hasta donde quepan (lo que no cabe, se dice)
            var u = [t('Notas del lector:'), ''], largo = 0, puestas = 0;
            notas.forEach(function (n) {
                var texto = t('Nota {n} — {donde}', {n: puestas + 1, donde: n.capitulo + (n.seccion ? ' › ' + n.seccion : '')}) + '\n' +
                    enlaceWeb(n.pagina) + (n.ancla ? '#' + n.ancla : '') + '\n"""\n' + recortar(n.cita, 1200) + '\n"""' +
                    (n.comentario ? '\n' + t('Su comentario: {comentario}', {comentario: recortar(n.comentario, 800)}) : '');
                if (largo + texto.length > MAX_TEXTO_NOTAS) return;
                largo += texto.length; puestas++;
                u.push(texto, '');
            });
            if (puestas < notas.length) u.push(tn(notas.length - puestas, '(Tiene {n} nota más, que no cabe aquí.)', '(Tiene {n} notas más, que no caben aquí.)'), '');
            if (frag.length) u.push(t('Fragmentos del libro relacionados:') + '\n\n' + textoFragmentos(frag), '');
            u.push(que === 'falta' ? t('Lo que pide: que le digas QUÉ LE FALTA para entender lo que ha anotado: las ideas previas que necesita, cada una con una frase que la recuerde y dónde se explica en el libro, en el orden en que conviene repasarlas; y, si sus comentarios plantean dudas, qué las aclara.')
                 : que === 'examen' ? t('Lo que pide: que le PREGUNTES sobre lo que ha anotado, para comprobar si lo ha entendido: 5 preguntas de comprensión (no de memoria), de más fácil a más difícil, cada una con la nota de la que sale y dónde repasarla en el libro. Sin las respuestas.')
                 : t('Lo que pregunta sobre sus notas: {pregunta}', {pregunta: recortar(pregunta, 600)}));
            return {frag: frag, mensaje: u.join('\n'), puestas: puestas};
        });
    };
    // Pide la respuesta al modelo del lector y la dibuja en `caja`
    nucleo.preguntarNotas = function (caja, notas, que, pregunta) {
        var t0 = Date.now(), frag;
        caja.innerHTML = '<p class="asis-nota">' + t('Leyendo tus notas…') + ' <span class="asis-reloj">0 s</span></p>';
        var reloj = setInterval(function () {
            var r = caja.querySelector('.asis-reloj');
            if (r) r.textContent = Math.round((Date.now() - t0) / 1000) + ' s';
        }, 1000);
        return nucleo.prepararNotas(notas, que, pregunta).then(function (p) {
            frag = p.frag;
            return fetch(SERVIDOR + '/api/notas', {method: 'POST', headers: {'Content-Type': 'application/json'},
                                                   body: JSON.stringify({mensaje: p.mensaje})});
        }).then(function (r) {
            // (un servidor de un paquete de prácticas anterior no la conoce)
            if (r.status === 404) throw new Error(t('tu servidor del libro es de una versión anterior: descarga el paquete de prácticas nuevo, o copia la petición para un chat'));
            return r.json();
        }).then(function (j) {
            clearInterval(reloj);
            if (j.error) throw new Error(j.error);
            pintarRespuesta(caja, j, frag, t('Fuentes de esta respuesta'),
                t('Redactada por {modelo} ({segundos} s) con tus notas y fragmentos del libro. Puede equivocarse: compruébalo en las fuentes.',
                  {modelo: j.modelo, segundos: j.segundos}));
        }).catch(function (e) {
            clearInterval(reloj);
            caja.innerHTML = '<p class="asis-nota">' + t('No se ha podido redactar la respuesta: {error}', {error: esc(e.message)}) + '</p>';
        });
    };
    nucleo.hayModelo = hayModelo;
    // Lo mismo, como texto (para quien lo quiera en otro sitio)
    nucleo.textoParaChat = function (clave, mensaje) {
        return cargarInstrucciones().then(function (I) { return paraChat(I, clave, mensaje); });
    };
    // El enlace a una página del códice como lo ven los fragmentos (a la web publicada, si la hay)
    nucleo.enlaceWeb = function (u) { return enlaceWeb(u); };
    // Copia un texto (con el portapapeles del navegador o, si no se deja, seleccionándolo para Ctrl+C)
    function copiarTexto(texto) {
        if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texto);
        return new Promise(function (ok, mal) {
            var ta = document.createElement('textarea');
            ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            var hecho = false;
            try { hecho = document.execCommand('copy'); } catch (e) { /* (sin permiso) */ }
            ta.remove();
            hecho ? ok() : mal(new Error(t('el navegador no deja copiar')));
        });
    }
    // El botón: `obtener` devuelve (una promesa de) el texto que se copia; debajo, el aviso y el texto, por si acaso
    function botonCopiar(obtener) {
        var caja = document.createElement('span');
        caja.className = 'asis-copiar';
        caja.innerHTML = '<button type="button" title="' +
            esc(t('Copia la pregunta, con los fragmentos del libro, para pegarla en el chat de un modelo de lenguaje')) + '">' +
            window.libroIcono('copiar') + t('Copiar para un chat') + '</button>';
        caja.querySelector('button').addEventListener('click', function () {
            var aviso = caja.parentNode.querySelector('.asis-copiado') || document.createElement('div');
            aviso.className = 'asis-copiado asis-ruta';
            caja.parentNode.appendChild(aviso);
            aviso.textContent = t('Preparando…');
            Promise.resolve().then(obtener).then(function (texto) {
                var ver = '<details><summary>' +
                          t('Ver lo que se copia ({n} caracteres)', {n: texto.length.toLocaleString(I18N ? I18N.codigo : 'es')}) + '</summary>' +
                          '<textarea readonly rows="8">' + esc(texto) + '</textarea></details>';
                return copiarTexto(texto).then(function () {
                    aviso.innerHTML = t('✓ Copiada. Pégala en el chat que uses (ChatGPT, Claude, Gemini, Copilot, el de tu universidad…). Si sigues preguntando allí, seguirá las mismas reglas. Puede equivocarse: comprueba las citas [n] en sus enlaces.') + ver;
                }, function () {
                    aviso.innerHTML = t('El navegador no ha dejado copiarla: selecciónala aquí y cópiala con Ctrl+C.') + ver;
                    var d = aviso.querySelector('details'); d.open = true; d.querySelector('textarea').select();
                });
            }).catch(function (e) { aviso.textContent = t('No se ha podido preparar: {error}', {error: e.message}); });
        });
        return caja;
    }

    // «Llévate el libro a tu chat»: el texto de este capítulo (o de todo el libro), en Markdown, con el enlace de cada
    // sección y unas instrucciones (las «libro» de asistente_instrucciones.js), para subirlo UNA vez a un chat o a un
    // proyecto (ChatGPT, Claude, Gemini, NotebookLM…) y estudiar con él. Sale de Mapa/secciones.js (de
    // herramientas/mapa/secciones.jl), que se publica con la web: no necesita el servidor ni un modelo.
    var secciones = null;
    function cargarSecciones() {
        if (secciones) return secciones;
        secciones = (window.MAPA_SECCIONES ? Promise.resolve() : cargarScriptInstr(enlace('Mapa/secciones.js')))
            .then(function () {
                if (!window.MAPA_SECCIONES) throw new Error(t('falta el texto de las secciones (Mapa/secciones.js)'));
                return window.MAPA_SECCIONES;
            })
            .catch(function (e) { secciones = null; throw e instanceof Error ? e : new Error(t('falta el texto de las secciones (Mapa/secciones.js)')); });
        return secciones;
    }
    // La página del capítulo que se está leyendo, como la nombra Mapa/secciones.js («Carpeta/index.html»), o null
    function capituloActual() { var m = pagina.match(/^Temas\/([^\/]+\/index\.html)$/); return m ? m[1] : null; }
    function markdownDe(pag, lista) {
        var base = enlace('Temas/' + pag);
        return lista.map(function (s) {
            var c = String(s.cuerpo || '')
                .replace(/<!--[\s\S]*?-->/g, '')                                   // (las notas del autor)
                .replace(/<div class="referencias"[^>]*><\/div>/g, '')
                .replace(/!\[((?:[^\[\]]|\[[^\]]*\])*)\]\([^)]*\)/g, function (m, alt) {   // (las figuras, por su leyenda)
                    if (!alt) return '';
                    var leyenda = alt.match(/^([^\[\]:]+?)\s*\[[^\]]*\]\s*:\s*([\s\S]*)$/);       // «Figura [fig-x]: …»
                    return '[' + (leyenda ? leyenda[1] + ': ' + leyenda[2] : t('Figura: {texto}', {texto: alt})) + ']';
                })
                .replace(/\]\(((?![a-z][a-z0-9+.-]*:)[^)\s]+)\)/gi, function (m, u) {   // (los enlaces, a la web del códice)
                    return '](' + enlaceWeb(new URL(u, base).href.replace(RAIZ, '')) + ')';
                })
                .replace(/\n{3,}/g, '\n\n').trim();
            var u = 'Temas/' + pag + (s.ancla ? '#' + s.ancla : '');
            return '#'.repeat(Math.max(1, s.nivel || 1)) + ' ' + s.titulo + '\n' + enlaceWeb(u) + (c ? '\n\n' + c : '');
        }).join('\n\n');
    }
    function textoLibro(todo) {
        return Promise.all([cargarInstrucciones(), cargarSecciones()]).then(function (r) {
            var I = r[0], S = r[1], L = window.LIBRO || {};
            var pags = (todo ? Object.keys(S) : [capituloActual()]).filter(function (p) { return p && S[p]; });
            if (!pags.length) throw new Error(t('falta el texto de las secciones (Mapa/secciones.js)'));
            return rellenar(I.libro || I.pregunta) + '\n\n----------\n\n' +
                t('Libro: «{titulo}»', {titulo: L.titulo || document.title}) + '\n' + enlaceWeb('index.html') + '\n\n' +
                pags.map(function (p) { return markdownDe(p, S[p]); }).join('\n\n---\n\n') + '\n';
        });
    }
    function descargar(nombre, texto) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([texto], {type: 'text/markdown;charset=utf-8'}));
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }
    function botonesLibro() {
        var p = document.createElement('p'), cap = capituloActual(), L = window.LIBRO || {};
        p.className = 'asis-nota asis-llevar';
        p.innerHTML = t('¿Prefieres estudiar con tu propio chat (ChatGPT, Claude, Gemini, NotebookLM…)? Llévate el texto, con el enlace de cada sección y unas instrucciones, y súbelo una vez a una conversación o a un proyecto:') + ' ' +
            (cap ? '<button type="button" data-todo="0">' + window.libroIcono('bajar') + t('Este capítulo') + '</button> ' : '') +
            '<button type="button" data-todo="1">' + window.libroIcono('bajar') + t('El libro entero') + '</button>';
        p.querySelectorAll('button').forEach(function (bt) {
            bt.addEventListener('click', function () {
                var todo = bt.dataset.todo === '1';
                var aviso = p.querySelector('.asis-copiado') || document.createElement('span');
                aviso.className = 'asis-copiado asis-ruta';
                p.appendChild(aviso);
                aviso.textContent = ' ' + t('Preparando…');
                textoLibro(todo).then(function (texto) {
                    descargar((L.clave || 'libro') + (todo ? '' : '-' + cap.split('/')[0]) + '.md', texto);
                    // (por encima de ~300.000 caracteres, unos 80.000 tokens, no cabe en una conversación normal de
                    //  muchos chats: mejor un proyecto, NotebookLM o los capítulos por separado)
                    var cifra = texto.length.toLocaleString(I18N ? I18N.codigo : 'es');
                    aviso.textContent = ' ' + (texto.length > 300000
                        ? t('✓ Descargado ({n} caracteres). Es mucho texto para una conversación normal: súbelo a un proyecto (ChatGPT, Claude) o a NotebookLM, o llévate los capítulos por separado. Citará cada sección con su enlace; puede equivocarse: compruébalo en el libro.', {n: cifra})
                        : t('✓ Descargado ({n} caracteres). Súbelo a tu chat y pregúntale: citará cada sección con su enlace. Puede equivocarse: compruébalo en el libro.', {n: cifra}));
                }).catch(function (e) { aviso.textContent = ' ' + t('No se ha podido preparar: {error}', {error: e.message}); });
            });
        });
        return p;
    }

    function preguntar() {
        var texto = entrada.value.trim();
        if (!texto && !contexto) { pintarAyuda(); return; }
        // Con un trozo seleccionado: se busca con sus palabras y las de la duda, y al modelo se le manda, además, lo
        // que lo rodea en la página (explicarSeleccion)
        var busqueda = contexto ? busquedaDe(contexto, texto) : texto, paraModelo = texto;
        zona.innerHTML = '<p class="asis-nota">' + t('Buscando…') + '</p>';
        cargarIndice().then(function (b) {
            var res = b.buscar(busqueda, {pagina: pagina, seccion: contexto && normalizar(contexto.seccion)}).slice(0, 200);
            pintar(res, b.fichas(busqueda));
            if (!res.length && !contexto) return;           // (un trozo se explica aunque no haya resultados)
            var c = contexto;
            // Lo que se copia para un chat: lo mismo que se mandaría al modelo
            function paraCopiar() {
                return cargarInstrucciones().then(function (I) {
                    if (!c) return paraChat(I, 'pregunta', mensajePregunta(texto, fragmentosConMapa(b, res, busqueda, 8)));
                    return prepararSeleccion(c, texto, '').then(function (p) { return paraChat(I, 'seleccion', mensajeSeleccion(p.datos, I)); });
                });
            }
            hayModelo().catch(function () { return false; }).then(function (si) {
                if (entrada.value.trim() !== texto) return;
                var caja = document.createElement('div');
                caja.className = 'asis-redactar';
                var acciones = document.createElement('div');
                acciones.className = 'asis-acciones';
                caja.appendChild(acciones);
                zona.insertBefore(caja, zona.firstChild);
                if (!si) {
                    redactarYa = false;
                    // sin modelo: copiarla para un chat; y, con servidor, la página para configurar uno
                    acciones.appendChild(botonCopiar(paraCopiar));
                    var config = {enlace: enlaceModelo(t('configura tu modelo'))};
                    acciones.insertAdjacentHTML('beforeend', ' <span class="asis-ruta">' + (c
                        ? (conServidor ? t('para que te lo explique el chat de un modelo de lenguaje que uses; o {enlace} y te lo explica aquí.', config)
                                       : t('para que te lo explique el chat de un modelo de lenguaje que uses.'))
                        : (conServidor ? t('para que te responda el chat de un modelo de lenguaje que uses; o {enlace} y te responde aquí.', config)
                                       : t('para que te responda el chat de un modelo de lenguaje que uses.'))) +
                        '</span>');
                    return;
                }
                acciones.innerHTML = '<button type="button" class="asis-pedir">' + window.libroIcono('pluma') + (c && !texto ? t('Explícamelo') : t('Redactar una respuesta')) + '</button> ' +
                    '<span class="asis-ruta">' + t('con tu modelo de lenguaje ({enlace})', {enlace: enlaceModelo(t('cambiarlo'))}) + '</span> ';
                acciones.appendChild(botonCopiar(paraCopiar));
                var salida = document.createElement('div');
                caja.appendChild(salida);
                var pedir = acciones.querySelector('.asis-pedir');
                pedir.addEventListener('click', function () {
                    pedir.hidden = true;
                    // sobre un trozo seleccionado: con lo que lo rodea en la página (explicarSeleccion)
                    if (c) explicarSeleccion(salida, c, texto, '', '');
                    else redactar(salida, paraModelo, fragmentosConMapa(b, res, busqueda, 8));
                });
                if (redactarYa) { redactarYa = false; pedir.click(); }
            });
        }).catch(function (e) {
            zona.innerHTML = '<p class="asis-nota">' + esc(e.message) + '</p>';
        });
    }

    // ------------------------------------------------------------ preguntar sobre un trozo seleccionado
    function fijarContexto(c) {
        contexto = c;
        chip.hidden = !c;
        entrada.placeholder = c ? t('Tu duda sobre él (opcional)') : t('Escribe una duda o un tema…');
        if (c) {
            var txt = chip.querySelector('.asis-contexto-txt');
            txt.innerHTML = t('Sobre: «{texto}»', {texto: c.cita || esc(recortar(c.texto, MAX_CITA))}) +
                (c.seccion ? ' <span class="asis-ruta">(' + esc(c.seccion) + ')</span>' : '');
            dibujar(Array.prototype.slice.call(txt.querySelectorAll('.asis-formula')));
        }
    }

    // La sección en que está un nodo: el último encabezado de la página que va antes de él
    function seccionDe(nodo) {
        var hs = document.querySelectorAll('h1, h2, h3, h4, h5'), sec = '';
        for (var i = 0; i < hs.length; i++) {
            if (hs[i].compareDocumentPosition(nodo) & Node.DOCUMENT_POSITION_FOLLOWING) sec = hs[i].textContent;
            else break;
        }
        return sec.replace(/^\s*[\d.]+\s+/, '').trim();
    }

    // Al seleccionar un trozo del texto (de 4 a 600 caracteres, o una fórmula) aparecen, junto a él, «Pregunta sobre esto» y
    // «Explícame esto»: con modelo de lenguaje, pide la explicación sin más; sin él, la prepara para copiarla a un chat.
    // Otros scripts añaden sus botones al mismo globo (no dos globos encima del texto):
    //     (window.libroAccionesSeleccion ||= []).push({que: 'nota', icono: 'notas', texto: '…', max: 20000,
    //                                                  alPulsar: function (elegido) { … }})   // elegido: {rango, nodo, texto}
    // (icono: uno de md/iconos.js)
    function preguntarSobreSeleccion(abrir) {
        var flotante = document.createElement('div');
        flotante.className = 'asis-flotantes';
        flotante.hidden = true;
        flotante.innerHTML = '<button type="button" class="asis-flotante" data-que="preguntar">' +
            window.libroIcono('pregunta') + t('Pregunta sobre esto') + '</button>' +
            '<button type="button" class="asis-flotante" data-que="explicar">' +
            window.libroIcono('pluma') + t('Explícame esto') + '</button>';
        document.body.appendChild(flotante);
        var elegido = null, espera = null;
        var acciones = function () { return window.libroAccionesSeleccion || []; };
        function ponerAcciones(largo) {
            acciones().forEach(function (a) {
                var b = flotante.querySelector('[data-que="' + a.que + '"]');
                if (!b) {
                    b = document.createElement('button');
                    b.type = 'button'; b.className = 'asis-flotante'; b.setAttribute('data-que', a.que);
                    b.innerHTML = (a.icono ? window.libroIcono(a.icono) : '') + esc(a.texto);
                    flotante.appendChild(b);
                }
                b.hidden = largo > (a.max || 600);
            });
            Array.prototype.forEach.call(flotante.querySelectorAll('[data-que="preguntar"], [data-que="explicar"]'),
                                         function (b) { b.hidden = largo > 600; });
            return flotante.querySelector('button:not([hidden])');
        }

        function colocar(r) {
            var ancho = flotante.offsetWidth;
            // (con otro globo debajo de la selección —el de Hypothesis, md/anotaciones.js—, el nuestro va encima; si
            //  arriba no cabe, debajo del suyo)
            var arriba = window.libroGloboArriba, alto = flotante.offsetHeight || 32;
            flotante.style.top = (window.scrollY + (!arriba ? r.bottom + 6 : r.top - alto - 8 > 60 ? r.top - alto - 8 : r.bottom + 56)) + 'px';
            flotante.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - ancho - 8)) + 'px';
        }
        // Una fórmula sola no tiene texto para el navegador (MathJax la dibuja con la hoja de estilo): el suyo es su TeX,
        // sin las órdenes ni las llaves (con él se busca; lo que se manda, se cita y se anota sale del rango)
        function textoDeFormula(rango) {
            var toca = Array.prototype.some.call(document.querySelectorAll('mjx-container'), function (f) { return rango.intersectsNode(f); });
            if (!toca) return '';
            var tex = textoOriginal(rango, formulas());
            return tex.replace(/\\[a-zA-Z]+|[\\{}$&]/g, ' ').replace(/\s+/g, ' ').trim() || tex;
        }
        function revisar() {
            var sel = window.getSelection(), txt = sel ? String(sel).replace(/\s+/g, ' ').trim() : '', formula = '';
            if (sel && !sel.isCollapsed && txt.length < 4) formula = textoDeFormula(sel.getRangeAt(0));
            var maximo = Math.max.apply(null, [600].concat(acciones().map(function (a) { return a.max || 600; })));
            if (!sel || sel.isCollapsed || (txt.length < 4 && !formula) || txt.length > maximo) { flotante.hidden = true; return; }
            var nodo = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
            // No en el propio asistente, ni en los editores y resultados de los bloques ejecutables, ni en la barra
            if (!nodo || nodo.closest('.asis-panel, .asis-flotantes, textarea, input, .ej-salida, .ej-barra, nav, header')) {
                flotante.hidden = true; return;
            }
            var rango = sel.getRangeAt(0).cloneRange(), r = rango.getBoundingClientRect();
            elegido = {rango: rango, nodo: nodo, texto: formula || txt};
            flotante.hidden = !ponerAcciones(txt.length);
            colocar(r);
        }
        document.addEventListener('selectionchange', function () {
            clearTimeout(espera);
            espera = setTimeout(revisar, 350);          // (cuando la selección se queda quieta)
        });
        // mousedown: que pulsar el botón no borre la selección antes del clic
        flotante.addEventListener('mousedown', function (e) { e.preventDefault(); });
        flotante.addEventListener('click', function (e) {
            var bt = e.target.closest('button');
            if (!elegido || !bt) return;
            flotante.hidden = true;
            var que = bt.getAttribute('data-que');
            if (que !== 'preguntar' && que !== 'explicar') {          // (un botón de otro script)
                var a = acciones().filter(function (x) { return x.que === que; })[0];
                if (a) { a.alPulsar({rango: elegido.rango, nodo: elegido.nodo, texto: elegido.texto}); }
                return;
            }
            abrir();
            fijarContexto(contextoDe(elegido.rango, elegido.nodo, elegido.texto));
            entrada.value = '';
            entrada.focus();
            redactarYa = bt.getAttribute('data-que') === 'explicar';
            preguntar();
        });
    }

    function crearPanel() {
        var css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = MD + 'asistente.css';
        document.head.appendChild(css);

        var boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'asis-boton';
        boton.title = t('Pregunta al libro (Ctrl+K)');
        boton.innerHTML = window.libroIcono('pregunta') + t('Pregunta al libro');
        document.body.appendChild(boton);

        panel = document.createElement('div');
        panel.className = 'asis-panel';
        panel.hidden = true;
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', t('Pregunta al libro'));
        panel.innerHTML =
            '<div class="asis-cab"><strong>' + t('Pregunta al libro') + '</strong>' +
            '<button type="button" class="asis-cerrar" aria-label="' + esc(t('Cerrar')) + '">×</button></div>' +
            '<div class="asis-contexto" hidden><span class="asis-contexto-txt"></span>' +
            '<button type="button" class="asis-contexto-quitar" aria-label="' + esc(t('Quitar el fragmento')) + '" title="' +
            esc(t('Quitar el fragmento')) + '">×</button></div>' +
            '<form class="asis-form"><input type="search" class="asis-entrada" placeholder="' + esc(t('Escribe una duda o un tema…')) + '" ' +
            'aria-label="' + esc(t('Tu pregunta')) + '"><button type="submit">' + t('Buscar') + '</button></form>' +
            '<div class="asis-zona" aria-live="polite"></div>' +
            '<div class="asis-pie">' + t('Busca en el libro, sin modelo de lenguaje: cada resultado enlaza a donde se explica.') + '</div>';
        document.body.appendChild(panel);
        entrada = panel.querySelector('.asis-entrada');
        zona = panel.querySelector('.asis-zona');
        chip = panel.querySelector('.asis-contexto');
        chip.querySelector('.asis-contexto-quitar').addEventListener('click', function () { fijarContexto(null); entrada.focus(); });

        function abrir() {
            panel.hidden = false;
            boton.hidden = true;
            entrada.focus();
            if (!zona.innerHTML) pintarAyuda();
            cargarIndice().catch(function () {});        // empieza a descargar el índice mientras escribe
        }
        function cerrar() { panel.hidden = true; boton.hidden = false; }
        preguntarSobreSeleccion(abrir);
        // El aviso de paquete nuevo (ejecutable.js) también va abajo a la derecha: si está, el botón sube
        function colocar() {
            var av = document.querySelector('.ej-aviso');
            boton.style.bottom = av && av.offsetParent ? (av.offsetHeight + 28) + 'px' : '';
        }
        colocar();
        new MutationObserver(colocar).observe(document.body, {childList: true});
        boton.addEventListener('click', abrir);
        panel.querySelector('.asis-cerrar').addEventListener('click', cerrar);
        panel.querySelector('.asis-form').addEventListener('submit', function (e) { e.preventDefault(); preguntar(); });
        document.addEventListener('keydown', function (e) {
            if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
                e.preventDefault();
                panel.hidden ? abrir() : cerrar();
            } else if (e.key === 'Escape' && !panel.hidden) {
                cerrar();
            }
        });
        // Un enlace «página.html#pregunta=…» abre el asistente con esa pregunta hecha (para compartir una búsqueda);
        // con «&redactar» al final, además pide la respuesta redactada (si hay servidor con modelo)
        var m = /^#pregunta=(.+?)(&redactar)?$/.exec(location.hash);
        if (m) {
            abrir();
            entrada.value = decodeURIComponent(m[1].replace(/\+/g, ' '));
            redactarYa = !!m[2];
            preguntar();
        }
    }

    // Tras dibujar markdeep (que reescribe la página: lo añadido antes se perdería), con el mismo despachador que
    // los demás scripts del libro (window.libroTrasDibujar: markdeep 2 solo llama a UN postRenderCallback)
    var hecho = false;
    function unaVez() { if (!hecho) { hecho = true; crearPanel(); } }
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
    window.libroTrasDibujar.push(unaVez);
})();

} catch (e) { console.error(e); }
/* autoevaluacion.js */
try {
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
   lector (md/almacen.js, con sus copias: «Mi cuaderno»), para mostrar «2 de 3» en el recuadro.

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
            caja.appendChild(nodo('<p class="autoeval-autor">' + t('Sección cambiada desde que se generaron: preguntas DESFASADAS.') + '</p>'));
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

    var ETIQUETAS_ESTADO = {ok: t('✓ comprobada'), dudosa: t('dudosa'), fallo: t('✗ fallo')};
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

} catch (e) { console.error(e); }
/* notas.js */
try {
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

} catch (e) { console.error(e); }
/* subrayados.js */
try {
/* =====================================================================
   subrayados.js — LOS SUBRAYADOS DEL LECTOR (PLAN.md §10.2). Lo carga md/tema.js en las páginas del códice, detrás de
   md/notas.js: cada nota (10.1) subraya su trozo en el texto, y «Subrayar», en el globo de la selección, guarda una
   nota sin comentario. Al pulsar un subrayado: su comentario, cambiarlo o quitarlo.

   LO DELICADO: que el subrayado siga en su sitio cuando el autor cambie la página. No se guarda la posición (cambia al
   añadir una coma arriba), sino el TEXTO, como el TextQuoteSelector del estándar Web Annotation del W3C:
       exacto   el trozo, en el «texto plano» de la página (abajo), con las fórmulas en su TeX ($…$, $$…$$)
       prefijo  lo que va justo antes (32 caracteres)        sufijo  lo que va justo después
       posPlano dónde estaba (solo para desempatar entre varias apariciones iguales)
   Al abrir la página se busca `exacto`; si aparece varias veces, gana la que mejor casa con prefijo y sufijo (y, a
   igualdad, la más cercana a donde estaba). Si no aparece (el autor ha retocado el trozo), se busca su principio y su
   final. Si tampoco, la nota queda HUÉRFANA: no se subraya nada, pero no se pierde («Mis notas» lo avisa).

   EL TEXTO PLANO de la página: el de #article, con los espacios seguidos como uno solo, cada fórmula como su TeX y sin
   lo que no es del texto (la barra, los botones, la navegación, los recuadros de la autoevaluación, las salidas de los
   bloques ejecutables, que cambian de una vez a otra). Se calcula igual al guardar y al buscar.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen, N = window.libroNotas;
    if (!A || !N || window.PAGINA_DEL_SISTEMA) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var CONTEXTO = 32;
    var FUERA = 'script, style, textarea, input, button, select, nav, #site_header, .cap-nav, .capitulo-num, .autoeval, ' +
                '.ej-barra, .ej-salida, .asis-flotantes, .lector-barra, .indice-panel, .subrayado-menu, dialog';

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function raiz() { return document.getElementById('article') || document.querySelector('.md') || document.body; }

    // ── El texto plano de la página ──────────────────────────────────────────────
    function formulas() {
        var m = new Map();
        try {
            MathJax.startup.document.getMathItemsWithin(raiz()).forEach(function (it) {
                if (it.typesetRoot) { m.set(it.typesetRoot, it.display ? '$$' + it.math.trim() + '$$' : '$' + it.math.trim() + '$'); }
            });
        } catch (e) { /* sin MathJax */ }
        return m;
    }
    /** {texto, mapa}: mapa[i] = [nodo de texto, desplazamiento] del carácter i (o [fórmula, -1]). Con `rango`, además
        {ini, fin}: dónde empieza y acaba ese rango en el texto plano (o null si no toca texto). */
    function plano(rango) {
        var trozos = [], mapa = [], espacio = true, tex = formulas(), ini = -1, fin = -1;
        function poner(c, nodo, k, dentro) {
            if (/\s/.test(c)) { if (espacio) { return; } c = ' '; espacio = true; } else { espacio = false; }
            if (dentro) { if (ini < 0) { ini = mapa.length; } fin = mapa.length + 1; }
            trozos.push(c); mapa.push([nodo, k]);
        }
        function recorrer(n) {
            if (n.nodeType === 3) {
                var toca = rango && rango.intersectsNode(n);
                for (var k = 0; k < n.data.length; k++) {
                    var dentro = toca && rango.comparePoint(n, k) >= 0 && rango.comparePoint(n, k + 1) <= 0;
                    poner(n.data[k], n, k, dentro);
                }
                return;
            }
            if (n.nodeType !== 1) { return; }
            if (n.matches(FUERA) || n.style.display === 'none') { return; }
            if (n.tagName === 'MJX-CONTAINER') {
                var s = tex.get(n);
                if (s === undefined) { return; }
                var toda = rango && rango.intersectsNode(n);
                poner(' ', n, -1, false);
                for (var i = 0; i < s.length; i++) { poner(s[i], n, -1, toda); }
                poner(' ', n, -1, false);
                return;
            }
            for (var c = n.firstChild; c; c = c.nextSibling) { recorrer(c); }
        }
        recorrer(raiz());
        var r = {texto: trozos.join(''), mapa: mapa};
        if (rango) { r.ini = ini; r.fin = fin; }
        return r;
    }
    function normal(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

    /** Lo que se guarda con una nota para volver a encontrar su trozo (o null si no está en el texto). */
    function selector(rango) {
        var p = plano(rango);
        if (p.ini < 0) { return null; }
        var exacto = p.texto.slice(p.ini, p.fin).trim();
        if (!exacto) { return null; }
        var ini = p.texto.indexOf(exacto, p.ini), fin = ini + exacto.length;
        return {exacto: exacto, prefijo: p.texto.slice(Math.max(0, ini - CONTEXTO), ini),
                sufijo: p.texto.slice(fin, fin + CONTEXTO), posPlano: ini};
    }

    // ── Encontrar el trozo de una nota ───────────────────────────────────────────
    function comunAlFinal(a, b) { var n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) { n++; } return n; }
    function comunAlPrincipio(a, b) { var n = 0; while (n < a.length && n < b.length && a[n] === b[n]) { n++; } return n; }
    function apariciones(texto, buscado) {
        var r = [], i = texto.indexOf(buscado);
        while (i >= 0 && r.length < 200) { r.push(i); i = texto.indexOf(buscado, i + 1); }
        return r;
    }
    /** [ini, fin) del trozo de la nota en el texto plano, o null. */
    function encontrar(n, texto) {
        // (las notas anteriores a los subrayados no tienen `exacto`: su cita, con los espacios normalizados)
        var exacto = n.exacto || normal(n.cita), prefijo = n.prefijo != null ? n.prefijo : normal(n.antes),
            sufijo = n.sufijo != null ? n.sufijo : normal(n.despues), pos = n.posPlano != null ? n.posPlano : null;
        if (!exacto) { return null; }
        var mejor = function (cands, largo) {
            var elegido = null, nota = -1;
            cands.forEach(function (i) {
                var f = i + largo(i);
                var p = comunAlFinal(texto.slice(Math.max(0, i - prefijo.length), i), prefijo) +
                        comunAlPrincipio(texto.slice(f, f + sufijo.length), sufijo);
                var d = pos == null ? 0 : Math.abs(i - pos) / (texto.length + 1);      // (menos de 1: solo desempata)
                if (p - d > nota) { nota = p - d; elegido = [i, f]; }
            });
            return elegido;
        };
        var cands = apariciones(texto, exacto);
        if (cands.length) { return mejor(cands, function () { return exacto.length; }); }
        // el autor ha retocado el trozo: su principio y su final, en orden y a una distancia parecida
        if (exacto.length < 40) { return null; }
        var cabeza = exacto.slice(0, 24), cola = exacto.slice(-24), maximo = Math.round(exacto.length * 1.5) + 40;
        var pares = [];
        apariciones(texto, cabeza).forEach(function (i) {
            var j = texto.indexOf(cola, i + cabeza.length);
            if (j >= 0 && j + cola.length - i <= maximo && j + cola.length - i >= exacto.length / 2) { pares.push([i, j + cola.length]); }
        });
        if (!pares.length) { return null; }
        var fines = {};
        pares.forEach(function (p) { fines[p[0]] = p[1]; });
        return mejor(pares.map(function (p) { return p[0]; }), function (i) { return fines[i] - i; });
    }

    // ── Subrayar ─────────────────────────────────────────────────────────────────
    function quitarTodos() {
        var padres = new Set();
        Array.prototype.forEach.call(document.querySelectorAll('mark.subrayado'), function (m) {
            var p = m.parentNode;
            while (m.firstChild) { p.insertBefore(m.firstChild, m); }
            p.removeChild(m);
            padres.add(p);
        });
        padres.forEach(function (p) { p.normalize(); });         // (los trozos de texto, juntos otra vez)
    }
    /** Envuelve los caracteres [ini, fin) del texto plano en <mark class="subrayado">. */
    function envolver(p, ini, fin, n) {
        var tramos = [], k = ini;
        while (k < fin) {
            var nodo = p.mapa[k][0];
            if (p.mapa[k][1] < 0) {                              // una fórmula: entera
                tramos.push({nodo: nodo});
                while (k < fin && p.mapa[k][0] === nodo) { k++; }
                continue;
            }
            var desde = p.mapa[k][1], hasta = desde;
            while (k < fin && p.mapa[k][0] === nodo) { hasta = p.mapa[k][1]; k++; }
            tramos.push({nodo: nodo, desde: desde, hasta: hasta + 1});
        }
        tramos.forEach(function (tr, i) {
            var m = document.createElement('mark');
            m.className = 'subrayado' + (n.comentario ? ' con-comentario' : '') + (i === 0 ? ' subrayado-ini' : '');
            m.setAttribute('data-nota', n.id);
            if (n.comentario) { m.title = n.comentario; }
            var r = document.createRange();
            if (tr.desde === undefined) { r.selectNode(tr.nodo); } else { r.setStart(tr.nodo, tr.desde); r.setEnd(tr.nodo, tr.hasta); }
            try { r.surroundContents(m); } catch (e) { /* (un tramo que no se puede envolver: se deja) */ }
        });
    }

    var huerfanas = {}, listo = false, ocultos = false;
    function aplicar() {
        if (!listo) { return; }
        quitarTodos();
        huerfanas = {};
        ocultos = !!(A.leer('subrayados', {}) || {}).ocultos;
        document.documentElement.classList.toggle('subrayados-ocultos', ocultos);
        var aqui = N.pagina();
        N.todas().filter(function (n) { return n.pagina === aqui; }).forEach(function (n) {
            var p = plano(), r = encontrar(n, p.texto);           // (de nuevo cada vez: envolver parte los textos)
            if (!r) { huerfanas[n.id] = true; return; }
            envolver(p, r[0], r[1], n);
        });
    }

    function ir(id) {
        var m = document.querySelector('mark.subrayado[data-nota="' + id + '"]');
        if (!m) { return false; }
        m.scrollIntoView({block: 'center', behavior: 'smooth'});
        var todos = document.querySelectorAll('mark.subrayado[data-nota="' + id + '"]');
        Array.prototype.forEach.call(todos, function (x) { x.classList.add('subrayado-destello'); });
        setTimeout(function () { Array.prototype.forEach.call(todos, function (x) { x.classList.remove('subrayado-destello'); }); }, 2200);
        return true;
    }

    // ── Al pulsar un subrayado ───────────────────────────────────────────────────
    var menu = null;
    function abrirMenu(mark) {
        var id = mark.getAttribute('data-nota');
        var n = N.todas().filter(function (x) { return x.id === id; })[0];
        if (!n) { return; }
        if (!menu) {
            menu = document.createElement('div');
            menu.className = 'subrayado-menu';
            menu.setAttribute('role', 'dialog');
            document.body.appendChild(menu);
            menu.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-a]');
                if (!b) { return; }
                var nid = menu.getAttribute('data-nota'), a = b.getAttribute('data-a');
                cerrarMenu();
                if (a === 'comentar') { N.editar(nid); }
                else if (a === 'quitar') { N.borrar(nid); }
                else if (a === 'notas') { N.abrir(true); }
            });
        }
        menu.setAttribute('data-nota', id);
        menu.innerHTML = (n.comentario ? '<p class="subrayado-comentario">' + esc(n.comentario).replace(/\n/g, '<br>') + '</p>' : '') +
            '<div class="subrayado-botones">' +
            '<button type="button" data-a="comentar">' + window.libroIcono('notas') + esc(n.comentario ? t('Cambiar el comentario') : t('Añadir un comentario')) + '</button>' +
            '<button type="button" data-a="quitar">' + esc(t('Quitar el subrayado')) + '</button>' +
            '<button type="button" data-a="notas">' + esc(t('Mis notas')) + '</button></div>';
        menu.hidden = false;
        var r = mark.getBoundingClientRect();
        menu.style.top = (window.scrollY + r.bottom + 6) + 'px';
        menu.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - menu.offsetWidth - 8)) + 'px';
    }
    function cerrarMenu() { if (menu) { menu.hidden = true; } }
    document.addEventListener('click', function (ev) {
        if (menu && !menu.hidden && !ev.target.closest('.subrayado-menu')) { cerrarMenu(); }
        var m = ev.target.closest && ev.target.closest('mark.subrayado');
        // (si el lector está seleccionando texto, no; ni sobre un enlace del texto subrayado)
        if (!m || ocultos || String(window.getSelection() || '').trim() || ev.target.closest('a')) { return; }
        abrirMenu(m);
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { cerrarMenu(); } });

    // «Subrayar» en el globo de la selección: una nota sin comentario, ya
    (window.libroAccionesSeleccion = window.libroAccionesSeleccion || []).push({
        que: 'subrayar', icono: 'subrayar', texto: t('Subrayar'), max: 20000,
        alPulsar: function (el) { N.nueva(el, false); }
    });

    window.libroSubrayados = {
        selector: selector,
        aplicar: aplicar,
        huerfana: function (id) { return !!huerfanas[id]; },
        ir: ir,
        mostrar: function (si) { A.guardar('subrayados', {ocultos: !si}); aplicar(); },
        visibles: function () { return !ocultos; }
    };

    // Cuando la página está dibujada del todo: markdeep, lo que el almacén recupere de una copia y las fórmulas
    // (MathJax dibuja después de los demás scripts: md/markdeep-plus.js, libroPaginaLista)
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
    })(function () {
        var formulasListas = function () {
            return new Promise(function (bien) {
                var intentos = 0, trasLista = 0;
                (function esperar() {
                    if (window.libroPaginaLista && window.MathJax && MathJax.startup && MathJax.startup.promise) {
                        MathJax.startup.promise.then(function () { setTimeout(bien, 0); }, bien);
                    } else if (++intentos > 150 || (window.libroPaginaLista && ++trasLista > 15)) {
                        bien();                                   // (una página sin MathJax, o algo raro: adelante)
                    } else { setTimeout(esperar, 100); }
                })();
            });
        };
        Promise.all([A.listo, formulasListas()]).then(function () {
            listo = true;
            N.repintar();                                     // (aplica los subrayados y pone al día «Mis notas»)
            var m = /^#nota-(.+)$/.exec(location.hash);
            if (m) { setTimeout(function () { ir(decodeURIComponent(m[1])); }, 300); }
        });
    });
})();

} catch (e) { console.error(e); }
/* anotaciones.js */
try {
/* =====================================================================
   anotaciones.js — ANOTACIONES PÚBLICAS Y DE GRUPO, con Hypothesis (https://web.hypothes.is/: abierto, gratuito, del
   estándar Web Annotation del W3C). PLAN.md §10.3. Lo carga md/tema.js en las páginas del códice.

   No las hacemos nosotros (necesitarían cuentas, un servidor y moderación): las pone Hypothesis, que es un servicio
   EXTERNO. Por eso:
     - solo si el códice lo activa: libro.toml, [anotaciones] hypothesis = "sí" (→ LIBRO.hypothesis, en md/tema.js);
     - y solo si el LECTOR lo acepta: el botón «Anotaciones» de la barra explica qué es y no carga nada de fuera
       hasta que el lector dice que sí; desde entonces se carga en todas las páginas del códice (lo recuerda el almacén
       del lector, md/almacen.js, módulo 'hypothesis'), hasta que lo desactiva (Hypothesis no se puede descargar de una
       página: se vuelve a abrir sin él).
   Las notas y los subrayados propios del lector (md/notas.js, md/subrayados.js) NO pasan por Hypothesis.

   GRUPOS: un curso puede tener el suyo (curso.json, "hypothesis_grupo": el identificador del grupo, el que va en su
   enlace de invitación, https://hypothes.is/groups/<identificador>/<nombre>). Quien llega al códice desde la página de
   ese curso (md/cursos.js lo apunta en sessionStorage) abre Hypothesis en ese grupo: las anotaciones de la asignatura.
   Hypothesis no tiene una opción documentada para elegir el grupo: se usa la de sus enlaces compartidos, la dirección
   «#annotations:group:<id>», que se pone un momento al cargarlo y se quita después.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen, L = window.LIBRO || {};
    if (!A || window.PAGINA_DEL_SISTEMA || !L.hypothesis) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var EMBED = 'https://hypothes.is/embed.js';
    var RAIZ = new URL('../', document.currentScript.src).href;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function activo() { return !!(A.leer('hypothesis', {}) || {}).activo; }
    function curso() {
        try { var c = JSON.parse(sessionStorage.getItem('libro-curso') || 'null'); return c && c.grupo ? c : null; }
        catch (e) { return null; }
    }

    // ── Cargar Hypothesis ────────────────────────────────────────────────────────
    var cargado = false;
    function cargar(abrirPanel) {
        if (cargado) { return; }
        cargado = true;
        var acento = getComputedStyle(document.documentElement).getPropertyValue('--acento').trim();
        window.hypothesisConfig = function () {
            var c = {openSidebar: !!abrirPanel, showHighlights: true};
            if (/^#[0-9a-f]{3,8}$/i.test(acento)) { c.branding = {accentColor: acento, ctaBackgroundColor: acento}; }
            return c;
        };
        // el grupo del curso: la dirección de los enlaces de Hypothesis, solo mientras arranca
        var c = curso(), hashAntes = location.hash;
        if (c && /^[A-Za-z0-9]+$/.test(c.grupo)) {
            history.replaceState(null, '', location.pathname + location.search + '#annotations:group:' + c.grupo);
            var devolver = function () {
                if (/^#annotations:/.test(location.hash)) { history.replaceState(null, '', location.pathname + location.search + hashAntes); }
            };
            document.body.addEventListener('hypothesis:layoutchange', devolver, {once: true});
            setTimeout(devolver, 8000);
        }
        // su globo de selección («Annotate», «Highlight») sale debajo del trozo: el del asistente y las notas, encima
        window.libroGloboArriba = true;
        // su panel, a la derecha, taparía los botones de la barra de arriba: se apartan lo que ocupe
        document.body.addEventListener('hypothesis:layoutchange', function (ev) {
            var l = ev.detail && ev.detail.sidebarLayout, b = A.barra && A.barra();
            if (!l || !b) { return; }
            // (Hypothesis ya estrecha la página para su panel; la barra de arriba puede quedar en parte debajo de él:
            //  los botones se apartan lo que tape, y el título se centra en lo que queda a la vista)
            var cab = document.getElementById('site_header');
            if (!cab) { return; }
            cab.style.paddingRight = '';
            var ancho = l.expanded ? l.width : (l.toolbarWidth || 40);
            var tapa = Math.max(0, Math.round(cab.getBoundingClientRect().right - (document.documentElement.clientWidth - ancho)));
            b.style.right = (16 + tapa) + 'px';
            cab.style.paddingRight = tapa ? tapa + 'px' : '';
            A.ajustarBarra();
        });
        var s = document.createElement('script');
        s.src = EMBED; s.async = true;
        s.onerror = function () { cargado = false; avisoFallo = true; pintar(); };
        document.head.appendChild(s);
        pintar();
    }
    var avisoFallo = false;

    // ── El botón y su explicación ───────────────────────────────────────────────
    var boton = null, dialogo = null;
    function ponerBoton() {
        if (boton || !A.barra) { return; }
        boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'lector-boton anotaciones-boton';
        boton.addEventListener('click', abrir);
        A.barra().insertBefore(boton, A.barra().firstChild);
        pintar();
    }
    function pintar() {
        if (!boton) { return; }
        boton.innerHTML = window.libroIcono('globo') + '<span class="lector-texto">' + esc(t('Anotaciones')) + '</span>';
        boton.title = activo() ? t('Anotaciones públicas y de grupo (Hypothesis): activadas') : t('Anotaciones públicas y de grupo, con Hypothesis');
        boton.classList.toggle('activo', activo());
    }

    function abrir() {
        if (!dialogo) {
            dialogo = document.createElement('dialog');
            dialogo.className = 'cuaderno-dialogo anotaciones-dialogo';      // (el aspecto del de «Mi cuaderno»)
            dialogo.addEventListener('click', function (ev) {
                if (ev.target === dialogo) { dialogo.close(); return; }
                var b = ev.target.closest('[data-a]');
                if (!b) { return; }
                var a = b.getAttribute('data-a');
                if (a === 'cerrar') { dialogo.close(); }
                else if (a === 'activar') { A.guardar('hypothesis', {activo: true}); dialogo.close(); cargar(true); }
                else if (a === 'desactivar') { A.guardar('hypothesis', {activo: false}); location.reload(); }
            });
            document.body.appendChild(dialogo);
        }
        var c = curso(), h = [];
        h.push('<button type="button" class="cuaderno-cerrar" data-a="cerrar" title="' + esc(t('Cerrar')) + '">×</button>');
        h.push('<h2 class="cuaderno-h">' + window.libroIcono('globo') + esc(t('Anotaciones públicas y de grupo')) + '</h2>');
        h.push('<p>' + esc(t('Con Hypothesis, un servicio abierto y gratuito, puedes anotar el texto y leer y responder lo que anotan otros lectores: en público o en un grupo (por ejemplo, el de tu asignatura). Para escribir hace falta una cuenta suya; para leer, no.')) + '</p>');
        if (c) { h.push('<p class="cuaderno-ok">' + esc(t('Vienes del curso «{curso}»: se abrirán las anotaciones de su grupo.', {curso: c.corto || c.id})) + '</p>'); }
        h.push('<p class="cuaderno-nota">' + esc(t('Hypothesis es un servicio externo (hypothes.is): al activarlo, se carga su programa en las páginas de este códice y lo que anotes allí se guarda en sus servidores, con su política de privacidad. Tus notas y subrayados de «Mis notas» no se le envían: siguen solo en tu ordenador.')) + '</p>');
        if (avisoFallo) { h.push('<p class="cuaderno-error">' + esc(t('No se ha podido cargar Hypothesis (¿sin conexión, o lo bloquea el navegador?).')) + '</p>'); }
        if (activo()) {
            h.push('<p>✓ ' + esc(t('Activadas en este navegador: el panel de Hypothesis está a la derecha de la página.')) + '</p>');
            h.push('<div class="cuaderno-acciones"><button type="button" data-a="desactivar">' + esc(t('Desactivarlas')) + '</button></div>');
        } else {
            h.push('<div class="cuaderno-acciones"><button type="button" data-a="activar">' + esc(t('Activarlas')) + '</button>' +
                   '<button type="button" data-a="cerrar">' + esc(t('Ahora no')) + '</button></div>');
        }
        dialogo.innerHTML = h.join('');
        if (!document.querySelector('link[href$="md/cuaderno.css"]')) {
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = RAIZ + 'md/cuaderno.css'; document.head.appendChild(l);
        }
        if (!dialogo.open) { dialogo.showModal(); }
    }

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
    })(function () {
        A.listo.then(function () {
            ponerBoton();
            // (ya aceptadas: tras dibujar las fórmulas, que Hypothesis ancla sobre el texto ya dibujado)
            if (activo()) { setTimeout(function () { cargar(false); }, 1500); }
        });
    });
})();

} catch (e) { console.error(e); }
/* glosario.js */
try {
/* =====================================================================
   glosario.js — EL GLOSARIO EMERGENTE (PLAN.md §10.4). Lo carga md/tema.js en las páginas del códice.

   Los términos del mapa de conceptos (el nombre de cada concepto y sus alias) se marcan en el texto con un subrayado
   discreto; al pasar el ratón (o al tocarlos), un globo con su definición, dónde se explica y el concepto en el mapa.
   Solo la PRIMERA aparición de cada concepto en cada sección, y nunca en la sección que lo explica (allí se está
   leyendo su definición). Donde un término no se usa con el sentido del concepto, el autor lo envuelve en
   <span class="sin-glosario">…</span> (en «Escribir», con el botón derecho: «No es del glosario»): no se marca, ni
   tampoco después en esa sección.

   Los datos los escribe herramientas/mapa/actualizar_mapa.jl a partir de Mapa/conceptos.json, en dos ficheros:
     Mapa/glosario_terminos.js   los términos y dónde se define cada concepto (pequeño: se carga en cada página)
     Mapa/glosario.js            el nombre y la descripción de cada concepto (solo al abrir el primer globo)
   La búsqueda va PALABRA A PALABRA (un índice por la primera palabra de cada término; el término más largo gana), no
   con una expresión regular de cientos de alternativas: rápida también en capítulos largos. Admite el plural sencillo
   de la última palabra (-s, -es); las siglas (un término en mayúsculas) solo casan en mayúsculas. Un término de una
   sola palabra («estado») es también una palabra corriente: solo se marca en los capítulos que el mapa relaciona con
   su concepto (los da el generador).

   El códice lo quita con [web] glosario = "no" (libro.toml); el lector, con «Ocultar el glosario» en el globo (y lo
   recupera en «Mis notas»: md/notas.js), y lo recuerda el almacén del lector (módulo 'glosario').
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen, L = window.LIBRO || {};
    if (window.PAGINA_DEL_SISTEMA || L.glosario === 'no') { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var RAIZ = new URL('../', document.currentScript.src).href;
    var FUERA = 'a, code, pre, kbd, h1, h2, h3, h4, h5, h6, script, style, textarea, input, button, select, nav, dialog, ' +
                'mjx-container, .glosario, .admonition-title, .autoeval, .ej, .ej-barra, .ej-salida, .asis-flotantes, ' +
                '.lector-barra, .indice-panel, .cap-nav, .capitulo-num, .subrayado-menu, .glosario-globo, .referencias, #site_header';
    var PALABRA = /[\p{L}\p{N}]+/gu;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function oculto() { return !!(A && (A.leer('glosario', {}) || {}).oculto); }
    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.appendChild(s);
        });
    }
    function paginaActual() {
        var aqui = location.href.split('#')[0].split('?')[0];
        if (aqui.indexOf(RAIZ) !== 0) { return ''; }
        var p = decodeURIComponent(aqui.slice(RAIZ.length));
        return (/\/$/.test(p) || p === '') ? p + 'index.html' : p;
    }

    // ── El índice de los términos ────────────────────────────────────────────────
    // por su primera palabra (en minúsculas): [{palabras, separadores, sigla, c}] del más largo al más corto
    var indice = null, lugares = [], aqui = '';
    function separar(s) {
        var palabras = [], seps = [], ultimo = -1, m;
        PALABRA.lastIndex = 0;
        while ((m = PALABRA.exec(s))) {
            if (ultimo >= 0) { seps.push(s.slice(ultimo, m.index).replace(/\s+/g, ' ')); }
            palabras.push(m[0]); ultimo = m.index + m[0].length;
        }
        return {palabras: palabras, seps: seps};
    }
    function preparar(datos) {
        indice = new Map();
        lugares = datos.lugares || [];
        aqui = paginaActual();
        var paginas = datos.paginas || [];
        (datos.terminos || []).forEach(function (par) {
            var s = separar(par[0]);
            if (!s.palabras.length) { return; }
            // (un término de una palabra, solo en los capítulos que el mapa relaciona con su concepto)
            if (par[2] && !par[2].some(function (k) { return paginas[k] === aqui; })) { return; }
            var sigla = s.palabras.length === 1 && par[0] === par[0].toUpperCase() && par[0].length <= 6;
            var e = {palabras: s.palabras.map(function (p) { return sigla ? p : p.toLowerCase(); }), seps: s.seps, sigla: sigla, c: par[1]};
            var k = e.palabras[0];
            if (!indice.has(k)) { indice.set(k, []); }
            indice.get(k).push(e);
        });
        indice.forEach(function (l) { l.sort(function (a, b) { return b.palabras.length - a.palabras.length; }); });
    }
    function casa(palabraTexto, palabraTermino, ultima, sigla) {
        if (sigla) { return palabraTexto === palabraTermino || (ultima && palabraTexto === palabraTermino + 's'); }
        var p = palabraTexto.toLowerCase();
        return p === palabraTermino || (ultima && (p === palabraTermino + 's' || p === palabraTermino + 'es'));
    }

    // ── Marcar el texto ──────────────────────────────────────────────────────────
    function raiz() { return document.getElementById('article') || document.querySelector('.md') || document.body; }
    var marcado = false;
    function marcar() {
        if (marcado || !indice || oculto()) { return; }
        marcado = true;
        if (!document.querySelector('link[href$="md/glosario.css"]')) {
            var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = RAIZ + 'md/glosario.css'; document.head.appendChild(l);
        }
        var seccion = '', vistos = {}, pendientes = [], silencio = false;
        var anclaDe = function (h) { var a = h.querySelector('a.target[name], a[name]'); return a ? a.getAttribute('name') : (h.id || ''); };
        (function recorrer(n) {
            if (n.nodeType === 3) {
                buscar(n);
                return;
            }
            if (n.nodeType !== 1) { return; }
            if (/^H[23]$/.test(n.tagName)) { seccion = anclaDe(n); vistos = {}; return; }
            if (n.matches(FUERA) || n.style.display === 'none') { return; }
            // (lo que el autor marca <span class="sin-glosario">…</span>: ahí el término no es el del concepto; no se
            //  marca, y cuenta como visto, para que tampoco se marque más adelante en la misma sección)
            var antes = silencio;
            if (n.classList.contains('sin-glosario')) { silencio = true; }
            for (var c = n.firstChild; c; c = c.nextSibling) { recorrer(c); }
            silencio = antes;
        })(raiz());

        function buscar(nodo) {
            var texto = nodo.data, ps = [], m;
            PALABRA.lastIndex = 0;
            while ((m = PALABRA.exec(texto))) { ps.push({p: m[0], i: m.index, f: m.index + m[0].length}); }
            for (var k = 0; k < ps.length; k++) {
                var cands = indice.get(ps[k].p.toLowerCase()) || indice.get(ps[k].p) || [];
                // (el plural de un término de una palabra: «agentes» → «agente»)
                if (!cands.length) {
                    var base = ps[k].p.toLowerCase().replace(/(es|s)$/, '');
                    cands = (indice.get(base) || []).concat(ps[k].p.toLowerCase().slice(-2) === 'es' ? indice.get(ps[k].p.toLowerCase().slice(0, -1)) || [] : []);
                }
                for (var j = 0; j < cands.length; j++) {
                    var e = cands[j], n = e.palabras.length, ok = k + n <= ps.length;
                    for (var q = 0; ok && q < n; q++) {
                        ok = casa(ps[k + q].p, e.palabras[q], q === n - 1, e.sigla) &&
                             (q === 0 || texto.slice(ps[k + q - 1].f, ps[k + q].i).replace(/\s+/g, ' ') === e.seps[q - 1]);
                    }
                    if (!ok) { continue; }
                    var lugar = lugares[e.c] || [];
                    // (la sección que lo explica —o su introducción, si se explica antes de la primera sección—)
                    var suya = lugar[0] === aqui && (lugar[1] === seccion ||
                               (lugar[1] && seccion && (lugar[1].indexOf(seccion + '/') === 0 || seccion.indexOf(lugar[1] + '/') === 0)));
                    if (!vistos[e.c] && !suya && !silencio) { pendientes.push({nodo: nodo, i: ps[k].i, f: ps[k + n - 1].f, c: e.c}); }
                    vistos[e.c] = true;
                    k += n - 1;
                    break;
                }
            }
        }
        // (al final y de atrás adelante: partir un texto no mueve lo que va antes en él)
        for (var i = pendientes.length - 1; i >= 0; i--) {
            var p = pendientes[i], r = document.createRange();
            r.setStart(p.nodo, p.i); r.setEnd(p.nodo, p.f);
            var span = document.createElement('span');
            span.className = 'glosario';
            span.setAttribute('data-c', p.c);
            span.tabIndex = 0;
            try { r.surroundContents(span); } catch (err) { /* nada */ }
        }
    }
    function quitar() {
        var padres = new Set();
        Array.prototype.forEach.call(document.querySelectorAll('span.glosario'), function (s) {
            var p = s.parentNode;
            while (s.firstChild) { p.insertBefore(s.firstChild, s); }
            p.removeChild(s); padres.add(p);
        });
        padres.forEach(function (p) { p.normalize(); });
        marcado = false;
    }

    // ── El globo ─────────────────────────────────────────────────────────────────
    var definiciones = null, globo = null, reloj = null, actual = null;
    function cargarDefiniciones() {
        if (!definiciones) {
            definiciones = window.LIBRO_GLOSARIO ? Promise.resolve(window.LIBRO_GLOSARIO)
                : cargarScript(RAIZ + 'Mapa/glosario.js').then(function () { return window.LIBRO_GLOSARIO || []; });
        }
        return definiciones;
    }
    function conFormulas(s) {
        var partes = String(s).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/);
        return partes.map(function (p, i) {
            if (i % 2 === 0) { return esc(p); }
            return p.slice(0, 2) === '$$' ? '\\[' + esc(p.slice(2, -2)) + '\\]' : '\\(' + esc(p.slice(1, -1)) + '\\)';
        }).join('');
    }
    function abrir(span) {
        var c = +span.getAttribute('data-c');
        actual = span;
        cargarDefiniciones().then(function (defs) {
            if (actual !== span) { return; }
            var d = defs[c], lugar = lugares[c] || [];
            if (!d) { return; }
            if (!globo) {
                globo = document.createElement('div');
                globo.className = 'glosario-globo';
                globo.setAttribute('role', 'tooltip');
                globo.addEventListener('mouseenter', function () { clearTimeout(reloj); });
                globo.addEventListener('mouseleave', programarCierre);
                globo.addEventListener('click', function (ev) {
                    if (ev.target.closest('[data-a="ocultar"]')) {
                        ev.preventDefault(); cerrar();
                        if (A) { A.guardar('glosario', {oculto: true}); }
                        quitar();
                    }
                });
                document.body.appendChild(globo);
            }
            var donde = lugar[0] ? RAIZ + encodeURI(lugar[0]) + (lugar[1] ? '#' + lugar[1] : '') : '';
            globo.innerHTML = '<div class="glosario-nombre">' + conFormulas(d[1]) + '</div>' +
                '<div class="glosario-def">' + conFormulas(d[2]) + '</div>' +
                '<div class="glosario-enlaces">' +
                (donde ? '<a href="' + esc(donde) + '">' + esc(t('Dónde se explica')) + '</a>' : '') +
                '<a href="' + esc(RAIZ + 'Mapa/index.html#c=' + encodeURIComponent(d[0])) + '">' + esc(t('En el mapa')) + '</a>' +
                '<a href="#" data-a="ocultar" class="glosario-ocultar">' + esc(t('Ocultar el glosario')) + '</a></div>';
            globo.hidden = false;
            var r = span.getBoundingClientRect(), ancho = globo.offsetWidth;
            var arriba = r.bottom + globo.offsetHeight + 12 > window.innerHeight && r.top > globo.offsetHeight + 12;
            globo.style.top = (window.scrollY + (arriba ? r.top - globo.offsetHeight - 6 : r.bottom + 6)) + 'px';
            globo.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - ancho - 8)) + 'px';
            // (en la cola común de md/autoevaluacion.js: dos dibujos de MathJax a la vez dejan las fórmulas en TeX)
            if (window.libroDibujarFormulas) { window.libroDibujarFormulas([globo]); }
            else if (window.MathJax && MathJax.typesetPromise) { MathJax.typesetPromise([globo]).catch(function () {}); }
        });
    }
    function cerrar() { clearTimeout(reloj); actual = null; if (globo) { globo.hidden = true; } }
    function programarCierre() { clearTimeout(reloj); reloj = setTimeout(cerrar, 350); }

    document.addEventListener('mouseover', function (ev) {
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (!s || s === actual) { return; }
        clearTimeout(reloj);
        reloj = setTimeout(function () { abrir(s); }, 300);       // (sin prisa: que no salte al pasar de largo)
    });
    document.addEventListener('mouseout', function (ev) {
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (s && !(ev.relatedTarget && s.contains(ev.relatedTarget))) { programarCierre(); }
    });
    document.addEventListener('click', function (ev) {          // (en una pantalla táctil, al tocarlo)
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (s) { if (actual !== s || !globo || globo.hidden) { abrir(s); } return; }
        if (globo && !globo.hidden && !ev.target.closest('.glosario-globo')) { cerrar(); }
    });
    document.addEventListener('focusin', function (ev) {      // (con el teclado: Tab hasta él)
        var s = ev.target.closest && ev.target.closest('span.glosario');
        if (s) { abrir(s); }
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { cerrar(); } });

    window.libroGlosario = {
        mostrar: function (si) { if (A) { A.guardar('glosario', {oculto: !si}); } if (si) { marcar(); } else { quitar(); cerrar(); } },
        visible: function () { return !oculto(); }
    };

    // Cuando la página está dibujada del todo (también las fórmulas: MathJax dibuja después de los demás scripts)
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
    })(function () {
        var listo = A ? A.listo : Promise.resolve();
        var formulas = new Promise(function (bien) {
            var n = 0, tras = 0;
            (function esperar() {
                if (window.libroPaginaLista && window.MathJax && MathJax.startup && MathJax.startup.promise) {
                    MathJax.startup.promise.then(function () { setTimeout(bien, 0); }, bien);
                } else if (++n > 150 || (window.libroPaginaLista && ++tras > 15)) { bien(); }
                else { setTimeout(esperar, 100); }
            })();
        });
        Promise.all([listo, formulas, cargarScript(RAIZ + 'Mapa/glosario_terminos.js').catch(function () {})]).then(function () {
            if (!window.LIBRO_GLOSARIO_TERMINOS) { return; }      // (un códice sin mapa de conceptos)
            preparar(window.LIBRO_GLOSARIO_TERMINOS);
            marcar();
        });
    });
})();

} catch (e) { console.error(e); }
/* repaso.js */
try {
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

} catch (e) { console.error(e); }
/* avance.js */
try {
/* =====================================================================
   avance.js — TU AVANCE (PLAN.md §10.6). Lo cargan md/tema.js (las páginas del códice) y Mapa/index.html.

   En la página de un capítulo, apunta las SECCIONES LEÍDAS: una sección cuenta como leída cuando el lector ha llegado a
   su final y la ha tenido en pantalla un rato razonable para su longitud (una cuarta parte de lo que se tarda en leerla
   a 250 palabras por minuto, entre 4 y 90 segundos). Las marca con ✓ en el índice de la página y, al final del
   capítulo, dice cuántas lleva («Marcar todo como leído» / «Desmarcar»). En la portada, una barrita en cada capítulo
   visitado. En «Mi cuaderno», el resumen y su descarga en Markdown.

   En el MAPA (Mapa/mapa.js), window.libroAvance.dominio() dice de cada concepto si se DOMINA (2: una pregunta suya
   acertada, en «¿Lo has entendido?» o en el repaso, su tarjeta del repaso recordada al menos dos veces seguidas, o
   un ejercicio resuelto en su sección: md/ejercicios.js),
   se ha LEÍDO (1: la sección que lo explica) o no (0).

   Lo guarda el almacén del lector (md/almacen.js), módulo 'avance':
     {capitulos: {carpeta: {titulo, total, secciones: {ancla: {t: título, f: 'ISO', i: su posición, no?: true}}}}}
   (la intro del capítulo, antes de la primera sección, con el ancla ''; «no»: desmarcada). Al juntar dos copias, de
   cada sección, lo más reciente.
   ===================================================================== */

(function () {
    'use strict';
    var A = window.libroAlmacen;
    if (!A) { return; }
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var RAIZ = new URL('../', document.currentScript.src).href;
    var MODULO = 'avance';
    var PALABRAS_POR_MINUTO = 250, FRACCION = 0.25, MINIMO = 4, MAXIMO = 90;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function cargarScript(src) {
        return new Promise(function (bien, mal) {
            var s = document.createElement('script');
            s.src = src; s.onload = bien; s.onerror = mal;
            document.head.appendChild(s);
        });
    }
    function rutaRelativa() {
        var aqui = location.href.split(/[?#]/)[0];
        return aqui.indexOf(RAIZ) === 0 ? decodeURIComponent(aqui.slice(RAIZ.length)) : null;
    }
    function carpetaActual() {
        var m = /^Temas\/([^/]+)\/(index\.html?)?$/.exec(rutaRelativa() || '');
        return m ? m[1] : null;
    }

    // ── Lo guardado ─────────────────────────────────────────────────────────────
    function estado() {
        var o = A.leer(MODULO, {}) || {};
        o.capitulos = o.capitulos || {};
        return o;
    }
    function capitulo(o, carpeta) {
        var c = o.capitulos[carpeta] = o.capitulos[carpeta] || {};
        c.secciones = c.secciones || {};
        return c;
    }
    function leidas(carpeta, o) {
        var c = (o || estado()).capitulos[carpeta], r = {};
        Object.keys((c && c.secciones) || {}).forEach(function (a) { if (!c.secciones[a].no) { r[a] = c.secciones[a]; } });
        return r;
    }
    A.fusion(MODULO, function (a, b) {
        a = a || {}; b = b || {};
        var r = {capitulos: JSON.parse(JSON.stringify(a.capitulos || {}))};
        Object.keys(b.capitulos || {}).forEach(function (k) {
            var x = r.capitulos[k] = r.capitulos[k] || {secciones: {}}, y = b.capitulos[k] || {};
            x.secciones = x.secciones || {};
            if (!x.titulo) { x.titulo = y.titulo; }
            x.total = Math.max(x.total || 0, y.total || 0) || undefined;
            Object.keys(y.secciones || {}).forEach(function (s) {
                var p = x.secciones[s], q = y.secciones[s];
                if (!p || (q.f || '') > (p.f || '')) { x.secciones[s] = q; }
            });
        });
        return r;
    });
    A.describir(MODULO, function (o) {
        var n = 0, caps = 0;
        Object.keys((o && o.capitulos) || {}).forEach(function (c) {
            var k = Object.keys(leidas(c, o)).length;
            n += k; if (k) { caps++; }
        });
        if (!n) { return ''; }
        return {texto: tn(n, '{n} sección leída', '{n} secciones leídas') + ' (' + tn(caps, '{n} capítulo', '{n} capítulos') + ')',
                boton: t('Mi avance (Markdown)'), alPulsar: descargar};
    });

    function marcar(carpeta, ancla, titulo, si, i) {
        var o = estado(), c = capitulo(o, carpeta);
        c.secciones[ancla] = {t: titulo || '', f: new Date().toISOString(), i: i};
        if (!si) { c.secciones[ancla].no = true; }
        A.guardar(MODULO, o);
        if (CARPETA === carpeta && secciones.length) { pintarCapitulo(); }
    }

    // ── El avance en Markdown (para guardarlo o llevarlo a un chat) ─────────────
    function markdown() {
        var o = estado(), L = window.LIBRO || {}, M = window.LIBRO_MANIFIESTO;
        var h = ['# ' + t('Mi avance en «{titulo}»', {titulo: L.titulo || ''}), '', '_' + new Date().toLocaleDateString() + '_', ''];
        var acertadas = 0, ae = A.leer('autoevaluacion', {}) || {};
        Object.keys(ae).forEach(function (c) { Object.keys(ae[c] || {}).forEach(function (q) { if (ae[c][q] === true) { acertadas++; } }); });
        var tarjetas = Object.keys(((A.leer('repaso', {}) || {}).tarjetas) || {}).length;
        var resueltos = 0, ej = A.leer('ejercicios', {}) || {};
        Object.keys(ej).forEach(function (c) { Object.keys(ej[c] || {}).forEach(function (id) { if (ej[c][id].ok) { resueltos++; } }); });
        if (acertadas) { h.push('- ' + tn(acertadas, '{n} pregunta acertada en «¿Lo has entendido?»', '{n} preguntas acertadas en «¿Lo has entendido?»')); }
        if (tarjetas) { h.push('- ' + tn(tarjetas, '{n} tarjeta en el repaso', '{n} tarjetas en el repaso')); }
        if (resueltos) { h.push('- ' + tn(resueltos, '{n} ejercicio resuelto', '{n} ejercicios resueltos')); }
        if (acertadas || tarjetas || resueltos) { h.push(''); }
        var orden = M && M.unidades ? M.unidades.map(function (u) { return String(u.pagina || '').split('/')[1]; }) : [];
        var carpetas = Object.keys(o.capitulos).sort(function (a, b) {
            var i = orden.indexOf(a), j = orden.indexOf(b);
            return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j);
        });
        carpetas.forEach(function (c) {
            var ls = leidas(c, o), n = Object.keys(ls).length, cap = o.capitulos[c];
            if (!n) { return; }
            var web = (L.web || '').replace(/\/?$/, '/');
            var url = (L.web ? web : RAIZ) + 'Temas/' + c + '/index.html';
            h.push('## [' + (cap.titulo || c) + '](' + url + ')' + (cap.total ? ' — ' + n + '/' + cap.total : ''), '');
            Object.keys(ls).sort(function (a, b) { return (ls[a].i || 0) - (ls[b].i || 0); }).forEach(function (a) {
                h.push('- ✓ ' + (a ? '[' + (ls[a].t || a) + '](' + url + '#' + a + ')' : (ls[a].t || t('Introducción'))) +
                       ' (' + new Date(ls[a].f).toLocaleDateString() + ')');
            });
            h.push('');
        });
        return h.join('\n');
    }
    function descargar() {
        var b = new Blob([markdown()], {type: 'text/markdown'});
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = t('mi-avance') + '-' + ((window.LIBRO || {}).clave || 'codice') + '.md';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }

    // ── Lo que se domina (para el mapa) ─────────────────────────────────────────
    /** Promesa de {id: 0|1|2} para los conceptos de M (window.MAPA_DATOS): 2, lo domina; 1, lo ha leído; 0, no. */
    function dominio(M) {
        M = M || window.MAPA_DATOS || {unidades: [], conceptos: []};
        var o = estado(), ae = A.leer('autoevaluacion', {}) || {}, rep = ((A.leer('repaso', {}) || {}).tarjetas) || {};
        var carpetaDe = {};
        (M.unidades || []).forEach(function (u) { carpetaDe[u.id] = String(u.pagina || '').split('/')[0]; });
        // las preguntas acertadas (en el texto o en el repaso), por capítulo
        var acertadas = {};
        Object.keys(ae).forEach(function (c) {
            Object.keys(ae[c] || {}).forEach(function (q) { if (ae[c][q] === true) { (acertadas[c] = acertadas[c] || {})[q] = true; } });
        });
        Object.keys(rep).forEach(function (k) {
            var m = /^p:([^/]+)\/(.+)$/.exec(k);
            if (m && rep[k].caja >= 1) { (acertadas[m[1]] = acertadas[m[1]] || {})[m[2]] = true; }
        });
        var LA = window.LibroAutoevaluacion;
        var cargas = Object.keys(acertadas).map(function (c) {
            return LA && LA.preguntas ? LA.preguntas(c).then(function (p) { return [c, p]; }, function () { return [c, null]; }) : Promise.resolve([c, null]);
        });
        return Promise.all(cargas).then(function (ps) {
            var practicado = {};
            ps.forEach(function (x) {
                Object.keys(x[1] || {}).forEach(function (a) {
                    x[1][a].forEach(function (q) {
                        if (acertadas[x[0]][q.id]) { (q.conceptos || []).forEach(function (id) { practicado[id] = true; }); }
                    });
                });
            });
            // (los ejercicios resueltos, md/ejercicios.js: {carpeta: {"ancla#n": {ok}}}; uno resuelto en la sección de un
            //  concepto, o en una de sus subsecciones, lo da por dominado)
            var ej = A.leer('ejercicios', {}) || {}, resueltos = {};
            Object.keys(ej).forEach(function (c) {
                Object.keys(ej[c] || {}).forEach(function (id) {
                    if (ej[c][id] && ej[c][id].ok) { (resueltos[c] = resueltos[c] || []).push(id.replace(/#\d+$/, '')); }
                });
            });
            function ejercicioResuelto(carpeta, ancla) {
                return (resueltos[carpeta] || []).some(function (a) { return a === ancla || (ancla && a.indexOf(ancla + '/') === 0); });
            }
            var r = {};
            (M.conceptos || []).forEach(function (c) {
                var d = c.definido_en || {}, carpeta = carpetaDe[d.unidad || c.unidad];
                var tarjeta = rep['c:' + c.id];
                if (practicado[c.id] || (tarjeta && tarjeta.caja >= 2) || (carpeta && ejercicioResuelto(carpeta, d.ancla || ''))) { r[c.id] = 2; return; }
                var ls = carpeta ? leidas(carpeta, o) : {};
                r[c.id] = (d.ancla || '') in ls ? 1 : 0;
            });
            return r;
        });
    }

    window.libroAvance = {leidas: leidas, marcar: marcar, dominio: dominio, markdown: markdown, descargar: descargar,
                          alCambiar: function (f) { A.alCambiar(function (m) { if (m === MODULO || m === '*') { f(); } }); }};

    // ── En la página de un capítulo: apuntar lo leído ───────────────────────────
    var secciones = [], CARPETA = null;
    function anclaDe(h) {
        var a = h.querySelector('a.target[name], a[name]');
        if (a) { return a.getAttribute('name'); }
        var p = h.previousElementSibling;
        return p && p.matches('a.target[name]') ? p.getAttribute('name') : null;
    }
    function textoTitulo(h) {
        var c = h.cloneNode(true);
        c.querySelectorAll('a.target, .etiqueta-avanzada, sup, .nota-llamada').forEach(function (x) { x.remove(); });
        return c.textContent.replace(/\s+/g, ' ').trim();
    }
    function prepararCapitulo() {
        var art = document.getElementById('article');
        if (!art) { return; }
        var hs = Array.prototype.filter.call(art.querySelectorAll('h1, h2, h3'), function (h) {
            return !h.closest('.admonition, .autoeval, dialog, .incrustado');
        });
        var h1 = hs.filter(function (h) { return h.tagName === 'H1'; })[0];
        var lista = [];
        if (h1) { lista.push({ancla: '', h: h1, titulo: textoTitulo(h1)}); }
        hs.forEach(function (h) {
            if (h.tagName === 'H1') { return; }
            var a = anclaDe(h);
            if (a !== null) { lista.push({ancla: a, h: h, titulo: textoTitulo(h)}); }
        });
        lista.forEach(function (s, i) {
            s.i = i;
            var r = document.createRange();
            r.setStartAfter(s.h);
            var sig = lista[i + 1];
            if (sig) { r.setEndBefore(sig.h); } else { r.setEndAfter(art.lastChild); }
            var palabras = (r.toString().match(/\S+/g) || []).length;
            s.necesario = Math.min(MAXIMO, Math.max(MINIMO, Math.round(palabras / PALABRAS_POR_MINUTO * 60 * FRACCION)));
            s.tiempo = 0;
            s.siguiente = sig ? sig.h : null;
        });
        secciones = lista;
        var o = estado(), c = capitulo(o, CARPETA);
        var titulo = h1 ? textoTitulo(h1) : CARPETA;
        if (c.total !== lista.length || c.titulo !== titulo) { c.total = lista.length; c.titulo = titulo; A.guardar(MODULO, o); }
        pintarCapitulo();
        setInterval(vigilar, 1000);
    }
    function finDe(s) {
        if (s.siguiente) { return s.siguiente.getBoundingClientRect().top; }
        var pie = document.querySelector('.avance-pie');
        return pie ? pie.getBoundingClientRect().top : document.getElementById('article').getBoundingClientRect().bottom;
    }
    function vigilar() {
        if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]') || !document.getElementById('article')) { return; }
        var alto = window.innerHeight, ls = leidas(CARPETA), cambio = false;
        secciones.forEach(function (s) {
            if (s.ancla in ls || !s.h.isConnected || (s.siguiente && !s.siguiente.isConnected)) { return; }
            var arriba = s.h.getBoundingClientRect().top, abajo = finDe(s);
            if (abajo > 0 && arriba < alto) { s.tiempo++; }                   // (en pantalla)
            if (abajo <= alto && s.tiempo >= s.necesario) {                  // (ha llegado al final, con su tiempo)
                marcar(CARPETA, s.ancla, s.titulo, true, s.i);
                cambio = true;
            }
        });
        if (cambio) { pintarCapitulo(); }
    }
    function pintarCapitulo() {
        if (!CARPETA) { return; }
        ponerEstilo();
        var ls = leidas(CARPETA), n = 0;
        secciones.forEach(function (s) { if (s.ancla in ls) { n++; } });
        // ✓ en el índice de la página (una sección con subsecciones, cuando también están leídas todas ellas: la suya sola
        //  es lo que va de su título al de la primera subsección, a veces una entradilla)
        Array.prototype.forEach.call(document.querySelectorAll('.longTOC a[href^="#"], .shortTOC a[href^="#"]'), function (a) {
            var ancla = a.getAttribute('href').slice(1);
            a.classList.toggle('avance-leida', ancla in ls && secciones.every(function (s) {
                return s.ancla.indexOf(ancla + '/') !== 0 || s.ancla in ls;
            }));
        });
        // el pie del capítulo
        var pie = document.querySelector('.avance-pie');
        if (!pie) {
            pie = document.createElement('div');
            pie.className = 'avance-pie';
            pie.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-a]');
                if (!b) { return; }
                var si = b.getAttribute('data-a') === 'todo';
                var o = estado(), c = capitulo(o, CARPETA), ahora = new Date().toISOString();
                secciones.forEach(function (s) { c.secciones[s.ancla] = si ? {t: s.titulo, f: ahora, i: s.i} : {t: s.titulo, f: ahora, i: s.i, no: true}; });
                A.guardar(MODULO, o);
                pintarCapitulo();
            });
            var abajo = document.querySelectorAll('#article .cap-nav');
            var ultima = abajo.length > 1 ? abajo[abajo.length - 1] : null;
            if (ultima) { ultima.parentNode.insertBefore(pie, ultima); } else { document.getElementById('article').appendChild(pie); }
        }
        var total = secciones.length;
        pie.innerHTML = '<span class="avance-barra" aria-hidden="true"><span style="width:' + (total ? Math.round(100 * n / total) : 0) + '%"></span></span> ' +
            '<span class="avance-texto">' + esc(n === total && total ? t('✓ Has leído todo este capítulo.')
                : tn(total, 'Has leído {leidas} de {n} sección de este capítulo.', 'Has leído {leidas} de {n} secciones de este capítulo.', {leidas: n})) + '</span> ' +
            (n < total ? '<button type="button" data-a="todo">' + esc(t('Marcar todo como leído')) + '</button>' : '') +
            (n ? '<button type="button" data-a="nada">' + esc(t('Desmarcar')) + '</button>' : '');
        pie.title = t('Una sección cuenta como leída cuando llegas a su final tras un rato en ella. Se guarda en tu cuaderno.');
    }

    // ── En la portada: una barrita en cada capítulo visitado ───────────────────
    function pintarPortada() {
        var o = estado();
        Array.prototype.forEach.call(document.querySelectorAll('a.tarjeta[href*="Temas/"]'), function (a) {
            var m = /Temas\/([^/]+)\//.exec(a.getAttribute('href'));
            var c = m && o.capitulos[decodeURIComponent(m[1])];
            var vieja = a.querySelector('.avance-barra');
            if (vieja) { vieja.remove(); }
            if (!c || !c.total) { return; }
            var n = Object.keys(leidas(decodeURIComponent(m[1]), o)).length;
            if (!n) { return; }
            ponerEstilo();
            var b = document.createElement('span');
            b.className = 'avance-barra avance-tarjeta';
            b.title = tn(c.total, '{leidas} de {n} sección leída', '{leidas} de {n} secciones leídas', {leidas: n});
            b.innerHTML = '<span style="width:' + Math.round(100 * Math.min(n, c.total) / c.total) + '%"></span>';
            a.appendChild(b);
        });
    }

    var estiloPuesto = false;
    function ponerEstilo() {
        if (estiloPuesto || document.querySelector('link[href$="md/avance.css"]')) { return; }
        estiloPuesto = true;
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = RAIZ + 'md/avance.css'; document.head.appendChild(l);
    }

    if (window.PAGINA_DEL_SISTEMA || !window.markdeepOptions && !window.libroTrasDibujar && !document.querySelector('script[markdeep]')) {
        return;                         // (el mapa: solo la API)
    }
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
    })(function () {
        A.listo.then(function () {
            CARPETA = carpetaActual();
            var ruta = rutaRelativa();
            if (CARPETA) {
                // (tras las fórmulas: cambian la altura de las secciones)
                var M = window.MathJax;
                (M && M.startup && M.startup.promise ? M.startup.promise : Promise.resolve()).then(prepararCapitulo, prepararCapitulo);
                A.alCambiar(function (m) { if (m === MODULO || m === '*') { pintarCapitulo(); } });
            } else if (ruta === '' || ruta === 'index.html') {
                setTimeout(pintarPortada, 0);
                A.alCambiar(function (m) { if (m === MODULO || m === '*') { pintarPortada(); } });
            }
        });
    });
})();

} catch (e) { console.error(e); }
