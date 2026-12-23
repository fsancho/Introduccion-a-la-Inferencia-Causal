// =====================================================================
// iconos.js — los ICONOS DE LÍNEA de las herramientas del lector (la barra de arriba, las ventanas, los botones del
// código, las piezas, el mapa)
//
// Un solo juego, dibujado aquí: trazo fino, sin relleno y del color del texto que acompañan, para que no desentonen con
// el estilo sobrio de las páginas (los emojis traen sus colores, distintos en cada sistema). Nada de emojis en lo que
// el sistema pone en las páginas: si falta un icono, se añade a DIBUJOS (caja de 16 × 16).
//
//   libroIcono('cuaderno')                       → el <svg>, como texto HTML (con su hueco para el texto que sigue;
//                                                  libroIcono('cuaderno', true), si va solo)
//   libroIcono.poner(nodo, 'cuaderno', texto)    pone en el nodo el icono y su texto (sin texto, solo el icono)
//
// Los signos tipográficos (✓ ✗ → ← ↗ ▸) no son iconos: van en el texto. El tamaño y el grosor, en .ico (abajo).
// Lo carga md/tema.js, detrás de idioma.js, y también Mapa/index.html.
// =====================================================================
(function () {
    'use strict';

    var DIBUJOS = {
        // la barra del lector
        repaso:    '<path d="M13 6.2A5.3 5.3 0 1 0 13.3 9.4"/><path d="M13.3 3v3.4H9.9"/>',
        cuaderno:  '<path d="M4 2.2h8.6v11.6H4z"/><path d="M6.2 2.2v11.6M2.8 5h2M2.8 8h2M2.8 11h2"/>',
        notas:     '<path d="M3 13l.7-2.8 7.4-7.4 2.1 2.1-7.4 7.4z"/><path d="M9.6 4.3l2.1 2.1"/>',
        globo:     '<path d="M2.5 3h11v7.6H7.4L4.6 13v-2.4H2.5z"/>',
        subrayar:  '<path d="M2.5 13.8h11"/><path d="M5 10.8l5.6-7 2.2 1.8-5.6 7-2.6.5z"/>',
        // el asistente
        pregunta:  '<path d="M5.6 5.9a2.4 2.4 0 1 1 3.5 2.2c-.8.4-1.1.8-1.1 1.7"/><path d="M8 12.2v.1"/>',
        pluma:     '<path d="M2.6 13.4C5 8.300 8.400 4.200 13.400 2.600c-.6 4.600-3.400 7.600-8.200 8.200"/><path d="M8.600 7.400l-3.400 3.400"/>',
        candado:   '<path d="M3.600 7.200h8.800v6.200H3.600z"/><path d="M5.400 7.200V5a2.600 2.600 0 0 1 5.200 0v2.200"/>',
        copiar:    '<path d="M5.600 5.600h7.600v7.800H5.600z"/><path d="M10.400 5.600V2.600H2.800v7.800h2.800"/>',
        bajar:     '<path d="M8 2.400v7.800M4.800 7.200L8 10.400l3.200-3.200"/><path d="M2.800 13.400h10.400"/>',
        brujula:   '<circle cx="8" cy="8" r="5.700"/><path d="M10.400 5.600L9 9l-3.400 1.400L7 7z"/>',
        // el código
        ejecutar:  '<path d="M4.800 3l7.600 5-7.600 5z"/>',
        atras:     '<path d="M11.200 3L3.600 8l7.600 5z"/>',
        detener:   '<path d="M4 4h8v8H4z"/>',
        pausa:     '<path d="M5.400 3.200v9.600M10.600 3.200v9.600"/>',
        inicio:    '<path d="M12.400 3L5.800 8l6.600 5zM3.600 3v10"/>',
        deshacer:  '<path d="M6 3L3 6l3 3"/><path d="M3 6h6.400a3.500 3.500 0 0 1 0 7H6"/>',
        reiniciar: '<path d="M3 6.200A5.300 5.300 0 1 1 2.700 9.400"/><path d="M2.700 3v3.400h3.400"/>',
        aviso:     '<path d="M8 2.600l6 10.800H2z"/><path d="M8 6.600v3.200M8 11.600v.1"/>',
        ayuda:     '<circle cx="8" cy="8" r="5.700"/><circle cx="8" cy="8" r="2.300"/><path d="M4 4l2.400 2.400M9.600 9.600L12 12M12 4L9.600 6.400M6.400 9.600L4 12"/>',
        bombilla:  '<path d="M6 10.800C6 9.400 4 8.600 4 6.300a4 4 0 0 1 8 0c0 2.300-2 3.100-2 4.500z"/><path d="M6.200 12.600h3.600M7 14.200h2"/>',
        mezclar:   '<path d="M2.400 4.600h2.400l5.400 6.800h3.200M2.400 11.400h2.400l1.500-1.900M8.600 6.500l1.600-1.900h3.200"/><path d="M11.800 2.800l1.800 1.800-1.800 1.800M11.800 9.600l1.800 1.800-1.800 1.800"/>',
        // la página y la portada
        indice:    '<path d="M2.800 4.400h10.400M2.800 8h10.400M2.800 11.600h10.400"/>',
        imprimir:  '<path d="M4.600 6V2.600h6.800V6M4.600 11.400H2.600V6h10.800v5.400h-2"/><path d="M4.600 9.400h6.800v4H4.600z"/>',
        citar:     '<path d="M6.600 4.200C4.600 4.800 3.400 6.400 3.400 8.800v2.800h3.200V8.400H3.600M12.600 4.200c-2 .6-3.200 2.200-3.200 4.600v2.800h3.200V8.400H9.600"/>',
        curso:     '<path d="M8 3.200l6.400 2.900L8 9 1.600 6.100z"/><path d="M4.200 7.400v3.500c2.200 1.700 5.400 1.700 7.600 0V7.400M14.400 6.100v4"/>',
        proyecto:  '<path d="M2.400 13.600h11.200L2.400 2.400z"/><path d="M5.200 10.800h2.400L5.200 8.400z"/>',
        ejercicio: '<path d="M3.600 2.400h8.800v11.200H3.600z"/><path d="M5.800 5.400h4.400M5.800 8h4.400M5.800 10.600h2.600"/>',
        // el mapa
        libro:     '<path d="M8 4.200C6.400 3 4.400 2.800 2.200 3v9.200c2.200-.2 4.200 0 5.800 1.200 1.600-1.200 3.600-1.400 5.800-1.200V3C11.600 2.800 9.600 3 8 4.200z"/><path d="M8 4.200v9.200"/>',
        grafo:     '<circle cx="8" cy="3.600" r="1.600"/><circle cx="3.600" cy="12" r="1.600"/><circle cx="12.400" cy="12" r="1.600"/><path d="M7.300 5.100l-3 5.500M8.700 5.100l3 5.500M5.200 12h5.600"/>',
        enlace:    '<path d="M6.800 9.200a2.500 2.500 0 0 0 3.600 0l2.200-2.200a2.550 2.550 0 0 0-3.600-3.600L8 4.400"/><path d="M9.200 6.800a2.500 2.500 0 0 0-3.600 0L3.400 9a2.550 2.550 0 0 0 3.600 3.600l1-1"/>',
        guardar:   '<path d="M4 2.400h8v11.200l-4-3-4 3z"/>',
        // la presentación
        cuadricula:'<path d="M2.600 3h4.600v4H2.600zM8.800 3h4.600v4H8.800zM2.600 9h4.600v4H2.600zM8.800 9h4.600v4H8.800z"/>',
        pantalla:  '<path d="M2.600 6V2.600H6M10 2.600h3.400V6M13.400 10v3.400H10M6 13.400H2.600V10"/>'
    };

    function icono(nombre, solo) {
        var d = DIBUJOS[nombre];
        if (!d) { console.error('md/iconos.js: no hay un icono «' + nombre + '»'); return ''; }
        return '<svg class="ico ico-' + nombre + (solo ? ' solo' : '') + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + d + '</svg>';
    }
    icono.poner = function (nodo, nombre, texto) {
        nodo.textContent = texto || '';
        nodo.insertAdjacentHTML('afterbegin', icono(nombre, !texto));
        return nodo;
    };
    window.libroIcono = icono;

    // (el estilo va aquí, y al principio de <head>, para que lo tengan todas las páginas y cualquier hoja lo pueda cambiar)
    var estilo = document.createElement('style');
    estilo.textContent = 'svg.ico { display: inline-block; flex: none; width: 1.05em; height: 1.05em; vertical-align: -.16em; margin: 0 .35em 0 0; ' +
        'fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }' +
        ' svg.ico.solo { margin-right: 0; }';
    document.head.insertBefore(estilo, document.head.firstChild);
})();
