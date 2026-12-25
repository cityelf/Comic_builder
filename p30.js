// p30.js — Жёсткие твои dP/dS из БД, автор без двойного замедления + объединение дублей героев
(function patchHeroProsodyAndMerge() {
  // 1. Кнопка объединения дублей героев во вкладке 4
  const origRender = window.renderTunnelUI;
  window.renderTunnelUI = function() {
    if (origRender) origRender();
    const hList = $('heroesList');
    if (!hList || $('mergeHeroesBox') || (DB.heroes || []).length < 2) return;

    const box = document.createElement('div');
    box.id = 'mergeHeroesBox';
    box.className = 'card-item';
    box.style.marginTop = '10px';
    const opts = DB.heroes.map((h, i) => `<option value="${i}">${h.name} (${h.slot})</option>`).join('');
    box.innerHTML = `
      <b>Объединить дубли героев</b>
      <div class="row">
        <select id="mergeFrom">${opts}</select>
        <select id="mergeTo">${opts}</select>
      </div>
      <button type="button" class="warn" id="btnMergeHeroes" style="margin-top:6px">Объединить (удалить первый, оставить второй)</button>
    `;
    hList.parentNode.insertBefore(box, hList);

    $('btnMergeHeroes').onclick = async () => {
      const fromIdx = Number($('mergeFrom').value);
      const toIdx = Number($('mergeTo').value);
      if (fromIdx === toIdx) return log('Выбери двух разных героев.');
      const fromName = DB.heroes[fromIdx].name;
      const toHero = DB.heroes[toIdx];

      // Заменяем имя дубля во всех готовых сценариях
      (DB.chapters || []).forEach(ch => {
        (ch.chunks || []).forEach(ck => {
          if (ck.script) ck.script = ck.script.split(`ГОВОРИТ: ${fromName}`).join(`ГОВОРИТ: ${toHero.name}`);
        });
      });
      DB.heroes.splice(fromIdx, 1);
      renderTunnelUI();
      await pushDB();
      log(`Герой «${fromName}» объединён с «${toHero.name}»!`);
    };
  };

  // 2. Передаём в Claude твои точные dP/dS + Автор строго dP:0 | dS:0
  const origFetch = window.fetch;
  window.fetch = async function(url, init) {
    if (typeof url === 'string' && url.includes('api.vsegpt.ru') && init?.body) {
      try {
        const body = JSON.parse(init.body);
        const sysMsg = body.messages?.find(m => m.role === 'system');
        if (sysMsg && window.DB?.heroes) {
          const exactHeroes = DB.heroes.map(h =>
            `- ${h.name}: СЛОТ=${h.slot}, базовые dP:${h.dp ?? 0}, dS:${h.ds ?? 0}`
          ).join('\n');
          sysMsg.content += `\n\nСТРОГИЕ НАСТРОЙКИ ГОЛОСОВ ИЗ БД:\n` +
            `- Для Автора (SET1) ВСЕГДА ставь строго dP:0 | dS:0 (не замедляй и не меняй тон!).\n` +
            `- Для известных героев бери их точные dP и dS из списка ниже (слегка сдвигай ТОЛЬКО если персонаж в сцене пьяный, старый или шепчет):\n${exactHeroes}`;
          init.body = JSON.stringify(body);
        }
      } catch (_) {}
    }
    return origFetch.apply(this, arguments);
  };

  setTimeout(() => { if (window.renderTunnelUI) renderTunnelUI(); }, 2000);
})();