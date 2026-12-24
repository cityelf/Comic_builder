(function initSmartHeroesRegistry() {
  // 1. Отрисовка расширенных карточек героев с поиском, цитатой из текста, окошками Тембра/Темпа и слиянием дублей
  window.renderTunnelUI = function() {
    const sel = $('selChunk');
    if (sel) {
      const prev = sel.value;
      sel.innerHTML = '';
      (DB.chapters || []).forEach((ch, ci) => {
        ch.chunks.forEach((ck, ki) => {
          const opt = document.createElement('option');
          opt.value = ci + ':' + ki;
          opt.textContent = ch.title + ' — Кусок ' + (ki + 1) + '/' + ch.chunks.length + ' [' + (ck.status || 'черновик') + ']';
          sel.appendChild(opt);
        });
      });
      if (prev) sel.value = prev;
      const val = sel.value;
      if (val && $('scriptOut')) {
        const [ci, ki] = val.split(':').map(Number);
        const ck = DB.chapters[ci]?.chunks[ki];
        if (ck) $('scriptOut').value = ck.script || ck.raw || '';
      }
    }

    const sBox = $('sceneHeroesBox');
    if (sBox) {
      sBox.innerHTML = (DB.heroes || []).map((h, i) =>
        `<label style="display:inline-flex;align-items:center;gap:4px;margin-right:8px;color:var(--txt)"><input type="checkbox" value="${i}" checked style="width:auto"> ${h.name}</label>`
      ).join('');
    }

    const hList = $('heroesList');
    if (!hList) return;

    if (!$('heroesToolsBar')) {
      const tools = document.createElement('div');
      tools.id = 'heroesToolsBar';
      tools.className = 'card-item';
      tools.style.marginTop = '10px';
      tools.innerHTML = `
        <input id="heroSearchInp" placeholder="🔍 Поиск героя по имени или фразе из книги...">
        <div class="row" style="margin-top:6px">
          <select id="mergeFromSel" style="flex:1"><option value="">-- Кого влить (дубль) --</option></select>
          <select id="mergeToSel" style="flex:1"><option value="">-- В кого (основной) --</option></select>
          <button id="btnMergeHeroes" class="warn" style="flex:0;min-width:105px">Объединить</button>
        </div>`;
      hList.parentNode.insertBefore(tools, hList);

      $('heroSearchInp').oninput = () => renderHeroesCards();
      $('btnMergeHeroes').onclick = async () => {
        const iFrom = $('mergeFromSel').value, iTo = $('mergeToSel').value;
        if (iFrom === '' || iTo === '' || iFrom === iTo) return log('Выбери двух разных героев для слияния.');
        const hFrom = DB.heroes[Number(iFrom)], hTo = DB.heroes[Number(iTo)];
        if (hFrom.quote && !hTo.quote) hTo.quote = hFrom.quote;
        if (hFrom.bio && hFrom.bio !== 'Авто-роль из сценария') hTo.bio = (hTo.bio ? hTo.bio + '; ' : '') + hFrom.bio;
        if ($('scriptOut')?.value) $('scriptOut').value = $('scriptOut').value.split(hFrom.name).join(hTo.name);
        DB.heroes.splice(Number(iFrom), 1);
        renderTunnelUI();
        await pushDB();
        log(`Объединено: «${hFrom.name}» → «${hTo.name}»`);
      };
    }

    const opts = '<option value="">-- Выбрать героя --</option>' + (DB.heroes || []).map((h, i) => `<option value="${i}">${h.name} (${h.slot})</option>`).join('');
    if ($('mergeFromSel')) $('mergeFromSel').innerHTML = opts;
    if ($('mergeToSel')) $('mergeToSel').innerHTML = opts;

    renderHeroesCards();
  };

  function renderHeroesCards() {
    const hList = $('heroesList');
    if (!hList) return;
    const q = ($('heroSearchInp')?.value || '').toLowerCase().trim();
    hList.innerHTML = '';

    (DB.heroes || []).forEach((h, i) => {
      const hay = `${h.name} ${h.bio || ''} ${h.quote || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return;

      const card = document.createElement('div');
      card.className = 'card-item';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>${h.name} <span class="badge">${h.slot}</span></b>
          <button class="sec" style="flex:0;min-width:auto;padding:2px 8px;color:#f87171" onclick="delHero(${i})">×</button>
        </div>
        ${h.quote ? `<div style="font-size:11px;color:#a5f3fc;margin-top:4px;font-style:italic">«${h.quote}»</div>` : ''}
        <div style="color:var(--muted);font-size:12px;margin-top:3px">${h.bio || ''}</div>
        <div class="row" style="margin-top:6px;align-items:center">
          <label style="margin:0;flex:1">Тембр (тон): <input type="text" inputmode="text" value="${h.dp ?? 0}" onchange="updHeroProp(${i},'dp',this.value)" style="padding:4px;margin-top:2px"></label>
          <label style="margin:0;flex:1">Темп: <input type="text" inputmode="text" value="${h.ds ?? 0}" onchange="updHeroProp(${i},'ds',this.value)" style="padding:4px;margin-top:2px"></label>
        </div>`;
      hList.appendChild(card);
    });
  }

  window.updHeroProp = async function(idx, key, val) {
    DB.heroes[idx][key] = parseFloat(String(val).replace(',', '.')) || 0;
    await pushDB();
  };
  window.delHero = async function(idx) {
    DB.heroes.splice(idx, 1);
    renderTunnelUI();
    await pushDB();
  };

  // 2. Обновляем извлечение героев: теперь берем еще и цитату из текста + предложение объединить дубли
  window.syncCastFromScript = async function(scriptText) {
    let added = 0;
    const re = /^\[СЛОТ:\s*(\w+)\s*\|\s*ГОВОРИТ:\s*([^|\]]+?)\s*\|[^\]]*?dP:\s*([+-]?\d+(?:\.\d+)?)\s*\|\s*dS:\s*([+-]?\d+(?:\.\d+)?)\]\s*(.+)$/gm;
    let m;
    while ((m = re.exec(scriptText)) !== null) {
      const slot = m[1].toUpperCase(), name = m[2].trim();
      const dp = parseFloat(m[3]) || 0, ds = parseFloat(m[4]) || 0, lineTxt = m[5].replace(/<[^>]+>/g, '').trim();
      if (slot === 'SET1' || /автор|рассказчик/i.test(name)) continue;
      if (!DB.heroes.some(h => h.name.toLowerCase() === name.toLowerCase())) {
        DB.heroes.push({ name, slot, dp, ds, quote: lineTxt.slice(0, 120), bio: 'Новый персонаж из сцены' });
        added++;
      }
    }
    if (added > 0) {
      renderTunnelUI();
      await pushDB();
      log(`Добавлено ${added} новых ролей. Проверь дубли во вкладке 4.`);
    }
  };

  setTimeout(() => { if (window.DB) renderTunnelUI(); }, 1300);
})();