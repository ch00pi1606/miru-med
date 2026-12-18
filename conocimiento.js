/* miru · TU CONOCIMIENTO
   Junta lo que el alumno ya respondió (pasitos y práctica, simulacros, casos
   clínicos, flashcards y cortos) y dice en qué clases falla más.
   Cada pregunta cuenta una sola vez, con su ÚLTIMA respuesta: si la corriges,
   la barra sube. No guarda datos nuevos: los lee del progreso. */
(function (global) {
  'use strict';
  const MIRU = global.MIRU, U = MIRU.util, P = () => MIRU.progreso;
  const K = MIRU.conocimiento = {};
  const MINIMO = 5;       // respuestas para opinar de una clase
  const BAJO = 60, ALTO = 80;
  const FUENTES = [
    ['pasitos', 'Pasitos y práctica'], ['simulacros', 'Simulacros'], ['casos', 'Casos clínicos'],
    ['flashcards', 'Flashcards'], ['cortos', 'Cortos']
  ];
  const nivel = r => r.n < MINIMO ? 'sin' : r.pct < BAJO ? 'mal' : r.pct < ALTO ? 'medio' : 'bien';
  const NOMBRE = { mal: 'Fallas más', medio: 'En camino', bien: 'Dominas', sin: 'Pocos datos' };

  K.calcular = function (fuente) {
    const est = P().todo(), clases = {}, porFuente = {};
    const claseDeTema = {};
    MIRU.datos.clases.forEach(c => { claseDeTema[c.id] = c.id; (c.temas || []).forEach(t => { claseDeTema[t.id] = c.id; }); });
    FUENTES.forEach(f => { porFuente[f[0]] = { n: 0, ok: 0 }; });
    const sumar = (claseId, f, n, ok, concepto) => {
      if (!claseId || !n) return;
      porFuente[f].n += n; porFuente[f].ok += ok;
      if (fuente && fuente !== f) return;
      const c = clases[claseId] || (clases[claseId] = { id: claseId, n: 0, ok: 0, f: {}, conceptos: {} });
      c.n += n; c.ok += ok;
      const x = c.f[f] || (c.f[f] = { n: 0, ok: 0 }); x.n += n; x.ok += ok;
      if (concepto && ok < n && !/^(clase|simulacro|general|concepto)$/i.test(concepto)) c.conceptos[concepto] = (c.conceptos[concepto] || 0) + 1;
    };
    Object.keys(est.preguntas || {}).forEach(id => {
      const r = est.preguntas[id], q = MIRU.pregunta(id);
      if (!q) return;
      sumar(q.claseId || claseDeTema[q.temaId], r.ultimoModo === 'evaluar' ? 'simulacros' : 'pasitos', 1, r.ultimoAcierto ? 1 : 0, q.concepto);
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
      c.clase = clase; c.modulo = MIRU.modulo(clase.modulo); c.pct = Math.round(c.ok / c.n * 100); c.nivel = nivel(c);
      c.conceptos = Object.entries(c.conceptos).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      return c;
    }).filter(Boolean).sort((a, b) => a.pct - b.pct || b.n - a.n);
    const d = resumir(lista);
    d.porFuente = porFuente;
    // Una barra por bloque: Generalidades y Especialidades
    d.bloques = MIRU.datos.bloques.map(b => Object.assign(resumir(lista.filter(c => c.modulo.bloque === b.id)), { b }));
    return d;
  };
  function resumir(lista) {
    const n = lista.reduce((s, c) => s + c.n, 0), ok = lista.reduce((s, c) => s + c.ok, 0);
    const cuenta = { mal: 0, medio: 0, bien: 0, sin: 0 };
    lista.forEach(c => { cuenta[c.nivel]++; });
    return { lista, n, pct: n ? Math.round(ok / n * 100) : 0, cuenta };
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

  /** Tarjeta de «Mi perfil» */
  K.tarjeta = function () {
    const d = K.calcular();
    if (d.n < MINIMO) {
      return '<section class="tj con"><h2 class="con__h">Tu conocimiento</h2><p class="con__vacio">Responde un pasito o un simulacro y aquí verás en qué clases fallas más.</p>' +
        '<a class="btn btn--pri" href="#/simulacros">Hacer un simulacro</a></section>';
    }
    const fall = P().falladas().length;
    const parte = x => {
      const peores = x.lista.filter(c => c.nivel === 'mal' || c.nivel === 'medio').slice(0, 3);
      return '<section class="con-p" aria-labelledby="con-' + x.b.id + '"><div class="con__cab"><div><h3 class="con-p__h" id="con-' + x.b.id + '">' + U.esc(x.b.nombre) + '</h3>' +
        '<p class="con__s">' + (x.n ? plural(x.lista.length, 'clase practicada', 'clases practicadas') + ' · ' + plural(x.n, 'respuesta', 'respuestas') : 'Todavía no respondes preguntas de este bloque.') + '</p></div>' +
        (x.n ? '<p class="con__pct">' + x.pct + '<small> %</small></p>' : '') + '</div>' +
        (x.n ? barraGrande(x) : '<a class="btn btn--sm" href="#/bloque/' + x.b.id + '">Ver las clases</a>') +
        (peores.length ? '<h4 class="con__sub">Donde más fallas</h4><ul class="con-l">' + peores.map(c =>
          '<li><a class="con-f" href="#/conocimiento/' + c.id + '"><span class="con-f__t">' + U.esc(c.clase.nombre) + '<small>' + U.esc(c.modulo.nombre) + '</small></span><span class="con-f__p con-t--' + c.nivel + '">' + c.pct + ' %</span>' + barra(c.pct, c.nivel) + '</a></li>').join('') + '</ul>' : '') +
        (x.n ? '<a class="con-p__v" href="#/conocimiento/' + x.b.id + '">Ver todas mis clases de ' + U.esc(x.b.nombre) + '</a>' : '') + '</section>';
    };
    return '<section class="tj con" aria-labelledby="con-t"><h2 class="con__h" id="con-t">Tu conocimiento</h2>' + d.bloques.map(parte).join('') +
      (fall ? '<div class="con__acc"><a class="btn btn--pri" href="#/reintentar">Repetir ' + (fall > 20 ? '20 de mis fallos' : fall === 1 ? 'mi fallo' : 'mis ' + fall + ' fallos') + '</a></div>' : '') + '</section>';
  };

  /** Accesos que antes solo estaban en «Mi semestre» y «Cursos» */
  K.atajos = function () {
    const V = MIRU.vistas, f = (h, i, c, t, s) => V.fila({ href: h, ico: V.icoFijo(i, c), t, s });
    return V.grupo('Para reforzar', [
      f('#/flashcards/dificiles/todas', 'tarjetas', 'amarillo', 'Mazo de errores', 'Lo que fallaste, en tarjetas'),
      f('#/resumenes', 'chispa', 'lila', 'Súper resúmenes', 'Cada clase en una página'),
      f('#/ecoe', 'estetoscopio', 'verde', 'ECOE', 'Estaciones con reloj y nota'),
      f('#/guias', 'pasos', 'azul', 'Guías de procedimientos', 'Paso a paso'),
      f('#/cortos', 'play', 'rosa', 'Cortos', 'Preguntas rápidas')
    ]);
  };

  function detalle(c, abierta) {
    const t = temaDe(c), tid = t && t.id;
    const fall = P().falladas(c.clase.modulo).filter(r => { const q = MIRU.pregunta(r.id); return q && q.claseId === c.id; }).length;
    const hayCasos = tid && MIRU.clinicos && MIRU.clinicos.hay(tid);
    return '<li><details class="con-d" id="con-' + c.id + '"' + (abierta ? ' open' : '') + '><summary><span class="con-f__t">' + (c.clase.numero ? c.clase.numero + '. ' : '') + U.esc(c.clase.nombre) + '<small>' + U.esc(c.modulo.nombre) + '</small></span>' +
      '<span class="con-f__p con-t--' + c.nivel + '">' + (c.nivel === 'sin' ? NOMBRE.sin : c.pct + ' %') + '</span>' + barra(c.pct, c.nivel) + '</summary><div class="con-d__c">' +
      (c.conceptos.length ? '<p class="con-d__k">Fallas en</p><ul class="con-chips">' + c.conceptos.slice(0, 5).map(x => '<li>' + U.esc(x) + '</li>').join('') + '</ul>' : '') +
      '<p class="con-d__k">De dónde sale</p><table class="con-o"><tbody>' + FUENTES.filter(f => c.f[f[0]]).map(f => { const x = c.f[f[0]], p = Math.round(x.ok / x.n * 100);
        return '<tr><th scope="row">' + f[1] + '</th><td>' + x.n + '</td><td>' + p + ' %</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="tira">' + (fall ? '<a class="btn btn--sm btn--pri" href="#/reintentar/' + c.id + '">Repetir fallos (' + Math.min(fall, 20) + ')</a>' : '<a class="btn btn--sm btn--pri" href="#/practica/' + c.id + '">Practicar 10</a>') +
      (tid ? '<a class="btn btn--sm" href="' + MIRU.rutaTema(tid) + '">Leer la clase</a>' : '') + (hayCasos ? '<a class="btn btn--sm" href="#/casos/' + tid + '">Casos clínicos</a>' : '') + '</div></div></details></li>';
  }

  K.filtro = ''; K.bloque = '';
  /** Página completa: #/conocimiento, #/conocimiento/<bloque> y #/conocimiento/<clase> */
  K.vista = function (claseId) {
    const cl = claseId && MIRU.clase(claseId), mod = cl && MIRU.modulo(cl.modulo);
    if (claseId) { K.filtro = ''; K.bloque = mod ? mod.bloque : MIRU.bloque(claseId) ? claseId : K.bloque; }
    const todo = K.calcular(), con = K.filtro ? K.calcular(K.filtro) : todo;
    if (!con.bloques.some(x => x.b.id === K.bloque)) K.bloque = ((todo.bloques.find(x => x.n) || todo.bloques[0]).b).id;
    const d = con.bloques.find(x => x.b.id === K.bloque), esp = K.bloque === 'especialidades';
    const chips = [['', 'Todo']].concat(FUENTES.filter(f => todo.porFuente[f[0]].n));
    const ecoe = {};
    P().ecoe().forEach(x => { ecoe[x.estacion] = x; });
    const est = Object.keys(ecoe).map(id => ({ e: MIRU.estacionEcoe && MIRU.estacionEcoe(id), x: ecoe[id] })).filter(o => o.e && (o.e.bloque === 'esp') === esp).sort((a, b) => a.x.nota - b.x.nota);
    const niveles = ['mal', 'medio', 'bien', 'sin'];
    return '<header class="titulo-grande"><h1>Tu conocimiento</h1><p>Cada pregunta cuenta con tu última respuesta: si la corriges, la barra sube.</p></header>' +
      (todo.n ? '<div class="con-bl" role="group" aria-label="Bloque">' + con.bloques.map(x => '<button type="button" data-con-b="' + x.b.id + '" aria-pressed="' + (x.b.id === K.bloque) + '">' + U.esc(x.b.nombre) + (x.n ? ' <b>' + x.pct + ' %</b>' : '') + '</button>').join('') + '</div>' +
        '<div class="con-filtros" role="group" aria-label="De dónde salen las respuestas">' + chips.map(f => '<button type="button" data-con="' + f[0] + '" aria-pressed="' + (K.filtro === f[0]) + '">' + f[1] + '</button>').join('') + '</div>' +
        (d.n ? '<section class="tj con"><div class="con__cab"><p class="con__s">' + plural(d.lista.length, 'clase', 'clases') + ' · ' + plural(d.n, 'respuesta', 'respuestas') + '</p><p class="con__pct">' + d.pct + '<small> %</small></p></div>' + barraGrande(d) + '</section>' : '<section class="tj con"><p class="con__vacio">Aún no hay respuestas aquí' + (K.filtro ? ' con este filtro' : '') + '.</p><a class="btn btn--sm" href="#/bloque/' + K.bloque + '">Ver las clases</a></section>') +
        niveles.filter(k => d.cuenta[k]).map(k => '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t con-t--' + k + '">' + NOMBRE[k] + '</h2></div><ul class="lista con-ld">' +
          d.lista.filter(c => c.nivel === k).map(c => detalle(c, c.id === claseId)).join('') + '</ul></section>').join('') +
        (est.length && !K.filtro ? '<section class="grupo"><div class="grupo__cab"><h2 class="grupo__t">ECOE, última nota</h2></div><ul class="lista">' + est.map(o => MIRU.vistas.fila({ href: '#/ecoe/' + o.e.id, t: U.esc(o.e.nombre), v: U.num(o.x.nota) + ' / 20' })).join('') + '</ul></section>' : '')
        : MIRU.ui.vacio('grafico', 'Aún no hay respuestas', 'Responde un pasito o un simulacro y aquí verás en qué clases fallas más.'));
  };
  K.activar = function ($l, claseId) {
    $l.querySelectorAll('[data-con]').forEach(b => b.addEventListener('click', () => { K.filtro = b.dataset.con; $l.innerHTML = K.vista(); K.activar($l); const q = $l.querySelector('[data-con="' + K.filtro + '"]'); if (q) q.focus(); }));
    $l.querySelectorAll('[data-con-b]').forEach(b => b.addEventListener('click', () => { K.bloque = b.dataset.conB; $l.innerHTML = K.vista(); K.activar($l); const q = $l.querySelector('[data-con-b="' + K.bloque + '"]'); if (q) q.focus(); }));
    const x = claseId && MIRU.clase(claseId) && document.getElementById('con-' + claseId);
    if (x) setTimeout(() => x.scrollIntoView({ block: 'center' }), 60);
  };
})(window);
