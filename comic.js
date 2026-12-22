const DATA_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL0NvbWljX2RhdGEvY29udGVudHMv');
const CODE_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL0NvbWljX2J1aWxkZXIvY29udGVudHMv');
const STORY_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL1N0b3J5X2RhdGEvY29udGVudHMv');
const VSE_BASE = atob('aHR0cHM6Ly9hcGkudnNlZ3B0LnJ1L3YxLw==');
const ZV_BASE = atob('aHR0cHM6Ly96dnVrb2dyYW0uY29tL2luZGV4LnBocD9yPWFwaS8=');

const DEF_VOICES = {
  'АВТОР': { preset: 'Александр', note: 'Рассказчик', sample: '' },
  'НИКОЛАЙ': { preset: 'Дмитрий', note: 'ГГ мужской', sample: '' },
  'НАТА': { preset: 'Алиса', note: 'Женский звонкий', sample: '' },
  'МУЖСКОЙ': { preset: 'Максим', note: 'Эпизодический мужской', sample: '' },
  'ЖЕНСКИЙ': { preset: 'Елена', note: 'Эпизодический женский', sample: '' }
};
const OLD_MAP = { onyx: 'Александр', echo: 'Дмитрий', nova: 'Алиса', ash: 'Максим', shimmer: 'Елена', coral: 'Ольга', sage: 'Татьяна', fable: 'Владимир' };

window.cdb = { texts: [], voices: JSON.parse(JSON.stringify(DEF_VOICES)), music: [] };
window.cdbSha = ''; window.audioChunks = []; window.synthBgBuffer = null; window.storyBooks = [];

function setSt(m, e = false) { const el = document.getElementById('status'); if (el) { el.textContent = m; el.style.color = e ? '#ff5252' : '#4caf50'; } }
function ghHeaders() { return { 'Authorization': 'Bearer ' + (localStorage.getItem('gh_token') || ''), 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' }; }
function b64Enc(s) { return btoa(unescape(encodeURIComponent(s))); }
function b64Dec(s) { return decodeURIComponent(escape(atob(s.replace(/\n/g, '')))); }

async function checkAllBalances() {
  const bar = document.getElementById('balBar'); if (!bar) return;
  let parts = [];
  const k = localStorage.getItem('ai_token') || '';
  if (k) {
    try { const d = await (await fetch(VSE_BASE + 'balance', { headers: { 'Authorization': 'Bearer ' + k } })).json(); if (d?.data?.credits !== undefined) parts.push('VseGPT: ' + Number(d.data.credits).toFixed(2) + ' кр.'); } catch (e) {}
  }
  const em = localStorage.getItem('zv_email') || '', tk = localStorage.getItem('zv_token') || '';
  if (em && tk) {
    try { const fd = new FormData(); fd.append('email', em); fd.append('token', tk); const r = await (await fetch(ZV_BASE + 'balance', { method: 'POST', body: fd })).json(); if (r.balans !== undefined) parts.push('Звукограм: ' + r.balans + ' ток.'); } catch (e) {}
  }
  bar.textContent = parts.length ? parts.join(' | ') : 'Введите ключи во вкладке «Ключ/Код»';
}

async function loadVseModels() {
  const sel = document.getElementById('aiModel'); if (!sel) return;
  const saved = localStorage.getItem('comic_ai_model') || 'x-ai/grok-3-beta';
  try {
    const d = await (await fetch(VSE_BASE + 'models')).json();
    const list = (d?.data || []).map(x => x.id).filter(id => /grok|qwen|deepseek|mistral/i.test(id) && !/mini|nano|free|exp|audio|tts|vision|vl/i.test(id));
    const opts = list.length ? list : ['x-ai/grok-3-beta', 'qwen/qwen-max', 'deepseek/deepseek-chat'];
    sel.innerHTML = opts.map(id => `<option value="${id}">${id}</option>`).join('');
    sel.value = opts.includes(saved) ? saved : opts[0];
  } catch (e) { sel.innerHTML = `<option value="${saved}">${saved}</option>`; }
}

async function loadZvukogramVoices() {
  const sel = document.getElementById('vVoicePreset'); if (!sel) return;
  const baseList = ['Александр', 'Дмитрий', 'Алиса', 'Максим', 'Владимир', 'Елена', 'Татьяна', 'Ольга'];
  let clones = [];
  const em = localStorage.getItem('zv_email') || '', tk = localStorage.getItem('zv_token') || '';
  if (em && tk) {
    try {
      const fd = new FormData(); fd.append('email', em); fd.append('token', tk);
      const r = await (await fetch(ZV_BASE + 'voices', { method: 'POST', body: fd })).json();
      const raw = Array.isArray(r) ? r : (r.voices || r.data || []);
      raw.forEach(v => { const name = typeof v === 'string' ? v : (v.voice || v.name || ''); if (name && !baseList.includes(name)) clones.push(name); });
    } catch (e) {}
  }
  sel.innerHTML = (clones.length ? `<optgroup label="🧬 Мои клоны">${clones.map(c => `<option value="${c}">${c} (Клон)</option>`).join('')}</optgroup>` : '') +
    `<optgroup label="🎙️ Дикторы Звукограм">${baseList.map(v => `<option value="${v}">${v}</option>`).join('')}</optgroup>`;
}

async function saveComicDB() {
  setSt('Сохранение базы...');
  const chk = await fetch(DATA_API + 'comic_db.json?t=' + Date.now(), { headers: ghHeaders() });
  if (chk.ok) window.cdbSha = (await chk.json()).sha;
  const body = { message: 'db', content: b64Enc(JSON.stringify(window.cdb, null, 2)) };
  if (window.cdbSha) body.sha = window.cdbSha;
  const r = await (await fetch(DATA_API + 'comic_db.json', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) })).json();
  if (r.content) { window.cdbSha = r.content.sha; renderAllUI(); setSt('База подключена!'); }
  else setSt('Ошибка GitHub: ' + (r.message || ''), true);
}

