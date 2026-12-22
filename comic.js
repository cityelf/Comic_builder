window.saveAllCfg = () => {
  localStorage.setItem('gh_token', document.getElementById('ghToken').value.trim());
  localStorage.setItem('ai_token', document.getElementById('aiToken').value.trim());
  localStorage.setItem('comic_ai_model', document.getElementById('aiModel').value);
  localStorage.setItem('zv_email', document.getElementById('zvEmail').value.trim());
  localStorage.setItem('zv_token', document.getElementById('zvToken').value.trim());
  if (window.initComicApp) window.initComicApp();
};

window.testSelectedZvVoice = async () => {
  const em = localStorage.getItem('zv_email') || '', tk = localStorage.getItem('zv_token') || '';
  if (!em || !tk) return alert('Впишите Email и токен Звукограма во вкладке «Ключ/Код»');
  const voice = document.getElementById('vVoicePreset').value;
  const text = document.getElementById('vZvTestTxt').value.trim() || 'Проверка голоса.';
  setSt('Тест голоса (' + voice + ')...');
  const fd = new FormData(); fd.append('email', em); fd.append('token', tk); fd.append('voice', voice); fd.append('text', text); fd.append('format', 'mp3');
  const r = await (await fetch(ZV_BASE + 'text', { method: 'POST', body: fd })).json();
  if (r.status === 1 && r.file) { new Audio(r.file).play(); window.checkAllBalances?.(); setSt('Звучит: ' + voice); }
  else setSt('Ошибка Звукограм: ' + (r.error || ''), true);
};

window.saveVoiceRole = async () => {
  const role = document.getElementById('vRoleName').value.trim().toUpperCase();
  if (!role) return alert('Впишите имя роли');
  window.cdb.voices[role] = { preset: document.getElementById('vVoicePreset').value, note: document.getElementById('vRoleNote').value.trim(), sample: '' };
  document.getElementById('vRoleName').value = ''; document.getElementById('vRoleNote').value = '';
  await window.saveComicDB();
};
window.delVoiceRole = async (r) => { delete window.cdb.voices[r]; await window.saveComicDB(); };

window.parseEditorToChunks = () => {
  const lines = document.getElementById('cEditor').value.split('\n').map(l => l.trim()).filter(Boolean);
  window.audioChunks = lines.map((line, idx) => {
    const m = line.match(/^\[([^|\]]+)(?:\|([^\]]+))?\]:\s*(.+)$/);
    return { idx, role: m ? m[1].trim().toUpperCase() : 'АВТОР', text: m ? m[3].trim() : line, blob: null, url: '' };
  });
  const box = document.getElementById('sChunksList');
  if (box) box.innerHTML = window.audioChunks.map((c, i) => `<div class="card" style="padding:7px;margin-top:6px;"><b>#${i + 1} [${c.role}]</b><div>${c.text}</div><button type="button" onclick="synthOneChunk(${i})">🎙️ Озвучить</button>${c.url ? `<audio controls src="${c.url}" style="width:100%;height:32px;"></audio>` : ''}</div>`).join('');
  setSt('Реплик: ' + window.audioChunks.length);
};

window.synthOneChunk = async (i) => {
  const em = localStorage.getItem('zv_email') || '', tk = localStorage.getItem('zv_token') || '', c = window.audioChunks[i];
  const v = window.cdb.voices[c.role] || window.cdb.voices['АВТОР'] || { preset: 'Александр' };
  setSt('Озвучка #' + (i + 1) + ' (' + v.preset + ')...');
  const fd = new FormData(); fd.append('email', em); fd.append('token', tk); fd.append('voice', v.preset); fd.append('text', c.text); fd.append('format', 'mp3');
  const r = await (await fetch(ZV_BASE + 'text', { method: 'POST', body: fd })).json();
  if (r.status === 1 && r.file) { c.blob = await (await fetch(r.file)).blob(); c.url = URL.createObjectURL(c.blob); window.parseEditorToChunks(); window.checkAllBalances?.(); setSt('Готово!'); }
  else setSt('Ошибка: ' + (r.error || ''), true);
};
window.synthAllChunks = async () => { if (!window.audioChunks.length) window.parseEditorToChunks(); for (let i = 0; i < window.audioChunks.length; i++) if (!window.audioChunks[i].blob) await window.synthOneChunk(i); };
window.renderAllUI?.();
aveComicDB(); }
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
