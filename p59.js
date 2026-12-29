/* p59.js — Автовыбор актуальной топовой Claude (Sonnet 4.6 / 5.6 / Opus) из живого списка VseGPT */
(function () {
  if (window.__p59Applied) return;
  window.__p59Applied = true;

  let activeTopModel = 'anthropic/claude-sonnet-4.6';

  async function detectBestActiveClaude() {
    const key = localStorage.getItem('cb_vsegpt');
    if (!key) return;
    try {
      const r = await fetch('https://vsegpt.ru', {
        headers: { 'Authorization': 'Bearer ' + key }
      });
      const d = await r.json();
      const ids = (d.data || []).map(m => m.id).filter(Boolean);
      const priority = [
        'anthropic/claude-sonnet-4.6',
        'anthropic/claude-sonnet-5.6-medium',
        'anthropic/claude-sonnet-4.5',
        'anthropic/claude-opus-5.6-medium',
        'anthropic/claude-opus-4.6'
      ];
      const found = priority.find(p => ids.includes(p)) ||
        ids.find(id => /anthropic\/claude-(sonnet|opus)/i.test(id) && !/thinking-high/i.test(id));
      if (found) activeTopModel = found;
      if (window.DB) {
        if (!DB.config) DB.config = {};
        DB.config.vsegpt_model = activeTopModel;
      }
      const logEl = document.getElementById('log');
      if (logEl) {
        logEl.textContent = '[' + new Date().toLocaleTimeString() + '] Активная топовая модель: ' + activeTopModel + '\n' + logEl.textContent;
      }
    } catch (_) {}
  }

  setTimeout(detectBestActiveClaude, 1300);

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru/v1/chat/completions') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        body.model = activeTopModel;
        init.body = JSON.stringify(body);
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();