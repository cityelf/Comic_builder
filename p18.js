(function initPhoneticsUIAndSingleMp3() {
  // 1. Встраиваем реальную замену по словарю DB.phonetics в ядро
  window.applyPhonetics = function(text) {
    let out = String(text || '');
    const rules = (DB.phonetics || '').split(/\n+/).map(r => r.trim()).filter(r => r.includes('='));
    for (const r of rules) {
      const idx = r.indexOf('=');
      const from = r.slice(0, idx).trim();
      const to = r.slice(idx + 1).trim();
      if (from && to) out = out.split(from).join(to);
    }
    return out;
  };

  // 2. Показываем список закрепленных в БД ударений на 2-й вкладке
  window.renderSavedPhonetics = function() {
    const box = $('stressHelperBox');
    if (!box) return;
    let savedList = $('savedPhoneticsList');
    if (!savedList) {
      savedList = document.createElement('div');
      savedList.id = 'savedPhoneticsList';
      savedList.style.cssText = 'margin-top:6px;font-size:11px;color:#6ee7b7';
      box.appendChild(savedList);
    }
    const rules = (DB.phonetics || '').split(/\n+/).map(r => r.trim()).filter(r => r.includes('='));
    savedList.innerHTML = rules.length
      ? '<b>В базе закреплено (' + rules.length + '):</b> ' + rules.map(r => {
          const [f, t] = r.split('=');
          return `<span class="badge" style="margin:2px;color:#e6e9ef">${f} → ${t} <b style="cursor:pointer;color:#f87171" onclick="removePhonetic('${f.replace(/'/g, "\\'")}')">×</b></span>`;
        }).join('')
      : '<span style="color:var(--muted)">Закрепленных ударений в БД пока нет</span>';
  };

  window.removePhonetic = async function(fromWord) {
    DB.phonetics = (DB.phonetics || '').split(/\n+/).filter(l => l && !l.startsWith(fromWord + '=')).join('\n');
    renderSavedPhonetics();
    await pushDB();
  };

  setTimeout(() => {
    renderSavedPhonetics();
    const btn = $('btnApplyStress');
    if (btn) {
      btn.onclick = async () => {
        const f = $('stressFrom').value.trim(), t = $('stressTo').value.trim();
        if (!f || !t) return log('Заполни оба поля замены.');
        $('scriptOut').value = $('scriptOut').value.split(f).join(t);
        const lines = (DB.phonetics || '').split(/\n+/).filter(l => l && !l.startsWith(f + '='));
        lines.push(f + '=' + t);
        DB.phonetics = lines.join('\n');
        $('stressFrom').value = ''; $('stressTo').value = '';
        renderSavedPhonetics();
        log(`Сохранено в БД: ${f} → ${t}`);
        await pushDB();
      };
    }

    // 3. Добавляем четкую кнопку сборки ЕДИНОГО MP3 файла через /longtext на 3-й вкладке
    const resBox = $('audioResult');
    if (resBox && !$('btnBuildSingleMp3')) {
      const b = document.createElement('button');
      b.id = 'btnBuildSingleMp3';
      b.className = 'ok';
      b.style.cssText = 'width:100%;margin-top:8px;padding:12px;font-size:15px';
      b.textContent = '⬇ Собрать ЕДИНЫЙ MP3 куска (Звукограм Pro)';
      resBox.parentNode.insertBefore(b, resBox);

      b.onclick = async () => {
        const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
        if (!tok || !mail) return log('Укажи Token и Email Звукограма.');
        let script = $('scriptOut')?.value.trim();
        if (!script) return log('Сценарий пуст.');
        script = window.applyPhonetics(script);

        const vMap = {};
        (DB.voices || []).forEach(v => { if (v.voice_id) vMap[v.slot] = v; });
        const def = vMap.SET1 || vMap.GG1 || Object.values(vMap)[0];
        if (!def) return log('Заполни голоса в таблице.');

        let longBody = '';
        for (const line of script.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
          const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*?dP:\s*([+-]?\d+(?:\.\d+)?)\s*\|\s*dS:\s*([+-]?\d+(?:\.\d+)?)\]\s*(.+)$/i);
          const slot = m ? m[1].toUpperCase() : 'SET1';
          const dp = m ? parseFloat(m[2]) : 0;
          const ds = m ? parseFloat(m[3]) : 0;
          const txt = m ? m[4] : line.replace(/^\[[^\]]+\]\s*/, '');
          const v = vMap[slot] || def;
          const spd = Math.max(0.5, +(parseFloat(v.speed ?? 1) + ds).toFixed(2));
          const pch = +(parseFloat(v.pitch ?? 0) + dp).toFixed(2);
          longBody += `<voice name="${v.voice_id}" speed="${spd}" pitch="${pch}">${txt}</voice>\n`;
        }

        log('Отправляю весь кусок в пакетную сборку /longtext...');
        try {
          const fd = new URLSearchParams({ token: tok, email: mail, voice: def.voice_id, text: longBody, format: 'mp3' });
          const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/longtext', { method: 'POST', body: fd });
          const data = await r.json();
          if (!data.id) throw new Error(JSON.stringify(data));
          resBox.innerHTML = `<b>Задача #${data.id} принята! Ожидаю готовность единого MP3...</b>`;
          
          const poll = setInterval(async () => {
            try {
              const sr = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/result', {
                method: 'POST', body: new URLSearchParams({ token: tok, email: mail, id: data.id })
              });
              const sdata = await sr.json();
              if (sdata.status == 1 && sdata.file) {
                clearInterval(poll);
                resBox.innerHTML = `<b style="color:#6ee7b7">Единый MP3 куска готов!</b>
                  <audio controls src="${sdata.file}" style="width:100%;margin-top:6px"></audio>
                  <a href="${sdata.file}" download="chapter_part.mp3" style="display:block;text-align:center;background:#10b981;color:#fff;padding:10px;border-radius:6px;font-weight:700;margin-top:8px;text-decoration:none">⬇ СКАЧАТЬ ЕДИНЫЙ MP3 ФАЙЛ</a>`;
                if (window.updateBalances) updateBalances();
                log('Единый MP3 готов к скачиванию!');
              } else if (sdata.status == -1 || sdata.error) {
                clearInterval(poll);
                resBox.innerHTML = '<b>Ошибка сборки:</b> ' + JSON.stringify(sdata);
              }
            } catch (_) {}
          }, 4000);
        } catch (e) { log('Ошибка /longtext: ' + e.message); }
      };
    }
  }, 1500);
})();