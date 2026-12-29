/* p61.js — 7 слотов голосов в #voicesBox + смысловая нарезка сцен + промпт эмоций */
(function () {
  if (window.__p61Applied) return;
  window.__p61Applied = true;

  const VSE_CHAT = ['https:/', 'api.vsegpt.ru', 'v1', 'chat', 'completions'].join('/');
  let semanticCache = null;

  const PRESETS = Array.of(
    { slot: 'GG1', label: 'ГГ 1 (Николай)', voice_id: 'Николай Эльф clone', speed: 1.05, pitch: -1 },
    { slot: 'GG2', label: 'ГГ 2 (Наталья)', voice_id: 'Наталья clone', speed: 0.95, pitch: 0.3 },
    { slot: 'SET1', label: 'Автор (Рассказчик)', voice_id: 'Медведь Топтыгин', speed: 1.05, pitch: -1 },
    { slot: 'SET2', label: 'Мужские (основные)', voice_id: 'Даниил', speed: 1.0, pitch: 0 },
    { slot: 'SET3', label: 'Женские (нейтральные)', voice_id: 'Дарья', speed: 1.1, pitch: 0 },
    { slot: 'SET4', label: 'Мужские (жёсткие)', voice_id: 'Ollie RU', speed: 1.1, pitch: 0 },
    { slot: 'SET5', label: 'Женские (интимные)', voice_id: '18+ Анжела', speed: 1.0, pitch: 0 }
  );

  function drawSevenSlots() {
    if (!window.DB || !DB.voices) return;
    let dirty = false;
    for (const p of PRESETS) {
      const ex = DB.voices.find(v => v.slot === p.slot);
      if (!ex) { DB.voices.push({ ...p }); dirty = true; }
      else {
        if (ex.label !== p.label) { ex.label = p.label; dirty = true; }
        if ((p.slot === 'SET2' && ex.voice_id === 'Антон') || (p.slot === 'SET3' && ex.voice_id === '18+ Анфиса')) {
          Object.assign(ex, p); dirty = true;
        }
      }
    }
    const box = document.getElementById('voicesBox');
    if (box) {
      box.innerHTML = '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;font-size:11px;color:var(--muted);padding-bottom:4px;border-bottom:1px solid var(--line)"><div>Роль</div><div>Голос</div><div>Темп</div><div>Тон</div><div>▶</div></div>' +
        PRESETS.map(p => {
          const v = DB.voices.find(x => x.slot === p.slot) || p;
          const idx = DB.voices.indexOf(v);
          return '<div style="display:grid;grid-template-columns:76px 1fr 50px 44px 34px;gap:5px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)">' +
            '<div><b>' + v.slot + '</b><div style="font-size:10px;color:var(--muted);line-height:1.1">' + p.label + '</div></div>' +
            '<input data-i="' + idx + '" data-f="voice_id" value="' + (v.voice_id || '') + '" style="padding:5px">' +
            '<input data-i="' + idx + '" data-f="speed" type="number" step="0.05" value="' + (v.speed ?? 1) + '" style="padding:5px 3px">' +
            '<input data-i="' + idx + '" data-f="pitch" type="number" step="0.5" value="' + (v.pitch ?? 0) + '" style="padding:5px 3px">' +
            '<button type="button" class="sec btn-vtst" data-i="' + idx + '" style="min-width:auto;padding:5px">▶</button></div>';
        }).join('');
      box.querySelectorAll('input').forEach(inp => {
        inp.onchange = async () => {
          const it = DB.voices[Number(inp.dataset.i)];
          if (it) { it[inp.dataset.f] = inp.type === 'number' ? (parseFloat(String(inp.value).replace(',', '.')) || 0) : inp.value.trim(); if (window.pushDB) await pushDB(); }
        };
      });
      box.querySelectorAll('.btn-vtst').forEach(btn => {
        btn.onclick = () => window.testSingleVoice && window.testSingleVoice(Number(btn.dataset.i));
      });
    }
    if (dirty && window.pushDB) pushDB();
  }

  window.renderAudioUI = drawSevenSlots;
  setTimeout(drawSevenSlots, 1200);
  setTimeout(drawSevenSlots, 3000);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(drawSevenSlots, 100));

  if ($('btnSplit')) {
    $('btnSplit').onclick = async () => {
      const raw = $('rawText').value.trim(), key = localStorage.getItem('cb_vsegpt');
      if (!raw || !key) return log('Проверь текст и ключ ВсеГПТ.');
      if (raw.length <= 10500) { semanticCache = Array.of(raw); $('chunksPreview').innerHTML = '<div class="card-item"><b>Сцена 1</b> (' + raw.length + ' зн.)</div>'; return; }
      log('Claude ищет смысловые границы сцен...');
      const sys = 'Вставь маркер ===CUT=== в текст строго на смене локации, времени или в конце диалога каждые 7000-10500 символов. Не меняй текст, верни только текст с ===CUT===.';
      const r = await fetch(VSE_CHAT, { method: 'POST', headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'anthropic/claude-sonnet-4.6', temperature: 0.1, max_tokens: 16000, messages: Array.of({ role: 'system', content: sys }, { role: 'user', content: raw }) }) });
      const txt = (await r.json()).choices?.at(0)?.message?.content || '';
      semanticCache = txt.split('===CUT===').map(s => s.trim()).filter(Boolean);
      $('chunksPreview').innerHTML = semanticCache.map((c, i) => '<div class="card-item"><b>Сцена ' + (i + 1) + '</b> (' + c.length + ' зн.) — ' + c.slice(0, 60) + '...</div>').join('');
      log('Готово: ' + semanticCache.length + ' смысловых сцен.');
    };
  }

  if ($('btnSaveChap')) {
    $('btnSaveChap').onclick = async () => {
      const title = $('chapTitle').value.trim() || ('Глава ' + (DB.chapters.length + 1)), raw = $('rawText').value.trim();
      if (!raw) return log('Текст пуст.');
      const list = semanticCache?.length ? semanticCache : splitTextToChunks(raw, 9000);
      DB.chapters.push({ title, chunks: list.map(t => ({ raw: t, script: '', status: 'черновик' })) });
      semanticCache = null; renderTunnelUI(); $('chapTitle').value = ''; $('rawText').value = ''; $('chunksPreview').innerHTML = '';
      await pushDB(); log('Глава «' + title + '» сохранена (' + list.length + ' сцен).');
    };
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('api.vsegpt.ru/v1/chat/completions') && init && typeof init.body === 'string') {
      try {
        const body = JSON.parse(init.body), sys = body.messages?.find(m => m.role === 'system');
        if (sys && !sys.content.includes('SET4')) {
          const brk = String.fromCharCode(60) + 'break time="0.15s"/' + String.fromCharCode(62);
          sys.content += '\n\nСЛОТЫ: GG1=Николай | GG2=Наталья | SET1=Автор | SET2=муж.спокойные(Даниил) | SET3=жен.нейтральные(Дарья) | SET4=муж.жёсткие/гопота(Ollie RU) | SET5=жен.интимные(18+ Анжела). Для SET2-SET5: моложе/миниатюрнее -> dP:+1..+2.5, dS:+0.1..+0.3; старше/крупнее -> dP:-1..-2.5, dS:-0.1..-0.2. Для GG1/GG2: всегда dP:0; злость/рык передавай через удвоение "рр" и рубленые точки с ' + brk + '; игривость через "?!" и "...". В ЭМОЦИЯ пиши "шёпот"/"испуг" для тихих и "злость"/"угроза"/"крик" для громких фраз.';
          init.body = JSON.stringify(body);
        }
      } catch (_) {}
    }
    return origFetch(input, init);
  };
})();