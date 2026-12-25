// p41.js — Часть 1/2: Ядро эффектов (SFX), фона (ручей + птицы) и нарезки
window.SceneFX = {
  makeSfx(kind, sr) {
    const dur = kind.includes('двер') ? 0.65 : 0.35;
    const len = Math.floor(sr * dur), out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / sr, w = Math.random() * 2 - 1;
      if (kind.includes('ладош')) out[i] = w * Math.exp(-t * 28) * 0.75;
      else if (kind.includes('пощёчин')) out[i] = (w * 0.8 + Math.sin(2 * Math.PI * 190 * t) * 0.4) * Math.exp(-t * 32) * 0.85;
      else if (kind.includes('двер')) {
        const thud = Math.sin(2 * Math.PI * (65 - t * 35) * t) * Math.exp(-t * 9);
        const latch = t > 0.08 ? w * Math.exp(-(t - 0.08) * 45) * 0.5 : 0;
        out[i] = (thud * 0.9 + latch) * 0.9;
      } else out[i] = (Math.sin(2 * Math.PI * (95 - t * 60) * t) * 0.85 + w * 0.25) * Math.exp(-t * 18) * 0.85;
    }
    return out;
  },

  makeAmbient(totalSamples, sr) {
    const out = new Float32Array(totalSamples);
    let lp1 = 0, lp2 = 0, bIdx = 0;
    const birds = [];
    for (let s = Math.floor(sr * 1.2); s < totalSamples - sr; s += Math.floor(sr * (2.8 + Math.random() * 3.5))) {
      birds.push({ start: s, len: Math.floor(sr * (0.14 + Math.random() * 0.14)), f0: 2600 + Math.random() * 1400 });
    }
    for (let i = 0; i < totalSamples; i++) {
      const w = Math.random() * 2 - 1;
      lp1 += 0.045 * (w - lp1); lp2 += 0.015 * (lp1 - lp2);
      const brook = (lp1 - lp2) * (0.28 + 0.08 * Math.sin(i / (sr * 0.45)));
      let chirp = 0;
      const b = birds[bIdx];
      if (b) {
        if (i >= b.start && i < b.start + b.len) {
          const p = (i - b.start) / b.len;
          chirp = Math.sin(2 * Math.PI * (b.f0 + Math.sin(p * Math.PI * 3) * 650) * (i / sr)) * Math.sin(p * Math.PI) * 0.045;
        } else if (i >= b.start + b.len) bIdx++;
      }
      out[i] = brook + chirp;
    }
    return out;
  },

  sliceSilence(audioBuf, count) {
    const ch = audioBuf.getChannelData(0), sr = audioBuf.sampleRate;
    if (count <= 1) return [[0, ch.length]];
    const sil = [], minS = Math.floor(sr * 1.1);
    let st = -1;
    for (let i = 0; i < ch.length; i += 64) {
      if (Math.abs(ch[i]) < 0.008) { if (st < 0) st = i; }
      else { if (st >= 0 && (i - st) >= minS) sil.push({ mid: (st + i) >> 1, len: i - st }); st = -1; }
    }
    const cuts = sil.sort((a, b) => b.len - a.len).slice(0, count - 1).map(x => x.mid).sort((a, b) => a - b);
    const res = [];
    let p = 0;
    for (const c of cuts) { res.push([p, c]); p = c; }
    res.push([p, ch.length]);
    return res;
  },

  encodeWav(pcm, sr) {
    const buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0, off = 44; i < pcm.length; i++, off += 2) {
      const s = Math.max(-1, Math.min(1, pcm[i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return new Blob([buf], { type: 'audio/wav' });
  }
};