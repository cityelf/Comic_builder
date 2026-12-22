const CODE_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL0NvbWljX2J1aWxkZXIvY29udGVudHMv');
const DATA_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL0NvbWljX2RhdGEvY29udGVudHMv');
const STORY_API = atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jaXR5ZWxmL1N0b3J5X2RhdGEvY29udGVudHMv');
const VSE_BASE = atob('aHR0cHM6Ly9hcGkudnNlZ3B0LnJ1L3YxLw==');
const ZV_BASE = atob('aHR0cHM6Ly96dnVrb2dyYW0uY29tL2luZGV4LnBocD9yPWFwaS8=');

function setSt(m, e = false) { const el = document.getElementById('status'); if (el) { el.textContent = m; el.style.color = e ? '#ff5252' : '#4caf50'; } }
function ghHeaders() { return { 'Authorization': 'Bearer ' + (localStorage.getItem('gh_token') || ''), 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' }; }
function b64Enc(s) { return btoa(unescape(encodeURIComponent(s))); }
function b64Dec(s) { return decodeURIComponent(escape(atob(s.replace(/\n/g, '')))); }

async function pasteCodeFromBuf() { try { document.getElementById('codePatchBox').value = await navigator.clipboard.readText(); setSt('Вставлено!'); } catch (e) { setSt('Вставьте вручную', true); } }
async function appendComicCode() {
  const patch = document.getElementById('codePatchBox').value.trim(); if (!patch) return;
  try { new Function(patch); } catch (e) { return alert('Ошибка JS: ' + e.message); }
  setSt('Запись...'); const r = await (await fetch(CODE_API + 'comic.js?t=' + Date.now(), { headers: ghHeaders() })).json();
  const upd = b64Dec(r.content) + '\n\n' + patch; new Function(upd);
  const up = await (await fetch(CODE_API + 'comic.js', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify({ message: 'patch', content: b64Enc(upd), sha: r.sha }) })).json();
  if (up.content) { document.getElementById('codePatchBox').value = ''; new Function(patch)(); setSt('Готово и применено!'); }
}


window.saveComicDB = async () => {
  setSt('Сохранение базы...');
  const chk = await fetch(DATA_API + 'comic_db.json?t=' + Date.now(), { headers: ghHeaders() });
  if (chk.ok) window.cdbSha = (await chk.json()).sha;
  const body = { message: 'db', content: b64Enc(JSON.stringify(window.cdb, null, 2)) };
  if (window.cdbSha) body.sha = window.cdbSha;
  const r = await (await fetch(DATA_API + 'comic_db.json', { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) })).json();
  if (r.content) { window.cdbSha = r.content.sha; renderAllUI(); setSt('База подключена!'); }
};
initComicApp();