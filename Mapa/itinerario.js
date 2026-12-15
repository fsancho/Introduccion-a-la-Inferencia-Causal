/* =====================================================================
   itinerario.js — el cálculo de un ITINERARIO sobre el mapa de conceptos
   (lo usan mapa.js, en el panel de itinerario, y curso.js, al montar el curso;
   así los dos calculan exactamente lo mismo)

   Itinerario.calcular(datos, objetivos, opciones) → { orden, clase, unidades }
     datos      : el mapa (conceptos.json: unidades, conceptos con requisitos)
     objetivos  : ids de los conceptos que se quieren aprender
     opciones   : { recomendables: true|false   (¿cuentan los requisitos recomendables? Por defecto NO
                    (21-11-2026): con ellos, un itinerario de 5 secciones llegaba a recordar 200 conceptos),
                    completos: [ids], resumidos: [ids]   (cambios a mano de la frontera) }
     orden      : todos los conceptos que hay que estudiar (los objetivos y todos sus
                  requisitos, directos e indirectos), en ORDEN DE ESTUDIO: cada uno después
                  de sus requisitos y, a igualdad, en el orden del libro
     clase      : id → 'completo' | 'resumen'. LA FRONTERA (decidida el 19-11-2026): se
                  estudian COMPLETOS (con su sección entera) los objetivos y sus requisitos
                  NECESARIOS directos; el resto de la cadena, en RESUMEN (lo mínimo, con un
                  enlace a donde se explica). Los cambios a mano mandan.
     unidades   : ids de las unidades que toca, en el orden del libro
   ===================================================================== */
(function () {
    'use strict';

    function calcular(datos, objetivos, opciones) {
        opciones = opciones || {};
        const recomendables = opciones.recomendables === true;
        const porId = {}, dependientes = {};
        datos.conceptos.forEach((c, i) => { porId[c.id] = c; dependientes[c.id] = []; c._i = i; });
        const ordenUnidad = {};
        datos.unidades.forEach(u => { ordenUnidad[u.id] = u.orden; });
        const requisitosDe = id => (porId[id].requisitos || []).filter(r => porId[r.id] && (r.fuerza !== 'recomendable' || recomendables));
        datos.conceptos.forEach(c => requisitosDe(c.id).forEach(r => dependientes[r.id].push(c.id)));
        objetivos = objetivos.filter(id => porId[id]);

        // Cierre: los objetivos y todos sus requisitos (transitivos)
        const todos = new Set(objetivos), pila = [...objetivos];
        while (pila.length) {
            const id = pila.pop();
            requisitosDe(id).forEach(r => { if (!todos.has(r.id)) { todos.add(r.id); pila.push(r.id); } });
        }

        // Orden de estudio: topológico (algoritmo de Kahn) con el orden del libro como desempate
        const ids = [...todos], pendientes = {}, orden = [];
        ids.forEach(id => { pendientes[id] = requisitosDe(id).filter(r => todos.has(r.id)).length; });
        const posicion = id => [ordenUnidad[porId[id].unidad] ?? 1e9, porId[id]._i];
        const menor = (a, b) => { const pa = posicion(a), pb = posicion(b); return pa[0] - pb[0] || pa[1] - pb[1]; };
        let disponibles = ids.filter(id => pendientes[id] === 0);
        while (disponibles.length) {
            disponibles.sort(menor);
            const id = disponibles.shift();
            orden.push(id);
            dependientes[id].forEach(d => {
                if (!todos.has(d)) return;
                pendientes[d] -= 1;
                if (pendientes[d] === 0) disponibles.push(d);
            });
        }
        ids.filter(id => !orden.includes(id)).forEach(id => orden.push(id));   // (por si hubiera ciclos)

        // La frontera: completos = objetivos + sus requisitos necesarios directos; el resto, resumen
        const clase = {};
        orden.forEach(id => { clase[id] = 'resumen'; });
        objetivos.forEach(o => {
            clase[o] = 'completo';
            (porId[o].requisitos || []).filter(r => todos.has(r.id) && r.fuerza !== 'recomendable').forEach(r => { clase[r.id] = 'completo'; });
        });
        (opciones.completos || []).forEach(id => { if (todos.has(id)) clase[id] = 'completo'; });
        (opciones.resumidos || []).forEach(id => { if (todos.has(id)) clase[id] = 'resumen'; });

        const unidades = [...new Set(orden.map(id => porId[id].unidad))].sort((a, b) => (ordenUnidad[a] ?? 1e9) - (ordenUnidad[b] ?? 1e9));
        datos.conceptos.forEach(c => { delete c._i; });
        return { orden, clase, unidades };
    }

    // El enlace de un itinerario: o = objetivos; r=1 con los requisitos recomendables (por defecto, sin ellos;
    // r=0 se sigue aceptando); c / s = completos / resumidos a mano
    function enlace(objetivos, opciones) {
        opciones = opciones || {};
        const lista = xs => xs.map(encodeURIComponent).join(',');
        let h = 'o=' + lista(objetivos);
        if (opciones.recomendables === true) h += '&r=1';
        if (opciones.completos && opciones.completos.length) h += '&c=' + lista(opciones.completos);
        if (opciones.resumidos && opciones.resumidos.length) h += '&s=' + lista(opciones.resumidos);
        return h;
    }
    function leerEnlace(hash) {
        const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
        const lista = k => (p.get(k) || '').split(',').filter(Boolean).map(decodeURIComponent);
        return { objetivos: lista('o'), recomendables: p.get('r') === '1', completos: lista('c'), resumidos: lista('s') };
    }

    (typeof window !== 'undefined' ? window : globalThis).Itinerario = { calcular, enlace, leerEnlace };   // (también en Node)
})();
