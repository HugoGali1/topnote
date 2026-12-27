const { useState, useEffect, useLayoutEffect, useRef, useMemo, useId } = React;

/* ============================================================
   FRAMER MOTION — helpers de animación on-scroll
   · Si la librería no cargó (offline / CDN caído), todo se
     renderiza estático sin animación (fallback transparente).
   ============================================================ */
const FM = (typeof window !== 'undefined') ? window.Motion : null;
const motion = FM && FM.motion;
const AnimatePresence = FM && FM.AnimatePresence;
const useScroll = FM && FM.useScroll;
const useSpring = FM && FM.useSpring;
const useTransform = FM && FM.useTransform;
const useMotionValue = FM && FM.useMotionValue;

const EASE_CINE = [0.22, 1, 0.36, 1];  // ease "expo.out" — cinemático
const EASE_SOFT = [0.16, 1, 0.3, 1];   // ease aún más largo — entradas suaves

/** Aparece desde abajo con fade. Úsalo para envolver un bloque. */
function Reveal({ children, delay = 0, y = 60, duration = 1.1, once = true, className, style }) {
  if (!motion) return <div className={className} style={style}>{children}</div>;
  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: '-10% 0px -10% 0px' }}
      transition={{ duration, delay, ease: EASE_CINE }}
    >
      {children}
    </motion.div>
  );
}

/** Stagger de hijos directos. Los hijos heredan el efecto fade-up. */
function Stagger({ children, gap = 0.09, delay = 0, y = 48, duration = 1.0, className, style, as = 'div' }) {
  if (!motion) {
    const Tag = as;
    return <Tag className={className} style={style}>{children}</Tag>;
  }
  const Mtag = motion[as] || motion.div;
  const childVariants = {
    hidden:  { opacity: 0, y },
    visible: { opacity: 1, y: 0, transition: { duration, ease: EASE_CINE } },
  };
  return (
    <Mtag
      className={className}
      style={style}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: '-8% 0px -8% 0px' }}
      transition={{ staggerChildren: gap, delayChildren: delay }}
      variants={{ hidden: {}, visible: {} }}
    >
      {React.Children.map(children, (child, i) => (
        child == null || child === false
          ? null
          : <motion.div variants={childVariants} key={i}>{child}</motion.div>
      ))}
    </Mtag>
  );
}

/** Tarjeta con micro-hover: lift + glow sutil. */
function MotionCard({ children, onClick, className, delay = 0, index = 0 }) {
  if (!motion) {
    return <div className={className} onClick={onClick}>{children}</div>;
  }
  return (
    <motion.div
      className={className}
      onClick={onClick}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-5% 0px -5% 0px' }}
      transition={{ duration: 0.85, ease: EASE_CINE, delay: delay + index * 0.06 }}
      whileHover={{ y: -8, transition: { duration: 0.35, ease: EASE_CINE } }}
    >
      {children}
    </motion.div>
  );
}

/** Barra de progreso de scroll fija arriba — refuerza la sensación cinemática. */
function ScrollProgress() {
  if (!motion || !useScroll || !useSpring) return null;
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 26, mass: 0.4 });
  return (
    <motion.div
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, height: 2, zIndex: 200,
        background: 'linear-gradient(90deg, #4FB5E8 0%, #7CC9F0 50%, #4FB5E8 100%)',
        transformOrigin: '0% 50%',
        scaleX,
        pointerEvents: 'none',
      }}
    />
  );
}

/** Título con stagger palabra-a-palabra. Acepta children con texto y un <em>. */
function WordStaggerTitle({ children, delay = 0, className }) {
  if (!motion) return <h1 className={className}>{children}</h1>;
  const segs = [];
  React.Children.forEach(children, (child) => {
    if (typeof child === 'string') {
      const parts = child.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          segs.push({ type: 'space', text: part });
        } else {
          segs.push({ type: 'word', text: part, em: false });
        }
      }
    } else if (React.isValidElement(child)) {
      const txt = (child.props && child.props.children) || '';
      const tag = child.type;
      const words = String(txt).split(/(\s+)/);
      for (const w of words) {
        if (!w) continue;
        if (/^\s+$/.test(w)) segs.push({ type: 'space', text: w });
        else segs.push({ type: 'word', text: w, em: tag === 'em' });
      }
    }
  });

  const wordVariants = {
    hidden:  { opacity: 0, y: 60, filter: 'blur(8px)' },
    visible: { opacity: 1, y: 0, filter: 'blur(0px)',
               transition: { duration: 0.95, ease: EASE_SOFT } },
  };

  return (
    <motion.h1
      className={className}
      initial="hidden"
      animate="visible"
      transition={{ staggerChildren: 0.08, delayChildren: delay }}
      style={{ display: 'block' }}
    >
      {segs.map((s, i) => {
        if (s.type === 'space') return <span key={i}>{s.text}</span>;
        return (
          <span key={i} style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'top' }}>
            <motion.span
              variants={wordVariants}
              style={{ display: 'inline-block', willChange: 'transform, opacity, filter' }}
              className={s.em ? 'tn-em-anim' : ''}
            >
              {s.em ? <em>{s.text}</em> : s.text}
            </motion.span>
          </span>
        );
      })}
    </motion.h1>
  );
}

/** Wrapper de transición entre vistas. Fade + leve traslación vertical. */
function ViewSwitch({ viewKey, children }) {
  if (!motion || !AnimatePresence) {
    return <div key={viewKey}>{children}</div>;
  }
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.55, ease: EASE_CINE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Tilt 3D suave siguiendo el cursor — usado para realzar las tarjetas. */
function useTilt(strength = 8) {
  if (!motion || !useMotionValue || !useSpring || !useTransform) {
    return { ref: null, style: {} };
  }
  const ref = useRef(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const xs = useSpring(x, { stiffness: 180, damping: 18, mass: 0.4 });
  const ys = useSpring(y, { stiffness: 180, damping: 18, mass: 0.4 });
  const rotateX = useTransform(ys, [-0.5, 0.5], [strength, -strength]);
  const rotateY = useTransform(xs, [-0.5, 0.5], [-strength, strength]);

  const onMove = (e) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    x.set((e.clientX - r.left) / r.width - 0.5);
    y.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => { x.set(0); y.set(0); };

  return {
    ref,
    handlers: { onMouseMove: onMove, onMouseLeave: onLeave },
    style: { rotateX, rotateY, transformPerspective: 1200 },
  };
}

/* === ICONOS principales (los que el código de App utiliza) === */
const __ic = (paths, p) => (
  <svg width={p.size||16} height={p.size||16} viewBox="0 0 24 24"
       fill={p.fill||'none'} stroke="currentColor"
       strokeWidth={p.strokeWidth||1.6} strokeLinecap="round" strokeLinejoin="round"
       className={p.className||''}>
    {paths}
  </svg>
);
const Heart = (p) => __ic(<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>, p);
const X = (p) => __ic(<><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>, p);
const Clock = (p) => __ic(<><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>, p);
// ArrowRight / ArrowLeft / ArrowUpRight ya no se usan en la nueva UI (las llamadas usan los SvgArrow* del App)

/* === APP === */
/* ============================================================
   CATÁLOGO OLFATIVO — cargado desde data/catalog.json (dataset Parfumo).
   Generado por scripts/ingest_parfumo.py · ver README.md
   ============================================================ */
let CATALOG = [];   /* poblado en runtime desde data/catalog.json */
const CATALOG_PATH = '/topnote/data/catalog.json';
/* Tamaño sin comprimir de data/catalog.json (el servidor lo manda comprimido y
   sin Content-Length). Mide el avance de la carga; se calcula al compilar, con
   el catálogo de cada modo. */
const CATALOG_BYTES = __CATALOG_BYTES__;   /* lo pone scripts/build_app.mjs */

/* Lee el catálogo por partes y avisa del avance a la pantalla de carga del
   HTML (window.__bootSet, sin pasar por React). Sin lectura por partes, carga
   igual y sin cifra. Nunca pasa del 99 % hasta que el catálogo está listo. */
async function fetchCatalog() {
  const res = await fetch(CATALOG_PATH, { cache: 'default' });
  if (!res.ok) throw new Error(`HTTP ${res.status} al cargar el catálogo.`);
  const setBoot = window.__bootSet;
  if (!res.body || !res.body.getReader) {
    if (setBoot) setBoot(null);
    return res.json();
  }
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (setBoot) setBoot(Math.min(0.99, got / CATALOG_BYTES));
  }
  return JSON.parse(await new Blob(parts).text());
}

/* Pantalla de carga: mismo marcado que el del HTML inicial (index.html). */
function BootScreen() {
  useLayoutEffect(() => { if (window.__bootDraw) window.__bootDraw(); }, []);
  return (
    <div className="__boot" role="progressbar" aria-label="Cargando el catálogo"
         aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
      <div className="__bl">
        <img className="__bg" src="/topnote/assets/logo.png" alt="" aria-hidden="true" />
        <img className="__bf" src="/topnote/assets/logo.png" alt="" aria-hidden="true" />
      </div>
      <div className="__bw">Top <em>Note</em></div>
      <div className="__bp" aria-hidden="true"><span className="__bv">0</span> %</div>
    </div>
  );
}

/* ============================================================
   CONSTANTES UI
   ============================================================ */
const PLACEHOLDER_EXAMPLES = [
  'Algo dulce para invierno, parecido a Baccarat Rouge 540 pero más asequible y para uso diario...',
  'Una fragancia masculina elegante para la oficina; fresca pero con presencia...',
  'Perfume floral para una primera cita en primavera, sin ser empalagoso...',
  'Un oriental especiado para noches frías; algo memorable y poco común...',
];

const EXAMPLE_QUERIES = [
  'Dame algo como Sauvage pero más maduro y menos común',
  'Algo amaderado de oficina, fresco pero con presencia',
  'Un gourmand de vainilla y tabaco para invierno',
  'Un floral ligero de primavera con jazmín o flor de naranjo',
  'Mi pareja usa Coco Mademoiselle; quiero algo distinto pero compatible',
];

const SEASON_OPTIONS = ['primavera', 'verano', 'otoño', 'invierno'];
const GENDER_OPTIONS = ['masculino', 'femenino', 'unisex'];
const FAMILIA_OPTIONS = ['amaderada', 'oriental', 'floral', 'cítrica', 'gourmand', 'chipre', 'fougère'];

const STORAGE_KEYS = {
  FAVORITES: 'topnote.favorites.v1',
  HISTORY: 'topnote.history.v1',
  CURRENT_USER: 'topnote.current_user.v1',
};

/* Base del API NestJS. Si cambias el puerto del back, actualízalo aquí. */
/* MODOS
   __ACCOUNTS__ lo sustituye scripts/build_app.mjs al compilar:
   - false (público): sin cuentas. Favoritos e historial viven en localStorage y
     la única llamada al servidor es /recommendations/rank. El código de cuentas
     se elimina del app.js.
   - true (completo): con cuentas, contra el backend NestJS de server/. */
const API_BASE = __ACCOUNTS__ ? 'http://localhost:3001/api' : '/api';

const FAMILIA_LABELS = {
  amaderada: 'Amaderada',
  oriental: 'Oriental',
  floral: 'Floral',
  'cítrica': 'Cítrica',
  gourmand: 'Gourmand',
  chipre: 'Chipre',
  'fougère': 'Fougère',
};

/* Tamaño máximo de candidatos que viajan en el prompt al LLM.
   Por encima de ~120 se va de tokens con un catálogo de 20k. */
const LLM_CANDIDATE_CAP = 80;

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const fmtInt = (n) => (n == null ? '—' : Number(n).toLocaleString('es-ES'));

/* Normaliza números escritos en palabra a dígitos para que "one million"
   encuentre "1 Million", "nine pm" → "9 pm", etc. */
const _NUMWORDS = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12' };
const numNorm = (s) => (s || '').toLowerCase().replace(
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,
  (m) => _NUMWORDS[m]);

/* Construye una descripción corta a partir de las notas, ya que el dataset
   Parfumo no trae copy editorial. */
function autoDesc(p) {
  const head = (p.notas?.salida || [])[0];
  const heart = (p.notas?.corazon || [])[0];
  const base = (p.notas?.fondo || [])[0];
  const fam = FAMILIA_LABELS[p.familia] || p.familia || '';
  const parts = [head, heart, base].filter(Boolean);
  if (!parts.length) return `${fam}.`;
  return `${fam} con ${parts.join(', ')}.`;
}

/* ============================================================
   ALMACENAMIENTO
   ============================================================ */
async function loadStorage(key, fallback) {
  try {
    const v = await window.storage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
async function saveStorage(key, value) {
  try {
    await window.storage.setItem(key, JSON.stringify(value));
  } catch {
    /* silencio */
  }
}

/* ============================================================
   API CLIENT — habla con el backend NestJS (server/).
   ============================================================ */
function avatarGradient(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const h1 = h % 360;
  const h2 = (h1 + 28) % 360;
  return `linear-gradient(135deg, hsl(${h1} 38% 28%) 0%, hsl(${h2} 45% 18%) 100%)`;
}

/* --- Sesión: cookies httpOnly + CSRF double-submit -------------------------
   El access token ya NO vive en localStorage: viaja en una cookie httpOnly que
   este código no puede leer — y que, por tanto, un XSS tampoco puede robar.
   Lo único legible es `tn_csrf`, que hay que devolver en cada petición que
   muta estado (cabecera X-CSRF-Token). Esa es toda la gracia del double-submit:
   una web atacante puede provocar la petición, pero no leer nuestra cookie,
   así que no sabe qué poner en la cabecera.

   Restos de la versión anterior (JWT en localStorage): fuera, para que nadie
   se quede con un token viejo tirado en el navegador.                        */
try { localStorage.removeItem('topnote.jwt.v1'); } catch (e) { /* */ }

function readCookie(name) {
  const m = document.cookie.match(
    new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}

/* Copia en memoria del token CSRF. Solo hace falta cuando la cookie no es
   legible desde el front — despliegues con la API en otro dominio. */
let csrfMemo = null;
function csrfToken() { return readCookie('tn_csrf') || csrfMemo; }
function rememberCsrf(t) { if (t) csrfMemo = t; }
function forgetSession() { csrfMemo = null; }
/* ¿Hay algo que parezca una sesión? Evita pedir /auth/me al visitante anónimo. */
function hasSession() { return !!csrfToken(); }

class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/* Endpoints que no deben disparar un intento de refresco: un 401 en ellos
   significa "credenciales malas", no "token caducado". */
const NO_REFRESH = __ACCOUNTS__
  ? new Set(['/auth/login', '/auth/signup', '/auth/refresh'])
  : null;

/* >>> renovacion: tests/session.test.mjs ejecuta este bloque */
/* Un solo refresco a la vez. Dentro de la pestaña, las peticiones que caducan a
   la vez comparten la misma llamada. Entre pestañas se hace cola: cada una
   envía la cookie que dejó la anterior, y ninguna presenta una credencial ya
   rotada, que el servidor tomaría por un robo. */
let refreshInFlight = null;
/* La aplicación lo define para vaciar la pantalla si la sesión ya no existe. */
let onSessionLost = null;

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

function withTabLock(name, work) {
  if (navigator.locks) return navigator.locks.request(name, work);
  return withStorageLock(name + '.lock', work);
}

/* Sin Web Locks: un turno apuntado en localStorage, que caduca solo por si la
   pestaña que lo tenía se cierra. No es del todo atómico. */
async function withStorageLock(key, work) {
  const me = Math.random().toString(36).slice(2);
  /* Una marca que no es un turno, o que dura más que uno, cuenta como caducada. */
  const holder = () => {
    try {
      const h = JSON.parse(localStorage.getItem(key));
      return h && typeof h.me === 'string' && h.until - Date.now() <= 10000 ? h : null;
    } catch (e) { return null; }
  };
  const deadline = Date.now() + 15000; // pasado este tiempo se sigue sin turno
  try {
    while (Date.now() < deadline) {
      const held = holder();
      if (!held || held.until < Date.now()) {
        localStorage.setItem(key, JSON.stringify({ me, until: Date.now() + 10000 }));
        await pause(40);
        if (holder()?.me === me) break;
      }
      await pause(50);
    }
  } catch (e) { /* sin almacenamiento no hay turno: se sigue sin él */ }
  try {
    return await work();
  } finally {
    try { if (holder()?.me === me) localStorage.removeItem(key); } catch (e) { /* */ }
  }
}

async function requestRefresh() {
  try {
    const headers = {};
    const c = csrfToken();
    if (c) headers['X-CSRF-Token'] = c;
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST', headers, credentials: 'include',
    });
    /* Otra petición la ha renovado a la vez: sus cookies ya sirven. */
    if (res.status === 409) { await pause(300); return true; }
    if (!res.ok) {
      forgetSession();
      if (res.status === 401) {
        endLocalSession();
        if (onSessionLost) onSessionLost();
      }
      return false;
    }
    const data = await res.json().catch(() => null);
    rememberCsrf(data && data.csrfToken);
    return true;
  } catch (e) {
    return false;
  }
}

async function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = withTabLock('topnote-refresh', requestRefresh)
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}
/* <<< renovacion */

/** Pide el token CSRF al servidor. Solo necesario si la cookie no es legible. */
async function ensureCsrf() {
  if (csrfToken()) return;
  try {
    const res = await fetch(`${API_BASE}/auth/csrf`, { credentials: 'include' });
    if (res.ok) rememberCsrf((await res.json()).csrfToken);
  } catch (e) { /* sin red; ya fallará la petición de verdad */ }
}

async function api(path, { method = 'GET', body, _retry = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (__ACCOUNTS__) {
    const c = csrfToken();
    if (c) headers['X-CSRF-Token'] = c;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      // Sin esto el navegador ni manda ni guarda las cookies de sesión.
      credentials: __ACCOUNTS__ ? 'include' : 'same-origin',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new ApiError(
      __ACCOUNTS__
        ? 'No se ha podido contactar con el servidor. ¿Está arrancado en :3001?'
        : 'No se ha podido contactar con el servidor. ¿Está arrancado en :3000?',
      0, 'network',
    );
  }

  // El access token dura 15 min. Cuando caduca, lo renovamos con el refresh y
  // reintentamos una sola vez — el usuario no se entera de nada.
  if (__ACCOUNTS__ && res.status === 401 && _retry && !NO_REFRESH.has(path)) {
    if (await refreshSession()) {
      return api(path, { method, body, _retry: false });
    }
  }

  if (res.status === 204) return null;
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    try { data = await res.json(); } catch (e) { /* */ }
  }
  if (!res.ok) {
    const msg = (data && (data.message || data.error))
      || `Error ${res.status}`;
    throw new ApiError(
      Array.isArray(msg) ? msg.join('. ') : msg,
      res.status,
      data && data.code,
    );
  }
  return data;
}

/* === Cuenta === */
async function signupAccount({ name, email, password, gender }) {
  await ensureCsrf();
  claimGuest(email);
  let data;
  try {
    data = await api('/auth/signup', {
      method: 'POST',
      body: { name, email, password, gender: gender ?? null },
    });
  } catch (err) {
    dropClaim();
    throw err;
  }
  rememberCsrf(data.csrfToken);
  return data.user;
}
async function loginAccount({ email, password }) {
  await ensureCsrf();
  const data = await api('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  rememberCsrf(data.csrfToken);
  return data.user;
}
async function fetchCurrentUser() {
  // Sin rastro de sesión no molestamos al servidor.
  if (!hasSession()) return null;
  try {
    return await api('/auth/me');
  } catch (err) {
    if (err.status === 401 || err.status === 403) forgetSession();
    return null;
  }
}
async function apiUpdateProfile(patch) {
  return api('/auth/me', { method: 'PATCH', body: patch });
}
async function apiDeleteAccount(password) {
  return api('/auth/account', { method: 'DELETE', body: { password } });
}
/* >>> salida: tests/session.test.mjs ejecuta este bloque */
/** Si no se puede cerrar, lanza. Con 401 la sesión ya no valía. */
async function logoutAccount() {
  try {
    await api('/auth/logout', { method: 'POST' });
  } catch (err) {
    if (err.status !== 401) throw err;
  }
  forgetSession();
}
/** Cierra la sesión en todos los dispositivos y revoca los tokens vivos.
    Si falla, lanza: no se puede dar por hecho. */
async function logoutEverywhere() {
  await api('/auth/logout-all', { method: 'POST' });
  forgetSession();
}
/* <<< salida */

/* === Contraseña olvidada === */
async function apiForgotPassword(email) {
  await ensureCsrf();
  return api('/auth/forgot-password', { method: 'POST', body: { email } });
}
async function apiResetPassword(token, password) {
  await ensureCsrf();
  return api('/auth/reset-password', { method: 'POST', body: { token, password } });
}

/* === Verificación de email === */
async function apiVerifyEmail(token) {
  await ensureCsrf();
  return api('/auth/verify-email', { method: 'POST', body: { token } });
}
async function apiResendVerification(email) {
  await ensureCsrf();
  return api('/auth/resend-verification', { method: 'POST', body: { email } });
}

/* === Favorites === */
async function apiFavoritesList()             { const d = await api('/favorites'); return d.ids || []; }
/* >>> envios: tests/session.test.mjs ejecuta este bloque */
/* `accountId`: a quién creemos que va. Si la sesión es de otra cuenta, 409. */
async function apiFavoritesAdd(perfumeId, accountId) {
  return api('/favorites', { method: 'POST', body: { perfumeId, accountId } });
}
async function apiFavoritesRemove(perfumeId, accountId) {
  return api(`/favorites/${encodeURIComponent(perfumeId)}?accountId=${encodeURIComponent(accountId)}`,
    { method: 'DELETE' });
}
async function apiFavoritesBulk(perfumeIds, accountId) {
  const d = await api('/favorites/bulk', { method: 'POST', body: { perfumeIds, accountId } });
  return { inserted: d.inserted || 0, ids: d.ids || [] };
}

/* === History === */
async function apiHistoryList()               { const d = await api('/history?limit=10'); return d.entries || []; }
async function apiHistoryAdd(query, filters, accountId) {
  const d = await api('/history', {
    method: 'POST', body: { query, filters: filters || undefined, accountId },
  });
  return d.entry;
}
async function apiHistoryClear()              { return api('/history', { method: 'DELETE' }); }
async function apiHistoryBulk(entries, accountId) {
  const d = await api('/history/bulk', { method: 'POST', body: { entries, accountId } });
  return { inserted: d.inserted || 0, entries: d.entries || [] };
}
/* <<< envios */

/* >>> cuenta-local: tests/session.test.mjs ejecuta este bloque */
/* Qué hay en el navegador y de quién es. Favoritos e historial sin dueño son de
   invitado; con OWNER_KEY son la copia de esa cuenta y se borran al salir.
   PENDING_KEY guarda, por cuenta, lo que aún no se pudo copiar al registrarse:
   solo se muestra y se copia a esa cuenta.
   CLAIM_COOKIE dice para quién son las listas de invitado: {email} mientras se
   registra; {id} si no se pudieron apartar en PENDING_KEY, y entonces no las ve
   ni las recibe nadie más. Es una cookie porque cabe con localStorage lleno.
   memoryOwner: cuenta que trabaja solo en memoria porque no se puede apuntar
   aquí (almacenamiento lleno o bloqueado). */
const OWNER_KEY = 'topnote.owner.v1';
const PENDING_KEY = 'topnote.pending.v1';
const CLAIM_COOKIE = 'topnote_claim';
let memoryOwner = null;
const memoryPending = {};

function readLocal(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    return fallback;
  }
}
/** Dice si ha quedado guardado. */
function writeLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}
function removeLocal(key) {
  try { localStorage.removeItem(key); } catch (e) { /* */ }
}
function readList(key) {
  const v = readLocal(key, []);
  return Array.isArray(v) ? v : [];
}
const localOwner = () => readLocal(OWNER_KEY, null);
const ownsLocal = (userId) => (memoryOwner == null
  ? localOwner() === userId
  : memoryOwner === userId && localOwner() == null);
const currentOwner = () => localOwner() ?? memoryOwner;

function readClaim() {
  try { return JSON.parse(readCookie(CLAIM_COOKIE)); } catch (e) { return null; }
}
function writeClaim(claim) {
  try {
    document.cookie = `${CLAIM_COOKIE}=${claim ? encodeURIComponent(JSON.stringify(claim)) : ''}`
      + `; path=/; SameSite=Lax; max-age=${claim ? 31536000 : 0}`;
  } catch (e) { /* */ }
}
const heldBy = () => readClaim()?.id ?? null;
/** Antes de registrarse: si se recarga a medias, lo de invitado sigue siendo suyo. */
function claimGuest(email) {
  if (localOwner() == null && heldBy() == null) writeClaim({ email: email.trim().toLowerCase() });
}
function dropClaim() {
  if (heldBy() == null) writeClaim(null);
}

/** Las listas guardadas son de quien está delante y se pueden escribir. */
const canStoreLists = () => memoryOwner == null && heldBy() == null;
const localList = (key) => (canStoreLists() ? readList(key) : []);
function removeLists() {
  removeLocal(STORAGE_KEYS.FAVORITES);
  removeLocal(STORAGE_KEYS.HISTORY);
}

function pendingOf(userId) {
  const mine = memoryPending[userId] || (readLocal(PENDING_KEY, null) || {})[userId] || {};
  return { favorites: mine.favorites || [], history: mine.history || [] };
}
/** Dice si ha quedado guardado; si no, se queda en memoria. */
function setPending(userId, next) {
  const all = { ...readLocal(PENDING_KEY, {}) };
  const some = !!next && (next.favorites.length > 0 || next.history.length > 0);
  if (some) all[userId] = next;
  else delete all[userId];
  let stored = true;
  if (Object.keys(all).length) stored = writeLocal(PENDING_KEY, all);
  else removeLocal(PENDING_KEY);
  if (stored) delete memoryPending[userId];
  else memoryPending[userId] = next || { favorites: [], history: [] };
  return stored;
}
function dropPendingFavorite(userId, id) {
  const p = pendingOf(userId);
  setPending(userId, { ...p, favorites: p.favorites.filter((f) => f !== id) });
  if (heldBy() === userId) {
    writeLocal(STORAGE_KEYS.FAVORITES, readList(STORAGE_KEYS.FAVORITES).filter((f) => f !== id));
  }
}
/** La cuenta se ha borrado. */
function forgetPending(userId) {
  setPending(userId, null);
  delete memoryPending[userId];
  if (heldBy() === userId) { removeLists(); writeClaim(null); }
}

/** La sesión ha terminado: fuera lo de la cuenta. Lo de un invitado no se toca. */
function endLocalSession() {
  memoryOwner = null;
  if (localOwner() == null) return;
  removeLists();
  removeLocal(OWNER_KEY);
}

/** Hay sesión de `userId`. `mode`: 'signup', 'login' o 'resume'. */
function beginLocalSession(userId, mode, email) {
  memoryOwner = null;
  const owner = localOwner();
  if (owner === userId) return;
  const claim = readClaim();
  /* Las listas están reservadas para otra cuenta: ni se tocan. */
  if (owner == null && claim?.id && claim.id !== userId) {
    memoryOwner = userId;
    return;
  }
  /* Solo al registrarse se copia lo de invitado, y solo lo que no es de otra
     cuenta. Al entrar en una que ya existe, se descarta. */
  const takes = owner == null && (mode === 'signup' || claim?.id === userId
    || (mode === 'resume' && !!claim?.email && claim.email === email?.toLowerCase()));
  if (takes) {
    const mine = pendingOf(userId);
    const queries = new Set(mine.history.map((h) => h.query));
    const stored = setPending(userId, {
      favorites: [...new Set([...mine.favorites, ...readList(STORAGE_KEYS.FAVORITES)])],
      history: [...mine.history,
        ...readList(STORAGE_KEYS.HISTORY).filter((h) => !queries.has(h.query))],
    });
    /* Sin constancia de que se han apartado, los originales no se borran. */
    if (!stored) {
      writeClaim({ id: userId });
      memoryOwner = userId;
      return;
    }
  }
  removeLists();
  writeClaim(null);
  if (!writeLocal(OWNER_KEY, userId)) {
    removeLocal(OWNER_KEY);
    memoryOwner = userId;
  }
}

