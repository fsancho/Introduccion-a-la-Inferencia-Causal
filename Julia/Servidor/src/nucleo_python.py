"""
nucleo_python.py — el NÚCLEO DE PYTHON del servidor del códice: ejecuta los bloques `~~~~ Python live` de las páginas
con el Python del ordenador del lector (el que prepara uv, con los paquetes que el códice declara en libro.toml,
[codigo.python] paquetes). Lo lanza el servidor (src/python.jl), y también guardar_resultados.jl; nunca se arranca a
mano. Es un PROCESO HIJO, sin puerto: el servidor le manda cada petición como una línea JSON por su entrada y él
contesta con otra por su salida. Así funciona CUALQUIER paquete de Python que se pueda instalar (dowhy, PyTorch…),
también los que no corren en el navegador (md/ejecutor_python.js, Pyodide, que se usa cuando no hay servidor).

Hace lo mismo que el ejecutor del navegador (md/ejecutor_python.js), con la misma forma de resultado que
/api/ejecutar: cada página, su espacio de nombres (como un cuaderno de Jupyter); el valor de la última expresión (su
repr; un `;` lo calla); lo que escribe (print, avisos, errores con las líneas del bloque); las figuras de matplotlib
que quedan abiertas (PNG); `await` de primer nivel; el modo consola (sentencia a sentencia); compartir(nombre, valor)
y compartido["nombre"] con los bloques de otros lenguajes; y `await julia(código, variables)`, que el servidor
calcula en la sesión de Julia de la página. Las librerías del códice ([codigo.python] librerias) se importan sin más;
si una cambia, se vuelve a leer al importarla de nuevo.

Los avisos (warnings) y los errores NO llevan rutas del ordenador: un fichero de una librería se nombra desde su
paquete (`dowhy/causal_model.py`), porque las salidas se guardan y se publican con el códice. Cada aviso distinto
sale una vez por bloque (algunas librerías repiten el mismo cientos de veces).

Peticiones (una línea JSON cada una):
  {"op": "ejecutar", "id": n, "pagina": p, "codigo": c, "consola": bool, "carpeta": ruta, "compartido": {...}}
      → {"id": n, "resultado": {salida, valor, figuras, error, segundos, sesion, compartido?, consola?}}
        (mientras, si el bloque llama a julia(…): {"julia": k, "codigo": c, "variables": {...}}, y espera
         {"op": "julia", "julia": k, "datos": …, "salida": s, "error": e})
  {"op": "sesion" | "reiniciar", "id": n, "pagina": p}  → {"id": n, "sesion": s}
Al arrancar escribe {"listo": true, "version": "3.12.…"}.
"""

import ast, asyncio, base64, contextlib, io, json, linecache, math, os, sys, tempfile, time, traceback, types, warnings

# ── El canal con el servidor: la entrada y la salida de verdad, apartadas. Lo que escriba un bloque, o una librería
#    con código nativo, no puede colarse en él; input() no lee las peticiones (da fin de fichero) ──
_entrada = os.fdopen(os.dup(0), "r", encoding="utf-8", newline="\n")
_salida = os.fdopen(os.dup(1), "w", encoding="utf-8", newline="\n")
_nulo = os.open(os.devnull, os.O_RDWR)
os.dup2(_nulo, 0)
os.dup2(_nulo, 1)
sys.stdin = io.StringIO("")
sys.stdout = io.StringIO()

def enviar(x):
    _salida.write(json.dumps(x, ensure_ascii=False) + "\n")
    _salida.flush()

def recibir():
    linea = _entrada.readline()
    if not linea:
        sys.exit(0)                     # (el servidor se ha cerrado)
    return json.loads(linea)

# Los textos para el lector, en el idioma del códice: los traduce el servidor (CODICE_TEXTOS_PYTHON, JSON)
TEXTOS = json.loads(os.environ.get("CODICE_TEXTOS_PYTHON") or "{}")
def texto(clave, defecto, **datos):
    s = TEXTOS.get(clave, defecto)
    for k, v in datos.items():
        s = s.replace("{" + k + "}", str(v))
    return s

warnings.filterwarnings("ignore", message=".*non-interactive.*")      # plt.show() sin ventana
warnings.filterwarnings("ignore", category=SyntaxWarning)              # (los de las librerías instaladas, al compilarlas)
BLOQUE = "<bloque>"
MAX_TEXTO = 30_000

def sin_ruta(fichero):
    """El nombre de un fichero sin la ruta del ordenador: desde su paquete si es de una librería instalada."""
    if fichero == BLOQUE:
        return fichero
    partes = fichero.replace("\\", "/").split("/")
    for marca in ("site-packages", "dist-packages", "Lib", "lib"):
        if marca in partes[:-1]:
            i = len(partes) - 1 - partes[::-1].index(marca)
            return "/".join(partes[i + 1:])
    return partes[-1]

