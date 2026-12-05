// Autoescuela Tres Cantos · ronda 2 · «¿Desde dónde empiezas?»: el vehículo recorre tu camino hasta el carné
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// titular: al acabar la entrada (o sin animación) vuelve EXACTAMENTE al marcado original, sin las máscaras por palabra
(function titular() {
  const h = document.getElementById('t-portada'); if (!h) return;
  const original = () => { h.innerHTML = 'Tu carné de coche o de moto, <span class="verde">sin salir de Tres&nbsp;Cantos.</span>'; };
  const palabras = h.querySelectorAll('.p > span');
  if (reduce || !palabras.length || !h.getAnimations) { original(); return; }
  Promise.all(h.getAnimations({ subtree: true }).map(a => a.finished)).then(original, original);
})();
// festivos nacionales y de la Comunidad de Madrid (lista verificada, la misma que arcoreflejo-demo)
const FESTIVOS = new Set(['2026-03-21', '2026-04-02', '2026-04-03', '2026-05-01', '2026-05-02', '2026-06-24', '2026-08-15', '2026-10-12', '2026-11-02', '2026-12-07', '2026-12-08', '2026-12-25',
  '2027-01-01', '2027-01-06', '2027-03-19', '2027-03-25', '2027-03-26', '2027-05-01', '2027-08-16', '2027-10-12', '2027-11-01', '2027-12-06', '2027-12-08', '2027-12-25']);
const claveDia = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;

/* Vehículos: recortes de sus fotos reales. Ruedas en fracciones de la imagen (cx, cy, r). */
const VEHICULOS = {"leon": {"src": "img/leon-perfil-800.webp", "w": 800, "h": 382, "ruedas": [{"src": "img/leon-rueda-t.webp", "cx": 0.13609546098552766, "cy": 0.35397336866034834, "d": 0.15924878359016825}, {"src": "img/leon-rueda-d.webp", "cx": 0.8016070856813524, "cy": 0.3630279440957992, "d": 0.16275968108177186}], "ancho": 1}, "suzuki": {"src": "img/suzuki-perfil-800.webp", "w": 800, "h": 523, "ruedas": [], "ancho": 0.62}};


const RUTAS = {
  b: { veh: 'leon', meta: 'Carné B', metaS: 'Apruebas y a conducir', paradas: [
    ['Te apuntas', 'DNI y certificado médico'],
    ['Teórico', 'Sin horario fijo y test online'],
    ['Examen teórico', 'En la DGT'],
    ['Prácticas', 'Por Tres Cantos, con tu profesor'],
    ['Examen práctico', 'Cuando estés listo'],
  ] },
  volver: { veh: 'leon', meta: 'Conduces tú', metaS: 'Sin nadie al lado', paradas: [
    ['Nos cuentas', 'Qué te da respeto'],
    ['Clases a tu ritmo', 'Por Tres Cantos, con el profesor al lado'],
    ['Lo que te cuesta', 'Rotondas, aparcar, autovía'],
  ] },
  a2: { veh: 'suzuki', meta: 'Carné A2', metaS: 'Apruebas y a rodar', paradas: [
    ['Teórico de moto', 'En el aula y test en casa'],
    ['Destreza', 'En pista, con la moto de clase'],
    ['Circulación', 'Por la calle, con la misma moto'],
    ['Exámenes', 'Pista y circulación'],
  ] },
};
const CASOS = {
  cero:    { ruta: 'b', desde: 0, resumen: 'Desde cero: cinco pasos hasta tu carné B.' },
  teorico: { ruta: 'b', desde: 3, resumen: 'Con el teórico aprobado te quedan dos: prácticas y examen.' },
  volver:  { ruta: 'volver', desde: 0, resumen: 'Sin examen: las clases que te hagan falta para volver a coger el coche.' },
  moto:    { ruta: 'a2', desde: 0, resumen: 'Carné A2: teórico, pista y calle, siempre con la misma moto.' },
};

