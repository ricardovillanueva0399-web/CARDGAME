/* Reglas paso a paso. No depende del estado de la partida: se puede abrir en la preparacion o a
   mitad de una partida sin tocar nada. Se ve igual que el juego: lo que se explica ocurre en el
   friso y el texto va en el barniz negro.

   Los numeros salen de VA_DATA segun la duracion de la partida. */
(function (global) {
  'use strict';

  var D = global.VA_DATA;
  var SPR = global.VA_SPRITES;
  var PX = global.VA_PIXEL;

  function figura(id, nombre, sub) { return { dibujo: SPR.svg(id), figura: true, nombre: nombre, sub: sub }; }
  function signo(id, nombre, sub) { return { dibujo: SPR.svg(id), nombre: nombre, sub: sub }; }
  function cartas(txt, nombre, sub) { return { dibujo: PX.cartas(txt), nombre: nombre, sub: sub }; }

  function p(html) { return '<p>' + html + '</p>'; }
  function ul(frases) { return '<ul><li>' + frases.join('</li><li>') + '</li></ul>'; }

  var SUCESOS = [
    ['vortice', 'Vórtice Temporal', 'Se invierte el orden de los turnos.'],
    ['caceria', 'Llamada de la Cacería', 'Te toca combatir y no puedes huir.'],
    ['impuesto', 'Impuesto Revolucio&shy;nario', 'Das la mitad de tus monedas al siguiente.'],
    ['cofre', 'Cofre Mimético', 'El próximo monstruo: +5 HP y doble premio.'],
    ['mercado', 'Mercado Negro', 'Todos pasan una carta a su izquierda.'],
    ['niebla', 'Niebla de Guerra', 'Una ronda entera sin usar botín.']
  ];

  /* ver: momentos de la partida (data-vista de #board) desde los que se abre esta leccion.
     alto: el del friso, si no lleva figuras.  cols: columnas del friso en vertical.
     escalona: nombres largos, que en un telefono pequeno se alternan en dos renglones. */
  var LECCIONES = [
    {
      titulo: 'El último en pie',
      piezas: function (dur) {
        return [figura('gladiador', 'Gladiador', D.classMaxHp('gladiador', dur) + ' HP'), signo('tablero'), figura('espejo', 'Espejo', D.classMaxHp('espejo', dur) + ' HP')];
      },
      texto: function () {
        return p('De 2 a 6 jugadores, por turnos, con un solo dispositivo que pasa de mano en mano.') +
          p('Cada uno elige una clase y juega con su propio mazo. <strong>Gana quien siga en pie</strong> cuando los demás lleguen a 0 HP.');
      }
    },
    {
      titulo: 'Tu mazo y tu mano',
      piezas: function () {
        return [cartas('5p', '25 cartas', 'de ataque'), cartas('4c', '25 cartas', 'de curación'), signo('vortice', '6 sucesos'), signo('ladron', '3 monstruos')];
      },
      texto: function (dur) {
        return p('Al empezar tu turno robas hasta tener <strong>5 cartas</strong>.') +
          p('Un suceso se activa solo y robas otra carta en su lugar.') +
          p(D.durationOf(dur).monstersWait ? 'Un monstruo espera a que termines de robar, para que lo enfrentes con la mano completa.' :
            'Un monstruo detiene el robo: decides qué hacer con las cartas que tengas en ese momento.');
      }
    },
    {
      titulo: 'Atacar y curarte',
      ver: ['action', 'pasar', 'espera'],
      piezas: function () {
        return [cartas('4p 4t', 'Dúo negro', '9 de daño'), cartas('4c 4d', 'Dúo rojo', '+9 HP para ti')];
      },
      texto: function () {
        return p('<strong>Cartas negras para atacar, rojas para curarte.</strong> Toca las que quieras jugar: el juego forma la mejor jugada y el botón te dice el resultado exacto antes de pulsarlo.') +
          p('Juega un solo color cada vez. Las cartas del otro color se gastan sin servir de nada; solo el Alquimista las aprovecha, al 70%.');
      }
    },
    {
      titulo: 'Jugadas',
      piezas: function () {
        var ejemplos = [cartas('3p 3t', 'Dúo', '8'), cartas('3p 3t 3p', 'Tercia', '18'), cartas('3p 3t 3p 1t 1p', 'Full House', '25')];
        return PX.unidades().apaisado ? ejemplos : [ejemplos[0], ejemplos[2]];
      },
      texto: function () {
        function fila(nombre, que, vale) { return '<div><strong>' + nombre + '</strong> <span>' + que + '</span> <span>' + vale + '</span></div>'; }
        return p('Iguales: del mismo valor y color. *&nbsp;Solo para atacar.') +
          '<div class="lec-manos">' +
            fila('Carta Suelta', 'una', '1–5') + fila('Dúo', '2 iguales', '6–10') + fila('Doble Dúo', '2 parejas', '12–15') + fila('Tercia', '3 iguales', '16–20') +
            fila('Escalera*', 'del 1 al 5', '21') + fila('Full House', '3 y 2', '23–27') + fila('Póker*', '4 iguales', '29–33') + fila('Quinta*', '5 iguales', '36–40') +
          '</div>' +
          p('Una jugada mejor siempre gana a otra peor. Las que solo atacan cuentan como una menor al curarte.');
      }
    },
    {
      titulo: 'Vender cartas',
      ver: ['end_of_turn'],
      piezas: function () {
        return [cartas('3d', 'Carta suelta', '+3 monedas'), signo('bolsa_oro', 'Tus monedas')];
      },
      texto: function () {
        return p('Al final de tu turno puedes vender las cartas que <strong>no formen pareja</strong> con ninguna otra de tu mano. Cada una vale tantas monedas como su número.') +
          p('Las monedas solo sirven en la Tienda, y vender es la única forma segura de conseguirlas.');
      }
    },
    {
      titulo: 'Monstruos',
      ver: ['monster', 'azazel_choice'],
      cols: 2,
      piezas: function (dur) {
        return ['ladron', 'sombra', 'azazel'].map(function (id) {
          return figura(id, D.MONSTERS[id].name, D.monsterHp(id, dur) + ' HP, hiere ' + D.monsterPenalty(id, dur));
        });
      },
      texto: function (dur) {
        return p('Están en tu propio mazo. Si tu ataque llega a su vida, <strong>cae y te da una recompensa</strong>. Si te quedas corto o huyes, te hiere; el Ladrón, además, le da una de tus cartas a un rival.') +
          (D.durationOf(dur).monsterWounds ? p('El daño que le hagas se queda: vuelve a tu mazo herido. A los grandes se les vence en varios combates.') : '') +
          p('Vencer a cualquiera <strong>abre la Tienda para todos</strong>.');
      }
    },
    {
      titulo: 'Sucesos',
      ver: ['mercado_negro'],
      alto: 28,
      piezas: function () {
        return SUCESOS.map(function (s) { return signo(s[0], s[1], PX.unidades().pequena ? '' : s[2]); });
      },
      texto: function () {
        return p('Se activan solos al robarlos y afectan a quien los roba o a toda la mesa.') +
          p('No ocupan sitio en tu mano: robas otra carta en su lugar.') +
          (PX.unidades().pequena ? ul(SUCESOS.map(function (s) { return '<strong>' + s[1] + ':</strong> ' + s[2]; })) : '');
      }
    },
    {
      titulo: 'El Gusano Suplicante',
      ver: ['wanderer'],
      piezas: function (dur) {
        return [figura('gladiador', 'Gladiador', D.classMaxHp('gladiador', dur) + ' HP'), figura('gusano_pide', 'Gusano', '¡Tengo hambre!')];
      },
      texto: function (dur) {
        var w = global.VA_WANDERERS.stats(dur);
        return p('No es una carta: a veces sale de la tierra cuando terminas de robar y te pide comida.') +
          p('<strong>Si le das</strong> cartas que sumen ' + w.feedNeed + ' o más, te cura ' + w.heal + ' HP; lo que te sobre se vuelve HP máximo para siempre, hasta +' + w.maxHpBonusCap + '. Esas cartas ya no las juegas este turno.') +
          p('<strong>Si te niegas</strong>, se lleva el ' + Math.round(w.coinsTakenPct * 100) + '% de tus monedas. Si no tienes, te muerde: −' + w.bite + ' HP, sin dejarte nunca a 0.');
      }
    },
    {
      titulo: 'La Tienda',
      ver: ['shop'],
      piezas: function () {
        function juntos(ids) { return '<span class="juntos">' + ids.map(function (id) { return SPR.svg(id); }).join('') + '</span>'; }
        return [
          { dibujo: juntos(['yep', 'mano_fria', 'transfusion', 'daga', 'espejo_roto']), nombre: 'Botín', sub: 'se gasta al usarlo' },
          { dibujo: juntos(['calculadora', 'reloj', 'nucleo', 'anillo', 'capa']), nombre: 'Artefactos', sub: 'funcionan siempre' }
        ];
      },
      alto: 34,
      cols: 1,
      texto: function () {
        return p('Se abre para todos cada vez que alguien vence a un monstruo. Cada uno compra con sus propias monedas.') +
          p('Toca un objeto para ver qué hace y cuánto cuesta. Puedes llevar <strong>' + D.MAX_ARTIFACTS + ' artefactos</strong> como mucho; de botín, todo el que quieras.') +
          p('La Bolsa de Oro no se vende: la dan los monstruos y se cambia aquí por 20 monedas.');
      }
    },
    {
      titulo: 'Las seis clases',
      escalona: true,
      piezas: function (dur) {
        return Object.keys(D.CLASSES).map(function (id) { return figura(id, D.CLASSES[id].name, D.classMaxHp(id, dur) + ' HP'); });
      },
      texto: function () {
        return ul([
          '<strong>Gladiador:</strong> +3 de daño, pero menos vida.',
          '<strong>Espejo:</strong> devuelve la cuarta parte del daño; no lleva escudos.',
          '<strong>Cleptómano:</strong> roba una carta a un rival cada turno; los monstruos se le resisten más.',
          '<strong>Taumaturgo:</strong> cura una vez y media; ataca con 4 menos.',
          '<strong>Alquimista:</strong> usa los dos colores, el contrario al 70%.',
          '<strong>Sanguinario:</strong> recupera vida al atacar; pierde 1 HP cada turno.'
        ]);
      }
    },
    {
      titulo: 'Un turno entero',
      piezas: function () {
        return [
          { dibujo: '<span class="card tapada">' + SPR.dorso() + '</span>', nombre: '1. Robas', sub: 'hasta 5 cartas' },
          cartas('5p 5t', '2. Juegas', 'una mano, o pasas'),
          signo('bolsa_oro', '3. Vendes', 'cartas sueltas'),
          signo('movil', '4. Pasas', 'el dispositivo')
        ];
      },
      texto: function () {
        return p('Por el camino pueden salir sucesos, monstruos o el gusano.') +
          p('Esta guía está siempre en el botón <strong>Reglas</strong>, y durante la partida se abre por lo que estés haciendo. El <strong>Compendio</strong> guarda todos los detalles.');
      }
    }
  ];

  var paso = 0;
  var enIndice = false;
  var duracion = D.DEFAULT_DURATION;

  function raiz() { return document.getElementById('tutorial-root'); }

  function montar() {
    raiz().innerHTML =
      '<div class="hoja leccion" role="dialog" aria-modal="true" aria-labelledby="lec-titulo">' +
        '<div class="friso"><div class="lenguas" aria-hidden="true"></div><div class="lec-friso"></div></div>' +
        '<div class="rayos" aria-hidden="true"></div>' +
        '<div class="mesa">' +
          '<div class="lec-cabeza"><p class="nota"></p><h2 id="lec-titulo" aria-live="polite"></h2></div>' +
          '<div class="lec-texto" tabindex="0"></div>' +
          '<div class="lec-pasos">' +
            '<button type="button" class="btn btn-lleno lec-sigue"></button>' +
            '<button type="button" class="btn lec-antes">Anterior</button>' +
          '</div>' +
          '<div class="par lec-ayudas">' +
            '<button type="button" class="btn btn-mudo lec-indice">Índice</button>' +
            '<button type="button" class="btn btn-mudo lec-cerrar">Cerrar</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    var r = raiz();
    r.querySelector('.lec-sigue').addEventListener('click', function () {
      if (enIndice) ir(paso);
      else if (paso === LECCIONES.length - 1) close();
      else ir(paso + 1);
    });
    r.querySelector('.lec-antes').addEventListener('click', function () { ir(paso - 1); });
    r.querySelector('.lec-indice').addEventListener('click', function () { enIndice = !enIndice; pintar(); });
    r.querySelector('.lec-cerrar').addEventListener('click', close);
    r.querySelector('.lec-texto').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-paso]');
      if (b) ir(parseInt(b.getAttribute('data-paso'), 10));
    });
  }

  function pintar() {
    var r = raiz();
    var l = LECCIONES[paso];
    var ultima = paso === LECCIONES.length - 1;
    r.querySelector('.leccion').classList.toggle('en-indice', enIndice);
    r.querySelector('.lec-friso').classList.toggle('escalona', !enIndice && !!l.escalona && PX.unidades().pequena);
    r.querySelector('.lec-friso').innerHTML = enIndice ? PX.friso([{ dibujo: SPR.svg('buho') }]) :
      PX.friso(l.piezas(duracion), { alto: l.alto, cols: PX.unidades().apaisado ? 0 : l.cols });
    r.querySelector('.lec-cabeza .nota').textContent = enIndice ? 'Reglas' : (paso + 1) + ' de ' + LECCIONES.length;
    r.querySelector('#lec-titulo').textContent = enIndice ? 'Índice' : l.titulo;
    var texto = r.querySelector('.lec-texto');
    texto.innerHTML = enIndice ? '<ol class="lec-lista">' + LECCIONES.map(function (x, i) {
      return '<li><button type="button" data-paso="' + i + '"' + (i === paso ? ' aria-current="step"' : '') + '>' + (i + 1) + '. ' + x.titulo + '</button></li>';
    }).join('') + '</ol>' : l.texto(duracion);
    texto.scrollTop = 0;
    r.querySelector('.lec-sigue').textContent = enIndice ? 'Volver' : (ultima ? 'Entendido' : 'Siguiente');
    r.querySelector('.lec-antes').disabled = enIndice || paso === 0;
    r.querySelector('.lec-indice').setAttribute('aria-pressed', enIndice);
  }

  function ir(n) {
    enIndice = false;
    paso = Math.max(0, Math.min(LECCIONES.length - 1, n));
    pintar();
    raiz().querySelector('.lec-sigue').focus({ preventScroll: true });
  }

  /* Teclado: Escape cierra y las flechas pasan de leccion. */
  function onKey(ev) {
    if (ev.key === 'Escape') { close(); return; }
    if (enIndice) return;
    if (ev.key === 'ArrowRight') ir(paso + 1);
    else if (ev.key === 'ArrowLeft') ir(paso - 1);
  }

  /* vista: momento de la partida desde el que se abre, para empezar por la leccion que toca. */
  function open(durationId, vista) {
    duracion = D.durationOf(durationId).id;
    var n = 0;
    LECCIONES.forEach(function (l, i) { if (vista && l.ver && l.ver.indexOf(vista) !== -1) n = i; });
    PX.abrirHoja();
    montar();
    ir(n);
    document.addEventListener('keydown', onKey);
  }

  function close() {
    raiz().innerHTML = '';
    document.removeEventListener('keydown', onKey);
    PX.cerrarHoja();
  }

  PX.alCambiar(function () { if (raiz() && raiz().firstChild) pintar(); });

  global.VA_TUTORIAL = { open: open, close: close };
})(window);
