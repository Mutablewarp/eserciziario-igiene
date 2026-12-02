// Salvataggio in localStorage sotto un'unica chiave versionata.
// Se localStorage non è disponibile (navigazione privata, permessi) il sito funziona lo stesso, senza salvare.

export const CHIAVE = 'eserciziario-v1';

function base() {
  return {
    v: 1,
    q: {},             // id → { v: viste, g: giuste, s: sbagliate, c: giuste consecutive, u: ultima risposta, e: esito ultima, t: data, p: preferita, d: difficile }
    storico: [],       // risultati di esami e simulazioni
    sessione: null,    // sessione di esercizio in corso
    prove: { simulazione: null, esame: null },
    filtri: null,      // ultime scelte nell'impostazione dell'esercizio
    orale: {},         // id → [{ data, testo, trovati: [bool], auto: [bool], tempo }] tentativi all'orale (i più recenti in fondo)
    sessioneOrale: null,
    manuale: null,     // { nome, byte, pagine, edizione, riconosciuta, data } — il file vero sta in IndexedDB
    tema: 'auto',
  };
}

export const archivio = {
  stato: base(),
  disponibile: true,
};

export function carica() {
  try {
    const prova = '__eserciziario_prova__';
    localStorage.setItem(prova, '1');
    localStorage.removeItem(prova);
    const grezzo = localStorage.getItem(CHIAVE);
    if (grezzo) {
      const s = JSON.parse(grezzo);
      if (s && s.v === 1) {
        const b = base();
        archivio.stato = {
          ...b, ...s,
          prove: { ...b.prove, ...(s.prove || {}) },
          q: s.q || {},
          storico: Array.isArray(s.storico) ? s.storico : [],
          orale: s.orale && typeof s.orale === 'object' ? s.orale : {},
        };
      }
    }
    archivio.disponibile = true;
  } catch (e) {
    archivio.disponibile = false;
  }
}

export function salva() {
  try {
    localStorage.setItem(CHIAVE, JSON.stringify(archivio.stato));
    archivio.disponibile = true;
    return true;
  } catch (e) {
    archivio.disponibile = false;
    return false;
  }
}

/** Statistiche di una domanda (oggetto vuoto se mai vista). */
export function stat(id) {
  return archivio.stato.q[id] || null;
}

function voce(id) {
  const q = archivio.stato.q;
  if (!q[id]) q[id] = { v: 0, g: 0, s: 0, c: 0 };
  return q[id];
}

/**
 * Registra una risposta. scelta = indice scelto, oppure null se la domanda è rimasta senza risposta in una prova.
 */
export function registra(id, scelta, giusta) {
  const s = voce(id);
  s.v = (s.v || 0) + 1;
  s.t = Date.now();
  if (scelta === null || scelta === undefined) {
    s.u = null;
    return;
  }
  s.u = scelta;
  if (giusta) {
    s.g = (s.g || 0) + 1;
    s.c = (s.c || 0) + 1;
    s.e = 1;
  } else {
    s.s = (s.s || 0) + 1;
    s.c = 0;
    s.e = 0;
  }
}

/** Sbagliata almeno una volta e non ancora rifatta giusta due volte di fila. */
export function daRipassare(id) {
  const s = archivio.stato.q[id];
  return !!s && (s.s || 0) > 0 && (s.c || 0) < 2;
}

export function maiVista(id) {
  const s = archivio.stato.q[id];
  return !s || !s.v;
}

export function preferita(id) { return !!archivio.stato.q[id]?.p; }
export function difficile(id) { return !!archivio.stato.q[id]?.d; }

export function cambiaPreferita(id) {
  const s = voce(id);
  s.p = !s.p;
  if (!s.p) delete s.p;
  salva();
  return !!s.p;
}

export function cambiaDifficile(id) {
  const s = voce(id);
  s.d = !s.d;
  if (!s.d) delete s.d;
  salva();
  return !!s.d;
}

/** Esito dell'ultima risposta data: true, false o null (mai risposta). */
export function esitoUltimo(id) {
  const e = archivio.stato.q[id]?.e;
  return e === 1 ? true : e === 0 ? false : null;
}

/** Azzera i progressi. Il tema e il manuale collegato restano. */
export function azzera() {
  const { tema, manuale } = archivio.stato;
  archivio.stato = base();
  archivio.stato.tema = tema;
  archivio.stato.manuale = manuale;
  salva();
}

/* ---------- Orale ---------- */
const MAX_TENTATIVI = 12;

export function tentativiOrale(id) {
  const t = archivio.stato.orale?.[id];
  return Array.isArray(t) ? t : [];
}

/** Aggiunge un tentativo e restituisce il suo indice. */
export function aggiungiTentativo(id, tentativo) {
  if (!archivio.stato.orale) archivio.stato.orale = {};
  const lista = archivio.stato.orale[id] || (archivio.stato.orale[id] = []);
  lista.push(tentativo);
  if (lista.length > MAX_TENTATIVI) lista.splice(0, lista.length - MAX_TENTATIVI);
  salva();
  return lista.length - 1;
}
