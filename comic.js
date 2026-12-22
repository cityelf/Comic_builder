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


function parseEditorToChunks() {
  const lines = document.getElementById('cEditor').value.split('\n').map(l => l.trim()).filter(Boolean);
  window.audioChunks = lines.map((line, idx) => {
    const m = line.match(/^\[([^|\]]+)(?:\|([^\]]+))?\]:\s*(.+)$/);
    return { idx, role: m ? m[1].trim().toUpperCase() : 'АВТОР', emotion: m && m[2] ? m[2].trim() : '', text: m ? m[3].trim() : line, blob: null, url: '' };
  });
  renderChunksList(); setSt('Кусков: ' + window.audioChunks.length);
}
function renderChunksList() {
  const box = document.getElementById('sChunksList'); if (!box) return;
  box.innerHTML = window.audioChunks.map((c, i) =>
    '<div class="card" style="padding:7px;margin-top:6px;"><div style="font-size:12px;color:#90caf9;"><b>#' + (i + 1) + ' [' + c.role + (c.emotion ? ' | ' + c.emotion : '') + ']</b></div>' +
    '<div style="font-size:13px;margin:4px 0;">' + c.text + '</div><div class="row">' +
    '<button type="button" onclick="synthOneChunk(' + i + ')" style="padding:6px;font-size:12px;margin:0;">🎙️ Озвучить</button>' +
    (c.url ? '<a href="' + c.url + '" download="part_' + (i + 1) + '_' + c.role + '.mp3" style="flex:1;"><button type="button" style="padding:6px;font-size:12px;margin:0;">💾 Скачать</button></a>' : '') +
    '</div>' + (c.url ? '<audio controls src="' + c.url + '" style="width:100%;height:32px;margin-top:6px;"></audio>' : '') + '</div>'
  ).join('');
}
async function synthOneChunk(i) {
  const k = localStorage.getItem('ai_token') || '', c = window.audioChunks[i];
  if (!k || !c) return alert('Нет ключа VseGPT');
  const v = window.cdb.voices[c.role] || window.cdb.voices['АВТОР'] || { preset: 'onyx' };
  setSt('Озвучка #' + (i + 1) + ' (' + c.role + ')...');
  try {
    const r = await fetch(VSE_BASE + 'audio/speech', { method: 'POST', headers: { 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: document.getElementById('ttsModel').value.trim(), voice: v.preset, input: c.text.replace(/\+/g, ''), response_format: 'mp3' }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    c.blob = await r.blob(); c.url = URL.createObjectURL(c.blob);
    checkVseBalance(); renderChunksList(); setSt('Кусок #' + (i + 1) + ' готов!');
  } catch (e) { setSt('Ошибка TTS: ' + e.message, true); }
}
async function synthAllChunks() {
  if (!window.audioChunks.length) parseEditorToChunks();
  for (let i = 0; i < window.audioChunks.length; i++) if (!window.audioChunks[i].blob) await synthOneChunk(i);
  setSt('Вся озвучка готова!');
}
async function uploadBgMusic(inp) {
  const f = inp.files[0]; if (!f) return;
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
  window.synthBgBuffer = buf; document.getElementById('mTrackSel').value = 'synth'; setSt('Фон создан!');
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
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, outBuf.length * 2, true);
  for (let i = 0, p = 44; i < outData.length; i++, p += 2) { const s = Math.max(-1, Math.min(1, outData[i])); v.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ab], { type: 'audio/wav' })); a.download = 'comic_scene_' + Date.now().toString().slice(-5) + '.wav'; a.click();
  setSt('Файл сцены скачан!');
}

