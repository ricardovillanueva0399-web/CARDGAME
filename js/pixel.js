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

  /* Muescas y raya de inicio del telefono: lo util es lo que queda entre ellas. */
  function margenesSeguros() {
    var sonda = doc.createElement('div');
    sonda.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    doc.body.appendChild(sonda);
    var cs = global.getComputedStyle(sonda);
    var m = {
      lados: (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0),
      arriba: parseFloat(cs.paddingTop) || 0,
      abajo: parseFloat(cs.paddingBottom) || 0
    };
    sonda.parentNode.removeChild(sonda);
    return m;
  }

  /* Ancho minimo de las tres columnas de la mesa, con sus margenes (#board en la hoja de estilos). */
  function anchoMesa(px, tx) { return 225 * px + 98 * tx + Math.max(76 * px, 101 * tx); }
  /* Telefono pequeno: la letra ocupa tanto como el dibujo, y las columnas se miden en letras. */
  function esJusto(px, tx) { return tx >= px * 0.85; }

  /* En horizontal hay dos repartos: el amplio, con la cronica y el botin siempre a la vista, y el
     compacto, el del telefono. Cuando cabe cada uno depende del pixel del dibujo, del de la letra y del
     ancho (con menos ancho, las columnas parten mas renglones). Las cuentas salen de medir todas las
     escenas de la partida: si se cambia el reparto de la mesa hay que volver a medir. */
  function cabeAmplio(px, tx, w, h) {
    /* La Tienda pone el nombre de cada balda junto a sus cinco objetos: con letra gruesa pide mas ancho. */
    return w >= Math.max(350 * px, anchoMesa(px, tx) + Math.max(0, 87 * tx - 61 * px)) &&
      h >= Math.max(179 * px + 57 * tx, 108 * px + 158 * tx) + 0.36 * Math.max(0, 600 * tx - w);
  }
  function cabeCompacto(px, tx, w, h) {
    return w >= (esJusto(px, tx) ? 300 * px + 75 * tx : anchoMesa(px, tx)) &&
      h >= Math.max(148 * px + 61 * tx, 177 * px + 12 * tx);
  }

  /* Dibujos y letras crecen a saltos de un pixel del dispositivo.
     abajo: margen seguro inferior; la hoja de estilos ya deja 4 pixeles de dibujo (--margen-aba). */
  function escala(w, h, dpr, abajo) {
    var chica = dpr < 1.2 ? 2 : Math.round((dpr >= 2.5 ? 4 / 3 : 1.5) * dpr);
    /* La letra que acompana a un dibujo: legible, y nunca mas gorda que el. */
    function letra(n) {
      var t = Math.min(Math.round(Math.max(2, n / dpr / 2.4) * dpr), Math.floor(n * 0.8 + 0.001));
      return Math.min(n, Math.max(chica, t));
    }
    function mayor(cabe) {
      for (var n = Math.floor(9 * dpr); n >= minimo; n -= 1) {
        if (cabe(n / dpr, letra(n) / dpr, w, h - Math.max(0, abajo - 4 - 4 * n / dpr))) return { px: n / dpr, tx: letra(n) / dpr };
      }
      return null;
    }

    var minimo = Math.ceil(1.3 * dpr);
    var amplio = mayor(cabeAmplio);
    if (w <= h || (h >= 560 && w < 750) || (h >= 660 && !amplio)) {
      /* De pie (o en una ventana de escritorio casi cuadrada) la pagina se puede desplazar: aqui
         cuenta que quepan la mano y los botones, 190 x 330 pixeles de dibujo. */
      var m = Math.max(minimo, Math.floor(Math.min(9, w / 190, h / 330) * dpr + 0.001));
      return { px: m / dpr, tx: letra(m) / dpr, amplia: Math.min(w, h) >= 600 };
    }
    var compacto = mayor(cabeCompacto) ||
      (dpr < 1.2 ? { px: 1.5, tx: 1.5 } : { px: minimo / dpr, tx: letra(minimo) / dpr });
    /* El amplio encoge el dibujo para caber: solo compensa si aun asi queda grande. */
    var elegido = amplio && (amplio.px >= compacto.px || amplio.px >= 3) ? amplio : compacto;
    elegido.apaisado = true;
    elegido.amplia = elegido === amplio;
    return elegido;
  }

  /* El ancho sale de clientWidth: en un telefono, si algo se sale de la pagina, el navegador la
     aleja e innerWidth e innerHeight crecen con ella. */
  function medir() {
    var ancho = doc.documentElement.clientWidth || global.innerWidth;
    var m = margenesSeguros();
    var w = Math.max(280, ancho - m.lados);
    var h = global.innerHeight * Math.min(1, ancho / global.innerWidth) - m.arriba;
    var e = escala(w, h, global.devicePixelRatio || 1, m.abajo);
    var px = e.px, tx = e.tx, apaisado = !!e.apaisado, amplia = e.amplia;
    var justo = apaisado && !amplia && esJusto(px, tx);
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
