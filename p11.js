(function initEnsembleTest() {
  window.AGE_MODS = {
    'ребенок': { p: 3.5, s: 0.08 },
    'молодой': { p: 2.0, s: 0.05 },
    'взрослый': { p: 0, s: 0 },
    'пожилой': { p: -2.5, s: -0.08 },
    'старик': { p: -3.5, s: -0.12 }
  };

  function addEnsembleBtn() {
    const runBtn = $('btnRunTTS');
    if (!runBtn || $('btnTestAll5')) return;
    const btn = document.createElement('button');
    btn.id = 'btnTestAll5';
    btn.className = 'warn';
    btn.style.marginTop = '8px';
    btn.textContent = 'Тест всех 5 голосов (сцена + возрасты)';
    runBtn.parentNode.parentNode.insertBefore(btn, $('audioResult'));

    btn.onclick = async () => {
      const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
      if (!tok || !mail) return log('Укажи Token и Email Звукограма.');
      const vMap = {};
      (DB.voices || []).forEach(v => { if (v.voice_id) vMap[v.slot] = v; });
      if (!vMap.GG1 || !vMap.GG2 || !vMap.SET1 || !vMap.SET2 || !vMap.SET3) {
        return log('Заполни все 5 слотов в таблице выше.');
      }

      const cast = [
        { v: vMap.SET1, ds: -0.05, dp: -0.5, t: 'Ночной ветер гонял пепел по пустой площади, когда отряд вышел к старому блокпосту.' },
        { v: vMap.GG1, ds: 0, dp: 0, t: 'Тихо всем. Впереди движение, держим дистанцию.' },
        { v: vMap.GG2, ds: 0, dp: 0, t: 'Я вижу двоих у вышки, Коля. Похоже, местные.' },
        { v: vMap.SET2, ds: 0.05, dp: 2.0, t: 'Эй, не стреляйте! Мы просто ищем дорогу к станции!' },
        { v: vMap.SET3, ds: 0.05, dp: 1.5, t: 'Правда, не стреляйте, у нас припасов почти не осталось!' },
        { v: vMap.SET2, ds: -0.12, dp: -3.5, t: 'Опустите стволы, молодежь... Нечего тут шуметь в такую ночь.' },
        { v: vMap.SET3, ds: -0.08, dp: -2.5, t: 'Проходите к костру, путники, согрейтесь с дороги.' }
      ];

      let xml = '';
      for (const c of cast) {
        const spd = Math.max(0.5, +(parseFloat(c.v.speed ?? 1) + c.ds).toFixed(2));
        const pch = +(parseFloat(c.v.pitch ?? 0) + c.dp).toFixed(2);
        xml += `<voice name="${c.v.voice_id}" speed="${spd}" pitch="${pch}">${c.t}</voice>\n<break time="0.4s"/>\n`;
      }

      log('Генерирую совместный тест всех 5 голосов...');
      try {
        const fd = new URLSearchParams({ token: tok, email: mail, voice: vMap.SET1.voice_id, text: xml, format: 'mp3' });
        const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/text', { method: 'POST', body: fd });
        const res = await r.json();
        if (res.file) {
          $('audioResult').innerHTML = `<b>Совместный тест 5 голосов (7 ролей):</b><audio controls autoplay src="${res.file}" style="width:100%;margin-top:6px"></audio>`;
          if (window.updateBalances) updateBalances();
        } else {
          $('audioResult').innerHTML = '<b>Ответ API:</b> ' + JSON.stringify(res);
        }
      } catch (e) { log('Ошибка теста: ' + e.message); }
    };
  }

  setTimeout(addEnsembleBtn, 1100);
})();