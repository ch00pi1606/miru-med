/* Tablas en el celular: si una tabla no entra en el ancho, cada fila se
   acomoda como una ficha. Solo cambia clases y atributos, nunca el texto,
   para no mover los subrayados. */
(function () {
  'use strict';
  if (!window.ResizeObserver || !window.MutationObserver) return;
  const anchos = new WeakMap();
  function rotular(t) {
    if (t.dataset.rotulada) return;
    t.dataset.rotulada = '1';
    const cab = t.tHead && t.tHead.rows.length === 1 ? [...t.tHead.rows[0].cells].map(c => c.textContent.trim()) : [];
    for (const b of t.tBodies) for (const f of b.rows) {
      if (f.cells.length !== cab.length) continue;   // filas de grupo: sin rótulo
      [...f.cells].forEach((c, i) => { if (i && cab[i]) c.dataset.c = cab[i]; });
    }
  }
  function ajustar(w) {
    const t = w.querySelector('table.t');
    if (!t || t.classList.contains('tAlumnos') || !w.clientWidth) return;
    t.classList.remove('t--fichas');
    if (window.innerWidth <= 600 && w.scrollWidth > w.clientWidth + 1) { rotular(t); t.classList.add('t--fichas'); }
  }
  const ro = new ResizeObserver(es => es.forEach(e => {
    const a = Math.round(e.contentRect.width);
    if (anchos.get(e.target) === a) return;   // cambió solo el alto
    anchos.set(e.target, a); ajustar(e.target);
  }));
  const buscar = n => { if (n.nodeType !== 1) return; if (n.matches('.tablaWrap')) ro.observe(n); n.querySelectorAll('.tablaWrap').forEach(x => ro.observe(x)); };
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(buscar))).observe(document.body, { childList: true, subtree: true });
  buscar(document.body);
})();
