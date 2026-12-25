/* =========================================================================
   miru · VISTAS — render de cada pantalla. No contiene contenido médico.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const V = MIRU.vistas = {};
  const P = () => MIRU.progreso;

  const ruta = {
    tema: (m, c, t) => '#/tema/' + m + '/' + c + '/' + t,
    clase: (m, c) => '#/clase/' + m + '/' + c,
    modulo: m => '#/modulo/' + m
  };
  V.ruta = ruta;

  /* ================================================== piezas comunes */
  function huellaTema(t) {
    const ok = P().pasitoAprobado(t.id);
    return '<span class="huellita' + (ok ? ' ok' : '') + '" title="' + (ok ? 'Pasito superado' : 'Pasito pendiente') + '" aria-label="' + (ok ? 'Pasito superado' : 'Pasito pendiente') + '">👣</span>';
  }

  /** Fila de una clase en las columnas del planificador. */
  function filaClase(m, c) {
    const con = MIRU.claseConContenido(c);
    const pc = con ? MIRU.pct.clase(c) : { pct: 0 };
    const temas = (c.temas || []);
    const pasos = temas.filter(t => MIRU.pasitos.banco(t.id).length);
    const okPasos = pasos.filter(t => P().pasitoAprobado(t.id)).length;
    const lam = temas.reduce((s, t) => s + (t.laminas || []).length, 0);
    const destino = temas.length === 1 ? ruta.tema(m.id, c.id, temas[0].id) : ruta.clase(m.id, c.id);
    return '<li class="pl-fila' + (con ? '' : ' pl-fila--vacia') + '">' +
      '<button class="pl-btn" data-ir="' + destino + '" type="button"' + (con ? '' : ' aria-disabled="true"') + '>' +
      '<span class="pl-check' + (pc.pct >= 80 ? ' hecho' : '') + '" aria-hidden="true"></span>' +
      '<span class="pl-txt"><span class="pl-nom">' + (c.numero ? c.numero + '. ' : '') + U.esc(c.nombre) + '</span>' +
      '<span class="pl-meta">' +
      (con ? U.barra(pc.pct, true) + '<small>' + pc.pct + '%' + (lam ? ' · ' + lam + ' secciones' : '') +
        (pasos.length ? ' · 👣 ' + okPasos + '/' + pasos.length : '') + '</small>'
        : '<small>Contenido en preparación</small>') +
      '</span></span></button></li>';
  }

  function columnaModulo(m, opts) {
    opts = opts || {};
    const clases = MIRU.clasesDe(m.id);
    clases.forEach(c => U.limpiarNombres(c));
    const p = MIRU.pct.modulo(m.id);
    return '<article class="columna" data-color="' + U.esc(m.color) + '">' +
      '<header class="columna-cabeza"><h3><button class="pl-tit" data-ir="' + ruta.modulo(m.id) + '" type="button">' + U.esc(m.nombre) + '</button></h3>' +
      '<p>' + (opts.sub || (clases.length + ' clases')) + ' · ' + p.pct + '%</p>' +
      (opts.actual ? '<span class="sello">Esta semana</span>' : '') + '</header>' +
      '<ul class="pl-lista">' + clases.map(c => filaClase(m, c)).join('') + '</ul></article>';
  }

  function semanaActual() {
    const ini = P().perfil('inicioGeneralidades');
    if (!ini) return 0;
    const d = Math.floor((Date.now() - new Date(ini + 'T00:00:00').getTime()) / 86400000);
    if (d < 0) return 0;
    const s = Math.floor(d / 7) + 1;
    return s >= 1 && s <= 8 ? s : 0;
  }

  /* ======================================== listas agrupadas (estilo iOS) */
  const ICONO_MODULO = { infectologia: 'lupa', cardiologia: 'estetoscopio', neumologia: 'aire', gastroenterologia: 'bandeja', nefrologia: 'balanza', hematologia: 'matraz', reumatologia: 'hueso', endocrinologia: 'chispa', dermatologia: 'persona', neurologia: 'bombilla', oncologia: 'cinta', anestesiologia: 'aire', traumatologia: 'hueso', pediatria: 'nino', 'gen-anatomia': 'persona' };
  function icoModulo(m, k) {
    if (m.semana) k = m.semana - 1;
    if (m.semana || (m.bloque === 'generalidades' && !m.transversal)) return '<span class="fila__ico" data-color="' + U.esc(m.color) + '" aria-hidden="true">' + (k + 1) + '</span>';
    return '<span class="fila__ico" data-color="' + U.esc(m.color) + '" aria-hidden="true">' + MIRU.icono(ICONO_MODULO[m.id] || ICONO_MODULO[m.area] || 'libro') + '</span>';
  }
  /** Una fila: { href, ico (html), t (html), s, v (html), dest } */
  function fila(o) {
    return '<li><a class="fila' + (o.dest ? ' fila--dest' : '') + '" href="' + U.esc(o.href) + '">' + (o.ico || '') +
      '<span class="fila__tx"><span class="fila__t">' + o.t + '</span>' + (o.s ? '<span class="fila__s">' + o.s + '</span>' : '') + '</span>' +
      (o.v != null && o.v !== '' ? '<span class="fila__v">' + o.v + '</span>' : '') + MIRU.icono('chevron', 'fila__chev') + '</a></li>';
  }
  const icoFijo = (nombre, color) => '<span class="fila__ico"' + (color ? ' data-color="' + color + '"' : '') + ' aria-hidden="true">' + MIRU.icono(nombre) + '</span>';
  function grupo(titulo, filas, extra) {
    extra = extra || {};
    return '<section class="grupo"' + (titulo ? ' aria-label="' + U.esc(titulo) + '"' : '') + '>' +
      (titulo ? '<div class="grupo__cab"><h2 class="grupo__t">' + U.esc(titulo) + '</h2>' + (extra.enlace || '') + '</div>' : '') +
      '<ul class="lista' + (extra.sinIco ? ' lista--sin-ico' : '') + '">' + filas.join('') + '</ul>' +
      (extra.pie ? '<p class="grupo__pie">' + extra.pie + '</p>' : '') + '</section>';
  }
  V.fila = fila; V.grupo = grupo; V.icoFijo = icoFijo;

  function filaModulo(m, k, sem) {
    const clases = MIRU.clasesDe(m.id);
    const con = clases.filter(MIRU.claseConContenido);
    const hechas = clases.filter(c => MIRU.claseConContenido(c) && MIRU.pct.clase(c).pct >= 80).length;
    const actual = m.bloque === 'generalidades' && !m.transversal && sem === k + 1;
    if (m.transversal) return fila({ href: ruta.modulo(m.id), ico: icoModulo(m, k), t: U.esc(m.nombre), s: U.esc(m.resumen || ''), v: con.length ? MIRU.pct.modulo(m.id).pct + ' %' : '' });
    const sub = !con.length ? 'En preparación'
      : hechas + ' de ' + clases.length + ' clases' + (con.length < clases.length ? ' · ' + (clases.length - con.length) + ' en preparación' : '');
    return fila({ href: ruta.modulo(m.id), ico: icoModulo(m, k), t: U.esc(m.nombre) + (actual ? ' <span class="pildora">Esta semana</span>' : ''),
      s: sub, v: con.length ? MIRU.pct.modulo(m.id).pct + ' %' : '' });
  }

  function textoGuardado() {
    const AL = MIRU.almacen;
    if (AL.modo === 'supabase' && AL.cuenta()) return 'Tu avance se guarda aquí y se sincroniza con tu cuenta miru.';
    return 'Tu avance se guarda en este dispositivo. Respaldos y perfiles en <a href="#/ajustes">Ajustes</a>.';
  }

  /** Título de las 4 pestañas: en celular lleva la lupa al lado. */
  const tituloRaiz = (t, p) => '<header class="titulo-grande titulo-raiz"><div><h1>' + t + '</h1>' + (p ? '<p>' + p + '</p>' : '') + '</div>' +
    '<a class="btn btn--icono titulo-raiz__lupa" href="#/buscar" aria-label="Buscar">' + MIRU.icono('lupa') + '</a></header>';
  const insignia = n => n ? '<span class="insignia">' + n + '</span>' : '';
  const filaRepasar = () => { const r = MIRU.flashcards.pendientes();
    return fila({ href: '#/repaso', ico: icoFijo('repetir', 'rosa'), t: 'Para repasar', s: r.total ? r.texto : 'Nada pendiente por ahora', v: insignia(r.total) }); };
  /** Semanas de Generalidades (sin el módulo de Anatomía, que es de todo el curso). */
  const semanas = () => MIRU.modulosDe('generalidades').filter(m => !m.transversal);

  /* ======================================================= SELECTOR DE CICLO */
  function selectorCiclo() {
    const cs = MIRU.ciclos(), act = MIRU.ciclo().id;
    if (cs.length < 2) return '';
    return '<div class="chips ciclos" role="group" aria-label="Elige tu curso">' + cs.map(c => '<button class="chip' + (c.id === act ? ' on' : '') + '" data-ciclo="' + c.id + '" aria-pressed="' + (c.id === act) + '" type="button">' + U.esc(c.nombre) + '<small>' + c.numero + '.º ciclo</small></button>').join('') + '</div>';
  }
  /** Exámenes de las unidades del ciclo elegido (Semiología y Medicina). */
  function filasUnidad() {
    const E = MIRU.evaluacion;
    return MIRU.bloquesCiclo().map((b, k) => {
      const n = E.tamanoBanco('unidad:' + b.id), listo = E.disponible('unidad:' + b.id), h = P().simulacros('unidad:' + b.id), q = Math.min(E.TIPOS.unidad.total, n);
      return fila({ href: '#/simulacro/unidad/' + b.id, ico: icoFijo('reloj', k ? 'rosa' : 'lila'), t: U.esc(b.examen + ' · ' + b.nombre),
        s: listo ? q + ' preguntas · ' + q + ' min' : 'En preparación', v: h.length ? U.num(h[h.length - 1].nota) + ' / 20' : '' });
    });
  }
  function inicioCiclo(seguir, nov) {
    const c = MIRU.ciclo(), per = P().perfilActivo();
    return tituloRaiz('Mi semestre', U.esc(c.nombre) + ' · ' + MIRU.pct.curso() + ' % del curso' + (per && per.nombre ? ' · ' + U.esc(per.nombre) : '')) + selectorCiclo() +
      seguir + (MIRU.metas ? MIRU.metas.tarjeta() : '') + grupo('Para hoy', [filaRepasar()]) + grupo('Exámenes', filasUnidad()) + nov;
  }
  function simulacrosCiclo(ses) {
    const E = MIRU.evaluacion;
    return tituloRaiz('Evaluar', U.esc(MIRU.ciclo().nombre) + ' · como en el examen') + ses + grupo('Exámenes', filasUnidad()) +
      MIRU.bloquesCiclo().map(b => {
        const l = MIRU.modulosDe(b.id).filter(m => E.disponible('rotacion:' + m.id)).map((m, k) => { const h = P().simulacros('rotacion:' + m.id);
          return fila({ href: '#/simulacro/rotacion/' + m.id, ico: icoModulo(m, k), t: U.esc(m.nombre), s: (n => 'Repaso de ' + n + (n === 1 ? ' pregunta' : ' preguntas'))(Math.min(10, E.tamanoBanco('rotacion:' + m.id))), v: h.length ? U.num(h[h.length - 1].nota) + ' / 20' : '' }); });
        return l.length ? grupo(b.nombre, l) : '';
      }).join('');
  }

  /* ================================================================ INICIO */
  V.inicio = function () {
    const per = P().perfilActivo();
    const sem = semanaActual();
    const uv = P().todo().ultimaVisita;
    const E = MIRU.evaluacion;
    let seguir = '';
    if (uv && uv.ruta && /^#\/tema\//.test(uv.ruta)) {
      const r = MIRU.temaPorId(uv.ruta.split('/')[4]);
      if (r) {
        const pt = MIRU.pct.tema(r.clase, r.tema);
        const lam = pt.laminas && pt.laminas[1] ? ' · ' + pt.leidas + ' de ' + pt.laminas[1] + ' secciones' : '';
        seguir = '<a class="seguir" href="' + U.esc(uv.ruta) + '" data-color="' + U.esc(r.modulo.color) + '">' +
          '<span class="seguir__tx"><span class="seguir__k">Continuar</span><span class="seguir__t">' + U.esc(r.tema.nombre) + '</span>' +
          '<span class="seguir__s">' + U.esc(r.modulo.nombre) + (r.clase.numero ? ' · clase ' + r.clase.numero : '') + lam + '</span>' + U.barra(pt.pct, true) + '</span>' +
          '<span class="seguir__play" aria-hidden="true">' + MIRU.icono('play') + '</span></a>';
      }
    }
    const nov = MIRU.contenido.nuevas.length
      ? '<details class="nota-cinta novedades"><summary><strong>Novedades en miru</strong> (' + MIRU.contenido.nuevas.length + ')</summary><ul>' + MIRU.contenido.nuevas.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul>' +
        '<button class="enlace" data-acc="visto-novedades" type="button">Entendido</button></details>'
      : '';

    if (!MIRU.enCirugia()) return inicioCiclo(seguir, nov);
    const floja = MIRU.conocimiento.masFloja();
    const hoy = [filaRepasar()];
    if (floja) hoy.push(fila({ href: '#/conocimiento/' + floja.id, ico: icoFijo('grafico', 'azul'), t: 'Tu clase más floja', s: U.esc(U.sinNombres(floja.clase.nombre)), v: floja.pct + ' %' }));
    hoy.push(fila({ href: '#/cortos', ico: icoFijo('play', 'lila'), t: 'Cortos', s: 'Repaso rápido deslizando. 3 nuevos cada día', v: nuevosCortos() }));

    const mSem = sem && semanas()[sem - 1];
    const estaSemana = mSem ? grupo('Esta semana', [filaModulo(mSem, sem - 1, 0)].concat(E.disponible('semanal:' + mSem.id)
      ? [fila({ href: '#/simulacro/semanal/' + mSem.id, ico: icoFijo('reloj', 'lila'), t: 'Examen de la semana', s: '50 preguntas · 25 min, como el test del viernes' })] : [])) : '';
    const pideFecha = !P().perfil('inicioGeneralidades')
      ? '<section class="tj fecha-ini"><h2>¿Qué día empezaste Generalidades?</h2><p class="nota">Con la fecha, miru te muestra aquí la semana en la que vas y su examen.</p>' +
        '<input type="date" data-campo="inicioGeneralidades" aria-label="Inicio de Generalidades"></section>' : '';

    return tituloRaiz('Mi semestre', U.esc(MIRU.datos.curso.nombre) + (sem ? ' · semana ' + sem : '') + ' · ' + MIRU.pct.curso() + ' % del curso' + (per && per.nombre ? ' · ' + U.esc(per.nombre) : '')) + selectorCiclo() +
      seguir + (MIRU.metas ? MIRU.metas.tarjeta() : '') + grupo('Para hoy', hoy) + estaSemana + pideFecha + nov;
  };

  // Insignia rosa con los cortos que aún no viste (si ya se cargaron)
  function nuevosCortos() {
    const n = MIRU.cortos && MIRU.cortosLote ? MIRU.cortos.contar(MIRU.cortosLote, MIRU.cortos.hoy()).nuevos : 0;
    return n ? '<span class="insignia">' + n + '</span>' : '';
  }

  /* ================================================================ CURSOS */
  V.cursos = function () {
    const sem = semanaActual();
    const nSub = MIRU.lectura.conSubrayados().reduce((s, x) => s + x.subs.length, 0);
    const cir = MIRU.enCirugia();
    return tituloRaiz('Cursos', U.esc(MIRU.ciclo().nombre) + (MIRU.datos.curso.subtitulo ? ' · ' + U.esc(MIRU.datos.curso.subtitulo) : '')) + selectorCiclo() +
      MIRU.bloquesCiclo().map(b => {
        const mods = MIRU.modulosDe(b.id);
        if (!mods.length) return '';
        return grupo(b.nombre, mods.map((m, k) => filaModulo(m, k, sem)),
          { enlace: b.id === 'generalidades' ? '<a class="grupo__enlace" href="#/bloque/' + b.id + '">Ver por clase</a>' : '' });
      }).join('') +
      grupo('Para estudiar', [
        fila({ href: '#/resumenes', ico: icoFijo('bombilla', 'amarillo'), t: 'Súper resúmenes', s: 'Cada tema en una página' }),
        !cir ? '' : fila({ href: '#/guias', ico: icoFijo('pasos', 'azul'), t: 'Guías de procedimientos', s: 'Intubación, sondas, suturas y más, paso a paso' }),
        fila({ href: '#/subrayados', ico: icoFijo('lapiz', 'verde'), t: 'Mis subrayados', s: nSub ? 'Todo lo que marcaste, junto' : 'Marca lo importante de un tema y míralo aquí', v: nSub || '' })
      ]);
  };

  /* ================================================================ BLOQUE */
  V.bloque = function (id) {
    const b = MIRU.bloque(id);
    if (!b) return V.noEncontrado();
    const mods = MIRU.modulosDe(id);
    const sem = id === 'generalidades' ? semanaActual() : 0;
    return '<header class="cab-pag" data-color="' + U.esc(b.color) + '">' + U.anillo(MIRU.pct.bloque(id), 70) +
      '<div><h1>' + U.esc(b.nombre) + '</h1><p class="nota">' + U.esc(b.descripcion || '') + '</p></div></header>' +
      '<div class="planificador ' + (id === 'generalidades' ? 'planificador--semanas' : 'planificador--4') + '">' +
      mods.map((m, k) => columnaModulo(m, m.transversal ? { sub: MIRU.temasDe(m.id).length + ' temas' } : id === 'generalidades' ? { actual: sem === k + 1 } : {})).join('') + '</div>';
  };

  /* ================================================================ MÓDULO */
  V.modulo = function (moduloId) {
    const m = MIRU.modulo(moduloId);
    if (!m) return V.noEncontrado();
    const p = MIRU.pct.modulo(m.id);
    const clases = MIRU.clasesDe(m.id);
    const esEsp = m.bloque === 'especialidades';
    const nSim = MIRU.preguntasDeModulo(m.id, 'simulacro').length;
    return '<header class="cab-pag" data-color="' + U.esc(m.color) + '">' + U.anillo(p.pct, 70) +
      '<div class="cab-pag__t"><p class="cab-pag__sup">' + U.esc((MIRU.bloque(m.bloque) || {}).nombre || '') + '</p>' +
      '<h1>' + U.esc(m.nombre) + '</h1>' +
      '<p class="nota">' + (clases.length > 1 ? clases.length + ' clases · ' : '') + MIRU.temasDe(m.id).length + ' temas · ' + MIRU.preguntasDeModulo(m.id).length + (MIRU.preguntasDeModulo(m.id).length === 1 ? ' pregunta' : ' preguntas') + '</p></div>' +
      '<div class="tira">' +
      (!esEsp && !m.transversal && m.bloque === 'generalidades' && MIRU.evaluacion.disponible('semanal:' + m.id) ? '<button class="btn" data-ir="#/simulacro/semanal/' + m.id + '" type="button">📝 Examen semanal (50 · 25 min)</button>' : '') +
      (nSim >= 5 ? '<button class="btn" data-ir="#/simulacro/rotacion/' + m.id + '" type="button">⏱ ' + (esEsp ? 'Repaso de la rotación' : m.transversal ? 'Repaso' : m.area ? 'Repaso del módulo' : 'Repaso de la semana') + ' (10 · 10 min)</button>' : '') +
      '<button class="btn" data-ir="#/repaso/' + m.id + '" type="button">🔁 Para repasar</button>' +
      (MIRU.temasDe(m.id).some(x => MIRU.estudio.conResumen(x.tema)) ? '<button class="btn" data-ir="#/resumenes/' + m.id + '" type="button">⚡ Súper resumen</button>' : '') +
      (m.oral ? '<button class="btn" data-ir="#/oral/' + m.id + '" type="button">🎤 Simulacro oral</button>' : '') +
      '</div></header>' +
      (m.nota ? '<div class="nota-cinta">' + U.md(m.nota) + '</div>' : '') +
      '<h2 class="cinta">' + (m.transversal ? 'Temas' : 'Clases') + '</h2>' + clases.map(c => tarjetaClase(m, c)).join('');
  };

  function tarjetaClase(m, c) {
    const con = MIRU.claseConContenido(c);
    const p = MIRU.pct.clase(c);
    const temas = c.temas || [];
    return '<div class="tj tj--pl clase-tj' + (con ? '' : ' clase-tj--vacia') + '" data-color="' + U.esc(m.color) + '">' +
      '<button class="tj__cab" data-ir="' + (temas.length === 1 ? ruta.tema(m.id, c.id, temas[0].id) : ruta.clase(m.id, c.id)) + '" type="button">' +
      '<span class="eti eti--brand">' + U.esc(U.nClase(c)) + '</span>' +
      '<span class="tj__tit">' + U.esc(c.nombre) + '</span>' +
      (con ? '<strong class="tj__pc">' + p.pct + '%</strong>' : '<span class="eti eti--neu">En preparación</span>') + '</button>' +
      (con ? '<div class="tj__barra">' + U.barra(p.pct, true) + '</div>' : '') +
      // Con un solo tema, la tarjeta ya es el tema: no se repite debajo
      '<div class="tj__cue">' + (temas.length === 1 ? (con ? '<p class="nota tj__meta">' + metaTema(temas[0]) + ' ' + huellaTema(temas[0]) + '</p>' : '') :
      '<div class="temas-lista">' + temas.map(t => {
        const i = MIRU.inventarioTema(t);
        const pt = MIRU.pct.tema(c, t);
        const algo = i.laminas || i.secciones || i.preguntas || i.flashcards;
        return '<button class="op tema-op" data-ir="' + ruta.tema(m.id, c.id, t.id) + '" type="button"' + (algo ? '' : ' disabled') + '>' +
          '<span class="op__t"><strong>' + U.esc(t.nombre) + '</strong> ' + U.etiquetaPrioridad(t.prioridad) +
          '<span class="tema-op__meta">' + metaTema(t) + '</span></span>' +
          (algo ? huellaTema(t) + '<span class="tema-op__pc">' + pt.pct + '%</span>' : '') + '</button>';
      }).join('') + '</div>') + '</div></div>';
  }
  function metaTema(t) {
    const i = MIRU.inventarioTema(t), cc = MIRU.clinicos && MIRU.clinicos.hay(t.id);
    return [i.laminas ? i.laminas + ' láminas' : '', i.secciones ? 'lección' : '', i.preguntas ? i.preguntas + (i.preguntas === 1 ? ' pregunta' : ' preguntas') : '', i.flashcards ? i.flashcards + ' flashcards' : '', cc ? cc.n + ' casos' : ''].filter(Boolean).join(' · ');
  }

  /* ================================================================= CLASE */
  V.clase = function (moduloId, claseId) {
    const m = MIRU.modulo(moduloId), c = MIRU.clase(claseId);
    if (!m || !c) return V.noEncontrado();
    U.limpiarNombres(c);
    const p = MIRU.pct.clase(c);
    const nClase = MIRU.preguntasDeClase(c.id).length;
    return '<header class="cab-pag" data-color="' + U.esc(m.color) + '">' + U.anillo(p.pct, 64) +
      '<div class="cab-pag__t"><p class="cab-pag__sup">' + U.esc(m.nombre) + ' · ' + U.esc(U.nClase(c)) + '</p>' +
      '<h1>' + U.esc(c.nombre) + '</h1>' + (c.subtitulo ? '<p class="nota">' + U.esc(c.subtitulo) + '</p>' : '') +
      '</div></header>' +
      (c.objetivos && c.objetivos.length
        ? '<div class="tj"><h3>🎯 Al terminar esta clase deberías poder</h3><ul>' + c.objetivos.map(o => '<li>' + U.md(o) + '</li>').join('') + '</ul></div>' : '') +
      '<h2 class="cinta">Contenido del día</h2>' +
      '<div class="rejilla">' + (c.temas || []).map(t => {
        const pt = MIRU.pct.tema(c, t);
        const inv = MIRU.inventarioTema(t);
        const algo = inv.laminas || inv.secciones || inv.preguntas || inv.flashcards;
        return '<button class="tj tj--btn" data-ir="' + ruta.tema(m.id, c.id, t.id) + '" type="button"' + (algo ? '' : ' disabled') + '>' +
          '<div class="tira">' + U.etiquetaPrioridad(t.prioridad) + huellaTema(t) + '<strong class="tj__pc">' + pt.pct + '%</strong></div>' +
          '<h3 class="tj__h3">' + U.esc(t.nombre) + '</h3>' +
          (t.conceptoAncla ? '<p class="nota">' + U.esc(U.recorta(t.conceptoAncla, 130)) + '</p>' : '') + U.barra(pt.pct, true) +
          '<p class="nota">' + [inv.laminas ? inv.laminas + ' láminas' : '', inv.preguntas + ' preguntas', inv.flashcards + ' flashcards'].filter(Boolean).join(' · ') + '</p></button>';
      }).join('') + '</div>' +
      (c.integracion ? '<div class="tj"><h3>🔗 Integración de la clase</h3>' + U.parrafos(c.integracion.texto || '') +
        (c.integracion.tabla ? tabla(c.integracion.tabla) : '') +
        (c.integracion.puntos ? '<ul>' + c.integracion.puntos.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul>' : '') + '</div>' : '') +
      (c.resumen ? bloqueResumen(c.resumen, '🧠 Resumen de la clase') : '') +
      '<div class="tj"><h3>Practica la clase</h3><div class="tira">' +
      (nClase ? '<button class="btn btn--pri" data-ir="#/practica/' + c.id + '" type="button">📝 10 preguntas al azar de la clase</button>' : '') +
      '<button class="btn" data-ir="#/flashcards/clase/' + c.id + '" type="button">🎴 Flashcards de la clase</button>' +
      '</div></div>' +
      (c.fuentes && c.fuentes.length ? '<div class="tj"><h3>📚 Fuentes de la clase</h3>' + MIRU.fuentes.lista(c.fuentes, true) + '</div>' : '');
  };

  /* ================================================================== TEMA */
  V.tema = function (moduloId, claseId, temaId) {
    const m = MIRU.modulo(moduloId), c = MIRU.clase(claseId), t = MIRU.tema(claseId, temaId);
    if (!m || !c || !t) return V.noEncontrado();
    U.limpiarNombres(c); U.limpiarNombres(t);
    MIRU.fuentes.reiniciarIndice();
    MIRU.fuentes.preregistrarTema(t);
    P().marcarTemaVisto(t.id);
    const inv = MIRU.inventarioTema(t);
    const pt = MIRU.pct.tema(c, t);
    const secciones = (t.secciones || []).map((s, i) => seccion(s, i, t)).join('');
    const nPas = MIRU.pasitos.banco(t.id).length;
    const ctaPasito = nPas
      ? '<div class="cta-pasito" data-color="' + U.esc(m.color) + '"><div><strong>👣 Pasito de este tema</strong><p>' + Math.min(5, nPas) + ' preguntas al azar de ' + nPas +
        '. Corrección al instante. Se supera con 4 de 5.</p></div><button class="boton" data-ir="#/pasito/' + t.id + '" type="button">Dar el pasito</button></div>'
      : '';

    const indiceLam = (t.laminas || []).map((l, k) => '<a href="#lam-' + U.esc(l.id) + '" data-ancla="lam-' + U.esc(l.id) + '"' +
      (P().seccionVista(t.id, 'lam-' + l.id) ? ' class="leida"' : '') + '>' + (k + 1) + '. ' + U.esc(U.recorta(l.titulo, 36)) + '</a>').join('');
    const indiceSec = (t.secciones || []).map((s, i) => s.titulo && s.tipo !== 'pregunta' ? '<a href="#sec-' + t.id + '-' + i + '" data-ancla="sec-' + t.id + '-' + i + '">' + U.esc(U.recorta(s.titulo, 36)) + '</a>' : '').join('');

    const cuerpo =
      '<header class="cab-pag cab-pag--tema" data-color="' + U.esc(m.color) + '">' +
      '<div class="cab-pag__t"><p class="cab-pag__sup"><a href="' + ruta.modulo(m.id) + '">' + U.esc(m.nombre) + '</a> · ' +
      ((c.temas || []).length > 1 ? '<a href="' + ruta.clase(m.id, c.id) + '">' + U.esc(U.nClase(c)) + '</a>' : U.esc(U.nClase(c))) + '</p>' +
      '<h1>' + U.esc(t.nombre) + '</h1>' +
      (t.subtitulo ? '<p class="nota">' + U.md(t.subtitulo) + '</p>' : '') +
      '<div class="tira">' + U.etiquetaPrioridad(t.prioridad) + (t.tiempo ? '<span class="eti eti--neu">⏱ ' + U.esc(t.tiempo) + '</span>' : '') +
      huellaTema(t) + (pt.repasar ? '<a class="eti av-eti" href="#/lectura/' + U.esc(t.id) + '">' + (pt.repasar === 1 ? '1 parte por repasar' : pt.repasar + ' partes por repasar') + '</a>' : '') + '</div></div>' +
      U.anillo(pt.pct, 60) + '</header>' +
      (MIRU.clinicos ? MIRU.clinicos.pestanas(t.id, 'leccion') : '') +
      relacionados(t) +
      (t.conceptoAncla ? '<div class="capa capa--ancla"><div class="capa__t">⚓ Concepto ancla</div>' + U.parrafos(t.conceptoAncla) + '</div>' : '') +
      (t.prerequisitos && t.prerequisitos.length ? acordeon('📐 Antes de empezar: prerrequisitos',
        '<ul>' + t.prerequisitos.map(p => '<li><strong>' + U.md(p.que) + '</strong>' + (p.porQue ? ' — <span class="nota">' + U.md(p.porQue) + '</span>' : '') + '</li>').join('') + '</ul>') : '') +
      (inv.laminas ? '<h2 class="cinta">La clase, lámina por lámina</h2>' + MIRU.laminas.render(t) : '') +
      (inv.laminas ? MIRU.laminas.autoria(t, c) : '') +
      (inv.laminas && ctaPasito ? ctaPasito : '') +
      (secciones ? '<h2 class="cinta">' + (inv.laminas ? 'Profundiza' : 'Lección') + '</h2>' + secciones : '') +
      (t.esquemas && t.esquemas.length && !(t.secciones || []).some(s => s.tipo === 'esquema') ? '<h2 class="cinta">Fisiopatología</h2>' + t.esquemas.map(e => MIRU.esquemas.render(e)).join('') : '') +
      (t.casos && t.casos.length && !(t.secciones || []).some(s => s.tipo === 'caso') ? '<h2 class="cinta">🩺 Casos clínicos</h2>' + t.casos.map(x => MIRU.casos.render(x)).join('') : '') +
      (t.resumen ? bloqueResumen(t.resumen, '🧠 Resumen del tema') : '') +
      (MIRU.clinicos && MIRU.clinicos.hay(t.id) && (secciones || inv.laminas) ? '<div class="tj cierre-caso"><h3>🩺 Cierra el tema con un caso</h3>' +
        '<p class="nota">Pon a prueba lo que acabas de leer con un paciente de este tema. Te toca uno al azar, de preferencia uno que aún no resolviste.</p>' +
        '<div class="tira"><button class="btn btn--pri" data-ir="#/caso/' + t.id + '/azar" type="button">Jugar un caso</button>' +
        '<button class="btn" data-ir="#/casos/' + t.id + '" type="button">Ver los ' + MIRU.clinicos.hay(t.id).n + ' casos</button></div></div>' : '') +
      (!inv.laminas && !secciones ? '<div class="nota-cinta">La lección de este tema está en preparación. Sus preguntas ya están disponibles.</div>' : '') +
      (!inv.laminas || !ctaPasito ? ctaPasito : '') +
      '<div class="tj practica"><h3>Practica este tema</h3><div class="tira">' +
      (nPas ? '<button class="btn btn--pri" data-ir="#/pasito/' + t.id + '" type="button">👣 Pasito (5 al azar)</button>' : '') +
      (MIRU.clinicos && MIRU.clinicos.hay(t.id) ? '<button class="btn" data-ir="#/casos/' + t.id + '" type="button">🩺 ' + MIRU.clinicos.hay(t.id).n + ' casos clínicos</button>' : '') +
      (inv.flashcards ? '<button class="btn" data-ir="#/flashcards/tema/' + t.id + '" type="button">🎴 ' + inv.flashcards + ' flashcards</button>' : '') +
      (inv.preguntas > 5 ? '<button class="btn" data-ir="#/practica-tema/' + t.id + '" type="button">📝 Todas las preguntas (' + inv.preguntas + ')</button>' : '') +
      (MIRU.estudio.conResumen(t) ? '<button class="btn" data-ir="#/resumenes/' + m.id + '/' + t.id + '" type="button">Súper resumen</button>' : '') +
      (MIRU.guias ? MIRU.guias.enlazadas('tema', t.id).map(g => '<button class="btn" data-ir="#/guias/' + g.id + '" type="button">Guía: ' + U.esc(g.titulo) + '</button>').join('') : '') + '</div>' +
      '<p class="nota">Pasitos superados en este tema: ' + P().pasitos(t.id).filter(x => x.aprobado).length + ' · Secciones leídas: ' + pt.leidas + '/' + pt.laminas[1] + (pt.repasar ? ' · <a href="#/lectura/' + U.esc(t.id) + '">Por repasar: ' + pt.repasar + '</a>' : '') + '</p></div>' +
      '<div class="tj"><h3>📚 Fuentes consultadas</h3><div data-fuentes-tema></div>' +
      '<p class="nota">' + MIRU.fuentes.avisoPDF + (t.revision ? ' · <strong>Última revisión: ' + U.esc(t.revision) + '</strong>' : '') + '</p></div>';

    const indice = indiceLam || indiceSec;
    return '<div class="temaLayout"><div>' + cuerpo + '</div>' +
      (indice ? '<nav class="indice" aria-label="En este tema"><div class="indice__t">En este tema</div>' + indiceLam + indiceSec +
        (nPas ? '<button class="btn btn--pri btn--sm indice__pas" data-ir="#/pasito/' + t.id + '" type="button">👣 Pasito</button>' : '') + '</nav>' : '<div></div>') + '</div>';
  };

  /** Enlaces a temas hermanos (RCP de Generalidades ↔ Anestesiología, Anatomía ↔ su clase…). */
  function relacionados(t) {
    const l = (t.relacionados || []).map(id => MIRU.temaPorId(id)).filter(Boolean);
    return l.length ? '<p class="relac">Se complementa con: ' + l.map(r => '<a href="' + MIRU.rutaTema(r.tema.id) + '">' + U.esc(U.sinNombres(r.tema.nombre)) + '</a> <span class="nota">(' + U.esc(r.modulo.nombre) + ')</span>').join(' · ') + '</p>' : '';
  }

  /* -- secciones de la lección del módulo -- */
  function seccion(s, i, t) {
    const anc = 'sec-' + t.id + '-' + i;
    const cab = s.titulo ? '<h3 class="sec-t" id="' + anc + '">' + U.esc(s.titulo) + '</h3>' : '';
    switch (s.tipo) {
      case 'texto': return cab + capaWrap(s) + marcar(t.id, anc);
      case 'pregunta': {
        const p = MIRU.pregunta(s.pregunta.id) || MIRU.formato.desdeModulo(s.pregunta, { temaId: t.id });
        return MIRU.preguntas.render(p, { incrustada: true });
      }
      case 'esquema': return cab + MIRU.esquemas.render(s.esquema) + marcar(t.id, anc);
      case 'tabla': return cab + (s.intro ? U.parrafos(s.intro) : '') + tabla(s.tabla) + (s.nota ? '<p class="nota">' + U.md(s.nota) + '</p>' : '') + marcar(t.id, anc);
      case 'dual': return cab + bloqueDual(s) + marcar(t.id, anc);
      case 'lista': return cab + (s.intro ? U.parrafos(s.intro) : '') + '<ul>' + s.items.map(x => '<li>' + (typeof x === 'string' ? U.md(x)
        : '<strong>' + U.md(x.t) + '</strong>' + (x.d ? ' — ' + U.md(x.d) : '')) + '</li>').join('') + '</ul>' + marcar(t.id, anc);
      case 'acordeon': return cab + s.items.map(x => acordeon(x.titulo, U.parrafos(x.texto), x.abierto)).join('') + marcar(t.id, anc);
      case 'caso': return cab + MIRU.casos.render(s.caso);
      case 'figura': return cab + (s.intro ? U.parrafos(s.intro) : '') + MIRU.laminas.figura(s.figura) + marcar(t.id, anc);
      default: return cab + capaWrap(s);
    }
  }
  const marcar = (temaId, anc) => '<span data-visto="' + U.esc(temaId) + '|' + U.esc(anc) + '"></span>';

  const CAPAS = {
    curso: ['curso', '📘 Material del curso'], complementaria: ['evid', '🔎 Investigación complementaria'],
    evidencia: ['evid', '🔬 Evidencia científica actual'], didactica: ['did', '🧠 Explicación didáctica'], aviso: ['aviso', '⚠️ Atención'],
    docente: ['docente', '👩‍⚕️ El docente lo remarca · tómalo en cuenta'], curioso: ['curioso', '✨ Dato curioso'],
    error: ['aviso', '⚠️ Lo que se suele hacer mal'], porque: ['did', '🧠 El porqué']
  };
  function capaWrap(s) {
    const cuerpo = U.parrafos(s.texto || '');
    if (!s.capa) return cuerpo;
    const c = CAPAS[s.capa] || CAPAS.curso;
    return '<div class="capa capa--' + c[0] + '"><div class="capa__t">' + c[1] + (s.origen ? ' · <span class="capa__x">' + U.esc(s.origen) + '</span>' : '') + '</div>' + cuerpo + '</div>';
  }

  /** Docente y evidencia: dos capas que conviven, nunca una confrontación. */
  function bloqueDual(s) {
    return '<div class="dual"><div class="dual__cab">⚖️ ' + U.esc(s.titulo2 || 'Enfoque del curso y evidencia actual') + '</div>' +
      '<div class="dual__p dual__p--curso"><span class="dual__et">' + U.esc(s.etCurso || '📘 Enfoque enseñado en el curso') + (s.origen ? ' · ' + U.esc(s.origen) : '') + '</span>' + U.parrafos(s.curso) + '</div>' +
      '<div class="dual__p dual__p--evid"><span class="dual__et">' + U.esc(s.etOtra || '🔬 Evidencia actual') + '</span>' + U.parrafos(s.evidencia || s.actual) + '</div>' +
      (s.porQue ? '<div class="dual__p"><span class="dual__et">💡 ¿Por qué existe esta diferencia?</span>' + U.parrafos(s.porQue) + '</div>' : '') +
      (s.responder ? '<div class="dual__p dual__p--resp"><span class="dual__et">🎓 ¿Qué respondo?</span>' + U.parrafos(s.responder) + '</div>' : '') +
      '</div>';
  }
  V.bloqueDual = bloqueDual;

  function tabla(t) {
    return '<div class="tablaWrap"><table class="t">' +
      (t.cabecera ? '<thead><tr>' + t.cabecera.map(h => '<th>' + U.md(h) + '</th>').join('') + '</tr></thead>' : '') +
      '<tbody>' + t.filas.map(f => '<tr>' + f.map(cd => '<td>' + U.md(cd) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }
  V.tabla = tabla;

  function acordeon(titulo, html, abierto) {
    return '<details class="acor"' + (abierto ? ' open' : '') + '><summary class="acor__b">' + U.md(titulo) + '</summary><div class="acor__c">' + html + '</div></details>';
  }
  V.acordeon = acordeon;

  function bloqueResumen(r, titulo) {
    const caja = (t, arr) => !arr || !arr.length ? '' : '<div class="resbox"><h4 class="resbox__t">' + t + '</h4><ul>' + arr.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul></div>';
    return '<h2 class="cinta">' + U.esc(titulo) + '</h2><div class="res">' +
      caja('🧠 Imprescindible', r.imprescindible) + caja('⚠️ Errores frecuentes', r.errores) + caja('🔗 Relaciones clave', r.relaciones) +
      caja('🩺 Importancia quirúrgica', r.quirurgica) +
      (r.cinco && r.cinco.length ? '<div class="resbox resbox--cinco"><h4 class="resbox__t">🎯 Si solo recuerdas 5 cosas…</h4><ol class="cinco">' + r.cinco.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ol></div>' : '') +
      '</div>';
  }

  /* ============================================================== EVALUAR */
  V.simulacros = function () {
    const E = MIRU.evaluacion;
    const esp = MIRU.modulosDe('especialidades'), gen = MIRU.modulosDe('generalidades');
    const ses = P().sesion();
    const ultima = clave => { const h = P().simulacros(clave); return h.length ? U.num(h[h.length - 1].nota) + ' / 20' : ''; };
    if (!MIRU.enCirugia()) return simulacrosCiclo(ses ? '<div class="nota-cinta">Tienes un simulacro en curso: <strong>' + U.esc(E.tituloClave(ses.clave)) + '</strong>. <a href="#/simulacro-en-curso">Continuar</a></div>' : '');
    const todasEcoe = MIRU.estacionesEcoe ? MIRU.estacionesEcoe() : [];
    const nEsp = todasEcoe.filter(e => e.bloque === 'esp').length, nGen = todasEcoe.length - nEsp;
    const sim = (clave, href, color, t, s) => E.disponible(clave) ? [fila({ href, ico: icoFijo('reloj', color), t, s, v: ultima(clave) })] : [];
    const casos = MIRU.clinicos ? MIRU.clinicos.total() : { n: 0 };
    const oral = MIRU.datos.modulos.filter(m => m.oral);
    // Un módulo por fila, con sus botones al lado: no se repite la lista para cada tipo
    const doble = (m, k) => {
      const bts = [];
      if (!m.transversal && E.disponible('semanal:' + m.id) && m.bloque === 'generalidades') bts.push('<a class="btn btn--sm btn--pri" data-semanal href="#/simulacro/semanal/' + m.id + '" aria-label="Examen semanal · ' + U.esc(m.nombre) + '">Examen</a>');
      if (E.disponible('rotacion:' + m.id)) bts.push('<a class="btn btn--sm" href="#/simulacro/rotacion/' + m.id + '" aria-label="Repaso de ' + U.esc(m.nombre) + '">Repaso</a>');
      const n1 = ultima('semanal:' + m.id), n2 = ultima('rotacion:' + m.id);
      return bts.length ? '<li class="fila fila--bts">' + icoModulo(m, k) + '<span class="fila__tx"><span class="fila__t">' + U.esc(m.nombre) + '</span>' +
        (n1 || n2 ? '<span class="fila__s">' + [n1 ? 'Examen ' + n1 : '', n2 ? 'Repaso ' + n2 : ''].filter(Boolean).join(' · ') + '</span>' : '') + '</span><span class="fila__bts">' + bts.join('') + '</span></li>' : '';
    };
    return tituloRaiz('Evaluar', 'Ponte a prueba como en el examen') +
      (ses ? '<div class="nota-cinta">Tienes un simulacro en curso: <strong>' + U.esc(E.tituloClave(ses.clave)) + '</strong>. <a href="#/simulacro-en-curso">Continuar</a></div>' : '') +
      grupo('Simulacros', sim('generalidades', '#/simulacro/generalidades', 'lila', 'Simulacro de Generalidades', E.TIPOS.generalidades.total + ' preguntas · ' + E.TIPOS.generalidades.minutos + ' min · de todas las semanas')
        .concat(sim('especialidades', '#/simulacro/especialidades', '', 'Simulacro de Especialidades', '40 preguntas · ' + E.TIPOS.especialidades.minutos + ' min · 10 por especialidad'))) +
      grupo('Con pacientes', [].concat(
        casos.n ? [fila({ href: '#/casos', ico: icoFijo('portapapeles', 'verde'), t: 'Casos clínicos', s: casos.n + ' pacientes de Generalidades, paso a paso', v: casos.hechos ? casos.hechos + ' hechos' : '' })] : [],
        nGen ? [fila({ href: '#/ecoe', ico: icoFijo('estetoscopio', 'azul'), t: 'ECOE Generalidades', s: nGen + ' estaciones con reloj y nota' })] : [],
        nEsp ? [fila({ href: '#/ecoe/especialidades', ico: icoFijo('cruz', 'rosa'), t: 'ECOE Especialidades', s: nEsp + ' estaciones con reloj y nota' })] : [],
        oral.map(m => fila({ href: '#/oral/' + m.id, ico: icoFijo('microfono', 'durazno'), t: 'Simulacro oral', s: U.esc(m.nombre) + ' · un tema al azar, en voz alta, 3 minutos' })))) +
      '<section class="grupo" aria-label="Por semana"><div class="grupo__cab"><h2 class="grupo__t">Por semana de Generalidades</h2></div><ul class="lista">' + gen.map(doble).join('') + '</ul>' +
      '<p class="grupo__pie"><b>Examen:</b> 50 preguntas en 25 minutos, como el test del viernes. <b>Repaso:</b> 10 preguntas en 10 minutos.</p></section>' +
      '<section class="grupo" aria-label="Por especialidad"><div class="grupo__cab"><h2 class="grupo__t">Por especialidad</h2></div><ul class="lista">' + esp.map(doble).join('') + '</ul></section>' +
      '<details class="acor"><summary class="acor__b">¿Cuál me conviene?</summary><div class="acor__c"><ul>' +
      '<li><b>Pasito:</b> 5 preguntas de un solo tema, con la respuesta al momento. Para cuando acabas de leer.</li>' +
      '<li><b>Repaso:</b> 10 preguntas de una semana o especialidad, con nota al final.</li>' +
      '<li><b>Examen de la semana:</b> 50 preguntas de las clases de esa semana. Para el viernes.</li>' +
      '<li><b>Simulacro:</b> 40 preguntas de todo el bloque. Para el examen final.</li></ul></div></details>';
  };

  /* ================================================================ REPASO */
  V.repaso = function (moduloId) {
    const fall = P().falladas(moduloId);
    const m = moduloId ? MIRU.modulo(moduloId) : null;
    const pend = MIRU.flashcards.pendientes(moduloId);
    const mazo = MIRU.flashcards.mazoErrores(moduloId).length;
    const guard = moduloId ? 0 : MIRU.flashcards.mazoGuardados().length;
    const cab = '<header class="titulo-grande"><h1>Para repasar</h1><p>' + (m ? U.esc(m.nombre) + ' · <a href="#/repaso">ver todo</a>' : 'Lo que fallaste o te costó. Sale de aquí cuando lo aciertas.') + '</p></header>';
    const guardados = guard ? grupo('Guardados', [fila({ href: '#/flashcards/guardados/todas', ico: icoFijo('play', 'lila'), t: 'Cortos que guardaste', v: guard })]) : '';
    if (!pend.total) return cab + MIRU.ui.vacio('check', 'Nada pendiente', 'Cuando falles una pregunta o marques una flashcard como difícil, aparecerá aquí.') + guardados;
    const botones = '<div class="rep-bts">' +
      (fall.length ? '<a class="btn btn--pri" href="#/reintentar' + (moduloId ? '/' + moduloId : '') + '">Responder de nuevo<small>' + (fall.length > 20 ? '20 de ' + fall.length : fall.length) + ' pregunta' + (fall.length === 1 ? '' : 's') + '</small></a>' : '') +
      (mazo ? '<a class="btn' + (fall.length ? '' : ' btn--pri') + '" href="#/flashcards/dificiles/' + (moduloId || 'todas') + '">Ver en tarjetas<small>' + mazo + ' tarjeta' + (mazo === 1 ? '' : 's') + '</small></a>' : '') + '</div>';
    const arriba = cab + '<p>Tienes <strong>' + pend.texto + '</strong>.</p>' + botones + guardados;
    if (!fall.length) return arriba;
    return arriba + '<h2 class="cinta">Preguntas que fallaste</h2>' +
      fall.slice(0, 60).map(f => {
        const p = MIRU.pregunta(f.id);
        const r = MIRU.temaPorId(p.temaId);
        const det = p.tipo === 'opcion' ? MIRU.preguntas.explicacion(p, f.ultimaRespuesta) : U.parrafos(p.explicacion, p.marcado);
        return '<details class="fallo"><summary><span class="eti eti--bad">' + f.fallos + ' fallo' + (f.fallos === 1 ? '' : 's') + '</span> ' +
          U.esc(U.recorta(p.enunciado.replace(/\*+/g, ''), 130)) + '</summary><div class="fallo__c">' +
          '<p class="nota">' + (r ? U.esc(r.modulo.nombre + ' · ' + r.tema.nombre) : '') + ' · último intento: ' + U.fecha(f.ultima) + '</p>' +
          U.parrafos(p.enunciado, p.marcado) + det + '</div></details>';
      }).join('') + (fall.length > 60 ? '<p class="nota">Se muestran las 60 que más fallaste.</p>' : '');
  };

  /* ================================================================ PERFIL */
  const MIRU_CFG = () => global.MIRU_CONFIG || {};
  const planTexto = acc => (acc ? '<p class="nota">Plan <strong>' + U.esc(MIRU.planes.nombre(acc.plan)) + '</strong> · acceso a Cirugía I hasta el ' + U.fecha(acc.hasta + 'T12:00:00') +
          (acc.dias >= 0 ? ' (' + (acc.dias === 0 ? 'vence hoy' : acc.dias === 1 ? 'queda 1 día' : 'quedan ' + acc.dias + ' días') + ')' : '') + '.' +
          (acc.dias >= 0 && acc.dias <= 3 ? ' <span class="eti eti--bad">Renueva pronto</span>' : '') + ' Al vencer, el contenido se cierra solo hasta que renueves.</p>' : '');
  V.perfil = function () {
    const act = P().perfilActivo(), admin = MIRU.admin && MIRU.admin.activo();
    const cuenta = MIRU.almacen.modo === 'supabase' ? MIRU.almacen.cuenta() : null;
    const nuevas = (MIRU.sugerencias && MIRU.sugerencias.nuevas) || 0;
    return tituloRaiz('Mi perfil', U.esc(act ? act.nombre : '') + (cuenta ? ' · ' + U.esc(cuenta.codigo) : '')) +
      grupo('', [
        fila({ href: '#/notas', ico: icoFijo('diana', 'verde'), t: 'Mis notas', s: 'Cuánto te falta para aprobar el curso' }),
        fila({ href: '#/metas', ico: icoFijo('bandera', 'amarillo'), t: 'Metas', s: 'Tu meta diaria, tu racha y el recordatorio' })
      ]) + MIRU.conocimiento.tarjeta() +
      grupo('', [
        fila({ href: '#/ajustes', ico: icoFijo('herramienta', 'pizarra'), t: 'Ajustes', s: 'Cuenta, tema claro u oscuro, perfiles y respaldos' }),
        fila({ href: '#/sugerir', ico: icoFijo('burbuja', 'verde'), t: 'Sugerir una mejora', s: 'Cuéntale a la administradora qué mejorarías' })
      ].concat(admin ? [fila({ href: '#/admin', ico: icoFijo('llave', 'durazno'), t: 'Administración', v: insignia(nuevas) })] : []), { pie: textoGuardado() }) + planTexto(cuenta ? MIRU.almacen.acceso() : null);
  };

  V.ajustes = function () {
    const lista = P().perfiles();
    const act = P().perfilActivo();
    const pref = P().perfil('tema') || 'auto';
    const admin = MIRU.admin && MIRU.admin.activo();
    const AL = MIRU.almacen;
    const sb = AL.modo === 'supabase';
    const cuenta = sb ? AL.cuenta() : null;
    const ligado = cuenta ? lista.find(x => x.id === cuenta.perfilId) : null;
    const est = AL.etiqueta();
    const acc = cuenta ? AL.acceso() : null;
    return '<header class="titulo-grande"><h1>Ajustes</h1><p>Tu cuenta, la apariencia y tus datos</p></header>' +
      (cuenta ? '<div class="tj"><h3>Tu cuenta miru</h3>' +
        '<p><strong>' + U.esc(cuenta.codigo) + '</strong> · ' + U.esc(cuenta.nombre) + '</p>' +
        '<p class="nota" data-sinc>' + est.i + ' ' + U.esc(est.t) + '</p>' +
        planTexto(acc) +
        '<p class="nota">' +
        'Este dispositivo (' + U.esc(AL.etiquetaDispositivo()) + ') es el único activo en tu cuenta: si activas miru en otro, este se cierra y tu progreso sincronizado te sigue.</p>' +
        '<div class="tira"><button class="btn btn--sm" data-acc="sincronizar" type="button">↻ Sincronizar ahora</button>' +
        '<button class="btn btn--sm btn--peligro" data-acc="cerrar-sesion" type="button">Cerrar sesión en este dispositivo</button></div></div>' : '') +
      '<div class="tj"><h3>Perfiles en este dispositivo</h3>' +
      '<p class="nota">Cada perfil guarda su propio avance. Si dos personas usan el mismo equipo, cada una elige su perfil y no se mezclan.' +
      (ligado ? ' Solo el perfil «' + U.esc(ligado.nombre) + '» se sincroniza con tu cuenta.' : '') + '</p>' +
      '<ul class="perfiles">' + lista.map(x => '<li' + (act && x.id === act.id ? ' class="activo"' : '') + '>' +
        '<span class="perfiles__n">' + U.esc(x.nombre) + (act && x.id === act.id ? ' <span class="eti eti--ok">en uso</span>' : '') + '</span>' +
        '<span class="tira">' + (act && x.id === act.id ? '' : '<button class="btn btn--sm" data-acc="usar-perfil" data-id="' + x.id + '" type="button">Usar</button>') +
        '<button class="btn btn--sm" data-acc="renombrar-perfil" data-id="' + x.id + '" type="button">Renombrar</button>' +
        (lista.length > 1 ? '<button class="btn btn--sm btn--peligro" data-acc="borrar-perfil" data-id="' + x.id + '" type="button">Eliminar</button>' : '') +
        '</span></li>').join('') + '</ul>' +
      '<button class="btn" data-acc="nuevo-perfil" type="button">＋ Nuevo perfil</button></div>' +

      '<div class="tj"><h3>Apariencia y semestre</h3>' +
      '<div class="campo"><span class="campo__l">Tema</span><div class="segmentado" role="radiogroup" aria-label="Tema">' +
      [['claro', MIRU.icono('sol') + ' Claro'], ['oscuro', MIRU.icono('luna') + ' Oscuro'], ['auto', MIRU.icono('monitor') + ' Automático']].map(([v, t]) =>
        '<button type="button" role="radio" aria-checked="' + (pref === v) + '" data-acc="tema-pref" data-v="' + v + '">' + t + '</button>').join('') + '</div></div>' +
      '<label class="campo"><span class="campo__l">Inicio de Generalidades</span><input type="date" data-campo="inicioGeneralidades" value="' + U.esc(P().perfil('inicioGeneralidades') || '') + '">' +
      '<span class="nota">Con esta fecha, «Mi semestre» marca la semana en la que vas.</span></label></div>' +

      '<div class="tj"><h3>Tus datos</h3>' +
      '<p class="nota">El progreso se guarda en este navegador' + (cuenta ? ' y, el del perfil ligado, también en tu cuenta miru' : '') + '. Antes de cada actualización de contenido y una vez al día se guarda un respaldo automático. ' +
      (P().disponible() ? '' : '<strong>Atención: el almacenamiento no está disponible (¿ventana privada?). El progreso no se conservará.</strong>') + '</p>' +
      '<div class="tira"><button class="btn" data-acc="exportar" type="button">⬇ Exportar mi progreso</button>' +
      '<button class="btn" data-acc="importar" type="button">⬆ Importar progreso</button>' +
      '<button class="btn" data-acc="respaldar" type="button">💾 Respaldar ahora</button></div>' +
      '<input type="file" accept="application/json,.json" data-file hidden>' +
      '<h4>Respaldos automáticos</h4><div data-respaldos><p class="nota">Cargando…</p></div>' +
      '<details class="acor"><summary class="acor__b">Zona delicada</summary><div class="acor__c"><p class="nota">Borrar el progreso de este perfil. Antes se guarda un respaldo.</p>' +
      '<button class="btn btn--peligro" data-acc="borrar-progreso" type="button">Borrar mi progreso</button></div></details></div>' +

      '<div class="tj"><h3>Sobre miru</h3><p class="nota">' + U.esc(MIRU.contenido.etiqueta()) + ' · progreso esquema ' + MIRU.progreso.ESQUEMA + '</p>' +
      '<p class="nota">Contenido de estudio. No sustituye las clases, los libros ni las guías clínicas vigentes. Para el examen, vale lo que enseña tu docente.</p>' +
      (sb ? '<details class="acor"><summary class="acor__b">Términos de uso</summary><div class="acor__c">' + AL.terminosHtml() + '</div></details>' : '') +
      '<div class="tira"><button class="btn btn--sm" data-acc="admin" type="button">' + (sb ? (admin ? '🛠 Cerrar sesión de administradora' : '🛠 Entrar como administradora') : (admin ? '🛠 Salir del modo administrador' : '🛠 Modo administrador')) + '</button>' +
      (admin ? '<button class="btn btn--sm" data-ir="#/admin" type="button">Abrir panel</button>' : '') + '</div></div>';
  };

  V.pintarRespaldos = async function (raiz) {
    const el = raiz.querySelector('[data-respaldos]'); if (!el) return;
    const l = await P().listarRespaldos();
    el.innerHTML = l.length ? '<ul class="respaldos">' + l.map(r => '<li><span>' + U.fechaCorta(r.ts) + ' · ' + U.esc(r.motivo) + '</span>' +
      '<button class="btn btn--sm" data-acc="restaurar" data-id="' + U.esc(r.id) + '" type="button">Restaurar</button></li>').join('') + '</ul>'
      : '<p class="nota">Todavía no hay respaldos (o este navegador no permite guardarlos).</p>';
  };

  /* ================================================================ OTRAS */
  V.bienvenida = function () {
    return '<div class="bienvenida"><div class="bienvenida__nota"><span class="bienvenida__icono acceso__logo" aria-hidden="true"></span>' +
      '<h1>miru · Cirugía I</h1><p>Lecciones, preguntas, flashcards y simulacros del curso, ordenados por semana.</p>' +
      '<form data-form="perfil"><label class="campo"><span class="campo__l">Tu nombre</span>' +
      '<input name="nombre" autocomplete="given-name" maxlength="40" required placeholder="Como quieres que aparezca"></label>' +
      '<label class="campo"><span class="campo__l">¿Qué día empezaste Generalidades? (opcional)</span><input type="date" name="inicio"></label>' +
      '<button class="boton" type="submit">Empezar</button></form>' +
      '<p class="nota">' + ((window.MIRU_CONFIG || {}).modo === 'supabase' ? 'Tu avance se guarda en tu cuenta y se sincroniza.' : 'Tu avance se guarda en este dispositivo, en tu perfil. Si alguien más usa este equipo, puede crear el suyo.') + '</p></div></div>';
  };

  V.noEncontrado = function () {
    return MIRU.ui.vacio('brujula', 'Página no encontrada', '<a href="#/">Volver a Mi semestre</a>');
  };

})(window);
