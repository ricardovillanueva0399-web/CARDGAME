/* Compendio: referencia completa (clases, monstruos, jugadas, sucesos, botin, artefactos y la
   partida). Los numeros salen de VA_DATA y se ajustan a la duracion elegida, asi que no puede
   quedar desactualizado respecto de las tablas. Los textos cuentan lo que hace esta version del
   juego (ver README), no solo el documento de diseno.

   Cada seccion se dibuja segun lo que contiene: clases y monstruos son un friso en el que se toca
   una figura, las jugadas se ensenan con cartas, y lo demas es una lista con su dibujo. */
(function (global) {
  'use strict';

  var D = global.VA_DATA;
  var SPR = global.VA_SPRITES;
  var PX = global.VA_PIXEL;

  var estado = { seccion: 'clases', duracion: D.DEFAULT_DURATION, clase: 'gladiador', monstruo: 'ladron' };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function p(texto, clase) { return texto ? '<p' + (clase ? ' class="' + clase + '"' : '') + '>' + esc(texto) + '</p>' : ''; }
  function lista(etiqueta, frases) {
    return '<' + etiqueta + '>' + frases.filter(Boolean).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</' + etiqueta + '>';
  }
  function minuscula(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

  /* ---------------- Clases ---------------- */

  var NOTA_CLASE = {
    gladiador: 'El +3 también cuenta contra los monstruos.',
    espejo: 'El escudo que no puede llevar es el Núcleo de Acero.',
    cleptomano: 'Una Mano Fría bloquea el robo.',
    taumaturgo: 'El −4 también cuenta contra los monstruos.',
    alquimista: 'Por ejemplo, un 5 rojo dentro de un ataque cuenta como 3: el 70%, redondeado hacia abajo.',
    sanguinario: 'Con el Anillo del Vampiro recupera 1 HP por cada 4 de daño.'
  };

  function clases() {
    var c = D.CLASSES[estado.clase];
    return PX.friso(Object.keys(D.CLASSES).map(function (id) {
      return { id: id, dibujo: SPR.svg(id), figura: true, nombre: D.CLASSES[id].name, sub: D.classMaxHp(id, estado.duracion) + ' HP' };
    }), { elegida: estado.clase }) +
      '<div class="cmp-detalle" aria-live="polite">' +
        '<h3>' + c.name + '</h3>' + p(c.summary) + p('En contra: ' + minuscula(c.drawback)) + p(NOTA_CLASE[c.id]) +
      '</div>' +
      p('La vida es la de una partida ' + D.durationOf(estado.duracion).name.toLowerCase() + '. La duración se elige en la preparación.', 'aparte');
  }

  /* ---------------- Monstruos ---------------- */

  var PREMIO = {
    loot2: '2 cartas de botín al azar (4 con el Cofre Mimético).',
    artifact: '1 artefacto al azar (2 con el Cofre Mimético). Si ya llevas 3, su precio en monedas.',
    maxhp: 'a elegir, +15 HP máximo para siempre o 3 cartas de botín y artefactos al azar. Con el Cofre Mimético, +30 o 6.'
  };

  function monstruos() {
    var piezas = Object.keys(D.MONSTERS).map(function (id) {
      return { id: id, dibujo: SPR.svg(id), figura: true, nombre: D.MONSTERS[id].name, sub: D.monsterHp(id, estado.duracion) + ' HP' };
    });
    piezas.push({ id: 'gusano', dibujo: SPR.svg('gusano_pide'), figura: true, nombre: D.WANDERERS.gusano.name, sub: 'No se combate' });
    return '<div class="de-monstruos">' + PX.friso(piezas, { elegida: estado.monstruo }) + '</div>' +
      (estado.monstruo === 'gusano' ? gusano() : monstruo(estado.monstruo));
  }

  function monstruo(id) {
    var m = D.MONSTERS[id];
    var d = D.durationOf(estado.duracion);
    var hp = D.monsterHp(id, estado.duracion);
    return '<div class="cmp-detalle" aria-live="polite">' +
        p('Si huyes o te quedas corto: −' + D.monsterPenalty(id, estado.duracion) + ' HP' + (m.fleeStealsCard ? ' y un rival te roba una carta' : '') + '.') +
        p('Si lo vences: ' + PREMIO[m.rewardType]) +
        /* La mano que recomienda el documento de diseno solo vale con la vida original. */
        (hp === m.hp ? p('Mano recomendada: ' + m.minLabel + '.') : '') +
      '</div>' +
      '<h3>Cómo se pelea</h3>' +
      lista('ul', [
        'Cada mazo lleva un monstruo de cada tipo.',
        d.monstersWait ? 'Si robas uno, espera a que termines de robar: lo enfrentas con la mano completa.' :
          'Si robas uno, dejas de robar y lo enfrentas con las cartas que tengas en ese momento.',
        'Para combatir formas un ataque con cartas negras (el Alquimista, también con rojas). Si el daño llega a su vida, cae.',
        'Si huyes o te quedas corto, te hiere y vuelve a tu mazo en un lugar al azar.',
        d.monsterWounds ? 'El daño se acumula: si sobrevive, la próxima vez sale con menos vida.' :
          'El daño no se acumula: cada vez sale con la vida completa.',
        'Vencer a cualquiera abre la Tienda para todos.',
        'Tienen +4 HP contra el Cleptómano y +5 HP con un Cofre Mimético activo.',
        'Sin cartas de ataque solo puedes huir. Si además es una Llamada de la Cacería, pierdes sin combatir.',
        'El Reloj de Arena puede evitar la herida, y la Daga de Sacrificio suma +15 al combate.'
      ]);
  }

  function gusano() {
    var w = global.VA_WANDERERS.stats(estado.duracion);
    return '<div class="cmp-detalle" aria-live="polite">' +
        p('Si le das cartas de tu mano que sumen ' + w.feedNeed + ' o más: +' + w.heal + ' HP. Lo que no te quepa se vuelve HP máximo para siempre, hasta +' + w.maxHpBonusCap + ' en toda la partida.') +
        p('Si te niegas o no puedes: se lleva el ' + Math.round(w.coinsTakenPct * 100) + '% de tus monedas, redondeado hacia arriba. Si no tienes ninguna te muerde, −' + w.bite + ' HP, sin dejarte nunca a 0.') +
      '</div>' +
      '<h3>Cuándo aparece</h3>' +
      p('No es una carta. Cada vez que terminas de robar hay un ' + Math.round(D.WANDERERS.gusano.chance * 100) +
        '% de probabilidad de que salga de la tierra, nunca en la primera vuelta de la mesa.');
  }

  /* ---------------- Jugadas ---------------- */

  /* Ejemplos en negro, que es como se ataca. */
  var MANOS = {
    carta_suelta: { que: 'su valor', min: 1, ejemplo: '4p' },
    duo: { que: '2 iguales: 5 + valor', min: 1, ejemplo: '3p 3t' },
    doble_duo: { que: '2 parejas: 10 + la más alta', min: 2, ejemplo: '2p 2t 5p 5t' },
    tercia: { que: '3 iguales: 15 + valor', min: 1, ejemplo: '4p 4t 4p' },
    escalera: { que: 'del 1 al 5: siempre 21', min: 0, ejemplo: '1p 2t 3p 4t 5p' },
    full_house: { que: 'tercia y pareja: 22 + la tercia', min: 1, ejemplo: '3p 3t 3p 1t 1p' },
    poker: { que: '4 iguales: 28 + valor', min: 1, ejemplo: '2p 2t 2p 2t' },
    quinta: { que: '5 iguales: 35 + valor', min: 1, ejemplo: '5p 5t 5p 5t 5p' }
  };
  var AL_CURAR = { escalera: 'Carta Suelta', poker: 'Tercia', quinta: 'Full House' };

  function jugadas() {
    return '<div class="cmp-manos">' + D.HAND_LEVELS.map(function (l) {
      var m = MANOS[l.id];
      var rango = l.fixed !== undefined ? String(l.fixed) : (l.floor + m.min) + '–' + (l.floor + 5);
      return '<article>' + PX.cartitas(m.ejemplo) + '<div><h3>' + esc(l.name) + '</h3>' + p(m.que) +
        '<p class="valores"><span>' + SPR.svg('picas', '', 'Daño') + rango + '</span>' +
        '<span class="rojo">' + SPR.svg('corazones', '', 'Curación') + (l.healable ? rango : 'como ' + AL_CURAR[l.id]) + '</span></p></div></article>';
    }).join('') + '</div>' +
      lista('ul', [
        'Son iguales las cartas del mismo valor y del mismo color; el palo da igual.',
        'Tú eliges las cartas y el juego forma la mejor jugada que haya en ellas.',
        'Se gastan todas las que elijas, aunque no entren en la jugada o sean del otro color.',
        'Una jugada mejor siempre gana a otra peor: una Tercia de unos hace más daño que un Doble Dúo de cincos.',
        'Al final del turno, una carta que no forma pareja con ninguna otra se puede vender por tantas monedas como su valor.'
      ]) +
      '<h3>En qué orden se calcula el daño</h3>' +
      lista('ol', [
        'Valor de la jugada.',
        'Clase: Gladiador +3, Taumaturgo −4 (al curar, una vez y media).',
        'Daga de Sacrificio: +15.',
        'Núcleo de Acero de quien recibe el golpe: −3, mínimo 1.',
        'Reflejo: el Espejo devuelve la cuarta parte (máximo 8) y un Espejo Roto, la mitad.',
        'El Sanguinario recupera vida.'
      ]);
  }

  /* ---------------- Sucesos, botin y artefactos ---------------- */

  function entradas(ids, tabla, notas) {
    return '<div class="cmp-lista">' + ids.map(function (id) {
      var e = tabla[id];
      return '<article>' + SPR.svg(id) + '<div><h3>' + esc(e.name) +
        (e.price ? ' <span class="coste">' + e.price + SPR.svg('moneda', '', 'monedas') + '</span>' : '') + '</h3>' +
        p(e.desc + (notas[id] ? ' ' + notas[id] : '')) + '</div></article>';
    }).join('') + '</div>';
  }

  function sucesos() {
    var espera = D.durationOf(estado.duracion).monstersWait;
    return p('Cada mazo lleva los seis. Se activan solos al robarlos y robas otra carta en su lugar.', 'entrada') +
      entradas(Object.keys(D.EVENTS), D.EVENTS, {
        caceria: (espera ? 'Llega al terminar de robar. ' : '') + 'Sin cartas de ataque, pierde sin combatir.',
        impuesto: 'La mitad se redondea hacia abajo.',
        cofre: 'Se cierra con el primero que caiga.'
      });
  }

  function botin() {
    return p('Cartas de un solo uso. Se compran en la Tienda o las dan los monstruos. Con Niebla de Guerra no se pueden usar, salvo la Bolsa de Oro.', 'entrada') +
      entradas(Object.keys(D.LOOT), D.LOOT, {
        yep: 'Cuando haya algo que cancelar, aparece un botón sobre tu luchador.',
        mano_fria: 'Se usa en tu turno.',
        transfusion: 'Se usa en tu turno.',
        daga: 'Se elige al atacar o al combatir.',
        espejo_roto: 'Se usa en tu turno.',
        bolsa_oro: 'No está en venta: la dan los monstruos.'
      });
  }

  function artefactos() {
    return p('Funcionan siempre, sin gastarse. Puedes llevar ' + D.MAX_ARTIFACTS + ' distintos. Se compran en la Tienda o los dan la Sombra del Vacío y AZAZEL.', 'entrada') +
      entradas(Object.keys(D.ARTIFACTS), D.ARTIFACTS, {
        reloj: 'El Ladrón de Sombras te quita la carta igualmente.',
        nucleo: 'No protege de los monstruos.',
        anillo: 'A las demás clases no les sirve.',
        capa: 'Después desaparece.'
      });
  }

  /* ---------------- La partida ---------------- */

  function partida() {
    var ids = Object.keys(D.DURATIONS);
    function fila(nombre, fn) {
      return '<tr><th scope="row">' + nombre + '</th>' + ids.map(function (id) { return '<td>' + fn(id, D.DURATIONS[id]) + '</td>'; }).join('') + '</tr>';
    }
    function siNo(v) { return v ? 'sí' : 'no'; }
    function vidaYHerida(m) { return function (id) { return D.monsterHp(m, id) + ' / ' + D.monsterPenalty(m, id); }; }
    return '<h3>Un turno</h3>' +
      lista('ol', [
        'Robas hasta tener ' + D.HAND_SIZE + ' cartas. Los sucesos se aplican solos y los monstruos se resuelven por el camino.',
        'Juegas una mano, como ataque contra un rival o para curarte, o pasas.',
        'Vendes las cartas sueltas que quieras.',
        'Le pasas el dispositivo al siguiente.'
      ]) +
      '<h3>Duración</h3>' +
      '<table><tr><td></td>' + ids.map(function (id) { return '<th scope="col">' + esc(D.DURATIONS[id].name) + '</th>'; }).join('') + '</tr>' +
        fila('Vida del Gladiador', function (id) { return D.classMaxHp('gladiador', id); }) +
        fila('Vida de las demás clases', function (id) { return D.classMaxHp('espejo', id); }) +
        fila('Ladrón de Sombras: vida / herida', vidaYHerida('ladron')) +
        fila('Sombra del Vacío: vida / herida', vidaYHerida('sombra')) +
        fila('AZAZEL: vida / herida', vidaYHerida('azazel')) +
        fila('Los monstruos esperan a que robes', function (id, d) { return siNo(d.monstersWait); }) +
        fila('Los monstruos conservan las heridas', function (id, d) { return siNo(d.monsterWounds); }) +
      '</table>' +
      '<h3>El mazo</h3>' +
      lista('ul', [
        'Cada jugador tiene el suyo: 25 cartas de ataque (negras, del 1 al 5), 25 de curación (rojas, del 1 al 5), 6 sucesos y 3 monstruos.',
        'Cuando se acaba, se baraja el descarte.',
        'Las cartas pueden cambiar de mazo por el Mercado Negro, el Ladrón de Sombras o el Cleptómano: las que recibes acaban en tu descarte.'
      ]) +
      '<h3>Las monedas</h3>' +
      p('Se consiguen vendiendo cartas sueltas al final del turno y solo sirven en la Tienda, que se abre para todos, por turnos, cada vez que alguien vence a un monstruo.');
  }

  var SECCIONES = [
    { id: 'clases', nombre: 'Clases', pinta: clases },
    { id: 'monstruos', nombre: 'Monstruos', pinta: monstruos },
    { id: 'jugadas', nombre: 'Jugadas', pinta: jugadas },
    { id: 'sucesos', nombre: 'Sucesos', pinta: sucesos },
    { id: 'botin', nombre: 'Botín', pinta: botin },
    { id: 'artefactos', nombre: 'Artefactos', pinta: artefactos },
    { id: 'partida', nombre: 'Partida', pinta: partida }
  ];

  /* ---------------- Ventana ---------------- */

  function raiz() { return document.getElementById('compendium-root'); }

  function montar() {
    raiz().innerHTML =
      '<div class="hoja compendio" role="dialog" aria-modal="true" aria-labelledby="cmp-titulo">' +
        '<div class="cmp-indice">' +
          '<h2 id="cmp-titulo">Compendio</h2>' +
          '<div class="cmp-tabs" role="tablist" aria-label="Secciones del compendio">' + SECCIONES.map(function (s) {
            return '<button type="button" class="cmp-tab" role="tab" id="cmp-tab-' + s.id + '" aria-controls="cmp-panel" data-tab="' + s.id + '">' + s.nombre + '</button>';
          }).join('') + '</div>' +
        '</div>' +
        '<div class="cmp-hoja"><div class="lenguas" aria-hidden="true"></div>' +
          '<div class="cmp-pagina" id="cmp-panel" role="tabpanel" tabindex="0"></div></div>' +
        '<div class="cmp-pie"><button type="button" class="btn btn-mudo cmp-cerrar">Cerrar</button></div>' +
      '</div>';
    var r = raiz();
    r.querySelector('.cmp-cerrar').addEventListener('click', close);
    r.querySelector('.cmp-tabs').addEventListener('click', function (ev) {
      var b = ev.target.closest('.cmp-tab');
      if (b) irA(b.getAttribute('data-tab'));
    });
    r.querySelector('.cmp-pagina').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-pieza]');
      if (!b) return;
      estado[estado.seccion === 'clases' ? 'clase' : 'monstruo'] = b.getAttribute('data-pieza');
      pintar();
      r.querySelector('[data-pieza="' + b.getAttribute('data-pieza') + '"]').focus({ preventScroll: true });
    });
  }

  function pintar() {
    var s = SECCIONES.filter(function (x) { return x.id === estado.seccion; })[0] || SECCIONES[0];
    Array.prototype.forEach.call(raiz().querySelectorAll('.cmp-tab'), function (b) {
      var on = b.getAttribute('data-tab') === s.id;
      b.setAttribute('aria-selected', on);
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    var panel = raiz().querySelector('.cmp-pagina');
    panel.setAttribute('aria-labelledby', 'cmp-tab-' + s.id);
    panel.innerHTML = s.pinta();
    var fila = panel.querySelector('.fila');
    if (fila && fila.parentNode === panel) {
      fila.classList.toggle('sin-nombres', Array.prototype.some.call(fila.querySelectorAll('.placa'), function (n) { return n.scrollWidth > n.clientWidth; }));
    }
  }

  function irA(id) {
    estado.seccion = id;
    pintar();
    raiz().querySelector('.cmp-pagina').scrollTop = 0;
    raiz().querySelector('#cmp-tab-' + id).focus({ preventScroll: true });
  }

  /* Teclado: Escape cierra; con el foco en el indice, las flechas cambian de seccion. */
  function onKey(ev) {
    if (ev.key === 'Escape') { close(); return; }
    if (!ev.target.classList || !ev.target.classList.contains('cmp-tab')) return;
    var paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!paso) return;
    ev.preventDefault();
    var i = SECCIONES.map(function (s) { return s.id; }).indexOf(estado.seccion);
    irA(SECCIONES[(i + paso + SECCIONES.length) % SECCIONES.length].id);
  }

  /* tabId: seccion ('gusano' abre la de monstruos con el gusano elegido). Sin ella, la ultima vista. */
  function open(durationId, tabId) {
    estado.duracion = D.durationOf(durationId).id;
    if (tabId === 'gusano') estado.monstruo = 'gusano';
    if (tabId) estado.seccion = tabId === 'gusano' ? 'monstruos' : tabId;
    PX.abrirHoja();
    montar();
    irA(estado.seccion);
    document.addEventListener('keydown', onKey);
  }

  function close() {
    raiz().innerHTML = '';
    document.removeEventListener('keydown', onKey);
    PX.cerrarHoja();
  }

  PX.alCambiar(function () { if (raiz() && raiz().firstChild) pintar(); });

  global.VA_COMPENDIUM = { open: open, close: close };
})(window);
