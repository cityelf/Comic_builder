/* audio.js */
(function () {
  const V_LIST = Array.of(
    { slot: 'GG1', label: 'ГГ 1 (Николай)', voice_id: 'Николай Эльф clone', speed: 1.05, pitch: -1 },
    { slot: 'GG2', label: 'ГГ 2 (Наталья)', voice_id: 'Наталья clone', speed: 0.95, pitch: 0.3 },
    { slot: 'SET1', label: 'Автор (Рассказчик)', voice_id: 'Медведь Топтыгин', speed: 1.05, pitch: -1 },
    { slot: 'SET2', label: 'Мужские (основные)', voice_id: 'Даниил', speed: 1.0, pitch: 0 },
    { slot: 'SET3', label: 'Женские (нейтральные)', voice_id: 'Дарья', speed: 1.1, pitch: 0 },
    { slot: 'SET4', label: 'Мужские (жёсткие)', voice_id: 'Ollie RU', speed: 1.1, pitch: 0 },
    { slot: 'SET5', label: 'Женские (интимные)', voice_id: '18+ Анжела', speed: 1.0, pitch: 0 }
  );
  function sync7Voices() {
    if (!window.DB) return false;
    if (!Array.isArray(DB.voices)) DB.voices = new Array();
    let dirty = false; const next = new Array();
    for (const p of V_LIST) {
      const ex = DB.voices.find(v => v.slot === p.slot);
      if (!ex) { next.push(Object.assign({}, p)); dirty = true; }
      else {
        if (ex.label !== p.label) { ex.label = p.label; dirty = true; }
        if ((p.slot === 'SET2' && ex.voice_id === 'Антон') || (p.slot === 'SET3' && ex.voice_id === '18+ Анфиса')) { Object.assign(ex, p); dirty = true; }
        next.push(ex);
      }
    }
    if (DB.voices.length !== next.length) dirty = true;
    DB.voices = next; return dirty;
  }
  window.testSingleVoice = async function (idx) {
    const v = DB.voices?.at(idx), tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!v || !tok || !mail) return log('Проверь голос и ключи Звукограма.');
    log('Тест голоса: ' + v.voice_id);
    try {
      const api = Array.of('https:/', 'zvukogram' + '.com', 'index.php?r=api', 'text').join('/');
      const fd = new URLSearchParams({ token: tok, email: mail, voice: v.voice_id, text: 'Проверка голоса ' + v.label, format: 'mp3', speed: String(v.speed ?? 1), pitch: String(v.pitch ?? 0) });
      const d = await (await fetch(api, { method: 'POST', body: fd })).json();
      const url = d.file_cors || d.file;
      if (url) new Audio(url).play(); else log('Ответ: ' + JSON.stringify(d).slice(0, 100));
    } catch (e) { log('Ошибка теста: ' + e.message); }
  };
  window.saveZvTaskId = function (id, label) {
    if (!id) return;
    const list = JSON.parse(localStorage.getItem('cb_zv_tasks') || '[]');
    if (!list.some(x => String(x.id) === String(id))) {
      list.unshift({ id: String(id), label: label || 'TTS', time: new Date().toLocaleTimeString() });
      localStorage.setItem('cb_zv_tasks', JSON.stringify(list.slice(0, 20)));
    }
    renderSavedTasks();
  };
  function renderSavedTasks() {
    const tab = $('tab-audio'); if (!tab) return;
    let box = $('savedTasksBox');
    if (!box) { box = document.createElement('div'); box.id = 'savedTasksBox'; box.className = 'card-item'; box.style.marginTop = '10px'; tab.appendChild(box); }
    const list = JSON.parse(localStorage.getItem('cb_zv_tasks') || '[]');
    if (!list.length) return;
    box.innerHTML = '<b>Сохранённые ID Звукограма (дозабор MP3):</b>' + list.slice(0, 6).map(t =>
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:5px;font-size:12px"><span>[' + t.time + '] <b>' + t.label + '</b> (ID: ' + t.id + ')</span><button type="button" class="sec btn-grab" data-id="' + t.id + '" style="min-width:auto;padding:4px 8px">Забрать</button></div>'
    ).join('');
    box.querySelectorAll('.btn-grab').forEach(b => b.onclick = async () => {
      const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
      b.textContent = '...';
      const api = Array.of('https:/', 'zvukogram' + '.com', 'index.php?r=api', 'result').join('/');
      const r = await (await fetch(api, { method: 'POST', body: new URLSearchParams({ token: tok, email: mail, id: b.dataset.id }) })).json();
      const link = r.file_cors || r.file;
      if (link) b.outerHTML = '<a href="' + link + '" target="_blank" download="zvuk_' + b.dataset.id + '.mp3" style="color:var(--ok);font-weight:bold">⬇ MP3</a>';
      else b.textContent = 'Статус: ' + (r.status ?? '?');
    });
  }
  window.renderAudioUI = function () {
    const tab = $('tab-audio'); if (!tab || !window.DB) return;
    if (!$('audioPickerBox')) {
      const p = document.createElement('div'); p.id = 'audioPickerBox'; p.className = 'card-item'; p.style.marginBottom = '8px';
      p.innerHTML = '<label style="margin-top:0">Выбор сценария для озвучки</label><select id="selAudioScript"></select><div class="row" style="margin-top:6px"><button type="button" class="sec" id="btnPrevSc" style="min-width:60px">◀</button><button type="button" class="sec" id="btnNextSc" style="min-width:60px">▶</button><button type="button" class="warn" id="btnTest1Min">🎧 Тест 1 мин</button><button type="button" class="ok" id="btnBuildMp3">🎙 Озвучить сцену</button></div><div id="preflightBox" style="margin-top:8px"></div>';
      tab.insertBefore(p, tab.firstChild);
      $('btnPrevSc').onclick = () => { const s = $('selAudioScript'); if (s.selectedIndex > 0) { s.selectedIndex--; s.dispatchEvent(new Event('change')); } };
      $('btnNextSc').onclick = () => { const s = $('selAudioScript'); if (s.selectedIndex < s.options.length - 1) { s.selectedIndex++; s.dispatchEvent(new Event('change')); } };
      $('selAudioScript').onchange = e => { if ($('selChunk')) $('selChunk').value = e.target.value; };
    }
    const sel = $('selAudioScript'), prev = sel.value; sel.innerHTML = '';
    (DB.chapters || new Array()).forEach((ch, ci) => (ch.chunks || new Array()).forEach((ck, ki) => {
      const ok = Boolean(ck.script && ck.script.trim()), o = document.createElement('option');
      o.value = ci + ':' + ki; o.textContent = (ok ? '✅ [СЦЕНАРИЙ] ' : '⏳ [черновик] ') + ch.title + ' — Сцена ' + (ki + 1);
      sel.appendChild(o);
    }));
    if (prev) sel.value = prev; else if ($('selChunk')?.value) sel.value = $('selChunk').value;
    const box = $('voicesBox'); if (!box) return;
    const dirty = sync7Voices();
    box.innerHTML = '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;font-size:11px;color:var(--muted);padding-bottom:4px;border-bottom:1px solid var(--line)"><div>Роль</div><div>Голос</div><div>Темп</div><div>Тон</div><div>▶</div></div>' +
      DB.voices.map((v, i) => '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)"><div><b>' + v.slot + '</b><div style="font-size:10px;color:var(--muted);line-height:1.1">' + (v.label || '') + '</div></div><input data-i="' + i + '" data-f="voice_id" value="' + (v.voice_id || '') + '" style="padding:5px"><input data-i="' + i + '" data-f="speed" type="number" step="0.05" value="' + (v.speed ?? 1) + '" style="padding:5px 3px"><input data-i="' + i + '" data-f="pitch" type="number" step="0.5" value="' + (v.pitch ?? 0) + '" style="padding:5px 3px"><button type="button" class="sec" data-play="' + i + '" style="min-width:auto;padding:5px">▶</button></div>').join('');
    box.querySelectorAll('input').forEach(inp => inp.onchange = async () => { const it = DB.voices.at(Number(inp.dataset.i)); if (it) { it[inp.dataset.f] = inp.type === 'number' ? (parseFloat(String(inp.value).replace(',', '.')) || 0) : inp.value.trim(); await pushDB(); } });
    box.querySelectorAll('[data-play]').forEach(b => b.onclick = () => window.testSingleVoice(Number(b.dataset.play)));
    if ($('btnRunTTS')) $('btnRunTTS').style.display = 'none';
    renderSavedTasks(); if (dirty) pushDB();
  };
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(window.renderAudioUI, 60));
})();
/* audio.js +APPEND */
(function () {
  const ZV_API = Array.of('https:/', 'zvukogram' + '.com', 'index.php?r=api/').join('/');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let wakeLock = null;
  window.__setWake = async on => {
    try {
      if (on && 'wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
      if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (_) {}
  };
  window.__ensureLame = () => window.lamejs ? Promise.resolve() : new Promise(res => {
    const s = document.createElement('script');
    s.src = Array.of('https:/', 'cdn.jsdelivr' + '.net', 'npm', 'lamejs@1.2.1', 'lame.min.js').join('/');
    s.onload = res; s.onerror = res; document.head.appendChild(s);
  });
  function getGain(emo) {
    const e = String(emo || '').toLowerCase();
    if (/ш[её]пот|вполголоса|испуг|тихо|смущ/.test(e)) return 0.62;
    if (/злост|ярост|рык|угроз|крик|жёстк|груб/.test(e)) return 1.28;
    return 1.0;
  }
  window.__parseTimeline = function (rawScript, isTest) {
    let clean = String(rawScript || '').split('===QUESTIONS===').at(0).trim();
    if (window.applyPhoneticsSmart) clean = window.applyPhoneticsSmart(clean);
    const vMap = Object.fromEntries((DB.voices || new Array()).map(v => [v.slot, v]));
    const list = new Array();
    for (const line of clean.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
      if (/^<break/i.test(line)) continue;
      const m = line.match(/^\[(?:СЛОТ:\s*)?(GG1|GG2|SET1|SET2|SET3|SET4|SET5)\b[^\]]*?\]\s*(.+)$/i);
      const slot = m ? m.at(1).toUpperCase() : 'SET1';
      const whoM = line.match(/ГОВОРИТ:\s*([^|\]]+)/i), emoM = line.match(/ЭМОЦИЯ:\s*([^|\]]+)/i);
      const speaker = whoM ? whoM.at(1).trim() : slot, gain = getGain(emoM ? emoM.at(1) : '');
      const txt = m ? m.at(2).trim() : line.replace(/^\[[^\]]+\]\s*/, '').trim();
      if (!txt) continue;
      const cfg = vMap[slot] || vMap.SET1 || {}, voice = cfg.voice_id || '', isClone = /clone/i.test(voice);
      const dpM = line.match(/dP:\s*([+-]?\d+(?:\.\d+)?)/i), dsM = line.match(/dS:\s*([+-]?\d+(?:\.\d+)?)/i);
      const pitch = isClone ? Number(cfg.pitch || 0).toFixed(1) : (Number(cfg.pitch || 0) + (dpM ? Number(dpM.at(1)) : 0)).toFixed(1);
      const speed = Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + (dsM ? Number(dsM.at(1)) : 0))).toFixed(2);
      const batch = /clone|18\+|топтыгин|ollie/i.test(voice) || slot === 'GG1' || slot === 'GG2';
      list.push({ roleKey: [voice, speaker, pitch, speed].join('|'), slot, speaker, voice, pitch, speed, gain, text: txt, batch });
    }
    if (!isTest) return list;
    const seen = new Set();
    return list.filter(it => { if (seen.has(it.roleKey)) return false; seen.add(it.roleKey); if (it.text.length > 140) it.text = it.text.slice(0, 140); return true; });
  };
  window.__trimSpeech = function (ch, sr, start, end, gain) {
    let s = start, e = end;
    while (s < e - 80 && Math.abs(ch[s]) < 0.009) s++;
    while (e > s + 80 && Math.abs(ch[e - 1]) < 0.009) e--;
    s = Math.max(start, s - Math.floor(sr * 0.035));
    e = Math.min(end, e + Math.floor(sr * 0.04));
    const seg = new Float32Array(Math.max(1, e - s));
    for (let k = 0; k < seg.length; k++) {
      let v = ch[s + k] * gain;
      if (v > 0.92) v = 0.92 + (v - 0.92) * 0.25;
      if (v < -0.92) v = -0.92 + (v + 0.92) * 0.25;
      seg[k] = Math.max(-0.98, Math.min(0.98, v));
    }
    return { pcm: seg, sr };
  };
  window.__reqTts = async function (voice, text, speed, pitch, tok, mail, box, label) {
    const ep = text.length <= 980 ? 'text' : 'longtext';
    const d = await (await fetch(ZV_API + ep, { method: 'POST', body: new URLSearchParams({ token: tok, email: mail, voice, text, format: 'mp3', speed, pitch }) })).json();
    if (d.error) throw new Error(label + ': ' + d.error);
    if (d.id && window.saveZvTaskId) window.saveZvTaskId(d.id, label);
    let url = d.file_cors || d.file;
    for (let i = 0; !url && d.id && i < 90; i++) {
      await sleep(3500);
      if (box) box.innerHTML = '⏳ Ожидание рендера <b>' + label + '</b> (' + ((i + 1) * 3.5).toFixed(0) + 'с)...';
      const s = await (await fetch(ZV_API + 'result', { method: 'POST', body: new URLSearchParams({ token: tok, email: mail, id: String(d.id) }) })).json();
      if (s.file_cors || s.file) url = s.file_cors || s.file;
      if (s.status === -1 || s.error) throw new Error(s.error || 'Сбой рендера');
    }
    if (!url) throw new Error('Таймаут ожидания для ' + label);
    return await (await fetch(url)).arrayBuffer();
  };
})();
/* audio.js +APPEND */
(function () {
  function sliceBatch(audioBuf, items) {
    const ch = audioBuf.getChannelData(0), sr = audioBuf.sampleRate, count = items.length;
    const minSil = Math.floor(sr * 1.15), sils = new Array();
    for (let i = 0, st = -1; i < ch.length; i += 64) {
      if (Math.abs(ch[i]) < 0.008) { if (st < 0) st = i; }
      else { if (st >= 0 && (i - st) >= minSil) sils.push({ mid: Math.floor((st + i) / 2), len: i - st }); st = -1; }
    }
    const cuts = sils.sort((a, b) => b.len - a.len).slice(0, Math.max(0, count - 1)).map(x => x.mid).sort((a, b) => a - b);
    const bounds = Array.of(0, ...cuts, ch.length);
    return items.map((it, j) => window.__trimSpeech(ch, sr, bounds.at(j), bounds.at(j + 1), it.gain));
  }
  function showPreflight(isTest) {
    const val = $('selAudioScript')?.value || $('selChunk')?.value; if (!val) return log('Выбери сцену.');
    const [ci, ki] = val.split(':').map(Number), ch = DB.chapters[ci], ck = ch?.chunks[ki];
    if (!ck?.script?.trim()) return log('У сцены ещё нет сценария.');
    const timeline = window.__parseTimeline(ck.script, isTest);
    const roles = new Map();
    timeline.forEach(it => { if (!roles.has(it.roleKey)) roles.set(it.roleKey, { speaker: it.speaker, slot: it.slot, voice: it.voice, batch: it.batch, chars: 0, lines: 0 }); const r = roles.get(it.roleKey); r.chars += it.text.length; r.lines++; });
    const roleArr = Array.from(roles.values()), missing = roleArr.filter(r => !r.voice);
    const totalChars = roleArr.reduce((s, r) => s + r.chars, 0);
    $('preflightBox').innerHTML = '<div class="card-item" style="border-color:var(--acc)"><b>Предполётная проверка (' + roleArr.length + ' ролей, ' + totalChars + ' зн.):</b>' +
      roleArr.map(r => '<div style="font-size:12px;margin-top:3px">• <b>' + r.speaker + '</b> [' + r.slot + '] → ' + (r.voice ? '<span style="color:var(--ok)">' + r.voice + '</span>' : '<span style="color:#f87171">НЕТ ГОЛОСА!</span>') + ' (' + r.lines + ' репл., ' + (r.batch ? 'пакет' : 'пофразово') + ')</div>').join('') +
      (missing.length ? '<div style="color:#f87171;font-size:12px;margin-top:5px">⚠ Не все голоса подтянулись!</div>' : '') +
      '<button type="button" class="ok" id="btnConfirmStartTTS" style="margin-top:8px">✅ Подтвердить и запустить запись</button></div>';
    $('btnConfirmStartTTS').onclick = () => runBuild(ch, ki, timeline, roleArr);
  }
  async function runBuild(ch, ki, timeline, roleArr) {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Нет ключей Звукограма.');
    await window.__ensureLame(); if (!window.lamejs) return log('Не загрузился MP3-кодировщик.');
    const box = $('audioResult'); $('preflightBox').innerHTML = '';
    await window.__setWake(true);
    try {
      const actx = new (window.AudioContext || window.webkitAudioContext)();
      const out = new Array(timeline.length);
      for (let rIdx = 0; rIdx < roleArr.length; rIdx++) {
        const r = roleArr[rIdx];
        const items = timeline.map((it, idx) => ({ it, idx })).filter(x => x.it.voice === r.voice && x.it.speaker === r.speaker);
        box.innerHTML = '🎙 Этап [' + (rIdx + 1) + '/' + roleArr.length + ']: <b>' + r.speaker + '</b>...';
        if (r.batch) {
          const joined = items.map(x => x.it.text).join(' <break time="1.8s"/> ');
          const ab = await window.__reqTts(r.voice, joined, items[0].it.speed, items[0].it.pitch, tok, mail, box, r.speaker);
          const buf = await actx.decodeAudioData(ab.slice(0));
          sliceBatch(buf, items.map(x => x.it)).forEach((seg, j) => { out[items[j].idx] = seg; });
        } else {
          for (let j = 0; j < items.length; j++) {
            const cur = items[j].it;
            box.innerHTML = '🎙 [' + (rIdx + 1) + '/' + roleArr.length + '] <b>' + r.speaker + '</b>: ' + (j + 1) + '/' + items.length + '...';
            const ab = await window.__reqTts(r.voice, cur.text, cur.speed, cur.pitch, tok, mail, box, r.speaker + ' #' + (j + 1));
            const buf = await actx.decodeAudioData(ab.slice(0)), chData = buf.getChannelData(0);
            out[items[j].idx] = window.__trimSpeech(chData, buf.sampleRate, 0, chData.length, cur.gain);
          }
        }
      }
      box.innerHTML = '🎛 Нормализация пауз (0.25s / 0.9s) и сборка MP3...';
      const segs = out.filter(Boolean), sr = segs.at(0)?.sr || 24000;
      const gapDialog = new Float32Array(Math.floor(sr * 0.25)), gapScene = new Float32Array(Math.floor(sr * 0.90)), parts = new Array();
      for (let i = 0; i < segs.length; i++) {
        parts.push(segs.at(i).pcm);
        if (i < segs.length - 1) {
          const c = timeline.at(i), n = timeline.at(i + 1);
          parts.push((c.speaker !== n.speaker && (c.slot === 'SET1' || n.slot === 'SET4' || n.slot === 'SET5')) ? gapScene : gapDialog);
        }
      }
      const total = parts.reduce((a, p) => a + p.length, 0), merged = new Float32Array(total);
      for (let i = 0, pos = 0; i < parts.length; i++) { merged.set(parts.at(i), pos); pos += parts.at(i).length; }
      const enc = new lamejs.Mp3Encoder(1, sr, 128), mp3 = new Array();
      for (let i = 0; i < merged.length; i += 1152) {
        const sl = new Int16Array(Math.min(1152, merged.length - i));
        for (let j = 0; j < sl.length; j++) { const v = merged[i + j]; sl[j] = v < 0 ? v * 0x8000 : v * 0x7FFF; }
        const b = enc.encodeBuffer(sl); if (b.length) mp3.push(b);
      }
      const end = enc.flush(); if (end.length) mp3.push(end);
      const blob = new Blob(mp3, { type: 'audio/mpeg' }), url = URL.createObjectURL(blob), mb = (blob.size / 1048576).toFixed(2);
      const name = (ch.title + '_Сцена_' + (ki + 1)).replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]/g, '_');
      box.innerHTML = '<div style="color:var(--ok);font-weight:600">✅ Готов чистый MP3 (' + mb + ' МБ)</div><audio controls src="' + url + '" style="width:100%;margin:6px 0"></audio><a href="' + url + '" download="' + name + '.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ' + name + '.mp3</a>';
      if (window.updateBalances) window.updateBalances();
    } catch (e) { box.innerHTML = '<b style="color:#f87171">Ошибка: ' + e.message + '</b>'; }
    finally { await window.__setWake(false); }
  }
  const origRender = window.renderAudioUI;
  window.renderAudioUI = function () {
    if (origRender) origRender();
    if ($('btnTest1Min')) $('btnTest1Min').onclick = () => showPreflight(true);
    if ($('btnBuildMp3')) $('btnBuildMp3').onclick = () => showPreflight(false);
  };
  setTimeout(window.renderAudioUI, 900);
})();