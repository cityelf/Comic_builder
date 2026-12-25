// p33.js — Точный метод Звукограма /result + CORS-ссылка file_cors
(function fixZvukogramResultEndpoint() {
  const origFetch = window.fetch;
  window.fetch = async function(url, init) {
    if (typeof url === 'string' && url.includes('r=api/status')) {
      url = url.replace('r=api/status', 'r=api/result');
    }
    const resp = await origFetch.call(this, url, init);
    if (typeof url === 'string' && url.includes('r=api/result')) {
      try {
        const data = await resp.clone().json();
        if (data.file_cors && !data.file) data.file = data.file_cors;
        return new Response(JSON.stringify(data), { status: resp.status, headers: resp.headers });
      } catch (_) {}
    }
    return resp;
  };
})();