(() => {
  const cfgCards = document.querySelectorAll('#cfg .card');
  const target = cfgCards[cfgCards.length - 1];
  if (!target || document.getElementById('btnDumpArch')) return;

  target.insertAdjacentHTML('beforeend',
    '<div class="row" style="margin-top:4px;">' +
    '<button type="button" id="btnDumpArch" onclick="exportProjectPassport(false)" style="background:#90caf9;color:#0d1b2a;border-color:#64b5f6;">🧠 Паспорт в буфер</button>' +
    '<button type="button" onclick="exportProjectPassport(true)" style="background:#90caf9;color:#0d1b2a;border-color:#64b5f6;">💾 Паспорт .txt</button>' +
    '</div>'
  );

  window.exportProjectPassport = async (asFile) => {
    setSt('Сборка паспорта проекта...');
    let jsInfo = '';
    try {
      const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json();
      if (r.content) {
        const code = b64Dec(r.content);
        const fns = (code.match(/(?:async\s+)?function\s+([a-zA-Z0-9_]+)/g) || []).map(s => s.replace(/^(?:async\s+)?function\s+/, ''));
        jsInfo = 'Размер comic.js: ' + code.length + ' симв. (' + code.split('\n').length + ' строк)\nФункции: ' + fns.join(', ');
      }
    } catch (e) {}

    const roles = Object.entries(window.cdb.voices || {}).map(([r, v]) => '- ' + r + ': preset=' + v.preset + (v.note ? ' (' + v.note + ')' : '') + (v.sample ? ' [sample: ' + v.sample + ']' : '')).join('\n');
    const texts = (window.cdb.texts || []).map(t => '- ' + t.title + ' (' + t.file + ')').join('\n') || '- нет';
    const music = (window.cdb.music || []).map(m => '- ' + m.title + ' (' + m.file + ')').join('\n') || '- нет';

    const passport = [
      '=== ПАСПОРТ ПРОЕКТА COMIC BUILDER AI ===',
      'Дата снимка: ' + new Date().toLocaleString('ru-RU'),
      'Сайт: https://github.io',
      'Код: https://github.com (файлы: index.html, comic.js)',
      'Сейф: https://github.com (приватный; папки: texts/, voices/, music/, файл comic_db.json)',
      'API: VseGPT (ключ localStorage.ai_token, GitHub токен localStorage.gh_token)',
      'Модель ИИ: ' + (localStorage.getItem('comic_ai_model') || 'x-ai/grok-3-beta'),
      'Модель TTS: ' + (localStorage.getItem('comic_tts_model') || 'tts-1-hd'),
      '',
      '--- СТРУКТУРА КОДА ---',
      jsInfo,
      'Вкладки index.html: txt (Текст), vox (Голоса), snd (Озвучка), cfg (Ключ/Код)',
      'Патчинг: дописывание JS в конец comic.js через appendComicCode()',
      '',
      '--- ТАБЛИЦА ГОЛОСОВ (cdb.voices) ---',
      roles,
      '',
      '--- ТЕКСТЫ В СЕЙФЕ (cdb.texts) ---',
      texts,
      '',
      '--- МУЗЫКА В СЕЙФЕ (cdb.music) ---',
      music,
      '',
      '--- ПРАВИЛА ДЛЯ ИИ ---',
      '1. Не предлагать лишних инициатив без запроса.',
      '2. Выдавать код только маленькими патчами в 1 блоке для кнопки appendComicCode().',
      '3. Общий с основным проектом (Story_builder) только баланс VseGPT; промпты из Story_data брать только по запросу в режиме чтения.'
    ].join('\n');

    if (asFile) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([passport], { type: 'text/plain;charset=utf-8' }));
      a.download = 'comic_builder_passport_' + new Date().toISOString().slice(0, 10) + '.txt';
      a.click();
      setSt('Файл паспорта скачан!');
    } else {
      await navigator.clipboard.writeText(passport);
      setSt('Паспорт проекта скопирован в буфер!');
    }
  };
})();

(() => {
  const ZV_API = 'https://' + 'zvukogram' + '.com/index.php?r=api/';
  const cfgCards = document.querySelectorAll('#cfg .card');
  if (cfgCards[0] && !document.getElementById('zvEmail')) {
    cfgCards[0].insertAdjacentHTML('beforeend',
      '<hr style="border-color:#333;margin:10px 0;">' +
      '<span class="lbl">Email от Звукограм:</span>' +
      '<input id="zvEmail" placeholder="твой@gmail.com">' +
      '<span class="lbl">API-токен Звукограм:</span>' +
      '<input id="zvToken" type="password">' +
      '<button type="button" onclick="saveZvukogramCfg()" style="background:#90caf9;color:#0d1b2a;border-color:#64b5f6;">💾 Сохранить ключи Звукограм</button>'
    );
  }

  document.getElementById('zvEmail').value = localStorage.getItem('zv_email') || '';
  document.getElementById('zvToken').value = localStorage.getItem('zv_token') || '';

  window.saveZvukogramCfg = () => {
    localStorage.setItem('zv_email', document.getElementById('zvEmail').value.trim());
    localStorage.setItem('zv_token', document.getElementById('zvToken').value.trim());
    checkZvBalance();
    setSt('Ключи Звукограм сохранены!');
  };

  window.checkZvBalance = async () => {
    const email = localStorage.getItem('zv_email') || '';
    const token = localStorage.getItem('zv_token') || '';
    const bar = document.getElementById('balBar');
    if (!email || !token || !bar) return;
    try {
      const fd = new FormData();
      fd.append('email', email);
      fd.append('token', token);
      const r = await (await fetch(ZV_API + 'balance', { method: 'POST', body: fd })).json();
      if (r.balans !== undefined) {
        const cur = bar.textContent.split('|')[0].trim();
        bar.textContent = cur + ' | Звукограм: ' + r.balans + ' ток.';
      }
    } catch (e) {}
  };

  const vSel = document.getElementById('vVoicePreset');
  if (vSel) {
    vSel.innerHTML = [
      '<optgroup label="Русские голоса Звукограм (PRO / HD)">',
      '<option value="Александер">Александр (Глубокий баритон — Автор)</option>',
      '<option value="Дмитрий">Дмитрий (Живой мужской — Николай)</option>',
      '<option value="Алиса">Алиса (Звонкий женский — Ната)</option>',
      '<option value="Максим">Максим (Молодой мужской)</option>',
      '<option value="Владимир">Владимир (Взрослый солидный)</option>',
      '<option value="Елена">Елена (Мягкий женский)</option>',
      '<option value="Татьяна">Татьяна (Взрослый женский)</option>',
      '<option value="Ольга">Ольга (Эмоциональный женский)</option>',
      '</optgroup>',
      '<optgroup label="Свой клон голоса (впиши имя клона в поле ниже)">',
      '<option value="CUSTOM_CLONE">🧬 Использовать имя клона из поля «Характер/ID»</option>',
      '</optgroup>'
    ].join('');
  }

  window.synthOneChunk = async (i) => {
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
      const r = await (await fetch(ZV_API + 'text', { method: 'POST', body: fd })).json();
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
  };

  setTimeout(checkZvBalance, 1000);
})();

