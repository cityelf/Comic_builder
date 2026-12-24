(function initBalances() {
  const h1 = document.querySelector('h1');
  if (!h1 || $('balBar')) return;
  const bar = document.createElement('div');
  bar.id = 'balBar';
  bar.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:8px;font-size:12px;background:#181b22;border:1px solid #2a2f3a;padding:6px 10px;border-radius:8px;';
  bar.innerHTML = `<span id="balVse" style="flex:1;color:#a5f3fc">ВсеГПТ: ...</span><span id="balZvuk" style="flex:1;color:#6ee7b7">Звукограм: ...</span><button id="btnRefBal" class="sec" style="min-width:auto;padding:4px 8px;flex:0">↻</button>`;
  h1.parentNode.insertBefore(bar, h1.nextSibling);

  window.updateBalances = async function() {
    const vKey = localStorage.getItem('cb_vsegpt');
    const zTok = localStorage.getItem('cb_zv_token');
    const zMail = localStorage.getItem('cb_zv_email');

    if (vKey) {
      try {
        const r = await fetch('https://' + 'api.vsegpt' + '.ru/v1/balance', { headers: { 'Authorization': 'Bearer ' + vKey } });
        const d = await r.json();
        const rub = d.data?.credits ?? d.credits ?? d.balance ?? JSON.stringify(d);
        $('balVse').textContent = 'ВсеГПТ: ' + (typeof rub === 'number' ? rub.toFixed(2) + ' ₽' : rub);
      } catch (e) { $('balVse').textContent = 'ВсеГПТ: ошибка'; }
    } else { $('balVse').textContent = 'ВсеГПТ: нет ключа'; }

    if (zTok && zMail) {
      try {
        const fd = new URLSearchParams({ token: zTok, email: zMail });
        const r = await fetch('https://' + 'zvukogram' + '.com/index.php?r=api/balance', { method: 'POST', body: fd });
        const d = await r.json();
        const tokBal = d.balans ?? d.balance ?? JSON.stringify(d);
        $('balZvuk').textContent = 'Звукограм: ' + tokBal + ' ток.';
      } catch (e) { $('balZvuk').textContent = 'Звукограм: ошибка'; }
    } else { $('balZvuk').textContent = 'Звукограм: нет ключа'; }
  };

  $('btnRefBal').onclick = updateBalances;
  setTimeout(updateBalances, 800);
})();