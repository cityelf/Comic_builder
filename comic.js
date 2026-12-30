/* comic.js */
const APP_VER = 'v2.1.1';
document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab, .panel').forEach(e => e.classList.remove('active'));
  b.classList.add('active');
  document.getElementById('tab-' + b.dataset.tab).classList.add('active');
});
const CFG = { owner: 'cityelf', app: 'Comic_builder', data: 'Comic_data', dbFile: 'comic_db.json', story: 'Story_data' };
let DB = { version: APP_VER, config: { vsegpt_model: 'anthropic/claude-sonnet-4.6', chunk_chars: 9000 }, voices: new Array(), heroes: new Array(), chapters: new Array(), patches: new Array() }, dbSha = null;
const $ = id => document.getElementById(id);
const log = m => { const el = $('log'); if (el) el.textContent = '[' + new Date().toLocaleTimeString() + '] ' + m + '\n' + el.textContent; };
const b64e = s => btoa(unescape(encodeURIComponent(s)));
const b64d = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));
window.onerror = (msg, url, line) => log('JS ОШИБКА [' + String(url || '').split('/').pop().split('?').at(0) + ':' + line + ']: ' + msg);
async function gh(repo, path, method = 'GET', body = null) {
  const tok = localStorage.getItem('cb_gh');
  if (!tok) throw new Error('Нет GitHub Token');
  const host = Array.of('https:/', 'api.' + 'github' + '.com', 'repos', CFG.owner, repo, 'contents', path).join('/');
  const r = await fetch(host, { method, headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : null });
  if (!r.ok) throw new Error('GH ' + r.status);
  return r.json();
}
function getActivePatchList() {
  const KEEP = new Set(Array.of('p01.js', 'p08.js', 'p17.js', 'p19.js', 'p20.js', 'p21.js', 'p22.js', 'p23.js', 'p28.js', 'p29.js', 'p30.js', 'p31.js', 'p53.js', 'p54.js', 'p55.js', 'p56.js', 'p57.js', 'p58.js', 'p60.js'));
  return (DB.patches || new Array()).filter(p => KEEP.has(p) || (/^p(\d+)\.js$/i.test(p) && Number(p.slice(1, -3)) >= 62));
}
async function loadMicroPatches() {
  const list = getActivePatchList(), t = Date.now();
  for (const pName of list) {
    await new Promise(res => { const s = document.createElement('script'); s.src = pName + '?t=' + t; s.onload = res; s.onerror = res; document.body.appendChild(s); });
  }
  log('Версия ' + APP_VER + ' | Модулей: ' + list.length);
}
async function pullDB() {
  try {
    const f = await gh(CFG.data, CFG.dbFile);
    dbSha = f.sha; DB = JSON.parse(b64d(f.content)); DB.version = APP_VER;
    DB.chapters = DB.chapters || new Array(); DB.heroes = DB.heroes || new Array(); DB.voices = DB.voices || new Array(); DB.patches = DB.patches || new Array();
    if ($('statusBadge')) $('statusBadge').textContent = APP_VER;
    await loadMicroPatches();
    if (window.renderTunnelUI) renderTunnelUI();
    if (window.renderAudioUI) renderAudioUI();
    bindDumpButton();
    log('БД загружена успешно.');
  } catch (e) { log('Ошибка БД: ' + e.message); }
}
async function pushDB() {
  try {
    DB.version = APP_VER;
    const body = { message: 'Sync DB ' + APP_VER, content: b64e(JSON.stringify(DB, null, 2)) };
    if (dbSha) body.sha = dbSha;
    const r = await gh(CFG.data, CFG.dbFile, 'PUT', body);
    dbSha = r.content.sha;
    log('БД сохранена (' + APP_VER + ').');
  } catch (e) { log('Ошибка записи БД: ' + e.message); }
}
async function pushFileToGitHub(repo, filename, content) {
  try {
    let sha = null;
    try { sha = (await gh(repo, filename)).sha; } catch (_) {}
    const body = { message: 'Update ' + filename + ' (' + APP_VER + ')', content: b64e(content) };
    if (sha) body.sha = sha;
    await gh(repo, filename, 'PUT', body);
    const core = Array.of('comic.js', 'tunnel.js', 'audio.js', 'index.html', 'comic_db.json');
    if (!core.includes(filename) && filename.endsWith('.js') && !DB.patches.includes(filename)) { DB.patches.push(filename); await pushDB(); }
    let sec = 25;
    log('Принято: ' + filename + '. Авторестарт через ' + sec + 'с...');
    const timer = setInterval(() => {
      sec--;
      if (sec > 0) { if (sec % 5 === 0) log('Перезагрузка через ' + sec + 'с...'); }
      else { clearInterval(timer); window.location.href = window.location.pathname + '?v=' + Date.now(); }
    }, 1000);
  } catch (e) { log('ОШИБКА ' + filename + ': ' + e.message); }
}
function autoDetectPatchName(code) {
  const m = String(code || '').match(/\/\*\s*(comic\.js|audio\.js|tunnel\.js|index\.html|comic_db\.json|p\d+\.js)/i);
  if (m) {
    const d = m.at(1).toLowerCase();
    if ($('customPatchName')) $('customPatchName').value = d;
    if ($('targetPatchFile') && Array.from($('targetPatchFile').options).some(o => o.value === d)) $('targetPatchFile').value = d;
  }
}
function injectMicroPatchInput() {
  const sel = $('targetPatchFile');
  if (!sel) return;
  Array.of('audio.js', 'tunnel.js', 'index.html', 'comic_db.json').forEach(n => {
    if (!Array.from(sel.options).some(o => o.value === n)) { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); }
  });
  if ($('customPatchName')) return;
  const inp = document.createElement('input');
  inp.id = 'customPatchName'; inp.placeholder = 'Авто-имя из /* ... */ или выбор выше'; inp.style.marginTop = '6px';
  sel.parentNode.insertBefore(inp, sel.nextSibling);
  $('directCodeInput')?.addEventListener('input', () => autoDetectPatchName($('directCodeInput').value));
}
function splitTextToChunks(text, limit = 9000) {
  const chunks = new Array(); let cur = '';
  for (const p of text.split(/\n+/).map(p => p.trim()).filter(Boolean)) {
    if ((cur + '\n' + p).length > limit && cur.length > 0) { chunks.push(cur.trim()); cur = p; }
    else { cur += (cur ? '\n' : '') + p; }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}
$('btnSplit').onclick = () => {
  const raw = $('rawText').value;
  if (!raw.trim()) return log('Вставь текст главы.');
  const chunks = splitTextToChunks(raw, DB.config?.chunk_chars || 9000);
  $('chunksPreview').innerHTML = chunks.map((c, i) => '<div class="card-item"><b>Кусок ' + (i + 1) + '</b> (' + c.length + ' зн.)</div>').join('');
};
$('btnSaveChap').onclick = async () => {
  const title = $('chapTitle').value.trim() || ('Глава ' + (DB.chapters.length + 1)), raw = $('rawText').value.trim();
  if (!raw) return log('Текст пуст.');
  DB.chapters.push({ title, chunks: splitTextToChunks(raw, DB.config?.chunk_chars || 9000).map(t => ({ raw: t, script: '', status: 'черновик' })) });
  if (window.renderTunnelUI) renderTunnelUI();
  $('chapTitle').value = ''; $('rawText').value = ''; $('chunksPreview').innerHTML = '';
  log('Глава «' + title + '» сохранена.');
  await pushDB();
};
$('btnPasteClipboard').onclick = async () => {
  try { const text = await navigator.clipboard.readText(); if (text) { $('directCodeInput').value = text; autoDetectPatchName(text); log('Код вставлен.'); } } catch (e) { log('Вставь долгим нажатием.'); }
};
$('btnPushDirectCode').onclick = async () => {
  autoDetectPatchName($('directCodeInput').value);
  const custom = $('customPatchName')?.value.trim() || $('targetPatchFile')?.value;
  if (!custom) return log('Не указано имя файла!');
  const code = $('directCodeInput').value.trim();
  if (!code) return log('Поле кода пустое.');
  await pushFileToGitHub(custom === CFG.dbFile ? CFG.data : CFG.app, custom, code);
  $('directCodeInput').value = ''; if ($('customPatchName')) $('customPatchName').value = '';
};
$('btnSaveKeys').onclick = () => {
  localStorage.setItem('cb_gh', $('cfgGhToken').value.trim()); localStorage.setItem('cb_vsegpt', $('cfgVseGpt').value.trim());
  localStorage.setItem('cb_zv_token', $('cfgZvukToken').value.trim()); localStorage.setItem('cb_zv_email', $('cfgZvukEmail').value.trim());
  log('Ключи сохранены.'); pullDB();
};
$('btnSyncPull').onclick = pullDB;
$('btnSyncPush').onclick = pushDB;
function bindDumpButton() {
  const btn = $('btnDownloadStruct');
  if (!btn) return;
  btn.onclick = async () => {
    log('Собираю 100% дамп проекта...');
    const activePatches = getActivePatchList(), files = Array.of('index.html', 'comic.js', 'tunnel.js', 'audio.js', ...activePatches);
    const out = Array.of('=== ПОЛНЫЙ ДАМП Comic_builder ' + APP_VER + ' ===', 'Активные модули: ' + activePatches.join(', '), '=== DB.voices ===\n' + JSON.stringify(DB.voices, null, 2), '=== DB.heroes ===\n' + JSON.stringify(DB.heroes, null, 2), '=== DB.phonetics ===\n' + (DB.phonetics || ''));
    for (const fn of files) {
      try { const res = await fetch(fn + '?t=' + Date.now()); if (res.ok) out.push('\n==================== FILE: ' + fn + ' ====================\n' + await res.text()); } catch (_) {}
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(Array.of(out.join('\n')), { type: 'text/plain;charset=utf-8' }));
    a.download = 'Comic_builder_' + APP_VER + '_FULL_DUMP.txt'; a.click();
    log('100% дамп скачан.');
  };
}
$('btnApplyPatch').onclick = async () => {
  const file = $('patchFile').files.item(0);
  if (file) await pushFileToGitHub(file.name === CFG.dbFile ? CFG.data : CFG.app, file.name, await file.text());
};
window.onload = () => {
  if ($('statusBadge')) $('statusBadge').textContent = APP_VER;
  injectMicroPatchInput(); bindDumpButton();
  $('cfgGhToken').value = localStorage.getItem('cb_gh') || ''; $('cfgVseGpt').value = localStorage.getItem('cb_vsegpt') || '';
  $('cfgZvukToken').value = localStorage.getItem('cb_zv_token') || ''; $('cfgZvukEmail').value = localStorage.getItem('cb_zv_email') || '';
  if (localStorage.getItem('cb_gh')) pullDB();
};