(() => {
  const voxCards = document.querySelectorAll('#vox .card');
  if (!voxCards[0] || document.getElementById('micTestBox')) return;

  voxCards[0].insertAdjacentHTML('beforebegin',
    '<div class="card" id="micTestBox" style="border-color:#1976d2;">' +
    '<span class="lbl">🎙️ Проверка микрофона и акустики (перед клонированием):</span>' +
    '<div class="row">' +
    '<button type="button" id="btnRecStart" onclick="startMicCheck()" style="background:#90caf9;color:#0d1b2a;border-color:#64b5f6;">🔴 Записать 15–45 сек</button>' +
    '<button type="button" id="btnRecStop" onclick="stopMicCheck()" class="btn-danger" style="display:none;">⏹️ Стоп и анализ</button>' +
    '</div>' +
    '<span class="lbl">Или проверь уже готовый файл образца:</span>' +
    '<input type="file" id="chkSampleFile" accept="audio/*" onchange="analyzeAudioFile(this.files[0])">' +
    '<div id="micReport" style="font-size:12px;margin-top:6px;"></div>' +
    '</div>'
  );

  let mediaRec = null, recChunks = [], recTimer = null, recSec = 0;
  window._lastCheckedBlob = null;

  window.startMicCheck = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      recChunks = []; recSec = 0;
      mediaRec = new MediaRecorder(stream);
      mediaRec.ondataavailable = e => { if (e.data.size) recChunks.push(e.data); };
      mediaRec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(recChunks, { type: 'audio/webm' });
        window.analyzeAudioFile(blob);
      };
      mediaRec.start();
      document.getElementById('btnRecStart').style.display = 'none';
      document.getElementById('btnRecStop').style.display = 'block';
      recTimer = setInterval(() => {
        recSec++;
        document.getElementById('btnRecStop').textContent = '⏹️ Стоп (' + recSec + ' / 60 сек)';
        if (recSec >= 58) window.stopMicCheck();
      }, 1000);
    } catch (e) { alert('Нет доступа к микрофону: ' + e.message); }
  };

  window.stopMicCheck = () => {
    clearInterval(recTimer);
    if (mediaRec && mediaRec.state !== 'inactive') mediaRec.stop();
    document.getElementById('btnRecStart').style.display = 'block';
    document.getElementById('btnRecStop').style.display = 'none';
  };

  window.analyzeAudioFile = async (fileOrBlob) => {
    if (!fileOrBlob) return;
    const rep = document.getElementById('micReport');
    rep.innerHTML = '⏳ Анализ акустики и спектра...';
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const buf = await ctx.decodeAudioData(await fileOrBlob.arrayBuffer());
      const ch = buf.getChannelData(0), dur = buf.duration;

      let sumSq = 0, peak = 0, clips = 0;
      const frameSize = Math.floor(buf.sampleRate * 0.05);
      const frameRms = [];

      for (let i = 0; i < ch.length; i++) {
        const a = Math.abs(ch[i]);
        sumSq += a * a;
        if (a > peak) peak = a;
        if (a >= 0.98) clips++;
        if (i % frameSize === 0 && i > 0) {
          let fSq = 0;
          for (let j = i - frameSize; j < i; j++) fSq += ch[j] * ch[j];
          frameRms.push(Math.sqrt(fSq / frameSize));
        }
      }

      frameRms.sort((a, b) => a - b);
      const noiseFloor = frameRms[Math.floor(frameRms.length * 0.15)] || 0.0001;
      const speechLevel = frameRms[Math.floor(frameRms.length * 0.85)] || 0.001;
      const snr = 20 * Math.log10(speechLevel / noiseFloor);
      const rmsDb = 20 * Math.log10(Math.sqrt(sumSq / ch.length) || 0.0001);

      const issues = [];
      if (dur < 15) issues.push('⚠️ Коротко (' + dur.toFixed(1) + ' сек) — лучше 30–55 сек с разными эмоциями.');
      if (dur > 60) issues.push('❌ Длиннее 60 сек (' + dur.toFixed(1) + ' сек) — Звукограм обрежет.');
      if (snr < 22) issues.push('❌ Сильный фоновый шум / эхо (SNR ' + snr.toFixed(0) + ' дБ, нужно >25 дБ) — выключи вентиляторы, отойди от стен.');
      else if (snr < 28) issues.push('⚠️ Заметен лёгкий фон комнаты (SNR ' + snr.toFixed(0) + ' дБ) — терпимо, но лучше тише.');
      if (clips > 15) issues.push('❌ Перегруз микрофона (хрипит на пиках) — отодвинь микрофон на 15–20 см или убавь усиление.');
      if (rmsDb < -32) issues.push('⚠️ Слишком тихо (' + rmsDb.toFixed(0) + ' дБ) — говори ближе или прибавь громкость.');

      const wavBlob = audioBufferToWavLocal(buf);
      window._lastCheckedBlob = wavBlob;
      const url = URL.createObjectURL(wavBlob);

      rep.innerHTML =
        '<div style="background:#121212;padding:8px;border-radius:6px;border:1px solid ' + (issues.length ? '#ff9800' : '#4caf50') + ';">' +
        '<b>' + (issues.length ? 'Результат проверки (есть замечания):' : '✅ Отличная запись! Подходит для клонирования.') + '</b><br>' +
        'Длительность: <b>' + dur.toFixed(1) + ' сек</b> | Чистота (SNR): <b>' + snr.toFixed(0) + ' дБ</b> | Громкость: <b>' + rmsDb.toFixed(0) + ' дБ</b><br>' +
        (issues.length ? '<div style="color:#ffb74d;margin:4px 0;">' + issues.join('<br>') + '</div>' : '') +
        '<audio controls src="' + url + '" style="width:100%;height:32px;margin:6px 0;"></audio>' +
        '<div class="row">' +
        '<button type="button" onclick="useCheckedSample()" style="padding:6px;font-size:12px;margin:0;background:#4caf50;color:#fff;border-color:#2e7d32;">⬆️ Подставить в роль ниже</button>' +
        '<a href="' + url + '" download="voice_sample_clean.wav" style="flex:1;"><button type="button" style="padding:6px;font-size:12px;margin:0;">💾 Скачать WAV</button></a>' +
        '</div></div>';
    } catch (e) { rep.innerHTML = '<span style="color:#ff5252;">Ошибка анализа: ' + e.message + '</span>'; }
  };

  window.useCheckedSample = () => {
    if (!window._lastCheckedBlob) return;
    const dt = new DataTransfer();
    dt.items.add(new File([window._lastCheckedBlob], 'sample_' + Date.now() + '.wav', { type: 'audio/wav' }));
    document.getElementById('vSampleFile').files = dt.files;
    setSt('Проверенный образец подставлен в форму ниже — впиши роль и нажми «Сохранить»!');
  };

  function audioBufferToWavLocal(buffer) {
    const len = buffer.length * 2 + 44, ab = new ArrayBuffer(len), v = new DataView(ab), ch = buffer.getChannelData(0);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, len - 8, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, buffer.sampleRate, true); v.setUint32(28, buffer.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, buffer.length * 2, true);
    for (let i = 0, p = 44; i < ch.length; i++, p += 2) { const s = Math.max(-1, Math.min(1, ch[i])); v.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
    return new Blob([ab], { type: 'audio/wav' });
  }
})();