async function initComicApp() {
  document.getElementById('ghToken').value = localStorage.getItem('gh_token') || '';
  document.getElementById('aiToken').value = localStorage.getItem('ai_token') || '';
  document.getElementById('zvEmail').value = localStorage.getItem('zv_email') || '';
  document.getElementById('zvToken').value = localStorage.getItem('zv_token') || '';
  await loadVseModels(); await loadZvukogramVoices(); checkAllBalances();
  if (!localStorage.getItem('gh_token')) return setSt('Введите токены во вкладке «Ключ/Код»', true);
  try {
    const res = await fetch(DATA_API + 'comic_db.json?t=' + Date.now(), { headers: ghHeaders() });
    if (res.ok) {
      const m = await res.json(); window.cdbSha = m.sha;
      const p = JSON.parse(b64Dec(m.content));
      window.cdb = { texts: p.texts || [], voices: p.voices || DEF_VOICES, music: p.music || [] };
      let fix = false;
      Object.values(window.cdb.voices).forEach(v => { if (OLD_MAP[v.preset]) { v.preset = OLD_MAP[v.preset]; fix = true; } });
      renderAllUI();
      if (fix) await saveComicDB(); else setSt('Подключено к Comic_data!');
    } else if (res.status === 404) await saveComicDB();
  } catch (e) { setSt('Ошибка базы: ' + e.message, true); }
}

function saveAllCfg() {
  localStorage.setItem('gh_token', document.getElementById('ghToken').value.trim());
  localStorage.setItem('ai_token', document.getElementById('aiToken').value.trim());
  localStorage.setItem('comic_ai_model', document.getElementById('aiModel').value);
  localStorage.setItem('zv_email', document.getElementById('zvEmail').value.trim());
  localStorage.setItem('zv_token', document.getElementById('zvToken').value.trim());
  initComicApp();
}

function renderAllUI() {
  const tSel = document.getElementById('cTextSel');
  if (tSel) { tSel.innerHTML = '<option value="">-- Сохранённые в Comic_data --</option>'; window.cdb.texts.forEach((t, i) => tSel.innerHTML += `<option value="${i}">${t.title}</option>`); }
  const vBox = document.getElementById('vTableBox');
  if (vBox) {
    vBox.innerHTML = Object.entries(window.cdb.voices).map(([r, info]) =>
      `<div class="card" style="padding:8px;"><div class="row" style="justify-content:space-between;"><b>${r} → ${info.preset}</b>` +
      `<button type="button" class="btn-danger" onclick="delVoiceRole('${r}')" style="width:auto;padding:3px 9px;margin:0;font-size:12px;">✕</button></div>` +
      `<small style="color:#aaa;">${info.note || ''}</small></div>`
    ).join('');
  }
  const mSel = document.getElementById('mTrackSel');
  if (mSel) { mSel.innerHTML = '<option value="">-- Без фона --</option><option value="synth">🎹 Сгенерированный фон</option>'; window.cdb.music.forEach((m, i) => mSel.innerHTML += `<option value="${i}">${m.title}</option>`); }
}

async function pasteCodeFromBuf() { try { document.getElementById('codePatchBox').value = await navigator.clipboard.readText(); setSt('Код вставлен!'); } catch (e) { setSt('Вставьте вручную', true); } }
async function appendComicCode() {
  const patch = document.getElementById('codePatchBox').value.trim(); if (!patch) return;
  try { new Function(patch); } catch (e) { return alert('Ошибка JS: ' + e.message); }
  setSt('Обновление...'); const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json();
  const upd = b64Dec(r.content) + '\n\n' + patch; new Function(upd);
  const up = await (await fetch(CODE_API + 'comic.js', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'patch', content: b64Enc(upd), sha: r.sha }) })).json();
  if (up.content) { document.getElementById('codePatchBox').value = ''; new Function(patch)(); setSt('Патч применён!'); }
}
async function downloadFullComicDump() {
  setSt('Выгрузка дампа...');
  const getF = async (f) => { const r = await (await fetch(CODE_API + f + '?t=' + Date.now(), { headers: ghHeaders() })).json(); return r.content ? b64Dec(r.content) : ''; };
  const dump = '=== COMIC BUILDER DUMP ===\nГолоса: ' + JSON.stringify(window.cdb.voices) + '\n\n=== index.html ===\n' + await getF('index.html') + '\n\n=== comic.js ===\n' + await getF('comic.js');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([dump], { type: 'text/plain;charset=utf-8' })); a.download = 'Comic_Dump_' + Date.now() + '.txt'; a.click();
  setSt('Дамп скачан!');
}

initComicApp();
