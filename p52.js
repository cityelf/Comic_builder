/* p52.js — Wake Lock + IndexedDB кэш TTS-запросов */
(function () {
  if (window.__p52Applied) return;
  window.__p52Applied = true;

  let wakeLock = null;
  let activeTtsCount = 0;

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
        const logEl = document.getElementById('log');
        if (logEl) {
          const line = document.createElement('div');
          line.textContent = '[p52] Экран зафиксирован от засыпания на время озвучки.';
          logEl.appendChild(line);
        }
      }
    } catch (e) {}
  }

  async function releaseWakeLock() {
    try {
      if (wakeLock && activeTtsCount <= 0) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (e) {}
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeTtsCount > 0) {
      requestWakeLock();
    }
  });

  const DB_NAME = 'ComicBuilderTTSCache_v1';
  const STORE_NAME = 'tts_blobs';

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function hashKey(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function getCachedBlob(key) {
    try {
      const db = await openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      return null;
    }
  }

  async function putCachedBlob(key, blob) {
    try {
      const db = await openDb();
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(blob, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (e) {}
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    const isTtsCall = method === 'POST' && /zvukogram|tts|synthesize|speech/i.test(url) && init && typeof init.body === 'string';

    if (!isTtsCall) {
      return origFetch(input, init);
    }

    activeTtsCount++;
    requestWakeLock();

    try {
      const cacheKey = await hashKey(url + '|' + init.body);
      const cached = await getCachedBlob(cacheKey);
      if (cached && cached.size > 256) {
        return new Response(cached, {
          status: 200,
          statusText: 'OK (IndexedDB Cache)',
          headers: { 'Content-Type': cached.type || 'audio/mpeg' }
        });
      }

      const resp = await origFetch(input, init);
      if (resp.ok) {
        const clone = resp.clone();
        const cType = resp.headers.get('Content-Type') || '';
        if (/audio|octet-stream/i.test(cType)) {
          clone.blob().then((b) => {
            if (b && b.size > 256) putCachedBlob(cacheKey, b);
          }).catch(() => {});
        }
      }
      return resp;
    } finally {
      activeTtsCount = Math.max(0, activeTtsCount - 1);
      if (activeTtsCount === 0) {
        releaseWakeLock();
      }
    }
  };

  window.clearComicTtsCache = async function () {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
    });
  };
})();