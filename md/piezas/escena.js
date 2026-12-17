/* =====================================================================
   La pieza «escena» (md/piezas.js; PLAN.md §10.12 d): una FIGURA DESCRITA EN LA LÍNEA, sin programar. Puntos,
   segmentos, flechas, rectas, circunferencias, polígonos, gráficas, curvas y textos cuyas coordenadas son FÓRMULAS de
   los deslizadores; con animar=t, el deslizador t se mueve solo (▶), y un punto con rastro va dejando su camino.

       :::pieza escena t=0..2pi animar=t x=-1.6..1.6 y=-1.2..1.2 O="punto(0, 0)" P="punto(cos(t), sin(t), rastro)" r="segmento(O, P)" c="circulo(O, 1, discontinua)" h="segmento(P, (P.x, 0), color=1)" leyenda="$\theta$ = {t}; $\sin\theta$ = {sin(t)}"
       :::pieza escena t=0..4pi animar=t duracion=8 x=-1..14 y=-1..3 C="punto(t, 1)" P="punto(t - sin(t), 1 - cos(t), rastro, color=1)" rueda="circulo(C, 1)" radio="segmento(C, P)"

   CADA OBJETO, un parámetro con su nombre y su construcción entre comillas (se dibujan en el orden de la línea):
     punto(x, y)                 un punto; los demás lo usan por su nombre (y sus coordenadas, P.x y P.y, en fórmulas)
     segmento(A, B)              de A a B; un punto es un nombre o un par entre paréntesis: (P.x, 0)
     flecha(A, B)                un vector
     recta(A, B)                 la recta por A y B, de borde a borde
     circulo(C, r)               la circunferencia de centro C y radio r
     poligono(A, B, C, …)        cerrado
     grafica(fórmula de x)       la gráfica de una función: grafica(sin(x + t))
     curva(fx, fy, s, desde, hasta)   la curva (fx(s), fy(s)) con s de desde a hasta (fórmulas: se puede ir dibujando)
     texto(A, 'el texto')        junto a A; {fórmula} dentro del texto pone su valor: texto(P, 'P = ({P.x}, {P.y})')
   OPCIONES, al final de cada construcción: color=0..4 (0 el del códice, 1 rojo, 2 verde, 3 morado, 4 naranja) o un
   color de CSS, ancho=3, discontinua, relleno=2 (polígonos y circunferencias), radio=6 y nombre (puntos: su nombre al
   lado) y rastro (un punto: deja su camino al moverse; se borra al cambiar otro deslizador o al volver a empezar).
   LA PIEZA: los deslizadores (rangos) y constantes de siempre; x=mín..máx e y=mín..máx, lo que se ve (a la misma
   escala; escala=libre, no); animar=t, duracion=5 (segundos de la animación) y bucle=no; ejes=no; leyenda="línea; otra"
   (con {fórmulas} y fórmulas TeX entre $…$).
   En inglés: :::widget scene, con point, segment, arrow, line, circle, polygon, graph, curve, text; color, width,
   dashed, fill, radius, label, trace; animate, duration, loop, axes, scale=free, legend.
   ===================================================================== */
