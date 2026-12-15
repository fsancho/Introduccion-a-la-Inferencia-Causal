/* =====================================================================
   plan_curso.js — el PLAN del curso de un itinerario: qué secciones entran, en qué orden,
   qué subsecciones de cada una y qué se recuerda en resumen antes de cada sección.

   Es código «puro» (sin la página): lo usan curso.js (para montar el curso en el navegador)
   y herramientas/mapa/plan_curso.mjs (en Node, para preparar la entrada del LLM que redacta
   el «pegamento»: introducción, transiciones y cierre; fase F2 de PLAN_ITINERARIOS.md).

   PlanCurso.planificar(D, S, pedido) → plan
     D      : el mapa (conceptos.json)          S: las secciones (secciones.json)
     pedido : { objetivos, recomendables, completos, resumidos } (Itinerario.leerEnlace)
     plan   : { clave, objetivos, orden, clase, unidades, piezas, resumenFinal }
       piezas: [{ pagina, k, titulo, ancla, unidad, aqui, antes, partes, omitidas }]
         aqui     : conceptos COMPLETOS que se explican en la sección
         antes    : conceptos en RESUMEN que se recuerdan justo antes (recuadro «Antes de seguir»)
         partes   : [{ j, tipo: 'propia' | 'incluida' | 'puesta' }] subsecciones, en orden
                    ('puesta' = ya está antes en el curso: se pone un aviso)
         omitidas : índices de las subsecciones que se quedan fuera
   PlanCurso.entradaLLM(D, plan) → la entrada estructurada para el LLM (§8 del plan)
   ===================================================================== */
