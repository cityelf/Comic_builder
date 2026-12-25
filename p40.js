// p40.js — Прямая нарезка и склейка оригинальных MP3-фреймов (100% качество + вес ~5 МБ)
(function patchDirectMp3Assembler() {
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
      if (prev && prev.roleKey === roleKey) prev.text += ' ' + txt;
      else timeline.push({ roleKey, slot, speaker, voice, pitch, speed, text: txt });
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

  // Поиск ближайшего заголовка MP3-фрейма (sync word 0xFF 0xE0..0xFF)
  function snapToMp3Frame(bytes, approxByte) {
    const start = Math.max(0, Math.min(bytes.length - 4, Math.floor(approxByte)));
    for (let i = start; i < Math.min(bytes.length - 4, start + 4096); i++) {
      if (bytes[i] === 0xFF && (bytes[i + 1] & 0xE0) === 0xE0 && (bytes[i + 1] & 0x06) !== 0) return i;
    }
    return start;
  }

  // Срезка ID3v2-шапки в начале MP3, чтобы при склейке не было щелчков
  function stripId3(bytes) {
    if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const size = ((bytes[6] & 0x7F) << 21) | ((bytes[7] & 0x7F) << 14) | ((bytes[8] & 0x7F) << 7) | (bytes[9] & 0x7F);
      return bytes.subarray(Math.min(bytes.length, 10 + size));
    }
    return bytes;
  }

  // Нарезка оригинальных MP3-байтов по временным меткам тишины без перекодирования
  function sliceOriginalMp3BySilence(mp3ArrayBuffer, audioBuf, expectedCount) {
    const rawBytes = stripId3(new Uint8Array(mp3ArrayBuffer));
    if (expectedCount <= 1) return [rawBytes];

    const ch = audioBuf.getChannelData(0);
    const sr = audioBuf.sampleRate;
    const silences = [];
    let sStart = -1;
    const minSamples = Math.floor(sr * 1.1);

    for (let i = 0; i < ch.length; i += 64) {
      if (Math.abs(ch[i]) < 0.008) {
        if (sStart < 0) sStart = i;
      } else {
        if (sStart >= 0 && (i - sStart) >= minSamples) {
          silences.push({ ratio: ((sStart + i) / 2) / ch.length, len: i - sStart });
        }
        sStart = -1;
      }
    }

    const ratios = silences
      .sort((a, b) => b.len - a.len)
      .slice(0, expectedCount - 1)
      .map(s => s.ratio)
      .sort((a, b) => a - b);

    const parts = [];
    let prevByte = 0;
    for (const r of ratios) {
      const cutByte = snapToMp3Frame(rawBytes, rawBytes.length * r);
      parts.push(rawBytes.subarray(prevByte, cutByte));
      prevByte = cutByte;
    }
    parts.push(rawBytes.subarray(prevByte));
    return parts;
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

  async function assembleFromBuffers(ch, ki, timeline, roles, arrayBuffers, isSample) {
    const actx = new (window.AudioContext || window.webkitAudioContext)();
    const slicedByIdx = new Array(timeline.length);

    for (let r = 0; r < roles.length; r++) {
      const ab = arrayBuffers[r];
      const audioBuf = await actx.decodeAudioData(ab.slice(0));
      const mp3Parts = sliceOriginalMp3BySilence(ab, audioBuf, roles[r].items.length);
      roles[r].items.forEach((it, j) => {
        slicedByIdx[it.idx] = mp3Parts[j] || new Uint8Array(0);
      });
    }

    const mp3Blob = new Blob(slicedByIdx.filter(Boolean), { type: 'audio/mpeg' });
    const url = URL.createObjectURL(mp3Blob);
    const mb = (mp3Blob.size / 1048576).toFixed(2);
    const safeTitle = `${ch.title}_Кусок_${ki + 1}${isSample ? '_TEST' : ''}`.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\-]/g, '_');

    $('audioResult').innerHTML = `
      <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Чистый MP3 (${mb} МБ, 100% исходное качество)!</div>
      <audio controls src="${url}" style="width:100%;margin-bottom:6px"></audio>
      <a href="${url}" download="${safeTitle}.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ${safeTitle}.mp3 (${mb} МБ)</a>
    `;
    log(`Готово! Собран чистый MP3 (${mb} МБ) без пересжатия.`);
  }

  async function runCleanMp3Assembly(isSample, localFiles = null) {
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

    if (localFiles) {
      if (localFiles.length < roles.length) {
        return log(`Нужно выбрать ${roles.length} файлов по порядку ролей: ${roles.map(r => r.speaker).join(', ')}`);
      }
      const bufs = await Promise.all([...localFiles].slice(0, roles.length).map(f => f.arrayBuffer()));
      return await assembleFromBuffers(ch, ki, timeline, roles, bufs, false);
    }

    const tok = localStorage.getItem('cb_zv_token');
    const mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');

    const totalChars = timeline.reduce((s, it) => s + it.text.length, 0);
    if (!confirm(`Оптовая озвучка в чистый MP3 (${isSample ? 'ТЕСТ' : 'ПОЛНЫЙ КУСОК'}):\n• Запросов: ${roles.length} (${roles.map(r => r.speaker).join(', ')})\n• Символов: ${totalChars}\n\nЗапустить?`)) return;

    const bufs = [];
    for (let r = 0; r < roles.length; r++) {
      $('audioResult').innerHTML = `📦 Запись роли <b>${r + 1}/${roles.length}</b>: <span class="badge">${roles[r].speaker}</span>...`;
      try {
        bufs.push(await fetchBulkAudio(roles[r], tok, mail));
      } catch (e) {
        return log('Ошибка озвучки: ' + e.message);
      }
    }
    await assembleFromBuffers(ch, ki, timeline, roles, bufs, isSample);
  }

  function hookCleanMp3UI() {
    if ($('btnTest1MinTTS')) $('btnTest1MinTTS').onclick = () => runCleanMp3Assembly(true);
    if ($('btnFullChunkTTS')) $('btnFullChunkTTS').onclick = () => runCleanMp3Assembly(false);

    const box = $('audioGenSplitRow');
    if (box && !$('btnLocalMp3Merge')) {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.id = 'localMp3Files'; inp.accept = 'audio/*'; inp.multiple = true; inp.style.display = 'none';
      const btn = document.createElement('button');
      btn.type = 'button'; btn.id = 'btnLocalMp3Merge'; btn.className = 'sec';
      btn.style.marginTop = '6px';
      btn.textContent = '📂 Пересобрать из скачанных MP3 (бесплатно)';
      btn.onclick = () => inp.click();
      inp.onchange = () => { if (inp.files?.length) runCleanMp3Assembly(false, inp.files); };
      box.parentNode.insertBefore(btn, box.nextSibling);
      box.parentNode.insertBefore(inp, btn.nextSibling);
    }
  }

  setTimeout(hookCleanMp3UI, 2700);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(hookCleanMp3UI, 350));