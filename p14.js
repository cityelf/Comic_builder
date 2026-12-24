(function upgradeModelAndHardTest() {
  if (window.DB) {
    if (!DB.config) DB.config = {};
    DB.config.vsegpt_model = 'anthropic/claude-sonnet-4';
  }

  setTimeout(() => {
    const btn = $('btnTestAll5');
    if (!btn) return;
    btn.onclick = async () => {
      const vMap = {};
      (DB.voices || []).forEach(v => { if (v.voice_id) vMap[v.slot] = v; });
      if (!vMap.GG1 || !vMap.GG2 || !vMap.SET1 || !vMap.SET2 || !vMap.SET3) return log('Заполни все 5 слотов.');

      const cast = [
        { v: vMap.SET1, ds: -0.05, dp: -0.5, t: 'Холодный ветер гнал пепел по разбитому асфальту, когда из темноты вывалился запыхавшийся разведчик.' },
        { v: vMap.GG1, ds: 0, dp: 0, t: 'Блядь, вы вообще охерели тут костёр разводить? Нас же за километр спалят, суки!' },
        { v: vMap.GG2, ds: 0, dp: 0, t: 'Не пизди под руку, Коля. Я сама вижу, что этот мудак за нами хвост притащил.' },
        { v: vMap.SET2, ds: 0.05, dp: 2.0, t: 'Да пошёл ты на хуй, умник! Нас там чуть на куски не порвали, еле ноги унесли!' },
        { v: vMap.SET3, ds: 0.05, dp: 1.5, t: 'Ой, да не ссы ты раньше времени, красавчик... Иди ко мне, я тебе быстро напряжение сниму, трахнемся прямо у костра.' },
        { v: vMap.SET2, ds: -0.12, dp: -3.5, t: 'Закройте ебальники оба, придурки старые... Заебали орать на весь лес.' },
        { v: vMap.SET3, ds: -0.08, dp: -2.5, t: 'Тьфу на вас, кобели озабоченные, ни стыда, ни совести в такой-то час.' }
      ].map(c => ({
        voice: c.v.voice_id,
        speed: Math.max(0.5, +(parseFloat(c.v.speed ?? 1) + c.ds).toFixed(2)),
        pitch: +(parseFloat(c.v.pitch ?? 0) + c.dp).toFixed(2),
        text: c.t
      }));

      try { await window.renderMultiVoiceTrack(cast, $('audioResult')); }
      catch (e) { log('Ошибка теста: ' + e.message); }
    };
  }, 1400);
})();