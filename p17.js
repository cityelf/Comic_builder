(function initBookFileLoader() {
  function extractCleanText(buf, name) {
    const ext = name.split('.').pop().toLowerCase();
    let txt = '';
    if (ext === 'rtf') {
      const raw = new TextDecoder('windows-1251').decode(buf);
      txt = raw.replace(/\\'([0-9a-fA-F]{2})/g, (_, h) => new TextDecoder('windows-1251').decode(new Uint8Array([parseInt(h, 16)])))
               .replace(/\\par[d]?/g, '\n').replace(/\\[a-z]+-?\d*\s?/g, '').replace(/[{}]/g, '');
    } else if (ext === 'doc') {
      const u16 = new Uint16Array(buf.slice(0, buf.byteLength - (buf.byteLength % 2)));
      let s = '';
      for (let i = 0; i < u16.length; i++) {
        const c = u16[i];
        if ((c >= 0x0400 && c <= 0x04FF) || (c >= 0x20 && c <= 0x7E) || c === 10 || c === 13) s += String.fromCharCode(c);
      }
      txt = s.replace(/\r/g, '\n');
    } else {
      txt = new TextDecoder('utf-8').decode(buf);
      if (txt.includes('\uFFFD')) txt = new TextDecoder('windows-1251').decode(buf);
    }
    return txt.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  function parseBookChapters(fullText) {
    // Ищем реальное начало книги (после оглавления) по маркерам "От автора" или "Пролог"
    const startRe = /(?:^|\n)\s*(От автора|Слово автора|Предисловие|Пролог)\b/gi;
    let m, matches = [];
    while ((m = startRe.exec(fullText)) !== null) matches.push(m.index);
    // Если маркер встретился дважды (первый раз в оглавлении, второй в теле книги) — берем второй
    const startIdx = matches.length >= 2 ? matches[1] : (matches[0] ?? 0);
    const body = fullText.slice(startIdx);

    const chapRe = /(?:^|\n)\s*((?:От автора|Слово автора|Предисловие|Пролог|Глава\s+\d+[^\n]*|Часть\s+\d+[^\n]*|Эпилог)[^\n]{0,60})(?=\n)/gi;
    const parts = [];
    let lastPos = 0, lastTitle = 'Начало', cm;
    while ((cm = chapRe.exec(body)) !== null) {
      if (cm.index > lastPos + 150) {
        parts.push({ title: lastTitle, text: body.slice(lastPos, cm.index).trim() });
      }
      lastTitle = cm[1].trim();
      lastPos = cm.index + cm[0].length;
    }
    if (body.slice(lastPos).trim().length > 100) {
      parts.push({ title: lastTitle, text: body.slice(lastPos).trim() });
    }
    return parts.filter(p => p.text.length > 80);
  }

  function mountLoaderUI() {
    const inpTitle = $('chapTitle');
    if (!inpTitle || $('bookFileBox')) return;
    const box = document.createElement('div');
    box.id = 'bookFileBox';
    box.className = 'card-item';
    box.style.marginBottom = '8px';
    box.innerHTML = `<label style="margin-top:0">Загрузить файл книги (.txt, .doc, .rtf) — отсечет содержание с «От автора»/«Пролога»</label>
      <input type="file" id="bookFileInp" accept=".txt,.doc,.rtf">
      <div id="parsedChapsRow" class="row" style="display:none">
        <select id="selParsedChap" style="flex:1"></select>
        <button id="btnLoadParsedChap" class="sec" style="flex:0;min-width:110px">В редактор</button>
      </div>`;
    inpTitle.parentNode.insertBefore(box, inpTitle);

    window.PARSED_BOOK = [];
    $('bookFileInp').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      log('Читаю файл книги ' + f.name + '...');
      const buf = await f.arrayBuffer();
      const clean = extractCleanText(buf, f.name);
      window.PARSED_BOOK = parseBookChapters(clean);
      const sel = $('selParsedChap');
      sel.innerHTML = window.PARSED_BOOK.map((c, i) => `<option value="${i}">${c.title} (${c.text.length} зн.)</option>`).join('');
      $('parsedChapsRow').style.display = 'flex';
      log('Найдено разделов (от автора / пролог / главы): ' + window.PARSED_BOOK.length);
    };

    $('btnLoadParsedChap').onclick = () => {
      const idx = Number($('selParsedChap').value);
      const item = window.PARSED_BOOK[idx];
      if (!item) return;
      $('chapTitle').value = item.title;
      $('rawText').value = item.text;
      $('btnSplit').click();
    };
  }

  setTimeout(mountLoaderUI, 1100);
})();