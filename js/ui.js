/* Interfaz: dibuja la partida y atiende los toques. Las reglas viven en el motor (state.js y
   companeros); aqui solo se muestran, y los numeros que anuncian los botones se calculan con ese
   mismo motor sobre copias, para que nunca digan otra cosa.

   Pantalla: arriba el friso (lo publico: luchadores, monstruos), abajo el barniz negro (cronica,
   mano del jugador y acciones). Cada momento de la partida es una "vista" de esa parte de abajo;
   no hay ventanas encima del tablero. */
(function (global) {
  'use strict';

  var D = global.VA_DATA;
  var S = global.VA_STATE;
  var FX = global.VA_FX;
  var SPR = global.VA_SPRITES;
  var PX = global.VA_PIXEL;

  var NOMBRE_PALO = { picas: 'picas', treboles: 'tréboles', corazones: 'corazones', diamantes: 'diamantes' };
  var ORDEN_PALO = { picas: 0, treboles: 1, corazones: 2, diamantes: 3 };
  /* Botin que se usa tocandolo en tu turno; el resto tiene su propio momento. */
  var ACTIVABLES = ['mano_fria', 'espejo_roto', 'transfusion'];
  var USO_BOTIN = {
    yep: 'Cancela la Mano Fría o el Espejo Roto cuando un rival lo active.',
    daga: '+15 de daño por 4 HP. Se usa con su propio botón, al atacar.'
  };

  var game = null;
  var ui = {
    sel: {},              /* cartas elegidas, en cualquier vista */
    apunta: false,        /* eligiendo a que rival atacar */
    daga: false,
    botin: null,          /* carta de botin que se esta mirando */
    articulo: null,       /* articulo de la Tienda que se esta mirando */
    aviso: '',
    jugada: '',           /* ultima combinacion anunciada, para animarla solo cuando cambia */
    mercadoShownFor: '',
    returnDeviceTo: null,
    pendVisto: null,
    focoPendiente: false  /* el foco del teclado estaba en la mesa y se quedo sin sitio */
  };

  /*
   * Estado "mostrado" de cada jugador (HP, vivo, monedas). La interfaz dibuja estos valores,
   * no los reales, para que un golpe se vea cuando impacta la jabalina y no antes. Cada cambio
   * pendiente se aplica (animado) desde processFx en el momento justo.
   */
  var shown = { hp: {}, max: {}, alive: {}, coins: {} };
  var hpScheduled = {};
  var coinScheduled = {};
  var revivira = {};      /* golpes que acaban en la Capa del Fenix: la vida llega a cero y luego vuelve */
  var fxOrigin = null;
  var fxChain = Promise.resolve();
  var fxPending = 0;
  var renderDeferred = false;
  var shownHandIds = {};

  /* ---------------- Utilidades ---------------- */

  function $(id) { return document.getElementById(id); }

  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Los menos van con su signo, no con guion. */
  function menos(n) { return '−' + Math.abs(n); }

  function setGame(g) {
    game = g;
    shown = { hp: {}, max: {}, alive: {}, coins: {} };
    hpScheduled = {};
    coinScheduled = {};
    revivira = {};
    shownHandIds = {};
    limpiarSeleccion();
    ui.articulo = null;
    ui.returnDeviceTo = null;
    ui.mercadoShownFor = '';
    ui.pendVisto = null;
    ui.focoPendiente = true;
  }

  function limpiarSeleccion() {
    ui.sel = {};
    ui.apunta = false;
    ui.daga = false;
    ui.botin = null;
    ui.aviso = '';
    ui.jugada = '';
  }

  function chipEl(playerId) {
    return document.querySelector('#players-bar .player-chip[data-player-id="' + playerId + '"]');
  }
  function figuraEl(playerId) {
    var c = chipEl(playerId);
    return c && c.querySelector('.cuerpo');
  }
  function figuraCenter(playerId) {
    var f = figuraEl(playerId);
    return f ? FX.centerOf(f) : null;
  }

  function humanos() { return game.players.filter(function (p) { return !p.isAI; }); }

  /* Partida local con varias personas en un mismo dispositivo: hay que pasarlo de mano en mano. */
  function needsHandOff(toId, fromId) {
    var vivos = humanos().filter(function (p) { return p.alive; }).length;
    return vivos > 1 && toId !== fromId;
  }

  /* ---------------- Prevision: el motor de combate sobre copias ---------------- */

  function copia(p) {
    var c = {};
    Object.keys(p).forEach(function (k) { c[k] = p[k]; });
    return c;
  }
  var NADIE = { name: '', classId: '', artifacts: [], hp: 999, maxHp: 999 };

  function preverAtaque(player, rival, mano, conDaga) {
    return global.VA_COMBAT.resolveAttack(copia(player), copia(rival || NADIE), mano, { useDaga: conDaga });
  }
  function preverCombate(player, hp, mano, conDaga) {
    return global.VA_COMBAT.resolveMonsterAttack(copia(player), { name: '', hp: hp }, mano, { useDaga: conDaga });
  }
  function preverCura(player, mano) {
    return global.VA_COMBAT.resolveHeal(copia(player), mano).healed;
  }

  /* ---------------- Friso: luchadores ---------------- */

  function crearLuchador(p) {
    var n = el(
      '<div class="player-chip" data-player-id="' + p.id + '">' +
        '<div class="figura"><div class="signos"></div><span class="cuerpo"></span></div>' +
        '<div class="placa"><div class="placa-in">' +
          '<div class="linea"><span class="pname"></span><span class="pclass">' + escapeHtml(D.CLASSES[p.classId].name) + '</span>' +
            '<span class="coin-text"></span></div>' +
          '<div class="linea"><div class="hp-bar-outer"><div class="hp-bar-ghost"></div><div class="hp-bar-inner"></div><svg class="hp-bar-marcas" shape-rendering="crispEdges"></svg></div>' +
            '<span class="hp-text"></span></div>' +
        '</div></div>' +
      '</div>'
    );
    n.querySelector('.pname').textContent = p.name;
    n.addEventListener('click', function () { if (n.classList.contains('blanco')) atacarA(p.id); });
    n.addEventListener('keydown', function (ev) {
      if (!n.classList.contains('blanco') || (ev.key !== 'Enter' && ev.key !== ' ')) return;
      ev.preventDefault();
      atacarA(p.id);
    });
    return n;
  }

  /* Barras de vida en la misma escala para todos: una clase con menos HP tiene la barra mas corta. */
  function escalaHp() {
    return Math.max.apply(null, game.players.map(function (p) { return shown.max[p.id] || p.maxHp; }));
  }
  /* Largo de la barra mas larga, en pixeles de dibujo: lo que dejan los numeros en la placa (en una
     partida larga llegan a «110/110»). */
  var barra = { clave: '', ancho: 0 };
  function anchoBarra() {
    var r = PX.reparto(game.players.length);
    var u = PX.unidades();
    var numeros = escalaHp() + '/' + escalaHp();
    var clave = [r.cols, u.px, u.tx, numeros.length, global.innerWidth].join();
    if (barra.clave === clave) return barra.ancho;
    var ideal = r.cols >= 5 || (!u.apaisado && r.cols === 3) ? 28 : (r.cols === 4 ? 48 : (u.apaisado ? 72 : 52));
    var placa = document.querySelector('#players-bar .placa-in');
    var sonda = el('<span class="hp-text">' + numeros + '</span>');
    placa.appendChild(sonda);
    var cs = global.getComputedStyle(placa);
    var libre = placa.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - PX.anchoTexto(sonda);
    placa.removeChild(sonda);
    barra = { clave: clave, ancho: Math.max(8, Math.min(ideal, Math.floor(libre / u.px) - 2)) };
    return barra.ancho;
  }

  function pintarHp(chip, p, hp) {
    var max = shown.max[p.id];
    var porHp = anchoBarra() / escalaHp();
    var ancho = Math.round(max * porHp);
    var n = hp <= 0 ? 0 : Math.max(2, Math.round(hp * porHp));
    var inner = chip.querySelector('.hp-bar-inner');
    chip.querySelector('.hp-bar-outer').style.setProperty('--ancho', ancho);
    inner.style.setProperty('--n', n);
    inner.classList.toggle('poca', hp / max <= 0.25);
    chip.querySelector('.hp-text').textContent = hp + '/' + max;
    var marcas = '';
    for (var v = 10; v < max; v += 10) marcas += '<rect x="' + (Math.round(v * porHp) - 1) + '" y="1" width="1" height="3" fill="currentColor"/>';
    var svg = chip.querySelector('.hp-bar-marcas');
    if (svg.getAttribute('data-k') !== ancho + ':' + max) {
      svg.setAttribute('data-k', ancho + ':' + max);
      svg.setAttribute('viewBox', '0 0 ' + ancho + ' 5');
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      svg.innerHTML = marcas;
    }
    return n;
  }

  function pintarMonedas(chip, n) {
    chip.querySelector('.coin-text').innerHTML = SPR.svg('moneda') + '<span>' + n + '</span><span class="solo-voz"> monedas</span>';
  }

  function signosDe(p) {
    var s = p.artifacts.map(function (a) { return ['m_' + a, D.ARTIFACTS[a].name]; });
    if (p.espejoRotoActive) s.push(['m_espejo_roto', 'Espejo Roto activo']);
    if (p.manoFriaActive) s.push(['m_mano_fria', 'Mano Fría activa']);
    return s;
  }

  function canUseYep(player) {
    if (!player.alive || player.isAI) return false;
    if (!game.lastCancelable || !game.lastCancelable.stillValid || !game.lastCancelable.stillValid()) return false;
    if (game.lastCancelable.ownerId === player.id) return false;
    return player.lootBag.indexOf('yep') !== -1 && game.flags.nieblaTurnsLeft <= 0;
  }

  function renderFriso() {
    var bar = $('players-bar');
    var friso = $('friso');
    if (bar.__juego !== game) {
      bar.__juego = game;
      bar.innerHTML = '';
      game.players.forEach(function (p) {
        shown.hp[p.id] = p.hp;
        shown.max[p.id] = p.maxHp;
        shown.alive[p.id] = p.alive;
        shown.coins[p.id] = p.coins;
        bar.appendChild(crearLuchador(p));
      });
      var viejo = friso.querySelector('.tablero');
      if (viejo) viejo.parentNode.removeChild(viejo);
      if (game.players.length === 2) friso.appendChild(el('<span class="tablero">' + SPR.svg('tablero') + '</span>'));
    }
    var r = PX.reparto(game.players.length);
    bar.style.setProperty('--cols', r.cols);
    friso.setAttribute('data-cols', r.cols);
    friso.setAttribute('data-filas', r.filas);

    var v = vista();
    var turno = quienDecide();
    var blancos = blancosPosibles();
    friso.classList.toggle('apuntando', ui.apunta);

    game.players.forEach(function (p, i) {
      var chip = bar.children[i];
      var alive = shown.alive[p.id];
      var gana = v === 'final' && game.winnerId === p.id;
      chip.classList.toggle('mira-izq', r.miraIzq(i));
      chip.classList.toggle('dead', !alive);
      chip.classList.toggle('current', v === 'final' ? gana : (turno && turno.id === p.id));
      pintarHp(chip, p, shown.hp[p.id]);
      pintarMonedas(chip, shown.coins[p.id]);

      var signos = signosDe(p);
      var k = signos.join();
      var caja = chip.querySelector('.signos');
      if (caja.getAttribute('data-k') !== k) {
        caja.setAttribute('data-k', k);
        caja.innerHTML = signos.map(function (s) { return '<span title="' + s[1] + '">' + SPR.svg(s[0], '', s[1]) + '</span>'; }).join('');
      }

      var fig = chip.querySelector('.figura');
      dibujar(fig.querySelector('.cuerpo'), alive ? p.classId : 'estela');
      ponerQuitar(fig, '.yep', canUseYep(p), function () {
        var b = el('<button type="button" class="btn yep">¡Yep!</button>');
        b.title = 'Cancelar: ' + game.lastCancelable.label;
        b.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var res = S.useYep(game, p.id);
          if (!res.ok) ui.aviso = res.error;
          renderAll();
        });
        return b;
      });

      var dano = blancos[p.id];
      chip.classList.toggle('blanco', dano !== undefined);
      if (dano !== undefined) {
        fig.setAttribute('data-dano', menos(dano));
        chip.setAttribute('role', 'button');
        chip.setAttribute('tabindex', '0');
        chip.setAttribute('aria-label', 'Atacar a ' + p.name + ': ' + dano + ' de daño');
      } else {
        chip.removeAttribute('role');
        chip.removeAttribute('tabindex');
        chip.removeAttribute('aria-label');
      }
    });
    Array.prototype.forEach.call(bar.children, medirClase);
    colocarTablero();
    renderGrietas();
  }

  /* El nombre de la clase se muestra solo si cabe entero entre el del jugador y las monedas. */
  function medirClase(chip) {
    var n = chip.querySelector('.pclass');
    n.hidden = false;
    n.hidden = PX.anchoTexto(n) > n.getBoundingClientRect().width + 0.2;
  }

  /* Cambia el dibujo de una figura solo si es otro. Los caidos dejan su estela en el friso. */
  function dibujar(nodo, nombre) {
    if (!nodo || nodo.getAttribute('data-d') === nombre) return;
    nodo.setAttribute('data-d', nombre);
    nodo.innerHTML = SPR.svg(nombre);
  }

  function ponerQuitar(padre, selector, hace, crear) {
    var hay = padre.querySelector(selector);
    if (hace && !hay) {
      var n = crear();
      padre.appendChild(typeof n === 'string' ? el(n) : n);
    } else if (!hace && hay) hay.parentNode.removeChild(hay);
  }

  /* El tablero de juego se apoya en la linea de suelo de los luchadores. */
  function colocarTablero() {
    var t = document.querySelector('#friso .tablero');
    var placa = document.querySelector('#players-bar .placa');
    if (!t || !placa) return;
    t.style.bottom = placa.offsetHeight + 'px';
    t.hidden = !!escena.spec;
  }

  function renderGrietas() {
    var caja = $('grietas');
    var bar = $('players-bar');
    var px = PX.unidades().px;
    var w = Math.ceil(caja.parentNode.clientWidth / px);
    var h = Math.ceil(caja.parentNode.clientHeight / px);
    var caidos = game.players.filter(function (p) { return !shown.alive[p.id]; });
    var k = [w, h].concat(caidos.map(function (p) { return p.id; })).join();
    if (caja.getAttribute('data-k') === k) return;
    caja.setAttribute('data-k', k);
    caja.innerHTML = caidos.map(function (p) {
      var i = game.players.indexOf(p);
      var c = bar.children[i];
      /* Baja desde lo alto de su fila hasta el suelo que pisaba. */
      var y0 = c.offsetTop ? bar.offsetTop + c.offsetTop : 0;
      var y1 = bar.offsetTop + c.offsetTop + c.querySelector('.figura').offsetHeight;
      return FX.grieta(i + 3, Math.round((bar.offsetLeft + c.offsetLeft + c.offsetWidth / 2) / px), Math.round(y0 / px), Math.round(y1 / px), w, h);
    }).join('');
  }

  /* ---------------- Friso: escena (monstruo o gusano frente al luchador) ---------------- */

  var escena = { spec: null };

  function especPendiente() {
    var p = game.pending;
    if (!p || game.gameOver) return null;
    if (p.type === 'monster') return especMonstruo(p.monsterId, p.playerId, p.hp, p.maxHp);
    if (p.type === 'wanderer') return especGusano(p.playerId, 'pide');
    return null;
  }
  function especMonstruo(id, playerId, hp, maxHp) {
    return { clave: 'm:' + id + ':' + playerId, dibujo: id, nombre: D.MONSTERS[id].name, playerId: playerId, hp: hp, maxHp: maxHp };
  }
  function especGusano(playerId, estado) {
    return { clave: 'g:' + playerId, dibujo: 'gusano_' + estado, nombre: D.WANDERERS.gusano.name, playerId: playerId, gusano: true };
  }

  function renderEscena() {
    if (fxPending > 0) return; /* mientras hay efectos en marcha, la escena es suya */
    var spec = especPendiente();
    if (spec) ponerEscena(spec);
    else quitarEscena();
  }

  function ponerEscena(spec) {
    var caja = $('escena');
    var chip = chipEl(spec.playerId);
    if (!chip) return;
    var nueva = !escena.spec || escena.spec.clave !== spec.clave;
    escena.spec = spec;
    if (nueva) {
      caja.innerHTML = '<div class="actor ' + (spec.gusano ? 'brota' : 'entra') + '"><span class="cuerpo"></span></div><div class="rotulo"></div>';
    }
    dibujarActor(spec.dibujo);
    colocarEscena();
    rotular(spec.gusano ? '<p>¡Tengo hambre!</p>' : barraMonstruo(spec), spec.gusano && '<p>¡Hambre!</p>');
  }

  function dibujarActor(nombre) { dibujar(document.querySelector('#escena .cuerpo'), nombre); }

  /* La placa del visitante: nombre en la primera linea y vida (o lo que dice) en la segunda.
     `corto`: lo que dice cuando la placa es estrecha. */
  function rotular(html, corto) {
    var r = document.querySelector('#escena .rotulo');
    if (!r || !escena.spec) return;
    escena.dice = [html, corto];
    r.innerHTML = '<h3>' + escapeHtml(escena.spec.nombre) + '</h3><div class="linea">' + html + '</div>';
    if (corto && PX.anchoTexto(r.lastChild) > r.lastChild.getBoundingClientRect().width) r.lastChild.innerHTML = corto;
    /* Si el nombre no cabe: letra mas pequena, y si tampoco, solo la primera palabra (el titulo del
       panel lo dice entero). */
    var h = r.firstChild;
    function cabe() { return PX.anchoTexto(h) <= h.getBoundingClientRect().width + 0.2; }
    if (!cabe()) h.className = 'chico';
    if (!cabe()) h.textContent = escena.spec.nombre.split(' ')[0];
  }

  function barraMonstruo(spec) {
    if (!spec.hp && spec.hp !== 0) return '';
    var max = spec.maxHp || spec.hp;
    /* En la misma escala que la vida de los luchadores, salvo que tenga mas que todos ellos. */
    var porHp = anchoBarra() / Math.max(escalaHp(), max);
    return '<div class="hp-bar-outer" style="--ancho:' + Math.max(4, Math.round(max * porHp)) + '"><div class="hp-bar-inner" style="--n:' + Math.round(spec.hp * porHp) + '"></div></div>' +
      '<span class="hp-text">' + spec.hp + '/' + max + '</span>';
  }

  /* El visitante ocupa la fila desde el luchador hasta el borde al que mira; los rivales que
     estuvieran ahi le dejan el sitio mientras dura el encuentro. */
  function colocarEscena() {
    var caja = $('escena');
    if (!escena.spec) return;
    var chip = chipEl(escena.spec.playerId);
    var bar = $('players-bar');
    var izq = chip.classList.contains('mira-izq');
    var x0 = izq ? bar.children[0].offsetLeft : chip.offsetLeft + chip.offsetWidth;
    /* offsetWidth redondea: con cinco columnas el error ya dejaba fuera al ultimo rival. */
    var ancho = chip.getBoundingClientRect().width;
    var x1 = izq ? chip.offsetLeft : bar.children[0].offsetLeft + ancho * PX.reparto(game.players.length).cols;
    caja.className = izq ? 'escena-izq' : '';
    caja.style.left = (bar.offsetLeft + x0) + 'px';
    caja.style.width = (x1 - x0) + 'px';
    caja.style.top = (bar.offsetTop + chip.offsetTop) + 'px';
    caja.style.height = chip.offsetHeight + 'px';
    caja.style.setProperty('--placa', chip.querySelector('.placa').offsetHeight + 'px');
    Array.prototype.forEach.call(bar.children, function (c) {
      var ahi = c.offsetLeft >= x0 - 2 && c.offsetLeft + c.offsetWidth <= x1 + 2;
      c.classList.toggle('tapado', c !== chip && c.offsetTop === chip.offsetTop && ahi);
    });
    colocarTablero();
  }

  /* Con otro tamano de pantalla el nombre puede caber entero (o dejar de caber) y las barras miden otra cosa. */
  function reponerEscena() {
    if (!escena.spec) return;
    colocarEscena();
    if (escena.spec.gusano) rotular(escena.dice[0], escena.dice[1]);
    else rotular(barraMonstruo(escena.spec));
  }

  function quitarEscena() {
    if (!escena.spec) return;
    escena.spec = null;
    $('escena').innerHTML = '';
    Array.prototype.forEach.call($('players-bar').children, function (c) { c.classList.remove('tapado'); });
    colocarTablero();
  }

  function actorEl() { return document.querySelector('#escena .actor'); }
  function actorCenter() {
    var a = document.querySelector('#escena .cuerpo');
    return a ? FX.centerOf(a) : null;
  }

  /* ---------------- Cronica ---------------- */

  /* No se adelanta a lo que se ve: con un golpe en marcha, espera a que termine. */
  function renderLog() {
    if (ocupado()) return;
    var list = $('log-list');
    list.innerHTML = game.log.slice(-60).map(function (l) {
      var corte = /^--- (.*?) \(.*\) ---$/.exec(l);
      return corte ? '<div class="corte">' + escapeHtml(corte[1]) + '</div>' : '<div>' + escapeHtml(l) + '</div>';
    }).join('');
    /* Alto en renglones enteros, para que el de arriba no asome cortado. */
    list.style.maxHeight = '';
    var renglon = parseFloat(global.getComputedStyle(list).lineHeight);
    list.style.maxHeight = Math.max(1, Math.floor(list.clientHeight / renglon)) * renglon + 'px';
    list.scrollTop = list.scrollHeight;
  }

  /* ---------------- Mano ---------------- */

  var mano = { nodos: {}, alTocar: null };

  function ordenada(hand) {
    return hand.slice().sort(function (a, b) {
      return a.value - b.value ||
        (a.color === b.color ? 0 : (a.color === 'negra' ? -1 : 1)) ||
        ORDEN_PALO[a.suit] - ORDEN_PALO[b.suit] ||
        (a.id < b.id ? -1 : 1);
    });
  }

  function crearCarta(card) {
    var n = el('<button type="button" class="card' + (card.color === 'roja' ? ' red' : '') + '" data-card-id="' + card.id + '">' + SPR.carta(card.value, card.suit) + '</button>');
    n.setAttribute('aria-label', card.value + ' de ' + (NOMBRE_PALO[card.suit] || card.suit));
    n.addEventListener('click', function () { if (mano.alTocar) mano.alTocar(card.id); });
    return n;
  }

  /*
   * o.tapada: boca abajo, sin decir cuantas ni cuales.
   * o.usable(card): se puede tocar.  o.alTocar(id)  o.precio(card): monedas que da al descartarla.
   * Las cartas del mismo valor y color salen juntas, montadas una sobre otra: una pareja o una
   * tercia se ve sin contar. El orden no cambia al elegir, para que no se muevan bajo el dedo.
   */
  function renderMano(player, o) {
    o = o || {};
    var area = $('hand-area');
    var clave = player.id + (o.tapada ? ':tapada' : '');
    if (area.getAttribute('data-de') !== clave) {
      area.innerHTML = '';
      area.className = '';
      area.setAttribute('data-de', clave);
      mano.nodos = {};
    }
    mano.alTocar = o.alTocar || null;
    if (o.tapada) {
      while (area.children.length < D.HAND_SIZE) area.appendChild(el('<span class="card tapada">' + SPR.dorso() + '</span>'));
      separar(area, [0, 1, 2, 3, 4]);
      return;
    }

    var cartas = ordenada(player.hand);
    var nuevas = cartasNuevas(player);
    var quedan = {};
    cartas.forEach(function (c) { quedan[c.id] = true; });
    Object.keys(mano.nodos).forEach(function (id) {
      if (quedan[id]) return;
      if (mano.nodos[id].parentNode) mano.nodos[id].parentNode.removeChild(mano.nodos[id]);
      delete mano.nodos[id];
    });
    cartas.forEach(function (c, i) {
      var n = mano.nodos[c.id];
      if (!n) {
        n = mano.nodos[c.id] = crearCarta(c);
        if (c.id in nuevas) {
          n.classList.add('reparte');
          n.style.animationDelay = (nuevas[c.id] * 60) + 'ms';
          n.addEventListener('animationend', function () { n.classList.remove('reparte'); n.style.animationDelay = ''; });
        }
      }
      if (area.children[i] !== n) area.insertBefore(n, area.children[i] || null);
      var usable = o.usable ? !!o.usable(c) : !!o.alTocar;
      var sel = !!ui.sel[c.id];
      n.disabled = !usable;
      n.classList.toggle('apagada', !usable && !!o.usable);
      n.classList.toggle('selected', sel);
      if (o.elegir) n.setAttribute('aria-pressed', sel);
      else n.removeAttribute('aria-pressed');
      var precio = o.precio && o.precio(c);
      var viejo = n.querySelector('.precio-carta');
      if (viejo) n.removeChild(viejo);
      if (precio) n.appendChild(el('<span class="precio-carta">+' + precio + SPR.svg('moneda') + '</span>'));
    });
    separar(area, cartas.map(function (c) { return c.color + c.value; }));
    if (!cartas.length) area.innerHTML = '';
  }

  /* Huecos entre cartas: juntas las iguales, y todas mas apretadas si no entran en el ancho. */
  function separar(area, grupos) {
    var px = PX.unidades().px;
    var libre = Math.floor(area.clientWidth / px);
    var n = grupos.length;
    var pegadas = grupos.filter(function (g, i) { return i && g === grupos[i - 1]; }).length;
    var sueltas = n - 1 - pegadas;
    var junto = -9;
    var aparte = 4;
    function total() { return n * SPR.ANCHO + pegadas * junto + sueltas * aparte; }
    while (total() > libre && (junto > -25 || aparte > -25)) {
      if (junto > -20) junto -= 1;
      if (total() > libre && aparte > -25) aparte -= 1;
      else if (junto <= -20 && junto > -25) junto -= 1;
    }
    Array.prototype.forEach.call(area.children, function (c, i) {
      var pegada = i && grupos[i] === grupos[i - 1];
      c.style.setProperty('--sep', pegada ? junto : aparte);
      c.classList.toggle('monta', !!i && (pegada ? junto : aparte) < 1);
    });
    area.classList.toggle('desborda', total() > libre);
  }

  /* Marca las cartas nuevas desde el ultimo render de la mano de este jugador (robo,
     inicio de turno, carta robada/recibida) para que entren con animacion de reparto. */
  function cartasNuevas(player) {
    var prev = shownHandIds[player.id] || {};
    var next = {};
    var nuevas = {};
    var orden = 0;
    player.hand.forEach(function (c) {
      next[c.id] = true;
      if (!prev[c.id]) { nuevas[c.id] = orden; orden += 1; }
    });
    shownHandIds[player.id] = next;
    return nuevas;
  }

  function idsSel() { return Object.keys(ui.sel); }

  function alternar(id) {
    if (ui.sel[id]) delete ui.sel[id];
    else ui.sel[id] = true;
    ui.apunta = false;
    ui.botin = null;
    ui.aviso = '';
    renderAll();
  }

  /* ---------------- Piezas de la parte de abajo ---------------- */

  function titulo(html, canta) {
    var t = $('phase-banner');
    t.innerHTML = html;
    t.classList.toggle('canta', !!canta);
    t.classList.remove('chico');
    t.classList.toggle('chico', PX.anchoTexto(t) > t.clientWidth);
  }
  function detalle(html) {
    var d = $('detalle');
    d.innerHTML = ui.aviso ? escapeHtml(ui.aviso) : (html || '');
    d.classList.toggle('aviso', !!ui.aviso);
  }

  /* o: { texto, icono, num, lleno, mudo, marcada, off, foco, ancho, medio, fn }
     ancho: la fila entera.  medio: comparte fila con el siguiente (tambien en telefonos pequenos). */
  function boton(o) {
    var b = el(
      '<button type="button" class="btn' + (o.lleno ? ' btn-lleno' : '') + (o.mudo ? ' btn-mudo' : '') + (o.marcada ? ' marcada' : '') + (o.ancho ? ' ancho' : '') + (o.medio ? ' medio' : '') + '">' +
        '<span class="rotulo-btn' + (o.icono || o.num !== undefined ? '' : ' solo') + '">' + (o.icono ? SPR.svg(o.icono) : '') + '<span>' + escapeHtml(o.texto) + '</span></span>' +
        (o.num !== undefined && o.num !== '' ? '<span class="num">' + o.num + '</span>' : '') +
      '</button>'
    );
    b.disabled = !!o.off;
    b.setAttribute('data-foco', o.foco || o.texto);
    if (o.marcada !== undefined) b.setAttribute('aria-pressed', !!o.marcada);
    b.addEventListener('click', o.fn);
    return b;
  }

  function acciones(lista) {
    var c = $('controls');
    c.innerHTML = '';
    lista.forEach(function (o) {
      if (!o) return;
      if (typeof o === 'string') c.appendChild(el('<p class="texto ancho">' + o + '</p>'));
      else c.appendChild(o.nodeType ? o : boton(o));
    });
  }

  function coach(texto) {
    var panel = $('coach-panel');
    panel.hidden = !texto;
    document.body.classList.toggle('con-coach', !!texto);
    if (texto) panel.innerHTML = SPR.svg('buho') + '<span>' + escapeHtml(texto) + '</span>';
  }

  function nombreMano(r) { return r.levelName.replace(/ \(.*\)$/, ''); }

  /* De donde sale el numero: "15 + 3 · Gladiador +3". */
  function desglose(r, player, tipo, conDaga) {
    var nivel = global.VA_HANDS.LEVELS[r.levelId];
    var partes = [nivel.fixed !== undefined ? nivel.fixed + ' fijo' : (nivel.floor ? nivel.floor + ' + ' + r.mainValue : 'valor ' + r.mainValue)];
    if (tipo === 'attack') {
      if (player.classId === 'gladiador') partes.push('Gladiador +3');
      if (player.classId === 'taumaturgo') partes.push('Taumaturgo −4');
      if (conDaga) partes.push('Daga +15');
    } else if (player.classId === 'taumaturgo') partes.push('Taumaturgo ×1,5');
    return partes.join(' · ');
  }

  function leerSeleccion(player) {
    var cartas = player.hand.filter(function (c) { return ui.sel[c.id]; });
    var alq = player.classId === 'alquimista';
    function mirar(tipo) {
      if (!cartas.length) return null;
      var r = global.VA_HANDS.evaluateHand(cartas, tipo, alq);
      return r.valid ? r : null;
    }
    return { cartas: cartas, at: mirar('attack'), cu: mirar('heal') };
  }

  /* El nombre de la combinacion ocupa el sitio del titulo, y salta cuando mejora. */
  function cantar(at, cu) {
    var trozos = [];
    if (at) trozos.push(SPR.svg('picas') + escapeHtml(nombreMano(at)));
    if (cu) trozos.push(SPR.svg('corazones') + escapeHtml(nombreMano(cu)));
    titulo(trozos.join('&ensp;'), true);
    var mejor = [at, cu].filter(Boolean).sort(function (a, b) { return b.rank - a.rank; })[0];
    var k = mejor && mejor.rank >= 1 ? mejor.levelId : '';
    if (k && k !== ui.jugada) FX.pulso($('phase-banner'), 'salta', 260);
    ui.jugada = k;
  }

  function hayDaga(player) { return S.hasUsableLoot(game, player, 'daga') && player.hp > 4; }

  function botonDaga(player) {
    if (!hayDaga(player)) return null;
    return {
      texto: 'Daga (−4 HP)', num: '+15', marcada: ui.daga, mudo: !ui.daga, foco: 'daga', ancho: true,
      fn: function () { ui.daga = !ui.daga; renderAll(); }
    };
  }

  /* ---------------- Vistas ---------------- */

  /* Que toca mostrar abajo. Las decisiones nuevas esperan a que terminen los efectos en marcha,
     para no pedir algo sobre un monstruo que aun no ha salido al friso. */
  function ocupado() { return fxPending > 0 || !!(game.fxQueue && game.fxQueue.length); }

  function vista() {
    if (game.gameOver) return ocupado() ? 'espera' : 'final';
    if (game.phase === 'pass_device') return 'pasar';
    if (ui.returnDeviceTo) return 'devolver';
    var p = game.pending;
    if (p) return ocupado() && ui.pendVisto !== p ? 'espera' : p.type;
    if (game.phase === 'action' || game.phase === 'end_of_turn') return game.phase;
    return 'espera';
  }

  function quienDecide() {
    var p = game.pending;
    if (p && game.phase !== 'pass_device') {
      if (p.type === 'shop') return S.byId(game, global.VA_SHOP.currentShopper(game));
      if (p.type === 'mercado_negro') return S.byId(game, p.order[p.cursor]);
      if (p.playerId) return S.byId(game, p.playerId);
    }
    return S.currentPlayer(game);
  }

  /* Rivales a los que se puede apuntar ahora, con el dano que recibirian. */
  function blancosPosibles() {
    var out = {};
    if (!ui.apunta || game.phase !== 'action' || game.pending) return out;
    var player = S.currentPlayer(game);
    var at = leerSeleccion(player).at;
    if (!at) return out;
    S.otherAlivePlayers(game, player.id).forEach(function (r) {
      out[r.id] = preverAtaque(player, r, at, ui.daga && hayDaga(player)).damage;
    });
    return out;
  }

  var VISTAS = {
    action: vistaAccion,
    end_of_turn: vistaFinDeTurno,
    espera: vistaEspera,
    pasar: vistaPasar,
    devolver: vistaDevolver,
    monster: vistaMonstruo,
    wanderer: vistaGusano,
    mercado_negro: vistaMercado,
    azazel_choice: vistaAzazel,
    shop: vistaTienda,
    final: vistaFinal
  };

  var ultimaVista = '';

  function renderMesa() {
    var v = vista();
    var quien = quienDecide();
    if (v === 'espera') renderDeferred = true;
    else if (game.pending) ui.pendVisto = game.pending;
    /* Al cambiar de momento o de jugador se descarta lo que quedara a medio elegir. */
    var k = v + ':' + (quien ? quien.id : '') + ':' + (game.pending ? (game.pending.monsterId || '') : '');
    if (k !== ultimaVista) {
      var aviso = ui.aviso;
      limpiarSeleccion();
      ui.aviso = aviso;
      ui.articulo = null;
      ultimaVista = k;
    }
    document.body.classList.toggle('practica', !!game.isTutorial);
    var foco = document.activeElement;
    var enMesa = foco && $('board').contains(foco);
    var claveFoco = enMesa && foco.getAttribute('data-foco');
    /* Quien juega con teclado puede quedarse sin foco: el rival al que apuntaba deja de ser un
       boton, o no hay botones mientras se ve el golpe. Se le guarda el sitio. */
    if (enMesa || (foco && $('players-bar').contains(foco))) ui.focoPendiente = true;
    else if (foco && foco !== document.body && foco.getClientRects().length) ui.focoPendiente = false;

    coach('');
    $('loot-bar').innerHTML = '';
    $('board').setAttribute('data-vista', v);
    var ia = quien && quien.isAI && ['action', 'end_of_turn', 'monster', 'wanderer', 'mercado_negro', 'azazel_choice', 'shop'].indexOf(v) !== -1;
    if (ia) vistaIA(quien, v);
    else VISTAS[v](quien);

    /* Los botones se rehacen en cada render: devolver el foco al equivalente (o al primero util). */
    if (ui.focoPendiente && !$('board').contains(document.activeElement) && !ui.apunta) {
      var mismo = claveFoco && $('board').querySelector('[data-foco="' + claveFoco.replace(/["\\]/g, '\\$&') + '"]:not(:disabled)');
      var destino = mismo || $('controls').querySelector('.btn:not(:disabled)') || $('hand-area').querySelector('.card:not(:disabled):not(.tapada)');
      if (destino) {
        destino.focus({ preventScroll: true });
        ui.focoPendiente = false;
      }
    }
  }

  /* Mano a la vista sin poder tocarla: la propia si solo juega una persona, o la de quien tiene
     el turno. Nunca se ensena la de otro: queda boca abajo. */
  function manoEnReposo(quien) {
    var h = humanos();
    var de = h.length === 1 ? h[0] : quien;
    if (de) renderMano(de, { tapada: de.isAI });
  }

  function vistaEspera() {
    var p = S.currentPlayer(game);
    titulo('Turno de ' + escapeHtml(p.name));
    detalle('');
    manoEnReposo(p);
    acciones([]);
  }

  var PENSANDO = {
    monster: 'Decide si combate o huye.',
    shop: 'Mira qué comprar en la Tienda.',
    mercado_negro: 'Elige qué carta pasar.',
    azazel_choice: 'Elige su recompensa.',
    wanderer: 'Decide si le da de comer.',
    end_of_turn: 'Termina su turno.'
  };
  function vistaIA(p, v) {
    titulo('Turno de ' + escapeHtml(p.name));
    detalle(PENSANDO[v] || 'Piensa su jugada.');
    manoEnReposo(p);
    acciones([]);
  }

  /* --- Pasar el dispositivo --- */

  function vistaPasar() {
    var next = S.currentPlayer(game);
    if (game.isTutorial) {
      titulo('Turno de ' + escapeHtml(next.name));
      detalle('');
      manoEnReposo(next);
      acciones([]);
      return;
    }
    titulo('Pásale el dispositivo a ' + escapeHtml(next.name));
    detalle('Nadie más debería mirar su mano.');
    renderMano(next, { tapada: true });
    acciones([{
      texto: 'Ver mi mano', lleno: true, ancho: true,
      fn: function () { limpiarSeleccion(); S.confirmPassDevice(game); renderAll(); }
    }]);
  }

  /* Tras el Mercado Negro el dispositivo quedo en manos de otro jugador: devolverlo antes de
     mostrar otra vez la mano de quien tiene el turno. */
  function vistaDevolver() {
    var cur = S.byId(game, ui.returnDeviceTo);
    titulo('Devuélvele el dispositivo a ' + escapeHtml(cur.name));
    detalle('El Mercado Negro ha terminado y sigue su turno.');
    renderMano(cur, { tapada: true });
    acciones([{ texto: 'Seguir mi turno', lleno: true, ancho: true, fn: function () { ui.returnDeviceTo = null; renderAll(); } }]);
  }

  /* --- Turno: jugar una mano --- */

  function vistaAccion(player) {
    var s = leerSeleccion(player);
    var rivales = S.otherAlivePlayers(game, player.id);
    var unico = rivales.length === 1 ? rivales[0] : null;
    var daga = ui.daga && hayDaga(player);
    var prev = s.at ? preverAtaque(player, unico, s.at, daga) : null;

    /* El botin primero: en un telefono va al lado de la mano y le quita sitio. */
    renderBotin(player);
    renderMano(player, { elegir: true, alTocar: alternar });

    if (!s.cartas.length) {
      ui.jugada = '';
      titulo('Turno de ' + escapeHtml(player.name));
      detalle(player.hand.length ? 'Cartas negras para atacar, rojas para curarte.' : 'No te quedan cartas en la mano.');
    } else {
      cantar(s.at, s.cu);
      if (s.at && s.cu && player.classId !== 'alquimista') detalle('Ojo: las cartas del otro color se pierden.');
      else if (s.at && s.cu) detalle(desglose(s.at, player, 'attack', daga) + ' o ' + desglose(s.cu, player, 'heal'));
      else if (s.at) detalle(desglose(s.at, player, 'attack', daga) + (prev && prev.reflect ? ' · te devuelve ' + prev.reflect : ''));
      else if (s.cu) detalle(preverCura(player, s.cu) ? desglose(s.cu, player, 'heal') : 'Ya tienes la vida al máximo.');
    }

    if (ui.botin) {
      accionesDeBotin(player);
    } else if (ui.apunta) {
      titulo('¿A quién atacas?');
      acciones(['Toca a un rival en el friso.', { texto: 'Volver', ancho: true, fn: function () { ui.apunta = false; renderAll(); } }]);
    } else {
      acciones([
        { texto: unico ? 'Atacar a ' + unico.name : 'Atacar', icono: 'picas', num: prev ? prev.damage : '', lleno: !!s.at, off: !s.at, foco: 'atacar', ancho: true,
          fn: function () {
            if (unico) { atacarA(unico.id); return; }
            ui.apunta = true;
            renderAll();
            var primero = document.querySelector('#players-bar .blanco');
            if (primero) primero.focus({ preventScroll: true });
          } },
        botonDaga(player),
        { texto: 'Curarme', icono: 'corazones', num: s.cu ? '+' + preverCura(player, s.cu) : '', lleno: !!s.cu && !s.at, off: !s.cu, foco: 'curar', fn: function () { jugar(player, 'heal', null); } },
        { texto: 'Pasar', mudo: true, foco: 'pasar', fn: function () { S.passAction(game, player.id); renderAll(); } }
      ]);
    }
    if (game.isTutorial) coach(global.VA_COACH.actionHint(player.hand.length > 0, { elegidas: s.cartas.length, ataque: !!s.at, cura: !!s.cu }));
  }

  function atacarA(targetId) { jugar(S.currentPlayer(game), 'attack', targetId); }

  function jugar(player, tipo, targetId) {
    var snaps = snapshotCards();
    var conDaga = tipo === 'attack' && ui.daga && hayDaga(player);
    var res = S.playHand(game, player.id, idsSel(), tipo, targetId, conDaga);
    if (!res.ok) { ui.aviso = res.error; renderAll(); return; }
    fxOrigin = snaps;
    limpiarSeleccion();
    renderAll();
  }

  /* --- Botin en la mano --- */

  function renderBotin(player) {
    var bar = $('loot-bar');
    if (player.lootBag.indexOf(ui.botin) === -1) ui.botin = null;
    var veces = {};
    player.lootBag.forEach(function (l) { veces[l] = (veces[l] || 0) + 1; });
    Object.keys(veces).forEach(function (id) {
      var b = el('<button type="button" class="pieza' + (ui.botin === id ? ' elegida' : '') + '" data-foco="botin:' + id + '">' + SPR.svg(id) +
        (veces[id] > 1 ? '<span class="veces">×' + veces[id] + '</span>' : '') + '</button>');
      b.setAttribute('aria-label', D.LOOT[id].name + (veces[id] > 1 ? ', ' + veces[id] : ''));
      b.addEventListener('click', function () {
        ui.botin = ui.botin === id ? null : id;
        ui.apunta = false;
        ui.aviso = '';
        renderAll();
      });
      bar.appendChild(b);
    });
  }

  function accionesDeBotin(player) {
    var id = ui.botin;
    var niebla = game.flags.nieblaTurnsLeft > 0 && id !== 'bolsa_oro';
    var activable = ACTIVABLES.indexOf(id) !== -1;
    titulo(escapeHtml(D.LOOT[id].name));
    detalle(niebla ? 'Con Niebla de Guerra no se puede usar botín.' : escapeHtml(USO_BOTIN[id] || D.LOOT[id].desc));
    acciones([
      activable ? { texto: 'Usar', lleno: !niebla, off: niebla, medio: true, foco: 'usar', fn: function () {
        var res = S.activateLoot(game, player.id, id);
        ui.botin = null;
        ui.aviso = res.ok ? '' : res.error;
        renderAll();
      } } : null,
      { texto: 'Volver', medio: activable, ancho: !activable, fn: function () { ui.botin = null; renderAll(); } }
    ]);
  }

  /* --- Fin de turno --- */

  function vistaFinDeTurno(player) {
    var sueltas = player.hand.filter(function (c) { return S.isCardLoose(player.hand, c); });
    function suelta(c) { return sueltas.indexOf(c) !== -1; }
    titulo('Fin de turno');
    detalle(sueltas.length ? 'Toca las cartas sueltas que quieras vender.' :
      (player.hand.length ? 'Las cartas que te quedan forman pareja: no se venden.' : 'No te quedan cartas.'));
    renderMano(player, {
      usable: suelta,
      precio: function (c) { return suelta(c) ? c.value : 0; },
      alTocar: function (id) {
        var res = S.discardForCoins(game, player.id, id);
        ui.aviso = res.ok ? '' : res.error;
        renderAll();
      }
    });
    acciones([{ texto: 'Terminar turno', lleno: true, ancho: true, fn: function () { S.finishEndOfTurn(game, player.id); renderAll(); } }]);
    if (game.isTutorial) coach(global.VA_COACH.endOfTurnHint(sueltas.length > 0));
  }

  /* --- Monstruo --- */

  function vistaMonstruo(player) {
    var pend = game.pending;
    var rules = D.durationOf(game.durationId);
    var penalty = D.monsterPenalty(pend.monsterId, game.durationId);
    var puede = global.VA_MONSTERS.canFight(game, player.id);
    var roba = D.MONSTERS[pend.monsterId].fleeStealsCard;
    var s = leerSeleccion(player);
    var daga = ui.daga && hayDaga(player);
    var prev = s.at ? preverCombate(player, pend.hp, s.at, daga) : null;

    renderMano(player, { elegir: true, alTocar: alternar });

    if (s.at) {
      cantar(s.at, null);
      detalle(desglose(s.at, player, 'attack', daga) + (prev.win ? ' · <strong>lo vences</strong>' :
        ' · le faltan ' + (pend.hp - prev.damage) + (rules.monsterWounds ? ' y queda herido' : '')));
    } else {
      ui.jugada = '';
      titulo('¡' + escapeHtml(pend.monsterName) + '!');
      detalle(!puede ? 'No tienes cartas de ataque: solo puedes huir.' :
        'Hazle ' + pend.hp + ' de daño o pierdes ' + penalty + ' HP' + (roba ? ' y una carta' : '') + '.' +
        (rules.monsterWounds ? ' Sus heridas se quedan.' : ''));
    }
    var motivos = [];
    if (pend.cofreBoosted) motivos.push('Cofre +5');
    if (player.classId === 'cleptomano') motivos.push('tu clase +4');

    acciones([
      { texto: 'Combatir', icono: 'picas', num: prev ? prev.damage : '', lleno: !!s.at, off: !s.at, foco: 'combatir', ancho: true, fn: function () {
        var snaps = snapshotCards();
        var res = global.VA_MONSTERS.decide(game, player.id, 'fight', idsSel(), daga);
        if (!res.ok) { ui.aviso = res.error; renderAll(); return; }
        fxOrigin = snaps;
        limpiarSeleccion();
        renderAll();
      } },
      botonDaga(player),
      { texto: pend.canFlee ? 'Huir' : 'No puedes huir', num: pend.canFlee ? menos(penalty) : undefined, off: !pend.canFlee, foco: 'huir', ancho: true, fn: function () {
        var res = global.VA_MONSTERS.decide(game, player.id, 'flee', [], false);
        if (!res.ok) ui.aviso = res.error;
        renderAll();
      } },
      motivos.length && !s.at ? 'Vida extra: ' + motivos.join(', ') + '.' : null
    ]);
    if (game.isTutorial) coach(global.VA_COACH.monsterHint(pend, s.cartas.length, puede, rules.monsterWounds, prev));
  }

  /* --- Gusano Suplicante: alimentarlo con cartas de la mano o negarse --- */

  function vistaGusano(player) {
    var W = global.VA_WANDERERS;
    var w = W.stats(game.durationId);
    var elegidas = player.hand.filter(function (c) { return ui.sel[c.id]; });
    var total = W.sumValues(elegidas);
    var posible = W.canFeed(player);
    var room = player.maxHp - player.hp;
    var extra = Math.min(Math.max(0, w.heal - room), W.bonusLeft(game, player));
    var cura = Math.min(room, w.heal);
    var takes = Math.ceil(player.coins * w.coinsTakenPct);
    var bite = Math.max(0, Math.min(w.bite, player.hp - 1));

    var gana = [cura ? '+' + cura + ' HP' : '', extra ? '+' + extra + ' HP máximo' : ''].filter(Boolean).join(' y ');
    titulo('Un gusano te suplica');
    detalle(posible ? 'Dale cartas que sumen ' + w.feedNeed + (gana ? ' y ganas ' + gana : ', aunque ya estás al máximo') + '.' :
      'Tu mano no suma ' + w.feedNeed + ', así que ' + (takes ? 'te quita ' + D.monedas(takes) : 'te muerde') + '.');

    renderMano(player, posible ? { elegir: true, alTocar: alternar } : {});
    acciones([
      posible ? { texto: 'Darle de comer', num: total + '/' + w.feedNeed, lleno: total >= w.feedNeed, off: total < w.feedNeed, foco: 'alimentar', ancho: true, fn: function () {
        var snaps = snapshotCards();
        var res = W.feed(game, player.id, idsSel());
        if (!res.ok) { ui.aviso = res.error; renderAll(); return; }
        fxOrigin = snaps;
        limpiarSeleccion();
        renderAll();
      } } : null,
      { texto: posible ? 'No darle nada' : 'Dejarlo ir', num: takes ? menos(takes) + SPR.svg('moneda') : menos(bite) + '<small>HP</small>', lleno: !posible, foco: 'negarse', ancho: true, fn: function () {
        W.refuse(game, player.id);
        limpiarSeleccion();
        renderAll();
      } }
    ]);
    if (game.isTutorial) coach(global.VA_COACH.wandererHint(posible, total, w.feedNeed, takes, bite));
  }

  /* --- Mercado Negro: cada uno pasa una carta a su izquierda --- */

  function vistaMercado(player) {
    var pend = game.pending;
    var current = S.currentPlayer(game);
    /* Quien tiene el dispositivo ahora: el ultimo que eligio (o quien tiene el turno, al empezar). */
    var holderId = pend.cursor > 0 ? pend.order[pend.cursor - 1] : current.id;
    var revealKey = player.id + ':' + pend.cursor;

    /* Pasar y jugar: antes de mostrar la mano de cada uno, que el dispositivo cambie de manos
       (si no, todos verian las manos de todos). */
    if (player.hand.length > 0 && needsHandOff(player.id, holderId) && ui.mercadoShownFor !== revealKey) {
      titulo('Pásale el dispositivo a ' + escapeHtml(player.name));
      detalle('Mercado Negro: tiene que elegir una carta sin que la vean.');
      renderMano(player, { tapada: true });
      acciones([{ texto: 'Ver mi mano', lleno: true, ancho: true, fn: function () { ui.mercadoShownFor = revealKey; renderAll(); } }]);
      return;
    }

    /* Al terminar el Mercado, si el dispositivo quedo en otras manos, pedir que se devuelva. */
    function despues(res) {
      if (!res.ok) { ui.aviso = res.error; renderAll(); return; }
      var sigue = game.pending && game.pending.type === 'mercado_negro';
      if (!sigue && needsHandOff(current.id, player.id)) ui.returnDeviceTo = current.id;
      limpiarSeleccion();
      renderAll();
    }

    titulo('Mercado Negro');
    if (player.hand.length === 0) {
      detalle(escapeHtml(player.name) + ' no tiene cartas que pasar.');
      renderMano(player);
      acciones([{ texto: 'Continuar', lleno: true, ancho: true, fn: function () { despues(global.VA_EVENTS.skipMercadoPlayer(game, player.id)); } }]);
      return;
    }
    var vecino = vecinoIzquierdo(player);
    var id = idsSel()[0];
    detalle(escapeHtml(player.name) + ', elige una carta para pasársela a ' + escapeHtml(vecino.name) + '.');
    renderMano(player, { elegir: true, alTocar: function (cid) {
      var ya = ui.sel[cid];
      ui.sel = {};
      if (!ya) ui.sel[cid] = true;
      renderAll();
    } });
    acciones([{ texto: 'Pasar la carta', lleno: !!id, off: !id, ancho: true, foco: 'pasar-carta', fn: function () {
      despues(global.VA_EVENTS.pickMercadoCard(game, player.id, id));
    } }]);
    if (game.isTutorial) coach(global.VA_COACH.mercadoHint());
  }

  /* Mismo recorrido que events.js: el siguiente asiento vivo. */
  function vecinoIzquierdo(player) {
    var n = game.order.length;
    var i = game.order.indexOf(player.id);
    for (var k = 1; k < n; k += 1) {
      var c = S.byId(game, game.order[(i + k) % n]);
      if (c.alive) return c;
    }
    return player;
  }

  /* --- Recompensa de AZAZEL --- */

  function vistaAzazel(player) {
    var doble = game.pending.doubled;
    titulo('AZAZEL ha caído');
    detalle(escapeHtml(player.name) + ', elige: más vida para siempre, o botín y artefactos al azar.');
    renderMano(player);
    function elegir(que) { return function () { global.VA_MONSTERS.resolveAzazelChoice(game, player.id, que); renderAll(); }; }
    acciones([
      { texto: 'HP máximo', num: '+' + (doble ? 30 : 15), lleno: true, ancho: true, foco: 'maxhp', fn: elegir('maxhp') },
      { texto: 'Al azar', num: '×' + (doble ? 6 : 3), ancho: true, foco: 'raras', fn: elegir('rare') }
    ]);
    if (game.isTutorial) coach(global.VA_COACH.azazelHint());
  }

  /* --- Tienda: un estante de objetos --- */

  function vistaTienda(player) {
    var shop = global.VA_SHOP;
    var enVenta = Object.keys(D.LOOT).filter(function (id) { return D.LOOT[id].price !== null; });
    var area = $('hand-area');
    area.setAttribute('data-de', 'tienda');
    area.className = '';
    mano.nodos = {};
    var foco = document.activeElement && area.contains(document.activeElement) ? document.activeElement.getAttribute('data-foco') : null;

    function articulo(id, item, impide) {
      var b = el('<button type="button" class="articulo' + (impide ? ' caro' : '') + (ui.articulo === id ? ' elegida' : '') + '" data-foco="art:' + id + '">' +
        SPR.svg(id) + '<span class="coste">' + item.price + SPR.svg('moneda') + '</span></button>');
      b.setAttribute('aria-label', item.name + ', ' + item.price + ' monedas');
      b.addEventListener('click', function () { ui.articulo = ui.articulo === id ? null : id; ui.aviso = ''; renderAll(); });
      return b;
    }
    function porque(id) {
      var item = D.LOOT[id] || D.ARTIFACTS[id];
      if (D.ARTIFACTS[id]) {
        if (player.artifacts.indexOf(id) !== -1) return 'Ya lo llevas.';
        if (item.incompatibleClass === player.classId) return 'Tu clase no puede llevarlo.';
        if (player.artifacts.length >= D.MAX_ARTIFACTS) return 'Ya llevas ' + D.MAX_ARTIFACTS + ' artefactos.';
      }
      if (player.coins < item.price) return (item.price - player.coins === 1 ? 'Te falta ' : 'Te faltan ') + D.monedas(item.price - player.coins) + '.';
      return '';
    }

    var estante = el('<div class="estante"></div>');
    estante.appendChild(el('<div class="rotulo-balda"><h3>Botín</h3>Un solo uso</div>'));
    enVenta.forEach(function (id) { estante.appendChild(articulo(id, D.LOOT[id], porque(id))); });
    estante.appendChild(el('<div class="rotulo-balda"><h3>Artefactos</h3>Para siempre</div>'));
    Object.keys(D.ARTIFACTS).forEach(function (id) { estante.appendChild(articulo(id, D.ARTIFACTS[id], porque(id))); });
    area.innerHTML = '';
    area.appendChild(estante);
    if (foco) {
      var mismo = area.querySelector('[data-foco="' + foco + '"]');
      if (mismo) mismo.focus({ preventScroll: true });
    }

    titulo('Tienda: compra ' + escapeHtml(player.name));
    detalle('');

    var id = ui.articulo;
    var item = id && (D.LOOT[id] || D.ARTIFACTS[id]);
    var no = id ? porque(id) : '';
    var bolsa = player.lootBag.indexOf('bolsa_oro') !== -1;
    acciones([
      item ? el('<h3 class="ancho">' + escapeHtml(item.name) + '</h3>') : 'Toca un objeto para verlo. Llevas ' + player.artifacts.length + ' de ' + D.MAX_ARTIFACTS + ' artefactos.',
      item ? escapeHtml(item.desc) : null,
      item ? { texto: no || 'Comprar', num: no ? undefined : item.price + SPR.svg('moneda'), lleno: !no, off: !!no, ancho: bolsa || !!no, medio: !bolsa && !no, foco: 'comprar', fn: function () {
        var res = D.LOOT[id] ? shop.buyLoot(game, player.id, id) : shop.buyArtifact(game, player.id, id);
        ui.aviso = res.ok ? '' : res.error;
        renderAll();
      } } : null,
      bolsa ? { texto: 'Bolsa de Oro', num: '+20', ancho: !item, medio: !!item, foco: 'bolsa', fn: function () {
        var res = shop.redeemBolsaDeOro(game, player.id);
        ui.aviso = res.ok ? '' : res.error;
        renderAll();
      } } : null,
      { texto: item ? 'Salir' : 'Salir de la Tienda', ancho: !item || (!bolsa && !!no), medio: item && (bolsa || !no), lleno: !item, foco: 'terminar', fn: function () { shop.doneShopping(game, player.id); renderAll(); } }
    ]);
    if (game.isTutorial) coach(global.VA_COACH.shopHint());
  }

  /* --- Final --- */

  function vistaFinal() {
    var winner = game.winnerId ? S.byId(game, game.winnerId) : null;
    var area = $('hand-area');
    titulo(winner ? 'Último en pie' : 'Nadie queda en pie');
    detalle('');
    area.setAttribute('data-de', 'final');
    area.className = '';
    mano.nodos = {};
    area.innerHTML = '<div class="victoria">' + (winner ? SPR.svg('corona') : '') + '<div><p class="gran-titulo">' + (winner ? 'Gana ' + escapeHtml(winner.name) : 'La arena se los quedó a todos') + '</p>' +
      '<p class="nota">' + (winner ? D.CLASSES[winner.classId].name + ', con ' + winner.hp + ' de ' + winner.maxHp + ' HP. ' : '') + 'La partida duró ' + game.round + (game.round === 1 ? ' turno.' : ' turnos.') + '</p></div></div>';
    acciones([{ texto: 'Nueva partida', lleno: true, ancho: true, fn: function () { global.location.reload(); } }]);
  }

  /* ---------------- Animaciones ---------------- */

  function snapshotCards() {
    return Array.prototype.map.call(document.querySelectorAll('#hand-area .card.selected'), function (n) {
      return { rect: n.querySelector('.spr').getBoundingClientRect(), html: n.outerHTML };
    });
  }

  function nextFrame(fn) {
    global.requestAnimationFrame(function () { global.requestAnimationFrame(fn); });
  }

  function lado(playerId) {
    var c = chipEl(playerId);
    return c && c.classList.contains('mira-izq') ? -1 : 1;
  }

  function dice(playerId, texto, ms) {
    var f = figuraEl(playerId);
    if (!f) return;
    var otras = Array.prototype.filter.call(document.querySelectorAll('#friso .player-chip:not(.tapado) .cuerpo, #escena .cuerpo'), function (n) { return n !== f; });
    FX.voz(f.getBoundingClientRect(), lado(playerId), texto, ms, otras.map(function (n) { return n.getBoundingClientRect(); }));
  }

  /* Lleva la vida mostrada de un jugador a la real. `num`: lo que quita (o da) el golpe, que puede
     no ser la diferencia: el boton anuncio ese numero y es el que hay que ver. */
  function applyHp(playerId, num) {
    hpScheduled[playerId] = false;
    var p = S.byId(game, playerId);
    if (!p || !(playerId in shown.hp)) return;
    shown.max[playerId] = p.maxHp;
    moverHp(p, revivira[playerId] ? 0 : p.hp, p.alive, num);
  }

  /* Un paso de la vida mostrada, con su numero y su golpe. Un ataque puede tener varios: el precio
     de la Daga, lo que bebe el Sanguinario, lo que le devuelven. */
  function moverHp(p, hp, vive, num) {
    var playerId = p.id;
    var before = shown.hp[playerId];
    var wasAlive = shown.alive[playerId];
    shown.hp[playerId] = hp;
    shown.alive[playerId] = vive;
    var chip = chipEl(playerId);
    if (!chip) return;

    var delta = hp - before;
    var ghost = chip.querySelector('.hp-bar-ghost');
    var antes = chip.querySelector('.hp-bar-inner').style.getPropertyValue('--n');
    if (delta < 0) ghost.style.setProperty('--n', antes);
    nextFrame(function () {
      var n = pintarHp(chip, p, shown.hp[playerId]);
      global.setTimeout(function () { ghost.style.setProperty('--n', delta < 0 ? n : 0); }, delta < 0 ? 420 : 0);
    });

    var fig = figuraEl(playerId);
    var rect = fig.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    if (delta < 0) {
      FX.floatText(cx, rect.top + rect.height * 0.35, menos(num || delta), 'dmg');
      FX.flash(fig);
      FX.shake(chip.querySelector('.figura'), delta <= -12);
    } else if (delta > 0) {
      if (num !== 0) FX.floatText(cx, rect.top + rect.height * 0.35, '+' + (num || delta), 'heal');
      FX.sparkles(cx, rect.top + rect.height / 2);
    }
    if (wasAlive && !vive) {
      FX.shake($('friso'), true);
      global.setTimeout(function () {
        chip.classList.add('dead');
        dibujar(fig, 'estela');
        FX.pulso(chip, 'cae', 460);
        renderGrietas();
      }, 260);
    } else if (!wasAlive && vive) {
      chip.classList.remove('dead');
      dibujar(fig, p.classId);
    }
  }

  function applyCoins(p) {
    coinScheduled[p.id] = false;
    var before = shown.coins[p.id];
    if (before === undefined || before === p.coins) return;
    shown.coins[p.id] = p.coins;
    var chip = chipEl(p.id);
    if (!chip) return;
    pintarMonedas(chip, p.coins);
    medirClase(chip);
    var r = chip.querySelector('.coin-text').getBoundingClientRect();
    var d = p.coins - before;
    FX.floatText(r.left + r.width / 2, r.top - 4, (d > 0 ? '+' : '−') + Math.abs(d), 'coin');
  }

  /* Jugadores cuyo cambio de HP lo "dispara" el evento en el momento del impacto. */
  function claimsOf(evt) {
    if (evt.type === 'attack') return [evt.targetId, evt.attackerId];
    if (evt.playerId && evt.type !== 'event_card') return [evt.playerId];
    return [];
  }

  /* Las cartas suben a la mano del luchador, que canta la jugada y se lanza hacia delante. */
  function jugada(playerId, snaps, evt, hacia) {
    return FX.subirCartas(snaps, figuraCenter(playerId)).then(function () {
      var fig = figuraEl(playerId);
      if (!fig) return null;
      /* Si el rival le queda a la espalda, se gira para el lance. */
      var dir = hacia && hacia.x < FX.centerOf(fig).x ? -1 : 1;
      fig.style.setProperty('--dir', dir);
      if (dir !== lado(playerId)) FX.pulso(fig, 'fx-giro', 1000);
      if (evt.levelName) dice(playerId, '¡' + evt.levelName.replace(/ \(.*\)$/, '') + '!');
      return FX.wait(260);
    }).then(function () {
      FX.pulso(figuraEl(playerId), 'fx-lance', 300);
      return FX.wait(90);
    });
  }

  /* La Daga cobra su precio al empezar; lo que se bebe el Sanguinario llega con el golpe. */
  function cobraDaga(evt, p) { if (evt.daga) moverHp(p, Math.max(0, shown.hp[p.id] - 4), true); }
  function bebe(evt, p) { if (evt.vamp) moverHp(p, Math.min(p.maxHp, shown.hp[p.id] + evt.vamp), true); }

  function playAttack(evt, snaps) {
    var a = evt.attackerId;
    var t = evt.targetId;
    var quien = S.byId(game, a);
    cobraDaga(evt, quien);
    return jugada(a, snaps, evt, figuraCenter(t)).then(function () {
      return FX.projectile(figuraCenter(a), figuraCenter(t), 'attack');
    }).then(function () {
      var to = figuraCenter(t);
      if (to) FX.burst(to.x, to.y, 'attack', 12);
      applyHp(t, evt.amount);
      bebe(evt, quien);
      if (evt.amount >= 12) FX.shake($('friso'), false);
      if (evt.reflect > 0) {
        return FX.wait(evt.vamp ? 420 : 180).then(function () {
          return FX.projectile(figuraCenter(t), figuraCenter(a), 'reflect', 300);
        }).then(function () {
          var c = figuraCenter(a);
          if (c) FX.burst(c.x, c.y, 'reflect', 8);
          applyHp(a, evt.reflect);
        });
      }
      applyHp(a);
      return null;
    }).then(function () { return FX.wait(320); });
  }

  function playHeal(evt, snaps) {
    var id = evt.playerId;
    return FX.subirCartas(snaps, figuraCenter(id)).then(function () {
      if (evt.levelName) dice(id, '¡' + evt.levelName.replace(/ \(.*\)$/, '') + '!');
      return FX.wait(260);
    }).then(function () {
      applyHp(id);
      return FX.wait(420);
    });
  }

  /* La escena puede haber cambiado de tamano al girar el telefono: siempre se pregunta al DOM. */
  function playMonsterFight(evt, snaps) {
    var m = D.MONSTERS[evt.monsterId];
    var id = evt.playerId;
    var estaba = escena.spec && escena.spec.clave === 'm:' + evt.monsterId + ':' + id;
    var quien = S.byId(game, id);
    ponerEscena(especMonstruo(evt.monsterId, id, evt.hp, estaba ? escena.spec.maxHp : evt.hp));
    return FX.wait(estaba ? 60 : 500).then(function () {
      if (!evt.amount) return null;
      cobraDaga(evt, quien);
      return jugada(id, snaps, evt, actorCenter()).then(function () {
        return FX.projectile(figuraCenter(id), actorCenter(), 'attack');
      }).then(function () {
        var c = actorCenter();
        if (!c) return null;
        FX.burst(c.x, c.y, 'attack', 12);
        FX.flash(document.querySelector('#escena .cuerpo'));
        FX.shake(document.querySelector('#escena .cuerpo'), true);
        FX.floatText(c.x, c.y - 10 * PX.unidades().px, menos(evt.amount), 'dmg');
        escena.spec.hp = Math.max(0, evt.hp - evt.amount);
        rotular(barraMonstruo(escena.spec));
        bebe(evt, quien);
        return FX.wait(620);
      });
    }).then(function () {
      if (evt.win) {
        var c = actorCenter();
        if (c) FX.burst(c.x, c.y, 'attack', 18);
        if (actorEl()) actorEl().classList.add('vencido');
        FX.banner('<span><strong>' + escapeHtml(m.name) + '</strong> ha caído. La Tienda se abre para todos.</span>', 'info');
        return FX.wait(1100).then(quitarEscena);
      }
      return zarpazo(id, D.monsterPenalty(evt.monsterId, game.durationId)).then(function () { return seVa('sale'); });
    });
  }

  /* El visitante deja la escena: el monstruo por donde vino, el gusano bajo tierra. */
  function seVa(clase) {
    if (!actorEl() || FX.reduced()) { quitarEscena(); return null; }
    actorEl().classList.remove('entra', 'brota');
    actorEl().classList.add(clase);
    return FX.wait(380).then(quitarEscena);
  }

  /* El monstruo se abalanza sobre el luchador. */
  function zarpazo(id, num) {
    if (actorEl()) {
      actorEl().classList.remove('entra', 'brota');
      actorEl().style.setProperty('--dir', -lado(id));
    }
    FX.pulso(actorEl(), 'embiste', 420);
    return FX.wait(200).then(function () {
      var to = figuraCenter(id);
      if (to) FX.burst(to.x, to.y, 'attack', 12);
      applyHp(id, num);
      return FX.wait(450);
    });
  }

  function playMonsterFlee(evt) {
    var id = evt.playerId;
    if (!escena.spec || escena.spec.clave !== 'm:' + evt.monsterId + ':' + id) ponerEscena(especMonstruo(evt.monsterId, id));
    if (figuraEl(id)) figuraEl(id).style.setProperty('--dir', lado(id));
    FX.pulso(figuraEl(id), 'huye', 900);
    dice(id, '¡Huye!', 900);
    return FX.wait(320).then(function () {
      return zarpazo(id, D.monsterPenalty(evt.monsterId, game.durationId));
    }).then(function () { return seVa('sale'); });
  }

  /* --- Gusano Suplicante --- */

  function playWandererAppear() {
    FX.shake($('friso'), true);
    return FX.wait(260);
  }

  function playWandererFed(evt, snaps) {
    var id = evt.playerId;
    ponerEscena(especGusano(id, 'pide'));
    return FX.subirCartas(snaps, actorCenter()).then(function () {
      dibujarActor('gusano_feliz');
      rotular('<p>¡Ñam! ¡Gracias!</p>', '<p>¡Gracias!</p>');
      return FX.wait(550);
    }).then(function () {
      if (!evt.healed && !evt.bonus) return null;
      return FX.projectile(actorCenter(), figuraCenter(id), 'heal', 420).then(function () {
        applyHp(id, evt.healed);
        var to = figuraCenter(id);
        if (evt.bonus > 0 && to) FX.floatText(to.x, to.y + 14 * PX.unidades().px, '+' + evt.bonus + ' máx.', 'heal', evt.healed ? 420 : 0);
      });
    }).then(function () { return FX.wait(800); }).then(function () { return seVa('hunde'); });
  }

  function playWandererAngry(evt) {
    var id = evt.playerId;
    var p = S.byId(game, id);
    ponerEscena(especGusano(id, 'furia'));
    rotular('<p>¡Grrr!</p>');
    return FX.wait(450).then(function () {
      if (evt.coinsTaken > 0) {
        return FX.coins(figuraCenter(id), actorCenter(), Math.ceil(evt.coinsTaken / 2)).then(function () {
          applyCoins(p);
          rotular('<p>Se lleva ' + evt.coinsTaken + '</p>' + SPR.svg('moneda'));
        });
      }
      return zarpazo(id);
    }).then(function () { return FX.wait(500); }).then(function () { return seVa('hunde'); });
  }

  /* Primero la vida a cero (si el golpe no la llevo ya) y despues la vuelta. */
  function playRevive(p) {
    var falta = shown.hp[p.id] > 0;
    if (falta) applyHp(p.id);
    return FX.wait(falta ? 700 : 350).then(function () {
      var c = figuraCenter(p.id);
      if (c) FX.burst(c.x, c.y, 'attack', 16);
      FX.banner(SPR.svg('capa') + '<span><strong>Capa del Fénix</strong><small>' + escapeHtml(p.name) + ' vuelve con 12 HP.</small></span>', 'suceso');
      revivira[p.id] = false;
      applyHp(p.id);
      return FX.wait(500);
    });
  }

  function caeBanner(p) {
    FX.banner('<span><strong>' + escapeHtml(p.name) + '</strong> ha caído.</span>', 'info');
  }

  function showEventBanner(evt) {
    var e = D.EVENTS[evt.eventId];
    FX.banner(SPR.svg(evt.eventId) + '<span><strong>' + escapeHtml(e.name) + '</strong><small>' + escapeHtml(e.desc) + '</small></span>', 'suceso', 4200);
  }

  /* Version instantanea: si las jugadas llegan mas rapido de lo que duran las animaciones,
     se aplican los resultados sin vuelos ni esperas para que la pantalla no se quede atras. */
  function playEventFast(evt) {
    if (evt.type === 'revive') revivira[evt.playerId] = false;
    claimsOf(evt).forEach(function (pid) { if (hpScheduled[pid]) applyHp(pid); });
    if (evt.type === 'wanderer_angry' && coinScheduled[evt.playerId]) applyCoins(S.byId(game, evt.playerId));
    if (evt.type === 'death') caeBanner(S.byId(game, evt.playerId));
    else if (evt.type === 'event_card') showEventBanner(evt);
    return Promise.resolve();
  }

  function playEvent(evt, snaps) {
    if (fxPending > 2) return playEventFast(evt);
    var p = evt.playerId ? S.byId(game, evt.playerId) : null;
    switch (evt.type) {
      case 'attack': return playAttack(evt, snaps);
      case 'heal': return playHeal(evt, snaps);
      case 'monster_fight': return playMonsterFight(evt, snaps);
      case 'monster_flee': return playMonsterFlee(evt);
      case 'wanderer_appear': return playWandererAppear(evt);
      case 'wanderer_fed': return playWandererFed(evt, snaps);
      case 'wanderer_angry': return playWandererAngry(evt);
      case 'death':
        if (hpScheduled[evt.playerId]) applyHp(evt.playerId);
        caeBanner(p);
        return FX.wait(700);
      case 'revive': return playRevive(p);
      case 'event_card':
        showEventBanner(evt);
        return FX.wait(200);
      default:
        return Promise.resolve();
    }
  }

  function fxDone() {
    fxPending = Math.max(0, fxPending - 1);
    if (fxPending > 0) return;
    if (renderDeferred) {
      renderDeferred = false;
      renderAll();
    } else {
      renderEscena();
      renderLog();
    }
  }

  /* Consume la cola de eventos visuales del motor y los reproduce en orden. Cualquier error
     de animacion se traga: un efecto nunca debe romper la partida. */
  function processFx() {
    var queue = game.fxQueue || [];
    game.fxQueue = [];
    var origin = fxOrigin;
    fxOrigin = null;

    queue.forEach(function (evt) {
      claimsOf(evt).forEach(function (pid) { hpScheduled[pid] = true; });
      if (evt.type === 'revive') revivira[evt.playerId] = true;
      if (evt.type === 'wanderer_angry' && evt.coinsTaken > 0) coinScheduled[evt.playerId] = true;
    });

    game.players.forEach(function (p) {
      if (!(p.id in shown.hp)) return;
      if (!hpScheduled[p.id] && (shown.hp[p.id] !== p.hp || shown.max[p.id] !== p.maxHp || shown.alive[p.id] !== p.alive)) applyHp(p.id);
      if (!coinScheduled[p.id]) applyCoins(p);
    });

    queue.forEach(function (evt) {
      var evtOrigin = null;
      if (origin && (evt.type === 'attack' || evt.type === 'heal' || evt.type === 'monster_fight' || evt.type === 'wanderer_fed')) {
        evtOrigin = origin;
        origin = null;
      }
      fxPending += 1;
      fxChain = fxChain
        .then(function () { return playEvent(evt, evtOrigin); })
        .catch(function () { return null; })
        .then(function () {
          if (evt.type === 'revive') revivira[evt.playerId] = false;
          claimsOf(evt).forEach(function (pid) { if (hpScheduled[pid]) applyHp(pid); });
          if (evt.type === 'wanderer_angry' && coinScheduled[evt.playerId]) applyCoins(S.byId(game, evt.playerId));
          fxDone();
        });
    });
  }

  /* ---------------- Entrada principal ---------------- */

  function renderAll() {
    renderFriso();
    processFx();
    renderMesa();
    renderEscena();
    renderLog(); /* al final: su alto depende de lo que haya quedado al lado */
    if (game.isTutorial) global.VA_AI.tick(game, renderAll);
  }

  /* Al girar el telefono o cambiar el tamano de la ventana, recolocar sin tocar la partida. */
  PX.alCambiar(function () {
    if (!game || $('game-screen').hidden) return;
    barra.clave = '';
    renderFriso();
    renderMesa();
    reponerEscena();
    renderLog();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape' || !game || !ui.apunta) return;
    if ($('tutorial-root').firstChild || $('compendium-root').firstChild) return;
    ui.apunta = false;
    renderAll();
    var atacar = document.querySelector('[data-foco="atacar"]');
    if (atacar) atacar.focus({ preventScroll: true });
  });

  global.VA_UI = {
    setGame: setGame,
    renderAll: renderAll
  };
})(window);
