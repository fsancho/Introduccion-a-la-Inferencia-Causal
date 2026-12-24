/* =====================================================================
   itinera.js — LA BARRA DE UN ITINERARIO ENTRE CÓDICES
   (lo carga md/tema.js en todas las páginas; solo actúa si el lector llega desde un itinerario)

   Un itinerario entre códices es de una BIBLIOTECA (su pestaña Itinera: PLAN_ITINERARIOS_ENTRE_CODICES.md, en el
   repositorio del sistema). Sus enlaces traen a la página
       ?ruta=logica-para-la-ia&parada=3&de=codicarium.eu&hechas=1.2
   (`de`, la web de la biblioteca, sin https; con /en si es la versión inglesa), y abajo, fija, sale una barra: en qué
   parada está, la lectura anterior y la siguiente (aunque sean de otro códice), todas las paradas en un menú, la vuelta al
   itinerario y a la biblioteca, y dejarlo. Sigue ahí mientras el lector pasee por el códice (sessionStorage: esta pestaña).

   - Solo se hace caso a las bibliotecas del códice (LIBRO.bibliotecas: [portal] bibliotecas de libro.toml o, sin ella, la
     del sistema): nadie puede poner una barra suya en un códice con un enlace.
   - Los datos los publica la biblioteca, <de>/itinera-<id>.json, y se guardan con lo demás: en las páginas siguientes la
     barra se dibuja en el acto. Va en <html>, fuera de <body>: ni markdeep (que lo reescribe) ni el velo de carga la tocan.
   - Las paradas hechas viajan en los enlaces (`hechas`): la biblioteca y los códices son webs distintas, y no comparten
     lo que guarda el navegador. Al pasar de la última lectura de una parada a la siguiente, se da por hecha.
   ===================================================================== */

