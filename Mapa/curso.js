/* =====================================================================
   curso.js — monta un CURSO a partir de un itinerario del mapa de conceptos
   (fase 2 del mapa; ver PLAN_ITINERARIOS.md: F1, montaje sin LLM, y F2, pegamento)

   Mapa/curso.html#o=objetivos[&r=1][&c=completos][&s=resumidos][&m=modelo] (el enlace lo da el
   panel de itinerario del mapa). Con los datos del mapa (conceptos.js), el texto de los capítulos
   por secciones (secciones.js), el cálculo del itinerario (itinerario.js) y el plan del curso
   (plan_curso.js), escribe el markdeep del curso y deja que markdeep lo dibuje con el estilo del
   libro (md/tema.js):
     - los conceptos COMPLETOS aportan su sección (una vez, aunque se expliquen varios en ella),
       en el orden de estudio, con las subsecciones que hacen falta;
     - los conceptos en RESUMEN se recuerdan en un recuadro «Antes de seguir» (plegable) con su
       descripción de una frase y un enlace a donde se explican;
     - al final de cada sección, sus preguntas de autoevaluación («¿Lo has entendido?») y, en cada
       concepto de «Antes de seguir», un «¿Lo recuerdas?» con preguntas de ese concepto: aquí solo se
       marca el sitio; las pone md/autoevaluacion.js con las preguntas revisadas de cada capítulo;
     - si hay PEGAMENTO para este itinerario (pegamentos.js, de herramientas/mapa/pegamento.jl:
       introducción, transiciones entre secciones y cierre redactados por un LLM), se intercala,
       marcado como texto generado; con &m=modelo se elige la versión (si hay varias);
     - el texto se adapta para vivir fuera de su página: rutas de imágenes y enlaces, referencias
       a bloques numerados y ecuaciones que no vienen, y bloques ejecutables (aquí, solo para leer).
   Se carga con document.write ANTES de markdeep: escribe «<plaintext>» seguido del markdeep.
   ===================================================================== */
