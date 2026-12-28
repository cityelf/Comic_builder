/* p57.js — Жёсткая фиксация anthropic/claude-sonnet-4 на уровне fetch + запрет слабых моделей */
(function () {
  if (window.__p57Applied) return;
  window.__p57Applied = true;

  const TOP_MODEL = 'anthropic/claude-sonnet-4';

  const enforceConfig = () => {
    if (window.DB) {
      if (!DB.config) DB.config = {};
      if (DB.config.vsegpt_model !== TOP_MODEL) {
        DB.config.vsegpt_model = TOP_MODEL;
      }
    }
    const sel = document.getElementById('cfgVseModel');
    if (sel) sel.value = TOP_MODEL;
  };
  setTimeout(enforceConfig, 1200);

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        body.model = TOP_MODEL;
        init.body = JSON.stringify(body);
        const logEl = document.getElementById('log');
        if (logEl) {
          logEl.textContent = '[' + new Date().toLocaleTimeString() + '] Модель зафиксирована: ' + TOP_MODEL + '\n' + logEl.textContent;
        }
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();