(() => {
  const prevCopy = window.copyFullCodeToBuf;
  window.copyFullCodeToBuf = async (...args) => {
    setSt('Сборка полного паспорта и кода...', false);
    try {
      const fetchRepoTxt = async (fname) => {
        const base = window.CODE_BASE || window.REPO_BASE || (typeof ghHeaders === 'function' ? '' : '');
        const url = (window.COMIC_CODE_BASE || window.CODE_BASE || 'https://github.com') + fname + '?t=' + Date.now();
        const r = await fetch(url, { headers: typeof ghHeaders === 'function' ? ghHeaders() : {} });
        if (!r.ok) return '';
        const d = await r.json();
        return d.content ? decodeURIComponent(escape(atob(d.content.replace(/\n/g, '')))) : '';
      };

      const htmlCode = await fetchRepoTxt('index.html');
      const jsCode = await fetchRepoTxt('comic.js');

      if (!htmlCode && !jsCode && prevCopy) {
        return await prevCopy(...args);
      }

      const dbObj = window.cdb || window.db || {};
      const lines = [
        '=== ПОЛНЫЙ ДАМП COMIC BUILDER AI ===',
        'Дата: ' + new Date().toLocaleString('ru-RU'),
        'URL: ' + location.href,
        'Модель ИИ: ' + (localStorage.ai_model || 'x-ai/grok-3-beta'),
        'Голоса: ' + JSON.stringify(dbObj.voices || []),
        'Тексты: ' + JSON.stringify((dbObj.texts || []).map(t => t.title || t.file || t)),
        'Музыка: ' + JSON.stringify((dbObj.music || []).map(m => m.title || m.file || m)),
        'DOM IDs: ' + Array.from(document.querySelectorAll('[id]')).map(e => '#' + e.id).join(', '),
        '',
        '================ FILE: index.html ================',
        htmlCode,
        '',
        '================ FILE: comic.js ================',
        jsCode
      ];

      const fullDump = lines.join('\n');
      await navigator.clipboard.writeText(fullDump);
      setSt(`Полный дамп (${fullDump.length} симв.) скопирован в буфер!`, false);
    } catch (e) {
      if (prevCopy) return await prevCopy(...args);
      setSt('Ошибка сборки дампа: ' + e.message, true);
    }
  };
})();

