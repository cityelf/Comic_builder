// p27.js — Перевод туннеля ВсеГПТ на топовую модель (Claude Sonnet 4) + селектор моделей
(function patchTopModel() {
  const BEST_MODEL = 'anthropic/claude-sonnet-4';

  // 1. Принудительно обновляем модель в конфиге и сохраняем в БД
  function enforceBestModel() {
    if (!window.DB) return;
    if (!DB.config) DB.config = {};
    if (DB.config.vsegpt_model === 'openai/gpt-4o-mini' || DB.config.vsegpt_model === 'openai/gpt-4o') {
      DB.config.vsegpt_model = BEST_MODEL;
      if (window.pushDB) pushDB();
      log('Модель ВсеГПТ переведена на лучшую: ' + BEST_MODEL);
    }
  }
  setTimeout(enforceBestModel, 1800);

  // 2. Добавляем выбор топовых моделей во вкладку 5 (чтобы видеть и менять в 1 тап)
  const devTab = $('tab-dev');
  if (devTab && !$('cfgVseModel')) {
    const lbl = document.createElement('label');
    lbl.textContent = 'Модель редактора ВсеГПТ (лучшие для русского текста)';
    const sel = document.createElement('select');
    sel.id = 'cfgVseModel';
    [
      ['anthropic/claude-sonnet-4', 'Claude Sonnet 4 (Лучший для литературы и пунктуации)'],
      ['google/gemini-2.5-pro', 'Gemini 2.5 Pro (Глубокий контекст)'],
      ['openai/gpt-4.1', 'GPT-4.1 (Точный синтаксис)']
    ].forEach(([val, txt]) => {
      const o = document.createElement('option');
      o.value = val; o.textContent = txt;
      sel.appendChild(o);
    });
    sel.value = DB?.config?.vsegpt_model || BEST_MODEL;
    sel.onchange = async () => {
      DB.config.vsegpt_model = sel.value;
      await pushDB();
      log('Выбрана модель: ' + sel.value);
    };
    const emailInp = $('cfgZvukEmail');
    if (emailInp) {
      emailInp.parentNode.insertBefore(lbl, emailInp.nextSibling);
      emailInp.parentNode.insertBefore(sel, lbl.nextSibling);
    }
  }
})();