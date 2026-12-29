/* p61.js — Шаг 1 и 2: 7 слотов голосов (SET1–SET5) + промпт эмоций + смысловая нарезка сцен через Claude */
(function () {
  if (window.__p61Applied) return;
  window.__p61Applied = true;

  const VSE_CHAT = ['https:/', 'api.vsegpt.ru', 'v1', 'chat', 'completions'].join('/');
  let semanticChunksCache = null;

  const SLOT_PRESETS = Array.of(
    { slot: 'GG1', label: 'ГГ 1 (Николай)', voice_id: 'Николай Эльф clone', speed: 1.0, pitch: 0 },
    { slot: 'GG2', label: 'ГГ 2 (Наталья)', voice_id: 'Наталья clone', speed: 1.0, pitch: 0 },
    { slot: 'SET1', label: 'Автор (Рассказчик)', voice_id: 'Медведь Топтыгин', speed: 1.0, pitch: 0 },
    { slot: 'SET2', label: 'Мужские (основные)', voice_id: 'Даниил', speed: 1.0, pitch: 0 },
    { slot: 'SET3', label: 'Женские (нейтральные)', voice_id: 'Дарья', speed: 1.1, pitch: 0 },
    { slot: 'SET4', label: 'Мужские (жёсткие)', voice_id: 'Ollie RU', speed: 1.1, pitch: 0 },
    { slot: 'SET5', label: 'Женские (интимные)', voice_id: '18+ Анжела', speed: 1.0, pitch: 0 }
  );

  function renderAll7Voices() {
    if (!window.DB) return;
    if (!DB.voices) DB.voices = new Array();
    let changed = false;

    for (const preset of SLOT_PRESETS) {
      const existing = DB.voices.find(v => v.slot === preset.slot);
      if (!existing) {
        DB.voices.push({
          slot: preset.slot,
          label: preset.label,
          voice_id: preset.voice_id,
          speed: preset.speed,
          pitch: preset.pitch
        });
        changed = true;
      } else {
        if (existing.label !== preset.label) {
          existing.label = preset.label;
          changed = true;
        }
        if ((preset.slot === 'SET2' || preset.slot === 'SET3') && (existing.voice_id === 'Антон' || existing.voice_id === '18+ Анфиса')) {
          existing.voice_id = preset.voice_id;
          existing.speed = preset.speed;
          existing.pitch = preset.pitch;
          changed = true;
        }
      }
    }

    const tbl = document.querySelector('#tab-audio table tbody') || $('voiceTableBody');
    if (tbl) {
      tbl.innerHTML = SLOT_PRESETS.map(p => {
        const v = DB.voices.find(x => x.slot === p.slot) || p;
        return '<tr>' +
          '<td><b>' + v.slot + '</b><div style="font-size:10px;color:var(--muted)">' + p.label + '</div></td>' +
          '<td><input data-slot="' + v.slot + '" data-f="voice_id" value="' + (v.voice_id || '') + '" style="width:100%"></td>' +
          '<td><input data-slot="' + v.slot + '" data-f="speed" type="number" step="0.05" value="' + (v.speed ?? 1) + '" style="width:52px"></td>' +
          '<td><input data-slot="' + v.slot + '" data-f="pitch" type="number" step="0.5" value="' + (v.pitch ?? 0) + '" style="width:48px"></td>' +
          '<td><button type="button" class="p61-test-btn" data-slot="' + v.slot + '" style="padding:4px 8px">▶</button></td>' +
          '</tr>';
      }).join('');

      tbl.querySelectorAll('input').forEach(inp => {
        inp.onchange = () => {
          const item = DB.voices.find(x => x.slot === inp.dataset.slot);
          if (item) {
            item[inp.dataset.f] = inp.type === 'number' ? Number(inp.value) : inp.value.trim();
            if (window.pushDB) pushDB();
          }
        };
      });
    }

    if (changed && window.pushDB) pushDB();
  }

  setTimeout(renderAll7Voices, 2900);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(renderAll7Voices, 300));

  // Шаг 2: Смысловая нарезка главы по границам сцен через Claude Sonnet 4.6
  async function splitByScenesAI(rawText) {
    const key = localStorage.getItem('cb_vsegpt');
    if (!key) throw new Error('Нет ключа ВсеГПТ');
    const prompt = 'Разбей текст главы художественной книги на смысловые эпизоды по 7000-10500 символов каждый.\n' +
      'ПРАВИЛА:\n' +
      '1. Вставь маркер ===CUT=== СТРОГО на границе сцен (смена локации, переход времени, выход из места, завершение диалога). Никогда не режь внутри диалога или экшен-сцены!\n' +
      '2. Не меняй, не сокращай и не дописывай ни одной буквы исходного текста - только вставь ===CUT=== между абзацами.\n' +
      '3. Верни только исходный текст с расставленными маркерами ===CUT===.';

    const r = await fetch(VSE_CHAT, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'anthropic/claude-sonnet-4.6',
        temperature: 0.1,
        max_tokens: 16000,
        messages: Array.of(
          { role: 'system', content: prompt },
          { role: 'user', content: rawText }
        )
      })
    });
    const d = await r.json();
    const marked = d.choices?.at(0)?.message?.content;
    if (!marked) throw new Error(d.error?.message || 'Пустой ответ при нарезке');
    return marked.split('===CUT===').map(s => s.trim()).filter(Boolean);
  }

  const origSplit = $('btnSplit')?.onclick;
  if ($('btnSplit')) {
    $('btnSplit').onclick = async () => {
      const raw = $('rawText').value.trim();
      if (!raw) return log('Вставь текст главы.');
      if (raw.length <= 10500) {
        semanticChunksCache = Array.of(raw);
        $('chunksPreview').innerHTML = '<div class="card-item"><b>Сцена 1 (целая глава)</b> (~' + Math.round(raw.length / 900) + ' мин / ' + raw.length + ' зн.)</div>';
        return log('Глава помещается в 1 смысловой эпизод.');
      }
      log('Claude анализирует границы сцен для смысловой нарезки...');
      $('btnSplit').disabled = true;
      try {
        const parts = await splitByScenesAI(raw);
        semanticChunksCache = parts;
        $('chunksPreview').innerHTML = parts.map((c, i) => {
          const firstLine = c.split(/\n+/).at(0).slice(0, 75);
          return '<div class="card-item"><b>Сцена ' + (i + 1) + '</b> (~' + Math.round(c.length / 900) + ' мин / ' + c.length + ' зн.)<div style="font-size:11px;color:var(--muted)">Начало: ' + firstLine + '...</div></div>';
        }).join('');
        log('Смысловая нарезка готова: ' + parts.length + ' законченных сцен.');
      } catch (e) {
        log('Ошибка смысловой нарезки (' + e.message + '), откат на обычную...');
        semanticChunksCache = null;
        if (origSplit) origSplit();
      } finally {
        $('btnSplit').disabled = false;
      }
    };
  }

  if ($('btnSaveChap')) {
    $('btnSaveChap').onclick = async () => {
      const title = $('chapTitle').value.trim() || ('Глава ' + (DB.chapters.length + 1));
      const raw = $('rawText').value.trim();
      if (!raw) return log('Текст главы пуст.');
      const list = (semanticChunksCache && semanticChunksCache.length)
        ? semanticChunksCache
        : splitTextToChunks(raw, DB.config?.chunk_chars || 9000);
      const chunks = list.map(t => ({ raw: t, script: '', status: 'черновик' }));
      DB.chapters.push({ title, chunks });
      semanticChunksCache = null;
      if (window.renderTunnelUI) renderTunnelUI();
      $('chapTitle').value = ''; $('rawText').value = ''; $('chunksPreview').innerHTML = '';
      log('Глава «' + title + '» сохранена (' + chunks.length + ' смысловых сцен).');
      await pushDB();
    };
  }

  // Промпт разметки сценария под 7 слотов и текстовые триггеры эмоций
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru/v1/chat/completions') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        const sys = body.messages?.find(m => m.role === 'system');
        if (sys && !sys.content.includes('АКТУАЛЬНАЯ СЕТКА СЛОТОВ')) {
          sys.content += '\n\nАКТУАЛЬНАЯ СЕТКА СЛОТОВ (используй строго эти теги в начале строки):\n' +
            '- [GG1 | ГОВОРИТ: Николай | ЭМОЦИЯ: ... | dP:0 | dS:0] — главный герой (Николай).\n' +
            '- [GG2 | ГОВОРИТ: Наталья | ЭМОЦИЯ: ... | dP:0 | dS:0] — главная героиня (Наталья).\n' +
            '- [SET1 | ГОВОРИТ: Автор | ЭМОЦИЯ: ... | dP:0 | dS:0] — авторский текст, мысли, описания.\n' +
            '- [SET2 | ГОВОРИТ: Имя | ЭМОЦИЯ: ... | dP:0 | dS:0] — спокойные, нейтральные или вежливые мужские роли (Даниил).\n' +
            '- [SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: ... | dP:0 | dS:0] — нейтральные эпизодические женские роли: кассир, прохожая, коллега (Дарья).\n' +
            '- [SET4 | ГОВОРИТ: Имя | ЭМОЦИЯ: ... | dP:0 | dS:0] — агрессивные, грубые, угрожающие мужские роли: гопота, бандиты, крик (Ollie RU).\n' +
            '- [SET5 | ГОВОРИТ: Имя | ЭМОЦИЯ: ... | dP:0 | dS:0] — интимные, чувственные, кокетливые женские реплики (18+ Анжела).\n' +
            'ПРАВИЛА ПОДАЧИ И ПАРАМЕТРОВ:\n' +
            '1. Возраст и комплекция (для SET2-SET5): чем моложе и миниатюрнее персонаж, тем выше тон (dP: +1.0 ... +2.5) и быстрее темп (dS: +0.10 ... +0.30); чем старше и крупнее, тем ниже тон (dP: -1.0 ... -2.5) и медленнее темп (dS: -0.10 ... -0.20).\n' +
            '2. Клонированные голоса (GG1 и GG2): ВСЕГДА ставь dP:0 (не сдвигай тон!). Эмоцию передавай текстом: для злости/рыка - рубленая парцелляция точками с паузой <break time="0.15s"/> и лёгкое удвоение "рр" в ударном слове ("Уйди. <break time="0.15s"/> Пррроваливай."); для игривости - "?!" и "...".\n' +
            '3. Громкость по тегу ЭМОЦИЯ: для тихих реплик пиши в ЭМОЦИЯ слово "шёпот", "испуг" или "вполголоса"; для громких/злых - "злость", "угроза" или "крик".';
          init.body = JSON.stringify(body);
        }
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();