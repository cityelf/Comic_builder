(function initTrueMultiVoiceMerger() {
  async function synthLine(tok, mail, voice, text, speed, pitch) {
    const fd = new URLSearchParams({
      token: tok, email: mail, voice: voice, text: text, format: 'mp3',
      speed: String(speed), pitch: String(pitch)
    });
    const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/text', { method: 'POST', body: fd });
    const res = await r.json();
    if (!res.file) throw new Error(JSON.stringify(res));
    const audioResp = await fetch(res.file);
    return await audioResp.arrayBuffer();
  }

  window.renderMultiVoiceTrack = async function(items, targetEl) {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма.');
    const buffers = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      log(`Озвучка реплики ${i + 1}/${items.length} (${it.voice})...`);
      const buf = await synthLine(tok, mail, it.voice, it.text, it.speed, it.pitch);
      buffers.push(new Uint8Array(buf));
    }
    const totalLen = buffers.reduce((acc, b) => acc + b.length, 0);
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const b of buffers) { merged.set(b, offset); offset += b.length; }
    const url = URL.createObjectURL(new Blob([merged], { type: 'audio/mpeg' }));
    targetEl.innerHTML = `<b>Готово (${items.length} реплик, ${items.length} голосов):</b>
      <audio controls autoplay src="${url}" style="width:100%;margin-top:6px"></audio>
      <a href="${url}" download="scene_multivoice.mp3" style="display:inline-block;margin-top:6px;color:#6ee7b7">⬇ Скачать склеенный MP3</a>`;
    if (window.updateBalances) updateBalances();
  };

  setTimeout(() => {
    const btn = $('btnTestAll5');
    if (!btn) return;
    btn.onclick = async () => {
      const vMap = {};
      (DB.voices || []).forEach(v => { if (v.voice_id) vMap[v.slot] = v; });
      if (!vMap.GG1 || !vMap.GG2 || !vMap.SET1 || !vMap.SET2 || !vMap.SET3) return log('Заполни все 5 слотов.');

      const cast = [
        { v: vMap.SET1, ds: -0.05, dp: -0.5, t: 'Ночной ветер гонял пепел по пустой площади, когда отряд вышел к старому блокпосту.' },
        { v: vMap.GG1, ds: 0, dp: 0, t: 'Тихо всем. Впереди движение, держим дистанцию.' },
        { v: vMap.GG2, ds: 0, dp: 0, t: 'Я вижу двоих у вышки, Коля. Похоже, местные.' },
        { v: vMap.SET2, ds: 0.05, dp: 2.0, t: 'Эй, не стреляйте! Мы просто ищем дорогу к станции!' },
        { v: vMap.SET3, ds: 0.05, dp: 1.5, t: 'Правда, не стреляйте, у нас припасов почти не осталось!' },
        { v: vMap.SET2, ds: -0.12, dp: -3.5, t: 'Опустите стволы, молодежь... Нечего тут шуметь в такую ночь.' },
        { v: vMap.SET3, ds: -0.08, dp: -2.5, t: 'Проходите к костру, путники, согрейтесь с дороги.' }
      ].map(c => ({
        voice: c.v.voice_id,
        speed: Math.max(0.5, +(parseFloat(c.v.speed ?? 1) + c.ds).toFixed(2)),
        pitch: +(parseFloat(c.v.pitch ?? 0) + c.dp).toFixed(2),
        text: c.t
      }));

      try { await window.renderMultiVoiceTrack(cast, $('audioResult')); }
      catch (e) { log('Ошибка склейки: ' + e.message); }
    };
  }, 1300);
})();