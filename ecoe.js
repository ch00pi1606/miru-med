/* =========================================================================
   miru · MODO ECOE (motor)
   Este archivo no tiene texto médico: las estaciones están en
   contenido/cirugia-1/ecoe/ y llegan cifradas con el resto del curso.

   Dos modos:
     ecoe → 3 min de práctica + 2 min de preguntas del evaluador. El reloj
            no se detiene. Lo que no respondes vale 0. La nota y las
            respuestas se ven recién en la hoja final.
     sim  → simulación sin reloj, con la respuesta al momento.

   Tipos de ítem (ver contenido/cirugia-1/ecoe/procedimientos.js):
     elegir · multi · ordenar · emparejar · puertos · investigar · leer
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const U = MIRU.util;
  const P = () => MIRU.progreso;

  const T_PRAC = 180, T_EVAL = 120;
  let run = null;        // estación en curso
  let reloj = null;

  /* ------------------------------------------------------------ ayudas */
  const barajar = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rango = n => Array.from({ length: n }, (x, i) => i);
  const md = s => U.md(s || '');
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const redondea = n => Math.round(n * 2) / 2;
  const fmt = n => String(n).replace('.', ',');
  function lcs(a, b) {
    const t = rango(a.length + 1).map(() => new Array(b.length + 1).fill(0));
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
    return t[a.length][b.length];
  }

  /* --------------------------------------------------------- figuras SVG
     Dibujos esquemáticos y sin informe: el alumno tiene que leerlos. */
  const S = (vb, cuerpo, et) => '<svg class="ecoe-fig" viewBox="' + vb + '" role="img" aria-label="' + U.esc(et) + '">' + cuerpo + '</svg>';
  const ECO_FONDO = '<rect width="320" height="220" rx="10" fill="#0b0b0d"/><path d="M160 14 L18 206 L302 206 Z" fill="#1d1d22"/>';
  const ruido = (n, sem) => { let h = '', x = sem || 7; for (let i = 0; i < n; i++) { x = (x * 9301 + 49297) % 233280; const a = x / 233280; x = (x * 9301 + 49297) % 233280; const b = x / 233280; const cy = 40 + b * 160, ancho = (cy - 14) * 0.74; h += '<circle cx="' + (160 + (a - .5) * 2 * ancho).toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (0.6 + a * 1.2).toFixed(1) + '" fill="#5a5a63" opacity=".55"/>'; } return h; };
  const INS = (cuerpo, et) => S('0 0 320 160', '<rect width="320" height="160" rx="10" fill="#f4f6f9"/>' + cuerpo, et);
  // Mango con anillos de un instrumento de anillas (pinzas y tijeras); cremallera opcional.
  const anillos = (cremallera, largo) => {
    const L = largo || 150;
    return '<circle cx="34" cy="56" r="16" fill="none" stroke="#5b6472" stroke-width="5"/><circle cx="34" cy="104" r="16" fill="none" stroke="#5b6472" stroke-width="5"/>' +
      '<path d="M48 62 L' + (46 + L) + ' 77 M48 98 L' + (46 + L) + ' 83" stroke="#5b6472" stroke-width="6" stroke-linecap="round"/>' +
      '<circle cx="' + (46 + L) + '" cy="80" r="7" fill="#b9c0ca" stroke="#5b6472" stroke-width="2"/>' +
      (cremallera ? '<path d="M56 70 l6 -3 l2 5 l6 -3 l2 5 l6 -3 M56 90 l6 3 l2 -5 l6 3 l2 -5 l6 3" fill="none" stroke="#5b6472" stroke-width="2"/>' : '');
  };
  const mandibulas = (a, b) => '<path d="' + a + '" fill="#d9dee5" stroke="#5b6472" stroke-width="2"/>';
  const FIG = {
    'eco-vesicula': () => S('0 0 320 220', ECO_FONDO + ruido(140, 3) +
      '<ellipse cx="160" cy="120" rx="78" ry="40" fill="none" stroke="#c9c9cf" stroke-width="9"/>' +
      '<ellipse cx="160" cy="120" rx="70" ry="32" fill="#09090b"/>' +
      '<ellipse cx="160" cy="120" rx="86" ry="48" fill="none" stroke="#2a2a30" stroke-width="5" stroke-dasharray="3 5"/>' +
      '<circle cx="205" cy="128" r="13" fill="#f2f2f2"/><path d="M196 141 L214 141 L222 206 L190 206 Z" fill="#050506"/>', 'Ecografía de la vesícula'),
    'eco-vesicula-grave': () => S('0 0 320 220', ECO_FONDO + ruido(150, 5) +
      '<ellipse cx="160" cy="118" rx="88" ry="46" fill="none" stroke="#bdbdc4" stroke-width="13" stroke-dasharray="14 4"/>' +
      '<ellipse cx="160" cy="118" rx="76" ry="35" fill="#151518"/>' + ruido(40, 11).replace(/#5a5a63/g, '#8a8a92') +
      '<path d="M60 170 Q160 200 260 168 L262 182 Q160 214 58 184 Z" fill="#050506"/>' +
      '<circle cx="212" cy="125" r="12" fill="#f2f2f2"/><path d="M204 137 L220 137 L226 206 L198 206 Z" fill="#050506"/>', 'Ecografía de la vesícula'),
    'eco-apendice': () => S('0 0 320 220', ECO_FONDO + ruido(150, 9) +
      '<circle cx="160" cy="118" r="34" fill="#bfbfc6"/><circle cx="160" cy="118" r="24" fill="#3a3a41"/><circle cx="160" cy="118" r="13" fill="#0b0b0d"/>' +
      '<circle cx="160" cy="118" r="44" fill="none" stroke="#8b8b93" stroke-width="5" opacity=".7"/>' +
      '<line x1="118" y1="176" x2="202" y2="176" stroke="#e8e8ea" stroke-width="2"/><line x1="118" y1="171" x2="118" y2="181" stroke="#e8e8ea" stroke-width="2"/><line x1="202" y1="171" x2="202" y2="181" stroke="#e8e8ea" stroke-width="2"/>' +
      '<text x="160" y="196" fill="#e8e8ea" font-size="13" text-anchor="middle" font-family="sans-serif">9 mm · no se comprime</text>', 'Ecografía de la fosa ilíaca derecha'),
    'eco-ovario': () => S('0 0 320 220', ECO_FONDO + ruido(140, 13) +
      '<ellipse cx="160" cy="118" rx="74" ry="56" fill="#55555d"/>' +
      [[100, 92], [118, 70], [148, 62], [182, 64], [212, 80], [226, 110], [216, 146], [190, 166], [154, 170], [118, 156], [98, 128]].map(c => '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="9" fill="#0b0b0d"/>').join('') +
      '<text x="160" y="200" fill="#e8e8ea" font-size="13" text-anchor="middle" font-family="sans-serif">Ovario derecho 6,2 cm · Doppler: sin flujo</text>', 'Ecografía transvaginal'),
    'eco-fast': () => S('0 0 320 220', ECO_FONDO + ruido(160, 17) +
      '<path d="M70 70 Q150 40 230 80 Q250 120 210 150 Q150 175 90 150 Q55 115 70 70 Z" fill="#6b6b73"/>' +
      '<path d="M100 165 Q170 190 250 150 Q275 175 245 196 Q170 214 92 192 Z" fill="#46464e"/>' +
      '<path d="M92 156 Q170 184 246 147 L252 156 Q172 194 90 166 Z" fill="#000"/>' +
      '<text x="20" y="26" fill="#e8e8ea" font-size="12" font-family="sans-serif">CSD · hígado / riñón</text>', 'Ecografía FAST, cuadrante superior derecho'),
    'ekg-fa': () => {
      let x = 10, d = 'M0 60', rr = [46, 31, 58, 38, 27, 52, 35, 44];
      rr.forEach(w => { for (let k = 0; k < w - 18; k += 4) d += ' L' + (x + k) + ' ' + (60 + Math.sin(k * 1.7 + w) * 2.2).toFixed(1); x += w - 18; d += ' L' + (x + 2) + ' 64 L' + (x + 5) + ' 18 L' + (x + 8) + ' 72 L' + (x + 11) + ' 60 L' + (x + 18) + ' 60'; x += 18; });
      return S('0 0 360 100', '<rect width="360" height="100" rx="8" fill="#fff6f6"/>' +
        rango(37).map(i => '<line x1="' + i * 10 + '" y1="0" x2="' + i * 10 + '" y2="100" stroke="#f3c4c4" stroke-width="' + (i % 5 ? .5 : 1) + '"/>').join('') +
        rango(11).map(i => '<line x1="0" y1="' + i * 10 + '" x2="360" y2="' + i * 10 + '" stroke="#f3c4c4" stroke-width="' + (i % 5 ? .5 : 1) + '"/>').join('') +
        '<path d="' + d + '" fill="none" stroke="#1b1b1f" stroke-width="1.6"/><text x="6" y="94" font-size="10" font-family="sans-serif" fill="#1b1b1f">DII</text>', 'Electrocardiograma, derivación DII');
    },
    'rx-torax-neumo': () => S('0 0 320 240', '<rect width="320" height="240" rx="10" fill="#0d0d0f"/>' +
      '<path d="M40 40 Q160 10 280 40 L292 228 L28 228 Z" fill="#2c2c31"/>' +
      '<path d="M182 50 Q250 46 262 110 Q270 180 250 214 Q214 222 190 214 Q186 130 182 50 Z" fill="#6d6d74"/>' +
      '<path d="M58 44 Q120 36 150 52 L150 214 Q100 224 50 214 Q42 120 58 44 Z" fill="#101012"/>' +
      '<path d="M118 120 Q130 110 142 124 Q138 150 120 146 Z" fill="#5c5c63"/>' +
      '<path d="M160 20 L172 228" stroke="#c9c9cf" stroke-width="8"/><path d="M150 96 Q190 92 210 120 Q215 170 188 196 Q160 200 156 170 Z" fill="#9a9aa1"/>' +
      '<text x="14" y="232" fill="#e8e8ea" font-size="11" font-family="sans-serif">D</text>', 'Radiografía de tórax'),
    'rx-abdomen-inespecifica': () => S('0 0 320 240', '<rect width="320" height="240" rx="10" fill="#0d0d0f"/>' +
      '<path d="M40 20 L280 20 L290 228 L30 228 Z" fill="#3a3a40"/>' +
      '<rect x="148" y="20" width="24" height="208" fill="#86868d"/>' +
      [[90, 70], [210, 80], [120, 150], [200, 160], [160, 110]].map(c => '<ellipse cx="' + c[0] + '" cy="' + c[1] + '" rx="16" ry="10" fill="#1b1b1f" opacity=".8"/>').join('') +
      '<text x="14" y="232" fill="#e8e8ea" font-size="11" font-family="sans-serif">D</text>', 'Radiografía simple de abdomen'),
    'angiotac-ams': () => S('0 0 320 220', '<rect width="320" height="220" rx="10" fill="#0d0d0f"/>' +
      '<ellipse cx="160" cy="120" rx="140" ry="92" fill="#3c3c42"/><circle cx="160" cy="176" r="26" fill="#d7d7dc"/>' +
      '<circle cx="168" cy="132" r="13" fill="#f4f4f6"/><circle cx="172" cy="104" r="8" fill="#151517"/><circle cx="172" cy="104" r="8" fill="none" stroke="#f4f4f6" stroke-width="2"/>' +
      '<circle cx="138" cy="132" r="11" fill="#9a9aa1"/>' +
      [[90, 80], [230, 84], [110, 60], [210, 60]].map(c => '<ellipse cx="' + c[0] + '" cy="' + c[1] + '" rx="24" ry="14" fill="#6e6e75"/>').join(''), 'Angiotomografía de abdomen, corte axial'),
    'eco-fast-neg': () => S('0 0 320 220', ECO_FONDO + ruido(160, 19) +
      '<path d="M70 70 Q150 40 230 80 Q250 120 210 150 Q150 175 90 150 Q55 115 70 70 Z" fill="#6b6b73"/>' +
      '<path d="M96 158 Q170 186 250 150 Q275 175 245 196 Q170 214 92 192 Z" fill="#46464e"/>' +
      '<path d="M92 154 Q170 182 248 147" stroke="#9a9aa1" stroke-width="3" fill="none"/>' +
      '<text x="20" y="26" fill="#e8e8ea" font-size="12" font-family="sans-serif">CSD · hígado / riñón</text>', 'Ecografía FAST, cuadrante superior derecho'),
    'eco-ectopico': () => S('0 0 320 220', ECO_FONDO + ruido(150, 23) +
      '<ellipse cx="140" cy="100" rx="58" ry="36" fill="#5d5d65"/><path d="M95 100 Q140 92 185 100" stroke="#b9b9c0" stroke-width="3" fill="none"/>' +
      '<circle cx="232" cy="96" r="16" fill="#7a7a82"/><circle cx="232" cy="96" r="7" fill="#0b0b0d"/>' +
      '<path d="M70 150 Q160 200 250 150 Q262 176 236 194 Q160 214 84 194 Q58 176 70 150 Z" fill="#000"/>' +
      '<text x="20" y="26" fill="#e8e8ea" font-size="12" font-family="sans-serif">Pelvis · útero / anexo derecho</text>', 'Ecografía pélvica'),
    'eco-hidronefrosis': () => S('0 0 320 220', ECO_FONDO + ruido(150, 29) +
      '<ellipse cx="160" cy="118" rx="96" ry="54" fill="#5d5d65"/><ellipse cx="160" cy="118" rx="76" ry="38" fill="#8d8d94"/>' +
      '<path d="M120 118 Q140 92 162 104 Q186 90 200 112 Q190 140 160 132 Q134 146 120 118 Z" fill="#050506"/>' +
      '<path d="M118 112 L96 98 M124 128 L100 142 M198 108 L222 96 M196 128 L222 142" stroke="#050506" stroke-width="9" stroke-linecap="round"/>' +
      '<text x="20" y="26" fill="#e8e8ea" font-size="12" font-family="sans-serif">Riñón derecho, corte longitudinal</text>', 'Ecografía renal'),
    'eco-coledoco': () => S('0 0 320 220', ECO_FONDO + ruido(140, 31) +
      '<path d="M60 70 Q140 60 200 100 Q240 130 280 180" stroke="#050506" stroke-width="22" fill="none" stroke-linecap="round"/>' +
      '<path d="M60 70 Q140 60 200 100 Q240 130 280 180" stroke="#9a9aa1" stroke-width="2" fill="none" transform="translate(0 -12)"/>' +
      '<circle cx="246" cy="142" r="9" fill="#f2f2f2"/><path d="M240 151 L252 151 L262 206 L232 206 Z" fill="#050506"/>' +
      '<text x="20" y="200" fill="#e8e8ea" font-size="12" font-family="sans-serif">Vía biliar principal: 12 mm</text>', 'Ecografía de la vía biliar'),
    'eco-litiasis': () => S('0 0 320 220', ECO_FONDO + ruido(140, 37) +
      '<ellipse cx="160" cy="120" rx="76" ry="38" fill="none" stroke="#c9c9cf" stroke-width="3"/><ellipse cx="160" cy="120" rx="73" ry="35" fill="#09090b"/>' +
      '<circle cx="196" cy="140" r="8" fill="#f2f2f2"/><circle cx="214" cy="136" r="7" fill="#f2f2f2"/><path d="M188 148 L222 143 L232 206 L180 206 Z" fill="#050506"/>', 'Ecografía de la vesícula'),
    'ekg-sinusal': () => {
      let x = 6, d = 'M0 60';
      for (let k = 0; k < 7; k++) { d += ' L' + (x + 8) + ' 60 Q' + (x + 12) + ' 52 ' + (x + 16) + ' 60 L' + (x + 22) + ' 60 L' + (x + 24) + ' 64 L' + (x + 27) + ' 18 L' + (x + 30) + ' 72 L' + (x + 33) + ' 60 L' + (x + 40) + ' 60 Q' + (x + 46) + ' 48 ' + (x + 52) + ' 60'; x += 50; }
      return S('0 0 360 100', '<rect width="360" height="100" rx="8" fill="#fff6f6"/>' +
        rango(37).map(i => '<line x1="' + i * 10 + '" y1="0" x2="' + i * 10 + '" y2="100" stroke="#f3c4c4" stroke-width="' + (i % 5 ? .5 : 1) + '"/>').join('') +
        rango(11).map(i => '<line x1="0" y1="' + i * 10 + '" x2="360" y2="' + i * 10 + '" stroke="#f3c4c4" stroke-width="' + (i % 5 ? .5 : 1) + '"/>').join('') +
        '<path d="' + d + '" fill="none" stroke="#1b1b1f" stroke-width="1.6"/><text x="6" y="94" font-size="10" font-family="sans-serif" fill="#1b1b1f">DII</text>', 'Electrocardiograma, derivación DII');
    },
    'rx-neumoperitoneo': () => S('0 0 320 240', '<rect width="320" height="240" rx="10" fill="#0d0d0f"/>' +
      '<path d="M40 30 Q160 0 280 30 L292 228 L28 228 Z" fill="#2c2c31"/>' +
      '<path d="M60 40 Q110 30 150 46 L150 140 Q100 150 56 140 Z" fill="#141416"/><path d="M170 46 Q210 30 260 40 L264 140 Q220 150 170 140 Z" fill="#141416"/>' +
      '<path d="M44 160 Q100 140 150 150 L150 228 L36 228 Z" fill="#7a7a81"/>' +
      '<path d="M48 158 Q100 136 150 147" stroke="#000" stroke-width="7" fill="none"/>' +
      '<path d="M170 156 Q220 146 276 160 L286 228 L170 228 Z" fill="#4a4a50"/>' +
      '<path d="M160 20 L166 228" stroke="#c9c9cf" stroke-width="7"/><text x="14" y="232" fill="#e8e8ea" font-size="11" font-family="sans-serif">D · de pie</text>', 'Radiografía de tórax de pie'),
    'tac-pancreatitis': () => S('0 0 320 220', '<rect width="320" height="220" rx="10" fill="#0d0d0f"/>' +
      '<ellipse cx="160" cy="120" rx="140" ry="92" fill="#3c3c42"/><circle cx="160" cy="176" r="26" fill="#d7d7dc"/><circle cx="168" cy="140" r="12" fill="#f4f4f6"/>' +
      '<path d="M90 112 Q140 86 200 98 Q240 104 250 118 Q236 132 196 124 Q140 118 96 128 Z" fill="#7d7d84"/>' +
      '<path d="M86 104 Q140 72 208 86 Q252 96 262 122 Q240 144 196 136 Q140 132 90 142 Q70 124 86 104 Z" fill="none" stroke="#5d5d64" stroke-width="10" opacity=".8"/>' +
      '<ellipse cx="240" cy="70" rx="24" ry="14" fill="#6e6e75"/><ellipse cx="86" cy="72" rx="34" ry="22" fill="#77777e"/>', 'Tomografía de abdomen con contraste, corte axial'),
    'rx-obstruccion': () => S('0 0 320 240', '<rect width="320" height="240" rx="10" fill="#0d0d0f"/>' +
      '<path d="M40 20 L280 20 L290 228 L30 228 Z" fill="#3a3a40"/>' +
      '<rect x="148" y="20" width="24" height="208" fill="#86868d"/>' +
      [[62, 52], [172, 60], [86, 108], [186, 116], [70, 164], [176, 170]].map(c =>
        '<rect x="' + c[0] + '" y="' + c[1] + '" width="84" height="36" rx="17" fill="#141416"/>' +
        '<rect x="' + (c[0] + 4) + '" y="' + (c[1] + 23) + '" width="76" height="13" fill="#707077"/>' +
        [16, 30, 44, 58, 72].map(d => '<path d="M' + (c[0] + d) + ' ' + (c[1] + 4) + ' L' + (c[0] + d) + ' ' + (c[1] + 22) + '" stroke="#5c5c63" stroke-width="2"/>').join('')).join('') +
      '<text x="14" y="232" fill="#e8e8ea" font-size="11" font-family="sans-serif">D · de pie</text>', 'Radiografía de abdomen de pie'),
    'rx-volvulo': () => S('0 0 320 240', '<rect width="320" height="240" rx="10" fill="#0d0d0f"/>' +
      '<path d="M40 20 L280 20 L290 228 L30 228 Z" fill="#3a3a40"/>' +
      '<rect x="148" y="20" width="24" height="208" fill="#86868d"/>' +
      '<path d="M118 214 C52 160 60 46 160 36 C262 46 270 160 206 214 C196 170 186 120 162 112 C138 120 128 170 118 214 Z" fill="#121214"/>' +
      '<path d="M162 112 C160 150 162 190 164 216" stroke="#6c6c73" stroke-width="7" fill="none"/>' +
      '<text x="14" y="232" fill="#e8e8ea" font-size="11" font-family="sans-serif">D · acostado</text>', 'Radiografía de abdomen'),
    'eco-absceso': () => S('0 0 320 220', ECO_FONDO + '<path d="M160 14 L18 206 L302 206 Z" fill="#3b3b42"/>' + ruido(220, 13) +
      '<path d="M130 172 L206 172 L222 206 L114 206 Z" fill="#55555c" opacity=".6"/>' +
      '<ellipse cx="168" cy="128" rx="48" ry="40" fill="#151518" stroke="#56565d" stroke-width="5"/>' +
      '<circle cx="152" cy="120" r="3" fill="#4a4a50"/><circle cx="178" cy="140" r="4" fill="#4a4a50"/><circle cx="170" cy="112" r="2.5" fill="#4a4a50"/>', 'Ecografía del hígado'),
    'tac-diverticulitis': () => S('0 0 320 220', '<rect width="320" height="220" rx="10" fill="#0d0d0f"/>' +
      '<ellipse cx="160" cy="118" rx="140" ry="88" fill="#3c3c42"/>' +
      '<path d="M70 170 Q90 120 120 150 L110 190 Z" fill="#d7d7dc"/><path d="M250 170 Q230 120 200 150 L210 190 Z" fill="#d7d7dc"/><circle cx="160" cy="182" r="18" fill="#d7d7dc"/>' +
      '<path d="M196 70 Q236 76 240 104 Q236 128 206 126" stroke="#8a8a91" stroke-width="16" fill="none" stroke-linecap="round"/>' +
      '<path d="M196 70 Q236 76 240 104 Q236 128 206 126" stroke="#2a2a2f" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="258" cy="134" rx="20" ry="16" fill="#26262b" stroke="#77777e" stroke-width="3"/><circle cx="254" cy="128" r="4" fill="#060607"/>' +
      [[220, 60], [252, 84], [266, 112], [232, 148]].map(c => '<path d="M' + c[0] + ' ' + c[1] + ' l10 6 m-4 -10 l-2 12" stroke="#6a6a71" stroke-width="1.5"/>').join('') +
      '<text x="14" y="212" fill="#e8e8ea" font-size="11" font-family="sans-serif">D</text>', 'Tomografía de pelvis con contraste, corte axial'),
    /* Instrumental: dibujos de referencia, no fotos. */
    'ins-portaagujas': () => INS(anillos(true) + mandibulas('M196 74 L268 76 Q276 80 268 84 L196 86', 'M196 74 L268 76 Q276 80 268 84 L196 86') +
      '<path d="M214 77 L264 78 M214 83 L264 82" stroke="#8a929e" stroke-width="1.2"/>', 'Instrumento A'),
    'ins-mosquito': () => INS(anillos(true) + '<path d="M196 76 Q250 74 286 60 Q290 62 288 66 Q252 84 196 84 Z" fill="#d9dee5" stroke="#5b6472" stroke-width="2"/>', 'Instrumento B'),
    'ins-allis': () => INS(anillos(true) + '<path d="M196 75 L262 66 Q284 62 290 70 L282 74 L276 70 L270 74 L264 70 L262 72 L196 80 Z M196 85 L262 94 Q284 98 290 90 L282 86 L276 90 L270 86 L264 90 L262 88 L196 80 Z" fill="#d9dee5" stroke="#5b6472" stroke-width="2" stroke-linejoin="round"/>', 'Instrumento C'),
    'ins-mayo-recta': () => INS(anillos(false) + '<path d="M196 72 L292 76 Q296 80 292 82 L196 80 Z" fill="#e6eaef" stroke="#5b6472" stroke-width="2"/><path d="M196 80 L292 82 Q294 86 290 88 L196 90 Z" fill="#cfd5dd" stroke="#5b6472" stroke-width="2"/>', 'Instrumento D'),
    'ins-metzenbaum': () => INS(anillos(false, 196) + '<path d="M242 78 L276 77 Q296 75 304 70 Q304 75 300 79 L242 81 Z" fill="#e6eaef" stroke="#5b6472" stroke-width="1.5"/><path d="M242 81 L300 79 Q300 83 294 84 L242 84 Z" fill="#cfd5dd" stroke="#5b6472" stroke-width="1.5"/>', 'Instrumento E'),
    'ins-pinza-dientes': () => INS('<path d="M24 76 Q24 70 34 70 L276 72 L278 78 L40 80 Z" fill="#d9dee5" stroke="#5b6472" stroke-width="2"/><path d="M24 84 Q24 90 34 90 L276 88 L278 82 L40 80 Z" fill="#cfd5dd" stroke="#5b6472" stroke-width="2"/>' +
      '<path d="M70 72 L70 88 M80 72 L80 88 M90 72 L90 88 M100 72 L100 88" stroke="#8a929e" stroke-width="1.5"/>' +
      '<circle cx="262" cy="128" r="22" fill="#fff" stroke="#5b6472" stroke-width="1.5"/><path d="M244 122 L280 122 M246 134 L278 134 M258 122 L262 130 L266 122 M254 134 L258 126 L262 134 L266 126 L270 134" fill="none" stroke="#5b6472" stroke-width="2"/><path d="M276 80 L252 108" stroke="#5b6472" stroke-width="1" stroke-dasharray="3 3"/>', 'Instrumento F'),
    'ins-bisturi': () => INS('<rect x="24" y="72" width="190" height="16" rx="4" fill="#d9dee5" stroke="#5b6472" stroke-width="2"/>' +
      '<path d="M60 76 L60 84 M70 76 L70 84 M80 76 L80 84 M90 76 L90 84 M100 76 L100 84" stroke="#8a929e" stroke-width="1.5"/>' +
      '<path d="M214 74 L232 74 L232 86 L214 86 Z" fill="#b9c0ca" stroke="#5b6472" stroke-width="2"/>' +
      '<path d="M232 74 L262 72 Q286 74 290 84 Q272 90 232 86 Z" fill="#eef1f5" stroke="#5b6472" stroke-width="2"/>', 'Instrumento G'),
    cuerpo: zonas => {
      const Z = {
        cabeza: '<circle cx="80" cy="30" r="20"/>',
        'torax-ant': '<rect x="56" y="54" width="48" height="76" rx="8"/>',
        'brazo-d': '<rect x="34" y="56" width="18" height="84" rx="8"/>',
        'brazo-i': '<rect x="108" y="56" width="18" height="84" rx="8"/>',
        'pierna-d': '<rect x="56" y="136" width="22" height="104" rx="9"/>',
        'pierna-i': '<rect x="82" y="136" width="22" height="104" rx="9"/>'
      };
      const base = Object.keys(Z).map(k => Z[k].replace('/>', ' fill="var(--relleno)" stroke="var(--linea-fuerte)"/>')).join('');
      const q = (zonas || []).map(k => (Z[k] || '').replace('/>', ' fill="var(--mal)" opacity=".72"/>')).join('');
      return S('0 0 160 250', base + q, 'Esquema de la superficie quemada, vista anterior');
    }
  };
  /* Dónde ver una imagen real del hallazgo. Solo se muestra después de
     responder (si saliera antes, el pie de la figura daría la respuesta). */
  const verImagen = it => {
    const im = it.imagen && run && run.est.imagenes && run.est.imagenes[it.imagen];
    let h = '';
    if (im) h += '<figure class="ecoe-real"><img src="' + U.esc(im.src) + '" alt="' + U.esc(im.pie) + '" loading="lazy"><figcaption>' + U.esc(im.pie) + '<br><small>Fuente: ' + U.esc(im.fuente) + '</small></figcaption></figure>';
    if (it.ref) h += '<p class="ecoe-ref">📖 ' + md(it.ref).replace(/^<p>|<\/p>$/g, '') + '</p>';
    return h;
  };

  function figura(f) {
    if (!f) return '';
    if (typeof f === 'object' && f.cuerpo) return '<div class="ecoe-figura">' + FIG.cuerpo(f.cuerpo) + '</div>';
    return FIG[f] ? '<div class="ecoe-figura">' + FIG[f]() + '</div>' : '';
  }

  /* ------------------------------------------------- casos al azar
     Un caso puede ser una plantilla:
       vars:      { edad: { de: 18, a: 30, paso: 1 }, lugar: [ {...}, {...} ] }
                  (rango numérico o lista de la que se elige un valor)
       variantes: [ { id, peso, vars, consigna, titulo, perlas,
                      items:  { idItem: { campo: valor } },   ← reemplaza campos
                      res:    { idOpcion: resultado },         ← en «investigar»
                      clave:  { idOpcion: n }, inutil: { idOpcion: true },
                      quitar: [idOpcion o idItem] } ]
     Los textos llevan {{expresión}}: variables, + - * / y paréntesis.
     «ok» puede ser el texto de la alternativa en vez de su número. */
  const azar = n => Math.floor(Math.random() * n);
  function valorDe(d) {
    if (Array.isArray(d)) return d[azar(d.length)];
    if (d && typeof d === 'object' && typeof d.de === 'number') { const paso = d.paso || 1; return d.de + paso * azar(Math.floor((d.a - d.de) / paso) + 1); }
    return d;
  }
  function calcular(expr, V) {
    const tk = String(expr).match(/\d+(?:\.\d+)?|[A-Za-z_][\w.]*|[-+*/()]/g) || [];
    let i = 0;
    const prim = () => {
      const t = tk[i++];
      if (t === '(') { const v = suma(); i++; return v; }
      if (t === '-') return -prim();
      if (/^\d/.test(t)) return parseFloat(t);
      const v = t.split('.').reduce((o, k) => o == null ? o : o[k], V);
      if (v === undefined) throw new Error('Variable desconocida: ' + t);
      return v;
    };
    const prod = () => { let v = prim(); while (tk[i] === '*' || tk[i] === '/') { const op = tk[i++], w = prim(); v = op === '*' ? v * w : v / w; } return v; };
    const suma = () => { let v = prod(); while (tk[i] === '+' || tk[i] === '-') { const op = tk[i++], w = prod(); v = op === '+' ? v + w : v - w; } return v; };
    return suma();
  }
  function formatoNum(n) {
    if (typeof n !== 'number') return String(n);
    if (Math.abs(n) >= 100 || Number.isInteger(n)) { n = Math.round(n); return Math.abs(n) >= 10000 ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : String(n); }
    return String(Math.round(n * 10) / 10).replace('.', ',');
  }
  const interpolar = (o, V) => {
    if (typeof o === 'string') {
      const solo = o.match(/^\{\{([^}]+)\}\}$/);
      if (solo) { const v = calcular(solo[1], V); if (v && typeof v === 'object') return v; }
      return o.replace(/\{\{([^}]+)\}\}/g, (m, e) => formatoNum(calcular(e, V)));
    }
    if (Array.isArray(o)) return o.map(x => interpolar(x, V));
    if (o && typeof o === 'object') { const r = {}; Object.keys(o).forEach(k => { r[k] = interpolar(o[k], V); }); return r; }
    return o;
  };
  function instanciar(caso, varId) {
    const vs = caso.variantes || [];
    let v = null;
    if (vs.length) {
      v = varId ? vs.find(x => x.id === varId) : null;
      if (!v) { const tot = vs.reduce((a, x) => a + (x.peso || 1), 0); let r = Math.random() * tot; v = vs.find(x => (r -= (x.peso || 1)) < 0) || vs[0]; }
    }
    const defs = Object.assign({}, caso.vars || {}, (v && v.vars) || {});
    const V = {};
    Object.keys(defs).forEach(k => { V[k] = valorDe(defs[k]); });
    const c = JSON.parse(JSON.stringify(caso));
    delete c.variantes; delete c.vars;
    c.variante = v ? v.id : null;
    if (v) {
      ['consigna', 'titulo', 'perlas'].forEach(k => { if (v[k]) c[k] = v[k]; });
      const quitar = v.quitar || [];
      ['practica', 'evaluador'].forEach(f => {
        c[f] = (c[f] || []).filter(it => quitar.indexOf(it.id) < 0).map(it => {
          const x = Object.assign({}, it, (v.items || {})[it.id] || {});
          if (x.tipo === 'investigar') x.opciones = x.opciones.filter(o => quitar.indexOf(o.id) < 0).map(o => {
            const y = Object.assign({}, o);
            if (v.res && o.id in v.res) y.res = v.res[o.id];
            if (v.clave && o.id in v.clave) y.clave = v.clave[o.id];
            if (v.inutil && o.id in v.inutil) y.inutil = v.inutil[o.id];
            return y;
          });
          return x;
        });
      });
    }
    const out = interpolar(c, V);
    out.practica.concat(out.evaluador).forEach(it => {
      if (it.tipo === 'elegir' && typeof it.ok === 'string') it.ok = it.op.indexOf(it.ok);
      if (it.tipo === 'multi') it.ok = it.ok.map(k => typeof k === 'string' ? it.op.indexOf(k) : k);
    });
    return out;
  }

  /* --------------------------------------------------- preparar el caso */
  function prepararItem(it, fase) {
    const x = Object.assign({ fase }, it);
    if (it.tipo === 'emparejar' && it.elegir && it.elegir < it.pares.length) x.pares = barajar(it.pares).slice(0, it.elegir);
    if (it.tipo === 'elegir' || it.tipo === 'multi') x.orden = barajar(rango(it.op.length));
    if (it.tipo === 'ordenar') x.banco = barajar(it.pasos.concat(it.dis || []));
    if (it.tipo === 'emparejar') x.der = barajar(rango(x.pares.length));
    x.r = it.tipo === 'elegir' ? null : it.tipo === 'ordenar' ? [] : it.tipo === 'emparejar' ? x.pares.map(() => null) : new Set();
    x.visto = false;
    return x;
  }
  function elegirCaso(est, casoId) {
    if (casoId) { const c = est.casos.find(c => c.id === casoId); if (c) return c; }
    const ultimo = ((P().ecoe(est.id) || []).slice(-1)[0] || {}).caso || '';
    const pool = est.casos.length > 1 ? est.casos.filter(c => ultimo.split('/')[0] !== c.id) : est.casos;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* ------------------------------------------------------------ puntaje */
  function nota(it) {
    const r = it.r;
    switch (it.tipo) {
      case 'elegir': return r === it.ok ? 1 : 0;
      case 'multi': { let tp = 0, fp = 0; r.forEach(i => it.ok.indexOf(i) > -1 ? tp++ : fp++); return Math.max(0, (tp - fp) / it.ok.length); }
      case 'ordenar': {
        if (!r.length) return 0;
        const malos = r.filter(s => it.pasos.indexOf(s) < 0).length;
        return Math.max(0, (lcs(r.filter(s => it.pasos.indexOf(s) > -1), it.pasos) - malos * 0.5) / it.pasos.length);
      }
      case 'emparejar': return r.filter((d, i) => d === i).length / it.pares.length;
      case 'puertos': { const bien = Object.keys(it.bien); let tp = 0, fp = 0; r.forEach(id => bien.indexOf(id) > -1 ? tp++ : fp++); return Math.max(0, (tp - fp) / bien.length); }
      case 'investigar': {
        let tot = 0, hay = 0, inutil = 0;
        it.opciones.forEach(o => { if (o.clave) { tot += o.clave; if (r.has(o.id)) hay += o.clave; } if (o.inutil && r.has(o.id)) inutil++; });
        return Math.max(0, Math.min(1, hay / (tot || 1) - inutil * 0.1));
      }
      case 'leer': {
        if (!pedido(it.requiere)) return 0;
        const malas = it.filas.map((f, i) => f[2] ? i : -1).filter(i => i > -1);
        let tp = 0, fp = 0; r.forEach(i => malas.indexOf(i) > -1 ? tp++ : fp++);
        return Math.max(0, (tp - fp) / (malas.length || 1));
      }
    }
    return 0;
  }
  const respondido = it => it.tipo === 'elegir' ? it.r !== null : it.tipo === 'emparejar' ? it.r.some(x => x !== null) : (it.r.size || it.r.length || 0) > 0;
  function pedido(id) {
    if (!id) return true;
    return run.items.some(it => it.tipo === 'investigar' && it.r.has(id));
  }
  function costo(it, o) { return run.modo === 'ecoe' ? (o.seg || 0) : 0; }

  /* ------------------------------------------------------------ pintar */
  function pintarItem(it, i) {
    const n = run.items.filter(x => x.fase === it.fase).indexOf(it) + 1;
    const cerrado = run.fase === 'fin' || it.visto;
    let h = '<section class="tj ecoe-it" data-i="' + i + '"><p class="ecoe-it__n">' + (it.fase === 'p' ? 'Práctica' : 'Evaluador') + ' · ' + n +
      ' <span class="ecoe-it__v">' + fmt(it.v) + ' pt</span></p><div class="pre__t">' + md(it.q) + '</div>';
    if (it.hallazgo) h += '<div class="ecoe-hallazgo">' + md(it.hallazgo) + '</div>';
    const falta = it.requiere && !pedido(it.requiere);
    if (falta) {
      h += '<p class="nota ecoe-falta">No has pedido ese examen. Pídelo arriba para ver el resultado; si no lo pides, esta parte vale 0.</p>';
    } else {
      h += figura(it.figura) + cuerpoItem(it, i, cerrado);
    }
    if (run.modo === 'sim' && !falta) {
      if (it.visto) h += retro(it);
      else if (it.tipo !== 'investigar') h += '<div class="tira"><button class="btn btn--pri btn--sm" data-acc="comprobar" data-i="' + i + '">Comprobar</button></div>';
      else h += '<div class="tira"><button class="btn btn--sm" data-acc="comprobar" data-i="' + i + '">Ya pedí lo necesario</button></div>';
    }
    return h + '</section>';
  }

  function cuerpoItem(it, i, cerrado) {
    const dis = cerrado ? ' disabled' : '';
    const L = 'abcdefghij';
    switch (it.tipo) {
      case 'elegir': case 'multi': {
        const multi = it.tipo === 'multi';
        return (multi ? '<p class="nota">Puedes marcar varias.</p>' : '') + '<div class="ops">' + it.orden.map((k, j) => {
          const sel = multi ? it.r.has(k) : it.r === k;
          let cl = sel ? ' ecoe-sel' : '';
          if (cerrado && run.modo === 'sim') { const ok = multi ? it.ok.indexOf(k) > -1 : it.ok === k; cl = ok ? ' correcta' : sel ? ' elegida-mal' : ' apagada'; }
          return '<button class="op' + cl + '" data-acc="op" data-i="' + i + '" data-k="' + k + '" aria-pressed="' + sel + '"' + dis + '><span class="op__l">' + (multi ? (sel ? '✓' : '') : L[j]) + '</span><span class="op__t">' + U.esc(it.op[k]) + '</span></button>';
        }).join('') + '</div>';
      }
      case 'ordenar': {
        const usados = it.r;
        return '<ol class="ecoe-orden">' + (usados.length ? usados.map((s, j) => '<li><span>' + U.esc(s) + '</span>' + (cerrado ? '' : '<button class="btn btn--icono ecoe-quitar" data-acc="quitar" data-i="' + i + '" data-k="' + j + '" aria-label="Quitar este paso">×</button>') + '</li>').join('') : '<li class="ecoe-vacio">Toca los pasos de abajo en el orden en que los harías.</li>') + '</ol>' +
          (cerrado ? '' : '<div class="ecoe-banco">' + it.banco.map((s, j) => usados.indexOf(s) > -1 ? '' : '<button class="chip ecoe-paso" data-acc="paso" data-i="' + i + '" data-k="' + j + '">' + U.esc(s) + '</button>').join('') + '</div>');
      }
      case 'emparejar': {
        return '<div class="ecoe-pares">' + it.pares.map((p, j) => '<label class="ecoe-par"><span class="ecoe-par__a">' + U.esc(p[0]) + '</span><select data-acc="par" data-i="' + i + '" data-k="' + j + '"' + dis + '><option value="">Elige…</option>' +
          it.der.map(d => '<option value="' + d + '"' + (it.r[j] === d ? ' selected' : '') + '>' + U.esc(it.pares[d][1]) + '</option>').join('') + '</select></label>').join('') + '</div>';
      }
      case 'puertos': {
        const pts = it.pts.map(p => {
          const sel = it.r.has(p.id), bien = !!it.bien[p.id];
          let cl = sel ? 'ecoe-pto sel' : 'ecoe-pto';
          if (cerrado && run.modo === 'sim') cl += bien ? ' ok' : sel ? ' mal' : '';
          return '<g class="' + cl + '" data-acc="pto" data-i="' + i + '" data-k="' + p.id + '" tabindex="' + (cerrado ? -1 : 0) + '" role="button" aria-label="' + U.esc(p.n) + '" aria-pressed="' + sel + '"><circle cx="' + p.x + '" cy="' + p.y + '" r="17"/><circle cx="' + p.x + '" cy="' + p.y + '" r="5" class="ecoe-pto__c"/></g>';
        }).join('');
        return '<svg class="ecoe-abd" viewBox="0 0 400 400" role="group" aria-label="Abdomen visto de frente">' +
          '<path d="M90 60 Q200 30 310 60 Q340 200 320 380 L80 380 Q60 200 90 60 Z" class="ecoe-abd__piel"/>' +
          '<path d="M120 92 Q200 140 280 92" class="ecoe-abd__linea"/><path d="M200 70 L200 370" class="ecoe-abd__linea"/>' +
          '<circle cx="200" cy="250" r="6" class="ecoe-abd__ombligo"/><path d="M110 330 Q200 300 290 330" class="ecoe-abd__linea"/>' +
          '<text x="78" y="52" class="ecoe-abd__t">Derecha del paciente</text>' + pts + '</svg>' +
          '<p class="nota">Marcados: ' + (it.r.size ? Array.from(it.r).map(id => U.esc(it.pts.find(p => p.id === id).n)).join(' · ') : 'ninguno') + '</p>';
      }
      case 'investigar': {
        const cats = [];
        it.opciones.forEach(o => { if (cats.indexOf(o.cat) < 0) cats.push(o.cat); });
        return cats.map(c => '<h4 class="ecoe-cat">' + U.esc(c) + '</h4><div class="ecoe-inv">' + it.opciones.filter(o => o.cat === c).map(o => {
          const hecho = it.r.has(o.id);
          return '<div class="ecoe-inv__f' + (hecho ? ' hecho' : '') + '">' +
            (hecho ? '<p class="ecoe-inv__q">' + U.esc(o.t) + '</p><div class="ecoe-inv__r">' + resultado(o) + '</div>'
              : '<button class="btn btn--sm ecoe-inv__b" data-acc="pedir" data-i="' + i + '" data-k="' + U.esc(o.id) + '"' + dis + '>' + U.esc(o.t) +
                (run.modo === 'ecoe' && o.seg ? ' <span class="ecoe-seg">−' + o.seg + ' s</span>' : '') + '</button>') + '</div>';
        }).join('') + '</div>').join('');
      }
      case 'leer': {
        return '<p class="nota">Toca los valores que estén alterados.</p><table class="ecoe-lab"><tbody>' + it.filas.map((f, j) => {
          const sel = it.r.has(j);
          let cl = sel ? 'sel' : '';
          if (cerrado && run.modo === 'sim') cl = f[2] ? (sel ? 'ok' : 'falto') : (sel ? 'mal' : '');
          return '<tr class="' + cl + '"><th scope="row">' + U.esc(f[0]) + '</th><td><button class="ecoe-lab__v" data-acc="lab" data-i="' + i + '" data-k="' + j + '" aria-pressed="' + sel + '"' + dis + '>' + U.esc(f[1]) + '</button></td>' +
            (cerrado && run.modo === 'sim' && f[2] ? '<td class="ecoe-lab__n">' + U.esc(f[2]) + '</td>' : '<td></td>') + '</tr>';
        }).join('') + '</tbody></table>';
      }
    }
    return '';
  }

  function resultado(o) {
    const r = o.res;
    if (r == null) return '';
    if (typeof r === 'string') return md(r);
    let h = '';
    if (r.fig) h += figura(r.fig);
    if (r.lab) h += '<table class="ecoe-lab ecoe-lab--s"><tbody>' + r.lab.map(f => '<tr><th scope="row">' + U.esc(f[0]) + '</th><td>' + U.esc(f[1]) + '</td></tr>').join('') + '</tbody></table>';
    if (r.texto) h += md(r.texto);
    return h;
  }

  /* respuesta correcta en palabras */
  function correcta(it) {
    switch (it.tipo) {
      case 'elegir': return U.esc(it.op[it.ok]);
      case 'multi': return it.ok.map(k => U.esc(it.op[k])).join(' · ');
      case 'ordenar': return '<ol>' + it.pasos.map(s => '<li>' + U.esc(s) + '</li>').join('') + '</ol>';
      case 'emparejar': return '<ul>' + it.pares.map(p => '<li><b>' + U.esc(p[0]) + '</b>: ' + U.esc(p[1]) + '</li>').join('') + '</ul>';
      case 'puertos': return '<ul>' + Object.keys(it.bien).map(id => '<li>' + U.esc(it.pts.find(p => p.id === id).n) + ' (' + U.esc(it.bien[id]) + ')</li>').join('') + '</ul>';
      case 'investigar': return it.opciones.filter(o => o.clave).map(o => U.esc(o.t)).join(' · ');
      case 'leer': return it.filas.filter(f => f[2]).map(f => '<b>' + U.esc(f[0]) + ' ' + U.esc(f[1]) + '</b>: ' + U.esc(f[2])).join('<br>');
    }
    return '';
  }
  function tuya(it) {
    if (!respondido(it)) return '<i>Sin responder</i>';
    switch (it.tipo) {
      case 'elegir': return U.esc(it.op[it.r]);
      case 'multi': return Array.from(it.r).map(k => U.esc(it.op[k])).join(' · ');
      case 'ordenar': return '<ol>' + it.r.map(s => '<li' + (it.pasos.indexOf(s) < 0 ? ' class="ecoe-malo"' : '') + '>' + U.esc(s) + '</li>').join('') + '</ol>';
      case 'emparejar': return '<ul>' + it.pares.map((p, j) => '<li>' + U.esc(p[0]) + ': ' + (it.r[j] === null ? '—' : U.esc(it.pares[it.r[j]][1])) + (it.r[j] === j ? ' ✓' : ' ✗') + '</li>').join('') + '</ul>';
      case 'puertos': return Array.from(it.r).map(id => U.esc(it.pts.find(p => p.id === id).n)).join(' · ');
      case 'investigar': return Array.from(it.r).map(id => { const o = it.opciones.find(x => x.id === id); return U.esc(o.t) + (o.inutil ? ' <span class="eti eti--bad">no aportaba</span>' : ''); }).join(' · ');
      case 'leer': return Array.from(it.r).map(j => U.esc(it.filas[j][0] + ' ' + it.filas[j][1])).join(' · ');
    }
    return '';
  }
  function faltantes(it) {
    if (it.tipo !== 'ordenar' || !it.si_falta) return '';
    const f = it.pasos.map((s, j) => it.r.indexOf(s) < 0 && it.si_falta[j] ? '<li><b>' + U.esc(s) + '</b>: ' + md(it.si_falta[j]) + '</li>' : '').join('');
    return f ? '<p class="fb__h">Lo que pasa si te saltas un paso</p><ul>' + f + '</ul>' : '';
  }
  function retro(it) {
    const n = nota(it);
    const t = n >= .99 ? 'Correcto' : n > 0 ? 'A medias' : 'Incorrecto';
    return '<div class="fb ' + (n >= .99 ? 'fb--ok' : 'fb--bad') + '"><p class="fb__t">' + t + '</p>' +
      (n < .99 ? '<p class="fb__h">Lo esperado</p><div>' + correcta(it) + '</div>' : '') + faltantes(it) + (it.por ? '<p class="fb__h">Por qué</p><div>' + md(it.por) + '</div>' : '') + verImagen(it) + '</div>';
  }

  function pantalla() {
    const est = run.est, c = run.caso;
    const enFase = run.items.map((it, i) => ({ it, i })).filter(x => x.it.fase === run.fase);
    let h = '<div class="ecoe">';
    if (run.modo === 'ecoe') h += '<div class="ecoe-reloj" id="ecoeReloj" role="timer" aria-live="off"><span class="ecoe-reloj__f">' + (run.fase === 'p' ? 'Práctica' : 'Evaluador') + '</span><b id="ecoeT">' + mmss(restante()) + '</b><span class="ecoe-reloj__b"><i id="ecoeBarra"></i></span></div>';
    h += '<header class="cab-pag cab-pag--min"><div class="cab-pag__t"><p class="cab-pag__sup">' + U.esc(est.nombre) + ' · ' + (run.modo === 'ecoe' ? 'ECOE' : 'Simulación') + '</p><h1>' + U.esc(c.titulo) + '</h1></div></header>';
    h += '<div class="tj ecoe-consigna"><p class="ecoe-it__n">Consigna</p>' + md(c.consigna) + '</div>';
    if (run.fase === 'e') h += '<p class="nota ecoe-aviso">' + (run.modo === 'ecoe' ? 'El evaluador te pregunta. Tienes 2 minutos; lo que no respondas vale 0.' : 'Ahora, las preguntas del evaluador.') + '</p>';
    h += enFase.map(x => pintarItem(x.it, x.i)).join('');
    h += '<div class="tira tira--fin">' + (run.fase === 'p'
      ? '<button class="btn btn--pri" data-acc="fase">' + (run.modo === 'ecoe' ? 'Terminé: pasar al evaluador' : 'Seguir con el evaluador') + '</button>'
      : '<button class="btn btn--pri" data-acc="terminar">Terminar y ver mi evaluación</button>') + '</div></div>';
    return h;
  }

  function hoja() {
    const its = run.items;
    const tot = its.reduce((a, it) => a + it.v, 0);
    const pts = its.reduce((a, it) => a + it.v * nota(it), 0);
    const n20 = redondea(pts / (tot || 1) * 20);
    const c = run.caso;
    let h = '<div class="ecoe"><header class="cab-pag cab-pag--min"><div class="cab-pag__t"><p class="cab-pag__sup">' + U.esc(run.est.nombre) + ' · ' + (run.modo === 'ecoe' ? 'ECOE' : 'Simulación') + '</p><h1>Hoja de evaluación</h1><p class="nota">' + U.esc(c.titulo) + '</p></div></header>';
    h += '<div class="tj ecoe-nota"><p class="ecoe-nota__n ' + (n20 >= 14 ? 'ok' : n20 >= 11 ? 'med' : 'mal') + '">' + fmt(n20) + '<small>/20</small></p><p class="nota">' +
      (n20 >= 14 ? 'Aprobada con margen.' : n20 >= 11 ? 'Aprobada, pero justa: repasa lo que está en rojo.' : 'Desaprobada: repasa lo que está en rojo y vuelve a intentarlo.') +
      (run.modo === 'ecoe' ? ' Usaste ' + mmss(run.usado) + ' de 5:00.' : '') + '</p></div>';
    h += its.map(it => {
      const n = nota(it), cl = n >= .99 ? 'ok' : n > 0 ? 'med' : 'mal';
      return '<section class="tj ecoe-fila ecoe-fila--' + cl + '"><p class="ecoe-it__n">' + (it.fase === 'p' ? 'Práctica' : 'Evaluador') + ' <span class="ecoe-it__v">' + fmt(redondea(it.v * n * 10) / 10) + ' / ' + fmt(it.v) + ' pt</span></p>' +
        '<div class="pre__t">' + md(it.q) + '</div>' +
        (n < .99 ? '<p class="fb__h">Tu respuesta</p><div>' + tuya(it) + '</div><p class="fb__h">Lo esperado</p><div>' + correcta(it) + '</div>' : '<p class="ecoe-bien">✓ ' + (it.tipo === 'investigar' ? 'Pediste lo necesario' : 'Correcto') + '</p>') +
        faltantes(it) + (it.por ? '<details class="ecoe-por"' + (n < .99 ? ' open' : '') + '><summary>Por qué</summary>' + md(it.por) + verImagen(it) + '</details>' : verImagen(it)) + '</section>';
    }).join('');
    if (c.perlas && c.perlas.length) h += '<div class="tj"><h3>Para el examen</h3><ul>' + c.perlas.map(p => '<li>' + md(p) + '</li>').join('') + '</ul></div>';
    if (c.fuentes && c.fuentes.length) h += '<p class="nota">Fuente: ' + c.fuentes.map(U.esc).join(' · ') + '.</p>';
    h += '<div class="tira tira--fin"><a class="btn" href="' + rutaPortada(run.est) + '">Otras estaciones</a><button class="btn btn--pri" data-acc="otra">Otro caso</button></div></div>';
    return { h, n20 };
  }

  /* -------------------------------------------------------------- reloj */
  function restante() {
    if (!run || run.modo !== 'ecoe') return 0;
    const lim = run.fase === 'p' ? T_PRAC : T_EVAL;
    return lim - (Date.now() - run.t0) / 1000 - run.gasto;
  }
  function tic() {
    if (!run || run.fase === 'fin') return parar();
    const r = restante(), lim = run.fase === 'p' ? T_PRAC : T_EVAL;
    const t = document.getElementById('ecoeT'), b = document.getElementById('ecoeBarra'), z = document.getElementById('ecoeReloj');
    if (t) t.textContent = mmss(r);
    if (b) b.style.width = Math.max(0, r / lim * 100) + '%';
    if (z) z.classList.toggle('poco', r <= 30);
    if (r <= 0) { if (run.fase === 'p') cambiarFase(true); else terminar(true); }
  }
  function parar() { if (reloj) { clearInterval(reloj); reloj = null; } }

  /* ------------------------------------------------------------ acciones */
  let $z = null;
  function repintar(conservarScroll) {
    const y = global.scrollY;
    $z.innerHTML = pantalla();
    if (conservarScroll) global.scrollTo(0, y); else global.scrollTo(0, 0);
  }
  function repintarItem(i) {
    const el = $z.querySelector('.ecoe-it[data-i="' + i + '"]');
    if (!el) return;
    const tmp = document.createElement('div'); tmp.innerHTML = pintarItem(run.items[i], i);
    el.replaceWith(tmp.firstChild);
  }
  function cambiarFase(porTiempo) {
    run.usado += run.modo === 'ecoe' ? Math.min(T_PRAC, T_PRAC - restante()) : 0;
    run.fase = 'e'; run.t0 = Date.now(); run.gasto = 0;
    repintar(false);
    if (porTiempo) avisar('Se acabaron los 3 minutos. Pasa con el evaluador.');
  }
  function terminar(porTiempo) {
    if (run.modo === 'ecoe') run.usado += Math.min(T_EVAL, T_EVAL - restante());
    run.fase = 'fin'; parar();
    const r = hoja();
    try {
      P().guardarEcoe({ id: 'ecoe-' + Date.now().toString(36), estacion: run.est.id, caso: run.caso.id + (run.caso.variante ? '/' + run.caso.variante : ''), modo: run.modo, fecha: new Date().toISOString(), nota: r.n20, segundos: Math.round(run.usado) });
    } catch (e) {}
    $z.innerHTML = r.h; global.scrollTo(0, 0);
    if (porTiempo) avisar('Tiempo. Esta es tu hoja de evaluación.');
  }
  function avisar(t) { const d = document.createElement('p'); d.className = 'ecoe-tiempo'; d.setAttribute('role', 'status'); d.textContent = t; $z.prepend(d); }

  function alClic(e) {
    const b = e.target.closest('[data-acc]');
    if (!b || !$z.contains(b) || b.disabled || b.tagName === 'SELECT') return;
    const acc = b.dataset.acc, i = +b.dataset.i, it = run.items[i], k = b.dataset.k;
    if (acc === 'fase') return cambiarFase(false);
    if (acc === 'terminar') {
      const sin = run.items.filter(x => x.fase === 'e' && !respondido(x)).length;
      if (sin && run.modo === 'ecoe' && !global.confirm('Te faltan ' + sin + ' preguntas y valen 0. ¿Terminar igual?')) return;
      return terminar(false);
    }
    if (acc === 'otra') { const ruta = '#/ecoe/' + run.est.id + '/' + run.modo; if (location.hash === ruta) iniciar($z, run.est.id, run.modo); else location.hash = ruta; return; }
    if (!it || it.visto || run.fase === 'fin') return;
    switch (acc) {
      case 'op': {
        const n = +k;
        if (it.tipo === 'multi') { it.r.has(n) ? it.r.delete(n) : it.r.add(n); } else it.r = n;
        break;
      }
      case 'paso': it.r.push(it.banco[+k]); break;
      case 'quitar': it.r.splice(+k, 1); break;
      case 'pto': it.r.has(k) ? it.r.delete(k) : it.r.add(k); break;
      case 'lab': { const n = +k; it.r.has(n) ? it.r.delete(n) : it.r.add(n); break; }
      case 'pedir': {
        const o = it.opciones.find(x => x.id === k); if (!o || it.r.has(k)) return;
        it.r.add(k); run.gasto += costo(it, o);
        repintarItem(i);
        run.items.forEach((x, j) => { if (x.requiere === k) repintarItem(j); });
        if (run.modo === 'ecoe') tic();
        return;
      }
      case 'comprobar': it.visto = true; break;
      default: return;
    }
    repintarItem(i);
  }
  function alCambiar(e) {
    const s = e.target.closest('select[data-acc="par"]');
    if (!s || !run || run.fase === 'fin') return;
    const it = run.items[+s.dataset.i]; if (!it || it.visto) return;
    it.r[+s.dataset.k] = s.value === '' ? null : +s.value;
  }
  function alTecla(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('g[data-acc]')) { e.preventDefault(); alClic(e); }
  }

  /* --------------------------------------------------------------- API */
  function iniciar(zona, estId, modo, casoId, varId) {
    parar();
    $z = zona;
    const est = MIRU.estacionEcoe(estId);
    if (!est || !est.casos.length) { zona.innerHTML = '<div class="tj"><p>No encontré esa estación.</p><a class="btn" href="#/ecoe">Volver al ECOE</a></div>'; return; }
    modo = modo === 'sim' ? 'sim' : 'ecoe';
    const base = elegirCaso(est, casoId);
    const ultimo = ((P().ecoe(est.id) || []).slice(-1)[0] || {}).caso || '';
    let caso = instanciar(base, varId);
    if (!varId && caso.variante && (base.variantes || []).length > 1 && ultimo === base.id + '/' + caso.variante) caso = instanciar(base);
    run = { est, caso, modo, fase: 'p', t0: Date.now(), gasto: 0, usado: 0, items: [] };
    run.items = (caso.practica || []).map(it => prepararItem(it, 'p')).concat((caso.evaluador || []).map(it => prepararItem(it, 'e')));
    repintar(false);
    if (!zona._ecoe) {
      zona.addEventListener('click', alClic);
      zona.addEventListener('change', alCambiar);
      zona.addEventListener('keydown', alTecla);
      zona._ecoe = true;
    }
    if (modo === 'ecoe') reloj = setInterval(tic, 250);
  }

  /* Dos ECOE separados: Generalidades (#/ecoe) y Especialidades
     (#/ecoe/especialidades). Cada estación dice el suyo con «bloque». */
  const esEsp = e => e && e.bloque === 'esp';
  const rutaPortada = e => esEsp(e) ? '#/ecoe/especialidades' : '#/ecoe';
  const nombreEcoe = e => esEsp(e) ? 'ECOE Especialidades' : 'ECOE Generalidades';

  function portada(bloque) {
    const esp = bloque === 'esp';
    const ests = MIRU.estacionesEcoe().filter(e => esEsp(e) === esp);
    let h = '<header class="cab-pag"><div class="cab-pag__t"><h1>' + (esp ? 'ECOE Especialidades' : 'ECOE Generalidades') + '</h1><p class="nota">Estaciones de ' + (esp ? 'Anestesiología, Oncología, Cirugía pediátrica y Traumatología' : 'Generalidades') + ' con caso al azar. <b>ECOE</b>: 3 minutos para hacer y 2 para las preguntas del evaluador, sin ver las respuestas hasta el final. <b>Simulación</b>: sin reloj y con la respuesta al momento.</p></div></header>';
    if (!ests.length) return h + '<div class="tj"><p>Las estaciones se abren cuando se carga el contenido del curso.</p></div>';
    const grupos = [];
    ests.forEach(e => { if (grupos.indexOf(e.grupo) < 0) grupos.push(e.grupo); });
    grupos.forEach(g => {
      h += '<h2 class="titulo-grande ecoe-grupo">' + U.esc(g) + '</h2><div class="rejilla">';
      ests.filter(e => e.grupo === g).forEach(e => {
        const hist = (P().ecoe(e.id) || []).filter(x => x.modo === 'ecoe');
        const mejor = hist.length ? Math.max.apply(null, hist.map(x => x.nota)) : null;
        h += '<div class="tj ecoe-est"><h3>' + U.esc(e.nombre) + '</h3><p class="nota">' + U.esc(e.resumen || '') + '</p>' +
          '<p class="ecoe-est__m">' + (() => { const n = e.casos.reduce((a, c) => a + Math.max(1, (c.variantes || []).length), 0); return n + (n === 1 ? ' caso' : ' casos') + (e.casos.some(c => c.vars || c.variantes) ? ' con datos al azar' : ''); })() + (mejor !== null ? ' · tu mejor ECOE: <b>' + fmt(mejor) + '/20</b>' : '') + '</p>' +
          '<div class="tira"><a class="btn btn--pri btn--sm" href="#/ecoe/' + U.esc(e.id) + '/ecoe">ECOE · 5 min</a><a class="btn btn--sm" href="#/ecoe/' + U.esc(e.id) + '/sim">Simulación</a></div>' +
          (MIRU.guias ? MIRU.guias.enlazadas('ecoe', e.id).map(g => '<p class="ecoe-est__g"><a href="#/guias/' + g.id + '">Guía paso a paso: ' + U.esc(g.titulo) + '</a></p>').join('') : '') + '</div>';
      });
      h += '</div>';
    });
    return h;
  }

  MIRU.ecoe = {
    portada,
    iniciar,
    rutaPortada,
    nombreEcoe,
    detener() { parar(); run = null; },
    instanciar,
    _actual: () => run,
    _nota: nota            // para las pruebas
  };
})(window);