/** Lo de la cuenta más lo que todavía no se le ha podido copiar. */
function mergeAccount(userId, favorites, history) {
  const pending = pendingOf(userId);
  const queries = new Set(history.map((h) => h.query));
  return {
    favorites: [...favorites, ...pending.favorites.filter((id) => !favorites.includes(id))],
    history: [...history, ...pending.history.filter((h) => !queries.has(h.query))]
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, 10),
  };
}

/** Copia a la cuenta lo pendiente. Repetirlo no duplica nada en el servidor. */
async function copyPending(userId, remote) {
  let copied = true;
  const { favorites, history } = pendingOf(userId);
  if (favorites.length && ownsLocal(userId)) {
    try {
      /* El servidor admite 500 por petición. */
      for (let i = 0; i < favorites.length; i += 500) {
        await remote.favoritesBulk(favorites.slice(i, i + 500), userId);
      }
      setPending(userId, { ...pendingOf(userId), favorites: [] });
      if (heldBy() === userId) removeLocal(STORAGE_KEYS.FAVORITES);
    } catch (e) {
      copied = false;
    }
  }
  if (history.length && ownsLocal(userId)) {
    /* Primero la más antigua, para que la más reciente acabe arriba. */
    const entries = history.filter((h) => h && h.query).reverse()
      .map((h) => ({ query: h.query, filters: h.filters || undefined }));
    try {
      await remote.historyBulk(entries, userId);
      setPending(userId, { ...pendingOf(userId), history: [] });
      if (heldBy() === userId) removeLocal(STORAGE_KEYS.HISTORY);
    } catch (e) {
      copied = false;
    }
  }
  /* El servidor lo tiene todo: se retiran los originales reservados. */
  if (copied && ownsLocal(userId) && heldBy() === userId) {
    removeLists();
    writeClaim(null);
    if (writeLocal(OWNER_KEY, userId)) memoryOwner = null;
  }
  return copied;
}

/** Copia lo pendiente, lee la cuenta y la guarda aquí. Devuelve null si
    mientras tanto la sesión ha terminado o ha cambiado. */
async function loadAccount(userId, remote) {
  const copied = await copyPending(userId, remote);
  let lists = null;
  try {
    lists = await Promise.all([remote.favoritesList(), remote.historyList()]);
  } catch (e) {
    /* sin respuesta: se queda lo que hubiera de esta cuenta */
  }
  if (!ownsLocal(userId)) return null;
  const [favorites, history] = lists
    || [localList(STORAGE_KEYS.FAVORITES), localList(STORAGE_KEYS.HISTORY)];
  const view = mergeAccount(userId, favorites, history);
  if (lists && canStoreLists()) {
    writeLocal(STORAGE_KEYS.FAVORITES, view.favorites);
    writeLocal(STORAGE_KEYS.HISTORY, view.history);
  }
  return { ...view, copied };
}
/* <<< cuenta-local */

const ACCOUNT_API = __ACCOUNTS__ ? {
  favoritesList: apiFavoritesList,
  historyList: apiHistoryList,
  favoritesBulk: apiFavoritesBulk,
  historyBulk: apiHistoryBulk,
} : null;

/* === Recommendations (ranking con Claude) === */
async function apiRankLLM(query, filters, candidates) {
  const compact = candidates.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    casa: p.casa,
    ano: p['año'] ?? p.ano,
    notas: p.notas,
    familia: p.familia,
    acordes: p.acordes,
    temporada: p.temporada,
    genero: p.genero,
    rating: p.rating,
    rating_count: p.rating_count,
    similares_a: p.similares_a,
  }));
  const d = await api('/recommendations/rank', {
    method: 'POST',
    body: { query, filters: filters || undefined, candidates: compact },
    auth: false,
  });
  return d.results || [];
}

/* ============================================================
   PREFILTRO CLIENT-SIDE
   ============================================================
   Con ~30k perfumes no podemos enviar todo al LLM. Pre-seleccionamos
   candidatos en cuatro fases:
     1. Filtros duros del UI (familia, género, temporada).
     2. Detección de perfumes mencionados ("como Sauvage") — sus acordes
        y notas pasan a ser keywords objetivo (excluyendo el propio).
     3. Expansión semántica ES→acordes vía QUERY_CONCEPTS:
        "oficina"→fresh/clean/citrus, "dulce"→sweet/vanilla/gourmand, etc.
     4. Score ponderado: literal (1.5) + expandido (2.0) + prior calidad (0.04).
     5. Diversificación por casa, cap por LLM_CANDIDATE_CAP.
   ============================================================ */
const STOPWORDS_ES = new Set([
  'de','la','el','los','las','un','una','unos','unas','y','o','con','sin','para',
  'que','como','algo','en','por','del','al','su','sus','muy','mas','menos','pero',
  'me','mi','tu','lo','le','les','este','esta','estos','estas','ese','esa','esos',
  'esas','quiero','busco','dame','necesito','similar','similares','parecido','perfume',
  'perfumes','fragancia','fragancias','aroma','colonia','olor','algun','alguna',
  'tipo','estilo','manera','forma','clase','ser','tener','quiere','quieres',
]);

/* Diccionario semántico: ocasión / mood / nota en español → acordes y notas
   (en inglés y español sin diacríticos, tal como aparecen en el blob). */
const QUERY_CONCEPTS = {
  // Ocasión / contexto
  'oficina':     ['fresh','clean','citrus','aromatic','soft','musky','linen','wood'],
  'trabajo':     ['fresh','clean','citrus','aromatic','soft'],
  'cita':        ['sweet','floral','soft','powdery','sensual','vanilla','rose'],
  'noche':       ['amber','oud','oriental','intense','smoky','sensual','warm','leather'],
  'cena':        ['oriental','amber','warm','sensual','wood','leather'],
  'casual':      ['fresh','citrus','light','aromatic','clean'],
  'diario':      ['fresh','clean','citrus','aromatic','light'],
  'evento':      ['intense','oud','oriental','leather','smoky','amber'],
  'fiesta':      ['sweet','gourmand','intense','sensual','warm'],
  'gym':         ['fresh','aquatic','citrus','sport'],
  'deporte':     ['fresh','aquatic','citrus','sport','aromatic'],
  'playa':       ['fresh','aquatic','marine','citrus','coconut','tropical'],
  'verano':      ['fresh','aquatic','citrus','green','marine','cologne','tropical'],
  'invierno':    ['amber','gourmand','woody','spicy','smoky','warm','sweet','oud'],
  'primavera':   ['floral','green','citrus','fresh','soft','rose','jasmine'],
  'otono':       ['woody','amber','spicy','leather','tobacco','warm'],

  // Mood / estilo
  'dulce':       ['sweet','gourmand','vanilla','caramel','honey','sugar'],
  'fresco':      ['fresh','citrus','aquatic','green','marine','aromatic'],
  'elegante':    ['woody','iris','leather','amber','refined','aldehydic'],
  'sofisticado': ['woody','iris','leather','amber','smoky','refined'],
  'discreto':    ['soft','powdery','clean','light','musky'],
  'suave':       ['soft','powdery','floral','clean','musky','vanilla'],
  'intenso':     ['intense','amber','oud','oriental','smoky','leather'],
  'fuerte':      ['intense','strong','amber','oud','smoky','spicy'],
  'profundo':    ['amber','oud','woody','smoky','dark','intense'],
  'sensual':     ['amber','vanilla','oud','musky','warm','sweet','rose'],
  'limpio':      ['clean','soap','musky','aldehydic','fresh'],
  'aromatico':   ['aromatic','herbal','green','lavender'],
  'amargo':      ['bitter','tobacco','green'],
  'citrico':     ['citrus','fresh','aromatic','bergamot','lemon','orange'],
  'amaderado':   ['woody','sandalwood','cedar','vetiver','oud'],
  'maduro':      ['leather','tobacco','amber','oud','woody','rum'],
  'juvenil':     ['fresh','citrus','sweet','aquatic','sport'],
  'masculino':   ['woody','leather','tobacco','aromatic','spicy','animalic'],
  'femenino':    ['floral','sweet','powdery','rose','jasmine','tuberose'],
  'caliente':    ['warm','amber','spicy','oud'],
  'calido':      ['warm','amber','spicy','oud','vanilla','tobacco'],
  'frio':        ['fresh','aquatic','mint','cold','marine'],
  'romantico':   ['floral','rose','sweet','sensual','powdery','vanilla'],
  'misterioso':  ['oud','smoky','dark','incense','leather','amber','intense'],
  'gourmand':    ['gourmand','sweet','vanilla','caramel','chocolate','honey'],
  'oriental':    ['amber','oriental','spicy','resin','incense'],
  'animal':      ['musk','civet','leather','animalic'],
  'humo':        ['smoky','smoke','incense','tobacco'],

  // Notas/acordes en ES → EN (los acordes Parfumo están en inglés)
  'vainilla':   ['vanilla'],
  'rosa':       ['rose'],
  'jazmin':     ['jasmine'],
  'sandalo':    ['sandalwood'],
  'cedro':      ['cedar'],
  'oud':        ['oud','agarwood'],
  'tabaco':     ['tobacco'],
  'cuero':      ['leather'],
  'incienso':   ['incense','frankincense'],
  'ambar':      ['amber'],
  'cafe':       ['coffee'],
  'cacao':      ['chocolate','cacao'],
  'chocolate':  ['chocolate','cacao'],
  'naranja':    ['orange','neroli'],
  'limon':      ['lemon'],
  'bergamota':  ['bergamot'],
  'lavanda':    ['lavender'],
  'menta':      ['mint','peppermint'],
  'pimienta':   ['pepper'],
  'azafran':    ['saffron'],
  'almizcle':   ['musk'],
  'caramelo':   ['caramel','toffee'],
  'miel':       ['honey'],
  'frutal':     ['fruity','peach','apple','pear'],
  'verde':      ['green','grass','leaf'],
  'especiado':  ['spicy','pepper','cinnamon','cardamom','saffron','clove'],
  'pachuli':    ['patchouli'],
  'patchouli':  ['patchouli'],
  'sandia':     ['watermelon'],
  'higo':       ['fig'],
  'iris':       ['iris','orris'],
  'mirra':      ['myrrh'],
  'rum':        ['rum'],
  'ron':        ['rum'],
  'durazno':    ['peach'],
  'melocoton':  ['peach'],
  'fresa':      ['strawberry'],
  'frambuesa':  ['raspberry'],
  'mora':       ['blackberry'],
  'coco':       ['coconut'],
  'tonka':      ['tonka'],
  'almendra':   ['almond'],
  'cardamomo':  ['cardamom'],
  'canela':     ['cinnamon'],
};

const NORM = (s) => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '');

/* Alias de marcas (cortas o coloquiales) → nombre completo como aparece en la
   columna casa del catálogo. Cuando el usuario escribe "YSL" o "TF", queremos
   tratarlo como "yves saint laurent" / "tom ford". */
const BRAND_ALIASES = {
  'ysl': 'yves saint laurent',
  'tf':  'tom ford',
  'ga':  'giorgio armani',
  'ck':  'calvin klein',
  'jpg': 'jean paul gaultier',
  'mfk': 'maison francis kurkdjian',
  'pdm': 'parfums de marly',
  'dg':  'dolce gabbana',
  'cdg': 'comme des garcons',
  'lv':  'louis vuitton',
  'mb':  'montblanc',
  'bvl': 'bvlgari',
  // Apellidos / palabras sueltas que apuntan a casa concreta
  'armani':     'giorgio armani',
  'kurkdjian':  'maison francis kurkdjian',
  'marly':      'parfums de marly',
  'vuitton':    'louis vuitton',
  'rabanne':    'paco rabanne',
  'paco':       'paco rabanne',
  'mugler':     'thierry mugler',
  'tom ford':   'tom ford',
  'rodriguez':  'narciso rodriguez',
  'narciso':    'narciso rodriguez',
  'penhaligon': 'penhaligons',
  'penhaligons':'penhaligons',
};

/* Aplica alias de marcas sobre la query normalizada. Reemplaza palabra completa. */
function expandBrandAliases(qNorm) {
  let out = qNorm;
  for (const [alias, full] of Object.entries(BRAND_ALIASES)) {
    if (alias === full) continue;
    const re = new RegExp(`(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'g');
    out = out.replace(re, (_m, pre, post) => `${pre}${full}${post}`);
  }
  return out;
}

function tokenizeQuery(q) {
  return NORM(q)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS_ES.has(t));
}

function expandConcepts(tokens) {
  const expanded = new Set();
  for (const t of tokens) {
    expanded.add(t);
    const concepts = QUERY_CONCEPTS[t];
    if (concepts) for (const c of concepts) expanded.add(c);
  }
  return expanded;
}

/* Indexa el blob textual de cada perfume una sola vez tras la carga. */
function ensureSearchIndex(catalog) {
  if (catalog.__indexed) return;
  for (const p of catalog) {
    const parts = [
      p.nombre, p.casa, p.familia,
      ...(p.notas?.salida || []),
      ...(p.notas?.corazon || []),
      ...(p.notas?.fondo || []),
      ...(p.acordes || []),
      ...(p.perfumistas || []),
    ];
    p.__blob = NORM(parts.join(' '));
    p.__quality = (p.rating || 0) * Math.log1p(p.rating_count || 0);
  }
  catalog.__indexed = true;
}

/* Index "ligero" de nombres conocidos: top 400 por calidad. La query se
   escanea como substring contra estos nombres normalizados. */
let __famousIndex = null;
function ensureFamousIndex(catalog) {
  if (__famousIndex) return __famousIndex;
  ensureSearchIndex(catalog);
  __famousIndex = catalog
    .slice()
    .sort((a, b) => (b.__quality || 0) - (a.__quality || 0))
    .slice(0, 400)
    .map((p) => ({ p, nameNorm: NORM(p.nombre) }))
    .filter((x) => x.nameNorm.length >= 4);
  return __famousIndex;
}

function detectMentionedPerfumes(query, catalog) {
  const qRaw = NORM(query);
  if (qRaw.length < 4) return [];
  // Expandimos alias de marca (ysl→yves saint laurent) tanto para el match
  // por nombre conocido como para el pattern-based detector.
  const q = expandBrandAliases(qRaw);
  const idx = ensureFamousIndex(catalog);
  const matched = [];
  const seen = new Set();

  // 1) Substring match contra nombres famosos (top 400 por calidad).
  for (const { p, nameNorm } of idx) {
    if (seen.has(p.id)) continue;
    const re = new RegExp(`(^|[^a-z0-9])${nameNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
    if (re.test(q)) {
      matched.push(p); seen.add(p.id);
      if (matched.length >= 5) break;
    }
  }

  // 2) Pattern "NAME de BRAND" / "NAME by BRAND" / "BRAND NAME"
  //    Captura nombres cortos (1-3 chars) que el famous index no detecta:
  //    "Y de YSL", "M de Mancera", etc.
  const patterns = [
    /(?:^|[^a-z0-9])([a-z0-9]{1,12})\s+(?:de|by|of)\s+([a-z][a-z\s]{2,30})/g,
  ];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(q)) !== null) {
      const nameQ  = m[1].trim();
      const brandQ = m[2].trim().split(/\s+/).slice(0, 4).join(' '); // top 4 palabras
      if (!nameQ || !brandQ || STOPWORDS_ES.has(nameQ)) continue;
      // Encuentra perfumes cuya casa contenga el brand AND su nombre sea
      // exactamente nameQ o empiece por "nameQ ".
      const cands = catalog.filter((p) => {
        const casaN = NORM(p.casa);
        const nomN  = NORM(p.nombre);
        const brandMatch = casaN.includes(brandQ) || brandQ.includes(casaN);
        if (!brandMatch) return false;
        return nomN === nameQ || nomN.startsWith(nameQ + ' ');
      });
      cands.sort((a, b) => (b.__quality || 0) - (a.__quality || 0));
      // Sin cap: queremos excluir TODAS las variantes del mismo perfume
      // (Eau de Parfum, Eau de Toilette, Le Parfum, 1964, 2023, etc.).
      for (const p of cands) {
        if (!seen.has(p.id)) { matched.push(p); seen.add(p.id); }
      }
    }
  }

  return matched.slice(0, 20);
}

const MAX_PER_CASA = 3;

