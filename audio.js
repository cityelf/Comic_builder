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

  let highestId = setInterval(() => {}, 10000);
  for (let id = 1; id < highestId; id++) clearInterval(id);

  function syncSevenVoices() {
    if (!window.DB) return false;
    if (!Array.isArray(DB.voices)) DB.voices = new Array();
    let dirty = false;
    const next = new Array();
    for (const p of V_LIST) {
      const ex = DB.voices.find(v => v.slot === p.slot);
      if (!ex) { next.push(Object.assign({}, p)); dirty = true; }
      else {
        if (ex.label !== p.label) { ex.label = p.label; dirty = true; }
        if ((p.slot === 'SET2' && ex.voice_id === 'Антон') || (p.slot === 'SET3' && ex.voice_id === '18+ Анфиса')) {
          Object.assign(ex, p); dirty = true;
        }
        next.push(ex);
      }
    }
    if (DB.voices.length !== next.length) dirty = true;
    DB.voices = next;
    return dirty;
  }

  window.testSingleVoice = async function (idx) {
    const v = DB.voices && DB.voices.at(idx);
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!v || !tok || !mail) return log('Проверь голос и ключи Звукограма.');
    log('Тест голоса: ' + v.voice_id + '...');
    try {
      const api = Array.of('https:/', 'zvukogram' + '.com', 'index.php?r=api', 'text').join('/');
      const fd = new URLSearchParams({ token: tok, email: mail, voice: v.voice_id, text: 'Проверка голоса для роли ' + v.label, format: 'mp3', speed: String(v.speed ?? 1), pitch: String(v.pitch ?? 0) });
      const d = await (await fetch(api, { method: 'POST', body: fd })).json();
      const url = d.file_cors || d.file;
      if (url) { new Audio(url).play(); log('Воспроизведение: ' + v.voice_id); }
      else log('Ответ Звукограма: ' + JSON.stringify(d).slice(0, 120));
    } catch (e) { log('Ошибка теста: ' + e.message); }
  };

  window.renderAudioUI = function () {
    const box = document.getElementById('voicesBox');
    if (!box || !window.DB) return;
    const dirty = syncSevenVoices();
    box.innerHTML = '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;font-size:11px;color:var(--muted);padding-bottom:4px;border-bottom:1px solid var(--line)"><div>Роль</div><div>Голос</div><div>Темп</div><div>Тон</div><div>▶</div></div>' +
      DB.voices.map((v, i) =>
        '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)">' +
        '<div><b>' + v.slot + '</b><div style="font-size:10px;color:var(--muted);line-height:1.1">' + (v.label || '') + '</div></div>' +
        '<input data-i="' + i + '" data-f="voice_id" value="' + (v.voice_id || '') + '" style="padding:5px">' +
        '<input data-i="' + i + '" data-f="speed" type="number" step="0.05" value="' + (v.speed ?? 1) + '" style="padding:5px 3px">' +
        '<input data-i="' + i + '" data-f="pitch" type="number" step="0.5" value="' + (v.pitch ?? 0) + '" style="padding:5px 3px">' +
        '<button type="button" class="sec" data-play="' + i + '" style="min-width:auto;padding:5px">▶</button></div>'
      ).join('');
    box.querySelectorAll('input').forEach(inp => {
      inp.onchange = async () => {
        const it = DB.voices.at(Number(inp.dataset.i));
        if (it) { it[inp.dataset.f] = inp.type === 'number' ? (parseFloat(String(inp.value).replace(',', '.')) || 0) : inp.value.trim(); if (window.pushDB) await pushDB(); }
      };
    });
    box.querySelectorAll('[data-play]').forEach(btn => {
      btn.onclick = () => window.testSingleVoice(Number(btn.dataset.play));
    });
    if (dirty && window.pushDB) pushDB();
  };

  setTimeout(window.renderAudioUI, 900);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(window.renderAudioUI, 100));
})();