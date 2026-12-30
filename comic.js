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