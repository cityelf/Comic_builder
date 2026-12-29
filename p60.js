/* p60.js — Живая модель Claude Sonnet/Opus + удаление старой плашки замен + авто-сброс пакетных галочек */
(function () {
  if (window.__p60Applied) return;
  window.__p60Applied = true;

  let liveTopModel = 'anthropic/claude-sonnet-4.6';

  function cleanUi() {
    const box = document.getElementById('stressHelperBox');
    if (box) box.remove();
  }
  setTimeout(cleanUi, 900);
  setTimeout(cleanUi, 2200);

  const sel = document.getElementById('selChunk');
  if (sel) {
    sel.addEventListener('change', () => {
      document.querySelectorAll('.batch-ck:checked').forEach(cb => { cb.checked = false; });
    });
  }

  async function resolveLiveModel() {
    const key = localStorage.getItem('cb_vsegpt');
    if (!key) return;
    try {
      const apiModels = ['https:/', 'api.vsegpt.ru', 'v1', 'models'].join('/');
      const r = await fetch(apiModels, { headers: { 'Authorization': 'Bearer ' + key } });
      const d = await r.json();
      const ids = (d.data || []).map(m => m.id).filter(Boolean);
      const best = [
        'anthropic/claude-sonnet-4.6',
        'anthropic/claude-sonnet-5.6-medium',
        'anthropic/claude-sonnet-4.5',
        'anthropic/claude-opus-5.6-medium',
        'anthropic/claude-opus-4.6'
      ].find(id => ids.includes(id)) || ids.find(id => /anthropic\/claude-(sonnet|opus)/i.test(id));

      if (best) liveTopModel = best;
      if (window.DB) {
        if (!DB.config) DB.config = {};
        DB.config.vsegpt_model = liveTopModel;
      }
      const logEl = document.getElementById('log');
      if (logEl) {
        logEl.textContent = '[' + new Date().toLocaleTimeString() + '] Живая модель Claude: ' + liveTopModel + '\n' + logEl.textContent;
      }
    } catch (e) {}
  }

  setTimeout(resolveLiveModel, 1400);

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru/v1/chat/completions') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        body.model = liveTopModel;
        init.body = JSON.stringify(body);
        const logEl = document.getElementById('log');
        if (logEl) {
          logEl.textContent = '[' + new Date().toLocaleTimeString() + '] Отправка в модель: ' + liveTopModel + '\n' + logEl.textContent;
        }
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();