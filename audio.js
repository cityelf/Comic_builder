window.renderAudioUI = function() {
  const box = $('voicesBox');
  if (!box) return;
  if (!DB.voices || !DB.voices.length) {
    DB.voices = [
      { slot: 'GG1', label: 'ГГ 1', voice_id: '' },
      { slot: 'GG2', label: 'ГГ 2', voice_id: '' },
      { slot: 'SET1', label: 'Набор 1 (Мужской)', voice_id: '' },
      { slot: 'SET2', label: 'Набор 2 (Женский)', voice_id: '' },
      { slot: 'SET3', label: 'Набор 3 (Автор/Характер)', voice_id: '' }
    ];
  }
  box.innerHTML = DB.voices.map((v, idx) => `
    <div class="card-item">
      <b>${v.label} (${v.slot})</b>
      <input data-vidx="${idx}" class="v-inp" value="${v.voice_id || ''}" placeholder="ID или имя голоса из Звукограма">
    </div>
  `).join('');

  box.querySelectorAll('.v-inp').forEach(inp => {
    inp.onchange = async e => {
      DB.voices[e.target.dataset.vidx].voice_id = e.target.value.trim();
      await pushDB();
    };
  });
};

$('btnFetchVoices').onclick = async () => {
  const tok = localStorage.getItem('cb_zv_token');
  const mail = localStorage.getItem('cb_zv_email');
  if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
  try {
    log('Запрашиваю список голосов Звукограма...');
    const fd = new URLSearchParams({ token: tok, email: mail });
    const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/voices', { method: 'POST', body: fd });
    const data = await r.json();
    const list = Array.isArray(data) ? data : Object.values(data);
    $('audioResult').innerHTML = '<b>Доступные голоса (' + list.length + '):</b><div style="max-height:140px;overflow-y:auto;font-size:12px;margin-top:6px;color:var(--muted)">' +
      list.slice(0, 60).map(v => `${v.voice || v.name || v.id} (${v.lang || 'ru'})`).join(', ') + '</div>';
    log('Список голосов получен.');
  } catch (e) { log('Ошибка голосов Звукограма: ' + e.message); }
};

$('btnRunTTS').onclick = async () => {
  const tok = localStorage.getItem('cb_zv_token');
  const mail = localStorage.getItem('cb_zv_email');
  if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
  const script = $('scriptOut')?.value.trim();
  if (!script) return log('Сначала создай или выбери сценарий во вкладке 2.');

  const map = {};
  (DB.voices || []).forEach(v => { if (v.voice_id) map[v.slot] = v.voice_id; });
  const fallback = map['SET3'] || map['GG1'] || '';
  if (!fallback) return log('Укажи хотя бы один голос в слотах выше.');

  const lines = script.split(/\n+/).map(l => l.trim()).filter(Boolean);
  let ttsBody = '';
  for (const line of lines) {
    const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*\]\s*(.+)$/i);
    if (m && map[m[1].toUpperCase()]) {
      ttsBody += `<voice name="${map[m[1].toUpperCase()]}">${m[2]}</voice>\n`;
    } else {
      ttsBody += line.replace(/^\[[^\]]+\]\s*/, '') + '\n';
    }
  }

  log('Отправляю сценарий на озвучку в Звукограм (/longtext)...');
  try {
    const fd = new URLSearchParams({ token: tok, email: mail, voice: fallback, text: ttsBody, format: 'mp3' });
    const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/longtext', { method: 'POST', body: fd });
    const res = await r.json();
    $('audioResult').innerHTML = '<b>Ответ Звукограма:</b><pre style="white-space:pre-wrap;font-size:12px;margin:6px 0 0">' + JSON.stringify(res, null, 2) + '</pre>';
    log('Запрос отправлен! ID задачи: ' + (res.id || 'см. блок статуса'));
  } catch (e) { log('Ошибка озвучки: ' + e.message); }
};

setTimeout(() => { if (window.DB) renderAudioUI(); }, 1400);