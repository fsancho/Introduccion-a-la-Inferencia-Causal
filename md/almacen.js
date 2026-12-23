/* =====================================================================
   almacen.js — LO DEL LECTOR, A SALVO: el almacén común de lo que el lector hace en un códice (lo acertado en
   «¿Lo has entendido?» y, más adelante, sus notas y subrayados) y «Mi cuaderno», con sus copias.
   Lo carga md/tema.js en todas las páginas, antes que los scripts que lo usan. PLAN.md §10.0.

   window.libroAlmacen:
     leer(modulo, defecto)     lo guardado por un módulo (p. ej. 'autoevaluacion') en ESTE códice, o `defecto`
     guardar(modulo, valor)    lo guarda (un valor JSON) y programa las copias
     fusion(modulo, f)         cómo juntar dos versiones de un módulo (f(local, otra) → valor) al recuperar o importar
                               una copia; sin ella, gana la más reciente
     describir(modulo, f)      f() → un texto corto para «Mi cuaderno» («12 preguntas acertadas»), o '' si no hay nada
     alCambiar(f)              f(modulo) cuando lo guardado cambia desde fuera (otra pestaña, una copia recuperada)
     listo                     promesa: lo guardado ya está (también lo recuperado del servidor, si hacía falta)
     exportar(), importar(o)   el cuaderno entero (todos los códices de esta web), como objeto JSON
     abrir()                   abre «Mi cuaderno»

   DÓNDE: en localStorage, una entrada por códice, 'codice:<clave>' (la clave de libro.toml, LIBRO.clave): los códices
   de una misma web (fsancho.github.io/…) comparten el almacenamiento del navegador y así no se pisan.
       {formato: 1, codice: {clave, titulo, web}, datos: {modulo: valor}, fechas: {modulo: 'ISO'}}

   LAS COPIAS (si se limpian los datos del navegador, localStorage desaparece):
     - el navegador, que no lo borre por su cuenta: navigator.storage.persist() (Chrome y Edge lo conceden solos;
       en Firefox lo pide el lector desde «Mi cuaderno», porque pregunta);
     - el SERVIDOR DEL CÓDICE, si el lector lo tiene en marcha: una copia en su carpeta personal
       (~/.codice/cuaderno/<clave>.json, Julia/Servidor/src/cuaderno.jl), que se recupera sola si el navegador
       empieza vacío. Solo si la página la sirve ese servidor o ya se ha hablado con él en esta sesión (la web no
       busca servidores en el ordenador del lector sin motivo);
     - un FICHERO, «Mi cuaderno» (mi-cuaderno-de-codices.json, con todos los códices): en Chrome y Edge se elige una
       vez y se guarda solo (File System Access API); en los demás navegadores, «Descargar una copia», con un aviso
       cuando la última es antigua. Con «Recuperar de una copia» vuelve todo.
   Nada sale del ordenador del lector: no hay copia en ninguna nube.
   ===================================================================== */