AVISADOS = set()     # los avisos que ya ha escrito el bloque en curso
def mostrar_aviso(mensaje, categoria, fichero, linea, file=None, line=None):
    clave = (categoria, str(mensaje))
    if clave in AVISADOS:
        return
    AVISADOS.add(clave)
    donde = f" ({sin_ruta(fichero)}:{linea})" if fichero != BLOQUE else f" ({texto('linea', 'línea {n}', n=linea)})"
    sys.stderr.write(f"{categoria.__name__}: {mensaje}{donde}\n")
warnings.showwarning = mostrar_aviso
PROCESO = format(os.getpid(), "x")

# ── Las sesiones: una por página ──
class Sesion:
    contador = 0
    def __init__(self):
        Sesion.contador += 1
        self.id = "py-" + PROCESO + "-" + str(Sesion.contador)
        self.espacio = {"__name__": "__main__", "__builtins__": __builtins__}
        self.directorio = tempfile.mkdtemp(prefix="codice_py_")    # (los ficheros que escriba el código)
        self.espacio.update(compartir=compartir, share=compartir, julia=julia, ErrorDeJulia=ErrorDeJulia,
                            JuliaError=ErrorDeJulia)

SESIONES = {}
def sesion(pagina):
    if pagina not in SESIONES:
        SESIONES[pagina] = Sesion()
    return SESIONES[pagina]

# ── Las librerías del códice: su carpeta, en sys.path; si un fichero cambia, se olvida su módulo (el próximo import
#    lo vuelve a leer, como el include de Julia) ──
CARPETAS = []
CARGADOS = {}                           # módulo → fecha de su fichero al cargarlo
def preparar_librerias(carpeta):
    if carpeta and os.path.isdir(carpeta) and carpeta not in CARPETAS:
        CARPETAS.append(carpeta)
        sys.path.insert(0, carpeta)
    for nombre, modulo in list(sys.modules.items()):
        f = getattr(modulo, "__file__", None)
        if not f or not any(os.path.abspath(f).startswith(os.path.abspath(c) + os.sep) for c in CARPETAS):
            continue
        try:
            fecha = os.path.getmtime(f)
        except OSError:
            fecha = None
        if nombre in CARGADOS and CARGADOS[nombre] != fecha:
            del sys.modules[nombre]
            CARGADOS.pop(nombre, None)
        else:
            CARGADOS[nombre] = fecha

# ── Compartir con los bloques de otros lenguajes ──
COMPARTIDO = {}
def a_datos(x):
    if x is None or isinstance(x, (bool, int, str)):
        return x
    if isinstance(x, float):
        return x if math.isfinite(x) else None
    if isinstance(x, complex):
        return [a_datos(x.real), a_datos(x.imag)]
    if type(x).__module__.startswith("pandas") and hasattr(x, "columns"):
        return a_datos(x.to_dict(orient="list"))
    if hasattr(x, "tolist"):
        return a_datos(x.tolist())
    if isinstance(x, dict):
        return {str(k): a_datos(v) for k, v in x.items()}
    if isinstance(x, (list, tuple, set, frozenset, range)):
        return [a_datos(v) for v in x]
    if hasattr(x, "__dict__"):
        return {k: a_datos(v) for k, v in vars(x).items() if not k.startswith("_")}
    return str(x)

def compartir(nombre, valor):
    """compartir(nombre, valor): deja valor, en datos simples, a los bloques de otros lenguajes de la página."""
    COMPARTIDO[str(nombre)] = a_datos(valor)

# ── De Python a Julia: await julia(código, variables), en la sesión de Julia de la página (la calcula el servidor) ──
class ErrorDeJulia(Exception):
    pass

_pedidas = [0]
async def julia(codigo, variables=None):
    """await julia(código, variables): el valor de `código` en la sesión de Julia de la página, como datos."""
    if variables is not None and not isinstance(variables, dict):
        raise TypeError(texto("variablesDiccionario", "julia(código, variables): las variables van en un diccionario, {nombre: valor}"))
    _pedidas[0] += 1
    enviar({"julia": _pedidas[0], "codigo": str(codigo), "variables": a_datos(variables or {})})
    r = recibir()
    if r.get("salida"):
        print(r["salida"].rstrip("\n"))
    if r.get("error"):
        raise ErrorDeJulia(r["error"])
    return r.get("datos")

# ── Ejecutar ──
def figuras():
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return []
    r = []
    for n in plt.get_fignums():
        b = io.BytesIO()
        plt.figure(n).savefig(b, format="png", bbox_inches="tight", dpi=100)
        r.append({"tipo": "image/png", "datos": base64.b64encode(b.getvalue()).decode()})
    plt.close("all")
    return r

