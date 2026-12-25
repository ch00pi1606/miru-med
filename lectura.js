/* =========================================================================
   miru · LEER Y SUBRAYAR (modo de la lección)
   El tema de corrido, sin preguntas ni ejercicios intercalados, para leerlo
   de principio a fin y subrayar. El subrayado se guarda en el progreso del
   alumno (temas[temaId].subrayados) y viaja con él al sincronizar.
   Cada subrayado guarda el bloque, la posición y el texto marcado; si el
   texto del tema cambia, se vuelve a ubicar buscando ese mismo texto.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const P = () => MIRU.progreso;
  const doc = global.document;

  /* ------------------------------------------------------- contenido */
  const sinIcono = s => String(s || '').replace(/^[^\p{L}\p{N}¿¡«"(]+/u, '').trim();
  const par = s => U.parrafos(s || '');
  const lista = arr => '<ul>' + arr.map(x => '<li>' + (typeof x === 'string' ? U.md(x)
    : '<strong>' + U.md(x.t) + '</strong>' + (x.d ? ' — ' + U.md(x.d) : '')) + '</li>').join('') + '</ul>';

  function dual(s) {
    return [
      [sinIcono(s.etCurso) || 'Lo que enseña el curso', s.curso],
      [sinIcono(s.etOtra) || 'Evidencia actual', s.evidencia || s.actual],
      ['Por qué la diferencia', s.porQue],
      ['Qué responder en el examen', s.responder]
    ].filter(x => x[1]).map(x => '<p class="lec__sub">' + U.esc(x[0]) + '</p>' + par(x[1])).join('');
  }

  /** Lista ordenada de piezas de lectura: títulos, figuras y bloques subrayables. */
  function piezas(t) {
    const out = [];
    if (t.conceptoAncla) out.push({ id: 'ancla', et: 'Concepto ancla', html: par(t.conceptoAncla) });

    let bloque = null;
    (t.laminas || []).forEach(l => {
      if (l.bloque && l.bloque !== bloque) { bloque = l.bloque; out.push({ h2: l.bloque }); }
      out.push({ h3: l.titulo });
      if (l.docente) out.push({ id: l.id + ':d', html: par(l.docente) });
      if (l.clave && l.clave.length) out.push({ id: l.id + ':k', et: 'Para el examen', html: lista(l.clave) });
      if (l.figura) out.push({ fig: MIRU.laminas.figura(l.figura) });
      if (l.tabla) out.push({ id: l.id + ':t', html: MIRU.vistas.tabla(l.tabla) });
      if (l.explicacion) out.push({ id: l.id + ':e', html: par(l.explicacion) });
      if (l.complemento) out.push({ id: l.id + ':c', et: 'Lo que completa la bibliografía', html: par(l.complemento) });
      if (l.evidencia) out.push({ id: l.id + ':v', html: dual(l.evidencia) });
      out.push({ visto: 'lam-' + l.id });
    });

    const secs = [];
    (t.secciones || []).forEach((s, i) => {
      const id = 's' + i;
      let html = '';
      switch (s.tipo) {
        case 'pregunta': case 'esquema': case 'caso': return;
        case 'tabla': html = (s.intro ? par(s.intro) : '') + MIRU.vistas.tabla(s.tabla) + (s.nota ? par(s.nota) : ''); break;
        case 'dual': html = dual(s); break;
        case 'lista': html = (s.intro ? par(s.intro) : '') + lista(s.items || []); break;
        case 'acordeon': html = (s.items || []).map(x => '<p class="lec__sub">' + U.md(x.titulo) + '</p>' + par(x.texto)).join(''); break;
        case 'figura':
          if (s.titulo) secs.push({ h3: s.titulo });
          if (s.intro) secs.push({ id, html: par(s.intro) });
          secs.push({ fig: MIRU.laminas.figura(s.figura) }, { visto: 'sec-' + t.id + '-' + i });
          return;
        default: html = par(s.texto);
      }
      if (!html) return;
      if (s.titulo) secs.push({ h3: s.titulo });
      secs.push({ id, html }, { visto: 'sec-' + t.id + '-' + i });
    });
    if (secs.length) {
      if ((t.laminas || []).length) out.push({ h2: 'Para profundizar' });
      out.push(...secs);
    }

    const r = t.resumen;
    if (r) {
      const cajas = [['Imprescindible', r.imprescindible, 'imp'], ['Errores frecuentes', r.errores, 'err'],
        ['Relaciones clave', r.relaciones, 'rel'], ['Importancia quirúrgica', r.quirurgica, 'qx']].filter(x => x[1] && x[1].length);
      if (cajas.length || (r.cinco && r.cinco.length)) {
        out.push({ h2: 'Resumen del tema' });
        cajas.forEach(x => out.push({ id: 'r:' + x[2], et: x[0], html: lista(x[1]) }));
        if (r.cinco && r.cinco.length) out.push({ id: 'r:5', et: 'Si solo recuerdas cinco cosas', html: '<ol>' + r.cinco.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ol>' });
      }
    }
    return out;
  }

  function temaLimpio(temaId) {
    const r = MIRU.temaPorId(temaId);
    if (!r) return null;
    U.limpiarNombres(r.clase); U.limpiarNombres(r.tema);
    return r;
  }

  /* ------------------------------------------------------ subrayados */
  function textos(el) {
    const w = doc.createTreeWalker(el, global.NodeFilter.SHOW_TEXT);
    const a = []; let n;
    while ((n = w.nextNode())) a.push(n);
    return a;
  }

  function desplazamiento(el, nodo, off) {
    const r = doc.createRange();
    r.selectNodeContents(el);
    r.setEnd(nodo, off);
    return r.toString().length;
  }

  /** Envuelve en <mark> los tramos [i, f) del texto del bloque. */
  function pintarBloque(el, tramos) {
    if (!tramos.length) return;
    let pos = 0;
    textos(el).forEach(n => {
      const ini = pos, fin = pos + n.data.length;
      pos = fin;
      const tocan = tramos.filter(x => x.i < fin && x.f > ini);
      // Los números de cita no se pintan: no son parte del texto que se lee
      if (!tocan.length || (n.parentNode.closest && n.parentNode.closest('.cita'))) return;
      const frag = doc.createDocumentFragment();
      let cur = ini;
      tocan.forEach(x => {
        const a = Math.max(x.i, ini), b = Math.min(x.f, fin);
        if (a > cur) frag.appendChild(doc.createTextNode(n.data.slice(cur - ini, a - ini)));
        const m = doc.createElement('mark');
        m.className = 'sub';
        m.dataset.k = x.k;
        m.textContent = n.data.slice(a - ini, b - ini);
        frag.appendChild(m);
        cur = b;
      });
      if (cur < fin) frag.appendChild(doc.createTextNode(n.data.slice(cur - ini)));
      n.parentNode.replaceChild(frag, n);
    });
  }

  /** Ubica cada subrayado guardado en el texto actual del bloque. */
  function ubicar(texto, s) {
    if (texto.slice(s.i, s.f) === s.t) return { i: s.i, f: s.f };
    const j = texto.indexOf(s.t);
    return j >= 0 ? { i: j, f: j + s.t.length } : null;
  }

  const nuevaClave = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ------------------------------------------------------------ vista */
  const L = MIRU.lectura = {
    piezas,

    /** Temas con subrayados, en el orden del curso. */
    conSubrayados() {
      return MIRU.datos.bloques.flatMap(b => MIRU.modulosDe(b.id)).flatMap(m => MIRU.temasDe(m.id).map(x => ({ modulo: m, tema: x.tema, subs: P().subrayados(x.tema.id) }))).filter(x => x.subs.length);
    },

    /** Página «Mis subrayados» (#/subrayados): lo marcado en todos los temas. */
    vistaSubrayados() {
      const l = L.conSubrayados(), n = l.reduce((s, x) => s + x.subs.length, 0);
      const cab = '<header class="titulo-grande"><h1>Mis subrayados</h1><p>' + (n ? n + (n === 1 ? ' texto marcado' : ' textos marcados') + ' en ' + l.length + (l.length === 1 ? ' tema' : ' temas') + '.' : 'Todo lo que marques, junto.') + '</p></header>';
      if (!n) return cab + MIRU.ui.vacio('lapiz', 'Todavía no subrayas nada', 'Abre un tema, toca «Leer y subrayar» y selecciona un texto con el dedo o el mouse. Aquí se junta todo para repasarlo antes del examen. <a href="#/cursos">Elegir un tema</a>');
      let mod = null;
      return cab + l.map(x => {
        const orden = {}; piezas(x.tema).filter(p => p.id).forEach((p, i) => { orden[p.id] = i; });
        const h = x.modulo.id !== mod ? '<h2 class="cinta">' + U.esc(x.modulo.nombre) + '</h2>' : ''; mod = x.modulo.id;
        return h + '<section class="tj msub"><h3><a href="#/lectura/' + U.esc(x.tema.id) + '">' + U.esc(U.sinNombres(x.tema.nombre)) + '</a></h3><ul>' +
          x.subs.slice().sort((a, b) => (orden[a.b] || 0) - (orden[b.b] || 0) || a.i - b.i).map(s => '<li><mark class="sub">' + U.esc(s.t) + '</mark></li>').join('') + '</ul></section>';
      }).join('');
    },

    /** ¿El tema tiene algo que leer? */
    hay(temaId) {
      const r = MIRU.temaPorId(temaId);
      return !!(r && piezas(r.tema).some(x => x.id));
    },

    montar(raiz, temaId, parte) {
      const r = temaLimpio(temaId);
      const t = r.tema, m = r.modulo, c = r.clase;
      P().marcarTemaVisto(t.id);
      MIRU.fuentes.reiniciarIndice();
      MIRU.fuentes.preregistrarTema(t);
      let soloSub = false;
      let pendiente = null;     // tramos de la selección actual
      let aQuitar = null;       // clave del subrayado tocado

      // Comentarios de lo fallado en los pasitos: al inicio de la parte, tras su título
      const pzs = piezas(t);
      MIRU.avance.estado(t).repasar.forEach(rp => {
        const fin = pzs.findIndex(x => x.visto === rp.id);
        if (fin < 0) return;
        let ini = fin;
        while (ini > 0 && !pzs[ini - 1].visto && !pzs[ini - 1].h2 && !pzs[ini - 1].h3 && pzs[ini - 1].id !== 'ancla') ini--;
        pzs.splice(ini, 0, { com: MIRU.avance.comentario(t, rp) });
      });

      const contenido = pzs.map(x => {
        if (x.visto) return '';
        if (x.com) return x.com;
        if (x.h2) return '<h2 class="lec__h2">' + U.esc(x.h2) + '</h2>';
        if (x.h3) return '<h3 class="lec__h3">' + U.md(x.h3) + '</h3>';
        if (x.fig) return '<div class="lec__fig">' + x.fig + '</div>';
        return '<div class="lec__grupo">' + (x.et ? '<p class="lec__et">' + U.esc(x.et) + '</p>' : '') +
          '<div class="lec__b" data-b="' + U.esc(x.id) + '">' + x.html + '</div></div>';
      }).join('');

      raiz.innerHTML =
        '<header class="cab-pag cab-pag--tema" data-color="' + U.esc(m ? m.color : 'lila') + '">' +
        '<div class="cab-pag__t"><p class="cab-pag__sup">' + (m ? '<a href="#/modulo/' + U.esc(m.id) + '">' + U.esc(m.nombre) + '</a>' : '') +
        (c ? ' · ' + U.esc(U.nClase(c)) : '') + '</p><h1>' + U.esc(t.nombre) + '</h1></div></header>' +
        (MIRU.clinicos ? MIRU.clinicos.pestanas(t.id, 'lectura') : '') +
        '<div class="lec__avance"></div>' +
        '<div class="lec__barra"><p class="lec__ayuda">Selecciona un texto para subrayarlo; toca lo subrayado para quitarlo. Tu avance llega hasta el subrayado que esté más abajo.</p>' +
        '<button class="btn btn--sm lec__ver" type="button" aria-pressed="false"></button></div>' +
        '<div class="lec__resumen" hidden></div>' +
        '<article class="lec">' + contenido +
        (MIRU.fuentes.listaCitadas() ? '<h2 class="lec__h2">Fuentes</h2><div class="lec__fuentes">' + MIRU.fuentes.listaCitadas() + '</div>' : '') +
        '</article>' +
        '<div class="lec__fin"><a class="btn" href="#/subrayados">Ver todos mis subrayados</a>' +
        (MIRU.pasitos && MIRU.pasitos.banco(t.id).length ? '<a class="btn btn--pri" href="#/pasito/' + U.esc(t.id) + '">Dar el pasito del tema</a>' : '') + '</div>' +
        '<button class="lec__pluma" type="button" hidden></button>';

      const art = raiz.querySelector('.lec');
      // El botón flotante vive en <body>: el lienzo se anima con transform y
      // eso descoloca cualquier position: fixed que quede dentro.
      doc.querySelectorAll('body > .lec__pluma').forEach(x => x.remove());
      const pluma = raiz.querySelector('.lec__pluma');
      doc.body.appendChild(pluma);
      global.addEventListener('hashchange', function q() {
        setTimeout(() => { if (!doc.body.contains(raiz)) { pluma.remove(); global.removeEventListener('hashchange', q); } }, 0);
      });
      const ver = raiz.querySelector('.lec__ver');
      const panel = raiz.querySelector('.lec__resumen');
      const bloques = {};
      art.querySelectorAll('.lec__b').forEach(el => { bloques[el.dataset.b] = { el, html: el.innerHTML }; });

      const av = raiz.querySelector('.lec__avance');
      const irAParte = (id, suave) => { const c = art.querySelector('.lec__com[data-parte="' + id + '"]') || art.querySelector('.lec__b[data-b="' + MIRU.avance.bloqueDe(t, id) + '"]'); if (c) { c.scrollIntoView({ block: 'center', behavior: suave ? 'smooth' : 'auto' }); if (c.hasAttribute('tabindex')) c.focus({ preventScroll: true }); } };
      av.addEventListener('click', e => { const b = e.target.closest('[data-ir-parte]'); if (b) { if (soloSub) { soloSub = false; mostrarVista(); } irAParte(b.getAttribute('data-ir-parte'), true); } });
      const guardados = () => P().subrayados(t.id).slice();

      function dibujar() {
        const cerrado = av.querySelector('.av__d:not([open])');
        av.innerHTML = MIRU.avance.cabecera(t);
        if (cerrado && av.querySelector('.av__d')) av.querySelector('.av__d').open = false;
        const porBloque = {};
        guardados().forEach(s => { (porBloque[s.b] = porBloque[s.b] || []).push(s); });
        Object.keys(bloques).forEach(id => {
          const b = bloques[id];
          b.el.innerHTML = b.html;
          const texto = b.el.textContent;
          const tramos = (porBloque[id] || []).map(s => { const u = ubicar(texto, s); return u && { i: u.i, f: u.f, k: s.k }; })
            .filter(Boolean).sort((a, z) => a.i - z.i);
          pintarBloque(b.el, tramos);
        });
        const n = new Set([...art.querySelectorAll('mark.sub')].map(x => x.dataset.k)).size;
        ver.textContent = soloSub ? 'Ver el texto completo' : 'Lo que subrayaste (' + n + ')';
        ver.setAttribute('aria-pressed', soloSub ? 'true' : 'false');
        ver.disabled = !n && !soloSub;
        if (soloSub) pintarPanel();
      }

      function pintarPanel() {
        const grupos = [];
        let titulo = '';
        art.querySelectorAll('h2, h3, mark.sub').forEach(el => {
          if (el.tagName !== 'MARK') { titulo = el.textContent; return; }
          const ult = grupos[grupos.length - 1];
          if (ult && ult.k === el.dataset.k) { ult.t += el.textContent; return; }
          grupos.push({ k: el.dataset.k, t: el.textContent, titulo });
        });
        let previo = null;
        panel.innerHTML = grupos.length
          ? grupos.map(g => {
            const cab = g.titulo !== previo ? '<p class="lec__rt">' + U.esc(g.titulo) + '</p>' : '';
            previo = g.titulo;
            return cab + '<button class="lec__ri" type="button" data-ir-sub="' + U.esc(g.k) + '">' + U.esc(g.t.trim()) + '</button>';
          }).join('')
          : '<p class="nota">Todavía no subrayaste nada en este tema.</p>';
      }

      function mostrarVista() {
        panel.hidden = !soloSub;
        art.hidden = soloSub;
        dibujar();
      }

      function ocultarPluma() { pluma.hidden = true; pendiente = null; aQuitar = null; }

      function ubicarPluma(rect, texto) {
        pluma.textContent = texto;
        pluma.hidden = false;
        const ancho = pluma.offsetWidth || 120;
        const x = Math.min(Math.max(8, rect.left + rect.width / 2 - ancho / 2), global.innerWidth - ancho - 8);
        let y = rect.bottom + 10;
        if (y + 44 > global.innerHeight) y = Math.max(8, rect.top - 52);
        pluma.style.left = x + 'px';
        pluma.style.top = y + 'px';
      }

      /** Tramos de la selección, recortados a cada bloque que toca. */
      function leerSeleccion() {
        const sel = global.getSelection();
        if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
        const rg = sel.getRangeAt(0);
        if (!art.contains(rg.commonAncestorContainer)) return null;
        const items = [];
        Object.keys(bloques).forEach(id => {
          const el = bloques[id].el;
          if (!rg.intersectsNode(el)) return;
          const todo = doc.createRange();
          todo.selectNodeContents(el);
          const tx = el.textContent;
          let i = 0, f = tx.length;
          if (rg.compareBoundaryPoints(global.Range.START_TO_START, todo) > 0) i = desplazamiento(el, rg.startContainer, rg.startOffset);
          if (rg.compareBoundaryPoints(global.Range.END_TO_END, todo) < 0) f = desplazamiento(el, rg.endContainer, rg.endOffset);
          while (i < f && /\s/.test(tx[i])) i++;
          while (f > i && /\s/.test(tx[f - 1])) f--;
          if (f > i) items.push({ b: id, i, f });
        });
        return items.length ? { items, rect: rg.getBoundingClientRect() } : null;
      }

      function subrayar(items) {
        let lista = guardados();
        items.forEach(n => {
          const el = bloques[n.b].el, tx = el.textContent;
          let i = n.i, f = n.f;
          // Une con lo ya subrayado que se toque o se solape en el mismo bloque
          lista = lista.filter(s => {
            if (s.b !== n.b) return true;
            const u = ubicar(tx, s);
            if (!u) return true;
            if (u.i <= f && u.f >= i) { i = Math.min(i, u.i); f = Math.max(f, u.f); return false; }
            return true;
          });
          lista.push({ b: n.b, i, f, t: tx.slice(i, f), k: nuevaClave() });
        });
        P().ponerSubrayados(t.id, lista);
      }

      let tSel = null;
      function alSeleccionar() {
        if (!doc.body.contains(raiz)) { doc.removeEventListener('selectionchange', alSeleccionar); return; }
        clearTimeout(tSel);
        tSel = setTimeout(() => {
          const s = leerSeleccion();
          if (s) { pendiente = s.items; aQuitar = null; ubicarPluma(s.rect, 'Subrayar'); }
          else if (!aQuitar) ocultarPluma();
        }, 120);
      }
      doc.addEventListener('selectionchange', alSeleccionar);

      // Que el botón no borre la selección al tocarlo
      pluma.addEventListener('pointerdown', e => e.preventDefault());
      pluma.addEventListener('mousedown', e => e.preventDefault());
      pluma.addEventListener('click', () => {
        if (pendiente) subrayar(pendiente);
        else if (aQuitar) P().ponerSubrayados(t.id, guardados().filter(s => s.k !== aQuitar));
        const sel = global.getSelection(); if (sel) sel.removeAllRanges();
        ocultarPluma();
        dibujar();
      });

      art.addEventListener('click', e => {
        const mk = e.target.closest && e.target.closest('mark.sub');
        const sel = global.getSelection();
        if (!mk || (sel && !sel.isCollapsed)) return;
        aQuitar = mk.dataset.k; pendiente = null;
        ubicarPluma(mk.getBoundingClientRect(), 'Quitar subrayado');
      });

      ver.addEventListener('click', () => { soloSub = !soloSub; ocultarPluma(); mostrarVista(); });

      panel.addEventListener('click', e => {
        const b = e.target.closest('[data-ir-sub]');
        if (!b) return;
        soloSub = false; mostrarVista();
        const mk = art.querySelector('mark.sub[data-k="' + b.getAttribute('data-ir-sub') + '"]');
        if (mk) {
          mk.scrollIntoView({ block: 'center', behavior: 'smooth' });
          mk.classList.add('sub--foco');
          setTimeout(() => mk.classList.remove('sub--foco'), 1600);
        }
      });

      global.addEventListener('scroll', function q() {
        if (!doc.body.contains(raiz)) { global.removeEventListener('scroll', q); return; }
        if (pluma.hidden) return;
        if (aQuitar) { ocultarPluma(); return; }
        const s = leerSeleccion();
        if (s) ubicarPluma(s.rect, 'Subrayar'); else ocultarPluma();
      }, { passive: true });

      mostrarVista();
      if (parte) setTimeout(() => irAParte(parte), 90);
    }
  };
})(window);
