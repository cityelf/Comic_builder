(function initSavedScriptsSelector() {
  // 1. Авто-сохранение в GitHub сразу после разбора сценария через ВсеГПТ
  const origGen = $('btnGenScript').onclick;
  $('btnGenScript').onclick = async () => {
    await origGen();
    const val = $('selChunk')?.value;
    if (!val) return;
    const [ci, ki] = val.split(':').map(Number);
    if (DB.chapters[ci]?.chunks[ki]?.script) {
      await pushDB();
      updateAudioScriptsDropdown();
      log('Готовый сценарий автоматически сохранен в GitHub!');
    }
  };

  // 2. Добавляем выпадающий список готовых сценариев на 3-ю вкладку (Звукограм)
  window.updateAudioScriptsDropdown = function() {
    const tabAudio = $('tab-audio');
    if (!tabAudio) return;
    let box = $('audioScriptPickerBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'audioScriptPickerBox';
      box.className = 'card-item';
      box.style.marginBottom = '8px';
      box.innerHTML = `<label style="margin-top:0">Выбор готового сценария для озвучки</label>
        <select id="selAudioReadyScript"></select>
        <div id="audioScriptPreview" style="font-size:11px;color:var(--muted);margin-top:4px;max-height:55px;overflow:hidden"></div>`;
      tabAudio.insertBefore(box, tabAudio.firstChild);

      $('selAudioReadyScript').onchange = e => {
        const val = e.target.value;
        if (!val) return;
        $('selChunk').value = val;
        const [ci, ki] = val.split(':').map(Number);
        const ck = DB.chapters[ci]?.chunks[ki];
        if (ck) {
          $('scriptOut').value = ck.script || ck.raw || '';
          $('audioScriptPreview').textContent = (ck.script || '').slice(0, 160) + '...';
        }
      };
    }

    const sel = $('selAudioReadyScript');
    const prev = sel.value;
    sel.innerHTML = '';
    let readyCount = 0;
    (DB.chapters || []).forEach((ch, ci) => {
      ch.chunks.forEach((ck, ki) => {
        const hasScript = Boolean(ck.script && ck.script.trim());
        if (hasScript) readyCount++;
        const opt = document.createElement('option');
        opt.value = ci + ':' + ki;
        opt.textContent = (hasScript ? '✅ [СЦЕНАРИЙ] ' : '⏳ [черновик] ') + `${ch.title} — Кусок ${ki + 1}/${ch.chunks.length}`;
        sel.appendChild(opt);
      });
    });
    if (prev) sel.value = prev;
    else if ($('selChunk')?.value) sel.value = $('selChunk').value;
    sel.dispatchEvent(new Event('change'));
    log(`Доступно готовых сценариев в базе: ${readyCount}`);
  };

  setTimeout(updateAudioScriptsDropdown, 1600);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', updateAudioScriptsDropdown);
})();