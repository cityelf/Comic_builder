// p44.js — Авто-сохранение ID дорожек сцены, докачка без повторной оплаты и надёжные SFX/ручей
(function patchSceneRecoveryAndCleanFx() {
  const ZV_API = 'https://' + 'zvukogram' + '.com/index.php?r=api/';
  const rawFetch = window.fetch.bind(window);
  let lastSceneIds = JSON.parse(localStorage.getItem('cb_last_scene_ids') || '[]');

  // 1. Перехватываем ответы Звукограма в сцене и запоминаем ID каждой дорожки в localStorage
  const prevFetch = window.fetch;
  window.fetch = async function(url, init) {
    const resp = await prevFetch.apply(this, arguments);
    if (typeof url === 'string' && url.includes('zvukogram.com') && (url.includes('text') || url.includes('longtext'))) {
      try {
        const d = await resp.clone().json();
        if (d.id) {
          lastSceneIds.push({ id: String(d.id), time: Date.now() });
          if (lastSceneIds.length > 6) lastSceneIds = lastSceneIds.slice(-6);
          localStorage.setItem('cb_last_scene_ids', JSON.stringify(lastSceneIds));
        }
      } catch (_) {}
    }
    return resp;
  };

  // 2. Улучшенные оффлайн-сэмплы (без CORS-ошибок mixkit.co: мягкий ручей 4% + хлесткая пощёчина и дверь)
  if (window.SceneFX) {
    SceneFX.makeSfx = (kind, sr) => {
      const dur = kind.includes('двер') ? 0.55 : 0.28;
      const len = Math.floor(sr * dur), out = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const t = i / sr, w = Math.random() * 2 - 1;
        if (kind.includes('ладош')) {
          const snap = Math.sin(2 * Math.PI * 1100 * t) * Math.exp(-t * 55);
          out[i] = (w * 0.65 + snap * 0.5) * Math.exp(-t * 36) * 0.85;
        } else if (kind.includes('пощёчин')) {
          const slap = Math.sin(2 * Math.PI * 820 * t) * Math.exp(-t * 48);
          const body = Math.sin(2 * Math.PI * 160 * t) * Math.exp(-t * 25);
          out[i] = (w * 0.7 + slap * 0.6 + body * 0.5) * Math.exp(-t * 32) * 0.95;
        } else if (kind.includes('двер')) {
          const thud = Math.sin(2 * Math.PI * (72 - t * 40) * t) * Math.exp(-t * 11);
          const slam = t < 0.04 ? w * (1 - t / 0.04) : 0;
          out[i] = (thud * 0.95 + slam * 0.6) * 0.95;
        } else {
          out[i] = (Math.sin(2 * Math.PI * (110 - t * 65) * t) * 0.9 + w * 0.3) * Math.exp(-t * 22) * 0.9;
        }
      }
      return out;
    };

    SceneFX.makeAmbient = (totalSamples, sr) => {
      const out = new Float32Array(totalSamples);
      let b0 = 0, b1 = 0, b2 = 0, bIdx = 0;
      const birds = [];
      for (let s = Math.floor(sr * 1.5); s < totalSamples - sr; s += Math.floor(sr * (3.5 + Math.random() * 4))) {
        birds.push({ start: s, len: Math.floor(sr * 0.12), f0: 3100 + Math.random() * 1200 });
      }
      for (let i = 0; i < totalSamples; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        const softWater = (b0 + b1 + b2) * 0.018 * (0.85 + 0.15 * Math.sin(i / (sr * 0.7)));
        let chirp = 0;
        const b = birds[bIdx];
        if (b) {
          if (i >= b.start && i < b.start + b.len) {
            const p = (i - b.start) / b.len;
            chirp = Math.sin(2 * Math.PI * (b.f0 + Math.sin(p * Math.PI * 2) * 500) * (i / sr)) * Math.sin(p * Math.PI) * 0.022;
          } else if (i >= b.start + b.len) bIdx++;
        }
        out[i] = softWater + chirp;
      }
      return out;
    };
  }

  // 3. Добавляем в карточку сцены кнопку локальной сборки из 3 скачанных MP3 (бесплатно)
  function addSceneLocalFilesBtn() {
    const btnMain = $('btnBuildSceneDrama');
    if (!btnMain || $('btnSceneFromFiles')) return;

    const inp = document.createElement('input');
    inp.type = 'file'; inp.id = 'sceneLocalInputs'; inp.accept = 'audio/*'; inp.multiple = true; inp.style.display = 'none';

    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'btnSceneFromFiles'; btn.className = 'sec';
    btn.style.marginTop = '6px';
    btn.textContent = '📂 Собрать сцену из 3 скачанных MP3 (0 ₽)';
    btn.onclick = () => inp.click();

    inp.onchange = async () => {
      const files = [...(inp.files || [])];
      if (files.length < 3) return log('Выбери сразу 3 файла: 1) Николай, 2) Тиль, 3) Наташа.');
      const xml = $('sceneXmlInput')?.value.trim();
      if (!xml) return log('Сначала вставь текст сцены в поле выше.');

      const actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100 });
      const sr = actx.sampleRate;
      const bufs = await Promise.all(files.slice(0, 3).map(async f => actx.decodeAudioData(await f.arrayBuffer())));

      // Разбираем теги <dialog> и паузы
      const events = [];
      const rx = /<dialog\s+voice="([^"]+)"[^>]*>([\s\S]*?)<\/dialog>|<break\s+time="(\d+)(ms|s)"\s*\/?>|\[СЮДА ВСТАВИТЬ:\s*([^\]]+)\]/gi;
      let m;
      while ((m = rx.exec(xml)) !== null) {
        if (m[1]) {
          const t = m[1].toUpperCase();
          const roleIdx = t.includes('НИКОЛА') ? 0 : t.includes('ТИЛ') ? 1 : 2;
          events.push({ type: 'speech', roleIdx });
        } else if (m[3]) {
          events.push({ type: 'pause', sec: m[4].toLowerCase() === 'ms' ? Number(m[3]) / 1000 : Number(m[3]) });
        } else if (m[5]) {
          events.push({ type: 'sfx', kind: m[5].toLowerCase() });
        }
      }

      const counts = [0, 1, 2].map(ri => events.filter(e => e.type === 'speech' && e.roleIdx === ri).length);
      const sliced = [0, 1, 2].map(ri => {
        const ranges = SceneFX.sliceSilence(bufs[ri], counts[ri]);
        const pcm = bufs[ri].getChannelData(0);
        return ranges.map(rg => pcm.slice(rg.at(0), rg.at(1)));
      });
      const cursors =;
      const parts = events.map(ev => {
        if (ev.type === 'speech') return sliced[ev.roleIdx][cursors[ev.roleIdx]++] || new Float32Array(0);
        if (ev.type === 'pause') return new Float32Array(Math.floor(sr * ev.sec));
        return SceneFX.makeSfx(ev.kind, sr);
      });

      const total = parts.reduce((s, p) => s + p.length, 0);
      const amb = SceneFX.makeAmbient(total, sr);
      const mix = new Float32Array(total);
      for (let i = 0, p = 0; i < parts.length; i++) {
        for (let k = 0; k < parts[i].length; k++, p++) mix[p] = parts[i][k] + amb[p];
      }
      const mp3Blob = SceneFX.encodeWav(mix, sr);
      const url = URL.createObjectURL(mp3Blob);
      $('sceneAudioOut').innerHTML = `
        <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Сцена собрана из готовых файлов (0 ₽)!</div>
        <audio controls src="${url}" style="width:100%;margin-bottom:6px"></audio>
        <a href="${url}" download="Scene_Final.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать Scene_Final.mp3</a>
      `;
    };

    btnMain.parentNode.insertBefore(btn, btnMain.nextSibling);
    btnMain.parentNode.insertBefore(inp, btn.nextSibling);
  }

  setTimeout(addSceneLocalFilesBtn, 2900);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(addSceneLocalFilesBtn, 350));
})();