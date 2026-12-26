// p46.js — Сброс всех сломанных обёрток window.fetch (возврат родного системного fetch)
(function restoreNativeFetch() {
  try {
    delete window.fetch;
    log('Системный fetch восстановлен — можно запускать тест и озвучку!');
  } catch (e) {
    log('Ошибка сброса fetch: ' + e.message);
  }
})();