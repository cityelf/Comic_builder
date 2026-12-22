const DATA_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL0NvbWljX2RhdGEvY29udGVudHMv');
const CODE_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL0NvbWljX2J1aWxkZXIvY29udGVudHMv');
const VSE_BASE = atob('aHR0cHM6Ly9hcGkudnNlZ3B0LnJ1L3YxLw==');
const ZV_BASE = atob('aHR0cHM6Ly96dnVrb2dyYW0uY29tL2luZGV4LnBocD9yPWFwaS8=');

window.cdb = { texts: [], voices: { 'АВТОР': { preset: 'Александр', note: 'Рассказчик' }, 'НИКОЛАЙ': { preset: 'Дмитрий', note: 'ГГ' }, 'НАТА': { preset: 'Алиса', note: 'Женский' }, 'МУЖСКОЙ': { preset: 'Максим', note: 'Мужской' }, 'ЖЕНСКИЙ': { preset: 'Елена', note: 'Женский' } }, music: [] };
window.cdbSha = ''; window.audioChunks = [];

function setSt(m, e = false) { const el = document.getElementById('status'); if (el) { el.textContent = m; el.style.color = e ? '#ff5252' : '#4caf50'; } }
function ghHeaders() { return { 'Authorization': 'Bearer ' + (localStorage.getItem('gh_token') || ''), 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' }; }
function b64Enc(s) { return btoa(unescape(encodeURIComponent(s))); }
function b64Dec(s) { return decodeURIComponent(escape(atob(s.replace(/\n/g, '')))); }

async function checkAllBalances() {
  const bar = document.getElementById('balBar'); if (!bar) return;
  let p = [];
  const k = localStorage.getItem('ai_token') || '', em = localStorage.getItem('zv_email') || '', tk = localStorage.getItem('zv_token') || '';
  if (k) { try { const d = await (await fetch(VSE_BASE + 'balance', { headers: { 'Authorization': 'Bearer ' + k } })).json(); if (d?.data?.credits !== undefined) p.push('VseGPT: ' + Number(d.data.credits).toFixed(2) + ' кр.'); } catch (e) {} }
  if (em && tk) { try { const fd = new FormData(); fd.append('email', em); fd.append('token', tk); const r = await (await fetch(ZV_BASE + 'balance', { method: 'POST', body: fd })).json(); if (r.balans !== undefined) p.push('Звукограм: ' + r.balans + ' ток.'); } catch (e) {} }
  bar.textContent = p.length ? p.join(' | ') : 'Введите ключи в Ключ/Код';
}

async function initComicApp() {
  ['ghToken:gh_token', 'aiToken:ai_token', 'zvEmail:zv_email', 'zvToken:zv_token'].forEach(s => { const [id, k] = s.split(':'); document.getElementById(id).value = localStorage.getItem(k) || ''; });
  const mSel = document.getElementById('aiModel'); if (mSel) mSel.innerHTML = '<option value="x-ai/grok-3-beta">x-ai/grok-3-beta</option>';
  const vSel = document.getElementById('vVoicePreset');
  if (vSel) vSel.innerHTML = ['Александр', 'Дмитрий', 'Алиса', 'Максим', 'Владимир', 'Елена', 'Татьяна', 'Ольга'].map(v => `<option value="${v}">${v}</option>`).join('');
  checkAllBalances();
  if (!localStorage.getItem('gh_token')) return setSt('Введите токены в Ключ/Код', true);
  const res = await fetch(DATA_API + 'comic_db.json?t=' + Date.now(), { headers: ghHeaders() });
  if (res.ok) { const m = await res.json(); window.cdbSha = m.sha; const p = JSON.parse(b64Dec(m.content)); window.cdb = { texts: p.texts || [], voices: p.voices || window.cdb.voices, music: p.music || [] }; renderAllUI(); setSt('Подключено!'); }
}

function saveAllCfg() {
  localStorage.setItem('gh_token', document.getElementById('ghToken').value.trim()); localStorage.setItem('ai_token', document.getElementById('aiToken').value.trim());
  localStorage.setItem('zv_email', document.getElementById('zvEmail').value.trim()); localStorage.setItem('zv_token', document.getElementById('zvToken').value.trim());
  initComicApp();
}

function renderAllUI() {
  const vBox = document.getElementById('vTableBox');
  if (vBox) vBox.innerHTML = Object.entries(window.cdb.voices).map(([r, i]) => `<div class="card" style="padding:8px;"><b>${r} → ${i.preset}</b></div>`).join('');
}

async function pasteCodeFromBuf() { try { document.getElementById('codePatchBox').value = await navigator.clipboard.readText(); setSt('Вставлено!'); } catch (e) {} }
async function appendComicCode() {
  const patch = document.getElementById('codePatchBox').value.trim(); if (!patch) return;
  try { new Function(patch); } catch (e) { return alert('Ошибка JS: ' + e.message); }
  setSt('Запись...'); const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json();
  const upd = b64Dec(r.content) + '\n\n' + patch; new Function(upd);
  const up = await (await fetch(CODE_API + 'comic.js', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'patch', content: b64Enc(upd), sha: r.sha }) })).json();
  if (up.content) { document.getElementById('codePatchBox').value = ''; new Function(patch)(); setSt('Патч применён!'); }
}
initComicApp();
