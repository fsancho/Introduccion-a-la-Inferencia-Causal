/* =====================================================================
   ejecutor_python.js — el EJECUTOR de los bloques `~~~~ Python live`, EN EL NAVEGADOR, con
   PYODIDE (Python compilado a WebAssembly) del sistema de códices. Lo carga md/ejecutable.js la
   primera vez que se ejecuta un bloque de Python; no necesita el servidor del códice: funciona
   igual en la web publicada. Pyodide se descarga de su CDN (VERSION_PYODIDE, abajo): la primera
   vez tarda unos segundos (el navegador lo guarda para las siguientes) y necesita conexión.

   El código corre en un WEB WORKER (de tipo módulo): un bucle que no termina no cuelga la página, y «Detener»
   lo corta (se descarta el worker y la sesión empieza de cero, como al cortar Julia). Los
   bloques de una página comparten sus variables (un mismo espacio de nombres, como un cuaderno
   de Jupyter). Se admite `await` de primer nivel.

   Los PAQUETES se cargan solos al importarlos: los que trae Pyodide (numpy, pandas, scipy,
   scikit-learn, statsmodels, networkx, matplotlib, sympy… la lista, en su pyodide-lock.json) y,
   si no, los de PyPI escritos solo en Python (micropip; NOMBRES_EN_PYPI, abajo, cuando el nombre
   del import no es el del paquete). Lo que tiene código nativo sin versión para WebAssembly
   (PyTorch, TensorFlow, numba…) no se puede usar aquí: haría falta un servidor de Python.
   Las LIBRERÍAS del códice ([codigo.python] librerias de libro.toml; módulos `x.py` y paquetes
   `x/__init__.py`) se importan sin más, `import Ejemplo`: se leen de su carpeta de la web al
   importarlas. Un módulo ya importado no se vuelve a leer: tras cambiar una librería,
   «Reiniciar».

   Lo que se ve de un bloque: lo que escribe (print, y los errores y avisos), el VALOR de su
   última expresión (su repr, como en la consola; un `;` al final lo calla) y sus FIGURAS de
   matplotlib (todas las que queden abiertas al acabar, como en Jupyter; plt.show() no hace
   falta, y se cierran).

   window.LibroEjecutores.python = {sesion, ejecutar(codigo, {consola, base, progreso}),
   reiniciar, detener}: lo que md/ejecutable.js espera de un ejecutor en el navegador (progreso,
   si se da, recibe los avisos de lo que tarda: «cargando Python…», «instalando causal-learn…»).
   El resultado tiene la forma del de /api/ejecutar: {salida, valor, figuras, error, segundos,
   sesion} (y, en modo consola, «consola»: una entrada por sentencia).

   DE PYTHON A JULIA: `await julia(código, variables)` pide a la sesión de Julia de la página (en el
   servidor del códice) que ejecute el código con las variables definidas antes (un diccionario de
   datos: números, textos, listas, arrays de numpy…) y da su VALOR como datos (una matriz, la lista de
   sus filas). La petición la hace la página, como la de los bloques de JavaScript (md/ejecutable.js):
   antes, ejecuta los bloques de Julia anteriores que falten. Sin servidor, un error ErrorDeJulia.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    // Los textos que ponen el WORKER y el ayudante de Python (allí no hay md/idioma.js): ya traducidos, con sus huecos
    // {x} sin rellenar; el worker los recibe como argumento (y el ayudante, de él: js.textosCodice) y los rellena
    var TEXTOS_WORKER = {
        cargandoPython: t('cargando Python…'),
        cargando: t('cargando {paquetes}…'),
        yMas: t('{paquetes} y {n} más'),
        ejecutando: t('ejecutando…'),
        instalando: t('instalando {paquetes}…'),
        noInstalable: t('No se puede instalar {paquetes} en el navegador: {error} (Pyodide solo admite paquetes escritos en Python o compilados para él)'),
        variablesDiccionario: t('julia(código, variables): las variables van en un diccionario, {nombre: valor}')
    };

    var VERSION_PYODIDE = '314.0.8';
    var URL_PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v' + VERSION_PYODIDE + '/full/';

    // ── Lo que corre DENTRO del worker (se le pasa como texto: Function.toString) ──────────────
    function trabajador(URL_PYODIDE, AYUDANTE, TEXTOS) {
        // (los textos para el lector, con sus huecos {x} rellenos; el ayudante de Python los lee en JSON)
        function texto_(clave, datos) {
            return String(TEXTOS[clave]).replace(/\{(\w+)\}/g, function (m, k) { return datos && k in datos ? datos[k] : m; });
        }
        self.textosCodice = JSON.stringify(TEXTOS);
        var py = null, listo = null, ejecutarPy = null, salida = [], actual = null, instalando = false;

        // (mientras se instala un paquete, lo que escribe Pyodide de sus descargas no va a la salida del bloque)
        function avisar(texto, instalandoAhora) {
            instalando = !!instalandoAhora;
            if (actual !== null) { postMessage({id: actual, progreso: texto}); }
        }
        self.avisarCodice = avisar;               // (el ayudante de Python lo llama: «instalando…», con true)

        // julia(…) del ayudante de Python: la petición la hace la página; la respuesta, en JSON ({datos, salida, error})
        var pedidas = {}, numPedida = 0;
        self.pedirJuliaCodice = function (codigo, variables) {
            return new Promise(function (bien) {
                var n = ++numPedida;
                pedidas[n] = bien;
                postMessage({julia: n, ejecucion: actual, codigo: String(codigo), variables: JSON.parse(variables)});
            });
        };

        function cargar() {
            if (listo) { return listo; }
            avisar(texto_('cargandoPython'));
            listo = import(URL_PYODIDE + 'pyodide.mjs').then(function (m) {
                // (las figuras de matplotlib, sin ventana; las barras de progreso de tqdm, apagadas: en la salida de un
                //  bloque serían una línea por cada paso)
                return m.loadPyodide({indexURL: URL_PYODIDE, env: {MPLBACKEND: 'Agg', TQDM_DISABLE: '1'}});
            }).then(function (p) {
                py = p;
                py.setStdout({batched: function (s) { if (!instalando) { salida.push(s); } }});
                py.setStderr({batched: function (s) { if (!instalando) { salida.push(s); } }});
                var espacio = py.toPy({});
                py.runPython(AYUDANTE, {globals: espacio});
                ejecutarPy = espacio.get('ejecutar');
            });
            listo.catch(function () { listo = null; });     // (sin conexión: se reintenta en el próximo bloque)
            return listo;
        }

        self.onmessage = function (e) {
            var d = e.data;
            if (d.respuestaJulia) {
                var bien = pedidas[d.respuestaJulia];
                delete pedidas[d.respuestaJulia];
                if (bien) { bien(JSON.stringify({datos: d.datos === undefined ? null : d.datos, salida: d.salida || '', error: d.error || null})); }
                return;
            }
            actual = d.id;
            salida = [];
            cargar().then(function () {
                // los paquetes que trae Pyodide, antes de ejecutar (los demás, con micropip, en el ayudante)
                return py.loadPackagesFromImports(d.codigo, {
                    messageCallback: function (m) {
                        var c = /^Loading (.+)$/.exec(m);
                        var ps = c ? c[1].split(', ') : [];
                        if (c) {
                            var lista = ps.slice(0, 4).join(', ');
                            if (ps.length > 4) { lista = texto_('yMas', {paquetes: lista, n: ps.length - 4}); }
                            avisar(texto_('cargando', {paquetes: lista}));
                        }
                    },
                    errorCallback: function () {}
                }).catch(function () {});
            }).then(function () {
                avisar(texto_('ejecutando'));
                return ejecutarPy(d.codigo, !!d.consola, d.base || '', JSON.stringify(d.compartido || {}));
            }).then(function (json) {
                var r = JSON.parse(json);            // (lo que no pasa por sys.stdout, delante)
                r.salida = salida.concat(r.salida ? [r.salida] : []).join('\n');
                postMessage({id: d.id, resultado: r});
            }, function (err) {
                postMessage({id: d.id, resultado: {salida: salida.join('\n'), valor: null, figuras: [],
                                                   error: String(err && err.message || err)}});
            });
        };
    }

    // ── El ayudante, en Python: importar las librerías del códice, instalar lo que falte,
    //    ejecutar con la última expresión como valor, recoger las figuras y escribir los errores ──
    var AYUDANTE = [
        'import sys, io, re, json, ast, base64, linecache, traceback, warnings, contextlib, importlib.abc, importlib.util',
        'from pyodide.code import eval_code_async, find_imports',
        'import js',
        '',
        'NOMBRES_EN_PYPI = {"causallearn": "causal-learn", "sklearn": "scikit-learn", "PIL": "pillow", "yaml": "pyyaml",',
        '                   "bs4": "beautifulsoup4", "cv2": "opencv-python", "skimage": "scikit-image", "dateutil": "python-dateutil"}',
        'BLOQUE = "<bloque>"',
        'BASE = [""]',
        'ESPACIO = {"__name__": "__main__", "__builtins__": __builtins__}',
        'warnings.filterwarnings("ignore", message=".*non-interactive.*")   # plt.show() con Agg',
        'warnings.filterwarnings("ignore", message="tqdm:disabling monitor support")   # (en el navegador no hay hilos)',
        '',
        '# Los textos para el lector, en el idioma del códice (los traduce la página: js.textosCodice), con sus huecos {x}',
        'TEXTOS = json.loads(js.textosCodice)',
        'def texto_codice(clave, **datos):',
        '    return re.sub(r"\\{(\\w+)\\}", lambda m: str(datos[m.group(1)]) if m.group(1) in datos else m.group(0), TEXTOS[clave])',
        '',
        '# Las librerías del códice: un buscador de módulos, el ÚLTIMO de sys.meta_path, que los lee de la web',
        'class Librerias(importlib.abc.MetaPathFinder, importlib.abc.Loader):',
        '    def __init__(self):',
        '        self.textos, self.faltan = {}, set()',
        '    def leer(self, ruta):',
        '        url = BASE[0] + ruta',
        '        if not BASE[0] or url in self.faltan:',
        '            return None',
        '        try:',
        '            r = js.XMLHttpRequest.new()',
        '            r.open("GET", url, False)',
        '            r.send()',
        '            if r.status == 200:',
        '                return r.responseText',
        '        except Exception:',
        '            pass',
        '        self.faltan.add(url)',
        '        return None',
        '    def find_spec(self, nombre, ruta=None, objetivo=None):',
        '        rel = nombre.replace(".", "/")',
        '        for fichero, paquete in ((rel + ".py", False), (rel + "/__init__.py", True)):',
        '            texto = self.leer(fichero)',
        '            if texto is not None:',
        '                self.textos[nombre] = texto',
        '                linecache.cache[fichero] = (len(texto), None, texto.splitlines(True), fichero)',
        '                return importlib.util.spec_from_loader(nombre, self, origin=fichero, is_package=paquete)',
        '        return None',
        '    def create_module(self, spec):',
        '        return None',
        '    def exec_module(self, modulo):',
        '        spec = modulo.__spec__',
        '        modulo.__file__ = spec.origin',
        '        exec(compile(self.textos[spec.name], spec.origin, "exec"), modulo.__dict__)',
        'sys.meta_path.append(Librerias())',
        '',
        'class NoInstalable(Exception):',
        '    pass',
        '',
        'async def instalar_lo_que_falte(codigo):',
        '    faltan = []',
        '    for nombre in find_imports(codigo):',
        '        raiz = nombre.split(".")[0]',
        '        if raiz in sys.modules:',
        '            continue',
        '        try:',
        '            if importlib.util.find_spec(raiz) is not None:',
        '                continue',
        '        except Exception:',
        '            continue',
        '        if NOMBRES_EN_PYPI.get(raiz, raiz) not in faltan:',
        '            faltan.append(NOMBRES_EN_PYPI.get(raiz, raiz))',
        '    if not faltan:',
        '        return',
        '    js.avisarCodice(texto_codice("instalando", paquetes=", ".join(faltan)), True)',
        '    import pyodide_js',
        '    await pyodide_js.loadPackage("micropip")',
        '    import micropip',
        '    try:',
        '        await micropip.install(faltan)',
        '    except Exception as e:',
        '        raise NoInstalable(texto_codice("noInstalable", paquetes=", ".join(faltan), error=str(e).strip().split("\\n")[0])) from None',
        '    finally:',
        '        js.avisarCodice(texto_codice("ejecutando"))',
        '    importlib.invalidate_caches()',
        '',
        'def figuras():',
        '    plt = sys.modules.get("matplotlib.pyplot")',
        '    if plt is None:',
        '        return []',
        '    r = []',
        '    for n in plt.get_fignums():',
        '        b = io.BytesIO()',
        '        plt.figure(n).savefig(b, format="png", bbox_inches="tight", dpi=100)',
        '        r.append({"tipo": "image/png", "datos": base64.b64encode(b.getvalue()).decode()})',
        '    plt.close("all")',
        '    return r',
        '',
        'def texto_del_error(e):',
        '    te = traceback.TracebackException.from_exception(e)',
        '    pila = list(te.stack)',
        '    i = next((k for k, f in enumerate(pila) if f.filename == BLOQUE), None)',
        '    pila = [f for f in pila[i:] if f.filename != "<exec>"] if i is not None else []   # (sin las del ayudante)',
        '    te.stack = traceback.StackSummary.from_list(pila)',
        '    return "".join(te.format()).rstrip()',
        '',
        '# Compartir con los bloques de otros lenguajes: compartir(nombre, valor) deja datos simples (los arrays de numpy,',
        '# listas; una tabla de pandas, un diccionario columna → lista); lo de los demás, en compartido["nombre"]',
        'COMPARTIDO = {}',
        'def a_datos(x):',
        '    import math',
        '    if x is None or isinstance(x, (bool, int, str)):',
        '        return x',
        '    if isinstance(x, float):',
        '        return x if math.isfinite(x) else None',
        '    if isinstance(x, complex):',
        '        return [a_datos(x.real), a_datos(x.imag)]',
        '    if type(x).__module__.startswith("pandas") and hasattr(x, "columns"):',
        '        return a_datos(x.to_dict(orient="list"))',
        '    if hasattr(x, "tolist"):',
        '        return a_datos(x.tolist())',
        '    if isinstance(x, dict):',
        '        return {str(k): a_datos(v) for k, v in x.items()}',
        '    if isinstance(x, (list, tuple, set, frozenset, range)):',
        '        return [a_datos(v) for v in x]',
        '    if hasattr(x, "__dict__"):',
        '        return {k: a_datos(v) for k, v in vars(x).items() if not k.startswith("_")}',
        '    return str(x)',
        'def compartir(nombre, valor):',
        '    # (deja valor, en datos simples, a los bloques de otros lenguajes: compartido.nombre en JavaScript)',
        '    COMPARTIDO[str(nombre)] = a_datos(valor)',
        'ESPACIO["compartir"] = compartir',
        '',
        '# De Python a Julia: await julia(código, variables) calcula en la sesión de Julia de la página (servidor del códice)',
        'class ErrorDeJulia(Exception):',
        '    pass',
        'async def julia(codigo, variables=None):',
        '    # (las variables, un diccionario {nombre: valor} de datos; el valor del código vuelve como datos)',
        '    import js',
        '    if variables is not None and not isinstance(variables, dict):',
        '        raise TypeError(texto_codice("variablesDiccionario"))',
        '    r = json.loads(await js.pedirJuliaCodice(str(codigo), json.dumps(a_datos(variables or {}))))',
        '    if r["salida"]:',
        '        print(r["salida"].rstrip("\\n"))',
        '    if r["error"]:',
        '        raise ErrorDeJulia(r["error"])',
        '    return r["datos"]',
        'ESPACIO["julia"] = julia',
        'ESPACIO["ErrorDeJulia"] = ErrorDeJulia',
        'ESPACIO["compartido"] = {}',
        '# Los mismos con su nombre en INGLÉS (diseno/PLAN_IDIOMAS.md, fase 1, paso 1.5): share, shared, JuliaError',
        'ESPACIO["share"] = compartir',
        'ESPACIO["JuliaError"] = ErrorDeJulia',
        'ESPACIO["shared"] = ESPACIO["compartido"]',
        '',
        'async def uno(codigo):',
        '    COMPARTIDO.clear()',
        '    linecache.cache[BLOQUE] = (len(codigo), None, codigo.splitlines(True), BLOQUE)',
        '    valor, error, escrito = None, None, io.StringIO()',
        '    with contextlib.redirect_stdout(escrito), contextlib.redirect_stderr(escrito):',
        '        try:',
        '            await instalar_lo_que_falte(codigo)',
        '            v = await eval_code_async(codigo, globals=ESPACIO, filename=BLOQUE)',
        '            if v is not None:',
        '                valor = repr(v)',
        '        except NoInstalable as e:',
        '            error = str(e)',
        '        except BaseException as e:',
        '            error = texto_del_error(e)',
        '        figs = figuras()',
        '    return {"salida": escrito.getvalue().rstrip("\\n"), "valor": valor, "error": error, "figuras": figs,',
        '            "compartido": dict(COMPARTIDO) or None}',
        '',
        '# Las sentencias de primer nivel, cada una con su texto (modo consola)',
        'def sentencias(codigo):',
        '    lineas = codigo.splitlines(True)',
        '    r = []',
        '    for n in ast.parse(codigo).body:',
        '        desde = min([n.lineno] + [d.lineno for d in getattr(n, "decorator_list", [])])',
        '        r.append("".join(lineas[desde - 1:n.end_lineno]).rstrip())',
        '    return r',
        '',
        'async def ejecutar(codigo, consola, base, compartido):',
        '    BASE[0] = base',
        '    ESPACIO["compartido"] = ESPACIO["shared"] = json.loads(compartido or "{}")',
        '    if not consola:',
        '        r = await uno(codigo)',
        '        return json.dumps(r)',
        '    try:',
        '        trozos = sentencias(codigo)',
        '    except SyntaxError as e:',
        '        return json.dumps({"salida": "", "valor": None, "error": texto_del_error(e), "figuras": []})',
        '    entradas, todo = [], {}',
        '    for s in trozos:',
        '        r = await uno(s)',
        '        r["codigo"] = s',
        '        todo.update(r.pop("compartido") or {})',
        '        entradas.append(r)',
        '        if r["error"]:',
        '            break',
        '    return json.dumps({"salida": "", "valor": None, "error": None, "figuras": [], "consola": entradas,',
        '                       "compartido": todo or None})'
    ].join('\n');

    // ── En la página: el worker de la sesión y las peticiones pendientes ──────────────────────
    var worker = null, numero = 0, sesion = 0, pendientes = {}, puentes = {};
    // julia(…) de un bloque: la hace la página (md/ejecutable.js da el puente de cada ejecución) y contesta al worker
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
    function nuevo() {
        if (worker) { worker.terminate(); }
        var fuente = '(' + trabajador.toString() + ')(' + JSON.stringify(URL_PYODIDE) + ', ' + JSON.stringify(AYUDANTE) + ', ' +
                     JSON.stringify(TEXTOS_WORKER) + ')';
        var url = URL.createObjectURL(new Blob([fuente], {type: 'text/javascript'}));
        worker = new Worker(url, {type: 'module'});     // (Pyodide ya no admite workers clásicos)
        URL.revokeObjectURL(url);
        sesion++;
        var este = worker;
        worker.onmessage = function (e) {
            if (e.data.julia) { pedirAJulia(este, e.data); return; }
            var p = pendientes[e.data.id];
            if (!p) { return; }
            if (e.data.progreso) { if (p.progreso) { p.progreso(e.data.progreso); } return; }
            delete pendientes[e.data.id];
            var r = e.data.resultado;
            r.segundos = Math.round((performance.now() - p.inicio) / 10) / 100;
            r.sesion = 'py-' + sesion;
            p.bien(r);
        };
        worker.onerror = function (e) {
            e.preventDefault();
            cortarPendientes({error: t('No se ha podido cargar Python (Pyodide) en el navegador: ¿hay conexión? {error}', {error: e.message || ''})});
            worker = null;
        };
    }
    function cortarPendientes(resultado) {
        Object.keys(pendientes).forEach(function (id) {
            var p = pendientes[id];
            delete pendientes[id];
            p.bien(Object.assign({salida: '', valor: null, figuras: [], segundos: 0, sesion: 'py-' + sesion}, resultado));
        });
    }

    window.LibroEjecutores = window.LibroEjecutores || {};
    window.LibroEjecutores.python = {
        sesion: function () { return Promise.resolve('py-' + sesion); },
        ejecutar: function (codigo, opciones) {
            if (!worker) { nuevo(); }
            opciones = opciones || {};
            return new Promise(function (bien) {
                var id = ++numero;
                pendientes[id] = {bien: bien, inicio: performance.now(), progreso: opciones.progreso};
                if (opciones.julia) { puentes[id] = opciones.julia; }
                worker.postMessage({id: id, codigo: codigo, consola: !!opciones.consola, base: opciones.base,
                                    compartido: opciones.compartido || {}});
            });
        },
        reiniciar: function () { nuevo(); cortarPendientes({error: t('Sesión reiniciada')}); return Promise.resolve('py-' + sesion); },
        detener: function () { nuevo(); cortarPendientes({error: t('Detenido'), detenido: true}); return Promise.resolve(); }
    };
})();