function prefilter(query, filters, catalog, cap = LLM_CANDIDATE_CAP) {
  ensureSearchIndex(catalog);
  const baseTokens = tokenizeQuery(query);
  const expandedSet = expandConcepts(baseTokens);

  // Alias de marca: "ysl" añade "yves saint laurent" como keyword.
  // Aplicamos al query normalizado y extraemos las "nuevas" palabras como
  // tokens objetivo (multi-palabra → substring match contra el blob).
  const qExpanded = expandBrandAliases(NORM(query));
  for (const alias in BRAND_ALIASES) {
    const full = BRAND_ALIASES[alias];
    // Si la query contiene el alias (como palabra) o el full name, añade full al set.
    const reAlias = new RegExp(`(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
    if (reAlias.test(NORM(query)) || qExpanded.includes(full)) {
      expandedSet.add(full);
    }
  }

  // Perfumes mencionados: sus acordes y notas pasan al set de keywords
  // (en su versión normalizada). Sus IDs se excluyen del pool de candidatos
  // (el usuario quiere "como X", no X otra vez).
  const mentioned = detectMentionedPerfumes(query, catalog);
  const excludeIds = new Set();
  for (const ref of mentioned) {
    excludeIds.add(ref.id);
    for (const a of (ref.acordes || []))         expandedSet.add(NORM(a));
    for (const n of (ref.notas?.salida || []))   expandedSet.add(NORM(n));
    for (const n of (ref.notas?.corazon || []))  expandedSet.add(NORM(n));
    for (const n of (ref.notas?.fondo || []))    expandedSet.add(NORM(n));
    if (ref.familia) expandedSet.add(NORM(ref.familia));
  }
  const expandedArr = Array.from(expandedSet).filter((k) => k.length >= 3);

  // Modulador: "menos común", "poco común", "raro", "nicho" → invierte el prior
  // de calidad para favorecer perfumes menos populares.
  const lessCommon = /poco\s*com[uú]n|menos\s*com[uú]n|no\s*com[uú]n|raro|nicho|niche/i.test(query || '');

  let pool = catalog;
  if (filters?.familia) pool = pool.filter((p) => p.familia === filters.familia);
  if (filters?.gender)  pool = pool.filter((p) => p.genero === filters.gender || p.genero === 'unisex');
  if (filters?.season)  pool = pool.filter((p) => (p.temporada || []).includes(filters.season));
  if (pool.length === 0) pool = catalog;
  if (excludeIds.size)  pool = pool.filter((p) => !excludeIds.has(p.id));

  const scored = new Array(pool.length);
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    let s = 0;
    // Literal: lo que el usuario escribió tal cual (peso 1.5).
    if (baseTokens.length) {
      for (const t of baseTokens) if (p.__blob.indexOf(t) !== -1) s += 1.5;
    }
    // Expandido (concepto + perfumes referenciados): peso 2.0 — más semántico.
    for (const k of expandedArr) {
      if (p.__blob.indexOf(k) !== -1) s += 2.0;
    }
    // Prior de calidad — peso medio, invertible si "poco común".
    const qPrior = 0.04 * (p.__quality || 0);
    s += lessCommon ? -qPrior * 0.5 : qPrior;
    scored[i] = [s, p];
  }
  scored.sort((a, b) => b[0] - a[0]);

  // Diversificación por casa: máx MAX_PER_CASA candidatos del mismo brand.
  const out = [];
  const casaCount = new Map();
  for (const [, p] of scored) {
    const casa = p.casa || 'unknown';
    const n = casaCount.get(casa) || 0;
    if (n >= MAX_PER_CASA) continue;
    casaCount.set(casa, n + 1);
    out.push(p);
    if (out.length >= cap) break;
  }
  return out;
}

/* ============================================================
   LLAMADA A LA IA
   ============================================================ */
async function getRecommendations(query, filters, catalog) {
  // 1) Prefilter local por keywords (notas, casa, familia, acordes) + prior de calidad.
  const candidates = prefilter(query, filters, catalog, LLM_CANDIDATE_CAP);
  if (candidates.length === 0) {
    throw new Error('No hay candidatos tras el prefiltro. Afloja los filtros o reformula.');
  }

  // 2) Ranking + razonamiento con Claude (vía backend).
  //    El backend formatea el prompt, parsea el JSON y devuelve resultados ya limpios.
  try {
    const ranked = await apiRankLLM(query, filters, candidates);
    if (!ranked.length) {
      throw new Error('El perfumista no ha devuelto recomendaciones. Reformula la consulta.');
    }
    return ranked; // [{ id, score, reasoning }, ...]
  } catch (e) {
    if (e && e.code === 'network') {
      throw new Error('No se ha podido contactar con el perfumista. Comprueba que el servidor esté arrancado.');
    }
    throw new Error(e.message || 'El perfumista no ha podido responder.');
  }
}

/* ============================================================
   FAMILIAS — tinte cromático del frame
   ============================================================ */
const FAMILY_TINT = {
  gourmand:   { from: '#FFF3E0', to: '#FBDCBE', accent: '#C77F3E', soft: '#FDE9D2' },
  oriental:   { from: '#FAF1DC', to: '#F0DDB0', accent: '#A2791B', soft: '#F6E8C7' },
  amaderada:  { from: '#F2EDE2', to: '#D9CFB6', accent: '#7B6940', soft: '#EAE3D0' },
  floral:     { from: '#FFEFF4', to: '#FBD0DD', accent: '#C25577', soft: '#FBDFE8' },
  'cítrica':  { from: '#FBFCEA', to: '#E9EFA8', accent: '#8FA033', soft: '#F2F5C8' },
  chipre:     { from: '#EFF6E9', to: '#CDE4C0', accent: '#557C49', soft: '#DDEAD0' },
  'fougère':  { from: '#E9F4F1', to: '#C7E2DC', accent: '#3F7F73', soft: '#D4E8E2' },
};
const getTint = (fam) => FAMILY_TINT[fam] || { from: '#F5F6F8', to: '#EEEFF2', accent: '#6B7480', soft: '#F0F1F4' };

/* ============================================================
   COMPONENTE RAÍZ
   ============================================================ */
function TopNote() {
  const [view, setView] = useState('search'); // 'search' | 'results' | 'archive' | 'catalog'
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ familia: null, season: null, gender: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [results, setResults] = useState([]);
  const [lastQuery, setLastQuery] = useState('');
  const [lastFilters, setLastFilters] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [history, setHistory] = useState([]);
  const [detail, setDetail] = useState(null); // { perfume, score, reasoning }
  const [showFilters, setShowFilters] = useState(false);
  const [user, setUser] = useState(null);          // sesión activa o null
  const [authView, setAuthView] = useState(null);  // 'login' | 'signup' | 'forgot' | null
  // Token de reseteo que llega en la URL del correo (?reset_token=…)
  const [resetToken, setResetToken] = useState(null);
  // Aviso efímero arriba del todo: { kind: 'ok' | 'err', text }
  const [notice, setNotice] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileMode, setProfileMode] = useState(null); // 'edit' | 'delete' | null

  // Carga del catálogo Parfumo
  const [catalogState, setCatalogState] = useState({ status: 'loading', error: null, count: 0 });

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchCatalog();
        const arr = Array.isArray(data) ? data : data.perfumes;
        if (!Array.isArray(arr) || arr.length === 0) {
          throw new Error('El catálogo está vacío. Ejecuta scripts/ingest_parfumo.py.');
        }
        CATALOG = arr;
        // Indexa el blob de búsqueda eagerly para que la primera query no pague el coste.
        ensureSearchIndex(CATALOG);
        setCatalogState({ status: 'ready', error: null, count: arr.length });
      } catch (e) {
        setCatalogState({
          status: 'error',
          error: e.message || 'No se ha podido cargar el catálogo.',
          count: 0,
        });
      }
    })();
  }, []);

  /* --- Cuenta (solo en el modo completo) --- */

  const showLocal = () => {
    setFavorites(localList(STORAGE_KEYS.FAVORITES));
    setHistory(localList(STORAGE_KEYS.HISTORY));
  };

  const clearAccount = () => {
    endLocalSession();
    setUser(null);
    setProfileOpen(false);
    setProfileMode(null);
    showLocal();
  };

  const showAccount = async (userId) => {
    const view = mergeAccount(
      userId, localList(STORAGE_KEYS.FAVORITES), localList(STORAGE_KEYS.HISTORY));
    setFavorites(view.favorites);
    setHistory(view.history);
    const data = await loadAccount(userId, ACCOUNT_API);
    if (!data) return;
    setFavorites(data.favorites);
    setHistory(data.history);
    if (!data.copied) {
      setNotice({
        kind: 'err',
        text: 'No se ha podido copiar todo a tu cuenta. Se conserva en este navegador y se volverá a intentar.',
      });
    }
  };

  /* Al cargar, y cuando otra pestaña entra o sale de una cuenta. */
  const syncSession = async () => {
    if (!hasSession()) endLocalSession();
    /* La copia de una cuenta no se enseña antes de preguntar si sigue la
       sesión (sin respuesta del servidor, se enseña como hasta ahora). */
    if (localOwner() == null) showLocal();
    const session = await fetchCurrentUser();
    if (!session) {
      setUser(null);
      showLocal();
      return;
    }
    setUser(session);
    beginLocalSession(session.id, 'resume', session.email);
    await showAccount(session.id);
  };

  if (__ACCOUNTS__) useEffect(() => {
    onSessionLost = clearAccount;
    const onStorage = (e) => {
      if (e.key !== OWNER_KEY && e.key !== null) return;
      memoryOwner = null;
      setUser(null);
      setProfileOpen(false);
      setProfileMode(null);
      showLocal();
      syncSession();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      onSessionLost = null;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    (async () => {
      if (__ACCOUNTS__) return syncSession();
      // Carga local (siempre, así la UI no se vacía al recargar offline).
      const localFavs = await loadStorage(STORAGE_KEYS.FAVORITES, []);
      const localHist = await loadStorage(STORAGE_KEYS.HISTORY, []);
      setFavorites(localFavs);
      setHistory(localHist);
    })();
  }, []);

  /* Enlaces que llegan desde el correo. Los parámetros se limpian de la URL
     nada más leerlos: no queremos que un token quede en el historial del
     navegador, en el título de una pestaña compartida ni en un Referer. */
  useEffect(() => {
    if (!__ACCOUNTS__) return;
    const params = new URLSearchParams(window.location.search);
    const verifyTok = params.get('verify_token');
    const resetTok  = params.get('reset_token');
    if (!verifyTok && !resetTok) return;

    params.delete('verify_token');
    params.delete('reset_token');
    const rest = params.toString();
    window.history.replaceState({}, '',
      window.location.pathname + (rest ? '?' + rest : ''));

    if (resetTok) setResetToken(resetTok);
    if (verifyTok) {
      (async () => {
        try {
          const updated = await apiVerifyEmail(verifyTok);
          setNotice({ kind: 'ok', text: 'Email confirmado. Ya está todo listo.' });
          // Si es la sesión de este mismo navegador, refresca el usuario en
          // pantalla para que desaparezca el aviso de "sin confirmar".
          setUser((u) => (u && u.id === updated.id ? { ...u, emailVerified: true } : u));
        } catch (err) {
          setNotice({ kind: 'err', text: err.message || 'No se pudo confirmar el email.' });
        }
      })();
    }
  }, []);

  // El aviso se va solo a los 6 segundos.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  // Cierra modal de auth, dropdown del perfil y submodales con ESC
  useEffect(() => {
    if (!authView && !profileOpen && !profileMode) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setAuthView(null); setProfileOpen(false); setProfileMode(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authView, profileOpen, profileMode]);

  const onAuthSuccess = async (session, mode) => {
    if (!__ACCOUNTS__) return;
    setUser(session);
    setAuthView(null);
    beginLocalSession(session.id, mode, session.email);
    await showAccount(session.id);
  };
  /* >>> cierre: tests/session.test.mjs ejecuta este bloque */
  const onLogout = async () => {
    if (!__ACCOUNTS__) return;
    try {
      await logoutAccount();
    } catch (err) {
      setProfileOpen(false);
      setNotice({ kind: 'err', text: 'No se ha podido cerrar la sesión. Sigues conectado; inténtalo de nuevo.' });
      return;
    }
    clearAccount();
  };
  /* <<< cierre */

  /* Revoca todas las sesiones del usuario, incluida esta. Útil si sospechas
     que alguien más tiene tu cuenta abierta en otro sitio. */
  const onLogoutAll = async () => {
    if (!__ACCOUNTS__) return;
    try {
      await logoutEverywhere();
    } catch (err) {
      setProfileOpen(false);
      if (err.status === 401) {
        clearAccount();
        setNotice({ kind: 'err', text: 'Tu sesión ya no era válida y no se han podido cerrar las demás. Inicia sesión y vuelve a intentarlo.' });
      } else {
        setNotice({ kind: 'err', text: 'No se han podido cerrar las sesiones. Sigues conectado; inténtalo de nuevo.' });
      }
      return;
    }
    clearAccount();
    setNotice({ kind: 'ok', text: 'Se han cerrado todas las sesiones abiertas.' });
  };

  const onProfileUpdated = (updatedUser) => {
    if (!__ACCOUNTS__) return;
    setUser(updatedUser);
    setProfileMode(null);
  };

  const onAccountDeleted = async () => {
    if (!__ACCOUNTS__) return;
    // Tras borrar la cuenta el servidor invalida todo. Limpia local y vuelve a invitado.
    forgetPending(user.id);
    /* La cuenta ya no existe: se sale aunque esta llamada falle. */
    try { await logoutAccount(); } catch (e) { forgetSession(); }
    clearAccount();
  };

  // bloqueo de scroll cuando hay modal
  useEffect(() => {
    if (detail) {
      const orig = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = orig; };
    }
  }, [detail]);

  // ESC cierra modal
  useEffect(() => {
    if (!detail) return;
    const onKey = (e) => { if (e.key === 'Escape') setDetail(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detail]);

  /* >>> busqueda: tests/session.test.mjs ejecuta este bloque */
  async function runQuery(q, f) {
    const baseF = f || filters;
    // Filtro implícito: si el usuario tiene gender en su perfil y no hay
    // gender explícito en la UI, aplicamos su preferencia automáticamente.
    const useF = {
      ...baseF,
      gender: baseF.gender || (user && user.gender) || null,
    };
    setQuery(q);
    setFilters(baseF);
    setLastQuery(q);
    setLastFilters(useF);
    setLoading(true);
    setError(null);
    setResults([]);
    setView('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const owner = __ACCOUNTS__ ? currentOwner() : null;

    try {
      const recs = await getRecommendations(q, useF, CATALOG);
      setResults(recs);

      // Si hay sesión, persistimos en el servidor (el server ya dedupa).
      // Tanto si hay sesión como si no, mantenemos copia local.
      let newHist;
      if (__ACCOUNTS__ && user && ownsLocal(user.id)) {
        try {
          await apiHistoryAdd(q, useF, user.id);
          newHist = mergeAccount(user.id, [], await apiHistoryList()).history;
        } catch {
          const entry = { query: q, filters: useF, timestamp: Date.now() };
          newHist = [entry, ...history.filter((h) => h.query !== q)].slice(0, 10);
        }
      } else {
        const entry = { query: q, filters: useF, timestamp: Date.now() };
        newHist = [entry, ...history.filter((h) => h.query !== q)].slice(0, 10);
      }
      // Si mientras tanto se ha entrado o salido de una cuenta, este historial
      // ya no es el de quien está delante.
      if (__ACCOUNTS__ && currentOwner() !== owner) return;
      setHistory(newHist);
      if (!__ACCOUNTS__ || canStoreLists()) await saveStorage(STORAGE_KEYS.HISTORY, newHist);
    } catch (err) {
      setError(err.message || 'No se ha podido completar la consulta.');
    } finally {
      setLoading(false);
    }
  }

  /* <<< busqueda */

  const onSubmit = () => {
    if (!query.trim() || loading) return;
    if (catalogState.status !== 'ready') return;
    runQuery(query.trim(), filters);
  };

  const onRetry = () => { if (lastQuery) runQuery(lastQuery, lastFilters); };

  /* >>> favorito: tests/session.test.mjs ejecuta este bloque */
  const toggleFavorite = async (id) => {
    if (__ACCOUNTS__ && user && !ownsLocal(user.id)) return;
    const isFav = favorites.includes(id);
    const newFavs = isFav ? favorites.filter((f) => f !== id) : [...favorites, id];
    setFavorites(newFavs);
    if (!__ACCOUNTS__ || canStoreLists()) await saveStorage(STORAGE_KEYS.FAVORITES, newFavs);
    // Sync con backend si hay sesión. Si falla, revertimos.
    if (__ACCOUNTS__ && user) {
      try {
        if (isFav) {
          await apiFavoritesRemove(id, user.id);
          dropPendingFavorite(user.id, id);
        } else {
          await apiFavoritesAdd(id, user.id);
        }
      } catch (err) {
        if (!ownsLocal(user.id)) return;
        setFavorites(favorites);
        if (canStoreLists()) await saveStorage(STORAGE_KEYS.FAVORITES, favorites);
        // eslint-disable-next-line no-console
        console.warn('No se ha podido sincronizar el favorito:', err.message);
      }
    }
  };

  /* <<< favorito */

  const onCardOpen = (data) => setDetail(data);
  const onCloseDetail = () => setDetail(null);

  const onSimilar = (perfume) => {
    setDetail(null);
    const q = `Recomiéndame fragancias similares a ${perfume.nombre} de ${perfume.casa}, con perfil olfativo equivalente; incluye opciones de distintas casas.`;
    runQuery(q, { familia: null, season: null, gender: null });
  };

  const onRunHistory = (h) => runQuery(h.query, h.filters);

  const onPickExample = (ex) => {
    setQuery(ex);
    // foco implícito al cambiar el value
  };

  if (catalogState.status === 'loading') {
    return (
      <div style={{ background: 'var(--bg)', color: 'var(--ink)', minHeight: '100vh' }}>
        <ThemeStyles />
        <BootScreen />
      </div>
    );
  }

  if (catalogState.status === 'error') {
    return (
      <div style={{ background: 'var(--bg)', color: 'var(--ink)', minHeight: '100vh' }}>
        <ThemeStyles />
        <main className="tn-main" style={{ padding: '80px 40px 120px' }}>
          <img src="/topnote/assets/logo.png" alt="Top Note"
               style={{ width: 120, height: 'auto', display: 'block', marginBottom: 24 }} />
          <h1 style={{ fontSize: 36, marginBottom: 16, letterSpacing: '-0.02em' }}>No se ha podido cargar el catálogo</h1>
          <p style={{ color: 'var(--ink-mute)', fontSize: 16, marginBottom: 28, maxWidth: 640 }}>
            {catalogState.error}
          </p>
          <p style={{ color: 'var(--ink-soft)', fontSize: 14, maxWidth: 640 }}>
            Genera el catálogo siguiendo las instrucciones del <code>README.md</code>:<br />
            <code style={{ background: 'var(--bg-soft)', padding: '2px 8px', borderRadius: 4 }}>
              python scripts/ingest_parfumo.py
            </code>
            <br />
            Y sirve la app por HTTP (no <code>file://</code>):
            <br />
            <code style={{ background: 'var(--bg-soft)', padding: '2px 8px', borderRadius: 4 }}>
              python -m http.server 8000
            </code>
          </p>
        </main>
      </div>
    );
  }

  return (
    <div style={{ background: 'var(--bg)', color: 'var(--ink)', minHeight: '100vh' }}>
      <ThemeStyles />
      <ScrollProgress />
      <Header
        view={view}
        setView={setView}
        favoritesCount={favorites.length}
        historyCount={history.length}
        user={user}
        onAvatarClick={() => {
          if (user) setProfileOpen((s) => !s);
          else setAuthView('signup');
        }}
        profileOpen={profileOpen}
        onCloseProfile={() => setProfileOpen(false)}
        onLogout={onLogout}
        onLogoutAll={onLogoutAll}
        onSwitchToLogin={() => { setProfileOpen(false); setAuthView('login'); }}
        onSwitchToSignup={() => { setProfileOpen(false); setAuthView('signup'); }}
        onEditProfile={() => { setProfileOpen(false); setProfileMode('edit'); }}
        onDeleteAccount={() => { setProfileOpen(false); setProfileMode('delete'); }}
      />

      {__ACCOUNTS__ && (
        <>
        {notice && (
          <div className={'tn-notice ' + (notice.kind === 'err' ? 'err' : 'ok')} role="status">
            {notice.text}
          </div>
        )}

        {user && !user.emailVerified && (
          <VerifyEmailBar
            email={user.email}
            onNotice={setNotice}
          />
        )}
        </>
      )}

      <ViewSwitch viewKey={view}>
        {view === 'search' && (
          <SearchView
            query={query}
            setQuery={setQuery}
            onSubmit={onSubmit}
            loading={loading}
            error={error}
            onRetry={onRetry}
            filters={filters}
            setFilters={setFilters}
            showFilters={showFilters}
            setShowFilters={setShowFilters}
            onExample={onPickExample}
          />
        )}

        {view === 'results' && (
          <ResultsView
            query={lastQuery || query}
            filters={lastFilters || filters}
            results={results}
            loading={loading}
            error={error}
            onBack={() => setView('search')}
            onRetry={onRetry}
            onCardOpen={onCardOpen}
            favorites={favorites}
            toggleFavorite={toggleFavorite}
          />
        )}

        {view === 'archive' && (
          <ArchiveView
            favorites={favorites}
            history={history}
            toggleFavorite={toggleFavorite}
            onCardOpen={onCardOpen}
            onRunHistory={onRunHistory}
            onGoSearch={() => setView('search')}
          />
        )}

        {view === 'catalog' && (
          <CatalogView
            favorites={favorites}
            toggleFavorite={toggleFavorite}
            onCardOpen={onCardOpen}
            onGoSearch={() => setView('search')}
          />
        )}
      </ViewSwitch>

      <AnimatePresenceModal>
        {detail && (
          <DetailModal
            {...detail}
            isFavorite={favorites.includes(detail.perfume.id)}
            onToggleFavorite={() => toggleFavorite(detail.perfume.id)}
            onSimilar={() => onSimilar(detail.perfume)}
            onClose={onCloseDetail}
          />
        )}
      </AnimatePresenceModal>

      <AnimatePresenceModal>
        {__ACCOUNTS__ && authView && (
          <AuthModal
            mode={authView}
            setMode={setAuthView}
            onSuccess={onAuthSuccess}
            onClose={() => setAuthView(null)}
          />
        )}
      </AnimatePresenceModal>

      <AnimatePresenceModal>
        {__ACCOUNTS__ && user && profileMode === 'edit' && (
          <EditProfileModal
            user={user}
            onSaved={onProfileUpdated}
            onClose={() => setProfileMode(null)}
          />
        )}
      </AnimatePresenceModal>

      <AnimatePresenceModal>
        {__ACCOUNTS__ && user && profileMode === 'delete' && (
          <DeleteAccountModal
            user={user}
            onDeleted={onAccountDeleted}
            onClose={() => setProfileMode(null)}
          />
        )}
      </AnimatePresenceModal>

      {__ACCOUNTS__ && (
        <AnimatePresenceModal>
          {resetToken && (
            <ResetPasswordModal
              token={resetToken}
              onDone={() => {
                setResetToken(null);
                // El reseteo revoca todas las sesiones: hay que volver a entrar.
                forgetSession();
                clearAccount();
                setNotice({ kind: 'ok', text: 'Contraseña cambiada. Inicia sesión con la nueva.' });
                setAuthView('login');
              }}
              onClose={() => setResetToken(null)}
            />
          )}
        </AnimatePresenceModal>
      )}
    </div>
  );
}

/** AnimatePresence opcional para el modal: si la librería no carga, render directo. */
function AnimatePresenceModal({ children }) {
  if (!AnimatePresence) return <>{children}</>;
  return <AnimatePresence>{children}</AnimatePresence>;
}

/* ============================================================
   VERIFY EMAIL BAR — recordatorio mientras la cuenta esté sin confirmar.
   ============================================================ */
function VerifyEmailBar({ email, onNotice }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const resend = async () => {
    if (busy || sent) return;
    setBusy(true);
    try {
      await apiResendVerification(email);
      setSent(true);
      onNotice({ kind: 'ok', text: `Enlace reenviado a ${email}.` });
    } catch (err) {
      onNotice({ kind: 'err', text: err.message || 'No se ha podido reenviar el enlace.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tn-verify-bar" role="status">
      <span>
        Tu email <strong>{email}</strong> está sin confirmar. Revisa tu bandeja
        para asegurar la cuenta.
      </span>
      <button type="button" onClick={resend} disabled={busy || sent}>
        {busy ? 'Enviando…' : sent ? 'Enlace enviado' : 'Reenviar enlace'}
      </button>
    </div>
  );
}

/* ============================================================
   RESET PASSWORD MODAL — se abre solo al entrar con ?reset_token=…
   ============================================================ */
function ResetPasswordModal({ token, onDone, onClose }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (password.length < 6) {
      setError('La contraseña necesita al menos 6 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las dos contraseñas no coinciden.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await apiResetPassword(token, password);
      onDone();
    } catch (err) {
      setError(err.message || 'No se ha podido cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  const BgEl = motion ? motion.div : 'div';
  const PanelEl = motion ? motion.div : 'div';
  const bgMotion = motion ? {
    initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 },
    transition: { duration: 0.22, ease: EASE_CINE },
  } : {};
  const panelMotion = motion ? {
    initial: { opacity: 0, y: 24, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 18, scale: 0.97 },
    transition: { duration: 0.4, ease: EASE_CINE },
  } : {};

  return (
    <BgEl className="tn-modal-bg tn-auth-bg" onClick={onClose} {...bgMotion}>
      <PanelEl
        className="tn-auth"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true"
        {...panelMotion}
      >
        <button className="tn-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>

        <div className="tn-auth-head">
          <img src="/topnote/assets/logo.png" alt="" aria-hidden="true" className="tn-auth-logo" />
          <h2 className="tn-auth-title">Elige una <em>contraseña.</em></h2>
          <p className="tn-auth-sub">
            Al guardarla se cerrarán todas las sesiones abiertas de tu cuenta.
          </p>
        </div>

        <form className="tn-auth-form" onSubmit={submit} noValidate>
          <label className="tn-auth-field">
            <span className="tn-auth-label">Contraseña nueva</span>
            <div className="tn-auth-pass">
              <input
                type={showPass ? 'text' : 'password'} value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
                disabled={busy}
                minLength={6}
                autoFocus
              />
              <button
                type="button"
                className="tn-auth-pass-toggle"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPass ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </label>

          <label className="tn-auth-field">
            <span className="tn-auth-label">Repítela</span>
            <input
              type={showPass ? 'text' : 'password'} value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              placeholder="La misma otra vez"
              disabled={busy}
            />
          </label>

          {error && <div className="tn-auth-err">{error}</div>}

          <button type="submit" className="tn-auth-submit" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar contraseña'}
            {!busy && <SvgArrowRightThick size={14} />}
          </button>
        </form>
      </PanelEl>
    </BgEl>
  );
}

/* ============================================================
   ESTILOS GLOBALES — clonando el lenguaje visual del HTML original
   ============================================================ */
function ThemeStyles() {
  return (
    <style>{`
      :root {
        /* Surfaces — capas refinadas, paper-like */
        --bg:         #FFFFFF;
        --bg-paper:   #FAF8F4;   /* crema editorial sutil */
        --bg-soft:    #F2F3F6;
        --bg-card:    #FAFAFB;
        --bg-deep:    #0B1018;   /* dark cinemático para acentos invertidos */
        /* Tinta — escala más rica */
        --ink:        #0B0F19;
        --ink-soft:   #1F2433;
        --ink-mute:   #5B6373;
        --ink-faint:  #8E95A4;
        /* Líneas */
        --line:       #ECEDF0;
        --hairline:   #E1E3E8;
        /* Azul cian refinado + acompañante profundo */
        --blue:       #4FB5E8;
        --blue-press: #2696D1;
        --blue-deep:  #1B4D6E;
        --blue-soft:  #E8F4FB;
        --blue-glow:  rgba(79,181,232,0.18);
        /* Acento editorial — gold cálido para eyebrows premium */
        --gold:       #A78B5E;
        --gold-soft:  #EFE6D6;
        /* Sombras editoriales */
        --shadow-1: 0 1px 2px rgba(11,15,25,0.04), 0 1px 1px rgba(11,15,25,0.03);
        --shadow-2: 0 2px 6px rgba(11,15,25,0.05), 0 8px 24px -8px rgba(11,15,25,0.08);
        --shadow-3: 0 6px 14px rgba(11,15,25,0.06), 0 22px 50px -20px rgba(11,15,25,0.20);
        /* Type scale modular (1.250 — major third) */
        --t-12: 12px;
        --t-13: 13px;
        --t-14: 14px;
        --t-15: 15px;
        --t-17: 17px;
        --t-19: 19px;
        --t-22: 22px;
        --t-28: 28px;
        --t-36: 36px;
        --t-48: 48px;
        --t-64: 64px;
        /* Spacing rhythm (4/8 pt) */
        --s-1: 4px;  --s-2: 8px;  --s-3: 12px; --s-4: 16px;
        --s-5: 24px; --s-6: 32px; --s-7: 48px; --s-8: 64px;
        --s-9: 96px; --s-10: 128px;
        /* Type families */
        --font-sans: "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        --font-serif: "Playfair Display", "Cormorant", "EB Garamond", Georgia, serif;
        --font-mono: ui-monospace, "SF Mono", "Geist Mono", Consolas, monospace;
      }

      *, *::before, *::after { box-sizing: border-box; }
      html, body {
        margin: 0; padding: 0;
        background: var(--bg);
        overflow-x: hidden;
        color: var(--ink);
        font-family: var(--font-sans);
        font-size: var(--t-15);
        line-height: 1.55;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        text-rendering: optimizeLegibility;
        font-feature-settings: "ss01", "cv11";
        font-variant-numeric: tabular-nums;
      }
      ::selection { background: var(--blue-glow); color: var(--ink); }
      button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; }
      input { font: inherit; }

      /* Layout */
      .tn-main { max-width: 1400px; margin: 0 auto; padding: 0 40px; }

      /* ─── Header ───────────────────────────────────────────────── */
      .tn-header {
        position: sticky; top: 0; z-index: 50;
        background: rgba(255,255,255,0.72);
        backdrop-filter: saturate(1.5) blur(18px);
        -webkit-backdrop-filter: saturate(1.5) blur(18px);
        border-bottom: 1px solid transparent;
        background-image:
          linear-gradient(rgba(255,255,255,0.72), rgba(255,255,255,0.72)),
          linear-gradient(90deg, transparent 0%, var(--hairline) 18%, var(--hairline) 82%, transparent 100%);
        background-origin: padding-box, border-box;
        background-clip: padding-box, border-box;
        background-repeat: no-repeat;
        background-position: 0 0, 0 100%;
        background-size: 100% calc(100% - 1px), 100% 1px;
      }
      .tn-head {
        max-width: 1400px; margin: 0 auto;
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 40px; gap: 24px;
      }
      .tn-brand {
        display: inline-flex; align-items: center;
        gap: 10px;
        padding: 0;
        transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
      }
      .tn-brand:hover { transform: translateY(-1px); }
      .tn-brand:active { transform: translateY(0); opacity: 0.85; }
      .tn-brand-logo {
        height: 72px;
        width: auto;
        display: block;
        object-fit: contain;
        /* Recorta el padding decorativo del PNG */
        margin: -14px 0;
      }
      .tn-brand-word {
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 26px;
        line-height: 1;
        letter-spacing: -0.005em;
        color: var(--ink);
        font-feature-settings: "lnum";
      }
      .tn-brand-word em {
        font-style: italic;
        color: var(--blue-deep);
      }
      @media (max-width: 980px) {
        .tn-brand-logo { height: 56px; margin: -10px 0; }
        .tn-brand-word { font-size: 22px; }
      }
      @media (max-width: 560px) {
        .tn-brand-word { display: none; }
      }
      .tn-nav { display: flex; gap: 2px; font-size: 14px; font-weight: 500; position: relative; }
      .tn-nav button {
        position: relative;
        padding: 8px 14px; border-radius: 8px; color: var(--ink-mute);
        transition: color 0.18s ease;
        isolation: isolate;
      }
      .tn-nav button:hover { color: var(--ink); }
      .tn-nav button.on { color: var(--ink); }
      .tn-nav-ind {
        position: absolute; inset: 0; z-index: -1;
        background: var(--bg-soft);
        border-radius: 8px;
      }
      .tn-nav-label { position: relative; z-index: 1; }
      .tn-nav button .pip {
        display: inline-block; margin-left: 6px;
        background: var(--blue); color: #fff;
        font-size: 10.5px; font-weight: 600;
        padding: 1px 6px; border-radius: 999px;
        vertical-align: 1px;
        position: relative; z-index: 1;
      }
      .tn-head-r { display: flex; align-items: center; gap: 8px; }
      .tn-iconbtn {
        width: 38px; height: 38px; border-radius: 999px;
        display: inline-flex; align-items: center; justify-content: center;
        color: var(--ink-mute);
        transition: background 0.2s ease, color 0.2s ease, transform 0.25s cubic-bezier(0.22,1,0.36,1);
        position: relative;
      }
      .tn-iconbtn:hover {
        background: var(--bg-soft); color: var(--ink);
        transform: translateY(-1px);
      }
      .tn-iconbtn.on { background: var(--blue-soft); color: var(--blue-press); }
      .tn-iconbtn .badge-num {
        position: absolute; top: 2px; right: 2px;
        min-width: 14px; height: 14px; padding: 0 3px;
        border-radius: 999px; background: var(--blue); color: #fff;
        font-size: 9.5px; font-weight: 700; line-height: 14px;
        font-variant-numeric: tabular-nums;
        display: flex; align-items: center; justify-content: center;
        box-shadow: 0 0 0 2px var(--bg);
      }
      .tn-av-wrap { position: relative; }
      .tn-av {
        width: 38px; height: 38px; border-radius: 50%;
        background: var(--bg-soft);
        border: 1px solid var(--hairline);
        color: var(--ink-mute);
        font-family: var(--font-serif);
        font-style: italic;
        font-weight: 500;
        font-size: 15px;
        letter-spacing: 0;
        display: flex; align-items: center; justify-content: center;
        cursor: pointer;
        transition: transform 0.28s cubic-bezier(0.22,1,0.36,1),
                    box-shadow 0.28s ease, border-color 0.22s ease, color 0.22s ease;
      }
      .tn-av:hover {
        transform: translateY(-1px);
        border-color: var(--ink);
        color: var(--ink);
      }
      .tn-av.on {
        color: #fff;
        border-color: transparent;
        box-shadow: inset 0 0 0 1px rgba(255,255,255,0.10), var(--shadow-2);
      }
      .tn-av.on:hover { box-shadow: inset 0 0 0 1px rgba(255,255,255,0.16), var(--shadow-3); }
      .tn-av-tip {
        position: absolute; top: calc(100% + 8px); right: 0;
        font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase;
        font-weight: 600; color: var(--ink-faint);
        white-space: nowrap; pointer-events: none;
        opacity: 0; transform: translateY(-4px);
        transition: opacity 0.22s ease, transform 0.22s ease;
      }
      .tn-av-wrap:hover .tn-av-tip { opacity: 1; transform: translateY(0); }

      /* ─── Profile menu (dropdown) ───────────────────────────── */
      .tn-pm {
        position: absolute;
        top: calc(100% + 12px); right: 0;
        width: 320px;
        background: var(--bg);
        border: 1px solid var(--hairline);
        border-radius: 16px;
        box-shadow: var(--shadow-3);
        padding: 18px;
        z-index: 60;
      }
      .tn-pm-head {
        display: flex; align-items: center; gap: 12px;
        padding-bottom: 14px;
        border-bottom: 1px solid var(--hairline);
      }
      .tn-pm-av {
        width: 48px; height: 48px; border-radius: 50%;
        background: var(--ink); color: #fff;
        font-family: var(--font-serif); font-style: italic; font-weight: 500;
        font-size: 20px;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
        box-shadow: inset 0 0 0 1px rgba(255,255,255,0.10);
      }
      .tn-pm-id { display: flex; flex-direction: column; min-width: 0; }
      .tn-pm-name {
        font-family: var(--font-sans);
        font-size: 15px; font-weight: 500;
        color: var(--ink); letter-spacing: -0.005em;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .tn-pm-email {
        font-size: 12.5px; color: var(--ink-mute);
        font-variant-numeric: tabular-nums;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .tn-pm-stats {
        display: grid; grid-template-columns: 1fr 1fr 1.2fr;
        gap: 10px;
        padding: 14px 0;
        border-bottom: 1px solid var(--hairline);
      }
      .tn-pm-stats > div { display: flex; flex-direction: column; gap: 2px; }
      .tn-pm-stat-v {
        font-family: var(--font-sans);
        font-size: 19px; font-weight: 500; color: var(--ink);
        letter-spacing: -0.018em;
        font-variant-numeric: tabular-nums;
      }
      .tn-pm-stat-l {
        font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em;
        color: var(--ink-faint); font-weight: 600;
      }
      .tn-pm-actions {
        display: flex; flex-direction: column; gap: 6px;
        padding-top: 14px;
      }
      .tn-pm-btn {
        display: inline-flex; align-items: center; justify-content: space-between;
        gap: 8px;
        padding: 10px 14px; border-radius: 10px;
        font-size: 13.5px; font-weight: 500;
        background: var(--bg-soft); color: var(--ink);
        transition: background 0.22s ease, color 0.22s ease;
      }
      .tn-pm-btn:hover { background: var(--ink); color: #fff; }
      .tn-pm-btn.ghost { background: transparent; }
      .tn-pm-btn.ghost:hover { background: var(--bg-soft); color: var(--ink); }
      .tn-pm-btn.danger { color: #B8412B; }
      .tn-pm-btn.danger:hover { background: #FBE9E5; color: #8C2D14; }
      .tn-pm-sep {
        height: 1px; background: var(--hairline);
        margin: 6px -4px 2px;
      }

      /* ─── Auth modal ───────────────────────────────────────── */
      .tn-auth-bg { z-index: 110; }
      .tn-auth {
        position: relative;
        background: var(--bg);
        border-radius: 22px;
        width: 100%; max-width: 480px;
        padding: 40px 40px 36px;
        box-shadow: var(--shadow-3);
      }
      .tn-auth-head { text-align: center; margin-bottom: 28px; }
      .tn-auth-logo {
        width: 64px; height: auto; display: block;
        margin: 0 auto 14px;
      }
      .tn-auth-title {
        font-family: var(--font-sans);
        font-size: 30px; font-weight: 500;
        letter-spacing: -0.025em; line-height: 1.1;
        color: var(--ink);
      }
      .tn-auth-title em {
        font-family: var(--font-serif); font-style: italic; font-weight: 500;
        color: var(--blue-deep);
      }
      .tn-auth-sub {
        font-family: var(--font-serif); font-style: italic;
        color: var(--ink-mute); margin-top: 8px;
        font-size: 14.5px; letter-spacing: -0.003em;
      }

      .tn-auth-tabs {
        position: relative;
        display: grid; grid-template-columns: 1fr 1fr;
        background: var(--bg-paper);
        border: 1px solid var(--hairline);
        border-radius: 999px;
        padding: 4px;
        margin-bottom: 22px;
      }
      .tn-auth-tab {
        position: relative; z-index: 1;
        padding: 9px 0;
        font-size: 13px; font-weight: 500;
        color: var(--ink-mute);
        transition: color 0.22s ease;
      }
      .tn-auth-tab.on { color: #fff; }
      .tn-auth-tab-ind {
        position: absolute; top: 4px; bottom: 4px; left: 4px;
        width: calc(50% - 4px);
        background: var(--ink); border-radius: 999px;
        transition: transform 0.4s cubic-bezier(0.22,1,0.36,1);
        z-index: 0;
      }
      .tn-auth-tab-ind.right { transform: translateX(100%); }

      .tn-auth-form { display: flex; flex-direction: column; gap: 14px; }
      .tn-auth-field { display: flex; flex-direction: column; gap: 6px; }
      .tn-auth-label {
        font-size: 10px; font-weight: 600; color: var(--ink-faint);
        text-transform: uppercase; letter-spacing: 0.14em;
      }
      .tn-auth-field input {
        font-family: var(--font-sans);
        font-size: 15px;
        padding: 12px 14px;
        background: var(--bg);
        border: 1px solid var(--hairline);
        border-radius: 12px;
        color: var(--ink);
        letter-spacing: -0.005em;
        outline: 0;
        transition: border-color 0.22s ease, box-shadow 0.22s ease, background 0.22s ease;
      }
      .tn-auth-field input::placeholder { color: var(--ink-faint); }
      .tn-auth-field input:focus {
        border-color: var(--blue);
        box-shadow: 0 0 0 4px var(--blue-glow);
      }
      .tn-auth-field input:disabled { opacity: 0.5; cursor: not-allowed; }
      .tn-auth-pass { position: relative; }
      .tn-auth-pass input { width: 100%; padding-right: 80px; }
      .tn-auth-pass-toggle {
        position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
        font-size: 11px; font-weight: 600; color: var(--ink-mute);
        padding: 6px 10px; border-radius: 999px;
        text-transform: uppercase; letter-spacing: 0.1em;
        transition: color 0.18s ease, background 0.18s ease;
      }
      .tn-auth-pass-toggle:hover { background: var(--bg-soft); color: var(--ink); }

      .tn-auth-err {
        background: #FBE9E5; border: 1px solid #F2C5BA;
        color: #8C2D14;
        font-size: 13px; padding: 10px 14px; border-radius: 10px;
        letter-spacing: -0.003em;
      }

${__ACCOUNTS__ ? `      /* Una ventana de cuentas que no cabe se desplaza entera; si cabe, los
         márgenes automáticos la dejan centrada como antes. */
      .tn-auth-bg { overflow-y: auto; overscroll-behavior: contain; }
      .tn-auth-bg > .tn-auth { margin-top: auto; margin-bottom: auto; }

      /* Confirmación tras pedir el enlace de recuperación. */
      .tn-auth-ok {
        background: #E9F3EC; border: 1px solid #BEDCC7;
        color: #1F5B36;
        font-size: 13px; line-height: 1.5; padding: 12px 14px; border-radius: 10px;
        letter-spacing: -0.003em;
      }

      /* "¿Has olvidado tu contraseña?" */
      .tn-auth-forgot { margin: -4px 0 0; text-align: right; }
      .tn-auth-forgot button {
        background: none; border: none; padding: 0; cursor: pointer;
        font: inherit; font-size: 12.5px; color: var(--ink-mute);
        text-decoration: underline; text-underline-offset: 3px;
        transition: color 0.2s ease;
      }
      .tn-auth-forgot button:hover { color: var(--ink); }

      /* Banda fija bajo la cabecera mientras el email siga sin confirmar. */
      .tn-verify-bar {
        /* En flujo normal, no sticky: la cabecera ya ocupa top:0 y dos
           elementos pegados al mismo borde se solapan al hacer scroll. */
        position: relative; z-index: 39;
        display: flex; align-items: center; justify-content: center;
        flex-wrap: wrap; gap: 8px 16px;
        padding: 10px 20px;
        background: #FDF3E3; border-bottom: 1px solid #EBD9B8;
        color: #6B4B12; font-size: 13px; letter-spacing: -0.003em;
      }
      .tn-verify-bar strong { font-weight: 600; }
      .tn-verify-bar button {
        background: #6B4B12; color: #fff; border: none;
        padding: 6px 14px; border-radius: 999px;
        font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer;
        transition: opacity 0.2s ease;
      }
      .tn-verify-bar button:hover:not(:disabled) { opacity: 0.85; }
      .tn-verify-bar button:disabled { opacity: 0.5; cursor: default; }

      /* Aviso flotante (email confirmado, sesiones cerradas…). */
      .tn-notice {
        /* Abajo, no arriba: arriba compite con la cabecera y con la banda de
           verificación, y acababa tapándolas. */
        position: fixed; left: 50%; bottom: 32px; transform: translateX(-50%);
        z-index: 120; max-width: min(92vw, 460px);
        padding: 12px 20px; border-radius: 999px;
        font-size: 13.5px; letter-spacing: -0.003em; text-align: center;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16);
        animation: tn-notice-in 0.32s ease both;
      }
      .tn-notice.ok  { background: #16233d; color: #fff; }
      .tn-notice.err { background: #8C2D14; color: #fff; }
      @keyframes tn-notice-in {
        from { opacity: 0; transform: translate(-50%, 10px); }
        to   { opacity: 1; transform: translate(-50%, 0); }
      }
      @media (prefers-reduced-motion: reduce) {
        .tn-notice { animation: none; }
      }

` : ''}      .tn-auth-submit {
        margin-top: 4px;
        display: inline-flex; align-items: center; justify-content: center; gap: 8px;
        padding: 13px 20px; border-radius: 999px;
        background: var(--ink); color: #fff;
        font-size: 14px; font-weight: 500;
        letter-spacing: -0.005em;
        transition: background 0.22s ease, transform 0.28s cubic-bezier(0.22,1,0.36,1),
                    box-shadow 0.28s ease;
        box-shadow: var(--shadow-2);
      }
      .tn-auth-submit:hover:not(:disabled) {
        background: var(--bg-deep); transform: translateY(-2px); box-shadow: var(--shadow-3);
      }
      .tn-auth-submit:disabled { opacity: 0.6; cursor: not-allowed; }

      .tn-auth-switch {
        font-size: 13px; color: var(--ink-mute);
        text-align: center; margin-top: 6px;
      }
      .tn-auth-switch button {
        color: var(--blue-press); font-weight: 500;
        text-decoration: underline; text-underline-offset: 3px;
      }
      .tn-auth-switch button:hover { color: var(--blue-deep); }
      .tn-auth-note {
        text-align: center;
        font-size: 11px;
        color: var(--ink-faint);
        letter-spacing: 0.02em;
        margin-top: 8px;
        font-family: var(--font-serif); font-style: italic;
      }

      /* Gender picker — segmented control */
      .tn-gender-picker {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        background: var(--bg-paper);
        border: 1px solid var(--hairline);
        border-radius: 14px;
        padding: 4px;
      }
      .tn-gender-opt {
        padding: 10px 8px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 500;
        color: var(--ink-mute);
        background: transparent;
        text-align: center;
        letter-spacing: -0.003em;
        transition: background 0.22s ease, color 0.22s ease, transform 0.25s cubic-bezier(0.22,1,0.36,1);
      }
      .tn-gender-opt:hover:not(:disabled) { color: var(--ink); }
      .tn-gender-opt.on {
        background: var(--ink); color: #fff;
        box-shadow: var(--shadow-1);
      }
      .tn-gender-opt:disabled { opacity: 0.5; cursor: not-allowed; }

      /* Edit profile — avatar grande arriba */
      .tn-auth-av {
        width: 64px; height: 64px; border-radius: 50%;
        background: var(--ink); color: #fff;
        font-family: var(--font-serif); font-style: italic; font-weight: 500;
        font-size: 28px; letter-spacing: -0.02em;
        display: flex; align-items: center; justify-content: center;
        margin: 0 auto 14px;
        box-shadow: inset 0 0 0 1px rgba(255,255,255,0.10);
      }

      /* Delete confirm — callout + tono peligro */
      .tn-auth-danger {
        border-top: 3px solid #B8412B;
      }
      .tn-auth-callout {
        display: flex; flex-direction: column; gap: 4px;
        padding: 14px 16px; border-radius: 12px;
        background: #FBE9E5; border: 1px solid #F2C5BA;
        margin-bottom: 18px;
      }
      .tn-auth-callout-label {
        font-size: 10px; font-weight: 600; color: #8C2D14;
        text-transform: uppercase; letter-spacing: 0.14em;
      }
      .tn-auth-callout-value {
        font-size: 15px; color: #8C2D14;
        font-variant-numeric: tabular-nums;
        word-break: break-all;
      }
      .tn-auth-field code {
        background: var(--bg-soft);
        border: 1px solid var(--hairline);
        padding: 0 5px; border-radius: 4px;
        font-family: var(--font-mono);
        font-size: 11px; font-weight: 600; color: var(--ink);
        letter-spacing: 0;
      }
      .tn-auth-submit.danger {
        background: #B8412B;
        box-shadow: 0 4px 14px rgba(184,65,43,0.22);
      }
      .tn-auth-submit.danger:hover:not(:disabled) {
        background: #8C2D14;
        box-shadow: 0 8px 22px rgba(184,65,43,0.32);
      }


      @media (max-width: 560px) {
        .tn-auth { padding: 28px 24px 24px; }
        .tn-auth-title { font-size: 24px; }
        .tn-pm { width: 280px; right: -8px; }
      }

      /* ─── Hero ─────────────────────────────────────────────────── */
      /* ── Fondo atmosférico global ─────────────────────────────── */
      body {
        background: #FAF8F3;
      }
      body::before {
        content: '';
        position: fixed;
        inset: 0;
        background:
          radial-gradient(ellipse 80% 60% at 8% 20%,  rgba(167,139,94,0.13) 0%, transparent 60%),
          radial-gradient(ellipse 60% 50% at 95% 80%, rgba(79,181,232,0.11) 0%, transparent 58%),
          radial-gradient(ellipse 50% 40% at 60% 0%,  rgba(79,181,232,0.07) 0%, transparent 52%),
          radial-gradient(ellipse 40% 30% at 30% 95%, rgba(167,139,94,0.07) 0%, transparent 50%);
        pointer-events: none;
        z-index: 0;
      }
      .tn-main { position: relative; z-index: 1; }


      /* ── Stats bar ────────────────────────────────────────────── */
      .tn-stats {
        display: flex; gap: 28px; flex-wrap: wrap;
        margin-top: 24px;
        padding-top: 20px;
        border-top: 1px solid var(--hairline);
      }
      .tn-stats-item { display: flex; flex-direction: column; gap: 2px; }
      .tn-stats-num {
        font-size: 22px; font-weight: 600; letter-spacing: -0.03em; color: var(--ink);
      }
      .tn-stats-label {
        font-size: 12px; color: var(--ink-mute); font-weight: 500;
        text-transform: uppercase; letter-spacing: 0.06em;
      }


      .tn-hero { padding: 72px 0 48px; display: grid; gap: 0; position: relative; }

      /* Home hero: dos columnas con animación a la derecha. La vista Archive
         sigue usando .tn-hero sin modificador (una columna). */
      .tn-hero.tn-hero--home {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
        gap: 0;
        align-items: stretch;
        min-height: calc(100vh - 72px);
        padding: 0;
      }
      .tn-hero--home .tn-hero-left  {
        display: flex; flex-direction: column; justify-content: center;
        min-width: 0; padding: 64px 40px 64px 0;
      }
      .tn-hero--home .tn-hero-right {
        display: flex; align-items: center; justify-content: center;
        position: relative; min-width: 0;
      }

      .tn-folio {
        display: flex; align-items: baseline; gap: 10px;
        width: 100%; max-width: 420px;
      }
      .tn-folio-l {
        font-family: var(--font-serif); font-style: italic;
        font-size: 19px; color: var(--blue-deep); white-space: nowrap;
      }
      .tn-folio-dots {
        flex: 1; min-width: 20px; height: 6px;
        align-self: flex-end; margin-bottom: 5px;
        background: radial-gradient(circle, var(--ink-faint) 1.1px, transparent 1.6px) 0 50% / 7px 6px repeat-x;
        clip-path: inset(0 100% 0 0);
      }
      .tn-folio.go .tn-folio-dots { animation: tn-folio-in 1s cubic-bezier(.22,1,.36,1) .1s forwards; }
      @keyframes tn-folio-in { to { clip-path: inset(0 0 0 0); } }
      .tn-folio-n {
        font-feature-settings: "tnum"; font-weight: 500;
        color: var(--ink-soft); white-space: nowrap;
      }
      .tn-sr {
        position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
        overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
      }
      @media (prefers-reduced-motion: reduce) {
        .tn-folio-dots { clip-path: none; }
        .tn-folio.go .tn-folio-dots { animation: none; }
      }
      .tn-title {
        font-family: var(--font-sans);
        font-size: clamp(52px, 6.8vw, 96px);
        line-height: 0.92;
        letter-spacing: -0.045em;
        font-weight: 500;
        margin-top: 20px;
        max-width: 13ch;
        text-wrap: balance;
        color: var(--ink);
      }
      .tn-title em {
        font-family: var(--font-serif);
        font-style: italic;
        font-weight: 500;
        color: var(--blue-deep);
        letter-spacing: -0.025em;
        position: relative; display: inline-block;
        padding-right: 0.04em;
      }
      .tn-title em::after {
        content: ""; position: absolute;
        left: 0.04em; right: 0.10em; bottom: -0.08em;
        height: 0.06em; border-radius: 999px;
        background: linear-gradient(90deg,
          rgba(79,181,232,0.0) 0%,
          rgba(79,181,232,0.7) 16%,
          rgba(79,181,232,0.95) 50%,
          rgba(79,181,232,0.7) 84%,
          rgba(79,181,232,0.0) 100%);
        transform: scaleX(0); transform-origin: left center;
        animation: tn-emUnderline 1.3s 1.05s cubic-bezier(0.22,1,0.36,1) forwards;
        pointer-events: none;
      }
      @keyframes tn-emUnderline {
        0%   { transform: scaleX(0); opacity: 0; }
        100% { transform: scaleX(1); opacity: 1; }
      }
      .tn-sub {
        color: var(--ink-mute);
        font-size: var(--t-17);
        line-height: 1.6;
        margin-top: 14px;
        max-width: 100%;
        letter-spacing: -0.003em;
      }
      .tn-sub b { color: var(--ink-soft); font-weight: 500; }

      /* ─── Hero bottle 3D (Three.js canvas) ─────────────────────── */
      .tn-bottle-stage {
        width: 88%;
        max-width: 560px;
        height: 80%;
        min-height: 480px;
        max-height: 760px;
        position: relative;
        margin: 0 auto;
      }
      .tn-bottle-stage::before {
        /* Sombra ambiental difusa bajo la botella */
        content: ""; position: absolute; left: 16%; right: 16%;
        bottom: 3%; height: 32px; border-radius: 50%;
        background: radial-gradient(ellipse at center, rgba(10,15,31,0.15), transparent 70%);
        filter: blur(10px);
        pointer-events: none;
        z-index: 0;
      }
      .tn-bottle-stage::after {
        /* Aureola sutil — atmósfera ligera, no cinemática */
        content: ""; position: absolute; left: 4%; right: 4%;
        top: 20%; height: 65%; border-radius: 50%;
        background: radial-gradient(ellipse at 50% 55%,
          rgba(212,175,55,0.10) 0%,
          rgba(79,181,232,0.12) 45%,
          transparent 72%);
        filter: blur(24px);
        pointer-events: none;
        z-index: 0;
      }
      .tn-bottle-3d {
        position: relative; z-index: 1;
        width: 100%; height: 100%;
        touch-action: pan-y;
      }
      .tn-bottle-3d > div { width: 100%; height: 100%; }
      .tn-mist-btn {
        position: absolute; inset: 0; z-index: 2;
        background: none; border: 0; padding: 0; margin: 0;
        pointer-events: none;
      }
      .tn-mist-btn:focus-visible {
        outline: 2px solid var(--blue-press); outline-offset: -6px;
      }
      .tn-bottle-3d canvas {
        display: block;
        width: 100% !important;
        height: 100% !important;
      }

      /* Composer */
      .tn-composer {
        position: relative;
        margin-top: 28px; max-width: 100%;
        display: grid; grid-template-columns: 1fr auto;
        gap: 14px; align-items: center;
        border-bottom: 1px solid var(--ink);
        padding-bottom: 14px;
        transition: border-color 0.25s ease;
      }
      .tn-composer::before {
        /* indicador editorial: pequeña marca a la izquierda */
        content: ""; position: absolute; left: -16px; top: 50%;
        width: 6px; height: 6px; border-radius: 50%;
        background: var(--blue); transform: translateY(-50%);
        opacity: 0; transition: opacity 0.3s ease;
      }
      .tn-composer:focus-within::before { opacity: 1; }
      .tn-composer::after {
        content: ""; position: absolute; left: 0; right: 0; bottom: -1px;
        height: 1.5px; background: var(--blue);
        transform: scaleX(0); transform-origin: left center;
        transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .tn-composer:focus-within { border-color: transparent; }
      .tn-composer:focus-within::after { transform: scaleX(1); }
      .tn-composer input {
        width: 100%; border: 0; outline: 0; background: transparent;
        font-family: var(--font-sans);
        font-size: 23px; font-weight: 400; color: var(--ink);
        padding: 14px 0; letter-spacing: -0.015em;
        line-height: 1.35;
      }
      .tn-composer input::placeholder {
        color: var(--ink-faint);
        font-style: italic;
        font-family: var(--font-serif);
        font-weight: 400;
        letter-spacing: -0.01em;
      }
      .tn-go {
        width: 54px; height: 54px; border-radius: 50%;
        background: var(--blue); color: #fff;
        display: inline-flex; align-items: center; justify-content: center;
        transition: transform 0.28s cubic-bezier(0.22,1,0.36,1),
                    background 0.18s ease,
                    box-shadow 0.28s ease;
        box-shadow: 0 6px 20px rgba(79,181,232,0.45);
        position: relative; overflow: hidden;
      }
      .tn-go::before {
        content: ""; position: absolute; inset: 0; border-radius: inherit;
        background: radial-gradient(circle at 50% 50%, rgba(255,255,255,0.4), transparent 60%);
        opacity: 0; transition: opacity 0.3s ease;
      }
      .tn-go:hover:not(:disabled) {
        background: var(--blue-press);
        transform: translateX(4px) scale(1.05);
        box-shadow: 0 10px 26px rgba(79,181,232,0.55);
      }
      .tn-go:hover:not(:disabled)::before { opacity: 1; }
      .tn-go:active:not(:disabled) { transform: translateX(2px) scale(0.97); }
      .tn-go:disabled { background: var(--ink-mute); box-shadow: none; cursor: not-allowed; opacity: 0.55; }
      .tn-go.loading { animation: tn-pulse 1.5s ease-in-out infinite; }
      @keyframes tn-pulse {
        0%, 100% { transform: scale(1); box-shadow: 0 6px 20px rgba(79,181,232,0.45); }
        50% { transform: scale(1.05); box-shadow: 0 6px 28px rgba(79,181,232,0.65); }
      }

      /* Tags */
      .tn-tags {
        margin-top: 28px;
        display: flex; flex-wrap: wrap; gap: 8px; max-width: 820px;
        align-items: center;
      }
      .tn-tags::before {
        content: "Inspírate";
        font-size: 10.5px; letter-spacing: 0.14em; text-transform: uppercase;
        color: var(--ink-faint); font-weight: 600;
        padding-right: 14px; margin-right: 6px;
        border-right: 1px solid var(--hairline);
      }
      .tn-tag {
        font-size: 13px;
        color: var(--ink-soft);
        font-weight: 500;
        padding: 7px 14px; border-radius: 999px;
        background: transparent;
        border: 1px solid var(--hairline);
        transition: background 0.22s cubic-bezier(0.22,1,0.36,1),
                    color 0.22s ease,
                    border-color 0.22s ease,
                    transform 0.28s cubic-bezier(0.22,1,0.36,1),
                    box-shadow 0.28s ease;
      }
      .tn-tag:hover {
        background: var(--bg);
        color: var(--blue-press);
        border-color: var(--blue);
        transform: translateY(-2px);
        box-shadow: 0 6px 16px var(--blue-glow);
      }
      .tn-tag:active { transform: translateY(0); }
      .tn-tag.act {
        background: var(--ink); color: #fff; border-color: var(--ink);
      }
      .tn-tag.act:hover { box-shadow: 0 8px 18px rgba(11,15,25,0.22); }
      .tn-tag.icon { display: inline-flex; align-items: center; gap: 6px; }

      /* Filter panel */
      .tn-filters {
        margin-top: 24px; max-width: 820px;
        background: var(--bg-card); border: 1px solid var(--line); border-radius: 14px;
        padding: 20px 22px;
        animation: tn-fadeDown 0.25s ease-out;
      }
      @keyframes tn-fadeDown {
        from { opacity: 0; transform: translateY(-6px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .tn-filter-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px 28px; }
      @media (min-width: 760px) { .tn-filter-grid { grid-template-columns: repeat(3, 1fr); } }
      .tn-flabel {
        font-size: 10px; font-weight: 600; color: var(--ink-faint);
        text-transform: uppercase; letter-spacing: 0.14em; margin-bottom: 12px;
      }
      .tn-fchips { display: flex; flex-wrap: wrap; gap: 6px; }
      .tn-fchip {
        font-size: 12.5px; padding: 6px 13px; border-radius: 999px;
        background: var(--bg); color: var(--ink-soft); font-weight: 500;
        border: 1px solid var(--hairline);
        letter-spacing: -0.003em;
        transition: background 0.2s ease, color 0.2s ease,
                    border-color 0.2s ease, transform 0.25s cubic-bezier(0.22,1,0.36,1);
      }
      .tn-fchip:hover {
        border-color: var(--blue); color: var(--blue-press);
        transform: translateY(-1px);
      }
      .tn-fchip.on {
        background: var(--ink); color: #fff; border-color: var(--ink);
      }
      .tn-clear {
        margin-top: 14px; font-size: 12px; color: var(--ink-faint);
        display: inline-flex; align-items: center; gap: 4px;
        letter-spacing: 0.04em;
        text-transform: uppercase; font-weight: 600;
      }
      .tn-clear:hover { color: var(--ink); }

      /* Error banner */
      .tn-error {
        margin-top: 28px; max-width: 820px;
        border-radius: 12px; padding: 16px 20px;
        background: #FFF2EF; border: 1px solid #F2C5BA; color: #8C2D14;
        display: flex; align-items: center; justify-content: space-between; gap: 14px;
      }
      .tn-error b { font-weight: 600; }
      .tn-error button {
        font-size: 13px; font-weight: 500; color: #8C2D14;
        text-decoration: underline;
      }

      /* ─── Split section header ─────────────────────────────────── */
      .tn-split {
        margin-top: 96px; padding-top: 48px;
        border-top: 1px solid var(--hairline);
        display: flex; justify-content: space-between; align-items: baseline;
        gap: 20px; flex-wrap: wrap;
        position: relative;
      }
      .tn-split::before {
        content: ""; position: absolute; top: -1px; left: 0;
        width: 64px; height: 2px;
        background: var(--ink);
      }
      .tn-split h2 {
        font-family: var(--font-sans);
        font-size: clamp(32px, 3.6vw, 46px);
        font-weight: 500;
        letter-spacing: -0.03em;
        line-height: 1.05;
        color: var(--ink);
      }
      .tn-split h2 em {
        font-family: var(--font-serif);
        font-style: italic; font-weight: 500;
        color: var(--blue-deep);
        letter-spacing: -0.018em;
      }
      .tn-split h2 .count {
        color: var(--ink-faint);
        font-weight: 400;
        margin-left: 14px;
        font-size: 16px;
        vertical-align: 10px;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0;
      }
      .tn-split .meta {
        font-size: 13.5px; color: var(--ink-mute);
        display: flex; align-items: center; gap: 18px; flex-wrap: wrap;
      }
      .tn-split .meta b {
        color: var(--ink); font-weight: 500;
        font-family: var(--font-serif); font-style: italic;
      }
      .tn-sort {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 9px 16px; border-radius: 999px;
        background: transparent;
        border: 1px solid var(--hairline);
        font-size: 13px; font-weight: 500;
        color: var(--ink-soft);
        transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
      }
      .tn-sort:hover {
        background: var(--ink); color: #fff; border-color: var(--ink);
      }

      /* ─── Card grid ────────────────────────────────────────────── */
      .tn-grid {
        margin-top: 36px; padding-bottom: 64px;
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px;
      }
      .tn-card {
        cursor: pointer; display: flex; flex-direction: column; gap: 14px;
        position: relative;
        transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
        text-align: left;
      }

      .tn-frame {
        position: relative; aspect-ratio: 4 / 5;
        border-radius: 16px; overflow: hidden;
        box-shadow: inset 0 0 0 1px var(--hairline);
        display: flex; align-items: center; justify-content: center;
        transition: box-shadow 0.5s cubic-bezier(0.22, 1, 0.36, 1),
                    transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .tn-card:hover .tn-frame {
        box-shadow: inset 0 0 0 1px transparent,
                    0 24px 56px -22px rgba(11,15,25,0.32),
                    0 0 0 1px rgba(79,181,232,0.20);
      }
      .tn-card:hover .tn-img,
      .tn-card:hover svg.tn-bottle {
        transform: scale(1.045);
      }
      .tn-img, svg.tn-bottle {
        transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .tn-frame::after {
        content: ""; position: absolute; inset: 0; z-index: 1;
        background: radial-gradient(ellipse at 50% 110%, rgba(79,181,232,0.10), transparent 65%);
        pointer-events: none;
      }
      .tn-frame::before {
        content: ""; position: absolute; inset: 0; z-index: 0;
        background: linear-gradient(180deg, rgba(255,255,255,0.55), rgba(255,255,255,0) 50%);
        pointer-events: none;
      }
      .tn-frame svg.tn-bottle {
        position: relative; z-index: 1;
        width: 65%; height: auto;
        filter: drop-shadow(0 10px 22px rgba(10,15,31,0.10));
      }
      .tn-frame .tn-img {
        position: relative; z-index: 1;
        width: 94%; height: auto; max-height: 94%;
        object-fit: contain;
        mix-blend-mode: multiply;
        filter: drop-shadow(0 12px 28px rgba(10,15,31,0.14));
      }
      .tn-frame .tn-img--social {
        position: absolute !important;
        top: 0 !important; left: 0 !important;
        width: 100% !important;
        height: 122% !important;
        max-height: none !important;
        object-fit: cover !important;
        object-position: center top !important;
        -webkit-mask-image: none !important;
        mask-image: none !important;
      }

      .tn-badge {
        position: absolute; left: 12px; top: 12px; z-index: 3;
        background: rgba(255,255,255,0.94);
        -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
        border: 1px solid rgba(255,255,255,0.6);
        border-radius: 999px; padding: 5px 11px;
        display: inline-flex; align-items: center;
        font-size: 12px; font-weight: 600;
        letter-spacing: 0;
        font-variant-numeric: tabular-nums;
        color: var(--ink);
        box-shadow: var(--shadow-1);
      }
      .tn-badge.top { background: var(--ink); color: #fff; border-color: rgba(255,255,255,0.1); }

      .tn-heart {
        position: absolute; right: 14px; top: 14px; z-index: 3;
        width: 34px; height: 34px; border-radius: 50%;
        background: rgba(255,255,255,0.92);
        -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
        display: inline-flex; align-items: center; justify-content: center;
        color: var(--ink-mute);
        box-shadow: 0 2px 8px rgba(10,15,31,0.06);
        transition: color 0.18s ease, background 0.18s ease, transform 0.18s ease;
      }
      .tn-heart:hover { color: var(--blue-press); transform: scale(1.1); }
      .tn-heart.on {
        color: #fff; background: var(--blue);
        animation: tn-heartPop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      @keyframes tn-heartPop {
        0%   { transform: scale(0.6); }
        60%  { transform: scale(1.22); }
        100% { transform: scale(1); }
      }

      .tn-corner {
        position: absolute; left: 12px; bottom: 12px; z-index: 3;
        font-size: 10px; font-weight: 600;
        color: var(--ink);
        background: rgba(255,255,255,0.85);
        -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
        border: 1px solid rgba(255,255,255,0.5);
        padding: 4px 10px; border-radius: 999px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }

      .tn-name {
        display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
        padding-top: 2px;
      }
      .tn-who {
        font-family: var(--font-sans);
        font-size: 17.5px; font-weight: 500;
        letter-spacing: -0.018em;
        line-height: 1.18; color: var(--ink);
      }
      .tn-who small {
        display: block;
        font-size: 12.5px; font-weight: 400;
        color: var(--ink-mute);
        margin-top: 4px; letter-spacing: 0;
        font-variant-numeric: tabular-nums;
      }
      .tn-px {
        font-family: var(--font-serif);
        font-size: 17px; font-weight: 500;
        font-style: italic;
        letter-spacing: -0.01em;
        color: var(--ink); white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .tn-notes {
        font-size: 13px; color: var(--ink-mute); line-height: 1.55;
        margin-top: 2px;
        font-style: italic;
        font-family: var(--font-serif);
        letter-spacing: -0.005em;
      }

      /* ─── Spray search loader ──────────────────────────────── */
      .tn-spray-loader {
        position: relative;
        margin: 64px auto 88px;
        display: flex; flex-direction: column;
        align-items: center; gap: 28px;
        padding-bottom: 24px;
      }
      .tn-spray-svg {
        width: 280px; height: 280px;
        max-width: 70vw; max-height: 70vw;
        overflow: visible;
        filter: drop-shadow(0 10px 14px rgba(11,15,25,0.07));
      }
      .tn-spray-text {
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 16px;
        letter-spacing: -0.005em;
        color: var(--ink-mute);
        min-height: 24px;
        text-align: center;
        opacity: 0.95;
        transition: opacity 0.35s ease, filter 0.35s ease;
      }
      .tn-spray-text.is-swap { opacity: 0; filter: blur(3px); }
      .tn-sr-only {
        position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
        overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
      }
      @media (prefers-reduced-motion: reduce) {
        .tn-spray-text { transition: none; }
      }

      /* Skeleton */
      .tn-skel {
        background: linear-gradient(90deg, var(--bg-soft) 0%, #F0F1F4 50%, var(--bg-soft) 100%);
        background-size: 200% 100%;
        animation: tn-shimmer 1.4s linear infinite;
        border-radius: 8px;
      }
      @keyframes tn-shimmer {
        from { background-position: 200% 0; }
        to   { background-position: -200% 0; }
      }
      .tn-skel-frame {
        aspect-ratio: 4 / 5; border-radius: 18px; box-shadow: 0 0 0 1px var(--line);
      }
      .tn-skel-line { height: 14px; }
      .tn-skel-line.sm { width: 60%; height: 11px; }

      /* History list */
      .tn-hist {
        margin-top: 24px; padding-bottom: 64px;
        display: grid; gap: 10px; max-width: 980px;
      }
      .tn-hist button {
        display: flex; align-items: center; gap: 14px; width: 100%;
        padding: 16px 20px; border-radius: 14px;
        background: var(--bg-paper);
        border: 1px solid var(--hairline);
        text-align: left;
        transition: background 0.22s ease, border-color 0.22s ease,
                    transform 0.28s cubic-bezier(0.22,1,0.36,1);
      }
      .tn-hist button:hover {
        background: var(--bg);
        border-color: var(--blue);
        transform: translateX(4px);
      }
      .tn-hist .hi { color: var(--blue-press); flex-shrink: 0; }
      .tn-hist .hq {
        flex: 1;
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 15px; color: var(--ink); font-weight: 500;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        letter-spacing: -0.005em;
      }
      .tn-hist .hd {
        font-size: 11px; color: var(--ink-faint); white-space: nowrap;
        letter-spacing: 0.08em; text-transform: uppercase;
        font-variant-numeric: tabular-nums;
      }

      /* Empty state */
      .tn-empty {
        margin-top: 40px; padding: 72px 32px;
        text-align: center;
        background: var(--bg-paper);
        border: 1px dashed var(--hairline);
        border-radius: 18px;
      }
      .tn-empty p {
        font-family: var(--font-serif);
        font-style: italic;
        color: var(--ink-mute);
        font-size: 17px;
        margin-bottom: 22px;
        letter-spacing: -0.005em;
      }
      .tn-empty button {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 11px 20px; border-radius: 999px;
        background: var(--ink); color: #fff;
        font-size: 13.5px; font-weight: 500;
        letter-spacing: -0.005em;
        transition: background 0.22s ease, transform 0.28s cubic-bezier(0.22,1,0.36,1);
      }
      .tn-empty button:hover { background: var(--bg-deep); transform: translateY(-2px); }

      /* ─── Modal ────────────────────────────────────────────────── */
      .tn-modal-bg {
        position: fixed; inset: 0; z-index: 100;
        background: rgba(10,15,31,0.45);
        -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
        display: flex; align-items: center; justify-content: center;
        padding: 24px;
      }
      .tn-modal {
        background: var(--bg); border-radius: 22px; overflow: hidden;
        width: 100%; max-width: 1080px; max-height: 92vh; overflow-y: auto;
        box-shadow: 0 30px 80px rgba(10,15,31,0.25);
        position: relative;
      }
      .tn-modal-close {
        position: absolute; top: 20px; right: 20px; z-index: 5;
        width: 38px; height: 38px; border-radius: 50%;
        background: rgba(255,255,255,0.92); color: var(--ink-mute);
        -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
        border: 1px solid var(--hairline);
        display: flex; align-items: center; justify-content: center;
        box-shadow: var(--shadow-2);
        transition: color 0.2s ease, transform 0.3s cubic-bezier(0.22,1,0.36,1),
                    background 0.2s ease, border-color 0.2s ease;
      }
      .tn-modal-close:hover {
        color: #fff; background: var(--ink); border-color: var(--ink);
        transform: rotate(90deg);
      }

      .tn-modal-grid {
        display: grid; grid-template-columns: 1fr; gap: 0;
      }
      @media (min-width: 880px) {
        .tn-modal-grid { grid-template-columns: 0.85fr 1fr; min-height: 600px; }
      }
      .tn-modal-frame {
        position: relative; padding: 60px 40px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        min-height: 360px;
      }
      .tn-modal-frame::after {
        content: ""; position: absolute; inset: 0;
        background: radial-gradient(ellipse at 50% 110%, rgba(79,181,232,0.18), transparent 65%);
        pointer-events: none;
      }
      .tn-modal-frame svg.tn-bottle-lg { width: 260px; height: auto; position: relative; z-index: 1; }
      .tn-modal-frame .tn-img-lg {
        position: relative; z-index: 1;
        width: 90%; height: auto; max-height: 92%;
        object-fit: contain;
        mix-blend-mode: multiply;
        filter: drop-shadow(0 18px 40px rgba(10,15,31,0.18));
      }
      .tn-modal-frame .tn-img-lg.tn-img--social {
        position: absolute !important;
        top: 0 !important; left: 0 !important;
        width: 100% !important;
        height: 122% !important;
        max-height: none !important;
        object-fit: cover !important;
        object-position: center top !important;
        -webkit-mask-image: none !important;
        mask-image: none !important;
      }
      .tn-modal-info {
        padding: 40px 44px 44px;
        display: flex; flex-direction: column; gap: 20px;
      }
      .tn-modal-info h2 {
        font-family: var(--font-sans);
        font-size: clamp(30px, 3.2vw, 40px);
        font-weight: 500;
        letter-spacing: -0.028em;
        line-height: 1.05;
        color: var(--ink);
      }
      .tn-modal-info h2 em {
        font-family: var(--font-serif); font-style: italic; font-weight: 500;
        color: var(--blue-deep);
      }
      .tn-modal-house {
        font-size: 13.5px; color: var(--ink-mute); margin-top: -10px;
        letter-spacing: -0.005em;
        font-variant-numeric: tabular-nums;
      }
      .tn-modal-desc {
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 17px; color: var(--ink-soft); line-height: 1.55;
        letter-spacing: -0.005em;
        max-width: 56ch;
      }

      .tn-modal-meta {
        display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px 28px;
        padding: 22px 0;
        border-top: 1px solid var(--hairline);
        border-bottom: 1px solid var(--hairline);
      }
      .tn-modal-meta > div { display: flex; flex-direction: column; gap: 4px; }
      .tn-modal-meta .label {
        font-size: 10px; color: var(--ink-faint);
        text-transform: uppercase;
        letter-spacing: 0.14em; font-weight: 600;
      }
      .tn-modal-meta .value {
        font-size: 15px; color: var(--ink); font-weight: 500;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.005em;
      }

      .tn-pyr-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px; }
      .tn-pyr-col { display: flex; flex-direction: column; gap: 7px; }
      .tn-pyr-h {
        font-size: 10px; color: var(--ink-faint);
        text-transform: uppercase;
        letter-spacing: 0.14em; font-weight: 600;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--hairline);
        margin-bottom: 6px;
      }
      .tn-pyr-col li {
        font-family: var(--font-serif);
        font-size: 14.5px;
        font-style: italic;
        color: var(--ink-soft); list-style: none; line-height: 1.5;
        letter-spacing: -0.005em;
      }

      .tn-reason {
        background: var(--bg-paper);
        border: 1px solid var(--hairline);
        border-radius: 14px;
        padding: 22px 24px;
        position: relative;
      }
      .tn-reason::before {
        content: ""; position: absolute; top: 22px; left: 0;
        width: 3px; height: 26px; border-radius: 0 3px 3px 0;
        background: var(--blue);
      }
      .tn-reason .label {
        font-size: 10px; color: var(--blue-deep);
        text-transform: uppercase;
        letter-spacing: 0.14em; font-weight: 600;
        margin-bottom: 10px;
      }
      .tn-reason p {
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 15.5px; color: var(--ink); line-height: 1.6;
        letter-spacing: -0.005em;
      }

      .tn-modal-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
      .tn-btn {
        display: inline-flex; align-items: center; justify-content: center; gap: 8px;
        padding: 13px 22px; border-radius: 999px;
        font-size: 14px; font-weight: 500;
        letter-spacing: -0.005em;
        transition: background 0.22s ease, color 0.22s ease, transform 0.28s cubic-bezier(0.22,1,0.36,1),
                    box-shadow 0.28s ease, border-color 0.22s ease;
      }
      .tn-btn-primary {
        background: var(--ink); color: #fff;
        box-shadow: var(--shadow-2);
      }
      .tn-btn-primary:hover {
        background: var(--bg-deep);
        transform: translateY(-2px);
        box-shadow: var(--shadow-3);
      }
      .tn-btn-ghost {
        background: transparent; color: var(--ink);
        border: 1px solid var(--hairline);
      }
      .tn-btn-ghost:hover { border-color: var(--ink); background: var(--ink); color: #fff; }
      .tn-btn-ghost.on { background: var(--blue); color: #fff; border-color: var(--blue); }
      .tn-btn-ghost.on:hover { background: var(--blue-press); border-color: var(--blue-press); }

      /* ─── Footer ───────────────────────────────────────────────── */
      .tn-footer {
        margin-top: 56px; padding: 32px 0 40px;
        border-top: 1px solid var(--hairline);
        display: flex; justify-content: space-between; align-items: center;
        font-size: 12px;
        color: var(--ink-faint);
        flex-wrap: wrap; gap: 12px;
        letter-spacing: 0.02em;
      }
      .tn-footer em {
        font-family: var(--font-serif); font-style: italic;
        color: var(--ink-mute); font-weight: 500;
      }
      .tn-footer .dot {
        display: inline-block; width: 5px; height: 5px; border-radius: 50%;
        background: var(--blue); margin: 0 10px; vertical-align: 2px;
      }

      /* ─── Catálogo ─────────────────────────────────────────────── */
      .tn-title-compact {
        font-size: clamp(42px, 5.4vw, 78px);
        max-width: 14ch;
        letter-spacing: -0.04em;
      }

      .tn-cat-bar {
        margin-top: 36px;
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: center;
        gap: 16px 28px;
      }
      .tn-cat-search-wrap {
        position: relative;
        display: flex; align-items: center;
        background: var(--bg-paper);
        border: 1px solid var(--hairline);
        border-radius: 999px;
        padding: 0 16px;
        transition: background 0.2s ease, box-shadow 0.22s ease, border-color 0.22s ease;
      }
      .tn-cat-search-wrap:focus-within {
        background: var(--bg);
        border-color: var(--blue);
        box-shadow: 0 0 0 4px var(--blue-glow);
      }
      .tn-cat-search-wrap > svg { color: var(--ink-mute); flex-shrink: 0; }
      .tn-cat-search {
        width: 100%;
        border: 0; outline: 0; background: transparent;
        padding: 13px 6px 13px 10px;
        font-size: 15px; color: var(--ink);
        letter-spacing: -0.008em;
      }
      .tn-cat-search::placeholder {
        color: var(--ink-faint);
        font-style: italic;
        font-family: var(--font-serif);
      }
      .tn-cat-search-clear {
        width: 24px; height: 24px; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center;
        color: var(--ink-mute); background: rgba(0,0,0,0.04);
        transition: background 0.15s ease, color 0.15s ease;
      }
      .tn-cat-search-clear:hover { background: var(--ink); color: #fff; }

      .tn-cat-sort {
        display: inline-flex; align-items: center; gap: 4px;
        background: var(--bg-paper);
        border: 1px solid var(--hairline);
        border-radius: 999px;
        padding: 4px;
      }
      .tn-cat-sort-label {
        font-size: 10px; font-weight: 600; color: var(--ink-faint);
        text-transform: uppercase; letter-spacing: 0.14em;
        padding: 0 12px 0 10px;
      }
      .tn-cat-sort-btn {
        font-size: 13px; font-weight: 500;
        color: var(--ink-mute);
        padding: 8px 14px; border-radius: 999px;
        transition: background 0.2s ease, color 0.2s ease;
      }
      .tn-cat-sort-btn:hover { color: var(--ink); }
      .tn-cat-sort-btn.on {
        background: var(--ink); color: #fff;
      }

      .tn-cat-filters {
        margin-top: 22px;
        display: grid; gap: 14px 28px;
        grid-template-columns: 1fr;
      }
      @media (min-width: 760px) {
        .tn-cat-filters { grid-template-columns: repeat(2, 1fr); }
      }
      @media (min-width: 1120px) {
        .tn-cat-filters { grid-template-columns: repeat(4, 1fr); }
      }
      .tn-cat-filter-row { min-width: 0; }
      .tn-cat-filter-label {
        font-size: 10px; font-weight: 600; color: var(--ink-faint);
        text-transform: uppercase; letter-spacing: 0.14em;
        margin-bottom: 12px;
      }
      .tn-cat-filter-chips { display: flex; flex-wrap: wrap; gap: 6px; }

      .tn-cat-meta {
        margin-top: 36px; padding: 18px 0;
        border-top: 1px solid var(--hairline);
        display: flex; justify-content: space-between; align-items: center;
        font-size: 13.5px; color: var(--ink-soft); flex-wrap: wrap; gap: 12px;
        letter-spacing: -0.003em;
      }
      .tn-cat-meta-l { display: inline-flex; gap: 6px; flex-wrap: wrap; }
      .tn-cat-meta b {
        font-family: var(--font-serif); font-style: italic; font-weight: 500;
        color: var(--ink);
        font-variant-numeric: tabular-nums;
      }

      /* ─── Infinite scroll loader ──────────────────────────────── */
      .tn-load-more {
        display: flex; justify-content: center; align-items: center;
        padding: 32px 0 16px;
      }
      .tn-spinner {
        display: inline-block;
        width: 28px; height: 28px;
        border: 2.5px solid var(--hairline);
        border-top-color: var(--ink-mute);
        border-radius: 50%;
        animation: tn-spin 0.75s linear infinite;
      }
      @keyframes tn-spin { to { transform: rotate(360deg); } }

      /* ─── Paginación ───────────────────────────────────────────── */
      .tn-pagination {
        margin: 36px 0 24px;
        display: flex; justify-content: center; align-items: center;
        gap: 6px; flex-wrap: wrap;
      }
      .tn-pag-btn {
        min-width: 40px; height: 40px;
        padding: 0 14px;
        border-radius: 999px;
        font-size: 13.5px; font-weight: 500;
        font-variant-numeric: tabular-nums;
        color: var(--ink-soft); background: transparent;
        border: 1px solid transparent;
        display: inline-flex; align-items: center; justify-content: center;
        transition: background 0.22s ease, color 0.22s ease,
                    border-color 0.22s ease, transform 0.28s cubic-bezier(0.22,1,0.36,1);
      }
      .tn-pag-btn:hover:not(:disabled):not(.on) {
        color: var(--ink); border-color: var(--hairline);
        transform: translateY(-1px);
      }
      .tn-pag-btn:disabled { opacity: 0.3; cursor: not-allowed; }
      .tn-pag-btn.on {
        background: var(--ink); color: #fff; border-color: var(--ink);
        box-shadow: var(--shadow-2);
      }
      .tn-pag-arrow { color: var(--ink-mute); }
      .tn-pag-ellipsis {
        min-width: 26px; height: 40px;
        display: inline-flex; align-items: center; justify-content: center;
        color: var(--ink-faint); font-size: 14px; user-select: none;
      }

      /* ─── Responsive ───────────────────────────────────────────── */
      @media (max-width: 980px) {
        .tn-head { padding: 14px 24px; }
        .tn-main { padding: 0 24px; }
        .tn-grid { grid-template-columns: repeat(2, 1fr); gap: 18px; }
        .tn-split { flex-direction: column; align-items: flex-start; gap: 14px; }
        .tn-hero { padding: 48px 0 32px; }
        .tn-composer input { font-size: 18px; }
        .tn-title { font-size: clamp(48px, 11vw, 72px); }
        /* En móvil el hero pasa a una columna; la botella se mueve debajo
           de las acciones para que el composer permanezca above-the-fold. */
        .tn-hero.tn-hero--home {
          grid-template-columns: 1fr;
          min-height: unset;
          gap: 0;
        }
        .tn-hero--home .tn-hero-right {
          order: 2; min-height: 340px;
        }
        .tn-hero--home .tn-hero-left  { order: 1; padding: 48px 0 32px; }
        .tn-bottle-stage { width: 70%; max-width: 300px; height: 300px; min-height: unset; margin: 0 auto; }
        .tn-cat-bar {
          grid-template-columns: 1fr;
          gap: 12px;
        }
        .tn-cat-sort { flex-wrap: wrap; }
      }
      @media (max-width: 560px) {
        .tn-grid { grid-template-columns: 1fr; }
        .tn-nav { display: none; }
        .tn-modal-info { padding: 24px 22px 30px; }
        .tn-modal-info h2 { font-size: 28px; }
        .tn-modal-meta { grid-template-columns: 1fr 1fr; gap: 12px 16px; }
        .tn-modal-frame { min-height: 280px; padding: 40px 20px; }
        .tn-modal-frame svg.tn-bottle-lg { width: 150px; }
        .tn-modal-frame .tn-img-lg { max-width: 220px; max-height: 280px; }
        .tn-bottle-stage { max-width: 240px; }
      }

      /* Focus visible */
      *:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; border-radius: 4px; }
      .tn-composer input:focus-visible { outline: none; }

      /* Respeta usuarios con reduced-motion */
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
        .tn-title em::after { animation: none; transform: scaleX(1); opacity: 1; }
        .tn-heart.on { animation: none; }
      }

      /* Scrollbar */
      ::-webkit-scrollbar { width: 10px; height: 10px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: var(--line); border-radius: 999px; border: 2px solid var(--bg); }
      ::-webkit-scrollbar-thumb:hover { background: var(--ink-mute); }
    `}</style>
  );
}

/* ============================================================
   HEADER
   ============================================================ */
function Header({
  view, setView, favoritesCount, historyCount,
  user, onAvatarClick, profileOpen, onCloseProfile, onLogout, onLogoutAll,
  onSwitchToLogin, onSwitchToSignup, onEditProfile, onDeleteAccount,
}) {
  const NAV_ITEMS = [
    { k: 'search',  l: 'Buscar' },
    { k: 'catalog', l: 'Catálogo' },
    { k: 'archive', l: 'Guardados' },
  ];
  const HeaderShell = motion ? motion.header : 'header';
  const headerMotion = motion ? {
    initial: { y: -20, opacity: 0 },
    animate: { y: 0, opacity: 1 },
    transition: { duration: 0.7, ease: EASE_CINE },
  } : {};
  return (
    <HeaderShell className="tn-header" {...headerMotion}>
      <div className="tn-head">
        <button className="tn-brand" onClick={() => setView('search')} aria-label="Top Note · inicio">
          <img className="tn-brand-logo" src="/topnote/assets/logo.png" alt="" aria-hidden="true" />
          <span className="tn-brand-word">Top <em>Note</em></span>
        </button>
        <nav className="tn-nav">
          {NAV_ITEMS.map((it) => {
            const active = view === it.k;
            return (
              <button
                key={it.k}
                className={active ? 'on' : ''}
                onClick={() => setView(it.k)}
              >
                {active && motion && (
                  <motion.span
                    layoutId="tn-nav-indicator"
                    className="tn-nav-ind"
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                  />
                )}
                <span className="tn-nav-label">{it.l}</span>
                {it.k === 'archive' && favoritesCount > 0 && (
                  <span className="pip">{favoritesCount}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="tn-head-r">
          <button className="tn-iconbtn" title="Historial" onClick={() => setView('archive')}>
            <Clock size={18} />
            {historyCount > 0 && <span className="badge-num">{historyCount}</span>}
          </button>
          {__ACCOUNTS__ && <div className="tn-av-wrap">
            <button
              className={'tn-av' + (user ? ' on' : '')}
              onClick={onAvatarClick}
              aria-label={user ? `Perfil de ${user.name}` : 'Iniciar sesión'}
              aria-expanded={!!profileOpen}
              style={user ? { background: avatarGradient(user.email) } : undefined}
            >
              {user
                ? (user.name || user.email || '?').trim().charAt(0).toUpperCase()
                : <SvgUser />}
            </button>
            {profileOpen && user && (
              <ProfileMenu
                user={user}
                favoritesCount={favoritesCount}
                historyCount={historyCount}
                onLogout={onLogout}
                onLogoutAll={onLogoutAll}
                onClose={onCloseProfile}
                onGoArchive={() => { onCloseProfile(); setView('archive'); }}
                onEdit={onEditProfile}
                onDelete={onDeleteAccount}
              />
            )}
            {!user && (
              <span className="tn-av-tip" aria-hidden="true">Acceder</span>
            )}
          </div>}
        </div>
      </div>
    </HeaderShell>
  );
}

/* ============================================================
   PROFILE MENU — dropdown del avatar.
   ============================================================ */
function ProfileMenu({ user, favoritesCount, historyCount, onLogout, onLogoutAll, onClose, onGoArchive, onEdit, onDelete }) {
  const ref = useRef(null);
  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    // setTimeout para no capturar el mismo click que abrió el menú
    const t = setTimeout(() => document.addEventListener('mousedown', onDocClick), 0);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', onDocClick); };
  }, [onClose]);

  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
    : '—';
  const initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase();

  const Shell = motion ? motion.div : 'div';
  const motionProps = motion ? {
    initial: { opacity: 0, y: -8, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: -6, scale: 0.97 },
    transition: { duration: 0.22, ease: EASE_CINE },
  } : {};

  return (
    <Shell ref={ref} className="tn-pm" {...motionProps} role="menu">
      <div className="tn-pm-head">
        <div className="tn-pm-av" style={{ background: avatarGradient(user.email) }}>{initial}</div>
        <div className="tn-pm-id">
          <div className="tn-pm-name">{user.name}</div>
          <div className="tn-pm-email">{user.email}</div>
        </div>
      </div>
      <div className="tn-pm-stats">
        <div>
          <span className="tn-pm-stat-v">{favoritesCount}</span>
          <span className="tn-pm-stat-l">Guardados</span>
        </div>
        <div>
          <span className="tn-pm-stat-v">{historyCount}</span>
          <span className="tn-pm-stat-l">Búsquedas</span>
        </div>
        <div>
          <span className="tn-pm-stat-v" style={{ fontSize: 14, fontStyle: 'italic', fontFamily: 'var(--font-serif)' }}>
            {memberSince}
          </span>
          <span className="tn-pm-stat-l">Miembro desde</span>
        </div>
      </div>
      <div className="tn-pm-actions">
        <button className="tn-pm-btn" onClick={onGoArchive}>
          Ver mi colección <SvgArrowRightThick size={13} />
        </button>
        <button className="tn-pm-btn ghost" onClick={onEdit}>
          Editar perfil
        </button>
        <button className="tn-pm-btn ghost" onClick={onLogout}>
          Cerrar sesión
        </button>
        <button className="tn-pm-btn ghost" onClick={onLogoutAll}>
          Cerrar sesión en todos los dispositivos
        </button>
        <div className="tn-pm-sep" />
        <button className="tn-pm-btn ghost danger" onClick={onDelete}>
          Eliminar cuenta
        </button>
      </div>
    </Shell>
  );
}

/* ============================================================
   AUTH MODAL — login / signup contra el backend NestJS (/api/auth).
   ============================================================ */
function AuthModal({ mode, setMode, onSuccess, onClose }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState(null); // 'masculino' | 'femenino' | null
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [sent, setSent] = useState(false);   // el correo de reseteo ya salió

  const isSignup = mode === 'signup';
  const isForgot = mode === 'forgot';

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      if (isForgot) {
        await apiForgotPassword(email.trim().toLowerCase());
        // Respuesta deliberadamente ciega: el servidor contesta lo mismo exista
        // o no la cuenta, y aquí no lo delatamos tampoco.
        setSent(true);
      } else {
        const session = isSignup
          ? await signupAccount({ name, email, password, gender })
          : await loginAccount({ email, password });
        onSuccess(session, isSignup ? 'signup' : 'login');
      }
    } catch (err) {
      setError(err.message || 'Algo ha ido mal.');
    } finally {
      setBusy(false);
    }
  };

  const BgEl = motion ? motion.div : 'div';
  const PanelEl = motion ? motion.div : 'div';
  const bgMotion = motion ? {
    initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 },
    transition: { duration: 0.22, ease: EASE_CINE },
  } : {};
  const panelMotion = motion ? {
    initial: { opacity: 0, y: 24, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 18, scale: 0.97 },
    transition: { duration: 0.4, ease: EASE_CINE },
  } : {};

  return (
    <BgEl className="tn-modal-bg tn-auth-bg" onClick={onClose} {...bgMotion}>
      <PanelEl
        className="tn-auth"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true"
        {...panelMotion}
      >
        <button className="tn-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>

        <div className="tn-auth-head">
          <img src="/topnote/assets/logo.png" alt="" aria-hidden="true" className="tn-auth-logo" />
          <h2 className="tn-auth-title">
            {isForgot ? <>Recupera tu <em>acceso.</em></>
              : isSignup ? <>Crea tu <em>cuenta.</em></>
              : <>Bienvenido de <em>vuelta.</em></>}
          </h2>
          <p className="tn-auth-sub">
            {isForgot
              ? 'Te enviamos un enlace para elegir una contraseña nueva.'
              : isSignup
              ? 'Guarda tus favoritos y tu historial olfativo.'
              : 'Accede a tu colección y búsquedas anteriores.'}
          </p>
        </div>

        {!isForgot && (
          <div className="tn-auth-tabs">
            <button
              className={'tn-auth-tab' + (!isSignup ? ' on' : '')}
              onClick={() => { setMode('login'); setError(null); }}
              type="button"
            >Iniciar sesión</button>
            <button
              className={'tn-auth-tab' + (isSignup ? ' on' : '')}
              onClick={() => { setMode('signup'); setError(null); }}
              type="button"
            >Crear cuenta</button>
            <span className={'tn-auth-tab-ind' + (isSignup ? ' right' : '')} />
          </div>
        )}

        {isForgot && sent ? (
          <div className="tn-auth-form">
            <div className="tn-auth-ok">
              Si <strong>{email.trim().toLowerCase()}</strong> tiene cuenta, le acaba de
              llegar un enlace para poner una contraseña nueva. Caduca en 1 hora.
            </div>
            <p className="tn-auth-switch">
              <button type="button" onClick={() => { setMode('login'); setSent(false); }}>
                Volver a iniciar sesión
              </button>
            </p>
          </div>
        ) : (
        <form className="tn-auth-form" onSubmit={submit} noValidate>
          {isSignup && (
            <label className="tn-auth-field">
              <span className="tn-auth-label">Nombre</span>
              <input
                type="text" value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder="Tu nombre"
                disabled={busy}
                autoFocus
              />
            </label>
          )}
          <label className="tn-auth-field">
            <span className="tn-auth-label">Email</span>
            <input
              type="email" value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="tu@email.com"
              disabled={busy}
              autoFocus={!isSignup}
            />
          </label>
          {isSignup && !isForgot && (
            <div className="tn-auth-field">
              <span className="tn-auth-label">
                Tu fragancia · personaliza las recomendaciones
              </span>
              <div className="tn-gender-picker">
                {[
                  { value: 'masculino', label: 'Masculina' },
                  { value: 'femenino',  label: 'Femenina' },
                  { value: null,        label: 'Sin preferencia' },
                ].map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    className={'tn-gender-opt' + (gender === opt.value ? ' on' : '')}
                    onClick={() => setGender(opt.value)}
                    disabled={busy}
                  >{opt.label}</button>
                ))}
              </div>
            </div>
          )}
          {!isForgot && (
          <label className="tn-auth-field">
            <span className="tn-auth-label">Contraseña</span>
            <div className="tn-auth-pass">
              <input
                type={showPass ? 'text' : 'password'} value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                placeholder={isSignup ? 'Mínimo 6 caracteres' : '••••••••'}
                disabled={busy}
                minLength={6}
              />
              <button
                type="button"
                className="tn-auth-pass-toggle"
                onClick={() => setShowPass((s) => !s)}
                aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPass ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </label>
          )}

          {!isSignup && !isForgot && (
            <p className="tn-auth-forgot">
              <button type="button" onClick={() => { setMode('forgot'); setError(null); }}>
                ¿Has olvidado tu contraseña?
              </button>
            </p>
          )}

          {error && (
            <div className="tn-auth-err">{error}</div>
          )}

          <button type="submit" className="tn-auth-submit" disabled={busy}>
            {busy ? 'Procesando…'
              : isForgot ? 'Enviar enlace'
              : isSignup ? 'Crear cuenta'
              : 'Iniciar sesión'}
            {!busy && <SvgArrowRightThick size={14} />}
          </button>

          <p className="tn-auth-switch">
            {isForgot
              ? <>¿Te has acordado? <button type="button" onClick={() => { setMode('login'); setError(null); }}>Inicia sesión</button></>
              : isSignup
              ? <>¿Ya tienes cuenta? <button type="button" onClick={() => { setMode('login'); setError(null); }}>Inicia sesión</button></>
              : <>¿Aún no tienes cuenta? <button type="button" onClick={() => { setMode('signup'); setError(null); }}>Crea una</button></>}
          </p>

          <p className="tn-auth-note">
            Tu sesión viaja en cookies httpOnly firmadas por tu servidor de Top Note
            (NestJS + Supabase). La contraseña nunca se guarda en claro.
          </p>
        </form>
        )}
      </PanelEl>
    </BgEl>
  );
}

/* ============================================================
   EDIT PROFILE MODAL
   ============================================================ */
function EditProfileModal({ user, onSaved, onClose }) {
  const [name, setName] = useState(user.name || '');
  const [email, setEmail] = useState(user.email || '');
  const [gender, setGender] = useState(user.gender ?? null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const nameChanged   = name.trim() !== (user.name || '').trim();
  const emailChanged  = email.trim().toLowerCase() !== (user.email || '').trim().toLowerCase();
  const passChanged   = newPassword.length > 0;
  const genderChanged = (gender ?? null) !== (user.gender ?? null);
  const sensitive     = emailChanged || passChanged;
  const dirty         = nameChanged || emailChanged || passChanged || genderChanged;

  const submit = async (e) => {
    e.preventDefault();
    if (busy || !dirty) return;
    setError(null);
    setBusy(true);
    try {
      const patch = {};
      if (nameChanged)   patch.name = name.trim();
      if (emailChanged)  patch.email = email.trim().toLowerCase();
      if (passChanged)   patch.newPassword = newPassword;
      if (genderChanged) patch.gender = gender;
      if (sensitive)     patch.currentPassword = currentPassword;
      const updated = await apiUpdateProfile(patch);
      onSaved(updated);
    } catch (err) {
      setError(err.message || 'No se ha podido actualizar el perfil.');
    } finally {
      setBusy(false);
    }
  };

  const BgEl = motion ? motion.div : 'div';
  const PanelEl = motion ? motion.div : 'div';
  const bgMotion = motion ? {
    initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 },
    transition: { duration: 0.22, ease: EASE_CINE },
  } : {};
  const panelMotion = motion ? {
    initial: { opacity: 0, y: 24, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 18, scale: 0.97 },
    transition: { duration: 0.4, ease: EASE_CINE },
  } : {};

  return (
    <BgEl className="tn-modal-bg tn-auth-bg" onClick={onClose} {...bgMotion}>
      <PanelEl
        className="tn-auth"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true"
        {...panelMotion}
      >
        <button className="tn-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>

        <div className="tn-auth-head">
          <div className="tn-auth-av" style={{ background: avatarGradient(user.email) }}>
            {(user.name || user.email || '?').charAt(0).toUpperCase()}
          </div>
          <h2 className="tn-auth-title">
            Editar <em>perfil.</em>
          </h2>
          <p className="tn-auth-sub">
            Cambios sensibles (email, contraseña) requieren tu contraseña actual.
          </p>
        </div>

        <form className="tn-auth-form" onSubmit={submit} noValidate>
          <label className="tn-auth-field">
            <span className="tn-auth-label">Nombre</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)}
                   autoComplete="name" disabled={busy} />
          </label>
          <label className="tn-auth-field">
            <span className="tn-auth-label">Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                   autoComplete="email" disabled={busy} />
          </label>
          <div className="tn-auth-field">
            <span className="tn-auth-label">
              Tu fragancia · personaliza las recomendaciones
            </span>
            <div className="tn-gender-picker">
              {[
                { value: 'masculino', label: 'Masculina' },
                { value: 'femenino',  label: 'Femenina' },
                { value: null,        label: 'Sin preferencia' },
              ].map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  className={'tn-gender-opt' + ((gender ?? null) === opt.value ? ' on' : '')}
                  onClick={() => setGender(opt.value)}
                  disabled={busy}
                >{opt.label}</button>
              ))}
            </div>
          </div>
          <label className="tn-auth-field">
            <span className="tn-auth-label">Nueva contraseña <span style={{opacity:0.6,fontWeight:500,letterSpacing:0}}>(opcional)</span></span>
            <div className="tn-auth-pass">
              <input
                type={showPass ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
                disabled={busy}
              />
              <button type="button" className="tn-auth-pass-toggle"
                      onClick={() => setShowPass((s) => !s)}>
                {showPass ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </label>

          {sensitive && (
            <label className="tn-auth-field">
              <span className="tn-auth-label">Confirma con tu contraseña actual</span>
              <input
                type="password" value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="Contraseña actual"
                disabled={busy}
                required
              />
            </label>
          )}

          {error && <div className="tn-auth-err">{error}</div>}

          <button type="submit" className="tn-auth-submit" disabled={busy || !dirty}>
            {busy ? 'Guardando…' : 'Guardar cambios'}
            {!busy && <SvgArrowRightThick size={14} />}
          </button>
        </form>
      </PanelEl>
    </BgEl>
  );
}

/* ============================================================
   DELETE ACCOUNT MODAL — confirmación destructiva
   ============================================================ */
function DeleteAccountModal({ user, onDeleted, onClose }) {
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const canDelete = password.length > 0 && confirmText === 'ELIMINAR';

  const submit = async (e) => {
    e.preventDefault();
    if (busy || !canDelete) return;
    setError(null);
    setBusy(true);
    try {
      await apiDeleteAccount(password);
      await onDeleted();
    } catch (err) {
      setError(err.message || 'No se ha podido eliminar la cuenta.');
    } finally {
      setBusy(false);
    }
  };

  const BgEl = motion ? motion.div : 'div';
  const PanelEl = motion ? motion.div : 'div';
  const bgMotion = motion ? {
    initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 },
    transition: { duration: 0.22, ease: EASE_CINE },
  } : {};
  const panelMotion = motion ? {
    initial: { opacity: 0, y: 24, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 18, scale: 0.97 },
    transition: { duration: 0.4, ease: EASE_CINE },
  } : {};

  return (
    <BgEl className="tn-modal-bg tn-auth-bg" onClick={onClose} {...bgMotion}>
      <PanelEl
        className="tn-auth tn-auth-danger"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true"
        {...panelMotion}
      >
        <button className="tn-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>

        <div className="tn-auth-head">
          <h2 className="tn-auth-title">
            Eliminar <em>cuenta.</em>
          </h2>
          <p className="tn-auth-sub">
            Esta acción borra permanentemente tu cuenta, tus favoritos y tu historial.
            <br />No se puede deshacer.
          </p>
        </div>

        <div className="tn-auth-callout">
          <span className="tn-auth-callout-label">Cuenta</span>
          <span className="tn-auth-callout-value">{user.email}</span>
        </div>

        <form className="tn-auth-form" onSubmit={submit} noValidate>
          <label className="tn-auth-field">
            <span className="tn-auth-label">Contraseña</span>
            <input type="password" value={password}
                   onChange={(e) => setPassword(e.target.value)}
                   autoComplete="current-password"
                   placeholder="Tu contraseña actual"
                   disabled={busy} required />
          </label>
          <label className="tn-auth-field">
            <span className="tn-auth-label">Escribe <code>ELIMINAR</code> para confirmar</span>
            <input type="text" value={confirmText}
                   onChange={(e) => setConfirmText(e.target.value)}
                   placeholder="ELIMINAR"
                   disabled={busy}
                   spellCheck={false}
                   autoCorrect="off"
                   autoCapitalize="characters" />
          </label>

          {error && <div className="tn-auth-err">{error}</div>}

          <button type="submit" className="tn-auth-submit danger" disabled={busy || !canDelete}>
            {busy ? 'Eliminando…' : 'Eliminar mi cuenta para siempre'}
          </button>
        </form>
      </PanelEl>
    </BgEl>
  );
}

/* ============================================================
   SEARCH VIEW
   ============================================================ */
const QUICK_TAGS = [
  { label: 'Dulce para invierno', q: 'Algo dulce y cálido para invierno' },
  { label: 'Como Sauvage pero más maduro', q: 'Algo como Sauvage pero más maduro y menos común' },
  { label: 'Oficina elegante', q: 'Perfume elegante y discreto para oficina' },
  { label: 'Gourmand de invierno', q: 'Algo gourmand de vainilla y tabaco para invierno que dure todo el día' },
  { label: 'Amaderado intenso', q: 'Un amaderado intenso con oud y sándalo para noches frías' },
  { label: 'Floral primera cita', q: 'Perfume floral para una primera cita en primavera, sin ser empalagoso' },
];

const PLACEHOLDERS = [
  'Descríbelo. Dulce para invierno, parecido a Sauvage pero más complejo…',
  'Un perfume gourmand de vainilla y café para tardes frías…',
  'Algo masculino para la oficina, fresco pero con presencia…',
  'Un oriental especiado con incienso y ámbar, poco común…',
];

function SearchView({ query, setQuery, onSubmit, loading, error, onRetry, filters, setFilters, showFilters, setShowFilters, onExample }) {
  const inputRef = useRef(null);
  const [phIdx, setPhIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setPhIdx((i) => (i + 1) % PLACEHOLDERS.length), 4500);
    return () => clearInterval(t);
  }, []);

  const activeQ = query.trim().toLowerCase();
  const activeFilterCount = Object.values(filters).filter((v) => v !== null).length;

  return (
    <main className="tn-main" style={{ padding: '0 24px' }}>
      <section className="tn-hero tn-hero--home">
        <Stagger className="tn-hero-left" gap={0.11} duration={1.05} y={56}>
          <WordStaggerTitle className="tn-title" delay={0.15}>
            Encuentra tu <em>aroma.</em>
          </WordStaggerTitle>
          <p className="tn-sub">
            Describe lo que buscas en lenguaje natural. Cruzamos {fmtInt(CATALOG.length)} fragancias del
            catálogo y devolvemos las más afines, con justificación.
          </p>

          <form
            className="tn-composer"
            onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
          >
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={PLACEHOLDERS[phIdx]}
              disabled={loading}
              autoFocus
            />
            <button
              type="submit"
              className={'tn-go' + (loading ? ' loading' : '')}
              disabled={!query.trim() || loading}
              aria-label="Buscar"
            >
              <SvgArrowRightThick />
            </button>
          </form>

          <div className="tn-tags">
            {QUICK_TAGS.map((t, i) => {
              const isActive = activeQ === t.q.toLowerCase();
              return (
                <button
                  key={i}
                  className={'tn-tag' + (isActive ? ' act' : '')}
                  onClick={() => onExample(t.q)}
                  type="button"
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="tn-error">
              <span><b>Error:</b> {error}</span>
              <button onClick={onRetry || onSubmit}>Reintentar →</button>
            </div>
          )}

          <div className="tn-stats">
            <div className="tn-stats-item">
              <span className="tn-stats-num">{fmtInt(CATALOG.length)}</span>
              <span className="tn-stats-label">Fragancias</span>
            </div>
            <div className="tn-stats-item">
              <span className="tn-stats-num">7</span>
              <span className="tn-stats-label">Familias olfativas</span>
            </div>
            <div className="tn-stats-item">
              <span className="tn-stats-num">IA</span>
              <span className="tn-stats-label">Motor Gemini</span>
            </div>
          </div>
        </Stagger>

        <HeroBottleColumn />
      </section>

      <Footer />
    </main>
  );
}

/* ============================================================
   HERO BOTTLE COLUMN — wrapper animado del frasco
   · Entra desde la derecha con scale + fade (look cinemático).
   ============================================================ */
function HeroBottleColumn() {
  if (!motion) {
    return (
      <div className="tn-hero-right">
        <div className="tn-bottle-stage">
          <HeroBottle3D />
        </div>
      </div>
    );
  }
  return (
    <motion.div
      className="tn-hero-right"
      initial={{ opacity: 0, scale: 0.86, x: 40 }}
      animate={{ opacity: 1, scale: 1, x: 0 }}
      transition={{ duration: 1.4, ease: EASE_CINE, delay: 0.25 }}
    >
      <div className="tn-bottle-stage">
        <HeroBottle3D />
      </div>
    </motion.div>
  );
}

/* ============================================================
   HERO BOTTLE 3D — Three.js (r147 UMD) · v3 "Simple & Clean"
   · LatheGeometry clásica (cuerpo + hombros + cuello).
   · Cristal con transmission moderada (no traga el líquido).
   · Líquido azul OPACO bien visible.
   · Tapa cilíndrica dorada simple.
   · Iluminación 3-point limpia. Sombra blur. Flotación + rotación.
   ============================================================ */
function HeroBottle3D() {
  const mountRef = useRef(null);
  const mistRef = useRef(null);
  const [mist, setMist] = useState(false);

  useEffect(() => {
    const T = window.THREE;
    const mount = mountRef.current;
    if (!T || !mount) return;

    try {
      const cv = document.createElement('canvas');
      if (!cv.getContext('webgl') && !cv.getContext('experimental-webgl')) return;
    } catch (_e) { return; }

    const reducedMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 4A: máximos de inclinación en radianes: 16° en vertical y 32° en horizontal.
    const TILT_X_MAX = 16 * Math.PI / 180, TILT_Z_MAX = 32 * Math.PI / 180;

    if (!reducedMotion) { mount.style.cursor = 'pointer'; setMist(true); }
    const W = mount.clientWidth  || 420;
    const H = mount.clientHeight || 560;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.localClippingEnabled = true;
    mount.appendChild(renderer.domElement);

    const toDispose = [];
    let disposed = false;

    const scene  = new T.Scene();
    const camera = new T.PerspectiveCamera(28, W / H, 0.1, 100);
    camera.position.set(0, 2.5, 12.0);
    camera.lookAt(0, 2.3, 0);

    // EnvMap: estudio neutro/frío — para que la plata refleje gris-acero
    //  (no cream ni amarillo). Dos softboxes claros lateralmente.
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const makeEnv = (paint) => {
      const W2 = 512, H2 = 256;
      const c = document.createElement('canvas');
      c.width = W2; c.height = H2;
      paint(c.getContext('2d'), W2, H2);
      const equirect = new T.CanvasTexture(c);
      equirect.mapping  = T.EquirectangularReflectionMapping;
      equirect.encoding = T.sRGBEncoding;
      equirect.needsUpdate = true;
      const rt = pmrem.fromEquirectangular(equirect);
      equirect.dispose();
      return rt;
    };
    const envRT = makeEnv((ctx, W2, H2) => {
      // Cielo neutro: blanco frío arriba → gris claro abajo
      const g = ctx.createLinearGradient(0, 0, 0, H2);
      g.addColorStop(0.00, '#e8edf2');
      g.addColorStop(0.45, '#d4dae1');
      g.addColorStop(1.00, '#7a8590');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W2, H2);
      // Softboxes blancos (luz neutra)
      const sun = (cx, cy, r, col) => {
        const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        rg.addColorStop(0.0, col);
        rg.addColorStop(1.0, 'rgba(255,255,255,0)');
        ctx.fillStyle = rg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      };
      sun(W2 * 0.25, H2 * 0.30, 140, 'rgba(255, 255, 255, 0.95)');
      sun(W2 * 0.75, H2 * 0.28, 120, 'rgba(245, 248, 252, 0.85)');
    });
    pmrem.dispose();
    scene.environment = envRT.texture;
    toDispose.push({ dispose: () => envRT.dispose() });

    // Iluminación 3-point neutra (sin cálida para que la plata salga gris)
    scene.add(new T.AmbientLight(0xFFFFFF, 0.40));
    const keyL = new T.DirectionalLight(0xFFFFFF, 1.05);
    keyL.position.set(4, 8, 6); scene.add(keyL);
    const fillL = new T.DirectionalLight(0xCFE0F0, 0.45);
    fillL.position.set(-5, 3, 4); scene.add(fillL);
    const rimL = new T.DirectionalLight(0xFFFFFF, 0.50);
    rimL.position.set(0, 4, -6); scene.add(rimL);

    // Grupo principal
    // tiltG: inclinación (4A) alrededor del centro del frasco; btl: giro y flotación.
    const tiltG = new T.Group();
    scene.add(tiltG);
    const btl = new T.Group();
    tiltG.add(btl);

    // ── Silueta del frasco — esquinas inferiores muy redondeadas
    const BW   = 1.08;   // semianchura del cuerpo (X)
    const BD   = 0.52;   // semi-profundidad (Z)
    const BR   = 0.55;   // esquinas inferiores grandes (look soft)
    const Y_BASE     = 0.05;
    const Y_BODY_TOP = 2.95;
    const Y_NECK_BOT = 3.30;
    const Y_NECK_TOP = 3.70;
    const NECK_W     = 0.38;

    // Shape de perfil frontal: rectángulo con esquinas inferiores
    // redondeadas, hombros inclinados, y cuello recto arriba.
    const shape = new T.Shape();
    shape.moveTo(-BW + BR, Y_BASE);
    shape.lineTo( BW - BR, Y_BASE);
    shape.quadraticCurveTo( BW, Y_BASE,  BW, Y_BASE + BR);
    shape.lineTo( BW, Y_BODY_TOP);                          // pared derecha
    shape.lineTo( NECK_W, Y_NECK_BOT);                      // hombro derecho
    shape.lineTo( NECK_W, Y_NECK_TOP);                      // cuello derecho
    shape.lineTo(-NECK_W, Y_NECK_TOP);                      // tope cuello
    shape.lineTo(-NECK_W, Y_NECK_BOT);                      // cuello izquierdo
    shape.lineTo(-BW, Y_BODY_TOP);                          // hombro izquierdo
    shape.lineTo(-BW, Y_BASE + BR);                         // pared izquierda
    shape.quadraticCurveTo(-BW, Y_BASE, -BW + BR, Y_BASE);

    const bodyGeo = new T.ExtrudeGeometry(shape, {
      depth: BD * 2,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
      curveSegments: 12,
    });
    bodyGeo.translate(0, 0, -BD);   // centrar en Z
    toDispose.push(bodyGeo);

    // Cristal: azul más oscuro y opaco — fondo para que el líquido destaque
    const bodyMat = new T.MeshPhysicalMaterial({
      color: 0x16294A,
      metalness: 0.0,
      roughness: 0.05,
      ior: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 0.5,
      transparent: true,
      opacity: 0.78,
      side: T.DoubleSide,
    });
    const bodyMesh = new T.Mesh(bodyGeo, bodyMat);
    btl.add(bodyMesh);
    toDispose.push(bodyMat);

    // Aristas suaves del cristal — sólo las salientes (>40°) para no
    //  llenar de líneas las facetas internas del extrude.
    const bodyEdges = new T.EdgesGeometry(bodyGeo, 40);
    const bodyEdgeMat = new T.LineBasicMaterial({
      color: 0x0A1428, transparent: true, opacity: 0.45,
    });
    btl.add(new T.LineSegments(bodyEdges, bodyEdgeMat));
    toDispose.push(bodyEdges, bodyEdgeMat);

    // Líquido azul dentro del cuerpo — Box que empieza por encima del
    //  radio de las esquinas (BR) para no sobresalir lateralmente.
    const liqInset = 0.06;
    const liqW = (BW - liqInset) * 2;
    const liqD = (BD - liqInset) * 2;
    const LIQ_BOX_BOTTOM = Y_BASE + BR;          // tope de las esquinas curvas
    const liqHFull = (Y_BODY_TOP - LIQ_BOX_BOTTOM) - liqInset;
    const liqGeo = new T.BoxGeometry(liqW, liqHFull, liqD);
    const fillPlane = new T.Plane(new T.Vector3(0, -1, 0), 0);
    const liqMat = new T.MeshPhysicalMaterial({
      color: 0x4FBFF0,
      metalness: 0.0,
      roughness: 0.10,
      ior: 1.36,
      clearcoat: 0.7,
      clearcoatRoughness: 0.10,
      envMapIntensity: 0.5,
      transparent: true,
      opacity: 0.92,
      side: T.DoubleSide,
      emissive: 0x1F7EC2,
      emissiveIntensity: 0.45,
      clippingPlanes: [fillPlane],
      clipShadows: false,
    });
    const liqMesh = new T.Mesh(liqGeo, liqMat);
    liqMesh.position.y = LIQ_BOX_BOTTOM + liqHFull / 2;
    btl.add(liqMesh);
    toDispose.push(liqGeo, liqMat);

    // Menisco superior: PlaneGeometry subdividida — sus vértices oscilan
    //  cada frame para simular pequeñas ondas en la superficie.
    const surfGeo = new T.PlaneGeometry(liqW, liqD, 24, 12);
    surfGeo.rotateX(-Math.PI / 2);
    const surfMat = new T.MeshPhysicalMaterial({
      color: 0x6FCEF4,
      metalness: 0.0,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.3,
      emissive: 0x2A8DD0,
      emissiveIntensity: 0.30,
    });
    // La superficie se recorta con la caja del líquido para que, ladeada, no salga
    //  de ella; los planos se llevan al mundo cada fotograma.
    // Seis planos: arriba, abajo y los cuatro laterales (±liqW/2, ±liqD/2).
    const boxP0 = [
      new T.Plane(new T.Vector3(0, -1, 0), LIQ_BOX_BOTTOM + liqHFull),
      new T.Plane(new T.Vector3(0, 1, 0), -LIQ_BOX_BOTTOM),
      new T.Plane(new T.Vector3(-1, 0, 0), liqW / 2 + 5e-4), new T.Plane(new T.Vector3(1, 0, 0), liqW / 2 + 5e-4),
      new T.Plane(new T.Vector3(0, 0, -1), liqD / 2 + 5e-4), new T.Plane(new T.Vector3(0, 0, 1), liqD / 2 + 5e-4),
    ];
    const boxP = boxP0.map(() => new T.Plane());
    surfMat.clippingPlanes = boxP;
    const surfMesh = new T.Mesh(surfGeo, surfMat);
    btl.add(surfMesh);
    toDispose.push(surfGeo, surfMat);

    // Guardamos las posiciones base de la superficie para animar las ondas
    const surfPos = surfGeo.attributes.position;
    const surfBaseY = new Float32Array(surfPos.count);
    for (let i = 0; i < surfPos.count; i++) surfBaseY[i] = surfPos.getY(i);

    // ── Plata metálica real (metalness alto, base gris-fría neutra)
    const silverMat = new T.MeshPhysicalMaterial({
      color: 0xB8BEC6,
      metalness: 1.0,
      roughness: 0.28,
      envMapIntensity: 1.2,
      clearcoat: 0.6,
      clearcoatRoughness: 0.10,
    });
    toDispose.push(silverMat);

    // Aristas plata para reforzar siluetas metálicas
    const silverEdgeMat = new T.LineBasicMaterial({
      color: 0x3A4250, transparent: true, opacity: 0.6,
    });
    toDispose.push(silverEdgeMat);

    // ── Collarín ancho plateado sobre el cuello (joyería geométrica)
    const collarGeo = new T.BoxGeometry(NECK_W * 2 + 0.10, 0.08, BD * 2 + 0.10);
    const collarMesh = new T.Mesh(collarGeo, silverMat);
    collarMesh.position.y = Y_NECK_TOP + 0.04;
    collarMesh.add(new T.LineSegments(new T.EdgesGeometry(collarGeo), silverEdgeMat));
    btl.add(collarMesh);
    toDispose.push(collarGeo);

    // ── Base biselada bajo la tapa (pieza intermedia para joya apilada)
    const baseCapGeo = new T.BoxGeometry(NECK_W * 2 + 0.18, 0.14, BD * 2 + 0.18);
    const baseCapMesh = new T.Mesh(baseCapGeo, silverMat);
    baseCapMesh.position.y = Y_NECK_TOP + 0.08 + 0.07;
    baseCapMesh.add(new T.LineSegments(new T.EdgesGeometry(baseCapGeo), silverEdgeMat));
    btl.add(baseCapMesh);
    toDispose.push(baseCapGeo);

    // ── Tapa principal: prisma plateado encima de la base
    const CAP_W = NECK_W + 0.06;
    const CAP_H = 0.50;
    const CAP_D = BD + 0.03;
    const capGeo = new T.BoxGeometry(CAP_W * 2, CAP_H, CAP_D * 2);
    const capMesh = new T.Mesh(capGeo, silverMat);
    capMesh.position.y = Y_NECK_TOP + 0.22 + CAP_H / 2;
    capMesh.add(new T.LineSegments(new T.EdgesGeometry(capGeo), silverEdgeMat));
    // Ranura del pulverizador (4C): rectángulo oscuro, plano y pegado a la cara
    //  +z de la tapa, arriba. Gira con el frasco y no sobresale. Hugo la pidió
    //  expresamente: relaja RF-33 en lo justo (sin boquilla ni volumen).
    const SLOT_Y = Y_NECK_TOP + 0.22 + CAP_H * 0.72;
    const slotGeo = new T.PlaneGeometry(0.2, 0.05);
    const slotMat = new T.MeshBasicMaterial({ color: 0x1b2430 });
    const slotMesh = new T.Mesh(slotGeo, slotMat);
    slotMesh.position.set(0, SLOT_Y, CAP_D + 0.004);
    toDispose.push(slotGeo, slotMat);
    btl.add(capMesh, slotMesh);
    toDispose.push(capGeo);

    // ── Etiqueta editorial: paper claro, marco dorado fino, tipografía
    //    Playfair Display alineada con el sistema del sitio.
    const labelTex = (() => {
      const cw = 1024, ch = 768;
      const c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      const ctx = c.getContext('2d');

      // Paleta heredada del sistema CSS de la página
      const PAPER     = '#FAF6EE';   // bg-paper cálido
      const PAPER_SH  = 'rgba(75, 60, 30, 0.10)';
      const INK       = '#0B0F19';
      const INK_DEEP  = '#1B4D6E';   // blue-deep, para el italic Note
      const GOLD      = '#A78B5E';   // gold sutil (no chillón)
      const GOLD_DEEP = '#7C633F';

      const paint = () => {
      ctx.clearRect(0, 0, cw, ch);

      // Fondo paper cálido
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, cw, ch);

      // Vignette lateral muy sutil (textura impresa)
      const sideShade = ctx.createLinearGradient(0, 0, cw, 0);
      sideShade.addColorStop(0,   PAPER_SH);
      sideShade.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      sideShade.addColorStop(1,   PAPER_SH);
      ctx.fillStyle = sideShade;
      ctx.fillRect(0, 0, cw, ch);

      // Marco doble fino — dorado desaturado, más editorial que cinematográfico
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 6;
      ctx.strokeRect(40, 40, cw - 80, ch - 80);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = GOLD_DEEP;
      ctx.strokeRect(60, 60, cw - 120, ch - 120);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Helper para simular letter-spacing (caracter a caracter)
      const drawTracked = (text, x, y, spacing) => {
        const widths = [];
        let total = 0;
        for (const ch_ of text) {
          const w = ctx.measureText(ch_).width;
          widths.push(w);
          total += w + spacing;
        }
        total -= spacing;
        let cursor = x - total / 2;
        for (let i = 0; i < text.length; i++) {
          ctx.fillText(text[i], cursor + widths[i] / 2, y);
          cursor += widths[i] + spacing;
        }
      };

      // Title — Playfair Display, "Top" regular + "Note" italic
      const TITLE_Y = ch / 2 - 10;
      ctx.fillStyle = INK;
      ctx.font = '500 180px "Playfair Display", "Times New Roman", Georgia, serif';
      const topW  = ctx.measureText('Top').width;
      const space = ctx.measureText(' ').width;
      ctx.font = '500 italic 180px "Playfair Display", "Times New Roman", Georgia, serif';
      const noteW = ctx.measureText('Note').width;
      const totalW = topW + space + noteW;
      const startX = (cw - totalW) / 2;
      ctx.textAlign = 'left';
      ctx.font = '500 180px "Playfair Display", "Times New Roman", Georgia, serif';
      ctx.fillText('Top', startX, TITLE_Y);
      ctx.fillStyle = INK_DEEP;
      ctx.font = '500 italic 180px "Playfair Display", "Times New Roman", Georgia, serif';
      ctx.fillText('Note', startX + topW + space, TITLE_Y);

      // Tagline inferior — caps tracked
      ctx.fillStyle = GOLD_DEEP;
      ctx.textAlign = 'center';
      ctx.font = '600 56px "Geist", "Inter", system-ui, sans-serif';
      drawTracked('FRAGRANCE GUIDE', cw / 2, ch - 200, 14);
      };
      paint();

      const tex = new T.CanvasTexture(c);
      tex.encoding = T.sRGBEncoding;
      tex.anisotropy = 8;
      // Si las fuentes aún no han cargado, el primer dibujo sale con la de
      // reserva (Times). El frasco aparece ya; al cargar las fuentes se repinta
      // la etiqueta y, con el bucle parado, se pide un dibujo.
      // El texto de muestra importa: las fuentes de Google van por subconjuntos
      // (unicode-range) y sin él `check` da true aunque no estén cargadas.
      const FONTS = [['500 180px "Playfair Display"', 'Top'],
                     ['italic 500 180px "Playfair Display"', 'Note'],
                     ['600 56px "Geist"', 'FRAGRANCE GUIDE']];
      if (document.fonts && document.fonts.load && !FONTS.every(([f, t]) => document.fonts.check(f, t))) {
        Promise.all(FONTS.map(([f, t]) => document.fonts.load(f, t))).then(() => {
          if (disposed) return;
          paint();
          tex.needsUpdate = true;
          if (!running) render();
        }).catch(() => {});
      }
      return tex;
    })();
    toDispose.push({ dispose: () => labelTex.dispose() });

    // Etiqueta proporcional al cuerpo (más ancha que alta)
    const labelW = BW * 1.45;
    const labelH = labelW * (768 / 1024);
    const labelGeo = new T.PlaneGeometry(labelW, labelH);
    const labelMat = new T.MeshBasicMaterial({
      map: labelTex,
      transparent: true,
      depthWrite: false,
    });
    // Posición ligeramente por delante del cristal
    const labelZ = BD + 0.045;
    const labelFront = new T.Mesh(labelGeo, labelMat);
    labelFront.position.set(0, (Y_BASE + Y_BODY_TOP) / 2, labelZ);
    btl.add(labelFront);
    const labelBack = new T.Mesh(labelGeo, labelMat);
    labelBack.position.set(0, (Y_BASE + Y_BODY_TOP) / 2, -labelZ);
    labelBack.rotation.y = Math.PI;
    btl.add(labelBack);
    toDispose.push(labelGeo, labelMat);

    // Sombra elíptica difusa debajo
    const shdGeo = new T.CircleGeometry(BW * 1.5, 64);
    shdGeo.rotateX(-Math.PI / 2);
    const shdMat = new T.MeshBasicMaterial({
      color: 0x0A0F1F, transparent: true, opacity: 0.22, depthWrite: false,
    });
    const shdMesh = new T.Mesh(shdGeo, shdMat);
    shdMesh.position.y = 0.001;
    shdMesh.scale.set(1.0, 1.0, 0.55);
    scene.add(shdMesh);
    toDispose.push(shdGeo, shdMat);

    const TOP_Y = Y_NECK_TOP + 0.10 + CAP_H;

    // Loop: flotación + rotación + ciclo de llenado del líquido +
    //   ondas en la superficie del menisco + chapoteo lateral
    //   LIQ_MIN se mantiene por encima del radio de las esquinas
    //   redondeadas (BR) para que el menisco nunca sobresalga.
    const LIQ_MIN = Y_BASE + BR + 0.25;
    const LIQ_MAX = Y_BODY_TOP - 0.10;
    const LOOP_S  = 9.0;
    const SLOSH   = 0.4;   // parte de la inclinación que sigue la superficie del líquido
    // Reloj propio: suma solo el tiempo en que se dibuja. THREE.Clock sigue
    // contando en pausa y, al volver, el frasco daría un salto.
    let acc = 0, lastNow = 0;
    let raf = 0, running = false, inView = true;
    let prevRotY = 0;
    let tiltX = 0, tiltZ = 0;       // inclinación del menisco (chapoteo)
    // 4A: muelles de la inclinación (r ángulo, v velocidad, g objetivo).
    const PIV = new T.Vector3(0, 1.8, 0);
    const sx = { r: 0, v: 0, g: 0 }, sz = { r: 0, v: 0, g: 0 };
    const tv = new T.Vector3(), tn = new T.Vector3(), qs = new T.Quaternion(),
          qL = new T.Quaternion(), te = new T.Euler();
    // Muelle con rebote pequeño (amortiguamiento ~0,6, sobreimpulso < 10 %);
    //  el ángulo nunca pasa del máximo.
    const spring = (o, dt, max) => {
      o.v = (o.v + (o.g - o.r) * 38 * dt) * Math.exp(-7.4 * dt);
      o.r += o.v * dt;
      if (Math.abs(o.r) > max) { o.r = Math.sign(o.r) * max; o.v = 0; }
    };

    // 4C: bruma. Un único Points con 120 gotas que se reutilizan en cada pulsación.
    const NM = 120;
    const mPos = new Float32Array(NM * 3), mVel = new Float32Array(NM * 3);
    const mGeo = new T.BufferGeometry();
    mGeo.setAttribute('position', new T.BufferAttribute(mPos, 3));
    const dc = document.createElement('canvas');
    dc.width = dc.height = 32;
    const dx = dc.getContext('2d');
    const dg = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
    dg.addColorStop(0, 'rgba(255,255,255,1)');
    dg.addColorStop(1, 'rgba(255,255,255,0)');
    dx.fillStyle = dg; dx.fillRect(0, 0, 32, 32);
    const mMat = new T.PointsMaterial({
      size: 0.35, color: 0x4fb5e8, map: new T.CanvasTexture(dc),
      transparent: true, depthWrite: false,
    });
    const mPts = new T.Points(mGeo, mMat);
    mPts.frustumCulled = false;
    mPts.visible = false;
    scene.add(mPts);
    toDispose.push(mGeo, mMat, mMat.map);
    let mistT = 0;
    const MIST_S = 1.9;   // duración total de la bruma, en segundos
    function emitMist() {
      if (!running) return;
      btl.updateWorldMatrix(true, false);
      // Cono estrecho y casi horizontal desde la ranura, hacia donde mira ahora.
      btl.localToWorld(tv.set(0, SLOT_Y, CAP_D + 0.02));
      btl.localToWorld(tn.set(0, SLOT_Y + 0.04, CAP_D + 1)).sub(tv).normalize();
      const sd = Math.hypot(tn.x, tn.z) || 1, qx = tn.z / sd, qz = -tn.x / sd;
      for (let i = 0; i < NM; i++) {
        const sp = 0.7 + Math.random() * 0.7, w = (Math.random() - 0.5) * sp * 0.9;
        mPos[i * 3] = tv.x; mPos[i * 3 + 1] = tv.y; mPos[i * 3 + 2] = tv.z;
        mVel[i * 3] = tn.x * sp + qx * w;
        mVel[i * 3 + 1] = tn.y * sp + (Math.random() - 0.5) * sp * 0.6;
        mVel[i * 3 + 2] = tn.z * sp + qz * w;
      }
      mGeo.attributes.position.needsUpdate = true;
      mistT = MIST_S;
      mMat.opacity = 1;
      mPts.visible = true;
      // retroceso contrario al chorro; si ya está inclinado a tope hacia ese lado, al otro
      sx.v = sx.r < -TILT_X_MAX / 2 ? 1.3 : -1.3;
    }

    function render() {
      const e = acc;
      if (!reducedMotion) {
        btl.position.y = Math.sin(e * 0.5) * 0.06;
        btl.rotation.y = e * 0.18;
      }

      // Curva de relleno: subida (0-65%), hold (65-82%), bajada (82-95%), pausa (95-100%)
      const t = reducedMotion ? 1.0 : (e % LOOP_S) / LOOP_S;
      let level;
      if (t < 0.65) {
        const u = t / 0.65;
        const ease = u * u * (3 - 2 * u);
        level = LIQ_MIN + ease * (LIQ_MAX - LIQ_MIN);
      } else if (t < 0.82) {
        level = LIQ_MAX;
      } else if (t < 0.95) {
        const u = (t - 0.82) / 0.13;
        const ease = u * u * (3 - 2 * u);
        level = LIQ_MAX - ease * (LIQ_MAX - LIQ_MIN);
      } else {
        level = LIQ_MIN;
      }

      // Ligero "respiro" del nivel en el hold para que no se vea estático
      const breath = (t > 0.65 && t < 0.82) ? Math.sin(e * 1.6) * 0.012 : 0;
      const worldLevel = level + breath;

      // Inclinación del conjunto alrededor de PIV; la superficie sigue una parte
      //  (SLOSH) de la inclinación (chapoteo) y el plano de corte sale de su misma normal.
      tiltG.rotation.set(sx.r, 0, sz.r);
      tiltG.position.copy(PIV).sub(tv.copy(PIV).applyEuler(tiltG.rotation));
      btl.updateWorldMatrix(true, false);
      qs.setFromEuler(te.set(sx.r * SLOSH, 0, sz.r * SLOSH));
      qL.setFromRotationMatrix(btl.matrixWorld).invert().multiply(qs).multiply(btl.quaternion);
      // Al ladear, la superficie se agranda de sobra (el eje de la inclinación
      //  gira con el frasco) y los planos laterales la recortan a la sección exacta.
      const sc = 4 / tn.set(0, 1, 0).applyQuaternion(qL).y - 3;
      surfMesh.scale.set(sc, 1, sc);
      fillPlane.setFromNormalAndCoplanarPoint(
        tn.set(0, -1, 0).applyQuaternion(qs), btl.localToWorld(tv.set(0, worldLevel, 0)));
      boxP.forEach((pl, i) => pl.copy(boxP0[i]).applyMatrix4(btl.matrixWorld));
      surfMesh.position.y = worldLevel - 0.002;
      surfMesh.visible = worldLevel > Y_BASE + 0.05;

      // ── Chapoteo: el menisco se inclina ligeramente cuando el frasco gira
      const dRot = (btl.rotation.y - prevRotY);
      prevRotY = btl.rotation.y;
      // suavizado tipo spring hacia la dirección del giro
      const targetTilt = Math.max(-0.10, Math.min(0.10, dRot * 12));
      tiltZ += (targetTilt - tiltZ) * 0.08;
      tiltX += (Math.sin(e * 0.7) * 0.025 - tiltX) * 0.06;
      surfMesh.quaternion.setFromEuler(te.set(tiltX, 0, tiltZ)).premultiply(qL);

      // ── Ondas en la superficie del menisco (deformación de vertices)
      if (!reducedMotion) {
        const amp = 0.015;
        for (let i = 0; i < surfPos.count; i++) {
          const x = surfPos.getX(i);
          const z = surfPos.getZ(i);
          const wave = Math.sin(x * 7.0 + e * 2.4) * 0.6
                     + Math.sin(z * 9.0 + e * 1.7) * 0.5
                     + Math.sin((x + z) * 5.0 - e * 1.2) * 0.3;
          surfPos.setY(i, surfBaseY[i] + wave * amp);
        }
        surfPos.needsUpdate = true;
        surfGeo.computeVertexNormals();
      }

      renderer.render(scene, camera);
    }

    function step() {
      if (!running) return;
      raf = requestAnimationFrame(step);
      const now = performance.now();
      const d = (now - lastNow) / 1000;
      acc += d;
      lastNow = now;
      const dt = Math.max(0, Math.min(d, 0.05));
      spring(sx, dt, TILT_X_MAX);
      spring(sz, dt, TILT_Z_MAX);
      if (mistT > 0) {
        mistT -= dt;
        const k = Math.exp(-3 * dt);
        for (let i = 0; i < NM * 3; i++) mPos[i] += mVel[i] * dt, mVel[i] *= k;
        mGeo.attributes.position.needsUpdate = true;
        mMat.opacity = Math.max(0, Math.min(1, mistT / 0.8));
        if (mistT <= 0) mPts.visible = false;
      }
      render();
    }

    // El bucle solo corre con el frasco a la vista, la pestaña visible y sin
    // movimiento reducido (en ese caso, un dibujo y sin bucle).
    function sync() {
      const want = !reducedMotion && inView && !document.hidden;
      if (want && !running) {
        running = true;
        lastNow = performance.now();   // no cuenta el tiempo en pausa
        raf = requestAnimationFrame(step);
      } else if (!want && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    }

    render();
    sync();

    const io = window.IntersectionObserver
      ? new IntersectionObserver((entries) => {
          inView = entries[entries.length - 1].isIntersecting;
          sync();
        })
      : null;
    if (io) io.observe(mount);
    document.addEventListener('visibilitychange', sync);
    // Si el navegador restaura el contexto WebGL con el bucle parado, un dibujo.
    const onRestored = () => { if (!running) render(); };
    // 4A: el puntero (ratón o dedo) inclina el frasco hacia él: 32° en horizontal
    //  y 16° en vertical. Con movimiento reducido no hay inclinación ni escuchadores.
    //  Al salir, al soltar o si el navegador toma el gesto, vuelta al reposo.
    const clamp1 = (v) => Math.max(-1, Math.min(1, v));
    const onPtr = (ev) => {
      const r = mount.getBoundingClientRect();
      sz.g = -clamp1(((ev.clientX - r.left) / r.width) * 2 - 1) * TILT_Z_MAX;
      sx.g = clamp1(((ev.clientY - r.top) / r.height) * 2 - 1) * TILT_X_MAX;
    };
    const onEnd = () => { sx.g = sz.g = 0; };
    // 4C: rocía con click; si el puntero se movió más de 10 px desde que bajó
    //  (arrastre), no rocía. El botón de teclado llama a la misma función.
    let dX = 0, dY = 0;
    const onDown = (ev) => { dX = ev.clientX; dY = ev.clientY; };
    const onClick = (ev) => {
      if (Math.hypot(ev.clientX - dX, ev.clientY - dY) <= 10) emitMist();
    };
    const PTR = reducedMotion ? [] : [['pointermove', onPtr], ['pointerleave', onEnd],
      ['pointercancel', onEnd], ['pointerdown', onDown], ['click', onClick]];
    PTR.forEach(([n, f]) => mount.addEventListener(n, f));
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);
    mistRef.current = emitMist;

    const onResize = () => {
      const w = mount.clientWidth, h = mount.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (!running) render();   // en pausa, un dibujo para no quedar en blanco
    };
    const ro = window.ResizeObserver ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(mount); else window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      running = false;
      cancelAnimationFrame(raf);
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      PTR.forEach(([n, f]) => mount.removeEventListener(n, f));
      mistRef.current = null;
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', onResize);
      try { mount.removeChild(renderer.domElement); } catch (_e) {}
      toDispose.forEach(o => { try { o.dispose(); } catch (_e) {} });
      renderer.dispose();
    };
  }, []);

  return (
    <div className="tn-bottle-3d">
      <div ref={mountRef} aria-hidden="true" />
      {mist && <button type="button" onClick={() => mistRef.current && mistRef.current()} className="tn-mist-btn" aria-label="Rociar el frasco" />}
    </div>
  );
}

/* ============================================================
   FILTER PANEL
   ============================================================ */
function FilterPanel({ filters, setFilters }) {
  const set = (key, val) =>
    setFilters((f) => ({ ...f, [key]: f[key] === val ? null : val }));

  const clear = () => setFilters({ familia: null, season: null, gender: null });

  return (
    <div className="tn-filters">
      <div className="tn-filter-grid">
        <FilterGroup label="Familia">
          {FAMILIA_OPTIONS.map((f) => (
            <button
              key={f}
              className={'tn-fchip' + (filters.familia === f ? ' on' : '')}
              onClick={() => set('familia', f)}
            >{FAMILIA_LABELS[f]}</button>
          ))}
        </FilterGroup>
        <FilterGroup label="Estación">
          {SEASON_OPTIONS.map((s) => (
            <button
              key={s}
              className={'tn-fchip' + (filters.season === s ? ' on' : '')}
              onClick={() => set('season', s)}
            >{cap(s)}</button>
          ))}
        </FilterGroup>
        <FilterGroup label="Género">
          {GENDER_OPTIONS.map((g) => (
            <button
              key={g}
              className={'tn-fchip' + (filters.gender === g ? ' on' : '')}
              onClick={() => set('gender', g)}
            >{cap(g)}</button>
          ))}
        </FilterGroup>
      </div>
      {Object.values(filters).some((v) => v !== null) && (
        <button className="tn-clear" onClick={clear}>
          × Limpiar filtros
        </button>
      )}
    </div>
  );
}

function FilterGroup({ label, children }) {
  return (
    <div>
      <div className="tn-flabel">{label}</div>
      <div className="tn-fchips">{children}</div>
    </div>
  );
}

/* ============================================================
   RESULTS VIEW
   ============================================================ */
function ResultsView({ query, filters, results, loading, error, onBack, onRetry, onCardOpen, favorites, toggleFavorite }) {
  const activeF = [
    filters?.familia && (FAMILIA_LABELS[filters.familia] || cap(filters.familia)),
    filters?.season && cap(filters.season),
    filters?.gender && cap(filters.gender),
  ].filter(Boolean);

  return (
    <main className="tn-main">
      <Reveal y={40} duration={0.9}>
      <section className="tn-split" style={{ marginTop: 56 }}>
        <h2>
          {loading ? 'Buscando…' : 'Tus coincidencias'}
          {!loading && results.length > 0 && <span className="count">{results.length}</span>}
        </h2>
        <div className="meta">
          <span>Para <b>"{query}"</b></span>
          {activeF.length > 0 && (
            <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
              {activeF.map((f, i) => (
                <span key={i} style={{
                  background: 'var(--bg-soft)', padding: '3px 9px', borderRadius: 999,
                  fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)',
                }}>{f}</span>
              ))}
            </span>
          )}
          <button className="tn-sort" onClick={onBack}>
            <SvgArrowLeft size={14} /> Nueva búsqueda
          </button>
        </div>
      </section>
      </Reveal>

      {loading && <LoadingGrid />}

      {error && !loading && (
        <div className="tn-error" style={{ marginTop: 36, maxWidth: 'none' }}>
          <span><b>El perfumista no ha podido responder:</b> {error}</span>
          <button onClick={onRetry}>Reintentar →</button>
        </div>
      )}

      {!loading && !error && results.length > 0 && (
        <section className="tn-grid">
          {results.map((r, i) => {
            const p = CATALOG.find((x) => x.id === r.id);
            if (!p) return null;
            return (
              <PerfumeCard
                key={r.id}
                perfume={p}
                rank={i + 1}
                score={r.score}
                isFavorite={favorites.includes(r.id)}
                onToggleFavorite={() => toggleFavorite(r.id)}
                onOpen={() => onCardOpen({ perfume: p, score: r.score, reasoning: r.reasoning })}
                index={i}
              />
            );
          })}
        </section>
      )}

      <Footer />
    </main>
  );
}

/* ============================================================
   PERFUME CARD
   ============================================================ */
function PerfumeCard({ perfume, rank, score, isFavorite, onToggleFavorite, onOpen, index = 0 }) {
  const tint = getTint(perfume.familia);
  const initial = (perfume.nombre || '').replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase() || 'T';
  const notesSummary = [
    (perfume.notas?.salida || [])[0],
    (perfume.notas?.corazon || [])[0],
    (perfume.notas?.fondo || [])[0],
  ].filter(Boolean).join(' · ');

  const isTop = rank === 1 && score != null;
  const hasRating = typeof perfume.rating === 'number' && perfume.rating > 0;

  // Si Framer Motion no está disponible, renderizamos un <article> normal.
  const Card = motion ? motion.article : 'article';
  const motionProps = motion ? {
    initial: { opacity: 0, y: 50 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-5% 0px -5% 0px' },
    transition: {
      duration: 0.85,
      ease: EASE_CINE,
      delay: Math.min(index, 11) * 0.06,
    },
    whileHover: { y: -8, transition: { duration: 0.35, ease: EASE_CINE } },
  } : {};

  return (
    <Card className="tn-card" onClick={onOpen} {...motionProps}>
      <div className="tn-frame" style={{
        background: `linear-gradient(160deg, ${tint.from} 0%, ${tint.to} 100%)`,
      }}>
        {score != null && (
          <span className={'tn-badge' + (isTop ? ' top' : '')}>
            {score}% {isTop && '· top'}
          </span>
        )}
        <button
          className={'tn-heart' + (isFavorite ? ' on' : '')}
          onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
          aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar'}
          aria-pressed={isFavorite}
        >
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} strokeWidth={1.4} />
        </button>
        <span className="tn-corner">{FAMILIA_LABELS[perfume.familia] || perfume.familia}</span>

        <PerfumeImage perfume={perfume} tint={tint} initial={initial} large={false} />
      </div>

      <div className="tn-name">
        <div className="tn-who">
          {perfume.nombre}
          <small>{perfume.casa}{perfume.año ? ` · ${perfume.año}` : ''}</small>
        </div>
        {hasRating && (
          <div className="tn-px" title={`${fmtInt(perfume.rating_count)} votos`}>
            ★&nbsp;{perfume.rating.toFixed(1)}
          </div>
        )}
      </div>
      <p className="tn-notes">{notesSummary || autoDesc(perfume)}</p>
    </Card>
  );
}

/* ============================================================
   PERFUME IMAGE — usa imagen oficial si está, fallback a SVG.
   ============================================================ */
function PerfumeImage({ perfume, tint, initial, large = false }) {
  const [failed, setFailed] = useState(false);
  const src = perfume && perfume.imagen;
  const isSocial = src && src.includes('perfume_social');
  if (src && !failed) {
    const cls = [large ? 'tn-img tn-img-lg' : 'tn-img', isSocial ? 'tn-img--social' : ''].join(' ').trim();
    return (
      <img
        className={cls}
        src={src}
        alt={perfume.nombre}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return <Bottle accent={tint.accent} body={tint.soft} initial={initial} large={large} />;
}

/* ============================================================
   BOTELLA SVG — fallback cuando no hay imagen oficial
   ============================================================ */
function Bottle({ accent, body, initial, large = false }) {
  return (
    <svg
      className={large ? 'tn-bottle-lg' : 'tn-bottle'}
      viewBox="0 0 120 160" xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* tapón */}
      <rect x="46" y="6" width="28" height="16" rx="3" fill={accent} opacity="0.85" />
      <rect x="46" y="6" width="28" height="4" rx="2" fill={accent} />
      {/* cuello */}
      <rect x="52" y="22" width="16" height="10" fill={accent} opacity="0.75" />
      {/* hombros */}
      <path d="M 30 36 Q 30 32 38 32 L 82 32 Q 90 32 90 36 L 90 50 L 30 50 Z" fill={accent} opacity="0.20" />
      {/* cuerpo */}
      <rect x="22" y="46" width="76" height="108" rx="8" fill={body} stroke={accent} strokeWidth="1.3" />
      {/* etiqueta */}
      <rect x="32" y="78" width="56" height="44" rx="2" fill="rgba(255,255,255,0.55)" stroke={accent} strokeWidth="0.8" strokeOpacity="0.5" />
      {/* inicial */}
      <text
        x="60" y="110"
        textAnchor="middle"
        fontFamily="Geist, serif"
        fontSize="32" fontWeight="600"
        fill={accent}
        letterSpacing="-0.04em"
      >{initial}</text>
      {/* brillo lateral */}
      <rect x="26" y="50" width="6" height="100" rx="3" fill="rgba(255,255,255,0.45)" />
    </svg>
  );
}

/* ============================================================
   LOADING GRID
   ============================================================ */
function LoadingGrid() {
  return <SpraySearchLoader />;
}

/* ============================================================
   CARGA DE LA BÚSQUEDA — «Anillo de bruma» (spec 006, 3E).
   Mismo frasco dibujado de siempre, con trazos más finos. En cada ciclo
   (2,8 s) la tapa se hunde y vuelve a su sitio; solo después sale el
   círculo de unas 40 gotas (más 4 guía) que quedan suspendidas y se
   disipan hacia fuera. Un único requestAnimationFrame escribe atributos
   por referencia (sin SMIL ni renders de React por fotograma) y se cancela
   al desmontar. Con movimiento reducido: un fotograma fijo, sin bucle.
   Un solo anuncio accesible; las frases rotativas son decorativas.
   ============================================================ */
const SPRAY_PHRASES = [
  'Destilando matices…',
  'Cruzando notas olfativas…',
  'Consultando al perfumista…',
  'Refinando coincidencias…',
];
const SPRAY_BODY = 'M 96 96 Q 96 88 104 88 L 156 88 Q 164 88 164 96 L 164 200 Q 164 208 156 208 L 104 208 Q 96 208 96 200 Z';
const SPRAY_GUIDES = [[3.6, '#4FB5E8', 1], [3, '#4FB5E8', 0.85], [2.6, '#4FB5E8', 0.75], [2.2, '#7CC9F0', 0.65]];
const SPRAY_DROPS = 40;
const SPRAY_CYCLE = 2800;   // ms por ciclo
const SPRAY_PRESS = 0.14;   // la tapa se hunde y vuelve en el primer 14 %
const SPRAY_END = 0.76;     // fin del dibujado; fotograma fijo con movimiento reducido

function SpraySearchLoader() {
  const uid = 'tnsl' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [swap, setSwap] = useState(false);
  const capRef = useRef(null);
  const dotsRef = useRef([]);
  const guidesRef = useRef([]);

  useEffect(() => {
    const dots = dotsRef.current, guides = guidesRef.current, cap = capRef.current;
    const cx = 130, cy = 145, R = 95;
    const clamp = (x) => Math.min(1, Math.max(0, x));
    const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const pt = (u, off) => {
      const a = -Math.PI / 2 + u * 2 * Math.PI;
      return [cx + (R + off) * Math.cos(a), cy + (R + off) * Math.sin(a)];
    };
    const draw = (p, still) => {
      // Las gotas empiezan cuando la tapa ya ha vuelto (RF-24).
      const q = clamp((p - SPRAY_PRESS) / (SPRAY_END - SPRAY_PRESS));
      const s = 0.5 - 0.5 * Math.cos(Math.PI * q);
      const fade = p < SPRAY_END ? 1 : clamp(1 - (p - SPRAY_END) / 0.2);
      const k = still ? 0 : (p < SPRAY_PRESS ? Math.sin(p / SPRAY_PRESS * Math.PI) : 0);
      cap.setAttribute('transform', `translate(0 ${(k * 2.2).toFixed(2)})`);
      dots.forEach((c, i) => {
        if (!c) return; // React anula los refs al desmontar, antes de la limpieza
        const f = i / SPRAY_DROPS, g = clamp((s - f) / 0.05), r = rnd(i);
        const fo = clamp((p - 0.70 - f * 0.12) / 0.14);
        const [x, y] = pt(f, (r - 0.5) * 5 + fo * 6);
        c.setAttribute('cx', x.toFixed(2));
        c.setAttribute('cy', y.toFixed(2));
        c.setAttribute('r', ((0.8 + r * 1.7) * g * (1 - 0.4 * fo)).toFixed(2));
        c.setAttribute('opacity', (g * (0.3 + 0.5 * r) * (1 - fo)).toFixed(3));
      });
      guides.forEach((c, i) => {
        if (!c) return;
        const u = s - i * 0.033;
        if (u <= 0 || s <= 0) { c.setAttribute('opacity', 0); return; }
        const wob = still ? 0 : Math.sin(p * 15 + i * 1.7) * 1.8 * (1 - q * 0.5);
        const [x, y] = pt(u, wob);
        c.setAttribute('cx', x.toFixed(2));
        c.setAttribute('cy', y.toFixed(2));
        c.setAttribute('r', (SPRAY_GUIDES[i][0] * (1 - 0.3 * q)).toFixed(2));
        c.setAttribute('opacity', (SPRAY_GUIDES[i][2] * fade * clamp(u * 12)).toFixed(3));
      });
    };

    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { draw(SPRAY_END, true); return undefined; }

    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      draw(((now - t0) % SPRAY_CYCLE) / SPRAY_CYCLE, false);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    let swapTimer = 0;
    const iv = setInterval(() => {
      setSwap(true);
      swapTimer = setTimeout(() => {
        setPhraseIdx((i) => (i + 1) % SPRAY_PHRASES.length);
        setSwap(false);
      }, 350);
    }, 1800);
    return () => { cancelAnimationFrame(raf); clearInterval(iv); clearTimeout(swapTimer); };
  }, []);

  return (
    <div className="tn-spray-loader" role="status">
      {/* Único anuncio a lectores de pantalla; no cambia mientras dura la carga. */}
      <span className="tn-sr-only">Buscando fragancias</span>
      <svg className="tn-spray-svg" viewBox="0 0 260 260" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}cap`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#B8C0CB" />
            <stop offset="35%"  stopColor="#E4E8EE" />
            <stop offset="70%"  stopColor="#8E97A4" />
            <stop offset="100%" stopColor="#6B7480" />
          </linearGradient>
          <linearGradient id={`${uid}glass`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="55%"  stopColor="#FFFFFF" stopOpacity="0.86" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id={`${uid}liq`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#7CC9F0" />
            <stop offset="100%" stopColor="#4FB5E8" />
          </linearGradient>
          <clipPath id={`${uid}clip`}><path d={SPRAY_BODY} /></clipPath>
          <filter id={`${uid}shadow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2" />
          </filter>
        </defs>

        {/* gotas: el círculo es una nube, no un trazo */}
        <g>
          {Array.from({ length: SPRAY_DROPS }, (_, i) => (
            <circle key={i} ref={(el) => { dotsRef.current[i] = el; }}
                    r="0" opacity="0" fill={i % 3 ? '#4FB5E8' : '#7CC9F0'} />
          ))}
          {SPRAY_GUIDES.map(([r, fill], i) => (
            <circle key={'g' + i} ref={(el) => { guidesRef.current[i] = el; }}
                    r={r} opacity="0" fill={fill} />
          ))}
        </g>

        {/* sombra gris corta bajo el frasco */}
        <ellipse cx="130" cy="218" rx="40" ry="4"
                 fill="rgba(11,15,25,0.14)" filter={`url(#${uid}shadow)`} />

        <g>
          <g ref={capRef}>
            <rect x="124" y="46" width="12" height="6" rx="1.5" fill={`url(#${uid}cap)`} />
            <rect x="106" y="52" width="48" height="22" rx="2.5"
                  fill={`url(#${uid}cap)`} stroke="rgba(11,15,25,0.25)" strokeWidth="0.45" />
            <rect x="110" y="54.5" width="5" height="2.5" rx="1" fill="rgba(255,255,255,0.7)" />
            <rect x="106" y="71" width="48" height="1.5" fill="rgba(11,15,25,0.18)" />
          </g>
          <rect x="118" y="74" width="24" height="9" fill="#9DA6B3" />
          <rect x="118" y="74" width="24" height="1.5" fill="rgba(11,15,25,0.20)" />
          <rect x="118" y="81.5" width="24" height="1.5" fill="rgba(11,15,25,0.15)" />
          <path d={SPRAY_BODY} fill={`url(#${uid}glass)`} stroke="rgba(11,15,25,0.22)" strokeWidth="0.5" />
          <g clipPath={`url(#${uid}clip)`}>
            <rect x="96" y="130" width="68" height="80" fill={`url(#${uid}liq)`} opacity="0.5" />
            <rect x="96" y="130" width="68" height="1.6" fill="rgba(124,201,240,0.85)" />
          </g>
          <rect x="104" y="148" width="52" height="44" rx="1"
                fill="#FAF6EE" stroke="#A78B5E" strokeWidth="1" />
          <rect x="107" y="151" width="46" height="38" rx="0.6"
                fill="none" stroke="#7C633F" strokeWidth="0.5" />
          <text x="130" y="171" textAnchor="middle"
                fontFamily="Playfair Display, Georgia, serif"
                fontSize="11.5" fontWeight="500" fill="#0B0F19">
            Top <tspan fontStyle="italic" fill="#1B4D6E">Note</tspan>
          </text>
          <text x="130" y="183" textAnchor="middle"
                fontFamily="Geist, sans-serif"
                fontSize="3.6" fontWeight="600" letterSpacing="1.6" fill="#7C633F">
            FRAGRANCE  GUIDE
          </text>
          <rect x="98.5" y="100" width="2.5" height="100" rx="1.25" fill="rgba(255,255,255,0.6)" />
          <rect x="159.5" y="100" width="1.5" height="100" rx="0.75" fill="rgba(255,255,255,0.28)" />
        </g>
      </svg>
      <div className={'tn-spray-text' + (swap ? ' is-swap' : '')} aria-hidden="true">
        {SPRAY_PHRASES[phraseIdx]}
      </div>
    </div>
  );
}

/** Rótulo de sección: «Catálogo ····· N fragancias». Los puntos se extienden y la
 *  cifra cuenta desde cero al entrar en pantalla (una vez); si la cifra cambia
 *  después, se actualiza sin volver a contar. Con movimiento reducido, todo
 *  se muestra completo. Los lectores de pantalla reciben solo el texto final. */
function SectionLabel({ label, count, nouns }) {
  const rootRef = useRef(null);
  const numRef = useRef(null);
  const target = useRef(count);
  const live = useRef(false);   // true cuando ya terminó la primera entrada
  const rafId = useRef(0);
  const noun = count === 1 ? nouns[0] : nouns[1];

  useEffect(() => {
    const el = rootRef.current, num = numRef.current;
    if (!el || !num) return;
    const reduced = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = (v) => { num.textContent = fmtInt(Math.round(v)); };
    if (reduced || !('IntersectionObserver' in window)) {
      el.classList.add('go'); live.current = true; show(target.current);
      return;
    }
    show(0);
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      el.classList.add('go');
      const t0 = performance.now(), D = 900;
      const step = (t) => {
        const p = Math.min(1, (t - t0) / D);
        show(target.current * (1 - Math.pow(1 - p, 3)));
        if (p < 1) rafId.current = requestAnimationFrame(step);
        else live.current = true;
      };
      rafId.current = requestAnimationFrame(step);
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(rafId.current); };
  }, []);

  useEffect(() => {
    target.current = count;
    if (live.current && numRef.current) numRef.current.textContent = fmtInt(count);
  }, [count]);

  return (
    <div className="tn-folio" ref={rootRef}>
      <span className="tn-sr">{label}: {fmtInt(count)} {noun}</span>
      <span className="tn-folio-l" aria-hidden="true">{label}</span>
      <span className="tn-folio-dots" aria-hidden="true" />
      <span className="tn-folio-n" aria-hidden="true">
        <span ref={numRef} /> {noun}
      </span>
    </div>
  );
}

/* ============================================================
   ARCHIVE VIEW
   ============================================================ */
function ArchiveView({ favorites, history, toggleFavorite, onCardOpen, onRunHistory, onGoSearch }) {
  const saved = useMemo(
    () => favorites.map((id) => CATALOG.find((p) => p.id === id)).filter(Boolean),
    [favorites]
  );

  return (
    <main className="tn-main">
      <Stagger as="section" gap={0.12} duration={1.0} y={48}
               className="tn-hero" style={{ padding: '64px 0 0' }}>
        <SectionLabel label="Tu colección" count={saved.length} nouns={['frasco', 'frascos']} />
        <WordStaggerTitle className="tn-title" delay={0.1}>
          Tu <em>archivo.</em>
        </WordStaggerTitle>
      </Stagger>

      <Reveal y={36} duration={0.9}>
      <section className="tn-split">
        <h2>
          Guardados
          <span className="count">{saved.length}</span>
        </h2>
        <div className="meta">
          <span>Tu lista personal · {fmtInt(CATALOG.length)} fragancias en catálogo</span>
        </div>
      </section>
      </Reveal>

      {saved.length === 0 ? (
        <div className="tn-empty">
          <p>Aún no has guardado ningún perfume.</p>
          <button onClick={onGoSearch}>
            Hacer una búsqueda <SvgArrowRightThick size={14} />
          </button>
        </div>
      ) : (
        <section className="tn-grid">
          {saved.map((p, i) => (
            <PerfumeCard
              key={p.id}
              perfume={p}
              rank={0}
              score={null}
              isFavorite={true}
              onToggleFavorite={() => toggleFavorite(p.id)}
              onOpen={() => onCardOpen({ perfume: p, score: null, reasoning: null })}
              index={i}
            />
          ))}
        </section>
      )}

      <section className="tn-split">
        <h2>
          Historial
          <span className="count">{history.length}</span>
        </h2>
        <div className="meta">
          <span>Últimas 10 consultas · pulsa para repetir</span>
        </div>
      </section>

      {history.length === 0 ? (
        <div className="tn-empty">
          <p>Aún no has realizado ninguna búsqueda.</p>
          <button onClick={onGoSearch}>
            Hacer una búsqueda <SvgArrowRightThick size={14} />
          </button>
        </div>
      ) : (
        <ul className="tn-hist">
          {history.slice(0, 10).map((h, i) => (
            <li key={i}>
              <button onClick={() => onRunHistory(h)}>
                <Clock size={15} className="hi" />
                <span className="hq">{h.query}</span>
                <span className="hd">{formatDate(h.timestamp)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Footer />
    </main>
  );
}

/* ============================================================
   CATALOG VIEW — recorre las 31k+ fragancias con filtros y paginación.

   Estado interno (cat):
     · familia, gender, season, minRating — filtros (single-select)
     · search       — substring sobre nombre o casa
     · sort         — 'popularity' | 'rating' | 'recent'
     · page         — índice 0-based

   Cualquier cambio de filtro/sort resetea page a 0. El pipeline:
   filtra -> ordena -> pagina (36 por página).
   ============================================================ */
const CATALOG_PAGE_SIZE = 36;
const CATALOG_RATING_OPTIONS = [7, 7.5, 8, 8.5, 9];

function CatalogView({ favorites, toggleFavorite, onCardOpen, onGoSearch }) {
  const [cat, setCat] = useState({
    familia: null,
    gender: null,
    season: null,
    minRating: 0,
    search: '',
    sort: 'popularity',
  });

  const updateCat = (patch) => setCat((prev) => ({ ...prev, ...patch }));

  const filtered = useMemo(() => {
    let pool = CATALOG;
    if (cat.familia)        pool = pool.filter((p) => p.familia === cat.familia);
    if (cat.gender)         pool = pool.filter((p) => p.genero === cat.gender);
    if (cat.season)         pool = pool.filter((p) => (p.temporada || []).includes(cat.season));
    if (cat.minRating > 0)  pool = pool.filter((p) => (p.rating || 0) >= cat.minRating);
    if (cat.search.trim()) {
      const q = numNorm(cat.search.trim());
      pool = pool.filter((p) =>
        numNorm(p.nombre).includes(q) ||
        numNorm(p.casa).includes(q)
      );
    }
    const sorted = pool.slice();
    if (cat.sort === 'rating') {
      sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (cat.sort === 'recent') {
      sorted.sort((a, b) => (b.año || 0) - (a.año || 0));
    } else {
      // popularity: rating × log(1 + votos) — el mismo prior que usa el prefiltro LLM
      sorted.sort((a, b) => {
        const sa = (a.rating || 0) * Math.log1p(a.rating_count || 0);
        const sb = (b.rating || 0) * Math.log1p(b.rating_count || 0);
        return sb - sa;
      });
    }
    return sorted;
  }, [cat.familia, cat.gender, cat.season, cat.minRating, cat.search, cat.sort]);

  const [visibleCount, setVisibleCount] = useState(CATALOG_PAGE_SIZE);
  const sentinelRef = useRef(null);

  useEffect(() => {
    setVisibleCount(CATALOG_PAGE_SIZE);
  }, [cat.familia, cat.gender, cat.season, cat.minRating, cat.search, cat.sort]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + CATALOG_PAGE_SIZE, filtered.length));
        }
      },
      { rootMargin: '400px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [filtered.length, visibleCount]);

  const visibleItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const clearFilters = () =>
    updateCat({ familia: null, gender: null, season: null, minRating: 0, search: '' });

  const hasFilters = cat.familia || cat.gender || cat.season ||
                     cat.minRating > 0 || cat.search.trim();

  const SORT_OPTIONS = [
    { k: 'popularity', l: 'Popularidad' },
    { k: 'rating',     l: 'Valoración' },
    { k: 'recent',     l: 'Año' },
  ];

  return (
    <main className="tn-main">
      <Stagger as="section" gap={0.10} duration={1.0} y={48}
               className="tn-hero" style={{ padding: '64px 0 0' }}>
        <SectionLabel label="Catálogo" count={CATALOG.length} nouns={['fragancia', 'fragancias']} />
        <WordStaggerTitle className="tn-title tn-title-compact" delay={0.1}>
          Explora el <em>archivo.</em>
        </WordStaggerTitle>
        <p className="tn-sub">
          Filtra por familia, género o estación; busca por nombre o casa.
        </p>
      </Stagger>

      <section className="tn-cat-bar">
        <div className="tn-cat-search-wrap">
          <SvgSearch />
          <input
            className="tn-cat-search"
            type="text"
            value={cat.search}
            onChange={(e) => updateCat({ search: e.target.value })}
            placeholder="Buscar por nombre o casa…"
            aria-label="Buscar en el catálogo"
          />
          {cat.search && (
            <button
              className="tn-cat-search-clear"
              onClick={() => updateCat({ search: '' })}
              aria-label="Limpiar búsqueda"
              type="button"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="tn-cat-sort">
          <span className="tn-cat-sort-label">Ordenar</span>
          {SORT_OPTIONS.map((o) => (
            <button
              key={o.k}
              className={'tn-cat-sort-btn' + (cat.sort === o.k ? ' on' : '')}
              onClick={() => updateCat({ sort: o.k })}
              type="button"
            >{o.l}</button>
          ))}
        </div>
      </section>

      <section className="tn-cat-filters">
        <CatFilterRow label="Familia">
          {FAMILIA_OPTIONS.map((f) => (
            <button
              key={f}
              className={'tn-fchip' + (cat.familia === f ? ' on' : '')}
              onClick={() => updateCat({ familia: cat.familia === f ? null : f })}
              type="button"
            >{FAMILIA_LABELS[f]}</button>
          ))}
        </CatFilterRow>
        <CatFilterRow label="Género">
          {GENDER_OPTIONS.map((g) => (
            <button
              key={g}
              className={'tn-fchip' + (cat.gender === g ? ' on' : '')}
              onClick={() => updateCat({ gender: cat.gender === g ? null : g })}
              type="button"
            >{cap(g)}</button>
          ))}
        </CatFilterRow>
        <CatFilterRow label="Estación">
          {SEASON_OPTIONS.map((s) => (
            <button
              key={s}
              className={'tn-fchip' + (cat.season === s ? ' on' : '')}
              onClick={() => updateCat({ season: cat.season === s ? null : s })}
              type="button"
            >{cap(s)}</button>
          ))}
        </CatFilterRow>
        <CatFilterRow label="Rating mínimo">
          {CATALOG_RATING_OPTIONS.map((r) => (
            <button
              key={r}
              className={'tn-fchip' + (cat.minRating === r ? ' on' : '')}
              onClick={() => updateCat({ minRating: cat.minRating === r ? 0 : r })}
              type="button"
            >★ {r}+</button>
          ))}
        </CatFilterRow>
      </section>

      <section className="tn-cat-meta">
        <div className="tn-cat-meta-l">
          <span><b>{fmtInt(filtered.length)}</b> resultados</span>
          {filtered.length > 0 && (
            <span style={{ color: 'var(--ink-mute)' }}>
              · Mostrando <b style={{ color: 'var(--ink)' }}>{Math.min(visibleCount, filtered.length)}</b> de {fmtInt(filtered.length)}
            </span>
          )}
        </div>
        {hasFilters && (
          <button className="tn-clear" onClick={clearFilters}>× Limpiar filtros</button>
        )}
      </section>

      {filtered.length === 0 ? (
        <div className="tn-empty">
          <p>No hay perfumes que coincidan con los filtros aplicados.</p>
          <button onClick={clearFilters}>Limpiar filtros</button>
        </div>
      ) : (
        <>
          <section className="tn-grid">
            {visibleItems.map((p, i) => (
              <PerfumeCard
                key={p.id}
                perfume={p}
                rank={0}
                score={null}
                isFavorite={favorites.includes(p.id)}
                onToggleFavorite={() => toggleFavorite(p.id)}
                onOpen={() => onCardOpen({ perfume: p, score: null, reasoning: null })}
                index={i}
              />
            ))}
          </section>

          <div ref={sentinelRef} style={{ height: 1 }} />
          {hasMore && (
            <div className="tn-load-more">
              <span className="tn-spinner" />
            </div>
          )}
        </>
      )}

      <Footer />
    </main>
  );
}

function CatFilterRow({ label, children }) {
  return (
    <div className="tn-cat-filter-row">
      <div className="tn-cat-filter-label">{label}</div>
      <div className="tn-cat-filter-chips">{children}</div>
    </div>
  );
}

/* Paginación numérica con elipsis: 1 … 4 5 6 … 20 */
function Pagination({ page, total, onChange }) {
  const items = getPageRange(page + 1, total);
  return (
    <nav className="tn-pagination" aria-label="Paginación">
      <button
        className="tn-pag-btn tn-pag-arrow"
        onClick={() => onChange(Math.max(0, page - 1))}
        disabled={page === 0}
        aria-label="Página anterior"
        type="button"
      >
        <SvgArrowLeft size={14} />
      </button>
      {items.map((it, i) => (
        it === '...' ? (
          <span key={i} className="tn-pag-ellipsis">…</span>
        ) : (
          <button
            key={i}
            className={'tn-pag-btn' + (it === page + 1 ? ' on' : '')}
            onClick={() => onChange(it - 1)}
            aria-current={it === page + 1 ? 'page' : undefined}
            type="button"
          >{it}</button>
        )
      ))}
      <button
        className="tn-pag-btn tn-pag-arrow"
        onClick={() => onChange(Math.min(total - 1, page + 1))}
        disabled={page >= total - 1}
        aria-label="Página siguiente"
        type="button"
      >
        <SvgArrowRightThick size={14} />
      </button>
    </nav>
  );
}

function getPageRange(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current, current - 1, current + 1]);
  const pages = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < pages.length; i++) {
    if (i > 0 && pages[i] - pages[i - 1] > 1) out.push('...');
    out.push(pages[i]);
  }
  return out;
}

/* ============================================================
   DETAIL MODAL
   ============================================================ */
function DetailModal({ perfume, score, reasoning, isFavorite, onToggleFavorite, onSimilar, onClose }) {
  const tint = getTint(perfume.familia);
  const initial = perfume.nombre.replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase() || 'T';

  const BgEl = motion ? motion.div : 'div';
  const PanelEl = motion ? motion.div : 'div';
  const bgMotion = motion ? {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: 0.25, ease: EASE_CINE },
  } : {};
  const panelMotion = motion ? {
    initial: { opacity: 0, y: 30, scale: 0.96 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 20, scale: 0.97 },
    transition: { duration: 0.42, ease: EASE_CINE },
  } : {};

  return (
    <BgEl className="tn-modal-bg" onClick={onClose} {...bgMotion}>
      <PanelEl className="tn-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" {...panelMotion}>
        <button className="tn-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="tn-modal-grid">
          <div className="tn-modal-frame" style={{
            background: `linear-gradient(160deg, ${tint.from} 0%, ${tint.to} 100%)`,
          }}>
            <PerfumeImage perfume={perfume} tint={tint} initial={initial} large />
            {score != null && (
              <div style={{ marginTop: 24, position: 'relative', zIndex: 2 }}>
                <span className="tn-badge top" style={{ position: 'static', boxShadow: '0 4px 12px rgba(10,15,31,0.08)' }}>
                  {score}% match
                </span>
              </div>
            )}
          </div>

          <div className="tn-modal-info">
            <div>
              <span style={{
                display: 'inline-block',
                fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase',
                color: tint.accent,
                marginBottom: 8,
              }}>
                {FAMILIA_LABELS[perfume.familia] || perfume.familia}
                {perfume.concentracion ? ` · ${perfume.concentracion}` : ''}
                {' · '}{cap(perfume.genero)}
              </span>
              <h2>{perfume.nombre}</h2>
              <div className="tn-modal-house">
                {perfume.casa}{perfume.año ? ` · ${perfume.año}` : ''}
                {perfume.perfumistas && perfume.perfumistas.length > 0
                  ? ` · ${perfume.perfumistas.slice(0, 2).join(', ')}`
                  : ''}
              </div>
            </div>

            <p className="tn-modal-desc">{autoDesc(perfume)}</p>

            <div className="tn-modal-meta">
              <div>
                <span className="label">Valoración</span>
                <span className="value">
                  {typeof perfume.rating === 'number' && perfume.rating > 0
                    ? `★ ${perfume.rating.toFixed(1)} / 10`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="label">Votos</span>
                <span className="value">{fmtInt(perfume.rating_count)}</span>
              </div>
              <div>
                <span className="label">Estación</span>
                <span className="value">
                  {(perfume.temporada && perfume.temporada.length)
                    ? perfume.temporada.map(cap).join(', ')
                    : '—'}
                </span>
              </div>
              <div>
                <span className="label">Acordes</span>
                <span className="value" style={{ fontSize: 13.5 }}>
                  {(perfume.acordes && perfume.acordes.length)
                    ? perfume.acordes.slice(0, 3).map(cap).join(' · ')
                    : '—'}
                </span>
              </div>
            </div>

            <div>
              <div className="tn-flabel" style={{ marginBottom: 12 }}>Pirámide olfativa</div>
              <div className="tn-pyr-grid">
                <PyrCol label="Salida" notes={perfume.notas?.salida || []} />
                <PyrCol label="Corazón" notes={perfume.notas?.corazon || []} />
                <PyrCol label="Fondo" notes={perfume.notas?.fondo || []} />
              </div>
            </div>

            {reasoning && (
              <div className="tn-reason">
                <div className="label">
                  Por qué encaja
                </div>
                <p>{reasoning}</p>
              </div>
            )}

            <div className="tn-modal-actions">
              <button
                className={'tn-btn tn-btn-ghost' + (isFavorite ? ' on' : '')}
                onClick={onToggleFavorite}
              >
                <Heart size={15} fill={isFavorite ? 'currentColor' : 'none'} strokeWidth={1.6} />
                {isFavorite ? 'Guardado' : 'Guardar'}
              </button>
              <button className="tn-btn tn-btn-primary" onClick={onSimilar}>
                Ver similares <SvgArrowRightThick size={14} />
              </button>
            </div>
          </div>
        </div>
      </PanelEl>
    </BgEl>
  );
}

function PyrCol({ label, notes }) {
  return (
    <div className="tn-pyr-col">
      <div className="tn-pyr-h">{label}</div>
      <ul style={{ padding: 0, margin: 0 }}>
        {notes.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ul>
    </div>
  );
}

/* ============================================================
   FOOTER
   ============================================================ */
function Footer() {
  return (
    <footer className="tn-footer">
      <div>
        <span style={{ fontWeight: 600, color: 'var(--ink)' }}>topnote</span>
        <span className="dot" />
        consultoría olfativa asistida
      </div>
      <div>
        {fmtInt(CATALOG.length)} fragancias · datos vía Parfumo
      </div>
      {/* sin esto la demo era un callejon sin salida: quien llega aqui desde
          una busqueda no tenia como volver al portfolio que la explica */}
      <div>
        un proyecto de{' '}
        <a href="https://hugogaliana.com/" style={{ color: 'inherit', textDecoration: 'underline' }}>
          Hugo Galiana
        </a>
      </div>
    </footer>
  );
}

/* ============================================================
   HELPERS — fecha + iconos secundarios
   ============================================================ */
function formatDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const date = d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
  const time = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return `${date} · ${time}`;
}

/* ============================================================
   ICONOS LOCALES (los principales están en el wrapper HTML)
   ============================================================ */
const SvgFilter = ({ size = 18, stroke = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6h18M6 12h12M10 18h4" />
  </svg>
);

const SvgArrowRightThick = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 5l7 7-7 7" />
  </svg>
);

const SvgArrowLeft = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
);

const SvgSearch = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const SvgUser = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

/* === BOOTSTRAP === */
const __root = ReactDOM.createRoot(document.getElementById('root'));
__root.render(<TopNote />);
