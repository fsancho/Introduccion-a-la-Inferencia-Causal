# Cursos que usan el libro

El libro es un **recurso compartido**: temas, librerías de Julia, prácticas, ejercicios, proyectos y mapa de conceptos. Cada **curso** que lo usa es un **itinerario** sobre él, con su propia información práctica. Esta carpeta guarda los cursos; el libro no sabe nada de ninguno salvo lo que hay aquí.

## Un curso = una carpeta

```
Cursos/<id>/
  curso.json    los datos del curso y su itinerario (lo escribe el profesor)
  curso.js      copia para las páginas abiertas como fichero (GENERADA)
  index.html    la página del curso: su información (pestañas, como cualquier página markdeep)
                y un <div class="curso-itinerario" data-curso="<id>"> que md/cursos.js
                rellena con el itinerario
```

`curso.json`:

| Campo | Obligatorio | Qué es |
|---|---|---|
| `id` | sí | el nombre de la carpeta (p. ej. `asig-2026-27`) |
| `titulo`, `corto` | sí | nombre del curso y abreviatura (la que se ve en la barra superior: `ASIG 26/27`) |
| `titulacion`, `institucion`, `periodo` | sí | dónde y cuándo se imparte |
| `estado` | sí | `en curso`, `terminado`, `en preparación`... (los `en curso` salen bajo el título de la portada) |
| `itinerario` | sí | lista de grupos `{"titulo": ..., "unidades": [ids], "nota": opcional}`; los ids son los de las unidades del libro (`libro.json`) |
| `profesores`, `descripcion`, `anterior` | no | información adicional |
| `sin` | no | las secciones que el curso QUITA de sus capítulos: `{"<unidad>": ["<ancla>", …]}`, con las anclas de `Mapa/secciones.json` (codificadas, `l%C3%B3gica_proposicional/formas_normales`, o como se leen, `lógica proposicional/formas normales`). Solo secciones y subsecciones (`##` y `###`); quitar una sección quita sus subsecciones; un capítulo entero se quita del itinerario. `actualizar_cursos.jl` comprueba que la unidad está en el itinerario y que las anclas existen, y AVISA si una sección que entra necesita (requisito `necesario` del mapa de conceptos) un concepto que solo se explica en una sección quitada. Su copia `curso.js` lleva además `sin_detalle` (cada sección quitada con su título): con él, la página del curso dice qué se quita de cada capítulo y, al leer un capítulo desde el curso, `md/cursos.js` atenúa esas secciones con el aviso «No entra en …» (en el texto y en el índice lateral). Las secciones que el autor marcó como avanzadas (`## Título {avanzado}`) llevan `"avanzada": true` en `Mapa/secciones.json`. Lo más cómodo es elegirlas en la página «Cursos» del panel (el botón de secciones de cada capítulo del itinerario, con «Quitar lo avanzado» y los avisos del mapa a la vista). Si una sección quitada cambia de título (y de ancla), `actualizar_mapa.jl` corrige el `sin` cuando la reconoce y, si no, avisa |
| `itinerarios` | no | ids de itinerarios del catálogo del mapa (`Mapa/itinerarios.json`) que el curso recomienda: la página los muestra bajo su itinerario, cada uno con un enlace a su curso montado (`Mapa/curso.html`); `actualizar_cursos.jl` comprueba que existen |

## Cómo se da de alta o se cambia un curso

1. Para un curso NUEVO: `julia --project=Julia/Servidor herramientas/cursos/nuevo_curso.jl <id> "Título" "CORTO"` (p. ej. `asig-2026-27 "Asignatura" "ASIG 26/27"`) crea `Cursos/<id>/` con un `curso.json` de ejemplo (su itinerario trae TODO el libro, bloque a bloque: se quitan los temas que no entren) y un `index.html` con pestañas de información para rellenar. No toca nada si la carpeta ya existe. Después, editar los dos ficheros (o, para un curso que ya existe, editarlos directamente).
2. `julia --project=Julia/Servidor herramientas/cursos/actualizar_cursos.jl` (desde la raíz): valida el curso (campos, unidades que existen, ninguna repetida) y regenera `curso.js`, el registro `Cursos/cursos.json` (+ `.js`) y el manifiesto `libro.json` (+ `.js`). **Hay que ejecutarlo cada vez que se edita un `curso.json`**: las páginas leen su copia `curso.js` (las abiertas como fichero no pueden leer un JSON), no el JSON. El script no reescribe `curso.json`.
3. Publicar con la web (commit + push y subir el sitio).

## La «API» del libro (estática)

No hay servidor: la API son ficheros JSON públicos, versionados en git, que cualquier página o curso externo puede leer:

| Fichero | Contenido |
|---|---|
| `libro.json` | el manifiesto: título, edición, web, bloques, **unidades** (id, título, bloque, número, página, descripción) y dónde están los recursos |
| `Mapa/conceptos.json` | los conceptos del libro, sus requisitos y dónde se explican (para construir itinerarios por conceptos) |
| `Cursos/cursos.json` | el registro de cursos que usan el libro |
| `Cursos/<id>/curso.json` | cada curso: sus datos y su itinerario |

## Versiones

El libro es **vivo**: los cursos enlazan siempre la versión actual. Al terminar cada curso académico se marca el estado del libro con una etiqueta de git (`edicion-2026-27`), para poder recuperarlo. Si algún día hace falta, una edición se puede publicar aparte (congelada).

## Contexto del curso al navegar por el libro

La página de un curso apunta el curso en `sessionStorage`; mientras el alumno navega por el libro en esa pestaña, la barra superior de todas las páginas muestra «*título del libro* · ↩ *curso*» para volver a él (`md/tema.js`).

Además, cada capítulo lleva enlaces al capítulo **anterior y siguiente** (una línea arriba y dos tarjetas al final, `md/cursos.js`). Si el alumno viene de un curso y el capítulo está en su itinerario, el orden es el del **itinerario** (con el rótulo «Itinerario de *curso*», y los extremos llevan a la página del curso); si no, el orden del libro (los extremos llevan a la portada).
