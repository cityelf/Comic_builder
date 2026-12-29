/* p54.js — Рабочий дозабор MP3 по сохранённым ID */
(function () {
  if (window.__p54Applied) return;
  window.__p54Applied = true;

  const ZV_RESULT = ['https:/', 'zvukogram' + '.com', 'index.php?r=api/result'].join('/');
  let wakeLock = null, activeCalls = 0;

  async function lockScreen() {
    try {
      if ('wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch (e) {}
  }

  async function unlockScreen() {
    try { if (wakeLock && activeCalls <= 0) { await wakeLock.release(); wakeLock = null; } } catch (e) {}
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeCalls > 0) lockScreen();
  });

  function bodyToString(body) {
    if (!body) return '';
    if (typeof body === 'string') return body;
    if (body instanceof URLSearchParams) return body.toString();
    return '';
  }

  function saveTaskId(id, label) {
    if (!id) return;
    try {
      const rawList = localStorage.getItem('cb_zv_tasks');
      const list = rawList ? JSON.parse(rawList) : new Array();
      if (!list.some(x => String(x.id) === String(id))) {
        list.unshift({ id: String(id), label: label || 'Задача', time: new Date().toLocaleTimeString() });
        localStorage.setItem('cb_zv_tasks', JSON.stringify(list.slice(0, 30)));
      }
      renderSavedTasksBox();
    } catch (e) {}
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!/zvukogram/i.test(url)) return origFetch(input, init);
    activeCalls++; lockScreen();
    try {
      const resp = await origFetch(input, init);
      resp.clone().text().then(txt => {
        try {
          const d = JSON.parse(txt);
          if (d && d.id && /longtext|text/i.test(url)) {
            const p = new URLSearchParams(bodyToString(init && init.body));
            saveTaskId(d.id, p.get('voice') || 'TTS');
          }
        } catch (e) {}
      }).catch(() => {});
      return resp;
    } finally {
      activeCalls = Math.max(0, activeCalls - 1);
      if (activeCalls === 0) unlockScreen();
    }
  };

  function renderSavedTasksBox() {
    const audioTab = document.getElementById('tab-audio');
    if (!audioTab) return;
    let box = document.getElementById('p54TasksBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'p54TasksBox';
      box.className = 'card-item';
      box.style.marginTop = '10px';
      audioTab.appendChild(box);
    }
    const rawList = localStorage.getItem('cb_zv_tasks');
    const list = rawList ? JSON.parse(rawList) : new Array();
    if (!list.length) return;
    box.innerHTML = '<b>Сохранённые ID задач Звукограма (дозабор MP3):</b>' +
      list.slice(0, 8).map(t => `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:12px;gap:6px">
          <span>[${t.time}] <b>${t.label}</b> — ID: <code>${t.id}</code></span>
          <button type="button" data-tid="${t.id}" class="p54-check-btn" style="padding:4px 8px">Забрать MP3</button>
        </div>
      `).join('');

    box.querySelectorAll('.p54-check-btn').forEach(btn => {
      btn.onclick = async () => {
        const tid = btn.dataset.tid;
        const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
        if (!tok || !mail) return alert('Нет Token или Email Звукограма');
        btn.textContent = 'Проверка...';
        try {
          const fd = new URLSearchParams({ token: tok, email: mail, id: tid });
          const r = await origFetch(ZV_RESULT, { method: 'POST', body: fd });
          const res = await r.json();
          const link = res.file_cors || res.file;
          if (link) {
            btn.outerHTML = `<a href="${link}" target="_blank" download="zvuk_${tid}.mp3" style="color:#4ade80;font-weight:bold">⬇ Скачать MP3</a>`;
          } else {
            btn.textContent = res.error ? ('Ошибка: ' + res.error) : ('Статус: ' + (res.status ?? 'ждём'));
          }
        } catch (e) { btn.textContent = 'Сбой сети'; }
      };
    });
  }

  setTimeout(renderSavedTasksBox, 1500);
})();
