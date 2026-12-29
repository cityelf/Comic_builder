/* p56.js — Сборка единого MP3 по 7 слотам + умные паузы + громкость по эмоции */
(function () {
  if (window.__p56Applied) return;
  window.__p56Applied = true;

  const ZV_HOST = ['https:/', 'zvukogram' + '.com', 'index.php?r=api/'].join('/');
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function ensureLame() {
    if (window.lamejs) return Promise.resolve();
    return new Promise(res => {
      const s = document.createElement('script');
      s.src = ['https:/', 'cdn.jsdelivr' + '.net', 'npm', 'lamejs@1.2.1', 'lame.min.js'].join('/');
      s.onload = res; s.onerror = res;
      document.head.appendChild(s);
    });
  }

  function getGain(emo) {
    const e = String(emo || '').toLowerCase();
    if (/ш[её]пот|вполголоса|испуг|тихо|смущ[её]н/.test(e)) return 0.65;
    if (/злост|ярост|рык|угроз|крик|жёстк|груб|сердит/.test(e)) return 1.28;
    return 1.0;
  }

  function parseRoleTimeline(rawScript, isSample) {
    const fence = String.fromCharCode(96, 96, 96);
    let clean = String(rawScript || '').split('===QUESTIONS===').at(0).split(fence).at(0).trim();
    if (window.applyPhoneticsSmart) clean = window.applyPhoneticsSmart(clean);
    const vMap = Object.fromEntries((DB.voices || new Array()).map(v => [v.slot, v]));
    const timeline = new Array();

    for (const line of clean.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
      if (/^<break/i.test(line)) continue;
      const m = line.match(/^\[(?:СЛОТ:\s*)?(GG1|GG2|SET1|SET2|SET3|SET4|SET5)\b[^\]]*?\]\s*(.+)$/i);
      const slot = m ? m.at(1).toUpperCase() : 'SET1';
      const whoM = line.match(/ГОВОРИТ:\s*([^|\]]+)/i);
      const emoM = line.match(/ЭМОЦИЯ:\s*([^|\]]+)/i);
      const speaker = whoM ? whoM.at(1).trim() : slot;
      const gain = getGain(emoM ? emoM.at(1) : '');
      const txt = m ? m.at(2).trim() : line.replace(/^\[[^\]]+\]\s*/, '').trim();
      if (!txt || /^json$/i.test(txt)) continue;

      const cfg = vMap[slot] || vMap.SET1 || {};
      const voice = cfg.voice_id || 'Медведь Топтыгин';
      const isClone = /clone/i.test(voice);
      const dpM = line.match(/dP:\s*([+-]?\d+(?:\.\d+)?)/i);
      const dsM = line.match(/dS:\s*([+-]?\d+(?:\.\d+)?)/i);
      const pitch = isClone ? Number(cfg.pitch || 0).toFixed(1) : (Number(cfg.pitch || 0) + (dpM ? Number(dpM.at(1)) : 0)).toFixed(1);
      const speed = Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + (dsM ? Number(dsM.at(1)) : 0))).toFixed(2);
      const roleKey = [voice, speaker, pitch, speed].join('|');

      timeline.push({ roleKey, slot, speaker, voice, pitch, speed, gain, text: txt });
    }

    if (!isSample) return timeline;
    const seen = new Set();
    return timeline.filter(it => {
      if (seen.has(it.roleKey)) return false;
      seen.add(it.roleKey);
      if (it.text.length > 150) it.text = it.text.slice(0, 150).replace(/[^.!?…]+$/, '') || it.text.slice(0, 150);
      return true;
    });
  }

  function slicePcmSmart(audioBuf, items) {
    const ch = audioBuf.getChannelData(0), sr = audioBuf.sampleRate, count = items.length;
    const minSil = Math.floor(sr * 1.15), silences = new Array();
    for (let i = 0, st = -1; i < ch.length; i += 64) {
      if (Math.abs(ch[i]) < 0.008) { if (st < 0) st = i; }
      else { if (st >= 0 && (i - st) >= minSil) silences.push({ mid: Math.floor((st + i) / 2), len: i - st }); st = -1; }
    }
    const cuts = silences.sort((a, b) => b.len - a.len).slice(0, Math.max(0, count - 1)).map(s => s.mid).sort((a, b) => a - b);
    const bounds = Array.of(0, ...cuts, ch.length), segments = new Array();
    for (let j = 0; j < count; j++) {
      let s = bounds.at(j), e = bounds.at(j + 1);
      while (s < e - 100 && Math.abs(ch[s]) < 0.006) s++;
      while (e > s + 100 && Math.abs(ch[e - 1]) < 0.006) e--;
      s = Math.max(bounds.at(j), s - Math.floor(sr * 0.04));
      e = Math.min(bounds.at(j + 1), e + Math.floor(sr * 0.05));
      const gain = items.at(j)?.gain || 1.0, seg = new Float32Array(Math.max(1, e - s));
      for (let k = 0; k < seg.length; k++) seg[k] = Math.max(-0.98, Math.min(0.98, ch[s + k] * gain));
      segments.push({ pcm: seg, sr });
    }
    return segments;
  }

  function encodeMp3Mix(segments, timeline) {
    const sr = segments.at(0)?.sr || 24000;
    const gapDialog = new Float32Array(Math.floor(sr * 0.24));
    const gapScene = new Float32Array(Math.floor(sr * 0.85));
    const parts = new Array();
    for (let i = 0; i < segments.length; i++) {
      parts.push(segments.at(i).pcm);
      if (i < segments.length - 1) {
        const cur = timeline.at(i), nxt = timeline.at(i + 1);
        const isScene = cur.speaker !== nxt.speaker && (nxt.slot === 'SET4' || nxt.slot === 'SET5' || cur.slot === 'SET1');
        parts.push(isScene ? gapScene : gapDialog);
      }
    }
    const total = parts.reduce((acc, p) => acc + p.length, 0);
    const merged = new Float32Array(total);
    for (let i = 0, pos = 0; i < parts.length; i++) { merged.set(parts.at(i), pos); pos += parts.at(i).length; }
    const enc = new lamejs.Mp3Encoder(1, sr, 128), mp3 = new Array();
    for (let i = 0; i < merged.length; i += 1152) {
      const sl = new Int16Array(Math.min(1152, merged.length - i));
      for (let j = 0; j < sl.length; j++) { const v = merged[i + j]; sl[j] = v < 0 ? v * 0x8000 : v * 0x7FFF; }
      const b = enc.encodeBuffer(sl);
      if (b.length) mp3.push(b);
    }
    const end = enc.flush();
    if (end.length) mp3.push(end);
    return new Blob(mp3, { type: 'audio/mpeg' });
  }

  async function fetchRole(role, tok, mail, box) {
    const text = role.items.map(it => it.text).join(' <break time="1.8s"/> ');
    const fd = new URLSearchParams({ token: tok, email: mail, voice: role.voice, text, format: 'mp3', speed: role.speed, pitch: role.pitch });
    const d = await (await fetch(ZV_HOST + 'longtext', { method: 'POST', body: fd })).json();
    if (d.error) throw new Error(role.speaker + ': ' + d.error);
    let url = d.file_cors || d.file;
    for (let i = 0; !url && d.id && i < 90; i++) {
      await sleep(4000);
      box.innerHTML = '⏳ «' + role.speaker + '» (ID ' + d.id + '): ' + ((i + 1) * 4) + ' сек...';
      const sd = await (await fetch(ZV_HOST + 'result', { method: 'POST', body: new URLSearchParams({ token: tok, email: mail, id: String(d.id) }) })).json();
      if (sd.file_cors || sd.file) url = sd.file_cors || sd.file;
      if (sd.status === -1 || sd.error) throw new Error(sd.error || 'Сбой рендера');
    }
    if (!url) throw new Error('Ответ для ' + role.speaker + ': ' + JSON.stringify(d).slice(0, 140));
    return await (await fetch(url)).arrayBuffer();
  }

  async function buildCleanMp3(isSample) {
    const val = $('selAudioReadyScript')?.value || $('selChunk')?.value;
    if (!val) return log('Выбери кусок.');
    const [ci, ki] = val.split(':').map(Number);
    const ch = DB.chapters[ci], ck = ch?.chunks[ki];
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!ck?.script?.trim() || !tok || !mail) return log('Проверь сценарий и ключи Звукограма.');

    await ensureLame();
    if (!window.lamejs) return log('Не удалось загрузить MP3-кодировщик.');

    const timeline = parseRoleTimeline(ck.script, isSample);
    const map = new Map();
    timeline.forEach((it, idx) => {
      if (!map.has(it.roleKey)) map.set(it.roleKey, { speaker: it.speaker, voice: it.voice, pitch: it.pitch, speed: it.speed, items: new Array() });
      map.get(it.roleKey).items.push({ idx, text: it.text, gain: it.gain });
    });
    const roles = Array.from(map.values());
    if (!confirm('Оптовый MP3 (' + roles.length + ' ролей: ' + roles.map(r => r.speaker).join(', ') + ')?')) return;

    const bufs = new Array(), box = $('audioResult');
    for (let r = 0; r < roles.length; r++) {
      box.innerHTML = '📦 Запись ' + (r + 1) + '/' + roles.length + ': <b>' + roles[r].speaker + '</b>...';
      try { bufs.push(await fetchRole(roles[r], tok, mail, box)); }
      catch (e) { box.innerHTML = '<b style="color:#f87171">' + e.message + '</b>'; return; }
    }

    const actx = new (window.AudioContext || window.webkitAudioContext)();
    const out = new Array(timeline.length);
    for (let r = 0; r < roles.length; r++) {
      const ab = bufs[r], audioBuf = await actx.decodeAudioData(ab.slice(0));
      slicePcmSmart(audioBuf, roles[r].items).forEach((seg, j) => { out[roles[r].items[j].idx] = seg; });
    }
    const blob = encodeMp3Mix(out.filter(Boolean), timeline);
    const url = URL.createObjectURL(blob), mb = (blob.size / 1048576).toFixed(2);
    const name = (ch.title + '_Кусок_' + (ki + 1) + (isSample ? '_TEST' : '')).replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\-]/g, '_');
    box.innerHTML = '<div style="color:var(--ok);font-weight:600">✅ Чистый MP3 (' + mb + ' МБ)</div><audio controls src="' + url + '" style="width:100%;margin:6px 0"></audio><a href="' + url + '" download="' + name + '.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ' + name + '.mp3</a>';
  }

  const bind = () => {
    if ($('btnTest1MinTTS')) $('btnTest1MinTTS').onclick = () => buildCleanMp3(true);
    if ($('btnFullChunkTTS')) $('btnFullChunkTTS').onclick = () => buildCleanMp3(false);
  };
  setTimeout(bind, 3200);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(bind, 400));
})();