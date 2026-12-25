// p23.js — Умная нарезка по смысловым главам + кнопка переразбивки БД
(function patchSemanticChapters() {
  const CHAP_RX = /^(?:пролог|эпилог|от автора:?|глава\s+(?:[0-9]+|[а-яё\-]+)(?:[.:]\s*[^\n]*)?)$/i;

  function splitBySemanticChapters(rawText, defaultTitle) {
    const lines = rawText.split(/\n+/);
    const result = [];
    let curTitle = defaultTitle || 'Пролог';
    let buf = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.length < 90 && CHAP_RX.test(line.replace(/\.$/, ''))) {
        if (buf.length) result.push({ title: curTitle, text: buf.join('\n') });
        curTitle = line.replace(/\.$/, '');
        buf = [];
      } else {
        buf.push(line);
      }
    }
    if (buf.length) result.push({ title: curTitle, text: buf.join('\n') });
    return result;
  }

  // 1. Перехватываем сохранение новой главы во вкладке 1
  const btnSave = $('btnSaveChap');
  if (btnSave) {
    btnSave.onclick = async () => {
      const title = $('chapTitle').value.trim() || ('Глава ' + (DB.chapters.length + 1));
      const raw = $('rawText').value.trim();
      if (!raw) return log('Текст главы пуст.');
      const parts = splitBySemanticChapters(raw, title);
      const limit = DB.config?.chunk_chars || 9000;
      parts.forEach(p => {
        const chunks = splitTextToChunks(p.text, limit).map(t => ({ raw: t, script: '', status: 'черновик' }));
        DB.chapters.push({ title: p.title, chunks });
      });
      if (window.renderTunnelUI) renderTunnelUI();
      if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
      $('chapTitle').value = ''; $('rawText').value = ''; $('chunksPreview').innerHTML = '';
      log(`Сохранено смысловых глав: ${parts.length}`);
      await pushDB();
    };
  }

  // 2. Кнопка для переразбивки уже загруженных глав в БД
  const tabIngest = $('tab-ingest');
  if (tabIngest && !$('btnReindexChapters')) {
    const btn = document.createElement('button');
    btn.id = 'btnReindexChapters';
    btn.className = 'warn';
    btn.style.marginTop = '8px';
    btn.textContent = 'Переразбить текущие главы в БД по смыслу';
    btn.onclick = async () => {
      const limit = DB.config?.chunk_chars || 9000;
      const nextChapters = [];
      (DB.chapters || []).forEach(ch => {
        const fullRaw = (ch.chunks || []).map(c => c.raw || '').join('\n');
        const oldScripts = (ch.chunks || []).map(c => c.script || '').filter(Boolean);
        const parts = splitBySemanticChapters(fullRaw, ch.title);
        parts.forEach((p, idx) => {
          const cks = splitTextToChunks(p.text, limit).map((t, k) => ({
            raw: t,
            script: (idx === 0 && oldScripts[k]) ? oldScripts[k] : '',
            status: (idx === 0 && oldScripts[k]) ? 'сценарий' : 'черновик'
          }));
          nextChapters.push({ title: p.title, chunks: cks });
        });
      });
      DB.chapters = nextChapters;
      if (window.renderTunnelUI) renderTunnelUI();
      if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
      log(`БД переразбита! Теперь смысловых глав: ${DB.chapters.length}`);
      await pushDB();
    };
    tabIngest.appendChild(btn);
  }
})();