const DATA_API = 'https://' + 'api.github' + '.com/repos/cityelf/Comic_data/contents/';
const CODE_API = 'https://' + 'api.github' + '.com/repos/cityelf/Comic_builder/contents/';
const VSE_BASE = 'https://' + 'api.vsegpt' + '.ru/v1/';

window.cdb = { texts: [], voices: { 'АВТОР': { preset: 'onyx', note: 'Рассказчик', sample: '' }, 'НИКОЛАЙ': { preset: 'echo', note: 'ГГ мужской', sample: '' }, 'НАТА': { preset: 'nova', note: 'Женский звонкий', sample: '' }, 'МУЖСКОЙ': { preset: 'ash', note: 'Эпизодический мужской', sample: '' }, 'ЖЕНСКИЙ': { preset: 'shimmer', note: 'Эпизодический женский', sample: '' } }, music: [] };
window.cdbSha = ''; window.audioChunks = []; window.synthBgBuffer = null;

function setSt(m, e = false) { const el = document.getElementById('status'); if (el) { el.textContent = m; el.style.color = e ? '#ff5252' : '#4caf50'; } }
function ghHeaders() { const t = localStorage.getItem('gh_token') || document.getElementById('ghToken')?.value.trim() || ''; return { 'Authorization': 'Bearer ' + t, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' }; }
function b64Enc(s) { return btoa(unescape(encodeURIComponent(s))); }
function b64Dec(s) { return decodeURIComponent(escape(atob(s.replace(/\n/g, '')))); }

async function checkVseBalance() {
  const k = localStorage.getItem('ai_token') || document.getElementById('aiToken')?.value.trim() || '', b = document.getElementById('balBar');
  if (!k || !b) return;
  try { const d = await (await fetch(VSE_BASE + 'balance', { headers: { 'Authorization': 'Bearer ' + k } })).json(); if (d?.data?.credits !== undefined) b.textContent = 'Баланс VseGPT: ' + Number(d.data.credits).toFixed(2) + ' кр.'; } catch (e) {}
}

async function saveComicDB() {
  setSt('Сохранение базы...');
  const body = { message: 'db', content: b64Enc(JSON.stringify(window.cdb, null, 2)) }; if (window.cdbSha) body.sha = window.cdbSha;
  const r = await (await fetch(DATA_API + 'comic_db.json', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) })).json();
  if (r.content) { window.cdbSha = r.content.sha; renderAllUI(); setSt('База обновлена!'); } else setSt('Ошибка GitHub: ' + (r.message || ''), true);
}

async function initComicApp() {
  document.getElementById('ghToken').value = localStorage.getItem('gh_token') || '';
  document.getElementById('aiToken').value = localStorage.getItem('ai_token') || '';
  document.getElementById('aiModel').value = localStorage.getItem('comic_ai_model') || 'x-ai/grok-3-beta';
  document.getElementById('ttsModel').value = localStorage.getItem('comic_tts_model') || 'tts-1-hd';
  checkVseBalance();
  if (!localStorage.getItem('gh_token')) return setSt('Введите токены во вкладке «Ключ/Код»', true);
  try {
    const res = await fetch(DATA_API + 'comic_db.json?t=' + Date.now(), { headers: ghHeaders() });
    if (res.ok) { const m = await res.json(); window.cdbSha = m.sha; const p = JSON.parse(b64Dec(m.content)); window.cdb = { texts: p.texts || [], voices: p.voices || window.cdb.voices, music: p.music || [] }; renderAllUI(); setSt('Подключено к Comic_data!'); }
    else if (res.status === 404) await saveComicDB();
  } catch (e) { setSt('Ошибка базы: ' + e.message, true); }
}

function saveComicCfg() {
  localStorage.setItem('gh_token', document.getElementById('ghToken').value.trim()); localStorage.setItem('ai_token', document.getElementById('aiToken').value.trim());
  localStorage.setItem('comic_ai_model', document.getElementById('aiModel').value.trim()); localStorage.setItem('comic_tts_model', document.getElementById('ttsModel').value.trim());
  initComicApp();
}

function renderAllUI() {
  const tSel = document.getElementById('cTextSel'); if (tSel) { tSel.innerHTML = '<option value="">-- Тексты в сейфе --</option>'; window.cdb.texts.forEach((t, i) => tSel.innerHTML += '<option value="' + i + '">' + t.title + '</option>'); }
  const vBox = document.getElementById('vTableBox'); if (vBox) vBox.innerHTML = Object.entries(window.cdb.voices).map(([r, info]) => '<div class="card" style="padding:8px;"><div class="row" style="justify-content:space-between;"><b>' + r + ' (' + info.preset + ')</b><button type="button" class="btn-danger" onclick="delVoiceRole(\'' + r + '\')" style="width:auto;padding:3px 9px;margin:0;font-size:12px;">✕</button></div><small style="color:#aaa;">' + (info.note || '') + '</small>' + (info.sample ? '<button type="button" onclick="playVaultSample(\'' + info.sample + '\')" style="padding:5px;font-size:12px;margin-top:4px;">▶️ Послушать образец</button>' : '') + '</div>').join('');
  const mSel = document.getElementById('mTrackSel'); if (mSel) { mSel.innerHTML = '<option value="">-- Без фона --</option><option value="synth">🎹 Сгенерированный фон</option>'; window.cdb.music.forEach((m, i) => mSel.innerHTML += '<option value="' + i + '">' + m.title + '</option>'); }
}

async function pasteCodeFromBuf() { try { document.getElementById('codePatchBox').value = await navigator.clipboard.readText(); setSt('Код вставлен!'); } catch (e) { setSt('Вставьте вручную', true); } }
async function copyFullCodeToBuf() { setSt('Выгрузка comic.js...'); const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json(); if (r.content) { await navigator.clipboard.writeText(b64Dec(r.content)); setSt('Весь comic.js в буфере!'); } }
async function appendComicCode() {
  const patch = document.getElementById('codePatchBox').value.trim(); if (!patch) return;
  try { new Function(patch); } catch (e) { return alert('Ошибка JS: ' + e.message); }
  setSt('Обновление comic.js...'); const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json();
  if (!r.content) return setSt('Файл не найден', true);
  const upd = b64Dec(r.content) + '\n\n' + patch; new Function(upd);
  const up = await (await fetch(CODE_API + 'comic.js', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'patch', content: b64Enc(upd), sha: r.sha }) })).json();
  if (up.content) { document.getElementById('codePatchBox').value = ''; setSt('Код обновлён! Обнови страницу.'); }
}

initComicApp();
