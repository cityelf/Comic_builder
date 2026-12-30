$('btnPushDirectCode').onclick = async () => {
  autoDetectPatchName($('directCodeInput').value);
  const custom = $('customPatchName')?.value.trim() || $('targetPatchFile')?.value;
  if (!custom) return log('Не указано имя файла!');
  const code = $('directCodeInput').value.trim();
  if (!code) return log('Поле кода пустое.');
  const repo = custom === CFG.dbFile ? CFG.data : CFG.app;
  await pushFileToGitHub(repo, custom, code);
  $('directCodeInput').value = '';
  if ($('customPatchName')) $('customPatchName').value = '';
};