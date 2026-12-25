/* miru · TU CONOCIMIENTO
   El esquema (barras, porcentajes y clases donde más fallas) sale SOLO de los
   simulacros: cada pregunta cuenta una vez, con su último simulacro, y la que
   quedó sin responder cuenta como incorrecta, igual que en la nota.
   Pasitos, casos, flashcards y cortos solo se mencionan como avance.
   No guarda datos nuevos: los lee del progreso. */
(function (global) {
  'use strict';
  const MIRU = global.MIRU, U = MIRU.util, P = () => MIRU.progreso;
  const K = MIRU.conocimiento = {};
  const MINIMO = 3;       // preguntas de simulacro para opinar de una clase
  const BAJO = 60, ALTO = 80;
  const FUENTES = [
    ['pasitos', 'Pasitos y práctica'], ['simulacros', 'Simulacros'], ['casos', 'Casos clínicos'],
    ['flashcards', 'Flashcards'], ['cortos', 'Cortos']
  ];
  const nivel = r => r.n < MINIMO ? 'sin' : r.pct < BAJO ? 'mal' : r.pct < ALTO ? 'medio' : 'bien';
  const NOMBRE = { mal: 'Fallas más', medio: 'En camino', bien: 'Dominas', sin: 'Pocos datos' };

  K.calcular = function () {
    const est = P().todo(), clases = {}, porFuente = {};
    const claseDeTema = {};
    MIRU.datos.clases.forEach(c => { claseDeTema[c.id] = c.id; (c.temas || []).forEach(t => { claseDeTema[t.id] = c.id; }); });
    FUENTES.forEach(f => { porFuente[f[0]] = { n: 0, ok: 0 }; });
    const sumar = (claseId, f, n, ok, concepto) => {
      if (!claseId || !n) return;
      porFuente[f].n += n; porFuente[f].ok += ok;
      const c = clases[claseId] || (clases[claseId] = { id: claseId, n: 0, ok: 0, f: {}, conceptos: {} });
      if (f === 'simulacros') { c.n += n; c.ok += ok; }
      const x = c.f[f] || (c.f[f] = { n: 0, ok: 0 }); x.n += n; x.ok += ok;
      if (f === 'simulacros' && concepto && ok < n && !/^(clase|simulacro|general|concepto)$/i.test(concepto)) c.conceptos[concepto] = (c.conceptos[concepto] || 0) + 1;
    };
    Object.keys(est.preguntas || {}).forEach(id => {
      const r = est.preguntas[id], q = MIRU.pregunta(id);
      if (!q || r.ultimoModo === 'evaluar') return;
      sumar(q.claseId || claseDeTema[q.temaId], 'pasitos', 1, r.ultimoAcierto ? 1 : 0);
    });
    const enSim = {};   // id de pregunta → último resultado en un simulacro
    P().simulacros().slice().sort((a, b) => a.fecha - b.fecha).forEach(x => (x.items || []).forEach(it => { enSim[it.id] = it; }));
    Object.keys(enSim).forEach(id => {
      const it = enSim[id], q = MIRU.pregunta(id);
      sumar((q && q.claseId) || it.claseId, 'simulacros', 1, it.ok ? 1 : 0, q && q.concepto);
    });
    Object.values(est.casos || {}).forEach(c => { if (c.pct != null) sumar(claseDeTema[c.temaId], 'casos', 1, c.pct / 100); });
    Object.keys(est.flashcards || {}).forEach(id => {
      const x = est.flashcards[id];
      if (id.indexOf('q:') === 0 || !x.estado) return;   // las «q:» ya cuentan como pregunta
      sumar(claseDeTema[x.temaId], 'flashcards', 1, x.estado === 'se' ? 1 : x.estado === 'dudo' ? .5 : 0);
    });
    Object.values(est.cortos || {}).forEach(x => { if (x.ok != null) sumar(x.c, 'cortos', 1, x.ok ? 1 : 0); });

    const lista = Object.values(clases).map(c => {
      const clase = MIRU.clase(c.id);
      if (!clase) return null;
      c.clase = clase; c.modulo = MIRU.modulo(clase.modulo); c.pct = c.n ? Math.round(c.ok / c.n * 100) : 0; c.nivel = nivel(c);
      c.conceptos = Object.entries(c.conceptos).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      return c;
    }).filter(Boolean).sort((a, b) => a.pct - b.pct || b.n - a.n);
    const d = resumir(lista);
    d.porFuente = porFuente;
    d.lista = lista.filter(c => c.n);
    // Una barra por bloque: Generalidades y Especialidades
    d.bloques = MIRU.bloquesCiclo().map(b => Object.assign(resumir(lista.filter(c => c.modulo.bloque === b.id)), { b }));
    return d;
  };
  function resumir(todas) {
    const lista = todas.filter(c => c.n), resto = todas.filter(c => !c.n);
    const n = lista.reduce((s, c) => s + c.n, 0), ok = lista.reduce((s, c) => s + c.ok, 0);
    const cuenta = { mal: 0, medio: 0, bien: 0, sin: 0 };
    lista.forEach(c => { cuenta[c.nivel]++; });
    const porF = {};
    todas.forEach(c => Object.keys(c.f).forEach(k => { const x = porF[k] || (porF[k] = { n: 0, ok: 0 }); x.n += c.f[k].n; x.ok += c.f[k].ok; }));
    return { lista, resto, porF, n, pct: n ? Math.round(ok / n * 100) : 0, cuenta };
  }

  const barra = (pct, niv) => '<span class="con-b" aria-hidden="true"><span class="con-b__r con--' + niv + '" style="width:' + Math.max(pct, 3) + '%"></span></span>';
  const temaDe = c => (c.clase.temas || [])[0];
  const plural = (n, u, v) => n + ' ' + (n === 1 ? u : v);

  function barraGrande(d) {
    const tot = d.lista.length;
    const orden = ['mal', 'medio', 'bien', 'sin'];
    return '<div class="con-g" role="img" aria-label="' + orden.filter(k => d.cuenta[k]).map(k => NOMBRE[k] + ': ' + plural(d.cuenta[k], 'clase', 'clases')).join('. ') + '">' +
      orden.filter(k => d.cuenta[k]).map(k => '<span class="con--' + k + '" style="flex:' + d.cuenta[k] / tot + '"></span>').join('') + '</div>' +
      '<ul class="con-ley">' + orden.filter(k => d.cuenta[k]).map(k => '<li><i class="con--' + k + '"></i>' + NOMBRE[k] + ' <b>' + d.cuenta[k] + '</b></li>').join('') + '</ul>';
  }

  /** Simulacros de un bloque: cuántos y su nota promedio sobre 20. */
  function notasDe(bloque) {
    const l = P().simulacros().filter(x => { const [t, m] = String(x.tipo).split(':'); return t === 'unidad' ? m === bloque : m ? (MIRU.modulo(m) || {}).bloque === bloque : t === bloque; });
    return { n: l.length, prom: l.length ? Math.round(l.reduce((a, x) => a + x.nota, 0) / l.length * 10) / 10 : null };
  }
  /** Lo demás que el alumno avanzó: se menciona, no entra en la barra. */
  function mencion(porF) {
    const l = FUENTES.filter(f => f[0] !== 'simulacros' && porF[f[0]]).map(f => f[1].toLowerCase() + ' ' + Math.round(porF[f[0]].ok / porF[f[0]].n * 100) + ' %');
    return l.length ? '<p class="con__av"><b>Fuera de los simulacros aciertas:</b> ' + l.join(' · ') + '</p>' : '';
  }

  /** Tarjeta de «Mi perfil» */
  K.tarjeta = function () {
    const d = K.calcular();
    if (!d.n) {
      return '<section class="tj con"><h2 class="con__h">Tu conocimiento</h2><p class="con__vacio">Sale de tus simulacros. Haz el primero y aquí verás en qué clases fallas más.</p>' +
        mencion(resumir(d.bloques.flatMap(x => x.resto)).porF) + '<a class="btn btn--pri" href="#/simulacros">Hacer un simulacro</a></section>';
    }
    const fall = MIRU.flashcards.pendientes().total;
    const parte = x => {
      const peores = x.lista.filter(c => c.nivel === 'mal' || c.nivel === 'medio').slice(0, 3), nt = notasDe(x.b.id);
      return '<section class="con-p" aria-labelledby="con-' + x.b.id + '"><div class="con__cab"><div><h3 class="con-p__h" id="con-' + x.b.id + '">' + U.esc(x.b.nombre) + '</h3>' +
        '<p class="con__s">' + (x.n ? (nt.n ? plural(nt.n, 'simulacro', 'simulacros') + ' · nota promedio ' + U.num(nt.prom) + ' / 20' : plural(x.n, 'pregunta', 'preguntas') + ' de simulacro') : 'Todavía no haces un simulacro de este bloque.') + '</p></div>' +
        (x.n ? '<p class="con__pct">' + x.pct + '<small> %</small></p>' : '') + '</div>' +
        (x.n ? barraGrande(x) : '<a class="btn btn--sm" href="#/simulacro/' + x.b.id + '">Hacer un simulacro</a>') +
        (peores.length ? '<h4 class="con__sub">Donde más fallas</h4><ul class="con-l">' + peores.map(c =>
          '<li><a class="con-f" href="#/conocimiento/' + c.id + '"><span class="con-f__t">' + U.esc(c.clase.nombre) + (c.modulo.nombre === c.clase.nombre ? '' : '<small>' + U.esc(c.modulo.nombre) + '</small>') + '</span><span class="con-f__p con-t--' + c.nivel + '">' + c.pct + ' %</span>' + barra(c.pct, c.nivel) + '</a></li>').join('') + '</ul>' : '') +
        (x.n && x.cuenta.sin === x.lista.length ? '<p class="con__av">Con unos simulacros más verás en qué clases fallas.</p>' : '') + mencion(x.porF) +
        (x.n || x.resto.length ? '<a class="con-p__v" href="#/conocimiento/' + x.b.id + '">Ver clase por clase y mis simulacros</a>' : '') + '</section>';
    };
    return '<section class="tj con" aria-labelledby="con-t"><h2 class="con__h" id="con-t">Tu conocimiento</h2><p class="con__s">Según tus simulacros</p>' + d.bloques.map(parte).join('') +
      '<div class="con__acc">' + (fall ? '<a class="btn btn--pri" href="#/repaso">Para repasar (' + fall + ')</a>' : '') + '</div></section>';
  };

  /** La clase con peor porcentaje (con respuestas suficientes), si aún no la domina. */
  K.masFloja = function () {
    return K.calcular().lista.find(x => x.nivel === 'mal' || x.nivel === 'medio') || null;
  };

  /** Lo que antes era «Estadísticas»: avance por módulo e historial de simulacros. */
  function avance(d) {
    const est = P().todo(), sims = P().simulacros();
    const pasitos = new Set(P().pasitos().filter(x => x.aprobado).map(x => x.temaId)).size;
    const dom = Object.values(est.flashcards || {}).filter(f => f.estado === 'se').length;
    const c = (v, e) => '<div role="listitem"><b>' + v + '</b><span>' + e + '</span></div>';
    return '<h2 class="cinta">Tu avance</h2><div class="cifras cifras--4" role="list">' + c(MIRU.pct.curso() + ' %', 'del curso') + c(pasitos, 'pasitos') + c(sims.length, 'simulacros') + c(dom, 'flashcards') + '</div>' +
      '<div class="tj"><h3>Por módulo</h3><div class="tablaWrap"><table class="t"><thead><tr><th>Módulo</th><th>Avance</th><th>En simulacros</th><th>Para repasar</th></tr></thead><tbody>' +
      MIRU.modulosDe(K.bloque).map(m => { const l = d.lista.filter(x => x.modulo.id === m.id), n = l.reduce((s, x) => s + x.n, 0), ok = l.reduce((s, x) => s + x.ok, 0), r = MIRU.flashcards.pendientes(m.id).total;
        return '<tr><td><a href="#/modulo/' + m.id + '">' + U.esc(m.nombre) + '</a></td><td>' + MIRU.pct.modulo(m.id).pct + ' %</td><td>' + (n ? Math.round(ok / n * 100) + ' %' : '—') + '</td><td>' + (r ? '<a href="#/repaso/' + m.id + '">' + r + '</a>' : '0') + '</td></tr>'; }).join('') + '</tbody></table></div></div>' +
      (sims.length ? '<div class="tj"><h3>Tus simulacros</h3>' + (sims.length > 1 ? MIRU.evaluacion.grafico(sims) : '') + '<div class="tablaWrap"><table class="t"><thead><tr><th>Simulacro</th><th>Nota</th><th>Fecha</th><th></th></tr></thead><tbody>' +
        sims.slice().reverse().slice(0, 20).map(x => '<tr><td>' + U.esc(MIRU.evaluacion.tituloClave(x.tipo)) + '</td><td>' + U.num(x.nota) + '</td><td>' + U.fechaCorta(x.fecha) + '</td><td><a href="#/resultado/' + U.esc(x.id) + '">Revisión</a></td></tr>').join('') + '</tbody></table></div></div>' : '');
  }

  function detalle(c, abierta) {
    const t = temaDe(c), tid = t && t.id;
    const fall = P().falladas(c.clase.modulo).filter(r => { const q = MIRU.pregunta(r.id); return q && q.claseId === c.id; }).length;
    const hayCasos = tid && MIRU.clinicos && MIRU.clinicos.hay(tid);
    return '<li><details class="con-d" id="con-' + c.id + '"' + (abierta ? ' open' : '') + '><summary><span class="con-f__t">' + (c.clase.numero ? c.clase.numero + '. ' : '') + U.esc(c.clase.nombre) + (c.modulo.nombre === c.clase.nombre ? '' : '<small>' + U.esc(c.modulo.nombre) + '</small>') + '</span>' +
      '<span class="con-f__p con-t--' + c.nivel + '">' + (!c.n ? 'Sin simulacro' : c.nivel === 'sin' ? NOMBRE.sin : c.pct + ' %') + '</span>' + (c.n ? barra(c.pct, c.nivel) : '') + '</summary><div class="con-d__c">' +
      (c.conceptos.length ? '<p class="con-d__k">En simulacros fallas en</p><ul class="con-chips">' + c.conceptos.slice(0, 5).map(x => '<li>' + U.esc(x) + '</li>').join('') + '</ul>' : '') +
      '<p class="con-d__k">Cuánto aciertas en cada parte</p><table class="con-o"><tbody>' + FUENTES.filter(f => c.f[f[0]]).map(f => { const x = c.f[f[0]], p = Math.round(x.ok / x.n * 100);
        return '<tr><th scope="row">' + f[1] + '</th><td>' + x.n + '</td><td>' + p + ' %</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="tira">' + (fall ? '<a class="btn btn--sm btn--pri" href="#/reintentar/' + c.id + '">Responder de nuevo (' + Math.min(fall, 20) + ')</a>' : '<a class="btn btn--sm btn--pri" href="#/practica/' + c.id + '">Practicar 10</a>') +
      (tid ? '<a class="btn btn--sm" href="' + MIRU.rutaTema(tid) + '">Leer la clase</a>' : '') + (hayCasos ? '<a class="btn btn--sm" href="#/casos/' + tid + '">Casos clínicos</a>' : '') + '</div></div></details></li>';
  }

  K.bloque = '';
  /** Página completa: #/conocimiento, #/conocimiento/<bloque> y #/conocimiento/<clase> */
  K.vista = function (claseId) {
    const cl = claseId && MIRU.clase(claseId), mod = cl && MIRU.modulo(cl.modulo);
    if (claseId) { K.bloque = mod ? mod.bloque : MIRU.bloque(claseId) ? claseId : K.bloque; }
    const con = K.calcular(), hay = con.bloques.some(x => x.n || x.resto.length);
    if (!con.bloques.some(x => x.b.id === K.bloque)) K.bloque = ((con.bloques.find(x => x.n) || con.bloques[0]).b).id;
    const d = con.bloques.find(x => x.b.id === K.bloque), esp = K.bloque === 'especialidades';
    const ecoe = {};
    P().ecoe().forEach(x => { ecoe[x.estacion] = x; });
    const est = Object.keys(ecoe).map(id => ({ e: MIRU.estacionEcoe && MIRU.estacionEcoe(id), x: ecoe[id] })).filter(o => o.e && (o.e.bloque === 'esp') === esp).sort((a, b) => a.x.nota - b.x.nota);
    const niveles = ['mal', 'medio', 'bien', 'sin'];
    return '<header class="titulo-grande"><h1>Clase por clase</h1><p>Las barras salen de tus simulacros. Cada pregunta cuenta con tu último simulacro.</p></header>' +
      (hay ? '<div class="con-bl" role="group" aria-label="Bloque">' + con.bloques.map(x => '<button type="button" data-con-b="' + x.b.id + '" aria-pressed="' + (x.b.id === K.bloque) + '">' + U.esc(x.b.nombre) + '</button>').join('') + '</div>' +
        (d.n ? '' : '<section class="tj con"><p class="con__vacio">Todavía no haces un simulacro de este bloque.</p><a class="btn btn--sm" href="#/simulacro/' + (MIRU.enCirugia() ? '' : 'unidad/') + K.bloque + '">Hacer un simulacro</a></section>') +
        niveles.filter(k => d.cuenta[k]).map(k => '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t con-t--' + k + '">' + NOMBRE[k] + '</h2></div><ul class="lista con-ld">' +
          d.lista.filter(c => c.nivel === k).map(c => detalle(c, c.id === claseId)).join('') + '</ul></section>').join('') +
        (d.resto.length ? '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t">Aún sin simulacro</h2></div><ul class="lista con-ld">' + d.resto.map(c => detalle(c, c.id === claseId)).join('') + '</ul></section>' : '') +
        (est.length ? '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t">ECOE, última nota</h2></div><ul class="lista">' + est.map(o => MIRU.vistas.fila({ href: '#/ecoe/' + o.e.id, t: U.esc(o.e.nombre), v: U.num(o.x.nota) + ' / 20' })).join('') + '</ul></section>' : '')
        : MIRU.ui.vacio('grafico', 'Aún no hay respuestas', 'Responde un pasito o un simulacro y aquí verás en qué clases fallas más.')) +
      avance(con);
  };
  K.activar = function ($l, claseId) {
    $l.querySelectorAll('[data-con-b]').forEach(b => b.addEventListener('click', () => { K.bloque = b.dataset.conB; $l.innerHTML = K.vista(); K.activar($l); const q = $l.querySelector('[data-con-b="' + K.bloque + '"]'); if (q) q.focus(); }));
    const x = claseId && MIRU.clase(claseId) && document.getElementById('con-' + claseId);
    if (x) setTimeout(() => x.scrollIntoView({ block: 'center' }), 60);
  };
})(window);