const pista = $('#pista'), ventana = $('.ruta__ventana'), lista = $('#paradas');
const veh = $('#vehiculo'), cuerpo = $('#cuerpo'), img = $('#vehiculo-img'), trazo = $('#trazo'), resumen = $('#resumen');
const ruedas = $$('.rueda', veh);
let estado = { caso: 'cero', xs: [], x: 0, desde: 0, rodado: 0, viaje: null, hecho: false };
let geo = { anchoVeh: 230 };

const easeInOut = (p) => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
const acel = (p) => p < .5 ? 24 * p / 12 : -12 * (2 - 2 * p) / 12; // segunda derivada, normalizada (-1…1)

function pintarParadas(ruta) {
  lista.innerHTML = '';
  ruta.paradas.forEach(([t, s], i) => {
    const li = document.createElement('li');
    li.className = 'parada';
    li.innerHTML = `<span class="parada__num">${i + 1}</span><span class="parada__t">${t}</span><span class="parada__s">${s}</span><span class="parada__aqui">Sales de aquí</span><span class="parada__poste"></span>`;
    lista.append(li);
  });
  const meta = document.createElement('li');
  meta.className = 'parada parada--meta';
  meta.innerHTML = `<span class="parada__num"><svg width="18" height="18" aria-hidden="true"><use href="#tres"/></svg>${ruta.meta}</span><span class="parada__s">${ruta.metaS}</span><span class="parada__poste"></span>`;
  lista.append(meta);
}

function medir() {
  const caso = CASOS[estado.caso], ruta = RUTAS[caso.ruta], v = VEHICULOS[ruta.veh];
  const W0 = ventana.clientWidth, movil = W0 < 760;
  const anchoCoche = movil ? 172 : Math.min(320, W0 * .245);
  geo.anchoVeh = anchoCoche * v.ancho;
  const n = ruta.paradas.length;              // tramos hasta la meta
  const pi = movil ? 100 : anchoCoche * .62 + 24, pd = movil ? 112 : anchoCoche * .55 + 30;
  const paso = movil ? 162 : (W0 - pi - pd) / n;
  const W = movil ? pi + paso * n + pd : W0;
  const hVeh = anchoCoche * VEHICULOS.leon.h / VEHICULOS.leon.w, zona = movil ? 152 : 156;
  const yAsf = Math.round(Math.max(movil ? 168 : 180, zona + hVeh - 74 + 6));
  pista.style.width = W + 'px';
  pista.style.setProperty('--alto-pista', (yAsf + 86 + 26) + 'px');
  ventana.style.setProperty('--y-asfalto', yAsf + 'px');
  pista.style.setProperty('--y-asfalto', yAsf + 'px');
  pista.style.setProperty('--ancho-parada', Math.min(paso - 8, 190) + 'px');
  veh.style.setProperty('--ancho-veh', geo.anchoVeh + 'px');
  estado.xs = Array.from({ length: n + 1 }, (_, i) => pi + paso * i);
  $$('.parada', lista).forEach((li, i) => { li.style.left = estado.xs[i] + 'px'; });
  // ruedas: llanta recortada en círculo perfecto sobre su buje, que gira sobre su centro
  colocarRuedas(ruedas, v, geo.anchoVeh);
  geo.movil = movil; geo.W = W; geo.W0 = W0;
}

function colocarRuedas(lista, v, ancho) {
  lista.forEach((r, i) => {
    const q = v.ruedas[i]; r.hidden = !q; if (!q) return;
    const D = Math.round(q.d * ancho / 2) * 2;   // cuadrado exacto, en píxeles enteros: el centro de giro cae en el buje sin medio píxel
    if (r.getAttribute('src') !== q.src) r.src = q.src;
    Object.assign(r.style, { width: D + 'px', height: D + 'px', aspectRatio: '1', left: Math.round(q.cx * ancho - D / 2) + 'px', top: Math.round(q.cy * ancho - D / 2) + 'px', transformOrigin: '50% 50%' });
    r.dataset.radio = D / 2; // la rueda entera (neumático y llanta) gira como un disco: radio de rodadura = el suyo
  });
}
const girar = (lista, dist) => lista.forEach(r => { if (!r.hidden) r.style.transform = `rotate(${(dist / (2 * Math.PI * (+r.dataset.radio || 20))) * 360}deg)`; });

