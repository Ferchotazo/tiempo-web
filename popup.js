const $ = (id) => document.getElementById(id);
const COLORES = ['#6ea8ff', '#ff8a6b', '#5fd38a', '#ffc35a', '#c38bff', '#4fd1d9', '#ff6fae', '#a3d65c', '#7a7f99'];
let periodo = 'hoy', datos = {}, ajustes = { idle: 60, badge: true, limites: {} };

const fecha = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function fmt(s) {
  s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  if (h) return `${h}h ${m}m`; if (m) return `${m}m`; return `${s}s`;
}
function diasDel(p) {
  const n = { hoy: 1, semana: 7, mes: 30 }[p];
  if (!n) return Object.keys(datos);
  return Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return fecha(d); });
}
function sumar(dias) {
  const tot = {};
  for (const d of dias) for (const [k, v] of Object.entries(datos[d] || {})) tot[k] = (tot[k] || 0) + v;
  return Object.entries(tot).sort((a, b) => b[1] - a[1]);
}

function dona(items, total) {
  const c = $('dona'), x = c.getContext('2d'), r = 64, cx = 70, cy = 70;
  x.clearRect(0, 0, 140, 140);
  if (!total) { x.strokeStyle = '#2b2e3a'; x.lineWidth = 18; x.beginPath(); x.arc(cx, cy, r - 9, 0, 7); x.stroke(); return; }
  let a = -Math.PI / 2;
  items.forEach(([, v], i) => {
    const ang = v / total * Math.PI * 2;
    x.strokeStyle = COLORES[i]; x.lineWidth = 18; x.beginPath();
    x.arc(cx, cy, r - 9, a + 0.02, a + ang - 0.02); x.stroke(); a += ang;
  });
}

function pintar() {
  const dias = diasDel(periodo), lista = sumar(dias);
  const total = lista.reduce((s, [, v]) => s + v, 0);
  const top = lista.slice(0, 8); const resto = lista.slice(8).reduce((s, [, v]) => s + v, 0);
  if (resto) top.push(['otros', resto]);
  dona(top, total);
  $('periodo').textContent = { hoy: 'Hoy', semana: 'Últimos 7 días', mes: 'Últimos 30 días', siempre: 'Desde siempre' }[periodo];
  $('total').textContent = fmt(total);
  $('sub').textContent = lista[0] ? `El que más: ${lista[0][0]}` : 'Todavía no hay datos';
  const conDatos = Object.keys(datos).filter(d => Object.keys(datos[d]).length);
  const diasPeriodo = dias.filter(d => datos[d]).length || 1;
  $('prom').textContent = fmt(total / diasPeriodo); $('sitios').textContent = lista.length; $('dias').textContent = conDatos.length;
  const max = lista[0]?.[1] || 1;
  $('lista').innerHTML = lista.slice(0, 60).map(([k, v], i) => `
    <div class="sitio"><span class="dot" style="background:${COLORES[Math.min(i, 8)]}"></span><span class="nombre">${k}</span><span class="muted">${fmt(v)} · ${Math.round(v / total * 100)}%</span>
    <div class="barra"><i style="width:${v / max * 100}%;background:${COLORES[Math.min(i, 8)]}"></i></div></div>`).join('') || '<span class="muted">Navegá un rato y volvé 🙂</span>';
}

function pintarAjustes() {
  $('badge').checked = ajustes.badge; $('idle').value = ajustes.idle;
  $('limites').innerHTML = Object.entries(ajustes.limites || {}).map(([d, m]) => `<div class="row" style="padding:3px 0"><span>${d}</span><span>${m} min <button data-del="${d}">✕</button></span></div>`).join('') || '<span class="muted small">No tenés límites puestos</span>';
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { delete ajustes.limites[b.dataset.del]; guardarAjustes(); });
}
async function guardarAjustes() { await chrome.storage.local.set({ ajustes }); pintarAjustes(); }

$('tabs').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
  const aj = b.dataset.p === 'ajustes';
  $('vista').hidden = aj; $('ajustes').hidden = !aj;
  if (aj) pintarAjustes(); else { periodo = b.dataset.p; pintar(); }
};
$('badge').onchange = (e) => { ajustes.badge = e.target.checked; guardarAjustes(); };
$('idle').onchange = (e) => { ajustes.idle = Math.max(15, +e.target.value || 60); guardarAjustes(); };
$('limAdd').onclick = () => {
  const d = $('limDom').value.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0], m = +$('limMin').value;
  if (!d || !m) return; ajustes.limites = ajustes.limites || {}; ajustes.limites[d] = m;
  $('limDom').value = ''; $('limMin').value = ''; guardarAjustes();
};

const bajar = (nombre, contenido, tipo) => { const a = document.createElement('a'); a.href = typeof contenido === 'string' && contenido.startsWith('data:') ? contenido : URL.createObjectURL(new Blob([contenido], { type: tipo })); a.download = nombre; a.click(); };
$('csv').onclick = () => {
  const filas = [['fecha', 'sitio', 'segundos']];
  for (const d of Object.keys(datos).sort()) for (const [k, v] of Object.entries(datos[d])) filas.push([d, k, Math.round(v)]);
  bajar('tiempo-en-la-web.csv', filas.map(f => f.join(',')).join('\n'), 'text/csv');
};
$('img').onclick = () => {
  const c = document.createElement('canvas'), x = c.getContext('2d'); const lista = sumar(diasDel(periodo)).slice(0, 8);
  c.width = 600; c.height = 200 + lista.length * 34; x.fillStyle = '#17181f'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage($('dona'), 30, 30); x.fillStyle = '#e9e9f0'; x.font = 'bold 26px system-ui'; x.fillText($('total').textContent, 200, 95);
  x.font = '16px system-ui'; x.fillStyle = '#9799a8'; x.fillText($('periodo').textContent, 200, 65);
  lista.forEach(([k, v], i) => { x.fillStyle = COLORES[i]; x.fillRect(30, 195 + i * 34, 14, 14); x.fillStyle = '#e9e9f0'; x.fillText(`${k}  —  ${fmt(v)}`, 56, 208 + i * 34); });
  bajar('mi-tiempo.png', c.toDataURL('image/png'));
};
$('backup').onclick = async () => bajar('tiempo-en-la-web-copia.json', JSON.stringify(await chrome.storage.local.get(null)), 'application/json');
$('restaurar').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  try { const j = JSON.parse(await e.target.files[0].text()); if (!j.dias) throw 0; await chrome.storage.local.set(j); location.reload(); }
  catch { alert('Ese archivo no es una copia válida.'); }
};
$('borrar').onclick = async () => { if (confirm('¿Seguro? Se borra todo el historial.')) { await chrome.storage.local.set({ dias: {} }); location.reload(); } };

(async () => {
  await chrome.runtime.sendMessage('flush').catch(() => {});
  const st = await chrome.storage.local.get({ dias: {}, ajustes });
  datos = st.dias; ajustes = { ...ajustes, ...st.ajustes };
  pintar();
})();
