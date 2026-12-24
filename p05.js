(function fixVoicesList() {
  $('btnFetchVoices').onclick = async () => {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
    try {
      log('Загружаю полный каталог голосов API...');
      const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/voices', { method: 'POST', body: new URLSearchParams({ token: tok, email: mail }) });
      const data = await r.json();
      const rawArr = Array.isArray(data) ? data : Object.values(data);
      window.ZV_LIST = rawArr.filter(v => v && (v.voice || v.name || v.id));
      renderAudioUI();
      $('audioResult').innerHTML = '<b>Всего голосов в API (' + window.ZV_LIST.length + '):</b><div style="max-height:140px;overflow-y:auto;font-size:11px;margin-top:6px;color:var(--muted)">' +
        window.ZV_LIST.map(v => `${v.voice || v.name || v.id}${v.title ? ' — ' + v.title : ''} [${v.lang || '-'}]`).join('<br>') + '</div>';
      log('Загружено голосов: ' + window.ZV_LIST.length);
    } catch (e) { log('Ошибка API голосов: ' + e.message); }
  };

  setTimeout(() => {
    if (localStorage.getItem('cb_zv_token') && $('btnFetchVoices')) $('btnFetchVoices').click();
  }, 1200);
})();