/* p04.js — Таблица 7 слотов голосов (GG1, GG2, SET1–SET5) + прослушка с ударениями + */
(function initVoiceTester7() {
  const PRESETS = Array.of(
    { slot: 'GG1', label: 'ГГ 1 (Николай)', voice_id: 'Николай Эльф clone', speed: 1.05, pitch: -1 },
    { slot: 'GG2', label: 'ГГ 2 (Наталья)', voice_id: 'Наталья clone', speed: 0.95, pitch: 0.3 },
    { slot: 'SET1', label: 'Автор (Рассказчик)', voice_id: 'Медведь Топтыгин', speed: 1.05, pitch: -1 },
    { slot: 'SET2', label: 'Мужские (основные)', voice_id: 'Даниил', speed: 1.0, pitch: 0 },
    { slot: 'SET3', label: 'Женские (нейтральные)', voice_id: 'Дарья', speed: 1.1, pitch: 0 },
    { slot: 'SET4', label: 'Мужские (жёсткие)', voice_id: 'Ollie RU', speed: 1.1, pitch: 0 },
    { slot: 'SET5', label: 'Женские (интимные)', voice_id: '18+ Анжела', speed: 1.0, pitch: 0 }
  );

  window.renderAudioUI = function () {
    const box = $('voicesBox');
    if (!box || !window.DB) return;
    DB.voices = DB.voices || new Array();
    let dirty = false;

    for (const p of PRESETS) {
      const ex = DB.voices.find(v => v.slot === p.slot);
      if (!ex) { DB.voices.push({ ...p }); dirty = true; }
      else {
        if (ex.label !== p.label) { ex.label = p.label; dirty = true; }
        if ((p.slot === 'SET2' && ex.voice_id === 'Антон') || (p.slot === 'SET3' && ex.voice_id === '18+ Анфиса')) {
          Object.assign(ex, p); dirty = true;
        }
      }
    }

    if (!$('testPhraseInp')) {
      const wrap = document.createElement('div');
      wrap.style.marginBottom = '8px';
      wrap.innerHTML = '<label>Контрольная фраза для прослушки (проверка тембра и ударений +)</label>' +
        '<input id="testPhraseInp" value="Пр+ивет! Это пров+ерка г+олоса, т+емпа и уд+арений в с+истеме.">';
      box.parentNode.insertBefore(wrap, box);
    }

    box.innerHTML = '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;font-size:11px;color:var(--muted);padding-bottom:4px;border-bottom:1px solid var(--line)"><div>Роль</div><div>Голос</div><div>Темп</div><div>Тон</div><div>▶</div></div>' +
      PRESETS.map(p => {
        const v = DB.voices.find(x => x.slot === p.slot) || p;
        const idx = DB.voices.indexOf(v);
        return '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)">' +
          '<div><b>' + v.slot + '</b><div style="font-size:10px;color:var(--muted);line-height:1.1">' + p.label + '</div></div>' +
          '<input data-i="' + idx + '" data-f="voice_id" value="' + (v.voice_id || '') + '" style="padding:5px">' +
          '<input data-i="' + idx + '" data-f="speed" type="number" step="0.05" value="' + (v.speed ?? 1) + '" style="padding:5px 3px">' +
          '<input data-i="' + idx + '" data-f="pitch" type="number" step="0.5" value="' + (v.pitch ?? 0) + '" style="padding:5px 3px">' +
          '<button type="button" class="sec btn-vtst" data-i="' + idx + '" style="min-width:auto;padding:5px">▶</button></div>';
      }).join('');

    box.querySelectorAll('input').forEach(inp => {
      inp.onchange = async () => {
        const item = DB.voices[Number(inp.dataset.i)];
        if (!item) return;
        item[inp.dataset.f] = inp.type === 'number' ? (parseFloat(String(inp.value).replace(',', '.')) || 0) : inp.value.trim();
        if (window.pushDB) await pushDB();
      };
    });
    box.querySelectorAll('.btn-vtst').forEach(btn => {
      btn.onclick = () => testSingleVoice(Number(btn.dataset.i));
    });
    if (dirty && window.pushDB) pushDB();
  };

  window.testSingleVoice = async function (idx) {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
    const v = DB.voices[idx];
    if (!v || !v.voice_id) return log('Сначала выбери голос.');
    const phrase = $('testPhraseInp')?.value.trim() || 'Пр+ивет! Пров+ерка г+олоса.';
    log('Тест голоса ' + v.voice_id + '...');
    try {
      const api = ['https:/', 'zvukogram' + '.com', 'index.php?r=api/text'].join('/');
      const fd = new URLSearchParams({ token: tok, email: mail, voice: v.voice_id, text: phrase, format: 'mp3', speed: String(v.speed ?? 1), pitch: String(v.pitch ?? 0) });
      const res = await (await fetch(api, { method: 'POST', body: fd })).json();
      if (res.file) {
        $('audioResult').innerHTML = '<b>Тест (' + v.slot + ' — ' + v.voice_id + '):</b><audio controls autoplay src="' + res.file + '" style="width:100%;margin-top:6px"></audio>';
        if (window.updateBalances) updateBalances();
      } else $('audioResult').innerHTML = '<b>Ответ API:</b> ' + JSON.stringify(res);
    } catch (e) { log('Ошибка теста: ' + e.message); }
  };

  setTimeout(() => { if (window.renderAudioUI) renderAudioUI(); }, 900);
})();