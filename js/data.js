/* THE VOLATILE ARENA - datos estaticos del Marco de Diseno v3.3.
   Los dibujos de cada elemento estan en sprites.js con su mismo id. */
/* global window */
(function (global) {
  'use strict';

  var CLASSES = {
    gladiador: {
      id: 'gladiador',
      name: 'Gladiador',
      maxHp: 25,
      summary: 'Suma +3 de daño a todos sus ataques.',
      drawback: 'Tiene menos vida que las demás clases.'
    },
    espejo: {
      id: 'espejo',
      name: 'Espejo',
      maxHp: 40,
      summary: 'Devuelve al atacante la cuarta parte del daño que recibe (hasta 8).',
      drawback: 'No puede llevar escudos ni refleja a los monstruos.'
    },
    cleptomano: {
      id: 'cleptomano',
      name: 'Cleptómano',
      maxHp: 40,
      summary: 'Al empezar su turno roba una carta al azar de la mano de un rival.',
      drawback: 'Los monstruos tienen +4 HP contra esta clase.'
    },
    taumaturgo: {
      id: 'taumaturgo',
      name: 'Taumaturgo',
      maxHp: 40,
      summary: 'Sus curaciones valen una vez y media.',
      drawback: 'Sus ataques hacen 4 de daño menos (mínimo 1).'
    },
    alquimista: {
      id: 'alquimista',
      name: 'Alquimista',
      maxHp: 40,
      summary: 'Cura con cartas negras y ataca con rojas, al 70% de su valor.',
      drawback: 'Esa pérdida del 30% no se puede evitar.'
    },
    sanguinario: {
      id: 'sanguinario',
      name: 'Sanguinario',
      maxHp: 40,
      summary: 'Recupera 1 HP por cada 5 de daño que hace (hasta 8 por turno).',
      drawback: 'Pierde 1 HP al empezar cada turno.'
    }
  };

  /* Nivel de mano: floor de poder/curacion y si existe para curacion */
  var HAND_LEVELS = [
    { id: 'carta_suelta', name: 'Carta Suelta', rank: 0, floor: 0, healable: true, size: 1 },
    { id: 'duo', name: 'Dúo', rank: 1, floor: 5, healable: true, size: 2 },
    { id: 'doble_duo', name: 'Doble Dúo', rank: 2, floor: 10, healable: true, size: 4 },
    { id: 'tercia', name: 'Tercia', rank: 3, floor: 15, healable: true, size: 3 },
    { id: 'escalera', name: 'Escalera', rank: 4, floor: 21, healable: false, size: 5, fixed: 21 },
    { id: 'full_house', name: 'Full House', rank: 5, floor: 22, healable: true, size: 5 },
    { id: 'poker', name: 'Póker', rank: 6, floor: 28, healable: false, size: 4 },
    { id: 'quinta', name: 'Quinta', rank: 7, floor: 35, healable: false, size: 5 }
  ];

  var MONSTERS = {
    ladron: {
      id: 'ladron',
      name: 'Ladrón de Sombras',
      hp: 12,
      minRank: 3, /* Tercia+ */
      minLabel: 'Tercia+ (16+)',
      fleeHpLoss: 5,
      fleeStealsCard: true,
      rewardDesc: '2 cartas de botín al azar',
      rewardType: 'loot2'
    },
    sombra: {
      id: 'sombra',
      name: 'Sombra del Vacío',
      hp: 30,
      minRank: 6, /* Poker+ */
      minLabel: 'Póker+ (29+)',
      fleeHpLoss: 15,
      rewardDesc: '1 artefacto',
      rewardType: 'artifact'
    },
    azazel: {
      id: 'azazel',
      name: 'AZAZEL',
      hp: 45,
      minRank: 7, /* Quinta */
      minLabel: 'Quinta (36+)',
      fleeHpLoss: 28,
      rewardDesc: '+15 HP máximo para siempre, o 3 recompensas al azar',
      rewardType: 'maxhp'
    }
  };

  var EVENTS = {
    vortice: {
      id: 'vortice',
      name: 'Vórtice Temporal',
      desc: 'El orden de turnos se invierte.'
    },
    caceria: {
      id: 'caceria',
      name: 'Llamada de la Cacería',
      desc: 'Quien la roba debe combatir al próximo monstruo de su mazo, sin poder huir.'
    },
    impuesto: {
      id: 'impuesto',
      name: 'Impuesto Revolucionario',
      desc: 'Quien lo roba entrega la mitad de sus monedas al siguiente jugador.'
    },
    cofre: {
      id: 'cofre',
      name: 'Cofre Mimético',
      desc: 'El próximo monstruo derrotado da el doble de recompensa, pero tiene +5 HP.'
    },
    mercado: {
      id: 'mercado',
      name: 'Mercado Negro',
      desc: 'Cada jugador pasa una carta de su mano al de su izquierda.'
    },
    niebla: {
      id: 'niebla',
      name: 'Niebla de Guerra',
      desc: 'Nadie puede usar botín hasta que pase una ronda completa.'
    }
  };

  var LOOT = {
    yep: { id: 'yep', name: '¡Yep!', price: 3, desc: 'Cancela la Mano Fría o el Espejo Roto que acaba de activar un rival.' },
    mano_fria: { id: 'mano_fria', name: 'Mano Fría', price: 3, desc: 'El próximo robo de cartas que te haga un rival no tendrá efecto.' },
    transfusion: { id: 'transfusion', name: 'Transfusión Prohibida', price: 4, desc: 'Pierdes 6 HP y robas 3 cartas. Necesitas más de 6 HP.' },
    daga: { id: 'daga', name: 'Daga de Sacrificio', price: 5, desc: '+15 de daño en un ataque, a cambio de 4 HP. Necesitas más de 4 HP.' },
    espejo_roto: { id: 'espejo_roto', name: 'Espejo Roto', price: 5, desc: 'Devuelve la mitad del próximo ataque que recibas.' },
    bolsa_oro: { id: 'bolsa_oro', name: 'Bolsa de Oro', price: null, desc: 'Se cambia por 20 monedas en la Tienda.' }
  };

  var ARTIFACTS = {
    calculadora: { id: 'calculadora', name: 'Calculadora Cuántica', price: 4, desc: 'No aporta nada: en esta versión el daño exacto ya se ve siempre.' },
    reloj: { id: 'reloj', name: 'Reloj de Arena', price: 6, desc: 'Evita la herida de un monstruo una vez cada 3 turnos.' },
    nucleo: { id: 'nucleo', name: 'Núcleo de Acero', price: 7, desc: 'Escudo: −3 de daño en cada ataque (mínimo 1). El Espejo no puede llevarlo.', shield: true, incompatibleClass: 'espejo' },
    anillo: { id: 'anillo', name: 'Anillo del Vampiro', price: 7, desc: 'El Sanguinario recupera 1 HP por cada 4 de daño, en vez de cada 5.' },
    capa: { id: 'capa', name: 'Capa del Fénix', price: 10, desc: 'La primera vez que llegas a 0 HP, vuelves con 12.' }
  };

  /*
   * Criaturas errantes: no son cartas. Aparecen "de la nada" al empezar un turno, con la
   * mano ya completa, y plantean un dilema en vez de un combate. (Extension propia, no
   * esta en el Marco de Diseno v3.3.)
   */
  var WANDERERS = {
    gusano: {
      id: 'gusano',
      name: 'Gusano Suplicante',
      chance: 0.08,          /* probabilidad por turno */
      feedNeed: 8,           /* suma minima de valores de cartas para alimentarlo */
      heal: 20,              /* curacion al alimentarlo */
      maxHpBonusCap: 10,     /* la curacion que sobra se vuelve HP maximo, hasta este tope en toda la partida */
      coinsTakenPct: 0.8,    /* si se enoja: se lleva este % de tus monedas (redondeo hacia arriba) */
      bite: 6                /* si se enoja y no tienes monedas: mordida (nunca te deja en 0) */
    }
  };

  var MAX_ARTIFACTS = 3;
  var HAND_SIZE = 5;

  /*
   * Duracion de la partida. No esta en el documento de diseno (ver README): con las reglas
   * originales casi todo el HP se pierde por penalizaciones de monstruo, a los monstruos
   * practicamente nunca se les puede ganar y las partidas duran muy poco. 'rapida' conserva
   * las reglas v3.3 tal cual. Las otras multiplican el HP maximo de las clases, dejan a los
   * monstruos con la mitad de HP y la mitad de penalizacion, y cambian como se les pelea:
   *  - monstersWait: el monstruo robado espera a que termines de robar, asi lo enfrentas con
   *    la mano completa y no con las 1-2 cartas que tenias cuando aparecio.
   *  - monsterWounds: el dano que le haces se queda; si sobrevive vuelve a tu mazo herido.
   */
  var DURATIONS = {
    rapida: {
      id: 'rapida', name: 'Rápida', hpMult: 1, penaltyMult: 1, monsterHpMult: 1,
      monstersWait: false, monsterWounds: false,
      desc: 'Reglas originales: poca vida y monstruos casi invencibles.'
    },
    normal: {
      id: 'normal', name: 'Normal', hpMult: 1.5, penaltyMult: 0.5, monsterHpMult: 0.5,
      monstersWait: true, monsterWounds: true,
      desc: 'Más vida y monstruos a la mitad, que conservan sus heridas.'
    },
    larga: {
      id: 'larga', name: 'Larga', hpMult: 2, penaltyMult: 0.5, monsterHpMult: 0.5,
      monstersWait: true, monsterWounds: true,
      desc: 'El doble de vida y monstruos a la mitad, que conservan sus heridas.'
    }
  };
  var DEFAULT_DURATION = 'normal';

  function monedas(n) { return n === 1 ? '1 moneda' : n + ' monedas'; }
  function durationOf(id) { return DURATIONS[id] || DURATIONS[DEFAULT_DURATION]; }
  function classMaxHp(classId, durationId) { return Math.round(CLASSES[classId].maxHp * durationOf(durationId).hpMult); }
  function monsterPenalty(monsterId, durationId) { return Math.round(MONSTERS[monsterId].fleeHpLoss * durationOf(durationId).penaltyMult); }
  function monsterHp(monsterId, durationId) { return Math.round(MONSTERS[monsterId].hp * (durationOf(durationId).monsterHpMult || 1)); }

  global.VA_DATA = {
    CLASSES: CLASSES,
    HAND_LEVELS: HAND_LEVELS,
    MONSTERS: MONSTERS,
    EVENTS: EVENTS,
    LOOT: LOOT,
    ARTIFACTS: ARTIFACTS,
    WANDERERS: WANDERERS,
    MAX_ARTIFACTS: MAX_ARTIFACTS,
    HAND_SIZE: HAND_SIZE,
    DURATIONS: DURATIONS,
    DEFAULT_DURATION: DEFAULT_DURATION,
    durationOf: durationOf,
    classMaxHp: classMaxHp,
    monsterPenalty: monsterPenalty,
    monsterHp: monsterHp,
    monedas: monedas
  };
})(window);
