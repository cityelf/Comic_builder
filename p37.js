// p37.js — Прямой параллельный многоголосый синтез без прокси-обёрток (сохраняет чистый UI и dP/dS)
(function patchParallelCleanEngine() {
  const ZV_API = 'https://' + 'zvukogram' + '.com/index.php?r=api/';
  // Берём чистый нативный fetch в обход всех предыдущих обёрток p32-p37
  const rawFetch = window.fetch.bind(window);

  // 1. Чистим ```plaintext в сценариях при загрузке
  (DB.chapters || []).forEach(ch => {
    (ch.chunks || []).forEach(ck => {
      if (ck.script) ck.script = ck.script.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/g, '').trim();
    });
  });

  function splitBy850(txt) {
    if (txt.length <= 850) return [txt];
    const out = [];
    let cur = '';
    for (const s of txt.split(/(?<=[.!?…])\s+/)) {
      if ((cur + ' ' + s).trim().length > 850 && cur) {
        out.push(cur.trim());
        cur = s;
      } else {
        cur = (cur ? cur + ' ' : '') + s;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function buildSegments(rawScript, isSample) {
    const cleanScript = rawScript.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/g, '').trim();
    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v]));
    const lines = cleanScript.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const segs = [];

    for (const line of lines) {
      if (/^<break/i.test(line)) continue;
      const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*?\]\s*(.+)$/i);
      const slot = m ? m[1].toUpperCase() : 'SET1';
      const txt = m ? m[2].trim() : line.replace(/^\[[^\]]+\]\s*/, '').trim();
      if (!txt) continue;

      const cfg = vMap[slot] || vMap.SET1 || {};
      const voice = cfg.voice_id || 'Медведь Топтыгин';
      const dpM = line.match(/dP:\s*([+-]?\d+(?:\.\d+)?)/i);
      const dsM = line.match(/dS:\s*([+-]?\d+(?:\.\d+)?)/i);
      const pitch = (Number(cfg.pitch || 0) + (dpM ? Number(dpM[1]) : 0)).toFixed(1);
      const speed = Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + (dsM ? Number(dsM[1]) : 0))).toFixed(2);

      const prev = segs[segs.length - 1];
      if (prev && prev.voice === voice && prev.pitch === pitch && prev.speed === speed && (prev.text.length + txt.length) <= 850) {
        prev.text += ' ' + txt;
      } else {
        splitBy850(txt).forEach(part => segs.push({ slot, voice, pitch, speed, text: part }));
      }
    }

    if (!isSample) return segs;

    // Для теста берём по 1 короткой фразе (<= 220 зн.) каждого уникального голоса в куске
    const used = new Set();
    const sample = [];
    for (const s of segs) {
      if (used.has(s.slot)) continue;
      let t = s.text;
      if (t.length > 220) {
        const cut = t.slice(0, 220);
        const dot = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
        t = dot > 40 ? cut.slice(0, dot + 1) : cut + '...';
      }
      sample.push({ ...s, text: t });
      used.add(s.slot);
    }
    return sample;
  }

  async function synthOne(seg, tok, mail) {
    const fd = new URLSearchParams({
      token: tok, email: mail,
      voice: seg.voice, text: seg.text,
      format: 'mp3', speed: seg.speed, pitch: seg.pitch
    });
    const r = await rawFetch(ZV_API + 'text', { method: 'POST', body: fd });
    const d = await r.json();
    const link = d.file_cors || d.file;
    if (!link) throw new Error(d.error || 'Сбой генерации для ' + seg.voice);
    const mp3 = await rawFetch(link);
    return await mp3.arrayBuffer();
  }

  async function runParallelTTS(isSample) {
    const tok = localStorage.getItem('cb_zv_token');
    const mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');

    const val = $('selAudioReadyScript')?.value || $('selChunk')?.value;
    if (!val) return log('Выбери кусок с готовым сценарием.');
    const [ci, ki] = val.split(':').map(Number);
    const ch = DB.chapters[ci], ck = ch?.chunks[ki];
    if (!ck?.script?.trim()) return log('Сценарий пуст.');

    const segs = buildSegments(ck.script, isSample);
    if (!segs.length) return log('Не найдены реплики для озвучки.');

    const t0 = Date.now();
    const buffers = [];
    const batchSize = 5; // Отправляем по 5 сегментов параллельно

    for (let i = 0; i < segs.length; i += batchSize) {
      const batch = segs.slice(i, i + batchSize);
      $('audioResult').innerHTML = `⚡ Параллельная озвучка: <b>${i + 1}–${Math.min(i + batchSize, segs.length)}</b> из <b>${segs.length}</b> сегментов...`;
      log(`Запуск пачки ${i + 1}..${Math.min(i + batchSize, segs.length)} из ${segs.length}...`);
      try {
        const res = await Promise.all(batch.map(s => synthOne(s, tok, mail)));
        buffers.push(...res);
      } catch (e) {
        log('Ошибка пачки: ' + e.message);
        return;
      }
    }

    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    const blobUrl = URL.createObjectURL(new Blob(buffers, { type: 'audio/mpeg' }));
    const safeTitle = `${ch.title}_Кусок_${ki + 1}${isSample ? '_TEST' : ''}`.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\-]/g, '_');

    $('audioResult').innerHTML = `
      <div style="color:var(--ok);font-weight:600;margin-bottom:6px">✅ Готово за ${sec} сек! Склеено сегментов: ${segs.length}</div>
      <audio controls src="${blobUrl}" style="width:100%;margin-bottom:6px"></audio>
      <a href="${blobUrl}" download="${safeTitle}.mp3" style="display:block;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ${safeTitle}.mp3</a>
    `;
    log(`Готово за ${sec} сек! Собрано ${segs.length} сегм.`);
  }

  function hookButtons() {
    if ($('btnTest1MinTTS')) $('btnTest1MinTTS').onclick = () => runParallelTTS(true);
    if ($('btnFullChunkTTS')) $('btnFullChunkTTS').onclick = () => runParallelTTS(false);
  }

  setTimeout(hookButtons, 2300);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(hookButtons, 300));
})();