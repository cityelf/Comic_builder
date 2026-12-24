window.ZV_LIST = [];

window.renderAudioUI = function() {
  const box = $('voicesBox');
  if (!box) return;
  if (!DB.voices || DB.voices.length < 5) {
    DB.voices = [
      { slot: 'GG1', label: 'ГГ 1 (Главный)', voice_id: '', speed: 1.0, pitch: 0 },
      { slot: 'GG2', label: 'ГГ 2 (Второй ГГ)', voice_id: '', speed: 1.0, pitch: 0 },
      { slot: 'SET1', label: 'Набор 1 (Мужской)', voice_id: '', speed: 1.0, pitch: 0 },
      { slot: 'SET2', label: 'Набор 2 (Женский)', voice_id: '', speed: 1.0, pitch: 0 },
      { slot: 'SET3', label: 'Набор 3 (Автор/Характер)', voice_id: '', speed: 1.0, pitch: 0 }
    ];
  }

  const optsHtml = window.ZV_LIST.length
    ? '<option value="">-- Выбрать из списка --</option>' + window.ZV_LIST.map(v => {
        const id = v.voice || v.name || v.id;
        return `<option value="${id}">${id} (${v.lang || 'ru'})</option>`;
      }).join('')
    : '';

  box.innerHTML = `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
    <tr style="color:var(--muted);text-align:left;border-bottom:1px solid var(--line)">
      <th style="padding:4px">Роль</th><th style="padding:4px">Голос Звукограм</th><th style="padding:4px;width:54px">Темп</th><th style="padding:4px;width:54px">Тон</th>
    </tr>` +
    DB.voices.map((v, i) => `
      <tr style="border-bottom:1px solid var(--line)">
        <td style="padding:6px 4px"><b>${v.slot}</b><br><span style="color:var(--muted)">${v.label.replace(/\s*\(.+\)/, '')}</span></td>
        <td style="padding:6px 4px">
          ${optsHtml ? `<select data-i="${i}" class="v-sel" style="margin-bottom:4px;padding:4px">${optsHtml}</select>` : ''}
          <input data-i="${i}" class="v-id" value="${v.voice_id || ''}" placeholder="Имя голоса" style="padding:4px">
        </td>
        <td style="padding:6px 4px"><input data-i="${i}" class="v-spd" type="number" step="0.05" min="0.5" max="2.0" value="${v.speed ?? 1.0}" style="padding:4px"></td>
        <td style="padding:6px 4px"><input data-i="${i}" class="v-pch" type="number" step="1" min="-10" max="10" value="${v.pitch ?? 0}" style="padding:4px"></td>
      </tr>`).join('') + `</table></div>`;

  box.querySelectorAll('.v-sel').forEach(s => {
    s.value = DB.voices[s.dataset.i].voice_id || '';
    s.onchange = async e => {
      DB.voices[e.target.dataset.i].voice_id = e.target.value;
      renderAudioUI(); await pushDB();
    };
  });
  box.querySelectorAll('.v-id').forEach(inp => inp.onchange = async e => { DB.voices[e.target.dataset.i].voice_id = e.target.value.trim(); await pushDB(); });
  box.querySelectorAll('.v-spd').forEach(inp => inp.onchange = async e => { DB.voices[e.target.dataset.i].speed = parseFloat(e.target.value) || 1.0; await pushDB(); });
  box.querySelectorAll('.v-pch').forEach(inp => inp.onchange = async e => { DB.voices[e.target.dataset.i].pitch = parseInt(e.target.value) || 0; await pushDB(); });
};

$('btnFetchVoices').onclick = async () => {
  const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
  if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
  try {
    log('Загружаю голоса Звукограма в таблицу...');
    const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/voices', { method: 'POST', body: new URLSearchParams({ token: tok, email: mail }) });
    const data = await r.json();
    window.ZV_LIST = (Array.isArray(data) ? data : Object.values(data)).filter(v => !v.lang || String(v.lang).toLowerCase().includes('ru'));
    renderAudioUI();
    log('Загружено русских голосов: ' + window.ZV_LIST.length + '. Выбери в таблице.');
  } catch (e) { log('Ошибка списка голосов: ' + e.message); }
};

setTimeout(renderAudioUI, 600);