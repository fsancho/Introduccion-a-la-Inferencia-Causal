/* =====================================================================
   PLANTILLA de una pieza propia de un códice (md/piezas/GUIA.md, §5). Se copia a md/libro/piezas/<nombre>.js, se
   cambia lo marcado con ✎ y se añade "md/libro/piezas/<nombre>.js" a [web] scripts de libro.toml. Después, en un
   capítulo:

       :::pieza trapecios f="sin(x)" a=0 b=pi n=1..30@4 x=-0.5..3.6

   Esta de ejemplo cuenta la REGLA DEL TRAPECIO: el área bajo f entre a y b, aproximada con n trapecios, frente a la
   integral (calculada con muchos trapecios). Los textos, en el idioma del códice.
   ===================================================================== */
libroPiezas.crear('trapecios', {                 // ✎ el nombre de la pieza: minúsculas, sin espacios ni tildes

    // ✎ Los parámetros POR OMISIÓN, con la misma sintaxis que la línea :::pieza (lo que escriba el autor en la línea,
    // manda): una fórmula entre comillas; un rango mín..máx@inicio es un deslizador (n, k, m, i, j, de uno en uno);
    // un número, una constante. x=mín..máx es la parte de la gráfica que se ve en horizontal (y=mín..máx, la vertical;
    // si no se da, la que ocupan las fórmulas de x).
    parametros: 'f="x^2" a=0 b=2 n=1..20@3 x=-0.5..2.5',

    // ✎ Cada fórmula y SUS variables (las demás letras que use son los deslizadores y las constantes). Se llama con
    // d.f.f(x); con dos variables, formulas: {g: ['x', 'y']} y d.f.g(x, y).
    formulas: {f: ['x']},

    // ✎ El dibujo. d.v tiene los valores de ahora (d.v.a, d.v.n…); los lápices dibujan en coordenadas de la gráfica.
    // Los colores: un número (0 el del códice, 1 rojo, 2 verde, 3 morado, 4 naranja) o uno de CSS ('#999').
    dibujar: function (d) {
        var a = d.v.a, b = d.v.b, n = d.v.n, h = (b - a) / n;
        for (var i = 0; i < n; i++) {
            var x0 = a + i * h, x1 = x0 + h;
            d.poligono([[x0, 0], [x0, d.f.f(x0)], [x1, d.f.f(x1)], [x1, 0]], 1, 1);      // (relleno y borde, rojos)
        }
        d.curva(d.f.f, d.xmin, d.xmax, 0);                                               // (la función, encima)
        d.punto(a, 0, '#555');
        d.punto(b, 0, '#555');
    },

    // ✎ La leyenda (opcional): [color, texto en HTML] por línea; se rehace al mover un deslizador.
    leyenda: function (d) {
        var a = d.v.a, b = d.v.b;
        var trapecios = function (n) {
            var h = (b - a) / n, s = (d.f.f(a) + d.f.f(b)) / 2;
            for (var i = 1; i < n; i++) { s += d.f.f(a + i * h); }
            return s * h;
        };
        var aprox = trapecios(d.v.n), integral = trapecios(2000);
        return [
            [0, '<i>f</i>(<i>x</i>) = ' + d.bonita(d.formula.f)],
            [1, d.v.n + ' trapecios: ' + d.formato(aprox)],
            ['#999', 'integral ≈ ' + d.formato(integral) + '; error: ' + d.formato(Math.abs(aprox - integral))]
        ];
    }
});
