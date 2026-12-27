# The Volatile Arena

Implementación web (HTML/CSS/JS puro, sin dependencias ni build) del juego de cartas
descrito en *THE VOLATILE ARENA — Marco de Diseño v3.3*. Roguelite competitivo local,
pasar y jugar, para 2 a 6 jugadores en un mismo dispositivo.

## Cómo jugarlo

No requiere instalación. Al ser módulos `<script>` normales (no ES modules), puede
abrirse `index.html` directamente en el navegador, o servirse con cualquier servidor
estático, por ejemplo:

```
python3 -m http.server 8000
```

y abrir `http://localhost:8000/`.

## Estructura

```
index.html          Punto de entrada
style.css           Estilos (cerámica griega de figuras negras, en pixel art)
fonts/              Las dos tipografías del juego, dibujadas para él (ver "Estilo visual")
js/data.js           Tablas estáticas: clases, monstruos, sucesos, botín, artefactos
js/deck.js            Construcción y barajado del mazo personal de cada jugador
js/hands.js           Evaluador de manos (Carta Suelta → Quinta)
js/combat.js          Orden de resolución de daño/curación
js/events.js          Efectos de las 6 cartas de Suceso
js/monsters.js        Encuentros con los 3 Monstruos de Emboscada
js/shop.js            Tienda de la Arena
js/wanderers.js       Criaturas errantes (Gusano Suplicante)
js/state.js           Motor de turnos y estado de partida
js/tutorial.js         Reglas, en 11 lecciones ilustradas
js/compendium.js       Compendio: referencia de clases, monstruos, jugadas, sucesos, botín, artefactos y partida
js/coach.js            Textos de pista de la práctica contra la IA
js/ai.js               IA que juega turnos completos en la práctica
js/sprites.js          Todos los dibujos, como texto: cada carácter es un píxel
js/pixel.js            Tamaño del píxel según la pantalla y piezas comunes (friso, cartas, hojas)
js/fx.js               Efectos visuales (jabalinas, números, esquirlas, carteles)
js/ui.js              Renderizado e interacción con el DOM
js/main.js            Pantalla de configuración y arranque
tools/set-version.sh  Cambia la versión publicada (ver "Publicación y caché")
tools/fuentes/        Las letras como texto y el programa que las convierte en .woff2
manifest.webmanifest  Datos de la app instalable (nombre, íconos, horizontal)
icons/                Íconos de la app (PNG)
```

## Compendio y Reglas

Los dos botones están en la preparación y durante toda la partida. Se abren como hojas a
pantalla completa, sin cerrar la decisión en curso:

- **Reglas** (`js/tutorial.js`): once lecciones cortas, con índice, para aprender desde cero.
- **Compendio** (`js/compendium.js`): la referencia, en siete secciones: Clases, Monstruos,
  Jugadas, Sucesos, Botín, Artefactos y Partida (duraciones, turno, Monedas, Tienda y orden
  de cálculo del daño).

Durante la partida se abren por lo que se está decidiendo: ante un monstruo, por Monstruos;
en la Tienda, por la Tienda y el Botín; en el Mercado Negro, por Sucesos; con el Gusano, por
el Gusano.

- Los números (HP, penalizaciones, rangos de cada jugada, precios) se leen de `js/data.js` y
  se ajustan a la duración elegida, así que no pueden desincronizarse de las reglas.
- Los textos describen lo que hace esta implementación, que en algunos puntos difiere del
  documento de diseño (ver la lista de decisiones más abajo). Por ejemplo, avisa que la
  Calculadora Cuántica no aporta nada porque el daño exacto ya se muestra siempre.
- Con teclado: las flechas pasan de lección o de sección y Escape cierra.

## Estilo visual: cerámica griega de figuras negras

La referencia es la cerámica ática de figuras negras (siglo VI a. C.), sobre todo el ánfora
de Exequias en la que Aquiles y Áyax juegan una partida en pleno asedio de Troya. Es arte
plano, de siluetas y muy pocos colores: encaja con el pixel art y con el tema del juego.

- **La mesa es una vasija.** Arriba, la arcilla: el friso con los luchadores, sus vidas y lo
  que aparezca (monstruo, gusano, mercader). Es lo que ve todo el mundo. Abajo, el barniz
  negro: tu mano, tus objetos y los botones. Las decisiones no abren ventanas: ocurren en el
  friso y los botones salen siempre en el mismo sitio.
