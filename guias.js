/* =========================================================================
   miru · GUÍAS DE PROCEDIMIENTOS PASO A PASO
   · Cada paso tiene su imagen (diapositiva de clase citada o esquema hecho
     para miru), qué hacer, por qué y el error frecuente.
   · Datos: MIRU.guiasIndice (va en el paquete) y MIRU.guiasLotes[id] (texto)
     + MIRU.guiasImg (imágenes), que se cargan al abrir la guía.
     En la publicación cada guía es un archivo cifrado aparte.
   · Avance: se guarda como caso «guia:<id>» (se sincroniza con el resto).
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const P = () => MIRU.progreso;

  const indice = () => MIRU.guiasIndice || {};
  const lista = () => Object.values(indice()).sort((a, z) => (a.orden || 99) - (z.orden || 99));
  const lote = id => (MIRU.guiasLotes || {})[id] || null;
  const hecha = id => { const c = P().caso('guia:' + id); return !!(c && c.completado); };

  /* ============================================================ portada */
  function portada() {
    const V = MIRU.vistas;
    const gs = lista();
    if (!gs.length) return '<header class="titulo-grande"><h1>Guías de procedimientos</h1><p>Todavía no hay guías en este curso.</p></header>';
    const grupos = [];
    gs.forEach(g => { let x = grupos.find(y => y.t === g.grupo); if (!x) grupos.push(x = { t: g.grupo, l: [] }); x.l.push(g); });
    const n = gs.filter(g => hecha(g.id)).length;
    return '<header class="titulo-grande"><h1>Guías de procedimientos</h1><p>Paso a paso y con una imagen en cada paso. ' +
      (n ? 'Has repasado ' + n + ' de ' + gs.length + '.' : gs.length + ' guías.') + '</p></header>' +
      grupos.map(x => V.grupo(x.t, x.l.map(g => V.fila({
        href: '#/guias/' + g.id, ico: V.icoFijo('pasos', hecha(g.id) ? 'verde' : 'azul'),
        t: U.esc(g.titulo), s: U.esc(g.resumen) + (g.ecoe ? ' · tiene estación ECOE' : ''), v: (hecha(g.id) ? '✓ ' : '') + g.n + ' pasos'
      })))).join('') +
      '<p class="nota">Las imágenes salen de las diapositivas de clase de Cirugía I (cada una dice de qué diapositiva) o son esquemas hechos para miru.</p>';
  }

  /* ============================================================== carga */
  function cargarAbierto(g) {
    return (g.archivos || []).reduce((pr, ruta) => pr.then(() => new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = ruta + '?v=' + encodeURIComponent((MIRU.contenido && MIRU.contenido.version) || '');
      s.onload = () => ok(); s.onerror = () => mal(new Error('No se pudo cargar ' + ruta));
      document.head.appendChild(s);
    })), Promise.resolve());
  }
  async function cargarCifrado(id) {
    const v = encodeURIComponent((MIRU.contenido && MIRU.contenido.version) || '');
    const ruta = MIRU.contenido.rutaGuias || 'guia-';
    const res = await fetch(ruta + id + '.json?v=' + v, { cache: 'no-cache' });
    if (!res.ok) throw new Error('No se pudo descargar la guía (' + res.status + ').');
    const d = await MIRU.contenido.descifrarExtra(await res.json());
    (MIRU.guiasLotes = MIRU.guiasLotes || {})[id] = d;
  }
  async function asegurar(id) {
    if (lote(id)) return lote(id);
    const g = indice()[id]; if (!g) return null;
    if (MIRU.contenido && MIRU.contenido.rutaGuias) await cargarCifrado(id);
    else await cargarAbierto(g);
    return lote(id);
  }
  const imagen = (l, k) => (l.imagenes || {})[k] || (MIRU.guiasImg || {})[k] || null;

  /* ============================================================== visor */
  function figura(l, k, i) {
    const im = imagen(l, k);
    if (!im) return '';
    return '<figure class="guia__fig"><img src="' + U.esc(im.src) + '" alt="' + U.esc(im.pie) + '"' + (i ? ' loading="lazy"' : '') + '>' +
      '<figcaption>' + U.esc(im.pie) + '<small>Fuente: ' + U.esc(im.fuente) + '</small></figcaption></figure>';
  }
  function paso(l, p, i) {
    return '<article class="guia__paso">' + figura(l, p.img, i) +
      '<h2 class="guia__pt"><span class="guia__num">' + (i + 1) + '</span>' + U.esc(p.t) + '</h2>' +
      U.parrafos(p.texto) +
      (p.clave ? '<div class="capa capa--curso"><div class="capa__t">Por qué</div>' + U.parrafos(p.clave) + '</div>' : '') +
      (p.error ? '<div class="capa capa--aviso"><div class="capa__t">Error frecuente</div>' + U.parrafos(p.error) + '</div>' : '') +
      '</article>';
  }
  function antes(l) {
    const a = l.antes; if (!a) return '';
    return '<details class="tarjeta guia__antes"' + (a.abierto ? ' open' : '') + '><summary>Antes de empezar: para qué y qué material</summary>' +
      (a.para ? '<p><strong>Para qué:</strong> ' + U.md(a.para) + '</p>' : '') +
      (a.material && a.material.length ? '<p><strong>Material</strong></p><ul>' + a.material.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul>' : '') +
      (a.ojo ? '<div class="capa capa--aviso"><div class="capa__t">Ojo</div>' + U.parrafos(a.ojo) + '</div>' : '') + '</details>';
  }
  function final(l, g) {
    const est = g.ecoe && MIRU.estacionEcoe && MIRU.estacionEcoe(g.ecoe);
    const lec = g.tema && MIRU.temaPorId(g.tema);
    return '<article class="guia__paso guia__fin"><h2 class="guia__pt">Lo que no se te puede olvidar</h2>' +
      '<ul class="guia__perlas">' + (l.perlas || []).map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul>' +
      '<div class="tira">' +
      (est ? '<a class="btn btn--pri" href="#/ecoe/' + U.esc(est.id) + '">Practícalo en el ECOE: ' + U.esc(est.nombre) + '</a>' : '') +
      (lec ? '<a class="btn" href="' + MIRU.rutaTema(g.tema) + '">Leer la lección</a>' : '') +
      '<button class="btn" type="button" data-guia="inicio">Repasar desde el paso 1</button>' +
      '<a class="btn" href="#/guias">Otras guías</a></div>' +
      (l.fuentes && l.fuentes.length ? '<p class="nota guia__fuentes"><strong>Fuentes:</strong> ' + l.fuentes.map(U.esc).join(' · ') + '</p>' : '') +
      '</article>';
  }

  async function abrir(raiz, id) {
    const g = indice()[id];
    if (!g) { raiz.innerHTML = MIRU.vistas.noEncontrado(); return; }
    raiz.innerHTML = '<header class="titulo-grande"><h1>' + U.esc(g.titulo) + '</h1><p>' + g.n + ' pasos · cargando…</p></header>';
    let l;
    try { l = await asegurar(id); } catch (e) { l = null; }
    if (!l) {
      raiz.innerHTML = '<header class="titulo-grande"><h1>' + U.esc(g.titulo) + '</h1></header><div class="nota-adhesiva nota-rosa"><p>No se pudo abrir la guía. Revisa tu conexión e inténtalo otra vez.</p><p><button class="btn btn--sm" type="button" data-guia="reintentar">Reintentar</button></p></div>';
      raiz.querySelector('[data-guia="reintentar"]').addEventListener('click', () => abrir(raiz, id));
      return;
    }
    const N = l.pasos.length;   // el paso N es el cierre
    let i = 0, todo = false;
    raiz.innerHTML = '<header class="titulo-grande"><h1>' + U.esc(l.titulo) + '</h1><p>' + N + ' pasos' + (hecha(id) ? ' · ya la repasaste' : '') + '</p></header>' +
      antes(l) +
      '<div class="guia__barra"><span class="guia__cuenta" aria-live="polite"></span><span class="guia__mini">' +
      '<button class="btn btn--sm" type="button" data-guia="ant2" aria-label="Paso anterior">‹</button><button class="btn btn--sm" type="button" data-guia="sig2" aria-label="Paso siguiente">›</button>' +
      '<button class="btn btn--sm" type="button" data-guia="modo"></button></span></div>' +
      '<div class="guia__pts" role="tablist" aria-label="Pasos">' + l.pasos.map((p, k) =>
        '<button type="button" class="guia__pto" data-paso="' + k + '" aria-label="Paso ' + (k + 1) + ': ' + U.esc(p.t) + '"></button>').join('') +
      '<button type="button" class="guia__pto guia__pto--fin" data-paso="' + N + '" aria-label="Resumen"></button></div>' +
      '<div class="guia__vista"></div>' +
      '<div class="tira guia__nav"><button class="btn" type="button" data-guia="ant">← Anterior</button><button class="btn btn--pri" type="button" data-guia="sig">Siguiente →</button></div>';
    const $v = raiz.querySelector('.guia__vista'), $c = raiz.querySelector('.guia__cuenta'),
      $ant = raiz.querySelector('[data-guia="ant"]'), $sig = raiz.querySelector('[data-guia="sig"]'),
      $modo = raiz.querySelector('[data-guia="modo"]'), $nav = raiz.querySelector('.guia__nav'), $pts = raiz.querySelector('.guia__pts');

    function pintar(mover) {
      $modo.textContent = todo ? 'Ver de a un paso' : 'Ver todos los pasos';
      $nav.hidden = todo; $pts.hidden = todo; $ant2.hidden = $sig2.hidden = todo;
      if (todo) {
        $c.textContent = 'Todos los pasos';
        $v.innerHTML = l.pasos.map((p, k) => paso(l, p, k)).join('') + final(l, g);
      } else {
        $c.textContent = i < N ? 'Paso ' + (i + 1) + ' de ' + N : 'Resumen';
        $v.innerHTML = i < N ? paso(l, l.pasos[i], i) : final(l, g);
        $ant.disabled = $ant2.disabled = i === 0;
        $sig2.disabled = i >= N;
        $sig.hidden = i >= N;
        $sig.textContent = i === N - 1 ? 'Terminar →' : 'Siguiente →';
        $pts.querySelectorAll('.guia__pto').forEach((b, k) => { b.classList.toggle('es-actual', k === i); b.classList.toggle('es-visto', k < i); });
        // precarga la imagen siguiente
        const sig = l.pasos[i + 1]; if (sig) { const im = imagen(l, sig.img); if (im) { const x = new Image(); x.src = im.src; } }
      }
      if (i >= N && !hecha(id)) P().completarCaso('guia:' + id);
      const ini = $v.querySelector('[data-guia="inicio"]');
      if (ini) ini.addEventListener('click', () => { todo = false; i = 0; pintar(true); });
      if (mover) raiz.querySelector('.guia__barra').scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    const ir = k => { if (k < 0 || k > N) return; i = k; pintar(true); };
    $ant.addEventListener('click', () => ir(i - 1));
    const $ant2 = raiz.querySelector('[data-guia="ant2"]'), $sig2 = raiz.querySelector('[data-guia="sig2"]');
    $ant2.addEventListener('click', () => ir(i - 1)); $sig2.addEventListener('click', () => ir(i + 1));
    $sig.addEventListener('click', () => ir(i + 1));
    $modo.addEventListener('click', () => { todo = !todo; pintar(false); });
    $pts.addEventListener('click', e => { const b = e.target.closest('[data-paso]'); if (b) ir(+b.dataset.paso); });
    // deslizar con el dedo
    let x0 = null, y0 = null;
    $v.addEventListener('touchstart', e => { if (todo) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    $v.addEventListener('touchend', e => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) ir(i + (dx < 0 ? 1 : -1));
    }, { passive: true });
    // flechas del teclado (solo mientras esta guía está en pantalla)
    const tecla = e => {
      if (!raiz.isConnected || !raiz.querySelector('.guia__vista')) { document.removeEventListener('keydown', tecla); return; }
      if (todo || /input|textarea|select/i.test((e.target && e.target.tagName) || '')) return;
      if (e.key === 'ArrowRight') ir(i + 1); else if (e.key === 'ArrowLeft') ir(i - 1);
    };
    document.addEventListener('keydown', tecla);
    pintar(false);
  }

  /** Guías ligadas a una estación ECOE o a un tema. */
  const enlazadas = (campo, id) => lista().filter(g => g[campo] === id);

  MIRU.guias = { enlazadas, portada, abrir, lista, asegurar, hecha };
})(window);
