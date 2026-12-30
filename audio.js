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
    box.innerHTML = '<b>Сохранённые ID Звукограма:</b>' + list.slice(0, 6).map(t =>
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:5px;font-size:12px"><span>[' + t.time + '] <b>' + t.label + '</b> (' + t.id + ')</span><button type="button" class="sec btn-grab" data-id="' + t.id + '" style="min-width:auto;padding:4px 8px">Забрать</button></div>'
    ).join('');
    box.querySelectorAll('.btn-grab').forEach(b => b.onclick = async () => {
      const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email'); b.textContent = '...';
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
  setTimeout(window.renderAudioUI, 700);
})();