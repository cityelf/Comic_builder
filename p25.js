// p25.js — Цельные предложения без разрыва паузами + пакетная обработка кусков
(function patchSyntaxAndBatch() {
  // Авто-склейка случайно разорванных предложений в сценарии
  function cleanBrokenSentences(script) {
    const lines = script.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const cur = lines[i];
      if (/^<break/i.test(cur)) {
        const prev = out[out.length - 1] || '';
        const next = lines[i + 1] || '';
        const prevText = prev.replace(/^\[[^\]]+\]\s*/, '').trim();
        const nextText = next.replace(/^\[[^\]]+\]\s*/, '').trim();
        // Если предыдущая строка не кончилась на . ! ? … или следующая с маленькой буквы — убираем разрыв
        if (prevText && !/[.!?…»"]$/.test(prevText) && nextText && /^[а-яёa-z,–—-]/.test(nextText)) {
          continue;
        }
      }
      out.push(cur);
    }
    return out.join('\n\n');
  }

  // Переопределяем генератор сценария: цельный синтаксис + пакетный режим
  async function processSingleChunk(ci, ki) {
    const vKey = localStorage.getItem('cb_vsegpt');
    const ck = DB.chapters[ci]?.chunks[ki];
    if (!ck) return;

    const active = [...$('sceneHeroesBox').querySelectorAll('input:checked')].map(el => DB.heroes[Number(el.value)]);
    const hCtx = active.map(h => `- ${h.name} [Слот: ${h.slot}]`).join('\n');
    const note = $('tunnelNote')?.value.trim();

    const sys = `Ты редактор аудиоспектакля. Преобразуй текст в сценарий по ЖЁСТКИМ правилам:
1. ЦЕЛЬНОСТЬ ПРЕДЛОЖЕНИЙ (КРИТИЧНО):
   - НИКОГДА не разрывай одно предложение на две строки или два тега!
   - ЗАПРЕЩЕНО ставить <break> внутри предложения, между подлежащим и сказуемым или перед союзами (и, а, но, что, который).
   - Тег <break time="0.7s"/> ставится ТОЛЬКО после полностью законченного предложения (после точки, !, ? или …) или при смене говорящего.
   - НЕ сжимай и НЕ пересказывай сложные описания! Сохраняй все прилагательные, обороты и детали 1-в-1, меняя только явные опечатки по смыслу («тёмно-бАрдовый» -> «тёмно-бордовый», «нар» -> «шар»).
2. СХЕМА 5 ГОЛОСОВ:
   - GG1 = Николай | GG2 = Наталья
   - SET1 = ТОЛЬКО авторское повествование (никогда на реплики!)
   - SET2 = ВСЕ второстепенные МУЖСКИЕ роли (меняй dP -1.5..+1.5 и dS -0.1..+0.1)
   - SET3 = ВСЕ второстепенные ЖЕНСКИЕ роли (меняй dP и dS)
3. Формат строки:
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон | dP:0 | dS:0] Полное цельное предложение.
Герои:\n${hCtx}\n${note ? 'Указание: ' + note : ''}`;

    const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: DB.config?.vsegpt_model || 'openai/gpt-4o-mini', messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }] })
    });
    const rawOut = (await r.json()).choices?.[0]?.message?.content;
    if (!rawOut) throw new Error('Пустой ответ API');
    ck.script = cleanBrokenSentences(rawOut);
    ck.status = 'сценарий';
  }

  $('btnGenScript').onclick = async () => {
    if (!localStorage.getItem('cb_vsegpt')) return log('Укажи ключ VseGPT во вкладке 5.');
    const checked = [...document.querySelectorAll('.batch-ck:checked')].map(el => el.value);
    const targets = checked.length ? checked : [$('selChunk')?.value].filter(Boolean);
    if (!targets.length) return log('Не выбран ни один кусок.');

    for (let i = 0; i < targets.length; i++) {
      const [ci, ki] = targets[i].split(':').map(Number);
      log(`Обработка [${i + 1}/${targets.length}]: ${DB.chapters[ci]?.title} — Кусок ${ki + 1}...`);
      try {
        await processSingleChunk(ci, ki);
        if (targets[i] === $('selChunk')?.value) $('scriptOut').value = DB.chapters[ci].chunks[ki].script;
      } catch (e) {
        log(`Ошибка на куске ${ki + 1}: ${e.message}`);
        break;
      }
    }
    if (window.renderTunnelUI) renderTunnelUI();
    await pushDB();
    if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
    log(`Готово! Обработано кусков: ${targets.length}.`);
  };

  // Добавляем компактный список чекбоксов для пакетной обработки во вкладку 2
  const origRender = window.renderTunnelUI;
  window.renderTunnelUI = function() {
    if (origRender) origRender();
    const sel = $('selChunk');
    if (!sel) return;
    let box = $('batchChunksBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'batchChunksBox';
      box.className = 'card-item';
      box.style.cssText = 'max-height:130px;overflow-y:auto;font-size:12px;margin-top:6px';
      sel.parentNode.insertBefore(box, sel.nextSibling);
    }
    box.innerHTML = '<div style="color:var(--muted);margin-bottom:4px">Пакетный выбор (отметь несколько, чтобы прогнать подряд):</div>' +
      (DB.chapters || []).map((ch, ci) =>
        (ch.chunks || []).map((ck, ki) => `
          <label style="display:flex;align-items:center;gap:6px;margin:3px 0;color:var(--txt)">
            <input type="checkbox" class="batch-ck" value="${ci}:${ki}" style="width:auto">
            <span>${ck.status === 'сценарий' ? '✅' : '⏳'} ${ch.title} — Кусок ${ki + 1}/${ch.chunks.length}</span>
          </label>`).join('')
      ).join('');
  };
  setTimeout(() => { if (window.renderTunnelUI) renderTunnelUI(); }, 1500);
})();