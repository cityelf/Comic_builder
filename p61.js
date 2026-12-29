/* p61.js — Жёсткая защита liveTopModel от перезаписи старым p57.js */
(function () {
  if (window.__p61Applied) return;
  window.__p61Applied = true;

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru/v1/chat/completions') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        const goodModel = (window.DB && DB.config && DB.config.vsegpt_model && DB.config.vsegpt_model !== 'anthropic/claude-sonnet-4')
          ? DB.config.vsegpt_model
          : 'anthropic/claude-sonnet-4.6';
        body.model = goodModel;
        init.body = JSON.stringify(body);
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();