(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };
    // (las listas: «a, b y c»)
    const unirLista = xs => xs.join(', ').replace(/, ([^,]*)$/, (m, ultimo) => ' ' + t('y') + ' ' + ultimo);
    const D = window.MAPA_DATOS, S = window.MAPA_SECCIONES, P = window.MAPA_PEGAMENTOS || {}, RES = window.MAPA_RESUMENES || {};
    const BASE = '../Temas/';
    const porId = {}, unidadPorId = {};
    D.conceptos.forEach(c => { porId[c.id] = c; });
    D.unidades.forEach(u => { unidadPorId[u.id] = u; });

    const pedido = Itinerario.leerEnlace(location.hash);
    pedido.objetivos = pedido.objetivos.filter(id => porId[id]);
    const modeloPedido = new URLSearchParams(location.hash.slice(1)).get('m');
    const nombreUnidad = id => { const u = unidadPorId[id]; return u ? (u.numero ? t('Capítulo {n}', {n: u.numero}) + ' · ' : '') + u.titulo : id; };
    const carpeta = pagina => pagina.replace(/[^/]*$/, '');
    const enlaceSeccion = c => {
        const d = c.definido_en, u = d && unidadPorId[d.unidad];
        return u ? BASE + u.pagina + (d.ancla ? '#' + d.ancla : '') : '#';
    };
    // Texto literal dentro del markdeep (nombres y descripciones): sus * _ ` [ ] < como entidades HTML
    const md = s => String(s).replace(/[*_`\[\]<]/g, ch => '&#' + ch.charCodeAt(0) + ';');

    // ---------------------------------------------------------------- adaptar el texto de una sección
    // Las referencias [[#etiq]] y $\eqref{…}$ se marcan (⟦…⟧, ⟪…⟫) y se resuelven al final: si el bloque o
    // la ecuación vienen en el curso, se quedan; si no, enlazan a su capítulo
    function adaptar(texto, pagina) {
        const dir = BASE + carpeta(pagina), aqui = BASE + pagina;
        const ruta = url => {
            if (/^([a-z][a-z0-9+.-]*:|\/|\$theme)/i.test(url)) return url;      // absoluta o externa
            if (url[0] === '#') return aqui + url;                              // ancla de su propia página
            return dir + url;
        };
        return texto
            // bloques ejecutables → bloques normales (aquí no hay sesión: dependen de bloques anteriores)
            .replace(/^(\s*(?:~{3,}|`{3,})\s*Julia)([^\n]*)$/gmi, (m, valla, resto) => valla + resto.replace(/\b(live|interactivo|repl)\b/g, '').replace(/\s+/g, ' ').replace(/\s$/, ''))
            .replace(/\]\(\s*([^)\s]+)/g, (m, url) => '](' + ruta(url))                 // enlaces e imágenes de markdown
            .replace(/\b(src|href)="([^"]+)"/g, (m, at, url) => at + '="' + ruta(url) + '"')   // atributos HTML
            .replace(/\[\[(#{1,2})([\w-]+)\]\]/g, (m, h, etiq) => '⟦' + h + etiq + '|' + pagina + '⟧')
            .replace(/\$\\eqref\{([^}]+)\}\$/g, (m, etiq) => '⟪' + etiq + '|' + pagina + '⟫');
    }

    // El texto de una pieza del plan: la sección con las subsecciones elegidas, con los encabezados
    // recolocados para que la sección quede en el nivel `nivelBase`
    function textoPieza(p, nivelBase) {
        const lista = S[p.pagina], n0 = lista[p.k].nivel;
        const partes = p.partes.map(({ j, tipo }) => {
            if (tipo === 'propia') return lista[j].cuerpo;
            const cab = '#'.repeat(Math.min(6, nivelBase + lista[j].nivel - n0)) + ' ' + lista[j].titulo;
            return tipo === 'puesta' ? cab + '\n\n*' + t('(Esta parte está más arriba, en este mismo curso.)') + '*' : cab + '\n\n' + lista[j].cuerpo;
        });
        if (p.omitidas.length) {
            partes.push('*' + t('En el capítulo, esta sección sigue con {secciones}, que este itinerario no necesita.', {secciones: unirLista(p.omitidas.map(j =>
                '[«' + lista[j].titulo + '»](' + (lista[j].ancla ? '#' + lista[j].ancla : '') + ')'))}) + '*');
        }
        return adaptar(partes.join('\n\n'), p.pagina);
    }

    // ---------------------------------------------------------------- pegamento (F2)
    // { elegido, versiones: { modelo: { fecha, introduccion, transiciones: { "2": …, … }, cierre } } }
    function pegamentoDe(clave) {
        const e = P[clave];
        if (!e || !e.versiones) return null;
        const modelos = Object.keys(e.versiones);
        const m = modeloPedido && e.versiones[modeloPedido] ? modeloPedido : (e.elegido && e.versiones[e.elegido] ? e.elegido : modelos[0]);
        return m ? Object.assign({ modelo: m, modelos }, e.versiones[m]) : null;
    }
    // Un texto generado, marcado como tal: se escapa (no es markdeep del libro) salvo **negrita** y *cursiva*
    // Por si el modelo escribe LaTeX ($\epsilon$-voraz…): las letras griegas y símbolos habituales, a Unicode
    const LATEX = { epsilon: 'ε', varepsilon: 'ε', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', lambda: 'λ', mu: 'μ',
                    sigma: 'σ', theta: 'θ', pi: 'π', rho: 'ρ', tau: 'τ', phi: 'φ', omega: 'ω', infty: '∞', leq: '≤', geq: '≥', to: '→' };
    const sinLatex = tx => String(tx).replace(/\$([^$]{1,40})\$/g, (m, dentro) =>
        dentro.replace(/\\([a-zA-Z]+)/g, (x, nombre) => LATEX[nombre] || nombre).replace(/[{}]/g, ''));
    function bloquePegamento(texto, clase) {
        if (!texto) return '';
        const html = sinLatex(texto).trim().split(/\n\s*\n/).map(par => '<p>' + par
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>')
            .replace(/\$/g, '&#36;') + '</p>').join('');
        return '<div class="pegamento ' + (clase || '') + '">' + html + '</div>\n';
    }

    // ---------------------------------------------------------------- montar
    function montar() {
        if (!pedido.objetivos.length) {
            return '# ' + t('Curso a partir de un itinerario') + '\n\n' + t('Esta página monta un curso a partir de un itinerario del [mapa de conceptos](index.html): elige allí uno o varios conceptos objetivo (**Añadir al itinerario**) y pulsa **Ver como curso**.') + '\n';
        }
        const plan = PlanCurso.planificar(D, S, pedido);
        const { orden, clase, unidades } = plan;
        const peg = pegamentoDe(plan.clave);
        const completos = orden.filter(id => clase[id] === 'completo');
        const resumidos = orden.filter(id => clase[id] === 'resumen');
        const nombres = pedido.objetivos.map(id => porId[id].nombre);
        const out = [];
        const lista = nombres.length === 1 ? nombres[0] : nombres.slice(0, -1).join(', ') + ' ' + t('y') + ' ' + nombres[nombres.length - 1];
        // Si es un itinerario del catálogo (Mapa/itinerarios.js), su título; si no, el de los objetivos
        const delCatalogo = (window.MAPA_ITINERARIOS || []).find(it => {
            const p = Itinerario.leerEnlace(it.enlace);
            return PlanCurso.clave(p.objetivos, p) === plan.clave;
        });
        out.push('# ' + (!delCatalogo ? t('Itinerario: {objetivos}', {objetivos: lista})
            : delCatalogo.grupo === 'proyectos' ? t('Para el proyecto «{titulo}»', {titulo: delCatalogo.titulo}) : delCatalogo.titulo) + '\n');
        out.push(t('Este curso se ha montado a partir de un **itinerario** del [mapa de conceptos](index.html) del libro. Lleva a {objetivos}, y para ello reúne {n} conceptos de {capitulos}: {completos} se estudian con su sección completa y {resumidos} se recuerdan en resumen, con un enlace a donde se explican por si hace falta repasarlos.', {
                objetivos: unirLista(nombres.map(n => '**' + md(n) + '**')), n: orden.length,
                capitulos: tn(unidades.length, '{n} capítulo', '{n} capítulos'),
                completos: completos.length, resumidos: resumidos.length }) + '\n');
        if (peg) out.push(bloquePegamento(peg.introduccion, 'introduccion'));
        out.push('!!!note: ' + t('Cómo leer este curso') + '\n' +
            '    ' + t('Las secciones van en **orden de estudio**: cada concepto, después de lo que necesita. Por eso pueden alternar capítulos y no seguir el orden del libro. Antes de cada sección, un recuadro **Antes de seguir** recuerda lo mínimo de los conceptos que se dan por sabidos (si son muchos, aparece plegado: pulsa su título para verlos).') + '\n\n' +
            '    ' + t('Los bloques de código se pueden leer, pero no ejecutar aquí: para ejecutarlos, abre la sección en su capítulo (el enlace está bajo el título de cada sección).') +
            (peg ? '\n\n    ' + t('Los **textos de enlace** (con una barra a la izquierda y la marca «texto generado») los ha redactado un modelo de lenguaje ({modelo}) a partir de los datos del mapa; todo lo demás es texto del libro.', {modelo: md(peg.modelo)}) +
                (peg.modelos.length > 1 ? ' ' + t('Otras versiones: {versiones}.', {versiones: peg.modelos.filter(m => m !== peg.modelo).map(m =>
                    '[' + md(m) + '](#' + plan.clave + '&m=' + encodeURIComponent(m) + ')').join(', ')}) : '') : '') + '\n');

        const recuadro = ids => !ids.length ? '' : '!!!att: ' + (ids.length > 1 ? t('Antes de seguir, recuerda ({n} conceptos)', {n: ids.length}) : t('Antes de seguir')) + '\n' + ids.map(id => {
            const c = porId[id];
            // Si tiene resumen de nivel 2 (Mapa/resumenes.js, de herramientas/mapa/resumenes.jl), un «más» lo despliega
            const r = RES[c.id];
            const mas = r && r.texto ? ' <details class="resumen-2"><summary>' + t('más') + '</summary><span class="resumen-2-texto">' +
                String(r.texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\s*\n\s*/g, ' ') + '</span></details>' : '';
            // «¿Lo recuerdas?»: preguntas de autoevaluación de este concepto (las pone md/autoevaluacion.js)
            const u = c.definido_en && unidadPorId[c.definido_en.unidad];
            const prueba = u ? ' <span class="autoeval-concepto" data-concepto="' + c.id + '" data-pagina="' + u.pagina + '"></span>' : '';
            return '    - **' + md(c.nombre) + '**: ' + md(c.descripcion || '') + ' ([' + md(nombreUnidad(c.unidad)) + '](' + enlaceSeccion(c) + '))' + mas + prueba;
        }).join('\n') + '\n';
        plan.piezas.forEach((p, i) => {
            if (peg && i > 0) out.push(bloquePegamento((peg.transiciones || {})[String(i + 1)], 'transicion'));
            if (p.antes.length) out.push(recuadro(p.antes));
            const sec = S[p.pagina][p.k];
            out.push('## ' + sec.titulo + '\n');
            out.push('<div class="curso-origen">' + nombreUnidad(p.unidad) + ' · <a href="' + BASE + p.pagina + (sec.ancla ? '#' + sec.ancla : '') +
                '">' + t('ver en el capítulo') + '</a> · ' + t('aquí: {conceptos}', {conceptos: p.aqui.map(x => porId[x].nombre.replace(/</g, '&lt;')).join(', ')}) + '</div>\n');
            out.push(textoPieza(p, 2) + '\n');
            // «¿Lo has entendido?»: las preguntas de autoevaluación de las secciones que se estudian aquí (las de
            // su capítulo, Temas/<carpeta>/index.preguntas.js; las pone md/autoevaluacion.js tras dibujar)
            const anclas = p.partes.filter(x => x.tipo !== 'puesta').map(x => S[p.pagina][x.j].ancla).filter(Boolean);
            if (anclas.length) out.push('<div class="autoeval-sitio" data-pagina="' + p.pagina + '" data-anclas="' + anclas.join(' ') + '"></div>\n');
        });
        if (plan.resumenFinal.length) out.push(recuadro(plan.resumenFinal));
        if (peg && peg.cierre) {
            out.push('## ' + t('Para terminar') + '\n');
            out.push(bloquePegamento(peg.cierre, 'cierre'));
        }

        // De dónde sale
        out.push('## ' + t('Capítulos de origen') + '\n');
        out.push(t('Este curso reúne texto de estos capítulos del libro:') + '\n');
        out.push(unidades.map(u => '- [' + md(nombreUnidad(u)) + '](' + BASE + unidadPorId[u].pagina + ')').join('\n') + '\n');
        out.push(t('Para cambiar el itinerario (objetivos, qué se estudia completo y qué en resumen), vuelve al [mapa de conceptos](index.html).') + '\n');

        // Referencias (md/referencias.js): «Fuentes» = lo que citan las secciones del curso; «Para saber más» = las
        // lecturas recomendadas de los capítulos cuyas secciones se estudian aquí completas
        const paginas = [...new Set(plan.piezas.map(p => 'Temas/' + p.pagina))];
        out.push('## ' + t('Referencias') + '\n');
        out.push('<div class="referencias" data-paginas="' + paginas.join(',') + '"></div>\n');

        // Referencias a bloques numerados y a ecuaciones: si vienen en el curso, se quedan; si no, enlazan a su capítulo
        let texto = out.join('\n');
        const definidas = new Set();
        texto.replace(/^\s*!!!\s*[\w-]+\s*:\s*#([\w-]+)/gm, (m, e) => { definidas.add(e); return m; });
        texto = texto.replace(/⟦(#{1,2})([\w-]+)\|([^⟧]+)⟧/g, (m, h, etiq, pagina) =>
            definidas.has(etiq) ? '[[' + h + etiq + ']]' : '[' + t('en su capítulo') + '](' + BASE + pagina + '#mdp-' + etiq + ')');
        const ecuaciones = new Set();
        texto.replace(/\\label\{([^}]+)\}/g, (m, e) => { ecuaciones.add(e); return m; });
        texto = texto.replace(/⟪([^|]+)\|([^⟫]+)⟫/g, (m, etiq, pagina) =>
            ecuaciones.has(etiq) ? '$\\eqref{' + etiq + '}$' : t('(en [su capítulo]({url}))', {url: BASE + pagina}));
        return texto;
    }

    // ---------------------------------------------------------------- recuadros plegables
    // Cada «Antes de seguir» se pliega y despliega pulsando su título (o con Intro / espacio). Empieza
    // plegado si recuerda más de PLEGAR_DESDE conceptos (en itinerarios profundos reúne muchos básicos).
    // Al imprimir, se ven todos desplegados (curso.css).
    const PLEGAR_DESDE = 4;
    function hacerPlegables() {
        document.querySelectorAll('.md .admonition.att').forEach(caja => {
            const titulo = caja.querySelector(':scope > .admonition-title');
            if (!titulo || titulo.textContent.trim().indexOf(t('Antes de seguir')) !== 0) return;
            const n = caja.querySelectorAll(':scope li').length;
            caja.classList.add('plegable');
            caja.classList.toggle('plegado', n > PLEGAR_DESDE);
            titulo.setAttribute('role', 'button');
            titulo.setAttribute('tabindex', '0');
            const actualizar = () => {
                titulo.setAttribute('aria-expanded', caja.classList.contains('plegado') ? 'false' : 'true');
                titulo.title = caja.classList.contains('plegado') ? t('Pulsa para ver los conceptos') : t('Pulsa para plegar');
            };
            const alternar = () => { caja.classList.toggle('plegado'); actualizar(); };
            titulo.addEventListener('click', alternar);
            titulo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(); } });
            actualizar();
        });
        // Cambiar de versión del pegamento (&m=…) cambia solo el «#»: hay que volver a montar
        // (los enlaces del índice también cambian el «#», pero no empiezan por «o=»)
        window.addEventListener('hashchange', () => { if (/^#o=/.test(location.hash)) location.reload(); });
    }
    // Tras dibujar markdeep (el mismo despachador que los demás scripts del libro: window.libroTrasDibujar)
    (function trasDibujar(fn) {
        if (!window.libroTrasDibujar) {
            window.libroTrasDibujar = [];
            const despachar = () => window.libroTrasDibujar.forEach(f => { try { f(); } catch (e) { console.error(e); } });
            window.markdeepOptions = window.markdeepOptions || [];
            if (Array.isArray(window.markdeepOptions)) window.markdeepOptions.push({ postRenderCallback: despachar });
        }
        window.libroTrasDibujar.push(fn);
    })(hacerPlegables);

    let fuente;
    try { fuente = montar(); }
    catch (e) { fuente = '# ' + t('Curso a partir de un itinerario') + '\n\n' + t('No se ha podido montar el curso: {error}', {error: e.message}) + '\n'; console.error(e); }
    document.title = t('Curso: {titulo}', {titulo: (fuente.match(/^# (.*)$/m) || [, ''])[1]});
    window.CURSO_FUENTE = fuente;                     // (para depurar desde la consola)
    document.write('<plaintext>' + fuente);
})();
