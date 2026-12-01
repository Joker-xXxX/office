/* IndexedDB — 방문/DingTalk/메모 기록과 추가 매장 영구 저장 */
const DB_NAME = 'storytoob-merchant-records';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('이 브라우저는 IndexedDB를 지원하지 않습니다.')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('overrides')) db.createObjectStore('overrides', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('added')) db.createObjectStore('added', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('logs')) db.createObjectStore('logs', { keyPath: 'seq', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB를 열지 못했습니다.'));
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const os = t.objectStore(store);
    let out;
    try { out = fn(os); } catch (e) { reject(e); return; }
    t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const db = {
  async allOverrides() {
    const dbh = await open();
    return new Promise((resolve, reject) => {
      const os = dbh.transaction('overrides', 'readonly').objectStore('overrides');
      const req = os.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
  async allAdded() {
    const dbh = await open();
    return new Promise((resolve, reject) => {
      const os = dbh.transaction('added', 'readonly').objectStore('added');
      const req = os.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
  putOverride(rec) {
    return tx('overrides', 'readwrite', (os) => os.put(rec));
  },
  putOverrides(recs) {
    return tx('overrides', 'readwrite', (os) => { for (const r of recs) os.put(r); });
  },
  deleteOverride(id) {
    return tx('overrides', 'readwrite', (os) => os.delete(id));
  },
  putAdded(recs) {
    return tx('added', 'readwrite', (os) => { for (const r of recs) os.put(r); });
  },
  async allLogs() {
    const dbh = await open();
    return new Promise((resolve, reject) => {
      const os = dbh.transaction('logs', 'readonly').objectStore('logs');
      const req = os.getAll();
      req.onsuccess = () => resolve((req.result || []).slice(-12).reverse());
      req.onerror = () => reject(req.error);
    });
  },
  addLog(rec) {
    return tx('logs', 'readwrite', (os) => os.add(rec));
  },
  async clearAll() {
    const dbh = await open();
    return new Promise((resolve, reject) => {
      const t = dbh.transaction(['overrides', 'added', 'logs'], 'readwrite');
      t.objectStore('overrides').clear();
      t.objectStore('added').clear();
      t.objectStore('logs').clear();
      t.oncomplete = () => resolve(true);
      t.onerror = () => reject(t.error);
    });
  },
};
