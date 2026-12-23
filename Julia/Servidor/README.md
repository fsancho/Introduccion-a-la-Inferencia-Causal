# Servidor del libro: bloques de Julia ejecutables

Para el alumno: `index.html` de esta carpeta (cómo arrancarlo y usar los bloques).
Aquí, los detalles técnicos.

## Piezas

| Fichero | Qué hace |
|---|---|
| `arrancar.jl` (`.bat`, `.sh`) | `Pkg.instantiate` de los dos entornos, arranca el servidor en el primer puerto libre entre `127.0.0.1:8100` y el 8119 (si el de esta copia ya está en marcha, abre ese) y abre la portada |
| `src/puertos.jl` | el rango de puertos del servidor (`PUERTOS_LIBRO`) y cómo se ve si uno está libre |
| `src/arranque.jl`, `paginas/arrancando.html` | la PÁGINA DE ARRANQUE (módulo `Arranque`, solo con Sockets y `src/idioma.jl`): desde el primer segundo, en el puerto del programa, cuenta en el navegador sus fases y la salida de Pkg; al acabar, deja el puerto al programa de verdad, que responde `/arranque` con `{listo}`, y la página se va a su destino. La usan este servidor, el panel (`herramientas/panel/panel.jl`) y el Scriptorium (`biblioteca/biblioteca.jl`), cada uno con su perfil; sin navegador (`CODICE_NO_NAVEGADOR`), no hace nada |
| `src/acompanantes.jl` | los servidores acompañantes de `libro.toml` (`[[servidores]]`), con su puerto fijo o su rango |
| `src/ServidorLibro.jl` | servidor HTTP (HTTP.jl): sirve la carpeta del libro y la API `/api/…`; gestiona el proceso de trabajo |
| `src/ejecutor.jl` | módulo `Ejecutor`, que corre en el PROCESO DE TRABAJO: sesiones, ejecución, captura de salida y figuras |
| `src/python.jl`, `src/nucleo_python.py` | el NÚCLEO DE PYTHON (módulo `NucleoPython`): si el códice tiene `[codigo.python]` y el ordenador uv, un proceso hijo con el Python de verdad y los paquetes de `[codigo.python] paquetes` (los instala uv la primera vez), que ejecuta los bloques de Python con su protocolo de líneas JSON (sin puerto). Solo Base: lo usa también `guardar_resultados.jl`. `CODICE_SIN_PYTHON=1` lo apaga; `CODICE_UV`, dónde está uv |
| `guardar_resultados.jl` | precalcula las salidas de los bloques de una página → `<página>.salidas.js` |
| `../../md/ejecutable.js`, `ejecutable.css` | el widget de las páginas (lo carga `md/tema.js`) |
| `../../md/servidor.js` | dónde está el servidor del lector: busca entre el 8100 y el 8119 el que da la clave de su códice en `/api/salud` |

Entornos: el servidor usa el de esta carpeta (`HTTP`, `JSON`, `Distributed`); el proceso de trabajo,
el de la raíz del libro (el de los ejemplos), que no cambia.

## API

