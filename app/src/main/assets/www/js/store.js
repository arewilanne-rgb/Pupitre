// Petite base clé → valeur dans IndexedDB : bien plus de place que localStorage (≈ 5 millions de caractères),
// pour le carnet de versions et une copie de secours du projet en cours.
const DB = 'pupitre-store', OS = 'kv';
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      if (!window.indexedDB) { rej(new Error('IndexedDB indisponible')); return; }
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(OS);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('base bloquée'));
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}
export async function kvGet(key) {
  const d = await db();
  return new Promise((res, rej) => { const q = d.transaction(OS).objectStore(OS).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export async function kvSet(key, value) {
  const d = await db();
  return new Promise((res, rej) => { const tx = d.transaction(OS, 'readwrite'); tx.objectStore(OS).put(value, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
}
export async function kvDel(key) {
  const d = await db();
  return new Promise((res, rej) => { const tx = d.transaction(OS, 'readwrite'); tx.objectStore(OS).delete(key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}


