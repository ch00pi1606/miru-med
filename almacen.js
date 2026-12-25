/* =========================================================================
   miru · ALMACÉN — persistencia intercambiable
   'local'     El progreso vive solo en este navegador (por perfil).
   'supabase'  Además se sincroniza con Supabase. Hay dos formas de entrar:
     · ALUMNO: número miru + código de 5 minutos (inicio de sesión único).
       El dispositivo crea una sesión anónima de Supabase y, al canjear el
       código, queda ligado al alumno. Un dispositivo a la vez.
     · ADMINISTRADORA: usuario (correo) y contraseña de Supabase Auth.
   Sin librerías: llamadas fetch a /auth/v1 y /rest/v1/rpc.
   En este archivo nunca hay contraseñas ni la clave service_role.
   ========================================================================= */
(function (global) {
  'use strict';
  const MIRU = global.MIRU;
  const CFG = global.MIRU_CONFIG || {};
  const SB = CFG.supabase || {};
  const PRE = 'miru.v1.';
  const K = {
    sesion: PRE + 'sesion',          // sesión anónima del dispositivo del alumno
    admin: PRE + 'sesionAdmin',      // sesión de la administradora
    cuenta: PRE + 'cuenta',          // alumno ligado a este dispositivo
    vinculos: PRE + 'vinculos',      // alumnoId → perfil local
    ultimoNumero: PRE + 'ultimoNumero',
    reloj: PRE + 'relojMax'          // la hora más avanzada que vio este dispositivo
  };
  const CURSO = CFG.curso || 'cir1';
  // Días que un alumno puede estudiar sin internet antes de que miru pida
  // conectarse una vez para comprobar su acceso.
  const DIAS_SIN_RED = 10;
  // Si el reloj del celular retrocede más que esto, miru pide conexión:
  // así nadie estira su plan cambiando la fecha.
  const RELOJ_TOLERANCIA_MS = 60 * 60 * 1000;
  const LATIDO_MS = 5 * 60 * 1000;
  const REVISAR_VENCE_MS = 60 * 1000;   // cada minuto: ¿pasó la medianoche del último día?
  const SIN_RED = 'sin_red', SIN_SESION = 'sin_sesion';

  const P = () => MIRU.progreso;
  function leer(k) { try { const s = global.localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function escribir(k, v) {
    try { if (v == null) global.localStorage.removeItem(k); else global.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalizar = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const b64aBuffer = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

  class ErrorMiru extends Error {
    constructor(mensaje, codigo, estado) { super(mensaje); this.codigo = codigo || ''; this.estado = estado || 0; }
  }

  /* ================================================ planes de acceso
     Las mismas reglas que privado.plan_hasta() en miru.sql. Aquí solo
     sirven para mostrar fechas; la que vale es la que guarda el servidor. */
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const deIso = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const PLANES = MIRU.planes = {
    lista: ['prueba', 'mensual', 'semestral', 'cortesia'],
    nombre: p => ({ prueba: 'Prueba', mensual: 'Mensual', semestral: 'Semestral', cortesia: 'Cortesía', pago: 'Mensual' }[p] || p || '—'),
    detalle: p => ({ prueba: '7 días desde que active su dispositivo', mensual: '1 mes', semestral: '16 semanas', cortesia: 'fecha a mano' }[p] || ''),
    hoy: () => iso(new Date()),
    /** Último día de acceso de un plan que empieza el día «desde» (incluido). */
    hasta(plan, desde) {
      const d = deIso(desde || PLANES.hoy());
      if (plan === 'prueba') d.setDate(d.getDate() + 6);
      else if (plan === 'mensual' || plan === 'pago') {
        const dia = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1);
        d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
        d.setDate(d.getDate() - 1);
      } else if (plan === 'semestral') d.setDate(d.getDate() + 16 * 7 - 1);
      else return null;
      return iso(d);
    },
    /** Inicio del periodo que se paga hoy: el día siguiente al fin si sigue vigente. */
    inicioRenovacion(hastaActual, pendiente) {
      const hoy = PLANES.hoy();
      if (!hastaActual || pendiente || hastaActual < hoy) return hoy;
      const d = deIso(hastaActual); d.setDate(d.getDate() + 1); return iso(d);
    },
    /** Días que faltan para el último día (0 = vence hoy; negativo = venció). */
    dias: hasta => Math.round((deIso(hasta) - deIso(PLANES.hoy())) / 864e5)
  };

  /* =================================================== cliente de Supabase */
  const base = () => String(SB.url || '').replace(/\/+$/, '');
  const clavePublica = () => SB.clavePublica || SB.anonKey || '';
  const configurado = () => /^https?:\/\/[^/]+/.test(base()) && !!clavePublica();

  function traducir(msg, codigo) {
    const m = String(msg || '');
    if (codigo === 'invalid_credentials' || /invalid login credentials/i.test(m)) return 'Usuario o contraseña incorrectos.';
    if (codigo === 'anonymous_provider_disabled' || /anonymous sign-ins are disabled/i.test(m)) return 'El servidor todavía no permite activar dispositivos: falta encender «Anonymous sign-ins» en Supabase.';
    if (codigo === 'email_not_confirmed' || /email not confirmed/i.test(m)) return 'Ese usuario aún no está confirmado en Supabase.';
    if (/rate limit|too many/i.test(m) || /rate_limit/.test(codigo)) return 'Demasiados intentos seguidos. Espera unos minutos.';
    if (/signups? not allowed|signup.*disabled/i.test(m)) return 'El servidor no permite crear sesiones nuevas: deja encendido «Allow new users to sign up» en Supabase.';
    return m || 'Error del servidor.';
  }

  /** POST a Supabase. La clave pública va en «apikey»; el token del usuario, en Authorization. */
  async function pedir(ruta, cuerpo, token, ms, metodo) {
    const ctl = global.AbortController ? new AbortController() : null;
    const reloj = ctl ? setTimeout(() => ctl.abort(), ms || 15000) : null;
    let res;
    try {
      const h = { apikey: clavePublica(), 'Content-Type': 'application/json' };
      if (token) h.Authorization = 'Bearer ' + token;
      const m = metodo || 'POST';
      res = await fetch(base() + ruta, { method: m, headers: h, body: m === 'GET' || m === 'DELETE' ? undefined : JSON.stringify(cuerpo || {}), cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    } catch (e) {
      throw new ErrorMiru('Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.', SIN_RED);
    } finally { if (reloj) clearTimeout(reloj); }
    const txt = await res.text();
    let datos = null;
    try { datos = txt ? JSON.parse(txt) : null; } catch (e) { datos = txt; }
    if (!res.ok) {
      const d = datos && typeof datos === 'object' ? datos : {};
      const cod = d.error_code || d.code || '';
      throw new ErrorMiru(traducir(d.message || d.msg || d.error_description || d.error || ('Error ' + res.status), cod), cod, res.status);
    }
    return datos;
  }

  function guardarSesion(cual, s, extra) {
    if (!s) { escribir(K[cual], null); return; }
    const previa = leer(K[cual]) || {};
    escribir(K[cual], Object.assign({}, previa.extra ? { extra: previa.extra } : {}, extra ? { extra } : {}, {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
      user: s.user ? { id: s.user.id, email: s.user.email || null, is_anonymous: !!s.user.is_anonymous } : (previa.user || null)
    }));
  }

  function conCandado(nombre, fn) {
    if (global.navigator && navigator.locks && navigator.locks.request) return navigator.locks.request(nombre, fn);
    return fn();
  }

  /** Token de acceso vigente; lo renueva si vence en menos de 90 s. */
  async function token(cual, forzar) {
    const s = leer(K[cual]);
    if (!s) throw new ErrorMiru('No hay sesión.', SIN_SESION);
    if (!forzar && s.expires_at - Date.now() / 1000 > 90) return s.access_token;
    return conCandado('miru-auth-' + cual, async () => {
      const s2 = leer(K[cual]);
      if (!s2) throw new ErrorMiru('No hay sesión.', SIN_SESION);
      // Otra pestaña ya la renovó
      if (s2.refresh_token !== s.refresh_token && s2.expires_at - Date.now() / 1000 > 90) return s2.access_token;
      try {
        const r = await pedir('/auth/v1/token?grant_type=refresh_token', { refresh_token: s2.refresh_token });
        guardarSesion(cual, r);
        return r.access_token;
      } catch (e) {
        if (e.codigo !== SIN_RED && e.estado >= 400 && e.estado < 500) {
          escribir(K[cual], null);
          throw new ErrorMiru('La sesión se cerró en el servidor.', SIN_SESION, e.estado);
        }
        throw e;
      }
    });
  }

  async function rpc(cual, fn, args) {
    let tk = await token(cual);
    try { return await pedir('/rest/v1/rpc/' + fn, args || {}, tk); }
    catch (e) {
      if (e.estado !== 401) throw e;
      tk = await token(cual, true);
      return pedir('/rest/v1/rpc/' + fn, args || {}, tk);
    }
  }

  function etiquetaDispositivo() {
    const ua = (global.navigator && navigator.userAgent) || '';
    const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Dispositivo';
    const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
      : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
    return so + ' · ' + nav;
  }

  /* ============================================================== API */
  const A = MIRU.almacen = {
    modo: CFG.modo || 'local',
    estado: 'local',
    error: '',
    ErrorMiru,
    configurado,
    cuenta: () => leer(K.cuenta),
    esAdmin: () => A.modo === 'supabase' && !!leer(K.admin),
    adminInfo() { const s = leer(K.admin); return s ? { email: (s.user && s.user.email) || '', nombre: (s.extra && s.extra.nombre) || '' } : null; },
    rpcAdmin: (fn, args) => rpc('admin', fn, args),
    etiquetaDispositivo
  };

  /* ------------------------------------------------- alumno: activación */
  async function asegurarSesionAnonima() {
    if (leer(K.sesion)) return;
    const r = await pedir('/auth/v1/signup', { data: {} });
    if (!r || !r.access_token) throw new ErrorMiru('No se pudo crear la sesión de este dispositivo.');
    guardarSesion('sesion', r);
  }

  /** Canjea número miru + código de 5 minutos. Devuelve la llave cruda del
      contenido (o null si el contenido no está cifrado). */
  A.activarCodigo = async function (numero, codigo, idLlave, terminos) {
    if (!configurado()) throw new ErrorMiru('Falta configurar Supabase en config.js (url y clave pública).');
    if (!/\d/.test(String(numero || ''))) throw new ErrorMiru('Escribe tu número miru (por ejemplo, MIRU-0001).');
    if (normalizar(codigo).length !== 6) throw new ErrorMiru('El código tiene 6 caracteres (por ejemplo, ABC-123).');
    if (!terminos) throw new ErrorMiru('Para activar miru, marca que aceptas los términos de uso.');
    await asegurarSesionAnonima();
    const args = { p_numero: String(numero), p_codigo: String(codigo), p_etiqueta: etiquetaDispositivo(), p_terminos: true };
    let r;
    try { r = await rpc('sesion', 'canjear_codigo', args); }
    catch (e) {
      if (e.codigo !== SIN_SESION) throw e;
      await asegurarSesionAnonima();
      r = await rpc('sesion', 'canjear_codigo', args);
    }
    if (!r || !r.ok) throw new ErrorMiru((r && r.error) || 'No se pudo activar.');
    escribir(K.ultimoNumero, r.alumno.codigo);
    const cursos = r.cursos || [];
    escribir(K.cuenta, {
      alumnoId: r.alumno.id, numero: r.alumno.numero, codigo: r.alumno.codigo, nombre: r.alumno.nombre,
      dispositivo: r.dispositivo, activado: Date.now(), ultimoOk: Date.now(), version: null,
      cursos: cursos.map(x => ({ curso: x.curso, hasta: x.hasta, plan: x.plan, id_llave: x.id_llave }))
    });
    return llaveDe(cursos, idLlave, true);
  };

  function llaveDe(cursos, idLlave, lanzar) {
    const c = (cursos || []).find(x => x.curso === CURSO);
    if (!c) {
      if (!lanzar) return null;
      throw new ErrorMiru('Tu dispositivo ya quedó activado, pero Cirugía I no está habilitado en tu cuenta (o venció). Pide a la administradora que lo habilite y vuelve a abrir miru: no necesitarás otro código.');
    }
    if (!idLlave) return null;     // contenido abierto: no hace falta llave
    if (!c.llave || c.id_llave !== idLlave) {
      if (!lanzar) return null;
      throw new ErrorMiru('Tu dispositivo ya quedó activado, pero esta publicación usa otra llave. Avísale a la administradora (debe cargar llave-supabase.sql) y vuelve a abrir miru: no necesitarás otro código.');
    }
    return b64aBuffer(c.llave);
  }

  /** Al abrir: si el dispositivo ya está ligado (o hay sesión de
      administradora), pide la llave al servidor sin pedir código. */
  A.recuperarLlave = async function (idLlave) {
    if (A.modo !== 'supabase' || !configurado()) return null;
    const la = await llaveAdmin();
    if (la && la.id_llave === idLlave) return b64aBuffer(la.llave);
    if (leer(K.cuenta)) {
      try {
        const cuenta = leer(K.cuenta);
        const r = await rpc('sesion', 'latido', { p_dispositivo: cuenta.dispositivo });
        if (!r.activo) { olvidarCuenta(); return null; }
        guardarAccesos(r);
        // Dispositivo bien, pero el acceso venció: no se pide código, se avisa
        if (!(r.cursos || []).some(x => x.curso === CURSO)) return pantallaVencido(accesoLocal(), false);
        return llaveDe(r.cursos, idLlave, false);
      } catch (e) {
        if (e.codigo === SIN_SESION) { olvidarCuenta(); return null; }
        // Sin red y sin llave guardada: si según este dispositivo ya venció, se dice
        if (vencioLocal()) return pantallaVencido(accesoLocal(), true);
        return null;
      }
    }
    return null;
  };

  /** Llave de la administradora, o null. Siempre la confirma el servidor (con
      la verificación en dos pasos): no basta con lo guardado en el navegador. */
  async function llaveAdmin() {
    if (!leer(K.admin)) return null;
    try { const r = await rpc('admin', 'admin_llave', { p_curso: CURSO }); return r && r.ok ? r : null; }
    catch (e) { if (e.codigo === SIN_SESION || e.estado === 403) escribir(K.admin, null); return null; }
  }
  /* La cuenta de alumno de este navegador venció, pero hay una sesión de
     administradora confirmada: miru sigue abierto y no se sincroniza. */
  let soloAdmin = false;
  async function sigueComoAdmin() {
    if (!(await llaveAdmin())) return false;
    soloAdmin = true;
    clearTimeout(tSync); clearInterval(tLatido); clearInterval(tVence);
    A.estado = 'admin'; avisar();
    return true;
  }

  function olvidarCuenta() { escribir(K.cuenta, null); escribir(K.sesion, null); }

  /* ------------------------------------------------- administradora */
  /* Verificación en dos pasos (app autenticadora, TOTP de Supabase).
     1. entrarAdmin: correo y contraseña → sesión «aal1», que el servidor no
        acepta para nada de administradora. Se guarda solo en memoria.
     2. Si ya enlazó su app: se pide el código de 6 dígitos.
        Si no: se enlaza (código QR o clave para escribir a mano) y se pide
        el primer código.
     3. verificarAdmin: con el código correcto Supabase da una sesión «aal2»;
        recién entonces se guarda y se pide la llave del contenido. */
  let pendienteAdmin = null;   // { sesion, factorId, enlazar }

  async function soltarPendiente() {
    const p = pendienteAdmin; pendienteAdmin = null;
    if (p) { try { await pedir('/auth/v1/logout?scope=local', {}, p.sesion.access_token, 5000); } catch (e) {} }
  }

  /** Supabase da el QR como «data:image/svg+xml;utf-8,<svg…>» sin codificar:
      un «#» dentro del SVG corta la imagen. Se vuelve a codificar entero. */
  function qrComoImagen(q) {
    const m = /^data:image\/svg\+xml(;[^,]*)?,([\s\S]*)$/.exec(String(q || ''));
    if (!m || /;base64/i.test(m[1] || '')) return String(q || '');
    let svg = m[2];
    if (svg.indexOf('<') < 0) { try { svg = decodeURIComponent(svg); } catch (e) {} }
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  A.entrarAdmin = async function (usuario, clave) {
    if (!configurado()) throw new ErrorMiru('Falta configurar Supabase en config.js (url y clave pública).');
    const email = String(usuario || '').trim();
    if (!email || !clave) throw new ErrorMiru('Escribe tu usuario y tu contraseña.');
    if (email.indexOf('@') < 0) throw new ErrorMiru('Tu usuario es el correo con el que creaste tu cuenta en Supabase.');
    await soltarPendiente();
    const r = await pedir('/auth/v1/token?grant_type=password', { email, password: String(clave) });
    const tk = r.access_token;
    const factores = ((r.user && r.user.factors) || []).filter(f => f.factor_type === 'totp');
    const listo = factores.find(f => f.status === 'verified');
    if (listo) {
      pendienteAdmin = { sesion: r, factorId: listo.id, enlazar: false };
      return { paso: 'codigo' };
    }
    try {
      // Intentos anteriores que no se terminaron de enlazar
      for (const f of factores) { try { await pedir('/auth/v1/factors/' + encodeURIComponent(f.id), null, tk, 10000, 'DELETE'); } catch (e) {} }
      const f = await pedir('/auth/v1/factors', { factor_type: 'totp', friendly_name: 'miru ' + new Date().toISOString().slice(0, 10) }, tk);
      pendienteAdmin = { sesion: r, factorId: f.id, enlazar: true };
      return { paso: 'enlazar', qr: qrComoImagen((f.totp && f.totp.qr_code) || ''), secreto: (f.totp && f.totp.secret) || '' };
    } catch (e) {
      pendienteAdmin = { sesion: r };
      await soltarPendiente();
      if (/mfa|factor/i.test(e.message)) throw new ErrorMiru('Supabase no permitió enlazar la app autenticadora. En Supabase → Authentication → Multi-Factor, deja encendido «TOTP (App Authenticator)». (' + e.message + ')');
      throw e;
    }
  };

  A.cancelarAdmin = soltarPendiente;

  A.verificarAdmin = async function (codigo, idLlave) {
    const p = pendienteAdmin;
    if (!p || !p.factorId) throw new ErrorMiru('Vuelve a escribir tu usuario y tu contraseña.');
    const cod = String(codigo || '').replace(/\D/g, '');
    if (cod.length !== 6) throw new ErrorMiru('El código de tu app tiene 6 dígitos.');
    const ruta = '/auth/v1/factors/' + encodeURIComponent(p.factorId);
    const ch = await pedir(ruta + '/challenge', {}, p.sesion.access_token);
    let r;
    try { r = await pedir(ruta + '/verify', { challenge_id: ch.id, code: cod }, p.sesion.access_token); }
    catch (e) {
      if (e.estado >= 400 && e.estado < 500 && !/rate|too many/i.test(e.message)) throw new ErrorMiru('Código incorrecto o vencido. Escribe el que muestra ahora tu app.');
      throw e;
    }
    pendienteAdmin = null;
    guardarSesion('admin', r);
    let ll;
    try { ll = await rpc('admin', 'admin_llave', { p_curso: CURSO }); }
    catch (e) {
      const sinPermiso = e.estado === 403 || /administradora/.test(e.message);
      try { await pedir('/auth/v1/logout?scope=local', {}, r.access_token); } catch (e2) {}
      escribir(K.admin, null);
      throw sinPermiso ? new ErrorMiru('Ese usuario existe, pero no tiene permisos de administradora (falta ejecutar backend/primer-admin.sql).') : e;
    }
    guardarSesion('admin', r, { nombre: ll.nombre || '' });
    if (!idLlave) return null;
    if (!ll.ok) throw new ErrorMiru(ll.error);
    if (ll.id_llave !== idLlave) throw new ErrorMiru('La llave cargada en Supabase no corresponde a esta publicación. Vuelve a ejecutar herramientas/privado/llave-supabase.sql en Supabase.');
    return b64aBuffer(ll.llave);
  };

  A.salirAdmin = async function () {
    const s = leer(K.admin);
    if (s) { try { await pedir('/auth/v1/logout?scope=local', {}, s.access_token, 5000); } catch (e) {} }
    escribir(K.admin, null);
    // Sin cuenta de alumno ni de administradora, el contenido vuelve a cerrarse
    if (!leer(K.cuenta) && CFG.contenido === 'cifrado') {
      await MIRU.contenido.olvidarLlave();
      global.location.reload();
    }
  };

  A.generarCodigo = numero => rpc('admin', 'admin_generar_codigo', { p_numero: +numero });

  /* ------------------------------------------------- alumno: cerrar sesión */
  A.cerrarSesionAlumno = async function () {
    if (leer(K.cuenta)) await A.sincronizar(false);
    const s = leer(K.sesion);
    if (s) { try { await pedir('/auth/v1/logout?scope=local', {}, s.access_token, 5000); } catch (e) {} }
    olvidarCuenta();
    await MIRU.contenido.olvidarLlave();
    global.location.reload();
  };

  /* ================================================= arranque y latido */
  let tLatido = null, tSync = null, tVence = null, sincronizando = false, repetir = false;

  function vincularPerfil() {
    const cuenta = leer(K.cuenta); if (!cuenta) return;
    const vinc = leer(K.vinculos) || {};
    const lista = P().perfiles();
    let id = vinc[cuenta.alumnoId];
    if (!id || !lista.some(x => x.id === id)) {
      const act = P().perfilActivo();
      const ocupados = new Set(Object.keys(vinc).filter(k => k !== cuenta.alumnoId).map(k => vinc[k]));
      id = act && !ocupados.has(act.id) ? act.id : P().crearPerfil(cuenta.nombre);
      vinc[cuenta.alumnoId] = id;
      escribir(K.vinculos, vinc);
    }
    if (P().perfilId() !== id) P().cambiarPerfil(id);
    cuenta.perfilId = id;
    escribir(K.cuenta, cuenta);
  }

  /** ¿Sigue activo este dispositivo? true / false (se cerró) / null (sin red). */
  async function comprobar() {
    const cuenta = leer(K.cuenta); if (!cuenta) return false;
    let r;
    try { r = await rpc('sesion', 'latido', { p_dispositivo: cuenta.dispositivo }); }
    catch (e) {
      if (e.codigo === SIN_SESION) { await expulsar('La sesión de este dispositivo ya no es válida. Pide un código nuevo a la administradora.'); return false; }
      A.estado = e.codigo === SIN_RED ? 'sin-conexion' : 'error'; A.error = e.message; avisar();
      return null;
    }
    if (!r.activo) { await expulsar(r.motivo); return false; }
    guardarAccesos(r);
    if (!(r.cursos || []).some(x => x.curso === CURSO)) {
      await bloquearVencido(false);
      return false;
    }
    const c = leer(K.cuenta) || cuenta;
    soloAdmin = false;
    escribir(K.reloj, Date.now());   // el servidor confirmó: el reloj vuelve a contar desde aquí
    Object.assign(c, { nombre: r.alumno.nombre, ultimoOk: Date.now(), hoyServidor: r.hoy || c.hoyServidor || null, cursos: r.cursos.map(x => ({ curso: x.curso, hasta: x.hasta, plan: x.plan, id_llave: x.id_llave })) });
    escribir(K.cuenta, c);
    if (MIRU.app && MIRU.app.pintarAvisoAcceso) MIRU.app.pintarAvisoAcceso();
    if (A.estado === 'sin-conexion' || A.estado === 'error') { A.estado = 'pendiente'; avisar(); }
    return true;
  }

  /* --------------------------------------------- acceso vencido
     El dispositivo sigue ligado (no hace falta código nuevo): al renovar,
     la administradora no tiene que hacer nada más y el alumno solo pulsa
     «Ya renové». Mientras tanto, la llave del contenido se borra. */
  function guardarAccesos(r) {
    const c = leer(K.cuenta); if (!c) return;
    const a = (r.accesos || []).find(x => x.curso === CURSO);
    c.acceso = a ? { hasta: a.hasta, plan: a.plan, vigente: !!a.vigente } : null;
    escribir(K.cuenta, c);
  }
  function accesoLocal() {
    const c = leer(K.cuenta); if (!c) return null;
    const v = (c.cursos || []).find(x => x.curso === CURSO);
    return c.acceso || (v ? { hasta: v.hasta, plan: v.plan, vigente: true } : null);
  }
  /** Según el reloj de este dispositivo (o la última fecha que dio el
      servidor, si es más reciente), ¿ya pasó el último día? */
  function vencioLocal() {
    const a = accesoLocal();
    const c = leer(K.cuenta) || {};
    const hoyLocal = PLANES.hoy();
    const hoy = c.hoyServidor && String(c.hoyServidor) > hoyLocal ? String(c.hoyServidor).slice(0, 10) : hoyLocal;
    return !!(a && a.hasta && String(a.hasta).slice(0, 10) < hoy);
  }

  /* --------------------------------------------- reloj del dispositivo */
  function marcarReloj() {
    const m = +leer(K.reloj) || 0;
    if (Date.now() > m) escribir(K.reloj, Date.now());
  }
  /** ¿El reloj retrocedió desde la última vez? (alguien cambió la fecha) */
  function relojAtrasado() {
    const c = leer(K.cuenta) || {};
    const m = Math.max(+leer(K.reloj) || 0, c.ultimoOk || 0, c.activado || 0);
    return Date.now() < m - RELOJ_TOLERANCIA_MS;
  }
  /** ¿Hace falta comprobar el acceso con internet antes de seguir? */
  function necesitaRed() {
    const c = leer(K.cuenta); if (!c) return false;
    return relojAtrasado() || Date.now() - (c.ultimoOk || 0) > DIAS_SIN_RED * 864e5;
  }
  A.acceso = () => {
    const a = accesoLocal(); if (!a || !a.hasta) return null;
    return { hasta: String(a.hasta).slice(0, 10), plan: a.plan, dias: PLANES.dias(a.hasta) };
  };

  let bloqueado = false;
  async function bloquearVencido(sinRed) {
    if (bloqueado || await sigueComoAdmin()) return;
    bloqueado = true;
    clearTimeout(tSync); clearInterval(tLatido); clearInterval(tVence);
    try { await A.sincronizar(false); } catch (e) {}
    try { await MIRU.contenido.olvidarLlave(); } catch (e) {}
    const lz = document.getElementById('lienzo'); if (lz) lz.innerHTML = '';
    A.estado = 'vencido'; avisar();
    pantallaVencido(accesoLocal(), sinRed);
  }

  function pantallaVencido(a, sinRed) {
    const f = a && a.hasta ? MIRU.util.fecha(String(a.hasta).slice(0, 10) + 'T12:00:00') : '';
    const plan = a && a.plan ? ' (plan ' + PLANES.nombre(a.plan).toLowerCase() + ')' : '';
    pantallaMensaje('Tu acceso venció',
      sinRed ? 'Según este dispositivo, tu acceso a Cirugía I' + plan + ' venció' + (f ? ' el ' + f : '') + '. Si ya lo renovaste, conéctate a internet y pulsa el botón para comprobarlo.'
             : 'Tu acceso a Cirugía I' + plan + ' venció' + (f ? ' el ' + f : '') + '. Escríbele a la administradora para renovarlo.',
      'Tu progreso está guardado. Cuando renueves, no necesitas un código nuevo: solo vuelve a abrir miru.',
      'Ya renové: comprobar', () => global.location.reload());
    return new Promise(() => {});
  }

  async function expulsar(motivo) {
    clearTimeout(tSync); clearInterval(tLatido);
    olvidarCuenta();
    try { await MIRU.contenido.olvidarLlave(); } catch (e) {}
    A.estado = 'cerrada'; avisar();
    pantallaMensaje('Esta sesión se cerró', motivo || 'Pide un código nuevo a la administradora.',
      'Lo que ya se había sincronizado sigue en tu cuenta y vuelve contigo al activar de nuevo.', 'Activar de nuevo', () => global.location.reload());
  }

  A.iniciar = async function () {
    if (A.modo !== 'supabase') { A.estado = 'local'; return { remoto: false }; }
    if (!configurado()) {
      A.estado = 'error'; A.error = 'Falta configurar Supabase en config.js';
      console.warn('[miru] modo supabase sin url o clave pública en config.js');
      return { remoto: false };
    }
    if (!leer(K.cuenta) && !leer(K.admin)) {
      if (CFG.contenido === 'cifrado') {
        // Llave guardada pero sin cuenta (datos borrados a medias): se activa de nuevo
        await MIRU.contenido.olvidarLlave();
        global.location.reload();
        return new Promise(() => {});
      }
      await A.pantallaAcceso({});
    }
    if (leer(K.cuenta)) {
      vincularPerfil();
      A.estado = 'pendiente';
      const cuenta = leer(K.cuenta);
      if (vencioLocal() && await sigueComoAdmin()) return { remoto: true };
      if (vencioLocal()) {
        // Según este dispositivo ya venció: se comprueba con el servidor (quizá renovó)
        const ok = await comprobar();
        if (ok === null) { await bloquearVencido(true); return new Promise(() => {}); }
        if (!ok) return new Promise(() => {});
        A.sincronizar(true);
      } else if (necesitaRed()) {
        // Mucho tiempo sin comprobar el acceso, o el reloj retrocedió: hace falta internet una vez
        const porReloj = relojAtrasado();
        let ok = await comprobar();
        while (ok === null) { await pantallaSinRed(porReloj); ok = await comprobar(); }
        if (ok) A.sincronizar(true);
      } else {
        marcarReloj();
        comprobar().then(ok => { if (ok) A.sincronizar(true); });
      }
      tLatido = setInterval(() => { if (!document.hidden) comprobar(); }, LATIDO_MS);
      // A medianoche del último día se cierra solo, con o sin internet
      tVence = setInterval(async () => {
        if (necesitaRed()) {
          // Con miru abierto: pasó el plazo sin internet o cambiaron la fecha
          const ok = await comprobar();
          if (ok === null) global.location.reload();
          return;
        }
        marcarReloj();
        if (!vencioLocal()) return;
        const ok = await comprobar();
        if (ok === null) bloquearVencido(true);
      }, REVISAR_VENCE_MS);
      global.addEventListener('online', () => comprobar().then(ok => { if (ok) A.sincronizar(true); }));
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (A.estado === 'pendiente') { clearTimeout(tSync); A.sincronizar(false); } }
        else comprobar().then(ok => { if (ok) A.sincronizar(true); });
      });
    } else {
      A.estado = 'admin';
      rpc('admin', 'es_admin', {}).then(es => { if (es === false) A.salirAdmin(); })
        .catch(e => { if (e.codigo === SIN_SESION) A.salirAdmin(); });
    }
    return { remoto: true };
  };

  /* ===================================================== sincronización */
  A.alCambiar = function () {
    if (A.modo !== 'supabase' || !leer(K.cuenta) || soloAdmin) return;
    A.estado = 'pendiente'; avisar();
    clearTimeout(tSync);
    tSync = setTimeout(() => A.sincronizar(false), Math.max(1, +CFG.esperaSincronizacion || 3) * 1000);
  };

  /** Sube el progreso del perfil ligado. Con traer=true primero baja el del
      servidor y lo fusiona (nada se pierde: mismas reglas que importar). */
  A.sincronizar = async function (traer) {
    const cuenta = leer(K.cuenta);
    if (A.modo !== 'supabase' || !cuenta || P().perfilId() !== cuenta.perfilId) return false;
    if (sincronizando) { repetir = true; return false; }
    sincronizando = true;
    try {
      let version = cuenta.version || 0;
      if (traer || cuenta.version == null) {
        const r = await rpc('sesion', 'leer_progreso', { p_curso: CURSO });
        if (r.datos && r.version !== cuenta.version) P()._fusionar(r.datos);
        else if (r.version === cuenta.version && P().todo().actualizado === cuenta.subido) {
          A.estado = 'sincronizado'; avisar(); return true;      // nada nuevo en ningún lado
        }
        version = r.version;
      }
      for (let i = 0; i < 4; i++) {
        const datos = P().todo();
        const g = await rpc('sesion', 'guardar_progreso', { p_dispositivo: cuenta.dispositivo, p_curso: CURSO, p_datos: datos, p_version: version });
        if (g.ok) {
          const c = leer(K.cuenta);
          if (c) { c.version = g.version; c.subido = datos.actualizado; c.sincronizado = Date.now(); escribir(K.cuenta, c); }
          A.estado = 'sincronizado'; A.error = ''; avisar();
          return true;
        }
        if (g.motivo === 'dispositivo') { await comprobar(); return false; }
        if (!g.conflicto) break;
        if (g.datos) P()._fusionar(g.datos);   // otro guardado llegó antes: se fusiona y se reintenta
        version = g.version;
      }
      A.estado = 'error'; A.error = 'No se pudo guardar en el servidor.'; avisar();
      return false;
    } catch (e) {
      if (e.estado === 403) { await comprobar(); return false; }
      A.estado = e.codigo === SIN_RED ? 'sin-conexion' : 'error'; A.error = e.message; avisar();
      return false;
    } finally {
      sincronizando = false;
      if (repetir) { repetir = false; A.alCambiar(); }
    }
  };

  /* ======================================================= sugerencias
     El alumno escribe cómo mejorar miru; la administradora las lee en su
     panel. En modo 'local' se guardan en este navegador (sirve para
     probar: solo se ven las enviadas desde este mismo dispositivo). */
  const K_SUG = PRE + 'sugerencias';
  const ESTADOS_SUG = ['nueva', 'leida', 'en_curso', 'hecha', 'archivada'];
  const sugLocal = () => leer(K_SUG) || [];
  const comoErrorMiru = r => { if (!r || r.ok === false) throw new ErrorMiru((r && r.error) || 'No se pudo completar.'); return r; };

  A.sugerencias = {
    /** ¿Este dispositivo puede enviar? (en Supabase, solo un alumno activado) */
    puedeEnviar() { return A.modo !== 'supabase' || !!leer(K.cuenta); },

    async enviar(d) {
      const texto = String(d.texto || '').trim();
      if (texto.length < 3) throw new ErrorMiru('Escribe tu sugerencia (al menos unas palabras).');
      if (texto.length > 1000) throw new ErrorMiru('Es muy larga: máximo 1000 caracteres.');
      if (A.modo !== 'supabase') {
        const l = sugLocal();
        const hoy = l.filter(x => Date.now() - new Date(x.creado_en).getTime() < 864e5).length;
        if (hoy >= 10) throw new ErrorMiru('Ya enviaste 10 sugerencias hoy. Podrás enviar más mañana.');
        const per = P().perfilActivo();
        const s = { id: Date.now(), categoria: d.categoria || 'idea', texto, pantalla: d.pantalla || null, version: d.version || null,
          dispositivo: d.dispositivo || null, estado: 'nueva', respuesta: null, creado_en: new Date().toISOString(), actualizado_en: null,
          alumno: { codigo: 'Este dispositivo', nombre: per ? per.nombre : '' } };
        l.unshift(s); escribir(K_SUG, l.slice(0, 200));
        return { ok: true, id: s.id };
      }
      if (!leer(K.cuenta)) throw new ErrorMiru('Activa miru con tu número y tu código para enviar sugerencias.');
      return comoErrorMiru(await rpc('sesion', 'enviar_sugerencia', {
        p_categoria: d.categoria || 'idea', p_texto: texto, p_pantalla: d.pantalla || null,
        p_version: d.version || null, p_dispositivo: d.dispositivo || null, p_curso: CURSO
      }));
    },

    /** Las del alumno, con su estado y la respuesta de la administradora. */
    async mias() {
      if (A.modo !== 'supabase') return sugLocal();
      if (!leer(K.cuenta)) return [];
      return (await rpc('sesion', 'mis_sugerencias', {})) || [];
    },

    /** Panel: estado null = todas menos archivadas; 'todas' = todas. */
    async admin(estado) {
      if (A.modo !== 'supabase') {
        const l = sugLocal();
        const resumen = {}; l.forEach(x => { resumen[x.estado] = (resumen[x.estado] || 0) + 1; });
        return { resumen, lista: l.filter(x => estado === 'todas' ? true : estado ? x.estado === estado : x.estado !== 'archivada') };
      }
      return rpc('admin', 'admin_sugerencias', { p_estado: estado || null, p_limite: 200 });
    },

    async cambiar(id, estado, respuesta) {
      if (ESTADOS_SUG.indexOf(estado) < 0) throw new ErrorMiru('Estado no válido.');
      if (A.modo !== 'supabase') {
        const l = sugLocal(); const s = l.find(x => x.id === id);
        if (!s) throw new ErrorMiru('No existe esa sugerencia.');
        s.estado = estado; if (respuesta != null) s.respuesta = String(respuesta).trim() || null;
        s.actualizado_en = new Date().toISOString(); escribir(K_SUG, l);
        return { ok: true, id, estado, respuesta: s.respuesta };
      }
      return comoErrorMiru(await rpc('admin', 'admin_sugerencia_estado', { p_id: id, p_estado: estado, p_respuesta: respuesta == null ? null : String(respuesta) }));
    },

    /** Cuántas nuevas hay (para el globito del menú). */
    async nuevas() {
      if (A.modo !== 'supabase') return sugLocal().filter(x => x.estado === 'nueva').length;
      if (!A.esAdmin()) return 0;
      return +(await rpc('admin', 'admin_sugerencias_nuevas', {})) || 0;
    }
  };

  /* ============================================================ estado */
  A.etiqueta = function () {
    switch (A.estado) {
      case 'sincronizado': return { t: 'Sincronizado con tu cuenta', i: '☁️' };
      case 'pendiente': return { t: 'Guardado aquí; sincronizando…', i: '⏳' };
      case 'sin-conexion': return { t: 'Sin conexión: se sincroniza al volver', i: '📴' };
      case 'error': return { t: 'No se pudo sincronizar' + (A.error ? ' (' + A.error + ')' : ''), i: '⚠️' };
      case 'admin': return { t: 'Sesión de administradora', i: '🛠' };
      case 'cerrada': return { t: 'Sesión cerrada', i: '🔒' };
      case 'vencido': return { t: 'Acceso vencido', i: '🔒' };
      default: return { t: 'Guardado en este dispositivo', i: '💾' };
    }
  };
  function avisar() {
    const e = A.etiqueta();
    document.querySelectorAll('[data-sinc]').forEach(el => { el.textContent = e.i + ' ' + e.t; });
  }
  A.pintarEstado = avisar;

  /* ==================================================== términos de uso */
  A.terminosHtml = () =>
    '<p><strong>Términos de uso de miru</strong></p><ul>' +
    '<li>Tu acceso es personal: solo tú puedes usarlo, en un dispositivo a la vez.</li>' +
    '<li>No compartas el contenido (lecciones, preguntas, flashcards, casos ni simulacros) con nadie: ni capturas, ni fotos, ni copias, ni grabaciones, ni reenvíos.</li>' +
    '<li>Todo el contenido lleva tu número miru como marca de agua.</li>' +
    '<li>Si se comparte, la administradora puede suspender tu acceso sin reembolso.</li>' +
    '<li>El acceso dura lo que dice tu plan. Al vencer, el contenido se cierra solo hasta que renueves; tu progreso se conserva.</li>' +
    '<li>miru es material de estudio: no reemplaza tus clases, tus libros ni las guías clínicas.</li></ul>';

  /* =========================================================== pantallas */
  function montar(html) {
    const v = document.createElement('div');
    v.className = 'acceso';
    v.innerHTML = '<div class="acceso__caja">' + html + '</div>';
    document.body.appendChild(v);
    document.body.classList.add('conAcceso');
    return v;
  }
  function desmontar(v) { v.remove(); if (!document.querySelector('.acceso')) document.body.classList.remove('conAcceso'); }

  function pantallaMensaje(titulo, texto, pie, boton, alPulsar) {
    const v = montar('<div class="acceso__marca"><span class="acceso__logo" aria-hidden="true">miru</span>' +
      '<h1>' + esc(titulo) + '</h1><p>' + esc(texto) + '</p></div>' +
      '<button class="btn btn--pri acceso__enviar" type="button">' + esc(boton) + '</button>' +
      (pie ? '<p class="acceso__pie">' + esc(pie) + '</p>' : ''));
    v.querySelector('button').addEventListener('click', () => alPulsar(v));
    return v;
  }

  function pantallaSinRed(porReloj) {
    return new Promise(resolve => {
      pantallaMensaje('Conéctate a internet una vez', (porReloj
        ? 'La fecha u hora de este dispositivo retrocedió, así que miru necesita comprobar tu acceso. Revisa que la fecha esté en automático, conéctate y pulsa «Reintentar».'
        : 'Hace más de ' + DIAS_SIN_RED + ' días que miru no comprueba tu acceso. Conéctate y pulsa «Reintentar»; luego vuelve a funcionar sin internet.'),
        'Tu progreso está a salvo en este dispositivo.', 'Reintentar', v => { desmontar(v); resolve(); });
    });
  }

  /** Pantalla de entrada. op: { idLlave, soloAdmin, cancelable }.
      Resuelve con la llave cruda del contenido (o null). */
  A.pantallaAcceso = function (op) {
    op = op || {};
    return new Promise(resolve => {
      const numero = leer(K.ultimoNumero) || '';
      const v = montar(
        '<div class="acceso__marca"><span class="acceso__logo" aria-hidden="true">miru</span><h1 data-tit></h1><p data-sub></p></div>' +
        '<form data-f="alumno" novalidate' + (op.soloAdmin ? ' hidden' : '') + '>' +
        '<label class="acceso__lbl" for="accNumero">Tu número miru</label>' +
        '<input class="acceso__in" id="accNumero" name="numero" autocomplete="username" autocapitalize="characters" spellcheck="false" placeholder="MIRU-0001" value="' + esc(numero) + '">' +
        '<label class="acceso__lbl" for="accCodigo">Código de 5 minutos</label>' +
        '<input class="acceso__in" id="accCodigo" name="codigo" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="ABC-123" maxlength="9">' +
        '<label class="acceso__terminos"><input type="checkbox" name="terminos"> <span>Acepto los <button type="button" class="acceso__enlace" data-ver-terminos>términos de uso</button>: el contenido es solo para mí.</span></label>' +
        '<div class="acceso__textoTerminos" data-terminos hidden>' + A.terminosHtml() + '</div>' +
        '<div class="acceso__msg" role="alert"></div>' +
        '<button class="btn btn--pri acceso__enviar" type="submit">Activar</button>' +
        '<p class="acceso__pie">Un dispositivo a la vez: si activas miru en otro, este se cierra. Tu progreso se guarda en tu cuenta y te sigue.</p>' +
        '<button class="acceso__cambio" type="button" data-ir-a="admin">Soy la administradora</button>' +
        '</form>' +
        '<form data-f="admin" novalidate' + (op.soloAdmin ? '' : ' hidden') + '>' +
        '<label class="acceso__lbl" for="accUsuario">Usuario (tu correo)</label>' +
        '<input class="acceso__in acceso__in--libre" id="accUsuario" name="usuario" type="email" autocomplete="username" spellcheck="false" autocapitalize="none">' +
        '<label class="acceso__lbl" for="accClave">Contraseña</label>' +
        '<input class="acceso__in acceso__in--libre" id="accClave" name="clave" type="password" autocomplete="current-password">' +
        '<div class="acceso__msg" role="alert"></div>' +
        '<button class="btn btn--pri acceso__enviar" type="submit">Entrar</button>' +
        (op.soloAdmin ? '' : '<button class="acceso__cambio" type="button" data-ir-a="alumno">Soy alumno</button>') +
        (op.cancelable ? '<button class="acceso__cambio" type="button" data-cancelar>Cancelar</button>' : '') +
        '</form>' +
        '<form data-f="dospasos" novalidate hidden>' +
        '<div data-enlazar hidden>' +
        '<p class="acceso__pie">1. Abre una app autenticadora en tu celular (Google Authenticator, Microsoft Authenticator o la que uses) y agrega una cuenta nueva escaneando este código:</p>' +
        '<img class="acceso__qr" data-qr alt="Código QR para tu app autenticadora" width="180" height="180">' +
        '<p class="acceso__pie">¿No puedes escanearlo? Escribe esta clave en la app: <code class="acceso__secreto" data-secreto></code></p>' +
        '<p class="acceso__pie">2. Escribe abajo el código de 6 dígitos que te muestra la app.</p>' +
        '</div>' +
        '<label class="acceso__lbl" for="accTotp">Código de tu app autenticadora</label>' +
        '<input class="acceso__in" id="accTotp" name="totp" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" spellcheck="false">' +
        '<div class="acceso__msg" role="alert"></div>' +
        '<button class="btn btn--pri acceso__enviar" type="submit">Confirmar</button>' +
        '<p class="acceso__pie">Es la verificación en dos pasos: aunque alguien conozca tu contraseña, sin tu celular no puede entrar como administradora.</p>' +
        '<button class="acceso__cambio" type="button" data-volver-admin>Volver</button>' +
        '</form>');
      const fA = v.querySelector('[data-f="alumno"]'), fD = v.querySelector('[data-f="admin"]'), fM = v.querySelector('[data-f="dospasos"]');
      const tit = v.querySelector('[data-tit]'), sub = v.querySelector('[data-sub]');
      function mostrar(cual, enlazar) {
        fA.hidden = cual !== 'alumno'; fD.hidden = cual !== 'admin'; fM.hidden = cual !== 'dospasos';
        tit.textContent = cual === 'admin' ? 'Entrar como administradora'
          : cual === 'dospasos' ? (enlazar ? 'Enlaza tu app autenticadora' : 'Verificación en dos pasos')
          : 'Activa miru en este dispositivo';
        sub.textContent = cual === 'admin' ? 'Con tu usuario (correo) y contraseña.'
          : cual === 'dospasos' ? (enlazar ? 'Se hace una sola vez. Desde ahora, para entrar como administradora necesitarás tu contraseña y el código de tu app.' : 'Escribe el código de 6 dígitos que muestra tu app autenticadora.')
          : 'Escribe tu número miru y el código de 5 minutos que te da la administradora.';
        const f = cual === 'admin' ? fD : cual === 'dospasos' ? fM : fA;
        setTimeout(() => { const i = [...f.querySelectorAll('input')].find(x => !x.value) || f.querySelector('input'); i.focus(); }, 50);
      }
      mostrar(op.soloAdmin ? 'admin' : 'alumno');
      v.querySelectorAll('[data-ir-a]').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.irA)));
      const verT = v.querySelector('[data-ver-terminos]');
      if (verT) verT.addEventListener('click', e => { e.preventDefault(); const t = v.querySelector('[data-terminos]'); t.hidden = !t.hidden; });
      const cancelar = v.querySelector('[data-cancelar]');
      if (cancelar) cancelar.addEventListener('click', () => { A.cancelarAdmin(); desmontar(v); resolve(null); });
      v.querySelector('[data-volver-admin]').addEventListener('click', () => { A.cancelarAdmin(); fM.totp.value = ''; mostrar('admin'); });

      function enviar(f, accion, texto) {
        f.addEventListener('submit', async e => {
          e.preventDefault();
          const msg = f.querySelector('.acceso__msg'), btn = f.querySelector('[type="submit"]');
          msg.className = 'acceso__msg'; msg.textContent = '';
          btn.disabled = true; btn.textContent = 'Comprobando…';
          try {
            const crudo = await accion();
            desmontar(v); resolve(crudo);
          } catch (err) {
            msg.className = 'acceso__msg acceso__msg--bad'; msg.textContent = err.message;
          } finally { btn.disabled = false; btn.textContent = texto; }
        });
      }
      enviar(fA, () => A.activarCodigo(fA.numero.value, fA.codigo.value, op.idLlave, fA.terminos.checked), 'Activar');
      // Paso 1: contraseña. Paso 2: código de la app (y enlazarla la primera vez).
      fD.addEventListener('submit', async e => {
        e.preventDefault();
        const msg = fD.querySelector('.acceso__msg'), btn = fD.querySelector('[type="submit"]');
        msg.className = 'acceso__msg'; msg.textContent = '';
        btn.disabled = true; btn.textContent = 'Comprobando…';
        try {
          const r = await A.entrarAdmin(fD.usuario.value, fD.clave.value);
          fD.clave.value = '';
          const en = fM.querySelector('[data-enlazar]');
          en.hidden = r.paso !== 'enlazar';
          if (r.paso === 'enlazar') {
            const qr = fM.querySelector('[data-qr]');
            qr.hidden = !/^data:image\//.test(r.qr);
            if (!qr.hidden) qr.src = r.qr;
            fM.querySelector('[data-secreto]').textContent = String(r.secreto || '').replace(/(.{4})/g, '$1 ').trim();
          }
          fM.querySelector('.acceso__msg').textContent = '';
          mostrar('dospasos', r.paso === 'enlazar');
        } catch (err) {
          msg.className = 'acceso__msg acceso__msg--bad'; msg.textContent = err.message;
        } finally { btn.disabled = false; btn.textContent = 'Entrar'; }
      });
      enviar(fM, () => A.verificarAdmin(fM.totp.value, op.idLlave), 'Confirmar');
    });
  };

})(window);