(() => {
  // 1. Ставим Grok 4.6 по умолчанию
  if (!localStorage.getItem('comic_ai_model') || localStorage.getItem('comic_ai_model') === 'x-ai/grok-3-beta') {
    localStorage.setItem('comic_ai_model', 'x-ai/grok-4.6');
  }
  const aiInp = document.getElementById('aiModel');
  if (aiInp && (!aiInp.value || aiInp.value === 'x-ai/grok-3-beta')) {
    aiInp.value = 'x-ai/grok-4.6';
  }

  // 2. Одна кнопка выгрузки ПОЛНОГО дампа (база + index.html + comic.js) в .txt файл
  const dumpBtn = document.getElementById('btnDumpArch');
  if (dumpBtn && dumpBtn.parentElement) {
    dumpBtn.parentElement.innerHTML =
      '<button type="button" id="btnDumpFullFile" onclick="downloadFullComicDump()" style="background:#90caf9;color:#0d1b2a;border-color:#64b5f6;">📦 Скачать полный код и структуру (.txt)</button>';
  }

  window.downloadFullComicDump = async () => {
    setSt('Скачивание полного кода с GitHub...');
    try {
      const getRepoFile = async (f) => {
        const r = await (await fetch(CODE_API + f + '?t=' + Date.now(), { headers: ghHeaders() })).json();
        return r.content ? b64Dec(r.content) : '';
      };
      const htmlTxt = await getRepoFile('index.html');
      const jsTxt = await getRepoFile('comic.js');
      const roles = Object.entries(window.cdb.voices || {}).map(([r, v]) => `- ${r}: preset=${v.preset}${v.note ? ' (' + v.note + ')' : ''}`).join('\n');
      const dump = [
        '=== COMIC BUILDER AI: FULL STRUCTURE & CODE DUMP ===',
        'Дата: ' + new Date().toLocaleString('ru-RU'),
        'Модель ИИ: ' + (localStorage.getItem('comic_ai_model') || 'x-ai/grok-4.6'),
        'DOM IDs: ' + Array.from(document.querySelectorAll('[id]')).map(e => '#' + e.id).join(', '),
        'Голоса:\n' + roles,
        'Тексты: ' + JSON.stringify((window.cdb.texts || []).map(t => t.title)),
        'Музыка: ' + JSON.stringify((window.cdb.music || []).map(m => m.title)),
        '',
        '================ FILE: index.html ================',
        htmlTxt,
        '',
        '================ FILE: comic.js ================',
        jsTxt
      ].join('\n');

      const blob = new Blob([dump], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'Comic_Full_Dump_' + new Date().toISOString().slice(0, 10) + '.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
      setSt(`Файл скачан (${dump.length} симв.)!`);
    } catch (e) {
      setSt('Ошибка выгрузки: ' + e.message, true);
    }
  };

  // 3. Авто-вычитка, удаление оглавления и разметка ролей/ударений через Grok 4.6
  const ed = document.getElementById('cEditor');
  if (ed && !document.getElementById('btnAiPrepTts')) {
    ed.insertAdjacentHTML('afterend',
      '<button type="button" id="btnAiPrepTts" onclick="aiPrepareTextForZvukogram()" style="background:#2e7d32;color:#fff;margin-bottom:8px;">✨ Вычитать и разметить для Звукограма (Grok 4.6)</button>'
    );
  }

  window.aiPrepareTextForZvukogram = async () => {
    const k = localStorage.getItem('ai_token') || '';
    const ta = document.getElementById('cEditor');
    if (!k) return alert('Нет ключа VseGPT во вкладке Ключ/Код');
    if (!ta || !ta.value.trim()) return alert('Вставьте сырой текст книги в редактор');

    let raw = ta.value;
    const cutIdx = raw.search(/(?:^|\n)\s*(?:От автора:|Пролог|Глава\s+первая|Глава\s+1)\b/i);
    if (cutIdx > 0 && cutIdx < 5000 && /TOC|PAGEREF|HYPERLINK/i.test(raw.slice(0, cutIdx))) {
      raw = raw.slice(cutIdx).trim();
    }

    const availableRoles = Object.keys(window.cdb.voices || {}).join(', ');
    const model = localStorage.getItem('comic_ai_model') || 'x-ai/grok-4.6';
    const step = 4500;
    const parts = [];
    for (let p = 0; p < raw.length;) {
      let end = Math.min(p + step, raw.length);
      if (end < raw.length) {
        const nl = raw.lastIndexOf('\n', end);
        if (nl > p + 1500) end = nl;
      }
      parts.push(raw.slice(p, end).trim());
      p = end;
    }

    const resultBlocks = [];
    for (let i = 0; i < parts.length; i++) {
      setSt(`Grok 4.6 вычитывает и размечает блок ${i + 1}/${parts.length}...`);
      const prompt = [
        'Ты — редактор аудиокниги и режиссёр озвучки для движка Звукограм.',
        'Подготовь фрагмент книги к озвучке. ЖЕЛЕЗНЫЕ ПРАВИЛА:',
        '1. Ничего не сокращай и не пересказывай — сохрани 100% авторского текста и реплик, исправь только опечатки и пунктуацию.',
        '2. Расставь знак ударения `+` перед ударной гласной в именах собственных, редких словах и омографах (например: Дж+ереми, Рох+ирим, крестраж+ей, з+амок/зам+ок, п+онял).',
        '3. Разбей весь текст построчно строго в формате `[РОЛЬ]: текст`, где РОЛЬ выбирается ТОЛЬКО из списка: ' + availableRoles + '.',
        '   - Описание событий и мысли от первого лица (если это повествование) отдавай роли [АВТОР] или [НИКОЛАЙ] по контексту.',
        '   - Каждую прямую реплику выноси отдельной строкой с точным говорящим ([НИКОЛАЙ]:, [НАТА]:, [МУЖСКОЙ]:, [ЖЕНСКИЙ]:), убирая тире в начале прямой речи.',
        '4. Верни ТОЛЬКО готовые строки формата `[РОЛЬ]: текст`, без вступлений и markdown.',
        '\nТЕКСТ:\n' + parts[i]
      ].join('\n');

      const r = await fetch(VSE_BASE + 'chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.15 })
      });
      const d = await r.json();
      if (!d.choices?.[0]?.message?.content) {
        setSt('Ошибка Grok: ' + (d.error?.message || 'пустой ответ'), true);
        return;
      }
      resultBlocks.push(d.choices[0].message.content.trim());
      checkVseBalance();
    }

    ta.value = resultBlocks.join('\n');
    if (typeof parseEditorToChunks === 'function') parseEditorToChunks();
    setSt('Готово! Текст вычитан, ударения расставлены, куски нарезаны под Звукограм!');
  };
})();

