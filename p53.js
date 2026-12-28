/* p53.js — Автономный синтез SFX (пощёчина, дверь, шаги, удар) вместо недоступных сэмплов Звукограма */
(function () {
  if (window.__p53Applied) return;
  window.__p53Applied = true;

  function renderWavBlob(durationSec, renderFn) {
    const sampleRate = 22050;
    const numSamples = Math.floor(sampleRate * durationSec);
    const data = new Float32Array(numSamples);
    renderFn(data, sampleRate);

    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, data[i]));
      view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  function buildBuiltinSfx() {
    const slap = renderWavBlob(0.28, (data, sr) => {
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 28);
        const noise = (Math.random() * 2 - 1);
        const snap = Math.sin(2 * Math.PI * (950 - t * 2400) * t) * Math.exp(-t * 45);
        data[i] = (noise * 0.75 + snap * 0.6) * env * 0.9;
      }
    });

    const door = renderWavBlob(0.55, (data, sr) => {
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const thud1 = Math.sin(2 * Math.PI * (78 * Math.exp(-t * 6)) * t) * Math.exp(-t * 11);
        const thud2 = t > 0.09 ? Math.sin(2 * Math.PI * 52 * (t - 0.09)) * Math.exp(-(t - 0.09) * 9) * 0.7 : 0;
        const click = (Math.random() * 2 - 1) * Math.exp(-t * 32) * 0.45;
        data[i] = (thud1 * 0.85 + thud2 + click) * 0.9;
      }
    });

    const steps = renderWavBlob(1.1, (data, sr) => {
      [0.05, 0.58].forEach((offset) => {
        for (let i = 0; i < data.length; i++) {
          const t = i / sr - offset;
          if (t >= 0 && t < 0.25) {
            const heel = Math.sin(2 * Math.PI * 115 * t) * Math.exp(-t * 24);
            const grit = (Math.random() * 2 - 1) * Math.exp(-t * 35) * 0.4;
            data[i] += (heel * 0.7 + grit) * 0.8;
          }
        }
      });
    });

    const hit = renderWavBlob(0.35, (data, sr) => {
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const punch = Math.sin(2 * Math.PI * (130 * Math.exp(-t * 14)) * t) * Math.exp(-t * 14);
        const noise = (Math.random() * 2 - 1) * Math.exp(-t * 26) * 0.5;
        data[i] = (punch + noise) * 0.9;
      }
    });

    return {
      slap,
      'пощечина': slap,
      'пощёчина': slap,
      door,
      'дверь': door,
      'хлопок': door,
      steps,
      'шаги': steps,
      hit,
      'удар': hit
    };
  }

  window.__builtinSfxBlobs = buildBuiltinSfx();
  window.__builtinSfxUrls = {};
  Object.keys(window.__builtinSfxBlobs).forEach((k) => {
    window.__builtinSfxUrls[k] = URL.createObjectURL(window.__builtinSfxBlobs[k]);
  });

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const isSfxReq = /sfx|sample|slap|door|step|zvukogram.*\.(mp3|wav|ogg|json)/i.test(url);

    try {
      const resp = await origFetch(input, init);
      if (resp.ok || !isSfxReq) return resp;
      throw new Error('HTTP ' + resp.status);
    } catch (err) {
      if (!isSfxReq) throw err;

      if (/\.json/i.test(url)) {
        return new Response(JSON.stringify(window.__builtinSfxUrls), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      let key = 'hit';
      if (/slap|пощеч/i.test(url)) key = 'slap';
      else if (/door|двер|хлоп/i.test(url)) key = 'door';
      else if (/step|шаг/i.test(url)) key = 'steps';

      const blob = window.__builtinSfxBlobs[key];
      return new Response(blob, {
        status: 200,
        statusText: 'OK (Builtin SFX)',
        headers: { 'Content-Type': 'audio/wav' }
      });
    }
  };

  const logEl = document.getElementById('log');
  if (logEl) {
    const line = document.createElement('div');
    line.textContent = '[p53] Автономный синтез SFX активен (пощёчина, дверь, шаги, удар).';
    logEl.appendChild(line);
  }
})();