/* =====================================================================
   La pieza «tabla» (md/piezas.js; PLAN.md §10.9): una TABLA QUE SE ORDENA (pulsando en el encabezado de una columna)
   y en la que se BUSCA. Sobre una tabla normal de la página, o con los datos de un fichero CSV.

       :::pieza tabla
       | Algoritmo | Tiempo (ms) | Memoria (MB) |
       |-----------|-------------|--------------|
       | A*        | 12,5        | 40           |
       …

       :::pieza tabla datos="resultados.csv"

   - Sin datos: la pieza hace interactiva la TABLA QUE LA SIGUE (la que se escribe como siempre, en markdeep: así se
     ve igual al imprimir o sin JavaScript).
   - datos="fichero.csv": la tabla sale de ese fichero (desde la carpeta del capítulo; la primera fila, los nombres de
     las columnas; separadas por comas, punto y coma o tabuladores: se adivina, o separador=";").
   - buscar=sí o buscar=no: la caja para buscar (si no se dice, la hay si la tabla tiene más de 8 filas).
   Pulsar en un encabezado ordena por esa columna: de menor a mayor, de mayor a menor y, la tercera vez, como estaba.
   Una columna de números (con coma o punto decimal, con % o unidades detrás) se ordena como números.
   ===================================================================== */
