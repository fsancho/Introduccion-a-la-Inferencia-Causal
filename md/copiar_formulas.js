// copiar_formulas.js — AL COPIAR un trozo de la página, las fórmulas salen en el TeX que las genera ($…$ en línea,
// $$…$$ aparte), no en los glifos que dibuja MathJax (que, pegados en un fichero de texto, se pierden o salen rotos).
//
// Escucha el evento «copy»: si la selección toca alguna fórmula, copia la selección (cloneContents), cambia cada
// fórmula por su TeX ENTERA (aunque la selección la corte a medias) y pone en el portapapeles el texto plano y el HTML.
// El TeX de cada fórmula lo da MathJax (MathJax.startup.document.getMathItemsWithin: su `math` y si va aparte), como
// hace el asistente con «Explícame esto» (md/asistente.js, formulas()). Si la selección no toca ninguna fórmula, o no
// hay MathJax, el navegador copia como siempre. Lo carga md/tema.js en todas las páginas.
(function () {
    'use strict';

    // Las fórmulas de la página: el elemento que dibuja MathJax → su TeX con sus delimitadores
    function formulas() {
        var m = new Map();
        try {
            MathJax.startup.document.getMathItemsWithin(document.body).forEach(function (it) {
                if (it.typesetRoot) m.set(it.typesetRoot, it.display ? '$$' + it.math.trim() + '$$' : '$' + it.math.trim() + '$');
            });
        } catch (e) { /* sin MathJax: no hay fórmulas */ }
        return m;
    }

    /** Un trozo de la página (un Range) como {texto, html}, con cada fórmula que toca en su TeX entero; null si no
        toca ninguna fórmula o no hay MathJax. Lo usan también las notas del lector (md/notas.js). */
    function conFormulas(rango, siempre) {
        var conMathJax = !!(window.MathJax && MathJax.startup && MathJax.startup.document);
        if (!conMathJax && !siempre) return null;
        // las fórmulas que toca la selección, en el orden de la página (la misma en que salen en la copia)
        var todas = !conMathJax ? [] : Array.prototype.filter.call(document.querySelectorAll('mjx-container'), function (c) {
            return rango.intersectsNode(c);
        });
        if (!todas.length && !siempre) return null;
        var tex = conMathJax ? formulas() : new Map();
        var copia = rango.cloneContents();
        var envoltorio = document.createElement('div');
        envoltorio.appendChild(copia);
        // si la selección empieza o acaba DENTRO de una fórmula, la copia no la lleva como mjx-container: se añade entera
        var dentro = function (n) { var e = n.nodeType === 1 ? n : n.parentElement; return e && e.closest('mjx-container'); };
        var inicio = dentro(rango.startContainer), fin = dentro(rango.endContainer);
        var copias = envoltorio.querySelectorAll('mjx-container');
        if (inicio && inicio === fin && !copias.length) {
            // (toda la selección dentro de una sola fórmula)
            envoltorio.textContent = tex.get(inicio) || inicio.textContent;
        } else {
            Array.prototype.forEach.call(copias, function (c, i) {
                var original = todas[i];
                c.replaceWith(document.createTextNode(original && tex.has(original) ? tex.get(original) : c.textContent));
            });
        }
        // fuera de la vista, para que innerText respete los saltos entre párrafos, listas y bloques
        envoltorio.style.cssText = 'position:fixed;left:-99999px;top:0;white-space:normal;';
        document.body.appendChild(envoltorio);
        var texto = envoltorio.innerText;
        var html = envoltorio.innerHTML;
        envoltorio.remove();
        return {texto: texto.replace(/\n{3,}/g, '\n\n').trim(), html: html};
    }

    /** El texto de un trozo de la página (con sus saltos de párrafo), con las fórmulas en TeX. */
    window.libroTextoConFormulas = function (rango) {
        return conFormulas(rango, true).texto;
    };

    function alCopiar(ev) {
        var sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount || !ev.clipboardData) return;
        // (en un campo de texto o un editor de código, lo de siempre)
        var activo = document.activeElement;
        if (activo && (/^(INPUT|TEXTAREA)$/.test(activo.tagName) || activo.isContentEditable)) return;
        var r = conFormulas(sel.getRangeAt(0));
        if (!r) return;
        ev.clipboardData.setData('text/plain', r.texto);
        ev.clipboardData.setData('text/html', r.html);
        ev.preventDefault();
    }

    document.addEventListener('copy', alCopiar);
})();
