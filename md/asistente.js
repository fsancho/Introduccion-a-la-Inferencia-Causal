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
