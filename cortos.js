/* =========================================================================
   miru · CORTOS
   Feed vertical estilo TikTok, dentro de miru (no se publica en ninguna red).
   · Cada corto tiene una fecha «desde» (AAAA-MM-DD, hora de Lima): se ve
     a partir de ese día. Se estrenó con 50 y suma 3 por día.
   · Tipos: pregunta rápida (5 s, A/B/C), dato curioso, error frecuente y
     paso de guía (con imagen de la guía y «Punto de control»).
   · Guardar lo manda al mazo de repaso; «Por qué» abre la explicación.
   · Por defecto solo salen los que el alumno aún no vio: los vistos van
     desapareciendo. «Ver todos» (#/cortos/todos) los vuelve a mostrar.
   · Abajo, «miru dice»: el gato del logo comenta, respira, parpadea y salta.
   · Sonido con Web Audio, apagado por defecto.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const P = () => MIRU.progreso;
  const doc = global.document;

  const CAT = {
    pregunta: { n: 'Pregunta rápida', c: '#5B54A6' },
    dato: { n: 'Dato curioso', c: '#C9773F' },
    error: { n: 'Error frecuente', c: '#C0607A' },
    paso: { n: 'Paso de guía', c: '#3E8A63' }
  };
  const SEG = 5;                     // segundos de la pregunta rápida
  const LETRA = ['A', 'B', 'C'];
  const sinMov = () => !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const N = s => (U.sinNombres ? U.sinNombres(String(s || '')) : String(s || ''));

  /* ------------------------------------------------------------ fecha (Lima, UTC−5 todo el año) */
  function hoyLima(ahora) {
    return new Date((ahora == null ? Date.now() : ahora) - 5 * 3600e3).toISOString().slice(0, 10);
  }

  /* ------------------------------------------------------------ carga */
  let cargando = null;
  function cargar() {
    if (MIRU.cortosLote) return Promise.resolve(MIRU.cortosLote);
    if (cargando) return cargando;
    const C = MIRU.contenido, v = encodeURIComponent((C && C.version) || '');
    cargando = (C && C.rutaCortos
      ? fetch(C.rutaCortos + '?v=' + v, { cache: 'no-cache' })
        .then(r => { if (!r.ok) throw new Error('No se pudieron descargar los cortos (' + r.status + ').'); return r.json(); })
        .then(j => C.descifrarExtra(j)).then(d => (MIRU.cortosLote = d))
      : new Promise((ok, mal) => {
        const s = doc.createElement('script');
        s.src = ['contenido', 'cirugia-1', 'cortos', 'cortos.js'].join('/') + '?v=' + v;
        s.onload = () => ok(MIRU.cortosLote); s.onerror = () => mal(new Error('No se pudieron cargar los cortos.'));
        doc.head.appendChild(s);
      })).catch(e => { cargando = null; throw e; });
    return cargando;
  }

  /** Cortos que ya se pueden ver hoy: primero los no vistos (los más nuevos arriba), luego los vistos. */
  function disponibles(lote, hoy) {
    const est = P().cortos ? P().cortos() : {};
    const l = (lote.cortos || []).filter(c => c.desde <= hoy);
    const nuevo = c => !(est[c.id] && est[c.id].v);
    const porFecha = (a, b) => (a.desde < b.desde ? 1 : a.desde > b.desde ? -1 : a.id < b.id ? -1 : 1);
    return l.filter(nuevo).sort(porFecha).concat(l.filter(c => !nuevo(c)).sort((a, b) => (a.id < b.id ? -1 : 1)));
  }
  function contar(lote, hoy) {
    const est = P().cortos ? P().cortos() : {};
    const l = (lote.cortos || []).filter(c => c.desde <= hoy);
    return { total: l.length, nuevos: l.filter(c => !(est[c.id] && est[c.id].v)).length, banco: (lote.cortos || []).length };
  }

  /* ------------------------------------------------------------ sonido (Web Audio, apagado por defecto) */
  const CLAVE_SON = 'miru.cortos.sonido';
  let actx = null;
  const sonidoOn = () => { try { return global.localStorage.getItem(CLAVE_SON) === '1'; } catch (e) { return false; } };
  function ponerSonido(on) {
    try { global.localStorage.setItem(CLAVE_SON, on ? '1' : '0'); } catch (e) { /* sin almacenamiento */ }
    if (on && !actx) { const A = global.AudioContext || global.webkitAudioContext; if (A) actx = new A(); }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function tono(f, t0, dur, tipo, vol) {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + t0;
    o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function sonar(que) {
    if (!sonidoOn()) return;
    if (!actx) { const A = global.AudioContext || global.webkitAudioContext; if (!A) return; actx = new A(); }
    try {
      if (que === 'bien') { tono(660, 0, 0.14); tono(880, 0.12, 0.22); }
      else if (que === 'mal') { tono(220, 0, 0.28, 'triangle', 0.1); }
      else if (que === 'tic') { tono(1200, 0, 0.05, 'square', 0.03); }
      else if (que === 'pasa') { tono(520, 0, 0.08, 'sine', 0.05); }
      else if (que === 'guarda') { tono(740, 0, 0.1); tono(990, 0.08, 0.14); }
    } catch (e) { /* el navegador puede negarse: no pasa nada */ }
  }

  /* ------------------------------------------------------------ miru dice (el gato del logo) */
  function estrella(cx, cy) {
    const x = cx - 5, y = cy - 5;
    return '<path class="md-brillo" d="M' + x + ' ' + (y - 3.6) + ' Q' + (x + 0.7) + ' ' + (y - 0.7) + ' ' + (x + 3.6) + ' ' + y + ' Q' + (x + 0.7) + ' ' + (y + 0.7) + ' ' + x + ' ' + (y + 3.6) +
      ' Q' + (x - 0.7) + ' ' + (y + 0.7) + ' ' + (x - 3.6) + ' ' + y + ' Q' + (x - 0.7) + ' ' + (y - 0.7) + ' ' + x + ' ' + (y - 3.6) + 'Z" fill="#fff"/>' +
      '<circle class="md-brillo" cx="' + (cx + 4.6) + '" cy="' + (cy + 5.4) + '" r="1.5" fill="#fff" opacity=".85"/>';
  }
  function ojo(cx, cy) {
    return '<g class="md-ojo"><circle cx="' + cx + '" cy="' + cy + '" r="13" fill="url(#mdIris)" stroke="#F3D29E" stroke-width="2.6"/>' +
      '<circle class="md-pupila" cx="' + cx + '" cy="' + cy + '" r="5.8" fill="#14140F"/>' + estrella(cx, cy) + '</g>';
  }
  // Los gestos de miru (dibujos de Dhamar, 304×330, fondo negro incluido)
  const GESTOS = ['neutro', 'alegre', 'muy-feliz', 'enamorado', 'emocionado', 'determinado', 'curioso', 'idea', 'sorprendido', 'alerta', 'preocupado', 'estresado', 'cansado', 'dormido', 'enfermo', 'recuperandose', 'triste', 'desanimado', 'enojado', 'frustrado', 'abrumado', 'confundido', 'pensando', 'concentrado', 'estudiando', 'completado', 'en-progreso', 'mejorando', 'logro', 'graduado', 'cirugia', 'clinica'];
  const rutaGesto = g => 'gesto-' + (GESTOS.includes(g) ? g : 'neutro') + '.webp';
  function gatoMiru(g) {
    return '<img class="md-img" src="' + rutaGesto(g || 'neutro') + '" alt="" width="304" height="330" decoding="async" data-gesto="' + (g || 'neutro') + '">';
  }

  function Miru(raiz) {
    const $c = raiz.querySelector('.md'), $t = raiz.querySelector('.md__texto'), $img = raiz.querySelector('.md-img');
    let tEscribe = null, tEstado = null;
    const m = {
      // decir(texto, gesto): escribe la frase y, si llega un gesto, lo cambia con un saltito
      decir(texto, gesto) {
        clearInterval(tEscribe);
        texto = String(texto || '');
        if (sinMov()) $t.textContent = texto;
        else {
          let i = 0; $t.textContent = '';
          tEscribe = setInterval(() => { i += 1; $t.textContent = texto.slice(0, i); if (i >= texto.length) clearInterval(tEscribe); }, 22);
        }
        if (gesto) m.gesto(gesto);
      },
      gesto(g) {
        if (!GESTOS.includes(g)) g = 'neutro';
        if ($img.dataset.gesto === g) return;
        $img.dataset.gesto = g; $img.src = rutaGesto(g);
        $c.dataset.gesto = g;
        clearTimeout(tEstado);
        $c.classList.remove('md--salta');
        if (!sinMov()) { void $c.offsetWidth; $c.classList.add('md--salta'); tEstado = setTimeout(() => $c.classList.remove('md--salta'), 600); }
      },
      // cambia el gesto un rato después, si el corto sigue a la vista
      luego(g, ms, siga) { setTimeout(() => { if (siga()) m.gesto(g); }, ms); },
      parar() { clearInterval(tEscribe); clearTimeout(tEstado); }
    };
    return m;
  }

  // Gesto de miru según el tipo de corto (pregunta: pensando mientras corre el reloj)
  const GESTO_TIPO = { pregunta: 'pensando', dato: 'idea', error: 'preocupado', paso: 'estudiando' };
  const DICE = {
    pregunta: ['Tienes 5 segundos. ¡Sin pensarlo mucho!', 'Esta la preguntan seguido.', '¿La sabes sin dudar?'],
    dato: ['Dato para contar en la guardia.', 'Esto no lo olvidas más.', 'Un poco de historia, que también sale.'],
    error: ['Este error lo veo cada semana.', 'Que no te pase en el ECOE.', 'Míralo bien antes de deslizar.'],
    paso: ['Paso clave: revisa el punto de control.', 'Así se hace en el ECOE.', 'Guárdalo si lo quieres repasar.']
  };

  /* ------------------------------------------------------------ tarjetas */
  const svg = d => '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ICO = {
    guardar: svg('<path d="M6 3h12v18l-6-4-6 4z"/>'),
    porque: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M10 9a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6 1V12M12 14.6v.1"/>'),
    sonOn: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
    sonOff: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 10l4 4M21 10l-4 4"/>')
  };
  function figura(c) {
    return c.img ? '<figure class="corto__fig" data-guia="' + U.esc(c.guia) + '" data-img="' + U.esc(c.img) + '"><div class="corto__img"></div><figcaption></figcaption></figure>' : '';
  }
  function cuerpo(c) {
    switch (c.tipo) {
      case 'pregunta':
        return '<div class="corto__cab"><span class="corto__reloj" aria-hidden="true"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5"/><circle class="corto__arco" cx="18" cy="18" r="15.5"/></svg><b>' + SEG + '</b></span></div>' +
          '<p class="corto__enun">' + U.md(c.q) + '</p><div class="corto__alts" role="group" aria-label="Alternativas">' +
          c.ops.map((o, i) => '<button type="button" class="corto__alt" data-op="' + i + '"><b>' + LETRA[i] + '</b><span>' + U.md(o) + '</span></button>').join('') +
          '</div><p class="corto__aviso" hidden></p>';
      case 'dato':
        return '<h2 class="corto__t">' + U.esc(c.t) + '</h2><div class="corto__tx">' + U.parrafos(c.tx) + '</div>';
      case 'error':
        return figura(c) + '<p class="corto__mal"><span>' + U.md(c.mal) + '</span></p>' +
          '<div class="corto__bien"><div class="corto__caja-t">Lo correcto</div>' + U.parrafos(c.bien) + '</div>' +
          '<ul class="corto__pistas">' + (c.pistas || []).map(p => '<li>' + U.md(p) + '</li>').join('') + '</ul>';
      case 'paso':
        return figura(c) + '<h2 class="corto__t">' + U.esc(c.t) + '</h2><div class="corto__tx">' + U.parrafos(c.tx) + '</div>' +
          '<div class="corto__control"><div class="corto__caja-t">Punto de control</div>' + U.parrafos(c.control) + '</div>';
    }
    return '';
  }
  function porQue(c) {
    const t = { pregunta: 'Por qué', dato: 'Por qué te sirve', error: 'Cómo se hace bien', paso: 'Si lo haces mal' }[c.tipo];
    return c.por ? '<div class="corto__porque" hidden><div class="corto__caja-t">' + t + '</div>' + U.parrafos(c.por) + '</div>' : '';
  }
  function tarjeta(c, i, guardado) {
    const k = CAT[c.tipo] || CAT.dato;
    const enGuia = c.guia ? ' <a class="corto__guia" href="#/guias/' + U.esc(c.guia) + '">Ver la guía ›</a>' : '';
    return '<article class="corto corto--' + c.tipo + '" data-i="' + i + '" data-id="' + U.esc(c.id) + '" style="--cat:' + k.c + '" aria-label="' + U.esc(k.n) + '">' +
      '<div class="corto__cont">' +
      '<span class="corto__tag">' + k.n + (c.tema ? ' · ' + U.esc(c.tema) : '') + '</span>' +
      cuerpo(c) + porQue(c) +
      '<p class="corto__fte"><b>Fuente:</b> ' + U.esc(N(c.fuente)) + enGuia + '</p>' +
      '</div>' +
      '<div class="corto__riel">' +
      '<button type="button" class="corto__btn' + (guardado ? ' es-activo' : '') + '" data-acc="guardar" aria-pressed="' + (guardado ? 'true' : 'false') + '">' + ICO.guardar + '<span>' + (guardado ? 'Guardado' : 'Guardar') + '</span></button>' +
      (c.por ? '<button type="button" class="corto__btn" data-acc="porque" aria-expanded="false">' + ICO.porque + '<span>Por qué</span></button>' : '') +
      '</div></article>';
  }
  function tarjetaMazo(c) {
    const md = s => String(s || '');
    if (c.tipo === 'pregunta') return { f: md(c.q), r: '**' + md(c.ops[c.ok]) + '**\n\n' + md(c.por), tema: c.tema };
    if (c.tipo === 'dato') return { f: md(c.t), r: md(c.tx), tema: c.tema };
    if (c.tipo === 'error') return { f: 'Error frecuente: ' + md(c.mal), r: '**Lo correcto:** ' + md(c.bien) + ((c.pistas || []).length ? '\n\n' + c.pistas.map(md).join('\n\n') : ''), tema: c.tema };
    return { f: md(c.tema) + ': ' + md(c.t), r: md(c.tx) + '\n\n**Punto de control:** ' + md(c.control), tema: c.tema };
  }

  /* ------------------------------------------------------------ pantalla */
  let activo = null;     // limpieza de la pantalla abierta

  function cerrar() {
    if (activo) { activo(); activo = null; }
    doc.body.classList.remove('en-cortos');
    doc.querySelectorAll('.cortos-capa').forEach(x => x.remove());
  }

  async function abrir(opc) {
    cerrar();
    const todos = !!(opc && opc.todos);   // false: solo los que aún no viste
    const raiz = doc.createElement('div'); raiz.className = 'cortos-capa'; doc.body.appendChild(raiz);
    doc.body.classList.add('en-cortos');
    raiz.innerHTML = '<div class="cortos" role="region" aria-label="Cortos de miru">' +
      '<div class="cortos__manchas" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '<header class="cortos__cab">' +
      '<a class="cortos__volver" href="#/" aria-label="Salir de los cortos">‹ Cortos</a>' +
      '<span class="cortos__marca">' + (MIRU.gato ? MIRU.gato(26) : '') + '<b>miru</b></span>' +
      '<button type="button" class="cortos__son" data-acc="sonido" aria-pressed="' + sonidoOn() + '" aria-label="Sonido">' + (sonidoOn() ? ICO.sonOn : ICO.sonOff) + '</button>' +
      '</header>' +
      '<div class="cortos__barras" aria-hidden="true"></div>' +
      '<div class="cortos__lista" role="feed" aria-busy="true"><article class="corto corto--carga"><div class="corto__cont"><p>Preparando tus cortos…</p></div></article></div>' +
      '<div class="cortos__miru"><div class="md" data-gesto="neutro">' + gatoMiru('neutro') + '</div>' +
      '<div class="md__globo"><b>miru dice</b><span class="md__texto" aria-live="polite"></span></div></div>' +
      '</div>';
    const miru = Miru(raiz);
    miru.decir('Un momento, estoy buscando tus cortos…', 'pensando');

    let lote;
    try { lote = await cargar(); } catch (e) {
      raiz.querySelector('.cortos__lista').innerHTML = '<article class="corto"><div class="corto__cont"><p>' + U.esc(e.message) + '</p><a class="btn btn--pri" href="#/">Volver</a></div></article>';
      miru.decir('No pude traer los cortos. Revisa tu conexión y vuelve a intentar.', 'confundido');
      return;
    }
    if (!doc.body.contains(raiz)) return;
    const hoy = MIRU.cortos.hoy();
    const est = P().cortos();
    const cuenta = contar(lote, hoy);
    // Los vistos desaparecen del feed, salvo que el alumno pida verlos todos
    const lista = disponibles(lote, hoy).filter(c => todos || !(est[c.id] && est[c.id].v));
    const hayMas = (lote.cortos || []).some(c => c.desde > hoy);
    const manana = hayMas ? 'Mañana llegan 3 cortos más.' : 'Por ahora no hay más cortos nuevos.';
    const verTodos = '<a class="btn btn--pri corto__todos" href="#/cortos/todos">Ver todos los cortos (' + cuenta.total + ')</a>';
    const $l = raiz.querySelector('.cortos__lista');
    $l.removeAttribute('aria-busy');
    $l.innerHTML = lista.map((c, i) => tarjeta(c, i, !!(est[c.id] && est[c.id].g))).join('') +
      '<article class="corto corto--fin" data-i="' + lista.length + '"><div class="corto__cont">' +
      (todos
        ? '<h2 class="corto__t">¡Llegaste al final!</h2><p>' + manana + ' Lo que guardaste está en tu mazo de repaso.</p>' +
          '<a class="btn btn--pri" href="#/flashcards/dificiles/todas">Ir al mazo de repaso</a>'
        : lista.length
          ? '<h2 class="corto__t">¡Llegaste al final!</h2><p>Terminaste los de hoy. ' + manana + ' Los que ya viste no vuelven a salir, pero puedes repasarlos cuando quieras.</p>' + verTodos
          : '<h2 class="corto__t">Ya viste todos los de hoy</h2><p>' + manana + ' Si quieres repasar, puedes volver a ver los que ya viste.</p>' + verTodos) +
      ' <a class="btn" href="#/">Volver a miru</a></div></article>';
    raiz.querySelector('.cortos__barras').innerHTML = lista.map(c => '<i style="--cat:' + (CAT[c.tipo] || CAT.dato).c + '"></i>').join('');
    const $barras = raiz.querySelectorAll('.cortos__barras i');
    miru.decir(todos ? 'Aquí están todos, también los que ya viste. ¡A repasar!'
      : cuenta.nuevos ? (cuenta.nuevos === 1 ? 'Tienes 1 corto nuevo. ¡Desliza hacia arriba!' : 'Tienes ' + cuenta.nuevos + ' cortos nuevos. ¡Desliza hacia arriba!')
        : 'Ya viste todos los de hoy. Si quieres, repásalos con «Ver todos».', cuenta.nuevos || todos ? 'curioso' : 'alegre');

    /* --- estado por tarjeta --- */
    const resp = {};          // i → índice elegido o -1 (tiempo)
    let tReloj = null, iActual = -1, vistas = 0, tQuieto = null;
    const tBienvenida = Date.now() + 1800;   // la bienvenida se lee antes de la primera frase

    function revelar(art, c, elegida) {
      const i = +art.dataset.i;
      if (resp[i] != null) return;
      resp[i] = elegida;
      pararReloj();
      art.classList.add('respondida');
      art.querySelectorAll('.corto__alt').forEach(b => {
        b.disabled = true;
        if (+b.dataset.op === c.ok) b.classList.add('es-bien');
      });
      const bien = elegida === c.ok;
      const qRef = c.ref && MIRU.pregunta(c.ref);
      if (qRef) P().cortoRespondido(c.id, bien, qRef.claseId);   // para «Tu conocimiento»
      if (elegida >= 0 && !bien) art.querySelector('.corto__alt[data-op="' + elegida + '"]').classList.add('es-mal');
      if (elegida < 0) { const a = art.querySelector('.corto__aviso'); a.hidden = false; a.textContent = 'Se acabó el tiempo.'; }
      abrirPorque(art, true);
      sonar(bien ? 'bien' : 'mal');
      if (bien) miru.decir('¡Eso! Sabía que la tenías.', 'muy-feliz');
      else miru.decir(elegida < 0 ? 'Se fue el tiempo. Mira la correcta en verde.' : 'Casi. La correcta está en verde: lee el porqué.', 'preocupado');
    }
    function abrirPorque(art, si) {
      const p = art.querySelector('.corto__porque'), b = art.querySelector('[data-acc="porque"]');
      if (!p) return;
      const abre = si == null ? p.hidden : si;
      p.hidden = !abre;
      if (b) { b.classList.toggle('es-activo', abre); b.setAttribute('aria-expanded', String(abre)); }
      if (abre && !sinMov()) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    function pararReloj() { clearInterval(tReloj); tReloj = null; }
    function iniciarReloj(art, c) {
      pararReloj();
      const i = +art.dataset.i;
      if (resp[i] != null) return;
      const $n = art.querySelector('.corto__reloj b');
      let queda = SEG;
      $n.textContent = queda;
      art.classList.remove('corriendo'); void art.offsetWidth; art.classList.add('corriendo');
      tReloj = setInterval(() => {
        queda -= 1;
        $n.textContent = Math.max(0, queda);
        if (queda > 0 && queda <= 3) sonar('tic');
        if (queda <= 0) revelar(art, c, -1);
      }, 1000);
    }
    function cargarImagen(art) {
      const f = art.querySelector('.corto__fig');
      if (!f || f.dataset.lista) return;
      f.dataset.lista = '1';
      MIRU.guias.asegurar(f.dataset.guia).then(l => {
        const im = l && ((l.imagenes || {})[f.dataset.img] || (MIRU.guiasImg || {})[f.dataset.img]);
        if (!im) { f.remove(); return; }
        f.querySelector('.corto__img').innerHTML = '<img src="' + U.esc(im.src) + '" alt="' + U.esc(im.pie) + '">';
        f.querySelector('figcaption').textContent = 'Imagen: ' + N(im.fuente);
      }).catch(() => f.remove());
    }
    function alVer(art) {
      const i = +art.dataset.i;
      if (i === iActual) return;
      const prev = iActual; iActual = i;
      $barras.forEach((b, k) => { b.classList.toggle('lleno', k < i); b.classList.toggle('actual', k === i); });
      raiz.querySelectorAll('.corto.es-visible').forEach(x => { if (x !== art) x.classList.remove('es-visible', 'corriendo'); });
      art.classList.add('es-visible');
      pararReloj();
      if (i >= lista.length) { if (lista.length) miru.decir(hayMas ? '¡Terminaste! Vuelve mañana por 3 cortos nuevos.' : '¡Terminaste todos los cortos!', 'logro'); return; }
      const c = lista[i];
      P().cortoVisto(c.id);
      vistas += 1;
      if (prev >= 0) sonar('pasa');
      if (c.tipo === 'pregunta') iniciarReloj(art, c);
      if (c.tipo === 'error' && !sinMov()) { art.classList.remove('tachar'); void art.offsetWidth; }
      art.classList.add('tachar');
      const d = DICE[c.tipo] || DICE.dato;
      // el gesto de bienvenida (curioso o alegre) se queda un momento antes del gesto del corto
      const gT = GESTO_TIPO[c.tipo] || 'neutro', espera = tBienvenida - Date.now();
      const frase = d[vistas % d.length];
      if (espera > 0) setTimeout(() => { if (iActual === i && resp[i] == null) miru.decir(frase, gT); }, espera);
      else miru.decir(frase, gT);
      if (c.tipo === 'error') miru.luego('idea', Math.max(espera, 0) + 1500, () => iActual === i);
      if (c.tipo === 'paso') miru.luego('alerta', Math.max(espera, 0) + 2200, () => iActual === i);
      const sig = $l.querySelector('.corto[data-i="' + (i + 1) + '"]');
      if (sig) cargarImagen(sig);
      cargarImagen(art);
    }

    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting && e.intersectionRatio >= 0.6) alVer(e.target);
    }), { root: $l, threshold: [0.6] });
    $l.querySelectorAll('.corto').forEach(c => io.observe(c));

    // Si se queda quieto un rato, miru llama la atención
    const despierta = () => {
      clearTimeout(tQuieto);
      tQuieto = setTimeout(() => { if (iActual < lista.length) miru.decir('¿Sigues ahí? Desliza hacia arriba para el siguiente.', 'curioso'); }, 15000);
    };
    $l.addEventListener('scroll', despierta, { passive: true });
    despierta();

    raiz.addEventListener('click', e => {
      const son = e.target.closest('[data-acc="sonido"]');
      if (son) {
        const on = !sonidoOn(); ponerSonido(on);
        son.setAttribute('aria-pressed', String(on)); son.innerHTML = on ? ICO.sonOn : ICO.sonOff;
        miru.decir(on ? 'Sonido encendido.' : 'Sonido apagado.');
        if (on) sonar('pasa');
        return;
      }
      const art = e.target.closest('.corto'); if (!art || !art.dataset.id) return;
      const c = lista[+art.dataset.i]; if (!c) return;
      const alt = e.target.closest('.corto__alt');
      if (alt && c.tipo === 'pregunta') { revelar(art, c, +alt.dataset.op); return; }
      const b = e.target.closest('.corto__btn'); if (!b) return;
      if (b.dataset.acc === 'porque') {
        if (c.tipo === 'pregunta' && resp[+art.dataset.i] == null) { revelar(art, c, -2); return; }
        abrirPorque(art);
      }
      if (b.dataset.acc === 'guardar') {
        const ya = b.classList.toggle('es-activo');
        b.setAttribute('aria-pressed', String(ya));
        b.querySelector('span').textContent = ya ? 'Guardado' : 'Guardar';
        P().guardarCorto(c.id, ya ? tarjetaMazo(c) : null);
        if (ya) { sonar('guarda'); miru.decir('Lo guardé en tu mazo de repaso.', 'completado'); }
        else miru.decir('Listo, lo quité del mazo.');
      }
    });

    activo = () => { pararReloj(); clearTimeout(tQuieto); miru.parar(); io.disconnect(); };
  }

  // Al salir de los cortos vuelve la barra de abajo
  global.addEventListener('hashchange', () => { if (!/^#\/cortos/.test(global.location.hash)) cerrar(); });

  MIRU.cortos = { abrir, cerrar, cargar, disponibles, contar, hoy: () => hoyLima(), hoyLima, sonidoOn };
})(window);