def texto_del_error(e):
    te = traceback.TracebackException.from_exception(e)
    pila = list(te.stack)
    i = next((k for k, f in enumerate(pila) if f.filename == BLOQUE), None)
    pila = pila[i:] if i is not None else []                                   # (sin las de este núcleo)
    for f in pila:
        f.filename = sin_ruta(f.filename)
    te.stack = traceback.StackSummary.from_list(pila)
    return "".join(te.format()).rstrip()

def recortar(s):
    return s if s is None or len(s) <= MAX_TEXTO else s[:MAX_TEXTO] + "\n… " + texto("recortada", "(salida recortada: {n} caracteres)", n=len(s))

BANDERAS = ast.PyCF_ALLOW_TOP_LEVEL_AWAIT
BUCLE = asyncio.new_event_loop()
def evaluar(codigo_objeto, espacio):
    r = eval(codigo_objeto, espacio)
    if codigo_objeto.co_flags & 0x80:    # (CO_COROUTINE: tiene await de primer nivel)
        r = BUCLE.run_until_complete(r)
    return r

def callado(codigo):
    """¿Acaba en ';'? (como en la consola de IPython, no se muestra el valor)"""
    lineas = [l.split("#")[0] for l in codigo.splitlines()]
    return "\n".join(lineas).rstrip().endswith(";")

def uno(s, codigo):
    """Ejecuta un trozo de código en la sesión: (escrito, valor, error, figuras)."""
    linecache.cache[BLOQUE] = (len(codigo), None, codigo.splitlines(True), BLOQUE)
    valor, error, escrito = None, None, io.StringIO()
    AVISADOS.clear()
    anterior = os.getcwd()
    with contextlib.redirect_stdout(escrito), contextlib.redirect_stderr(escrito):
        try:
            os.chdir(s.directorio)
            arbol = ast.parse(codigo, BLOQUE)
            ultima = arbol.body[-1] if arbol.body and isinstance(arbol.body[-1], ast.Expr) else None
            if ultima is not None:
                arbol.body.pop()
            evaluar(compile(arbol, BLOQUE, "exec", flags=BANDERAS), s.espacio)
            if ultima is not None:
                v = evaluar(compile(ast.Expression(ultima.value), BLOQUE, "eval", flags=BANDERAS), s.espacio)
                if v is not None and not callado(codigo):
                    valor = repr(v)
        except BaseException as e:
            if isinstance(e, SystemExit) and not e.code:
                pass
            else:
                error = texto_del_error(e)
        finally:
            os.chdir(anterior)
        try:
            figs = figuras()
        except Exception:
            figs = []
    return escrito.getvalue().rstrip("\n"), valor, error, figs

def sentencias(codigo):
    lineas = codigo.splitlines(True)
    r = []
    for n in ast.parse(codigo).body:
        desde = min([n.lineno] + [d.lineno for d in getattr(n, "decorator_list", [])])
        r.append("".join(lineas[desde - 1:n.end_lineno]).rstrip())
    return r

def ejecutar(d):
    s = sesion(d["pagina"])
    preparar_librerias(d.get("carpeta") or "")
    compartido = d.get("compartido") or {}
    s.espacio["compartido"] = s.espacio["shared"] = compartido
    COMPARTIDO.clear()
    t0 = time.time()
    if not d.get("consola"):
        escrito, valor, error, figs = uno(s, d["codigo"])
        r = {"salida": recortar(escrito), "valor": recortar(valor), "error": error, "figuras": figs}
    else:
        try:
            trozos = sentencias(d["codigo"])
            entradas = []
            for trozo in trozos:
                escrito, valor, error, figs = uno(s, trozo)
                entradas.append({"codigo": trozo, "salida": recortar(escrito), "valor": recortar(valor), "error": error,
                                 "figuras": figs})
            r = {"salida": "", "valor": None, "error": None, "figuras": [], "consola": entradas}
        except SyntaxError as e:
            r = {"salida": "", "valor": None, "error": texto_del_error(e), "figuras": []}
    if COMPARTIDO:
        r["compartido"] = dict(COMPARTIDO)
    r["segundos"] = round(time.time() - t0, 2)
    r["sesion"] = s.id
    return r

enviar({"listo": True, "version": sys.version.split()[0]})
while True:
    d = recibir()
    op = d.get("op")
    try:
        if op == "ejecutar":
            enviar({"id": d["id"], "resultado": ejecutar(d)})
        elif op == "sesion":
            enviar({"id": d["id"], "sesion": sesion(d["pagina"]).id})
        elif op == "reiniciar":
            SESIONES.pop(d["pagina"], None)
            enviar({"id": d["id"], "sesion": sesion(d["pagina"]).id})
        elif op == "julia":
            pass                        # (una respuesta que ya no espera nadie)
    except BaseException as e:          # (un fallo de este núcleo, no del bloque: que no se pierda la petición)
        enviar({"id": d.get("id"), "resultado": {"salida": "", "valor": None, "figuras": [], "segundos": 0,
                                                  "error": "".join(traceback.format_exception(e)).rstrip()}})
