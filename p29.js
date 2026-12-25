// p29.js — Кнопка очистки старых кривых сценариев с сохранением исходного текста
(function patchResetOldScripts() {
  const tabIngest = $('tab-ingest');
  if (!tabIngest || $('btnClearOldScripts')) return;

  const btn = document.createElement('button');
  btn.id = 'btnClearOldScripts';
  btn.className = 'sec';
  btn.style.marginTop = '8px';
  btn.textContent = 'Сбросить старые сценарии (очистить разметку, оставить текст)';
  btn.onclick = async () => {
    (DB.chapters || []).forEach(ch => {
      (ch.chunks || []).forEach(ck => {
        ck.script = '';
        ck.status = 'черновик';
      });
    });
    if ($('scriptOut')) $('scriptOut').value = '';
    if (window.renderTunnelUI) renderTunnelUI();
    if (window.updateAudioScriptsDropdown) updateAudioScriptsDropdown();
    await pushDB();
    log('Все старые сценарии обнулены. Исходный текст сохранен, можно начисто разбирать!');
  };
  tabIngest.appendChild(btn);
})();