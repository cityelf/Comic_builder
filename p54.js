/* p54.js — Фикс перехвата URLSearchParams + сохранение ID задач Звукограма + кнопка полного дампа кода */
(function () {
  if (window.__p54Applied) return;
  window.__p54Applied = true;

  let wakeLock = null;
  let activeCalls = 0;

  async function lockScreen() {
    try {
      if ('wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch (e) {}
  }

  async function unlockScreen() {
    try {
      if (wakeLock && activeCalls <= 0) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (e) {}
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeCalls > 0) lockScreen();
  });

  function bodyToString(body) {
    if (!body) return '';
    if (typeof body === 'string') return body;
    if (body instanceof URLSearchParams) return body.toString();
    if (body instanceof FormData) {
      const p = new URLSearchParams();
      body.forEach((v, k) => { if (typeof v === 'string') p.append(k, v); });
      return p.toString();
    }
    return '';
  }

  function saveTaskId(id, label) {
    if (!id) return;
    try {
      const list = JSON.parse(localStorage.getItem('cb_zv_tasks') || '[]');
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
    const isZvuk = /zvukogram\.com/i.test(url);

    if (!isZvuk) return origFetch(input, init);

    activeCalls++;
    lockScreen();

    try {
      const resp = await origFetch(input, init);
      const clone = resp.clone();
      clone.text().then((txt) => {
        try {
          const data = JSON.parse(txt);
          if (data && data.id && /longtext|text/i.test(url)) {
            const bStr = bodyToString(init && init.body);
            const params = new URLSearchParams(bStr);
            const voice = params.get('voice') || 'TTS';
            saveTaskId(data.id, voice);
            const logEl = document.getElementById('log');
            if (logEl) {
              const d = document.createElement('div');
              d.textContent = `[p54] Сохранена задача Звукограма ID: ${data.id} (${voice})`;
              logEl.appendChild(d);
            }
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
    const list = JSON.parse(localStorage.getItem('cb_zv_tasks') || '[]');
    if (!list.length) {
      box.innerHTML = '<div style="font-size:12px;color:var(--muted)">[p54] Оплаченные задачи Звукограма будут сохраняться здесь.</div>';
      return;
    }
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
        const tok = localStorage.getItem('cb_zv_token');
        const mail = localStorage.getItem('cb_zv_email');
        if (!tok || !mail) return alert('Нет Token или Email Звукограма');
        btn.textContent = 'Проверка...';
        try {
          const fd = new URLSearchParams({ token: tok, email: mail, id: tid });
          const r = await origFetch('https://zvukogram.com', { method: 'POST', body: fd });
          const res = await r.json();
          if (res.file) {
            btn.outerHTML = `<a href="${res.file}" target="_blank" download="zvuk_${tid}.mp3" style="color:#4ade80;font-weight:bold">Скачать MP3</a>`;
          } else {
            btn.textContent = 'Ещё готовится';
          }
        } catch (e) {
          btn.textContent = 'Ошибка';
        }
      };
    });
  }

  function injectFullDumpButton() {
    const devTab = document.getElementById('tab-dev');
    const refBtn = document.getElementById('btnDownloadStruct');
    if (!devTab || document.getElementById('btnFullCodeDump')) return;

    const btn = document.createElement('button');
    btn.id = 'btnFullCodeDump';
    btn.type = 'button';
    btn.textContent = '📦 Скачать ПОЛНЫЙ ДАМП КОДА (HTML + JS + все патчи)';
    btn.style.cssText = 'margin-top:8px;width:100%;background:#2563eb;color:#fff;font-weight:bold';
    btn.onclick = async () => {
      btn.textContent = 'Собираю полный дамп...';
      try {
        const out = ['=== ПОЛНЫЙ ДАМП КОДА Comic_builder ===', 'Время: ' + new Date().toLocaleString(), ''];
        const baseFiles = ['index.html', 'comic.js', 'tunnel.js', 'audio.js'];
        for (const f of baseFiles) {
          try {
            const r = await origFetch(f + '?t=' + Date.now());
            if (r.ok) {
              out.push(`===== FILE: ${f} =====\n` + await r.text() + '\n');
            }
          } catch (e) {}
        }
        const scripts = Array.from(document.querySelectorAll('script[src]')).map(s => s.getAttribute('src'));
        for (const src of scripts) {
          if (!src || baseFiles.some(b => src.includes(b))) continue;
          try {
            const r = await origFetch(src);
            if (r.ok) {
              out.push(`===== PATCH: ${src} =====\n` + await r.text() + '\n');
            }
          } catch (e) {}
        }
        const blob = new Blob([out.join('\n')], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `Comic_builder_FULL_CODE_${Date.now()}.txt`;
        a.click();
        btn.textContent = '📦 Скачать ПОЛНЫЙ ДАМП КОДА (HTML + JS + все патчи)';
      } catch (e) {
        btn.textContent = 'Ошибка сборки дампа';
      }
    };

    if (refBtn && refBtn.parentNode) {
      refBtn.parentNode.insertBefore(btn, refBtn.nextSibling);
    } else {
      devTab.appendChild(btn);
    }
  }

  setTimeout(() => {
    renderSavedTasksBox();
    injectFullDumpButton();
  }, 1500);
})();