/* tunnel.js */
window.renderTunnelUI = function () {
  const sel = $('selChunk');
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = '';
    (DB.chapters || new Array()).forEach((ch, ci) => {
      (ch.chunks || new Array()).forEach((ck, ki) => {
        const opt = document.createElement('option');
        opt.value = ci + ':' + ki;
        opt.textContent = ch.title + ' — Сцена ' + (ki + 1) + '/' + ch.chunks.length + ' [' + (ck.status || 'черновик') + ']';
        sel.appendChild(opt);
      });
    });
    if (prev) sel.value = prev;
    if (sel.value && $('scriptOut')) {
      const [ci, ki] = sel.value.split(':').map(Number);
      const ck = DB.chapters[ci]?.chunks[ki];
      if (ck) $('scriptOut').value = ck.script || ck.raw || '';
    }
  }
  const sBox = $('sceneHeroesBox');
  if (sBox) {
    sBox.innerHTML = (DB.heroes || new Array()).map((h, i) =>
      '<label style="display:inline-flex;align-items:center;gap:4px;margin-right:8px;color:var(--txt)"><input type="checkbox" value="' + i + '" checked style="width:auto"> ' + h.name + '</label>'
    ).join('');
  }
  const hList = $('heroesList');
  if (!hList) return;
  if (!$('heroesToolsBar')) {
    const tools = document.createElement('div');
    tools.id = 'heroesToolsBar'; tools.className = 'card-item'; tools.style.marginTop = '10px';
    tools.innerHTML = '<input id="heroSearchInp" placeholder="🔍 Поиск героя..."><div class="row" style="margin-top:6px"><select id="mergeFromSel" style="flex:1"></select><select id="mergeToSel" style="flex:1"></select><button id="btnMergeHeroes" class="warn" style="flex:0;min-width:105px">Слить</button></div>';
    hList.parentNode.insertBefore(tools, hList);
    $('heroSearchInp').oninput = () => drawHeroes();
    $('btnMergeHeroes').onclick = async () => {
      const iF = $('mergeFromSel').value, iT = $('mergeToSel').value;
      if (iF === '' || iT === '' || iF === iT) return log('Выбери двух разных.');
      const hF = DB.heroes[Number(iF)], hT = DB.heroes[Number(iT)];
      if (hF.quote && !hT.quote) hT.quote = hF.quote;
      if (hF.bio) hT.bio = (hT.bio ? hT.bio + '; ' : '') + hF.bio;
      (DB.chapters || new Array()).forEach(ch => (ch.chunks || new Array()).forEach(ck => { if (ck.script) ck.script = ck.script.split('ГОВОРИТ: ' + hF.name).join('ГОВОРИТ: ' + hT.name); }));
      DB.heroes.splice(Number(iF), 1); renderTunnelUI(); await pushDB();
      log('Объединено: «' + hF.name + '» -> «' + hT.name + '»');
    };
  }
  const opts = '<option value="">-- Выбрать --</option>' + (DB.heroes || new Array()).map((h, i) => '<option value="' + i + '">' + h.name + ' (' + h.slot + ')</option>').join('');
  if ($('mergeFromSel')) $('mergeFromSel').innerHTML = opts;
  if ($('mergeToSel')) $('mergeToSel').innerHTML = opts;
  drawHeroes();
};
function drawHeroes() {
  const hList = $('heroesList'); if (!hList) return;
  const q = ($('heroSearchInp')?.value || '').toLowerCase().trim();
  hList.innerHTML = '';
  (DB.heroes || new Array()).forEach((h, i) => {
    if (q && !(h.name + ' ' + (h.bio || '') + ' ' + (h.quote || '')).toLowerCase().includes(q)) return;
    const card = document.createElement('div'); card.className = 'card-item';
    card.innerHTML = '<div style="display:flex;justify-content:space-between"><b>' + h.name + ' <span class="badge">' + h.slot + '</span></b><button class="sec" style="flex:0;min-width:auto;padding:2px 8px;color:#f87171" onclick="delHero(' + i + ')">×</button></div>' +
      (h.quote ? '<div style="font-size:11px;color:#a5f3fc;margin-top:4px;font-style:italic">«' + h.quote + '»</div>' : '') +
      '<div style="color:var(--muted);font-size:12px;margin-top:3px">' + (h.bio || '') + '</div>' +
      '<div class="row" style="margin-top:6px"><label style="margin:0;flex:1">Тон (dP):<input value="' + (h.dp ?? 0) + '" onchange="updHeroProp(' + i + ',\'dp\',this.value)" style="padding:4px"></label><label style="margin:0;flex:1">Темп (dS):<input value="' + (h.ds ?? 0) + '" onchange="updHeroProp(' + i + ',\'ds\',this.value)" style="padding:4px"></label></div>';
    hList.appendChild(card);
  });
}
window.updHeroProp = async (i, k, v) => { DB.heroes[i][k] = parseFloat(String(v).replace(',', '.')) || 0; await pushDB(); };
window.delHero = async i => { DB.heroes.splice(i, 1); renderTunnelUI(); await pushDB(); };