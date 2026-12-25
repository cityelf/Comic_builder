// p28.js — Вычитка с вопросами перед фиксацией в БД + кнопки навигации
(function patchReviewAndNav() {
  // 1. Кнопки быстрого выбора во вкладке 2
  const origRender = window.renderTunnelUI;
  window.renderTunnelUI = function() {
    if (origRender) origRender();
    const box = $('batchChunksBox');
    if (!box || $('batchQuickRow')) return;

    const row = document.createElement('div');
    row.id = 'batchQuickRow';
    row.className = 'row';
    row.style.marginBottom = '6px';
    row.innerHTML = `
      <button type="button" class="sec" id="btnSelChapterAll" style="padding:5px 8px;font-size:12px">Отметить всю главу</button>
      <button type="button" class="sec" id="btnSelChapterNone" style="padding:5px 8px;font-size:12px">Снять все</button>
    `;
    box.insertBefore(row, box.firstChild);

    $('btnSelChapterAll').onclick = () => {
      const curChap = ($('selChunk')?.value || '0:0').split(':')[0];
      box.querySelectorAll('.batch-ck').forEach(cb => cb.checked = cb.value.startsWith(curChap + ':'));
    };
    $('btnSelChapterNone').onclick = () => {
      box.querySelectorAll('.batch-ck').forEach(cb => cb.checked = false);
    };
  };

  // 2. Генератор с блоком вопросов (спорные слова + новые персонажи) перед записью в БД
  async function analyzeWithQuestions(ci, ki) {
    const vKey = localStorage.getItem('cb_vsegpt');
    const ck = DB.chapters[ci]?.chunks[ki];
    if (!ck) return null;

    const known = (DB.heroes || []).map(h => `${h.name} [${h.slot}]`).join(', ');
    const note = $('tunnelNote')?.value.trim();

    const sys = `Ты корректор аудиоспектакля. Верни ответ СТРОГО в 2 блоках с разделителем ===QUESTIONS===:

БЛОК 1 (до разделителя): размеченный сценарий без искажения падежей и грамматики.
- Исправь только явные опечатки букв («тёмно-бАрдовый» -> «тёмно-бордовый», «нар» -> «шар»).
- Не разрывай одно предложение тегами и паузами. <break time="0.7s"/> ставь только после . ! ? … или при смене голоса.
- Голоса: GG1=Николай | GG2=Наталья | SET1=ТОЛЬКО автор | SET2=втор. мужские (меняй dP/dS) | SET3=втор. женские (меняй dP/dS).
- Формат: [СЛОТ: ... | ГОВОРИТ: Имя | ЭМОЦИЯ: тон | dP:0 | dS:0] Текст

===QUESTIONS===
БЛОК 2 (после разделителя): валидный JSON-объект со спорными местами из этого куска:
{
  "words": [{"orig": "слово из текста", "fix": "вариант с ударением+ или правкой", "note": "почему спорно"}],
  "new_heroes": [{"name": "Имя нового персонажа (не из списка известных)", "slot": "SET2 или SET3", "note": "кто это"}]
}
Известные герои: ${known || 'нет'}. ${note ? 'Указание: ' + note : ''}`;

    const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: DB.config?.vsegpt_model || 'anthropic/claude-sonnet-4',
        temperature: 0.2,
        messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }]
      })
    });
    const content = (await r.json()).choices?.[0]?.message?.content || '';
    const [scriptPart, qPart] = content.split('===QUESTIONS===');
    let questions = { words: [], new_heroes: [] };
    try {
      const m = (qPart || '').match(/\{[\s\S]*\}/);
      if (m) questions = JSON.parse(m[0]);
    } catch (_) {}
    return { script: (scriptPart || '').trim(), questions };
  }

  function showQuestionsCard(ci, ki, draftScript, questions) {
    let card = $('reviewQuestionsCard');
    if (!card) {
      card = document.createElement('div');
      card.id = 'reviewQuestionsCard';
      card.className = 'card-item';
      card.style.borderColor = 'var(--warn)';
      $('scriptOut').parentNode.insertBefore(card, $('scriptOut'));
    }
    const wHtml = (questions.words || []).map((w, i) => `
      <div style="margin:6px 0;padding:6px;background:var(--card);border-radius:6px">
        <div style="font-size:12px;color:var(--muted)">Спорное слово: <b>${w.orig}</b> (${w.note || 'проверь'})</div>
        <input class="q-word-inp" data-orig="${w.orig}" value="${w.fix || w.orig}" style="margin-top:4px">
      </div>`).join('');

    const hHtml = (questions.new_heroes || []).map((h, i) => `
      <div style="margin:6px 0;padding:6px;background:var(--card);border-radius:6px">
        <div style="font-size:12px;color:var(--muted)">Новый персонаж: <b>${h.name}</b> (${h.note || ''})</div>
        <select class="q-hero-sel" data-name="${h.name}" style="margin-top:4px">
          <option value="SET2" ${h.slot === 'SET2' ? 'selected' : ''}>SET2 — Втор. МУЖСКОЙ (Антон)</option>
          <option value="SET3" ${h.slot === 'SET3' ? 'selected' : ''}>SET3 — Втор. ЖЕНСКИЙ (Анфиса)</option>
          <option value="GG1" ${h.slot === 'GG1' ? 'selected' : ''}>GG1 — Николай</option>
          <option value="GG2" ${h.slot === 'GG2' ? 'selected' : ''}>GG2 — Наталья</option>
          <option value="SET1" ${h.slot === 'SET1' ? 'selected' : ''}>SET1 — Автор (Топтыгин)</option>
        </select>
      </div>`).join('');

    card.innerHTML = `
      <b style="color:var(--warn)">Уточнения перед записью в БД (${DB.chapters[ci]?.title} — Кусок ${ki + 1}):</b>
      ${wHtml || '<div style="font-size:12px;color:var(--muted);margin-top:4px">Спорных слов не найдено.</div>'}
      ${hHtml || '<div style="font-size:12px;color:var(--muted);margin-top:4px">Новых персонажей не найдено.</div>'}
      <div class="row">
        <button type="button" class="ok" id="btnConfirmReview">Применить ответы и сохранить в БД</button>
      </div>`;

    $('btnConfirmReview').onclick = async () => {
      let finalScript = $('scriptOut').value;
      const phonLines = (DB.phonetics || '').split('\n').filter(Boolean);

      card.querySelectorAll('.q-word-inp').forEach(inp => {
        const orig = inp.dataset.orig.trim();
        const fix = inp.value.trim();
        if (orig && fix && orig !== fix) {
          finalScript = finalScript.split(orig).join(fix);
          if (!phonLines.some(l => l.startsWith(orig + '='))) phonLines.push(`${orig}=${fix}`);
        }
      });

      card.querySelectorAll('.q-hero-sel').forEach(sel => {
        const name = sel.dataset.name.trim();
        const slot = sel.value;
        if (name && !DB.heroes.some(h => h.name.toLowerCase() === name.toLowerCase())) {
          DB.heroes.push({ name, slot, dp: 0, ds: 0, bio: 'Подтверждено при вычитке' });
        }
      });

      DB.phonetics = phonLines.join('\n');
      DB.chapters[ci].chunks[ki].script = finalScript;
      DB.chapters[ci].chunks[ki].status = 'сценарий';
      $('scriptOut').value = finalScript;
      card.remove();
      if (window.renderTunnelUI) renderTunnelUI();
      await pushDB();
      if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
      log('Ответы применены, словарь и герои обновлены в БД!');
    };
  }

  $('btnGenScript').onclick = async () => {
    if (!localStorage.getItem('cb_vsegpt')) return log('Укажи ключ VseGPT во вкладке 5.');
    const checked = [...document.querySelectorAll('.batch-ck:checked')].map(el => el.value);
    const targets = checked.length ? checked : [$('selChunk')?.value].filter(Boolean);
    if (!targets.length) return log('Не выбран ни один кусок.');

    for (let i = 0; i < targets.length; i++) {
      const [ci, ki] = targets[i].split(':').map(Number);
      log(`Вычитка [${i + 1}/${targets.length}]: ${DB.chapters[ci]?.title} — Кусок ${ki + 1}...`);
      try {
        const res = await analyzeWithQuestions(ci, ki);
        if (!res) continue;
        if (targets.length === 1) {
          $('scriptOut').value = res.script;
          showQuestionsCard(ci, ki, res.script, res.questions);
          log('Проверь вопросы выше и нажми «Применить ответы и сохранить в БД».');
          return;
        } else {
          DB.chapters[ci].chunks[ki].script = res.script;
          DB.chapters[ci].chunks[ki].status = 'сценарий';
        }
      } catch (e) {
        log(`Ошибка на куске ${ki + 1}: ${e.message}`);
        break;
      }
    }
    if (window.renderTunnelUI) renderTunnelUI();
    await pushDB();
    if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
    log(`Пакет готов! Обработано кусков: ${targets.length}.`);
  };

  // 3. Листалка и кнопка озвучки во вкладке 3
  const origAudioDrop = window.updateAudioScriptsDropdown;
  window.updateAudioScriptsDropdown = function() {
    if (origAudioDrop) origAudioDrop();
    const box = $('audioScriptPickerBox');
    const sel = $('selAudioReadyScript');
    if (!box || !sel || $('audioNavBtns')) return;

    const nav = document.createElement('div');
    nav.id = 'audioNavBtns';
    nav.className = 'row';
    nav.style.marginTop = '6px';
    nav.innerHTML = `
      <button type="button" class="sec" id="btnPrevAudioScript" style="min-width:70px">◀ Пред.</button>
      <button type="button" class="sec" id="btnNextAudioScript" style="min-width:70px">След. ▶</button>
      <button type="button" class="ok" id="btnRunTTSQuick" style="flex:2">🔊 Озвучить этот кусок</button>
    `;
    box.appendChild(nav);

    $('btnPrevAudioScript').onclick = () => {
      if (sel.selectedIndex > 0) { sel.selectedIndex--; sel.dispatchEvent(new Event('change')); }
    };
    $('btnNextAudioScript').onclick = () => {
      if (sel.selectedIndex < sel.options.length - 1) { sel.selectedIndex++; sel.dispatchEvent(new Event('change')); }
    };
    $('btnRunTTSQuick').onclick = () => $('btnRunTTS')?.click();
  };

  setTimeout(() => {
    if (window.renderTunnelUI) renderTunnelUI();
    if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
  }, 1900);
})();