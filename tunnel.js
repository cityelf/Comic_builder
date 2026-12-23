window.renderTunnelUI = function() {
  const sel = $('selChunk');
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = '';
    DB.chapters.forEach((ch, ci) => {
      ch.chunks.forEach((ck, ki) => {
        const opt = document.createElement('option');
        opt.value = ci + ':' + ki;
        opt.textContent = ch.title + ' — Кусок ' + (ki + 1) + '/' + ch.chunks.length + ' [' + (ck.status || 'черновик') + ']';
        sel.appendChild(opt);
      });
    });
    if (prev) sel.value = prev;
    loadChunkToEditor();
  }

  const hList = $('heroesList'), sBox = $('sceneHeroesBox');
  if (!hList || !sBox) return;
  hList.innerHTML = ''; sBox.innerHTML = '';
  DB.heroes.forEach((h, i) => {
    const card = document.createElement('div');
    card.className = 'card-item';
    card.innerHTML = `<b>${h.name}</b> <span class="badge">${h.slot}</span><div style="color:var(--muted);font-size:12px;margin-top:4px">${h.bio || ''}</div>`;
    hList.appendChild(card);

    const lbl = document.createElement('label');
    lbl.style.cssText = 'display:inline-flex;align-items:center;gap:4px;margin-right:8px;color:var(--txt)';
    lbl.innerHTML = `<input type="checkbox" value="${i}" checked style="width:auto"> ${h.name}`;
    sBox.appendChild(lbl);
  });
};

function loadChunkToEditor() {
  const val = $('selChunk')?.value;
  if (!val) return;
  const [ci, ki] = val.split(':').map(Number);
  const ck = DB.chapters[ci]?.chunks[ki];
  if (ck && $('scriptOut')) $('scriptOut').value = ck.script || ck.raw || '';
}

$('selChunk').onchange = loadChunkToEditor;

$('btnAddHero').onclick = async () => {
  const name = $('heroName').value.trim();
  if (!name) return log('Введи имя героя.');
  const idx = DB.heroes.findIndex(h => h.name.toLowerCase() === name.toLowerCase());
  const item = { name, slot: $('heroSlot').value, bio: $('heroBio').value.trim() };
  if (idx >= 0) DB.heroes[idx] = item; else DB.heroes.push(item);
  $('heroName').value = ''; $('heroBio').value = '';
  renderTunnelUI();
  log('Герой «' + name + '» сохранен.');
  await pushDB();
};

$('btnImportStory').onclick = async () => {
  try {
    log('Читаю Story_data...');
    const files = await gh(CFG.story, '');
    const jFile = files.find(f => f.name.endsWith('.json'));
    if (!jFile) return log('В Story_data нет JSON.');
    const parsed = JSON.parse(b64d((await gh(CFG.story, jFile.name)).content));
    const arr = Array.isArray(parsed) ? parsed : (parsed.heroes || parsed.characters || Object.values(parsed));
    let added = 0;
    arr.forEach(item => {
      if (!item || typeof item !== 'object') return;
      const name = item.name || item.title || item.id;
      if (name && !DB.heroes.some(h => h.name === name)) {
        DB.heroes.push({ name, slot: 'SET1', bio: item.bio || item.description || item.prompt || JSON.stringify(item).slice(0, 200) });
        added++;
      }
    });
    renderTunnelUI();
    log('Импортировано героев: ' + added);
    if (added > 0) await pushDB();
  } catch (e) { log('Ошибка импорта: ' + e.message); }
};

$('btnGenScript').onclick = async () => {
  const vKey = localStorage.getItem('cb_vsegpt');
  if (!vKey) return log('Укажи ключ VseGPT во вкладке 5.');
  const val = $('selChunk').value;
  if (!val) return log('Нет выбранного куска.');
  const [ci, ki] = val.split(':').map(Number);
  const ck = DB.chapters[ci].chunks[ki];

  const active = [...$('sceneHeroesBox').querySelectorAll('input:checked')].map(el => DB.heroes[Number(el.value)]);
  const hCtx = active.map(h => `- ${h.name} [Слот: ${h.slot}]: ${h.bio}`).join('\n');
  const note = $('tunnelNote').value.trim();

  const sys = `Ты редактор аудиоспектакля. Преобразуй фрагмент книги в чистый сценарий для озвучки:
1. Исправь все опечатки и пунктуацию.
2. Повествование автора (слот SET3) и каждую реплику оформи построчно в едином формате:
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон] Текст
3. Учитывай поведение выбранных героев:
${hCtx || 'Профили не выбраны, распредели роли между GG1, GG2, SET1, SET2, SET3.'}
4. Сохраняй сюжет полностью без сокращений. ${note ? 'Указание: ' + note : ''}`;

  log('Туннель ВсеГПТ: собираю сценарий...');
  try {
    const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: DB.config?.vsegpt_model || 'openai/gpt-4o-mini', messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }] })
    });
    const out = (await r.json()).choices?.[0]?.message?.content;
    if (!out) throw new Error('Пустой ответ API');
    ck.script = out; ck.status = 'сценарий';
    $('scriptOut').value = out;
    renderTunnelUI();
    log('Сценарий готов! Проверь и нажми «Сохранить правки».');
  } catch (e) { log('Ошибка ВсеГПТ: ' + e.message); }
};

$('btnSaveScript').onclick = async () => {
  const val = $('selChunk').value;
  if (!val) return;
  const [ci, ki] = val.split(':').map(Number);
  DB.chapters[ci].chunks[ki].script = $('scriptOut').value;
  DB.chapters[ci].chunks[ki].status = 'сценарий';
  renderTunnelUI();
  await pushDB();
};

setTimeout(() => { if (window.DB) renderTunnelUI(); }, 1200);