// IndexedDB: qui resta il PDF del manuale collegato. Non viene mai inviato in rete.

const NOME_DB = 'eserciziario';
const MAGAZZINO = 'file';
const CHIAVE = 'manuale';

function apri() {
  return new Promise((ok, ko) => {
    if (!('indexedDB' in window)) { ko(new Error('IndexedDB non disponibile')); return; }
    const r = indexedDB.open(NOME_DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(MAGAZZINO); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error || new Error('IndexedDB non disponibile'));
    r.onblocked = () => ko(new Error('IndexedDB bloccato'));
  });
}

function operazione(modo, fn) {
  return apri().then((db) => new Promise((ok, ko) => {
    const tx = db.transaction(MAGAZZINO, modo);
    const st = tx.objectStore(MAGAZZINO);
    let risultato;
    const req = fn(st);
    if (req) req.onsuccess = () => { risultato = req.result; };
    tx.oncomplete = () => { db.close(); ok(risultato); };
    tx.onerror = () => { db.close(); ko(tx.error); };
    tx.onabort = () => { db.close(); ko(tx.error || new Error('Operazione annullata')); };
  }));
}

/** Salva il PDF (ArrayBuffer) con i suoi metadati. */
export function salvaManuale(buffer, meta) {
  return operazione('readwrite', (st) => st.put({ buffer, meta }, CHIAVE));
}

/** { buffer, meta } oppure null. */
export async function leggiManuale() {
  try {
    const r = await operazione('readonly', (st) => st.get(CHIAVE));
    return r && r.buffer ? r : null;
  } catch (e) {
    return null;
  }
}

/** true se in IndexedDB c'è un manuale (senza leggerne i byte). */
export async function esisteManuale() {
  try {
    const n = await operazione('readonly', (st) => st.count(CHIAVE));
    return n > 0;
  } catch (e) {
    return false;
  }
}

export function cancellaManuale() {
  return operazione('readwrite', (st) => st.delete(CHIAVE));
}
