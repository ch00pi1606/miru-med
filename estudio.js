/* =========================================================================
   miru · ESTUDIO RÁPIDO (etapa 2)
   · Súper resúmenes: lo esencial de cada tema de un módulo en una sola
     página (concepto ancla + «si solo recuerdas cinco cosas»; lo
     imprescindible y los errores frecuentes, plegados).
   · Buscador: busca en temas, resúmenes, flashcards y estaciones ECOE,
     sin importar tildes ni mayúsculas. Todo ocurre en el celular: la
     búsqueda no sale a internet.
   Solo lee el contenido; nunca escribe en el progreso.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;

  /* ------------------------------------------------ utilidades de texto */
  const NO_TEXTO = ['id', 'svg', 'figura', 'fuentes', 'fuentesTema', 'fuenteClase', 'img', 'src', 'imagen', 'tipo', 'usos', 'clave'];
  function plano(s) {
    return String(s || '').replace(/\[\[ref:[^\]]*\]\]/gi, '').replace(/<[^>]*>/g, ' ').replace(/\*\*|__|`|\[\[|\]\]/g, '').replace(/(^|[\s(«"])\*([^*\n]+)\*/g, '$1$2').replace(/\s+([.,;:])/g, '$1').replace(/\s+/g, ' ').trim();
  }
  function textos(o, out, prof) {
    out = out || []; prof = prof || 0;
    if (prof > 8 || o == null) return out;
    if (typeof o === 'string') { if (!/^\s*<svg/i.test(o)) { const t = plano(o); if (t) out.push(t); } return out; }
    if (Array.isArray(o)) { o.forEach(x => textos(x, out, prof + 1)); return out; }
    if (typeof o === 'object') Object.keys(o).forEach(k => { if (NO_TEXTO.indexOf(k) < 0) textos(o[k], out, prof + 1); });
    return out;
  }
  /** Normaliza letra por letra para que las posiciones coincidan con el original. */
  function normal1a1(s) {
    let r = '';
    for (const ch of s) { const n = ch.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); r += (n || ch).charAt(0) || ' '; }
    return r;
  }
  const terminos = q => U.normal(q).split(' ').filter(t => t.length >= 2);

  /* ------------------------------------------------------- índice */
  let indice = null;
  function armarIndice() {
    const temas = [];
    MIRU.datos.clases.forEach(c => (c.temas || []).forEach(t => {
      const m = MIRU.modulo(c.modulo);
      const r = t.resumen || {};
      const campos = [
        { peso: 12, et: 'Tema', tx: [plano(t.nombre)] },
        { peso: 6, et: 'Concepto ancla', tx: t.conceptoAncla ? [plano(t.conceptoAncla)] : [] },
        { peso: 4, et: 'Resumen', tx: textos(r) },
        { peso: 3, et: 'Flashcard', tx: textos((t.flashcards || []).map(f => [f.frente, f.reverso])) },
        { peso: 1, et: 'Lectura', tx: textos([t.subtitulo, t.secciones, t.laminas]) }
      ].map(f => Object.assign(f, { nx: f.tx.map(normal1a1) }, { cx: f.tx.map(t => normal1a1(t).replace(/[^a-z0-9]/g, '')) }));
      temas.push({ tipo: 'tema', id: t.id, nombre: t.nombre, donde: (m ? m.nombre + ' · ' : '') + (c.nombre || ''), href: MIRU.rutaTema(t.id), campos,
        todo: campos.map(f => f.nx.join(' ')).join(' ') });
    }));
    (MIRU.estacionesEcoe ? MIRU.estacionesEcoe() : []).forEach(e => {
      const campos = [{ peso: 12, et: 'Estación', tx: [plano(e.nombre)] }, { peso: 4, et: 'De qué trata', tx: [plano(e.resumen)] },
        { peso: 2, et: 'Casos', tx: (e.casos || []).map(c => plano(c.titulo)) }].map(f => Object.assign(f, { nx: f.tx.map(normal1a1) }, { cx: f.tx.map(t => normal1a1(t).replace(/[^a-z0-9]/g, '')) }));
      temas.push({ tipo: 'ecoe', id: e.id, nombre: e.nombre, donde: e.bloque === 'esp' ? 'ECOE Especialidades' : 'ECOE Generalidades',
        href: '#/ecoe/' + e.id + '/sim', campos, todo: campos.map(f => f.nx.join(' ')).join(' ') });
    });
    // versión «pegada» (sin espacios ni guiones) para que «birads» encuentre «BI-RADS»
    temas.forEach(it => { it.pegado = it.campos.map(f => f.cx.join(' ')).join(' '); });
    indice = temas;
  }

  /* Preguntas del banco: índice aparte (son miles) y se arma solo al buscar. */
  let indicePreg = null;
  function armarIndicePreg() {
    indicePreg = Object.keys(MIRU.banco || {}).map(id => {
      const p = MIRU.banco[id];
      const enun = plano(p.enunciado), alts = (p.alternativas || []).map(a => plano(a.texto)).join(' · '), exp = plano(p.explicacion);
      const campos = [{ peso: 4, et: 'Pregunta', tx: enun }, { peso: 2, et: 'Alternativas', tx: alts }, { peso: 1, et: 'Explicación', tx: exp }]
        .map(f => Object.assign(f, { nx: normal1a1(f.tx) }, { cx: normal1a1(f.tx).replace(/[^a-z0-9]/g, '') }));
      return { id, temaId: p.temaId, campos, todo: campos.map(f => f.nx).join(' '), pegado: campos.map(f => f.cx).join(' ') };
    });
  }
  function buscarPreguntas(q) {
    const ts = terminos(q);
    if (!ts.length) return [];
    if (!indicePreg) armarIndicePreg();
    const res = [];
    indicePreg.forEach(it => {
      if (!ts.every(t => it.todo.indexOf(t) >= 0 || it.pegado.indexOf(t) >= 0)) return;
      let puntos = 0, mejor = null;
      it.campos.forEach(f => {
        const hits = ts.filter(t => f.nx.indexOf(t) >= 0 || f.cx.indexOf(t) >= 0).length;
        if (!hits) return;
        const p = f.peso * hits;
        puntos += p;
        if (!mejor || p > mejor.p) mejor = { p, f };
      });
      res.push({ it, puntos });
    });
    return res.sort((a, b) => b.puntos - a.puntos);
  }

  function fragmento(tx, nx, ts) {
    let pos = -1, largo = 0;
    ts.forEach(t => { const i = nx.indexOf(t); if (i >= 0 && (pos < 0 || i < pos)) { pos = i; largo = t.length; } });
    if (pos < 0) return U.esc(U.recorta ? U.recorta(tx, 140) : tx.slice(0, 140));
    const ini = Math.max(0, pos - 60), fin = Math.min(tx.length, pos + largo + 90);
    const trozo = tx.slice(ini, fin), ntrozo = nx.slice(ini, fin);
    // marcar todas las coincidencias dentro del trozo
    const marcas = [];
    ts.forEach(t => { let i = ntrozo.indexOf(t); while (i >= 0) { marcas.push([i, i + t.length]); i = ntrozo.indexOf(t, i + t.length); } });
    marcas.sort((a, b) => a[0] - b[0]);
    let h = '', k = 0;
    marcas.forEach(([a, b]) => { if (a < k) return; h += U.esc(trozo.slice(k, a)) + '<mark>' + U.esc(trozo.slice(a, b)) + '</mark>'; k = b; });
    h += U.esc(trozo.slice(k));
    return (ini > 0 ? '…' : '') + h + (fin < tx.length ? '…' : '');
  }

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function buscar(q) {
    const ts = terminos(q);
    if (!ts.length) return [];
    if (!indice) armarIndice();
    const frase = ts.join(' ');
    const palabra = ts.map(t => new RegExp('(^|[^a-z0-9])' + esc(t)));
    const res = [];
    indice.forEach(it => {
      if (!ts.every(t => it.todo.indexOf(t) >= 0 || it.pegado.indexOf(t) >= 0)) return;
      let puntos = 0, mejor = null;
      // Cada parte del tema (título, ancla, resumen…) aporta su MEJOR coincidencia, más un
      // pequeño extra si se repite: así no gana el tema que solo menciona mucho la palabra.
      it.campos.forEach(f => {
        let top = 0, veces = 0;
        f.nx.forEach((n, i) => {
          const c = f.cx[i];
          const hits = ts.filter(t => n.indexOf(t) >= 0 || c.indexOf(t) >= 0).length;
          if (!hits) return;
          veces++;
          // vale más la palabra entera que el pedazo («rectal» ≠ «colorrectal») y la frase tal cual
          const enteras = palabra.filter(r => r.test(n)).length;
          const p = f.peso * (hits + enteras) + (enteras === ts.length ? f.peso * 2 : 0) + (ts.length > 1 && n.indexOf(frase) >= 0 ? f.peso * 3 : 0);
          if (p > top) top = p;
          if (!mejor || p > mejor.p || (p === mejor.p && f.peso > mejor.f.peso)) mejor = { p, f, i };
        });
        puntos += top + Math.min(veces - 1, 4) * (veces ? 1 : 0);
      });
      if (!mejor) return;
      const f = mejor.f;
      res.push({ it, puntos, et: f.et, frag: f.peso >= 12 && ts.every(t => f.nx[mejor.i].indexOf(t) >= 0) ? '' : fragmento(f.tx[mejor.i], f.nx[mejor.i], ts) });
    });
    return res.sort((a, b) => b.puntos - a.puntos);
  }

  /* -------------------------------------------------- vista: buscador */
  let ultima = '';
  function vistaBuscar() {
    return '<header class="titulo-grande"><h1>Buscar</h1><p>En los temas, sus resúmenes, las flashcards, las estaciones ECOE y las preguntas del banco.</p></header>' +
      '<form class="campo buscador" role="search" data-form="buscar">' +
      '<label class="campo__l" for="qBuscar">¿Qué quieres repasar?</label>' +
      '<input id="qBuscar" type="search" autocomplete="off" enterkeyhint="search" placeholder="Ej.: Gustilo, apendicitis, sonda nasogástrica" value="' + U.esc(ultima) + '">' +
      '</form><div id="resBuscar" aria-live="polite"></div>';
  }
  function pintarResultados(cont, q) {
    ultima = q;
    const ts = terminos(q);
    if (!ts.length) { cont.innerHTML = q.trim() ? '<p class="nota">Escribe al menos 2 letras.</p>' : ''; return; }
    const res = buscar(q), preg = buscarPreguntas(q);
    if (!res.length && !preg.length) { cont.innerHTML = '<p class="nota">No encontré «' + U.esc(q) + '». Prueba con otra palabra o sin abreviaturas.</p>'; return; }
    const temas = res.filter(r => r.it.tipo === 'tema'), ecoe = res.filter(r => r.it.tipo === 'ecoe');
    const fila = r => '<li><a class="fila busq" href="' + U.esc(r.it.href) + '"><span class="fila__tx">' +
      '<span class="fila__t">' + U.esc(r.it.nombre) + '</span>' +
      '<span class="fila__s">' + U.esc(r.it.donde) + (r.frag ? '</span><span class="busq__frag"><b>' + U.esc(r.et) + ':</b> ' + r.frag : '') + '</span>' +
      '</span>' + MIRU.icono('chevron', 'fila__chev') + '</a></li>';
    const MAX = 30, MAXP = 25;
    const filaPreg = r => {
      const p = MIRU.banco[r.it.id], tr = MIRU.temaPorId(r.it.temaId), ts2 = terminos(q);
      const enun = r.it.campos[0];
      const otro = r.it.campos.slice(1).find(f => ts2.some(t => f.nx.indexOf(t) >= 0) && !ts2.every(t => enun.nx.indexOf(t) >= 0));
      const r2 = MIRU.progreso.pregunta(r.it.id);
      return '<li><a class="fila busq" href="#/pregunta/' + encodeURIComponent(r.it.id) + '"><span class="fila__tx">' +
        '<span class="fila__t busq__preg">' + fragmento(enun.tx, enun.nx, ts2) + '</span>' +
        '<span class="fila__s">' + U.esc(tr ? tr.tema.nombre : 'Banco de preguntas') +
        (r2 ? (r2.ultimoAcierto ? ' · ✓ la acertaste' : ' · ✗ la fallaste') : '') + '</span>' +
        (otro ? '<span class="busq__frag"><b>' + U.esc(otro.et) + ':</b> ' + fragmento(otro.tx, otro.nx, ts2) + '</span>' : '') +
        '</span>' + MIRU.icono('chevron', 'fila__chev') + '</a></li>';
    };
    const total = res.length + preg.length;
    cont.innerHTML = '<p class="nota">' + total + ' resultado' + (total === 1 ? '' : 's') + (temas.length > MAX || preg.length > MAXP ? ' · se muestran los más cercanos' : '') + '</p>' +
      (temas.length ? '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t">Temas</h2></div><ul class="lista lista--sin-ico">' + temas.slice(0, MAX).map(fila).join('') + '</ul></section>' : '') +
      (ecoe.length ? '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t">Estaciones ECOE</h2></div><ul class="lista lista--sin-ico">' + ecoe.map(fila).join('') + '</ul></section>' : '') +
      (preg.length ? '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t">Preguntas del banco (' + preg.length + ')</h2></div><ul class="lista lista--sin-ico">' + preg.slice(0, MAXP).map(filaPreg).join('') + '</ul>' +
        (preg.length > MAXP ? '<p class="grupo__pie">Hay ' + (preg.length - MAXP) + ' preguntas más: agrega otra palabra para afinar la búsqueda.</p>' : '') + '</section>' : '');
  }
  function activarBuscar(raiz) {
    const inp = raiz.querySelector('#qBuscar'), cont = raiz.querySelector('#resBuscar');
    if (!inp) return;
    let t = null;
    inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => pintarResultados(cont, inp.value), 160); });
    raiz.querySelector('[data-form="buscar"]').addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); pintarResultados(cont, inp.value); inp.blur(); });
    if (ultima) pintarResultados(cont, ultima);
    setTimeout(() => { if (!ultima) inp.focus(); }, 50);
  }

  /* ------------------------------------------ vista: súper resúmenes */
  const conResumen = t => !!(t.conceptoAncla || (t.resumen && ((t.resumen.cinco || []).length || (t.resumen.imprescindible || []).length)));
  function listaMd(a) { return '<ul>' + a.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul>'; }

  function vistaIndice() {
    const bloques = MIRU.bloquesCiclo().map(b => {
      const mods = MIRU.modulosDe(b.id).map(m => {
        const n = MIRU.temasDe(m.id).filter(x => conResumen(x.tema)).length;
        if (!n) return '';
        return '<li><a class="fila" href="#/resumenes/' + U.esc(m.id) + '"><span class="fila__ico" data-color="amarillo" aria-hidden="true">' + MIRU.icono('bombilla') + '</span>' +
          '<span class="fila__tx"><span class="fila__t">' + U.esc(m.nombre) + '</span><span class="fila__s">' + n + ' tema' + (n === 1 ? '' : 's') + ' en lectura rápida</span></span>' +
          MIRU.icono('chevron', 'fila__chev') + '</a></li>';
      }).join('');
      return mods ? '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t">' + U.esc(b.nombre) + '</h2></div><ul class="lista">' + mods + '</ul></section>' : '';
    }).join('');
    return '<header class="titulo-grande"><h1>Súper resúmenes</h1><p>Lo esencial de cada tema para leer rápido antes del examen.</p></header>' +
      (bloques || MIRU.ui.vacio('bombilla', 'Aún no hay resúmenes', ''));
  }

  function vistaModulo(moduloId) {
    const m = MIRU.modulo(moduloId);
    if (!m) return null;
    const temas = MIRU.temasDe(m.id).filter(x => conResumen(x.tema));
    const tarjetas = temas.map(({ tema: t }, k) => {
      U.limpiarNombres(t);
      const r = t.resumen || {};
      const plegado = (tit, arr) => arr && arr.length ? '<details class="acor"><summary class="acor__b">' + tit + '</summary><div class="acor__c">' + listaMd(arr) + '</div></details>' : '';
      return '<article class="tarjeta sres" id="sr-' + U.esc(t.id) + '">' +
        '<p class="sres__n">' + (k + 1) + ' / ' + temas.length + '</p>' +
        '<h2 class="sres__t"><a href="' + U.esc(MIRU.rutaTema(t.id)) + '">' + U.esc(t.nombre) + '</a></h2>' +
        (t.conceptoAncla ? '<p class="sres__ancla">' + U.md(t.conceptoAncla) + '</p>' : '') +
        ((r.cinco || []).length ? '<h3 class="sres__h">Si solo recuerdas cinco cosas</h3><ol class="sres__cinco">' + r.cinco.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ol>' : '') +
        plegado('Imprescindible', r.imprescindible) + plegado('Errores frecuentes', r.errores) +
        '</article>';
    }).join('');
    return '<header class="titulo-grande"><h1>' + U.esc(m.nombre) + '</h1><p>Súper resumen · ' + temas.length + ' tema' + (temas.length === 1 ? '' : 's') + '. Toca el título para abrir el tema completo.</p></header>' +
      (tarjetas || MIRU.ui.vacio('bombilla', 'Este módulo aún no tiene resúmenes', ''));
  }

  /* ------------------------------------- vista: una pregunta del banco */
  function vistaPregunta(id) {
    const p = MIRU.pregunta(id);
    if (!p) return null;
    const tr = MIRU.temaPorId(p.temaId);
    return '<header class="titulo-grande"><h1>Pregunta del banco</h1><p>' + (tr ? U.esc(tr.tema.nombre) + ' · ' : '') + 'Respóndela: cuenta en tu progreso y, si la fallas, va a «Para repasar».</p></header>' +
      '<div class="tira" style="margin-bottom:14px">' +
      '<button class="btn" data-ir="#/buscar" type="button">← Volver a la búsqueda</button>' +
      (tr ? '<button class="btn" data-ir="' + U.esc(MIRU.rutaTema(tr.tema.id)) + '" type="button">📖 Abrir el tema</button>' : '') + '</div>' +
      '<div class="tarjeta">' + MIRU.preguntas.render(p, { incrustada: true }) + '</div>';
  }

  MIRU.estudio = { buscar, buscarPreguntas, vistaPregunta, vistaBuscar, activarBuscar, vistaIndice, vistaModulo, conResumen, _reiniciar: () => { indice = null; } };
})(window);
