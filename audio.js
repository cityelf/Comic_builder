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
  function sync7() {
    if (!window.DB) return false;
    if (!Array.isArray(DB.voices)) DB.voices = new Array();
    let d = false; const next = new Array();
    for (const p of V_LIST) {
      const ex = DB.voices.find(v => v.slot === p.slot);
      if (!ex) { next.push(Object.assign({}, p)); d = true; }
      else { if (ex.label !== p.label) { ex.label = p.label; d = true; } next.push(ex); }
    }
    if (DB.voices.length !== next.length) d = true;
    DB.voices = next; return d;
  }
  window.testSingleVoice = async function (i) {
    const v = DB.voices?.at(i), tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!v || !tok || !mail) return log('Проверь голос и ключи.');
    const api = Array.of('https:/', 'zvukogram' + '.com', 'index.php?r=api', 'text').join('/');
    const d = await (await fetch(api, { method: 'POST', body: new URLSearchParams({ token: tok, email: mail, voice: v.voice_id, text: 'Тест ' + v.label, format: 'mp3', speed: String(v.speed ?? 1), pitch: String(v.pitch ?? 0) }) })).json();
    if (d.file_cors || d.file) new Audio(d.file_cors || d.file).play(); else log(JSON.stringify(d).slice(0, 90));
  };
  window.renderAudioUI = function () {
    const tab = $('tab-audio'), box = $('voicesBox'); if (!tab || !box || !window.DB) return;
    if (!$('audioPickerBox')) {
      const p = document.createElement('div'); p.id = 'audioPickerBox'; p.className = 'card-item'; p.style.marginBottom = '8px';
      p.innerHTML = '<label style="margin-top:0">Сценарий для озвучки</label><select id="selAudioScript"></select><div class="row" style="margin-top:6px"><button type="button" class="sec" id="btnPrevSc" style="min-width:50px">◀</button><button type="button" class="sec" id="btnNextSc" style="min-width:50px">▶</button><button type="button" class="warn" id="btnTest1Min">🎧 Тест 1м</button><button type="button" class="ok" id="btnBuildMp3">🎙 Озвучить</button></div><div id="preflightBox" style="margin-top:8px"></div>';
      tab.insertBefore(p, tab.firstChild);
      $('btnPrevSc').onclick = () => { const s = $('selAudioScript'); if (s.selectedIndex > 0) s.selectedIndex--; };
      $('btnNextSc').onclick = () => { const s = $('selAudioScript'); if (s.selectedIndex < s.options.length - 1) s.selectedIndex++; };
    }
    const sel = $('selAudioScript'), prev = sel.value; sel.innerHTML = '';
    (DB.chapters || new Array()).forEach((ch, ci) => (ch.chunks || new Array()).forEach((ck, ki) => {
      const o = document.createElement('option'); o.value = ci + ':' + ki;
      o.textContent = (ck.script?.trim() ? '✅ ' : '⏳ ') + ch.title + ' — Сцена ' + (ki + 1);
      sel.appendChild(o);
    }));
    if (prev) sel.value = prev;
    const dirty = sync7();
    box.innerHTML = DB.voices.map((v, i) => '<div style="display:grid;grid-template-columns:72px 1fr 48px 42px 32px;gap:4px;align-items:center;padding:4px 0;border-bottom:1px solid var(--line)"><div><b>' + v.slot + '</b><div style="font-size:9px;color:var(--muted)">' + v.label + '</div></div><input data-i="' + i + '" data-f="voice_id" value="' + (v.voice_id || '') + '" style="padding:4px"><input data-i="' + i + '" data-f="speed" type="number" step="0.05" value="' + (v.speed ?? 1) + '" style="padding:4px 2px"><input data-i="' + i + '" data-f="pitch" type="number" step="0.5" value="' + (v.pitch ?? 0) + '" style="padding:4px 2px"><button type="button" class="sec" data-play="' + i + '" style="min-width:auto;padding:4px">▶</button></div>').join('');
    box.querySelectorAll('input').forEach(inp => inp.onchange = async () => { const it = DB.voices.at(Number(inp.dataset.i)); if (it) { it[inp.dataset.f] = inp.type === 'number' ? (parseFloat(String(inp.value).replace(',', '.')) || 0) : inp.value.trim(); await pushDB(); } });
    box.querySelectorAll('[data-play]').forEach(b => b.onclick = () => window.testSingleVoice(Number(b.dataset.play)));
    if ($('btnRunTTS')) $('btnRunTTS').style.display = 'none';
    if (dirty) pushDB();
  };
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(window.renderAudioUI, 60));
  setTimeout(window.renderAudioUI, 800);
})();