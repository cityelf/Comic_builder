(function fixFloatPitch() {
  const orig = window.renderAudioUI;
  window.renderAudioUI = function() {
    if (orig) orig();
    document.querySelectorAll('.v-pch').forEach(inp => {
      inp.onchange = async e => {
        DB.voices[e.target.dataset.i].pitch = parseFloat(e.target.value.replace(',', '.')) || 0;
        await pushDB();
      };
    });
  };
  setTimeout(() => { if (window.renderAudioUI) renderAudioUI(); }, 950);
})();