// p31.js — Раздельная озвучка, тест на 1 минуту, проверка статуса и скачивание MP3
(function patchSplitAudioPipeline() {
  function getActiveChunk() {
    const val = $('selAudioReadyScript')?.value || $('selChunk')?.value;
    if (!val) return null;
    const [ci, ki] = val.split(':').map(Number);
    return { ci, ki, ch: DB.chapters[ci], ck: DB.chapters[ci]?.chunks[ki] };
  }

  function buildTtsPayload(rawScript, maxChars = 0) {
    let text = rawScript;
    if (maxChars > 0 && text.length > maxChars) {
      const cut = text.slice(0, maxChars);
      const lastDot = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
      text = lastDot > 200 ? cut.slice(0, lastDot + 1) : cut;
    }

    const vMap = Object.fromEntries((DB.voices || []).map(v => [v.slot, v]));
    const fallback = vMap.SET1?.voice_id || vMap.GG1?.voice_id || '';
    const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
    let body = '';

    for (const line of lines) {
      if (/^<break/i.test(line)) { body += line + '\n'; continue; }
      const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*?\]\s*(.+)$/i);
      if (m) {
        const slot = m[1].toUpperCase();
        const cfg = vMap[slot] || vMap.SET1 || {};
        const voiceName = cfg.voice_id || fallback;
        const dpM = line.match(/dP:\s*([+-]?\d+(?:\.\d+)?)/i);
        const dsM = line.match(/dS:\s*([+-]?\d+(?:\.\d+)?)/i);
        const pitch = (Number(cfg.pitch || 0) + (dpM ? Number(dpM[1]) : 0)).toFixed(1);
        const speed = Math.max(0.5, Math.min(2.0, Number(cfg.speed || 1) + (dsM ? Number(dsM[1]) : 0))).toFixed(2);
        body += `<voice name="${voiceName}"><prosody rate="${speed}" pitch="${pitch}st">${m[2]}</prosody></voice>\n`;
      } else {
        body += line.replace(/^\[[^\]]+\]\s*/, '') + '\n';
      }
    }
    return { body, fallback };
  }

  async function sendToZvukogram(isTest1Min) {
    const tok = localStorage.getItem('cb_zv_token');
    const mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма во вкладке 5.');

    const item = getActiveChunk();
    if (!item?.ck?.script?.trim()) return log('Сначала выбери кусок с готовым сценарием.');

    const { body, fallback } = buildTtsPayload(item.ck.script, isTest1Min ? 900 : 0);
    if (!fallback) return log('Заполни хотя бы один голос в таблице ниже.');

    log(isTest1Min ? 'Отправляю тест на ~1 минуту (900 зн.)...' : 'Отправляю полный кусок на озвучку...');
    try {
      const fd = new URLSearchParams({ token: tok, email: mail, voice: fallback, text: body, format: 'mp3' });
      const r = await fetch('https://zvukogram.com', { method: 'POST', body: fd });
      const res = await r.json();

      if (res.id) item.ck.audio_id = String(res.id);
      if (res.file || res.url) item.ck.audio_url = res.file || res.url;
      item.ck.audio_is_test = Boolean(isTest1Min);
      await pushDB();
      renderAudioStatusCard();
      log(`Задача принята Звукограмом (ID: ${res.id || 'готово'}).`);
    } catch (e) { log('Ошибка Звукограма: ' + e.message); }
  }

  async function checkAudioStatus() {
    const tok = localStorage.getItem('cb_zv_token');
    const mail = localStorage.getItem('cb_zv_email');
    const item = getActiveChunk();
    if (!item?.ck?.audio_id) return log('Для этого куска нет сохранённого ID задачи.');

    log('Проверяю готовность задачи ID ' + item.ck.audio_id + '...');
    try {
      const fd = new URLSearchParams({ token: tok, email: mail, id: item.ck.audio_id });
      const r = await fetch('https://zvukogram.com', { method: 'POST', body: fd });
      const res = await r.json();
      if (res.file || res.url) {
        item.ck.audio_url = res.file || res.url;
        await pushDB();
        log('Файл готов и сохранён в БД!');
      } else {
        log('Статус Звукограма: ' + (res.status || JSON.stringify(res)));
      }
      renderAudioStatusCard();
    } catch (e) { log('Ошибка проверки статуса: ' + e.message); }
  }

  window.renderAudioStatusCard = function() {
    const resBox = $('audioResult');
    const item = getActiveChunk();
    if (!resBox || !item?.ck) return;

    const ck = item.ck;
    const safeTitle = `${item.ch.title}_Кусок_${item.ki + 1}${ck.audio_is_test ? '_TEST1MIN' : ''}`
      .replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\-]/g, '_');

    let html = `<div style="font-size:12px;color:var(--muted)">
      Задача ID: <b>${ck.audio_id || 'не запускалась'}</b> ${ck.audio_is_test ? '<span class="badge">ТЕСТ 1 МИН</span>' : ''}
    </div>`;

    if (ck.audio_id && !ck.audio_url) {
      html += `<button type="button" class="warn" id="btnCheckAudioReady" style="margin-top:6px">🔄 Проверить готовность MP3 (без повторной оплаты)</button>`;
    }
    if (ck.audio_url) {
      html += `
        <div style="margin-top:6px;color:var(--ok);font-weight:600">✅ Готово к прослушке и скачиванию:</div>
        <audio controls src="${ck.audio_url}" style="width:100%;margin:6px 0"></audio>
        <div class="row">
          <a href="${ck.audio_url}" download="${safeTitle}.mp3" target="_blank" style="flex:2;text-align:center;background:var(--ok);color:#fff;padding:9px;border-radius:6px;text-decoration:none;font-weight:600">⬇ Скачать ${safeTitle}.mp3</a>
          <button type="button" class="sec" id="btnCheckAudioReady" style="flex:1">🔄 Обновить</button>
        </div>`;
    }
    resBox.innerHTML = html;
    if ($('btnCheckAudioReady')) $('btnCheckAudioReady').onclick = checkAudioStatus;
  };

  function setupCleanAudioUI() {
    ['btnRunTTSQuick', 'btnRunTTS', 'btnTestAll5', 'btnBuildSingleMp3'].forEach(id => {
      if ($(id)) $(id).style.display = 'none';
    });

    const nav = $('audioNavBtns');
    if (nav && !$('audioGenSplitRow')) {
      const row = document.createElement('div');
      row.id = 'audioGenSplitRow';
      row.className = 'row';
      row.style.marginTop = '8px';
      row.innerHTML = `
        <button type="button" class="warn" id="btnTest1MinTTS">🎧 Тест 1 мин (~900 зн.)</button>
        <button type="button" class="ok" id="btnFullChunkTTS">🎙 Озвучить весь кусок</button>
      `;
      nav.parentNode.insertBefore(row, nav.nextSibling);
      $('btnTest1MinTTS').onclick = () => sendToZvukogram(true);
      $('btnFullChunkTTS').onclick = () => sendToZvukogram(false);
    }

    const sel = $('selAudioReadyScript');
    if (sel && !sel.dataset.statusHooked) {
      sel.dataset.statusHooked = '1';
      sel.addEventListener('change', renderAudioStatusCard);
    }
    renderAudioStatusCard();
  }

  setTimeout(setupCleanAudioUI, 2000);
  document.querySelector('[data-tab="audio"]')?.addEventListener('click', () => setTimeout(setupCleanAudioUI, 200));
})();