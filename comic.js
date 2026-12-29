document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab, .panel').forEach(e => e.classList.remove('active'));
  b.classList.add('active');
  document.getElementById('tab-' + b.dataset.tab).classList.add('active');
});

const CFG = { owner: 'cityelf', app: 'Comic_builder', data: 'Comic_data', dbFile: 'comic_db.json', story: 'Story_data' };
let DB = { version: '2.0-plugin', config: { vsegpt_model: 'anthropic/claude-sonnet-4.6', chunk_chars: 9000 }, voices: new Array(), heroes: new Array(), chapters: new Array(), patches: new Array() }, dbSha = null;
const $ = id => document.getElementById(id);
const log = m => { $('log').textContent = '[' + new Date().toLocaleTimeString() + '] ' + m + '\n' + $('log').textContent; };
const b64e = s => btoa(unescape(encodeURIComponent(s)));
const b64d = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));

async function gh(repo, path, method = 'GET', body = null) {
  const tok = localStorage.getItem('cb_gh');
  if (!tok) throw new Error('Нет GitHub Token');
  const host = ['https:/', 'api.' + 'github' + '.com', 'repos', CFG.owner, repo, 'contents', path].join('/');
  const r = await fetch(host, {
    method,
    headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : null
  });
  if (!r.ok) throw new Error('GH ' + r.status);
  return r.json();
}

function getActivePatchList() {
  const KEEP = new Set([
    'p01.js', 'p04.js', 'p07.js', 'p08.js', 'p09.js',
    'p17.js', 'p19.js', 'p20.js', 'p21.js', 'p22.js', 'p23.js',
    'p28.js', 'p29.js', 'p30.js', 'p31.js',
    'p41.js', 'p42.js', 'p43.js',
    'p53.js', 'p54.js', 'p55.js', 'p56.js', 'p57.js', 'p58.js', 'p60.js'
  ]);
  return (DB.patches || new Array()).filter(p => {
    if (KEEP.has(p)) return true;
    const m = String(p).match(/^p(\d+)\.js$/i);
    return m && Number(m.at(1)) >= 61;
  });
}

async function loadMicroPatches() {
  const list = getActivePatchList();
  const t = Date.now();
  for (const pName of list) {
    await new Promise(res => {
      const s = document.createElement('script');
      s.src = pName + '?t=' + t;
      s.onload = res;
      s.onerror = res;
      document.body.appendChild(s);
    });
  }
  if (list.length) log('Загружено чистых модулей: ' + list.length);
}

async function pullDB() {
  try {
    const f = await gh(CFG.data, CFG.dbFile);
    dbSha = f.sha; DB = JSON.parse(b64d(f.content));
    if (!DB.chapters) DB.chapters = new Array();
    if (!DB.heroes) DB.heroes = new Array();
    if (!DB.voices) DB.voices = new Array();
    if (!DB.patches) DB.patches = new Array();

    const fixLabels = {
      GG1: 'ГГ 1 (Николай)',
      GG2: 'ГГ 2 (Наталья)',
      SET1: 'Автор (Рассказчик)',
      SET2: 'Мужские (основные)',
      SET3: 'Женские (нейтральные)',
      SET4: 'Мужские (жёсткие)',
      SET5: 'Женские (интимные)'
    };
    DB.voices.forEach(v => { if (fixLabels[v.slot]) v.label = fixLabels[v.slot]; });

    $('statusBadge').textContent = 'v2.0 (Активно)';
    if (window.renderTunnelUI) renderTunnelUI();
    if (window.renderAudioUI) renderAudioUI();
    await loadMicroPatches();
    log('БД загружена успешно.');
  } catch (e) { log('Ошибка БД: ' + e.message); }
}

async function pushDB() {
  try {
    const body = { message: 'Sync DB v2.0', content: b64e(JSON.stringify(DB, null, 2)) };
    if (dbSha) body.sha = dbSha;
    const r = await gh(CFG.data, CFG.dbFile, 'PUT', body);
    dbSha = r.content.sha;
    log('БД сохранена в GitHub.');
  } catch (e) { log('Ошибка записи БД: ' + e.message); }
}

async function pushFileToGitHub(repo, filename, content) {
  try {
    let sha = null;
    try { sha = (await gh(repo, filename)).sha; } catch (_) {}
    const body = { message: 'Patch ' + filename, content: b64e(content) };
    if (sha) body.sha = sha;
    await gh(repo, filename, 'PUT', body);

    const coreFiles = new Array('comic.js', 'tunnel.js', 'audio.js', 'index.html', 'comic_db.json');
    if (!coreFiles.includes(filename) && filename.endsWith('.js')) {
      if (!DB.patches) DB.patches = new Array();
      if (!DB.patches.includes(filename)) {
        DB.patches.push(filename);
        await pushDB();
      }
    }

    let sec = 25;
    log('Файл ' + filename + ' принят GitHub. Ждем сборку (' + sec + ' сек)...');
    const timer = setInterval(() => {
      sec--;
      if (sec > 0) { if (sec % 5 === 0) log('Перезагрузка через ' + sec + ' сек...'); }
      else { clearInterval(timer); window.location.href = window.location.pathname + '?v=' + Date.now(); }
    }, 1000);
  } catch (e) { log('Ошибка отправки патча: ' + e.message); }
}