function colocar(x, p = 0) {
  estado.x = x;
  const x0 = estado.xs[estado.desde];
  veh.style.transform = `translate3d(${x - geo.anchoVeh / 2}px, -92.6%, 0)`;   // el 7,4 % inferior de la imagen es la sombra
  veh.style.left = '0';
  trazo.style.left = x0 + 'px';
  trazo.style.width = Math.max(0, x - x0) + 'px';
  // ruedas: ángulo = distancia / circunferencia
  girar(ruedas, x - x0);
  // cabeceo: morro arriba al acelerar, abajo al frenar
  cuerpo.style.transform = `rotate(${(-acel(p) * .9).toFixed(3)}deg)`;
  // paradas
  $$('.parada', lista).forEach((li, i) => {
    li.classList.toggle('es-antes', i < estado.desde);
    li.classList.toggle('es-salida', i === estado.desde);
    li.classList.toggle('es-pasada', i > estado.desde && x >= estado.xs[i] - 2);
  });
  // cámara (móvil): el coche se queda al 32 % y la carretera pasa por debajo
  if (geo.movil) {
    const cam = Math.max(0, Math.min(geo.W - geo.W0, x - geo.W0 * .32));
    pista.style.transform = `translate3d(${-cam}px,0,0)`;
  } else pista.style.transform = 'none';
}

function preparar(casoId) {
  estado.caso = casoId;
  const caso = CASOS[casoId], ruta = RUTAS[caso.ruta], v = VEHICULOS[ruta.veh];
  if (img.getAttribute('src') !== v.src) { img.src = v.src; img.width = v.w; img.height = v.h; }
  pintarParadas(ruta);
  estado.desde = caso.desde;
  medir();
  resumen.textContent = caso.resumen;
  $('.parada--meta', lista).classList.remove('es-llegada');
}

function viajar(casoId, { inmediato = false, alLlegar = null } = {}) {
  cancelAnimationFrame(estado.viaje); estado.viaje = null; clearTimeout(estado.pend);   // un solo viaje vivo: cada acción cancela lo pendiente
  const arrancar = () => {
    preparar(casoId);
    const xs = estado.xs, x0 = xs[estado.desde], x1 = xs[xs.length - 1];
    if (reduce || inmediato) {
      colocar(x1); veh.classList.remove('es-fuera'); llegar(); alLlegar && alLlegar(); return;
    }
    colocar(x0); veh.classList.remove('es-fuera');
    const tramos = xs.length - 1 - estado.desde, dur = 900 + 450 * tramos;
    let t0 = null;
    const paso = (t) => {
      if (t0 === null) t0 = t + 260; // pequeño respiro antes de arrancar
      const p = Math.min(1, Math.max(0, (t - t0) / dur));
      colocar(x0 + (x1 - x0) * easeInOut(p), p);
      if (p < 1) estado.viaje = requestAnimationFrame(paso); else { estado.viaje = null; cuerpo.style.transform = ''; llegar(); alLlegar && alLlegar(); }
    };
    estado.viaje = requestAnimationFrame(paso);
  };
  if (estado.hecho && !reduce) { veh.classList.add('es-fuera'); estado.pend = setTimeout(arrancar, 160); }
  else arrancar();
  estado.hecho = true;
}
function llegar() { $('.parada--meta', lista).classList.add('es-llegada'); $$('.parada', lista).forEach((li, i) => li.classList.toggle('es-pasada', i > estado.desde)); }

