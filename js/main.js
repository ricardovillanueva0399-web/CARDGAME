/* Bootstrap: pantalla de preparacion y arranque de partida. */
(function (global) {
  'use strict';

  var D = global.VA_DATA;
  var SPR = global.VA_SPRITES;
  var MIN = 2;
  var MAX = 6;

  var currentGame = null;
  var duracion = D.DEFAULT_DURATION;
  /* Lo elegido para cada puesto. Se conserva al quitar y volver a anadir jugadores. */
  var puestos = Object.keys(D.CLASSES).map(function (id) { return { nombre: '', clase: id }; });
  var cuantos = MIN;
  var elegido = 0;

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- Luchadores ---------------- */

  function opcionesDeClase(actual) {
    return Object.keys(D.CLASSES).map(function (id) {
      return '<option value="' + id + '"' + (id === actual ? ' selected' : '') + '>' + D.CLASSES[id].name + '</option>';
    }).join('');
  }

  function renderPlayerForms() {
    var wrap = $('player-forms');
    wrap.innerHTML = '';
    $('setup-friso').setAttribute('data-n', String(cuantos));
    for (var i = 0; i < cuantos; i += 1) wrap.appendChild(crearFicha(i));
    if (cuantos === 2) {
      /* Dos rivales y un tablero entre ellos. */
      var tablero = document.createElement('div');
      tablero.className = 'prep-tablero';
      tablero.innerHTML = SPR.svg('tablero');
      wrap.insertBefore(tablero, wrap.lastChild);
    }
    colocar();
    $('player-count').textContent = String(cuantos);
    $('menos-jugadores').disabled = cuantos <= MIN;
    $('mas-jugadores').disabled = cuantos >= MAX;
    if (elegido >= cuantos) elegido = cuantos - 1;
    renderFichaDeClase();
  }

  function colocar() {
    var r = global.VA_PIXEL.reparto(cuantos);
    var wrap = $('player-forms');
    wrap.style.setProperty('--cols', r.cols);
    wrap.setAttribute('data-cols', r.cols);
    Array.prototype.forEach.call(wrap.querySelectorAll('.luchador'), function (n, i) {
      n.classList.toggle('mira-izq', r.miraIzq(i));
    });
  }

  function crearFicha(i) {
    var p = puestos[i];
    var n = document.createElement('div');
    n.className = 'luchador player-form-row';
    n.innerHTML =
      '<div class="figura"><button type="button" class="cuerpo" tabindex="-1" aria-hidden="true"></button></div>' +
      '<div class="placa">' +
        '<input type="text" class="name-input" maxlength="16" autocomplete="off" spellcheck="false" ' +
          'placeholder="Jugador ' + (i + 1) + '" aria-label="Nombre del jugador ' + (i + 1) + '" value="' + esc(p.nombre) + '">' +
        '<div class="class-linea">' +
          '<button type="button" class="flecha" data-paso="-1" aria-label="Clase anterior">←</button>' +
          '<select class="class-select" aria-label="Clase del jugador ' + (i + 1) + '">' + opcionesDeClase(p.clase) + '</select>' +
          '<button type="button" class="flecha" data-paso="1" aria-label="Clase siguiente">→</button>' +
        '</div>' +
      '</div>';

    var cuerpo = n.querySelector('.cuerpo');
    var select = n.querySelector('.class-select');
    var nombre = n.querySelector('.name-input');

    function pintar(cambio) {
      cuerpo.innerHTML = SPR.svg(p.clase);
      select.value = p.clase;
      if (cambio) {
        cuerpo.classList.remove('entra');
        void cuerpo.offsetWidth;
        cuerpo.classList.add('entra');
      }
    }
    function elegir() {
      elegido = i;
      renderFichaDeClase();
    }
    function cambiarClase(id) {
      p.clase = id;
      pintar(true);
      elegir();
    }
    function pasar(paso) {
      var ids = Object.keys(D.CLASSES);
      cambiarClase(ids[(ids.indexOf(p.clase) + paso + ids.length) % ids.length]);
    }

    nombre.addEventListener('input', function () { p.nombre = nombre.value; if (elegido === i) renderFichaDeClase(); });
    n.addEventListener('focusin', elegir);
    cuerpo.addEventListener('click', function () { pasar(1); });
    select.addEventListener('change', function () { cambiarClase(select.value); });
    Array.prototype.forEach.call(n.querySelectorAll('.flecha'), function (b) {
      b.addEventListener('click', function () { pasar(parseInt(b.getAttribute('data-paso'), 10)); });
    });
    pintar(false);
    return n;
  }

  /* Que hace la clase del luchador que se esta tocando. */
  function renderFichaDeClase() {
    var p = puestos[elegido];
    var c = D.CLASSES[p.clase];
    Array.prototype.forEach.call(document.querySelectorAll('#player-forms .luchador'), function (n, i) {
      n.classList.toggle('elegido', i === elegido);
    });
    $('class-ficha').innerHTML =
      '<h2>' + esc(c.name) + '</h2>' +
      '<p class="ficha-de"><span>' + esc(p.nombre.trim() || 'Jugador ' + (elegido + 1)) + ' · </span>' + D.classMaxHp(p.clase, duracion) + ' HP</p>' +
      '<p>' + esc(c.summary) + '</p>' +
      '<p class="nota">En contra: ' + esc(c.drawback.charAt(0).toLowerCase() + c.drawback.slice(1)) + '</p>';
  }

  /* ---------------- Ajustes ---------------- */

  function renderDuraciones() {
    var wrap = $('duration-select');
    wrap.innerHTML = Object.keys(D.DURATIONS).map(function (id) {
      return '<label class="tramo"><input type="radio" name="duracion" value="' + id + '"' + (id === duracion ? ' checked' : '') + '>' +
        '<span>' + esc(D.DURATIONS[id].name) + '</span></label>';
    }).join('');
    wrap.addEventListener('change', function (ev) {
      duracion = ev.target.value;
      actualizarDuracion();
    });
  }

  function actualizarDuracion() {
    $('duration-desc').textContent = D.durationOf(duracion).desc;
    renderFichaDeClase();
  }

  function initSetupScreen() {
    var version = document.querySelector('meta[name="va-version"]');
    if (version) $('app-version').textContent = 'v. ' + version.content;

    renderDuraciones();
    renderPlayerForms();
    actualizarDuracion();
    global.VA_PIXEL.alCambiar(colocar);

    $('menos-jugadores').addEventListener('click', function () { cambiarCuantos(-1); });
    $('mas-jugadores').addEventListener('click', function () { cambiarCuantos(1); });
    $('start-game-btn').addEventListener('click', function () {
      startGame(puestos.slice(0, cuantos).map(function (p, i) {
        return { name: p.nombre.trim() || ('Jugador ' + (i + 1)), classId: p.clase };
      }));
    });
    $('start-tutorial-btn').addEventListener('click', startTutorial);
    $('how-to-play-btn').addEventListener('click', function () { global.VA_TUTORIAL.open(duracion); });
    $('compendium-btn').addEventListener('click', function () { global.VA_COMPENDIUM.open(duracion); });
    /* Durante la partida, las dos ayudas se abren por lo que se esta decidiendo. */
    $('how-to-play-btn-game').addEventListener('click', function () {
      global.VA_TUTORIAL.open(currentGame.durationId, vistaActual());
    });
    $('compendium-btn-game').addEventListener('click', function () {
      global.VA_COMPENDIUM.open(currentGame.durationId, {
        monster: 'monstruos', azazel_choice: 'monstruos', wanderer: 'gusano', shop: 'botin', mercado_negro: 'sucesos'
      }[vistaActual()]);
    });
  }

  function vistaActual() { return $('board').getAttribute('data-vista'); }

  function cambiarCuantos(d) {
    cuantos = Math.max(MIN, Math.min(MAX, cuantos + d));
    if (d > 0) elegido = cuantos - 1;
    renderPlayerForms();
  }

  /* ---------------- Arranque ---------------- */

  function startGame(defs, opts) {
    opts = opts || {};
    var game = global.VA_STATE.createGame(defs, { duration: duracion });
    game.isTutorial = !!opts.tutorial;
    currentGame = game;
    global.VA_UI.setGame(game);
    $('setup-screen').hidden = true;
    $('game-screen').hidden = false;
    document.body.classList.add('in-game');
    global.scrollTo(0, 0);
    global.VA_STATE.requestPassDevice(game);
    global.VA_UI.renderAll();
  }

  /* El humano usa el nombre y la clase del primer puesto; la IA, una clase al azar. Se llama Talos,
     como el automata de bronce que guardaba Creta. */
  function startTutorial() {
    var ids = Object.keys(D.CLASSES);
    startGame([
      { name: puestos[0].nombre.trim() || 'Jugador 1', classId: puestos[0].clase },
      { name: 'Talos', classId: ids[Math.floor(Math.random() * ids.length)], isAI: true }
    ], { tutorial: true });
  }

  /* App agregada a la pantalla de inicio del iPhone (Safari la marca con navigator.standalone):
     ahi el juego se muestra solo en horizontal, como lo haria la app nativa. */
  if (global.navigator && global.navigator.standalone) document.documentElement.classList.add('standalone');

  /*
   * Version publicada mas nueva que la cargada: GitHub Pages y Safari guardan index.html unos
   * minutos, y un index.html viejo puede terminar cargando CSS/JS nuevos (o al reves). Al abrir,
   * se pregunta al servidor por su index.html y, si trae otra version, se recarga UNA vez (nunca
   * con una partida empezada). Sin conexion o abriendo el archivo local, no hace nada.
   */
  function checkForNewerVersion() {
    var meta = document.querySelector('meta[name="va-version"]');
    if (!meta || !global.fetch || !/^https?:$/.test(global.location.protocol)) return;
    var mine = meta.content;
    global.fetch('index.html', { cache: 'no-cache' }).then(function (res) {
      return res.ok ? res.text() : '';
    }).then(function (html) {
      var m = /<meta name="va-version" content="([^"]+)"/.exec(html);
      if (!m || m[1] === mine || currentGame) return;
      var key = 'va-reloaded-for';
      try {
        if (global.sessionStorage.getItem(key) === m[1]) return;
        global.sessionStorage.setItem(key, m[1]);
      } catch (e) { return; }
      global.location.reload();
    }).catch(function () { /* sin conexion: seguir con lo que hay */ });
  }

  document.addEventListener('DOMContentLoaded', initSetupScreen);
  document.addEventListener('DOMContentLoaded', checkForNewerVersion);
})(window);