| Ruta | Entrada (JSON) | Salida (JSON) |
|---|---|---|
| `GET /arranque` | | `{listo: true}`: para la página de arranque, que así sabe que ya contesta el servidor de verdad |
| `GET /api/salud` | | `{ok, version, paquete, asistente, lenguajes}` (`asistente`: si hay un modelo de lenguaje configurado, `llm.toml`; `lenguajes`: los que ejecuta este servidor, `["julia"]` o, con el núcleo de Python, `["julia", "python"]`; los demás se ejecutan en el navegador, `md/ejecutor_python.js` (Pyodide) y `md/ejecutor_javascript.js`) |
| `POST /api/preguntar` | `{pregunta, pagina, fragmentos: [{ti, ru, tx}]}` | `{respuesta, modelo, segundos, tokens_entrada, tokens_salida}`: el asistente del lector (`src/asistente.jl`, módulo `Asistente`; carga `LLM.jl` la primera vez y usa el `llm.toml` del alumno; modelo: `CODICE_ASISTENTE_MODELO` o el del `llm.toml`). No usa el proceso de trabajo |
| `POST /api/explicar` | `{codigo, error, pagina, fragmentos}` | Igual que `/api/preguntar`: explica el error de un bloque ejecutable y propone el cambio mínimo (botón «🛟 ¿Por qué falla?» de `ejecutable.js`; `fragmentos` = la ayuda de las funciones de las librerías que aparecen en el código y el error) |
| `POST /api/notas` | `{mensaje}` | Igual que `/api/preguntar`: responde sobre las notas del lector («Mis notas»). El mensaje, con las notas y los trozos relacionados del códice, lo prepara `md/asistente.js` (`prepararNotas`) |
| `POST /api/sesion` | `{pagina, lenguaje?}` | `{sesion}` |
| `POST /api/ejecutar` | `{pagina, carpeta, codigo, lenguaje?, datos?, variables?, compartido?}` (con `lenguaje: "python"`, en el núcleo de Python; `compartido`, lo que han compartido los bloques de otros lenguajes) | `{salida, valor, figuras: [{tipo, datos}], error, segundos, sesion, compartido?, datos?}` |
| `POST /api/reiniciar` | `{pagina, lenguaje?}` | `{sesion}` |
| `POST /api/detener` | | `{detenido}`: corta la ejecución en curso (mata el proceso de trabajo, como el límite de tiempo); no toma el cerrojo, solo levanta una bandera que vigila la espera |

`pagina` es `location.pathname` (una sesión por página). `carpeta` es relativa a la raíz del libro y debe estar
dentro de ella. Las figuras van en base64 (`image/png`; `image/gif` para las animaciones de `animar`/`gif`).
El identificador de sesión cambia si la sesión se reinicia o si Julia se reinicia: así `ejecutable.js` sabe que
debe volver a ejecutar los bloques anteriores.

## Ejecución

- Un único proceso de trabajo (`Distributed.addprocs`, `--project` = raíz del libro, `GKSwstype=nul`), que al
  arrancar carga Plots (~30 s la primera vez en una sesión de Windows; ~5 s después).
- Cada página tiene un módulo propio (`Module(:Sesion_N)`) con su `eval` y un `include` que no recarga un fichero
  ya cargado y sin cambios (los bloques suelen empezar por `include("Ejemplo.jl")`).
- El código se evalúa con `include_string` y `SOURCE_PATH` = `carpeta/bloque_de_la_pagina.jl`, de modo que los
  `include` relativos se resuelven como en los ficheros de ejemplos; el directorio de trabajo es una carpeta
  temporal de la sesión (ahí van los gif que se creen). Con `REPL.softscope` (`ejecutar_texto`): las reglas de
  ámbito de la consola y de VS Code (un bucle de primer nivel puede modificar una variable global).
- Modo consola (`~~~~ Julia live repl`; `consola: true` en `/api/ejecutar`): `trozos` divide el código en sus
  expresiones de primer nivel con `Meta.parse(texto, pos)` (cada una con sus comentarios) y `ejecutar_consola`
  las ejecuta una a una, guardando de cada una su salida (tramo del fichero de salida), figuras, valor (salvo
  `;`) y error, en `"consola"`. Un error no detiene las demás ni marca el bloque como fallido.
- Llamadas desde JavaScript o Python (`julia(código, variables)` en un bloque `JS live`, `await julia(…)` en uno `Python live`; `datos: true` y `variables` en
  `/api/ejecutar`): las variables (JSON) se definen en la sesión de la página con `de_datos` (listas de números con su
  tipo; filas iguales de números, una matriz; objetos, `Dict{String, Any}`) y el valor del código vuelve en `datos`
  con `a_datos` (las reglas de `compartir`, con 10 cifras), sin texto ni figura.
