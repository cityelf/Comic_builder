(function initPatch3() {
  function setNextPatchName() {
    const inp = $('customPatchName');
    if (!inp) return;
    const nums = (DB.patches || []).map(p => parseInt(p.replace(/\D/g, ''), 10)).filter(n => !isNaN(n));
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    inp.value = 'p' + String(next).padStart(2, '0') + '.js';
  }
  setTimeout(setNextPatchName, 900);

  $('btnGenScript').onclick = async () => {
    const vKey = localStorage.getItem('cb_vsegpt');
    if (!vKey) return log('Укажи ключ VseGPT во вкладке 5.');
    const val = $('selChunk').value;
    if (!val) return log('Нет выбранного куска.');
    const [ci, ki] = val.split(':').map(Number);
    const ck = DB.chapters[ci].chunks[ki];

    const active = [...$('sceneHeroesBox').querySelectorAll('input:checked')].map(el => DB.heroes[Number(el.value)]);
    const hCtx = active.map(h => `- ${h.name} [Слот: ${h.slot}]: ${h.bio}`).join('\n');
    const note = $('tunnelNote').value.trim();

    const sys = `Ты редактор аудиоспектакля для синтезатора речи Звукограм. Преобразуй фрагмент книги в сценарий:
1. Исправь все опечатки и пунктуацию.
2. РАССТАВЬ УДАРЕНИЯ ВО ВСЕХ СЛОВАХ (кроме односложных предлогов/союзов) знаком "+" строго ПЕРЕД ударной гласной (пример: м+ама, пош+ёл, з+амок / зам+ок по смыслу).
3. Каждую реплику и слова автора (слот SET3) оформи построчно строго в формате:
[СЛОТ: GG1|GG2|SET1|SET2|SET3 | ГОВОРИТ: Имя | ЭМОЦИЯ: тон] Текст с ударениями
4. В диалогах ОБЯЗАТЕЛЬНО ставь точную эмоцию перед каждой фразой (злость, шепот, усмешка, тревога, усталость, нейтрально и т.д.) исходя из контекста или авторских ремарок.
5. Учитывай характеры героев:
${hCtx || 'Профили не выбраны, распредели роли между GG1, GG2, SET1, SET2, SET3.'}
6. Не сокращай сюжет. ${note ? 'Указание: ' + note : ''}`;

    log('Туннель ВсеГПТ: расставляю ударения и эмоции...');
    try {
      const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + vKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: DB.config?.vsegpt_model || 'openai/gpt-4o-mini', messages: [{ role: 'system', content: sys }, { role: 'user', content: ck.raw }] })
      });
      const out = (await r.json()).choices?.[0]?.message?.content;
      if (!out) throw new Error('Пустой ответ API');
      ck.script = out; ck.status = 'сценарий+ударения';
      $('scriptOut').value = out;
      if (window.renderTunnelUI) renderTunnelUI();
      log('Готово! Проверь ударения (+) и эмоции в окне ниже.');
    } catch (e) { log('Ошибка ВсеГПТ: ' + e.message); }
  };

  $('btnRunTTS').onclick = async () => {
    const tok = localStorage.getItem('cb_zv_token'), mail = localStorage.getItem('cb_zv_email');
    if (!tok || !mail) return log('Укажи Token и Email Звукограма.');
    const script = $('scriptOut')?.value.trim();
    if (!script) return log('Сценарий пуст.');

    const vMap = {};
    (DB.voices || []).forEach(v => { if (v.voice_id) vMap[v.slot] = v; });
    const def = vMap['SET3'] || vMap['GG1'] || Object.values(vMap)[0];
    if (!def) return log('Заполни хотя бы один голос в таблице.');

    let ttsBody = '';
    for (const line of script.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
      const m = line.match(/^\[СЛОТ:\s*(\w+)[^\]]*\]\s*(.+)$/i);
      const slot = m ? m[1].toUpperCase() : 'SET3';
      const txt = m ? m[2] : line.replace(/^\[[^\]]+\]\s*/, '');
      const v = vMap[slot] || def;
      const spd = v.speed && v.speed !== 1 ? ` speed="${v.speed}"` : '';
      const pch = v.pitch && v.pitch !== 0 ? ` pitch="${v.pitch}"` : '';
      ttsBody += `<voice name="${v.voice_id}"${spd}${pch}>${txt}</voice>\n`;
    }

    log('Отправляю в Звукограм с учетом тона, темпа и ударений...');
    try {
      const fd = new URLSearchParams({ token: tok, email: mail, voice: def.voice_id, text: ttsBody, format: 'mp3' });
      const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/longtext', { method: 'POST', body: fd });
      const res = await r.json();
      $('audioResult').innerHTML = '<b>Ответ Звукограма:</b><pre style="white-space:pre-wrap;font-size:12px;margin:6px 0 0">' + JSON.stringify(res, null, 2) + '</pre>';
      if (window.updateBalances) updateBalances();
    } catch (e) { log('Ошибка TTS: ' + e.message); }
  };
})();