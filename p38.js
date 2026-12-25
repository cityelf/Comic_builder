// p38.js — Оптовая озвучка по ролям (1 запрос на героя + авто-нарезка по тишине)
(function patchBulkRoleAssembler() {
  const ZV_API = 'https://' + 'zvukogram' + '.com/index.php?r=api/';
  const rawFetch = window.fetch.bind(window);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function parseRoleTimeline(rawScript, isSample) {
    const clean = rawScript.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/g, '').trim();
    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v]));
    const lines = clean.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const timeline = [];

    for (const line of lines) {
      if (/^<break/i.test(line)) continue;
      const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*?\]\s*(.+)$/i);
      const slot = m ? m[1].toUpperCase() : 'SET1';
      const whoM = line.match(/ГОВОРИТ:\s*([^|\]]+)/i);
      const speaker = (whoM ? whoM[1].trim() : slot);
      const txt = m ? m[2].trim() : line.replace(/^\[[^\]]+\]\s*/, '').trim();
      if (!txt) continue;

      const cfg = vMap[slot] || vMap.SET1 || {};
      const voice = cfg.voice_id || 'Медведь Топтыгин';
      const dpM = line.match(/dP:\s*([+-]?\d+(?:\.\d+)?)/i);
      const dsM = line.match(/dS:\s*([+-]?\d+(?:\.\d+)?)/i);
      const pitch = (Number(cfg.pitch || 0) + (dpM ? Number(dpM[1]) : 0)).toFixed(1);
      const speed = Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + (dsM ? Number(dsM[1]) : 0))).toFixed(2);
      const roleKey = `${voice}|${speaker}|${pitch}|${speed}`;

      const prev = timeline[timeline.length - 1];
      if (prev && prev.roleKey === roleKey) {
        prev.text += ' ' + txt;
      } else {
        timeline.push({ roleKey, slot, speaker, voice, pitch, speed, text: txt });
      }
    }

    if (!isSample) return timeline;
    const seen = new Set();
    return timeline.filter(item => {
      if (seen.has(item.roleKey)) return false;
      seen.add(item.roleKey);
      if (item.text.length > 150) {
        const cut = item.text.slice(0, 150);
        const dot = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
        item.text = dot > 30 ? cut.slice(0, dot + 1) : cut + '...';
      }
      return true;
    });
  }

  async function fetchBulkAudio(role, tok, mail) {
    const joinedText = role.items.map(it => it.text).join(' <break time="1.8s"/> ');
    const isShort = joinedText.length <= 980;
    const fd = new URLSearchParams({
      token: tok, email: mail, voice: role.voice, text: joinedText,
      format: 'mp3', speed: role.speed, pitch: role.pitch
    });
    const r = await rawFetch(ZV_API + (isShort ? 'text' : 'longtext'), { method: 'POST', body: fd });
    const d = await r.json();
    if (d.balans !== undefined) log(`Баланс после «${role.speaker}»: ${d.balans} ₽`);

    let url = d.file_cors || d.file;
    if (!url && d.id) {
      for (let i = 0; i < 45; i++) {
        await sleep(3000);
        const sr = await rawFetch(ZV_API + 'result', {
          method: 'POST',
          body: new URLSearchParams({ token: tok, email: mail, id: String(d.id) })
        });
        const sd = await sr.json();
        if (sd.file_cors || sd.file) { url = sd.file_cors || sd.file; break; }
      }
    }
    if (!url) throw new Error('Нет файла для роли: ' + role.speaker);
    return await (await rawFetch(url)).arrayBuffer();
  }

  function splitAudioBySilence(audioBuf, expectedCount) {
    const ch = audioBuf.getChannelData(0);
    const sr = audioBuf.sampleRate;
    if (expectedCount <= 1) return [[0, ch.length]];

    const silences = [];
    let sStart = -1;
    const minSamples = Math.floor(sr * 1.1);
    for (let i = 0; i < ch.length; i += 64) {
      if (Math.abs(ch[i]) < 0.008) {
        if (sStart < 0) sStart = i;
      } else {
        if (sStart >= 0 && (i - sStart) >= minSamples) {
          silences.push({ mid: Math.floor((sStart + i) / 2), len: i - sStart });
        }
        sStart = -1;
      }
    }
    const cuts = silences
      .sort((a, b) => b.len - a.len)
      .slice(0, expectedCount - 1)
      .map(s => s.mid)
      .sort((a, b) => a - b);

    const ranges = [];
    let prev = 0;
    for (const c of cuts) { ranges.push([prev, c]); prev = c; }
    ranges.push([prev, ch.length]);
    return ranges;
  }

  function encodeWav(chunks, sr) {
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const buf = new ArrayBuffer(44 + total * 2);
    const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, total * 2, true);
    let off = 44;
    for (const arr of chunks) {
      for (let i = 0; i < arr.length; i++, off += 2) {
        const s = Math.max(-1, Math.min(1, arr[i]));
        v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      }
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  async function runBulkAssembly(isSample) {
    const tok = localStorage.getItem('cb_zv_token');
    const mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');

    const val = $('selAudioReadyScript')?.value || $('selChunk')?.value;
    if (!val) return log('Выбери кусок.');
    const [ci, ki] = val.split(':').map(Number);
    const ch = DB.chapters[ci], ck = ch?.chunks[ki];
    if (!ck?.script?.trim()) return log('Сценарий пуст.');

    const timeline = parseRoleTimeline(ck.script, isSample);
    const rolesMap = new Map();
    timeline.forEach((item, idx) => {
      if (!rolesMap.has(item.roleKey)) {
        rolesMap.set(item.roleKey, { speaker: item.speaker, voice: item.voice, pitch: item.pitch, speed: item.speed, items: [] });
      }
      rolesMap.get(item.roleKey).items.push({ idx, text: item.text });
    });

    const roles = [...rolesMap.values()];
    const totalChars = timeline.reduce((s, it) => s + it.text.length, 0);
    if (!confirm(`Оптовая озвучка (${isSample ? 'ТЕСТ' : 'ПОЛНЫЙ КУСОК'}):\n• Оптовых запросов: ${roles.length} (вместо ${timeline.length})\n• Всего символов: ${totalChars}\n\nЗапустить?`)) return;

    const actx = new (window.AudioContext || window.webkitAudioContext)();
    const slicedByIdx = new Array(timeline.length);

    for (let r = 0; r < roles.length; r++) {
      const role = roles[r];
      $('audioResult').innerHTML = `📦 Оптовая запись <b>${r + 1}/${roles.length}</b>: <span class="badge">${role.speaker} (${role.voice})</span>...`;
      try {
        const ab = await fetchBulkAudio(role, tok, mail);
        const audioBuf = await actx.decodeAudioData(ab);
        const ranges = splitAudioBySilence(audioBuf, role.items.length);
        const pcm = audioBuf.getChannelData(0);
        role.items.forEach((it, j) => {
          const rItem = ranges[j];
          const a = rItem ? rItem.at(0) : 0;
          const b = rItem ? rItem.at(1) : 0;
          slicedByIdx[it.idx] = pcm.slice(a, b);
        });
      } catch (e) {
        log('Ошибка оптовой озвучки: ' + e.message);
        return;
      }
    }

    const finalChunks = slicedByIdx.filter(Boolean);
    const wavBlob = encodeWav(finalChunks, actx.sampleRate);
    const url = URL.createObjectURL(wavBlob);
    const safeTitle = `${ch.title}_Кусок_${ki + 1}${isSample ? '_TEST' : ''}`.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\-]/g, '_');

    $('audioResult').innerHTML = `
      <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Собрано оптом за ${roles.length} запроса! (${safeTitle}.wav)</div>
      <audio controls src="${url}" style="width:100%;margin-bottom:6px"></audio>
      <a href="${url}" download="${safeTitle}.wav" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ${safeTitle}.wav</a>
    `;
    log(`Готово! Оптовая сборка завершена (${roles.length} запросов вместо ${timeline.length}).`);
  }

  function hookBulkButtons() {
    if ($('btnTest1MinTTS')) $('btnTest1MinTTS').onclick = () => runBulkAssembly(true);
    if ($('btnFullChunkTTS')) $('btnFullChunkTTS').onclick = () => runBulkAssembly(false);
  }

  setTimeout(hookBulkButtons, 2600);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(hookBulkButtons, 350));
})();