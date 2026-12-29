/* p56.js — Сборка единого MP3 по слотам [SET1/GG1/GG2/SET2/SET3] + обрезка QUESTIONS */
(function () {
  if (window.__p56Applied) return;
  window.__p56Applied = true;

  const ZV_HOST = ['https:/', 'zvukogram' + '.com', 'index.php?r=api/'].join('/');
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function parseRoleTimeline(rawScript, isSample) {
    const fence = String.fromCharCode(96, 96, 96);
    let clean = String(rawScript || '').split('===QUESTIONS===')[0].split(fence).join('').replace(/^json\s*/i, '').trim();
    if (window.applyPhoneticsSmart) clean = window.applyPhoneticsSmart(clean);
    const vMap = Object.fromEntries((DB.voices || new Array()).map(v => [v.slot, v]));
    const timeline = new Array();

    for (const line of clean.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
      if (/^<break/i.test(line)) continue;
      const m = line.match(/^\[(?:СЛОТ:\s*)?(GG1|GG2|SET1|SET2|SET3)\b[^\]]*?\]\s*(.+)$/i);
      const slot = m ? m.at(1).toUpperCase() : 'SET1';
      const whoM = line.match(/ГОВОРИТ:\s*([^|\]]+)/i);
      const speaker = whoM ? whoM.at(1).trim() : slot;
      const txt = m ? m.at(2).trim() : line.replace(/^\[[^\]]+\]\s*/, '').trim();
      if (!txt) continue;

      const cfg = vMap[slot] || vMap.SET1 || {};
      const voice = cfg.voice_id || 'Медведь Топтыгин';
      const dpM = line.match(/dP:\s*([+-]?\d+(?:\.\d+)?)/i);
      const dsM = line.match(/dS:\s*([+-]?\d+(?:\.\d+)?)/i);
      const pitch = (Number(cfg.pitch || 0) + (dpM ? Number(dpM.at(1)) : 0)).toFixed(1);
      const speed = Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + (dsM ? Number(dsM.at(1)) : 0))).toFixed(2);
      const roleKey = [voice, speaker, pitch, speed].join('|');

      const prev = timeline.at(-1);
      if (prev && prev.roleKey === roleKey) prev.text += ' ' + txt;
      else timeline.push({ roleKey, slot, speaker, voice, pitch, speed, text: txt });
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

  function sliceMp3(mp3Buf, audioBuf, count) {
    let raw = new Uint8Array(mp3Buf);
    if (raw.length > 10 && raw.at(0) === 0x49 && raw.at(1) === 0x44 && raw.at(2) === 0x33) {
      const sz = ((raw.at(6) & 0x7F) << 21) | ((raw.at(7) & 0x7F) << 14) | ((raw.at(8) & 0x7F) << 7) | (raw.at(9) & 0x7F);
      raw = raw.subarray(Math.min(raw.length, 10 + sz));
    }
    if (count <= 1) return Array.of(raw);
    const ch = audioBuf.getChannelData(0), minS = Math.floor(audioBuf.sampleRate * 1.1), sil = new Array();
    for (let i = 0, st = -1; i < ch.length; i += 64) {
      if (Math.abs(ch[i]) < 0.008) { if (st < 0) st = i; }
      else { if (st >= 0 && i - st >= minS) sil.push({ r: ((st + i) / 2) / ch.length, l: i - st }); st = -1; }
    }
    const ratios = sil.sort((a, b) => b.l - a.l).slice(0, count - 1).map(s => s.r).sort((a, b) => a - b);
    const parts = new Array();
    let prev = 0;
    for (const r of ratios) {
      let cut = Math.max(0, Math.min(raw.length - 4, Math.floor(raw.length * r)));
      for (let i = cut; i < Math.min(raw.length - 4, cut + 4096); i++) {
        if (raw[i] === 0xFF && (raw[i + 1] & 0xE0) === 0xE0 && (raw[i + 1] & 0x06) !== 0) { cut = i; break; }
      }
      parts.push(raw.subarray(prev, cut));
      prev = cut;
    }
    parts.push(raw.subarray(prev));
    return parts;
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

    const timeline = parseRoleTimeline(ck.script, isSample);
    const map = new Map();
    timeline.forEach((it, idx) => {
      if (!map.has(it.roleKey)) map.set(it.roleKey, { speaker: it.speaker, voice: it.voice, pitch: it.pitch, speed: it.speed, items: new Array() });
      map.get(it.roleKey).items.push({ idx, text: it.text });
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
      sliceMp3(ab, audioBuf, roles[r].items.length).forEach((p, j) => { out[roles[r].items[j].idx] = p; });
    }
    const blob = new Blob(out.filter(Boolean), { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob), mb = (blob.size / 1048576).toFixed(2);
    const name = (ch.title + '_Кусок_' + (ki + 1) + (isSample ? '_TEST' : '')).replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\-]/g, '_');
    box.innerHTML = '<div style="color:var(--ok);font-weight:600">✅ Чистый MP3 (' + mb + ' МБ)</div><audio controls src="' + url + '" style="width:100%;margin:6px 0"></audio><a href="' + url + '" download="' + name + '.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ' + name + '.mp3</a>';
  }

  const bind = () => {
    if ($('btnTest1MinTTS')) $('btnTest1MinTTS').onclick = () => buildCleanMp3(true);
    if ($('btnFullChunkTTS')) $('btnFullChunkTTS').onclick = () => buildCleanMp3(false);
  };
  setTimeout(bind, 3100);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(bind, 400));
})();