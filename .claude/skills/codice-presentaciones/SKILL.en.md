---
name: codice-presentaciones
description: Prepare, extend or review the PRESENTATION (slides for a class or a talk) of a chapter of a codex: presentacion.html next to the chapter, written in markdeep like the chapter, with what is brought from the chapter, step-by-step reveals, the speaker's notes, interactive widgets and blocks that run in class. Use it when the author asks for slides, a presentation or a talk based on a chapter, or to touch up an existing one.
---

*English version of [SKILL.md](SKILL.md), for codices in English; if they disagree, the Spanish one rules.*

# Preparing the presentation of a chapter

This skill belongs to the SYSTEM (it travels to each codex with `actualizar_sistema.jl`): do not write anything specific
to one codex in it. What is specific to yours (its tone, its decisions) is in its `CLAUDE.md`; the general syntax, in
`herramientas/CONVENTIONS.md` (§2, «Presentations» and «Bring, don't copy»). The full reference of the format is the
header of `md/presentacion.js`.

## 1. Before writing

1. **Read the whole chapter** (`Temas/<Chapter>/index.html`), not just its titles: the presentation tells the same
   thing in fewer words, and whatever it brings has to exist.
2. **List its labels**: the numbered blocks (`!!!definition:#label`, `!!!theorem:#label`…) and the native captions
   (`[Figure [label]: …]`, `[Table [label]: …]`, `[Listing [label]: …]`). They are what can be brought with
   `[[> #label]]`; a block without a label cannot be brought: either it is given one in the chapter (with the author's
   permission) or it is written in the presentation.
3. **Does it already have a presentation?** (`presentacion.html` or `presentacion-<something>.html` in its folder). If
   it does, read it: it is extended or touched up, not replaced; if it has to be redone, the old one goes to
   `_antiguos/`. There may also be a model's draft waiting in the tray («Review» in the panel,
   `herramientas/presentaciones/propuestas/`): better accept it or remove it first, so as not to have two versions.
4. **Ask what you don't know and would change the result**: what it is for (a 50-minute class, a seminar, a short
   talk), for whom (students of which year) and whether it covers the whole chapter or part of it. If the author does
   not say, a class that goes through the whole chapter.

## 2. The format

