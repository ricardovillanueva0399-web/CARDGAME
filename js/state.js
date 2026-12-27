/* Estado de partida y motor de turnos. */
(function (global) {
  'use strict';

  var D = global.VA_DATA;
  var DECK = global.VA_DECK;
  var HANDS = global.VA_HANDS;
  var COMBAT = global.VA_COMBAT;

  function makePlayer(id, name, classId, isAI, durationId) {
    var maxHp = D.classMaxHp(classId, durationId);
    return {
      id: id,
      name: name,
      classId: classId,
      isAI: !!isAI,
      maxHp: maxHp,
      hp: maxHp,
      coins: 0,
      artifacts: [],
      lootBag: [],
      hand: [],
      deck: DECK.buildPlayerDeck(),
      alive: true,
      vampHealedThisTurn: 0,
      espejoRotoActive: false,
      manoFriaActive: false,
      phoenixUsed: false,
      turnsTaken: 0,
      relojUsedTurn: null
    };
  }

  /* opts.duration: id de D.DURATIONS (por defecto D.DEFAULT_DURATION). */
  function createGame(playerDefs, opts) {
    var duration = D.durationOf(opts && opts.duration);
    var game = {
      durationId: duration.id,
      players: playerDefs.map(function (def, idx) {
        return makePlayer('p' + idx, def.name, def.classId, def.isAI, duration.id);
      }),
      order: playerDefs.map(function (def, idx) { return 'p' + idx; }),
      turnIndex: 0,
      direction: 1,
      round: 1,
      log: [],
      phase: 'setup',
      pending: null,
      drawContext: null,
      flags: { cofreMimetico: false, nieblaTurnsLeft: 0 },
      gameOver: false,
      winnerId: null,
      isTutorial: false,
      fxQueue: []
    };
    logMsg(game, 'Partida ' + duration.name.toLowerCase() + '. ' + duration.desc);
    return game;
  }

  function logMsg(game, msg) {
    game.log.push(msg);
    if (game.log.length > 300) game.log.shift();
  }

  /* Eventos puramente visuales para la interfaz (animaciones). No afectan a las reglas. */
  function pushFx(game, evt) {
    if (game.fxQueue) game.fxQueue.push(evt);
  }

  function byId(game, id) {
    var i;
    for (i = 0; i < game.players.length; i += 1) {
      if (game.players[i].id === id) return game.players[i];
    }
    return null;
  }

  function alivePlayers(game) {
    return game.players.filter(function (p) { return p.alive; });
  }

  function otherAlivePlayers(game, playerId) {
    return alivePlayers(game).filter(function (p) { return p.id !== playerId; });
  }

  function currentPlayer(game) {
    return byId(game, game.order[game.turnIndex]);
  }

  function nextTurnIndex(game) {
    var n = game.order.length;
    var idx = game.turnIndex;
    var steps = 0;
    do {
      idx = (idx + game.direction + n) % n;
      steps += 1;
      if (steps > n) return game.turnIndex;
    } while (!byId(game, game.order[idx]).alive);
    return idx;
  }

  function checkGameOver(game) {
    var alive = alivePlayers(game);
    if (alive.length <= 1 && game.players.length > 1) {
      game.gameOver = true;
      game.winnerId = alive.length === 1 ? alive[0].id : null;
      game.phase = 'gameover';
      logMsg(game, alive.length === 1 ? (alive[0].name + ' gana la partida.') : 'Nadie queda en pie.');
      return true;
    }
    return false;
  }

  function killOrRevive(game, player) {
    if (player.hp > 0) return false;
    if (player.artifacts.indexOf('capa') !== -1 && !player.phoenixUsed) {
      player.phoenixUsed = true;
      player.artifacts = player.artifacts.filter(function (a) { return a !== 'capa'; });
      player.hp = 12;
      logMsg(game, player.name + ' cae a 0 HP, pero vuelve con 12 gracias a la Capa del Fénix.');
      pushFx(game, { type: 'revive', playerId: player.id });
      return false;
    }
    player.alive = false;
    player.hp = 0;
    logMsg(game, player.name + ' cae en la arena.');
    pushFx(game, { type: 'death', playerId: player.id });
    return true;
  }

  /* Si el jugador activo muere durante su propio turno (penalizacion de monstruo, Transfusion,
     perdida de HP del Sanguinario, etc.) y la partida no termina, su turno se cierra de inmediato
     en vez de intentar seguir robando o actuando con un jugador eliminado. */
  function endTurnIfPlayerDied(game, player) {
    if (player.alive) return false;
    if (checkGameOver(game)) return true;
    game.drawContext = null;
    game.pending = null;
    endTurn(game);
    return true;
  }

  /*
   * Igual que endTurnIfPlayerDied, pero para usar SOLO cuando la llamada ocurre dentro de un
   * drawLoop() ya en curso mas arriba en la misma pila (por ejemplo, una derrota automatica
   * contra un monstruo forzado por Llamada de la Caceria, resuelta sincronamente al procesar
   * el Suceso dentro del propio bucle de robo). Marca _turnEnded para que ese drawLoop()
   * externo, al recuperar el control, deje de seguir robando para un jugador que ya no esta
   * en su turno. No usar esto fuera de un drawLoop en curso: el flag quedaria activo y
   * abortaria, por error, el proximo drawLoop legitimo de otro turno.
   */
  function endTurnIfPlayerDiedNested(game, player) {
    var ended = endTurnIfPlayerDied(game, player);
    if (ended) game._turnEnded = true;
    return ended;
  }

  function isCardLoose(hand, card) {
    return !hand.some(function (other) {
      return other.id !== card.id && other.color === card.color && other.value === card.value;
    });
  }

  /* --- Fase de robo ---
   * target: numero de cartas en mano al que se quiere llegar (por defecto HAND_SIZE).
   * onComplete: 'action' inicia la fase de accion al terminar; 'none' solo limpia el contexto
   * (usado por efectos como Transfusion Prohibida que roban fuera de la fase de robo normal).
   */
  function drawLoop(game, player, target, onComplete) {
    target = target === undefined ? D.HAND_SIZE : target;
    onComplete = onComplete || 'action';
    /* Monstruos que esperan a que termine el robo (ver D.DURATIONS.monstersWait). La cola se
       conserva al reanudar el robo tras un Suceso, la Tienda o el propio combate. */
    var prev = game.drawContext && game.drawContext.playerId === player.id ? game.drawContext : null;
    var ambush = prev && prev.ambush ? prev.ambush : [];
    /* dry: robos seguidos sin conseguir ninguna carta jugable (se conserva al reanudar). */
    var dry = prev && prev.dry ? prev.dry : 0;
    var ctx = { playerId: player.id, target: target, onComplete: onComplete, ambush: ambush, dry: dry };
    game.drawContext = ctx;
    var monstersWait = D.durationOf(game.durationId).monstersWait;
    for (;;) {
      while (player.hand.length < target) {
        if (game._turnEnded) { game._turnEnded = false; return; }

        /* Las cartas pasan de un mazo a otro (Mercado Negro, Ladron, Cleptomano) y un mazo puede
           quedarse solo con Sucesos y Monstruos: sin este limite el jugador robaria Sucesos para
           siempre y la pagina se colgaria. Tras una vuelta entera al mazo sin carta jugable, para. */
        if (ctx.dry > player.deck.drawPile.length + player.deck.discardPile.length + 1) {
          logMsg(game, player.name + ' no tiene más cartas jugables en su mazo.');
          break;
        }
        var card = DECK.drawOne(player.deck);
        if (!card) break;
        ctx.dry += 1;

        if (card.kind === 'event') {
          logMsg(game, player.name + ' roba un Suceso: ' + D.EVENTS[card.eventId].name + '.');
          pushFx(game, { type: 'event_card', eventId: card.eventId, playerId: player.id });
          player.deck.discardPile.push(card);
          global.VA_EVENTS.apply(game, player, card);
          if (game._turnEnded) { game._turnEnded = false; return; }
          if (game.pending) return;
          continue;
        }

        if (card.kind === 'monster') {
          if (monstersWait) {
            ambush.push({ card: card, canFlee: true });
            logMsg(game, player.name + ' roba un monstruo: ' + D.MONSTERS[card.monsterId].name + ' espera a que termine de robar.');
            continue;
          }
          global.VA_MONSTERS.startEncounter(game, player, card, true);
          return;
        }

        player.hand.push(card);
        ctx.dry = 0;
      }
      if (ambush.length === 0) break;
      var next = ambush.shift();
      global.VA_MONSTERS.startEncounter(game, player, next.card, next.canFlee);
      /* Derrota automatica que lo elimino (combate obligatorio sin cartas de ataque). */
      if (game._turnEnded) { game._turnEnded = false; return; }
      if (game.pending) return;
    }
    game.drawContext = null;
    if (onComplete !== 'action') return;
    /* Con la mano ya completa puede aparecer una criatura errante (ver wanderers.js);
       en ese caso la fase de accion empieza cuando se resuelva su dilema. */
    if (global.VA_WANDERERS && global.VA_WANDERERS.maybeSpawn(game, player)) return;
    beginActionPhase(game, player);
  }

  function resumeDraw(game) {
    if (!game.drawContext) return;
    var player = byId(game, game.drawContext.playerId);
    if (!player) return;
    drawLoop(game, player, game.drawContext.target, game.drawContext.onComplete);
  }

  function beginActionPhase(game, player) {
    game.phase = 'action';
    game.pending = null;
    logMsg(game, '--- Turno de ' + player.name + ' (mano: ' + player.hand.length + ' cartas) ---');
  }

  /* --- Inicio de turno --- */
  function startTurn(game) {
    if (checkGameOver(game)) return;
    var player = currentPlayer(game);
    if (!player || !player.alive) {
      game.turnIndex = nextTurnIndex(game);
      startTurn(game);
      return;
    }

    player.vampHealedThisTurn = 0;
    player.turnsTaken += 1;
    game.drawContext = null;

    if (game.flags.nieblaTurnsLeft > 0) game.flags.nieblaTurnsLeft -= 1;

    if (player.classId === 'sanguinario') {
      player.hp = Math.max(0, player.hp - 1);
      logMsg(game, player.name + ' pierde 1 HP por ser Sanguinario.');
      killOrRevive(game, player);
      if (endTurnIfPlayerDied(game, player)) return;
    }

    if (player.classId === 'cleptomano') {
      /* Se elige al azar un rival con cartas. Si ese rival tiene Mano Fria activa, la gasta y no
         pierde nada; los demas rivales protegidos conservan su Mano Fria. */
      var rivals = otherAlivePlayers(game, player.id).filter(function (p) { return p.hand.length > 0; });
      if (rivals.length > 0) {
        var victim = rivals[Math.floor(Math.random() * rivals.length)];
        if (victim.manoFriaActive) {
          victim.manoFriaActive = false;
          logMsg(game, victim.name + ' evita el robo gracias a Mano Fría.');
        } else {
          var idx = Math.floor(Math.random() * victim.hand.length);
          var stolen = victim.hand.splice(idx, 1)[0];
          player.hand.push(stolen);
          logMsg(game, player.name + ' le roba una carta a ' + victim.name + '.');
        }
      }
    }

    drawLoop(game, player);
  }

  function endTurn(game) {
    game.turnIndex = nextTurnIndex(game);
    game.round += 1;
    requestPassDevice(game);
  }

  /* Pantalla de "pasa el dispositivo" entre turnos, para partidas locales en un solo dispositivo. */
  function requestPassDevice(game) {
    if (checkGameOver(game)) return;
    game.phase = 'pass_device';
    game.pending = null;
  }

  function confirmPassDevice(game) {
    if (game.phase !== 'pass_device') return;
    /*
     * Importante: salir de 'pass_device' ANTES de startTurn(). startTurn puede pausar
     * a mitad de camino (robo de un monstruo o de un Suceso como Mercado Negro) sin
     * llegar a beginActionPhase. Si la fase siguiera en 'pass_device' durante esa pausa,
     * el overlay de "pasa el dispositivo" volveria a mostrarse por encima del overlay
     * real (monstruo/suceso), y un click ahi repetiria startTurn desde cero.
     */
    game.phase = 'drawing';
    startTurn(game);
  }

  /* --- Fase de accion: jugar una mano --- */
  /* Solo el jugador del turno, y solo si no hay una decision pendiente (monstruo, tienda...). */
  function isActorNow(game, playerId, phase) {
    var cur = currentPlayer(game);
    return game.phase === phase && !game.pending && !!cur && cur.id === playerId;
  }

  function playHand(game, playerId, cardIds, declaredType, targetId, useDaga) {
    var player = byId(game, playerId);
    if (!player || !isActorNow(game, playerId, 'action')) return { ok: false, error: 'No es el momento de jugar una mano.' };

    var selected = cardIds.map(function (cid) {
      return player.hand.filter(function (c) { return c.id === cid; })[0];
    }).filter(Boolean);
    if (selected.length === 0) return { ok: false, error: 'Elige al menos una carta.' };

    var isAlquimista = player.classId === 'alquimista';
    var result = HANDS.evaluateHand(selected, declaredType, isAlquimista);
    if (!result.valid) return { ok: false, error: result.reason };

    if (useDaga) {
      if (!hasUsableLoot(game, player, 'daga')) return { ok: false, error: 'No tienes ninguna Daga de Sacrificio que usar.' };
      if (player.hp <= 4) return { ok: false, error: 'No puedes usar la Daga con 4 HP o menos.' };
    }

    var log = [];
    if (declaredType === 'attack') {
      var defender = byId(game, targetId);
      if (!defender || !defender.alive) return { ok: false, error: 'Ese rival no se puede atacar.' };
      var atkOut = COMBAT.resolveAttack(player, defender, result, { useDaga: !!useDaga });
      log = atkOut.log;
      pushFx(game, {
        type: 'attack', attackerId: player.id, targetId: defender.id,
        amount: atkOut.damage, reflect: atkOut.reflect, vamp: atkOut.vampHeal, daga: !!useDaga, levelId: result.levelId, levelName: result.levelName
      });
      if (useDaga) consumeLoot(player, 'daga');
      killOrRevive(game, defender);
      killOrRevive(game, player);
    } else {
      var healOut = COMBAT.resolveHeal(player, result);
      log = healOut.log;
      pushFx(game, {
        type: 'heal', playerId: player.id, amount: healOut.healed, levelId: result.levelId, levelName: result.levelName
      });
    }

    /* Se descartan todas las elegidas, incluidas las que no sirvieron (result.wastedCards es un
       subconjunto de `selected`: no se agregan aparte, o quedarian duplicadas en el mazo). */
    selected.forEach(function (c) {
      player.hand = player.hand.filter(function (h) { return h.id !== c.id; });
      player.deck.discardPile.push(c);
    });

    log.forEach(function (l) { logMsg(game, l); });

    if (checkGameOver(game)) return { ok: true, log: log };
    if (endTurnIfPlayerDied(game, player)) return { ok: true, log: log };
    game.phase = 'end_of_turn';
    return { ok: true, log: log };
  }

  function passAction(game, playerId) {
    var player = byId(game, playerId);
    if (!player || !isActorNow(game, playerId, 'action')) return;
    logMsg(game, player.name + ' pasa.');
    game.phase = 'end_of_turn';
  }

  function discardForCoins(game, playerId, cardId) {
    var player = byId(game, playerId);
    if (!player || !isActorNow(game, playerId, 'end_of_turn')) return { ok: false, error: 'No es el momento.' };
    var card = player.hand.filter(function (c) { return c.id === cardId; })[0];
    if (!card) return { ok: false, error: 'Carta no encontrada.' };
    if (!isCardLoose(player.hand, card)) return { ok: false, error: 'Esa carta forma pareja: no se puede cambiar.' };
    player.hand = player.hand.filter(function (c) { return c.id !== cardId; });
    player.deck.discardPile.push(card);
    player.coins += card.value;
    logMsg(game, player.name + ' cambia una carta suelta por ' + D.monedas(card.value) + '.');
    return { ok: true };
  }

  function finishEndOfTurn(game, playerId) {
    var player = byId(game, playerId);
    if (!player || !isActorNow(game, playerId, 'end_of_turn')) return;
    endTurn(game);
  }

  function hasUsableLoot(game, player, lootId) {
    if (game.flags.nieblaTurnsLeft > 0) return false;
    return player.lootBag.indexOf(lootId) !== -1;
  }

  /*
   * Botin activable fuera del flujo de ataque (Daga de Sacrificio se activa como parte
   * de playHand/combate contra monstruo, ver arriba). Solo se permite en tu propio turno.
   */
  function activateLoot(game, playerId, lootId) {
    var player = byId(game, playerId);
    if (!player) return { ok: false, error: 'Jugador no válido.' };
    if (!currentPlayer(game) || currentPlayer(game).id !== playerId) {
      return { ok: false, error: 'Solo puedes usar botín en tu turno.' };
    }
    if (game.pending) return { ok: false, error: 'Primero resuelve la decisión pendiente.' };
    if (!hasUsableLoot(game, player, lootId)) {
      return { ok: false, error: game.flags.nieblaTurnsLeft > 0 ? 'Niebla de Guerra: nadie puede usar botín esta ronda.' : 'Ya no tienes ese botín.' };
    }

    if (lootId === 'mano_fria') {
      consumeLoot(player, lootId);
      player.manoFriaActive = true;
      logMsg(game, player.name + ' activa Mano Fría: el próximo robo de un rival fallará.');
      game.lastCancelable = {
        ownerId: playerId,
        label: 'Mano Fría de ' + player.name,
        stillValid: function () { return player.manoFriaActive; },
        undo: function () { player.manoFriaActive = false; }
      };
      return { ok: true };
    }

    if (lootId === 'espejo_roto') {
      consumeLoot(player, lootId);
      player.espejoRotoActive = true;
      logMsg(game, player.name + ' activa Espejo Roto: devolverá la mitad del próximo ataque.');
      game.lastCancelable = {
        ownerId: playerId,
        label: 'Espejo Roto de ' + player.name,
        stillValid: function () { return player.espejoRotoActive; },
        undo: function () { player.espejoRotoActive = false; }
      };
      return { ok: true };
    }

    if (lootId === 'transfusion') {
      if (player.hp <= 6) return { ok: false, error: 'No puedes usar la Transfusión con 6 HP o menos.' };
      consumeLoot(player, lootId);
      player.hp = Math.max(0, player.hp - 6);
      logMsg(game, player.name + ' usa Transfusión Prohibida: pierde 6 HP y roba 3 cartas.');
      killOrRevive(game, player);
      if (endTurnIfPlayerDied(game, player)) return { ok: true };
      drawLoop(game, player, player.hand.length + 3, 'none');
      return { ok: true };
    }

    return { ok: false, error: 'Ese botín no se activa a mano.' };
  }

  /* Yep!: cancela la ultima Mano Fria o Espejo Roto armados por un rival (la Transfusion se
     resuelve al instante y no se puede cancelar; ver README). */
  function useYep(game, playerId) {
    var player = byId(game, playerId);
    if (!player) return { ok: false, error: 'Jugador no válido.' };
    if (!hasUsableLoot(game, player, 'yep')) {
      return { ok: false, error: game.flags.nieblaTurnsLeft > 0 ? 'Niebla de Guerra: nadie puede usar botín esta ronda.' : 'No tienes ningún ¡Yep!' };
    }
    if (!game.lastCancelable || !game.lastCancelable.stillValid()) {
      game.lastCancelable = null;
      return { ok: false, error: 'Ahora no hay nada que cancelar.' };
    }
    if (game.lastCancelable.ownerId === playerId) {
      return { ok: false, error: 'No puedes cancelar tu propio botín.' };
    }
    consumeLoot(player, 'yep');
    var label = game.lastCancelable.label;
    game.lastCancelable.undo();
    game.lastCancelable = null;
    logMsg(game, '¡Yep! ' + player.name + ' cancela: ' + label + '.');
    return { ok: true };
  }

  function consumeLoot(player, lootId) {
    var idx = player.lootBag.indexOf(lootId);
    if (idx !== -1) player.lootBag.splice(idx, 1);
  }

  global.VA_STATE = {
    createGame: createGame,
    byId: byId,
    alivePlayers: alivePlayers,
    otherAlivePlayers: otherAlivePlayers,
    currentPlayer: currentPlayer,
    nextTurnIndex: nextTurnIndex,
    checkGameOver: checkGameOver,
    killOrRevive: killOrRevive,
    endTurnIfPlayerDied: endTurnIfPlayerDied,
    endTurnIfPlayerDiedNested: endTurnIfPlayerDiedNested,
    isCardLoose: isCardLoose,
    startTurn: startTurn,
    endTurn: endTurn,
    requestPassDevice: requestPassDevice,
    confirmPassDevice: confirmPassDevice,
    resumeDraw: resumeDraw,
    beginActionPhase: beginActionPhase,
    playHand: playHand,
    passAction: passAction,
    discardForCoins: discardForCoins,
    finishEndOfTurn: finishEndOfTurn,
    hasUsableLoot: hasUsableLoot,
    consumeLoot: consumeLoot,
    activateLoot: activateLoot,
    useYep: useYep,
    logMsg: logMsg,
    pushFx: pushFx
  };
})(window);
