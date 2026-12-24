(function initStrictChaptersAndQueueLock() {
  // 1. Строгая нарезка строго внутри одной главы (хвост главы не склеивается со следующей)
  window.splitTextToChunks = function(text, limit = 9000) {
    const clean = String(text || '').replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    const paras = clean.split(/\n+/).map(p => p.trim()).filter(Boolean);
    const chunks = [];
    let cur = '';
    for (const p of paras) {
      if ((cur + '\n' + p).length > limit && cur.length > 0) {
        chunks.push(cur.trim());
        cur = p;
      } else {
        cur += (cur ? '\n' : '') + p;
      }
    }
    if (cur.trim()) chunks.push(cur.trim());
    return chunks;
  };

  // Уточняем парсер глав файла, чтобы границы глав не слипались
  if (window.PARSED_BOOK !== undefined) {
    const fInp = $('bookFileInp');
    if (fInp) {
      fInp.onchange = async e => {
        const f = e.target.files[0];
        if (!f) return;
        const buf = await f.arrayBuffer();
        let txt = new TextDecoder('utf-8').decode(buf);
        if (txt.includes('\uFFFD')) txt = new TextDecoder('windows-1251').decode(buf);
        txt = txt.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

        const startRe = /(?:^|\n)\s*(От автора|Слово автора|Предисловие|Пролог)\b/gi;
        let m, matches = [];
        while ((m = startRe.exec(txt)) !== null) matches.push(m.index);
        const body = txt.slice(matches.length >= 2 ? matches[1] : (matches[0] ?? 0));

        const chapRe = /(?:^|\n)\s*((?:От автора|Слово автора|Предисловие|Пролог|Глава\s+[\dIVXLCDM]+[^\n]*|Часть\s+[\dIVXLCDM]+[^\n]*|Эпилог)[^\n]{0,70})(?=\n|$)/gi;
        const parts = [];
        let lastPos = 0, lastTitle = 'Вступление', cm;
        while ((cm = chapRe.exec(body)) !== null) {
          const slice = body.slice(lastPos, cm.index).trim();
          if (slice.length > 60) parts.push({ title: lastTitle, text: slice });
          lastTitle = cm[1].trim();
          lastPos = cm.index + cm[0].length;
        }
        const tail = body.slice(lastPos).trim();
        if (tail.length > 60) parts.push({ title: lastTitle, text: tail });

        window.PARSED_BOOK = parts;
        $('selParsedChap').innerHTML = parts.map((c, i) => `<option value="${i}">${c.title} (${c.text.length} зн.)</option>`).join('');
        $('parsedChapsRow').style.display = 'flex';
        log('Главы строго разделены: ' + parts.length + ' шт.');
      };
    }
  }

  // 2. Блокировка кнопки сценариста с живым таймером и фиксацией выбранного куска
  window.IS_GEN_BUSY = false;
  const origGen = $('btnGenScript').onclick;
  $('btnGenScript').onclick = async () => {
    if (window.IS_GEN_BUSY) return log('Дождись окончания текущей обработки!');
    const sel = $('selChunk');
    const label = sel?.options[sel.selectedIndex]?.text || 'кусок';
    window.IS_GEN_BUSY = true;
    const btn = $('btnGenScript');
    const origTxt = btn.textContent;
    btn.disabled = true;
    btn.style.opacity = '0.6';
    let sec = 0;
    const tmr = setInterval(() => {
      sec++;
      btn.textContent = `⏳ Обработка (${sec}с)...`;
    }, 1000);
    log(`Запущен разбор: ${label}`);
    try {
      await origGen();
    } finally {
      clearInterval(tmr);
      window.IS_GEN_BUSY = false;
      btn.disabled = false;
      btn.style.opacity = '1';
      btn.textContent = origTxt;
    }
  };
})();