First line: THE SAME as the chapter's (with its `libroLive = {folder: …}`, which says where the codex's libraries are),
plus `presentacion = true;` inside the same `<script>`:

    <meta charset="utf-8" lang="en"><script>libroLive = {folder: '…the chapter's…'}; presentacion = true;</script><script src="../../md/tema.js" markdeep="2"></script><plaintext>

- `# Title` and what follows it: the TITLE SLIDE (subtitle, author, course, date…).
- Each `## Title`: a slide. The `###` stay inside theirs.
- `---` (with a blank line before): another slide, without a title.
- `!!!notes` (in Spanish, `!!!notas`), with its text indented four spaces: what only the speaker sees (P opens their
  view). After the slide they belong to.
- STEP BY STEP: a line with only `. . .` (between blank lines) is a pause; `## Title {steps}` (in Spanish, `{pasos}`)
  makes each item of its lists and each block appear one at a time. Only where the order matters (an argument being
  built, a question before its answer): everywhere, it tires.
- 16:9 by default; `presentacion = {proporcion: '4:3'}` for an old projector.
- Nothing is measured: what does not fit shrinks by itself. If it shrinks a lot (more than ~8 points, or a long block
  and a figure), split it in two.
- Several presentations of a chapter: `presentacion-<something>.html` (the chapter and its card link to all of them,
  each with its title).

## 3. The content: criteria

- **Bring, don't copy.** A definition, a theorem, an algorithm, an example, a figure or a table of the chapter is put
  with a line on its own, `[[> #label]]` (or `[[> Other_Chapter#label]]`), and comes out with its number from the book.
  If the chapter changes, the slide changes with it. What is brought arrives without `live` (it does not run).
- **Points, not paragraphs**: 3 to 5 per slide, one line each; one idea per slide. What the teacher says out loud goes
  in the notes, not on the slide.
- **Speaker's notes** on almost every slide: what to tell, which example to give, what to ask the class, how long.
- **Formulas** as in the chapter (`$…$`, `$$…$$`; `<` and `>` with spaces around them). **Citations** as in the chapter
  (`[@id]`): the references are the codex's.
- **Images**: the chapter's, with the same path (`img/…`: the presentation is in the same folder). A new figure is made
  like the chapter's (reproducible, in its `img/figuras.jl`, and recorded in `img/creditos.json`).
- **Code that runs in class**: written in the presentation (`~~~~ Julia live`, `~~~~ Python live`, `~~~~ JS live`),
  short and fast (under ~5 s: in class people wait watching), with a seed if there is randomness.
- **Figures to play with**: an interactive widget (`:::widget function …`, `:::widget graph … algorithm=dijkstra`,
  `:::widget sort …`) works on a slide just as in the chapter, without a server. To choose the widget and its
  parameters, the skill `codice-figuras-y-piezas`.
- **Don't invent**: no data, citations, figures or examples that the chapter does not have. If a new example is
  needed, propose it to the author.
- **Dependencies**: the presentation of a chapter does not take for granted what comes in a later one (like the
  chapter).
- **Language**: the codex's (`[libro] idioma` of `libro.toml` and `lang` of the first line).

A structure that usually works in a class: title slide → what it is about and why it matters (a question, a
motivating example) → one slide (or two) per `##` section of the chapter, with the essentials brought → an example or
a live widget → summary («what to take away») → what to read or do next (the chapter, its exercises, its practicals).

## 4. Pitfalls

Those of markdeep (`herramientas/CONVENTIONS.md`, «Known pitfalls»), above all: a fence `~~~~Julia ` with a space at
the end is not recognised; to SHOW an example block, a `~~~~none` fence; no `<h1>`–`<h6>` in your own HTML (they would
be slides). And its own:
- `. . .` has to be on its own with blank lines around it; `---` with a blank line before (otherwise markdeep takes it
  for the underline of a title).
- `[[> #label]]`, alone on its line; if the label does not exist, the slide says so in red.
- A `!!!notes` whose text is not indented stays empty and the text comes out on the slide.

## 5. Checking and finishing

1. **The labels**: each `[[> #x]]` exists in its chapter (look for `:#x` and `[x]` in it). The images exist.
2. **The saved results**, if it has Julia blocks: with the codex server available,
   `julia --project=. Julia/Servidor/guardar_resultados.jl Temas/<Chapter>/presentacion.html` (it leaves
   `presentacion.salidas.js`, to see it without a server and on the published website). Careful: the panel watches the
   outputs of the chapters, not those of the presentations; if you change a Julia block of the presentation, save them
   again yourself.
3. **Actually look at it**: the author opens it (from the chapter, «▶ See the presentation», or with the codex server
   at `…/Temas/<Chapter>/presentacion.html`) and looks at the OVERVIEW (O): there you see at a glance what has shrunk
   too much, what was brought but is missing (in red) or an empty slide. Tell them what to look at specifically. If you
   have a way of opening it yourself in a browser (headless Chrome, a browser tool), do it and look at the overview and
   a couple of slides with steps.
4. **The panel**: «⟳ Bring up to date» records the presentation in the codex manifest (so the front page and the
   courses link to it). Then, saving to the repository and publishing, when the author asks.

## Maintaining this skill

It is maintained by the system repository: if the format of the presentations (`md/presentacion.js`,
`markdeep-plus.js`) or its procedure changes, it is changed there, in the same change, and propagated. If while using
it in a codex you discover something missing or a new pitfall, tell the author so it can be brought to the system
(`devolver_al_sistema.jl`).
