// p45.js — Возврат эталонного многоголосого теста 5 голосов на экран
(function restoreHardTestBtn() {
  function showHardTest() {
    const btn = $('btnTestAll5');
    if (!btn) return;
    btn.style.display = 'block';
    btn.style.marginTop = '8px';
    btn.textContent = '🔥 Эталонный тест 5 голосов (7 реплик)';

    const origClick = btn.onclick;
    btn.onclick = async () => {
      if (!confirm('Запустить эталонный тест 5 голосов (7 реплик через renderMultiVoiceTrack)?')) return;
      if (origClick) await origClick();
    };
  }

  setTimeout(showHardTest, 2800);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(showHardTest, 350));
})();