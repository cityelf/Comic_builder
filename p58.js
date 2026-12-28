/* p58.js — Вывод точной ошибки API ВсеГПТ при пустом ответе + страховка max_tokens */
(function () {
  if (window.__p58Applied) return;
  window.__p58Applied = true;

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!url.includes('api.vsegpt.ru') || !init || typeof init.body !== 'string') {
      return origFetch(input, init);
    }

    try {
      const body = JSON.parse(init.body);
      if (!body.max_tokens) body.max_tokens = 16000;
      init.body = JSON.stringify(body);
    } catch (_) {}

    const resp = await origFetch(input, init);
    try {
      const clone = resp.clone();
      const data = await clone.json();
      if (!data.choices?.[0]?.message?.content) {
        const errText = data.error?.message || JSON.stringify(data).slice(0, 250);
        const logEl = document.getElementById('log');
        if (logEl) {
          logEl.textContent = '[' + new Date().toLocaleTimeString() + '] Ответ сервера ВсеГПТ: ' + errText + '\n' + logEl.textContent;
        }
      }
    } catch (_) {}
    return resp;
  };
})();