(function (raiz) {
    'use strict';

    function planificar(D, S, pedido) {
        const Itinerario = raiz.Itinerario;
        const porId = {}, unidadPorId = {};
        D.conceptos.forEach(c => { porId[c.id] = c; });
        D.unidades.forEach(u => { unidadPorId[u.id] = u; });
        const objetivos = pedido.objetivos.filter(id => porId[id]);
        const { orden, clase, unidades } = Itinerario.calcular(D, objetivos, pedido);

        function buscarSeccion(c) {
            const d = c.definido_en, u = d && unidadPorId[d.unidad];
            if (!u || !S[u.pagina]) return null;
            const lista = S[u.pagina];
            let k = d.ancla ? lista.findIndex(s => s.ancla === d.ancla) : -1;
            if (k < 0 && d.seccion) k = lista.findIndex(s => s.titulo === d.seccion);
            return k < 0 ? null : { pagina: u.pagina, k };
        }
        const conceptosEn = {};                    // "pagina#k" → ids de los conceptos que se explican ahí
        D.conceptos.forEach(c => {
            const s = buscarSeccion(c);
            if (s) (conceptosEn[s.pagina + '#' + s.k] = conceptosEn[s.pagina + '#' + s.k] || []).push(c.id);
        });
        const puestas = new Set();
        const yaPuesta = (pagina, k) => {
            if (puestas.has(pagina + '#' + k)) return true;
            const lista = S[pagina];
            let nivel = lista[k].nivel;
            for (let j = k - 1; j >= 0; j--) {
                if (lista[j].nivel < nivel) {
                    if (puestas.has(pagina + '#' + j)) return true;
                    nivel = lista[j].nivel;
                }
            }
            return false;
        };
        // Subsecciones de una sección: entran las que no explican ningún concepto (ejemplos, código...) y las
        // que explican alguno COMPLETO; las demás, fuera (se nombran al final)
        function partesDe(pagina, k) {
            const lista = S[pagina], n0 = lista[k].nivel;
            const partes = [{ j: k, tipo: 'propia' }], omitidas = [];
            puestas.add(pagina + '#' + k);
            const finDe = j => { let f = j; while (f + 1 < lista.length && lista[f + 1].nivel > lista[j].nivel) f++; return f; };
            for (let j = k + 1; j < lista.length && lista[j].nivel > n0; j++) {
                if (puestas.has(pagina + '#' + j)) { partes.push({ j, tipo: 'puesta' }); j = finDe(j); continue; }
                const enArbol = [];
                for (let x = j; x <= finDe(j); x++) enArbol.push(...(conceptosEn[pagina + '#' + x] || []));
                if (enArbol.length && !enArbol.some(id => clase[id] === 'completo')) { omitidas.push(j); j = finDe(j); continue; }
                puestas.add(pagina + '#' + j);
                partes.push({ j, tipo: 'incluida' });
            }
            return { partes, omitidas };
        }

        const piezas = [];
        let pendientes = [];
        orden.forEach(id => {
            const c = porId[id];
            if (clase[id] === 'resumen') { pendientes.push(id); return; }
            const s = buscarSeccion(c);
            if (!s) { pendientes.push(id); return; }                    // (sin sección: se queda en resumen)
            if (yaPuesta(s.pagina, s.k)) return;                        // (su sección ya está en el curso)
            const sec = S[s.pagina][s.k];
            const aqui = orden.filter(x => clase[x] === 'completo' && (() => { const t = buscarSeccion(porId[x]); return t && t.pagina === s.pagina && t.k === s.k; })());
            const { partes, omitidas } = partesDe(s.pagina, s.k);
            // los completos explicados en las subsecciones incluidas también están «aquí»
            partes.filter(p => p.tipo === 'incluida').forEach(p => (conceptosEn[s.pagina + '#' + p.j] || [])
                .filter(x => clase[x] === 'completo' && !aqui.includes(x)).forEach(x => aqui.push(x)));
            piezas.push({ pagina: s.pagina, k: s.k, titulo: sec.titulo, ancla: sec.ancla, unidad: c.unidad, aqui, antes: pendientes, partes, omitidas });
            pendientes = [];
        });

        return { clave: clave(objetivos, pedido), objetivos, orden, clase, unidades, piezas, resumenFinal: pendientes };
    }

    // La clave de un itinerario (para guardar su pegamento): el enlace con las listas ordenadas
    function clave(objetivos, pedido) {
        const ord = xs => [...(xs || [])].sort();
        return raiz.Itinerario.enlace(ord(objetivos), { recomendables: pedido.recomendables,
            completos: ord(pedido.completos), resumidos: ord(pedido.resumidos) });
    }

    // La entrada del LLM: datos estructurados, nunca texto libre (§8 de PLAN_ITINERARIOS.md). Para cada
    // sección: sus conceptos (con su descripción), lo que se recuerda antes y por qué hace falta lo anterior
    // (los «por qué» de los requisitos que la unen con lo ya visto)
    function entradaLLM(D, plan) {
        const porId = {}, unidadPorId = {};
        D.conceptos.forEach(c => { porId[c.id] = c; });
        D.unidades.forEach(u => { unidadPorId[u.id] = u; });
        // Los capítulos, por su NOMBRE: el libro nunca los cita por número (21-11-2026: con el número, el modelo
        // escribía «los capítulos 5 y 7»)
        const cap = id => { const u = unidadPorId[id]; return u ? u.titulo : id; };
        const concepto = id => ({ nombre: porId[id].nombre, descripcion: porId[id].descripcion || '' });
        // TRAMOS (ronda 2 de la evaluación). La DISTANCIA entre dos secciones es la cadena de requisitos más corta
        // que lleva de un concepto de una a uno de la otra (1 = requisito directo). Dos secciones van en el mismo
        // tramo si su distancia es como mucho CERCANIA; si el itinerario reúne objetivos independientes (o unidos solo
        // por cadenas larguísimas), hay varios tramos, y el modelo no debe inventar un hilo entre ellos.
        const CERCANIA = 3;
        const distanciaDesde = ids => {                   // distancia (bajando por los requisitos) desde un conjunto
            const d = {}, cola = [];
            ids.forEach(id => { d[id] = 0; cola.push(id); });
            while (cola.length) {
                const x = cola.shift();
                (porId[x].requisitos || []).forEach(r => { if (porId[r.id] && d[r.id] === undefined) { d[r.id] = d[x] + 1; cola.push(r.id); } });
            }
            return d;
        };
        const dist = plan.piezas.map(p => distanciaDesde(p.aqui));
        const distancia = (i, j) => Math.min(Infinity, ...plan.piezas[j].aqui.map(x => dist[i][x] ?? Infinity),
                                                       ...plan.piezas[i].aqui.map(x => dist[j][x] ?? Infinity));
        const tramo = [];
        plan.piezas.forEach((p, i) => {
            const previa = [...Array(i).keys()].reverse().find(j => distancia(i, j) <= CERCANIA);
            tramo[i] = previa === undefined ? (i === 0 ? 1 : Math.max(...tramo) + 1) : tramo[previa];
        });
        const nTramos = plan.piezas.length ? Math.max(...tramo) : 0;
        const capCurso = [...new Set(plan.piezas.map(p => p.unidad))];

        const vistos = new Set();
        const secciones = plan.piezas.map((p, i) => {
            p.antes.forEach(id => vistos.add(id));
            const viene_de = [];
            p.aqui.forEach(id => (porId[id].requisitos || []).forEach(r => {
                if (vistos.has(r.id) && r.por_que) viene_de.push({ requisito: porId[r.id].nombre, concepto: porId[id].nombre, por_que: r.por_que });
            }));
            // De lo que se recuerda antes, solo lo que la sección necesita DIRECTAMENTE (en itinerarios profundos el
            // recuadro arrastra decenas de conceptos básicos que solo distraerían al modelo)
            const directos = new Set(p.aqui.flatMap(id => (porId[id].requisitos || []).map(r => r.id)));
            const d = i === 0 ? 0 : distancia(i, i - 1);
            const relacion = i === 0 ? 'es la primera sección del curso'
                : d === 1 ? 'directa: la sección anterior aporta requisitos inmediatos de esta (ver viene_de)'
                : d <= CERCANIA ? 'cercana: la sección anterior aporta requisitos de esta a través de ' + (d - 1) + (d === 2 ? ' concepto intermedio' : ' conceptos intermedios')
                : tramo[i] === tramo[i - 1] ? 'indirecta: se apoya en secciones anteriores del mismo tramo, no en la inmediatamente anterior'
                : 'NINGUNA: esta sección empieza el tramo ' + tramo[i] + ', independiente de lo anterior' +
                  (d < Infinity ? ' (solo hay una cadena muy larga de ' + (d - 1) + ' conceptos intermedios: no la presentes como continuación)' : '');
            const s = { numero: i + 1, tramo: tramo[i], relacion_con_la_anterior: relacion, titulo: p.titulo, capitulo: cap(p.unidad), conceptos: p.aqui.map(concepto),
                        se_recuerdan_antes: p.antes.filter(id => directos.has(id)).map(id => porId[id].nombre),
                        otros_recordados_antes: p.antes.filter(id => !directos.has(id)).length, viene_de };
            p.aqui.forEach(id => vistos.add(id));
            return s;
        });
        return { objetivos: plan.objetivos.map(concepto),
                 tramos: nTramos === 1 ? 'uno: todas las secciones forman una sola cadena de dependencias'
                       : nTramos + ' tramos independientes entre sí (ninguna dependencia cercana de uno a otro)',
                 capitulos_de_las_secciones: capCurso.map(cap),
                 capitulos_de_repaso: plan.unidades.filter(u => !capCurso.includes(u)).map(cap),
                 secciones };
    }

    raiz.PlanCurso = { planificar, entradaLLM, clave };
})(typeof window !== 'undefined' ? window : globalThis);
