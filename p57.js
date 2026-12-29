/* p57.js — Актуальная живая модель Claude на VseGPT */
(function () {
  if (window.__p57Applied) return;
  window.__p57Applied = true;

  const TOP_MODEL = 'anthropic/claude-sonnet-4.6';

  if (window.DB) {
    if (!DB.config) DB.config = {};
    DB.config.vsegpt_model = TOP_MODEL;
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru/v1/chat/completions') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        body.model = (window.DB?.config?.vsegpt_model && window.DB.config.vsegpt_model !== 'anthropic/claude-sonnet-4')
          ? window.DB.config.vsegpt_model
          : TOP_MODEL;
        init.body = JSON.stringify(body);
        const logEl = document.getElementById('log');
        if (logEl) {
          logEl.textContent = '[' + new Date().toLocaleTimeString() + '] Модель в запросе: ' + body.model + '\n' + logEl.textContent;
        }
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();
