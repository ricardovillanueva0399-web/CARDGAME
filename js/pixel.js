/* Rejilla de pixel comun a toda la interfaz. Los dibujos, los marcos y las letras se miden en
   dos unidades que se calculan segun la pantalla y caen siempre en pixeles enteros del
   dispositivo, para que nada salga borroso ni con pixeles de tamanos distintos:
     --px  un pixel de los dibujos (figuras, cartas, cenefas)
     --tx  un pixel de la letra pequena
   Aqui estan tambien las piezas que comparten las pantallas: el reparto de figuras en el friso y
   las hojas (compendio y reglas) que se abren encima. Sin logica de juego. */
(function (global) {
  'use strict';

  var doc = global.document;
  var actual = { px: 0, tx: 0, apaisado: true, amplia: false, pequena: false };
  var oyentes = [];

  /* Muescas del telefono: el ancho util es el que queda entre ellas. */
  function margenesSeguros() {
    var sonda = doc.createElement('div');
    sonda.style.cssText = 'position:fixed;visibility:hidden;padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)';
    doc.body.appendChild(sonda);
    var cs = global.getComputedStyle(sonda);
    var total = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    sonda.parentNode.removeChild(sonda);
    return total;
  }

  /* La partida entera cabe en 350 x 195 pixeles de dibujo en horizontal y 190 x 330 en vertical.
     El ancho sale de clientWidth: en un telefono, si algo se sale de la pagina, el navegador la
     aleja e innerWidth e innerHeight crecen con ella. */
  function medir() {
    var dpr = global.devicePixelRatio || 1;
    var ancho = doc.documentElement.clientWidth || global.innerWidth;
    var w = Math.max(280, ancho - margenesSeguros());
    var h = global.innerHeight * Math.min(1, ancho / global.innerWidth);
    var apaisado = w > h;
    var u = apaisado ? Math.min(w / 350, h / 195) : Math.min(w / 190, h / 330);
    u = Math.max(1.5, Math.min(9, u));
    var px = Math.floor(u * dpr + 0.001) / dpr;
    var amplia = Math.min(w, h) >= 600;
    var base = amplia ? Math.max(2, Math.round(px / 2.4)) : (dpr >= 2.5 ? 4 / 3 : 1.5);
    var tx = amplia || dpr > 1 ? Math.round(base * dpr) / dpr : base;
    /* Telefono pequeno en horizontal: la letra ocupa tanto como el dibujo y hay que repartir mejor. */
    var justo = apaisado && !amplia && tx >= px * 0.85;
    var estrecho = justo && w / px < 400;

    actual = { px: px, tx: tx, apaisado: apaisado, amplia: amplia, pequena: estrecho || (!apaisado && w / tx < 230) };
    var st = doc.documentElement.style;
    st.setProperty('--px', px + 'px');
    st.setProperty('--tx', tx + 'px');
    doc.documentElement.classList.toggle('apaisado', apaisado);
    doc.documentElement.classList.toggle('vertical', !apaisado);
    doc.documentElement.classList.toggle('compacto', !amplia);
    doc.documentElement.classList.toggle('justo', justo);
    doc.documentElement.classList.toggle('estrecho', estrecho);
    oyentes.forEach(function (fn) { fn(actual); });
  }

  /* Rellena los huecos <span data-spr="nombre"> del HTML con su dibujo. */
  function rellenar(raiz) {
    Array.prototype.forEach.call(raiz.querySelectorAll('[data-spr]'), function (n) {
      if (!n.firstChild) n.innerHTML = global.VA_SPRITES.svg(n.getAttribute('data-spr'));
    });
  }

  /* Ancho real de lo que hay escrito en un nodo, con decimales (scrollWidth redondea). */
  function anchoTexto(n) {
    var r = doc.createRange();
    r.selectNodeContents(n);
    return r.getBoundingClientRect().width;
  }

  /* Como se reparten n luchadores en el friso: en vertical, 4 o mas van en dos filas. Dentro de
     cada fila, la mitad izquierda mira a la derecha y la derecha a la izquierda. */
  function reparto(n) {
    var filas = !actual.apaisado && n > 3 ? 2 : 1;
    var cols = Math.ceil(n / filas);
    return {
      filas: filas,
      cols: cols,
      fila: function (i) { return Math.floor(i / cols); },
      miraIzq: function (i) {
        var enFila = Math.min(cols, n - Math.floor(i / cols) * cols);
        return enFila > 1 && (i % cols) >= enFila / 2;
      }
    };
  }

  /*
   * Friso de una hoja: figuras u objetos de pie sobre la linea de suelo, con su placa debajo.
   * piezas: [{ dibujo: html, figura: se gira si queda a la derecha, nombre, sub, id }]
   * o.elegida: las piezas son botones y esta es la marcada.  o.cols: columnas (0, las que toquen).
   * o.alto: alto minimo de la zona de las figuras, en pixeles de dibujo.
   */
  function friso(piezas, o) {
    o = o || {};
    var cols = o.cols || reparto(piezas.length).cols;
    return '<div class="fila" style="--cols:' + cols + (o.alto ? ';--alto:' + o.alto : '') + '">' + piezas.map(function (z, i) {
      var toca = o.elegida !== undefined;
      var enFila = Math.min(cols, piezas.length - Math.floor(i / cols) * cols);
      var gira = z.figura && enFila > 1 && (i % cols) >= enFila / 2;
      return '<' + (toca ? 'button type="button" data-pieza="' + z.id + '" aria-pressed="' + (z.id === o.elegida) + '"' : 'div') +
        ' class="fig' + (gira ? ' mira-izq' : '') + '"><span class="pie">' + z.dibujo + '</span>' +
        '<span class="placa">' + (z.nombre ? '<b>' + z.nombre + '</b>' : '') + (z.sub ? '<span>' + z.sub + '</span>' : '') + '</span>' +
        '</' + (toca ? 'button' : 'div') + '>';
    }).join('') + '</div>';
  }

  /* '4p 4t' -> cartas de la mano, montadas una sobre otra.  cartitas: lo mismo, en miniatura. */
  var PALOS = { p: 'picas', t: 'treboles', c: 'corazones', d: 'diamantes' };
  function pintarCartas(txt, dibuja, clase) {
    return txt.split(' ').map(function (c) {
      var palo = PALOS[c.charAt(1)];
      return '<span class="' + clase + (palo === 'corazones' || palo === 'diamantes' ? ' red' : '') + '">' + dibuja(parseInt(c, 10), palo) + '</span>';
    }).join('');
  }
  function cartas(txt) { return '<span class="abanico">' + pintarCartas(txt, global.VA_SPRITES.carta, 'card') + '</span>'; }
  function cartitas(txt) { return '<span class="cartitas" aria-hidden="true">' + pintarCartas(txt, global.VA_SPRITES.cartita, 'cartita') + '</span>'; }

  /* Hojas a pantalla completa: lo de debajo queda quieto y fuera del alcance del teclado. */
  var focoAntes = null;
  function fondo(quieto) {
    doc.documentElement.classList.toggle('con-hoja', quieto);
    ['setup-screen', 'game-screen', 'rotate-hint'].forEach(function (id) { doc.getElementById(id).inert = quieto; });
  }
  function abrirHoja() {
    focoAntes = doc.activeElement;
    fondo(true);
  }
  function cerrarHoja() {
    fondo(false);
    /* La partida pudo redibujarse mientras tanto; los botones de ayuda no cambian nunca. */
    if (focoAntes && doc.contains(focoAntes)) focoAntes.focus({ preventScroll: true });
    focoAntes = null;
  }

  var espera = 0;
  global.addEventListener('resize', function () {
    global.clearTimeout(espera);
    espera = global.setTimeout(medir, 60);
  });

  /* El foco se marca solo a quien usa el teclado. No basta con :focus-visible: algunos navegadores
     lo dan tambien cuando es el codigo quien mueve el foco despues de un toque. */
  function conTeclado(si) { doc.documentElement.classList.toggle('teclado', si); }
  doc.addEventListener('keydown', function () { conTeclado(true); }, true);
  doc.addEventListener('pointerdown', function () { conTeclado(false); }, true);

  medir();
  rellenar(doc);
  /* Al llegar las letras, lo medido con la de reserva ya no vale. */
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { global.requestAnimationFrame(medir); });

  global.VA_PIXEL = {
    medir: medir,
    unidades: function () { return actual; },
    reparto: reparto,
    anchoTexto: anchoTexto,
    friso: friso,
    cartas: cartas,
    cartitas: cartitas,
    abrirHoja: abrirHoja,
    cerrarHoja: cerrarHoja,
    alCambiar: function (fn) { oyentes.push(fn); },
    rellenar: rellenar
  };
})(window);