- **Cuatro colores**, los de la técnica: arcilla (`--barro`), barniz negro (`--negro`), marfil
  (`--marfil`) y púrpura (`--purpura`), más los tonos apagados para texto secundario. El
  marfil se reserva para lo que importa ahora; el púrpura, para sangre, corazones y diamantes.
- **Dibujos propios** en `js/sprites.js`: 58 rejillas de texto donde cada carácter es un
  píxel (`#` figura, `o` marfil, `r` púrpura, `.` transparente). No hay emoji ni imágenes
  externas. Las incisiones no se pintan: dejan ver el fondo, como en las vasijas, y por eso la
  misma figura sirve sobre arcilla y sobre negro. Para retocar una basta con editar su texto.
- **Un solo tamaño de píxel.** `js/pixel.js` calcula dos unidades según la pantalla, siempre en
  píxeles enteros del dispositivo: `--px` (dibujos, marcos, cartas) y `--tx` (letra). Todo se
  mide con ellas, así que nada sale borroso ni con píxeles de tamaños mezclados.
- **Tipografías propias**: *Arena Texto* y *Arena Título*, de trazo grueso y con tildes, ñ, ¿ y
  ¡. Se dibujan en `tools/fuentes/*.txt` y se generan con `tools/fuentes/construir.py`.
- **Cartas**: el marco de cada palo lleva cortes distintos (*la pinta* de la baraja española),
  para distinguir los palos sin depender del color.
- El icono de la app es un *tondo*, la escena redonda del fondo de las copas griegas.

## Teléfonos y otras pantallas

- **Horizontal**: la partida entera cabe en una pantalla, sin desplazar la página: friso arriba
  y, debajo, crónica, mano y botones. En los teléfonos más pequeños la crónica se recorta o
  se oculta para que la mano y los botones no pierdan tamaño.
- **Vertical, tableta y escritorio**: el mismo diseño, repartido de otra forma. Con 4 o más
  jugadores en vertical, el friso pasa a dos filas. Una ventana de escritorio casi cuadrada
  (media pantalla de un portátil) usa el reparto vertical.
- **Escala**: `js/pixel.js` elige el dibujo más grande con el que la partida entera cabe en la
  ventana, descontados la barra del navegador y los márgenes del teléfono. Sus cuentas
  (`cabeAmplio`, `cabeCompacto`) salen de medir todas las escenas del juego: si cambia el
  reparto de la mesa, hay que volver a medir.
- **Muesca / isla dinámica**: `viewport-fit=cover` + `env(safe-area-inset-*)`, para que nada
  quede debajo de la muesca ni de la barra de inicio.
- **Táctil**: sin zoom por doble toque, sin el "hover pegado" de las cartas y sin que Safari
  agrande el texto al girar el teléfono.
- **Teclado**: toda la partida se puede jugar con Tab, Espacio, Enter y Escape. El foco se
  marca solo a quien usa el teclado.
- **Instalable (PWA)**: `manifest.webmanifest`, íconos en `icons/` y metas de Apple. En el
  iPhone: Safari → Compartir → "Agregar a inicio". Abierta así, en vertical muestra "Gira el
  teléfono" (en el navegador normal el vertical sigue funcionando).

Límites conocidos (sin verificar en un iPhone real; probado con emulación de tamaños de
pantalla en Chromium, no con el motor de Safari):

- En pantallas de 568 × 320 (iPhone 5 y SE de primera generación) alguna vista necesita
  desplazarse unos píxeles.
- Hasta donde sé, Safari no deja que una página web bloquee la orientación, y es probable que
  ignore `"orientation": "landscape"` del manifest; por eso el aviso de girar.
- No hay modo sin conexión (service worker): la app instalada necesita internet para abrir. Se
  dejó afuera a propósito para no servir versiones viejas tras cada despliegue.
- Para una app nativa en el App Store, el camino previsto es envolver esta misma web con
  Capacitor; compilarla requiere una Mac con Xcode y publicarla, una cuenta del Apple
  Developer Program. En la app nativa la orientación sí se puede fijar en horizontal.

## Animaciones

- Al elegir cartas que forman una jugada, se dice su nombre y el daño exacto antes de atacar.
- Al atacar, las cartas suben de la mano al luchador, que grita la jugada —la palabra le sale
  de la boca, letra a letra, como en el ánfora de Exequias— y lanza una jabalina. El daño se
  ve al impactar, no antes: número, esquirlas de barniz y la barra de vida que baja dejando
  marcado el tramo perdido.
