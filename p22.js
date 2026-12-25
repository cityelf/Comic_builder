// p22.js — Полная самодостаточная выгрузка паспорта-структуры проекта
(function patchExportStruct() {
  const btn = $('btnDownloadStruct');
  if (!btn) return;

  btn.onclick = () => {
    const domIds = [...document.querySelectorAll('[id]')]
      .map(el => `#${el.id} (${el.tagName.toLowerCase()})`)
      .join(', ');

    const voicesMap = (DB.voices || []).map(v =>
      `  - ${v.slot} [${v.label}]: "${v.voice_id || 'ПУСТО'}" (speed:${v.speed ?? 1}, pitch:${v.pitch ?? 0})`
    ).join('\n');

    const heroesMap = (DB.heroes || []).map(h =>
      `  - ${h.name} -> ${h.slot} | dP:${h.dp ?? 0}, dS:${h.ds ?? 0} | ${h.bio || ''}`
    ).join('\n');

    const chaptersMap = (DB.chapters || []).map((ch, ci) => {
      const cks = (ch.chunks || []).map((ck, ki) =>
        `    [${ci}:${ki}] Кусок ${ki + 1}/${ch.chunks.length} | статус: ${ck.status || 'черновик'} | raw: ${(ck.raw || '').length} зн. | script: ${(ck.script || '').length} зн.`
      ).join('\n');
      return `  Глава ${ci + 1}: "${ch.title}" (кусков: ${(ch.chunks || []).length})\n${cks}`;
    }).join('\n');

    const txt = [
      '=== ПОЛНЫЙ ПАСПОРТ Comic_builder (AUTO-SNAPSHOT) ===',
      `Дата выгрузки: ${new Date().toLocaleString('ru-RU')}`,
      `App: ${CFG.owner}/${CFG.app} (index.html, comic.js, tunnel.js, audio.js)`,
      `Data: ${CFG.owner}/${CFG.data}/${CFG.dbFile} | Story: ${CFG.story}`,
      `DB Version: ${DB.version || '2.0'} | Config: ${JSON.stringify(DB.config || {})}`,
      `Активные микро-патчи (${(DB.patches || []).length}): ${(DB.patches || []).join(', ') || 'нет'}`,
      '',
      '--- DOM ID ИНТЕРФЕЙСА ---',
      domIds,
      '',
      '--- СЛОТЫ ГОЛОСОВ (5) ---',
      voicesMap || '  нет',
      '',
      `--- ГЕРОИ (${(DB.heroes || []).length}) ---`,
      heroesMap || '  нет',
      '',
      `--- СТРУКТУРА ГЛАВ И КУСКОВ (${(DB.chapters || []).length}) ---`,
      chaptersMap || '  нет',
      '',
      '--- СЛОВАРЬ УДАРЕНИЙ (phonetics) ---',
      DB.phonetics || '  пусто'
    ].join('\n');

    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
    a.download = `Comic_builder_struct_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    log('Полный паспорт-структура выгружен в файл!');
  };
})();