/* =========================================================================
   miru · AVANCE DE LECTURA
   · Sube con el subrayado: cuenta hasta la parte donde está el subrayado que
     queda más abajo en el texto.
   · Baja con los pasitos: una parte con preguntas falladas deja de contar
     hasta que se respondan bien. El subrayado nunca se toca.
   Todo se calcula a partir de lo ya guardado (subrayados, pasitos y
   preguntas): no agrega nada al progreso.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const P = () => MIRU.progreso;

  /* ------------------------------------- ¿en qué parte está la pregunta?
     Compara las palabras de la pregunta con las de cada parte del tema; las
     palabras raras pesan más (BM25). Con poco parecido no se asigna. */
  const MINIMO = 0.3;
  const VACIAS = new Set(('para como este esta estos estas entre desde hasta cuando donde sobre segun cual cuales quien porque pero tambien puede pueden ' +
    'debe deben tiene tienen paciente pacientes anos siguiente siguientes menos todo toda todos todas solo cada otra otro hace sido unos unas ellos ella esto eso aqui').split(' '));
  const SIN_TEXTO = ['id', 'svg', 'img', 'src', 'tipo', 'fuentes', 'lam'];
  function palabras(s) {
    const n = String(s || '').replace(/\[\[ref:[^\]]*\]\]/g, '').replace(/<[^>]*>/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return (n.match(/[a-z]{4,}|\d+(?:[.,]\d+)?|[a-z]{2,3}\d*/g) || []).filter(w => !VACIAS.has(w) && (w.length > 3 || /\d/.test(w))).map(w => w.slice(0, 6));
  }
  function textos(o, out) {
    if (typeof o === 'string') out.push(o);
    else if (Array.isArray(o)) o.forEach(x => textos(x, out));
    else if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (SIN_TEXTO.indexOf(k) < 0) textos(o[k], out); });
    return out;
  }

  /** Partes del tema que cuentan como lectura, en orden. */
  function partes(tema) {
    const l = (tema.laminas || []).map(x => ({ id: 'lam-' + x.id, bloque: x.id + ':', titulo: x.titulo || '', datos: x }));
    let titulo = '';
    (tema.secciones || []).forEach((s, i) => {
      if (s.titulo) titulo = s.titulo;
      if (s.tipo === 'pregunta' || s.tipo === 'caso') return;
      l.push({ id: 'sec-' + tema.id + '-' + i, bloque: 's' + i, titulo, datos: s, sinTexto: s.tipo === 'esquema' });
    });
    return l;
  }

  const indices = new WeakMap();
  function indice(tema) {
    if (indices.has(tema)) return indices.get(tema);
    const l = partes(tema).filter(x => !x.sinTexto).map(x => {
      const f = {}, suma = (a, w) => a.forEach(k => { f[k] = (f[k] || 0) + w; });
      suma(palabras(textos(x.datos, []).join(' ')), 1);
      suma(palabras(x.titulo), 2);
      return { id: x.id, f, n: Object.values(f).reduce((a, b) => a + b, 0) };
    });
    const df = {};
    l.forEach(x => Object.keys(x.f).forEach(k => { df[k] = (df[k] || 0) + 1; }));
    const r = { l, df, media: l.reduce((a, x) => a + x.n, 0) / (l.length || 1), hechas: {} };
    indices.set(tema, r);
    return r;
  }

  function ubicar(tema, p) {
    const ix = indice(tema);
    if (p.id in ix.hechas) return ix.hechas[p.id];
    const q = {}, suma = (s, w) => new Set(palabras(s)).forEach(k => { q[k] = (q[k] || 0) + w; });
    const buena = (p.alternativas || []).find(a => a.id === p.correcta);
    suma(p.concepto, 2.5); suma(buena && buena.texto, 2); suma(p.enunciado, 1); suma(p.explicacion, 1); suma(p.datoClave, 1);
    const peso = k => Math.log(1 + (ix.l.length - (ix.df[k] || 0) + 0.5) / ((ix.df[k] || 0) + 0.5));
    const max = Object.keys(q).reduce((a, k) => a + q[k] * peso(k), 0) || 1;
    let mejor = null, top = 0;
    ix.l.forEach(x => {
      let v = 0;
      Object.keys(q).forEach(k => { const f = x.f[k]; if (f) v += q[k] * peso(k) * f * 2.2 / (f + 1.2 * (0.4 + 0.6 * x.n / ix.media)); });
      if (v > top) { top = v; mejor = x.id; }
    });
    return (ix.hechas[p.id] = top / max >= MINIMO ? mejor : null);
  }

  /** Última parte alcanzada por un subrayado (-1 si no hay). */
  function alcance(tema, l) {
    let top = -1;
    P().subrayados(tema.id).forEach(s => {
      if (s.b.indexOf('r:') === 0) { top = l.length - 1; return; }   // resumen: está al final
      const i = l.findIndex(x => x.bloque.slice(-1) === ':' ? s.b.indexOf(x.bloque) === 0 : x.bloque === s.b);
      if (i > top) top = i;
    });
    return top;
  }

  const A = MIRU.avance = {
    /** { total, leidas, cuentan, pct, repasar:[{id, titulo, leida, preguntas}], sueltas:[pregunta], fecha } */
    estado(tema) {
      const l = partes(tema);
      const t = P().todo().temas[tema.id];
      const vistas = new Set((t && t.seccionesVistas) || []);
      const tope = alcance(tema, l);
      const leida = (x, i) => i <= tope || vistas.has(x.id);
      const porParte = {}, sueltas = [], revisadas = new Set();
      let fecha = 0;
      P().pasitos(tema.id).forEach(pa => (pa.items || []).forEach(it => {
        if (!it.ok) fecha = Math.max(fecha, pa.fecha || 0);
        if (revisadas.has(it.id)) return;
        revisadas.add(it.id);
        const p = MIRU.pregunta(it.id), r = P().pregunta(it.id);
        // Manda la última respuesta: acertarla después levanta la parte
        if (!p || !r || r.ultimoAcierto !== false) return;
        const donde = l.length ? ubicar(tema, p) : null;
        if (donde) (porParte[donde] = porParte[donde] || []).push(p); else sueltas.push(p);
      }));
      const leidas = l.filter(leida).length;
      const repasar = l.map((x, i) => porParte[x.id] && { id: x.id, titulo: x.titulo, leida: leida(x, i), preguntas: porParte[x.id] }).filter(Boolean);
      const cuentan = leidas - repasar.filter(x => x.leida).length;
      return { total: l.length, leidas, cuentan, pct: l.length ? Math.round(cuentan / l.length * 100) : 0, repasar, sueltas, fecha };
    },

    /** Preguntas falladas de una parte (o las que no tienen parte exacta: 'otras'). */
    falladas(tema, parteId) {
      const e = A.estado(tema);
      if (parteId === 'otras') return e.sueltas;
      const x = e.repasar.find(y => y.id === parteId);
      return x ? x.preguntas : [];
    },
    bloqueDe(tema, parteId) { const x = partes(tema).find(y => y.id === parteId); return x ? x.bloque.replace(/:$/, ':d') : ''; },
    tituloParte(tema, parteId) { const x = partes(tema).find(y => y.id === parteId); return x ? x.titulo : ''; },

    /** Temas de las preguntas, sin mostrar la respuesta. */
    conceptos(preguntas) { return [...new Set(preguntas.map(p => U.sinNombres ? U.sinNombres(p.concepto || p.subtema || '') : (p.concepto || p.subtema || '')).filter(Boolean))]; },

    /** Comentario que va dentro del texto, al inicio de la parte. */
    comentario(tema, x) {
      const n = x.preguntas.length, c = A.conceptos(x.preguntas);
      return '<aside class="lec__com" data-parte="' + U.esc(x.id) + '" tabindex="-1"><p class="lec__com-t">' + (x.leida ? 'Vuelve a leer esta parte' : 'Lee con calma esta parte') + '</p>' +
        '<p>En tu pasito fallaste ' + (n === 1 ? 'una pregunta' : n + ' preguntas') + ' de aquí' + (c.length ? '. Fíjate en: <strong>' + c.map(U.esc).join('</strong>, <strong>') + '</strong>.' : '.') + '</p>' +
        '<a class="btn btn--sm" href="#/repasar-parte/' + U.esc(tema.id) + '/' + U.esc(x.id) + '">' + (n === 1 ? 'Responderla de nuevo' : 'Responderlas de nuevo') + '</a></aside>';
    },

    /** Barra de avance y lista «Qué repasar», arriba de la lectura. */
    cabecera(tema) {
      const e = A.estado(tema);
      if (!e.total) return '';
      const baja = e.leidas - e.cuentan;
      const w = n => (n / e.total * 100).toFixed(2) + '%';
      const filas = e.repasar.map(x => '<li><button type="button" class="av__ir" data-ir-parte="' + U.esc(x.id) + '"><span>' + U.md(x.titulo || 'Inicio del tema') + '</span><small>' +
        U.esc(A.conceptos(x.preguntas).join(', ')) + '</small></button></li>').join('');
      const otras = e.sueltas.length ? '<li><a class="av__ir" href="#/repasar-parte/' + U.esc(tema.id) + '/otras"><span>' + (e.sueltas.length === 1 ? 'Otra pregunta fallada' : 'Otras ' + e.sueltas.length + ' preguntas falladas') +
        '</span><small>' + U.esc(A.conceptos(e.sueltas).join(', ')) + '. No baja tu avance.</small></a></li>' : '';
      return '<section class="av" aria-label="Tu avance de lectura"><div class="av__f"><span>Tu avance: <strong>' + e.cuentan + ' de ' + e.total + '</strong> partes</span><strong>' + e.pct + ' %</strong></div>' +
        '<div class="av__b" aria-hidden="true"><i class="av__ok" style="width:' + w(e.cuentan) + '"></i><i class="av__rep" style="width:' + w(baja) + '"></i></div>' +
        '<p class="av__n">' + (baja ? 'Leíste ' + e.leidas + ' partes, pero ' + (baja === 1 ? 'una no cuenta' : baja + ' no cuentan') + ' por ahora: fallaste ahí en tu pasito. Tu subrayado sigue igual.'
          : e.leidas ? 'Sube al subrayar más abajo en el texto.' : 'Subraya mientras lees y tu avance irá subiendo.') + '</p>' +
        (filas || otras ? '<details class="av__d" open><summary>Qué repasar (' + (e.repasar.length + (otras ? 1 : 0)) + ')</summary><ul>' + filas + otras + '</ul></details>' : '') + '</section>';
    },

    /** Qué cambió en el avance al terminar un pasito. */
    trasPasito(tema, antes) {
      const e = A.estado(tema);
      if (!e.total) return '';
      const ids = new Set(e.repasar.map(x => x.id)), previos = new Set(antes.repasar.map(x => x.id));
      const nuevas = e.repasar.filter(x => !previos.has(x.id)), libres = antes.repasar.filter(x => !ids.has(x.id));
      if (!nuevas.length && !libres.length) return '';
      const enlaces = a => '<ul>' + a.map(x => '<li><a href="#/lectura/' + U.esc(tema.id) + '/' + U.esc(x.id) + '">' + U.md(x.titulo || 'Inicio del tema') + '</a></li>').join('') + '</ul>';
      const yaLeidas = nuevas.filter(x => x.leida), porLeer = nuevas.filter(x => !x.leida);
      const cambio = e.cuentan !== antes.cuentan;
      return '<section class="av av--fin"><p class="av__f"><span>Tu avance de lectura ' + (!cambio ? 'sigue en' : e.cuentan < antes.cuentan ? 'bajó de ' + antes.cuentan + ' a' : 'subió de ' + antes.cuentan + ' a') +
        ' <strong>' + e.cuentan + ' de ' + e.total + '</strong> partes</span><strong>' + e.pct + ' %</strong></p>' +
        (yaLeidas.length ? '<p>Vuelve a leer:</p>' + enlaces(yaLeidas) : '') +
        (porLeer.length ? '<p>Cuando llegues a estas partes, léelas con calma:</p>' + enlaces(porLeer) : '') +
        (libres.length ? '<p>Ya no tienes fallos pendientes en:</p>' + enlaces(libres) : '') +
        '<p class="av__n">Tu subrayado sigue igual.</p></section>';
    }
  };
})(window);
