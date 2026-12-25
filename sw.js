/* =========================================================================
   miru · service worker — funciona sin internet una vez abierta
   · Código y contenido: primero la red (para recibir actualizaciones) y, si
     no hay conexión, la copia guardada.
   · Íconos e imágenes: primero la copia guardada.
   La herramienta de construcción reemplaza VERSION en cada publicación.
   ========================================================================= */
const VERSION = 'miru-2026.12.25-01';
const BASICOS = [
  './', './index.html', './manifest.webmanifest',
  'miru.css', 'colores.css', 'cortos.css', 'conocimiento.css', 'orden.css', 'avance.css',
  'gesto-neutro.webp', 'gesto-alegre.webp', 'gesto-muy-feliz.webp', 'gesto-enamorado.webp', 'gesto-emocionado.webp', 'gesto-determinado.webp', 'gesto-curioso.webp', 'gesto-idea.webp', 'gesto-sorprendido.webp', 'gesto-alerta.webp', 'gesto-preocupado.webp', 'gesto-estresado.webp', 'gesto-cansado.webp', 'gesto-dormido.webp', 'gesto-enfermo.webp', 'gesto-recuperandose.webp', 'gesto-triste.webp', 'gesto-desanimado.webp', 'gesto-enojado.webp', 'gesto-frustrado.webp', 'gesto-abrumado.webp', 'gesto-confundido.webp', 'gesto-pensando.webp', 'gesto-concentrado.webp', 'gesto-estudiando.webp', 'gesto-completado.webp', 'gesto-en-progreso.webp', 'gesto-mejorando.webp', 'gesto-logro.webp', 'gesto-graduado.webp', 'gesto-cirugia.webp', 'gesto-clinica.webp',
  'config.js',
  'nucleo.js', 'iconos.js', 'fuentes.js', 'formato.js',
  'progreso.js', 'almacen.js', 'contenido.js',
  'ui.js', 'preguntas.js', 'pasitos.js',
  'evaluacion.js', 'flashcards.js', 'estudio.js', 'notas.js', 'guias.js', 'miru-gato.js', 'cortos.js', 'metas.js', 'esquemas.js',
  'casos.js', 'clinicos.js', 'lectura.js', 'avance.js', 'oral.js', 'laminas.js',
  'vistas.js', 'conocimiento.js', 'tablas.js', 'sugerencias.js', 'admin.js', 'ecoe.js', 'proteccion.js', 'app.js',
  'paquete.js',
  'miru-180.png', 'miru-192.png', 'miru-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASICOS).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin) return;   // Supabase y enlaces externos: sin caché
  // Lo que lleva versión en el nombre o en ?v= no cambia: se sirve de la copia
  // guardada y solo se baja una vez (rápido en celulares y con datos limitados).
  const estatico = /\.(woff2|png|svg|webp|jpg)$/.test(url.pathname) ||
    (url.searchParams.has('v') && /\/contenido\/|[\w-]+-(datos|casos-)/.test(url.pathname));
  if (estatico) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(r, cp)); } return res; })));
    return;
  }
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(r, cp)); }
    return res;
  }).catch(() => caches.match(r).then(m => m || caches.match('./index.html'))));
});
