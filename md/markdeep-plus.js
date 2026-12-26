/* =====================================================================
   markdeep-plus.js — numeración automática y referencias cruzadas
   del sistema de códices (se configura para cada libro con libro.toml)
   Se carga JUSTO ANTES de markdeep. En el libro lo carga el tema md/tema.js
   (Markdeep 2); a mano sería, en la primera línea:
       <meta charset="utf-8" lang="es"><script src="..\..\md\markdeep-plus.js"></script><script src="...markdeep2.min.js" markdeep="2"></script><plaintext>
   (También funciona con Markdeep 1, cargándolo justo antes de markdeep.min.js.)

   Funciona como preprocesador: reescribe el texto fuente de la página
   (los nodos de texto del <body>) antes de que markdeep lo lea, así que
   markdeep, MathJax, el índice y los estilos ven números normales.

   SINTAXIS
   --------
   Bloques numerados (cualquier tipo de bloque !!!):
       !!!side:#              nota al margen con el siguiente número
       !!!side:#etiqueta      ídem, y se puede citar por su etiqueta
       !!!ejercicio:#         → título "Ejercicio 3"
       !!!ejemplo:# Recorrido → título "Ejemplo 2: Recorrido"
       !!!def:#sat Satisfactibilidad
                              → título "Definición 4: Satisfactibilidad"
   Cada tipo lleva su propio contador. Los bloques sin '#' no cambian
   (lo ya escrito, como !!!side:5, sigue funcionando igual).

   Llamadas a notas al margen (dentro del texto):
       $^#$                   número de la última nota al margen
       $^{#etiqueta}$         número de la nota con esa etiqueta

   Notas en línea (lo más cómodo para notas de una frase), donde se citan:
       texto ^[contenido de la nota, con $fórmulas$ y [enlaces](url)] texto
   Se cambia por la llamada y la nota se escribe como bloque !!!side al acabar
   el párrafo (o el bloque !!! o la lista en la que está, que no se parten).
   También en el título de un bloque (!!!ejercicio:# Logaritmos ^[nota]), igual
   que $^#$ y $^{#etiqueta}$: la nota sale al acabar el bloque. Y en el título
   de una sección (## Título ^[nota]): la nota, a su altura; el ancla de la
   sección y los índices, sin el número de la llamada.

   Colocación: en pantallas anchas, cada nota sale del texto y se coloca en la
   columna de notas a la altura de su llamada, sin solaparse con la anterior
   (colocarNotas, al final). Así no ocupa sitio en el texto y el bloque !!!side
   puede escribirse antes o después del párrafo. En pantallas estrechas, cada
   nota queda dentro del texto, donde se escribe.

   Referencias a cualquier bloque etiquetado (con enlace):
       [[#etiqueta]]          → "Definición 4"
       [[##etiqueta]]         → "4" (solo el número)
   Una etiqueta inexistente se muestra en rojo (y se avisa en la consola).

   Las leyendas NATIVAS de markdeep también se pueden citar así:
       ~~~~Julia                    ![Figura [arbol]: Árbol DPLL](img/a.png)
       ...
       ~~~~
       [Listado [bfs]: Búsqueda en anchura]
       ... en el [[#bfs]] ...       → "Listado 1" (lo numera markdeep)
   (Escribe las leyendas con la palabra en español: Listado, Figura, Tabla,
   Diagrama. Las etiquetas nativas no deben contener espacios.)

   Citas bibliográficas, autor-año (21-11-2026; registro Bibliografia/referencias.json):
       [@sutton2018]                → (Sutton y Barto, 2018)
       [@sutton2018, ejemplo 6.6]   → (Sutton y Barto, 2018, ejemplo 6.6)
       [@watkins1989; @watkins1992] → (Watkins, 1989; Watkins y Dayan, 1992)
       {@sutton2018}                → Sutton y Barto (2018)          (en el texto)
       {@sutton2018, cap. 6}        → Sutton y Barto (2018, cap. 6)
   Aquí solo se marcan (<span class="cita">); md/referencias.js, tras dibujar, pone
   el texto, el enlace a la lista de referencias del capítulo y la referencia
   completa al pasar el ratón.

   No se toca nada dentro de bloques de código (~~~ o ```) ni de `código`.

   Pestañas (antes era una modificación propia de markdeep 1.18):
       :::tabs
          :::tab:Título 1
             contenido en markdown (sangrado)
          :::tab:Título 2
             contenido
   El bloque termina en la primera línea no vacía con menos de 3 espacios
   de sangría (más la del propio :::tabs, que puede ir sangrado dentro de un
   bloque !!!). Estilo en newsmag2.css (.md .tabs). Funciona con cualquier
   versión de markdeep. Con `:::tabs sincronizadas`, el bloque va SINCRONIZADO:
   elegir una pestaña (p. ej. «Julia») elige la del mismo título en los demás
   bloques sincronizados de la página, y el navegador lo recuerda en las demás
   páginas (para elegir una vez, p. ej., el lenguaje de los fragmentos de
   código). Sin esa palabra, cada bloque es independiente.

   OPCIONES (opcionales, antes de cargar este script):
       <script>markdeepPlusOptions = {
           reiniciar: 1,        // reinicia los contadores en cada '#' (1) o '##' (2)
           prefijoSeccion: false, // true → "Ejercicio 2.3" (sección.número)
           nombres: { ejercicio: 'Ej.' },  // cambia el nombre de un tipo
           calendarios: false   // true → deja que markdeep haga calendarios ("schedule")
       };</script>

   Calendarios: markdeep convierte en un calendario dos o más párrafos seguidos
   cuya primera línea tiene un año y luego «: » (p. ej. «…en 2020 … [@x]: un…»).
   Salvo con calendarios: true, ese espacio se cambia por &nbsp; para evitarlo.
   ===================================================================== */

