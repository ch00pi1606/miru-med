/* =========================================================================
   miru · MIS NOTAS — predictor de la nota final del curso
   · Los pesos vienen del contenido del curso (MIRU.definirNotas), copiados
     del sílabo: el núcleo no sabe nada de Cirugía I.
   · Lo explica en puntos de 20: cuántos llevas, cuántos te faltan para
     llegar a 10,5 y qué promedio necesitas en lo que queda.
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
    // Dos decimales; lo que se exige se redondea hacia arriba para no quedarse corto.
    const f2 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });
    const n = x => f2.format(Math.round(x * 100) / 100);
    const arriba = x => f2.format(Math.ceil(x * 100 - 1e-6) / 100);
    const max = r.maximo;
    const pctHecho = Math.round(r.pesoHecho * 1000) / 10, pctFalta = Math.round(r.pesoFalta * 1000) / 10;
    if (!r.pesoHecho) return '<div class="nota-adhesiva notas__caja"><p class="notas__big">Aún sin notas</p><p>Cuando pongas tu primera nota te digo cuántos puntos de los ' + max + ' llevas y cuántos te faltan para llegar a ' + n(r.meta) + '.</p></div>';
    // Barra de puntos: lo que llevas sobre 20, con una marca en la meta (10,5).
    const barra = '<div class="notas__pts" role="img" aria-label="Llevas ' + n(r.acumulado) + ' de ' + max + ' puntos; la meta es ' + n(r.meta) + '">' +
      '<div class="notas__pts-f" style="width:' + Math.min(100, r.acumulado / max * 100) + '%"></div>' +
      '<span class="notas__pts-meta" style="left:' + (r.meta / max * 100) + '%"></span></div>' +
      '<p class="notas__pts-ley"><span>0</span><span style="left:' + (r.meta / max * 100) + '%">' + n(r.meta) + '</span><span>' + max + '</span></p>';
    // Por qué los puntos no son tu promedio.
    const porque = r.promedioHasta != null && !r.completo ? '<p class="nota notas__porque">¿Por qué no es tu promedio? En lo que ya rendiste (el ' + U.num(pctHecho) + ' % del curso) tu promedio es <strong>' + n(r.promedioHasta) + '</strong>, pero eso solo vale el ' + U.num(pctHecho) + ' % de la nota final: ' + n(r.promedioHasta) + ' × ' + U.num(pctHecho) + ' % = <strong>' + n(r.acumulado) + ' puntos</strong>. El resto de los puntos sale de lo que aún no rindes.</p>' : '';
    if (r.completo) {
      const ok = r.estado === 'aprobado';
      return '<div class="nota-adhesiva ' + (ok ? 'nota-verde' : 'nota-rosa') + ' notas__caja"><p class="notas__big">' + (ok ? 'Aprobado' : 'Desaprobado') + ' · ' + r.redondeada + '</p>' +
        '<p>Terminaste con <strong>' + n(r.final) + ' de ' + max + '</strong>' + (r.redondeada !== Math.floor(r.final) ? ', que se redondea a ' + r.redondeada : '') + '.' +
        (ok ? '' : ' Para aprobar hacía falta llegar a ' + n(r.meta) + '.') + '</p></div>' + barra;
    }
    // Puntos que faltan, restados de lo que se muestra para que las cuentas cuadren a la vista.
    const faltan = r.meta - Math.round(r.acumulado * 100) / 100;
    const quedan = r.pesoFalta * max;                // puntos que todavía se pueden ganar
    const lleva = '<p class="notas__big">Llevas ' + n(r.acumulado) + ' de ' + max + ' puntos</p>';
    let cuerpo, clase = '';
    if (r.estado === 'asegurado') {
      clase = ' nota-verde';
      cuerpo = '<p>Ya pasaste los <strong>' + n(r.meta) + '</strong> que se necesitan (se redondea a ' + r.minimo + '): aunque te pusieran 0 en todo lo que falta, apruebas. Todavía no figura como aprobado porque faltan notas por poner.</p>';
    } else if (r.estado === 'no-alcanza') {
      clase = ' nota-rosa';
      cuerpo = '<ul class="notas__pasos">' +
        '<li>Te faltan <strong>' + n(faltan) + ' puntos</strong> para llegar a ' + n(r.meta) + ' (se redondea a ' + r.minimo + ').</li>' +
        '<li>Lo que queda por rendir (el ' + U.num(pctFalta) + ' % del curso) vale como máximo <strong>' + n(quedan) + ' puntos</strong>, aunque sacaras ' + max + ' en todo.</li></ul>' +
        '<p>Con lo que falta ya no alcanza. Pregunta a tu docente por la evaluación de recuperación.</p>';
    } else {
      cuerpo = '<ul class="notas__pasos">' +
        '<li>Te faltan <strong>' + n(faltan) + ' puntos</strong> para llegar a ' + n(r.meta) + ' (se redondea a ' + r.minimo + ' y apruebas).</li>' +
        '<li>Lo que queda por rendir es el ' + U.num(pctFalta) + ' % del curso: vale hasta ' + n(quedan) + ' puntos.</li>' +
        '<li>Para juntar esos ' + n(faltan) + ' puntos necesitas un promedio de <strong>' + arriba(r.necesita) + '</strong> en lo que queda.</li></ul>';
    }
    return '<div class="nota-adhesiva' + clase + ' notas__caja">' + lleva + cuerpo + '</div>' + barra + porque;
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
