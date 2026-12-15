/* =========================================================================
   miru · METAS DIARIAS Y RECORDATORIO (estilo Fitia)
   · Cuenta, por día local, las preguntas respondidas (en cualquier modo) y
     las flashcards repasadas: MIRU.progreso.diario().
   · Meta del día configurable; anillos de progreso, racha de días seguidos
     cumplidos y la semana en barras.
   · Recordatorio: una página web no puede avisar con la app cerrada, así que
     se ofrece un evento diario para el calendario del celular (.ics) con
     alarma a la hora elegida.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const P = () => MIRU.progreso;

  const DEF = { preguntas: 30, flashcards: 15, hora: '20:00' };
  const OPC = { preguntas: [10, 20, 30, 50, 80, 100], flashcards: [0, 10, 15, 25, 40, 60] };

  const meta = () => Object.assign({}, DEF, P().perfil('meta') || {});
  const dia = k => P().diario()[k] || { p: 0, a: 0, f: 0 };
  const clave = (offset, base) => { const d = base ? new Date(base) : new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (offset || 0)); return P().diaDe(d.getTime()); };

  /** Meta con la que se juzga un día: hoy, la actual; antes, la que tenías ese día. */
  const metaDe = k => { const d = dia(k); return k === clave(0) || d.mp == null ? meta() : { preguntas: d.mp, flashcards: d.mf }; };
  const cumplidoDia = k => cumplido(dia(k), metaDe(k));

  /** ¿Se cumplió la meta ese día? Una meta en 0 no cuenta. */
  function cumplido(d, m) {
    m = m || meta();
    const metas = [[d.p || 0, m.preguntas], [d.f || 0, m.flashcards]].filter(x => x[1] > 0);
    return metas.length > 0 && metas.every(x => x[0] >= x[1]);
  }

  /** Racha: días seguidos cumplidos hasta hoy (si hoy aún no, cuenta desde ayer). */
  function racha(base) {
    let i = cumplidoDia(clave(0, base)) ? 0 : 1, n = 0;
    while (n < 1000 && cumplidoDia(clave(i, base))) { n++; i++; }
    return n;
  }
  function mejorRacha() {
    const dias = Object.keys(P().diario()).filter(cumplidoDia).sort();
    let mejor = 0, act = 0, prev = null;
    dias.forEach(k => {
      const t = new Date(k + 'T12:00:00').getTime();
      act = prev != null && Math.round((t - prev) / 864e5) === 1 ? act + 1 : 1;
      mejor = Math.max(mejor, act); prev = t;
    });
    return mejor;
  }

  function hoy() {
    const m = meta(), d = dia(clave(0));
    return { m, d, cumplido: cumplido(d, m),
      pctP: m.preguntas ? Math.min(100, 100 * (d.p || 0) / m.preguntas) : null,
      pctF: m.flashcards ? Math.min(100, 100 * (d.f || 0) / m.flashcards) : null };
  }

  /* --------------------------------------------------------------- piezas */
  const anillo = (pct, color, tam) => '<span class="metas__anillo" data-color="' + color + '">' + U.anillo(pct, tam || 64) + '</span>';
  const llama = n => '<span class="metas__racha" title="Días seguidos cumpliendo tu meta">' + MIRU.icono('chispa') + '<b>' + n + '</b> día' + (n === 1 ? '' : 's') + ' seguido' + (n === 1 ? '' : 's') + '</span>';

  function falta(h) {
    const f = [];
    if (h.m.preguntas && (h.d.p || 0) < h.m.preguntas) f.push((h.m.preguntas - (h.d.p || 0)) + ' pregunta' + (h.m.preguntas - (h.d.p || 0) === 1 ? '' : 's'));
    if (h.m.flashcards && (h.d.f || 0) < h.m.flashcards) f.push((h.m.flashcards - (h.d.f || 0)) + ' flashcard' + (h.m.flashcards - (h.d.f || 0) === 1 ? '' : 's'));
    return f;
  }

  /** Tarjeta para «Mi semestre». */
  function tarjeta() {
    const h = hoy(), r = racha(), f = falta(h);
    const txt = h.cumplido ? '¡Meta de hoy cumplida!' : 'Te falta' + (f.length > 1 || /s$/.test(f[0] || '') ? 'n ' : ' ') + f.join(' y ');
    return '<a class="tarjeta metas__tarjeta" href="#/metas" aria-label="Meta de hoy: ' + U.esc(txt) + '. Racha de ' + r + ' días">' +
      '<span class="metas__anillos">' +
      (h.pctP != null ? '<span class="metas__a">' + anillo(h.pctP, 'azul', 56) + '<small>' + (h.d.p || 0) + '/' + h.m.preguntas + '<br>preguntas</small></span>' : '') +
      (h.pctF != null ? '<span class="metas__a">' + anillo(h.pctF, 'amarillo', 56) + '<small>' + (h.d.f || 0) + '/' + h.m.flashcards + '<br>flashcards</small></span>' : '') +
      '</span><span class="metas__txt"><b>Meta de hoy</b><span>' + U.esc(txt) + '</span>' + llama(r) + '</span></a>';
  }

  function semana() {
    const m = meta(), dias = [];
    for (let i = 6; i >= 0; i--) { const k = clave(i); dias.push({ k, d: dia(k), ok: cumplidoDia(k) }); }
    const max = Math.max(m.preguntas || 1, ...dias.map(x => x.d.p || 0));
    const nom = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    return '<div class="metas__semana" role="list" aria-label="Preguntas por día, últimos 7 días">' + dias.map((x, i) => {
      const h = Math.round(100 * (x.d.p || 0) / max);
      return '<div class="metas__dia' + (x.ok ? ' on' : '') + (i === 6 ? ' hoy' : '') + '" role="listitem" aria-label="' + nom[new Date(x.k + 'T12:00:00').getDay()] + ': ' + (x.d.p || 0) + ' preguntas, ' + (x.d.f || 0) + ' flashcards' + (x.ok ? ', meta cumplida' : '') + '">' +
        '<span class="metas__n">' + (x.d.p || 0) + '</span><span class="metas__col"><span style="height:' + h + '%"></span></span>' +
        '<span class="metas__d">' + (i === 6 ? 'hoy' : nom[new Date(x.k + 'T12:00:00').getDay()]) + '</span><span class="metas__ok" aria-hidden="true">' + (x.ok ? MIRU.icono('check') : '') + '</span></div>';
    }).join('') + '</div>' +
      '<p class="nota">Preguntas respondidas cada día; en verde y con ✓, los días en que cumpliste tu meta. Cada día se mide con la meta que tenías ese día.</p>';
  }

  /* --------------------------------------------------------------- vista */
  function vista() {
    const h = hoy(), r = racha(), mr = Math.max(mejorRacha(), r), m = h.m, f = falta(h);
    const sel = (campo, ops, suf) => '<select data-meta="' + campo + '">' + ops.map(o => '<option value="' + o + '"' + (+m[campo] === o ? ' selected' : '') + '>' + (o === 0 ? 'Sin meta' : o + ' ' + suf) + '</option>').join('') + '</select>';
    const ac = h.d.p ? Math.round(100 * (h.d.a || 0) / h.d.p) : null;
    return '<header class="titulo-grande"><h1>Metas</h1><p>Tu constancia diaria en miru</p></header>' +
      '<section class="tarjeta metas__hoy"><div class="metas__anillos metas__anillos--g">' +
      (h.pctP != null ? '<span class="metas__a">' + anillo(h.pctP, 'azul', 92) + '<small><b>' + (h.d.p || 0) + '</b> de ' + m.preguntas + ' preguntas' + (ac != null ? '<br>' + ac + ' % bien' : '') + '</small></span>' : '') +
      (h.pctF != null ? '<span class="metas__a">' + anillo(h.pctF, 'amarillo', 92) + '<small><b>' + (h.d.f || 0) + '</b> de ' + m.flashcards + ' flashcards</small></span>' : '') +
      '</div><p class="metas__estado">' + (h.cumplido ? '¡Meta de hoy cumplida!' : f.length ? 'Te falta' + (f.length > 1 || /s$/.test(f[0]) ? 'n ' : ' ') + U.esc(f.join(' y ')) + ' para cumplir hoy.' : 'Elige al menos una meta abajo.') + '</p>' +
      '<div class="cifras cifras--2" role="list"><div role="listitem"><b>' + r + '</b><span>día' + (r === 1 ? '' : 's') + ' de racha</span></div>' +
      '<div role="listitem"><b>' + mr + '</b><span>mejor racha</span></div></div></section>' +
      '<section class="tarjeta"><h2>Esta semana</h2>' + semana() + '</section>' +
      '<section class="tarjeta"><h2>Tu meta diaria</h2>' +
      '<p class="nota">Cuentan las preguntas que respondes en cualquier parte de miru (temas, repasos, simulacros, búsqueda) y las flashcards que marcas.</p>' +
      '<label class="campo"><span class="campo__l">Preguntas al día</span>' + sel('preguntas', OPC.preguntas, 'preguntas') + '</label>' +
      '<label class="campo"><span class="campo__l">Flashcards al día</span>' + sel('flashcards', OPC.flashcards, 'flashcards') + '</label></section>' +
      '<section class="tarjeta"><h2>Recordatorio diario</h2>' +
      '<p class="nota">miru es una página web y no puede avisarte con la app cerrada. Por eso el recordatorio se guarda en el calendario de tu celular, que sí te avisa todos los días a la hora que elijas.</p>' +
      '<label class="campo"><span class="campo__l">Hora del aviso</span><input type="time" data-meta="hora" value="' + U.esc(m.hora) + '"></label>' +
      '<p><button class="btn" type="button" data-acc="meta-calendario">' + MIRU.icono('calendario') + ' Agregar a mi calendario</button></p>' +
      '<p class="nota">Se descarga un archivo «miru-recordatorio.ics». Ábrelo y elige «Agregar» en tu calendario. Para cambiar la hora después, borra el evento anterior en el calendario y vuelve a agregarlo.</p></section>';
  }

  function ics(m) {
    const [hh, mm] = String(m.hora || DEF.hora).split(':');
    const d = new Date(); d.setDate(d.getDate() + 1);
    const ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const sello = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const url = location.origin + location.pathname;
    const que = [m.preguntas ? m.preguntas + ' preguntas' : '', m.flashcards ? m.flashcards + ' flashcards' : ''].filter(Boolean).join(' y ');
    const esc = t => t.replace(/[\\;,]/g, x => '\\' + x);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//miru//metas//ES', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:miru-meta-' + Date.now().toString(36) + '@miru', 'DTSTAMP:' + sello,
      'DTSTART:' + ymd + 'T' + hh.padStart(2, '0') + mm.padStart(2, '0') + '00', 'DURATION:PT15M', 'RRULE:FREQ=DAILY',
      'SUMMARY:' + esc('miru · tu meta de hoy'),
      'DESCRIPTION:' + esc('Hoy: ' + (que || 'un rato de estudio') + '. Abre miru: ' + url), 'URL:' + url,
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('miru · tu meta de hoy'), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }

  function activar(raiz) {
    raiz.querySelectorAll('[data-meta]').forEach(el => el.addEventListener('change', () => {
      const m = meta();
      m[el.dataset.meta] = el.dataset.meta === 'hora' ? (el.value || DEF.hora) : +el.value;
      P().ponerPerfil('meta', m);
      if (el.dataset.meta !== 'hora') { const y = global.scrollY; MIRU.app.enrutar(); global.scrollTo(0, y); }
    }));
    const b = raiz.querySelector('[data-acc="meta-calendario"]');
    if (b) b.addEventListener('click', () => U.descargar('miru-recordatorio.ics', ics(meta()), 'text/calendar'));
  }

  MIRU.metas = { tarjeta, vista, activar, hoy, racha, mejorRacha, cumplido, ics, _clave: clave };
})(window);
