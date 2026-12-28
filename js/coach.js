/* Pistas del buho en la partida de practica. Funciones puras: reciben el estado real (mano, fase,
   seleccion actual) y devuelven que decirle al jugador ahora mismo. No siguen un guion fijo porque
   el mazo es aleatorio en cada partida. Cortas: en un telefono caben en una columna estrecha. */
(function (global) {
  'use strict';

  /* sel: { elegidas: n, ataque: bool, cura: bool } */
  function actionHint(hayCartas, sel) {
    if (!hayCartas) return 'No te quedan cartas. Toca «Pasar».';
    if (!sel.elegidas) return 'Toca una o más cartas. Varias iguales pegan mucho más que una.';
    if (sel.ataque && sel.cura) return 'Has mezclado colores. Solo cuenta uno: el otro se pierde.';
    if (sel.ataque) return 'El botón dice el daño exacto. Prueba a añadir cartas y verás cómo cambia.';
    if (sel.cura) return 'El botón dice cuánta vida recuperas. No puedes pasar de tu máximo.';
    return 'Esas cartas no sirven juntas.';
  }

  function endOfTurnHint(haySueltas) {
    return haySueltas
      ? 'Cada carta suelta que vendes da su número en monedas, para la Tienda.'
      : 'Las parejas no se venden. Guárdalas para el próximo turno.';
  }

  /* prevision: { damage, win } de las cartas elegidas, o null. */
  function monsterHint(pend, elegidas, puedeCombatir, quedaHerido, prevision) {
    if (!puedeCombatir) return 'Sin cartas negras no se puede combatir. Te toca huir.';
    if (prevision && prevision.win) return '¡Con eso cae! Ganas una recompensa y se abre la Tienda.';
    if (prevision) {
      return quedaHerido
        ? 'No cae, pero la herida se queda: la próxima vez tendrá menos vida.'
        : 'No llega. Perder cuesta lo mismo que huir, y además gastas las cartas.';
    }
    if (!pend.canFlee) return 'Esta vez no puedes huir. Elige tus mejores cartas negras.';
    return quedaHerido
      ? 'Huir y perder cuestan lo mismo, así que casi siempre conviene pegarle.'
      : 'Elige cartas negras para ver si te alcanza. Si no, huye.';
  }

  function shopHint() {
    return 'El botín se gasta al usarlo; los artefactos duran toda la partida, y solo caben tres.';
  }

  function mercadoHint() {
    return 'Pasa la que menos te sirva: mejor una suelta que romper una pareja.';
  }

  function azazelHint() {
    return 'La vida extra es segura. El botín, a suerte.';
  }

  function wandererHint(posible, total, necesita, monedas, mordida) {
    if (!posible) return monedas ? 'No te alcanza para darle de comer. Se llevará monedas.' : 'No te alcanza. Muerde, pero nunca mata.';
    if (!total) return 'Las cartas que le des no las podrás jugar este turno. Mejor las sueltas.';
    if (total < necesita) return 'Aún faltan ' + (necesita - total) + '.';
    return 'Ya alcanza.';
  }

  global.VA_COACH = {
    wandererHint: wandererHint,
    actionHint: actionHint,
    endOfTurnHint: endOfTurnHint,
    monsterHint: monsterHint,
    shopHint: shopHint,
    mercadoHint: mercadoHint,
    azazelHint: azazelHint
  };
})(window);
