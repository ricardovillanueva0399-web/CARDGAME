/* Efectos visuales. Se dibujan en una capa fija (#fx-layer) aparte del tablero, asi sobreviven a
   los re-renderizados de la interfaz. Sin logica de juego.

   Mismo material que el resto: jabalinas, esquirlas de barniz, letras pintadas que salen de la
   boca de quien habla. Los movimientos van a saltos (pocos fotogramas) como la animacion pixel. */
(function (global) {
  'use strict';

  var doc = global.document;
  function SPR() { return global.VA_SPRITES; }
  function px() { return global.VA_PIXEL.unidades().px; }

  function reduced() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function layer() {
    var l = doc.getElementById('fx-layer');
    if (!l) {
      l = doc.createElement('div');
      l.id = 'fx-layer';
      l.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(l);
    }
    return l;
  }

  function wait(ms) {
    var t = reduced() ? Math.round(ms * 0.3) : ms;
    return new Promise(function (resolve) { global.setTimeout(resolve, t); });
  }

  function centerOf(elm) {
    var r = elm.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function spawn(className, x, y, html) {
    var n = doc.createElement('div');
    n.className = className;
    n.style.left = Math.round(x) + 'px';
    n.style.top = Math.round(y) + 'px';
    if (html !== undefined) n.innerHTML = html;
    layer().appendChild(n);
    return n;
  }

  function removeLater(n, ms) {
    global.setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, ms);
  }

  function canAnimate(n) { return !reduced() && typeof n.animate === 'function'; }

  /* Numero que sube y se va: dano, curacion, monedas. */
  function floatText(x, y, text, kind, delay) {
    global.setTimeout(function () {
      var n = spawn('fx-num fx-' + kind, x, y);
      n.textContent = text;
      if (kind === 'coin') n.insertAdjacentHTML('beforeend', SPR().svg('moneda'));
      removeLater(n, reduced() ? 1400 : 1150);
    }, delay || 0);
  }

  /* Puntos de una parabola entre dos lugares, con el angulo de vuelo en cada uno. */
  function arco(from, to, alto, pasos) {
    var pts = [];
    for (var i = 0; i <= pasos; i += 1) {
      var t = i / pasos;
      pts.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - alto * 4 * t * (1 - t) });
    }
    return pts.map(function (p, i) {
      var a = pts[Math.max(0, i - 1)];
      var b = pts[Math.min(pasos, i + 1)];
      return { x: p.x, y: p.y, giro: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
    });
  }

  function volar(n, pts, duration, delay, gira) {
    return new Promise(function (resolve) {
      var anim = n.animate(pts.map(function (p) {
        return { transform: 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px) translate(-50%,-50%)' + (gira ? ' rotate(' + p.giro + 'deg)' : '') };
      }), { duration: duration, delay: delay || 0, easing: 'linear', fill: 'both' });
      var hecho = false;
      function fin() {
        if (hecho) return;
        hecho = true;
        if (n.parentNode) n.parentNode.removeChild(n);
        resolve();
      }
      anim.onfinish = fin;
      global.setTimeout(fin, duration + (delay || 0) + 150);
    });
  }

  /* Jabalina (ataque, reflejo) o corazones (curacion) de un punto a otro. Resuelve al llegar. */
  function projectile(from, to, kind, duration) {
    if (!from || !to || reduced()) return Promise.resolve();
    var dist = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
    if (kind === 'heal') {
      var idas = [];
      for (var i = 0; i < 5; i += 1) {
        var c = spawn('fx-vuela', 0, 0, SPR().svg('corazones'));
        var d = { x: from.x + (Math.random() - 0.5) * 24 * px(), y: from.y + (Math.random() - 0.5) * 10 * px() };
        idas.push(volar(c, arco(d, to, 14 * px(), 8), duration || 360, i * 60, false));
      }
      return Promise.all(idas);
    }
    var j = spawn('fx-vuela', 0, 0, SPR().svg('jabalina'));
    return volar(j, arco(from, to, Math.min(16 * px(), dist * 0.12), 10), duration || 340, 0, true);
  }

  /* Esquirlas cuadradas de barniz que saltan del golpe. */
  function burst(x, y, kind, count) {
    if (reduced()) return;
    count = count || 10;
    for (var i = 0; i < count; i += 1) {
      var p = spawn('fx-esquirla fx-e' + (i % 3) + ' fx-' + kind, x, y);
      if (!canAnimate(p)) { p.remove(); continue; }
      var a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      var d = (10 + Math.random() * 16) * px();
      var dx = Math.cos(a) * d;
      var dy = Math.sin(a) * d * 0.7;
      p.animate([
        { transform: 'translate(0,0)', opacity: 1 },
        { transform: 'translate(' + Math.round(dx * 0.7) + 'px,' + Math.round(dy - 5 * px()) + 'px)', opacity: 1, offset: 0.4 },
        { transform: 'translate(' + Math.round(dx) + 'px,' + Math.round(dy + 16 * px()) + 'px)', opacity: 1, offset: 0.98 },
        { transform: 'translate(' + Math.round(dx) + 'px,' + Math.round(dy + 16 * px()) + 'px)', opacity: 0 }
      ], { duration: 520 + Math.random() * 160, easing: 'steps(8)', fill: 'forwards' });
      removeLater(p, 760);
    }
  }

  /* Corazones que suben alrededor de quien se cura. */
  function sparkles(x, y) {
    if (reduced()) return;
    for (var i = 0; i < 6; i += 1) {
      var s = spawn('fx-vuela', x + (Math.random() - 0.5) * 44 * px(), y + (Math.random() - 0.2) * 20 * px(), SPR().svg('corazones'));
      if (!canAnimate(s)) { s.remove(); continue; }
      s.animate([
        { transform: 'translate(-50%,-50%)', opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: 'translate(-50%,-50%) translateY(' + (-26 * px()) + 'px)', opacity: 1, offset: 0.9 },
        { transform: 'translate(-50%,-50%) translateY(' + (-28 * px()) + 'px)', opacity: 0 }
      ], { duration: 700 + Math.random() * 240, delay: i * 60, easing: 'steps(9)', fill: 'both' });
      removeLater(s, 1400);
    }
  }

  /* Reinicia una animacion CSS puesta como clase. */
  function pulso(elm, clase, ms) {
    if (!elm) return;
    elm.classList.remove(clase);
    void elm.offsetWidth;
    elm.classList.add(clase);
    global.setTimeout(function () { elm.classList.remove(clase); }, ms);
  }

  function shake(elm, big) { if (!reduced()) pulso(elm, big ? 'fx-tiembla-mucho' : 'fx-tiembla', 420); }

  /* La figura se queda en marfil un instante: el golpe. */
  function flash(elm) { pulso(elm, 'fx-golpe', reduced() ? 160 : 260); }

  /* Cartel colgado de la cenefa. Se apilan si hay varios. */
  function banner(html, kind, ms) {
    ms = ms || 2600;
    var host = doc.getElementById('fx-carteles');
    if (!host) {
      host = doc.createElement('div');
      host.id = 'fx-carteles';
      layer().appendChild(host);
    }
    var b = doc.createElement('div');
    b.className = 'fx-cartel fx-' + (kind || 'info');
    b.innerHTML = html;
    b.style.animationDuration = ms + 'ms';
    host.appendChild(b);
    removeLater(b, ms + 40);
  }

  /*
   * Palabra que sale de la boca de una figura, letra a letra: en el anfora de Exequias, Aquiles y
   * Ayax cantan asi lo que han sacado en los dados. `rect` es el de la figura; lado 1 = mira a la
   * derecha, -1 = a la izquierda. Si al lado pisaria a otra figura (`otras`), va sobre su cabeza.
   */
  function voz(rect, lado, texto, ms, otras) {
    ms = ms || 1300;
    var n = spawn('fx-voz' + (lado < 0 ? ' fx-voz-izq' : ''), 0, 0);
    n.textContent = texto;
    n.style.setProperty('--letras', texto.length);
    var ancho = n.offsetWidth;
    var y = rect.top + px();
    var x = lado > 0 ? rect.right - 4 * px() : rect.left + 4 * px() - ancho;
    var pisa = (otras || []).some(function (o) {
      return x < o.right - px() && x + ancho > o.left + px() && y < o.bottom && y + n.offsetHeight > o.top;
    });
    if (pisa) {
      x = rect.left + (rect.width - ancho) / 2;
      y = Math.max(px(), rect.top - n.offsetHeight - 2 * px());
    }
    x = Math.max(3 * px(), Math.min(global.innerWidth - ancho - 3 * px(), x));
    n.style.left = Math.round(x) + 'px';
    n.style.top = Math.round(y) + 'px';
    removeLater(n, ms);
    return n;
  }

  /*
   * Las cartas jugadas suben de la mano a quien las juega.
   * snapshots: [{ rect, html }] capturados ANTES de re-renderizar (en ese momento las cartas
   * reales ya no existen en la mano). Resuelve cuando llegan.
   */
  function subirCartas(snapshots, to) {
    if (!snapshots || !snapshots.length || !to || reduced()) return Promise.resolve(to);
    var duration = 300;
    snapshots.forEach(function (s, i) {
      var n = spawn('fx-carta', s.rect.left, s.rect.top, s.html);
      n.firstElementChild.className = 'card' + (/\bred\b/.test(n.firstElementChild.className) ? ' red' : '');
      n.firstElementChild.style.margin = '0';
      if (!canAnimate(n)) { n.remove(); return; }
      var dx = to.x - (s.rect.left + s.rect.width / 2);
      var dy = to.y - (s.rect.top + s.rect.height / 2);
      n.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: 'translate(' + dx * 0.12 + 'px,' + (-12 * px()) + 'px) scale(1)', opacity: 1, offset: 0.3 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.3)', opacity: 1, offset: 0.95 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.3)', opacity: 0 }
      ], { duration: duration, delay: i * 45, easing: 'steps(9)', fill: 'both' });
      removeLater(n, duration + i * 45 + 30);
    });
    return wait(duration + snapshots.length * 45).then(function () { return to; });
  }

  /* Monedas que saltan de un punto a otro, una detras de otra. */
  function coins(from, to, count) {
    if (!from || !to || reduced()) return Promise.resolve();
    count = Math.max(1, Math.min(count || 1, 9));
    var idas = [];
    for (var i = 0; i < count; i += 1) {
      var c = spawn('fx-vuela', 0, 0, SPR().svg('moneda'));
      idas.push(volar(c, arco(from, to, (22 + Math.random() * 14) * px(), 9), 460, i * 70, false));
    }
    return Promise.all(idas);
  }

  /*
   * Grieta que baja por el friso cuando cae un luchador. Camino al azar pero fijo para cada
   * semilla: al redibujar (o girar el telefono) sale la misma.
   */
  function grieta(semilla, x0, y0, y1, w, h) {
    var s = (semilla * 7919 + 13) % 2147483647;
    function azar() { s = (s * 48271) % 2147483647; return s / 2147483647; }
    var d = '';
    /* sesgo > 0: tira a la derecha; < 0, a la izquierda. Una rama se abre hacia el lado contrario
       y el tronco se aparta de ella, asi no vuelven a juntarse. */
    function tramo(x, y, sesgo, largo, esRama) {
      var desde = y;
      while (y - desde < largo && y < y1) {
        /* Sin alejarse demasiado de su columna. */
        if (!esRama && Math.abs(x - x0) > 14) sesgo = x > x0 ? -0.35 : 0.35;
        var baja = 1 + Math.floor(azar() * 3);
        d += 'M' + x + ' ' + y + 'h1v' + baja + 'h-1z';
        y += baja;
        var lado = azar() < 0.5 + sesgo ? 1 : -1;
        var corre = Math.floor(azar() * 3);
        if (corre) {
          d += 'M' + (lado > 0 ? x : x - corre) + ' ' + y + 'h' + (corre + 1) + 'v1h-' + (corre + 1) + 'z';
          x += lado * corre;
          y += 1;
        }
        if (!esRama && y - desde > 14 && azar() < 0.12) {
          var abre = sesgo > 0 ? -1 : 1;
          tramo(x + abre, y, abre * 0.45, 7 + azar() * 12, true);
          sesgo = -abre * 0.3;
        }
      }
    }
    tramo(x0, y0, (azar() - 0.5) * 0.3, y1 - y0, false);
    return '<svg class="grieta" viewBox="0 0 ' + w + ' ' + h + '" style="--w:' + w + ';--h:' + h + '" shape-rendering="crispEdges"><path d="' + d + '"/></svg>';
  }

  global.VA_FX = {
    reduced: reduced,
    wait: wait,
    centerOf: centerOf,
    floatText: floatText,
    projectile: projectile,
    burst: burst,
    sparkles: sparkles,
    shake: shake,
    flash: flash,
    pulso: pulso,
    banner: banner,
    voz: voz,
    subirCartas: subirCartas,
    coins: coins,
    grieta: grieta
  };
})(window);
