/* p55.js — Умный словарь ударений + вопросы по омографам при разборе */
(function () {
  if (window.__p55Applied) return;
  window.__p55Applied = true;

  window.applyPhoneticsSmart = function (text) {
    let out = String(text || '');
    const rules = (DB.phonetics || '').split(/\n+/).map(r => r.trim()).filter(r => r.includes('='));
    for (const r of rules) {
      const idx = r.indexOf('=');
      const fromClean = r.slice(0, idx).trim().replace(/[.,!?;:«»"()]+$/g, '');
      const toClean = r.slice(idx + 1).trim().replace(/[.,!?;:«»"()]+$/g, '');
      if (!fromClean || !toClean) continue;
      const esc = fromClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`(^|[^а-яёА-ЯЁ+])(${esc})(?=[^а-яёА-ЯЁ+]|$)`, 'gi');
      out = out.replace(rx, (_, pre, word) => {
        const isCap = word[0] === word[0].toUpperCase();
        const rep = isCap ? (toClean[0].toUpperCase() + toClean.slice(1)) : toClean;
        return pre + rep;
      });
    }
    return out;
  };

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        const sys = body.messages?.find(m => m.role === 'system');
        if (sys) {
          sys.content += `\n\nТРЕБОВАНИЕ ПО УДАРЕНИЯМ:\n` +
            `- Ставь "+" в омографах и словах с неочевидным ударением (+урны, к+уришь, з+амок/зам+ок, б+ольшая/больш+ая).\n` +
            `- В JSON ===QUESTIONS=== в "words" выписывай все спорные по ударению слова и омографы с "+".`;
          init.body = JSON.stringify(body);
        }
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();