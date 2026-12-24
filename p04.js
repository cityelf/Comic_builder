(function initVoiceTester() {
  const origRender = window.renderAudioUI;
  window.renderAudioUI = function() {
    if (origRender) origRender();
    const box = $('voicesBox');
    if (!box) return;
    if (!$('testPhraseInp')) {
      const wrap = document.createElement('div');
      wrap.style.marginBottom = '8px';
      wrap.innerHTML = `<label>Контрольная фраза для прослушки (проверка тембра и ударений +)</label>
        <input id="testPhraseInp" value="Пр+ивет! Это пров+ерка г+олоса, т+емпа и уд+арений в с+истеме.">`;
      box.parentNode.insertBefore(wrap, box);
    }
    const rows = box.querySelectorAll('tr');
    rows.forEach((tr, idx) => {
      if (idx === 0) {
        if (!tr.querySelector('.th-tst')) tr.insertAdjacentHTML('beforeend', '<th class="th-tst" style="padding:4px;width:42px">Тест</th>');
      } else if (!tr.querySelector('.btn-vtst')) {
        const vIdx = idx - 1;
        tr.insertAdjacentHTML('beforeend', `<td style="padding:6px 4px"><button class="sec btn-vtst" data-i="${vIdx}" style="min-width:auto;padding:6px 8px">▶</button></td>`);
      }
    });
    box.querySelectorAll('.btn-vtst').forEach(btn => {
      btn.onclick = () => testSingleVoice(Number(btn.dataset.i));
    });
  };

  window.testSingleVoice = async function(idx) {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
    const v = DB.voices[idx];
    if (!v || !v.voice_id) return log('Сначала выбери голос для слота ' + (v?.slot || idx));
    const phrase = $('testPhraseInp')?.value.trim() || 'Пр+ивет! Пров+ерка г+олоса.';

    log('Тест голоса ' + v.voice_id + ' (темп ' + (v.speed ?? 1) + ', тон ' + (v.pitch ?? 0) + ')...');
    try {
      const fd = new URLSearchParams({
        token: tok, email: mail, voice: v.voice_id, text: phrase, format: 'mp3',
        speed: String(v.speed ?? 1.0), pitch: String(v.pitch ?? 0)
      });
      const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/text', { method: 'POST', body: fd });
      const res = await r.json();
      if (res.file) {
        $('audioResult').innerHTML = `<b>Тест (${v.slot} — ${v.voice_id}):</b><audio controls autoplay src="${res.file}" style="width:100%;margin-top:6px"></audio>`;
        if (window.updateBalances) updateBalances();
      } else {
        $('audioResult').innerHTML = '<b>Ответ API:</b> ' + JSON.stringify(res);
      }
    } catch (e) { log('Ошибка теста голоса: ' + e.message); }
  };

  setTimeout(() => { if (window.renderAudioUI) renderAudioUI(); }, 900);
})();