(function () {
    'use strict';
    var L = window.libroPiezas, t = L.t;
    var TIPOS = {punto: 'punto', point: 'punto', segmento: 'segmento', segment: 'segmento', flecha: 'flecha', arrow: 'flecha',
                 vector: 'flecha', recta: 'recta', line: 'recta', circulo: 'circulo', circunferencia: 'circulo', circle: 'circulo',
                 poligono: 'poligono', polygon: 'poligono', grafica: 'grafica', graph: 'grafica', funcion: 'grafica',
                 'function': 'grafica', curva: 'curva', curve: 'curva', texto: 'texto', text: 'texto'};
    var OPCIONES = {color: 'color', ancho: 'ancho', width: 'ancho', discontinua: 'discontinua', dashed: 'discontinua',
                    relleno: 'relleno', fill: 'relleno', radio: 'radio', radius: 'radio', rastro: 'rastro', trace: 'rastro',
                    nombre: 'nombre', label: 'nombre'};
    // (cuántos argumentos —puntos P o fórmulas F— lleva cada construcción; poligono, de 3 en adelante)
    var FORMA = {punto: 'FF', segmento: 'PP', flecha: 'PP', recta: 'PP', circulo: 'PF', poligono: 'P+', grafica: 'F',
                 curva: 'FFNFF', texto: 'PT'};
    var RESERVADOS = ['x', 'y', 'animar', 'animate', 'duracion', 'duration', 'bucle', 'loop', 'leyenda', 'legend',
                      'escala', 'scale', 'ejes', 'axes'];

    // Los trozos separados por comas de primer nivel (no las de dentro de un paréntesis ni de un texto entre '…')
    function trozos(s) {
        var r = [], hondo = 0, comillas = false, a = '';
        for (var i = 0; i < s.length; i++) {
            var c = s[i];
            if (c === "'") { comillas = !comillas; }
            else if (!comillas && c === '(') { hondo++; }
            else if (!comillas && c === ')') { hondo--; }
            if (c === ',' && !hondo && !comillas) { r.push(a.trim()); a = ''; } else { a += c; }
        }
        if (a.trim()) { r.push(a.trim()); }
        return r;
    }
    // P.x → P_x: las coordenadas de un punto, como variables de las fórmulas
    function coordenadas(s) { return String(s).replace(/([A-Za-z_À-ɏ][\wÀ-ɏ]*)\.(x|y)\b/g, '$1_$2'); }

    // Lee la escena de los parámetros: [{nombre, tipo, args, op}], en el orden de la línea
    function leer(p, deslizadores) {
        var objetos = [], puntos = {}, variables = deslizadores.slice();
        Object.keys(p).forEach(function (nombre) {
            if (RESERVADOS.indexOf(nombre) >= 0 || !p[nombre].comillas) { return; }
            var m = /^\s*([A-Za-zÀ-ɏ]+)\s*\(([\s\S]*)\)\s*$/.exec(p[nombre].texto), tipo = m && TIPOS[m[1].toLowerCase()];
            if (!tipo) {
                throw new Error(t('No entiendo «{nombre}»: «{texto}» (punto, segmento, flecha, recta, circulo, poligono, grafica, curva o texto)',
                                  {nombre: nombre, texto: p[nombre].texto}));
            }
            var forma = FORMA[tipo], args = [], op = {};
            trozos(m[2]).forEach(function (a) {
                var o = /^([A-Za-z_]\w*)\s*(?:=\s*(.+))?$/.exec(a);
                if (o && OPCIONES[o[1]] && (o[2] !== undefined || ['discontinua', 'rastro', 'nombre'].indexOf(OPCIONES[o[1]]) >= 0)) {
                    var v = o[2] === undefined ? true : o[2].trim().replace(/^'(.*)'$/, '$1');
                    op[OPCIONES[o[1]]] = v !== true && isFinite(Number(v)) ? Number(v) : v;
                } else {
                    args.push(a);
                }
            });
            var n = forma === 'P+' ? Math.max(3, args.length) : forma.length;
            if (args.length !== n) {
                throw new Error(t('«{nombre}»: {tipo} lleva {n} datos, y tiene {m}', {nombre: nombre, tipo: m[1], n: n, m: args.length}));
            }
            var objeto = {nombre: nombre, tipo: tipo, op: op, args: args.map(function (a, i) {
                var clase = forma === 'P+' ? 'P' : forma[i];
                return argumento(a, clase, nombre, puntos, variables, tipo === 'curva' ? [args[2]] : tipo === 'grafica' ? ['x'] : []);
            })};
            objetos.push(objeto);
            if (tipo === 'punto') { puntos[nombre] = objeto; variables.push(nombre + '_x', nombre + '_y'); }
        });
        if (!objetos.length) { throw new Error(t('La escena no tiene nada que dibujar: añade objetos, como P="punto(1, 2)"')); }
        return objetos;
    }
    function argumento(a, clase, nombre, puntos, variables, propias) {
        var formula = function (s, extra) { return L.formula(coordenadas(s), variables.concat(extra || [])); };
        if (clase === 'P') {
            if (puntos[a]) { return {punto: a}; }
            var par = /^\(([\s\S]*)\)$/.exec(a), dos = par && trozos(par[1]);
            if (dos && dos.length === 2) { return {fx: formula(dos[0]), fy: formula(dos[1])}; }
            throw new Error(t('«{nombre}»: «{trozo}» no es un punto (su nombre, definido antes, o un par como (1, 2))', {nombre: nombre, trozo: a}));
        }
        if (clase === 'N') {
            if (!/^[A-Za-z]\w*$/.test(a)) { throw new Error(t('«{nombre}»: la variable de la curva tiene que ser un nombre, como s', {nombre: nombre})); }
            return {variable: a};
        }
        if (clase === 'T') {
            var texto = a.replace(/^'([\s\S]*)'$/, '$1'), partes = [];
            texto.split(/(\{[^{}]+\})/).forEach(function (x) {
                partes.push(/^\{[^{}]+\}$/.test(x) ? {f: formula(x.slice(1, -1))} : {texto: x});
            });
            return {partes: partes};
        }
        // una fórmula (la de una gráfica, de x; las de una curva, también de su variable)
        return {f: formula(a, propias)};
    }

    // Un texto con {fórmulas} (fuera de las fórmulas TeX $…$, cuyas llaves son de TeX)
    function rellenar(partes, v, d) {
        return partes.map(function (x) { return x.f ? d.formato(x.f(v)) : x.texto; }).join('');
    }
    function lineasLeyenda(texto, variables) {
        return texto.split(';').map(function (l) {
            var partes = [];
            l.trim().split(/(\$[^$]*\$)/).forEach(function (x, i) {
                if (i % 2) { partes.push({texto: x}); return; }
                x.split(/(\{[^{}]+\})/).forEach(function (y) {
                    partes.push(/^\{[^{}]+\}$/.test(y) ? {f: L.formula(coordenadas(y.slice(1, -1)), variables)} : {texto: y});
                });
            });
            return partes;
        }).filter(function (partes) { return partes.some(function (x) { return x.f || x.texto.trim(); }); });
    }

    L.crear('escena', {
        parametros: '',
        igualEscala: true,
        dibujar: function (d) {
            var p = d.p;
            // (lo que se lee de la línea, una vez por pieza)
            var e = p.__escena;
            if (!e) {
                var deslizadores = Object.keys(d.v);
                e = p.__escena = {objetos: leer(p, deslizadores), rastros: {}, antes: null};
                var pl = p.leyenda || p.legend;
                e.leyenda = pl ? lineasLeyenda(pl.texto, deslizadores.concat(e.objetos.filter(function (o) { return o.tipo === 'punto'; })
                    .reduce(function (a, o) { return a.concat(o.nombre + '_x', o.nombre + '_y'); }, []))) : [];
                var pa = p.animar || p.animate;
                e.animado = pa ? pa.texto : null;
            }
            // (el rastro se borra al cambiar algo que no es el deslizador animado, o al volver a empezar)
            var clave = Object.keys(d.v).filter(function (k) { return k !== e.animado; }).map(function (k) { return d.v[k]; }).join('|');
            if (e.antes && (e.antes.clave !== clave || (e.animado && d.v[e.animado] < e.antes.animado))) { e.rastros = {}; }
            e.antes = {clave: clave, animado: e.animado ? d.v[e.animado] : 0};

            var v = Object.assign({}, d.v), pts = {}, g = d.g, ej = d.ej;
            var color = function (o, i) { return o.op.color !== undefined ? o.op.color : i % 5; };
            var punto = function (a) { return a.punto ? pts[a.punto] : {x: a.fx(v), y: a.fy(v)}; };
            var estilo = function (o, i) { return {ancho: o.op.ancho, discontinua: !!o.op.discontinua, c: color(o, i)}; };
            // (un trazo a mano, cerrado o no: circunferencias, polígonos, curvas y rastros)
            var trazo = function (lista, cerrado, o, i, ancho) {
                var s = estilo(o, i), empezado = false;
                g.beginPath();
                lista.forEach(function (q) {
                    if (!isFinite(q.x) || !isFinite(q.y)) { empezado = false; return; }
                    if (empezado) { g.lineTo(ej.x(q.x), ej.y(q.y)); } else { g.moveTo(ej.x(q.x), ej.y(q.y)); empezado = true; }
                });
                if (cerrado) { g.closePath(); }
                if (cerrado && o.op.relleno !== undefined) {
                    g.globalAlpha = 0.22; g.fillStyle = d.color(o.op.relleno); g.fill(); g.globalAlpha = 1;
                }
                g.strokeStyle = d.color(s.c); g.lineWidth = ancho || s.ancho || 2; g.setLineDash(s.discontinua ? [6, 4] : []);
                g.stroke(); g.setLineDash([]);
            };
            e.objetos.forEach(function (o, i) {
                var a = o.args, s = estilo(o, i), op = {ancho: s.ancho, discontinua: s.discontinua};
                if (o.tipo === 'punto') {
                    var q = {x: a[0].f(v), y: a[1].f(v)};
                    pts[o.nombre] = q; v[o.nombre + '_x'] = q.x; v[o.nombre + '_y'] = q.y;
                    if (o.op.rastro) {
                        var r = e.rastros[o.nombre] = e.rastros[o.nombre] || [];
                        var u = r[r.length - 1];
                        if (!u || u.x !== q.x || u.y !== q.y) { r.push(q); if (r.length > 4000) { r.shift(); } }
                        trazo(r, false, o, i, 1.5);
                    }
                    if (isFinite(q.x) && isFinite(q.y)) {
                        d.punto(q.x, q.y, s.c, o.op.radio);
                        if (o.op.nombre) { d.texto(q.x, q.y, o.nombre, s.c); }
                    }
                } else if (o.tipo === 'segmento' || o.tipo === 'flecha') {
                    var A = punto(a[0]), B = punto(a[1]);
                    d[o.tipo === 'flecha' ? 'flecha' : 'segmento'](A.x, A.y, B.x, B.y, s.c, op);
                } else if (o.tipo === 'recta') {
                    var P = punto(a[0]), Q = punto(a[1]), dx = Q.x - P.x, dy = Q.y - P.y, n = Math.hypot(dx, dy);
                    if (n > 0) {
                        var k = 4 * Math.hypot(d.xmax - d.xmin, d.ymax - d.ymin) / n;
                        d.segmento(P.x - k * dx, P.y - k * dy, P.x + k * dx, P.y + k * dy, s.c, op);
                    }
                } else if (o.tipo === 'circulo') {
                    var C = punto(a[0]), rad = Math.abs(a[1].f(v)), lista = [];
                    for (var j = 0; j <= 120; j++) { lista.push({x: C.x + rad * Math.cos(j * Math.PI / 60), y: C.y + rad * Math.sin(j * Math.PI / 60)}); }
                    trazo(lista, true, o, i);
                } else if (o.tipo === 'poligono') {
                    trazo(a.map(punto), true, o, i);
                } else if (o.tipo === 'grafica') {
                    d.curva(function (x) { var w = Object.assign({}, v); w.x = x; return a[0].f(w); }, d.xmin, d.xmax, s.c, op);
                } else if (o.tipo === 'curva') {
                    var nombre = a[2].variable, desde = a[3].f(v), hasta = a[4].f(v), camino = [];
                    for (var m = 0; m <= 400; m++) {
                        var w = Object.assign({}, v);
                        w[nombre] = desde + (hasta - desde) * m / 400;
                        camino.push({x: a[0].f(w), y: a[1].f(w)});
                    }
                    trazo(camino, false, o, i);
                } else if (o.tipo === 'texto') {
                    var T = punto(a[0]);
                    if (isFinite(T.x) && isFinite(T.y)) { d.texto(T.x, T.y, rellenar(a[1].partes, v, d), o.op.color !== undefined ? s.c : '#333'); }
                }
            });
            e.valores = v;              // (para la leyenda, con las coordenadas de los puntos)
        },
        leyenda: function (d) {
            var e = d.p.__escena;
            if (!e || !e.leyenda.length) { return []; }
            return e.leyenda.map(function (partes) { return ['transparent', rellenar(partes, e.valores, d)]; });
        }
    });
})();