- Figuras interactivas (`~~~~ Julia live interactivo`; `interactivo: true` en `/api/ejecutar`, compatible con
  `repl`): cada figura de Plots lleva, además del PNG, `"plotly"` = `{"data", "layout"}` en JSON, que obtiene
  `como_plotly` con las funciones del backend `plotly` que trae Plots (`plotly_series`, `plotly_layout`; sin
  paquetes nuevos y sin cambiar el backend: la figura se hace con GR). El cliente carga `md/plotly.min.js`
  (2.35.2, 4,5 MB) solo la primera vez que lo necesita y cambia la imagen por la figura de Plotly; si no
  puede cargarlo, se queda la imagen. El JSON también va en los `.salidas.js`.
- Salida: stdout y stderr a un fichero temporal; `display(...)` de figuras se captura con una `AbstractDisplay`
  propia; el valor final con `invokelatest` (world age de Julia ≥ 1.12) y `IOContext(:module => sesión)`.
- Límite de tiempo (`CODICE_LIMITE`, 60 s): se espera a una tarea local (no a `isready` del Future, que necesita
  que el proceso de trabajo conteste); al vencer, se mata el proceso (`kill` del proceso del worker) y se arranca
  otro en segundo plano.
- Python (el núcleo, si lo hay): su propio cerrojo y su límite; al vencer o al detener, se mata con todo lo que
  haya lanzado (en Windows, `taskkill /T`: uv lanza Python, y matar uv no lo mata) y se lanza otro. Su `julia(…)`
  llega al servidor como un mensaje y se calcula en la sesión de Julia de la página (con el cerrojo de Julia).
  Mientras uv instala la primera vez, un bloque de Python espera hasta el límite y, si no, avisa.

## Parada limpia

- `Ctrl+C` llega a TODOS los procesos de la consola: el proceso de trabajo lo ignora
  (`Ejecutor.ignorar_ctrl_c()`, `SetConsoleCtrlHandler` en Windows, `SIG_IGN` en Unix) y lo cierra el servidor
  (`ServidorLibro.cerrar()` en el `finally` de `arrancar.jl`). Sin esto, moría por su cuenta y la consola se
  llenaba de `InterruptException` y `EOFError`.
- Al matar el proceso por tiempo, primero `rmprocs(w; waitfor = 0)` (lo marca como "terminando": Distributed no
  avisa de una caída) y luego `kill` del proceso.
- `atender_conexion` (servidor en modo `stream`) ignora el `IOError` de un cliente que cierra la conexión antes de
  recibir la respuesta (HTTP.jl lo registra con la traza completa).
- El puerto se abre cuando el proceso de trabajo ya está listo.

## Seguridad

Se ejecuta código arbitrario en el ordenador del alumno, así que:

- escucha solo en `127.0.0.1`; cabecera `Host` obligatoria `127.0.0.1:PUERTO` o `localhost:PUERTO`
  (contra *DNS rebinding*);
- `/api/…` solo desde los orígenes de `origenes_permitidos()`: el de la web del códice (`[web] url`), los de `[web] origenes` en
  `libro.toml`, el propio servidor y los de `CODICE_ORIGENES` (separados por comas); peticiones sin `Origin` (no navegador, p. ej. `curl`) se aceptan;
  `Origin: null` (ficheros abiertos desde disco, iframes aislados de cualquier web) se rechaza: aquí no hay un
  intérprete restringido;
- responde a la petición previa de Chrome para llegar a la red local (`Access-Control-Allow-Private-Network`);
- los ficheros servidos y la `carpeta` deben quedar dentro de la raíz del libro.

## Pendiente / ideas

- Probar desde la web pública (permiso de red local de Chrome).
- Resaltado de sintaxis al editar (ahora el editor es un `textarea`; el código original sí va resaltado).
- Extender los bloques ejecutables a otros temas (cada página: opción `libroLive.folder` y
  `guardar_resultados.jl`).
