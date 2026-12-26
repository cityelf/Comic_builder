// p47.js — Надёжный быстрый движок для окна сцены (без зависаний CORS и longtext)
(function patchFastReliableSceneBuilder() {
  const ZV_API = 'https://zvukogram.com';
  const nativeFetch = window.fetch.bind(window);

  // Быстрая загрузка MP3 с защитой от CORS и зависаний (таймаут 20 сек)
  async function fetchAudioBufferSafe(url, actx) {
    const tryUrls = [
      url,
      'https://corsproxy.io?' + encodeURIComponent(url)
    ];
    for (const u of tryUrls) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 20000);
        const r = await nativeFetch(u, { signal: ctrl.signal });
        clearTimeout(tid);
        if (!r.ok) continue;
        const ab = await r.arrayBuffer();
        if (ab.byteLength > 500) return await actx.decodeAudioData(ab);
      } catch (_) {}
    }
    throw new Error('Не удалось скачать MP3 дорожку (таймаут/CORS)');
  }

  async function runFastScene() {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
    const xml = $('sceneXmlInput')?.value.trim();
    if (!xml) return log('Вставь текст сцены с тегами <dialog>.');

    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v]));
    const events = [];
    const rx = /<dialog\s+voice="([^"]+)"[^>]*>([\s\S]*?)<\/dialog>|<break\s+time="(\d+)(ms|s)"\s*\/?>|\[СЮДА ВСТАВИТЬ:\s*([^\]]+)\]/gi;
    let m;
    while ((m = rx.exec(xml)) !== null) {
      if (m[1]) {
        const tag = m[1].toUpperCase();
        const cleanTxt = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        let cfg = vMap.SET1 || {}, dp = 0, ds = 0;
        if (tag.includes('НИКОЛА')) cfg = vMap.GG1 || cfg;
        else if (tag.includes('НАТАШ')) { cfg = vMap.GG2 || cfg; dp = 1.0; ds = 0.15; }
        else if (tag.includes('ТИЛ')) { cfg = vMap.SET3 || cfg; dp = 1.5; ds = 0.12; }
        events.push({
          type: 'speech', label: tag,
          voice: cfg.voice_id || 'Медведь Топтыгин',
          pitch: (Number(cfg.pitch || 0) + dp).toFixed(1),
          speed: Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + ds)).toFixed(2),
          text: cleanTxt
        });
      } else if (m[3]) {
        events.push({ type: 'pause', sec: m[4].toLowerCase() === 'ms' ? Number(m[3]) / 1000 : Number(m[3]) });
      } else if (m[5]) {
        events.push({ type: 'sfx', kind: m[5].toLowerCase() });
      }
    }

    const speeches = events.filter(e => e.type === 'speech');
    if (!speeches.length) return log('В тексте нет тегов <dialog>.');
    if (!confirm(`Запустить быструю сборку сцены?\n• Реплик: ${speeches.length}\n• Символов: ${speeches.reduce((s, e) => s + e.text.length, 0)}`)) return;

    const actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100 });
    const sr = actx.sampleRate;
    const parts = [];

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'pause') {
        parts.push(new Float32Array(Math.floor(sr * ev.sec)));
      } else if (ev.type === 'sfx') {
        parts.push(window.SceneFX ? SceneFX.makeSfx(ev.kind, sr) : new Float32Array(Math.floor(sr * 0.3)));
      } else {
        $('sceneAudioOut').innerHTML = `⚡ Озвучка реплики <b>${i + 1}/${events.length}</b> (${ev.label})...`;
        const fd = new URLSearchParams({
          token: tok, email: mail, voice: ev.voice, text: ev.text,
          format: 'mp3', speed: ev.speed, pitch: ev.pitch
        });
        const r = await nativeFetch(ZV_API + 'text', { method: 'POST', body: fd });
        const d = await r.json();
        const link = d.file_cors || d.file;
        if (!link) return log(`Ошибка Звукограма (${ev.label}): ${d.error || JSON.stringify(d)}`);
        const abuf = await fetchAudioBufferSafe(link, actx);
        parts.push(abuf.getChannelData(0));
      }
    }

    const total = parts.reduce((s, p) => s + p.length, 0);
    const amb = window.SceneFX ? SceneFX.makeAmbient(total, sr) : new Float32Array(total);
    const mix = new Float32Array(total);
    for (let i = 0, pos = 0; i < parts.length; i++) {
      for (let k = 0; k < parts[i].length; k++, pos++) mix[pos] = parts[i][k] + amb[pos];
    }

    const blob = window.SceneFX ? SceneFX.encodeWav(mix, sr) : new Blob();
    const url = URL.createObjectURL(blob);
    $('sceneAudioOut').innerHTML = `
      <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Сцена полностью готова!</div>
      <audio controls src="${url}" style="width:100%;margin-bottom:6px"></audio>
      <a href="${url}" download="Scene_Ready.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать Scene_Ready.mp3</a>
    `;
    log('Сцена успешно собрана и готова к скачиванию!');
  }

  setTimeout(() => {
    const btn = $('btnBuildSceneDrama');
    if (btn) btn.onclick = runFastScene;
  }, 3000);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => {
    setTimeout(() => { if ($('btnBuildSceneDrama')) $('btnBuildSceneDrama').onclick = runFastScene; }, 400);
  });
})();