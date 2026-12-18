---
name: codice-presentaciones
description: Preparar, ampliar o revisar la PRESENTACIÓN (diapositivas para clase o para una charla) de un capítulo de un códice: presentacion.html junto al capítulo, escrita en markdeep como él, con lo que se trae del capítulo, el paso a paso, las notas del ponente, las piezas interactivas y los bloques que se ejecutan en clase. Úsala cuando el autor pida diapositivas, una presentación o una charla a partir de un capítulo, o retocar una que ya existe. — In English: Prepare, extend or review the PRESENTATION (slides for a class or a talk) of a chapter of a codex: presentacion.html next to the chapter, written in markdeep like the chapter, with what is brought from the chapter, step-by-step reveals, the speaker's notes, interactive widgets and blocks that run in class. Use it when the author asks for slides, a presentation or a talk based on a chapter, or to touch up an existing one.
---

# Preparar la presentación de un capítulo

**En un códice en inglés** (`[libro] idioma = "en"` en `libro.toml`), sigue en su lugar la versión inglesa, `SKILL.en.md`,
en esta misma carpeta: usa la sintaxis y los textos en inglés. / *In a codex in English, follow `SKILL.en.md` in
this folder instead.*

Esta skill es del SISTEMA (viaja a cada códice con `actualizar_sistema.jl`): no escribas en ella nada propio de un
códice. Lo propio del tuyo (su tono, sus decisiones) está en su `CLAUDE.md`; la sintaxis general, en
`herramientas/CONVENCIONES.md` (§2, «Presentaciones» y «Traer, no copiar»). La referencia completa del formato es la
cabecera de `md/presentacion.js`.

## 1. Antes de escribir

1. **Lee el capítulo entero** (`Temas/<Capítulo>/index.html`), no solo sus títulos: la presentación cuenta lo mismo,
   en menos palabras, y lo que traiga tiene que existir.
2. **Haz la lista de sus etiquetas**: los bloques numerados (`!!!def:#etiq`, `!!!teorema:#etiq`…) y las leyendas
   nativas (`[Figura [etiq]: …]`, `[Tabla [etiq]: …]`, `[Listado [etiq]: …]`). Son lo que se puede traer con
   `[[> #etiq]]`; un bloque sin etiqueta no se puede traer: o se le pone una en el capítulo (con permiso del autor) o
   se escribe en la presentación.
3. **¿Ya tiene presentación?** (`presentacion.html` o `presentacion-<algo>.html` en su carpeta). Si la tiene, léela:
   se amplía o se retoca, no se sustituye; si hay que rehacerla, la vieja va a `_antiguos/`. También puede haber un
   borrador del modelo esperando en la bandeja («Revisar» del panel, `herramientas/presentaciones/propuestas/`): mejor
   aceptarlo o quitarlo antes, para no tener dos versiones.
4. **Pregunta lo que no sepas y cambie el resultado**: para qué es (una clase de 50 minutos, un seminario, una charla
   corta), a quién (alumnos de qué curso) y si cubre el capítulo entero o una parte. Si el autor no lo dice, una clase
   que recorre el capítulo entero.

## 2. El formato

Primera línea: LA MISMA que la del capítulo (con su `libroLive = {folder: …}`, que dice dónde están las librerías del
códice), más `presentacion = true;` dentro del mismo `<script>`:

    <meta charset="utf-8" lang="es"><script>libroLive = {folder: '…la del capítulo…'}; presentacion = true;</script><script src="../../md/tema.js" markdeep="2"></script><plaintext>

- `# Título` y lo que le sigue: la PORTADA (subtítulo, autor, curso, fecha…).
- Cada `## Título`: una diapositiva. Las `###` quedan dentro de la suya.
- `---` (con una línea en blanco antes): otra diapositiva, sin título.
- `!!!notas` (en un códice en inglés, también `!!!notes`), con su texto sangrado cuatro espacios: lo que solo ve el
  ponente (P abre su vista). Detrás de la diapositiva a la que pertenecen.
- PASO A PASO: una línea sola `. . .` (entre líneas en blanco) es una pausa; `## Título {pasos}` hace aparecer de uno
  en uno cada punto de sus listas y cada bloque. Solo donde el orden importa (un razonamiento que se construye, una
  pregunta antes de su respuesta): en todas cansa.
- 16:9 por omisión; `presentacion = {proporcion: '4:3'}` para un proyector antiguo.
- No se mide nada: lo que no cabe se encoge solo. Si se encoge mucho (más de ~8 puntos, o un bloque largo y una
  figura), pártela en dos.
- Varias presentaciones de un capítulo: `presentacion-<algo>.html` (el capítulo y su tarjeta las enlazan todas, cada
  una con su título).

## 3. El contenido: criterios

