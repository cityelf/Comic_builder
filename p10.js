(function initDynamicProsodyAndScript() {
  $('btnGenScript').onclick = async () => {
    const vKey = localStorage.getItem('cb_vsegpt');
    if (!vKey) return log('Укажи ключ VseGPT во вкладке 5.');
    const val = $('selChunk').value;
    if (!val) return log('Нет выбранного куска.');
    const [ci, ki] = val.split(':').map(Number);
    const ck = DB.chapters[ci].chunks[ki];

    const active = [...$('sceneHeroesBox').querySelectorAll('input:checked')].map(el => DB.heroes[Number(el.value)]);
    const hCtx = active.map(h => `- ${h.name} [Слот: ${h.slot}]: ${h.bio}`).join('\n');
    const note = $('tunnelNote').value.trim();

    const sys = `Ты редактор аудиоспектакля для синтезатора Звукограм. Преобразуй текст в сценарий:
1. Исправь опечатки и пунктуацию. Не лепи "+" в обычные слова — ставь "+" ТОЛЬКО в омографах (з+амок/зам+ок) и сложных именах.
2. Повествование автора (слот SET3, эмоция: история) и каждую реплику оформи построчно строго в формате:
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон] Текст
3. Если герой поет или напевает — ставь ЭМОЦИЯ: поет, а гласные в рифмах слегка протягивай (ооо, ааа) без дефисов.
4. Перед каждой фразой в диалоге указывай точную эмоцию (сарказм, весело, шепотом, нежно, злость, тревога и т.д.).
5. Между смысловыми абзацами и перед важными репликами ставь <break time="0.7s"/>.
6. Учитывай профили героев:
${hCtx || 'Распредели роли между GG1, GG2, SET1, SET2, SET3.'}
7. Сохраняй сюжет полностью без сокращений. ${note ? 'Указание: ' + note : ''}`;

    log('Туннель ВсеГПТ: собираю сценарий с эмоциями и паузами...');
    try {
      const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: DB.config?.vsegpt_model || 'openai/gpt-4o-mini', messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }] })
      });
      const out = (await r.json()).choices?.[0]?.message?.content;
      if (!out) throw new Error('Пустой ответ API');
      ck.script = out; ck.status = 'сценарий';
      $('scriptOut').value = out;
      if (window.renderTunnelUI) renderTunnelUI();
      log('Сценарий готов! Проверь и нажми «Сохранить правки».');
    } catch (e) { log('Ошибка ВсеГПТ: ' + e.message); }
  };

  $('btnRunTTS').onclick = async () => {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма.');
    let script = $('scriptOut')?.value.trim();
    if (!script) return log('Сценарий пуст.');
    if (window.applyPhonetics) script = window.applyPhonetics(script);

    const vMap = {};
    (DB.voices || []).forEach(v => { if (v.voice_id) vMap[v.slot] = v; });
    const def = vMap['SET3'] || vMap['GG1'] || Object.values(vMap)[0];
    if (!def) return log('Заполни хотя бы один голос в таблице.');

    let ttsBody = '';
    for (const line of script.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
      const m = line.match(/^\[СЛОТ:\s*(\w+)\s*\|\s*ГОВОРИТ:\s*([^|\]]+)\|\s*ЭМОЦИЯ:\s*([^\]]+)\]\s*(.+)$/i);
      const slot = m ? m[1].toUpperCase() : 'SET3';
      const emo = m ? m[3].trim().toLowerCase() : 'история';
      const txt = m ? m[4] : line.replace(/^\[[^\]]+\]\s*/, '');
      const v = vMap[slot] || def;

      let spd = parseFloat(v.speed ?? 1.0);
      let pch = parseFloat(v.pitch ?? 0);

      if (/по[её]т|напев|песн/.test(emo)) {
        spd = Math.max(0.5, +(spd - 0.15).toFixed(2));
      } else if (slot === 'SET3' || /истор|автор/.test(emo)) {
        spd = Math.max(0.5, +(spd - 0.05).toFixed(2));
        pch = +(pch - 0.5).toFixed(2);
      }

      const spdAttr = spd !== 1 ? ` speed="${spd}"` : '';
      const pchAttr = pch !== 0 ? ` pitch="${pch}"` : '';
      ttsBody += `<voice name="${v.voice_id}"${spdAttr}${pchAttr}>${txt}</voice>\n`;
    }

    log('Отправляю в Звукограм (/longtext) с динамическим темпом и тоном...');
    try {
      const fd = new URLSearchParams({ token: tok, email: mail, voice: def.voice_id, text: ttsBody, format: 'mp3' });
      const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/longtext', { method: 'POST', body: fd });
      const res = await r.json();
      $('audioResult').innerHTML = '<b>Ответ Звукограма:</b><pre style="white-space:pre-wrap;font-size:12px;margin:6px 0 0">' + JSON.stringify(res, null, 2) + '</pre>';
      if (window.updateBalances) updateBalances();
    } catch (e) { log('Ошибка TTS: ' + e.message); }
  };
})();