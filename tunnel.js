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
/* tunnel.js +APPEND */
window.applyPhoneticsSmart = function (text) {
  let out = String(text || '');
  for (const r of String(DB.phonetics || '').split(/\n+/).map(x => x.trim()).filter(x => x.includes('='))) {
    const idx = r.indexOf('='), f = r.slice(0, idx).trim(), t = r.slice(idx + 1).trim();
    if (!f || !t) continue;
    const rx = new RegExp('(^|[^а-яёА-ЯЁ+])(' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=[^а-яёА-ЯЁ+]|$)', 'gi');
    out = out.replace(rx, (_, pre, w) => pre + (w[0] === w[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t));
  }
  return out;
};
$('selChunk')?.addEventListener('change', () => {
  const val = $('selChunk')?.value; if (!val) return;
  const [ci, ki] = val.split(':').map(Number), ck = DB.chapters[ci]?.chunks[ki];
  if (ck && $('scriptOut')) $('scriptOut').value = ck.script || ck.raw || '';
});
$('btnAddHero').onclick = async () => {
  const name = $('heroName').value.trim(); if (!name) return log('Введи имя.');
  const idx = DB.heroes.findIndex(h => h.name.toLowerCase() === name.toLowerCase());
  const item = { name, slot: $('heroSlot').value, bio: $('heroBio').value.trim(), dp: idx >= 0 ? (DB.heroes[idx].dp ?? 0) : 0, ds: idx >= 0 ? (DB.heroes[idx].ds ?? 0) : 0 };
  if (idx >= 0) DB.heroes[idx] = item; else DB.heroes.push(item);
  $('heroName').value = ''; $('heroBio').value = ''; renderTunnelUI(); await pushDB();
};
$('btnSaveScript').onclick = async () => {
  const val = $('selChunk')?.value; if (!val) return;
  const [ci, ki] = val.split(':').map(Number);
  DB.chapters[ci].chunks[ki].script = $('scriptOut').value; DB.chapters[ci].chunks[ki].status = 'сценарий';
  renderTunnelUI(); await pushDB();
};
$('btnGenScript').onclick = async () => {
  const vKey = localStorage.getItem('cb_vsegpt'), val = $('selChunk')?.value;
  if (!vKey || !val) return log('Проверь ключ ВсеГПТ и выбор сцены.');
  const [ci, ki] = val.split(':').map(Number), ck = DB.chapters[ci].chunks[ki];
  const btn = $('btnGenScript'), orig = btn.textContent; btn.disabled = true;
  let sec = 0; const tmr = setInterval(() => { sec++; btn.textContent = '⏳ Разбор (' + sec + 'с)...'; }, 1000);
  const active = Array.from($('sceneHeroesBox').querySelectorAll('input:checked')).map(el => DB.heroes[Number(el.value)]).filter(Boolean);
  const hCtx = active.map(h => '- ' + h.name + ' [Слот:' + h.slot + ', dP:' + (h.dp ?? 0) + ', dS:' + (h.ds ?? 0) + ']: ' + (h.bio || '')).join('\n');
  const note = $('tunnelNote')?.value.trim();
  const sys = [
    'Ты режиссёр аудиоспектакля. Верни ответ СТРОГО в 2 блоках с разделителем ===QUESTIONS===:',
    'БЛОК 1: Размеченный сценарий построчно в едином формате:',
    '[СЛОТ: GG1|GG2|SET1|SET2|SET3|SET4|SET5 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон | dP:0 | dS:0] Текст',
    'СЛОТЫ: GG1=Николай | GG2=Наталья | SET1=Автор | SET2=муж.основные | SET3=жен.нейтральные | SET4=муж.жёсткие/агрессивные | SET5=жен.интимные/чувственные.',
    'ПРАВИЛА ГОЛОСОВ:',
    '1. Для GG1/GG2/SET1 ВСЕГДА ставь строго dP:0 | dS:0. Злость/рык для ГГ передавай текстово: парцелляция, рубленые точки и лёгкое удвоение «рр»; игривость через «?!» и «...».',
    '2. Для остальных персонажей (SET2-SET5) учитывай возраст и габариты из контекста: девочка/подросток/миниатюрная -> dP:+1.5..+3.0, dS:+0.1..+0.25; зрелый/пожилой/крупный -> dP:-1.5..-3.0, dS:-0.1..-0.2.',
    '3. В ЭМОЦИЯ пиши чётко: «шёпот», «испуг», «вполголоса» для тихих или «злость», «угроза», «крик» для громких фраз.',
    '4. Ставь «+» перед ударной гласной в омографах (+урны, з+амок/зам+ок). Сохраняй весь текст без сокращений.',
    'Известные герои:\n' + (hCtx || 'нет'), note ? 'Указание: ' + note : '',
    '===QUESTIONS===',
    'БЛОК 2: JSON со спорными местами: {"words":[{"orig":"слово","fix":"вар+иант","note":"почему"}],"new_heroes":[{"name":"Имя","slot":"SET2..SET5","dp":0,"ds":0,"note":"возраст/габариты"}]}'
  ].join('\n');
  try {
    const r = await fetch(Array.of('https:/', 'api.vsegpt' + '.ru', 'v1', 'chat', 'completions').join('/'), {
      method: 'POST', headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'anthropic/claude-sonnet-4.6', temperature: 0.2, max_tokens: 16000, messages: Array.of({ role: 'system', content: sys }, { role: 'user', content: ck.raw }) })
    });
    const content = (await r.json()).choices?.at(0)?.message?.content || '';
    const [scPart, qPart] = content.split('===QUESTIONS===');
    $('scriptOut').value = (scPart || '').trim();
    let qs = { words: new Array(), new_heroes: new Array() };
    try { const m = (qPart || '').match(/\{[\s\S]*\}/); if (m) qs = JSON.parse(m.at(0)); } catch (_) {}
    showReviewCard(ci, ki, qs);
  } catch (e) { log('Ошибка ВсеГПТ: ' + e.message); }
  finally { clearInterval(tmr); btn.disabled = false; btn.textContent = orig; }
};
function showReviewCard(ci, ki, qs) {
  let card = $('reviewQuestionsCard');
  if (!card) { card = document.createElement('div'); card.id = 'reviewQuestionsCard'; card.className = 'card-item'; card.style.borderColor = 'var(--warn)'; $('scriptOut').parentNode.insertBefore(card, $('scriptOut')); }
  const wH = (qs.words || new Array()).map(w => '<div style="margin:4px 0"><small>' + w.orig + ' (' + (w.note || '') + ')</small><input class="qw" data-o="' + w.orig + '" value="' + (w.fix || w.orig) + '"></div>').join('');
  const hH = (qs.new_heroes || new Array()).map(h => '<div style="margin:4px 0"><small>Новый: <b>' + h.name + '</b> (' + (h.note || '') + ')</small><select class="qh" data-n="' + h.name + '" data-dp="' + (h.dp || 0) + '" data-ds="' + (h.ds || 0) + '" data-bio="' + (h.note || '') + '"><option value="SET2">SET2 (Муж. осн.)</option><option value="SET3">SET3 (Жен. нейтр.)</option><option value="SET4">SET4 (Муж. жёстк.)</option><option value="SET5">SET5 (Жен. интим.)</option></select></div>').join('');
  card.innerHTML = '<b style="color:var(--warn)">Уточнения перед записью в БД:</b>' + (wH || '<div>Спорных слов нет.</div>') + (hH || '<div>Новых героев нет.</div>') + '<button type="button" class="ok" id="btnApplyQ" style="margin-top:6px">Применить и сохранить в БД</button>';
  $('btnApplyQ').onclick = async () => {
    let sc = $('scriptOut').value; const ph = String(DB.phonetics || '').split('\n').filter(Boolean);
    card.querySelectorAll('.qw').forEach(i => { const o = i.dataset.o, f = i.value.trim(); if (o && f && o !== f) { sc = sc.split(o).join(f); if (!ph.some(x => x.startsWith(o + '='))) ph.push(o + '=' + f); } });
    card.querySelectorAll('.qh').forEach(s => { const n = s.dataset.n; if (n && !DB.heroes.some(h => h.name.toLowerCase() === n.toLowerCase())) DB.heroes.push({ name: n, slot: s.value, dp: Number(s.dataset.dp) || 0, ds: Number(s.dataset.ds) || 0, bio: s.dataset.bio }); });
    DB.phonetics = ph.join('\n'); DB.chapters[ci].chunks[ki].script = sc; DB.chapters[ci].chunks[ki].status = 'сценарий';
    $('scriptOut').value = sc; card.remove(); renderTunnelUI(); await pushDB();
  };
}
setTimeout(() => { if (window.DB) renderTunnelUI(); }, 1000);