(() => {
  localStorage.setItem('comic_ai_model', 'x-ai/grok-4.6');
  const aiInp = document.getElementById('aiModel');
  if (aiInp) aiInp.value = 'x-ai/grok-4.6';

  window.exportProjectPassport = async () => {
    setSt('Выгрузка полного дампа...');
    const getF = async (f) => {
      const r = await (await fetch(CODE_API + f + '?t=' + Date.now(), { headers: ghHeaders() })).json();
      return r.content ? b64Dec(r.content) : '';
    };
    const dump = '=== FULL DUMP ===\nHTML:\n' + await getF('index.html') + '\n\nJS:\n' + await getF('comic.js');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([dump], { type: 'text/plain;charset=utf-8' }));
    a.download = 'comic_full_' + Date.now() + '.txt';
    a.click();
    setSt('Полный дамп скачан (' + dump.length + ' симв.)!');
  };

  const ed = document.getElementById('cEditor');
  if (ed && !document.getElementById('btnAiPrepTts')) {
    ed.insertAdjacentHTML('afterend', '<button type="button" id="btnAiPrepTts" onclick="aiPrepareTextForZvukogram()" style="background:#2e7d32;color:#fff;margin-bottom:8px;">✨ Вычитать и разметить (Grok 4.6)</button>');
  }

  window.aiPrepareTextForZvukogram = async () => {
    const k = localStorage.getItem('ai_token') || '', ta = document.getElementById('cEditor');
    if (!k || !ta?.value.trim()) return alert('Проверьте ключ VseGPT и текст');
    let raw = ta.value;
    const cut = raw.search(/(?:^|\n)\s*(?:От автора:|Пролог|Глава\s+первая|Глава\s+1)\b/i);
    if (cut > 0 && cut < 5000 && /TOC|PAGEREF/i.test(raw.slice(0, cut))) raw = raw.slice(cut).trim();
    const roles = Object.keys(window.cdb.voices || {}).join(', '), out = [];
    for (let p = 0; p < raw.length;) {
      let e = Math.min(p + 4500, raw.length);
      if (e < raw.length) { const nl = raw.lastIndexOf('\n', e); if (nl > p + 1500) e = nl; }
      setSt('Grok 4.6 обрабатывает кусок с позиции ' + p + '...');
      const prompt = 'Редактор аудиокниги для Звукограм. Сохрани 100% текста, исправь опечатки, поставь ударения `+` перед ударной гласной в именах и сложных словах, разбей построчно строго в формате `[РОЛЬ]: текст` используя ТОЛЬКО роли: ' + roles + '. Верни ТОЛЬКО строки `[РОЛЬ]: текст`.\n\n' + raw.slice(p, e);
      const r = await fetch(VSE_BASE + 'chat/completions', { method: 'POST', headers: { 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'x-ai/grok-4.6', messages: [{ role: 'user', content: prompt }], temperature: 0.15 }) });
      const d = await r.json();
      if (!d.choices?.[0]?.message?.content) return setSt('Ошибка API: ' + (d.error?.message || ''), true);
      out.push(d.choices[0].message.content.trim());
      p = e;
    }
    ta.value = out.join('\n');
    if (typeof parseEditorToChunks === 'function') parseEditorToChunks();
    checkVseBalance();
    setSt('Готово! Текст размечен для Звукограма.');
  };
})();

window.exportProjectPassport = async () => { const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b64Dec(r.content)], { type: 'text/plain;charset=utf-8' })); a.download = 'comic_full.txt'; a.click(); setSt('Весь comic.js скачан!'); };

