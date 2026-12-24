(function initPersistentCastAndPhonetics() {
  // Авто-сохранение исправленного ударения в GitHub
  setTimeout(() => {
    const btn = $('btnApplyStress');
    if (btn) {
      btn.onclick = async () => {
        const f = $('stressFrom').value.trim(), t = $('stressTo').value.trim();
        if (!f || !t) return log('Заполни оба поля замены.');
        $('scriptOut').value = $('scriptOut').value.split(f).join(t);
        const lines = (DB.phonetics || '').split(/\n+/).filter(l => l && !l.startsWith(f + '='));
        lines.push(f + '=' + t);
        DB.phonetics = lines.join('\n');
        log(`Ударение закреплено в базе: ${f} → ${t}`);
        await pushDB();
      };
    }
  }, 1400);

  // Извлечение и фиксация новых второстепенных героев из сценария
  window.syncCastFromScript = async function(scriptText) {
    let added = 0;
    const re = /^\[СЛОТ:\s*(\w+)\s*\|\s*ГОВОРИТ:\s*([^|\]]+?)\s*\|[^\]]*?dP:\s*([+-]?\d+(?:\.\d+)?)\s*\|\s*dS:\s*([+-]?\d+(?:\.\d+)?)\]/gm;
    let m;
    while ((m = re.exec(scriptText)) !== null) {
      const slot = m[1].toUpperCase();
      const name = m[2].trim();
      const dp = parseFloat(m[3]) || 0;
      const ds = parseFloat(m[4]) || 0;
      if (slot === 'SET1' || /автор|рассказчик/i.test(name)) continue;
      if (!DB.heroes.some(h => h.name.toLowerCase() === name.toLowerCase())) {
        DB.heroes.push({ name, slot, dp, ds, bio: 'Авто-роль из сценария' });
        added++;
      }
    }
    if (added > 0) {
      if (window.renderTunnelUI) renderTunnelUI();
      await pushDB();
      log(`В единую базу занесено новых героев: ${added}`);
    }
  };

  // Переопределяем генератор сценария с передачей закрепленных dP/dS всех известных героев
  $('btnGenScript').onclick = async () => {
    const vKey = localStorage.getItem('cb_vsegpt');
    if (!vKey) return log('Укажи ключ VseGPT во вкладке 5.');
    const val = $('selChunk').value;
    if (!val) return log('Сначала загрузи главу во вкладке 1.');
    const [ci, ki] = val.split(':').map(Number);
    const ck = DB.chapters[ci].chunks[ki];

    const castList = (DB.heroes || []).map(h =>
      `- ${h.name} [СЛОТ: ${h.slot} | dP:${h.dp ?? 0} | dS:${h.ds ?? 0}]: ${h.bio || ''}`
    ).join('\n');
    const note = $('tunnelNote').value.trim();

    const sys = `Ты режиссер аудиоспектакля. Преобразуй фрагмент книги в размеченный сценарий:
1. Исправь опечатки. Ставь "+" ТОЛЬКО в омографах (з+амок/зам+ок) и редких именах.
2. ЗАКРЕПЛЕННЫЕ ПЕРСОНАЖИ (для них ОБЯЗАТЕЛЬНО используй строго указанный СЛОТ, dP и dS без изменений!):
${castList || '- Николай [СЛОТ: GG1 | dP:0 | dS:0]\n- Наталья [СЛОТ: GG2 | dP:0 | dS:0]'}
3. Правила для НОВЫХ персонажей (кого нет в списке выше):
- Автор / Повествование: СЛОТ: SET1 | dP:-0.5 | dS:-0.05
- Новый мужской персонаж: СЛОТ: SET2 — подбери dP (-3.5..+3.0) и dS (-0.12..+0.1) под возраст/типаж.
- Новый женский персонаж: СЛОТ: SET3 — подбери dP (-3.0..+3.0) и dS (-0.10..+0.1) под возраст/типаж.
4. Формат КАЖДОЙ строки строго:
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон | dP:0 | dS:0] Текст
5. Перед каждой репликой в диалоге пиши точную эмоцию (сарказм, весело, шепотом, нежно, злость, поет и т.д.). Если поет — ставь dS:-0.15. Между абзацами ставь <break time="0.7s"/>.
6. В САМОМ КОНЦЕ ответа добавь блок:
===СЛОВА===
список всех имен собственных и сложных слов из куска через запятую (с +).
${note ? 'Указание: ' + note : ''}`;

    log('Анализ фрагмента (Claude Sonnet 4) с учетом базы героев...');
    try {
      const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: DB.config?.vsegpt_model || 'anthropic/claude-sonnet-4', messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }] })
      });
      const rawOut = (await r.json()).choices?.[0]?.message?.content;
      if (!rawOut) throw new Error('Пустой ответ API');

      const parts = rawOut.split('===СЛОВА===');
      let scriptText = parts[0].trim();
      if (window.applyPhonetics) scriptText = window.applyPhonetics(scriptText);
      const wordsList = (parts[1] || '').split(/[,;\n]+/).map(w => w.trim()).filter(Boolean);

      ck.script = scriptText; ck.status = 'сценарий';
      $('scriptOut').value = scriptText;
      const chips = $('stressWordsChips');
      if (chips) {
        chips.innerHTML = wordsList.map(w => `<button class="sec" style="flex:0;min-width:auto;padding:4px 8px;font-size:12px" onclick="$('stressFrom').value='${w.replace(/\+/g, '')}';$('stressTo').value='${w}'">${w}</button>`).join('');
      }
      await window.syncCastFromScript(scriptText);
      if (window.renderTunnelUI) renderTunnelUI();
      if (window.updateBalances) updateBalances();
      log('Сценарий готов, новые герои закреплены в БД.');
    } catch (e) { log('Ошибка ВсеГПТ: ' + e.message); }
  };
})();