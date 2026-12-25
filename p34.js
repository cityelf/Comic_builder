// p34.js — Мгновенный MP3 для теста 1 мин (r=api/text) + обход CORS для /result
(function patchInstantTestAndCorsResult() {
  const ZV_API = 'https://' + 'zvukogram' + '.com/index.php?r=api/';
  const origFetch = window.fetch;

  window.fetch = async function(url, init) {
    if (typeof url === 'string' && url.includes('zvukogram.com') && init?.body) {
      const params = new URLSearchParams(init.body.toString());

      // 1. Если это короткий тест (<= 980 зн.) — бьём в мгновенный r=api/text (отдаёт file сразу!)
      if (url.includes('longtext') && (params.get('text') || '').length <= 980) {
        url = url.replace('r=api/longtext', 'r=api/text');
        return origFetch.call(this, url, init);
      }

      // 2. Если проверка /result — пробуем напрямую, при CORS-блоке идём через corsproxy
      if (url.includes('r=api/result')) {
        try {
          const r = await origFetch.call(this, url, { method: 'POST', body: params });
          const d = await r.json();
          if (d.file_cors) d.file = d.file_cors;
          return new Response(JSON.stringify(d));
        } catch (_) {
          const proxyUrl = 'https://corsproxy.io?' + encodeURIComponent(ZV_API + 'result');
          const r2 = await origFetch.call(this, proxyUrl, { method: 'POST', body: params });
          const d2 = await r2.json();
          if (d2.file_cors) d2.file = d2.file_cors;
          return new Response(JSON.stringify(d2));
        }
      }
    }
    return origFetch.apply(this, arguments);
  };
})();