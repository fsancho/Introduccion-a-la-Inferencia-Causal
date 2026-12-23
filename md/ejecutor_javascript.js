/* =====================================================================
   ejecutor_javascript.js — el EJECUTOR de los bloques `~~~~ JS live` (JavaScript), EN EL NAVEGADOR
   del sistema de códices. Lo carga md/ejecutable.js la primera vez que se ejecuta un bloque
   de JavaScript; no necesita el servidor del códice: funciona igual en la web publicada.

   El código corre en un WEB WORKER (su propio hilo): un bucle que no termina no cuelga la
   página, y «Detener» lo corta (se descarta el worker y la sesión empieza de cero, como al
   cortar Julia). Los bloques de una página comparten ese worker: lo que define uno lo usan
   los siguientes. Cada bloque se carga como un script del worker (importScripts): así sus
   `let`, `const`, `function` y `class` de primer nivel quedan para los siguientes. Para poder
   volver a ejecutar un bloque (o redefinir algo), las declaraciones `let`/`const`/`class` de
   PRIMER NIVEL se convierten en `var` (como hace la consola del navegador): un `const` de
   primer nivel se puede reasignar.

   Lo que se ve de un bloque: lo que escribe (console.log, .info, .warn, .error), el VALOR de
   su última expresión (si la última sentencia es una expresión; una promesa, ya resuelta) y
   sus figuras: un OffscreenCanvas como valor, o figura(x) con un OffscreenCanvas o el texto
   de un SVG. Las librerías del códice ([codigo.javascript] librerias de libro.toml) se cargan
   con cargar("Ejemplo.js"); los módulos ES (three.js…), con import("url").then(…), que el bloque
   espera si es su última expresión. Sin `await` de primer nivel (un script clásico no lo admite).

   LIENZO VIVO: lienzo(ancho, alto) da un OffscreenCanvas enlazado a un canvas bajo el bloque: lo
   que se dibuja se ve al momento, también animaciones (requestAnimationFrame) y WebGL (three.js),
   y recibe los eventos del ratón, la rueda y el teclado que el bloque escuche (sirve a
   OrbitControls de three.js). Uno por bloque; al volver a ejecutar el bloque, sus animaciones
   anteriores se paran, y «Detener» las corta todas.

   DE JAVASCRIPT A JULIA: julia(código, variables) pide a la sesión de Julia de la página (en el
   servidor del códice) que ejecute el código, con las variables definidas antes (datos: números,
   textos, arrays, objetos), y da una promesa con su VALOR como datos (una matriz, sus filas). Antes,
   la página ejecuta los bloques de Julia anteriores que falten. Sin servidor, la promesa se rechaza
   con un aviso. CONTROLES bajo el bloque: deslizador(nombre, {min, max, valor, paso}, alCambiar) y
   boton(nombre, alPulsar); con {…, botones: true}, el deslizador lleva ◀ y ▶, que lo mueven un
   paso (para recorrer una computación paso a paso). Si alCambiar devuelve una promesa (una llamada
   a julia…), los cambios que llegan mientras tanto se juntan en uno: se acaba con el último valor.

   window.LibroEjecutores.javascript = {sesion, ejecutar(codigo, {consola, base}), reiniciar,
   detener}: lo que md/ejecutable.js espera de un ejecutor en el navegador. El resultado tiene
   la forma del de /api/ejecutar: {salida, valor, figuras, error, segundos, sesion} (y, en
   modo consola, «consola»: una entrada por sentencia).
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    // Los textos que pone el WORKER (allí no hay md/idioma.js): ya traducidos, con sus huecos {x} sin rellenar; el
    // worker los recibe como argumento y los rellena él
    var TEXTOS_WORKER = {
        anonima: t('(anónima)'),
        mas: t('… {n} más'),
        errorPromesa: t('Error (promesa): {error}'),
        noCompartible: t('compartir: «{nombre}» no se puede compartir (solo datos: números, cadenas, arrays, objetos…)'),
        variablesObjeto: t('julia(código, variables): las variables van en un objeto, {nombre: valor}'),
        variablesDatos: t('julia(): las variables tienen que ser datos (números, textos, arrays, objetos)'),
        faltaFuncion: t('{tipo}(nombre, …, función): falta la función que atiende el control'),
        unLienzo: t('Un bloque solo puede tener un lienzo'),
        sinOffscreen: t('Este navegador no permite dibujar en la página desde el bloque (falta OffscreenCanvas)'),
        linea: t('(línea {n})'),
        promesaRechazada: t('Promesa rechazada: {error}')
    };

    // ── Lo que corre DENTRO del worker (se le pasa como texto: Function.toString) ──────────────
    function trabajador(TEXTOS) {
        // (los textos para el lector, con sus huecos {x} rellenos)
        function texto_(clave, datos) {
            return String(TEXTOS[clave]).replace(/\{(\w+)\}/g, function (m, k) { return datos && k in datos ? datos[k] : m; });
        }
        var BASE = '';                       // la carpeta de las librerías (URL), para cargar()
        var salida = [], figuras = [];

        // El texto de un valor, como lo enseña una consola: cadenas entre comillas (como valor), objetos con sus
        // claves, colecciones con su tamaño; sin pasar de 3 niveles ni de 100 elementos; lo circular, [Circular]
        function texto(v, enConsola) {
            var vistos = [];
            function tx(v, nivel) {
                if (v === null) { return 'null'; }
                var tipo = typeof v;
                if (tipo === 'undefined') { return 'undefined'; }
                if (tipo === 'string') { return nivel === 0 && enConsola ? v : "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'"; }
                if (tipo === 'number') { return Object.is(v, -0) ? '-0' : String(v); }
                if (tipo === 'bigint') { return v + 'n'; }
                if (tipo === 'boolean' || tipo === 'symbol') { return String(v); }
                if (tipo === 'function') {
                    return /^class[\s{]/.test(Function.prototype.toString.call(v)) ? '[class ' + (v.name || texto_('anonima')) + ']'
                                                                                     : '[Function: ' + (v.name || texto_('anonima')) + ']';
                }
                if (v instanceof Error) { return v.name + ': ' + v.message; }
                if (v instanceof Date) { return isNaN(v) ? 'Invalid Date' : v.toISOString(); }
                if (v instanceof RegExp) { return String(v); }
                if (vistos.indexOf(v) >= 0) { return '[Circular]'; }
                if (nivel > 2) { return Array.isArray(v) ? '[Array]' : '[Object]'; }
                vistos.push(v);
                var partes, abre, cierra, prefijo = '';
                try {
                    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
                        partes = Array.prototype.slice.call(v, 0, 100).map(function (x) { return tx(x, nivel + 1); });
                        if (v.length > 100) { partes.push(texto_('mas', {n: v.length - 100})); }
                        if (!Array.isArray(v)) { prefijo = v.constructor.name + '(' + v.length + ') '; }
                        abre = '['; cierra = ']';
                    } else if (v instanceof Map) {
                        partes = Array.from(v).slice(0, 100).map(function (kv) { return tx(kv[0], nivel + 1) + ' => ' + tx(kv[1], nivel + 1); });
                        prefijo = 'Map(' + v.size + ') '; abre = '{'; cierra = '}';
                    } else if (v instanceof Set) {
                        partes = Array.from(v).slice(0, 100).map(function (x) { return tx(x, nivel + 1); });
                        prefijo = 'Set(' + v.size + ') '; abre = '{'; cierra = '}';
                    } else if (typeof v.then === 'function') {
                        return 'Promise { … }';
                    } else {
                        partes = Object.keys(v).slice(0, 100).map(function (k) {
                            return (/^[A-Za-z_$][\w$]*$/.test(k) ? k : "'" + k + "'") + ': ' + tx(v[k], nivel + 1);
                        });
                        var c = Object.getPrototypeOf(v);
                        if (c === null) { prefijo = '[Object: null prototype] '; }
                        else if (c.constructor && c.constructor !== Object && c.constructor.name) { prefijo = c.constructor.name + ' '; }
                        abre = '{'; cierra = '}';
                    }
                } finally { vistos.pop(); }
                if (!partes.length) { return prefijo + abre + cierra; }
                var linea = prefijo + abre + ' ' + partes.join(', ') + ' ' + cierra;
                if (linea.length <= 76 && linea.indexOf('\n') < 0) { return linea; }
                var sangria = '  '.repeat(nivel + 1);
                return prefijo + abre + '\n' + partes.map(function (p) { return sangria + p.replace(/\n/g, '\n' + sangria); }).join(',\n') +
                       '\n' + '  '.repeat(nivel) + cierra;
            }
            return tx(v, 0);
        }

        function escribir() {
            salida.push(Array.prototype.map.call(arguments, function (a) { return texto(a, true); }).join(' '));
        }
        console.log = console.info = console.debug = console.warn = console.error = escribir;
        console.table = function (x) { escribir(x); };
        // (lo que falla después, en un setTimeout o una promesa sin atender: a la salida del bloque en curso)
        self.addEventListener('error', function (e) { salida.push('Error: ' + e.message); e.preventDefault(); });
        self.addEventListener('unhandledrejection', function (e) { salida.push(texto_('errorPromesa', {error: texto(e.reason, true)})); e.preventDefault(); });

        // Las ayudas para los bloques: cargar una librería del códice y añadir una figura
        // (una vez por sesión, como el import de Python: cargarla otra vez daría error si tiene let, const o class en
        // su primer nivel; tras editarla, «Reiniciar» la vuelve a cargar)
        var cargadas = {};
        self.cargar = function (nombre) {
            var url = new URL(nombre, BASE).href;
            if (cargadas[url]) { return; }
            importScripts(url);
            cargadas[url] = true;
        };
        self.figura = function (x) { figuras.push(x); };
        // Lo que comparten los bloques de otros lenguajes (compartido.nombre) y compartir(nombre, valor) para dejarles algo
        // (datos que se puedan copiar entre hilos: números, cadenas, arrays, objetos…)
        var compartidoAhora = {};
        self.compartido = {};
        self.compartir = function (nombre, valor) {
            try { compartidoAhora[String(nombre)] = structuredClone(valor); }
            catch (e) { throw new Error(texto_('noCompartible', {nombre: nombre})); }
        };
        // julia(código, variables): lo calcula la sesión de Julia de la página (la página hace la petición)
        var pedidas = {}, numPedida = 0;
        function aDatos(x) {
            return JSON.parse(JSON.stringify(x, function (k, v) {
                return (ArrayBuffer.isView(v) && !(v instanceof DataView)) ? Array.from(v) : v;
            }));
        }
        self.julia = function (codigo, variables) {
            if (variables !== undefined && (variables === null || typeof variables !== 'object' || Array.isArray(variables))) {
                return Promise.reject(new Error(texto_('variablesObjeto')));
            }
            var datos;
            try { datos = aDatos(variables || {}); }
            catch (e) { return Promise.reject(new Error(texto_('variablesDatos'))); }
            return new Promise(function (bien, mal) {
                var n = ++numPedida;
                pedidas[n] = {bien: bien, mal: mal};
                postMessage({julia: n, ejecucion: contexto.id, codigo: String(codigo), variables: datos});
            });
        };
        // Los controles bajo el bloque: la página los dibuja y manda aquí sus cambios
        var controles = {}, numControl = 0;
        function control(tipo, nombre, datos, f) {
            if (typeof f !== 'function') { throw new Error(texto_('faltaFuncion', {tipo: tipo})); }
            var id = ++numControl, ctx = contexto, g = enSuContexto(f), enCurso = false, pendiente = null;
            controles[id] = function atender(valor) {
                if (ctx.muerto) { return; }
                if (enCurso) { pendiente = {valor: valor}; return; }       // (se atiende al acabar, solo el último)
                enCurso = true;
                Promise.resolve().then(function () { return g(valor); }).then(function () {
                    postMessage({control: id, ejecucion: ctx.id, error: null});
                }, function (e) {
                    postMessage({control: id, ejecucion: ctx.id, error: mensajeDe(e, true)});
                }).then(function () {
                    enCurso = false;
                    if (pendiente) { var p = pendiente; pendiente = null; atender(p.valor); }
                });
            };
            ctx.controles = (ctx.controles || []).concat([id]);
            postMessage({control: id, ejecucion: ctx.id, tipo: tipo, nombre: String(nombre), datos: datos});
        }
        self.deslizador = function (nombre, opciones, alCambiar) {
            var o = opciones || {}, min = Number(o.min !== undefined ? o.min : 0), max = Number(o.max !== undefined ? o.max : 1);
            var dado = o.valor !== undefined ? o.valor : o.value;      // (value y step: las opciones con su nombre en inglés)
            var valor = Number(dado !== undefined ? dado : (min + max) / 2);
            control('deslizador', nombre, {min: min, max: max, valor: valor, paso: Number(o.paso || o.step || (max - min) / 100),
                                           botones: !!(o.botones || o.buttons)},
                    alCambiar);
            return valor;
        };
        self.boton = function (nombre, alPulsar) { control('boton', nombre, {}, alPulsar); };
        // Los mismos con su nombre en INGLÉS (diseno/PLAN_IDIOMAS.md, fase 1, paso 1.5): share, shared, canvas, slider,
        // button, load, figure. Son la misma función (se llaman al usarse: lienzo se define más abajo); shared es
        // compartido, que cambia en cada ejecución.
        self.share = function () { return self.compartir.apply(self, arguments); };
        Object.defineProperty(self, 'shared', {get: function () { return self.compartido; }, configurable: true});
        self.canvas = function () { return self.lienzo.apply(self, arguments); };
        self.slider = function () { return self.deslizador.apply(self, arguments); };
        self.button = function () { return self.boton.apply(self, arguments); };
        self.load = function () { return self.cargar.apply(self, arguments); };
        self.figure = function () { return self.figura.apply(self, arguments); };

        // ── El LIENZO VIVO: lienzo(ancho, alto) da un OffscreenCanvas enlazado a un canvas de la página, bajo el
        //    bloque: lo que se dibuja en él se ve al momento (también una animación, con requestAnimationFrame).
        //    Cada ejecución trae su canvas (transferido); uno por bloque. Los eventos del canvas de la página
        //    (ratón, rueda, teclado) llegan aquí y se disparan en el OffscreenCanvas, que además se hace pasar
        //    por un elemento de la página (clientWidth, getBoundingClientRect, style…) para las librerías que
        //    los atienden (OrbitControls de three.js…). La página solo manda los que se escuchan.
        //    Las animaciones (requestAnimationFrame, setInterval) son de la EJECUCIÓN que las empezó: al volver
        //    a ejecutar su bloque, se paran.
        var esperar = setTimeout.bind(self);
        var lienzoLibre = null, lienzoUsado = null, lienzos = {}, contexto = {muerto: false}, contextos = {};
        function enSuContexto(f) {
            var ctx = contexto;
            return function () {
                if (ctx.muerto) { return; }
                var antes = contexto;
                contexto = ctx;
                try { return f.apply(this, arguments); } finally { contexto = antes; }
            };
        }
        var raf = self.requestAnimationFrame ? self.requestAnimationFrame.bind(self)
                                             : function (f) { return esperar(function () { f(performance.now()); }, 16); };
        if (!self.cancelAnimationFrame) { self.cancelAnimationFrame = clearTimeout.bind(self); }
        self.requestAnimationFrame = function (f) { return raf(enSuContexto(f)); };
        var intervalo = setInterval.bind(self);
        self.setInterval = function (f, ms) {
            var ctx = contexto, g = enSuContexto(f), id;
            id = intervalo(function () { if (ctx.muerto) { clearInterval(id); return; } g.apply(self, arguments); }, ms);
            return id;
        };
        self.lienzo = function (ancho, alto) {
            if (!lienzoLibre) {
                throw new Error(lienzoUsado ? texto_('unLienzo') : texto_('sinOffscreen'));
            }
            var c = lienzoLibre.canvas, id = lienzoLibre.id;
            lienzoLibre = null;
            c.width = Math.round(ancho || 600);
            c.height = Math.round(alto || 400);
            var caja = {left: 0, top: 0, width: c.width, height: c.height};
            c.__caja = caja;
            Object.defineProperties(c, {
                clientWidth: {get: function () { return caja.width; }, configurable: true},
                clientHeight: {get: function () { return caja.height; }, configurable: true},
                style: {value: {}, configurable: true}
            });
            c.getBoundingClientRect = function () {
                return {left: caja.left, top: caja.top, x: caja.left, y: caja.top, width: caja.width, height: caja.height,
                        right: caja.left + caja.width, bottom: caja.top + caja.height};
            };
            c.setPointerCapture = c.releasePointerCapture = c.focus = function () {};
            c.hasPointerCapture = function () { return false; };
            c.getRootNode = function () { return c; };
            c.ownerDocument = c;
            // (qué eventos escucha el bloque: la página solo manda esos, y solo esos le quitan su efecto normal)
            var escuchar = c.addEventListener, dejar = c.removeEventListener, envueltas = new Map();
            c.addEventListener = function (tipo, f, o) {
                postMessage({lienzo: id, escucha: tipo});
                if (!envueltas.has(f)) { envueltas.set(f, enSuContexto(typeof f === 'function' ? f : f.handleEvent.bind(f))); }
                return escuchar.call(c, tipo, envueltas.get(f), o);
            };
            c.removeEventListener = function (tipo, f, o) { return dejar.call(c, tipo, envueltas.get(f) || f, o); };
            lienzos[id] = c;
            contexto.lienzos = (contexto.lienzos || []).concat([id]);
            lienzoUsado = {id: id, ancho: c.width, alto: c.height};
            return c;
        };
        function esLienzo(x) { return Object.keys(lienzos).some(function (k) { return lienzos[k] === x; }); }
        function aFigura(x) {
            if (esLienzo(x)) { return Promise.resolve(null); }       // (el lienzo vivo ya se ve)
            if (typeof OffscreenCanvas !== 'undefined' && x instanceof OffscreenCanvas) {
                return x.convertToBlob().then(function (b) {
                    var d = new FileReaderSync().readAsDataURL(b);
                    return {tipo: 'image/png', datos: d.slice(d.indexOf(',') + 1)};
                });
            }
            if (typeof x === 'string' && /^\s*<svg[\s>]/.test(x)) {
                return Promise.resolve({tipo: 'image/svg+xml', datos: btoa(unescape(encodeURIComponent(x)))});
            }
            return Promise.resolve(null);
        }

        // ── Leer el código sin un analizador: dónde acaba cada sentencia de PRIMER NIVEL ──
        // (fuera de cadenas, comentarios y paréntesis; se confirma después compilándolo con new Function)
        // <redefinible> (de aquí a su cierre lo lee también el comprobador de Node, Julia/Servidor/src/ejercicios_javascript.js:
        // funciones sueltas, sin nada de la página)
        function cortes(codigo) {
            var r = [], prof = 0, i = 0, n = codigo.length, c;
            while (i < n) {
                c = codigo[i];
                if (c === '/' && codigo[i + 1] === '/') { while (i < n && codigo[i] !== '\n') { i++; } continue; }
                if (c === '/' && codigo[i + 1] === '*') { i = codigo.indexOf('*/', i + 2); if (i < 0) { break; } i += 2; continue; }
                if (c === '"' || c === "'" || c === '`') {
                    i++;
                    while (i < n && codigo[i] !== c) { if (codigo[i] === '\\') { i++; } i++; }
                    i++; continue;
                }
                if (c === '(' || c === '[' || c === '{') { prof++; }
                else if (c === ')' || c === ']' || c === '}') { prof = Math.max(0, prof - 1); if (prof === 0 && c === '}') { r.push(i + 1); } }
                else if (prof === 0 && (c === ';' || c === '\n')) { r.push(i + 1); }
                i++;
            }
            return r;
        }
        // let/const/class de primer nivel → var (para poder volver a ejecutar el bloque)
        function redefinible(codigo) {
            var bs = [0].concat(cortes(codigo)), fuera = '', desde = 0;
            bs.forEach(function (b) {
                if (b < desde) { return; }           // (tras un } de primer nivel viene también el corte de su salto de línea)
                var resto = codigo.slice(b), m = /^(\s*)(let|const)(\s+)/.exec(resto), mc = /^(\s*)class\s+([A-Za-z_$][\w$]*)/.exec(resto);
                if (m) { fuera += codigo.slice(desde, b) + m[1] + 'var' + m[3]; desde = b + m[0].length; }
                else if (mc) { fuera += codigo.slice(desde, b) + mc[1] + 'var ' + mc[2] + ' = class ' + mc[2]; desde = b + mc[0].length; }
            });
            return fuera + codigo.slice(desde);
        }
        // </redefinible>
        function compila(fuente) { try { new Function(fuente); return true; } catch (e) { return false; } }
        function esExpresion(s) { return compila('return [(' + s + '\n)]'); }
        // El código en (lo de antes, la última expresión): la expresión, la sentencia final más larga que lo sea
        function partir(codigo) {
            var limpio = codigo.replace(/[\s;]+$/, '');
            var bs = [0].concat(cortes(limpio));
            for (var k = 0; k < bs.length; k++) {
                var expr = limpio.slice(bs[k]).trim().replace(/;$/, '');
                // (la palabra con que empieza, sin los comentarios de delante: «// …\nfunction f() {…}» es una
                // declaración, aunque compile como expresión; tomada por expresión, f no quedaría declarada)
                var palabra = expr.replace(/^(?:\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/|\s)+/, '');
                // (import(…), el dinámico, sí es una expresión: una promesa con el módulo)
                if (!palabra || /^(let|const|var|function|class|if|for|while|do|switch|try|return|throw|import(?!\s*\()|export|break|continue)\b/.test(palabra)) { continue; }
                // (lo de antes conserva los blancos que preceden a la expresión: así sigue en su línea)
                var antes = limpio.slice(0, bs[k]) + /^\s*/.exec(limpio.slice(bs[k]))[0];
                if (esExpresion(expr) && compila(antes)) { return {antes: antes, expr: expr}; }
            }
            return {antes: codigo, expr: null};
        }
        // Las sentencias de primer nivel, una a una (modo consola): el trozo más corto que compila, sin que la línea
        // siguiente lo continúe (empieza por . ) ] , ? : o un operador)
        function sentencias(codigo) {
            var r = [], inicio = 0, bs = cortes(codigo).concat([codigo.length]);
            bs.forEach(function (b) {
                if (b <= inicio) { return; }
                var trozo = codigo.slice(inicio, b);
                if (!trozo.trim() || !compila(trozo)) { return; }
                var sigue = codigo.slice(b).replace(/^\s+/, '');
                if (sigue && /^([.)\]},?:+\-*/%&|^=<>]|instanceof\b|in\b)/.test(sigue) && compila(codigo.slice(inicio, b) + sigue.split('\n')[0])) { return; }
                r.push(trozo.trim().replace(/;$/, ''));
                inicio = b;
            });
            if (codigo.slice(inicio).trim()) { r.push(codigo.slice(inicio).trim()); }
            return r.filter(function (s) { return s.trim(); });
        }

        // (la línea, la del BLOQUE, `url`: en la pila también están las del propio ejecutor, que es otro blob)
        function mensajeDe(e, sinLinea, url) {
            var m = (e && e.name ? e.name + ': ' : '') + (e && e.message !== undefined ? e.message : String(e));
            m = m.replace(/Failed to execute 'importScripts' on 'WorkerGlobalScope': /, '');
            var l = url ? new RegExp(url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':(\\d+):\\d+').exec(String(e && e.stack))
                        : /blob:[^\s)]*:(\d+):\d+/.exec(String(e && e.stack));
            return m + (l && !sinLinea ? ' ' + texto_('linea', {n: l[1]}) : '');
        }

        // Ejecuta un trozo: {salida, valor, figuras, error}. (La expresión final, en la MISMA línea en que empezaba: así
        // la línea de un error es la del bloque; en modo consola, cada sentencia es su propio trozo y no se dice)
        function trozo(codigo, sinLinea) {
            salida = []; figuras = []; compartidoAhora = {};
            var p = partir(redefinible(codigo)), error = null, valor;
            // (si comparte línea con lo anterior, un `;` la separa sin cambiar de línea: un `}` antes la uniría)
            var junta = (!p.antes || /\n$/.test(p.antes)) ? '' : ';';
            var fuente = p.expr === null ? p.antes : p.antes + junta + 'self.__valorDelBloque = (' + p.expr + '\n);';
            self.__valorDelBloque = undefined;
            var url = URL.createObjectURL(new Blob([fuente], {type: 'text/javascript'}));
            try { importScripts(url); valor = self.__valorDelBloque; }
            catch (e) { error = mensajeDe(e, sinLinea, url); }
            finally { URL.revokeObjectURL(url); self.__valorDelBloque = undefined; }
            var espera = (!error && valor && typeof valor.then === 'function')
                ? Promise.resolve(valor).then(function (v) { valor = v; }, function (e) { error = texto_('promesaRechazada', {error: mensajeDe(e)}); })
                : Promise.resolve();
            return espera.then(function () { return new Promise(function (r) { esperar(r, 0); }); }).then(function () {
                if (!error && typeof OffscreenCanvas !== 'undefined' && valor instanceof OffscreenCanvas) { figuras.push(valor); valor = undefined; }
                return Promise.all(figuras.map(aFigura));
            }).then(function (fs) {
                return {salida: salida.join('\n'), valor: (error || valor === undefined) ? null : texto(valor, false),
                        figuras: fs.filter(Boolean), error: error, lienzo: lienzoUsado,
                        compartido: Object.keys(compartidoAhora).length ? compartidoAhora : undefined};
            });
        }

        onmessage = function (e) {
            var d = e.data;
            if (d.respuestaJulia) {                  // lo que contesta Julia a julia(…)
                var p = pedidas[d.respuestaJulia];
                delete pedidas[d.respuestaJulia];
                if (p) {
                    if (d.salida) { salida.push(d.salida.replace(/\n$/, '')); }
                    if (d.error) { p.mal(new Error(d.error)); } else { p.bien(d.datos); }
                }
                return;
            }
            if (d.cambio) {                          // un control de la página ha cambiado
                var atender = controles[d.cambio];
                if (atender) { atender(d.valor); }
                return;
            }
            if (d.evento) {                          // un evento del lienzo de la página
                var c = lienzos[d.lienzo];
                if (c) {
                    Object.assign(c.__caja, d.caja);
                    var ev = new Event(d.evento.type, {cancelable: true});
                    Object.keys(d.evento).forEach(function (k) { if (k !== 'type') { ev[k] = d.evento[k]; } });
                    c.dispatchEvent(ev);
                }
                return;
            }
            BASE = d.base || BASE;
            self.compartido = d.compartido || {};
            // la ejecución anterior de este bloque: sus animaciones se paran y su lienzo se olvida
            var previo = contextos[d.bloque];
            if (previo) {
                previo.muerto = true;
                (previo.lienzos || []).forEach(function (k) { delete lienzos[k]; });
                (previo.controles || []).forEach(function (k) { delete controles[k]; });
            }
            contexto = {muerto: false, id: d.id};
            if (d.bloque !== undefined) { contextos[d.bloque] = contexto; }
            lienzoLibre = d.lienzo ? {canvas: d.lienzo, id: d.id} : null;
            lienzoUsado = null;
            var hecho;
            if (d.consola) {
                var entradas = [];
                hecho = sentencias(d.codigo).reduce(function (p, s) {
                    return p.then(function () { return trozo(s, true).then(function (r) { r.codigo = s; entradas.push(r); }); });
                }, Promise.resolve()).then(function () {
                    var todo = {};
                    entradas.forEach(function (r) { Object.assign(todo, r.compartido || {}); delete r.compartido; });
                    return {salida: '', valor: null, figuras: [], error: null, consola: entradas, lienzo: lienzoUsado,
                            compartido: Object.keys(todo).length ? todo : undefined};
                });
            } else {
                hecho = trozo(d.codigo);
            }
            hecho.then(function (r) { postMessage({id: d.id, resultado: r}); },
                       function (err) { postMessage({id: d.id, resultado: {salida: '', valor: null, figuras: [], error: mensajeDe(err)}}); });
        };
    }

    // ── En la página: el worker de la sesión y las peticiones pendientes ──────────────────────
    var worker = null, numero = 0, sesion = 0, pendientes = {}, lienzosDeLaPagina = {};
    var puentes = {}, paneles = {};      // de cada ejecución: cómo llamar a Julia y el panel de sus controles
    function nuevo() {
        if (worker) { worker.terminate(); }
        var url = URL.createObjectURL(new Blob(['(' + trabajador.toString() + ')(' + JSON.stringify(TEXTOS_WORKER) + ')'], {type: 'text/javascript'}));
        worker = new Worker(url);
        URL.revokeObjectURL(url);
        sesion++;
        var este = worker;
        worker.onmessage = function (e) {
            if (e.data.escucha) { escuchaElLienzo(e.data.lienzo, e.data.escucha); return; }
            if (e.data.julia) { pedirAJulia(este, e.data); return; }
            if (e.data.control) { ponerControl(este, e.data); return; }
            var p = pendientes[e.data.id];
            if (!p) { return; }
            delete pendientes[e.data.id];
            var r = e.data.resultado;
            r.segundos = Math.round((performance.now() - p.inicio) / 10) / 100;
            r.sesion = 'js-' + sesion;
            if (paneles[e.data.id]) { r.controles = [paneles[e.data.id].div]; }
            if (r.lienzo && p.canvas) { r.lienzos = [mostrarLienzo(p.canvas, r.lienzo)]; }
            else { delete lienzosDeLaPagina[e.data.id]; }                 // (no lo pidió)
            delete r.lienzo;
            p.bien(r);
        };
    }
    // El canvas de la página, con el tamaño que pidió el bloque (sin pasar del ancho de la página)
    function mostrarLienzo(canvas, l) {
        canvas.style.width = l.ancho + 'px';
        canvas.style.aspectRatio = l.ancho + ' / ' + l.alto;
        return canvas;
    }
    // Lo que el bloque escucha en su lienzo: se le manda (con su posición en la página)
    var CAMPOS = ['clientX', 'clientY', 'pageX', 'pageY', 'offsetX', 'offsetY', 'screenX', 'screenY', 'movementX', 'movementY',
                  'button', 'buttons', 'pointerId', 'pointerType', 'isPrimary', 'pressure', 'ctrlKey', 'shiftKey', 'altKey',
                  'metaKey', 'deltaX', 'deltaY', 'deltaZ', 'deltaMode', 'key', 'code', 'repeat'];
    function escuchaElLienzo(id, tipo) {
        var l = lienzosDeLaPagina[id];
        if (!l || l.escucha[tipo]) { return; }
        l.escucha[tipo] = true;
        var canvas = l.canvas;
        if (/^pointer|^mouse|^touch/.test(tipo)) { canvas.style.touchAction = 'none'; }
        if (/^key/.test(tipo)) { canvas.tabIndex = 0; }
        canvas.addEventListener(tipo, function (e) {
            if (l.worker !== worker) { return; }               // (su sesión ya se cortó)
            if (tipo === 'wheel' || tipo === 'contextmenu' || /^key/.test(tipo)) { e.preventDefault(); }
            if (tipo === 'pointerdown') { try { canvas.setPointerCapture(e.pointerId); } catch (x) {} canvas.focus && canvas.focus(); }
            var r = canvas.getBoundingClientRect(), datos = {type: tipo};
            CAMPOS.forEach(function (k) { if (k in e) { datos[k] = e[k]; } });
            worker.postMessage({evento: datos, lienzo: id, caja: {left: r.left, top: r.top, width: r.width, height: r.height}});
        }, {passive: false});
    }
    // julia(…) del bloque: lo hace la página (md/ejecutable.js da el puente) y contesta al worker
    function pedirAJulia(w, d) {
        var puente = puentes[d.ejecucion];
        var hecho = puente ? puente(d.codigo, d.variables)
                           : Promise.reject(new Error(t('julia(): esta página no puede llamar a Julia')));
        hecho.then(function (r) {
            if (w === worker) { w.postMessage({respuestaJulia: d.julia, datos: r.datos, salida: r.salida || ''}); }
        }, function (err) {
            if (w === worker) { w.postMessage({respuestaJulia: d.julia, error: (err && err.message) || String(err)}); }
        });
    }
    // Los controles que pide el bloque (deslizador, boton), en un panel bajo él; un error al atenderlos, debajo
    function ponerControl(w, d) {
        var panel = paneles[d.ejecucion];
        if (!panel) {
            panel = paneles[d.ejecucion] = {div: document.createElement('div'), aviso: document.createElement('pre'), controles: {}};
            panel.div.className = 'ej-controles';
            panel.aviso.className = 'ej-error';
            panel.aviso.hidden = true;
            panel.div.append(panel.aviso);
        }
        if (!d.tipo) {                                  // (la respuesta de un control: ¿error?)
            panel.aviso.hidden = !d.error;
            panel.aviso.textContent = d.error || '';
            return;
        }
        function cambio(v) { if (w === worker) { w.postMessage({cambio: d.control, valor: v}); } }
        // (una label, salvo con botones: un botón dentro sería su control, y un clic en el nombre lo pulsaría)
        var caja = document.createElement(d.tipo === 'deslizador' && d.datos.botones ? 'span' : 'label');
        caja.className = 'ej-control';
        if (d.tipo === 'deslizador') {
            var nombre = document.createElement('span'), entrada = document.createElement('input'), valor = document.createElement('output');
            nombre.textContent = d.nombre;
            entrada.type = 'range';
            entrada.min = d.datos.min; entrada.max = d.datos.max; entrada.step = d.datos.paso; entrada.value = d.datos.valor;
            valor.textContent = entrada.value;
            entrada.addEventListener('input', function () { valor.textContent = entrada.value; cambio(Number(entrada.value)); });
            if (d.datos.botones) {                      // (◀ y ▶: un paso en cada dirección, y el deslizador los sigue)
                var atras = document.createElement('button'), adelante = document.createElement('button');
                [[atras, 'atras', t('Un paso atrás'), -1], [adelante, 'ejecutar', t('Un paso adelante'), 1]].forEach(function (b) {
                    b[0].type = 'button';
                    b[0].className = 'ej-paso';
                    window.libroIcono.poner(b[0], b[1]);
                    b[0].title = b[2];
                    b[0].setAttribute('aria-label', b[2]);
                    b[0].addEventListener('click', function () {
                        var antes = Number(entrada.value);
                        if (b[3] < 0) { entrada.stepDown(); } else { entrada.stepUp(); }
                        if (Number(entrada.value) !== antes) {
                            valor.textContent = entrada.value;
                            cambio(Number(entrada.value));
                        }
                    });
                });
                caja.append(nombre, atras, entrada, adelante, valor);
            } else {
                caja.append(nombre, entrada, valor);
            }
        } else {
            var b = document.createElement('button');
            b.type = 'button';
            b.textContent = d.nombre;
            b.addEventListener('click', function () { cambio(true); });
            caja.append(b);
        }
        panel.div.insertBefore(caja, panel.aviso);
    }
    var LIENZO_POSIBLE = typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.transferControlToOffscreen;

    function cortarPendientes(resultado) {
        Object.keys(pendientes).forEach(function (id) {
            var p = pendientes[id];
            delete pendientes[id];
            p.bien(Object.assign({salida: '', valor: null, figuras: [], segundos: 0, sesion: 'js-' + sesion}, resultado));
        });
    }

    window.LibroEjecutores = window.LibroEjecutores || {};
    window.LibroEjecutores.javascript = {
        sesion: function () { return Promise.resolve('js-' + sesion); },
        ejecutar: function (codigo, opciones) {
            if (!worker) { nuevo(); }
            opciones = opciones || {};
            return new Promise(function (bien) {
                var id = ++numero, canvas = null, lienzo = null;
                if (LIENZO_POSIBLE) {                // (su lienzo, por si lo pide: si no, se descarta)
                    canvas = document.createElement('canvas');
                    canvas.className = 'ej-lienzo';
                    lienzo = canvas.transferControlToOffscreen();
                }
                pendientes[id] = {bien: bien, inicio: performance.now(), canvas: canvas};
                if (opciones.julia) { puentes[id] = opciones.julia; }
                // (apuntado ya: lo que el bloque escucha en él llega antes que su resultado)
                if (canvas) { lienzosDeLaPagina[id] = {canvas: canvas, worker: worker, escucha: {}}; }
                worker.postMessage({id: id, codigo: codigo, consola: !!opciones.consola, base: opciones.base,
                                    bloque: opciones.bloque, lienzo: lienzo, compartido: opciones.compartido || {}},
                                   lienzo ? [lienzo] : []);
            });
        },
        reiniciar: function () { nuevo(); cortarPendientes({error: t('Sesión reiniciada')}); return Promise.resolve('js-' + sesion); },
        detener: function () { nuevo(); cortarPendientes({error: t('Detenido'), detenido: true}); return Promise.resolve(); }
    };
})();
