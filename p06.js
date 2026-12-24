(function enableNegativePitch() {
  const orig = window.renderAudioUI;
  window.renderAudioUI = function() {
    if (orig) orig();
    document.querySelectorAll('.v-spd, .v-pch').forEach(inp => {
      inp.type = 'text';
      inp.setAttribute('inputmode', 'text');
    });
  };
  setTimeout(() => { if (window.renderAudioUI) renderAudioUI(); }, 950);
})();