(function () {
'use strict';

function procesar() {
    'use strict';

    var opciones = window.markdeepPlusOptions || {};
    var t = window.CODICE_IDIOMA ? window.CODICE_IDIOMA.t : function (s) { return s; };   // (md/idioma.js)

    // Nombre que se muestra para cada tipo de bloque numerado.
    // Un tipo no listado usa su propio nombre con mayúscula inicial.
    var NOMBRES = {
        side: '',               // las notas al margen muestran solo el número
        ejercicio: t('Ejercicio'),
        ejemplo: t('Ejemplo'),
        def: t('Definición'),
        teorema: t('Teorema'),
        lema: t('Lema'),
        proposicion: t('Proposición'),
        corolario: t('Corolario'),
        principio: t('Principio'),
        observacion: t('Observación'),
        alg: t('Algoritmo'),
        demo: t('Demostración'),
        note: t('Nota'),
        att: t('Atención'),
        code: t('Código')
    };
    // Los tipos con su nombre en INGLÉS (!!!theorem, !!!exercise…: diseno/PLAN_IDIOMAS.md, fase 1) son ALIAS del de
    // siempre: la pasada A los cambia por él antes que nada, así que lo demás (contadores, clases, colores) no cambia.
    // COPIA de ALIAS_BLOQUES de herramientas/comun/Comun.jl: si cambia, en los dos (y en el editor, escribir.html).
    var ALIAS_BLOQUES = { definition: 'def', theorem: 'teorema', lemma: 'lema', proposition: 'proposicion',
                          corollary: 'corolario', principle: 'principio', remark: 'observacion', algorithm: 'alg',
                          example: 'ejemplo', exercise: 'ejercicio', proof: 'demo', advanced: 'avanzado' };
    var nombresUsuario = opciones.nombres || {};
    for (var k in nombresUsuario) { NOMBRES[k.toLowerCase()] = nombresUsuario[k]; }

    // Tipos que son ENUNCIADOS FORMALES: su título numerado se escribe como en los libros
    // (ver la sección 7 de newsmag2.css), no como «Definición 4: Satisfactibilidad»
    var FORMALES = { def: 1, teorema: 1, lema: 1, proposicion: 1, corolario: 1, principio: 1, observacion: 1, alg: 1,
                     ejemplo: 1, demo: 1 };
    // Una página puede añadir otros: markdeepPlusOptions = {formales: ['ejercicio']} (la hoja de
    // ejercicios: «Ej. 3 (Título).» en línea con el enunciado, sin caja)
    (opciones.formales || []).forEach(function (t) { FORMALES[String(t).toLowerCase()] = 1; });

    function nombreDe(tipo) {
        if (NOMBRES.hasOwnProperty(tipo)) { return NOMBRES[tipo]; }
        return tipo.charAt(0).toUpperCase() + tipo.slice(1);
    }

    // Caracteres válidos en una etiqueta (letras con tilde incluidas)
    var ETIQ = '[A-Za-z0-9_:\\-\\u00C0-\\u024F]+';
    var RE_BLOQUE    = new RegExp('^!!![ \\t]*([A-Za-z][\\w-]*)[ \\t]*:[ \\t]*#(' + ETIQ + ')?[ \\t]*(.*)$');
    var RE_DEMO      = /^([ \t]*)!!![ \t]*(demo)[ \t]*:?[ \t]*$/i;
    var RE_TITULO    = /^(#{1,6})[ \t]+\S/;
    var RE_AVANZADO  = /[ \t]*\{(?:avanzad[oa]|advanced)\}[ \t]*$/i;     // la marca de nivel al final de un título
    var RE_PASOS     = /[ \t]*\{(?:pasos|steps)\}[ \t]*$/i;               // una diapositiva paso a paso (md/presentacion.js)
    var RE_VALLA     = /^[ \t]*(~{3,}|`{3,})/;
    // (con los espacios de delante: la llamada va pegada a la palabra)
    var RE_NOTA_ULT  = /[ \t]*\$\^\{?#\}?\$/g;
    var RE_NOTA_ETIQ = new RegExp('[ \\t]*\\$\\^\\{?#(' + ETIQ + ')\\}?\\$', 'g');
    var RE_REF       = new RegExp('\\[\\[(#{1,2})(' + ETIQ + ')\\]\\]', 'g');
    // Leyendas nativas de markdeep (en español o, en un códice en inglés, en inglés): [Listado [x]: ...],
    // ![Figura [x]: ...](...), [Tabla [x]: ...], Diagrama [x]: ...  — markdeep las numera; aquí solo se registran
    // para que [[#x]] también las encuentre.
    var RE_NATIVA    = /(^|>|\[)\s*(Figura|Tabla|Listado|Diagrama|Figure|Table|Listing|Diagram)\s+\[([^\]]+?)\]:/gi;

    var contadores = {};    // tipo → último número usado
    var contadoresNativos = {}; // figura/tabla/listado/diagrama (markdeep no los reinicia)
    var etiquetas  = {};    // etiqueta → { tipo, numero }
    var ultimaNota = null;  // texto del número de la última nota al margen
    var ultimaNotaId = null; // identificador único de esa nota (los números pueden repetirse si se reinician)
    var idNota = 0;         // contador de notas de toda la página
    var notasPendientes = []; // notas en línea ^[...] que se escriben como bloque al acabar su párrafo
    var seccion    = [0, 0, 0, 0, 0, 0, 0];

    // Copia de la función con la que markdeep 2 nombra sus anclas (mangle, en markdeep2.min.js)
    function anclaMarkdeep(texto) {
        var t = texto.toLowerCase().replace(/[^\p{L}\p{N}_\s]/gu, '');
        var sinArticulos = t.replace(/(^|\s)(?:the|an|a)(?=\s|$)/g, '$1');
        if (sinArticulos.trim()) { t = sinArticulos; }
        return encodeURI(t.trim().replace(/\s+/g, '_'));
    }

    function escapar(s) {
        return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Número visible: "3" o, con prefijoSeccion, "2.3"
    function textoNumero(n) {
        if (opciones.prefijoSeccion && opciones.reiniciar) {
            var partes = seccion.slice(1, opciones.reiniciar + 1);
            return partes.join('.') + '.' + n;
        }
        return String(n);
    }

    // ---------- 1. Recoger los nodos de texto en orden de documento ----------
    var nodos = [];
    var paseador = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: function (nodo) {
            for (var p = nodo.parentNode; p && p !== document.body; p = p.parentNode) {
                var t = p.nodeName;
                if (t === 'SCRIPT' || t === 'STYLE' || t === 'CODE' || t === 'TEXTAREA') {
                    return NodeFilter.FILTER_REJECT;
                }
            }
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    while (paseador.nextNode()) { nodos.push(paseador.currentNode); }

    // Aplica f solo a los trozos de la línea que no son `código en línea`
    function fueraDeCodigo(linea, f) {
        var trozos = linea.split(/(`+[^`]*?`+)/);
        for (var i = 0; i < trozos.length; i += 2) { trozos[i] = f(trozos[i]); }
        return trozos.join('');
    }

    // ---------- 2. Recorrido de las líneas (dos pasadas) ----------
    // Pasada 1: numera los bloques y las llamadas $^#$ (dependen del orden).
    // Pasada 2: resuelve las referencias por etiqueta (pueden ir hacia delante).
    function recorrer(procesarLinea) {
        var valla = null;          // valla de código abierta, p. ej. "~~~~"
        var inicioDeLinea = true;  // ¿el nodo actual empieza al principio de una línea?
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf('!!!') < 0 && texto.indexOf('#') < 0 && texto.indexOf('~') < 0 &&
                texto.indexOf('`') < 0 && texto.indexOf('[') < 0 && texto.indexOf('{@') < 0 &&
                !notasPendientes.length) {
                if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
                return;
            }
            var lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                var alInicio = (i > 0) || inicioDeLinea;
                var m = alInicio ? RE_VALLA.exec(linea) : null;
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    // Como markdeep: cierra cualquier línea con solo 3 o más
                    // símbolos de la misma valla (sin texto detrás).
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                    continue;
                }
                if (valla !== null) { continue; }
                lineas[i] = procesarLinea(linea, alInicio);
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    }

    // ---------- Pasada T: TRAER un trozo de un capítulo, sin copiarlo (PLAN.md §10.8) ----------
    // Una línea sola con [[> #etiqueta]] se cambia por el bloque !!! (o la figura, la tabla, el listado) que lleva esa
    // etiqueta en el capítulo de la página (el index.html de su carpeta: lo natural en una presentación,
    // Temas/<Capítulo>/presentacion.html); [[> Otro_Capitulo#etiqueta]], de otro capítulo. Se lee su fuente al dibujar
    // la página, así que si el capítulo cambia, cambia lo traído. Conserva el NÚMERO que tiene en su capítulo
    // («Definición 4»), sin contar en los de esta página; las citas que lleva a otras etiquetas de su capítulo (y las
    // de esta página a una etiqueta que no está en ella) enlazan al capítulo. Con la sangría de la línea, cabe dentro
    // de una pestaña. Una etiqueta que no está sale en rojo. Un bloque ejecutable llega sin «live» (se ve, no se ejecuta).
    // (La fuente se lee con una petición SÍNCRONA, la única forma de tenerla antes de que markdeep lea la página; solo
    // en las páginas que traen algo o citan una etiqueta que no tienen.)
    var fijos = {};      // etiqueta traída → su número en su capítulo
    var origen = {};     // etiqueta citada en lo traído → el capítulo de donde viene ('' = el de la página)
    var fuentes = {};    // capítulo → {lineas, etiquetas} (o null, si no se ha podido leer)
    var RE_TRAER = new RegExp('^([ \\t]*)\\[\\[>[ \\t]*([^#\\]\\s]*)#(' + ETIQ + ')[ \\t]*\\]\\][ \\t]*$');
    var RE_SOLO_VALLA = /^[ \t]*(~{3,}|`{3,})[ \t]*$/;
    function rutaDe(cap) { return cap ? '../' + cap + '/index.html' : 'index.html'; }
    function fuente(cap) {
        if (fuentes.hasOwnProperty(cap)) { return fuentes[cap]; }
        var r = null;
        try {
            var x = new XMLHttpRequest();
            x.open('GET', rutaDe(cap), false);
            x.overrideMimeType('text/plain; charset=utf-8');
            x.send();
            if ((x.status === 200 || x.status === 0) && x.responseText) {
                var s = x.responseText.replace(/\r\n?/g, '\n');
                var k = s.indexOf('<plaintext>');
                var lineas = (k >= 0 ? s.slice(k + 11) : s).split('\n');
                r = {lineas: lineas, etiquetas: etiquetasDe(lineas)};
            }
        } catch (e) { console.warn('markdeep-plus: no se ha podido leer ' + rutaDe(cap) + ': ' + e); }
        return (fuentes[cap] = r);
    }
    // Las etiquetas de un capítulo, con su número, contado como lo cuenta la pasada 1 en su página (los bloques !!!
    // con #, cada tipo con su contador, fuera de las vallas de código y de otros bloques; las leyendas nativas)
    function sangriaDe(l) { return /^[ \t]*/.exec(l)[0].replace(/\t/g, '    ').length; }
    function etiquetasDe(lineas) {
        var cont = {}, nat = {}, r = {}, valla = null, pestanas = -1;
        lineas.forEach(function (l, i) {
            var m = RE_VALLA.exec(l);
            if (m) {
                if (valla === null) { valla = m[1]; }
                else if (m[1].charAt(0) === valla.charAt(0) && RE_SOLO_VALLA.test(l)) { valla = null; }
                return;
            }
            if (valla !== null || !l.trim()) { return; }
            var s = sangriaDe(l);
            if (/^[ \t]*:::tabs\b/.test(l)) { pestanas = s; return; }
            if (pestanas >= 0 && s <= pestanas && !/^[ \t]*:::tab\b/.test(l)) { pestanas = -1; }
            var b = (s === 0 || pestanas >= 0) ? RE_BLOQUE.exec(l.replace(/^[ \t]+/, '')) : null;
            if (b) {
                var tipo = b[1].toLowerCase();
                tipo = ALIAS_BLOQUES[tipo] || tipo;
                cont[tipo] = (cont[tipo] || 0) + 1;
                if (b[2]) { r[b[2]] = {tipo: tipo, numero: String(cont[tipo]), linea: i}; }
                return;
            }
            fueraDeCodigo(l, function (x) {
                x.replace(RE_NATIVA, function (todo, previo, tipoNat, et) {
                    var tp = tipoNat.toLowerCase();
                    nat[tp] = (nat[tp] || 0) + 1;
                    r[et] = {tipo: tp, palabra: tipoNat, numero: String(nat[tp]), nativa: true, linea: i,
                             ancla: tp + '_' + anclaMarkdeep(et)};
                    return todo;
                });
                return x;
            });
        });
        return r;
    }
    // Las líneas del trozo: el bloque con su cuerpo sangrado; la figura (su línea); la tabla con sus filas; el
    // listado o el diagrama con su valla de código
    function trozoDe(f, e) {
        var L = f.lineas, i = e.linea, fin, k;
        if (!e.nativa) {
            var s0 = sangriaDe(L[i]);
            fin = i + 1;
            while (fin < L.length && (!L[fin].trim() || sangriaDe(L[fin]) > s0)) { fin++; }
            while (fin > i + 1 && !L[fin - 1].trim()) { fin--; }
            return L.slice(i, fin);
        }
        if (/^(figura|figure)$/.test(e.tipo)) { return [L[i]]; }
        if (/^(tabla|table)$/.test(e.tipo)) {
            var ini = i;
            while (ini > 0 && /^[ \t]*\|/.test(L[ini - 1])) { ini--; }
            fin = i + 1;
            while (fin < L.length && /^[ \t]*\|/.test(L[fin])) { fin++; }
            return L.slice(ini, fin);
        }
        var j = i + 1;
        while (j < L.length && !L[j].trim()) { j++; }
        var m = RE_VALLA.exec(L[j] || '');
        if (m) {
            for (k = j + 1; k < L.length; k++) {
                if (RE_SOLO_VALLA.test(L[k]) && L[k].trim().charAt(0) === m[1].charAt(0)) { break; }
            }
            return L.slice(i, k + 1);
        }
        j = i - 1;
        while (j >= 0 && !L[j].trim()) { j--; }
        if (j > 0 && RE_SOLO_VALLA.test(L[j])) {
            for (k = j - 1; k >= 0 && !RE_VALLA.test(L[k]); k--) { /* hasta la valla que abre */ }
            if (k >= 0) { return L.slice(k, i + 1); }
        }
        return [L[i]];
    }
    // Las rutas relativas de lo traído de otro capítulo, desde esta página (las imágenes, los enlaces, las anclas)
    function rutasDesde(linea, cap) {
        var base = cap ? '../' + cap + '/' : '';
        return fueraDeCodigo(linea, function (x) {          // (no en el `código`: ahí son ejemplos)
            return x
                .replace(/\]\(#/g, '](' + rutaDe(cap) + '#')
                .replace(/(\]\(|\b(?:src|data-src|href)=")(?!#|[a-z][a-z0-9+.-]*:|\/|\.\.\/)/gi, function (todo, antes) {
                    return antes + base;
                });
        });
    }
    function traer(sangria, cap, etiqueta) {
        var f = fuente(cap), e = f && f.etiquetas[etiqueta];
        if (!e) {
            console.warn('markdeep-plus: no encuentro #' + etiqueta + ' en ' + rutaDe(cap));
            return sangria + '<span class="mdplus-error" style="color:#d00;font-weight:bold">??' +
                   escapar((cap ? cap : '') + '#' + etiqueta) + '</span>';
        }
        var lineas = trozoDe(f, e);
        var quitar = sangriaDe(lineas[0]);
        lineas = lineas.map(function (l) {
            var x = l.replace(/\t/g, '    ');
            x = x.slice(Math.min(quitar, sangriaDe(x)));
            // (un bloque ejecutable llega sin «live», coloreado: sus resultados guardados van por su orden en la página
            // que se escribe —guardar_resultados.jl no ve lo traído— y uno de más los descolocaría)
            x = x.replace(/^((?:~{3,}|`{3,})[ \t]*[^ \t]+)[ \t]+live\b.*$/i, '$1');
            // (las citas a otras etiquetas, al capítulo de donde viene, si en esta página no están)
            x.replace(RE_REF, function (todo, al, et) { if (!origen.hasOwnProperty(et)) { origen[et] = cap; } return todo; });
            return (x ? sangria + rutasDesde(x, cap) : x);
        });
        if (e.nativa) {
            // (la leyenda, con su número del capítulo y sin etiqueta: markdeep no la numera de nuevo)
            var re = new RegExp('(' + e.palabra + ')\\s+\\[' + etiqueta.replace(/[-]/g, '\\-') + '\\]:\\s*');
            lineas = lineas.map(function (l) { return l.replace(re, '**$1 ' + e.numero + '.** '); });
        } else {
            fijos[etiqueta] = e.numero;
        }
        return lineas.join('\n');
    }
    (function traerTrozos() {
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf('[[>') < 0) { return; }
            var lineas = texto.split('\n'), valla = null, cambio = false;
            for (var i = 0; i < lineas.length; i++) {
                var v = RE_VALLA.exec(lineas[i]);
                if (v) {
                    if (valla === null) { valla = v[1]; }
                    else if (v[1].charAt(0) === valla.charAt(0) && RE_SOLO_VALLA.test(lineas[i])) { valla = null; }
                    continue;
                }
                var m = valla === null && RE_TRAER.exec(lineas[i]);
                if (m) { lineas[i] = traer(m[1], m[2], m[3]); cambio = true; }
            }
            if (cambio) { nodo.nodeValue = lineas.join('\n'); }
        });
    })();
    // La cita a una etiqueta que no está en esta página: la de su capítulo, con un enlace a ella (o null)
    function citaDeFuera(etiqueta, almohadillas) {
        var cap = origen.hasOwnProperty(etiqueta) ? origen[etiqueta] : '';
        if (!cap && /(^|\/)index\.html?$/.test(location.pathname.replace(/\/$/, '/index.html'))) { return null; }  // (es la propia página)
        var f = fuente(cap), e = f && f.etiquetas[etiqueta];
        if (!e) { return null; }
        var nombre = e.nativa ? e.palabra.charAt(0).toUpperCase() + e.palabra.slice(1) : nombreDe(e.tipo);
        var texto = almohadillas === '##' ? e.numero : nombre + ' ' + e.numero;
        return '<a class="mdplus-ref mdplus-ref-fuera" href="' + escapar(rutaDe(cap) + '#' + (e.nativa ? e.ancla : 'mdp-' + etiqueta)) +
               '">' + texto + '</a>';
    }

    // ---------- Pasada A: los tipos de bloque en inglés, al de siempre ----------
    recorrer(function (linea, alInicio) {
        return !alInicio ? linea : linea.replace(/^([ \t]*!!![ \t]*)([A-Za-z][\w-]*)/, function (todo, antes, tipo) {
            var canonico = ALIAS_BLOQUES[tipo.toLowerCase()];
            return canonico ? antes + canonico : todo;
        });
    });

    // ---------- Pasada P: las PIEZAS INTERACTIVAS (PLAN.md §10.9; md/piezas.js) y las pausas de una presentación ----------
    // Una línea sola `:::pieza nombre k=v …` (en inglés, `:::widget`) pasa a ser, con su misma sangría (vale dentro de
    // un bloque !!! o de una pestaña), <div class="pieza" data-pieza="nombre" data-p="…">: los parámetros, en base64,
    // para que markdeep no toque sus fórmulas (`*`, `^`, `_`). Las monta md/piezas.js tras dibujar la página.
    (function piezas() {
        var RE_PIEZA = /^([ \t]*):::(?:pieza|widget)[ \t]+([A-Za-z_À-ɏ][\wÀ-ɏ-]*)(.*)$/;
        var valla = null, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf(':::') < 0 && texto.indexOf('. . .') < 0 && texto.indexOf('~') < 0 && texto.indexOf('`') < 0) {
                if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
                return;
            }
            var lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                if (!((i > 0) || inicioDeLinea)) { continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && (m = RE_PIEZA.exec(linea))) {
                    var p = btoa(unescape(encodeURIComponent(m[3].trim())));
                    lineas[i] = m[1] + '<div class="pieza" data-pieza="' + escapar(m[2]) + '" data-p="' + p + '"></div>';
                } else if (valla === null && /^[ \t]*\. \. \.[ \t]*$/.test(linea)) {
                    // (una PAUSA de una presentación, «. . .» —como en pandoc—: lo que sigue aparece al avanzar;
                    //  md/presentacion.js. En un capítulo no se ve)
                    lineas[i] = linea.replace(/\. \. \./, '<div class="pres-pausa"></div>');
                }
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0: entorno de pestañas ----------
    //   :::tabs
    //      :::tab:Título 1
    //         contenido (markdown, sangrado)
    //      :::tab:Título 2
    //         contenido
    // Produce el mismo HTML que la antigua versión modificada de markdeep 1.18:
    //   <div class="tabs"> (input radio + label + div.tab-content) por pestaña </div>
    // El estilo está en newsmag2.css (.md .tabs). El bloque puede ir SANGRADO, dentro de un
    // bloque !!! (un ejemplo, un ejercicio): su sangría, la de `:::tabs`, es la BASE, y el bloque
    // de pestañas termina en la primera línea no vacía con menos de base + 3 espacios de sangría.
    // El contenido se desangra hasta la base (en la columna 0 si `:::tabs` lo está), para que
    // markdeep lo trate como texto normal del bloque en que está (y los !!! de dentro se numeren
    // igual); el HTML que se escribe lleva también la base delante, para seguir dentro del bloque.
    (function pestanas() {
        var grupo = 0, indice = 0;
        var enPestanas = false, enPestana = false, sangria = null, base = '';
        var valla = null, inicioDeLinea = true, ultimoNodo = null;
        var RE_INICIO = /^([ \t]*):::tabs(?:[ \t]+(sincronizadas|synced))?[ \t]*$/;   // (en inglés, synced)

        function conBase(html) {
            return html.split('\n').map(function (l) { return l === '' ? '' : base + l; }).join('\n');
        }
        function cierre() {
            var s = conBase((enPestana ? '</div>\n' : '') + '</div>') + '\n\n';
            enPestanas = false; enPestana = false; sangria = null;
            return s;
        }
        function abrir(m) {
            grupo++; indice = 0; enPestanas = true; base = m[1];
            return base + '<div class="tabs' + (m[2] ? ' sincronizadas' : '') + '">';
        }

        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (!enPestanas && texto.indexOf(':::tabs') < 0) {
                // Seguir la pista de las vallas de código para no confundir ejemplos
                texto.split('\n').forEach(function (l, i) {
                    if ((i > 0 || inicioDeLinea) && RE_VALLA.test(l)) { valla = valla ? null : l; }
                });
                if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
                return;
            }
            var lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i], m;
                if (!((i > 0) || inicioDeLinea)) { continue; }   // continúa tras una etiqueta HTML
                if (!enPestanas) {
                    if (RE_VALLA.test(linea)) { valla = valla ? null : linea; continue; }
                    if (valla === null && (m = RE_INICIO.exec(linea))) { lineas[i] = abrir(m); }
                    continue;
                }
                var t = /^[ \t]*:::tab:(.*)$/.exec(linea);
                if (t) {
                    var id = 'mdptabs' + grupo + '-' + indice;
                    lineas[i] = conBase((enPestana ? '</div>\n' : '') +
                        '<input type="radio" name="mdptabs' + grupo + '" id="' + id + '"' +
                        (indice === 0 ? ' checked' : '') + ' />\n' +
                        // (solo se quitan espacios y tabuladores: los &nbsp; de relleno se conservan)
                        '<label for="' + id + '"> **' + t[1].replace(/^[ \t]+|[ \t]+$/g, '') + '** </label>\n' +
                        '<div class="tab-content" id="' + id + '-content">');
                    indice++; enPestana = true; sangria = null;
                    continue;
                }
                var blancos = /^[ \t]*/.exec(linea)[0].length;
                var vacia = linea.trim() === '' && i < lineas.length - 1;  // la última puede preceder a una etiqueta
                if (vacia) { lineas[i] = ''; continue; }
                if (blancos < base.length + 3 && linea.trim() !== '') {
                    lineas[i] = cierre() + linea;
                    if ((m = RE_INICIO.exec(linea))) {               // otro bloque justo después
                        lineas[i] = lineas[i].slice(0, lineas[i].length - linea.length) + abrir(m);
                    }
                    continue;
                }
                if (sangria === null && linea.trim() !== '') { sangria = blancos; }
                lineas[i] = base + linea.slice(Math.min(blancos, sangria === null ? blancos : sangria));
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
            ultimoNodo = nodo;
        });
        if (enPestanas && ultimoNodo) { ultimoNodo.nodeValue += '\n' + cierre(); }
    })();

    // ---------- Pasada 0 bis: que markdeep no confunda párrafos con un calendario ----------
    // Markdeep convierte en «schedule» (lista de fechas + calendario) dos o más párrafos
    // seguidos cuya primera línea lleva un año y, más adelante, dos puntos y un espacio
    // («…en 2020 … [@x]: un único modelo…»), aunque solo sea texto. En esas líneas, el
    // espacio tras los primeros dos puntos pasa a ser &nbsp; (se ve igual) y markdeep ya
    // no las reconoce. Con markdeepPlusOptions.calendarios = true se respetan.
    if (!opciones.calendarios) (function sinCalendarios() {
        // El mismo patrón que markdeep 2.01 (y 1.x) usa para la línea de una fecha
        var RE_FECHA = /^((?:[^\|<>\s\-\+\*\d].*[12]\d{3}(?!\d).*?|(?:[12]\d{3}(?!\.).*\d.*?)|(?:\d{1,3}(?!\.).*[12]\d{3}(?!\d).*?)):)[ \t]+(?=[^ \t\n])/;
        var pares = function (s, c) { return s.split(c).length % 2 === 1; };   // ¿fuera de $…$ o `…`?
        var valla = null, anteriorVacia = true, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i], alInicio = (i > 0) || inicioDeLinea;
                if (!alInicio) { continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && anteriorVacia) {
                    var f = RE_FECHA.exec(linea);
                    if (f && pares(f[1], '$') && pares(f[1], '`')) {
                        lineas[i] = f[1] + '&nbsp;' + linea.slice(f[0].length);
                    }
                }
                anteriorVacia = /^[ \t]*$/.test(linea);
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0 bis b: citas de UNA sola línea ----------
    // Markdeep 2.01 solo reconoce una cita («> texto», sin sangrar) si tiene dos líneas o más; con una, deja el «>» a la
    // vista. Una línea así, sola en su párrafo, recibe detrás otra vacía, «>», que no se ve.
    (function citasDeUnaLinea() {
        var valla = null, anteriorVacia = true, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i], alInicio = (i > 0) || inicioDeLinea;
                if (!alInicio) { anteriorVacia = false; continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) && /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && anteriorVacia && /^>[ \t]*[^ \t>]/.test(linea) &&
                           i + 1 < lineas.length && /^[ \t]*$/.test(lineas[i + 1])) {
                    lineas[i] = linea + '\n>';
                }
                anteriorVacia = /^[ \t]*$/.test(linea);
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0 ter: filas de imágenes que bloquearían la página ----------
    // Markdeep mira si cada línea es SOLO imágenes con una expresión regular que exige leyendas
    // de 100 caracteres como mucho y sin «]». Una leyenda de figura citable («Figura [x]: …») o
    // larga la hace fallar, pero antes prueba todas las maneras de repartir cada ruta entre sus
    // partes: el tiempo se multiplica por ~20 con cada imagen (con ocho, la página se quedaba
    // minuto y medio sin responder). En esas líneas (que markdeep dejaría igualmente como un
    // párrafo, y la pasada de las figuras de más abajo junta en una fila), un espacio de anchura
    // cero al principio hace que la expresión las descarte al instante.
    (function filasDeImagenes() {
        var IMAGEN = /[ \t]*!\[((?:[^\[\]\n]|\[[^\[\]\n]*\])*)\]\(([^)\n]*)\)/y;
        var bloquearia = function (linea) {
            var n = 0, mala = false, fin = 0;
            IMAGEN.lastIndex = 0;
            for (var m; (m = IMAGEN.exec(linea)); n++) {          // (al fallar, lastIndex vuelve a 0: fin guarda dónde iba)
                fin = IMAGEN.lastIndex;
                if (m[1].length > 100 || m[1].indexOf(']') >= 0) { mala = true; }
            }
            return n >= 2 && mala && /^[ \t]*$/.test(linea.slice(fin));
        };
        var valla = null, inicioDeLinea = true;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                if (!((i > 0) || inicioDeLinea)) { continue; }
                var m = RE_VALLA.exec(linea);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) &&
                             /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) { valla = null; }
                } else if (valla === null && /^[ \t]*!\[/.test(linea) && bloquearia(linea)) {
                    lineas[i] = '​' + linea;
                }
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // ---------- Pasada 0 quater: el LENGUAJE de los bloques ejecutables ----------
    // Markdeep usa la primera palabra de la valla (`~~~~ Python live`) para colorear el código y la
    // descarta: el bloque queda como <div class="live"> sea del lenguaje que sea. Se añade a la
    // valla una clase más con el lenguaje, `lenguaje-python`, que lee md/ejecutable.js. Solo en las
    // vallas que abren un bloque (no en las que se MUESTRAN dentro de otro, como un ~~~~none).
    // Tras un EJERCICIO (`~~~~ Julia live ejercicio`), sus bloques de pruebas y de solución (`~~~~ Julia pruebas`,
    // `~~~~ Julia solucion`; en inglés, exercise, tests y solution) llevan la clase `ejercicio-pruebas` o
    // `ejercicio-solucion`: no se ven (md/newsmag2.css) y los usa md/ejercicios.js (como Julia/Servidor/src/bloques.jl).
    (function lenguajeDeLosBloques() {
        var RE_LIVE = /^([ \t]*(?:~{3,}|`{3,})[ \t]*)([A-Za-z][\w+#.-]*)((?:[ \t]+[\w-]+)*)[ \t]*$/;
        var valla = null, inicioDeLinea = true, trasEjercicio = false;
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue, lineas = texto.split('\n');
            for (var i = 0; i < lineas.length; i++) {
                var linea = lineas[i];
                if (!((i > 0) || inicioDeLinea)) { continue; }
                var m = RE_VALLA.exec(linea);
                if (!m) { continue; }
                if (valla === null) {
                    valla = m[1];
                    var b = RE_LIVE.exec(linea);
                    var vivo = b && /(^|[ \t])live([ \t]|$)/i.test(b[3]);
                    if (vivo && !/(^|[ \t])lenguaje-/.test(b[3])) {
                        lineas[i] = b[1] + b[2] + b[3] + ' lenguaje-' + b[2].toLowerCase().replace(/[^a-z0-9]/g, '');
                    }
                    var parte = !b || vivo ? null : /(^|[ \t])(pruebas|tests)([ \t]|$)/i.test(b[3]) ? 'pruebas'
                              : /(^|[ \t])(solucion|solution)([ \t]|$)/i.test(b[3]) ? 'solucion' : null;
                    if (parte && trasEjercicio && !/(^|[ \t])ejercicio-/.test(b[3])) {
                        lineas[i] = b[1] + b[2] + b[3] + ' ejercicio-' + parte;
                    }
                    trasEjercicio = vivo ? /(^|[ \t])(ejercicio|exercise)([ \t]|$)/i.test(b[3]) : !!(parte && trasEjercicio);
                } else if (m[1].charAt(0) === valla.charAt(0) && /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(linea)) {
                    valla = null;
                }
            }
            var nuevo = lineas.join('\n');
            if (nuevo !== texto) { nodo.nodeValue = nuevo; }
            if (texto.length) { inicioDeLinea = texto.charAt(texto.length - 1) === '\n'; }
        });
    })();

    // Llamada a una nota al margen: el número, con el identificador de la nota para colocarla
    // a su altura (ver colocarNotas, al final de este fichero)
    function llamada(id, numero) {
        return '<sup class="nota-llamada" data-nota="' + id + '">' + numero + '</sup>';
    }
    // Título de una nota: su número y una marca con su identificador
    function tituloNota(id, numero) {
        return numero + '<span class="nota-id" data-nota="' + id + '"></span>';
    }

    // Notas en línea: "texto ^[contenido de la nota] texto". Se cambian por la llamada y la nota
    // se escribe como bloque !!!side al acabar el párrafo (así markdeep procesa su contenido:
    // fórmulas, enlaces...). Corchetes equilibrados: ^[ver [1]] funciona. El `código en línea` no
    // cuenta (ni abre una nota ni sus corchetes cierran nada: ^[se escribe entre `^[` y `]`] funciona),
    // y una nota puede ocupar varias líneas del párrafo (unirNotasPartidas, antes de la pasada 1).
    function finDeCodigo(s, p) {        // posición tras el `código` que empieza en p (o tras sus `, si no se cierra)
        var n = /^`+/.exec(s.slice(p))[0].length;
        var k = s.indexOf(s.substr(p, n), p + n);
        return k < 0 ? p + n : k + n;
    }
    function cierreDeNota(s, k) {       // posición del ] que cierra el [ de s[k], o -1
        var nivel = 0;
        for (var j = k; j < s.length; ) {
            var c = s.charAt(j);
            if (c === '`') { j = finDeCodigo(s, j); continue; }
            if (c === '[') { nivel++; }
            else if (c === ']') { nivel--; if (nivel === 0) { return j; } }
            j++;
        }
        return -1;
    }
    // Recorre las notas de s fuera del código: alNota(k, j) con k en «^[» y j en su «]» (j = -1: sin cerrar)
    function cadaNota(s, alNota) {
        for (var p = 0; p < s.length; ) {
            var c = s.charAt(p);
            if (c === '`') { p = finDeCodigo(s, p); continue; }
            if (c === '^' && s.charAt(p + 1) === '[') {
                var j = cierreDeNota(s, p + 1);
                alNota(p, j);
                if (j < 0) { return; }
                p = j + 1;
                continue;
            }
            p++;
        }
    }
    function notasEnLinea(s, enBloque) {
        var salida = '', i = 0;
        cadaNota(s, function (k, j) {
            if (j < 0) { return; }                                // sin cerrar: se deja tal cual
            var contenido = s.slice(k + 2, j).trim();
            contadores.side = (contadores.side || 0) + 1;
            var numero = textoNumero(contadores.side);
            idNota++;
            // (siempre en la columna 0: markdeep no admite un bloque dentro de otro)
            notasPendientes.push({ enBloque: enBloque,
                                   texto: '!!!side:' + tituloNota(idNota, numero) + '\n   ' + contenido });
            salida += s.slice(i, k).replace(/[ \t]+$/, '') + llamada(idNota, numero);
            i = j + 1;
        });
        return salida + s.slice(i);
    }
    // Una nota que no se cierra en su línea sigue en las siguientes del mismo párrafo: se juntan en una (con un
    // espacio), para que la pasada 1, que va línea a línea, la vea entera. Fuera de las vallas de código.
    function sinCerrar(s) {
        var abierta = false;
        cadaNota(s, function (k, j) { if (j < 0) { abierta = true; } });
        return abierta;
    }
    (function unirNotasPartidas() {
        nodos.forEach(function (nodo) {
            var texto = nodo.nodeValue;
            if (texto.indexOf('^[') < 0) { return; }
            var lineas = texto.split('\n'), valla = null, cambio = false;
            for (var i = 0; i < lineas.length; i++) {
                var m = RE_VALLA.exec(lineas[i]);
                if (m) {
                    if (valla === null) { valla = m[1]; }
                    else if (m[1].charAt(0) === valla.charAt(0) && /^[ \t]*(~{3,}|`{3,})[ \t]*$/.test(lineas[i])) { valla = null; }
                    continue;
                }
                if (valla !== null || lineas[i].indexOf('^[') < 0) { continue; }
                // (hasta 30 líneas; nunca más allá de una línea vacía o una valla)
                for (var n = 0; n < 30 && sinCerrar(lineas[i]) && i + 1 < lineas.length &&
                                lineas[i + 1].trim() !== '' && !RE_VALLA.test(lineas[i + 1]); n++) {
                    lineas[i] = lineas[i].replace(/[ \t]+$/, '') + ' ' + lineas[i + 1].replace(/^[ \t]+/, '');
                    lineas.splice(i + 1, 1);
                    cambio = true;
                }
            }
            if (cambio) { nodo.nodeValue = lineas.join('\n'); }
        });
    })();
    function soltarNotas() {
        var s = notasPendientes.map(function (n) { return n.texto; }).join('\n\n');
        notasPendientes = [];
        return s;
    }
    var RE_LISTA = /^[ \t]*([*+-]|\d+[.)])[ \t]/;

    // La llamada $^#$: a la última nota al margen (!!!side) que se ha escrito antes
    function llamadaUltima() {
        if (ultimaNota === null) {
            console.warn('markdeep-plus: $^#$ sin ninguna nota al margen anterior');
            return '$^{?}$';
        }
        return llamada(ultimaNotaId, ultimaNota);
    }

    // Pasada 1
    recorrer(function (linea, alInicio) {
        // Las notas en línea pendientes se escriben como bloque al acabar su párrafo (línea vacía, o
        // lo que empieza otra cosa: un título, un bloque !!!, una valla de código o una lista; NO la
        // línea siguiente del mismo párrafo, que lo partiría: «…la etiqueta ^[nota]. Usando esta⏎misma
        // ventana…», el texto de un párrafo escrito en varias líneas, como el que viene de LaTeX);
        // las de un párrafo sangrado (dentro de un bloque !!!) o de una lista, al acabar el bloque
        // o la lista (primera línea sin sangría que no es de la lista), para no partirlos.
        var antes = '';
        if (notasPendientes.length && alInicio) {
            var vacia = linea.trim() === '';
            var sinSangria = !vacia && !/^[ \t]/.test(linea);
            var esLista = RE_LISTA.test(linea);
            var otraCosa = esLista || RE_TITULO.test(linea) || /^[ \t]*!!!/.test(linea) || RE_VALLA.test(linea);
            var listas = function (n) {      // ¿ya ha terminado el párrafo, bloque o lista de la nota?
                if (!n.enBloque) { return vacia || otraCosa; }
                if (n.enBloque === 'lista') { return sinSangria && !esLista; }
                return sinSangria;           // bloque sangrado: termina con cualquier línea sin sangría
            };
            if (notasPendientes.every(listas)) {
                if (vacia) { return linea + '\n' + soltarNotas() + '\n'; }
                antes = soltarNotas() + '\n\n';
            }
        }
        if (alInicio) {
            var tit = RE_TITULO.exec(linea);
            if (tit) {
                var nivel = tit[1].length;
                seccion[nivel]++;
                for (var j = nivel + 1; j < seccion.length; j++) { seccion[j] = 0; }
                if (opciones.reiniciar && nivel <= opciones.reiniciar) { contadores = {}; }
                // (una sección AVANZADA, «## Título {avanzado}» —PLAN.md §4—: la marca sale del texto y queda un <span>
                // VACÍO, que no cambia el ancla —como la llamada de una nota—; la etiqueta la pone el CSS, con ::after,
                // así que tampoco entra en el texto que leen el índice, las anclas o el mapa)
                // (una diapositiva PASO A PASO, «## Título {pasos}»: igual, un <span> vacío que lee md/presentacion.js)
                if (RE_PASOS.test(linea)) {
                    linea = linea.replace(RE_PASOS, '') + ' <span class="pres-pasos"></span>';
                }
                if (RE_AVANZADO.test(linea)) {
                    linea = linea.replace(RE_AVANZADO, '') +
                            ' <span class="nivel-avanzado" title="' + escapar(t('Sección avanzada: se puede dejar para una segunda lectura')) + '"></span>';
                }
                // (una nota en el título de una sección, «## Título ^[nota]», como en el texto: la llamada en el
                // título y la nota al margen, a su altura. La llamada, vacía: markdeep hace el ancla de la sección con
                // el texto del título, y con el número dentro cambiaba («…objetivo1…»); lo pone llamadasDeTitulos, al
                // acabar, solo en el título, no en los índices que lo copian)
                if (linea.indexOf('^[') >= 0) {
                    linea = notasEnLinea(linea, false).replace(/(<sup class="nota-llamada" data-nota="\d+")>([^<]*)<\/sup>/g,
                                                               '$1 data-numero="$2"></sup>');
                }
                return antes + linea;
            }
            // Una demostración sin título («!!!demo» o «!!!demo:»): «Demostración.», en negrita, como en los libros
            // (sin él, markdeep no pone la línea del título)
            var d = RE_DEMO.exec(linea);
            if (d) {
                return antes + d[1] + '!!!' + d[2] + ':<span class="bloque-etiqueta">' + nombreDe('demo') + '</span>';
            }
            var b = RE_BLOQUE.exec(linea);
            if (b) {
                var tipoOriginal = b[1], tipo = tipoOriginal.toLowerCase();
                var etiqueta = b[2], resto = b[3];
                // (un bloque TRAÍDO de su capítulo, [[> #etiqueta]], lleva su número de allí y no cuenta aquí)
                var fijo = etiqueta && fijos.hasOwnProperty(etiqueta);
                if (!fijo) { contadores[tipo] = (contadores[tipo] || 0) + 1; }
                var numero = fijo ? fijos[etiqueta] : textoNumero(contadores[tipo]);
                var ancla = '';
                var id = null;
                if (tipo === 'side') { id = ++idNota; }
                if (etiqueta) {
                    if (etiquetas[etiqueta]) {
                        console.warn('markdeep-plus: etiqueta repetida #' + etiqueta);
                    }
                    etiquetas[etiqueta] = { tipo: tipo, numero: numero, id: id };
                    ancla = '<a class="mdplus-ancla" id="mdp-' + escapar(etiqueta) + '"></a>';
                }
                // Las notas del TÍTULO de un bloque («!!!ejercicio:# Logaritmos ^[nota]», o la llamada $^#$ de un
                // !!!side anterior), como las del texto: la llamada en el título y la nota en línea, al margen, al
                // acabar el bloque (como las de su cuerpo sangrado). No en el título de una nota (!!!side).
                if (resto && tipo !== 'side') {
                    resto = fueraDeCodigo(resto, function (s) { return s.replace(RE_NOTA_ULT, llamadaUltima); });
                    if (resto.indexOf('^[') >= 0) { resto = notasEnLinea(resto, 'sangria'); }
                }
                var titulo;
                if (tipo === 'side') {
                    ultimaNota = numero;
                    ultimaNotaId = id;
                    titulo = tituloNota(id, numero);
                } else if (FORMALES.hasOwnProperty(tipo)) {
                    // Enunciados formales, al estilo de los libros: «Definición 4 (Satisfactibilidad).»
                    // (el número en negrita y el nombre entre paréntesis; el punto lo pone el CSS)
                    titulo = '<span class="bloque-etiqueta">' + nombreDe(tipo) + ' ' + numero + '</span>' +
                             (resto ? ' <span class="bloque-nombre">(' + resto + ')</span>' : '');
                } else {
                    titulo = nombreDe(tipo) + ' ' + numero + (resto ? ': ' + resto : '');
                }
                return antes + '!!!' + tipoOriginal + ':' + titulo + ancla;
            }
        }
        var enBloque = !alInicio ? false : RE_LISTA.test(linea) ? 'lista' : /^[ \t]/.test(linea) ? 'sangria' : false;
        var hecha = fueraDeCodigo(linea, function (s) {
            s.replace(RE_NATIVA, function (todo, previo, tipoNat, etiqueta) {
                var tipo = tipoNat.toLowerCase();
                var n = contadoresNativos[tipo] = (contadoresNativos[tipo] || 0) + 1;
                if (etiquetas[etiqueta]) {
                    console.warn('markdeep-plus: etiqueta repetida #' + etiqueta);
                }
                etiquetas[etiqueta] = {
                    tipo: tipo, numero: String(n), nativa: true,
                    // mismo nombre de ancla que genera markdeep (su función mangle: quita lo que no es letra,
                    // cifra o «_», como los guiones de «fig-uno», y los artículos ingleses sueltos)
                    ancla: tipo + '_' + anclaMarkdeep(etiqueta)
                };
                return todo;
            });
            return s.replace(RE_NOTA_ULT, llamadaUltima);
        });
        // (las notas en línea, sobre la línea entera: su contenido puede llevar `código`)
        return antes + (hecha.indexOf('^[') < 0 ? hecha : notasEnLinea(hecha, enBloque));
    });
    // Notas en línea del último párrafo de la página
    if (notasPendientes.length && nodos.length) {
        nodos[nodos.length - 1].nodeValue += '\n\n' + soltarNotas() + '\n';
    }
    // Una línea en blanco al final: markdeep hace flotar a la derecha una imagen que acaba la página sin ella detrás
    // (la última figura de un capítulo, la de la última diapositiva de una presentación)
    if (nodos.length) { nodos[nodos.length - 1].nodeValue += '\n\n'; }

    // Pasada 2
    function error(etiqueta) {
        console.warn('markdeep-plus: etiqueta desconocida #' + etiqueta);
        return '<span class="mdplus-error" style="color:#d00;font-weight:bold">??' + escapar(etiqueta) + '</span>';
    }
    // Citas bibliográficas: [@a, loc; @b] (entre paréntesis) y {@a, loc} (en el texto). Se marcan con la lista
    // «clave|localizador;…» y las rellena md/referencias.js (que tiene el registro). Lo que se ve si no se rellena
    // (sin JavaScript, o una clave que no existe) es la propia clave.
    var RE_CITA = /\[@([^\]\n]+)\]|\{@([^}\n]+)\}/g;
    function cita(todo, entreCorchetes, enTexto) {
        var partes = (entreCorchetes || enTexto).split(';').map(function (t) {
            var coma = t.indexOf(',');
            var clave = (coma < 0 ? t : t.slice(0, coma)).trim().replace(/^@/, '');
            var loc = coma < 0 ? '' : t.slice(coma + 1).trim();
            return { clave: clave, loc: loc };
        }).filter(function (p) { return /^[a-z][a-z0-9_-]*$/.test(p.clave); });
        if (!partes.length) { return todo; }
        var datos = partes.map(function (p) { return p.clave + '|' + p.loc.replace(/[|;"<>]/g, ''); }).join(';');
        return '<span class="cita" data-cita="' + escapar(datos) + '" data-forma="' + (enTexto ? 'texto' : 'parentesis') +
               '">' + escapar(partes.map(function (p) { return p.clave; }).join('; ')) + '</span>';
    }

    recorrer(function (linea) {
        return fueraDeCodigo(linea, function (s) {
            s = s.replace(RE_CITA, cita);
            s = s.replace(RE_NOTA_ETIQ, function (todo, etiqueta) {
                var e = etiquetas[etiqueta];
                if (!e) { return error(etiqueta); }
                return e.id ? llamada(e.id, e.numero) : '$^{' + e.numero + '}$';
            });
            return s.replace(RE_REF, function (todo, almohadillas, etiqueta) {
                var e = etiquetas[etiqueta];
                if (!e) { return citaDeFuera(etiqueta, almohadillas) || error(etiqueta); }
                if (e.nativa) {
                    // [[#x]]: se deja a markdeep ("Listado [x]" → "Listado 3", con enlace)
                    if (almohadillas === '#') {
                        return e.tipo.charAt(0).toUpperCase() + e.tipo.slice(1) + ' [' + etiqueta + ']';
                    }
                    return '<a class="mdplus-ref" href="#' + escapar(e.ancla) + '">' + e.numero + '</a>';
                }
                var texto = (almohadillas === '##' || e.tipo === 'side') ? e.numero
                                                                         : nombreDe(e.tipo) + ' ' + e.numero;
                return '<a class="mdplus-ref" href="#mdp-' + escapar(etiqueta) + '">' + texto + '</a>';
            });
        });
    });

    // Disponible para depurar desde la consola del navegador
    window.markdeepPlus = { etiquetas: etiquetas };
}

// ---------- Cuándo se ejecuta ----------
// Markdeep 1: este script va al final del <body>, justo antes de markdeep,
//   así que el texto ya está cargado y se procesa en el acto.
// Markdeep 2: el script va en la primera línea (antes de markdeep2.min.js) y el
//   documento llega después, dentro de <plaintext>. Se procesa en DOMContentLoaded:
//   este manejador se registra antes que el de markdeep y por eso corre primero.
//   (preRenderCallback no sirve: markdeep 2.01 lee el texto antes de llamarlo.)
//   Y markdeep 2 no se carga hasta que esto ha acabado: tema.js deja su línea de activación en
//   window.libroCargarMarkdeep, y se llama aquí (antes se cargaba asíncrono desde el principio, y si llegaba del caché
//   justo después de leerse el documento dibujaba la página antes que esto: pestañas, notas y piezas en crudo; pasaba
//   al recargar las páginas de un códice en inglés, 18-12-2026). Sin tema.js (markdeep 2 en su propia línea), nada.
var hecho = false;
function ejecutar() {
    if (hecho) { return; }
    hecho = true;
    try {
        var p = document.getElementsByTagName('plaintext')[0];
        if (p) { p.normalize(); }   // el navegador puede trocear textos largos en varios nodos
        procesar();
    } finally {
        if (window.libroCargarMarkdeep) { window.libroCargarMarkdeep(); }
    }
}
if (window.libroScripts) { window.libroScripts.then(ejecutar); }     // (cuando están todos y se ha leído el texto: tema.js)
else if (document.readyState !== 'loading') { ejecutar(); }
else { document.addEventListener('DOMContentLoaded', ejecutar); }

// ---------- Enlaces desde otra página a un sitio de esta (pagina.html#mdp-etiqueta, pagina.html#seccion) ----------
// El sitio no existe hasta que markdeep dibuja la página, así que el navegador no puede saltar a él al cargarla: se hace
// al terminar el dibujo. Y lo de antes sigue creciendo después (las fórmulas, las imágenes, las salidas): cada vez que
// cambia la altura de la página, se vuelve a él, hasta que el lector toca algo o pasan 12 segundos. Vale para un bloque
// numerado, para cualquier otro id escrito en la página (<a id="..."></a>) y para las secciones (markdeep salta a ellas,
// pero solo una vez: con muchas fórmulas delante, se quedaba más de una pantalla antes).
function irAlAncla() {
    var h = decodeURIComponent(location.hash.slice(1));
    if (!h) { return; }
    var sitio = function () {
        var e = document.getElementById(h);
        if (e) { return e.closest('.admonition') || e; }
        return Array.prototype.find.call(document.querySelectorAll('a.target[name]'), function (a) {
            var n = a.getAttribute('name');
            try { return n === h || decodeURIComponent(n) === h; } catch (x) { return false; }
        });
    };
    if (!sitio()) { return; }
    // (al recargar o al volver atrás, el navegador deja la página donde estaba el lector)
    var como = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (como && como.type !== 'navigate' && !document.getElementById(h)) { return; }
    var fin = false, mira = null, gestos = ['wheel', 'touchstart', 'mousedown', 'keydown', 'hashchange'];
    var ir = function () { var e = sitio(); if (e && !fin) { e.scrollIntoView(); } };
    var acabar = function () {
        fin = true;
        window.libroLlegando = false;
        if (mira) { mira.disconnect(); }
        gestos.forEach(function (g) { window.removeEventListener(g, acabar); });
    };
    gestos.forEach(function (g) { window.addEventListener(g, acabar, {passive: true}); });
    window.libroLlegando = true;                 // (la barra superior no reaparece mientras tanto: md/tema.js)
    ir();
    setTimeout(ir, 600);
    if (window.ResizeObserver) { mira = new ResizeObserver(ir); mira.observe(document.body); }
    setTimeout(acabar, 12000);
}
trasDibujar(irAlAncla);

// ---------- Notas al margen: cada una a la altura de su llamada ----------
// Con la columna de notas (pantallas anchas, ver newsmag2.css), cada nota (!!!side) sale del
// texto y se coloca con posición absoluta en esa columna, a la altura de la línea en la que está
// su llamada; si choca con la anterior, baja lo justo. Al no ocupar sitio en el texto, no empuja
// lo que viene después. Sin llamada, queda a la altura del sitio donde está escrita. Si la
// llamada no se ve (en una pestaña oculta), la nota tampoco. Se recoloca cuando cambia la altura
// del texto (fórmulas, imágenes, pestañas, salidas de los bloques ejecutables) o la ventana.
// En pantallas estrechas las notas vuelven a su sitio, dentro del texto.
// (solo en PANTALLA: al imprimir, las notas van dentro del texto, junto a su llamada)
var ANCHA = window.matchMedia ? window.matchMedia('screen and (min-width: 1101px)') : { matches: true };
var IMPRIMIENDO = false;
var SEPARACION_NOTAS = 8;   // px mínimos entre dos notas seguidas
var capaNotas = null, recolocando = false;

function notasDeLaPagina() {
    return Array.prototype.slice.call(document.querySelectorAll('.md .admonition.side'));
}

// Si la llamada (o el sitio) de una nota no se ve: sin caja (una pestaña oculta) o dentro de un
// desplegable cerrado (<details> sin abrir, fuera de su <summary>: Chrome le da caja aunque no se vea)
function noSeVe(e) {
    if (!e.getClientRects().length) { return true; }
    for (var d = e.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
        if (!d.open) {
            var resumen = d.querySelector(':scope > summary');
            if (!resumen || !resumen.contains(e)) { return true; }
        }
    }
    return false;
}

function colocarNotas() {
    var articulo = document.getElementById('article');
    if (!articulo) { return; }
    var notas = notasDeLaPagina();
    if (!notas.length) { return; }
    // Un hueco en el sitio de cada nota, para devolverla allí (o para colocar las que no tienen llamada)
    notas.forEach(function (n) {
        if (!n.hueco) {
            n.hueco = document.createElement('div');
            n.hueco.className = 'nota-hueco';
            n.parentNode.insertBefore(n.hueco, n);
            var marca = n.querySelector('.nota-id');
            n.idNota = marca ? marca.getAttribute('data-nota') : null;
        }
    });
    if (!ANCHA.matches || IMPRIMIENDO) {        // estrecha (o al imprimir): cada nota, en su sitio del texto
        notas.forEach(function (n) {
            if (n.classList.contains('nota-colocada')) {
                n.classList.remove('nota-colocada');
                n.style.top = ''; n.style.display = '';
                n.hueco.parentNode.insertBefore(n, n.hueco.nextSibling);
            }
        });
        articulo.style.minHeight = '';
        return;
    }
    if (!capaNotas || !capaNotas.isConnected) {
        capaNotas = document.createElement('div');
        capaNotas.className = 'capa-notas';
        articulo.appendChild(capaNotas);
    }
    var origen = articulo.getBoundingClientRect().top;
    // 1. La altura que querría cada nota: la de su llamada (o la de su sitio, si no tiene)
    var visibles = [];
    notas.forEach(function (n) {
        if (!n.classList.contains('nota-colocada')) {
            n.classList.add('nota-colocada');
            capaNotas.appendChild(n);
        }
        var llamada = n.idNota && document.querySelector('.nota-llamada[data-nota="' + n.idNota + '"]');
        var referencia = llamada || n.hueco;
        if (noSeVe(referencia)) { n.style.display = 'none'; return; }
        n.style.display = '';
        // la primera línea de la nota, a la altura de la línea de la llamada
        n.deseada = referencia.getBoundingClientRect().top - origen - (llamada ? 4 : 0);
        visibles.push(n);
    });
    // 2. De arriba abajo según esa altura (una llamada puede ir antes que la de una nota anterior):
    //    cada nota, en su sitio o, si choca con la de encima, justo debajo
    visibles.sort(function (a, b) { return a.deseada - b.deseada; });
    var abajo = -Infinity;
    visibles.forEach(function (n) {
        var y = Math.max(n.deseada, abajo + SEPARACION_NOTAS);
        n.style.top = Math.round(y) + 'px';
        abajo = y + n.offsetHeight;
    });
    // Si las últimas notas pasan del final del texto, el artículo crece para que no se corten
    var alto = abajo + 20;
    var actual = parseFloat(articulo.style.minHeight) || 0;
    if (alto > articulo.offsetHeight && Math.abs(alto - actual) > 1) { articulo.style.minHeight = alto + 'px'; }
}

function recolocarNotas() {
    if (recolocando) { return; }
    recolocando = true;
    requestAnimationFrame(function () { recolocando = false; colocarNotas(); });
}

function prepararNotas() {
    if (!notasDeLaPagina().length) { return; }
    colocarNotas();
    window.addEventListener('resize', recolocarNotas);
    // Al imprimir, las notas vuelven al texto (en el papel no hay columna de notas); después, al margen
    window.addEventListener('beforeprint', function () { IMPRIMIENDO = true; colocarNotas(); });
    window.addEventListener('afterprint', function () { IMPRIMIENDO = false; colocarNotas(); });
    if (ANCHA.addEventListener) { ANCHA.addEventListener('change', recolocarNotas); }
    document.addEventListener('change', recolocarNotas);      // pestañas (input radio)
    document.addEventListener('toggle', recolocarNotas, true); // desplegables (toggle no sube: en captura)
    window.addEventListener('load', recolocarNotas);           // imágenes
    if (window.ResizeObserver) {                               // fórmulas, salidas de los bloques...
        var articulo = document.getElementById('article');
        if (articulo) { new ResizeObserver(recolocarNotas).observe(articulo); }
    }
    if (window.MathJax && MathJax.startup && MathJax.startup.promise) {
        MathJax.startup.promise.then(recolocarNotas);
    }
    // Pasar el ratón por una llamada resalta su nota (y al revés)
    document.addEventListener('mouseover', function (e) {
        var l = e.target.closest && e.target.closest('.nota-llamada');
        var nota = e.target.closest && e.target.closest('.side');
        var id = l ? l.getAttribute('data-nota') : (nota && nota.idNota) || null;
        notasDeLaPagina().forEach(function (n) {
            n.classList.toggle('nota-resaltada', !!id && n.idNota === id);
        });
        document.querySelectorAll('.nota-llamada').forEach(function (ll) {
            ll.classList.toggle('llamada-resaltada', !!id && ll.getAttribute('data-nota') === id);
        });
    });
}
trasDibujar(prepararNotas);

// Las etiquetas de las leyendas, como en los libros: «Figura 2.» en lugar de «Figura 2:»
// (markdeep las escribe como <b>Figura&nbsp;2:</b> al principio de la leyenda)
trasDibujar(function () {
    document.querySelectorAll('.imagecaption > b:first-child, .tablecaption > b:first-child, .listingcaption > b:first-child')
        .forEach(function (b) { b.textContent = b.textContent.replace(/:\s*$/, '.'); });
});

// Las FIGURAS, centradas y con la leyenda de su ancho (01-12-2026).
// 1. Varias imágenes en una línea con la leyenda en la última («![](a) ![](b) ![Figura…](c)», como las deja el
//    importador de LaTeX): markdeep toma la última por una imagen «en el texto» y la hace flotar a la derecha (a veces
//    dentro del bloque siguiente), y deja las demás en un párrafo alineado a la izquierda. Aquí se juntan en UNA figura:
//    las imágenes en una fila centrada (que se parte si no cabe) y la leyenda debajo. Solo si el párrafo de antes no
//    tiene más que imágenes: una imagen que flota de verdad junto al texto se queda como está.
// 2. La leyenda, del ancho de la figura (la imagen o la fila), con un mínimo de 320 px para que una imagen pequeña no
//    deje una columna estrecha de texto. Se mide al cargar las imágenes y al cambiar el ancho de la ventana.
trasDibujar(function () {
    document.querySelectorAll('.md div.image').forEach(function (fig) {
        if (!/float\s*:\s*right/.test(fig.getAttribute('style') || '')) { return; }
        var p = fig.previousElementSibling;
        if (!p || p.tagName !== 'P') { return; }
        var piezas = [], anclas = [], soloImagenes = true;
        Array.prototype.forEach.call(p.childNodes, function (n) {
            if (n.nodeType === 3) { if (n.textContent.replace(/​/g, '').trim()) { soloImagenes = false; } return; }
            if (n.nodeType !== 1) { return; }
            if (n.matches('a.target')) { anclas.push(n); }
            else if (n.tagName === 'IMG' || n.querySelector('img')) { piezas.push(n); }
            else if (n.tagName !== 'BR') { soloImagenes = false; }
        });
        if (!soloImagenes || !piezas.length) { return; }
        var fila = document.createElement('div');
        fila.className = 'figura-fila';
        piezas.forEach(function (n) { fila.appendChild(n); });
        var propia = Array.prototype.find.call(fig.children, function (n) {
            return n.tagName !== 'CENTER' && (n.tagName === 'IMG' || n.querySelector('img'));
        });
        if (propia) { fila.appendChild(propia); }
        // El ancho de cada imagen («![](a.svg width=45%)») es su parte de la fila: en la fila, el porcentaje de la imagen
        // se calcularía sobre su propia pieza (que mide lo que la imagen) y saldría siempre a su tamaño natural.
        Array.prototype.forEach.call(fila.children, function (n) {
            var img = n.tagName === 'IMG' ? n : n.querySelector('img');
            var m = img && /^\s*([0-9.]+)\s*%\s*$/.exec(img.getAttribute('width') || '');
            if (!m) { return; }
            n.style.width = Math.min(100, parseFloat(m[1])) + '%';
            if (n !== img) { img.style.width = '100%'; }
        });
        var leyenda = fig.querySelector(':scope > center');
        fig.insertBefore(fila, leyenda);                                   // (la fila, y la leyenda debajo)
        anclas.forEach(function (a) { fig.insertBefore(a, fig.firstChild); });
        fig.removeAttribute('style');
        fig.classList.add('figura-grupo');
        p.remove();
    });

    // 3. Un párrafo con SOLO imágenes sin leyenda («![](a) ![](b)», una fila), centrado como una imagen suelta
    //    (markdeep centra la imagen sola de un párrafo, pero deja varias en un párrafo normal, a la izquierda).
    document.querySelectorAll('.md p').forEach(function (p) {
        var imagenes = 0, solo = true;
        Array.prototype.forEach.call(p.childNodes, function (n) {
            if (n.nodeType === 3) { if (n.textContent.replace(/​/g, '').trim()) { solo = false; } return; }
            if (n.nodeType !== 1 || n.matches('a.target') || n.tagName === 'BR') { return; }
            if (n.tagName === 'IMG' || (n.tagName === 'A' && n.children.length === 1 && n.firstElementChild.tagName === 'IMG')) {
                imagenes++;
            } else { solo = false; }
        });
        if (solo && imagenes > 1) { p.classList.add('fila-imagenes'); }
    });

    var medir = function (fig) {
        var leyenda = fig.querySelector(':scope > center > .imagecaption');
        var contenido = fig.querySelector(':scope > .figura-fila') || fig.querySelector('img');
        if (!leyenda || !contenido) { return; }
        var ancho = Math.max(contenido.getBoundingClientRect().width, 320);
        leyenda.style.maxWidth = 'min(100%, ' + Math.ceil(ancho) + 'px)';
    };
    var figuras = Array.prototype.filter.call(document.querySelectorAll('.md div.image'), function (fig) {
        return !/float\s*:/.test(fig.getAttribute('style') || '');        // (las que flotan junto al texto, no)
    });
    var observador = window.ResizeObserver ? new ResizeObserver(function (cambios) {
        cambios.forEach(function (c) { var f = c.target.closest('div.image'); if (f) { medir(f); } });
    }) : null;
    figuras.forEach(function (fig) {
        medir(fig);
        var contenido = fig.querySelector(':scope > .figura-fila') || fig.querySelector('img');
        if (observador && contenido) { observador.observe(contenido); }
    });
});

// El final de cada demostración, para el cuadrado (□) del CSS: el último párrafo con contenido (markdeep deja uno
// vacío al final), o el último punto de una lista; si acaba en otra cosa (una tabla, código), una línea propia. Si la
// demostración ya acaba en un cuadrado escrito a mano (■, □, ∎…, también $\square$), no se pone otro.
trasDibujar(function () {
    document.querySelectorAll('.md .demo').forEach(function (demo) {
        var ultimo = null;
        for (var n = demo.lastElementChild; n; n = n.previousElementSibling) {
            if (n.classList.contains('admonition-title')) { break; }
            if (n.textContent.trim() || n.querySelector('img, svg, mjx-container')) { ultimo = n; break; }
        }
        if (ultimo && /[■□∎▪▫◻◼⬛⬜]\s*$/.test(ultimo.textContent)) { return; }
        while (ultimo && /^(OL|UL)$/.test(ultimo.tagName) && ultimo.lastElementChild) { ultimo = ultimo.lastElementChild; }
        if (!ultimo || !/^(P|LI)$/.test(ultimo.tagName)) {
            var linea = document.createElement('p');
            linea.className = 'fin-demo-solo';
            demo.appendChild(linea);
            ultimo = linea;
        }
        ultimo.classList.add('fin-demo');
    });
});

// Apunta `fn` para cuando markdeep termine de dibujar la página. Markdeep solo llama a UNA
// función (postRenderCallback: con markdeep 2, la última que se registra), y la necesitan
// varios scripts (este y ejecutable.js). El primero que llega registra un único despachador
// que llama a todas las apuntadas en window.libroTrasDibujar. (La misma función está en
// ejecutable.js: no importa cuál de los dos se cargue antes.)
function trasDibujar(fn) {
    if (!window.libroTrasDibujar) {
        window.libroTrasDibujar = [];
        var despachar = function () {
            window.libroTrasDibujar.forEach(function (f) {
                try { f(); } catch (e) { console.error(e); }
            });
        };
        window.markdeepOptions = window.markdeepOptions || [];
        if (Array.isArray(window.markdeepOptions)) {                       // markdeep 2
            window.markdeepOptions.push({ postRenderCallback: despachar });
        } else {                                                            // markdeep 1
            var anterior = window.markdeepOptions.postRenderCallback;
            window.markdeepOptions.postRenderCallback = function () { if (anterior) { anterior(); } despachar(); };
        }
    }
    window.libroTrasDibujar.push(fn);
}

// Las llamadas de las notas de un título (vacías, con su número en data-numero: ver la pasada 1): el número, en el
// título; en los índices que copian el título (el del lado, el de la página), fuera.
trasDibujar(function llamadasDeTitulos() {
    document.querySelectorAll('sup.nota-llamada[data-numero]').forEach(function (s) {
        if (s.closest('h1, h2, h3, h4, h5, h6') && !s.closest('.tocTitle')) { s.textContent = s.getAttribute('data-numero'); }
        else { s.remove(); }
    });
});

// Una tabla sin cabecera: markdeep la exige, así que se escribe vacía (`|  |  |` antes de la raya, como hace el
// importador de LaTeX con un tabular sin rayas); esa fila no se ve (clase «sin-cabecera», en newsmag2.css).
trasDibujar(function () {
    document.querySelectorAll('table tr').forEach(function (tr) {
        var th = tr.querySelectorAll(':scope > th');
        if (th.length && Array.prototype.every.call(th, function (c) { return !c.textContent.trim(); })) {
            tr.classList.add('sin-cabecera');
        }
    });
});

// Pestañas SINCRONIZADAS (solo los bloques `:::tabs sincronizadas`: en los demás, unas «Ejemplo 1», «Ejemplo 2»… de
// bloques distintos no tienen nada que ver): al elegir una pestaña (p. ej. «Julia»), las de los demás bloques
// sincronizados de la página que tengan otra con ese mismo título pasan también a ella, y el navegador lo recuerda (localStorage) para las demás
// páginas del códice: el lector elige una vez, por ejemplo, el lenguaje en que quiere ver los fragmentos de código.
trasDibujar(function pestanasSincronizadas() {
    var CLAVE = 'codice.pestana';
    var titulo = function (input) {
        var l = document.querySelector('label[for="' + input.id + '"]');
        return l ? l.textContent.trim() : '';
    };
    var grupos = Array.prototype.slice.call(document.querySelectorAll('.md .tabs.sincronizadas'));
    if (grupos.length < 1) { return; }
    var elegir = function (nombre) {
        grupos.forEach(function (g) {
            g.querySelectorAll(':scope > input[type="radio"]').forEach(function (r) {
                if (!r.checked && titulo(r) === nombre) { r.checked = true; }
            });
        });
    };
    var guardada = null;
    try { guardada = localStorage.getItem(CLAVE); } catch (e) { /* sin almacenamiento (file://…) */ }
    if (guardada) { elegir(guardada); }
    grupos.forEach(function (g) {
        g.querySelectorAll(':scope > input[type="radio"]').forEach(function (r) {
            r.addEventListener('change', function () {
                if (!r.checked) { return; }
                var nombre = titulo(r);
                elegir(nombre);
                try { localStorage.setItem(CLAVE, nombre); } catch (e) { /* nada */ }
            });
        });
    });
});

// La señal para MathJax (su configuración, en markdeep2.min.js, espera a window.libroPaginaLista): cuando el
// despachador ha llamado a TODAS las funciones apuntadas (las de los scripts que se registran después, también: el
// setTimeout corre al acabar la vuelta entera). Si MathJax dibujaba antes, los retoques de esos scripts (numerar,
// mover notas, plegar...) dejaban fórmulas sin dibujar o con las extensiones a medias (\boldsymbol en rojo).
trasDibujar(function () { setTimeout(function () { window.libroPaginaLista = true; }, 0); });

// ---------- MathJax, con lo que el lector eligió en su menú ----------
// El menú de MathJax (botón derecho en una fórmula) tiene opciones de accesibilidad («Explorador», «Fórmulas plegables»), y
// las recuerda en el navegador para toda la web. MathJax las carga TARDE, cuando ya va a dibujar, y vuelve a dibujarlo todo:
// si su diccionario no ha llegado aún, falla («MathJax retry»), no avisa de que ha acabado y la página se quedaba tapada
// hasta los 20 s, con las fórmulas sin dibujar (visto el 27-12-2026). Pedidas desde el principio, las espera bien.
// Lo usa la configuración de MathJax de md/markdeep2.min.js (retocada) y la de aquí abajo. (Las dos, con input: ['tex']: la
// accesibilidad añade el lector de MathML, que al dibujar algo más —las preguntas— tomaba por fórmulas nuevas las copias
// ocultas para los lectores de pantalla, y las repetía dentro.)
window.libroMathJaxDelMenu = function () {
    var p = {};
    try { p = JSON.parse(localStorage.getItem('MathJax-Menu-Settings')) || {}; } catch (e) { /* sin almacenamiento */ }
    return (p.collapsible ? ['a11y/complexity'] : []).concat(p.explorer ? ['a11y/explorer'] : []);
};

// ---------- MathJax, si falla su descarga ----------
// Viene de internet en seis ficheros, y basta con que falle uno (un corte de un momento) para que no dibuje NADA: la
// página se quedaba con las fórmulas en TeX, \(…\), hasta recargarla. Al primer fallo se empieza de nuevo, con la misma
// configuración: de otro servidor, y si tampoco, del primero (por si ya ha vuelto). Solo cuando el navegador da el
// fallo, no por tardar: dos MathJax a la vez se estropean.
(function () {
    var OTROS = ['https://unpkg.com/mathjax@3.2.2/es5/', 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/'];
    var intento = 0, esperando = false;
    window.addEventListener('error', function (e) {
        var s = e.target;
        if (!s || s.tagName !== 'SCRIPT' || !/\/mathjax@3[^/]*\//.test(s.src) || esperando) { return; }
        if (intento >= OTROS.length) { window.libroSinFormulas = true; return; }      // (que se vea la página: md/tema.js)
        esperando = true;                              // (si fallan varios a la vez, un solo intento)
        setTimeout(function () {
            esperando = false;
            document.querySelectorAll('script[src*="/mathjax@3"]').forEach(function (x) { x.remove(); });
            window.MathJax = {
                loader: {load: ['input/tex', 'output/chtml', '[tex]/mathtools', '[tex]/boldsymbol', '[tex]/color', '[tex]/cancel'].concat(window.libroMathJaxDelMenu())},
                tex: {packages: {'[+]': ['mathtools', 'boldsymbol', 'color', 'cancel']}, tags: 'ams'},
                startup: {input: ['tex'], pageReady: function () {
                    return new Promise(function (ok) {
                        (function esperar() { if (window.libroPaginaLista) { ok(); } else { setTimeout(esperar, 50); } })();
                    }).then(function () { return MathJax.startup.defaultPageReady(); });
                }}
            };
            var n = document.createElement('script');
            n.src = OTROS[intento++] + 'tex-chtml.js';
            document.head.appendChild(n);
        }, intento ? 3000 : 800);
    }, true);
})();
})();
