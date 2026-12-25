/* =========================================================================
   miru habla
   El gato del logo vive en la app: saluda, recuerda lo pendiente y celebra.
   · En «Mi semestre»: tarjeta grande con el gato y un globo que va rotando
     cosas que valen la pena y no se ven en la pantalla (un caso, una guía,
     el simulacro oral, subrayar…). La meta y lo pendiente por repasar ya
     tienen su sitio en la portada: ahí el gato no los repite.
   · En el resto de pantallas: el gato flotante (abajo a la derecha) con un
     contador; al tocarlo dice algo útil para esa pantalla.
   No cambia datos: solo lee el progreso.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const P = () => MIRU.progreso;

  /* ---------- el gato (dibujado a partir del logo) ---------- */
  function gato(tam, estado) {
    const ojos = estado === 'feliz'
      ? '<path class="g-ojo" d="M38 52 q5 -7 10 0 M72 52 q5 -7 10 0" fill="none" stroke="#F3D29E" stroke-width="5" stroke-linecap="round"/>'
      : '<g class="g-ojos"><rect x="39" y="42" width="8" height="18" rx="4" fill="#F3D29E"/><rect x="73" y="42" width="8" height="18" rx="4" fill="#F3D29E"/></g>';
    return '<svg class="gato gato--' + (estado || 'normal') + '" width="' + tam + '" height="' + tam + '" viewBox="0 0 120 120" aria-hidden="true">' +
      '<g class="g-cuerpo">' +
      '<path class="g-oreja g-oreja--i" d="M22 40 L28 8 L50 26 Z" fill="#141416" stroke="#F3D29E" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M29 19 L32 12 L42 24 Z" fill="#C79A6B"/>' +
      '<path class="g-oreja g-oreja--d" d="M98 40 L92 8 L70 26 Z" fill="#141416" stroke="#F3D29E" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M91 19 L88 12 L78 24 Z" fill="#C79A6B"/>' +
      '<path d="M14 80 C10 46 30 24 60 24 C90 24 110 46 106 80 Z" fill="#141416" stroke="#F3D29E" stroke-width="4" stroke-linejoin="round"/>' +
      ojos +
      '<g stroke="#F3D29E" stroke-width="3" stroke-linecap="round" class="g-bigotes"><path d="M8 58 h12 M10 66 l11 -3"/><path d="M112 58 h-12 M110 66 l-11 -3"/></g>' +
      (estado === 'feliz' ? '<ellipse cx="30" cy="66" rx="6" ry="3.5" fill="#E7A0AE" opacity=".8"/><ellipse cx="90" cy="66" rx="6" ry="3.5" fill="#E7A0AE" opacity=".8"/>' : '') +
      '</g>' +
      // libro
      '<path d="M10 76 L60 70 L110 76 L110 112 L60 106 L10 112 Z" fill="#20222B" stroke="#B4BDD6" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M60 70 V106" stroke="#B4BDD6" stroke-width="4"/>' +
      '<path d="M20 85 h28 M20 93 h28 M20 101 h18" stroke="#8C93A8" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M84 80 v20 M74 90 h20" stroke="#B4BDD6" stroke-width="6" stroke-linecap="round"/>' +
      '</svg>';
  }
  MIRU.gato = gato;

  /* ---------- qué tiene pendiente ---------- */
  function nombre() { const n = (P().perfil('nombre') || '').trim().split(/\s+/)[0]; return n || ''; }
  function saludo() {
    const h = new Date().getHours();
    const s = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
    return s + (nombre() ? ', ' + U.esc(nombre()) : '');
  }
  function pendientes(enInicio) {
    const l = [];
    const rep = MIRU.flashcards.pendientes();
    const M = MIRU.metas;
    if (M && !enInicio) {
      const h = M.hoy(), r = M.racha();
      const faltP = Math.max(0, (h.m.preguntas || 0) - (h.d.p || 0)), faltF = Math.max(0, (h.m.flashcards || 0) - (h.d.f || 0));
      if (h.cumplido) l.push({ c: 'verde', ico: 'check', t: '¡Meta de hoy cumplida!' + (r > 1 ? ' Llevas ' + r + ' días seguidos.' : ''), href: '#/metas', estado: 'feliz', corto: 'Meta cumplida' });
      else if (faltP || faltF) l.push({ c: 'amarillo', ico: 'reloj', t: 'Para tu meta de hoy te faltan ' + [faltP ? faltP + ' preguntas' : '', faltF ? faltF + ' flashcards' : ''].filter(Boolean).join(' y ') + '.', href: '#/metas', corto: 'Meta: faltan ' + (faltP || faltF) });
      if (r > 1 && !h.cumplido) l.push({ c: 'durazno', ico: 'chispa', t: 'Tienes una racha de ' + r + ' días. ¡No la rompas hoy!', href: '#/metas', corto: 'Racha ' + r + ' días' });
    }
    if (rep.total && !enInicio) l.push({ c: 'rosa', ico: 'repetir', t: 'Tienes ' + rep.texto + '. ¿Las repasamos?', href: '#/repaso', corto: rep.total + ' para repasar' });
    if (enInicio && MIRU.clinicos) {
      const cc = MIRU.clinicos.total();
      if (MIRU.enCirugia() && cc.n > cc.hechos) l.push({ c: 'lila', ico: 'portapapeles', t: cc.hechos ? 'Llevas ' + cc.hechos + ' de ' + cc.n + ' casos clínicos. ¿Vemos otro paciente?' : 'Tienes ' + cc.n + ' casos clínicos esperándote. ¿Vemos un paciente?', href: '#/casos', corto: 'Un caso clínico' });
    }
    if (MIRU.guias && MIRU.enCirugia()) {
      const g = MIRU.guias.lista().find(x => !MIRU.guias.hecha(x.id));
      if (g) l.push({ c: 'azul', ico: 'pasos', t: 'Aún no repasas la guía de ' + U.esc(g.titulo.toLowerCase()) + '. Son ' + g.n + ' pasos con imágenes.', href: '#/guias/' + g.id, corto: 'Guía: ' + U.esc(g.titulo) });
    }
    const notas = (P().notasCurso().valores) || {};
    if (MIRU.enCirugia() && !Object.keys(notas).length) l.push({ c: 'verde', ico: 'grafico', t: 'Pon tus notas en «Mis notas» y te digo cuánto te falta para aprobar.', href: '#/notas', corto: 'Anota tus notas' });
    if (enInicio && MIRU.lectura && !Object.values(P().todo().temas || {}).some(t => (t.subrayados || []).length)) l.push({ c: 'amarillo', ico: 'lapiz', t: '¿Sabías que puedes subrayar? En cualquier tema, toca «Leer y subrayar».', href: '#/subrayados', corto: 'Subrayar' });
    const oral = enInicio && MIRU.enCirugia() && MIRU.datos.modulos.find(m => m.oral);
    if (oral && !P().orales().length) l.push({ c: 'durazno', ico: 'microfono', t: 'Practica en voz alta: el simulacro oral te da un tema al azar y 3 minutos.', href: '#/oral/' + oral.id, corto: 'Simulacro oral' });
    if (!l.length) l.push({ c: 'verde', ico: 'chispa', t: 'Todo al día. Hoy podrías hacer un simulacro corto.', href: '#/simulacros', estado: 'feliz', corto: 'Todo al día' });
    return l;
  }

  /* ---------- tarjeta de «Mi semestre» ---------- */
  let giro = null;
  function tarjeta(raiz) {
    const l = pendientes(true);
    let k = 0;
    const el = document.createElement('section');
    el.className = 'mg';
    el.setAttribute('aria-label', 'miru te recuerda');
    el.innerHTML =
      '<div class="mg__gato">' + gato(84, l[0].estado) + '</div>' +
      '<div class="mg__globo" aria-live="polite"><p class="mg__hola">' + saludo() + ' 👋</p><p class="mg__dice"></p>' +
      '<div class="mg__acc"><a class="mg__ir btn btn--sm btn--pri" href="#"></a><button class="mg__otra btn btn--sm" type="button">Otra cosa ›</button></div></div>' +
      '<ul class="mg__chips">' + l.map((x, i) => '<li><a class="mg__chip" data-color="' + x.c + '" data-i="' + i + '" href="' + x.href + '">' + MIRU.icono(x.ico) + '<span>' + x.corto + '</span></a></li>').join('') + '</ul>';
    const $d = el.querySelector('.mg__dice'), $ir = el.querySelector('.mg__ir'), $g = el.querySelector('.mg__gato');
    function mostrar(i) {
      k = (i + l.length) % l.length; const x = l[k];
      $d.innerHTML = x.t; $d.classList.remove('mg--entra'); void $d.offsetWidth; $d.classList.add('mg--entra');
      $ir.href = x.href; $ir.textContent = 'Vamos';
      $g.innerHTML = gato(84, x.estado);
      el.dataset.color = x.c;
      el.querySelectorAll('.mg__chip').forEach(c => c.classList.toggle('es-actual', +c.dataset.i === k));
    }
    el.querySelector('.mg__otra').addEventListener('click', () => { mostrar(k + 1); reiniciar(); });
    $g.addEventListener('click', () => { $g.classList.remove('gato-salta'); void $g.offsetWidth; $g.classList.add('gato-salta'); mostrar(k + 1); reiniciar(); });
    function reiniciar() { clearInterval(giro); giro = setInterval(() => { if (!el.isConnected) return clearInterval(giro); mostrar(k + 1); }, 7000); }
    mostrar(0); reiniciar();
    const h = raiz.querySelector('.titulo-grande');
    if (h) h.after(el); else raiz.prepend(el);
  }

  /* ---------- el gato flotante ---------- */
  const DICHOS = [
    [/^#\/lectura/, 'Selecciona un texto y toca «Subrayar». Luego lo tienes todo en «Mis subrayados».'],
    [/^#\/guias\/./, 'Desliza la imagen con el dedo para pasar al siguiente paso.'],
    [/^#\/guias/, 'Empieza por el lavado de manos: es lo primero que te toman en el ECOE.'],
    [/^#\/ecoe/, 'Lee la estación en voz alta como si el evaluador estuviera al frente.'],
    [/^#\/notas/, 'Pon tus notas reales y te digo qué promedio necesitas en lo que queda.'],
    [/^#\/simulacro/, 'Respira. Si dudas entre dos, elige la más específica.'],
    [/^#\/flashcards/, 'Sé honesta con «No sé»: así vuelve antes y la aprendes de verdad.'],
    [/^#\/(tema|clase)/, 'Cuando termines el tema, haz el pasito de 5 preguntas para fijarlo.']
  ];
  function flotante() {
    if (document.querySelector('.mgf')) return;
    const b = document.createElement('div');
    b.className = 'mgf';
    b.innerHTML = '<div class="mgf__globo" hidden><p></p><a class="mgf__ir" href="#"></a><button type="button" class="mgf__x" aria-label="Cerrar">×</button></div>' +
      '<button type="button" class="mgf__gato" aria-label="miru te dice algo">' + gato(58) + '<span class="mgf__n" hidden></span></button>';
    document.body.appendChild(b);
    const $glo = b.querySelector('.mgf__globo'), $n = b.querySelector('.mgf__n');
    let i = 0;
    b.querySelector('.mgf__gato').addEventListener('click', () => {
      const ruta = location.hash || '#/';
      const l = pendientes();
      const dicho = DICHOS.find(d => d[0].test(ruta));
      const opciones = (dicho ? [{ t: dicho[1] }] : []).concat(l);
      const x = opciones[i++ % opciones.length];
      $glo.querySelector('p').innerHTML = x.t;
      const $ir = $glo.querySelector('.mgf__ir');
      $ir.hidden = !x.href || x.href === ruta; $ir.href = x.href || '#'; $ir.textContent = 'Vamos ›';
      $glo.hidden = false; $glo.classList.remove('mg--entra'); void $glo.offsetWidth; $glo.classList.add('mg--entra');
      b.querySelector('.mgf__gato').classList.remove('gato-salta'); void b.offsetWidth; b.querySelector('.mgf__gato').classList.add('gato-salta');
      $n.hidden = true;
    });
    b.querySelector('.mgf__x').addEventListener('click', () => { $glo.hidden = true; });
    b._nueva = () => { i = 0; };
    b._contar = () => { const n = pendientes().filter(x => x.c !== 'verde').length; $n.textContent = n; $n.hidden = !n; };
  }

  /* ---------- engancharse a cada pantalla ---------- */
  function alPintar() {
    const lz = document.getElementById('lienzo'); if (!lz) return;
    const ruta = location.hash || '#/';
    const h1 = lz.querySelector('.titulo-grande h1');
    const enInicio = h1 && /Mi semestre/.test(h1.textContent);
    if (enInicio && !lz.querySelector('.mg')) tarjeta(lz);
    flotante();
    const f = document.querySelector('.mgf');
    const ocultar = enInicio || document.body.classList.contains('modo-examen') || document.body.classList.contains('sin-perfil') || /^#\/simulacro\//.test(ruta);
    f.hidden = ocultar;
    f.classList.toggle('mgf--raiz', document.body.classList.contains('raiz'));
    document.body.classList.toggle('con-gato', !ocultar);
    if (!ocultar) { f.querySelector('.mgf__globo').hidden = true; f._nueva(); f._contar(); }
  }
  document.addEventListener('DOMContentLoaded', () => {
    const lz = document.getElementById('lienzo');
    if (!lz) return;
    new MutationObserver(() => { clearTimeout(alPintar._t); alPintar._t = setTimeout(alPintar, 30); }).observe(lz, { childList: true });
    setTimeout(alPintar, 300);
  });
})(window);