function autoDetectPatchName(code) {
  const m = String(code || '').match(/\/\*\s*(p\d+\.js)/i);
  if (m && $('customPatchName')) $('customPatchName').value = m.at(1).toLowerCase();
}

function injectMicroPatchInput() {
  const sel = $('targetPatchFile');
  if (!sel || $('customPatchName')) return;
  const inp = document.createElement('input');
  inp.id = 'customPatchName';
  inp.placeholder = 'Имя патча подставится само из кода (p61.js)';
  inp.style.marginTop = '6px';
  sel.parentNode.insertBefore(inp, sel.nextSibling);
  $('directCodeInput')?.addEventListener('input', () => autoDetectPatchName($('directCodeInput').value));
}

function splitTextToChunks(text, limit = 9000) {
  const paras = text.split(/\n+/).map(p => p.trim()).filter(Boolean);
  const chunks = new Array(); let cur = '';
  for (const p of paras) {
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
  $('chunksPreview').innerHTML = chunks.map((c, i) => `<div class="card-item"><b>Кусок ${i + 1}</b> (~${Math.round(c.length / 900)} мин / ${c.length} зн.)</div>`).join('');
  log('Нарезано на ' + chunks.length + ' кусков.');
};

$('btnSaveChap').onclick = async () => {
  const title = $('chapTitle').value.trim() || ('Глава ' + (DB.chapters.length + 1));
  const raw = $('rawText').value.trim();
  if (!raw) return log('Текст главы пуст.');
  const chunks = splitTextToChunks(raw, DB.config?.chunk_chars || 9000).map(t => ({ raw: t, script: '', status: 'черновик' }));
  DB.chapters.push({ title, chunks });
  if (window.renderTunnelUI) renderTunnelUI();
  $('chapTitle').value = ''; $('rawText').value = ''; $('chunksPreview').innerHTML = '';
  log('Глава «' + title + '» сохранена.');
  await pushDB();
};

$('btnPasteClipboard').onclick = async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return log('Буфер пуст.');
    $('directCodeInput').value = text;
    autoDetectPatchName(text);
    log('Код вставлен из буфера (' + text.length + ' зн.).');
  } catch (e) { log('Вставь долгим нажатием.'); }
};

$('btnPushDirectCode').onclick = async () => {
  autoDetectPatchName($('directCodeInput').value);
  const custom = $('customPatchName')?.value.trim();
  if (!custom) return alert('В коде не найдено имя патча (/* pXX.js */), впиши его вручную!');
  const coreFiles = new Array('comic.js', 'tunnel.js', 'audio.js', 'index.html', 'comic_db.json');
  if (coreFiles.includes(custom)) return alert('Защита ядра: перезапись ' + custom + ' заблокирована!');
  const code = $('directCodeInput').value.trim();
  if (!code) return log('Поле кода пустое.');
  await pushFileToGitHub(CFG.app, custom, code);
  $('directCodeInput').value = '';
  $('customPatchName').value = '';
};

$('btnSaveKeys').onclick = () => {
  localStorage.setItem('cb_gh', $('cfgGhToken').value.trim());
  localStorage.setItem('cb_vsegpt', $('cfgVseGpt').value.trim());
  localStorage.setItem('cb_zv_token', $('cfgZvukToken').value.trim());
  localStorage.setItem('cb_zv_email', $('cfgZvukEmail').value.trim());
  log('Ключи сохранены.'); pullDB();
};
$('btnSyncPull').onclick = pullDB;
$('btnSyncPush').onclick = pushDB;

$('btnDownloadStruct').onclick = async () => {
  log('Собираю полный дамп кода и активных модулей...');
  try {
    const activePatches = getActivePatchList();
    const files = Array.of('index.html', 'comic.js', 'tunnel.js', 'audio.js', ...activePatches);
    const out = Array.of(
      '=== ПОЛНЫЙ ДАМП Comic_builder v2.0 ===',
      'Главы: ' + DB.chapters.length + ' | Герои: ' + DB.heroes.length + ' | Голоса: ' + DB.voices.length,
      'Активные модули (' + activePatches.length + '): ' + activePatches.join(', '),
      '=== DB.voices ===\n' + JSON.stringify(DB.voices, null, 2)
    );
    for (const fn of files) {
      try {
        const res = await fetch(fn + '?t=' + Date.now());
        if (res.ok) out.push('\n==================== FILE: ' + fn + ' ====================\n' + await res.text());
      } catch (_) {}
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(Array.of(out.join('\n')), { type: 'text/plain;charset=utf-8' }));
    a.download = 'Comic_builder_FULL_DUMP.txt';
    a.click();
    log('Полный дамп скачан: Comic_builder_FULL_DUMP.txt');
  } catch (e) {
    log('Ошибка дампа: ' + e.message);
  }
};

$('btnApplyPatch').onclick = async () => {
  const file = $('patchFile').files.item(0);
  if (!file) return log('Выбери файл.');
  await pushFileToGitHub(file.name === CFG.dbFile ? CFG.data : CFG.app, file.name, await file.text());
};

window.onload = () => {
  injectMicroPatchInput();
  $('cfgGhToken').value = localStorage.getItem('cb_gh') || '';
  $('cfgVseGpt').value = localStorage.getItem('cb_vsegpt') || '';
  $('cfgZvukToken').value = localStorage.getItem('cb_zv_token') || '';
  $('cfgZvukEmail').value = localStorage.getItem('cb_zv_email') || '';
  if (localStorage.getItem('cb_gh')) pullDB();
};
