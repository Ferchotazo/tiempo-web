const AJUSTES = { idle: 60, badge: true, limites: {} };
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dominio = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : null; } catch { return null; } };
const fmtCorto = (s) => s < 3600 ? Math.floor(s / 60) + 'm' : (s / 3600).toFixed(s < 36000 ? 1 : 0) + 'h';

// Suma el tiempo que pasó desde la última vez al sitio que estaba activo
async function flush(nuevo) {
  const now = Date.now();
  const { actual } = await chrome.storage.session.get('actual');
  if (actual?.dom && actual.desde) {
    const seg = Math.min((now - actual.desde) / 1000, 120); // tope por si Chrome se durmió
    if (seg > 0.5) {
      const { dias = {}, ajustes = AJUSTES, avisados = {} } = await chrome.storage.local.get(['dias', 'ajustes', 'avisados']);
      const k = hoy(); dias[k] = dias[k] || {};
      const antes = dias[k][actual.dom] || 0;
      dias[k][actual.dom] = antes + seg;
      await chrome.storage.local.set({ dias });
      // aviso de límite diario
      const lim = ajustes.limites?.[actual.dom];
      if (lim && antes < lim * 60 && dias[k][actual.dom] >= lim * 60 && avisados[actual.dom] !== k) {
        chrome.notifications.create({ type: 'basic', iconUrl: 'icons/icon128.png', title: '⏰ Llegaste a tu límite', message: `Hoy ya pasaste ${lim} minutos en ${actual.dom}.` });
        avisados[actual.dom] = k; await chrome.storage.local.set({ avisados });
      }
    }
  }
  const sig = nuevo === undefined ? actual?.dom : nuevo;
  await chrome.storage.session.set({ actual: { dom: sig || null, desde: now } });
  actualizarBadge(sig);
}

async function actualizarBadge(dom) {
  const { dias = {}, ajustes = AJUSTES } = await chrome.storage.local.get(['dias', 'ajustes']);
  const seg = dom ? dias[hoy()]?.[dom] || 0 : 0;
  chrome.action.setBadgeBackgroundColor({ color: '#2e9e6b' });
  chrome.action.setBadgeText({ text: ajustes.badge && dom && seg >= 60 ? fmtCorto(seg) : '' });
}

async function sitioActivo() {
  const st = await chrome.idle.queryState(((await chrome.storage.local.get('ajustes')).ajustes || AJUSTES).idle);
  if (st !== 'active') return null;
  const w = await chrome.windows.getLastFocused({ populate: false }).catch(() => null);
  if (!w || !w.focused || w.state === 'minimized') return null;
  const [t] = await chrome.tabs.query({ active: true, windowId: w.id });
  return t ? dominio(t.url) : null;
}

const refrescar = async () => flush(await sitioActivo());

chrome.tabs.onActivated.addListener(refrescar);
chrome.tabs.onUpdated.addListener((_id, info, tab) => { if (info.url && tab.active) refrescar(); });
chrome.windows.onFocusChanged.addListener(refrescar);
chrome.idle.onStateChanged.addListener((st) => st === 'active' ? refrescar() : flush(null));
chrome.alarms.onAlarm.addListener(refrescar);

async function init() {
  const { ajustes = AJUSTES } = await chrome.storage.local.get('ajustes');
  chrome.idle.setDetectionInterval(Math.max(15, ajustes.idle));
  chrome.alarms.create('tick', { periodInMinutes: 0.5 });
  refrescar();
}
chrome.runtime.onStartup.addListener(init);
chrome.runtime.onInstalled.addListener(init);
chrome.storage.onChanged.addListener((c) => { if (c.ajustes) init(); });
chrome.runtime.onMessage.addListener((m, _s, r) => { if (m === 'flush') refrescar().then(() => r(true)); return true; });
