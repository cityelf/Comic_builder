// p24.js — Автосохранение правок, схема 5 голосов (М/Ж универсалы) и навигация озвучки
(function patchVoicesAndNavigation() {
  // 1. Обновляем подписи слотов под реальную схему 5 голосов
  const slotLabels = {
    GG1: 'ГГ 1 (Николай)',
    GG2: 'ГГ 2 (Наталья)',
    SET1: 'Автор / Рассказчик (Топтыгин)',
    SET2: 'Второстепенные МУЖСКИЕ (Антон + тон)',
    SET3: 'Второстепенные ЖЕНСКИЕ (Анфиса + тон)'
  };
  document.querySelectorAll('#heroSlot option').forEach(o => {
    if (slotLabels[o.value]) o.textContent = slotLabels[o.value];
  });

  // 2. Автосохранение ручных правок в редакторе сценария (#scriptOut)
  const outEl = $('scriptOut');
  if (outEl) {
    outEl.oninput = () => {
      const val = $('selChunk')?.value;
      if (!val) return;
      const [ci, ki] = val.split(':').map(Number);
      if (DB.chapters[ci]?.chunks[ki]) {
        DB.chapters[ci].chunks[ki].script = outEl.value;
        DB.chapters[ci].chunks[ki].status = 'сценарий';
      }
    };
    outEl.onchange = async () => {
      await pushDB();
      if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
      log('Ручные правки автоматически сохранены в БД!');
    };
  }

  // 3. Усиленный промпт ВсеГПТ: контекстные опечатки + строгое разделение М/Ж и Автора
  const btnGen = $('btnGenScript');
  if (btnGen) {
    btnGen.onclick = async () => {
      const vKey = localStorage.getItem('cb_vsegpt');
      if (!vKey) return log('Укажи ключ VseGPT во вкладке 5.');
      const val = $('selChunk')?.value;
      if (!val) return log('Выбери главу и кусок.');
      const [ci, ki] = val.split(':').map(Number);
      const ck = DB.chapters[ci].chunks[ki];

      const active = [...$('sceneHeroesBox').querySelectorAll('input:checked')].map(el => DB.heroes[Number(el.value)]);
      const hCtx = active.map(h => `- ${h.name} [Слот: ${h.slot}]`).join('\n');
      const note = $('tunnelNote')?.value.trim();

      const sys = `Ты редактор аудиоспектакля. Преобразуй текст в сценарий:
1. КОНТЕКСТНЫЙ КОРРЕКТОР: исправь все опечатки по смыслу (например: «тёмно-бАрдовый» -> «тёмно-бордовый», «нар» -> «шар», опечатки в падежах и окончаниях).
2. ЖЁСТКАЯ СХЕМА 5 ГОЛОСОВ:
   - GG1 = Николай (главный герой)
   - GG2 = Наталья (главная героиня)
   - SET1 = ТОЛЬКО слова автора / описание / повествование (никогда не ставь SET1 на реплики персонажей!)
   - SET2 = ВСЕ второстепенные МУЖСКИЕ персонажи (Алексей, Максим, Андрей, парень, хулиган, охранник и др.) — меняй им dP (-1.5..+1.5) и dS (-0.1..+0.1), чтобы голоса различались!
   - SET3 = ВСЕ второстепенные ЖЕНСКИЕ персонажи (Кассир, Юля, Кристина, Галя, тёща, девушка и др.) — меняй им dP и dS!
3. Формат каждой строки (между репликами ставь <break time="0.7s"/>):
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон | dP:0 | dS:0] Текст
Известные герои:\n${hCtx}\n${note ? 'Указание: ' + note : ''}`;

      log('Туннель ВсеГПТ: корректура + разметка 5 голосов...');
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
        await pushDB();
        if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
        log('Сценарий готов и сохранен в БД!');
      } catch (e) { log('Ошибка ВсеГПТ: ' + e.message); }
    };
  }

  // 4. Наглядная сводка во вкладке 3: ЧТО конкретно пойдёт в озвучку и КЕМ читается
  const origUpdate = window.updateAudioScriptsDropdown;
  window.updateAudioScriptsDropdown = function() {
    if (origUpdate) origUpdate();
    const sel = $('selAudioReadyScript');
    const prev = $('audioScriptPreview');
    if (!sel || !prev || !sel.value) return;
    const [ci, ki] = sel.value.split(':').map(Number);
    const ch = DB.chapters[ci];
    const ck = ch?.chunks[ki];
    if (!ck) return;

    const counts = { GG1: 0, GG2: 0, SET1: 0, SET2: 0, SET3: 0 };
    (ck.script || '').replace(/\[СЛОТ:\s*(GG1|GG2|SET1|SET2|SET3)/gi, (_, s) => {
      counts[s.toUpperCase()]++;
    });
    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v.voice_id || v.slot]));
    prev.style.maxHeight = 'none';
    prev.innerHTML = `
      <div style="margin-top:6px;padding:6px;border-radius:6px;background:var(--card);color:var(--txt)">
        <b>К озвучке:</b> ${ch.title} — Кусок ${ki + 1}/${ch.chunks.length} (${(ck.script || '').length} зн.)<br>
        <span style="font-size:11px;color:var(--muted)">
          Автор (${vMap.SET1}): <b>${counts.SET1}</b> |
          Николай (${vMap.GG1}): <b>${counts.GG1}</b> |
          Наталья (${vMap.GG2}): <b>${counts.GG2}</b> |
          Муж. втор. (${vMap.SET2}): <b>${counts.SET2}</b> |
          Жен. втор. (${vMap.SET3}): <b>${counts.SET3}</b>
        </span>
      </div>`;
  };
  setTimeout(() => { if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown(); }, 1800);
})();