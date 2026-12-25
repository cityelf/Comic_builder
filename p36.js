// p36.js — Реальный посегментный многоголосый движок Звукограма со склейкой в единый MP3
(function patchSegmentMultiVoiceEngine() {
  const ZV_API = 'https://' + 'zvukogram' + '.com/index.php?r=api/';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const localAudioUrls = {}; // Кэш склеенных MP3 в памяти текущей сессии

  function parseSegments(rawScript, isTestSample) {
    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v]));
    const lines = rawScript.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const segs = [];

    for (const line of lines) {
      if (/^<break/i.test(line)) {
        if (segs.length) segs[segs.length - 1].text += ' ' + line;
        continue;
      }
      const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*?\]\s*(.+)$/i);
      const slot = m ? m[1].toUpperCase() : 'SET1';
      const txt = m ? m[2].trim() : line.replace(/^\[[^\]]+\]\s*/, '').trim();
      if (!txt) continue;

      const cfg = vMap[slot] || vMap.SET1 || {};
      const voice = cfg.voice_id || 'Медведь Топтыгин';
      const dpM = line.match(/dP:\s*([+-]?\d+(?:\.\d+)?)/i);
      const dsM = line.match(/dS:\s*([+-]?\d+(?:\.\d+)?)/i);
      const pitch = Number((Number(cfg.pitch || 0) + (dpM ? Number(dpM[1]) : 0)).toFixed(1));
      const speed = Number(Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + (dsM ? Number(dsM[1]) : 0))).toFixed(2));

      const prev = segs[segs.length - 1];
      // Склеиваем подряд идущие реплики одного и того же голоса с теми же параметрами
      if (prev && prev.voice === voice && prev.pitch === pitch && prev.speed === speed && (prev.text.length + txt.length) < 4500) {
        prev.text += '\n' + txt;
      } else {
        segs.push({ slot, voice, pitch, speed, text: txt });
      }
    }

    if (!isTestSample) return segs;

    // Для 1-минутного теста берём до 2 сегментов каждого уникального голоса (лимит ~950 зн.)
    const seen = {};
    const sample = [];
    let chars = 0;
    for (const s of segs) {
      if ((seen[s.voice] || 0) < 2 && chars + s.text.length <= 950) {
        seen[s.voice] = (seen[s.voice] || 0) + 1;
        sample.push(s);
        chars += s.text.length;
      }
    }
    return sample.length ? sample : segs.slice(0, 2);
  }

  async function synthSegment(seg, tok, mail) {
    const isShort = seg.text.length <= 980;
    const fd = new URLSearchParams({
      token: tok, email: mail,
      voice: seg.voice, text: seg.text,
      format: 'mp3', speed: String(seg.speed), pitch: String(seg.pitch)
    });
    const r = await fetch(ZV_API + (isShort ? 'text' : 'longtext'), { method: 'POST', body: fd });
    const data = await r.json();
    let fileUrl = data.file_cors || data.file;

    if (!fileUrl && data.id) {
      for (let attempt = 0; attempt < 40; attempt++) {
        await sleep(3000);
        const stFd = new URLSearchParams({ token: tok, email: mail, id: String(data.id) });
        const sr = await fetch(ZV_API + 'result', { method: 'POST', body: stFd });
        const sData = await sr.json();
        if (sData.file_cors || sData.file) { fileUrl = sData.file_cors || sData.file; break; }
        if (sData.status === -1 || sData.error) throw new Error(sData.error || 'Ошибка рендера сегмента');
      }
    }
    if (!fileUrl) throw new Error('Не получена ссылка на сегмент (' + seg.voice + ')');
    const mp3Resp = await fetch(fileUrl);
    return await mp3Resp.arrayBuffer();
  }

  async function runMultiVoiceBuild(isTestSample) {
    const tok = localStorage.getItem('cb_zv_token');
    const mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');

    const val = $('selAudioReadyScript')?.value || $('selChunk')?.value;
    if (!val) return log('Выбери кусок с готовым сценарием.');
    const [ci, ki] = val.split(':').map(Number);
    const ch = DB.chapters[ci], ck = ch?.chunks[ki];
    if (!ck?.script?.trim()) return log('Сценарий пуст.');

    const segs = parseSegments(ck.script, isTestSample);
    log(`Запуск многоголосой сборки (${segs.length} сегм.)...`);

    const buffers = [];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      $('audioResult').innerHTML = `⏳ Озвучка сегмента <b>${i + 1} из ${segs.length}</b>: <span class="badge">${s.voice}</span> (${s.text.length} зн.)...`;
      log(`[${i + 1}/${segs.length}] ${s.voice} (${s.text.length} зн.)...`);
      try {
        buffers.push(await synthSegment(s, tok, mail));
      } catch (e) {
        log(`Сбой на сегменте ${i + 1}: ${e.message}`);
        return;
      }
    }

    const blob = new Blob(buffers, { type: 'audio/mpeg' });
    const blobUrl = URL.createObjectURL(blob);
    localAudioUrls[val] = blobUrl;

    const safeTitle = `${ch.title}_Кусок_${ki + 1}${isTestSample ? '_TEST1MIN' : ''}`.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\-]/g, '_');
    $('audioResult').innerHTML = `
      <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Склеено сегментов: ${segs.length} (${safeTitle}.mp3)</div>
      <audio controls src="${blobUrl}" style="width:100%;margin-bottom:6px"></audio>
      <a href="${blobUrl}" download="${safeTitle}.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ${safeTitle}.mp3</a>
    `;
    log(`Готово! Единый многоголосый MP3 собран (${segs.length} фрагментов).`);
  }

  function bindNewButtons() {
    if ($('btnTest1MinTTS')) $('btnTest1MinTTS').onclick = () => runMultiVoiceBuild(true);
    if ($('btnFullChunkTTS')) $('btnFullChunkTTS').onclick = () => runMultiVoiceBuild(false);
  }

  setTimeout(bindNewButtons, 2100);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(bindNewButtons, 250));
})();