- La curación, el reflejo (Espejo / Espejo Roto), las monedas, los Sucesos y los combates
  contra monstruos tienen su propio efecto. Al caer un luchador, el friso se agrieta donde
  estaba y queda su estela.
- Los movimientos van a saltos de pocos fotogramas, como la animación pixel.
- Cómo encaja con el resto: el motor solo agrega eventos a `game.fxQueue` (sin afectar las
  reglas) y la interfaz los reproduce en orden sobre una capa aparte, mostrando la vida, las
  monedas y la crónica "anteriores" hasta el momento del impacto. Si las jugadas llegan más
  rápido que las animaciones, las pendientes se aplican al instante para no atrasarse.
- Con "reducir movimiento" activado en el sistema operativo, los avisos se mantienen pero
  sin desplazamientos ni sacudidas.

## Criaturas errantes: el Gusano Suplicante

**Agregado propio, no está en el Marco de Diseño v3.3.** Un enemigo que no se combate:
plantea un dilema.

- **Cuándo aparece:** no es una carta. Al terminar de robar la mano de inicio de turno
  hay un 8% de probabilidad de que salga de la tierra (nunca durante la primera vuelta
  de la mesa, ni en los robos extra de Transfusión Prohibida).
- **Alimentarlo:** el jugador elige cartas de su mano cuyos valores sumen al menos 8;
  esas cartas se descartan. Cura +20 HP; la curación que no quepa (por tener la vida
  casi llena) se convierte en HP máximo permanente, hasta +10 **en toda la partida** por
  jugador. Es una curación fija: no la modifican pasivas de clase como la del Taumaturgo.
  (Antes el tope era por encuentro y la vida máxima podía crecer sin límite: en
  simulaciones IA contra IA, partidas que sin el gusano terminaban siempre quedaban sin
  terminar.)
- **Negarse, o no poder alimentarlo:** se enoja y se lleva el 80% de las monedas
  (redondeando hacia arriba). Si el jugador no tiene ninguna, le muerde: −6 HP, sin
  bajar nunca de 1 HP (el gusano no elimina a nadie).
- La IA lo alimenta con la combinación de cartas de menor valor que alcance (prefiriendo
  no romper parejas) si eso le da vida o vida máxima, o si negarse le costaría monedas;
  si no le alcanza, o no gana nada y no tiene monedas, se niega.
- Los números de arriba son los de la duración Rápida. En Normal y Larga la curación,
  el tope de HP máximo y la mordida se multiplican igual que la vida de las clases
  (×1.5 y ×2: +30/+15/−9 y +40/+20/−12), para que pesen lo mismo en proporción; la
  comida necesaria y el 80% de monedas no cambian. El Compendio (sección Monstruos)
  muestra los valores de la duración elegida.
- Todos los números base están en `WANDERERS.gusano` dentro de `js/data.js`, para poder
  ajustar el balance sin tocar la lógica.
- Dibujo: tres estados sobre la misma rejilla (`gusano_pide`, `gusano_feliz` y
  `gusano_furia` en `js/sprites.js`).

## Practicar contra la IA

Desde la pantalla de preparación, el botón **"Practicar contra la IA"** arranca una partida
de 2 jugadores con el nombre y la clase del Jugador 1: tú contra Talos, una IA con una clase
aleatoria.

- La IA (`js/ai.js`) juega turnos completos por su cuenta: elige atacar o curarse
  segun su HP, forma la mejor combinación simple que tenga en mano (el grupo de
  cartas del mismo valor más grande), decide si combatir o huir de un monstruo
  comparando el daño estimado contra su HP, compra artefactos útiles en la Tienda (no
  compra Botín porque no lo activa), y responde a Mercado Negro, al Gusano y a la
  elección de AZAZEL. Lo que le pasa se ve, pero sin botones: el jugador humano no
  puede decidir por ella. No es una IA óptima: usa una heurística
  simple pensada para ser un rival razonable de práctica, no para jugar perfecto.
- Mientras es tu turno, unas pistas (`js/coach.js`) te van diciendo qué hacer
  a continuación — no es un guion fijo con cartas concretas (el mazo es aleatorio en
  cada partida), sino un mensaje que se recalcula según tu mano y la fase actual:
  qué botón pulsar, cuándo elegir objetivo, qué hacer ante un monstruo o en la
  Tienda, etc.