/* Los cuatro casos pasan solos hasta que tocas algo; se para al pasar el ratón, con el foco dentro o fuera de pantalla */
const ORDEN = ['cero', 'teorico', 'volver', 'moto'];
const rot = { auto: true, encima: false, foco: false, visible: false, t: null, empezado: false };
const quieto = () => !rot.auto || rot.encima || rot.foco || !rot.visible;
function programar() {
  clearTimeout(rot.t);
  if (quieto()) return;
  rot.t = setTimeout(() => {
    if (quieto()) return;
    const sig = ORDEN[(ORDEN.indexOf(estado.caso) + 1) % ORDEN.length];
    $(`input[name=caso][value=${sig}]`).checked = true;
    elegir(sig);
  }, reduce ? 4200 : 2600);
}
function elegir(caso) { estado.caso = caso; mostrarPreguntas(caso); actualizar(true); viajar(caso, { alLlegar: programar }); }
function soltar() { rot.auto = false; clearTimeout(rot.t); }

function iniciar() {
  preparar('cero');
  colocar(estado.xs[0]);
  mostrarPreguntas('cero'); actualizar(false);
  const camino = $('#camino');
  new IntersectionObserver((es) => {
    rot.visible = es.some(e => e.isIntersecting);
    if (rot.visible && !rot.empezado) { rot.empezado = true; viajar(estado.caso, { alLlegar: programar }); }
    else if (rot.visible && !estado.viaje) programar();
  }, { threshold: .35 }).observe($('#ruta'));
  ['.casos', '.ruta', '#pedido'].forEach(sel => {
    const el = $(sel);
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { rot.encima = true; clearTimeout(rot.t); } });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { rot.encima = false; programar(); } });
  });
  camino.addEventListener('focusin', () => { rot.foco = true; clearTimeout(rot.t); });
  camino.addEventListener('focusout', () => { rot.foco = false; programar(); });
  $$('input[name=caso]').forEach(r => r.addEventListener('change', () => { soltar(); elegir(r.value); }));
  $('#pedido').addEventListener('pointerdown', soltar);
  $('#pedido').addEventListener('keydown', soltar);
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!rot.empezado) return; cancelAnimationFrame(estado.viaje); preparar(estado.caso); colocar(estado.xs.at(-1)); llegar(); }, 150); });
}

/* ---------- El mensaje ---------- */
const WHATSAPP = '34639063530';   // móvil de su web y su remolque; a confirmar que es el WhatsApp
const texto = $('#texto'), wa = $('#ir-wa'), rehacer = $('#rehacer'), copiar = $('#copiar'), aviso = $('#aviso');
let editado = false;
const valor = (n) => ($(`input[name="${n}"]:checked`) || {}).value;
const marcados = (n) => $$(`input[name="${n}"]:checked`).map(i => i.value);
const y = (xs) => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs.at(-1);

// encargos con margen: los próximos días de clase, desde mañana (lunes a viernes no festivos, como el horario)
(function () {
  const caja = $('#dias'); const d = new Date(); let n = 0;
  const man = new Date(); man.setDate(man.getDate() + 1);
  while (n < 5) {
    d.setDate(d.getDate() + 1); const dow = d.getDay(); if (dow === 0 || dow === 6 || FESTIVOS.has(claveDia(d))) continue;
    const v = claveDia(d);
    const corto = d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
    const l = document.createElement('label'); l.className = 'ficha';
    l.innerHTML = `<input type="radio" name="dia" value="${v}"><span>${d.toDateString() === man.toDateString() ? 'Mañana' : corto.charAt(0).toUpperCase() + corto.slice(1) + ' ' + d.getDate()}</span>`;
    caja.append(l); n++;
  }
})();
function fechaBonita(v) {
  if (!v) return '';
  const [a, mm, d] = v.split('-').map(Number);
  const f = new Date(a, mm - 1, d);
  return `${f.toLocaleDateString('es-ES', { weekday: 'long' })} ${d} de ${f.toLocaleDateString('es-ES', { month: 'long' })}`;
}
function mostrarPreguntas(caso) { $$('.pregunta[data-solo]').forEach(f => { f.hidden = f.dataset.solo !== caso; }); }

