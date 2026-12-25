// p42.js — Часть 2/2: Интерфейс и сборка сцены с <dialog>, паузами и фоном
(function patchSceneDramaUI() {
  const ZV_API = 'https://' + 'zvukogram' + '.com/index.php?r=api/';
  const rawFetch = window.fetch.bind(window);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function parseSceneXml(xml) {
    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v]));
    const events = [];
    const rx = /<dialog\s+voice="([^"]+)"[^>]*>([\s\S]*?)<\/dialog>|<break\s+time="(\d+)(ms|s)"\s*\/?>|\[СЮДА ВСТАВИТЬ:\s*([^\]]+)\]/gi;
    let m;
    while ((m = rx.exec(xml)) !== null) {
      if (m[1]) {
        const tag = m[1].toUpperCase();
        const text = m[2].replace(/<break\s+time="(\d+)(ms|s)"\s*\/?>/gi, (_, t, u) =>
          `<break time="${u === 'ms' ? (Number(t) / 1000).toFixed(2) + 's' : t + 's'}"/>`
        ).trim();
        let cfg = vMap.SET1 || {}, pitchShift = 0;
        if (tag.includes('НИКОЛА')) cfg = vMap.GG1 || cfg;
        else if (tag.includes('НАТАШ')) cfg = vMap.GG2 || cfg;
        else if (tag.includes('ТИЛ')) { cfg = vMap.SET3 || cfg; pitchShift = 1.5; }
        events.push({
          type: 'speech', roleKey: `${tag}|${cfg.voice_id}`, label: tag,
          voice: cfg.voice_id || 'Медведь Топтыгин',
          pitch: (Number(cfg.pitch || 0) + pitchShift).toFixed(1),
          speed: Number(cfg.speed || 1).toFixed(2), text
        });
      } else if (m[3]) {
        events.push({ type: 'pause', sec: m[4].toLowerCase() === 'ms' ? Number(m[3]) / 1000 : Number(m[3]) });
      } else if (m[5]) {
        events.push({ type: 'sfx', kind: m[5].toLowerCase() });
      }
    }
    return events;
  }

  async function buildSceneAudio() {
    if (!window.SceneFX) return log('Не загружен модуль p41.js!');
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');
    const xml = $('sceneXmlInput')?.value.trim();
    if (!xml) return log('Вставь текст сцены с тегами <dialog>.');

    const events = parseSceneXml(xml);
    const rolesMap = new Map();
    events.forEach((ev, idx) => {
      if (ev.type !== 'speech') return;
      if (!rolesMap.has(ev.roleKey)) rolesMap.set(ev.roleKey, { ...ev, items: [] });
      rolesMap.get(ev.roleKey).items.push({ idx, text: ev.text });
    });

    const roles = [...rolesMap.values()];
    const chars = events.filter(e => e.type === 'speech').reduce((s, e) => s + e.text.length, 0);
    if (!confirm(`Собрать сцену со звуками и фоном?\n• Голосовых запросов: ${roles.length}\n• Символов: ${chars}\n• Эффектов SFX: ${events.filter(e => e.type === 'sfx').length}`)) return;

    const actx = new (window.AudioContext || window.webkitAudioContext)();
    const sr = actx.sampleRate;
    const speechBuffers = new Array(events.length);

    for (let r = 0; r < roles.length; r++) {
      const role = roles[r];
      $('sceneAudioOut').innerHTML = `🎙 Запись голоса <b>${r + 1}/${roles.length}</b>: <span class="badge">${role.label}</span>...`;
      const joined = role.items.map(it => it.text).join(' <break time="1.8s"/> ');
      const fd = new URLSearchParams({ token: tok, email: mail, voice: role.voice, text: joined, format: 'mp3', speed: role.speed, pitch: role.pitch });
      const res = await (await rawFetch(ZV_API + (joined.length <= 980 ? 'text' : 'longtext'), { method: 'POST', body: fd })).json();
      if (res.balans !== undefined) log(`Баланс после ${role.label}: ${res.balans}`);
      let url = res.file_cors || res.file;
      if (!url && res.id) {
        for (let a = 0; a < 40; a++) {
          await sleep(3000);
          const s = await (await rawFetch(ZV_API + 'result', { method: 'POST', body: new URLSearchParams({ token: tok, email: mail, id: String(res.id) }) })).json();
          if (s.file_cors || s.file) { url = s.file_cors || s.file; break; }
        }
      }
      if (!url) return log('Ошибка получения аудио для ' + role.label);
      const ab = await (await rawFetch(url)).arrayBuffer();
      const decoded = await actx.decodeAudioData(ab);
      const ranges = SceneFX.sliceSilence(decoded, role.items.length);
      const pcm = decoded.getChannelData(0);
      role.items.forEach((it, j) => {
        const rg = ranges[j];
        speechBuffers[it.idx] = rg ? pcm.slice(rg.at(0), rg.at(1)) : new Float32Array(0);
      });
    }

    const parts = [];
    events.forEach((ev, idx) => {
      if (ev.type === 'speech') parts.push(speechBuffers[idx] || new Float32Array(0));
      else if (ev.type === 'pause') parts.push(new Float32Array(Math.floor(sr * ev.sec)));
      else if (ev.type === 'sfx') parts.push(SceneFX.makeSfx(ev.kind, sr));
    });

    const totalLen = parts.reduce((s, p) => s + p.length, 0);
    const ambient = SceneFX.makeAmbient(totalLen, sr);
    const mixed = new Float32Array(totalLen);
    for (let i = 0, pos = 0; i < parts.length; i++) {
      for (let k = 0; k < parts[i].length; k++, pos++) mixed[pos] = parts[i][k] + ambient[pos];
    }

    const wavUrl = URL.createObjectURL(SceneFX.encodeWav(mixed, sr));
    $('sceneAudioOut').innerHTML = `
      <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Сцена со звуками и ручьём готова!</div>
      <audio controls src="${wavUrl}" style="width:100%;margin-bottom:6px"></audio>
      <a href="${wavUrl}" download="Scene_Nikolay_Til_Natasha.wav" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать сцену (.wav)</a>
    `;
    log('Радиоспектакль со звуками и фоном собран!');
  }

  function injectSceneBox() {
    const tab = $('tab-audio');
    if (!tab || $('sceneDramaBox')) return;
    const box = document.createElement('div');
    box.id = 'sceneDramaBox';
    box.className = 'card-item';
    box.style.cssText = 'margin-top:12px;border-color:var(--acc)';
    box.innerHTML = `
      <b>🎬 Сцена со звуками и фоном (ручей + птицы)</b>
      <textarea id="sceneXmlInput" style="min-height:110px;margin-top:6px" placeholder="Вставь сюда текст с тегами &lt;dialog voice=&quot;...&quot;&gt; и паузами..."></textarea>
      <button type="button" class="ok" id="btnBuildSceneDrama" style="margin-top:6px">🎙 Собрать радиоспектакль (3 запроса + SFX + фон)</button>
      <div id="sceneAudioOut" style="margin-top:8px"></div>
    `;
    tab.appendChild(box);
    $('btnBuildSceneDrama').onclick = buildSceneAudio;
  }

  setTimeout(injectSceneBox, 2500);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(injectSceneBox, 300));
})();