(function () {
    'use strict';
    window.libroPiezas.registrar('tabla', function (div, p, L) {
        var t = L.t;
        function dato(nombres) { for (var i = 0; i < nombres.length; i++) { if (p[nombres[i]]) { return p[nombres[i]]; } } return null; }
        var datos = dato(['datos', 'data']), buscar = dato(['buscar', 'search']), sep = dato(['separador', 'separator']);

        // ── la tabla: la que sigue a la pieza, o una nueva con los datos del fichero ──
        var tabla = null;
        if (datos) {
            var contenido = leer(datos.texto);
            if (contenido === null) { throw new Error(t('No se ha podido leer {fichero}', {fichero: datos.texto})); }
            tabla = deCSV(contenido, sep ? sep.texto : null);
            var caja = document.createElement('div');
            caja.className = 'table pieza-tabla-caja';
            caja.append(tabla);
            div.append(caja);
        } else {
            // (la siguiente tabla, si no hay texto entre medias: nunca una de más abajo)
            for (var e = div.nextElementSibling, n = 0; e && n < 4 && !tabla; e = e.nextElementSibling, n++) {
                tabla = e.tagName === 'TABLE' ? e : e.querySelector('table');
                if (!tabla && e.textContent.trim()) { break; }
            }
            if (!tabla) {
                throw new Error(t('No encuentro la tabla: pon «:::pieza tabla» justo antes de una tabla, o datos="fichero.csv"'));
            }
        }
        tabla.classList.add('pieza-tabla');

        // ── sus filas: el encabezado (la primera fila con th, o la primera) y el resto ──
        var filas = Array.prototype.slice.call(tabla.rows);
        var cabeza = filas.filter(function (f) { return f.querySelector('th'); })[0] || filas[0];
        var cuerpo = filas.filter(function (f) { return f !== cabeza && f.parentNode === filas[filas.length - 1].parentNode; });
        if (!cabeza || !cuerpo.length) { return; }
        var padre = cuerpo[0].parentNode, original = cuerpo.slice();
        var celdas = Array.prototype.slice.call(cabeza.cells);

        // (un número, si lo es: 1,5 · 1.5 · -3 · 25 % · 12 ms · 1.234,5)
        function comoNumero(s) {
            s = s.replace(/[\s  ]/g, '').replace(/[%‰°€$£]|[A-Za-zµ]+$/g, '').replace('−', '-');
            if (!s) { return null; }
            if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) { s = s.replace(/\./g, '').replace(',', '.'); }        // (1.234,5)
            else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) { s = s.replace(/,/g, ''); }                       // (1,234.5)
            else { s = s.replace(',', '.'); }
            return /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s) ? Number(s) : null;
        }
        var texto = function (f, i) { var c = f.cells[i]; return c ? c.textContent.trim() : ''; };
        var numerica = celdas.map(function (c, i) {
            var hay = 0, todos = cuerpo.every(function (f) { var s = texto(f, i); if (!s || s === '—' || s === '-') { return true; } hay++; return comoNumero(s) !== null; });
            return todos && hay > 0;
        });
        var orden = new Intl.Collator((window.LIBRO && LIBRO.idioma) || document.documentElement.lang || 'es', {numeric: true, sensitivity: 'base'});

        // ── ordenar al pulsar un encabezado ──
        var col = -1, sentido = 0;
        celdas.forEach(function (c, i) {
            c.classList.add('pieza-tabla-ordenable');
            c.tabIndex = 0;
            c.setAttribute('role', 'button');
            c.title = t('Ordenar por esta columna');
            var flecha = document.createElement('span');
            flecha.className = 'pieza-tabla-flecha';
            c.append(flecha);
            var pulsar = function () {
                sentido = col === i ? (sentido === 1 ? -1 : sentido === -1 ? 0 : 1) : 1;
                col = i;
                ordenar();
            };
            c.addEventListener('click', pulsar);
            c.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pulsar(); } });
        });
        function ordenar() {
            var lista = original.slice();
            if (sentido) {
                lista.sort(function (a, b) {
                    var x = texto(a, col), y = texto(b, col), r;
                    if (numerica[col]) {
                        var nx = comoNumero(x), ny = comoNumero(y);
                        if (nx === null || ny === null) { r = (nx === null) - (ny === null); return r; }      // (vacíos, al final)
                        r = nx - ny;
                    } else {
                        if (!x || !y) { return (!x) - (!y); }
                        r = orden.compare(x, y);
                    }
                    return r * sentido || original.indexOf(a) - original.indexOf(b);
                });
            }
            lista.forEach(function (f) { padre.append(f); });
            celdas.forEach(function (c, i) {
                var s = i === col ? sentido : 0;
                c.querySelector('.pieza-tabla-flecha').textContent = s === 1 ? ' ▲' : s === -1 ? ' ▼' : '';
                if (s) { c.setAttribute('aria-sort', s === 1 ? 'ascending' : 'descending'); } else { c.removeAttribute('aria-sort'); }
            });
        }

        // ── buscar ──
        var conBuscar = buscar ? !/^(no|false|0)$/i.test(buscar.texto) : cuerpo.length > 8;
        if (conBuscar) {
            var barra = document.createElement('div'), entrada = document.createElement('input'), cuenta = document.createElement('span');
            barra.className = 'pieza-tabla-buscar';
            entrada.type = 'search';
            entrada.placeholder = t('Buscar en la tabla…');
            entrada.setAttribute('aria-label', entrada.placeholder);
            cuenta.className = 'pieza-tabla-cuenta';
            barra.append(entrada, cuenta);
            div.prepend(barra);
            var normal = function (s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
            var filtrar = function () {
                var q = normal(entrada.value.trim()), vistas = 0;
                original.forEach(function (f) {
                    var si = !q || normal(f.textContent).indexOf(q) >= 0;
                    f.style.display = si ? '' : 'none';
                    if (si) { vistas++; }
                });
                cuenta.textContent = q ? t('{n} de {total} filas', {n: vistas, total: original.length}) : '';
            };
            entrada.addEventListener('input', filtrar);
        }

        // ── leer el fichero (síncrono, como markdeep-plus lee los capítulos: también con file://) ──
        function leer(ruta) {
            try {
                var x = new XMLHttpRequest();
                x.open('GET', new URL(ruta, document.baseURI).href, false);
                x.send();
                return x.status === 200 || (x.status === 0 && x.responseText) ? x.responseText : null;
            } catch (err) { return null; }
        }
        // un CSV a una tabla (con comillas: "a, b" es una celda; "" dentro, unas comillas)
        function deCSV(s, separador) {
            s = s.replace(/^﻿/, '');
            var primera = s.split(/\r?\n/)[0] || '';
            if (!separador) {
                var cuantos = {',': 0, ';': 0, '\t': 0};
                Object.keys(cuantos).forEach(function (c) { cuantos[c] = primera.split(c).length; });
                separador = Object.keys(cuantos).sort(function (a, b) { return cuantos[b] - cuantos[a]; })[0];
            }
            if (separador === '\\t' || /^(tab|tabulador)$/i.test(separador)) { separador = '\t'; }
            var res = [], fila = [], celda = '', dentro = false;
            for (var i = 0; i < s.length; i++) {
                var c = s[i];
                if (dentro) {
                    if (c === '"' && s[i + 1] === '"') { celda += '"'; i++; }
                    else if (c === '"') { dentro = false; }
                    else { celda += c; }
                } else if (c === '"') { dentro = true; }
                else if (c === separador) { fila.push(celda); celda = ''; }
                else if (c === '\n' || c === '\r') {
                    if (c === '\r' && s[i + 1] === '\n') { i++; }
                    fila.push(celda); celda = '';
                    if (fila.some(function (x) { return x.trim(); })) { res.push(fila); }
                    fila = [];
                } else { celda += c; }
            }
            fila.push(celda);
            if (fila.some(function (x) { return x.trim(); })) { res.push(fila); }
            var tb = document.createElement('table'), cab = document.createElement('thead'), cu = document.createElement('tbody');
            tb.className = 'table';
            res.forEach(function (r, k) {
                var tr = document.createElement('tr');
                r.forEach(function (x) {
                    var td = document.createElement(k ? 'td' : 'th');
                    td.textContent = x.trim();
                    if (k && comoNumero(x.trim()) !== null) { td.style.textAlign = 'right'; }
                    tr.append(td);
                });
                (k ? cu : cab).append(tr);
            });
            tb.append(cab, cu);
            return tb;
        }
    });
})();
