/* =====================================================================
   ejercicios_javascript.js — comprobar con Node las SOLUCIONES de los ejercicios de JavaScript de una página
   (lo usa Julia/Servidor/guardar_resultados.jl, como hace con los de Julia y de Python; src/ejercicios.jl)

       node ejercicios_javascript.js pasos.json

   pasos.json: {"librerias": carpeta de las librerías de JavaScript, "compartido": {…lo que comparten los bloques de
   Julia y Python…}, "pasos": [{"k": n, "tipo": "bloque" | "solucion" | "pruebas", "codigo": "…"}, …]}, en el orden de
   la página: los bloques de JavaScript que no son ejercicios, y de cada ejercicio, su SOLUCIÓN en su sitio y el
   programa de sus pruebas (src/ejercicios.jl, programa_javascript) detrás. Todo en un mismo contexto, como los
   bloques de una página comparten el suyo. Escribe una línea JSON por paso: {"k", "tipo", "error", "salida"}.

   No es el navegador: lo que solo existe allí (lienzo, figura, deslizador, botón, julia…) da un error. En un
   bloque normal no importa (se sigue; si un ejercicio necesitaba algo de él, su solución o sus pruebas lo dirán).
   ===================================================================== */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const datos = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
let salida = [];
const texto = (v) => typeof v === 'string' ? v : (() => { try { return JSON.stringify(v); } catch (e) { return String(v); } })();
const consola = {};
['log', 'info', 'warn', 'error', 'debug'].forEach((f) => { consola[f] = (...a) => salida.push(a.map(texto).join(' ')); });
const noEsta = (nombre) => () => { throw new Error(nombre + '(…) solo existe en el navegador'); };

const contexto = vm.createContext({
    console: consola,
    compartido: datos.compartido || {},
    setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask,
    lienzo: noEsta('lienzo'), canvas: noEsta('canvas'), figura: noEsta('figura'), figure: noEsta('figure'),
    deslizador: noEsta('deslizador'), slider: noEsta('slider'), boton: noEsta('boton'), button: noEsta('button'),
    julia: () => Promise.reject(new Error('julia(…) necesita el servidor del códice'))
});
contexto.globalThis = contexto;
contexto.self = contexto;
contexto.compartir = contexto.share = (nombre, valor) => { contexto.compartido[nombre] = valor; };
// cargar("x.js"): el fichero de las librerías, en el mismo contexto (como importScripts en el navegador), una sola
// vez, como en md/ejecutor_javascript.js
const cargadas = new Set();
contexto.cargar = contexto.load = (nombre) => {
    const f = path.resolve(datos.librerias, nombre);
    if (cargadas.has(f)) { return; }
    vm.runInContext(fs.readFileSync(f, 'utf8'), contexto, {filename: f});
    cargadas.add(f);
};

// Los let, const y class de primer nivel de un bloque, como var: lo mismo que hace la página (así un bloque puede volver
// a declarar un nombre de otro, y lo declarado queda en globalThis). Es su mismo código, leído de md/ejecutor_javascript.js
const redefinible = (() => {
    const fuente = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'md', 'ejecutor_javascript.js'), 'utf8');
    const m = /\/\/ <redefinible>[^\n]*\n([\s\S]*?)\/\/ <\/redefinible>/.exec(fuente);
    if (!m) { throw new Error('md/ejecutor_javascript.js: no encuentro el trozo <redefinible>'); }
    return new Function(m[1] + '\nreturn redefinible;')();
})();

(async () => {
    const lineas = [];
    for (const p of datos.pasos) {
        salida = [];
        let error = null;
        try {
            let codigo = redefinible(p.codigo), v;
            try {
                v = vm.runInContext(codigo, contexto, {filename: 'bloque ' + p.k});
            } catch (e) {
                // (un bloque con await en su primer nivel: como hace la página, dentro de una función asíncrona)
                if (!(e instanceof SyntaxError) || !/await/.test(e.message)) { throw e; }
                v = vm.runInContext('(async () => {\n' + codigo + '\n})()', contexto, {filename: 'bloque ' + p.k});
            }
            if (v && typeof v.then === 'function') { await v; }
        } catch (e) {
            error = String(e && e.message !== undefined ? (e.name ? e.name + ': ' : '') + e.message : e);
        }
        lineas.push(JSON.stringify({k: p.k, tipo: p.tipo, error: error, salida: salida.join('\n')}));
    }
    // (y se acaba, sin esperar a lo que haya dejado en marcha un bloque: una animación, un temporizador)
    process.stdout.write(lineas.join('\n') + '\n', () => process.exit(0));
})();
