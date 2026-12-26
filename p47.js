// p46.js — Фикс блока сцены: longtext для <break> + рабочие SFX и фон ручья
(function fixSceneDramaBlock() {
  const ZV_LONG = 'https://zvukogram.com';
  const origFetch = window.fetch.bind(window);

  // 1. Заворачиваем короткие запросы с <break> в longtext, чтобы Звукограм отдавал id/file
  window.fetch = async function(url, init) {
    if (typeof url === 'string' && url.includes('r=api/text') && init?.body?.toString().includes('break')) {
      return origFetch(ZV_LONG, init);
    }
    return origFetch(url, init);
  };

  // 2. Рабочие оффлайн-SFX и мягкий фон ручья/птиц без CORS-блокировок
  if (window.SceneFX) {
    SceneFX.makeSfx = (kind, sr) => {
      const len = Math.floor(sr * (kind.includes('двер') ? 0.5 : 0.25)), out = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const t = i / sr, w = Math.random() * 2 - 1;
        out[i] = kind.includes('двер')
          ? Math.sin(2 * Math.PI * (70 - t * 35) * t) * Math.exp(-t * 11) * 0.9
          : (w * 0.7 + Math.sin(2 * Math.PI * 800 * t) * 0.5) * Math.exp(-t * 32) * 0.9;
      }
      return out;
    };
    SceneFX.makeAmbient = (len, sr) => {
      const out = new Float32Array(len);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048;
        out[i] = (b0 + b1 + b2) * 0.015;
      }
      return out;
    };
  }
})();