(function () {
    'use strict';
    // Los textos, en el idioma del códice (md/idioma.js; sin él, en español)
    var I18N = window.CODICE_IDIOMA, t = I18N ? I18N.t : function (s, d) {
        return d ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in d ? d[k] : m; }) : s; };

    var CLAVE = 'codice-ruta';
    var AQUI = document.currentScript.src.replace(/[^/]*$/, '');      // la carpeta md/
    var RAIZ = new URL('../', AQUI).href;
    var E = null, barra = null, menu = null, hoja = null;                         // el estado: {ruta, de, parada, lectura, hechas, datos}

    var guardar = function () { try { sessionStorage.setItem(CLAVE, JSON.stringify(E)); } catch (e) { /* (solo esta página) */ } };
    var guardado = function () { try { return JSON.parse(sessionStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; } };
    var numeros = function (s) { return String(s || '').split('.').map(Number).filter(function (n) { return n > 0; }); };

    /** La web de la biblioteca `de`, si es una de las del códice; si no, null. (En el ordenador del autor, también una suya.) */
    function webDe(de) {
        if (!/^[\w.:-]+(\/[\w./-]*)?$/.test(de) || de.indexOf('..') >= 0) { return null; }
        var local = /^(127\.0\.0\.1|localhost)(:\d+)?$/;
        if (local.test(location.host) && local.test(de.split('/')[0])) { return 'http://' + de + '/'; }
        var web = 'https://' + de + '/';
        var suya = ((window.LIBRO || {}).bibliotecas || []).some(function (b) { return /^https:/.test(b) && web.indexOf(b.replace(/\/?$/, '/')) === 0; });
        return suya ? web : null;
    }

    /** Al llegar: lo que dice la dirección (y se quita de ella, para que un enlace copiado sea el de la página) o lo guardado. */
    function llegar() {
        var q = new URLSearchParams(location.search), antes = guardado();
        if (!q.get('ruta')) { return antes; }
        var ruta = q.get('ruta'), de = (q.get('de') || '').replace(/\/$/, ''), nuevo = null;
        if (/^[\w-]+$/.test(ruta) && webDe(de)) {
            nuevo = {ruta: ruta, de: de, parada: Math.max(1, parseInt(q.get('parada'), 10) || 1), lectura: 1, hechas: numeros(q.get('hechas')),
                     datos: antes && antes.ruta === ruta && antes.de === de ? antes.datos : null, pedir: true};
        }
        ['ruta', 'parada', 'de', 'hechas'].forEach(function (k) { q.delete(k); });
        var resto = q.toString();
        try { history.replaceState(history.state, '', location.pathname + (resto ? '?' + resto : '') + location.hash); } catch (e) { /* (file://) */ }
        return nuevo || antes;
    }

    // ── Las direcciones ──
    /** Una lectura de este códice, en la copia que se está leyendo (la web, o el servidor del lector). */
    function mia(u) {
        var web = String((window.LIBRO || {}).web || '').replace(/\/?$/, '/');
        return web.length > 1 && u.indexOf(web) === 0 ? RAIZ + u.slice(web.length) : u;
    }
    function partes(u) {
        var p = new URL(u, location.href), d = function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } };
        return {pagina: p.origin + d(p.pathname).replace(/\/index\.html$/, '/'), ancla: d(p.hash.slice(1)).toLowerCase()};
    }
    /** El enlace a la lectura `j` de la parada `k` (desde 1), con lo que hace falta para que la barra siga allí. */
    function enlace(k, j) {
        var u = mia(E.datos.paradas[k - 1].lecturas[j - 1].u).split('#');
        return u[0] + (u[0].indexOf('?') < 0 ? '?' : '&') + 'ruta=' + E.ruta + '&parada=' + k + '&de=' + E.de +
               (E.hechas.length ? '&hechas=' + E.hechas.join('.') : '') + (u[1] ? '#' + u[1] : '');
    }
    var itinerario = function () { return webDe(E.de) + 'itinera-' + E.ruta + '.html?hechas=' + (E.hechas.join('.') || '0'); };

    /** Si lo que se está viendo es una lectura de la parada (o de otra), es la actual. */
    function situar() {
        var aqui = partes(location.href), ps = E.datos.paradas;
        var en = function (k) {
            return ps[k - 1].lecturas.findIndex(function (x) { var p = partes(mia(x.u)); return p.pagina === aqui.pagina && p.ancla === aqui.ancla; }) + 1;
        };
        E.parada = Math.min(E.parada, ps.length);
        var j = en(E.parada);
        for (var k = 1; !j && k <= ps.length; k++) { j = en(k); if (j) { E.parada = k; } }
        if (j) { E.lectura = j; }
        E.lectura = Math.min(E.lectura, ps[E.parada - 1].lecturas.length);
        guardar();
    }
    function vecina(d) {
        var ps = E.datos.paradas, k = E.parada, j = E.lectura + d;
        if (j < 1) { k--; j = k ? ps[k - 1].lecturas.length : 0; }
        else if (j > ps[k - 1].lecturas.length) { k++; j = 1; }
        return k >= 1 && k <= ps.length ? {k: k, j: j} : null;
    }

    // ── La barra ──
    function nodo(tipo, clase, texto) {
        var n = document.createElement(tipo);
        if (clase) { n.className = clase; }
        if (texto) { n.textContent = texto; }
        return n;
    }
    /** Un enlace a una lectura: si es de esta misma página, solo se va a su sitio (sin volver a cargarla). */
    function aLectura(k, j, clase, texto) {
        var a = nodo('a', clase, texto), destino = E.datos.paradas[k - 1].lecturas[j - 1];
        a.href = enlace(k, j);
        a.addEventListener('click', function (e) {
            if (e.ctrlKey || e.metaKey || e.shiftKey || partes(mia(destino.u)).pagina !== partes(location.href).pagina) { return; }
            e.preventDefault();
            E.parada = k; E.lectura = j; guardar(); abrir(false);
            var ancla = mia(destino.u).split('#')[1] || '';
            if (ancla) { if (location.hash === '#' + ancla) { location.hash = ''; } location.hash = ancla; }
            else { history.pushState(null, '', location.pathname + location.search); window.scrollTo(0, 0); }
            pintar();
        });
        return a;
    }
    function hecha(k, si) {
        E.hechas = E.hechas.filter(function (n) { return n !== k; }).concat(si ? [k] : []).sort(function (a, b) { return a - b; });
        guardar();
    }
    function abrir(si) {
        if (!menu) { return; }
        menu.hidden = !si;
        barra.classList.toggle('abierta', si);
        barra.querySelector('.ruta-donde').setAttribute('aria-expanded', si ? 'true' : 'false');
        if (si) { var aqui = menu.querySelector('.aqui'); if (aqui) { menu.scrollTop = aqui.offsetTop - 100; } }
    }
    function pintarMenu() {
        menu.textContent = '';
        var arriba = nodo('p', 'ruta-salidas'), al = nodo('a', '', t('Página del itinerario')), bib = nodo('a', '', E.datos.biblioteca);
        al.href = itinerario(); bib.href = webDe(E.de);
        arriba.append(al, bib);
        var ol = nodo('ol');
        E.datos.paradas.forEach(function (p, i) {
            var k = i + 1, li = nodo('li', (k === E.parada ? 'aqui' : '') + (E.hechas.indexOf(k) >= 0 ? ' hecha' : ''));
            li.append(aLectura(k, 1, 'ruta-parada', p.titulo), nodo('small', '', p.codice));
            if (k === E.parada) {
                var ul = nodo('ul');
                p.lecturas.forEach(function (x, m) {
                    var l = nodo('li'), a = aLectura(k, m + 1, '', x.titulo);
                    if (m + 1 === E.lectura) { a.setAttribute('aria-current', 'true'); }
                    l.append(a); ul.append(l);
                });
                var rotulo = nodo('label'), caja = nodo('input');
                caja.type = 'checkbox'; caja.checked = E.hechas.indexOf(k) >= 0;
                caja.addEventListener('change', function () { hecha(k, caja.checked); pintar(); });
                rotulo.append(caja, ' ' + t('Parada hecha'));
                li.append(ul, rotulo);
            }
            ol.append(li);
        });
        menu.append(arriba, ol);
    }
    function pintar() {
        situar();
        var ps = E.datos.paradas, p = ps[E.parada - 1], ant = vecina(-1), sig = vecina(1), abierto = menu && !menu.hidden;
        if (!barra) {
            barra = nodo('nav', 'ruta-barra');
            menu = nodo('div', 'ruta-menu'); menu.id = 'ruta-menu'; menu.hidden = true;
            if (!hoja.sheet) {                                       // (que no asome sin su estilo)
                barra.style.visibility = 'hidden';
                hoja.addEventListener('load', function () { barra.style.visibility = ''; });
            }
            document.documentElement.append(barra);
            document.documentElement.classList.add('con-ruta');
            document.addEventListener('click', function (e) { if (!barra.contains(e.target)) { abrir(false); } });
            document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { abrir(false); barra.querySelector('.ruta-donde').focus(); } });
            window.addEventListener('hashchange', pintar);
        }
        barra.textContent = '';
        barra.setAttribute('aria-label', t('Itinerario: {titulo}', {titulo: E.datos.titulo}));
        var vuelta = nodo('a', 'ruta-vuelta', '↩ ' + E.datos.titulo);
        vuelta.href = itinerario(); vuelta.title = t('Página del itinerario');
        var casa = nodo('a', 'ruta-casa', E.datos.biblioteca);
        casa.href = webDe(E.de);
        var donde = nodo('button', 'ruta-donde');
        donde.type = 'button'; donde.setAttribute('aria-controls', 'ruta-menu'); donde.setAttribute('aria-expanded', 'false');
        donde.append(nodo('b', '', t('Parada {n} de {total}', {n: E.parada, total: ps.length})), nodo('span', '', p.titulo));
        donde.addEventListener('click', function () { abrir(menu.hidden); });
        var pasos = nodo('span', 'ruta-pasos'), a;
        if (ant) {
            a = aLectura(ant.k, ant.j, 'ruta-ant', '←');
            a.title = t('Anterior: {titulo}', {titulo: ps[ant.k - 1].lecturas[ant.j - 1].titulo}); a.setAttribute('aria-label', a.title);
            pasos.append(a);
        }
        if (sig) {
            var tit = sig.k === E.parada ? ps[sig.k - 1].lecturas[sig.j - 1].titulo : t('Parada {n}: {titulo}', {n: sig.k, titulo: ps[sig.k - 1].titulo});
            a = aLectura(sig.k, sig.j, 'ruta-sig');
            a.title = t('Siguiente: {titulo}', {titulo: tit}) + (ps[sig.k - 1].codice !== p.codice ? ' (' + ps[sig.k - 1].codice + ')' : '');
        } else {
            tit = t('Terminar el itinerario');
            a = nodo('a', 'ruta-sig'); a.href = itinerario();
        }
        a.append(nodo('span', '', tit), ' →');
        if (!sig || sig.k !== E.parada) {                            // (la última lectura de la parada: al seguir, está hecha)
            a.addEventListener('click', function () { hecha(sig ? sig.k - 1 : ps.length, true); a.href = sig ? enlace(sig.k, sig.j) : itinerario(); }, true);
        }
        pasos.append(a);
        var cerrar = nodo('button', 'ruta-cerrar', '×');
        cerrar.type = 'button'; cerrar.title = t('Dejar el itinerario'); cerrar.setAttribute('aria-label', cerrar.title);
        cerrar.addEventListener('click', function () {
            try { sessionStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
            window.removeEventListener('hashchange', pintar);
            barra.remove(); document.documentElement.classList.remove('con-ruta');
        });
        barra.append(casa, vuelta, donde, pasos, cerrar, menu);
        pintarMenu();
        if (abierto) { abrir(true); }
    }

    /** ¿Son los datos de un itinerario? (con direcciones de internet, y nada más) */
    function valen(d) {
        return d && typeof d.titulo === 'string' && Array.isArray(d.paradas) && d.paradas.length > 0 && d.paradas.every(function (p) {
            return Array.isArray(p.lecturas) && p.lecturas.length > 0 && p.lecturas.every(function (x) { return /^https?:\/\//.test(x.u); });
        });
    }

    if (window.presentacion || window.paginaDelSistema) { return; }
    E = llegar();
    if (!E || !E.ruta || !webDe(E.de)) { return; }
    hoja = document.createElement('link');
    hoja.rel = 'stylesheet'; hoja.href = AQUI + 'itinera.css';
    // (fuera de <head>, como la barra fuera de <body>: markdeep rehace los dos al dibujar, y con una copia de la hoja su `load` no
    // llegaba nunca: la barra se quedaba invisible si los datos llegaban después del dibujo)
    document.documentElement.append(hoja);
    if (valen(E.datos)) { pintar(); }
    if (E.pedir || !E.datos) {
        delete E.pedir;
        fetch(webDe(E.de) + 'itinera-' + E.ruta + '.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
            if (valen(d)) { E.datos = d; pintar(); }
        }).catch(function () { /* (sin la biblioteca, la página se lee igual) */ });
    }
})();
