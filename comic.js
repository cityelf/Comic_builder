Вот очищенный от дублей и полностью рабочий файл `comic.js`:

```javascript
const DATA_API = 'https://' + 'api.github' + '.com/repos/cityelf/Comic_data/contents/';
const CODE_API = 'https://' + 'api.github' + '.com/repos/cityelf/Comic_builder/contents/';
const VSE_BASE = 'https://' + 'api.vsegpt' + '.ru/v1/';

window.cdb = { 
  texts: [], 
  voices: { 
    'АВТОР': { preset: 'onyx', note: 'Рассказчик', sample: '' }, 
    'НИКОЛАЙ': { preset: 'echo', note: 'ГГ мужской', sample: '' }, 
    'НАТА': { preset: 'nova', note: 'Женский звонкий', sample: '' }, 
    'МУЖСКОЙ': { preset: 'ash', note: 'Эпизодический мужской', sample: '' }, 
    'ЖЕНСКИЙ': { preset: 'shimmer', note: 'Эпизодический женский', sample: '' } 
  }, 
  music: [] 
};
window.cdbSha = ''; 
window.audioChunks = []; 
window.synthBgBuffer = null;

function setSt(m, e = false) { 
  const el = document.getElementById('status'); 
  if (el) { 
    el.textContent = m; 
    el.style.color = e ? '#ff5252' : '#4caf50'; 
  } 
}

function ghHeaders() { 
  const t = localStorage.getItem('gh_token') || document.getElementById('ghToken')?.value.trim() || ''; 
  return { 
    'Authorization': 'Bearer ' + t, 
    'Accept': 'application/vnd.github+json', 
    'Content-Type': 'application/json' 
  }; 
}

function b64Enc(s) { return btoa(unescape(encodeURIComponent(s))); }
function b64Dec(s) { return decodeURIComponent(escape(atob(s.replace(/\n/g, '')))); }

async function checkVseBalance() {
  const k = localStorage.getItem('ai_token') || document.getElementById('aiToken')?.value.trim() || '';
  const b = document.getElementById('balBar');
  if (!k || !b) return;
  try { 
    const d = await (await fetch(VSE_BASE + 'balance', { headers: { 'Authorization': 'Bearer ' + k } })).json(); 
    if (d?.data?.credits !== undefined) b.textContent = 'Баланс VseGPT: ' + Number(d.data.credits).toFixed(2) + ' кр.'; 
  } catch (e) {}
}

async function saveComicDB() {
  setSt('Сохранение базы...');
  const body = { message: 'db', content: b64Enc(JSON.stringify(window.cdb, null, 2)) }; 
  if (window.cdbSha) body.sha = window.cdbSha;
  const r = await (await fetch(DATA_API + 'comic_db.json', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) })).json();
  if (r.content) { 
    window.cdbSha = r.content.sha; 
    renderAllUI(); 
    setSt('База обновлена!'); 
  } else setSt('Ошибка GitHub: ' + (r.message || ''), true);
}

async function initComicApp() {
  document.getElementById('ghToken').value = localStorage.getItem('gh_token') || '';
  document.getElementById('aiToken').value = localStorage.getItem('ai_token') || '';
  document.getElementById('aiModel').value = localStorage.getItem('comic_ai_model') || 'x-ai/grok-4.6';
  document.getElementById('ttsModel').value = localStorage.getItem('comic_tts_model') || 'tts-1-hd';
  checkVseBalance();
  if (!localStorage.getItem('gh_token')) return setSt('Введите токены во вкладке «Ключ/Код»', true);
  try {
    const res = await fetch(DATA_API + 'comic_db.json?t=' + Date.now(), { headers: ghHeaders() });
    if (res.ok) { 
      const m = await res.json(); 
      window.cdbSha = m.sha; 
      const p = JSON.parse(b64Dec(m.content)); 
      window.cdb = { texts: p.texts || [], voices: p.voices || window.cdb.voices, music: p.music || [] }; 
      renderAllUI(); 
      setSt('Подключено к Comic_data!'); 
    }
    else if (res.status === 404) await saveComicDB();
  } catch (e) { setSt('Ошибка базы: ' + e.message, true); }
}

function saveComicCfg() {
  localStorage.setItem('gh_token', document.getElementById('ghToken').value.trim()); 
  localStorage.setItem('ai_token', document.getElementById('aiToken').value.trim());
  localStorage.setItem('comic_ai_model', document.getElementById('aiModel').value.trim()); 
  localStorage.setItem('comic_tts_model', document.getElementById('ttsModel').value.trim());
  initComicApp();
}

function renderAllUI() {
  const tSel = document.getElementById('cTextSel'); 
  if (tSel) { 
    tSel.innerHTML = '<option value="">-- Тексты в сейфе --</option>'; 
    window.cdb.texts.forEach((t, i) => tSel.innerHTML += '<option value="' + i + '">' + t.title + '</option>'); 
  }
  const vBox = document.getElementById('vTableBox'); 
  if (vBox) vBox.innerHTML = Object.entries(window.cdb.voices).map(([r, info]) => 
    '<div class="card" style="padding:8px;"><div class="row" style="justify-content:space-between;"><b>' + r + ' (' + info.preset + ')</b><button type="button" class="btn-danger" onclick="delVoiceRole(\'' + r + '\')" style="width:auto;padding:3px 9px;margin:0;font-size:12px;">✕</button></div><small style="color:#aaa;">' + (info.note || '') + '</small>' + 
    (info.sample ? '<button type="button" onclick="playVaultSample(\'' + info.sample + '\')" style="padding:5px;font-size:12px;margin-top:4px;">▶️ Послушать образец</button>' : '') + '</div>'
  ).join('');
  const mSel = document.getElementById('mTrackSel'); 
  if (mSel) { 
    mSel.innerHTML = '<option value="">-- Без фона --</option><option value="synth">🎹 Сгенерированный фон</option>'; 
    window.cdb.music.forEach((m, i) => mSel.innerHTML += '<option value="' + i + '">' + m.title + '</option>'); 
  }
}

async function pasteCodeFromBuf() { 
  try { 
    document.getElementById('codePatchBox').value = await navigator.clipboard.readText(); 
    setSt('Код вставлен!'); 
  } catch (e) { setSt('Вставьте вручную', true); } 
}

async function copyFullCodeToBuf() { 
  setSt('Выгрузка comic.js...'); 
  const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json(); 
  if (r.content) { 
    await navigator.clipboard.writeText(b64Dec(r.content)); 
    setSt('Весь comic.js в буфере!'); 
  } 
}

async function appendComicCode() {
  const patch = document.getElementById('codePatchBox').value.trim(); 
  if (!patch) return;
  try { new Function(patch); } catch (e) { return alert('Ошибка JS: ' + e.message); }
  setSt('Обновление comic.js...'); 
  const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json();
  if (!r.content) return setSt('Файл не найден', true);
  const upd = b64Dec(r.content) + '\n\n' + patch; 
  new Function(upd);
  const up = await (await fetch(CODE_API + 'comic.js', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'patch', content: b64Enc(upd), sha: r.sha }) })).json();
  if (up.content) { 
    document.getElementById('codePatchBox').value = ''; 
    setSt('Код обновлён! Обнови страницу.'); 
  }
}

function parseEditorToChunks() {
  const lines = document.getElementById('cEditor').value.split('\n').map(l => l.trim()).filter(Boolean);
  window.audioChunks = lines.map((line, idx) => {
    const m = line.match(/^\[([^|\]]+)(?:\|([^\]]+))?\]:\s*(.+)$/);
    return { idx, role: m ? m[1].trim().toUpperCase() : 'АВТОР', emotion: m && m[2] ? m[2].trim() : '', text: m ? m[3].trim() : line, blob: null, url: '' };
  });
  renderChunksList(); 
  setSt('Кусков: ' + window.audioChunks.length);
}

function renderChunksList() {
  const box = document.getElementById('sChunksList'); 
  if (!box) return;
  box.innerHTML = window.audioChunks.map((c, i) =>
    '<div class="card" style="padding:7px;margin-top:6px;"><div style="font-size:12px;color:#90caf9;"><b>#' + (i + 1) + ' [' + c.role + (c.emotion ? ' | ' + c.emotion : '') + ']</b></div>' +
    '<div style="font-size:13px;margin:4px 0;">' + c.text + '</div><div class="row">' +
    '<button type="button" onclick="synthOneChunk(' + i + ')" style="padding:6px;font-size:12px;margin:0;">🎙️ Озвучить</button>' +
    (c.url ? '<a href="' + c.url + '" download="part_' + (i + 1) + '_' + c.role + '.mp3" style="flex:1;"><button type="button" style="padding:6px;font-size:12px;margin:0;">💾 Скачать</button></a>' : '') +
    '</div>' + (c.url ? '<audio controls src="' + c.url + '" style="width:100%;height:32px;margin-top:6px;"></audio>' : '') + '</div>'
  ).join('');
}

async function synthOneChunk(i) {
  const email = localStorage.getItem('zv_email') || '';
  const token = localStorage.getItem('zv_token') || '';
  const c = window.audioChunks[i];
  if (!email || !token) return alert('Впишите Email и токен Звукограма во вкладке «Ключ/Код»');
  if (!c) return;
  const v = window.cdb.voices[c.role] || window.cdb.voices['АВТОР'] || { preset: 'Александер' };
  const voiceName = v.preset === 'CUSTOM_CLONE' ? (v.note || 'Александер').trim() : v.preset;
  setSt('Озвучка Звукограм #' + (i + 1) + ' (' + c.role + ' → ' + voiceName + ')...');
  try {
    const fd = new FormData();
    fd.append('email', email);
    fd.append('token', token);
    fd.append('voice', voiceName);
    fd.append('text', c.text);
    fd.append('format', 'mp3');
    const r = await (await fetch('https://zvukogram.com/index.php?r=api/text', { method: 'POST', body: fd })).json();
    if (r.status === 1 && r.file) {
      const audioRes = await fetch(r.file);
      c.blob = await audioRes.blob();
      c.url = URL.createObjectURL(c.blob);
      checkZvBalance();
      renderChunksList();
      setSt('Кусок #' + (i + 1) + ' озвучен! (Остаток: ' + r.balans + ')');
    } else {
      throw new Error(r.error || 'Ошибка API Звукограм');
    }
  } catch (e) { setSt('Ошибка Звукограм: ' + e.message, true); }
}

async function synthAllChunks() {
  if (!window.audioChunks.length) parseEditorToChunks();
  for (let i = 0; i < window.audioChunks.length; i++) if (!window.audioChunks[i].blob) await synthOneChunk(i);
  setSt('Вся озвучка готова!');
}

async function uploadBgMusic(inp) {
  const f = inp.files[0]; 
  if (!f) return;
  setSt('Загрузка музыки...');
  const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(f); });
  const fName = 'music/bg_' + Date.now() + '.mp3';
  const r = await (await fetch(DATA_API + fName, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'bg', content: b64 }) })).json();
  if (r.content) { window.cdb.music.push({ title: f.name, file: fName }); await saveComicDB(); }
}

function generateAmbientTrack() {
  const desc = document.getElementById('mSynthPrompt').value.trim().toLowerCase();
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), sr = ctx.sampleRate, len = sr * 15, buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const dark = /тревог|страх|ночь|бой|мрак|стикс/.test(desc), rain = /дожд|ветер|шум|улиц/.test(desc);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const base = dark ? Math.sin(2 * Math.PI * 55 * t) * 0.3 + Math.sin(2 * Math.PI * 82.4 * t) * 0.2 : Math.sin(2 * Math.PI * 130.8 * t) * 0.2 + Math.sin(2 * Math.PI * 196 * t) * 0.15;
    d[i] = (base + (rain ? (Math.random() * 2 - 1) * 0.12 : 0)) * 0.4;
  }
  window.synthBgBuffer = buf; 
  document.getElementById('mTrackSel').value = 'synth'; 
  setSt('Фон создан!');
}

async function exportMergedAudio() {
  const ready = window.audioChunks.filter(c => c.blob);
  if (!ready.length) return alert('Сначала озвучьте хотя бы один кусок');
  setSt('Склейка сцены...');
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), decoded = [];
  for (const c of ready) decoded.push(await ctx.decodeAudioData(await c.blob.arrayBuffer()));
  const totalLen = decoded.reduce((s, b) => s + b.length, 0), sr = decoded[0].sampleRate, outBuf = ctx.createBuffer(1, totalLen, sr), outData = outBuf.getChannelData(0);
  let off = 0;
  for (const b of decoded) { outData.set(b.getChannelData(0), off); off += b.length; }
  const mSel = document.getElementById('mTrackSel').value, vol = Math.max(0, Math.min(100, Number(document.getElementById('mVol').value) || 15)) / 100;
  let bgBuf = mSel === 'synth' ? window.synthBgBuffer : null;
  if (!bgBuf && mSel !== '' && window.cdb.music[mSel]) {
    const m = await (await fetch(DATA_API + window.cdb.music[mSel].file, { headers: ghHeaders() })).json();
    if (m.content) bgBuf = await ctx.decodeAudioData(Uint8Array.from(atob(m.content.replace(/\n/g, '')), x => x.charCodeAt(0)).buffer);
  }
  if (bgBuf) { const bg = bgBuf.getChannelData(0); for (let i = 0; i < totalLen; i++) outData[i] = Math.max(-1, Math.min(1, outData[i] + bg[i % bg.length] * vol)); }
  const len = outBuf.length * 2 + 44, ab = new ArrayBuffer(len), v = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, len - 8, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setU
