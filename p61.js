/* p61.js — Шаг 1: Добавление слотов SET4 (Ollie RU) и SET5 (18+ Анжела) + обновление промпта разметки */
(function () {
  if (window.__p61Applied) return;
  window.__p61Applied = true;

  const SLOT_PRESETS = Array.of(
    { slot: 'GG1', label: 'ГГ 1 (Николай)', voice_id: 'Николай Эльф clone', speed: 1.0, pitch: 0 },
    { slot: 'GG2', label: 'ГГ 2 (Наталья)', voice_id: 'Наталья clone', speed: 1.0, pitch: 0 },
    { slot: 'SET1', label: 'Автор (Рассказчик)', voice_id: 'Медведь Топтыгин', speed: 1.0, pitch: 0 },
    { slot: 'SET2', label: 'Мужские (основные)', voice_id: 'Даниил', speed: 1.0, pitch: 0 },
    { slot: 'SET3', label: 'Женские (нейтральные)', voice_id: 'Дарья', speed: 1.1, pitch: 0 },
    { slot: 'SET4', label: 'Мужские (жёсткие)', voice_id: 'Ollie RU', speed: 1.1, pitch: 0 },
    { slot: 'SET5', label: 'Женские (интимные)', voice_id: '18+ Анжела', speed: 1.0, pitch: 0 }
  );

  function syncVoicePresets() {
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

    if (window.renderAudioUI) renderAudioUI();
    if (changed && window.pushDB) {
      pushDB();
    }
  }

  setTimeout(syncVoicePresets, 2600);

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
            '1. Возраст и комплекция (для SET2–SET5): чем моложе и миниатюрнее персонаж, тем выше тон (dP: +1.0 ... +2.5) и быстрее темп (dS: +0.10 ... +0.30); чем старше и крупнее, тем ниже тон (dP: -1.0 ... -2.5) и медленнее темп (dS: -0.10 ... -0.20).\n' +
            '2. Клонированные голоса (GG1 и GG2): ВСЕГДА ставь dP:0 (не сдвигай тон!). Эмоцию передавай текстом: для злости/рыка — рубленая парцелляция точками с паузой <break time="0.15s"/> и лёгкое удвоение "рр" в ударном слове ("Уйди. <break time="0.15s"/> Пррроваливай."); для игривости — "?!" и "...".\n' +
            '3. Громкость по тегу ЭМОЦИЯ: для тихих реплик пиши в ЭМОЦИЯ слово "шёпот", "испуг" или "вполголоса"; для громких/злых — "злость", "угроза" или "крик".';
          init.body = JSON.stringify(body);
        }
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();