window.exportProjectPassport = async (asFile) => {
  setSt('Выгрузка полного кода и структуры...');
  let htmlCode = '', jsCode = '';
  try {
    const rHtml = await (await fetch(CODE_API + 'index.html?t=' + Date.now(), { headers: ghHeaders() })).json();
    if (rHtml.content) htmlCode = b64Dec(rHtml.content);
    const rJs = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json();
    if (rJs.content) jsCode = b64Dec(rJs.content);
  } catch (e) { setSt('Ошибка чтения кода: ' + e.message, true); }

  const roles = Object.entries(window.cdb.voices || {}).map(([r, v]) => '- ' + r + ': preset=' + v.preset + (v.speed ? ', speed=' + v.speed : '') + (v.note ? ' (' + v.note + ')' : '') + (v.sample ? ' [sample: ' + v.sample + ']' : '')).join('\n');
  const texts = (window.cdb.texts || []).map(t => '- ' + t.title + ' (' + t.file + ')').join('\n') || '- нет';
  const music = (window.cdb.music || []).map(m => '- ' + m.title + ' (' + m.file + ')').join('\n') || '- нет';

  const fullDump = [
    '=== ПОЛНЫЙ ДАМП ПРОЕКТА COMIC BUILDER AI ===',
    'Дата: ' + new Date().toLocaleString('ru-RU'),
    'Сайт: https://github.io',
    'Репозиторий кода: https://github.com',
    'Сейф данных (Private): https://github.com',
    'Модель ИИ: ' + (localStorage.getItem('comic_ai_model') || 'x-ai/grok-3-beta'),
    'Модель TTS VseGPT: ' + (localStorage.getItem('comic_tts_model') || 'tts-1-hd'),
    'Звукограм Email: ' + (localStorage.getItem('zv_email') || 'не задан'),
    '',
    '=== ТАБЛИЦА ГОЛОСОВ (cdb.voices) ===',
    roles,
    '',
    '=== ТЕКСТЫ В СЕЙФЕ (cdb.texts) ===',
    texts,
    '',
    '=== МУЗЫКА В СЕЙФЕ (cdb.music) ===',
    music,
    '',
    '=== ПОЛНЫЙ КОД index.html ===',
    htmlCode,
    '',
    '=== ПОЛНЫЙ КОД comic.js ===',
    jsCode
  ].join('\n');

  if (asFile) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([fullDump], { type: 'text/plain;charset=utf-8' }));
    a.download = 'comic_builder_FULL_DUMP_' + new Date().toISOString().slice(0, 10) + '.txt';
    a.click();
    setSt('Полный дамп проекта (.txt) скачан!');
  } else {
    await navigator.clipboard.writeText(fullDump);
    setSt('Полный код и структура (' + fullDump.length + ' симв.) в буфере!');
  }
};

window.saveVoiceRole = async () => {
  const role = document.getElementById('vRoleName').value.trim().toUpperCase();
  const preset = document.getElementById('vVoicePreset').value;
  const note = document.getElementById('vRoleNote').value.trim();
  const file = document.getElementById('vSampleFile').files[0];
  if (!role) return alert('Впишите название роли в верхнее поле (например: НИКОЛАЙ)');

  let samplePath = window.cdb.voices[role]?.sample || '';
  if (file) {
    setSt('Сжатие и загрузка образца в сейф...');
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const src = buf.getChannelData(0), srcSr = buf.sampleRate, targetSr = 16000;
    const maxSamples = Math.min(src.length, Math.floor(srcSr * 52));
    const outLen = Math.floor(maxSamples * targetSr / srcSr);
    const len = outLen * 2 + 44, ab = new ArrayBuffer(len), v = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, len - 8, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, targetSr, true); v.setUint32(28, targetSr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, outLen * 2, true);
    const ratio = srcSr / targetSr;
    for (let i = 0, p = 44; i < outLen; i++, p += 2) {
      const idx = Math.min(maxSamples - 1, Math.floor(i * ratio));
      const s = Math.max(-1, Math.min(1, src[idx]));
      v.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    const wavBlob = new Blob([ab], { type: 'audio/wav' });
    const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(wavBlob); });
    samplePath = 'voices/sample_' + Date.now() + '.wav';
    const up = await (await fetch(DATA_API + samplePath, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'sample', content: b64 }) })).json();
    if (!up.content) return setSt('Ошибка загрузки файла в GitHub', true);
  }
  window.cdb.voices[role] = { preset, note, sample: samplePath };
  document.getElementById('vRoleName').value = '';
  document.getElementById('vRoleNote').value = '';
  document.getElementById('vSampleFile').value = '';
  await saveComicDB();
};

window.delVoiceRole = async (r) => {
  delete window.cdb.voices[r];
  await saveComicDB();
};

window.playVaultSample = async (p) => {
  setSt('Загрузка образца из сейфа...');
  const r = await (await fetch(DATA_API + p, { headers: ghHeaders() })).json();
  if (r.content) {
    const mime = p.endsWith('.wav') ? 'audio/wav' : 'audio/mp3';
    new Audio('data:' + mime + ';base64,' + r.content.replace(/\n/g, '')).play();
    setSt('Воспроизведение образца');
  }
};

