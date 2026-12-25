// p26.js — Смысловая пунктуация (разделение бессоюзных фраз без искажения падежей)
(function patchSemanticPunctuation() {
  // 1. Ставим сильную модель для русского синтаксиса (если стояла слабая mini)
  if (DB?.config?.vsegpt_model === 'openai/gpt-4o-mini') {
    DB.config.vsegpt_model = 'openai/gpt-4o';
  }

  // 2. Переопределяем обработчик куска с жёстким запретом на искажение грамматики
  const origBtn = $('btnGenScript');
  if (!origBtn) return;

  async function processChunkStrict(ci, ki) {
    const vKey = localStorage.getItem('cb_vsegpt');
    const ck = DB.chapters[ci]?.chunks[ki];
    if (!ck) return;

    const active = [...$('sceneHeroesBox').querySelectorAll('input:checked')].map(el => DB.heroes[Number(el.value)]);
    const hCtx = active.map(h => `- ${h.name} [Слот: ${h.slot}]`).join('\n');
    const note = $('tunnelNote')?.value.trim();

    const sys = `Ты профессиональный литературный корректор аудиокниги. Твоя задача — расставить знаки препинания и разметку голосов, НЕ ИСКАЖАЯ авторский текст.

ПРАВИЛА СМЫСЛОВОЙ ПУНКТУАЦИИ (ГЛАВНОЕ):
1. НЕ СОАВТОРСТВУЙ: запрещено менять падежи, окончания, род слов или переставлять слова. Исправляй ТОЛЬКО явные опечатки в буквах («тёмно-бАрдовый» -> «тёмно-бордовый», «нар» -> «шар»).
2. РАЗДЕЛЯЙ СЛИПШИЕСЯ МЫСЛИ: в тексте могут быть пропущены запятые и точки между двумя законченными мыслями (пример: «День был жаркий мужчина шел на работу» -> исправь ТОЛЬКО знаками препинания: «День был жаркий. Мужчина шел на работу.»). Никогда не объединяй два разных подлежащих в абсурдную фразу!
3. ЦЕЛЬНОСТЬ: не разрывай одно предложение тегами или паузами. Ставь <break time="0.7s"/> ТОЛЬКО после завершённого предложения (. ! ? …) или при смене говорящего.

СХЕМА 5 ГОЛОСОВ:
- GG1 = Николай | GG2 = Наталья
- SET1 = ТОЛЬКО слова автора (никогда не ставь SET1 на реплики!)
- SET2 = ВСЕ второстепенные МУЖЧИНЫ (меняй dP -1.5..+1.5 и dS -0.1..+0.1 под каждого персонажа)
- SET3 = ВСЕ второстепенные ЖЕНЩИНЫ (меняй dP и dS под каждого персонажа)

Формат каждой строки:
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон | dP:0 | dS:0] Текст
Герои:\n${hCtx}\n${note ? 'Указание: ' + note : ''}`;

    const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: DB.config?.vsegpt_model || 'openai/gpt-4o',
        temperature: 0.2,
        messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }]
      })
    });
    const out = (await r.json()).choices?.[0]?.message?.content;
    if (!out) throw new Error('Пустой ответ API');
    ck.script = out;
    ck.status = 'сценарий';
  }

  origBtn.onclick = async () => {
    if (!localStorage.getItem('cb_vsegpt')) return log('Укажи ключ VseGPT во вкладке 5.');
    const checked = [...document.querySelectorAll('.batch-ck:checked')].map(el => el.value);
    const targets = checked.length ? checked : [$('selChunk')?.value].filter(Boolean);
    if (!targets.length) return log('Не выбран ни один кусок.');

    for (let i = 0; i < targets.length; i++) {
      const [ci, ki] = targets[i].split(':').map(Number);
      log(`Корректура [${i + 1}/${targets.length}]: ${DB.chapters[ci]?.title} — Кусок ${ki + 1}...`);
      try {
        await processChunkStrict(ci, ki);
        if (targets[i] === $('selChunk')?.value) $('scriptOut').value = DB.chapters[ci].chunks[ki].script;
      } catch (e) {
        log(`Ошибка на куске ${ki + 1}: ${e.message}`);
        break;
      }
    }
    if (window.renderTunnelUI) renderTunnelUI();
    await pushDB();
    if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
    log(`Готово! Проверено и размечено кусков: ${targets.length}.`);
  };
})();