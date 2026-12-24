(function initCorsSafeMultiPlayer() {
  async function synthUrl(tok, mail, voice, text, speed, pitch) {
    const fd = new URLSearchParams({
      token: tok, email: mail, voice: voice, text: text, format: 'mp3',
      speed: String(speed), pitch: String(pitch)
    });
    const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/text', { method: 'POST', body: fd });
    const res = await r.json();
    if (!res.file) throw new Error(JSON.stringify(res));
    return res.file;
  }

  window.renderMultiVoiceTrack = async function(items, targetEl) {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма.');
    const urls = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      log(`Синтез ${i + 1}/${items.length}: ${it.voice}...`);
      const u = await synthUrl(tok, mail, it.voice, it.text, it.speed, it.pitch);
      urls.push({ url: u, voice: it.voice, text: it.text });
    }

    let idx = 0;
    targetEl.innerHTML = `
      <div style="margin-bottom:6px"><b id="mvNow">Реплика 1/${urls.length}: ${urls[0].voice}</b></div>
      <audio id="mvPlayer" controls autoplay src="${urls[0].url}" style="width:100%"></audio>
      <div style="max-height:110px;overflow-y:auto;margin-top:6px;font-size:11px">` +
      urls.map((u, i) => `<div style="margin-top:3px"><a href="${u.url}" target="_blank" style="color:#6ee7b7">⬇ ${i + 1}. ${u.voice}</a> — <span style="color:var(--muted)">${u.text.slice(0, 38)}...</span></div>`).join('') +
      `</div>`;

    const player = $('mvPlayer');
    player.onended = () => {
      idx++;
      if (idx < urls.length) {
        $('mvNow').textContent = `Реплика ${idx + 1}/${urls.length}: ${urls[idx].voice}`;
        player.src = urls[idx].url;
        player.play();
      } else {
        $('mvNow').textContent = `Все ${urls.length} реплик проиграны!`;
      }
    };
    if (window.updateBalances) updateBalances();
    log('Многоголосая сцена готова и запущена.');
  };
})();