/*
 * Mapa de conceptos — motor genérico.
 *
 * Lee un fichero de datos (por defecto conceptos.json; otro con ?datos=fichero.json)
 * con el formato:
 *   curso:     { titulo, descripcion, base }   (base: ruta de la raíz del libro o del curso, para los enlaces)
 *   bloques:   [ { id, titulo } ]
 *   unidades:  [ { id, titulo, bloque, numero, orden, pagina } ]
 *   tipos:     { tipo: { nombre, forma } }      (opcional)
 *   conceptos: [ { id, nombre, tipo, unidad, descripcion, alias, codigo,
 *                  definido_en: { unidad, seccion, ancla },
 *                  aparece_en:  [ { unidad, seccion, ancla, rol } ],
 *                  requisitos:  [ { id, fuerza: "necesario"|"recomendable", por_que } ] } ]
 * Una arista requisito → concepto significa "para entender el concepto hace falta el requisito".
 */
(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    // (el papel de un concepto donde aparece, como lo guarda el mapa —en español, herramientas/mapa/proponer_conceptos.jl—)
    var ROLES = {'usa': t('usa'), 'amplía': t('amplía'), 'ejemplo': t('ejemplo'), 'práctica': t('práctica'),
                 'se anticipa': t('se anticipa'), 'también se presenta aquí': t('también se presenta aquí')};
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };
    // (los textos fijos de index.html, data-t, YA: antes de conectar los controles, que traducirlos después los rehace)
    if (I18N) { I18N.traducirPagina(); }

    const TIPOS_POR_DEFECTO = {
        definicion: { nombre: t('Definición'), forma: 'ellipse' },
        teorema:    { nombre: t('Teorema'), forma: 'diamond' },
        // (la familia del teorema, como los bloques !!!lema, !!!proposicion y !!!corolario de las páginas)
        proposicion: { nombre: t('Proposición'), forma: 'round-diamond' },
        lema:       { nombre: t('Lema'), forma: 'rhomboid' },
        corolario:  { nombre: t('Corolario'), forma: 'pentagon' },
        ejemplo:    { nombre: t('Ejemplo'), forma: 'star' },
        algoritmo:  { nombre: t('Algoritmo'), forma: 'round-rectangle' },
        tecnica:    { nombre: t('Técnica'), forma: 'round-tag' },
        modelo:     { nombre: t('Modelo'), forma: 'barrel' },
        problema:   { nombre: t('Problema'), forma: 'hexagon' },
        propiedad:  { nombre: t('Propiedad'), forma: 'triangle' },
        metrica:    { nombre: t('Métrica'), forma: 'vee' },
        idea:       { nombre: t('Idea'), forma: 'round-octagon' },
        herramienta: { nombre: t('Herramienta'), forma: 'concave-hexagon' }
    };

    const $ = id => document.getElementById(id);
    // MODO AUTOR: muestra las herramientas de quien prepara el catálogo de itinerarios («＋ Añadir al catálogo»). Se
    // activa abriendo el mapa con ?autor (y ?autor=0 lo desactiva); se recuerda en este navegador. No es una protección
    // (la web es estática: nadie puede escribir en ella); solo evita mostrar a los lectores botones que no les sirven.
    const MODO_AUTOR = (() => {
        try {
            const q = new URLSearchParams(location.search);
            if (q.has('autor')) localStorage.setItem('mapa-autor', q.get('autor') === '0' ? '0' : '1');
            return localStorage.getItem('mapa-autor') === '1';
        } catch (e) { return false; }
    })();
    const parametros = new URLSearchParams(location.search);
    const FICHERO = parametros.get('datos') || 'conceptos.json';

    let datos, cy;
    let porId = {}, unidadPorId = {}, colorUnidad = {};
    const conConceptos = new Set();     // las unidades que aportan algún concepto (las demás no salen en el mapa)
    let dependientes = {};               // id → [ids de los conceptos que lo tienen como requisito]
    let objetivos = [];                  // conceptos objetivo del itinerario
    let seleccionado = null;
    let enfocado = false;                // modo de enfoque: solo el concepto seleccionado y sus relacionados, en capas
    let explorando = false;              // modo de exploración: solo los conceptos abiertos a mano (explorados)
    let viendoItinerario = false;        // «Ver como grafo»: solo los conceptos del itinerario, en capas
    let explorados = new Set();
    let raiz = null;                     // el concepto desde el que empezó la exploración
    let pasosAtras = 0;                  // enfoques apilados en el historial del navegador («Anterior»)
    let vista = 'unidades';

    // ------------------------------------------------------------------ carga
    // Los datos vienen de conceptos.js (si se ha cargado y no se pide otro fichero) o del JSON
    const cargar = (window.MAPA_DATOS && !parametros.get('datos'))
        ? Promise.resolve(window.MAPA_DATOS)
        : fetch(FICHERO).then(r => { if (!r.ok) throw new Error(r.status + ' ' + r.statusText); return r.json(); });
    cargar
        .then(iniciar)
        .catch(e => { $('lienzo').innerHTML = '<p style="padding:2em">' + t('No se ha podido leer <code>{fichero}</code>: {error}', { fichero: FICHERO, error: e.message }) + '</p>'; });

    function iniciar(d) {
        datos = d;
        datos.tipos = Object.assign({}, TIPOS_POR_DEFECTO, datos.tipos || {});
        datos.curso = datos.curso || {};
        datos.curso.base = datos.curso.base || '';
        document.title = t('Mapa de conceptos · {titulo}', { titulo: datos.curso.titulo || '' });
        $('titulo').textContent = t('Mapa de conceptos');
        $('subtitulo').textContent = datos.curso.titulo || '';

        datos.unidades.sort((a, b) => a.orden - b.orden);
        datos.unidades.forEach((u, i) => {
            unidadPorId[u.id] = u;
            // Colores: el tono recorre las unidades en orden; los bloques se distinguen por la luminosidad
            const tono = Math.round(360 * i / datos.unidades.length);
            colorUnidad[u.id] = 'hsl(' + tono + ', 55%, ' + (i % 2 ? 62 : 52) + '%)';
        });
        datos.conceptos.forEach(c => { porId[c.id] = c; dependientes[c.id] = []; conConceptos.add(c.unidad); });
        datos.conceptos.forEach(c => (c.requisitos || []).forEach(r => {
            if (porId[r.id]) dependientes[r.id].push(c.id);
        }));

        construirLateral();
        construirGrafo();
        prepararAvance();
        enlazarEventos();
        actualizarEstado();
        dibujarPropuestos();
        leerEnlace();
    }

    // ------------------------------------------------------------------ utilidades
    const ordenUnidad = id => (unidadPorId[id] ? unidadPorId[id].orden : 1e9);
    const esAdelante = (requisito, concepto) => ordenUnidad(porId[requisito].unidad) > ordenUnidad(porId[concepto].unidad);
    const verRecomendables = () => $('ver-recomendables').checked;
    const requisitosDe = c => (porId[c].requisitos || []).filter(r => porId[r.id] && (r.fuerza !== 'recomendable' || verRecomendables()));

    function escapar(s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    }
    // Fórmulas de los textos del mapa, escritas en notación de teclado: «U_{k+1}», «x_t», «2^n», «e^(−ΔE/T)»,
    // «p_i^{1/T}». Se escapan y se convierten en subíndices y superíndices de HTML (fuera de las fórmulas $…$, que
    // compone MathJax: ver `formatear`).
    // Subíndice: solo tras una variable de UNA letra (así no se tocan nombres de código como ascenso_colinas).
    const LETRA = 'A-Za-zͰ-Ͽ';
    const SUB = new RegExp('(^|[^' + LETRA + '0-9_])([' + LETRA + '])_(\\{[^}]*\\}|[' + LETRA + '0-9′]+)', 'g');
    // Fórmulas en LaTeX ($…$, $$…$$, \(…\)), las de un libro de matemáticas: en el panel, con MathJax (el mismo que
    // carga markdeep, al primer uso: `dibujarFormulas`); en el grafo, que se dibuja en un canvas, en Unicode (`enUnicode`)
    const RE_TEX = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$|\\\(([\s\S]+?)\\\)/g;
    // El texto en trozos: [{tex: false, s}, {tex: true, s: fórmula sin sus $}]
    function trozosTex(texto) {
        const s = String(texto == null ? '' : texto), trozos = [];
        let i = 0;
        s.replace(RE_TEX, (m, a, b, c, pos) => {
            if (pos > i) trozos.push({ tex: false, s: s.slice(i, pos) });
            trozos.push({ tex: true, s: a || b || c });
            i = pos + m.length;
            return m;
        });
        if (i < s.length) trozos.push({ tex: false, s: s.slice(i) });
        return trozos;
    }
    const formula = f => '<span class="tex">\\(' + escapar(f) + '\\)</span>';
    // Un texto con fórmulas (nombres de unidades, de secciones…): escapado, y las fórmulas para MathJax
    function tex(texto) {
        return trozosTex(texto).map(tr => tr.tex ? formula(tr.s) : escapar(tr.s)).join('');
    }
    function formatear(texto) {
        return trozosTex(texto).map(tr => tr.tex ? formula(tr.s) : formatearTeclado(tr.s)).join('');
    }
    function formatearTeclado(texto) {
        let h = escapar(texto).replace(SUB, (m, antes, base, ind) =>
            antes + base + '<sub>' + (ind[0] === '{' ? ind.slice(1, -1) : ind) + '</sub>');
        // Superíndice: ^{…}, ^(…) con paréntesis equilibrados, o un token (letras, cifras, ⊥, ′)
        let salida = '', i = 0;
        while (i < h.length) {
            if (h[i] !== '^') { salida += h[i++]; continue; }
            const ab = h[i + 1];
            if (ab === '{' || ab === '(') {
                const cierra = ab === '{' ? '}' : ')';
                let nivel = 0, j = i + 1;
                for (; j < h.length; j++) {
                    if (h[j] === ab) nivel++;
                    else if (h[j] === cierra && --nivel === 0) break;
                }
                if (j < h.length) {
                    salida += '<sup>' + h.slice(i + 2, j) + '</sup>';      // los paréntesis solo agrupaban
                    i = j + 1;
                    continue;
                }
            }
            const m = new RegExp('^[' + LETRA + '0-9⊥′]+').exec(h.slice(i + 1));
            if (m) { salida += '<sup>' + m[0] + '</sup>'; i += 1 + m[0].length; continue; }
            salida += h[i++];
        }
        return salida;
    }

    // ---- las fórmulas en el panel: MathJax, cargado al primer uso; un observador las compone cuando aparecen
    let mathjax = null;
    function conMathJax() {
        if (window.MathJax && MathJax.typesetPromise) return Promise.resolve();
        if (mathjax) return mathjax;
        mathjax = new Promise((ok, mal) => {
            if (!window.MathJax || !window.MathJax.startup) {
                window.MathJax = { loader: { load: ['input/tex', 'output/chtml', '[tex]/mathtools'] },
                                   tex: { packages: { '[+]': ['mathtools'] } },
                                   options: { skipHtmlTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'input'] } };
                const s = document.createElement('script');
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
    let pendientes = new Set(), programado = false;
    function dibujarFormulas(nodo) {
        pendientes.add(nodo);
        if (programado) return;
        programado = true;
        setTimeout(() => {
            const lista = [...pendientes].filter(n => n.isConnected && !n.closest('mjx-container'));
            pendientes = new Set(); programado = false;
            if (lista.length) conMathJax().then(() => MathJax.typesetPromise(lista)).catch(() => {});
        }, 30);
    }
    new MutationObserver(cambios => {
        for (const c of cambios) for (const n of c.addedNodes) {
            const e = n.nodeType === 1 ? n : n.parentElement;
            if (e && !e.closest('mjx-container') && (e.textContent || '').includes('\\(')) dibujarFormulas(e);
        }
    }).observe(document.documentElement, { childList: true, subtree: true });

    // ---- las fórmulas en el grafo: en Unicode («$\mathcal K(X)$» → «𝒦(X)», «$f_m^{-1}$» → «fₘ⁻¹»)
    const GRIEGAS = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
        theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
        varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ',
        omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ',
        Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };
    const SIMBOLOS = { to: '→', rightarrow: '→', longrightarrow: '⟶', mapsto: '↦', Rightarrow: '⇒', Leftrightarrow: '⇔',
        iff: '⇔', implies: '⇒', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', subsetneq: '⊊', supset: '⊃',
        supseteq: '⊇', cup: '∪', cap: '∩', bigcup: '⋃', bigcap: '⋂', setminus: '∖', le: '≤', leq: '≤', ge: '≥', geq: '≥',
        neq: '≠', ne: '≠', approx: '≈', sim: '∼', simeq: '≃', cong: '≅', equiv: '≡', propto: '∝', ll: '≪', gg: '≫',
        infty: '∞', circ: '∘', times: '×', cdot: '·', cdots: '⋯', ldots: '…', dots: '…', partial: '∂', nabla: '∇',
        sum: '∑', prod: '∏', int: '∫', oint: '∮', emptyset: '∅', varnothing: '∅', forall: '∀', exists: '∃', neg: '¬',
        pm: '±', mp: '∓', mid: '|', vert: '|', lvert: '|', rvert: '|', Vert: '‖', lVert: '‖', rVert: '‖', '|': '‖',
        langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ',
        aleph: 'ℵ', hbar: 'ℏ', star: '⋆', ast: '∗', bullet: '•', oplus: '⊕', otimes: '⊗', wedge: '∧', vee: '∨',
        perp: '⊥', angle: '∠', triangle: '△', square: '□', Box: '□', prime: '′', sharp: '♯', flat: '♭', deg: '°',
        '{': '{', '}': '}', '%': '%', '#': '#', '&': '&', '_': '_', '$': '$' };
    const DE_ARGUMENTO = { mathrm: 1, mathit: 1, mathbf: 1, mathsf: 1, mathtt: 1, boldsymbol: 1, operatorname: 1,
        text: 1, textrm: 1, textit: 1, textbf: 1, mbox: 1, emph: 1 };
    const CALIGRAFICAS = { A: '𝒜', B: 'ℬ', C: '𝒞', D: '𝒟', E: 'ℰ', F: 'ℱ', G: '𝒢', H: 'ℋ', I: 'ℐ', J: '𝒥', K: '𝒦',
        L: 'ℒ', M: 'ℳ', N: '𝒩', O: '𝒪', P: '𝒫', Q: '𝒬', R: 'ℛ', S: '𝒮', T: '𝒯', U: '𝒰', V: '𝒱', W: '𝒲', X: '𝒳',
        Y: '𝒴', Z: '𝒵' };
    const DOBLES = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' };
    const doble = ch => DOBLES[ch] || (/[A-Z]/.test(ch) ? String.fromCodePoint(0x1D538 + ch.charCodeAt(0) - 65) : ch);
    const FRAKTUR = ch => /[A-Za-z]/.test(ch) ? ({ C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }[ch] ||
        String.fromCodePoint((/[A-Z]/.test(ch) ? 0x1D504 - 65 : 0x1D51E - 97) + ch.charCodeAt(0))) : ch;
    const SUPIND = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻',
        '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ',
        j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ',
        y: 'ʸ', z: 'ᶻ', '∗': '*', '*': '*', '′': '′', '∞': '^∞', ' ': '' };
    const SUBIND = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋',
        '−': '₋', '=': '₌', '(': '₍', ')': '₎', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ',
        o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ', 'β': 'ᵦ', 'γ': 'ᵧ', 'ρ': 'ᵨ', 'φ': 'ᵩ',
        'χ': 'ᵪ', ' ': '' };
    function indice(s, tabla, marca) {
        const cs = [...s];
        if (cs.every(ch => ch in tabla)) return cs.map(ch => tabla[ch]).join('');
        return marca + (cs.length > 1 ? '(' + s + ')' : s);
    }
    function texUnicode(f) {
        const c = [...f];
        let i = 0;
        const espacios = () => { while (i < c.length && /\s/.test(c[i])) i++; };
        function argumento() {              // {…}, \comando o un carácter
            espacios();
            if (i >= c.length) return '';
            if (c[i] === '{') {
                let nivel = 0, j = i;
                for (; j < c.length; j++) { if (c[j] === '{') nivel++; else if (c[j] === '}' && --nivel === 0) break; }
                const dentro = c.slice(i + 1, j).join(''); i = j + 1; return dentro;
            }
            if (c[i] === '\\') {
                let j = i + 1;
                if (/[A-Za-z]/.test(c[j])) while (j < c.length && /[A-Za-z]/.test(c[j])) j++; else j++;
                const cmd = c.slice(i, j).join(''); i = j; return cmd;
            }
            return c[i++];
        }
        const paren = s => [...s].length > 1 && /[^\wͰ-Ͽ]/.test(s) ? '(' + s + ')' : s;
        let out = '';
        while (i < c.length) {
            const ch = c[i];
            if (ch === '\\') {
                let j = i + 1;
                if (/[A-Za-z]/.test(c[j])) while (j < c.length && /[A-Za-z]/.test(c[j])) j++; else j++;
                const cmd = c.slice(i + 1, j).join(''); i = j;
                if (cmd === 'mathcal' || cmd === 'mathscr') out += [...texUnicode(argumento())].map(x => CALIGRAFICAS[x] || x).join('');
                else if (cmd === 'mathbb') out += [...texUnicode(argumento())].map(doble).join('');
                else if (cmd === 'mathfrak') out += [...texUnicode(argumento())].map(FRAKTUR).join('');
                else if (DE_ARGUMENTO[cmd]) out += texUnicode(argumento());
                else if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
                    const a = texUnicode(argumento()), b = texUnicode(argumento()); out += paren(a) + '/' + paren(b);
                } else if (cmd === 'sqrt') out += '√' + paren(texUnicode(argumento()));
                else if (cmd === 'overline' || cmd === 'bar') { const a = texUnicode(argumento()); out += [...a].length === 1 ? a + '̅' : a; }
                else if (cmd === 'hat' || cmd === 'widehat') { const a = texUnicode(argumento()); out += [...a].length === 1 ? a + '̂' : a; }
                else if (cmd === 'tilde' || cmd === 'widetilde') { const a = texUnicode(argumento()); out += [...a].length === 1 ? a + '̃' : a; }
                else if (cmd === 'dot') out += texUnicode(argumento()) + '̇';
                else if (cmd === 'vec') out += texUnicode(argumento()) + '⃗';
                else if (/^(left|right|big|Big|bigg|Bigg|bigl|bigr|Bigl|Bigr|displaystyle|textstyle|limits|nolimits)$/.test(cmd)) { /* nada */ }
                else if (/^(,|;|:|!|quad|qquad| )$/.test(cmd)) out += cmd === '!' ? '' : ' ';
                else if (cmd === '\\') out += ' ';
                else out += GRIEGAS[cmd] || SIMBOLOS[cmd] || cmd;
            } else if (ch === '^' || ch === '_') {
                i++;
                const a = texUnicode(argumento());
                out += ch === '^' ? indice(a, SUPIND, '^') : indice(a, SUBIND, '_');
            } else if (ch === '{' || ch === '}') i++;
            else if (ch === '~') { out += ' '; i++; }
            else { out += ch === '-' ? '−' : ch; i++; }
        }
        return out.replace(/\s+/g, ' ');
    }
    // Un texto con fórmulas, en texto plano (las etiquetas del grafo, los títulos de las ventanas)
    function enUnicode(texto) {
        return trozosTex(texto).map(tr => tr.tex ? texUnicode(tr.s).trim() : tr.s).join('');
    }
    function enlaceSeccion(lugar) {
        const u = unidadPorId[lugar.unidad];
        if (!u || !u.pagina) return '#';
        return datos.curso.base + u.pagina + (lugar.ancla ? '#' + lugar.ancla : '');
    }
    function nombreUnidad(id) {
        const u = unidadPorId[id];
        return u ? (u.numero ? u.numero + ' ' : '') + u.titulo : id;
    }
    function enlaceConcepto(id) {
        const c = porId[id];
        return '<span class="enlace-concepto" data-id="' + escapar(id) + '">' + formatear(c ? c.nombre : id) + '</span>';
    }

    // Todos los requisitos (transitivos) de un conjunto de conceptos
    function antecesores(ids) {
        const vistos = new Set(), pila = [...ids];
        while (pila.length) {
            const id = pila.pop();
            requisitosDe(id).forEach(r => { if (!vistos.has(r.id)) { vistos.add(r.id); pila.push(r.id); } });
        }
        ids.forEach(id => vistos.delete(id));
        return vistos;
    }
    function descendientes(id) {
        const vistos = new Set(), pila = [id];
        while (pila.length) {
            const x = pila.pop();
            dependientes[x].forEach(d => {
                const r = (porId[d].requisitos || []).find(r => r.id === x);
                if (r && r.fuerza === 'recomendable' && !verRecomendables()) return;
                if (!vistos.has(d)) { vistos.add(d); pila.push(d); }
            });
        }
        return vistos;
    }

    // ------------------------------------------------------------------ lateral
    function construirLateral() {
        const cont = $('unidades');
        cont.innerHTML = '';
        (datos.bloques || [{ id: null, titulo: '' }]).forEach(b => {
            // (una unidad sin conceptos —un prólogo, unas conclusiones, una que aún no se ha mapeado— no sale en el mapa)
            const unidades = datos.unidades.filter(u => (b.id === null || u.bloque === b.id) && conConceptos.has(u.id));
            if (!unidades.length) return;
            const div = document.createElement('div');
            div.className = 'bloque-unidades';
            div.innerHTML = '<div class="bloque-nombre">' + tex(b.titulo) + '</div>' + unidades.map(u => {
                const n = datos.conceptos.filter(c => c.unidad === u.id).length;
                return '<label class="unidad-fila"><input type="checkbox" checked data-unidad="' + escapar(u.id) + '">' +
                    '<span class="color" style="background:' + colorUnidad[u.id] + '"></span>' +
                    '<span class="num">' + escapar(u.numero || '') + '</span>' + tex(u.titulo) +
                    ' <span class="unidad-mini">(' + n + ')</span></label>';
            }).join('');
            cont.appendChild(div);
        });
        const usados = new Set(datos.conceptos.map(c => c.tipo));
        $('leyenda').innerHTML = Object.entries(datos.tipos).filter(([tp]) => usados.has(tp))
            .map(([tp, v]) => '<span>' + iconoForma(v.forma) + escapar(v.nombre) + '</span>').join('');
        // Filtro de tipos para la exploración: una casilla por tipo usado
        $('tipos-explorar').innerHTML = Object.entries(datos.tipos).filter(([tp]) => usados.has(tp))
            .map(([tp, v]) => '<label><input type="checkbox" checked data-tipo="' + escapar(tp) + '">' + iconoForma(v.forma) + escapar(v.nombre) + '</label>').join('');
    }
    function iconoForma(forma) {
        const formas = {
            'ellipse': '<ellipse cx="8" cy="7" rx="7" ry="5"/>',
            'diamond': '<polygon points="8,1 15,7 8,13 1,7"/>',
            'round-diamond': '<polygon points="8,1 15,7 8,13 1,7" stroke-linejoin="round" stroke-width="2"/>',
            'rhomboid': '<polygon points="4,2 15,2 12,12 1,12"/>',
            'pentagon': '<polygon points="8,1 15,6 12,13 4,13 1,6"/>',
            'star': '<polygon points="8,1 10,5 15,5.5 11,8.5 12.5,13 8,10.5 3.5,13 5,8.5 1,5.5 6,5"/>',
            'round-rectangle': '<rect x="1" y="2" width="14" height="10" rx="3"/>',
            'round-tag': '<polygon points="1,2 11,2 15,7 11,12 1,12"/>',
            'barrel': '<rect x="1" y="2" width="14" height="10" rx="6" ry="3"/>',
            'hexagon': '<polygon points="4,1 12,1 15,7 12,13 4,13 1,7"/>',
            'triangle': '<polygon points="8,1 15,13 1,13"/>',
            'vee': '<polygon points="1,1 8,5 15,1 8,13"/>',
            'round-octagon': '<polygon points="5,1 11,1 15,5 15,9 11,13 5,13 1,9 1,5"/>',
            'concave-hexagon': '<polygon points="1,2 15,2 12,7 15,12 1,12 4,7"/>'
        };
        return '<svg width="16" height="14" fill="#bbb" stroke="#666">' + (formas[forma] || formas.ellipse) + '</svg>';
    }

    // ------------------------------------------------------------------ grafo
    function elementos() {
        const els = [];
        datos.unidades.filter(u => conConceptos.has(u.id)).forEach(u => els.push({ group: 'nodes', data: { id: 'u:' + u.id, etiqueta: (u.numero ? u.numero + ' · ' : '') + enUnicode(u.titulo), esUnidad: true, color: colorUnidad[u.id] } }));
        datos.conceptos.forEach(c => els.push({
            group: 'nodes',
            data: { id: c.id, etiqueta: enUnicode(c.nombre), color: colorUnidad[c.unidad] || '#999', forma: (datos.tipos[c.tipo] || {}).forma || 'ellipse', padre: 'u:' + c.unidad, unidad: c.unidad }
        }));
        datos.conceptos.forEach(c => (c.requisitos || []).forEach(r => {
            if (!porId[r.id]) return;
            els.push({ group: 'edges', data: { id: r.id + '→' + c.id, source: r.id, target: c.id, fuerza: r.fuerza || 'necesario', adelante: esAdelante(r.id, c.id) } });
        }));
        return els;
    }

    // El color de acento de la página (--acento de mapa.css, o el del libro: la línea <style id="estilo-libro"> que escribe
    // aplicar.jl), como «rgb(r, g, b)»: Cytoscape no entiende var(), y así sale también su versión transparente
    function colorAcento(alfa) {
        const prueba = document.createElement('span');
        prueba.style.color = getComputedStyle(document.documentElement).getPropertyValue('--acento').trim() || '#1d3a5f';
        document.body.appendChild(prueba);
        const rgb = getComputedStyle(prueba).color;           // «rgb(29, 58, 95)»
        prueba.remove();
        return alfa === undefined ? rgb : rgb.replace(/^rgba?\(([^,]+),([^,]+),([^,)]+).*$/, 'rgba($1,$2,$3,' + alfa + ')');
    }

    function construirGrafo() {
        const ACENTO = colorAcento(), ACENTO_25 = colorAcento(.25), ACENTO_30 = colorAcento(.3);
        cy = cytoscape({
            container: $('lienzo'),
            elements: elementos(),
            wheelSensitivity: 0.25,
            minZoom: 0.05, maxZoom: 3,
            style: [
                { selector: 'node', style: {
                    'label': 'data(etiqueta)', 'font-size': 11, 'text-wrap': 'wrap', 'text-max-width': 110,
                    'text-valign': 'bottom', 'text-margin-y': 3, 'color': '#333', 'font-family': 'Palatino, Georgia, serif',
                    'background-color': 'data(color)', 'shape': 'data(forma)', 'width': 22, 'height': 22,
                    'border-width': 1, 'border-color': '#555' } },
                { selector: 'node[?esUnidad]', style: {
                    'shape': 'round-rectangle', 'background-color': 'data(color)', 'background-opacity': 0.08,
                    'border-color': 'data(color)', 'border-width': 2, 'label': 'data(etiqueta)', 'font-size': 18,
                    'text-valign': 'top', 'text-halign': 'center', 'color': '#555', 'padding': 18, 'text-max-width': 800, 'text-wrap': 'none' } },
                { selector: 'edge', style: {
                    'width': 1.2, 'line-color': '#aaa', 'target-arrow-color': '#aaa', 'target-arrow-shape': 'triangle',
                    'arrow-scale': 0.8, 'curve-style': 'bezier', 'opacity': 0.75 } },
                { selector: 'edge[fuerza = "recomendable"]', style: { 'line-style': 'dashed' } },
                { selector: 'edge[?adelante]', style: { 'line-color': '#cc0000', 'target-arrow-color': '#cc0000', 'width': 2 } },
                // (tu avance, md/avance.js: lo que dominas, lo leído y lo que no; antes que los resaltados, que mandan)
                { selector: 'node.av-0', style: { 'background-opacity': 0.3, 'color': '#999' } },
                //  (con un contorno por fuera: el borde es de los resaltados, «lo que necesita», el foco…)
                { selector: 'node.av-1', style: { 'outline-width': 3, 'outline-color': '#8bc34a', 'outline-offset': 2 } },
                { selector: 'node.av-2', style: { 'outline-width': 4, 'outline-color': '#1b5e20', 'outline-offset': 2 } },
                { selector: '.oculto', style: { 'display': 'none' } },
                { selector: '.apagado', style: { 'opacity': 0.12 } },
                { selector: 'node.foco', style: { 'border-width': 4, 'border-color': '#000', 'width': 32, 'height': 32, 'font-size': 14, 'font-weight': 'bold', 'z-index': 10 } },
                { selector: 'node.antes', style: { 'border-width': 3, 'border-color': '#e69138' } },
                { selector: 'node.despues', style: { 'border-width': 3, 'border-color': '#3d85c6' } },
                { selector: 'edge.antes', style: { 'line-color': '#e69138', 'target-arrow-color': '#e69138', 'width': 2.5, 'opacity': 1 } },
                { selector: 'edge.despues', style: { 'line-color': '#3d85c6', 'target-arrow-color': '#3d85c6', 'width': 2.5, 'opacity': 1 } },
                { selector: 'node.ruta', style: { 'border-width': 3, 'border-color': ACENTO } },
                { selector: 'node.encontrado', style: { 'border-width': 4, 'border-color': '#ffd400' } },
                // Modo de enfoque: lo no relacionado desaparece; lo relacionado, con etiquetas más grandes
                { selector: '.fuera', style: { 'display': 'none' } },
                { selector: 'node.enfoque', style: { 'font-size': 16, 'text-max-width': 150, 'width': 26, 'height': 26 } },
                { selector: 'node.enfoque.foco', style: { 'font-size': 19, 'width': 38, 'height': 38 } },
                // Exploración: la etiqueta lleva cuántos requisitos (▲) y dependientes (▼) quedan por abrir
                { selector: 'node.explorar', style: { 'label': 'data(etExp)' } },
                { selector: 'node.explorar.con-mas', style: { 'border-style': 'dashed', 'border-width': 2.5, 'border-color': ACENTO } },
                { selector: 'node.explorar.foco', style: { 'border-style': 'solid', 'border-width': 4, 'border-color': '#000' } },
                { selector: 'node.explorar.raiz', style: { 'outline-width': 3, 'outline-color': ACENTO_25, 'outline-offset': 3 } },
                // Itinerario como grafo: número de orden de estudio; completos llenos, resúmenes claros y discontinuos
                { selector: 'node.itinerario', style: { 'label': 'data(etIt)' } },
                { selector: 'node.it-completo', style: { 'border-width': 3, 'border-color': ACENTO, 'font-weight': 'bold' } },
                { selector: 'node.it-resumen', style: { 'background-opacity': 0.3, 'border-style': 'dashed', 'border-width': 1.5, 'border-color': '#888', 'color': '#777' } },
                { selector: 'node.it-objetivo', style: { 'outline-width': 4, 'outline-color': ACENTO_30, 'outline-offset': 3, 'width': 34, 'height': 34 } },
                { selector: 'node.itinerario.foco', style: { 'border-style': 'solid', 'border-width': 4, 'border-color': '#000' } }
            ]
        });
        window.mapa = { cy, datos };      // para depurar desde la consola
        aplicarVista();
    }

    function aplicarVista() {
        if (explorando) { dibujarExploracion(); return; }   // (filtros o recomendables cambiados durante la exploración)
        if (viendoItinerario) { dibujarGrafoItinerario(true); return; }
        salirEnfoque();
        // En la vista por unidades, cada concepto va dentro de la caja de su unidad
        cy.batch(() => {
            cy.nodes('[!esUnidad]').forEach(n => n.move({ parent: vista === 'unidades' ? n.data('padre') : null }));
            cy.nodes('[?esUnidad]').toggleClass('oculto', vista !== 'unidades');
            filtrarUnidades(false);
            cy.edges().forEach(e => e.toggleClass('oculto', e.data('fuerza') === 'recomendable' && !verRecomendables()
                || e.source().hasClass('oculto') || e.target().hasClass('oculto')));
        });
        const visibles = cy.elements(':visible');
        let opciones;
        if (vista === 'niveles') {
            opciones = { name: 'breadthfirst', directed: true, spacingFactor: 0.9, avoidOverlap: true,
                         roots: visibles.nodes().filter(n => n.incomers('edge:visible').length === 0) };
        } else if (vista === 'unidades') {
            opciones = { name: 'preset', positions: posicionesPorUnidades(visibles) };
        } else {
            opciones = { name: 'cose', nodeRepulsion: () => 12000, idealEdgeLength: () => 80, animate: false, randomize: true, numIter: 1500 };
        }
        visibles.layout(Object.assign(opciones, { fit: true, padding: 30 })).run();
        if (seleccionado) {
            if (enfocarActivo()) enfocar(seleccionado); else resaltar(seleccionado);
        }
    }

    // Disposición fija para la vista por unidades (un índice que siempre se ve igual):
    // las unidades en una rejilla, en el orden del temario; dentro de cada una, los
    // conceptos en filas según su nivel de dependencia dentro de la unidad.
    function posicionesPorUnidades(visibles) {
        const COLUMNAS_UNIDAD = 4, POR_FILA = 6, DX = 120, DY = 75, MARGEN_X = 90, MARGEN_Y = 140;
        const pos = {};
        const unidades = datos.unidades.filter(u => visibles.getElementById(u.id === undefined ? '' : 'u:' + u.id).length);
        // Nivel de cada concepto dentro de su unidad: 1 + el mayor nivel de sus requisitos de la misma unidad
        const nivel = {};
        const nivelDe = id => {
            if (nivel[id] !== undefined) return nivel[id];
            nivel[id] = 0;                                   // (evita bucles si hubiera ciclos)
            const mismos = requisitosDe(id).filter(r => porId[r.id].unidad === porId[id].unidad);
            nivel[id] = mismos.length ? 1 + Math.max(...mismos.map(r => nivelDe(r.id))) : 0;
            return nivel[id];
        };
        // Tamaño de cada caja
        const cajas = unidades.map(u => {
            const ids = datos.conceptos.filter(c => c.unidad === u.id && visibles.getElementById(c.id).length).map(c => c.id);
            ids.sort((a, b) => nivelDe(a) - nivelDe(b) || datos.conceptos.indexOf(porId[a]) - datos.conceptos.indexOf(porId[b]));
            const filas = Math.max(1, Math.ceil(ids.length / POR_FILA));
            return { u, ids, ancho: Math.min(ids.length, POR_FILA) * DX, alto: filas * DY };
        });
        // Rejilla de cajas: cada fila de la rejilla tan alta como su caja más alta
        let y = 0;
        for (let i = 0; i < cajas.length; i += COLUMNAS_UNIDAD) {
            const fila = cajas.slice(i, i + COLUMNAS_UNIDAD);
            const alto = Math.max(...fila.map(c => c.alto));
            fila.forEach((caja, k) => {
                const x0 = k * (POR_FILA * DX + MARGEN_X);
                caja.ids.forEach((id, j) => { pos[id] = { x: x0 + (j % POR_FILA) * DX, y: y + Math.floor(j / POR_FILA) * DY }; });
            });
            y += alto + MARGEN_Y;
        }
        return n => pos[n.id()] || n.position();
    }

    function filtrarUnidades(conDisposicion) {
        const activas = new Set([...document.querySelectorAll('#unidades input:checked')].map(i => i.dataset.unidad));
        const total = document.querySelectorAll('#unidades input').length;
        $('unidades-cuenta').textContent = activas.size === total ? t('· todas ({total})', { total })
            : t('· {n} de {total}', { n: activas.size, total });
        cy.nodes().forEach(n => {
            const u = n.data('esUnidad') ? n.id().slice(2) : n.data('unidad');
            n.toggleClass('oculto', !activas.has(u) || (!!n.data('esUnidad') && vista !== 'unidades'));   // (siempre un booleano: con undefined, toggleClass alterna)
        });
        cy.edges().forEach(e => e.toggleClass('oculto', e.source().hasClass('oculto') || e.target().hasClass('oculto')
            || (e.data('fuerza') === 'recomendable' && !verRecomendables())));
        if (conDisposicion) aplicarVista();
        actualizarEstado();
    }

    function actualizarEstado() {
        const n = cy.nodes('[!esUnidad]').filter(x => !x.hasClass('oculto')).length;
        const a = cy.edges().filter(x => !x.hasClass('oculto')).length;
        const adelante = cy.edges('[?adelante]').filter(x => !x.hasClass('oculto')).length;
        $('estado').textContent = adelante
            ? t('{n} conceptos · {a} dependencias · {r} hacia delante (rojas)', { n, a, r: adelante })
            : t('{n} conceptos · {a} dependencias', { n, a });
    }

    // ------------------------------------------------------------------ selección
    function resaltar(id, antes, despues) {
        antes = antes || antecesores([id]);
        despues = despues || descendientes(id);
        cy.batch(() => {
            cy.elements().removeClass('foco antes despues apagado');
            cy.nodes('[!esUnidad]').forEach(n => {
                if (n.id() === id) n.addClass('foco');
                else if (antes.has(n.id())) n.addClass('antes');
                else if (despues.has(n.id())) n.addClass('despues');
                else n.addClass('apagado');
            });
            cy.edges().forEach(e => {
                const s = e.source().id(), tg = e.target().id();
                if ((antes.has(tg) || tg === id) && antes.has(s)) e.addClass('antes');
                else if ((despues.has(s) || s === id) && despues.has(tg)) e.addClass('despues');
                else e.addClass('apagado');
            });
        });
    }

    // ------------------------------------------------------------------ enfoque
    // Al seleccionar un concepto (si la casilla «Enfocar al seleccionar» está marcada), el mapa se
    // reduce a él y a sus relacionados, recolocados en CAPAS: encima, sus requisitos (los directos
    // justo encima; los requisitos de estos, más arriba); debajo, lo que depende de él. Es una
    // disposición por niveles (al estilo de Sugiyama): cada concepto en la capa de su camino más
    // largo hasta el seleccionado, y dentro de cada capa ordenados para que se crucen pocas líneas
    // (baricentro de sus vecinos). Pulsar otro concepto reenfoca sobre él.
    const modo = () => (document.querySelector('input[name="modo"]:checked') || {}).value || 'enfocar';
    const enfocarActivo = () => modo() === 'enfocar';
    const profundidad = () => Number($('profundidad').value) || Infinity;     // 0 = todo

    // Requisitos (hacia arriba) y dependientes (hacia abajo) a lo sumo a `prof` pasos de id
    function vecindario(id, prof) {
        const recorrer = siguientes => {
            const vistos = new Set();
            let frente = [id];
            for (let d = 0; d < prof && frente.length; d++) {
                const nuevo = [];
                frente.forEach(x => siguientes(x).forEach(y => {
                    if (y !== id && !vistos.has(y)) { vistos.add(y); nuevo.push(y); }
                }));
                frente = nuevo;
            }
            return vistos;
        };
        const hacia_abajo = x => (dependientes[x] || []).filter(d => requisitosDe(d).some(r => r.id === x));
        return { antes: recorrer(x => requisitosDe(x).map(r => r.id)), despues: recorrer(hacia_abajo) };
    }

    function capasDeEnfoque(id, antes, despues) {
        // nivel < 0: requisitos (menos el camino más largo hasta id); nivel > 0: dependientes
        const nivel = {};
        nivel[id] = 0;
        const arriba = x => {                       // longitud del camino más largo de x hasta id
            if (nivel[x] !== undefined) return -nivel[x];
            nivel[x] = -1;                          // (provisional: evita bucles)
            const hijos = (dependientes[x] || []).filter(d => (d === id || antes.has(d)) &&
                requisitosDe(d).some(r => r.id === x));
            const v = 1 + Math.max(0, ...hijos.map(d => d === id ? 0 : arriba(d)));
            nivel[x] = -v;
            return v;
        };
        const abajo = x => {                        // longitud del camino más largo de id hasta x
            if (nivel[x] !== undefined) return nivel[x];
            nivel[x] = 1;
            const padres = requisitosDe(x).map(r => r.id).filter(r => r === id || despues.has(r));
            const v = 1 + Math.max(0, ...padres.map(r => r === id ? 0 : abajo(r)));
            nivel[x] = v;
            return v;
        };
        antes.forEach(arriba);
        despues.forEach(abajo);
        const capas = {};
        Object.keys(nivel).forEach(x => { (capas[nivel[x]] = capas[nivel[x]] || []).push(x); });
        return capas;
    }

    function posicionesDeEnfoque(id, antes, despues) {
        const DX = 165, DY = 120, POR_FILA = 9;      // una capa muy ancha se parte en varias filas
        const capas = capasDeEnfoque(id, antes, despues);
        const niveles = Object.keys(capas).map(Number).sort((a, b) => a - b);
        const orden = c => datos.conceptos.indexOf(porId[c]);
        niveles.forEach(k => capas[k].sort((a, b) => orden(a) - orden(b)));
        // Vecinos (en cualquier dirección) dentro del enfoque, para el baricentro
        const dentro = new Set([id, ...antes, ...despues]);
        const vecinos = x => requisitosDe(x).map(r => r.id).concat(dependientes[x] || []).filter(v => dentro.has(v));
        const indice = {};
        const fijar = () => niveles.forEach(k => capas[k].forEach((x, i) => { indice[x] = i - (capas[k].length - 1) / 2; }));
        fijar();
        const baricentro = (x, k) => {
            const vs = vecinos(x).filter(v => capas[k].indexOf(v) < 0);
            return vs.length ? vs.reduce((s, v) => s + indice[v], 0) / vs.length : indice[x];
        };
        for (let pasada = 0; pasada < 4; pasada++) {           // varias pasadas, alternando el sentido
            const recorrido = pasada % 2 ? niveles.slice().reverse() : niveles;
            recorrido.forEach(k => { if (k !== 0) capas[k].sort((a, b) => baricentro(a, k) - baricentro(b, k)); });
            fijar();
        }
        // Coordenadas: el seleccionado en el centro; cada capa (o fila de capa) a DY de la anterior
        const filasDe = k => Math.ceil(capas[k].length / POR_FILA);
        const yFila = {};                           // y de la primera fila de cada capa
        let y = 0;
        niveles.filter(k => k < 0).reverse().forEach(k => { y -= DY * filasDe(k); yFila[k] = y; });
        yFila[0] = 0;
        y = 0;
        niveles.filter(k => k > 0).forEach(k => { yFila[k] = y + DY; y += DY * filasDe(k); });
        const pos = {};
        niveles.forEach(k => {
            const xs = capas[k];
            for (let f = 0; f * POR_FILA < xs.length; f++) {
                const fila = xs.slice(f * POR_FILA, (f + 1) * POR_FILA);
                fila.forEach((x, i) => {
                    pos[x] = { x: (i - (fila.length - 1) / 2) * DX + (f % 2 ? DX / 2 : 0), y: yFila[k] + f * DY };
                });
            }
        });
        return pos;
    }

    function enfocar(id) {
        quitarGrafoItinerario();
        const { antes, despues } = vecindario(id, profundidad());
        const dentro = new Set([id, ...antes, ...despues]);
        const pos = posicionesDeEnfoque(id, antes, despues);
        cy.batch(() => {
            cy.nodes('[!esUnidad]').forEach(n => {
                const esta = dentro.has(n.id());
                if (esta && n.parent().length) n.move({ parent: null });
                n.toggleClass('fuera', !esta);
                n.toggleClass('enfoque', esta);
                if (esta) n.removeClass('oculto');           // aunque su unidad estuviera filtrada
            });
            cy.nodes('[?esUnidad]').addClass('fuera');
            cy.edges().forEach(e => e.toggleClass('fuera', !(dentro.has(e.source().id()) && dentro.has(e.target().id()))
                || (e.data('fuerza') === 'recomendable' && !verRecomendables())));
        });
        resaltar(id, antes, despues);
        enfocado = true;
        cy.nodes('.enfoque').layout({ name: 'preset', positions: n => pos[n.id()], animate: true,
            animationDuration: 550, animationEasing: 'ease-in-out-cubic', fit: true, padding: 60 }).run();
        const p = profundidad();
        $('estado').textContent = t('{enfoque}: {antes} requisitos (encima) · {despues} lo necesitan (debajo)', {
            enfoque: p === Infinity ? t('Enfoque') : tn(p, 'Enfoque a {n} nivel', 'Enfoque a {n} niveles'),
            antes: antes.size, despues: despues.size });
        actualizarBarra();
    }

    function salirEnfoque() {
        if (!enfocado) return;
        enfocado = false;
        explorando = false;
        viendoItinerario = false;
        cy.elements().removeClass('fuera enfoque explorar con-mas raiz itinerario it-completo it-resumen it-objetivo');
        actualizarEstado();
        actualizarBarra();
    }

    // ------------------------------------------------------------------ exploración
    // Modo «Explorar paso a paso»: se empieza solo con un concepto y se van ABRIENDO sus requisitos (▲)
    // o lo que lo necesita (▼), un nivel cada vez y solo de los tipos y unidades elegidos (o toda la
    // cadena de requisitos de golpe). La etiqueta de cada concepto dice cuántos le quedan por abrir, y el
    // grafo se recoloca en capas teniendo en cuenta SOLO lo que se ve (no todo el mapa).
    function tiposPermitidos() {
        return new Set([...document.querySelectorAll('#tipos-explorar input:checked')].map(i => i.dataset.tipo));
    }
    function unidadesMarcadas() {
        return new Set([...document.querySelectorAll('#unidades input:checked')].map(i => i.dataset.unidad));
    }
    // Requisitos y dependientes directos de id que aún no están abiertos (y pasan los filtros)
    function porAbrir(id) {
        const tipos = tiposPermitidos(), unidades = unidadesMarcadas();
        const pasa = x => !explorados.has(x) && tipos.has(porId[x].tipo) && unidades.has(porId[x].unidad);
        const req = requisitosDe(id).map(r => r.id).filter(pasa);
        const dep = (dependientes[id] || []).filter(d => requisitosDe(d).some(r => r.id === id)).filter(pasa);
        return { req, dep };
    }
    // Disposición en capas (al estilo de Sugiyama) de un conjunto de conceptos: cada uno en la capa
    // 1 + la mayor de sus requisitos VISIBLES (los que no tienen requisitos a la vista, arriba), y en
    // cada capa ordenados por el baricentro de sus vecinos para que se crucen pocas líneas.
    function posicionesEnCapas(conjunto) {
        const DX = 175, DY = 125, POR_FILA = 8;
        const reqs = x => requisitosDe(x).map(r => r.id).filter(r => conjunto.has(r));
        const nivel = {};
        const nivelDe = x => {
            if (nivel[x] !== undefined) return nivel[x];
            nivel[x] = 0;                                   // (provisional: evita bucles)
            const rs = reqs(x);
            nivel[x] = rs.length ? 1 + Math.max(...rs.map(nivelDe)) : 0;
            return nivel[x];
        };
        conjunto.forEach(nivelDe);
        const capas = {};
        conjunto.forEach(x => { (capas[nivel[x]] = capas[nivel[x]] || []).push(x); });
        const niveles = Object.keys(capas).map(Number).sort((a, b) => a - b);
        const orden = c => datos.conceptos.indexOf(porId[c]);
        niveles.forEach(k => capas[k].sort((a, b) => orden(a) - orden(b)));
        const vecinos = x => reqs(x).concat((dependientes[x] || []).filter(d => conjunto.has(d)));
        const indice = {};
        const fijar = () => niveles.forEach(k => capas[k].forEach((x, i) => { indice[x] = i - (capas[k].length - 1) / 2; }));
        fijar();
        const baricentro = (x, k) => {
            const vs = vecinos(x).filter(v => nivel[v] !== k);
            return vs.length ? vs.reduce((s, v) => s + indice[v], 0) / vs.length : indice[x];
        };
        for (let pasada = 0; pasada < 6; pasada++) {
            const recorrido = pasada % 2 ? niveles.slice().reverse() : niveles;
            recorrido.forEach(k => capas[k].sort((a, b) => baricentro(a, k) - baricentro(b, k)));
            fijar();
        }
        const pos = {};
        let y = 0;
        niveles.forEach(k => {
            const xs = capas[k];
            for (let f = 0; f * POR_FILA < xs.length; f++) {
                const fila = xs.slice(f * POR_FILA, (f + 1) * POR_FILA);
                fila.forEach((x, i) => { pos[x] = { x: (i - (fila.length - 1) / 2) * DX + (f % 2 ? DX / 2 : 0), y }; });
                y += DY;
            }
        });
        return pos;
    }
    let disposicionExploracion = null;
    function dibujarExploracion(sinAnimar) {
        quitarGrafoItinerario();
        const pos = posicionesEnCapas(explorados);
        cy.batch(() => {
            cy.nodes('[!esUnidad]').forEach(n => {
                const id = n.id(), esta = explorados.has(id);
                if (esta && n.parent().length) n.move({ parent: null });
                n.toggleClass('fuera', !esta);
                n.toggleClass('enfoque', esta);
                n.toggleClass('explorar', esta);
                n.toggleClass('raiz', esta && id === raiz);
                n.toggleClass('foco', esta && id === seleccionado);
                n.removeClass('antes despues apagado');
                if (esta) {
                    n.removeClass('oculto');
                    const { req, dep } = porAbrir(id);
                    const marcas = [req.length ? '▲' + req.length : '', dep.length ? '▼' + dep.length : ''].filter(Boolean).join('  ');
                    n.data('etExp', enUnicode(porId[id].nombre) + (marcas ? '\n' + marcas : ''));
                    n.toggleClass('con-mas', !!(req.length || dep.length));
                }
            });
            cy.nodes('[?esUnidad]').addClass('fuera');
            cy.edges().forEach(e => {
                e.removeClass('antes despues apagado');
                e.toggleClass('fuera', !(explorados.has(e.source().id()) && explorados.has(e.target().id()))
                    || (e.data('fuerza') === 'recomendable' && !verRecomendables()));
            });
        });
        enfocado = true;
        explorando = true;
        const nodos = cy.nodes('.explorar');
        // Si aún se está moviendo una disposición anterior (p. ej. un doble clic: selección + apertura),
        // se detiene antes: dos animaciones a la vez dejaban nodos montados uno encima de otro
        if (disposicionExploracion) disposicionExploracion.stop();
        cy.nodes().stop(true, false);
        disposicionExploracion = nodos.layout({ name: 'preset', positions: n => pos[n.id()], animate: !sinAnimar,
            animationDuration: 450, animationEasing: 'ease-in-out-cubic', fit: true, padding: 70 });
        disposicionExploracion.run();
        if (nodos.length === 1) cy.zoom(Math.min(cy.zoom(), 1.4));
        $('estado').textContent = tn(explorados.size,
            'Explorando: {n} concepto · ▲ requisitos y ▼ lo que lo necesita, por abrir (doble clic o el panel de la derecha)',
            'Explorando: {n} conceptos · ▲ requisitos y ▼ lo que lo necesita, por abrir (doble clic o el panel de la derecha)');
        actualizarBarra();
        guardarEnlaceExploracion();
    }
    function empezarExploracion(id) {
        explorados = new Set([id]);
        raiz = id;
        seleccionado = id;
        dibujarExploracion();
    }
    // Abre requisitos ('req'), dependientes ('dep') o ambos ('ambos') de id; 'cadena' = todos sus requisitos
    function abrir(id, que) {
        const { req, dep } = porAbrir(id);
        const nuevos = que === 'req' ? req : que === 'dep' ? dep : que === 'ambos' ? req.concat(dep)
            : [...antecesores([id])].filter(x => !explorados.has(x));
        nuevos.forEach(x => explorados.add(x));
        dibujarExploracion();
        mostrarDetalle(id);
    }
    // Pliega: quita los vecinos abiertos de id que solo están unidos a él (las «hojas» que cuelgan de él)
    function plegables(id) {
        const unidos = x => requisitosDe(x).map(r => r.id).concat(dependientes[x] || []).filter(v => explorados.has(v));
        return unidos(id).filter(v => v !== raiz && unidos(v).every(w => w === id));
    }
    function plegar(id) {
        plegables(id).forEach(v => explorados.delete(v));
        dibujarExploracion();
        mostrarDetalle(id);
    }
    function quitarDeExploracion(id) {
        if (explorados.size <= 1) return;
        explorados.delete(id);
        if (raiz === id) raiz = [...explorados][0];
        seleccionado = null;
        dibujarExploracion();
        $('detalle').innerHTML = '<p class="vacio">' + t('Pulsa un concepto para ver sus detalles y abrir sus relaciones.') + '</p>';
    }
    // La exploración se guarda en el enlace de la página (#x=ids&c=seleccionado): se puede recargar o compartir
    function guardarEnlaceExploracion() {
        if (!explorando) return;
        const h = '#x=' + [...explorados].map(encodeURIComponent).join(',') + (raiz ? '&r=' + encodeURIComponent(raiz) : '') +
            (seleccionado ? '&c=' + encodeURIComponent(seleccionado) : '');
        history.replaceState({ explorar: true }, '', h);
    }

    // ------------------------------------------------------------------ el itinerario como grafo
    // «Ver como grafo» (panel de itinerario): solo los conceptos del itinerario, en capas según sus
    // dependencias (la misma disposición que la exploración), con su número de orden de estudio y su
    // clase en el curso: completos (llenos, borde marcado), en resumen (claros, borde discontinuo) y
    // objetivos (con halo). Se redibuja solo si cambia el itinerario o la marca de un concepto.
    function quitarGrafoItinerario() {
        if (!viendoItinerario) return;
        viendoItinerario = false;
        cy.elements().removeClass('itinerario it-completo it-resumen it-objetivo');
    }
    function dibujarGrafoItinerario(sinAnimar) {
        if (!objetivos.length) { volverAlMapa(); return; }
        if (explorando) { explorando = false; explorados = new Set(); raiz = null; }
        const { orden, clase } = Itinerario.calcular(datos, objetivos, opcionesItinerario());
        const dentro = new Set(orden);
        const pos = posicionesEnCapas(dentro);
        cy.batch(() => {
            cy.elements().removeClass('antes despues apagado explorar con-mas raiz encontrado');
            cy.nodes('[!esUnidad]').forEach(n => {
                const id = n.id(), esta = dentro.has(id);
                if (esta && n.parent().length) n.move({ parent: null });
                n.toggleClass('fuera', !esta);
                n.toggleClass('enfoque', esta);
                n.toggleClass('itinerario', esta);
                n.toggleClass('it-completo', esta && clase[id] === 'completo');
                n.toggleClass('it-resumen', esta && clase[id] === 'resumen');
                n.toggleClass('it-objetivo', esta && objetivos.includes(id));
                n.toggleClass('foco', esta && id === seleccionado);
                if (esta) { n.removeClass('oculto'); n.data('etIt', (orden.indexOf(id) + 1) + '. ' + enUnicode(porId[id].nombre)); }
            });
            cy.nodes('[?esUnidad]').addClass('fuera');
            cy.edges().forEach(e => e.toggleClass('fuera', !(dentro.has(e.source().id()) && dentro.has(e.target().id()))
                || (e.data('fuerza') === 'recomendable' && !verRecomendables())));
        });
        enfocado = true;
        viendoItinerario = true;
        if (disposicionExploracion) disposicionExploracion.stop();
        cy.nodes().stop(true, false);
        disposicionExploracion = cy.nodes('.itinerario').layout({ name: 'preset', positions: n => pos[n.id()], animate: !sinAnimar,
            animationDuration: 450, animationEasing: 'ease-in-out-cubic', fit: true, padding: 60 });
        disposicionExploracion.run();
        const nc = orden.filter(id => clase[id] === 'completo').length;
        $('estado').textContent = t('Itinerario: {n} conceptos en orden de estudio · {c} completos (borde marcado) · {r} en resumen (claros, discontinuos)',
            { n: orden.length, c: nc, r: orden.length - nc });
        actualizarBarra();
    }

    // ------------------------------------------------------------------ volver al mapa completo
    // Una barra sobre el lienzo mientras se enfoca o se explora: «← Mapa completo» (o Esc) y, en el
    // enfoque, «Anterior» (o «atrás» del navegador: cada enfoque es una entrada del historial).
    function actualizarBarra() {
        const barra = $('barra-vuelta');
        if (!barra) return;
        barra.hidden = !(enfocado || explorando);
        $('anterior').hidden = !(enfocado && !explorando && !viendoItinerario && pasosAtras > 0);
        const actual = seleccionado && porId[seleccionado] ? enUnicode(porId[seleccionado].nombre) : '';
        $('barra-texto').textContent = viendoItinerario ? t('Itinerario como grafo, en orden de estudio')
            : explorando ? t('Explorando desde «{nombre}»', { nombre: raiz ? enUnicode(porId[raiz].nombre) : '' })
            : enfocado && actual ? t('Enfoque: «{nombre}»', { nombre: actual }) : '';
    }
    function volverAlMapa() {
        explorados = new Set();
        raiz = null;
        limpiar();
        pasosAtras = 0;
        actualizarBarra();
    }
    function leerEnlace() {
        const h = location.hash.slice(1);
        const p = new URLSearchParams(h);
        const valido = id => id && porId[id];
        if (p.get('x')) {
            const ids = p.get('x').split(',').map(decodeURIComponent).filter(valido);
            if (ids.length) {
                document.querySelector('input[name="modo"][value="explorar"]').checked = true;
                $('filtro-explorar').hidden = false;
                explorados = new Set(ids);
                raiz = valido(p.get('r')) ? p.get('r') : ids[0];
                seleccionado = valido(p.get('c')) ? p.get('c') : null;
                dibujarExploracion(true);
                if (seleccionado) mostrarDetalle(seleccionado);
                return;
            }
        }
        if (p.get('it')) {                                  // un itinerario compartido (botón «Copiar enlace»)
            cargarItinerario({ enlace: p.get('it') });
            return;
        }
        if (valido(p.get('c'))) { seleccionar(p.get('c'), true, true); return; }
        if (enfocado || explorando || seleccionado) { explorados = new Set(); raiz = null; limpiar(); }
    }

    function seleccionar(id, centrar, desdeHistorial) {
        mostrarPestana('detalle');
        if (viendoItinerario) {                            // (viendo el itinerario como grafo: solo se selecciona)
            seleccionado = id;
            $('ir-detalle').hidden = false;
            cy.nodes().removeClass('foco');
            cy.getElementById(id).addClass('foco');
            mostrarDetalle(id);
            return;
        }
        if (modo() === 'explorar') {
            if (!explorando) empezarExploracion(id);
            else if (!explorados.has(id)) {                // (buscado o pulsado en una lista: se añade y se recoloca)
                seleccionado = id;
                explorados.add(id);
                dibujarExploracion();
            }                                              // (ya estaba: solo se selecciona, sin mover nada)
            seleccionado = id;
            $('ir-detalle').hidden = false;
            cy.nodes().removeClass('foco');
            cy.getElementById(id).addClass('foco');
            mostrarDetalle(id);
            guardarEnlaceExploracion();
            return;
        }
        if (explorando) { explorando = false; explorados = new Set(); salirEnfoque(); aplicarVista(); }
        const anterior = seleccionado;
        seleccionado = id;
        $('ir-detalle').hidden = false;          // (solo se ve en el móvil)
        resaltar(id);
        mostrarDetalle(id);
        const hash = '#c=' + encodeURIComponent(id);
        if (!desdeHistorial && location.hash !== hash) {
            // Cada enfoque nuevo es una entrada del historial: «atrás» (o «Anterior») vuelve al anterior
            if (enfocarActivo() && anterior && enfocado) { history.pushState(null, '', hash); pasosAtras++; }
            else history.replaceState(null, '', hash);
        }
        if (enfocarActivo()) { enfocar(id); return; }
        actualizarBarra();
        if (centrar) {
            const n = cy.getElementById(id);
            if (n.hasClass('oculto')) {     // si su unidad estaba filtrada, se vuelve a mostrar
                const casilla = document.querySelector('#unidades input[data-unidad="' + porId[id].unidad + '"]');
                if (casilla) { casilla.checked = true; filtrarUnidades(true); }
            }
            cy.animate({ center: { eles: n }, zoom: Math.max(cy.zoom(), 1) }, { duration: 400 });
        }
    }

    // Quita la selección; si se estaba enfocando o explorando, vuelve al mapa completo
    function limpiar() {
        seleccionado = null;
        $('ir-detalle').hidden = true;
        if (enfocado) { explorando = false; viendoItinerario = false; aplicarVista(); }
        cy.elements().removeClass('foco antes despues apagado encontrado');
        $('detalle').innerHTML = '<p class="vacio">' + t('Pulsa un concepto del mapa (o búscalo) para ver sus detalles.') + '</p>';
        history.replaceState(null, '', location.pathname + location.search);
        marcarRuta();
        actualizarBarra();
    }
    // Al explorar, un clic en el vacío solo quita la selección (no deshace la exploración)
    function deseleccionarExplorando() {
        seleccionado = null;
        cy.nodes().removeClass('foco');
        $('ir-detalle').hidden = true;
        $('detalle').innerHTML = '<p class="vacio">' + t('Pulsa un concepto para ver sus detalles y abrir sus relaciones.') + '</p>';
        guardarEnlaceExploracion();
    }

    function mostrarDetalle(id) {
        const c = porId[id];
        const tipo = datos.tipos[c.tipo] ? datos.tipos[c.tipo].nombre : c.tipo;
        let h = '';
        if (explorando && explorados.has(id)) {
            // Barra de exploración: abrir sus requisitos o lo que lo necesita (con los filtros elegidos)
            const { req, dep } = porAbrir(id);
            const cadena = [...antecesores([id])].filter(x => !explorados.has(x)).length;
            const hojas = plegables(id).length;
            const b = (acc, texto, n, titulo) => '<button class="boton-ligero" data-acc="' + acc + '"' + (n === 0 ? ' disabled' : '') +
                ' title="' + titulo + '">' + texto + (n !== null ? ' <span class="cuenta">' + n + '</span>' : '') + '</button>';
            h += '<div class="explorar-barra">' +
                b('req', t('▲ Requisitos'), req.length, t('Abrir sus requisitos directos (de los tipos y unidades elegidos)')) +
                b('dep', t('▼ Lo necesitan'), dep.length, t('Abrir los conceptos que lo tienen como requisito (de los tipos y unidades elegidos)')) +
                b('cadena', t('▲▲ Toda la cadena'), cadena, t('Abrir TODOS sus requisitos, directos e indirectos (sin filtros): lo que hay que saber antes')) +
                b('plegar', t('Plegar'), hojas, t('Quitar los conceptos abiertos que solo cuelgan de este')) +
                b('quitar', t('Quitar'), explorados.size > 1 ? null : 0, t('Quitar este concepto de la exploración')) +
                (id !== raiz ? b('empezar', t('Empezar aquí'), null, t('Empezar una exploración nueva solo con este concepto')) : '') +
                '</div>';
        }
        h += '<h2>' + formatear(c.nombre) + '</h2>';
        h += '<div class="etiquetas"><span class="tipo">' + escapar(tipo) + '</span>' + tex(nombreUnidad(c.unidad)) + '</div>';
        if (c.alias && c.alias.length) h += '<div class="etiquetas">' + t('También: {alias}', { alias: c.alias.map(formatear).join(', ') }) + '</div>';
        h += '<div class="descripcion">' + formatear(c.descripcion) + '</div>';
        if (avance) h += '<div class="avance-ficha" id="avance-ficha"></div>';

        if (c.definido_en) {
            h += '<h3>' + t('Dónde se explica') + '</h3><ul><li><a href="' + enlaceSeccion(c.definido_en) + '" target="_blank">' +
                tex(nombreUnidad(c.definido_en.unidad)) + (c.definido_en.seccion ? ' › ' + tex(c.definido_en.seccion) : '') + '</a></li></ul>';
            // Las referencias que cita esa sección (opcional: fuentes.js, window.MAPA_FUENTES; en el libro lo escribe
            // herramientas/bibliografia/fuentes_mapa.py)
            const F = window.MAPA_FUENTES;
            const ids = F && F.conceptos && F.conceptos[c.id] || [];
            if (ids.length) {
                h += '<h3>' + t('Fuentes') + '</h3><ul class="fuentes">' + ids.filter(i => F.referencias[i]).map(i => {
                    const r = F.referencias[i];
                    return '<li>' + (r.url ? '<a href="' + escapar(r.url) + '" target="_blank">' + escapar(r.corto) + '</a>' : escapar(r.corto)) +
                        ' <span class="rol">' + tex(r.titulo) + '</span></li>';
                }).join('') + '</ul>';
            }
        }
        // El mismo concepto (o uno relacionado) en OTROS CÓDICES (opcional: otros_codices.js, window.MAPA_OTROS_CODICES;
        // lo escribe herramientas/mapa/otros_codices.jl con los enlaces que publica el portal de códices)
        h += otrosCodices(c);
        // Preguntas de autoevaluación del concepto (opcional: solo si la página carga md/autoevaluacion.js, que las
        // busca entre las revisadas de su capítulo); el hueco se rellena después, al llegar
        if (c.definido_en && window.LibroAutoevaluacion) h += '<div class="md autoeval-ficha" id="autoeval-ficha"></div>';
        // Las listas, en cajas plegables con su número (seccionPlegable): debajo de los botones, para que lo esencial
        // (descripción, dónde se explica y las acciones) se vea sin desplazarse
        const reqs = requisitosDe(id);
        let listas = seccionPlegable('necesita', t('Necesita'), reqs.length, reqs.length ? '<ul>' + reqs.map(r => '<li>' + enlaceConcepto(r.id) +
            (r.fuerza === 'recomendable' ? ' <span class="rol">' + t('(recomendable)') + '</span>' : '') +
            (esAdelante(r.id, id) ? ' <span class="adelante">' + t('unidad posterior') + '</span>' : '') +
            (r.por_que ? '<span class="porque">' + formatear(r.por_que) + '</span>' : '') + '</li>').join('') + '</ul>'
            : '<p class="rol">' + t('Ningún requisito dentro del mapa.') + '</p>');
        const deps = dependientes[id];
        listas += seccionPlegable('necesitan', t('Lo necesitan'), deps.length, deps.length ? '<ul>' + deps.map(d => '<li>' + enlaceConcepto(d) + ' <span class="rol">' + tex(nombreUnidad(porId[d].unidad)) + '</span></li>').join('') + '</ul>'
            : '<p class="rol">' + t('Ningún concepto del mapa depende de él.') + '</p>');
        if (c.aparece_en && c.aparece_en.length) {
            listas += seccionPlegable('aparece', t('Dónde aparece también'), c.aparece_en.length, '<ul>' + c.aparece_en.map(a => '<li><a href="' + enlaceSeccion(a) + '" target="_blank">' +
                tex(nombreUnidad(a.unidad)) + (a.seccion ? ' › ' + tex(a.seccion) : '') + '</a>' +
                (a.rol ? ' <span class="rol">(' + escapar(ROLES[a.rol] || a.rol) + ')</span>' : '') + '</li>').join('') + '</ul>');
        }
        if (c.codigo && c.codigo.length) {
            listas += seccionPlegable('codigo', t('Código'), c.codigo.length, '<ul>' + c.codigo.map(k => '<li><code>' + escapar(k) + '</code></li>').join('') + '</ul>');
        }
        const enRuta = objetivos.includes(id);
        h += listas;
        // Las acciones, en una barra fija abajo (separadas de la información)
        h += '<div class="barra-acciones"><button class="boton-accion principal" id="boton-itinerario">' +
            (enRuta ? t('− Quitar del itinerario') : t('＋ Añadir al itinerario')) + '</button>' +
            '<button class="boton-accion" id="boton-enlace" title="' + t('Copiar un enlace a este concepto') + '">' + libroIcono('enlace') + t('Copiar enlace') + '</button>' +
            (explorando ? '' : '<button class="boton-accion" id="boton-explorar" title="' + t('Pasar al modo «Explorar paso a paso» empezando por este concepto') + '">' + t('Explorar desde aquí') + '</button>') +
            '</div>';
        $('detalle').innerHTML = h;
        pintarAvanceFicha(id);
        recordarPlegables($('detalle'));
        if ($('autoeval-ficha')) {
            const u = unidadPorId[c.definido_en.unidad];
            const hueco = $('autoeval-ficha');
            window.LibroAutoevaluacion.ponerConcepto(hueco, u && u.pagina, c.id, 3).then(n => {
                if (!n) hueco.remove();
                else if (n > 3) hueco.insertAdjacentHTML('beforeend', '<p class="rol">' +
                    t('Hay {n} preguntas de este concepto: el resto, en <a href="{url}" target="_blank">su capítulo</a>.', { n, url: enlaceSeccion(c.definido_en) }) + '</p>');
            }).catch(() => hueco.remove());
        }
        $('detalle').querySelectorAll('[data-acc]').forEach(boton => boton.onclick = () => {
            const acc = boton.dataset.acc;
            if (acc === 'plegar') plegar(id);
            else if (acc === 'quitar') quitarDeExploracion(id);
            else if (acc === 'empezar') { empezarExploracion(id); mostrarDetalle(id); }
            else abrir(id, acc);
        });
        if ($('boton-explorar')) $('boton-explorar').onclick = () => {
            document.querySelector('input[name="modo"][value="explorar"]').checked = true;
            $('filtro-explorar').hidden = false;
            empezarExploracion(id);
            mostrarDetalle(id);
        };
        $('boton-itinerario').onclick = () => { alternarObjetivo(id); mostrarDetalle(id); };
        $('boton-enlace').onclick = () => {
            const url = location.href.split('#')[0] + '#c=' + encodeURIComponent(id);
            navigator.clipboard && navigator.clipboard.writeText(url);
            $('boton-enlace').textContent = t('Copiado');
        };
    }

    // ------------------------------------------------------------------ tu avance
    // Con md/avance.js (lo carga Mapa/index.html con el almacén del lector): cada concepto, dominado (una pregunta suya
    // acertada, su tarjeta del repaso recordada o un ejercicio resuelto en su sección), leído (la sección que lo explica) o sin leer. «Mi avance» lo colorea
    // (solo, si ya hay algo leído) y la ficha de un concepto dice lo que le FALTA: sus requisitos necesarios, directos
    // e indirectos, que aún no se dominan.
    let avance = null;
    function prepararAvance() {
        const AV = window.libroAvance;
        if (!AV) return;
        const grupo = document.createElement('details');
        grupo.className = 'grupo';
        grupo.open = true;
        grupo.innerHTML = '<summary class="grupo-tit">' + t('Mi avance') + '</summary>' +
            '<label class="opcion"><input type="checkbox" id="ver-avance"> <span>' + t('Colorear lo que ya sé') + '</span></label>' +
            '<div class="avance-leyenda"><span><span class="muestra-av av-2"></span>' + t('lo dominas') + '</span>' +
            '<span><span class="muestra-av av-1"></span>' + t('leído') + '</span>' +
            '<span><span class="muestra-av av-0"></span>' + t('sin leer') + '</span></div>' +
            '<div id="avance-cuentas" class="avance-cuentas"></div>';
        const lateral = document.querySelector('.lateral');
        lateral.insertBefore(grupo, lateral.querySelector('details[data-recordar="unidades"]'));
        $('ver-avance').onchange = () => { pintarAvance(); if (seleccionado) mostrarDetalle(seleccionado); };
        AV.alCambiar(() => calcularAvance(false));
        calcularAvance(true);
    }
    function calcularAvance(inicio) {
        window.libroAvance.dominio(datos).then(r => {
            const n = [0, 0, 0];
            datos.conceptos.forEach(c => n[r[c.id] || 0]++);
            $('avance-cuentas').textContent = t('{d} dominados · {l} leídos · {s} sin leer', { d: n[2], l: n[1], s: n[0] });
            if (inicio && (n[1] || n[2])) $('ver-avance').checked = true;      // (con algo leído, se colorea solo)
            avance = r;
            pintarAvance();
            if (seleccionado) mostrarDetalle(seleccionado);
        }).catch(e => console.warn('avance:', e));
    }
    function pintarAvance() {
        const ver = avance && $('ver-avance').checked;
        cy.nodes().forEach(nodo => {
            if (nodo.data('esUnidad')) return;
            nodo.removeClass('av-0 av-1 av-2');
            if (ver) nodo.addClass('av-' + (avance[nodo.id()] || 0));
        });
    }
    function pintarAvanceFicha(id) {
        const caja = $('avance-ficha');
        if (!caja) return;
        const estado = v => v === 2 ? t('✓ lo dominas') : v === 1 ? t('leído') : t('sin leer');
        const v = avance[id] || 0;
        // sus requisitos NECESARIOS, directos e indirectos (sin los recomendables)
        const todos = new Set(), pila = [id];
        while (pila.length) {
            (porId[pila.pop()].requisitos || []).forEach(r => {
                if (porId[r.id] && r.fuerza !== 'recomendable' && !todos.has(r.id)) { todos.add(r.id); pila.push(r.id); }
            });
        }
        todos.delete(id);
        const posicion = {};
        datos.conceptos.forEach((c, i) => { posicion[c.id] = i; });
        const falta = [...todos].filter(x => (avance[x] || 0) < 2)
            .sort((a, b) => ordenUnidad(porId[a].unidad) - ordenUnidad(porId[b].unidad) || posicion[a] - posicion[b]);
        let h = '<p class="avance-estado"><span class="muestra-av av-' + v + '"></span><strong>' + t('Tu avance:') + '</strong> ' + estado(v) + '</p>';
        if (todos.size) {
            h += falta.length
                ? seccionPlegable('te-falta', t('Te falta'), falta.length, '<p class="rol">' +
                    t('Lo que necesita (directa o indirectamente) y aún no dominas, en el orden del libro:') + '</p><ul>' +
                    falta.map(x => '<li>' + enlaceConcepto(x) + ' <span class="rol">(' + estado(avance[x] || 0) + ')</span></li>').join('') + '</ul>', 8)
                : '<p class="rol">' + t('Ya dominas todo lo que necesita.') + '</p>';
        }
        caja.innerHTML = h;
    }

    // ------------------------------------------------------------------ ficha al pasar el ratón
    // Lo básico de un concepto sin tener que seleccionarlo: nombre (que con poco zoom no se lee), tipo,
    // capítulo y sección donde se explica, la primera frase de su descripción, el código y cuántas
    // dependencias tiene. Solo con ratón (en pantallas táctiles no hay "pasar por encima").
    let fichaTemporizador = null;
    function primeraFrase(texto, max) {
        // (las fórmulas, enteras: ni el punto de una fórmula acaba la frase, ni el corte la parte; cuentan como 1)
        const formulas = [];
        const tx = String(texto || '').replace(RE_TEX, m => '\u0001' + (formulas.push(m) - 1) + '\u0002');
        const m = /^.*?[.!?](\s|$)/.exec(tx);
        let f = m ? m[0].trim() : tx;
        const largo = s => s.replace(/\u0001\d+\u0002/g, 'x').length;
        if (largo(f) > max) {
            const trozos = f.split(/(\s+)/);
            f = '';
            for (const p of trozos) { if (largo(f + p) > max) break; f += p; }
            f = f.replace(/\s+$/, '') + '…';
        }
        return f.replace(/\u0001(\d+)\u0002/g, (x, k) => formulas[+k]);
    }
    function contenidoFicha(id) {
        const c = porId[id];
        const tipo = datos.tipos[c.tipo] || { nombre: c.tipo, forma: 'ellipse' };
        const u = unidadPorId[c.unidad];
        const capitulo = u ? (u.numero ? t('Cap. {n}', { n: u.numero }) + ' · ' : '') + u.titulo : c.unidad;
        let h = '<div class="ficha-nombre">' + formatear(c.nombre) + '</div>';
        h += '<div class="ficha-tipo">' + iconoForma(tipo.forma) + ' ' + escapar(tipo.nombre) + '</div>';
        const lugar = c.definido_en || { unidad: c.unidad };
        const ul = unidadPorId[lugar.unidad];
        const capLugar = ul ? (ul.numero ? t('Cap. {n}', { n: ul.numero }) + ' · ' : '') + ul.titulo : capitulo;
        h += '<div class="ficha-lugar"><span class="ficha-rotulo">' + t('Se explica en') + '</span> ' + tex(capLugar) +
             (lugar.seccion ? ' › ' + tex(lugar.seccion) : '') + '</div>';
        if (c.descripcion) h += '<div class="ficha-desc">' + formatear(primeraFrase(c.descripcion, 220)) + '</div>';
        if (c.codigo && c.codigo.length) {
            const max = 4;
            h += '<div class="ficha-codigo"><span class="ficha-rotulo">' + t('Código') + '</span> ' +
                 c.codigo.slice(0, max).map(k => '<code>' + escapar(k) + '</code>').join(' ') +
                 (c.codigo.length > max ? ' …' : '') + '</div>';
        }
        const otros = window.MAPA_OTROS_CODICES && window.MAPA_OTROS_CODICES.conceptos && window.MAPA_OTROS_CODICES.conceptos[id] || [];
        if (otros.length) h += '<div class="ficha-deps">' + t('También en: {codices}', { codices: escapar([...new Set(otros.map(x => x.libro))].join(', ')) }) + '</div>';
        h += '<div class="ficha-deps">' + t('Necesita {n} · lo necesitan {m}', { n: requisitosDe(id).length, m: dependientes[id].length }) +
             '<span class="ficha-pista">' + (explorando ? t('clic: detalles y botones para abrir · doble clic: abrir sus requisitos y lo que lo necesita')
                                                     : t('clic: detalles · doble clic: abrir la sección')) + '</span></div>';
        return h;
    }
    function mostrarFicha(nodo) {
        const ficha = $('ficha');
        ficha.innerHTML = contenidoFicha(nodo.id());
        ficha.classList.add('visible');
        // Junto al nodo, sin salirse del lienzo: a la derecha si cabe; si no, a la izquierda
        const caja = $('lienzo').getBoundingClientRect();
        const bb = nodo.renderedBoundingBox();
        const w = ficha.offsetWidth, hgt = ficha.offsetHeight, m = 10;
        let x = bb.x2 + m;
        if (x + w > caja.width - 4) x = bb.x1 - m - w;
        x = Math.max(4, Math.min(x, caja.width - w - 4));
        let y = (bb.y1 + bb.y2) / 2 - hgt / 2;
        y = Math.max(4, Math.min(y, caja.height - hgt - 4));
        ficha.style.left = x + 'px';
        ficha.style.top = y + 'px';
    }
    function ocultarFicha() {
        clearTimeout(fichaTemporizador);
        const ficha = $('ficha');
        if (ficha) ficha.classList.remove('visible');
    }
    function prepararFicha() {
        const ficha = document.createElement('div');
        ficha.id = 'ficha';
        ficha.className = 'ficha';
        ficha.setAttribute('role', 'tooltip');
        $('lienzo').parentNode.appendChild(ficha);
        cy.on('mouseover', 'node[!esUnidad]', e => {
            clearTimeout(fichaTemporizador);
            const nodo = e.target;
            fichaTemporizador = setTimeout(() => mostrarFicha(nodo), 180);
            $('lienzo').style.cursor = 'pointer';
        });
        cy.on('mouseout', 'node[!esUnidad]', () => { ocultarFicha(); $('lienzo').style.cursor = ''; });
        cy.on('viewport tapstart grab', ocultarFicha);
    }

    // ------------------------------------------------------------------ itinerario
    function alternarObjetivo(id) {
        const i = objetivos.indexOf(id);
        if (i >= 0) objetivos.splice(i, 1); else objetivos.push(id);
        dibujarItinerario();
    }

    // ------------------------------------------------------------------ paneles: pestañas y cajas plegables
    // A la derecha, tres PESTAÑAS (Concepto, Itinerario, Propuestos) en lugar de bloques apilados; a la izquierda,
    // los grupos de opciones en cajas plegables. Las cajas plegables (también las listas largas de los detalles y del
    // itinerario) recuerdan si se dejaron abiertas o cerradas (solo en este navegador).
    let plegadoGuardado = {};
    try { plegadoGuardado = JSON.parse(localStorage.getItem('mapa-plegables') || '{}'); } catch (e) {}
    function guardarPlegado(clave, abierta) {
        plegadoGuardado[clave] = abierta;
        try { localStorage.setItem('mapa-plegables', JSON.stringify(plegadoGuardado)); } catch (e) {}
    }
    // Una sección plegable con su número; abierta si así se dejó la última vez o, si no, si es corta
    function otrosCodices(c) {
        const O = window.MAPA_OTROS_CODICES;
        const lista = O && O.conceptos && O.conceptos[c.id] || [];
        if (!lista.length) return '';
        const li = x => '<li>' + (x.url ? '<a href="' + escapar(x.url) + '" target="_blank" rel="noopener">' + formatear(x.nombre) + '</a>'
                                         : formatear(x.nombre)) +
            '<span class="porque">' + escapar(x.libro) + (x.capitulo ? ' › ' + escapar(x.capitulo) : '') + '</span></li>';
        const mismo = lista.filter(x => x.tipo === 'mismo'), rel = lista.filter(x => x.tipo !== 'mismo');
        let h = '<h3>' + t('En otros códices') + '</h3>';
        if (mismo.length) h += '<p class="rol">' + tn(mismo.length, 'También lo explica:', 'También lo explican:') + '</p><ul class="otros-codices">' + mismo.map(li).join('') + '</ul>';
        if (rel.length) h += '<p class="rol">' + t('Relacionado:') + '</p><ul class="otros-codices">' + rel.map(li).join('') + '</ul>';
        if (O.portal) h += '<p class="rol"><a href="' + escapar(O.portal.replace(/\/?$/, '/') + 'index-rerum.html?q=' + encodeURIComponent(enUnicode(c.nombre))) +
            '" target="_blank" rel="noopener">' + t('Buscarlo en todos los códices ↗') + '</a></p>';
        return h;
    }
    function seccionPlegable(clave, titulo, n, contenido, abiertaSiHasta) {
        const abierta = plegadoGuardado[clave] !== undefined ? plegadoGuardado[clave] : n <= (abiertaSiHasta || 6);
        return '<details class="seccion-plegable" data-recordar="' + clave + '"' + (abierta ? ' open' : '') + '><summary>' +
               titulo + ' <span class="cuenta-seccion">' + n + '</span></summary>' + contenido + '</details>';
    }
    function recordarPlegables(raiz) {
        raiz.querySelectorAll('details[data-recordar]').forEach(d => {
            d.addEventListener('toggle', () => guardarPlegado(d.dataset.recordar, d.open));
        });
    }
    function mostrarPestana(nombre) {
        document.querySelectorAll('.pestanas [data-pestana]').forEach(b => {
            const esta = b.dataset.pestana === nombre;
            b.classList.toggle('activa', esta);
            b.setAttribute('aria-selected', esta ? 'true' : 'false');
        });
        document.querySelectorAll('.panel .hoja').forEach(h => { h.hidden = h.dataset.hoja !== nombre; });
    }
    function prepararPaneles() {
        // Grupos del lateral: su estado guardado manda sobre el «open» del HTML
        document.querySelectorAll('.lateral details[data-recordar]').forEach(d => {
            const clave = 'grupo-' + d.dataset.recordar;
            if (plegadoGuardado[clave] !== undefined) d.open = plegadoGuardado[clave];
            d.addEventListener('toggle', () => guardarPlegado(clave, d.open));
        });
        document.querySelectorAll('.pestanas [data-pestana]').forEach(b => b.onclick = () => mostrarPestana(b.dataset.pestana));

    }

    // ------------------------------------------------------------------ itinerarios propuestos
    // El catálogo (Mapa/itinerarios.json → itinerarios.js): itinerarios con título y descripción, preparados para
    // ofrecerlos (con su curso y, si se ha generado, su pegamento). Pulsar uno lo carga como itinerario actual.
    const clavePedido = (objs, op) => {
        const ord = xs => [...(xs || [])].sort();
        return Itinerario.enlace(ord(objs), { recomendables: op.recomendables, completos: ord(op.completos), resumidos: ord(op.resumidos) });
    };
    // MIS ITINERARIOS: los que guarda el lector («Guardar» en la pestaña Itinerario). Viven SOLO en su navegador
    // (localStorage: la web es estática); se cargan, se renombran y se borran desde la pestaña Catálogo.
    function misItinerarios() {
        try { return JSON.parse(localStorage.getItem('mapa-mis-itinerarios') || '[]'); } catch (e) { return []; }
    }
    function guardarMisItinerarios(lista) {
        try { localStorage.setItem('mapa-mis-itinerarios', JSON.stringify(lista)); return true; } catch (e) { return false; }
    }
    function guardarItinerarioActual() {
        if (!objetivos.length) return;
        const enlace = clavePedido(objetivos, opcionesItinerario());
        const mios = misItinerarios();
        const ya = mios.find(m => m.enlace === enlace);
        if (ya) { alert(t('Este itinerario ya está en «Mis itinerarios», como «{titulo}».', { titulo: ya.titulo })); return; }
        const propuesto = objetivos.length === 1 ? t('Hacia {nombre}', { nombre: enUnicode(porId[objetivos[0]].nombre) })
            : t('Hacia {nombres} y {ultimo}', { nombres: objetivos.slice(0, -1).map(o => enUnicode(porId[o].nombre)).join(', '),
                                                 ultimo: enUnicode(porId[objetivos[objetivos.length - 1]].nombre) });
        const titulo = prompt(t('Nombre para este itinerario (se guarda solo en este navegador):'), propuesto);
        if (titulo === null) return;
        mios.unshift({ titulo: titulo.trim() || propuesto, enlace, fecha: new Date().toISOString().slice(0, 10) });
        if (!guardarMisItinerarios(mios)) { alert(t('No se ha podido guardar: este navegador no permite guardar datos de la página.')); return; }
        dibujarPropuestos();
        if ($('guardar-itinerario')) libroIcono.poner($('guardar-itinerario'), 'guardar', t('Guardado'));
    }

    function dibujarPropuestos() {
        const caja = $('propuestos');
        if (!caja) return;
        const lista = window.MAPA_ITINERARIOS || [];
        const mios = misItinerarios();
        const actual = objetivos.length ? clavePedido(objetivos, opcionesItinerario()) : null;
        const esActual = enlace => { const p = Itinerario.leerEnlace(enlace); return actual && clavePedido(p.objetivos, p) === actual; };
        $('cuenta-propuestos').textContent = (lista.length + mios.length) || '';
        let h = '';
        // Mis itinerarios (si hay)
        if (mios.length) {
            h += '<h3 class="apartado-catalogo">' + t('Mis itinerarios') + ' <span class="cuenta-seccion">' + mios.length + '</span></h3>' +
                 '<p class="rol">' + t('Guardados en este navegador (no se comparten ni se suben a ningún sitio: para compartir uno, cárgalo y usa «Copiar enlace»).') + '</p><ul>' +
                 mios.map((m, k) => {
                     const activo = esActual(m.enlace);
                     return '<li class="' + (activo ? 'activo' : '') + '"><a class="propuesto" data-mio="' + k + '" title="' + t('Cargarlo como itinerario actual') + '">' +
                         escapar(m.titulo) + '</a>' + (activo ? ' <span class="rol">' + t('(cargado)') + '</span>' : '') +
                         '<span class="porque">' + tex(Itinerario.leerEnlace(m.enlace).objetivos.filter(id => porId[id]).map(id => porId[id].nombre).join(' · ')) +
                         (m.fecha ? ' · ' + t('guardado el {fecha}', { fecha: escapar(m.fecha) }) : '') + '</span>' +
                         '<span class="acciones-propuesto"><a href="curso.html#' + escapar(m.enlace) + '" target="_blank">' + t('curso') + '</a> · ' +
                         '<a href="#" data-renombrar="' + k + '">' + t('renombrar') + '</a> · <a href="#" data-borrar="' + k + '">' + t('borrar') + '</a></span></li>';
                 }).join('') + '</ul>';
        }
        // El catálogo del libro: los itinerarios temáticos y, aparte, los de los proyectos integradores (grupo «proyectos»)
        const elemento = (it, k) => {
            const activo = esActual(it.enlace);
            return '<li class="' + (activo ? 'activo' : '') + '"><a class="propuesto" data-k="' + k + '" title="' + t('Cargarlo como itinerario actual') + '">' +
                escapar(it.titulo) + '</a>' + (activo ? ' <span class="rol">' + t('(cargado)') + '</span>' : '') +
                (it.descripcion ? '<span class="porque">' + escapar(it.descripcion) + '</span>' : '') +
                '<span class="acciones-propuesto"><a href="curso.html#' + escapar(it.enlace) + '" target="_blank">' + t('curso') + '</a></span></li>';
        };
        const tematicos = [], deProyectos = [];
        lista.forEach((it, k) => (it.grupo === 'proyectos' ? deProyectos : tematicos).push(elemento(it, k)));
        if (lista.length) {
            h += (mios.length || deProyectos.length ? '<h3 class="apartado-catalogo">' + t('Del libro') + ' <span class="cuenta-seccion">' + tematicos.length + '</span></h3>' : '') +
                '<p class="rol">' + t('Itinerarios preparados sobre el mapa. Pulsa uno para cargarlo como itinerario actual (y verlo como grafo, cambiarlo, guardarlo o compartirlo), o «curso» para abrir directamente su curso.') + '</p>' +
                (MODO_AUTOR ? '<p class="nota-autor">' + t('Modo autor: el catálogo es <code>Mapa/itinerarios.json</code>. Para añadir uno: «＋ Añadir al catálogo» en la pestaña Itinerario, pégalo en el fichero y ejecuta <code>actualizar_mapa.py</code>. (Se desactiva abriendo el mapa con <code>?autor=0</code>.)') + '</p>' : '') +
                '<ul>' + tematicos.join('') + '</ul>';
            if (deProyectos.length)
                h += '<h3 class="apartado-catalogo">' + t('Para los proyectos') + ' <span class="cuenta-seccion">' + deProyectos.length + '</span></h3>' +
                     '<p class="rol">' + t('Lo que hay que haber estudiado antes de empezar cada uno de los <a href="../Julia/Proyectos/index.html#proyectos_integradores" target="_blank">proyectos integradores</a>.') + '</p>' +
                     '<ul>' + deProyectos.join('') + '</ul>';
        }
        if (!h) h = '<p class="vacio">' + t('No hay itinerarios en el catálogo.') + '</p>';
        caja.innerHTML = h;
        caja.querySelectorAll('.propuesto[data-k]').forEach(a => a.onclick = () => cargarItinerario(lista[Number(a.dataset.k)]));
        caja.querySelectorAll('.propuesto[data-mio]').forEach(a => a.onclick = () => cargarItinerario(mios[Number(a.dataset.mio)]));
        caja.querySelectorAll('[data-borrar]').forEach(a => a.onclick = e => {
            e.preventDefault();
            const m = mios[Number(a.dataset.borrar)];
            if (!confirm(t('¿Borrar «{titulo}» de tus itinerarios?', { titulo: m.titulo }))) return;
            guardarMisItinerarios(mios.filter((x, k) => k !== Number(a.dataset.borrar)));
            dibujarPropuestos();
        });
        caja.querySelectorAll('[data-renombrar]').forEach(a => a.onclick = e => {
            e.preventDefault();
            const m = mios[Number(a.dataset.renombrar)];
            const nuevo = prompt(t('Nuevo nombre:'), m.titulo);
            if (nuevo === null || !nuevo.trim()) return;
            m.titulo = nuevo.trim();
            guardarMisItinerarios(mios);
            dibujarPropuestos();
        });
    }
    function cargarItinerario(it) {
        const pedido = Itinerario.leerEnlace(it.enlace);
        objetivos = pedido.objetivos.filter(id => porId[id]);
        cambiosFrontera.completos = new Set(pedido.completos);
        cambiosFrontera.resumidos = new Set(pedido.resumidos);
        conRecomendables = pedido.recomendables;
        dibujarItinerario();
        if (seleccionado) mostrarDetalle(seleccionado);
        mostrarPestana('itinerario');
    }

    // El itinerario: objetivos → todo lo que hay que estudiar antes, en orden (Mapa/itinerario.js, el mismo
    // cálculo que monta el curso). Cada concepto lleva su CLASE en el curso: «completo» (su sección entera)
    // o «resumen» (lo mínimo); por defecto, completos los objetivos y sus requisitos necesarios directos, y
    // se puede cambiar pulsando la marca. «Ver como curso» abre el curso montado (Mapa/curso.html).
    const cambiosFrontera = { completos: new Set(), resumidos: new Set() };
    // ¿Cuentan los requisitos RECOMENDABLES en el itinerario? Por defecto no (21-11-2026): con ellos, la cadena
    // crece muchísimo. Es independiente de la casilla de la vista, que solo muestra u oculta esas aristas.
    let conRecomendables = false;
    function opcionesItinerario() {
        return { recomendables: conRecomendables, completos: [...cambiosFrontera.completos], resumidos: [...cambiosFrontera.resumidos] };
    }
    function dibujarItinerario() {
        const caja = $('itinerario');
        $('cuenta-itinerario').textContent = '';
        if (!objetivos.length) {
            caja.innerHTML = '<p class="vacio">' + t('Todavía no hay itinerario. Pulsa un concepto y, en sus detalles, «Añadir al itinerario» (o carga uno del <a href="#" id="ir-propuestos">catálogo</a>): el mapa calculará todo lo que hay que estudiar antes, en orden, y podrás verlo como curso o como grafo.') + '</p>';
            $('ir-propuestos').onclick = e => { e.preventDefault(); mostrarPestana('propuestos'); };
            marcarRuta(); dibujarPropuestos(); if (viendoItinerario) volverAlMapa(); return;
        }
        const { orden, clase, unidades } = Itinerario.calcular(datos, objetivos, opcionesItinerario());
        $('cuenta-itinerario').textContent = orden.length;
        const nCompletos = orden.filter(id => clase[id] === 'completo').length;
        let h = '';
        h += '<div class="objetivos">' + t('Objetivos: {objetivos}', { objetivos: objetivos.map(o => '<span>' + tex(porId[o].nombre) + '<a data-quitar="' + escapar(o) + '" title="' + t('Quitar') + '">×</a></span>').join('') }) + '</div>';
        h += '<p class="rol">' + t('{n} conceptos de {cuantas}: {unidades}. En el curso, {c} con su sección completa y {r} en resumen (pulsa la marca de cada uno para cambiarlo).',
             { n: orden.length, cuantas: tn(unidades.length, '{n} unidad', '{n} unidades'), unidades: unidades.map(nombreUnidad).map(escapar).join(', '), c: nCompletos, r: orden.length - nCompletos }) + '</p>';
        h += '<label class="opcion opcion-itinerario" title="' + t('Por defecto el itinerario sigue solo los requisitos necesarios; con los recomendables, la cadena crece mucho') + '">' +
             '<input type="checkbox" id="itinerario-recomendables"' + (conRecomendables ? ' checked' : '') + '> ' + t('Incluir también los requisitos recomendables') + '</label>';
        h += '<details class="seccion-plegable" data-recordar="itinerario-lista"' +
             ((plegadoGuardado['itinerario-lista'] !== undefined ? plegadoGuardado['itinerario-lista'] : orden.length <= 20) ? ' open' : '') +
             '><summary>' + t('Los conceptos, en orden de estudio') + ' <span class="cuenta-seccion">' + orden.length + '</span></summary>';
        h += '<ol>' + orden.map(id => {
            const reqs = (porId[id].requisitos || []).filter(r => orden.includes(r.id) && (r.fuerza !== 'recomendable' || conRecomendables));
            const c = clase[id];
            return '<li class="' + (objetivos.includes(id) ? 'objetivo' : '') + '">' +
                '<button class="marca-clase ' + c + '" data-clase="' + escapar(id) + '" title="' +
                (c === 'completo' ? t('Se estudia con su sección completa. Pulsa para dejarlo en resumen') : t('Se recuerda en resumen. Pulsa para estudiarlo completo')) +
                '">' + (c === 'completo' ? t('completo') : t('resumen')) + '</button> ' + enlaceConcepto(id) +
                ' <span class="paso-unidad">' + tex(nombreUnidad(porId[id].unidad)) + '</span>' +
                (reqs.length ? '<span class="porque">' + t('Tras {requisitos}', { requisitos: reqs.map(r => tex(porId[r.id].nombre)).join(', ') }) + '</span>' : '') + '</li>';
        }).join('') + '</ol></details>';
        // Las acciones, en una barra fija abajo: arriba las principales (curso y grafo); debajo, las demás
        h += '<div class="barra-acciones"><div class="fila-acciones">' +
             '<a class="boton-accion principal" id="ver-curso" target="_blank" href="curso.html#' + Itinerario.enlace(objetivos, opcionesItinerario()) +
             '" title="' + t('Abrir el curso montado con este itinerario: las secciones de los conceptos completos, en orden de estudio, y un resumen de los demás') + '">' + libroIcono('libro') + t('Ver como curso') + '</a>' +
             '<button class="boton-accion principal" id="ver-grafo" title="' + t('Ver en el lienzo solo los conceptos del itinerario, en capas, con su orden de estudio y si van completos o en resumen') + '">' + libroIcono('grafo') + t('Ver como grafo') + '</button></div>' +
             '<div class="fila-acciones secundarias">' +
             '<button class="boton-accion" id="guardar-itinerario" title="' + t('Guardarlo en «Mis itinerarios» (pestaña Catálogo), solo en este navegador') + '">' + libroIcono('guardar') + t('Guardar') + '</button>' +
             '<button class="boton-accion" id="enlace-itinerario" title="' + t('Copiar un enlace al mapa con este itinerario cargado, para compartirlo o guardarlo') + '">' + libroIcono('enlace') + t('Copiar enlace') + '</button>' +
             '<button class="boton-accion" id="copiar-itinerario" title="' + t('Copiar la lista de conceptos en orden, como texto') + '">' + t('Copiar como texto') + '</button>' +
             '<button class="boton-accion" id="vaciar-itinerario">' + t('Vaciar') + '</button>' +
             (MODO_AUTOR ? '<button class="boton-accion autor" id="copiar-catalogo" title="' + t('Modo autor: copia la entrada de este itinerario para pegarla en Mapa/itinerarios.json (solo falta ponerle id, título y descripción) y después ejecutar actualizar_mapa.py') + '">' + t('＋ Añadir al catálogo') + '</button>' : '') +
             '</div></div>';
        caja.innerHTML = h;
        recordarPlegables(caja);
        $('ver-grafo').onclick = () => { seleccionado = null; dibujarGrafoItinerario(); };
        caja.querySelectorAll('[data-quitar]').forEach(a => a.onclick = () => { alternarObjetivo(a.dataset.quitar); if (seleccionado) mostrarDetalle(seleccionado); });
        caja.querySelectorAll('[data-clase]').forEach(b => b.onclick = () => {
            const id = b.dataset.clase;
            // El cambio a mano es el contrario de lo que hay; si coincide con lo de por defecto, se quita
            cambiosFrontera.completos.delete(id);
            cambiosFrontera.resumidos.delete(id);
            const porDefecto = Itinerario.calcular(datos, objetivos, { recomendables: conRecomendables,
                completos: [...cambiosFrontera.completos], resumidos: [...cambiosFrontera.resumidos] }).clase[id];
            const quiero = clase[id] === 'completo' ? 'resumen' : 'completo';
            if (quiero !== porDefecto) (quiero === 'completo' ? cambiosFrontera.completos : cambiosFrontera.resumidos).add(id);
            dibujarItinerario();
        });
        $('itinerario-recomendables').onchange = e => { conRecomendables = e.target.checked; dibujarItinerario(); };
        $('vaciar-itinerario').onclick = () => {
            objetivos = []; cambiosFrontera.completos.clear(); cambiosFrontera.resumidos.clear();
            dibujarItinerario(); if (seleccionado) mostrarDetalle(seleccionado);
        };
        if ($('guardar-itinerario')) $('guardar-itinerario').onclick = guardarItinerarioActual;
        if ($('enlace-itinerario')) $('enlace-itinerario').onclick = () => {
            const url = location.href.split('#')[0] + '#it=' + encodeURIComponent(clavePedido(objetivos, opcionesItinerario()));
            navigator.clipboard && navigator.clipboard.writeText(url);
            libroIcono.poner($('enlace-itinerario'), 'enlace', t('Copiado'));
        };
        if ($('copiar-catalogo')) $('copiar-catalogo').onclick = () => {
            const entrada = { id: 'pon-un-id', titulo: t('Título del itinerario'), descripcion: t('Una o dos frases: a dónde lleva y por dónde pasa.'),
                              enlace: clavePedido(objetivos, opcionesItinerario()) };
            navigator.clipboard && navigator.clipboard.writeText(JSON.stringify(entrada, null, 1));
            $('copiar-catalogo').textContent = t('Copiado: pégalo en Mapa/itinerarios.json y ejecuta actualizar_mapa.py');
        };
        $('copiar-itinerario').onclick = () => {
            const texto = t('Itinerario hacia: {objetivos}', { objetivos: objetivos.map(o => enUnicode(porId[o].nombre)).join(', ') }) + '\n' +
                orden.map((id, k) => (k + 1) + '. ' + enUnicode(porId[id].nombre) + ' (' + enUnicode(nombreUnidad(porId[id].unidad)) + ')' + (clase[id] === 'resumen' ? ' [' + t('resumen') + ']' : '')).join('\n');
            navigator.clipboard && navigator.clipboard.writeText(texto);
            $('copiar-itinerario').textContent = t('Copiado');
        };
        marcarRuta(new Set(orden));
        if (viendoItinerario) dibujarGrafoItinerario();          // (ha cambiado el itinerario o una marca)
        dibujarPropuestos();
    }

    function marcarRuta(conjunto) {
        cy.nodes().removeClass('ruta');
        if (conjunto) conjunto.forEach(id => cy.getElementById(id).addClass('ruta'));
    }

    // ------------------------------------------------------------------ búsqueda
    function normalizar(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    function buscar(texto) {
        const q = normalizar(texto.trim());
        cy.nodes().removeClass('encontrado');
        if (q.length < 2) { $('resultados').innerHTML = ''; return; }
        const puntua = c => normalizar(c.nombre).includes(q) ? 0 : (c.alias || []).some(a => normalizar(a).includes(q)) ? 1 : normalizar(c.descripcion).includes(q) ? 2 : -1;
        const encontrados = datos.conceptos.map(c => [puntua(c), c]).filter(([p]) => p >= 0).sort((a, b) => a[0] - b[0]).slice(0, 30).map(([, c]) => c);
        encontrados.forEach(c => cy.getElementById(c.id).addClass('encontrado'));
        $('resultados').innerHTML = encontrados.map(c => '<li data-id="' + escapar(c.id) + '">' + formatear(c.nombre) +
            ' <span class="unidad-mini">' + tex(nombreUnidad(c.unidad)) + '</span></li>').join('') ||
            '<li class="rol">' + t('Sin resultados') + '</li>';
    }

    // ------------------------------------------------------------------ eventos
    function enlazarEventos() {
        prepararFicha();
        prepararPaneles();
        cy.on('tap', 'node[!esUnidad]', e => seleccionar(e.target.id(), false));
        cy.on('dbltap', 'node[!esUnidad]', e => {
            const id = e.target.id();
            if (explorando) { abrir(id, 'ambos'); return; }          // al explorar, doble clic = abrirlo
            const c = porId[id];
            if (c.definido_en) window.open(enlaceSeccion(c.definido_en), '_blank');
        });
        cy.on('tap', e => { if (e.target === cy) { if (explorando || viendoItinerario) deseleccionarExplorando(); else limpiar(); } });
        // Volver al mapa completo: el botón de la barra, Esc y «atrás» del navegador
        $('volver-mapa').onclick = volverAlMapa;
        $('anterior').onclick = () => history.back();
        window.addEventListener('popstate', () => { if (pasosAtras > 0) pasosAtras--; leerEnlace(); actualizarBarra(); });
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape' || e.target.matches('input, select, textarea')) return;
            if (!$('ayuda').classList.contains('oculto')) { $('ayuda').classList.add('oculto'); return; }
            if ((explorando || viendoItinerario) && seleccionado) deseleccionarExplorando();      // primero, la selección; luego, la exploración
            else if (enfocado || explorando || seleccionado) volverAlMapa();
        });
        // Modo al pulsar un concepto (resaltar, enfocar o explorar): se aplica ya al concepto seleccionado
        document.querySelectorAll('input[name="modo"]').forEach(r => r.onchange = () => {
            $('filtro-explorar').hidden = modo() !== 'explorar';
            const actual = seleccionado;
            if (modo() === 'explorar') { if (actual) { empezarExploracion(actual); mostrarDetalle(actual); } return; }
            if (explorando) { explorando = false; explorados = new Set(); raiz = null; }
            aplicarVista();
            if (actual) seleccionar(actual, true); else actualizarBarra();
        });
        $('tipos-explorar').addEventListener('change', () => { if (explorando) { dibujarExploracion(true); if (seleccionado) mostrarDetalle(seleccionado); } });
        document.addEventListener('click', e => {
            const el = e.target.closest('.enlace-concepto, #resultados li[data-id]');
            if (el) seleccionar(el.dataset.id, true);
        });
        $('buscar').addEventListener('input', e => buscar(e.target.value));
        document.querySelectorAll('.vistas button').forEach(b => b.onclick = () => {
            document.querySelectorAll('.vistas button').forEach(x => x.classList.toggle('activa', x === b));
            vista = b.dataset.vista;
            if (explorando) { volverAlMapa(); return; }      // (otra vista = volver al mapa completo, con ella)
            aplicarVista();
        });
        $('unidades').addEventListener('change', () => { filtrarUnidades(true); if (explorando && seleccionado) mostrarDetalle(seleccionado); });
        $('todas').onclick = e => { e.preventDefault(); e.stopPropagation(); document.querySelectorAll('#unidades input').forEach(i => i.checked = true); filtrarUnidades(true); };
        $('ninguna').onclick = e => { e.preventDefault(); e.stopPropagation(); document.querySelectorAll('#unidades input').forEach(i => i.checked = false); filtrarUnidades(true); };
        $('ver-recomendables').onchange = () => { aplicarVista(); if (seleccionado) mostrarDetalle(seleccionado); dibujarItinerario(); };
        $('profundidad').onchange = () => { if (seleccionado && enfocarActivo()) enfocar(seleccionado); };
        $('ajustar').onclick = () => cy.fit(cy.elements(':visible'), 30);
        $('limpiar').onclick = () => { if (enfocado || explorando) volverAlMapa(); else limpiar(); };
        $('ayuda-boton').onclick = () => $('ayuda').classList.toggle('oculto');
        $('ayuda-cerrar').onclick = () => $('ayuda').classList.add('oculto');
        // La leyenda recuerda si se dejó plegada (solo en este navegador); en el móvil empieza plegada
        const movil = window.matchMedia('(max-width: 900px)').matches;
        let guardada = null;
        try { guardada = localStorage.getItem('mapa-leyenda'); } catch (e) {}
        if (guardada === 'plegada' || (movil && guardada !== 'abierta')) $('leyenda-caja').open = false;
        // Móvil: las opciones y las unidades, tras un botón; y un atajo a los detalles del concepto
        $('opciones-boton').onclick = () => {
            const abierto = document.querySelector('.lateral').classList.toggle('abierto');
            $('opciones-boton').setAttribute('aria-expanded', abierto ? 'true' : 'false');
        };
        $('ir-detalle').onclick = () => $('panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('leyenda-caja').addEventListener('toggle', () => {
            try { localStorage.setItem('mapa-leyenda', $('leyenda-caja').open ? 'abierta' : 'plegada'); } catch (e) {}
        });
    }
})();