- La pantalla de "pasa el dispositivo" se salta automáticamente en este modo (solo
  hay un humano jugando, no hace falta ocultar la pantalla entre turnos).

## Duración de la partida y monstruos

En la preparación hay un selector **Duración** (también aplica a la práctica contra la IA). "Rápida"
son las reglas originales v3.3 sin tocar; "Normal" (por defecto) y "Larga" cambian el HP y
cómo funcionan los monstruos:

| | Rápida (original) | **Normal** | Larga |
|---|---|---|---|
| HP de las clases | 25 / 40 | 38 / 60 | 50 / 80 |
| HP de Ladrón / Sombra / AZAZEL | 12 / 30 / 45 | 6 / 15 / 23 | 6 / 15 / 23 |
| Huir o perder contra ellos | -5 / -15 / -28 HP | -3 / -8 / -14 HP | -3 / -8 / -14 HP |
| El monstruo te espera a que completes la mano | no | sí | sí |
| El daño que le haces se queda (vuelve herido al mazo) | no | sí | sí |
| Turnos por jugador, 1 vs 1 (mediana) | 2,5 | 7,0 | 8,5 |
| Turnos por jugador, 4 jugadores (mediana) | 3,8 | 7,5 | 10,3 |

Por qué. Simulando miles de partidas IA contra IA con las reglas originales:

- Una partida 1 vs 1 duraba una mediana de 2,5 turnos por jugador y casi dos tercios del HP
  perdido venía de penalizaciones de monstruo.
- Al monstruo se lo enfrentaba con la mano que hubiera en el momento de robarlo: 2,2 cartas
  de media, y en ~35% de los encuentros ninguna carta de ataque. La probabilidad de poder
  ganarle era 1,3% al Ladrón, ~0% a la Sombra y 0% a AZAZEL (con 4 cartas como máximo, sus
  45 HP son inalcanzables sin la Daga de Sacrificio). "Combatir" era una opción falsa.

Con las reglas de Normal, se enfrenta al monstruo con 5 cartas y en ese combate se le puede
ganar al Ladrón ~32% de las veces, a la Sombra ~13% y a AZAZEL ~5%; como el daño se
acumula, los jefes se vencen en 2–3 combates. Aun así AZAZEL sigue siendo raro de matar
(~7% de las partidas 1 vs 1 en Normal, ~17% en Larga) y los monstruos siguen siendo la
principal fuente de daño.

Las cifras salen de simulaciones (1000 partidas de 2 jugadores y 400 de 4 por duración):
son una estimación, no una garantía. La IA ataca a los rivales de forma sencilla (solo
grupos del mismo valor), así que entre personas las partidas probablemente sean algo más
cortas.

No se escalan el HP de la Capa del Fénix (12), el premio de AZAZEL (+15 HP máximo), los
costes de la Daga (4 HP) y la Transfusión (6 HP) ni la pérdida del Sanguinario (1 HP por
turno). Probé también que los monstruos no pudieran eliminar a nadie, pero sin ese "reloj"
aparecían partidas que no terminaban nunca, así que se descartó.

Caso límite conocido: en Normal y Larga los monstruos derrotados salen del mazo. En ~0,15%
de las partidas de 4 IA en Larga, los jugadores que quedan ya no tienen monstruos ni cartas
de ataque suficientes y la partida se alarga sin fin (se curan más de lo que se dañan).

## Decisiones de diseño donde el documento original era ambiguo o incompleto

El documento describe el sistema de reglas con detalle, pero deja varios puntos sin
especificar del todo. Estas son las interpretaciones adoptadas, para que quede claro
qué es regla original y qué es una decisión de implementación:

- **Monstruos dentro del mazo personal**: el documento dice "56 cartas por jugador"
  pero también que "los 3 monstruos se mezclan en el mazo al inicio de la partida" y
  que al huir se reinsertan "en cualquier posición del mazo, incluyendo el de un
  rival". Se implementó así: cada mazo personal tiene 59 cartas físicas (56 + 3
  monstruos); "56" se usa como el tamaño del mazo de juego base, sin contar el
  subsistema de monstruos (así aparece también en la tabla de componentes).
- **Cartas de Material** (Acero, Vidrio, Piedra, Cuarzo): el documento no dice de
  dónde se obtienen (no están en el catálogo de la Tienda ni como recompensa de
  monstruo). Para no inventar una mecánica de obtención, **no están implementadas
  en esta versión**; el paso 2 del orden de resolución queda como no-op, listo para
  añadirlas si se define su origen.
