/* =========================================================================
   miru · MIS NOTAS — predictor de la nota final del curso
   · Los pesos vienen del contenido del curso (MIRU.definirNotas), copiados
     del sílabo: el núcleo no sabe nada de Cirugía I.
   · Calcula lo acumulado, cuánto pesa lo que falta y qué promedio necesitas
     en lo que falta para llegar al mínimo.
   · Nunca dice «Aprobado» hasta que todas las notas están puestas y el
     promedio final redondeado llega al mínimo.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;

  // El plan (pesos del sílabo) vive en el contenido: MIRU.definirNotas / MIRU.planNotas (núcleo).

  /** Hojas evaluables con su peso real sobre la nota final (0–1). */
  function hojas(p) {
    const r = [];
    (p.grupos || []).forEach(g => {
      if (g.partes && g.partes.length) g.partes.forEach(x => r.push(Object.assign({ grupo: g }, x, { w: g.peso / 100 * x.peso / 100 })));
      else r.push(Object.assign({ grupo: g }, g, { w: g.peso / 100 }));
    });
    return r;
  }

  const redondear = (n, p) => Math.floor(n + (p.medioPuntoAFavor ? 0.5 : 0) + 1e-9);

  /** Cálculo puro (también lo usan las pruebas). valores: { id → nota 0–20 } */
  function calcular(p, valores) {
    const hs = hojas(p);
    let acum = 0, hecho = 0;
    hs.forEach(h => { const v = valores[h.id]; if (typeof v === 'number' && isFinite(v)) { acum += h.w * v; hecho += h.w; } });
    hecho = Math.round(hecho * 1e6) / 1e6;
    const falta = Math.max(0, Math.round((1 - hecho) * 1e6) / 1e6);
    const meta = p.minimo - (p.medioPuntoAFavor ? 0.5 : 0);   // con medio punto a favor basta 10,5
    const r = { acumulado: acum, pesoHecho: hecho, pesoFalta: falta, meta, minimo: p.minimo, maximo: p.maximo || 20,
      promedioHasta: hecho ? acum / hecho : null };
    if (falta < 1e-6) {
      r.completo = true;
      r.final = acum;
      r.redondeada = redondear(acum, p);
      r.estado = r.redondeada >= p.minimo ? 'aprobado' : 'desaprobado';
    } else {
      r.completo = false;
      r.necesita = (meta - acum) / falta;
      r.estado = r.necesita <= 0 ? 'asegurado' : r.necesita > r.maximo ? 'no-alcanza' : 'falta';
      if (r.promedioHasta != null) r.siSigueIgual = acum + falta * r.promedioHasta;
    }
    return r;
  }

  /* ----------------------------------------------------------- práctica */
  // Promedio de lo que hiciste en miru, como referencia junto a cada nota.
  function pista(tipo) {
    const P = MIRU.progreso;
    const prom = l => l.length ? l.reduce((a, x) => a + (+x.nota || 0), 0) / l.length : null;
    const ult = (l, n) => l.slice(-n);
    let l = [], que = '';
    if (tipo === 'examen') { l = P.simulacros().filter(x => /^(generalidades|especialidades)/.test(x.tipo || '')); que = 'simulacros'; }
    else if (tipo === 'semanal-gen') { l = P.simulacros().filter(x => /^semanal/.test(x.tipo || '')); que = 'exámenes semanales'; }
    else if (tipo === 'semanal-esp') { l = P.simulacros().filter(x => /^rotacion/.test(x.tipo || '')); que = 'repasos de rotación'; }
    else if (tipo === 'ecoe') { l = (P.ecoe ? P.ecoe() : []).filter(x => x.nota != null); que = 'estaciones ECOE'; }
    l = ult(l, 5);
    const m = prom(l);
    return m == null ? '' : 'Referencia en miru: ' + U.num(m) + ' de promedio en tus ' + que + ' (' + (l.length > 1 ? 'los últimos ' + l.length : 'solo 1') + ')';
  }

  /* ------------------------------------------------------------- lectura */
  function leer(texto) {
    const plan = MIRU.planNotas() || {};
    const t = String(texto == null ? '' : texto).trim().replace(',', '.');
    if (t === '') return { vacio: true };
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return { error: true };
    const n = +t;
    return n >= 0 && n <= (plan.maximo || 20) ? { n } : { error: true };
  }
  const guardadas = () => (MIRU.progreso.notasCurso().valores) || {};

  /* --------------------------------------------------------------- vista */
  function vista() {
    const plan = MIRU.planNotas();
    if (!plan) return '<header class="titulo-grande"><h1>Mis notas</h1><p>Este curso todavía no tiene sus pesos de evaluación cargados.</p></header>';
    const v = guardadas();
    const campo = h => {
      const val = typeof v[h.id] === 'number' ? String(v[h.id]).replace('.', ',') : '';
      const pis = h.pista ? pista(h.pista) : '';
      const sola = !(h.grupo.partes && h.grupo.partes.length);   // examen suelto: el título ya está arriba
      return '<label class="campo notas__campo"><span class="campo__l">' + (sola ? 'Tu nota' : U.esc(h.nombre) +
        ' <span class="notas__peso">' + U.num(h.w * 100) + ' % del curso</span>') + '</span>' +
        '<input type="text" inputmode="decimal" autocomplete="off" placeholder="Sin nota aún" data-nota="' + U.esc(h.id) + '" value="' + U.esc(val) + '" aria-describedby="err-' + U.esc(h.id) + '">' +
        '<span class="notas__err" id="err-' + U.esc(h.id) + '" hidden>Escribe una nota de 0 a ' + (plan.maximo || 20) + ' (por ejemplo 14 o 13,5).</span>' +
        (pis ? '<span class="notas__pista">' + U.esc(pis) + '</span>' : '') + '</label>';
    };
    const grupos = (plan.grupos || []).map(g => {
      const hs = hojas({ grupos: [g] });
      return '<section class="tarjeta notas__grupo"><h2 class="notas__gt">' + U.esc(g.nombre) + ' <span class="notas__peso">' + U.num(g.peso) + ' %</span></h2>' +
        (g.nota ? '<p class="nota">' + U.esc(g.nota) + '</p>' : '') + hs.map(campo).join('') + '</section>';
    }).join('');
    return '<header class="titulo-grande"><h1>Mis notas</h1><p>' + U.esc(plan.curso || '') + ' · cuánto te falta para aprobar</p></header>' +
      '<div class="notas__res" id="notasRes" aria-live="polite">' + resultado(calcular(plan, v)) + '</div>' +
      '<p class="ayuda">Escribe solo las notas que ya tienes; deja en blanco lo que aún no rindes. Se guardan en tu progreso.</p>' +
      grupos +
      '<p class="nota notas__fuente">' + U.esc(plan.fuente || '') + ' Nota mínima aprobatoria: ' + plan.minimo +
      (plan.medioPuntoAFavor ? '; el promedio final se redondea con el medio punto a tu favor (10,5 sube a 11).' : '.') +
      ' Si tu docente cambia algún peso, confírmalo con él.</p>' +
      '<p><button class="btn btn--sm" type="button" data-notas-borrar>Borrar mis notas</button></p>';
  }

  function resultado(r) {
    const n = x => U.num(Math.round(x * 100) / 100);
    const pct = Math.round(r.pesoHecho * 1000) / 10;
    const barra = '<div class="barra notas__barra" role="img" aria-label="Llevas evaluado el ' + U.num(pct) + ' % del curso"><div class="barra__f" style="width:' + pct + '%"></div></div>' +
      '<p class="nota">Llevas evaluado el <strong>' + U.num(pct) + ' %</strong> del curso' + (r.promedioHasta != null ? ', con un promedio de <strong>' + n(r.promedioHasta) + '</strong> en lo rendido.' : '.') + '</p>';
    if (!r.pesoHecho) return '<div class="nota-adhesiva notas__caja"><p class="notas__big">Aún sin notas</p><p>Cuando pongas tu primera nota te digo cuánto necesitas en lo que falta para llegar a ' + r.minimo + '.</p></div>';
    if (r.completo) {
      const ok = r.estado === 'aprobado';
      return '<div class="nota-adhesiva ' + (ok ? 'nota-verde' : 'nota-rosa') + ' notas__caja"><p class="notas__big">' + (ok ? 'Aprobado' : 'Desaprobado') + ' · ' + r.redondeada + '</p>' +
        '<p>Tu promedio final es <strong>' + n(r.final) + '</strong>' + (r.redondeada !== Math.floor(r.final) ? ', que se redondea a ' + r.redondeada : '') + '.</p></div>' + barra;
    }
    let caja;
    if (r.estado === 'asegurado') caja = '<div class="nota-adhesiva nota-verde notas__caja"><p class="notas__big">Ya tienes el ' + r.minimo + ' asegurado</p><p>Aunque te pusieran 0 en todo lo que falta, llegarías al mínimo. Todavía no figura como aprobado: falta que pongas las notas que quedan.</p></div>';
    else if (r.estado === 'no-alcanza') caja = '<div class="nota-adhesiva nota-rosa notas__caja"><p class="notas__big">Con lo que falta no alcanza</p><p>Necesitarías ' + n(r.necesita) + ' de promedio en lo que queda, y el máximo es ' + r.maximo + '. Pregunta a tu docente por la evaluación de recuperación.</p></div>';
    else caja = '<div class="nota-adhesiva notas__caja"><p class="notas__big">Necesitas ' + n(r.necesita) + '</p><p>de promedio en lo que falta (el ' + U.num(Math.round(r.pesoFalta * 1000) / 10) + ' % del curso) para llegar a ' + r.minimo + '.' +
      (r.siSigueIgual != null ? ' Si sigues con tu promedio de ahora, terminarías con <strong>' + n(r.siSigueIgual) + '</strong>.' : '') + '</p></div>';
    return caja + barra;
  }

  function activar(raiz) {
    const plan = MIRU.planNotas(); if (!plan) return;
    const res = raiz.querySelector('#notasRes');
    const recalcular = () => { if (res) res.innerHTML = resultado(calcular(plan, guardadas())); };
    raiz.querySelectorAll('[data-nota]').forEach(inp => {
      const err = raiz.querySelector('#err-' + CSS.escape(inp.dataset.nota));
      inp.addEventListener('input', () => {
        const l = leer(inp.value);
        if (err) err.hidden = !l.error;
        inp.setAttribute('aria-invalid', l.error ? 'true' : 'false');
        if (l.error) return;
        MIRU.progreso.ponerNotaCurso(inp.dataset.nota, l.vacio ? null : l.n);
        recalcular();
      });
    });
    const b = raiz.querySelector('[data-notas-borrar]');
    if (b) b.addEventListener('click', () => {
      if (!global.confirm('¿Borrar todas las notas que escribiste aquí?')) return;
      Object.keys(guardadas()).forEach(id => MIRU.progreso.ponerNotaCurso(id, null));
      raiz.querySelectorAll('[data-nota]').forEach(i => { i.value = ''; });
      recalcular();
    });
  }

  MIRU.notas = { vista, activar, calcular, hojas, _leer: leer };
})(window);