- **Traer, no copiar.** Una definición, un teorema, un algoritmo, un ejemplo, una figura o una tabla del capítulo se
  ponen con una línea sola, `[[> #etiqueta]]` (o `[[> Otro_Capitulo#etiqueta]]`), y salen con su número del libro.
  Si el capítulo cambia, la diapositiva cambia con él. Lo traído llega sin `live` (no se ejecuta).
- **Puntos, no párrafos**: de 3 a 5 por diapositiva, de una línea; una idea por diapositiva. Lo que el profesor dice
  de viva voz va en las notas, no en la diapositiva.
- **Notas del ponente** en casi todas: qué contar, qué ejemplo poner, qué preguntar a la clase, cuánto tiempo.
- **Fórmulas** como en el capítulo (`$…$`, `$$…$$`; `<` y `>` con espacios alrededor). **Citas** como en el capítulo
  (`[@id]`): las referencias son las del códice.
- **Imágenes**: las del capítulo, con la misma ruta (`img/…`: la presentación está en la misma carpeta). Una figura
  nueva se hace como las del capítulo (reproducible, en su `img/figuras.jl`, y apuntada en `img/creditos.json`).
- **Código que se ejecuta en clase**: se escribe en la presentación (`~~~~ Julia live`, `~~~~ Python live`,
  `~~~~ JS live`), corto y rápido (menos de ~5 s: en clase se espera mirando), con semilla si hay azar.
- **Figuras con las que jugar**: una pieza interactiva (`:::pieza funcion …`, `:::pieza grafo … algoritmo=dijkstra`,
  `:::pieza ordenar …`) funciona en una diapositiva igual que en el capítulo, sin servidor. Para elegir la pieza y
  sus parámetros, la skill `codice-figuras-y-piezas`.
- **No inventes**: ni datos, ni citas, ni figuras, ni ejemplos que el capítulo no tenga. Si hace falta un ejemplo
  nuevo, propónselo al autor.
- **Dependencias**: la presentación de un capítulo no da por visto lo de uno posterior (como el capítulo).
- **Idioma**: el del códice (`[libro] idioma` de `libro.toml` y `lang` de la primera línea).

Estructura que suele funcionar en una clase: portada → de qué va y por qué importa (una pregunta, un ejemplo que
motive) → una diapositiva (o dos) por sección `##` del capítulo, con lo esencial traído → un ejemplo o una pieza en
vivo → resumen («lo que hay que llevarse») → qué leer o hacer después (el capítulo, sus ejercicios, sus prácticas).

## 4. Escollos

Los de markdeep (`herramientas/CONVENCIONES.md`, «Escollos conocidos»), sobre todo: una valla `~~~~Julia ` con un
espacio al final no se reconoce; para MOSTRAR un bloque de ejemplo, valla `~~~~none`; nada de `<h1>`–`<h6>` en HTML
propio (serían diapositivas). Y los propios:
- `. . .` tiene que ir sola y con líneas en blanco alrededor; `---` con una línea en blanco antes (si no, markdeep la
  toma por el subrayado de un título).
- `[[> #etiq]]`, sola en su línea; si la etiqueta no existe, la diapositiva lo dice en rojo.
- Un `!!!notas` sin sangrar su texto se queda vacío y el texto sale en la diapositiva.

## 5. Comprobar y dejarlo listo

1. **Las etiquetas**: cada `[[> #x]]` existe en su capítulo (busca `:#x` y `[x]` en él). Las imágenes existen.
2. **Los resultados guardados**, si tiene bloques de Julia: con el servidor del códice disponible,
   `julia --project=. Julia/Servidor/guardar_resultados.jl Temas/<Capítulo>/presentacion.html` (deja
   `presentacion.salidas.js`, para verla sin servidor y en la web publicada). Ojo: el panel vigila las salidas de los
   capítulos, no las de las presentaciones; si cambias un bloque de Julia de la presentación, vuelve a guardarlas tú.
3. **Verla de verdad**: el autor la abre (desde el capítulo, «▶ Ver la presentación», o con el servidor del códice en
   `…/Temas/<Capítulo>/presentacion.html`) y mira la VISTA GENERAL (O): ahí se ve de un vistazo lo que se ha
   encogido demasiado, lo traído que falta (en rojo) o una diapositiva vacía. Dile qué mirar en concreto. Si tienes
   forma de abrirla tú en un navegador (Chrome sin ventana, una herramienta del navegador), hazlo y mira la vista
   general y un par de diapositivas con pasos.
4. **El panel**: «⟳ Poner al día» apunta la presentación en el manifiesto del códice (así la enlazan la portada y los
   cursos). Luego, guardar en el repositorio y publicar, cuando el autor lo pida.

## Mantener esta skill

La mantiene el repositorio del sistema: si cambia el formato de las presentaciones (`md/presentacion.js`,
`markdeep-plus.js`) o su procedimiento, se cambia allí, en el mismo cambio, y se propaga. Si al usarla en un códice
descubres algo que falta o un escollo nuevo, díselo al autor para llevarlo al sistema (`devolver_al_sistema.jl`).
