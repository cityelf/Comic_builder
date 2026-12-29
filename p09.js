/* p09.js */
(function () {
  const LIST = Array.of(
    { slot: 'GG1', label: 'ГГ 1 (Николай)', voice_id: 'Николай Эльф clone', speed: 1.05, pitch: -1 },
    { slot: 'GG2', label: 'ГГ 2 (Наталья)', voice_id: 'Наталья clone', speed: 0.95, pitch: 0.3 },
    { slot: 'SET1', label: 'Автор (Рассказчик)', voice_id: 'Медведь Топтыгин', speed: 1.05, pitch: -1 },
    { slot: 'SET2', label: 'Мужские (основные)', voice_id: 'Даниил', speed: 1.0, pitch: 0 },
    { slot: 'SET3', label: 'Женские (нейтральные)', voice_id: 'Дарья', speed: 1.1, pitch: 0 },
    { slot: 'SET4', label: 'Мужские (жёсткие)', voice_id: 'Ollie RU', speed: 1.1, pitch: 0 },
    { slot: 'SET5', label: 'Женские (интимные)', voice_id: '18+ Анжела', speed: 1.0, pitch: 0 }
  );

  function force7() {
    const box = document.getElementById('voicesBox');
    if (!box || !window.DB || !DB.voices) return;
    let dirty = false;
    LIST.forEach(p => {
      const ex = DB.voices.find(v => v.slot === p.slot);
      if (!ex) { DB.voices.push(Object.assign({}, p)); dirty = true; }
      else if ((p.slot === 'SET2' && ex.voice_id === 'Антон') || (p.slot === 'SET3' && ex.voice_id === '18+ Анфиса')) {
        Object.assign(ex, p); dirty = true;
      }
    });
    if (dirty && window.pushDB) pushDB();
    if (box.querySelectorAll('input').length < 21) {
      box.innerHTML = '';
      LIST.forEach(p => {
        const v = DB.voices.find(x => x.slot === p.slot) || p;
        const i = DB.voices.indexOf(v);
        const row = document.createElement('div');
        row.style.cssText = 'display:grid;grid-template-columns:76px 1fr 48px 44px 32px;gap:4px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)';
        const lbl = document.createElement('div');
        lbl.innerHTML = '<b>' + v.slot + '</b><div style="font-size:10px;color:var(--muted)">' + p.label + '</div>';
        const iv = document.createElement('input'); iv.value = v.voice_id; iv.style.padding = '5px';
        iv.onchange = () => { DB.voices.at(i).voice_id = iv.value.trim(); pushDB(); };
        const is = document.createElement('input'); is.type = 'number'; is.step = '0.05'; is.value = v.speed; is.style.padding = '5px 2px';
        is.onchange = () => { DB.voices.at(i).speed = Number(is.value); pushDB(); };
        const ip = document.createElement('input'); ip.type = 'number'; ip.step = '0.5'; ip.value = v.pitch; ip.style.padding = '5px 2px';
        ip.onchange = () => { DB.voices.at(i).pitch = parseFloat(String(ip.value).replace(',', '.')) || 0; pushDB(); };
        const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'sec'; bt.textContent = '▶'; bt.style.cssText = 'min-width:auto;padding:5px';
        bt.onclick = () => { if (window.testSingleVoice) window.testSingleVoice(i); };
        row.appendChild(lbl); row.appendChild(iv); row.appendChild(is); row.appendChild(ip); row.appendChild(bt);
        box.appendChild(row);
      });
    }
  }
  setInterval(force7, 800);
})();