window.importTextFile = async (inp) => {
  const f = inp.files[0]; if (!f) return;
  try {
    let txt = '';
    if (f.name.endsWith('.docx')) {
      const buf = await f.arrayBuffer(), b = new Uint8Array(buf), v = new DataView(buf);
      for (let p = 0; p < b.length - 30;) {
        if (v.getUint32(p, true) === 0x04034b50) {
          const comp = v.getUint16(p + 8, true), cs = v.getUint32(p + 18, true), nl = v.getUint16(p + 26, true), el = v.getUint16(p + 28, true);
          const name = new TextDecoder().decode(b.slice(p + 30, p + 30 + nl)), st = p + 30 + nl + el;
          if (name === 'word/document.xml') {
            let raw = b.slice(st, st + cs);
            if (comp === 8) { const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(raw); w.close(); raw = new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
            const doc = new DOMParser().parseFromString(new TextDecoder().decode(raw), 'text/xml');
            txt = Array.from(doc.getElementsByTagName('w:p')).map(x => Array.from(x.getElementsByTagName('w:t')).map(t => t.textContent).join('')).join('\n');
            break;
          }
          p = st + cs;
        } else p++;
      }
    } else txt = await f.text();
    document.getElementById('cEditor').value = txt;
    if (!document.getElementById('cTextTitle').value) document.getElementById('cTextTitle').value = f.name.replace(/\.(txt|docx)$/i, '');
    inp.value = ''; setSt('Файл загружен!');
  } catch (e) { setSt('Ошибка файла: ' + e.message, true); }
};

window.pasteToText = async () => { try { document.getElementById('cEditor').value = await navigator.clipboard.readText(); setSt('Вставлено!'); } catch (e) { setSt('Вставьте вручную', true); } };
window.copyFromText = () => { navigator.clipboard.writeText(document.getElementById('cEditor').value); setSt('Скопировано!'); };
window.downloadTextFile = () => { const t = document.getElementById('cEditor').value; if (!t) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain;charset=utf-8' })); a.download = (document.getElementById('cTextTitle').value.trim() || 'text') + '.txt'; a.click(); };
window.saveTextToVault = async () => {
  const title = document.getElementById('cTextTitle').value.trim() || 'Глава ' + (window.cdb.texts.length + 1), txt = document.getElementById('cEditor').value; if (!txt.trim()) return;
  setSt('Сохранение текста...'); const fName = 'texts/txt_' + Date.now() + '.txt';
  const r = await (await fetch(DATA_API + fName, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'txt', content: b64Enc(txt) }) })).json();
  if (r.content) { window.cdb.texts.push({ title, file: fName }); await saveComicDB(); }
};
window.loadSavedText = async () => {
  const idx = document.getElementById('cTextSel').value; if (idx === '' || !window.cdb.texts[idx]) return;
  const item = window.cdb.texts[idx]; setSt('Загрузка...');
  const r = await (await fetch(DATA_API + item.file + '?t=' + Date.now(), { headers: ghHeaders() })).json();
  if (r.content) { document.getElementById('cEditor').value = b64Dec(r.content); document.getElementById('cTextTitle').value = item.title; setSt('Загружено!'); }
};

(() => {
  const vSel = document.getElementById('vVoicePreset');
  if (vSel && !document.getElementById('btnTestZvVoice')) {
    vSel.insertAdjacentHTML('afterend',
      '<div class="row" style="margin-bottom:8px;">' +
      '<input id="vZvTestTxt" value="Привет, проверим, как звучит этот голос." style="margin:0;flex:2;">' +
      '<button type="button" id="btnTestZvVoice" style="margin:0;flex:1;background:#90caf9;color:#0d1b2a;border-color:#64b5f6;">🔊 Тест</button>' +
      '</div>'
    );

    document.getElementById('btnTestZvVoice').addEventListener('click', async () => {
      const email = localStorage.getItem('zv_email') || '';
      const token = localStorage.getItem('zv_token') || '';
      if (!email || !token) return alert('Сначала сохраните Email и токен Звукограма во вкладке «Ключ/Код»');
      const preset = vSel.value;
      const note = document.getElementById('vRoleNote').value.trim();
      const voiceName = preset === 'CUSTOM_CLONE' ? note : preset;
      if (!voiceName) return alert('Впишите имя клона в поле ниже!');
      const text = document.getElementById('vZvTestTxt').value.trim() || 'Проверка голоса.';
      setSt('Запрос теста к Звукограм (' + voiceName + ')...');
      try {
        const fd = new FormData();
        fd.append('email', email);
        fd.append('token', token);
        fd.append('voice', voiceName);
        fd.append('text', text);
        fd.append('format', 'mp3');
        const r = await (await fetch('https://zvukogram.com', { method: 'POST', body: fd })).json();
        if (r.status === 1 && r.file) {
          new Audio(r.file).play();
          checkZvBalance();
          setSt('Звучит: ' + voiceName + ' (остаток: ' + r.balans + ')');
        } else {
          alert('Звукограм ответил: ' + (r.error || JSON.stringify(r)));
          setSt('Ошибка Звукограм: ' + (r.error || ''), true);
        }
      } catch (e) {
        alert('Ошибка сети: ' + e.message);
        setSt('Ошибка: ' + e.message, true);
      }
    });
  }

  const btnSave = document.querySelector('#vox button[onclick="saveVoiceRole()"]');
  if (btnSave) {
    btnSave.removeAttribute('onclick');
    btnSave.addEventListener('click', () => window.saveVoiceRole());
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#vTableBox .btn-danger');
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      const role = btn.parentElement.querySelector('b')?.textContent.split(' (')[0].trim();
      if (role && confirm('Удалить роль ' + role + '?')) window.delVoiceRole(role);
    }
  }, true);
})();

window.cdb.voices['АВТОР'].preset = 'Александр';
window.cdb.voices['НИКОЛАЙ'].preset = 'Дмитрий';
window.cdb.voices['НАТА'].preset = 'Алиса';
window.cdb.voices['МУЖСКОЙ'].preset = 'Максим';
window.cdb.voices['ЖЕНСКИЙ'].preset = 'Елена';
saveComicDB();