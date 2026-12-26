// p48.js — Возврат 3 оптовых запросов для сцены + скачивание MP3 без CORS-зависаний
(function patchBulkSceneNoHang() {
  const ZV_API = 'https://zvukogram.com';
  const nativeFetch = window.fetch.bind(window);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function downloadMp3Safe(url) {
    for (const u of [url, 'https://corsproxy.io?' + encodeURIComponent(url)]) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 20000);
        const r = await nativeFetch(u, { signal: ctrl.signal });
        clearTimeout(tid);
        if (!r.ok) continue;
        const ab = await r.arrayBuffer();
        if (ab.byteLength > 500) return ab;
      } catch (_) {}
    }
    throw new Error('Сбой скачивания MP3');
  }

  async function runBulk3RequestsScene() {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email во вкладке 5.');
    const xml = $('sceneXmlInput')?.value.trim();
    if (!xml) return log('Вставь текст сцены.');

    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v]));
    const events = [], rolesMap = new Map();
    const rx = /<dialog\s+voice="([^"]+)"[^>]*>([\s\S]*?)<\/dialog>|<break\s+time="(\d+)(ms|s)"\s*\/?>|\[СЮДА ВСТАВИТЬ:\s*([^\]]+)\]/gi;
    let m;
    while ((m = rx.exec(xml)) !== null) {
      if (m[1]) {
        const tag = m[1].toUpperCase();
        const txt = m[2].replace(/<break\s+time="(\d+)(ms|s)"\s*\/?>/gi, (_, t, u) =>
          `<break time="${u === 'ms' ? (Number(t) / 1000).toFixed(2) + 's' : t + 's'}"/>`
        ).trim();
        let cfg = vMap.SET1 || {}, dp = 0, ds = 0;
        if (tag.includes('НИКОЛА')) cfg = vMap.GG1 || cfg;
        else if (tag.includes('НАТАШ')) { cfg = vMap.GG2 || cfg; dp = 1.0; ds = 0.15; }
        else if (tag.includes('ТИЛ')) { cfg = vMap.SET3 || cfg; dp = 1.5; ds = 0.12; }
        const roleKey = `${tag}|${cfg.voice_id}`;
        const idx = events.length;
        events.push({ type: 'speech', roleKey });
        if (!rolesMap.has(roleKey)) {
          rolesMap.set(roleKey, {
            label: tag, voice: cfg.voice_id || 'Медведь Топтыгин',
            pitch: (Number(cfg.pitch || 0) + dp).toFixed(1),
            speed: Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + ds)).toFixed(2),
            items: []
          });
        }
        rolesMap.get(roleKey).items.push({ idx, text: txt });
      } else if (m[3]) {
        events.push({ type: 'pause', sec: m[4].toLowerCase() === 'ms' ? Number(m[3]) / 1000 : Number(m[3]) });
      } else if (m[5]) {
        events.push({ type: 'sfx', kind: m[5].toLowerCase() });
      }
    }

    const roles = [...rolesMap.values()];
    const totalChars = events.filter(e => e.type === 'speech').length;
    if (!confirm(`Оптовая сборка сцены:\n• Запросов в Звукограм: ${roles.length} (по 1 на героя)\n• Реплик в нарезке: ${totalChars}`)) return;

    const actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100 });
    const sr = actx.sampleRate;
    const speechBufs = new Array(events.length);

    for (let r = 0; r < roles.length; r++) {
      const role = roles[r];
      $('sceneAudioOut').innerHTML = `📦 Оптовый голос <b>${r + 1}/${roles.length}</b>: ${role.label}...`;
      const joined = role.items.map(it => it.text).join(' <break time="1.8s"/> ');
      const fd = new URLSearchParams({ token: tok, email: mail, voice: role.voice, text: joined, format: 'mp3', speed: role.speed, pitch: role.pitch });
      const res = await (await nativeFetch(ZV_API + 'longtext', { method: 'POST', body: fd })).json();
      if (res.balans !== undefined) log(`Баланс после ${role.label}: ${res.balans}`);

      let url = res.file_cors || res.file;
      for (let a = 0; !url && res.id && a < 30; a++) {
        await sleep(3000);
        const s = await (await nativeFetch(ZV_API + 'result', { method: 'POST', body: new URLSearchParams({ token: tok, email: mail, id: String(res.id) }) })).json();
        if (s.file_cors || s.file) url = s.file_cors || s.file;
      }
      if (!url) return log('Нет ссылки для ' + role.label);
      const ab = await downloadMp3Safe(url);
      const decoded = await actx.decodeAudioData(ab);
      const ranges = SceneFX.sliceSilence(decoded, role.items.length);
      const pcm = decoded.getChannelData(0);
      role.items.forEach((it, j) => {
        const rg = ranges[j];
        speechBufs[it.idx] = rg ? pcm.slice(rg.at(0), rg.at(1)) : new Float32Array(0);
      });
    }

    const parts = events.map((ev, idx) =>
      ev.type === 'speech' ? (speechBufs[idx] || new Float32Array(0)) :
      ev.type === 'pause' ? new Float32Array(Math.floor(sr * ev.sec)) :
      SceneFX.makeSfx(ev.kind, sr)
    );
    const total = parts.reduce((s, p) => s + p.length, 0);
    const amb = SceneFX.makeAmbient(total, sr);
    const mix = new Float32Array(total);
    for (let i = 0, p = 0; i < parts.length; i++) {
      for (let k = 0; k < parts[i].length; k++, p++) mix[p] = parts[i][k] + amb[p];
    }
    const blob = SceneFX.encodeWav(mix, sr);
    const outUrl = URL.createObjectURL(blob);
    $('sceneAudioOut').innerHTML = `
      <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Готово за ${roles.length} запроса!</div>
      <audio controls src="${outUrl}" style="width:100%;margin-bottom:6px"></audio>
      <a href="${outUrl}" download="Scene_Final.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать Scene_Final.mp3</a>
    `;
  }

  setTimeout(() => { if ($('btnBuildSceneDrama')) $('btnBuildSceneDrama').onclick = runBulk3RequestsScene; }, 3200);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => {
    setTimeout(() => { if ($('btnBuildSceneDrama')) $('btnBuildSceneDrama').onclick = runBulk3RequestsScene; }, 450);
  });
})();