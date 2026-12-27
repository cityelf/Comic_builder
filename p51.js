// p49.js — Исправление адреса API Звукограма в p48.js
(function fixZvukogramUrlInP48() {
  const origFetch = window.fetch.bind(window);
  const badBase = 'https://' + 'zvukogram' + '.com';
  const goodBase = badBase + '/index.php?r=api/';
  window.fetch = function(url, init) {
    if (typeof url === 'string' && url.startsWith(badBase) && !url.includes('index.php')) {
      url = goodBase + url.slice(badBase.length).replace(/^\//, '');
    }
    return origFetch(url, init);
  };
})();