(function () {
    'use strict';
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };
    var tn = I18N ? I18N.tn : function (n, uno, varios, d) { return t(n === 1 ? uno : varios, Object.assign({n: n}, d)); };

    var AQUI = new URL('./', document.currentScript.src).href;        // md/
    var PREFIJO = 'codice:';
    var ULTIMA_COPIA = 'codices:ultima-copia';                          // (de esta web: el fichero lleva todos)
    var NOMBRE_FICHERO = 'mi-cuaderno-de-codices.json';
    var DIAS_AVISO = 14;

    // ── El almacén de este códice ────────────────────────────────────────────────
    function libro() { return window.LIBRO || {}; }
    function clave() { return libro().clave || 'codice'; }
    function claveLocal() { return PREFIJO + clave(); }
    function ahora() { return new Date().toISOString(); }
    function copia(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

    function vacio() {
        return {formato: 1, codice: {clave: clave(), titulo: libro().titulo || '', web: libro().web || ''},
                datos: {}, fechas: {}};
    }
    function valido(e) { return e && e.formato === 1 && e.datos && typeof e.datos === 'object'; }

    var entrada = null;
    function cargar() {
        if (entrada) { return entrada; }
        try { entrada = JSON.parse(localStorage.getItem(claveLocal())); } catch (e) { entrada = null; }
        if (!valido(entrada)) { entrada = vacio(); }
        entrada.fechas = entrada.fechas || {};
        if (!entrada.migrado) { migrar(entrada); }
        return entrada;
    }
    function escribir() {
        var e = cargar();
        e.codice = {clave: clave(), titulo: libro().titulo || e.codice.titulo || '', web: libro().web || e.codice.web || ''};
        try { localStorage.setItem(claveLocal(), JSON.stringify(e)); } catch (err) { /* sin almacenamiento */ }
    }
    function tieneDatos(e) { return Object.keys((e || cargar()).datos).length > 0; }

    // Lo que se guardaba antes de este almacén ('autoevaluacion:<carpeta>', sin códice): se copia (sin borrarlo, por
    // si es de otro códice de la misma web) una vez.
    function migrar(e) {
        e.migrado = true;
        try {
            var auto = e.datos.autoevaluacion || {}, hay = false;
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf('autoevaluacion:') === 0) {
                    var carpeta = k.slice('autoevaluacion:'.length);
                    if (!auto[carpeta]) { auto[carpeta] = JSON.parse(localStorage.getItem(k)); hay = true; }
                }
            }
            if (hay) { e.datos.autoevaluacion = auto; e.fechas.autoevaluacion = ahora(); }
            localStorage.setItem(claveLocal(), JSON.stringify(e));
        } catch (err) { /* sin almacenamiento */ }
    }

    var fusiones = {}, descripciones = {}, oyentes = [];
    function avisar(modulo) {
        oyentes.forEach(function (f) { try { f(modulo); } catch (e) { console.error(e); } });
        pintarBoton();
    }

    /** Junta otra entrada de este códice (de una copia) con la nuestra. Devuelve los módulos que han cambiado. */
    function juntar(otra) {
        var e = cargar(), cambiados = [];
        if (!valido(otra)) { return cambiados; }
        Object.keys(otra.datos).forEach(function (m) {
            var nuestro = e.datos[m], suyo = otra.datos[m], nuevo;
            if (nuestro === undefined) { nuevo = suyo; }
            else if (fusiones[m]) { nuevo = fusiones[m](copia(nuestro), copia(suyo)); }
            else { nuevo = String((otra.fechas || {})[m] || '') > String(e.fechas[m] || '') ? suyo : nuestro; }
            if (JSON.stringify(nuevo) !== JSON.stringify(nuestro)) {
                e.datos[m] = nuevo;
                e.fechas[m] = [String(e.fechas[m] || ''), String((otra.fechas || {})[m] || '')].sort().pop() || ahora();
                cambiados.push(m);
            }
        });
        if (cambiados.length) { escribir(); }
        return cambiados;
    }

    // Otra pestaña del mismo códice ha guardado algo
    window.addEventListener('storage', function (ev) {
        if (ev.key !== claveLocal()) { return; }
        entrada = null;
        avisar('*');
    });

    // ── Que el navegador no lo borre por su cuenta ───────────────────────────────
    var esFirefox = /firefox/i.test(navigator.userAgent);
    var persistente = null;                       // true/false, o null si el navegador no lo dice
    function mirarPersistencia() {
        if (!navigator.storage || !navigator.storage.persisted) { return Promise.resolve(null); }
        return navigator.storage.persisted().then(function (p) { persistente = p; return p; }, function () { return null; });
    }
    function pedirPersistencia() {
        if (!navigator.storage || !navigator.storage.persist) { return Promise.resolve(null); }
        return navigator.storage.persist().then(function (p) { persistente = p; return p; }, function () { return null; });
    }

    // ── La copia en el servidor del códice ───────────────────────────────────────
    var servidorCopia = {hora: null, error: null};
    function servidor() {
        if (!window.libroServidor) { return Promise.resolve(null); }
        var local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && location.protocol === 'http:';
        var visto = false;
        try { visto = !!sessionStorage.getItem('libro-servidor-puerto'); } catch (e) { /* nada */ }
        if (!local && !visto && !window.LIBRO_SERVIDOR) { return Promise.resolve(null); }
        return window.libroServidor().then(function (s) {
            return s && s.salud && s.salud.cuaderno === true ? s.url : null;
        }, function () { return null; });
    }
    function recuperarDelServidor() {
        return servidor().then(function (url) {
            if (!url) { return []; }
            return fetch(url + '/api/cuaderno', {method: 'POST', headers: {'Content-Type': 'application/json'},
                                                 body: JSON.stringify({accion: 'leer', clave: clave()})})
                .then(function (r) { return r.json(); })
                .then(function (j) { return j && j.entrada ? juntar(j.entrada) : []; })
                .catch(function () { return []; });
        });
    }
    function copiarAlServidor(alSalir) {
        if (!tieneDatos()) { return Promise.resolve(); }
        return servidor().then(function (url) {
            if (!url) { return; }
            return fetch(url + '/api/cuaderno', {method: 'POST', headers: {'Content-Type': 'application/json'},
                                                 keepalive: !!alSalir,
                                                 body: JSON.stringify({accion: 'guardar', clave: clave(), entrada: cargar()})})
                .then(function (r) { return r.json(); })
                .then(function (j) {
                    if (j && j.ok) { servidorCopia = {hora: new Date(), error: null}; }
                    else { servidorCopia.error = (j && j.error) || '?'; }
                })
                .catch(function (e) { servidorCopia.error = String(e); });
        });
    }

    // ── El fichero «Mi cuaderno» ────────────────────────────────────────────────
    // Chrome y Edge: el lector lo elige una vez y se guarda solo (su «asa», en IndexedDB). Al volver otro día el
    // navegador puede pedir permiso otra vez: hasta que el lector pulsa «Reconectar», las copias esperan.
    var conFichero = typeof window.showSaveFilePicker === 'function';
    var fichero = {asa: null, permiso: null, hora: null, error: null};

    function bd() {
        return new Promise(function (bien, mal) {
            var p = indexedDB.open('codices-cuaderno', 1);
            p.onupgradeneeded = function () { p.result.createObjectStore('asas'); };
            p.onsuccess = function () { bien(p.result); };
            p.onerror = function () { mal(p.error); };
        });
    }
    function bdPedir(modo, f) {
        return bd().then(function (db) {
            return new Promise(function (bien, mal) {
                var tx = db.transaction('asas', modo), r = f(tx.objectStore('asas'));
                tx.oncomplete = function () { bien(r && r.result); };
                tx.onerror = function () { mal(tx.error); };
            });
        });
    }
    function asaGuardada() {
        if (!conFichero || !window.indexedDB) { return Promise.resolve(null); }
        return bdPedir('readonly', function (s) { return s.get('fichero'); }).catch(function () { return null; });
    }
    function guardarAsa(asa) {
        return bdPedir('readwrite', function (s) { return s.put(asa, 'fichero'); }).catch(function () { /* nada */ });
    }
    function mirarFichero() {
        return asaGuardada().then(function (asa) {
            fichero.asa = asa || null;
            if (!asa) { fichero.permiso = null; return; }
            return asa.queryPermission({mode: 'readwrite'}).then(function (p) { fichero.permiso = p; },
                                                                function () { fichero.permiso = 'prompt'; });
        });
    }

    /** Todo lo de esta web, más lo que ya hubiera en `base` (el fichero, con códices de otras webs). */
    function cuadernoEntero(base) {
        var c = (base && base.tipo === 'cuaderno-de-codices' && base.codices) ? base : {codices: {}};
        var salida = {tipo: 'cuaderno-de-codices', formato: 1, guardado: ahora(), codices: Object.assign({}, c.codices)};
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf(PREFIJO) === 0) {
                    var e = JSON.parse(localStorage.getItem(k));
                    if (valido(e) && Object.keys(e.datos).length) { salida.codices[k.slice(PREFIJO.length)] = e; }
                }
            }
        } catch (err) { /* nada */ }
        return salida;
    }

    function leerFichero(asa) {
        return asa.getFile().then(function (f) { return f.text(); })
            .then(function (s) { try { return JSON.parse(s); } catch (e) { return null; } });
    }
    function escribirFichero() {
        if (!fichero.asa || fichero.permiso !== 'granted' || !tieneDatos()) { return Promise.resolve(); }
        var asa = fichero.asa;
        return leerFichero(asa).catch(function () { return null; }).then(function (antes) {
            // lo que haya en el fichero de ESTE códice (otro navegador, otro ordenador) se junta antes de escribir
            var suyo = antes && antes.codices && antes.codices[clave()];
            var cambiados = suyo ? juntar(suyo) : [];
            if (cambiados.length) { cambiados.forEach(avisar); }
            return asa.createWritable().then(function (w) {
                return w.write(JSON.stringify(cuadernoEntero(antes), null, 1)).then(function () { return w.close(); });
            });
        }).then(function () {
            fichero.hora = new Date(); fichero.error = null;
            apuntarCopia();
        }, function (e) { fichero.error = String(e && e.message || e); });
    }
    function elegirFichero() {
        return window.showSaveFilePicker({suggestedName: NOMBRE_FICHERO, id: 'codices-cuaderno',
                                          types: [{description: t('Mi cuaderno de códices'), accept: {'application/json': ['.json']}}]})
            .then(function (asa) {
                fichero.asa = asa; fichero.permiso = 'granted';
                return guardarAsa(asa).then(function () {
                    // si el fichero elegido ya era un cuaderno, lo suyo se junta (no se pierde al escribir)
                    return leerFichero(asa).catch(function () { return null; });
                }).then(function (antes) {
                    if (antes) { importar(antes); }
                    return escribirFichero();
                });
            });
    }
    function reconectar() {
        if (!fichero.asa) { return Promise.resolve(); }
        return fichero.asa.requestPermission({mode: 'readwrite'}).then(function (p) {
            fichero.permiso = p;
            if (p === 'granted') {
                return leerFichero(fichero.asa).catch(function () { return null; }).then(function (antes) {
                    if (antes) { importar(antes); }
                    return escribirFichero();
                });
            }
        });
    }

    // En los navegadores sin ese acceso: descargar una copia, y recordar cuándo
    function apuntarCopia() { try { localStorage.setItem(ULTIMA_COPIA, ahora()); } catch (e) { /* nada */ } }
    function ultimaCopia() { try { return localStorage.getItem(ULTIMA_COPIA); } catch (e) { return null; } }
    function descargar() {
        var b = new Blob([JSON.stringify(cuadernoEntero(), null, 1)], {type: 'application/json'});
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b); a.download = NOMBRE_FICHERO;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        apuntarCopia();
    }

    /** Junta un cuaderno (todos sus códices) con lo de este navegador. Devuelve cuántos módulos de ESTE códice cambian. */
    function importar(c) {
        if (!c || c.tipo !== 'cuaderno-de-codices' || !c.codices) { throw new Error(t('Ese fichero no es un cuaderno de códices.')); }
        var cambiados = [];
        Object.keys(c.codices).forEach(function (k) {
            var e = c.codices[k];
            if (!valido(e)) { return; }
            if (k === clave()) { cambiados = juntar(e); return; }
            // otro códice de esta misma web: se deja en su sitio para cuando se abra (él lo juntará con su fusión)
            try {
                var actual = JSON.parse(localStorage.getItem(PREFIJO + k));
                if (!valido(actual) || !Object.keys(actual.datos).length) { localStorage.setItem(PREFIJO + k, JSON.stringify(e)); }
                else {
                    Object.keys(e.datos).forEach(function (m) {
                        if (!(m in actual.datos) || String((e.fechas || {})[m] || '') > String((actual.fechas || {})[m] || '')) {
                            actual.datos[m] = e.datos[m]; actual.fechas = actual.fechas || {}; actual.fechas[m] = (e.fechas || {})[m];
                        }
                    });
                    localStorage.setItem(PREFIJO + k, JSON.stringify(actual));
                }
            } catch (err) { /* nada */ }
        });
        cambiados.forEach(avisar);
        return cambiados.length;
    }

    // ── Las copias, un poco después de cada cambio (y al salir de la página) ─────
    var reloj = null;
    function programarCopias() {
        clearTimeout(reloj);
        reloj = setTimeout(hacerCopias, 2500);
    }
    function hacerCopias(alSalir) {
        clearTimeout(reloj); reloj = null;
        return Promise.all([copiarAlServidor(alSalir), alSalir ? null : escribirFichero()]).then(pintarBoton);
    }
    window.addEventListener('pagehide', function () { if (reloj) { hacerCopias(true); } });

    // ── Al empezar ───────────────────────────────────────────────────────────────
    // Si este navegador no tiene nada de este códice (es la primera vez, o se han borrado sus datos), se busca en la
    // copia del servidor. Se espera como mucho unos segundos: los módulos esperan a `listo` para leer.
    var listo = new Promise(function (bien) {
        var hecho = false, fin = function () { if (!hecho) { hecho = true; bien(); } };
        setTimeout(fin, 4000);
        Promise.resolve().then(function () {
            cargar();
            mirarPersistencia().then(function (p) { if (p === false && !esFirefox && tieneDatos()) { pedirPersistencia(); } });
            mirarFichero().then(pintarBoton, function () { /* nada */ });
            // con datos: la copia del servidor, al día (si está a mano); sin ellos, se busca en ella
            if (tieneDatos()) { copiarAlServidor().then(pintarBoton); return []; }
            return recuperarDelServidor().then(function (cambiados) {
                if (cambiados.length) { recuperado = true; servidorCopia.hora = new Date(); }
                cambiados.forEach(avisar);
            });
        }).then(fin, fin);
    });
    var recuperado = false;

    // ── «Mi cuaderno» ─────────────────────────────────────────────────────────
    var estiloPuesto = false;
    function ponerEstilo() {
        if (estiloPuesto) { return; }
        estiloPuesto = true;
        var link = document.createElement('link');
        link.rel = 'stylesheet'; link.href = AQUI + 'cuaderno.css';
        document.head.appendChild(link);
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function haceDias(iso) { return iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : null; }
    function hora(d) { return d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}); }

    /** ¿Hay que llamar la atención del lector? (hay algo guardado y ninguna copia al día) */
    function faltaCopia() {
        if (!tieneDatos()) { return false; }
        if (fichero.asa) { return fichero.permiso !== 'granted'; }
        if (servidorCopia.hora) { return false; }
        var d = haceDias(ultimaCopia());
        return d === null || d >= DIAS_AVISO;
    }

    // Los botones del lector en la barra de arriba, a la derecha (los de este fichero y los de otros: md/notas.js);
    // si no hay barra, en una esquina
    var barraLector = null, ajustarBarra = function () {};
    function barra() {
        if (barraLector) { return barraLector; }
        ponerEstilo();
        barraLector = document.createElement('div');
        barraLector.className = 'lector-barra';
        var cab = document.getElementById('site_header');
        if (cab) {
            cab.appendChild(barraLector);
            // si el título y los botones se tocan (una pantalla estrecha, o un panel a la derecha —el de Hypothesis—
            // que aparta los botones), el título les deja su sitio a la derecha; se mide de nuevo cuando cambian los
            // botones o la ventana
            var titulo = cab.querySelector('ul');
            ajustarBarra = function () {
                if (!titulo) { return; }
                titulo.style.paddingRight = '';
                var texto = titulo.querySelector('a') || titulo, rt = texto.getBoundingClientRect(), rb = barraLector.getBoundingClientRect();
                if (barraLector.offsetWidth > 0 && rt.right + 8 > rb.left) {
                    var hueco = (titulo.getBoundingClientRect().right - rb.left + 8) + 'px';
                    titulo.style.paddingRight = hueco;
                }
            };
            if (window.ResizeObserver) { new ResizeObserver(ajustarBarra).observe(barraLector); }
            window.addEventListener('resize', ajustarBarra);
        } else { barraLector.classList.add('suelta'); document.body.appendChild(barraLector); }
        return barraLector;
    }

    var boton = null;
    function ponerBoton() {
        if (window.PAGINA_DEL_SISTEMA || boton) { return; }
        boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'lector-boton cuaderno-boton';
        boton.innerHTML = window.libroIcono('cuaderno') + '<span class="lector-texto">' + esc(t('Mi cuaderno')) + '</span><span class="cuaderno-punto" hidden></span>';
        boton.addEventListener('click', abrir);
        barra().appendChild(boton);
        pintarBoton();
    }
    function pintarBoton() {
        if (!boton) { return; }
        var falta = faltaCopia();
        boton.querySelector('.cuaderno-punto').hidden = !falta;
        boton.title = falta ? t('Lo que has hecho en el códice solo está en este navegador: haz una copia')
                            : t('Lo que has hecho en el códice y sus copias');
        if (dialogo && dialogo.open) { pintarDialogo(); }
    }

    var dialogo = null;
    function abrir() {
        ponerEstilo();
        if (!dialogo) {
            dialogo = document.createElement('dialog');
            dialogo.className = 'cuaderno-dialogo';
            dialogo.addEventListener('click', function (ev) {
                if (ev.target === dialogo) { dialogo.close(); return; }        // (fuera del recuadro)
                var b = ev.target.closest('[data-accion]');
                if (b) { accion(b.dataset.accion, b); }
            });
            document.body.appendChild(dialogo);
        }
        Promise.all([mirarPersistencia(), mirarFichero()]).then(pintarDialogo, pintarDialogo);
        pintarDialogo();
        if (!dialogo.open) { dialogo.showModal(); }
    }

    function pintarDialogo() {
        if (!dialogo) { return; }
        var e = cargar(), h = [];
        h.push('<button type="button" class="cuaderno-cerrar" data-accion="cerrar" title="' + esc(t('Cerrar')) + '">×</button>');
        h.push('<h2 class="cuaderno-h">' + window.libroIcono('cuaderno') + esc(t('Mi cuaderno')) + '</h2>');
        h.push('<p class="cuaderno-intro">' + esc(t('Lo que haces en este códice se guarda en este navegador. Si se borran sus datos (al limpiar la caché o el historial), se perdería: guarda una copia en tu ordenador y lo recuperarás.')) + '</p>');
        if (recuperado) { h.push('<p class="cuaderno-ok">' + esc(t('Se ha recuperado lo que tenías de la copia del servidor del códice.')) + '</p>'); }

        // lo guardado
        h.push('<h3>' + esc(t('En este códice')) + '</h3>');
        var lineas = Object.keys(e.datos).map(function (m) {
            var f = descripciones[m], texto = '';
            try { texto = f ? f(e.datos[m]) : ''; } catch (err) { texto = ''; }
            return texto;
        }).filter(Boolean);
        // (una descripción puede ser {texto, boton, alPulsar}: un botón al lado, p. ej. «Ver mis notas»)
        var botonesLista = [];
        h.push(lineas.length ? '<ul class="cuaderno-lista">' + lineas.map(function (s) {
            if (typeof s === 'string') { return '<li>' + esc(s) + '</li>'; }
            botonesLista.push(s.alPulsar);
            return '<li>' + esc(s.texto) + ' <button type="button" data-accion="lista" data-n="' + (botonesLista.length - 1) + '">' + esc(s.boton) + '</button></li>';
        }).join('') + '</ul>'
                             : '<p class="cuaderno-nada">' + esc(t('Todavía no hay nada guardado.')) + '</p>');

        // las copias
        h.push('<h3>' + esc(t('Copias')) + '</h3><ul class="cuaderno-copias">');
        if (persistente === true) {
            h.push('<li>✓ ' + esc(t('El navegador no lo borrará por su cuenta (aunque le falte espacio).')) + '</li>');
        } else if (persistente === false) {
            h.push('<li>' + esc(t('El navegador podría borrarlo si le falta espacio.')) +
                   ' <button type="button" data-accion="persistir">' + esc(t('Pedirle que lo conserve')) + '</button></li>');
        }
        if (conFichero) {
            if (fichero.asa && fichero.permiso === 'granted') {
                h.push('<li>✓ ' + esc(t('Se guarda solo en tu fichero «{nombre}»', {nombre: fichero.asa.name})) +
                       (fichero.hora ? ' (' + esc(t('a las {hora}', {hora: hora(fichero.hora)})) + ')' : '') +
                       (fichero.error ? ' <span class="cuaderno-error">' + esc(fichero.error) + '</span>' : '') + '</li>');
            } else if (fichero.asa) {
                h.push('<li class="cuaderno-falta">' + esc(t('Tu fichero «{nombre}» está esperando permiso para guardar.', {nombre: fichero.asa.name})) +
                       ' <button type="button" data-accion="reconectar">' + esc(t('Reconectar')) + '</button></li>');
            } else {
                h.push('<li' + (tieneDatos() ? ' class="cuaderno-falta"' : '') + '>' + esc(t('Guárdalo en un fichero de tu ordenador: se pondrá al día solo.')) +
                       ' <button type="button" data-accion="fichero">' + esc(t('Elegir el fichero…')) + '</button></li>');
            }
        } else {
            var d = haceDias(ultimaCopia());
            h.push('<li' + (faltaCopia() ? ' class="cuaderno-falta"' : '') + '>' +
                   esc(d === null ? t('Todavía no has descargado ninguna copia.')
                                  : d === 0 ? t('Última copia: hoy.') : tn(d, 'Última copia: hace {n} día.', 'Última copia: hace {n} días.')) +
                   ' <button type="button" data-accion="descargar">' + esc(t('Descargar una copia')) + '</button></li>');
        }
        if (servidorCopia.hora) {
            h.push('<li>✓ ' + esc(t('Copia en tu ordenador, con el servidor del códice (a las {hora}).', {hora: hora(servidorCopia.hora)})) + '</li>');
        }
        h.push('</ul>');

        h.push('<div class="cuaderno-acciones">' +
               (conFichero ? '<button type="button" data-accion="descargar">' + esc(t('Descargar una copia')) + '</button>' : '') +
               '<button type="button" data-accion="recuperar">' + esc(t('Recuperar de una copia…')) + '</button>' +
               (tieneDatos() ? '<button type="button" class="cuaderno-borrar" data-accion="borrar">' + esc(t('Borrar lo de este códice')) + '</button>' : '') +
               '</div>');
        h.push('<p class="cuaderno-nota">' + esc(t('Nada de esto sale de tu ordenador. El fichero lleva lo de todos los códices que lees en esta web; recuperarlo en otro navegador u ordenador lo junta con lo que allí haya.')) + '</p>');
        h.push('<p class="cuaderno-mensaje" role="status"></p>');
        dialogo.innerHTML = h.join('');
        dialogo.botonesLista = botonesLista;
    }

    function mensaje(s, error) {
        var p = dialogo && dialogo.querySelector('.cuaderno-mensaje');
        if (p) { p.textContent = s; p.classList.toggle('cuaderno-error', !!error); }
    }

    function accion(que, b) {
        var fallo = function (e) { if (!(e && e.name === 'AbortError')) { mensaje(String(e && e.message || e), true); } };
        if (que === 'cerrar') { dialogo.close(); return; }
        if (que === 'lista') { var f = dialogo.botonesLista[+b.dataset.n]; dialogo.close(); if (f) { f(); } return; }
        if (que === 'persistir') { pedirPersistencia().then(pintarDialogo); return; }
        if (que === 'fichero') { elegirFichero().then(pintarBoton, fallo); return; }
        if (que === 'reconectar') { reconectar().then(pintarBoton, fallo); return; }
        if (que === 'descargar') { descargar(); pintarBoton(); return; }
        if (que === 'recuperar') {
            var abrirFichero = conFichero
                ? window.showOpenFilePicker({id: 'codices-cuaderno', types: [{description: t('Mi cuaderno de códices'), accept: {'application/json': ['.json']}}]})
                    .then(function (asas) { return asas[0].getFile(); })
                : new Promise(function (bien) {
                    var i = document.createElement('input');
                    i.type = 'file'; i.accept = '.json,application/json';
                    i.addEventListener('change', function () { if (i.files[0]) { bien(i.files[0]); } });
                    i.click();
                });
            abrirFichero.then(function (f) { return f.text(); }).then(function (s) {
                var c;
                try { c = JSON.parse(s); } catch (e) { throw new Error(t('Ese fichero no es un cuaderno de códices.')); }
                var n = importar(c);
                pintarDialogo();
                mensaje(n ? t('Recuperado. Lo de este códice ya está en la página.') : t('La copia no tenía nada nuevo de este códice.'));
                programarCopias();
            }).catch(fallo);
            return;
        }
        if (que === 'borrar') {
            if (!confirm(t('¿Borrar de este navegador todo lo que has hecho en este códice? Las copias que hayas guardado no se tocan.'))) { return; }
            var mods = Object.keys(cargar().datos);
            entrada = vacio(); entrada.migrado = true;
            escribir();
            mods.forEach(avisar);
            pintarDialogo();
        }
    }

    window.libroAlmacen = {
        leer: function (modulo, defecto) {
            var v = cargar().datos[modulo];
            return v === undefined ? defecto : copia(v);
        },
        guardar: function (modulo, valor) {
            var e = cargar();
            e.datos[modulo] = copia(valor);
            e.fechas[modulo] = ahora();
            escribir();
            if (persistente === false && !esFirefox) { pedirPersistencia(); }
            programarCopias();
            pintarBoton();
        },
        fusion: function (modulo, f) { fusiones[modulo] = f; },
        describir: function (modulo, f) { descripciones[modulo] = f; },
        alCambiar: function (f) { oyentes.push(f); },
        listo: listo,
        exportar: function () { return cuadernoEntero(); },
        importar: importar,
        abrir: abrir,
        copiar: hacerCopias,
        barra: barra,                 // (el sitio de los botones del lector en la barra de arriba)
        ajustarBarra: function () { ajustarBarra(); },     // (tras moverla: que el título le deje sitio)
        esFicheroLocal: false
    };

    // El botón, cuando markdeep ha dibujado la página (el mismo despachador que los demás scripts de md/)
    (function trasDibujar(fn) {
        if (!window.libroTrasDibujar) {
            window.libroTrasDibujar = [];
            var despachar = function () {
                window.libroTrasDibujar.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
            };
            window.markdeepOptions = window.markdeepOptions || [];
            if (Array.isArray(window.markdeepOptions)) {
                window.markdeepOptions.push({postRenderCallback: despachar});
            } else {
                var anterior = window.markdeepOptions.postRenderCallback;
                window.markdeepOptions.postRenderCallback = function () { if (anterior) { anterior(); } despachar(); };
            }
        }
        window.libroTrasDibujar.push(fn);
    })(function () { ponerBoton(); });
})();
