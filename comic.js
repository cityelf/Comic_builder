document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab, .panel').forEach(e => e.classList.remove('active'));
  b.classList.add('active');
  document.getElementById('tab-' + b.dataset.tab).classList.add('active');
});

const CFG = { owner: 'cityelf', app: 'Comic_builder', data: 'Comic_data', dbFile: 'comic_db.json', story: 'Story_data' };
let DB = { version: '1.1.0', config: { vsegpt_model: 'openai/gpt-4o-mini', chunk_chars: 9000 }, voices: [], heroes: [], chapters: [] }, dbSha = null;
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
    $('statusBadge').textContent = 'v' + (DB.version || '1.1');
    log('БД загружена успешно.');
  } catch (e) { log('Ошибка БД: ' + e.message); }
}

async function pushDB() {
  try {
    const body = { message: 'Sync DB', content: b64e(JSON.stringify(DB, null, 2)) };
    if (dbSha) body.sha = dbSha;
    const r = await gh(CFG.data, CFG.dbFile, 'PUT', body);
    dbSha = r.content.sha;
    log('БД сохранена в GitHub.');
  } catch (e) { log('Ошибка записи БД: ' + e.message); }
}

async function pushFileToGitHub(repo, filename, content) {
  let sha = null;
  try { sha = (await gh(repo, filename)).sha; } catch (_) {}
  const body = { message: 'Patch ' + filename, content: b64e(content) };
  if (sha) body.sha = sha;
  await gh(repo, filename, 'PUT', body);
  log('Файл ' + filename + ' обновлен в ' + repo + '. Обнови страницу через 20 сек.');
}

function injectCodePatcher() {
  const dev = $('tab-dev');
  if (!dev || $('directCodeBox')) return;
  const box = document.createElement('div');
  box.id = 'directCodeBox';
  box.innerHTML = `
    <hr style="border-color:var(--line);margin:12px 0">
    <label>Быстрый патч вставкой кода из буфера</label>
    <select id="targetPatchFile">
      <option value="comic.js">comic.js (Логика)</option>
      <option value="index.html">index.html (Интерфейс)</option>
      <option value="comic_db.json">comic_db.json (База)</option>
    </select>
    <textarea id="directCodeInput" style="min-height:90px;margin-top:6px" placeholder="Вставь сюда код целиком или нажми кнопку ниже..."></textarea>
    <div class="row">
      <button class="sec" id="btnPasteClipboard">Вставить из буфера</button>
      <button class="ok" id="btnPushDirectCode">Зашить в GitHub</button>
    </div>`;
  dev.appendChild(box);

  $('btnPasteClipboard').onclick = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return log('Буфер обмена пуст.');
      $('directCodeInput').value = text;
      log('Код вставлен из буфера (' + text.length + ' зн.).');
    } catch (e) {
      log('Браузер заблокировал авто-чтение буфера — вставь долгим нажатием в поле выше.');
    }
  };

  $('btnPushDirectCode').onclick = async () => {
    const fname = $('targetPatchFile').value;
    const code = $('directCodeInput').value.trim();
    if (!code) return log('Поле кода пустое.');
    await pushFileToGitHub(fname === CFG.dbFile ? CFG.data : CFG.app, fname, code);
    $('directCodeInput').value = '';
  };
}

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
    'DB v' + (DB.version || '1.1') + ' | Главы: ' + (DB.chapters?.length || 0) + ', Герои: ' + (DB.heroes?.length || 0) + ', Голоса: ' + (DB.voices?.length || 0),
    'Модули: [x] GitHub Sync [x] Clipboard Patcher [ ] Chunks [ ] VseGPT Tunnel [ ] Zvukogram'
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
  injectCodePatcher();
  $('cfgGhToken').value = localStorage.getItem('cb_gh') || '';
  $('cfgVseGpt').value = localStorage.getItem('cb_vsegpt') || '';
  $('cfgZvukToken').value = localStorage.getItem('cb_zv_token') || '';
  $('cfgZvukEmail').value = localStorage.getItem('cb_zv_email') || '';
  if (localStorage.getItem('cb_gh')) pullDB();
};
