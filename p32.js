// p32.js — Фикс эндпоинтов Звукограма (/index.php?r=api/longtext и status) + чистка ```plaintext
(function fixZvukogramEndpoints() {
  const ZV_BASE = 'https://' + 'zvukogram' + '.com/index.php?r=api/';

  // 1. Чистим ```plaintext в уже готовых сценариях в памяти
  (DB.chapters || []).forEach(ch => {
    (ch.chunks || []).forEach(ck => {
      if (ck.script) ck.script = ck.script.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/g, '').trim();
    });
  });

  // 2. Перехватываем запросы к zvukogram.com из p31.js и направляем на правильные API-маршруты
  const origFetch = window.fetch;
  window.fetch = async function(url, init) {
    if (typeof url === 'string' && /^https:\/\/zvukogram\.com\/?$/i.test(url) && init?.body) {
      const bodyStr = init.body.toString();
      // Если в теле есть параметр id= и нет text= — это проверка статуса задачи
      const endpoint = (bodyStr.includes('id=') && !bodyStr.includes('text=')) ? 'status' : 'longtext';
      // Дополнительно чистим ```plaintext в передаваемом тексте
      if (bodyStr.includes('text=')) {
        const params = new URLSearchParams(bodyStr);
        const cleanTxt = (params.get('text') || '').replace(/```[a-z]*/gi, '').trim();
        params.set('text', cleanTxt);
        init.body = params;
      }
      return origFetch.call(this, ZV_BASE + endpoint, init);
    }
    return origFetch.apply(this, arguments);
  };
})();