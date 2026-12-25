// p43.js — Живой темп/тон для Анфисы и Наташи + реальные сэмплы (ручей 5%, SFX) + чистый MP3
(function patchProSceneMixer() {
  const SFX_URLS = {
    brook: 'https://mixkit.co',
    clap:  'https://mixkit.co',
    slap:  'https://mixkit.co',
    thud:  'https://mixkit.co',
    door:  'https://mixkit.co'
  };

  // Загружаем кодировщик MP3 (lamejs) один раз
  if (!window.lamejs) {
    const s = document.createElement('script');
    s.src = 'https://jsdelivr.net';
    document.head.appendChild(s);
  }

  async function loadSample(actx, url) {
    const ab = await (await fetch(url)).arrayBuffer();
    return await actx.decodeAudioData(ab);
  }

  function encodeMp3(floatSamples, sr) {
    if (!window.lamejs) return SceneFX.encodeWav(floatSamples, sr);
    const enc = new lamejs.Mp3Encoder(1, sr, 128);
    const mp3Data = [];
    const step = 1152;
    for (let i = 0; i < floatSamples.length; i += step) {
      const slice = new Int16Array(Math.min(step, floatSamples.length - i));
      for (let j = 0; j < slice.length; j++) {
        const v = Math.max(-1, Math.min(1, floatSamples[i + j]));
        slice[j] = v < 0 ? v * 0x8000 : v * 0x7FFF;
      }
      const buf = enc.encodeBuffer(slice);
      if (buf.length) mp3Data.push(buf);
    }
    const end = enc.flush();
    if (end.length) mp3Data.push(end);
    return new Blob(mp3Data, { type: 'audio/mpeg' });
  }

  // Перехватываем отправку в Звукограм из p42.js: поднимаем темп/тон Тиль (Анфиса) и Наташи + чиним "Идио́ты"
  const origFetch = window.fetch;
  window.fetch = async function(url, init) {
    if (typeof url === 'string' && url.includes('zvukogram.com') && init?.body) {
      const p = new URLSearchParams(init.body.toString());
      const v = (p.get('voice') || '').toLowerCase();
      let txt = (p.get('text') || '').replace(/Иди\+оты/gi, 'Идио\u0301ты');
      p.set('text', txt);
      if (v.includes('анфис')) { p.set('speed', '1.18'); p.set('pitch', '2.0'); }
      else if (v.includes('натал')) { p.set('speed', '1.12'); p.set('pitch', '1.2'); }
      init.body = p;
    }
    return origFetch.apply(this, arguments);
  };

  // Подменяем синтезатор эффектов и фона в SceneFX на реальные живые сэмплы (ручей на 5%)
  const cache = {};
  if (window.SceneFX) {
    SceneFX.makeSfx = (kind, sr) => {
      const key = kind.includes('ладош') ? 'clap' : kind.includes('пощёчин') ? 'slap' : kind.includes('двер') ? 'door' : 'thud';
      return cache[key] || new Float32Array(Math.floor(sr * 0.3));
    };
    SceneFX.makeAmbient = (len, sr) => {
      const out = new Float32Array(len);
      const b = cache.brook;
      if (!b) return out;
      for (let i = 0; i < len; i++) out[i] = b[i % b.length] * 0.05; // 5% громкости ручья
      return out;
    };
    SceneFX.encodeWav = (pcm, sr) => encodeMp3(pcm, sr);
  }

  // Предзагрузка живых сэмплов и исправление расширения скачиваемого файла на .mp3
  async function preloadRealSamples() {
    try {
      const actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100 });
      for (const [k, u] of Object.entries(SFX_URLS)) {
        const buf = await loadSample(actx, u);
        cache[k] = buf.getChannelData(0);
      }
      log('Живые звуки (ручей, пощёчина, хлопок, дверь) загружены!');
    } catch (e) { log('Сэмплы SFX: ' + e.message); }
  }

  setTimeout(() => {
    preloadRealSamples();
    const out = $('sceneAudioOut');
    if (out) {
      new MutationObserver(() => {
        const a = out.querySelector('a[download]');
        if (a && a.download.endsWith('.wav')) {
          a.download = a.download.replace('.wav', '.mp3');
          a.textContent = a.textContent.replace('.wav', '.mp3');
        }
      }).observe(out, { childList: true });
    }
  }, 2800);
})();