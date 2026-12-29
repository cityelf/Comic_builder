/* p04.js */
(function () {
  const PRESETS = Array.of(
    { slot: 'GG1', label: 'ГГ 1 (Николай)', voice_id: 'Николай Эльф clone', speed: 1.05, pitch: -1 },
    { slot: 'GG2', label: 'ГГ 2 (Наталья)', voice_id: 'Наталья clone', speed: 0.95, pitch: 0.3 },
    { slot: 'SET1', label: 'Автор (Рассказчик)', voice_id: 'Медведь Топтыгин', speed: 1.05, pitch: -1 },
    { slot: 'SET2', label: 'Мужские (основные)', voice_id: 'Даниил', speed: 1.0, pitch: 0 },
    { slot: 'SET3', label: 'Женские (нейтральные)', voice_id: 'Дарья', speed: 1.1, pitch: 0 },
    { slot: 'SET4', label: 'Мужские (жёсткие)', voice_id: 'Ollie RU', speed: 1.1, pitch: 0 },
    { slot: 'SET5', label: 'Женские (интимные)', voice_id: '18+ Анжела', speed: 1.0, pitch: 0 }
  );

  function draw7() {
    const box = $('voicesBox');
    if (!box || !window.DB || !DB.voices) return;
    let dirty = false;
    for (const p of PRESETS) {
      const ex = DB.voices.find(v => v.slot === p.slot);
      if (!ex) { DB.voices.push({ ...p }); dirty = true; }
      else if ((p.slot === 'SET2' && ex.voice_id === 'Антон') || (p.slot === 'SET3' && ex.voice_id === '18+ Анфиса')) {
        Object.assign(ex, p); dirty = true;
      }
    }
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
        const item = DB.voices[Number(inp.dataset.i)];
        if (item) { item[inp.dataset.f] = inp.type === 'number' ? (parseFloat(String(inp.value).replace(',', '.')) || 0) : inp.value.trim(); if (window.pushDB) await pushDB(); }
      };
    });
    box.querySelectorAll('.btn-vtst').forEach(btn => {
      btn.onclick = () => window.testSingleVoice && window.testSingleVoice(Number(btn.dataset.i));
    });
    if (dirty && window.pushDB) pushDB();
  }

  window.renderAudioUI = draw7;
  setTimeout(draw7, 1500);
  setTimeout(draw7, 3000);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(draw7, 150));
})();