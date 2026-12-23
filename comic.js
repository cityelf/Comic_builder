document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab, .panel').forEach(e => e.classList.remove('active'));
  b.classList.add('active');
  document.getElementById('tab-' + b.dataset.tab).classList.add('active');
});

const CFG = { owner: 'cityelf', app: 'Comic_builder', data: 'Comic_data', dbFile: 'comic_db.json', story: 'Story_data' };
let DB = { version: '1.2.1', config: { vsegpt_model: 'openai/gpt-4o-mini', chunk_chars: 9000 }, voices: [], heroes: [], chapters: [] }, dbSha = null;
const $ = id => document.getElementById(id);
const log = m => { $('log').textContent = '[' + new Date().toLocaleTimeString() + '] ' + m + '\n' + $('log').textContent; };
const b64e = s => btoa(unescape(encodeURIComponent(s)));
const b64d = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));

async function gh(repo, path, method = 'GET', body = null) {
  const tok = localStorage.getItem('cb_gh');
  if (!tok) throw new Error('Нет GitHub Token');
  const host = 'https://' + 'api.github' + '.com/repos/' + CFG.owner + '/' + repo + '/contents/' + path;
  const r = await fetch(host, {
    method,
    headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : null
  });
  if (!r.ok) throw new Error('GH ' + r.status);
  return r.json();
}

async function pullDB() {
  try {
    const f = await gh(CFG.data, CFG.dbFile);
    dbSha = f.sha; DB = JSON.parse(b64d(f.content));
    if (!DB.chapters) DB.chapters = [];
    if (!DB.heroes) DB.heroes = [];
    if (!DB.voices) DB.voices = [];
    $('statusBadge').textContent = 'v1.2.1 (Главы: ' + DB.chapters.length + ')';
    renderChunksUI();
    log('БД загружена успешно.');
  } catch (e) { log('Ошибка БД: ' + e.message); }
}

async function pushDB() {
  try {
    const body = { message: 'Sync DB v1.2.1', content: b64e(JSON.stringify(DB, null, 2)) };
    if (dbSha) body.sha = dbSha;
    const r = await gh(CFG.data, CFG.dbFile, 'PUT', body);
    dbSha = r.content.sha;
    $('statusBadge').textContent = 'v1.2.1 (Главы: ' + DB.chapters.length + ')';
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
    
    let sec = 25;
    log('Файл ' + filename + ' принят GitHub. Ждем сборку Pages (' + sec + ' сек) и перезагружаем...');
    const timer = setInterval(() => {
      sec--;
      if (sec > 0) {
        if (sec % 5 === 0) log('Перезагрузка через ' + sec + ' сек...');
      } else {
        clearInterval(timer);
        window.location.href = window.location.pathname + '?v=' + Date.now();
      }
    }, 1000);
  } catch (e) { log('Ошибка отправки патча: ' + e.message); }
}

// --- МОДУЛЬ 1: НАРЕЗКА ТЕКСТА И РАБОТА С ГЛАВАМИ ---
function splitTextToChunks(text, limit = 9000) {
  const paras = text.split(/\n+/).map(p => p.trim()).filter(Boolean);
  const chunks = [];
  let cur = '';
  for (const p of paras) {
    if ((cur + '\n' + p).length > limit && cur.length > 0) {
      chunks.push(cur.trim());
      cur = p;
    } else {
      cur += (cur ? '\n' : '') + p;
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

function renderChunksUI() {
  const sel = $('selChunk');
  if (!sel) return;
  sel.innerHTML = '';
  DB.chapters.forEach((ch, ci) => {
    ch.chunks.forEach((ck, ki) => {
      const opt = document.createElement('option');
      opt.value = ci + ':' + ki;
      opt.textContent = ch.title + ' — Кусок ' + (ki + 1) + '/' + ch.chunks.length + ' [' + (ck.status || 'черновик') + ']';
      sel.appendChild(opt);
    });
  });
}

$('btnSplit').onclick = () => {
  const raw = $('rawText').value;
  if (!raw.trim()) return log('Вставь текст главы для нарезки.');
  const limit = DB.config?.chunk_chars || 9000;
  const chunks = splitTextToChunks(raw, limit);
  $('chunksPreview').innerHTML = chunks.map((c, i) =>
    `<div class="card-item"><b>Кусок ${i + 1}</b> (~${Math.round(c.length / 900)} мин / ${c.length} зн.)<div style="color:var(--muted);font-size:12px;margin-top:4px">${c.slice(0, 110)}...</div></div>`
  ).join('');
  log('Текст нарезан на ' + chunks.length + ' смысловых кусков.');
};

$('btnSaveChap').onclick = async () => {
  const title = $('chapTitle').value.trim() || ('Глава ' + (DB.chapters.length + 1));
  const raw = $('rawText').value.trim();
  if (!raw) return log('Текст главы пуст.');
  const limit = DB.config?.chunk_chars || 9000;
  const chunks = splitTextToChunks(raw, limit).map(t => ({ raw: t, script: '', status: 'черновик' }));
  DB.chapters.push({ title, chunks });
  renderChunksUI();
  $('chapTitle').value = '';
  $('rawText').value = '';
  $('chunksPreview').innerHTML = '';
  log('Глава «' + title + '» добавлена (' + chunks.length + ' кусков). Синхронизирую с БД...');
  await pushDB();
};

// --- СИСТЕМНЫЕ КНОПКИ ---
$('btnPasteClipboard').onclick = async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return log('Буфер обмена пуст.');
    $('directCodeInput').value = text;
    log('Код вставлен из буфера (' + text.length + ' зн.).');
  } catch (e) { log('Вставь код долгим нажатием в поле.'); }
};

$('btnPushDirectCode').onclick = async () => {
  const fname = $('targetPatchFile').value;
  const code = $('directCodeInput').value.trim();
  if (!code) return log('Поле кода пустое.');
  await pushFileToGitHub(fname === CFG.dbFile ? CFG.data : CFG.app, fname, code);
  $('directCodeInput').value = '';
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

$('btnDownloadStruct').onclick = () => {
  const txt = [
    '=== ПАСПОРТ Comic_builder ===',
    'App: ' + CFG.owner + '/' + CFG.app + ' (index.html, comic.js)',
    'Data: ' + CFG.owner + '/' + CFG.data + ' (comic_db.json) | Story: ' + CFG.story,
    'DB v1.2.1 | Главы: ' + (DB.chapters?.length || 0) + ', Герои: ' + (DB.heroes?.length || 0) + ', Голоса: ' + (DB.voices?.length || 0),
    'Модули: [x] GitHub Sync [x] AutoReload Patcher [x] Chunks [ ] VseGPT Tunnel [ ] Zvukogram'
  ].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
  a.download = 'Comic_builder_struct.txt'; a.click();
};

$('btnApplyPatch').onclick = async () => {
  const file = $('patchFile').files[0];
  if (!file) return log('Выбери файл патча.');
  await pushFileToGitHub(file.name === CFG.dbFile ? CFG.data : CFG.app, file.name, await file.text());
};

window.onload = () => {
  $('cfgGhToken').value = localStorage.getItem('cb_gh') || '';
  $('cfgVseGpt').value = localStorage.getItem('cb_vsegpt') || '';
  $('cfgZvukToken').value = localStorage.getItem('cb_zv_token') || '';
  $('cfgZvukEmail').value = localStorage.getItem('cb_zv_email') || '';
  if (localStorage.getItem('cb_gh')) pullDB();
};