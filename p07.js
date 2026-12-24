(function fixZvukogramVoicesAndInputs() {
  function extractVoices(data) {
    const res = [];
    const entries = Array.isArray(data) ? data.map((v, i) => [String(i), v]) : Object.entries(data || {});
    for (const [k, v] of entries) {
      if (!v || typeof v !== 'object') continue;
      const code = v.speaker || v.voice || v.code || v.name || (!/^\d+$/.test(k) ? k : '');
      if (!code) continue;
      const desc = v.title || v.label || v.description || '';
      res.push({ code: String(code), label: desc ? `${code} — ${desc}` : String(code), lang: v.lang || 'ru' });
    }
    return res;
  }

  window.renderAudioUI = function() {
    const box = $('voicesBox');
    if (!box) return;
    if (!$('testPhraseInp')) {
      const wrap = document.createElement('div');
      wrap.style.marginBottom = '8px';
      wrap.innerHTML = `<label>Контрольная фраза для прослушки (проверка тембра и ударений +)</label>
        <input id="testPhraseInp" value="Пр+ивет! Это пров+ерка г+олоса, т+емпа и уд+арений в с+истеме.">`;
      box.parentNode.insertBefore(wrap, box);
    }

    const list = window.ZV_PARSED || [];
    const optsHtml = list.length
      ? '<option value="">-- Выбрать голос (' + list.length + ') --</option>' + list.map(v => `<option value="${v.code}">${v.label} (${v.lang})</option>`).join('')
      : '';

    box.innerHTML = `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
      <tr style="color:var(--muted);text-align:left;border-bottom:1px solid var(--line)">
        <th style="padding:4px">Роль</th><th style="padding:4px">Голос Звукограм</th><th style="padding:4px;width:54px">Темп</th><th style="padding:4px;width:54px">Тон</th><th style="padding:4px;width:42px">Тест</th>
      </tr>` +
      DB.voices.map((v, i) => `
        <tr style="border-bottom:1px solid var(--line)">
          <td style="padding:6px 4px"><b>${v.slot}</b><br><span style="color:var(--muted)">${v.label.replace(/\s*\(.+\)/, '')}</span></td>
          <td style="padding:6px 4px">
            ${optsHtml ? `<select data-i="${i}" class="v-sel" style="margin-bottom:4px;padding:4px">${optsHtml}</select>` : ''}
            <input data-i="${i}" class="v-id" value="${v.voice_id || ''}" placeholder="Имя голоса" style="padding:4px">
          </td>
          <td style="padding:6px 4px"><input data-i="${i}" class="v-spd" type="text" inputmode="text" value="${v.speed ?? 1.0}" style="padding:4px"></td>
          <td style="padding:6px 4px"><input data-i="${i}" class="v-pch" type="text" inputmode="text" value="${v.pitch ?? 0}" style="padding:4px"></td>
          <td style="padding:6px 4px"><button class="sec btn-vtst" data-i="${i}" style="min-width:auto;padding:6px 8px">▶</button></td>
        </tr>`).join('') + `</table></div>`;

    box.querySelectorAll('.v-sel').forEach(s => {
      s.value = DB.voices[s.dataset.i].voice_id || '';
      s.onchange = async e => { DB.voices[e.target.dataset.i].voice_id = e.target.value; renderAudioUI(); await pushDB(); };
    });
    box.querySelectorAll('.v-id').forEach(inp => inp.onchange = async e => { DB.voices[e.target.dataset.i].voice_id = e.target.value.trim(); await pushDB(); });
    box.querySelectorAll('.v-spd').forEach(inp => inp.onchange = async e => { DB.voices[e.target.dataset.i].speed = parseFloat(e.target.value.replace(',', '.')) || 1.0; await pushDB(); });
    box.querySelectorAll('.v-pch').forEach(inp => inp.onchange = async e => { DB.voices[e.target.dataset.i].pitch = parseInt(e.target.value, 10) || 0; await pushDB(); });
    box.querySelectorAll('.btn-vtst').forEach(btn => btn.onclick = () => window.testSingleVoice(Number(btn.dataset.i)));
  };

  $('btnFetchVoices').onclick = async () => {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
    try {
      const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/voices', { method: 'POST', body: new URLSearchParams({ token: tok, email: mail }) });
      const data = await r.json();
      window.ZV_PARSED = extractVoices(data);
      renderAudioUI();
      $('audioResult').innerHTML = window.ZV_PARSED.length
        ? '<b>Найдено голосов: ' + window.ZV_PARSED.length + '</b>'
        : '<b>Сырой ответ API:</b><pre style="font-size:11px;white-space:pre-wrap">' + JSON.stringify(data).slice(0, 600) + '</pre>';
    } catch (e) { log('Ошибка API: ' + e.message); }
  };

  setTimeout(() => { if ($('btnFetchVoices')) $('btnFetchVoices').click(); }, 1100);
})();