- **Reloj de Arena** ("ignora el daño de un monstruo una vez cada 3 turnos"): se vendía en
  la Tienda pero no tenía efecto. Ahora anula el HP que quitaría huir o perder contra un
  monstruo (el Ladrón igual roba la carta) y vuelve a estar disponible 3 turnos propios
  después de usarse.
- **Cleptómano contra monstruos**: su desventaja ("los monstruos tienen +4 HP contra él")
  aparecía en la interfaz pero no estaba aplicada; ahora sí, en todas las duraciones.
- **Mazo sin cartas jugables**: las cartas pasan de un mazo a otro (Mercado Negro, Ladrón,
  Cleptómano) y un mazo puede quedarse solo con Sucesos. Tras una vuelta entera al mazo sin
  conseguir una carta jugable, el robo se detiene (antes podía quedarse robando Sucesos
  para siempre y colgar la página).
- **Combate contra monstruos**: la tabla de "mínimo para combatir" (p. ej. "Poker+"
  contra Sombra del Vacío, 30 HP) es inconsistente con los rangos de daño reales (un
  Poker de valor 1 da 29, menos de 30). Se implementó la regla textual explícita de
  la sección 7 ("si daño ≥ HP del monstruo, muere") como comparación numérica exacta,
  no como filtro por rango de mano.
- **Llamada de la Caza con mano vacía o sin cartas atacables**: puede ocurrir a mitad
  del robo de turno. Como no se puede huir y no habría ninguna jugada válida, se
  resuelve como derrota automática (misma penalización que perder el combate) en
  vez de bloquear la partida.
- **Recompensa de AZAZEL** ("+15 HP máximo permanente o 3 Cartas Raras"): "Cartas
  Raras" no se define en ningún otro lugar del documento. Se interpretó como botín o
  artefactos aleatorios, y se lo indica explícitamente en la interfaz.
- **Mano Fría / Espejo Roto / Yep!**: se implementaron como activables por el
  propio jugador en su turno. Yep! en esta versión puede cancelar una Mano Fría o
  un Espejo Roto ya armados de un rival (la Transfusión Prohibida se resuelve al
  instante, así que no hay nada que cancelar);
  cancelar un ataque con Daga de Sacrificio ya resuelto no está soportado (queda
  fuera del alcance de esta versión por la complejidad de deshacer un combate ya
  aplicado).
- **Calculadora Cuántica**: el documento dice que es "solo informativa" (sin efecto
  de juego). Como el motor calcula el daño exacto de todas formas, la vista previa
  numérica de la jugada se muestra siempre a quien la juega, en vez de ocultarla a
  quien no tenga el artefacto.
- **Pantalla de "pasa el dispositivo"**: no está en el documento de diseño; se
  añadió por ser una partida local en un solo dispositivo, para que cada jugador
  vea su mano solo cuando le toca.

## Publicación y caché

El sitio se publica en GitHub Pages con cada push a la rama. GitHub Pages y los
navegadores guardan copias de los archivos durante unos minutos (incluido el propio
`index.html`), así que una versión nueva puede tardar en verse o mezclarse con archivos
viejos. Lo que hay para evitarlo:

- `index.html` tiene `<meta name="va-version">` y todos los CSS/JS se cargan con
  `?v=<versión>`. **En cada entrega**: `tools/set-version.sh <nueva-versión>` cambia todas
  las apariciones de una vez. Con un `index.html` nuevo, el navegador baja los CSS/JS de
  esa versión en vez de usar los guardados.
- Si el navegador todavía tiene un `index.html` viejo, al abrir el juego se le pregunta al
  servidor por su versión y, si es otra, la página se recarga una sola vez (nunca con
  una partida empezada; sin conexión no hace nada).
- La versión se muestra arriba a la derecha en la pantalla de preparación, para poder
  comprobar en el teléfono qué versión se está viendo.
- Las fuentes, los íconos y el manifiesto no llevan `?v=`: si una fuente o un ícono cambia,
  conviene cambiarle también el nombre de archivo (de ahí el `-1` de las fuentes).

## Pruebas

La lógica de reglas (evaluación de manos, combate, tienda) se puede ejecutar fuera
del navegador cargando los módulos `js/*.js` en un contexto Node con un `window`
simulado, ya que no dependen del DOM. La interfaz se probó jugando partidas
completas de extremo a extremo con Playwright/Chromium.
