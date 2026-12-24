(function fixVoicesFetchUrl() {
  $('btnFetchVoices').onclick = async () => {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email во вкладке 5.');
    try {
      log('Загружаю список голосов...');
      const api = ['https:/', 'zvukogram.com', 'index.php?r=api/voices'].join('/');
      const r = await fetch(api, { method: 'POST', body: new URLSearchParams({ token: tok, email: mail }) });
      const data = await r.json();
      const raw = Array.isArray(data) ? data : Object.values(data || {});
      window.ZV_PARSED = raw.filter(v => v && typeof v === 'object').map(v => {
        const vals = Object.values(v).filter(x => typeof x === 'string' && x.length > 1);
        const code = v.speaker || v.voice || v.name || vals[0] || '';
        const title = v.title || v.description || vals[1] || '';
        return { code, label: title && title !== code ? `${code} — ${title}` : code, lang: v.lang || 'ru' };
      }).filter(x => x.code);
      renderAudioUI();
      log('Голосов загружено: ' + window.ZV_PARSED.length);
    } catch (e) { log('Ошибка: ' + e.message); }
  };
  setTimeout(() => { if ($('btnFetchVoices')) $('btnFetchVoices').click(); }, 1000);
})();