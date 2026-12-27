// p49.js — Исправление битого адреса zvukogram.comlongtext из p48.js
(function fixZvukogramUrlInP48() {
  const origFetch = window.fetch.bind(window);
  window.fetch = function(url, init) {
    if (typeof url === 'string' && /^https:\/\/zvukogram\.com(longtext|text|result)/i.test(url)) {
      url = url.replace('https://zvukogram.com', 'https://zvukogram.com');
    }
    return origFetch(url, init);
  };
})();