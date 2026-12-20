/* =========================================================================
   miru · CASOS CLÍNICOS POR TEMA (pestaña «Casos clínicos»)
   Cada tema puede tener su banco de casos. Se cargan SOLO al abrir la
   pestaña (un archivo por tema), así el paquete inicial no pesa más.
   El alumno razona paso a paso: marca los datos clave y sus diagnósticos
   diferenciales, elige el examen o la conducta y, después de cada paso, ve
   por qué cada opción era o no correcta. Al final: diagnóstico, cómo se
   descarta cada diferencial, manejo, lo que se suele hacer mal y en qué se
   equivocó él.
   Datos: MIRU.casosIndice (índice pequeño, va en el paquete) y
          MIRU.casosLotes[temaId] (se carga bajo demanda).
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const CFG = global.MIRU_CONFIG || {};
  const P = () => MIRU.progreso;

  const NIVEL = { 1: 'Básico', 2: 'Intermedio', 3: 'Avanzado' };
  const TIPO = { clinico: '🩺 Caso clínico', escenario: '🎭 Escenario' };
  const ETQ = {
    clave: 'Datos clave', ddx: 'Diagnóstico diferencial', examen: 'Qué pides',
    decision: 'Decisión', multi: 'Marca todas las que correspondan', interpreta: 'Interpreta'
  };
  const AYUDA = {
    clave: 'Marca todos los datos que orientan el caso. Puede haber más de uno.',
    ddx: 'Marca todos los diagnósticos que debes plantear y descartar. Puede haber más de uno.',
    multi: 'Marca todas las que correspondan.'
  };
  const esMulti = paso => paso.tipo === 'clave' || paso.tipo === 'ddx' || paso.tipo === 'multi';
  const cargando = {};

  const K = MIRU.clinicos = {

    indice: () => MIRU.casosIndice || {},
    hay(temaId) { const i = K.indice()[temaId]; return i && i.n ? i : null; },
    lote: temaId => (MIRU.casosLotes || {})[temaId] || null,

    /** Carga los casos del tema (una vez). Resuelve con el lote. */
    cargar(temaId) {
      if (K.lote(temaId)) return Promise.resolve(K.lote(temaId));
      if (cargando[temaId]) return cargando[temaId];
      const p = (CFG.contenido === 'cifrado' ? cargarCifrado(temaId) : cargarAbierto(temaId))
        .then(() => {
          const l = K.lote(temaId);
          if (!l) throw new Error('No se encontraron los casos de este tema.');
          return l;
        })
        .finally(() => { delete cargando[temaId]; });
      cargando[temaId] = p;
      return p;
    },

    /** Pestañas «Lección | Casos clínicos» para la cabecera del tema. */
    pestanas(temaId, activa) {
      const i = K.hay(temaId);
      const lee = MIRU.lectura && MIRU.lectura.hay(temaId);
      if (!i && !lee) return '';
      const r = MIRU.temaPorId(temaId);
      const hechos = i ? resueltos(temaId) : 0;
      const pes = (id, href, tx) => '<a class="seg__b' + (activa === id ? ' on' : '') + '" href="' + href + '"' + (activa === id ? ' aria-current="page"' : '') + '>' + tx + '</a>';
      return '<nav class="seg" aria-label="Secciones del tema">' +
        (lee ? '<a class="seg__b' + (activa === 'leccion' || activa === 'lectura' ? ' on' : '') + '" href="' + (r ? MIRU.rutaTema(temaId) : '#/') + '"' + (activa === 'leccion' ? ' aria-current="page"' : '') + '>📖 Lección</a>'
          : pes('leccion', r ? MIRU.rutaTema(temaId) : '#/', '📖 Lección')) +
        (i ? pes('casos', '#/casos/' + U.esc(temaId), '🩺 Casos <span class="seg__n">' + (hechos ? hechos + '/' : '') + i.n + '</span>') : '') +
        (MIRU.pasitos.banco(temaId).length ? pes('practicar', '#/pasito/' + U.esc(temaId), '👣 Practicar') : '') +
        '</nav>' +
        // Una sola lección con dos modos: completa, o solo leer y subrayar
        (lee && (activa === 'leccion' || activa === 'lectura') ? '<div class="modo-lec" role="group" aria-label="Cómo quieres ver la lección">' +
          '<a href="' + (r ? MIRU.rutaTema(temaId) : '#/') + '"' + (activa === 'leccion' ? ' aria-current="true"' : '') + '>Con preguntas</a>' +
          '<a href="#/lectura/' + U.esc(temaId) + '"' + (activa === 'lectura' ? ' aria-current="true"' : '') + '>🖍️ Leer y subrayar</a></div>' : '');
    },

    /** Cuántos casos hay en total y cuántos resolvió. */
    total() {
      const ids = Object.keys(K.indice()).filter(t => K.hay(t) && MIRU.temaPorId(t));
      return { temas: ids, n: ids.reduce((s, t) => s + K.hay(t).n, 0), hechos: ids.reduce((s, t) => s + resueltos(t), 0) };
    },

    /** Entrada general (#/casos): todos los casos del curso, por clase. */
    portada() {
      const V = MIRU.vistas, tot = K.total();
      return '<header class="titulo-grande"><h1>Casos clínicos</h1><p>' + tot.n + ' pacientes para razonar paso a paso' + (tot.hechos ? ' · resolviste ' + tot.hechos : '') + '.</p></header>' +
        '<div class="tira"><a class="btn btn--pri" href="#/caso/azar">🎲 Un caso al azar</a></div>' +
        MIRU.datos.bloques.flatMap(b => MIRU.modulosDe(b.id)).map(m => {
          const l = MIRU.temasDe(m.id).filter(x => K.hay(x.tema.id));
          if (!l.length) return '';
          const n = l.reduce((s, x) => s + K.hay(x.tema.id).n, 0);
          return '<details class="acor cc-mod"><summary class="acor__b"><span>' + U.esc(m.nombre) + '</span><span class="cc-mod__n">' + n + ' casos</span></summary><div class="acor__c">' +
            V.grupo('', l.map(x => { const h = resueltos(x.tema.id), k = K.hay(x.tema.id).n;
              return V.fila({ href: '#/casos/' + x.tema.id, t: U.esc(U.sinNombres(x.tema.nombre)), v: h ? h + '/' + k : k }); }), { sinIco: true }) + '</div></details>';
        }).join('');
    },
    /** Un tema al azar, de preferencia con casos sin resolver. */
    temaAzar() {
      const t = K.total().temas, pend = t.filter(x => resueltos(x) < K.hay(x).n), l = pend.length ? pend : t;
      return l[Math.floor(Math.random() * l.length)] || null;
    },

    /* ----------------------------------------------------------- lista */
    montarLista(raiz, temaId) {
      const r = MIRU.temaPorId(temaId);
      raiz.innerHTML = cabecera(r, temaId) + '<div class="cc-zona"><div class="cc-carga">Cargando los casos del tema…</div></div>';
      const zona = raiz.querySelector('.cc-zona');
      K.cargar(temaId).then(lote => {
        let filtro = 'todos';
        const pintar = () => {
          const casos = lote.casos;
          const st = estad(temaId, casos);
          const lista = casos.filter(c => {
            const e = P().caso(c.id);
            if (filtro === 'pendientes') return !(e && e.completado);
            if (filtro === 'repasar') return e && e.completado && (e.mejor || 0) < 70;
            if (filtro === 'escenario' || filtro === 'clinico') return (c.tipo || 'clinico') === filtro;
            if (/^n\d$/.test(filtro)) return String(c.nivel || 2) === filtro.slice(1);
            return true;
          });
          const hayEsc = casos.some(c => c.tipo === 'escenario'), hayCli = casos.some(c => (c.tipo || 'clinico') === 'clinico');
          const chips = [['todos', 'Todos'], ['pendientes', 'Pendientes'], ['repasar', 'Para repasar']]
            .concat(hayEsc && hayCli ? [['clinico', 'Clínicos'], ['escenario', 'Escenarios']] : [])
            .concat([['n1', 'Básico'], ['n2', 'Intermedio'], ['n3', 'Avanzado']]);
          zona.innerHTML =
            '<div class="tj cc-resumen"><div class="cc-resumen__n"><strong>' + st.hechos + '</strong> de ' + casos.length + ' casos resueltos' +
            (st.hechos ? ' · promedio <strong>' + st.prom + ' %</strong>' : '') + '</div>' +
            '<div class="barra"><span style="width:' + Math.round(100 * st.hechos / Math.max(1, casos.length)) + '%"></span></div>' +
            '<p class="nota">Cada caso se resuelve por pasos: datos clave, diferenciales, examen y conducta. Después de cada paso verás por qué cada opción era o no la indicada.' +
            (lote.fuente ? ' Fuente: ' + U.md(U.sinNombres(lote.fuente)) + '.' : '') + '</p>' +
            '<div class="tira"><button class="btn btn--pri" data-acc="azar" type="button">🎲 Caso al azar' + (st.hechos < casos.length ? ' (pendiente)' : '') + '</button></div></div>' +
            '<div class="cc-filtros" role="group" aria-label="Filtrar casos">' + chips.map(([k, t]) =>
              '<button class="cc-chip' + (filtro === k ? ' on' : '') + '" data-filtro="' + k + '" type="button">' + t + '</button>').join('') + '</div>' +
            (lista.length ? '<div class="cc-lista">' + lista.map(c => tarjeta(temaId, c)).join('') + '</div>'
              : '<div class="nota-cinta">No hay casos con este filtro.</div>');
        };
        pintar();
        zona.addEventListener('click', e => {
          const f = e.target.closest('[data-filtro]');
          if (f) { filtro = f.dataset.filtro; pintar(); return; }
          if (e.target.closest('[data-acc="azar"]')) {
            const pend = lote.casos.filter(c => { const x = P().caso(c.id); return !(x && x.completado); });
            const pool = pend.length ? pend : lote.casos;
            const c = pool[Math.floor(Math.random() * pool.length)];
            location.hash = '#/caso/' + temaId + '/' + c.id;
          }
        });
      }).catch(err => {
        zona.innerHTML = '<div class="nota-cinta">No se pudieron cargar los casos. ' + U.esc(err.message || '') +
          ' Si estás sin internet, ábrelos una vez con conexión y quedarán guardados.</div>';
      });
    },

    /* ----------------------------------------------------------- caso */
    montarCaso(raiz, temaId, casoId) {
      const r = MIRU.temaPorId(temaId);
      raiz.innerHTML = '<div class="cc-zona"><div class="cc-carga">Cargando el caso…</div></div>';
      const zona = raiz.querySelector('.cc-zona');
      K.cargar(temaId).then(lote => {
        let idx = lote.casos.findIndex(c => c.id === casoId);
        if (casoId === 'azar' && lote.casos.length) {
          // Cierre del tema: un caso al azar, mejor uno que todavía no resolvió
          const pend = lote.casos.map((c, i) => i).filter(i => { const e = P().caso(lote.casos[i].id); return !(e && e.completado); });
          const pool = pend.length ? pend : lote.casos.map((c, i) => i);
          idx = pool[Math.floor(Math.random() * pool.length)];
        }
        if (idx < 0) { zona.innerHTML = '<div class="nota-cinta">Este caso ya no existe. <a href="#/casos/' + U.esc(temaId) + '">Volver a la lista</a>.</div>'; return; }
        jugar(zona, lote, idx, { temaId, moduloId: r ? r.clase.modulo : null, claseId: r ? r.clase.id : null });
      }).catch(err => {
        zona.innerHTML = '<div class="nota-cinta">No se pudo cargar el caso. ' + U.esc(err.message || '') + '</div>';
      });
    }
  };

  /* ================================================================ carga */
  function cargarAbierto(temaId) {
    const ruta = (K.indice()[temaId] || {}).archivo;
    if (!ruta) return Promise.reject(new Error('Este tema aún no tiene casos.'));
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = ruta + '?v=' + encodeURIComponent((MIRU.contenido && MIRU.contenido.version) || '');
      s.onload = () => ok(); s.onerror = () => mal(new Error('No se pudo cargar ' + ruta));
      document.head.appendChild(s);
    });
  }

  async function cargarCifrado(temaId) {
    const v = encodeURIComponent((MIRU.contenido && MIRU.contenido.version) || '');
    const res = await fetch((MIRU.contenido.rutaCasos || 'casos-') + temaId + '.json?v=' + v, { cache: 'no-cache' });
    if (!res.ok) throw new Error('No se pudo descargar (' + res.status + ').');
    const paq = await res.json();
    const d = await MIRU.contenido.descifrarExtra(paq);
    (MIRU.casosLotes = MIRU.casosLotes || {})[temaId] = d;
  }

  /* ============================================================== lista */
  function cabecera(r, temaId) {
    const m = r && r.modulo, t = r && r.tema, c = r && r.clase;
    return '<header class="cab-pag cab-pag--tema" data-color="' + U.esc(m ? m.color : 'lila') + '">' +
      '<div class="cab-pag__t"><p class="cab-pag__sup">' + (m ? '<a href="#/modulo/' + U.esc(m.id) + '">' + U.esc(m.nombre) + '</a>' : '') +
      (c ? ' · ' + U.esc(U.nClase(c)) : '') + '</p>' +
      '<h1>' + U.esc(t ? t.nombre : 'Casos clínicos') + '</h1></div></header>' + K.pestanas(temaId, 'casos');
  }

  function tarjeta(temaId, c) {
    const e = P().caso(c.id);
    const hecho = e && e.completado;
    const pct = hecho ? (e.mejor != null ? e.mejor : e.pct) : null;
    return '<a class="cc-tarj' + (hecho ? ' cc-tarj--hecho' : '') + '" href="#/caso/' + U.esc(temaId) + '/' + U.esc(c.id) + '">' +
      '<span class="cc-tarj__n">' + (c.n || '') + '</span>' +
      '<span class="cc-tarj__tx"><span class="cc-tarj__k">' + (TIPO[c.tipo] || TIPO.clinico) + ' · ' + (NIVEL[c.nivel] || NIVEL[2]) + '</span>' +
      '<span class="cc-tarj__t">' + U.md(c.titulo) + '</span></span>' +
      (hecho ? '<span class="cc-tarj__p' + (pct >= 70 ? ' ok' : ' bad') + '">' + (pct == null ? '✓' : pct + ' %') + '</span>' : '<span class="cc-tarj__p">›</span>') +
      '</a>';
  }

  function resueltos(temaId) {
    const l = K.lote(temaId);
    if (!l) {
      const est = (P().todo && P().todo().casos) || {};
      return Object.keys(est).filter(id => est[id].completado && est[id].temaId === temaId).length;
    }
    return l.casos.filter(c => { const e = P().caso(c.id); return e && e.completado; }).length;
  }

  function estad(temaId, casos) {
    let hechos = 0, suma = 0;
    casos.forEach(c => { const e = P().caso(c.id); if (e && e.completado) { hechos++; suma += (e.mejor != null ? e.mejor : (e.pct || 0)); } });
    return { hechos, prom: hechos ? Math.round(suma / hechos) : 0 };
  }

  /* ============================================================== juego */
  function jugar(zona, lote, idx, ctx) {
    const caso = lote.casos[idx];
    if (caso) U.limpiarNombres(caso);
    const total = lote.casos.length;
    const registro = [];       // { paso, puntos, max, errores: [] }
    const sig = lote.casos[idx + 1];
    const anterior = P().caso(caso.id);

    zona.innerHTML =
      '<article class="caso cc-caso">' +
      '<div class="caso__cab"><div class="cc-meta">Caso ' + (caso.n || idx + 1) + ' de ' + total + ' · ' + (TIPO[caso.tipo] || TIPO.clinico) + ' · ' + (NIVEL[caso.nivel] || NIVEL[2]) +
      (anterior && anterior.completado ? ' · <span class="cc-prev">Tu mejor resultado: ' + (anterior.mejor != null ? anterior.mejor : anterior.pct) + ' %</span>' : '') + '</div>' +
      '<h2 class="caso__t">' + U.md(caso.titulo) + '</h2></div>' +
      '<div class="caso__vi"><div class="caso__et">' + (caso.tipo === 'escenario' ? 'La situación' : 'Presentación') + '</div>' +
      U.parrafos(caso.presentacion) + (caso.datos ? datos(caso.datos) : '') + '</div>' +
      '<div class="cc-pasos"></div></article>' +
      '<div class="cc-nav"><a class="btn" href="#/casos/' + U.esc(ctx.temaId) + '">← Todos los casos</a></div>';

    const cont = zona.querySelector('.cc-pasos');
    let i = 0;
    const inicio = document.createElement('div');
    inicio.className = 'caso__vi';
    inicio.innerHTML = '<button class="btn btn--pri" type="button">Empezar a razonar →</button>';
    cont.appendChild(inicio);
    inicio.querySelector('button').addEventListener('click', () => { inicio.remove(); siguiente(); });

    function siguiente() {
      const paso = caso.pasos[i];
      if (!paso) { cerrar(); return; }
      const div = document.createElement('div');
      div.className = 'caso__vi cc-paso';
      const orden = U.mezclar(paso.opciones.map((o, k) => k));
      div.innerHTML =
        '<div class="caso__et">Paso ' + (i + 1) + ' de ' + caso.pasos.length + ' · ' + U.esc(paso.etiqueta || ETQ[paso.tipo] || 'Decisión') + '</div>' +
        (paso.contexto ? '<div class="cc-ctx">' + U.parrafos(paso.contexto) + '</div>' : '') +
        '<div class="cc-p">' + U.parrafos(paso.pregunta) + '</div>' +
        (esMulti(paso) ? '<p class="nota cc-ayuda">' + (AYUDA[paso.tipo] || AYUDA.multi) + '</p>' : '') +
        '<div class="ops cc-ops' + (esMulti(paso) ? ' cc-ops--multi' : '') + '">' + orden.map((k, j) =>
          '<button class="op" type="button" data-k="' + k + '"' + (esMulti(paso) ? ' aria-pressed="false"' : '') + '>' +
          '<span class="op__l">' + (esMulti(paso) ? '' : U.letra(j) + ')') + '</span><span class="op__t">' + U.md(paso.opciones[k].t) + '</span></button>').join('') + '</div>' +
        (esMulti(paso) ? '<div class="tira cc-acc"><button class="btn btn--pri" data-acc="comprobar" type="button" disabled>Comprobar</button></div>' : '') +
        '<div class="cc-fb" aria-live="polite"></div>';
      cont.appendChild(div);
      div.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

      const botones = Array.from(div.querySelectorAll('.op'));
      if (esMulti(paso)) {
        const comp = div.querySelector('[data-acc="comprobar"]');
        botones.forEach(b => b.addEventListener('click', () => {
          const on = b.getAttribute('aria-pressed') !== 'true';
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.classList.toggle('marcada', on);
          comp.disabled = !botones.some(x => x.getAttribute('aria-pressed') === 'true');
        }));
        comp.addEventListener('click', () => {
          const marcadas = new Set(botones.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => +b.dataset.k));
          corregirMulti(div, paso, botones, marcadas);
        });
      } else {
        botones.forEach(b => b.addEventListener('click', () => corregirUno(div, paso, botones, +b.dataset.k)));
      }
    }

    function corregirMulti(div, paso, botones, marcadas) {
      let bien = 0;
      const errores = [];
      botones.forEach(b => {
        const k = +b.dataset.k, o = paso.opciones[k], m = marcadas.has(k);
        b.disabled = true;
        b.classList.remove('marcada');
        let est;
        if (o.ok && m) { est = 'cc-bien'; bien++; }
        else if (!o.ok && !m) { est = 'cc-neutra'; bien++; }
        else if (o.ok && !m) { est = 'cc-falto'; errores.push('Te faltó marcar «' + o.t + '». ' + (o.por || '')); }
        else { est = 'cc-sobra'; errores.push('Marcaste «' + o.t + '», que no corresponde. ' + (o.por || '')); }
        b.classList.add(est);
        b.querySelector('.op__l').textContent = est === 'cc-bien' ? '✓' : est === 'cc-falto' ? '!' : est === 'cc-sobra' ? '✗' : '–';
        if (o.por) b.insertAdjacentHTML('beforeend', '<span class="cc-por">' + U.md(o.por) + '</span>');
      });
      const div0 = div.querySelector('[data-acc="comprobar"]'); if (div0) div0.parentNode.remove();
      const ok = errores.length === 0;
      registro.push({ paso, puntos: bien, max: botones.length, errores });
      retro(div, paso, ok, ok ? 'Marcaste exactamente lo que correspondía.'
        : 'Acertaste ' + bien + ' de ' + botones.length + '. Revisa abajo cada opción: ✓ bien marcada · ! te faltó · ✗ no correspondía · – bien descartada.');
    }

    function corregirUno(div, paso, botones, elegida) {
      const okK = paso.opciones.findIndex(o => o.ok);
      const ok = elegida === okK;
      botones.forEach(b => {
        const k = +b.dataset.k, o = paso.opciones[k];
        b.disabled = true;
        if (k === okK) b.classList.add('correcta');
        else if (k === elegida) b.classList.add('elegida-mal');
        else b.classList.add('apagada');
        if (o.por) b.insertAdjacentHTML('beforeend', '<span class="cc-por">' + U.md(o.por) + '</span>');
      });
      const o = paso.opciones[elegida], c = paso.opciones[okK];
      registro.push({ paso, puntos: ok ? 1 : 0, max: 1, errores: ok ? [] : ['Elegiste «' + o.t + '». ' + (o.por || '') + ' Lo indicado era «' + c.t + '».'] });
      retro(div, paso, ok, ok ? 'Bien razonado.' : 'Lo indicado era «' + c.t + '».');
    }

    function retro(div, paso, ok, texto) {
      const fb = div.querySelector('.cc-fb');
      fb.innerHTML = '<div class="fb fb--' + (ok ? 'ok' : 'bad') + '"><div class="fb__t">' + (ok ? '✓ ' : '✗ ') + U.md(texto) + '</div>' +
        (paso.explica ? U.parrafos(paso.explica) : '') + '</div>' +
        (paso.resultado ? '<div class="cc-res"><div class="caso__et">Resultado</div>' + U.parrafos(paso.resultado) + '</div>' : '') +
        '<div class="tira cc-acc"><button class="btn btn--pri" type="button">' + (i + 1 < caso.pasos.length ? 'Continuar →' : 'Ver la resolución del caso →') + '</button></div>';
      const b = fb.querySelector('button');
      b.addEventListener('click', () => { b.parentNode.remove(); i++; siguiente(); });
    }

    function cerrar() {
      const pts = registro.reduce((s, r) => s + r.puntos / r.max, 0);
      const pct = Math.round(100 * pts / Math.max(1, registro.length));
      const errores = registro.flatMap(r => r.errores);
      const cz = caso.cierre || {};
      if (P().resultadoCaso) P().resultadoCaso(caso.id, pct, ctx); else P().completarCaso(caso.id, ctx);
      const div = document.createElement('div');
      div.className = 'caso__vi cc-cierre';
      div.innerHTML =
        '<div class="cc-nota ' + (pct >= 70 ? 'ok' : 'bad') + '"><span class="cc-nota__n">' + pct + ' %</span><span>' +
        (pct >= 90 ? 'Razonamiento sólido.' : pct >= 70 ? 'Bien, con detalles por pulir.' : 'Repasa este caso: revisa abajo en qué te equivocaste.') + '</span></div>' +
        '<div class="caso__et">' + (caso.tipo === 'escenario' ? 'Conclusión' : 'Diagnóstico') + '</div>' + U.parrafos(cz.dx || '') +
        (cz.claves && cz.claves.length ? '<h4 class="fb__h">🔑 Datos clave que lo definían</h4><ul>' + cz.claves.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul>' : '') +
        (cz.ddx && cz.ddx.length ? '<h4 class="fb__h">🧭 Diferenciales y cómo se descartan</h4><ul class="cc-ddx">' +
          cz.ddx.map(d => '<li><strong>' + U.md(d.dx) + '</strong>: ' + U.md(d.por) + '</li>').join('') + '</ul>' : '') +
        (cz.manejo ? '<h4 class="fb__h">🩹 ' + (caso.tipo === 'escenario' ? 'Conducta correcta' : 'Manejo') + '</h4>' + U.parrafos(cz.manejo) : '') +
        (cz.docente ? '<div class="capa capa--docente"><div class="capa__t">👩‍⚕️ El docente lo remarca · tómalo en cuenta</div>' + U.parrafos(cz.docente) + '</div>' : '') +
        (cz.error ? '<div class="capa capa--aviso"><div class="capa__t">⚠️ Lo que se suele hacer mal</div>' + U.parrafos(cz.error) + '</div>' : '') +
        (cz.perla ? '<div class="capa capa--curioso"><div class="capa__t">✨ Perla</div>' + U.parrafos(cz.perla) + '</div>' : '') +
        '<div class="cc-tus ' + (errores.length ? 'bad' : 'ok') + '"><h4 class="fb__h">' + (errores.length ? '🔎 En qué te equivocaste' : '🎯 No cometiste errores en este caso') + '</h4>' +
        (errores.length ? '<ul>' + errores.map(x => '<li>' + U.md(x) + '</li>').join('') + '</ul>' : '') + '</div>' +
        (caso.fuente ? '<p class="nota">Fuente: ' + U.md(U.sinNombres(caso.fuente)) + '</p>' : '') +
        '<div class="tira cc-acc">' +
        (sig ? '<a class="btn btn--pri" href="#/caso/' + U.esc(ctx.temaId) + '/' + U.esc(sig.id) + '">Siguiente caso →</a>' : '') +
        '<button class="btn" data-acc="repetir" type="button">↻ Repetir este caso</button>' +
        '<a class="btn" href="#/casos/' + U.esc(ctx.temaId) + '">Todos los casos</a></div>';
      cont.appendChild(div);
      div.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      div.querySelector('[data-acc="repetir"]').addEventListener('click', () => { jugar(zona, lote, idx, ctx); zona.scrollIntoView({ block: 'start' }); });
    }
  }

  function datos(d) {
    return '<div class="caso__datos"><dl>' +
      Object.entries(d).map(([k, v]) => '<dt>' + U.esc(k) + '</dt><dd>' + U.md(v) + '</dd>').join('') + '</dl></div>';
  }

})(window);
