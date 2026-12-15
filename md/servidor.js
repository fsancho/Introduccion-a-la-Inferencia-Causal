// =====================================================================
// servidor.js — dónde está el SERVIDOR DEL CÓDICE (Julia/Servidor/arrancar.jl) que ejecuta los bloques
//
// window.libroServidor() → promesa de {url, salud} (salud: lo que responde /api/salud) o null si no hay ninguno.
// La comparten ejecutable.js (los bloques ejecutables) y asistente.js («Pregunta al libro»): se busca una vez por página.
//
//   - Si la página fija window.LIBRO_SERVIDOR, solo ese.
//   - Si la página la sirve un servidor de este ordenador (http://127.0.0.1:…), él mismo.
//   - Si no (la web del códice), el del lector: arrancar.jl abre el primer puerto libre entre el 8100 y el 8119 (en
//     algunos ordenadores el 8100 está ocupado, por otro programa o porque Windows lo reserva; y un lector puede tener
//     abiertos los servidores de varios códices). Vale el que dice ser de ESTE códice (salud.clave = LIBRO.clave, el
//     nombre en clave de libro.toml); a falta de ese, uno que no dice su clave (un paquete de prácticas anterior a
//     esto, siempre en el 8100). Primero se pregunta en el puerto de la última vez y en el 8100, para que lo habitual
//     no toque puertos cerrados; después, en los demás a la vez (un puerto cerrado responde al instante).
// Si cambia el rango, cambiarlo también en arrancar.jl (src/puertos.jl).
// =====================================================================
(function () {
    'use strict';
    var PUERTOS = [];
    for (var p = 8100; p <= 8119; p++) { PUERTOS.push(p); }
    var GUARDADO = 'libro-servidor-puerto';
    var promesa = null;

    /** Lo que responde /api/salud en `url`, o null (sin servidor, otra cosa, o más de `espera` ms). */
    function salud(url, espera) {
        var control = new AbortController();
        var reloj = setTimeout(function () { control.abort(); }, espera);
        return fetch(url + '/api/salud', {signal: control.signal})
            .then(function (r) { return r.json(); })
            .then(function (j) { return j && j.ok === true ? j : null; })
            .catch(function () { return null; })
            .then(function (j) { clearTimeout(reloj); return j; });
    }

    function clave() { return (window.LIBRO && window.LIBRO.clave) || ''; }
    var url = function (p) { return 'http://127.0.0.1:' + p; };
    function delLibro(j) { return j && j.clave === clave(); }

    function recordado() {
        try { return parseInt(sessionStorage.getItem(GUARDADO), 10) || null; } catch (e) { return null; }
    }
    function recordar(p) {
        try { sessionStorage.setItem(GUARDADO, String(p)); } catch (e) { /* sin sessionStorage: nada */ }
    }

    function buscar() {
        if (window.LIBRO_SERVIDOR) {
            return salud(window.LIBRO_SERVIDOR, 5000).then(function (j) {
                return j ? {url: window.LIBRO_SERVIDOR, salud: j} : null;
            });
        }
        var local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && location.protocol === 'http:';
        if (local) {
            return salud(location.origin, 5000).then(function (j) { return j ? {url: location.origin, salud: j} : null; });
        }
        var primeros = [recordado(), PUERTOS[0]].filter(function (p, i, a) {
            return PUERTOS.indexOf(p) >= 0 && a.indexOf(p) === i;
        });
        var sinClave = null;                               // (un servidor antiguo, por si no aparece el de este códice)
        var probar = function (k) {
            if (k >= primeros.length) { return null; }
            return salud(url(primeros[k]), 5000).then(function (j) {
                if (delLibro(j)) { return {puerto: primeros[k], salud: j}; }
                if (j && j.clave === undefined && !sinClave) { sinClave = {puerto: primeros[k], salud: j}; }
                return probar(k + 1);
            });
        };
        return Promise.resolve(probar(0)).then(function (hallado) {
            if (hallado) { return hallado; }
            var resto = PUERTOS.filter(function (p) { return primeros.indexOf(p) < 0; });
            return Promise.all(resto.map(function (p) { return salud(url(p), 5000); })).then(function (js) {
                for (var i = 0; i < js.length; i++) {
                    if (delLibro(js[i])) { return {puerto: resto[i], salud: js[i]}; }
                }
                for (i = 0; i < js.length && !sinClave; i++) {
                    if (js[i] && js[i].clave === undefined) { sinClave = {puerto: resto[i], salud: js[i]}; }
                }
                return sinClave;
            });
        }).then(function (h) {
            if (!h) { return null; }
            recordar(h.puerto);
            return {url: url(h.puerto), salud: h.salud};
        });
    }

    window.libroServidor = function () {
        if (!promesa) { promesa = buscar(); }
        return promesa;
    };
})();
