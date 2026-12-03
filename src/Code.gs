/**
 * Mis Horas · Buk — servidor (Google Apps Script)
 *
 * Se publica como web app con "Ejecutar como: usuario que accede".
 * Cada persona entra con SU cuenta de Google y el script:
 *   - lee SOLO LECTURA sus correos de "Buk Asistencia" (scope gmail.readonly),
 *   - guarda sus marcaciones y ajustes en SU almacenamiento privado (UserProperties),
 *   - nunca envía datos a terceros ni al dueño del script.
 *
 * Repositorio: https://github.com/Brainwasher77/mis-horas-buk
 */

const CFG_SERVER = {
  // Remitentes de Buk Asistencia (Colombia / Chile)
  QUERY: '{from:no_responder@buk.cl from:no_responder@buk.co} subject:Registro',
  DIAS_INICIALES: 120,     // primera sincronización: cuántos días hacia atrás
  LOTE: 40,                // correos que se procesan por llamada (evita el límite de 6 min)
  SOLAPE_MS: 2 * 86400000  // re-lee 2 días para no perder correos que llegan tarde
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Mis Horas · Buk')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setFaviconUrl('https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/schedule/default/24px.svg')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ---------------------------------------------------------------------------
// Estado completo para la página
// ---------------------------------------------------------------------------
function getEstado() {
  const props = PropertiesService.getUserProperties().getProperties();
  const marcas = [];
  const buk = {};
  Object.keys(props).forEach(function (k) {
    if (k.indexOf('m_') === 0) {
      const ym = k.slice(2); // YYYY-MM
      props[k].split(' ').forEach(function (e) {
        if (!e) return;
        marcas.push({ f: ym + '-' + e.slice(0, 2), h: e.slice(2, 4) + ':' + e.slice(4, 6), s: e.charAt(6) });
      });
    } else if (k.indexOf('q_') === 0) {
      try { buk[k.slice(2)] = JSON.parse(props[k]); } catch (e) {}
    }
  });
  marcas.sort(function (a, b) { return (a.f + a.h) < (b.f + b.h) ? -1 : 1; });
  let cfg = {};
  try { cfg = JSON.parse(props.cfg || '{}'); } catch (e) {}
  let sync = {};
  try { sync = JSON.parse(props.sync || '{}'); } catch (e) {}
  return { email: Session.getActiveUser().getEmail(), cfg: cfg, marcas: marcas, buk: buk, sync: sync };
}

// ---------------------------------------------------------------------------
// Sincronización incremental con Gmail (se llama en bucle desde la página)
// ---------------------------------------------------------------------------
function sincronizar(diasIniciales) {
  const up = PropertiesService.getUserProperties();
  const cache = CacheService.getUserCache();
  let st = {};
  try { st = JSON.parse(up.getProperty('sync') || '{}'); } catch (e) {}

  let pend = null;
  try { pend = JSON.parse(cache.get('pend') || 'null'); } catch (e) {}

  if (!pend) {
    const inicio = Date.now();
    let q = CFG_SERVER.QUERY;
    if (st.last) q += ' after:' + Math.floor((st.last - CFG_SERVER.SOLAPE_MS) / 1000);
    else q += ' newer_than:' + (Number(diasIniciales) || CFG_SERVER.DIAS_INICIALES) + 'd';
    const ids = [];
    let token = null;
    do {
      const r = Gmail.Users.Messages.list('me', { q: q, maxResults: 500, pageToken: token });
      (r.messages || []).forEach(function (m) { ids.push(m.id); });
      token = r.nextPageToken;
    } while (token && ids.length < 2000);
    pend = { ids: ids, inicio: inicio, total: ids.length };
  }

  const nuevasPorMes = {};
  const lote = pend.ids.splice(0, CFG_SERVER.LOTE);
  lote.forEach(function (id) {
    try {
      const msg = Gmail.Users.Messages.get('me', id, { format: 'full' });
      const p = parsearCorreo(cuerpo(msg.payload));
      if (!p) return;
      (nuevasPorMes[p.ym] = nuevasPorMes[p.ym] || []).push(p.e);
    } catch (e) { /* correo ilegible: se ignora */ }
  });

  // fusionar con lo guardado
  let agregadas = 0;
  Object.keys(nuevasPorMes).forEach(function (ym) {
    const key = 'm_' + ym;
    const set = {};
    (up.getProperty(key) || '').split(' ').forEach(function (e) { if (e) set[e] = 1; });
    nuevasPorMes[ym].forEach(function (e) { if (!set[e]) { set[e] = 1; agregadas++; } });
    up.setProperty(key, Object.keys(set).sort().join(' '));
  });

  if (pend.ids.length) {
    cache.put('pend', JSON.stringify(pend), 900);
  } else {
    cache.remove('pend');
    st.last = pend.inicio;
    up.setProperty('sync', JSON.stringify(st));
  }
  return { agregadas: agregadas, quedan: pend.ids.length, total: pend.total };
}

/** Extrae el texto de un mensaje de la API de Gmail (prefiere text/plain). */
function cuerpo(payload) {
  let plano = '', html = '';
  (function walk(p) {
    if (!p) return;
    if (p.body && p.body.data) {
      const txt = Utilities.newBlob(Utilities.base64DecodeWebSafe(p.body.data)).getDataAsString('UTF-8');
      if (p.mimeType === 'text/plain') plano += txt; else if (p.mimeType === 'text/html') html += txt;
    }
    (p.parts || []).forEach(walk);
  })(payload);
  return plano || html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
}

/** Devuelve {ym:'YYYY-MM', e:'DDHHMMs'} a partir del cuerpo de un correo de Buk. */
function parsearCorreo(body) {
  if (!body) return null;
  const f = body.match(/Fecha:\s*(\d{1,2})-(\d{1,2})-(\d{4})/);
  const h = body.match(/Hora:\s*(\d{1,2}):(\d{2})/);
  if (!f || !h) return null;
  const s = body.match(/Sentido:\s*([A-Za-zÁÉÍÓÚáéíóú]+)/);
  const sent = s && /^sal/i.test(s[1]) ? 'S' : (s ? 'I' : '?');
  return { ym: f[3] + '-' + pad(f[2]), e: pad(f[1]) + pad(h[1]) + h[2] + sent };
}

function pad(n) { n = Number(n); return (n < 10 ? '0' : '') + n; }

// ---------------------------------------------------------------------------
// Ajustes y datos importados de Buk (solo del propio usuario)
// ---------------------------------------------------------------------------
function guardarCfg(cfg) {
  const s = JSON.stringify(cfg || {});
  if (s.length > 8000) throw new Error('Ajustes demasiado grandes');
  PropertiesService.getUserProperties().setProperty('cfg', s);
  return true;
}

/** Guarda quincenas importadas de Buk: { 'YYYY-MM-1': {...}, ... } */
function guardarBuk(quincenas) {
  const up = PropertiesService.getUserProperties();
  let n = 0;
  Object.keys(quincenas || {}).forEach(function (q) {
    if (!/^\d{4}-\d{2}-[12]$/.test(q)) return;
    const s = JSON.stringify(quincenas[q]);
    if (s.length > 8500) throw new Error('La quincena ' + q + ' es demasiado grande para guardar');
    up.setProperty('q_' + q, s);
    n++;
  });
  return n;
}

function borrarBuk() {
  const up = PropertiesService.getUserProperties();
  Object.keys(up.getProperties()).forEach(function (k) { if (k.indexOf('q_') === 0) up.deleteProperty(k); });
  const cfg = JSON.parse(up.getProperty('cfg') || '{}');
  delete cfg.consentBuk;
  up.setProperty('cfg', JSON.stringify(cfg));
  return true;
}

/** Borra TODO lo guardado por este usuario (marcaciones, ajustes, datos de Buk). */
function borrarTodo() {
  PropertiesService.getUserProperties().deleteAllProperties();
  CacheService.getUserCache().remove('pend');
  return true;
}
