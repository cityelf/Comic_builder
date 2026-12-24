(function initFullCombatPipeline() {
  // Добавляем панель быстрой правки ударений на 2-ю вкладку
  function ensureStressPanel() {
    const out = $('scriptOut');
    if (!out || $('stressHelperBox')) return;
    const box = document.createElement('div');
    box.id = 'stressHelperBox';
    box.className = 'card-item';
    box.style.marginTop = '8px';
    box.innerHTML = `<label style="margin-top:0">Имена и сложные слова куска (нажми/поправь ударение + и жми «Применить»)</label>
      <div id="stressWordsChips" class="row" style="margin-bottom:6px"></div>
      <div class="row">
        <input id="stressFrom" placeholder="Слово в тексте" style="flex:1">
        <input id="stressTo" placeholder="С уд+арением" style="flex:1">
        <button id="btnApplyStress" class="sec" style="flex:0;min-width:95px">Заменить</button>
      </div>`;
    out.parentNode.insertBefore(box, out);

    $('btnApplyStress').onclick = () => {
      const f = $('stressFrom').value.trim(), t = $('stressTo').value.trim();
      if (!f || !t) return log('Заполни оба поля замены.');
      $('scriptOut').value = $('scriptOut').value.split(f).join(t);
      DB.phonetics = ((DB.phonetics || '') + '\n' + f + '=' + t).trim();
      log(`Заменено: ${f} → ${t}`);
    };
  }

  // Переопределяем генерацию сценария (Вкладка 2)
  $('btnGenScript').onclick = async () => {
    const vKey = localStorage.getItem('cb_vsegpt');
    if (!vKey) return log('Укажи ключ VseGPT во вкладке 5.');
    const val = $('selChunk').value;
    if (!val) return log('Сначала загрузи главу во вкладке 1.');
    const [ci, ki] = val.split(':').map(Number);
    const ck = DB.chapters[ci].chunks[ki];

    const active = [...$('sceneHeroesBox').querySelectorAll('input:checked')].map(el => DB.heroes[Number(el.value)]);
    const hCtx = active.map(h => `- ${h.name} [Слот: ${h.slot}]: ${h.bio}`).join('\n');
    const note = $('tunnelNote').value.trim();

    const sys = `Ты режиссер и редактор аудиоспектакля. Преобразуй фрагмент книги в размеченный сценарий для озвучки:
1. Исправь все опечатки. Не ставь "+" в обычные слова — ставь "+" ТОЛЬКО в омографах (з+амок/зам+ок) и неочевидных именах.
2. Распределение голосов:
- GG1: Николай (ГГ 1), dP:0 dS:0
- GG2: Наталья (ГГ 2), dP:0 dS:0
- SET1: Автор / Повествование, dP:-0.5 dS:-0.05
- SET2: Любые второстепенные мужские роли — ОБЯЗАТЕЛЬНО подбери сдвиг тона (dP от -3.5 до +3.0) и темпа (dS от -0.12 до +0.1) под возраст и характер персонажа!
- SET3: Любые второстепенные женские роли — ОБЯЗАТЕЛЬНО подбери сдвиг тона (dP от -3.0 до +3.0) и темпа (dS от -0.10 до +0.1) под возраст и характер!
3. Формат КАЖДОЙ строки строго:
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон | dP:0 | dS:0] Текст
4. Перед каждой фразой в диалоге указывай точную эмоцию (сарказм, весело, шепотом, нежно, злость, поет и т.д.). Если поет — ставь dS:-0.15.
5. Между абзацами ставь <break time="0.7s"/>.
6. В САМОМ КОНЦЕ ответа добавь блок:
===СЛОВА===
список всех имен собственных и редких слов из куска через запятую (с расставленными +).
Профили героев:
${hCtx || 'Используй стандартные роли.'}
${note ? 'Указание: ' + note : ''}`;

    log('Анализ фрагмента через Claude Sonnet 4...');
    try {
      const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: DB.config?.vsegpt_model || 'anthropic/claude-sonnet-4', messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }] })
      });
      const rawOut = (await r.json()).choices?.[0]?.message?.content;
      if (!rawOut) throw new Error('Пустой ответ API');

      const parts = rawOut.split('===СЛОВА===');
      const scriptText = parts[0].trim();
      const wordsList = (parts[1] || '').split(/[,;\n]+/).map(w => w.trim()).filter(Boolean);

      ck.script = scriptText; ck.status = 'сценарий';
      $('scriptOut').value = scriptText;
      ensureStressPanel();

      const chips = $('stressWordsChips');
      if (chips) {
        chips.innerHTML = wordsList.map(w => `<button class="sec" style="flex:0;min-width:auto;padding:4px 8px;font-size:12px" onclick="$('stressFrom').value='${w.replace(/\+/g, '')}';$('stressTo').value='${w}'">${w}</button>`).join('');
      }
      if (window.renderTunnelUI) renderTunnelUI();
      if (window.updateBalances) updateBalances();
      log('Сценарий готов! Проверь имена в плашках выше и жми «Отправить в Звукограм» на вкладке 3.');
    } catch (e) { log('Ошибка ВсеГПТ: ' + e.message); }
  };

  // Боевая озвучка готового сценария с вкладки 2 (по нажатию «Отправить в Звукограм» на вкладке 3)
  $('btnRunTTS').onclick = async () => {
    let script = $('scriptOut')?.value.trim();
    if (!script) return log('Сначала собери сценарий на вкладке 2.');
    if (window.applyPhonetics) script = window.applyPhonetics(script);

    const vMap = {};
    (DB.voices || []).forEach(v => { if (v.voice_id) vMap[v.slot] = v; });
    const def = vMap.SET1 || vMap.GG1 || Object.values(vMap)[0];
    if (!def) return log('Заполни голоса в таблице.');

    const queue = [];
    for (const line of script.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
      const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*?dP:\s*([+-]?\d+(?:\.\d+)?)\s*\|\s*dS:\s*([+-]?\d+(?:\.\d+)?)\]\s*(.+)$/i);
      const slot = m ? m[1].toUpperCase() : 'SET1';
      const dp = m ? parseFloat(m[2]) : 0;
      const ds = m ? parseFloat(m[3]) : 0;
      const txt = m ? m[4] : line.replace(/^\[[^\]]+\]\s*/, '');
      const v = vMap[slot] || def;

      queue.push({
        voice: v.voice_id,
        speed: Math.max(0.5, +(parseFloat(v.speed ?? 1) + ds).toFixed(2)),
        pitch: +(parseFloat(v.pitch ?? 0) + dp).toFixed(2),
        text: txt
      });
    }

    try { await window.renderMultiVoiceTrack(queue, $('audioResult')); }
    catch (e) { log('Ошибка озвучки куска: ' + e.message); }
  };

  setTimeout(ensureStressPanel, 1200);
})();