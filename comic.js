/* comic.js */
const APP_VER = 'v3.0.0';
document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab, .panel').forEach(e => e.classList.remove('active'));
  b.classList.add('active'); document.getElementById('tab-' + b.dataset.tab).classList.add('active');
});
const CFG = { owner: 'cityelf', app: 'Comic_builder', data: 'Comic_data', dbFile: 'comic_db.json', story: 'Story_data' };
let DB = { version: APP_VER, config: { vsegpt_model: 'anthropic/claude-sonnet-4.6', chunk_chars: 9000 }, voices: new Array(), heroes: new Array(), chapters: new Array(), patches: new Array(), phonetics: '' }, dbSha = null;
const $ = id => document.getElementById(id);
const log = m => { const el = $('log'); if (el) el.textContent = '[' + new Date().toLocaleTimeString() + '] ' + m + '\n' + el.textContent; };
const b64e = s => btoa(unescape(encodeURIComponent(s)));
const b64d = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));
window.onerror = (msg, url, line) => log('JS ОШИБКА [' + String(url || '').split('/').pop().split('?').at(0) + ':' + line + ']: ' + msg);
async function gh(repo, path, method = 'GET', body = null) {
  const tok = localStorage.getItem('cb_gh'); if (!tok) throw new Error('Нет GitHub Token');
  const host = Array.of('https:/', 'api.' + 'github' + '.com', 'repos', CFG.owner, repo, 'contents', path).join('/');
  const r = await fetch(host, { method, headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : null });
  if (!r.ok) throw new Error('GH ' + r.status); return r.json();
}
async function pullDB() {
  try {
    const f = await gh(CFG.data, CFG.dbFile); dbSha = f.sha; DB = JSON.parse(b64d(f.content)); DB.version = APP_VER;
    DB.chapters = DB.chapters || new Array(); DB.heroes = DB.heroes || new Array(); DB.voices = DB.voices || new Array(); DB.patches = new Array();
    if ($('statusBadge')) $('statusBadge').textContent = APP_VER;
    if (window.renderTunnelUI) renderTunnelUI(); if (window.renderAudioUI) renderAudioUI();
    log('БД загружена (' + APP_VER + ').');
  } catch (e) { log('Ошибка БД: ' + e.message); }
}
async function pushDB() {
  try {
    DB.version = APP_VER; DB.patches = new Array();
    const body = { message: 'Sync ' + APP_VER, content: b64e(JSON.stringify(DB, null, 2)) }; if (dbSha) body.sha = dbSha;
    const r = await gh(CFG.data, CFG.dbFile, 'PUT', body); dbSha = r.content.sha; log('БД сохранена.');
  } catch (e) { log('Ошибка БД: ' + e.message); }
}
async function pushFileToGitHub(repo, filename, content, append = false) {
  try {
    let sha = null, prev = '';
    try { const f = await gh(repo, filename); sha = f.sha; if (append) prev = b64d(f.content) + '\n'; } catch (_) {}
    const body = { message: 'Upd ' + filename, content: b64e(prev + content) }; if (sha) body.sha = sha;
    await gh(repo, filename, 'PUT', body); let sec = 25;
    log('Принято: ' + filename + (append ? ' (+дозапись)' : '') + '. Рестарт ' + sec + 'с...');
    const t = setInterval(() => { sec--; if (sec <= 0) { clearInterval(t); window.location.href = window.location.pathname + '?v=' + Date.now(); } }, 1000);
  } catch (e) { log('ОШИБКА: ' + e.message); }
}
function setupDev() {
  const sel = $('targetPatchFile');
  if (sel) {
    sel.innerHTML = Array.of('comic.js', 'tunnel.js', 'audio.js', 'index.html', 'comic_db.json').map(n => '<option value="' + n + '">' + n + '</option>').join('');
    if (!$('btnPurgeOldPatches')) {
      const btn = document.createElement('button'); btn.id = 'btnPurgeOldPatches'; btn.className = 'warn'; btn.style.marginTop = '10px';
      btn.textContent = '🗑 Удалить все старые pXX.js из GitHub';
      btn.onclick = async () => {
        if (!confirm('Удалить все файлы p01..p99 из GitHub?')) return;
        const files = await gh(CFG.app, ''); const trash = files.filter(f => /^p\d+\.js$/i.test(f.name));
        for (const f of trash) { await gh(CFG.app, f.name, 'DELETE', { message: 'Del ' + f.name, sha: f.sha }); log('Удалён: ' + f.name); }
        DB.patches = new Array(); await pushDB(); log('Зачистка завершена!');
      };
      sel.parentNode.insertBefore(btn, sel);
    }
  }
  $('btnPushDirectCode').onclick = async () => {
    const c = $('directCodeInput').value.trim(); if (!c) return;
    const first = c.slice(0, 60);
    const hit = Array.of('comic.js', 'tunnel.js', 'audio.js', 'index.html', 'comic_db.json').find(n => first.includes(n));
    if (hit && sel) sel.value = hit;
    const t = sel.value, isAppend = first.includes('+APPEND');
    await pushFileToGitHub(t === CFG.dbFile ? CFG.data : CFG.app, t, c, isAppend);
    $('directCodeInput').value = '';
  };
  $('btnPasteClipboard').onclick = async () => { try { $('directCodeInput').value = await navigator.clipboard.readText(); } catch (_) {} };
  $('btnSaveKeys').onclick = () => { localStorage.setItem('cb_gh', $('cfgGhToken').value.trim()); localStorage.setItem('cb_vsegpt', $('cfgVseGpt').value.trim()); localStorage.setItem('cb_zv_token', $('cfgZvukToken').value.trim()); localStorage.setItem('cb_zv_email', $('cfgZvukEmail').value.trim()); pullDB(); };
  $('btnSyncPull').onclick = pullDB; $('btnSyncPush').onclick = pushDB;
}
window.onload = () => {
  if ($('statusBadge')) $('statusBadge').textContent = APP_VER; setupDev();
  $('cfgGhToken').value = localStorage.getItem('cb_gh') || ''; $('cfgVseGpt').value = localStorage.getItem('cb_vsegpt') || '';
  $('cfgZvukToken').value = localStorage.getItem('cb_zv_token') || ''; $('cfgZvukEmail').value = localStorage.getItem('cb_zv_email') || '';
  if (localStorage.getItem('cb_gh')) pullDB();
};
/* comic.js +APPEND */
(function initCoreFeatures() {
  const h1 = document.querySelector('h1');
  if (h1 && !$('balBar')) {
    const bar = document.createElement('div'); bar.id = 'balBar';
    bar.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:8px;font-size:12px;background:#181b22;border:1px solid #2a2f3a;padding:6px 10px;border-radius:8px;';
    bar.innerHTML = '<span id="balVse" style="flex:1;color:#a5f3fc">ВсеГПТ: ...</span><span id="balZvuk" style="flex:1;color:#6ee7b7">Звукограм: ...</span><button id="btnRefBal" class="sec" style="min-width:auto;padding:4px 8px;flex:0">↻</button>';
    h1.parentNode.insertBefore(bar, h1.nextSibling);
    window.updateBalances = async () => {
      const vk = localStorage.getItem('cb_vsegpt'), zt = localStorage.getItem('cb_zv_token'), zm = localStorage.getItem('cb_zv_email');
      if (vk) try { const d = await (await fetch(Array.of('https:/', 'api.vsegpt' + '.ru', 'v1', 'balance').join('/'), { headers: { 'Authorization': 'Bearer ' + vk } })).json(); const r = d.data?.credits ?? d.credits ?? d.balance ?? ''; $('balVse').textContent = 'ВсеГПТ: ' + (typeof r === 'number' ? r.toFixed(2) + ' ₽' : r); } catch (_) { $('balVse').textContent = 'ВсеГПТ: ошибка'; }
      if (zt && zm) try { const d = await (await fetch(Array.of('https:/', 'zvukogram' + '.com', 'index.php?r=api', 'balance').join('/'), { method: 'POST', body: new URLSearchParams({ token: zt, email: zm }) })).json(); $('balZvuk').textContent = 'Звукограм: ' + (d.balans ?? d.balance ?? '?') + ' ток.'; } catch (_) { $('balZvuk').textContent = 'Звукограм: ошибка'; }
    };
    $('btnRefBal').onclick = window.updateBalances; setTimeout(window.updateBalances, 600);
  }
  let scenes = null;
  const fallback = (txt, lim = 10500) => { const o = new Array(); let c = ''; for (const p of String(txt || '').split(/\n+/).map(x => x.trim()).filter(Boolean)) { if ((c + '\n' + p).length > lim && c) { o.push(c.trim()); c = p; } else c += (c ? '\n' : '') + p; } if (c.trim()) o.push(c.trim()); return o; };
  if ($('btnSplit')) $('btnSplit').onclick = async () => {
    const raw = $('rawText').value.trim(), key = localStorage.getItem('cb_vsegpt'); if (!raw) return log('Вставь текст.');
    if (raw.length <= 10500 || !key) { scenes = fallback(raw); $('chunksPreview').innerHTML = scenes.map((c, i) => '<div class="card-item"><b>Сцена ' + (i + 1) + '</b> (' + c.length + ' зн.)</div>').join(''); return; }
    const b = $('btnSplit'), t0 = b.textContent; b.disabled = true; b.textContent = '⏳ Claude режет...';
    try {
      const sys = 'Раздели текст на сцены 7000-10500 зн. Вставь ===CUT=== между абзацами СТРОГО на смене локации, времени или после диалога. Не меняй текст.';
      const d = await (await fetch(Array.of('https:/', 'api.vsegpt' + '.ru', 'v1', 'chat', 'completions').join('/'), { method: 'POST', headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'anthropic/claude-sonnet-4.6', temperature: 0.1, max_tokens: 16000, messages: Array.of({ role: 'system', content: sys }, { role: 'user', content: raw }) }) })).json();
      const p = (d.choices?.at(0)?.message?.content || '').split('===CUT===').map(s => s.trim()).filter(Boolean);
      scenes = p.length >= 2 ? p : fallback(raw);
    } catch (_) { scenes = fallback(raw); }
    $('chunksPreview').innerHTML = scenes.map((c, i) => '<div class="card-item"><b>Сцена ' + (i + 1) + '</b> (' + c.length + ' зн.)</div>').join('');
    b.disabled = false; b.textContent = t0; log('Сцен: ' + scenes.length);
  };
  if ($('btnSaveChap')) $('btnSaveChap').onclick = async () => {
    const title = $('chapTitle').value.trim() || ('Глава ' + (DB.chapters.length + 1)), raw = $('rawText').value.trim(); if (!raw) return log('Пусто.');
    const list = (scenes && scenes.length) ? scenes : fallback(raw);
    DB.chapters.push({ title, chunks: list.map(t => ({ raw: t, script: '', status: 'черновик' })) }); scenes = null;
    if (window.renderTunnelUI) renderTunnelUI(); $('chapTitle').value = ''; $('rawText').value = ''; $('chunksPreview').innerHTML = ''; await pushDB();
  };
  if ($('btnDownloadStruct')) $('btnDownloadStruct').onclick = async () => {
    const files = Array.of('index.html', 'comic.js', 'tunnel.js', 'audio.js'), out = Array.of('=== ДАМП ' + APP_VER + ' ===', JSON.stringify(DB.voices), JSON.stringify(DB.heroes));
    for (const fn of files) { try { const r = await fetch(fn + '?t=' + Date.now()); if (r.ok) out.push('\n=== ' + fn + ' ===\n' + await r.text()); } catch (_) {} }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(Array.of(out.join('\n')), { type: 'text/plain;charset=utf-8' })); a.download = 'Comic_' + APP_VER + '.txt'; a.click();
  };
})();