function componer() {
  const caso = ($('input[name=caso]:checked') || {}).value || estado.caso, nombre = $('#nombre').value.trim();
  let t = nombre ? `Hola, soy ${nombre}. ` : 'Hola. ';
  if (caso === 'cero') t += 'Quiero sacarme el carné de coche (B) y empiezo de cero.';
  else if (caso === 'teorico') t += 'Quiero sacarme el carné de coche (B). Ya tengo el teórico aprobado y me quedan las prácticas.';
  else if (caso === 'volver') {
    t += `Tengo carné, pero llevo ${valor('anos')} sin conducir y quiero unas clases para volver a coger el coche.`;
    const c = marcados('cuesta'); if (c.length) t += ` Lo que más me cuesta: ${y(c)}.`;
  } else {
    t += 'Quiero sacarme el carné de moto A2. ';
    t += valor('carneb') === 'si' ? 'Ya tengo el carné de coche' : 'No tengo carné de coche';
    t += { nunca: ' y nunca he llevado moto.', scooter: ' y solo he llevado scooter.', si: ' y ya he llevado algo de moto.' }[valor('motoya')];
  }
  const cu = marcados('cuando');
  if (cu.length === 2) t += '\nMe vienen bien mañanas y tardes.';
  else if (cu.length === 1) t += `\nMe vienen mejor las ${cu[0]}.`;
  const f = fechaBonita(valor('dia'));
  if (f) t += ` Podría empezar a partir del ${f}.`;
  t += f ? '\n¿Os viene bien?' : caso === 'cero' || caso === 'teorico' ? '\n¿Cuándo puedo pasar por Literatos 30 para apuntarme?' : '\n¿Cuándo podríamos empezar?';
  return t;
}
function crecer() { texto.style.height = 'auto'; texto.style.height = texto.scrollHeight + 4 + 'px'; }
function enlazar() { crecer(); wa.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto.value)}`; }
function actualizar(destello) {
  if (!editado) {
    const t = componer();
    if (texto.value !== t) {
      texto.value = t;
      if (destello && !reduce) { texto.classList.remove('es-nuevo'); void texto.offsetWidth; texto.classList.add('es-nuevo'); }
    }
  }
  enlazar();
}
$('#preguntas').addEventListener('change', () => actualizar(true));
$('#nombre').addEventListener('input', () => actualizar(false));
texto.addEventListener('input', () => { editado = true; rehacer.hidden = false; enlazar(); });
rehacer.addEventListener('click', () => { editado = false; rehacer.hidden = true; actualizar(true); });
copiar.addEventListener('click', async () => {
  let ok = true;
  try { await navigator.clipboard.writeText(texto.value); } catch { texto.select(); ok = document.execCommand && document.execCommand('copy'); }
  $('use', copiar).setAttribute('href', ok ? '#i-hecho' : '#i-copiar');
  copiar.classList.toggle('es-ok', !!ok);
  aviso.textContent = ok ? 'Copiado' : 'No se ha podido copiar';
  setTimeout(() => { $('use', copiar).setAttribute('href', '#i-copiar'); copiar.classList.remove('es-ok'); aviso.textContent = ''; }, 2000);
});

/* ---------- Horario: abierto o cerrado ahora (hora de Madrid; festivos nacionales y de la Comunidad de Madrid) ---------- */
(function horario() {
  const T = { 1: [[690, 840], [1020, 1200]], 2: [[690, 840], [1020, 1200]], 3: [[690, 840], [1020, 1200]], 4: [[690, 840], [1020, 1200]], 5: [[630, 840], [1020, 1140]], 6: [], 0: [] };
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const hoy = new Date(+p.year, +p.month - 1, +p.day);
  const min = (+p.hour % 24) * 60 + +p.minute;
  const tramos = (f) => FESTIVOS.has(claveDia(f)) ? [] : T[f.getDay()];
  $$('.horario tr').forEach((tr) => tr.classList.toggle('hoy', tramos(hoy).length > 0 && tr.dataset.dias.split(',').includes(String(hoy.getDay()))));
  const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  const pon = (t, abierto) => $$('[data-estado]').forEach(e => { e.textContent = t; e.classList.toggle('es-abierto', !!abierto); });
  const tramo = tramos(hoy).find(([a, b]) => min >= a && min < b);
  if (tramo) { pon(`Abierto · hasta las ${hm(tramo[1])}`, true); return; }
  const luego = tramos(hoy).find(([a]) => a > min);
  if (luego) { pon(`Cerrado · abre hoy a las ${hm(luego[0])}`); return; }
  const DIA = ['el domingo', 'el lunes', 'el martes', 'el miércoles', 'el jueves', 'el viernes', 'el sábado'];
  for (let k = 1; k <= 14; k++) {
    const f = new Date(hoy); f.setDate(f.getDate() + k);
    const t = tramos(f);
    if (t.length) { pon(`Cerrado · abre ${k === 1 ? 'mañana' : k < 7 ? DIA[f.getDay()] : DIA[f.getDay()] + ' ' + f.getDate()} a las ${hm(t[0][0])}`); return; }
  }
})();

/* Cabecera: sólida al salir de la portada */
const cab = $('.cabecera');
const fijar = () => cab.classList.toggle('es-solida', scrollY > 40);
addEventListener('scroll', fijar, { passive: true }); fijar();
addEventListener('resize', () => crecer());

/* ---------- Pie: el León recorre el borde de hierba y aparca a la derecha (una vez) ---------- */
(function pieCoche() {
  const el = $('#pie-coche'); if (!el) return;
  const cuerpoP = $('.pie__cuerpo', el), rs = $$('.rueda', el);
  const medirP = () => colocarRuedas(rs, VEHICULOS.leon, el.offsetWidth);
  addEventListener('resize', medirP);
  const listo = () => { medirP(); if (reduce || !('IntersectionObserver' in window)) return;
    const salida = -(el.getBoundingClientRect().left + el.offsetWidth + 20);   // medido aparcado, antes de moverlo
    el.style.transform = `translate3d(${salida}px,0,0)`;
    const io = new IntersectionObserver((es) => {
      if (!es.some(e => e.isIntersecting)) return; io.disconnect();
      const x0 = salida, dur = 2600; let t0 = null;
      const easeOut = (p) => 1 - Math.pow(1 - p, 3);
      const paso = (t) => {
        if (t0 === null) t0 = t;
        const p = Math.min(1, (t - t0) / dur), x = x0 * (1 - easeOut(p));
        el.style.transform = `translate3d(${x}px,0,0)`;
        girar(rs, x - x0);
        cuerpoP.style.transform = `rotate(${(p > .6 ? Math.sin((p - .6) / .4 * Math.PI) * .8 : 0).toFixed(3)}deg)`; // frenada: morro abajo
        if (p < 1) requestAnimationFrame(paso); else cuerpoP.style.transform = '';
      };
      requestAnimationFrame(paso);
    }, { threshold: .6 });
    io.observe($('.pie'));
  };
  // espera a que esté cargado vehiculos.json (lo hace iniciar)
  listo();
})();

iniciar();

/* indicador de desplazamiento: se va en cuanto se baja un poco (y deja de ser enfocable) */
;(() => { const d = document.querySelector('.desliza'); if (!d) return; const ver = () => d.classList.toggle('fuera', scrollY > 40); addEventListener('scroll', ver, { passive: true }); ver(); })();
