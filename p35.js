// p35.js — Возврат мультивoйса (<voice>) на r=api/longtext даже для 1-минутного теста
(function fixMultiVoiceLongtext() {
  const origFetch = window.fetch;
  window.fetch = async function(url, init) {
    if (typeof url === 'string' && url.includes('zvukogram.com') && url.includes('r=api/text') && init?.body) {
      url = url.replace('r=api/text', 'r=api/longtext');
    }
    return origFetch.call(this, url, init);
  };
})();