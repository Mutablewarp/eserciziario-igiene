// Caricamento e indicizzazione di data/domande.json.

export const DB = {
  versione: '',
  materie: [],          // [{id, nome, cfu, domande_esame, capitoli:[{id,titolo}], classe, n}]
  domande: [],          // domande valide, nell'ordine del manuale
  perId: new Map(),
  materiaPerId: new Map(),
  capitoloPerId: new Map(), // id → {id, titolo, materia, ordine, n}
  scartate: 0,
};

const CLASSI = { igiene: 'm-igiene', medlav: 'm-medlav', statistica: 'm-stat' };

export function classeMateria(id) {
  return CLASSI[id] || 'm-altra';
}

export function nomeMateria(id) {
  return DB.materiaPerId.get(id)?.nome ?? id;
}

/** Nome breve per spazi stretti. */
export function nomeBreve(id) {
  if (id === 'medlav') return 'Med. Lavoro';
  return nomeMateria(id);
}

function valida(q) {
  return q && typeof q.id === 'string' && q.id &&
    typeof q.d === 'string' &&
    Array.isArray(q.o) && q.o.length >= 2 &&
    Number.isInteger(q.r) && q.r >= 0 && q.r < q.o.length;
}

export async function caricaDati() {
  const risposta = await fetch('data/domande.json', { cache: 'no-cache' });
  if (!risposta.ok) throw new Error(`Il file delle domande non risponde (HTTP ${risposta.status}).`);
  const json = await risposta.json();
  indicizza(json);
  return DB;
}

export function indicizza(json) {
  DB.versione = String(json.versione ?? '');
  DB.materie = [];
  DB.domande = [];
  DB.perId.clear();
  DB.materiaPerId.clear();
  DB.capitoloPerId.clear();
  DB.scartate = 0;

  const aggiungiMateria = (m) => {
    const materia = {
      id: String(m.id),
      nome: String(m.nome ?? m.id),
      cfu: m.cfu ?? null,
      domande_esame: Number.isFinite(m.domande_esame) ? m.domande_esame : 0,
      capitoli: [],
      classe: classeMateria(String(m.id)),
      n: 0,
    };
    DB.materie.push(materia);
    DB.materiaPerId.set(materia.id, materia);
    for (const c of (Array.isArray(m.capitoli) ? m.capitoli : [])) aggiungiCapitolo(materia, c.id, c.titolo);
    return materia;
  };
  const aggiungiCapitolo = (materia, id, titolo, codice) => {
    const cap = { id: String(id), codice: String(codice ?? id), titolo: String(titolo ?? id), materia: materia.id, ordine: materia.capitoli.length, n: 0 };
    materia.capitoli.push(cap);
    DB.capitoloPerId.set(cap.id, cap);
    return cap;
  };

  for (const m of (Array.isArray(json.materie) ? json.materie : [])) {
    if (m && m.id != null) aggiungiMateria(m);
  }

  const grezze = Array.isArray(json.domande) ? json.domande : [];
  const tenute = [];
  grezze.forEach((q, pos) => {
    if (!valida(q) || DB.perId.has(q.id)) { DB.scartate++; return; }
    let materia = DB.materiaPerId.get(q.materia);
    if (!materia) materia = aggiungiMateria({ id: q.materia ?? 'altro', nome: q.materia ?? 'Altro', domande_esame: 0, capitoli: [] });
    let cap = DB.capitoloPerId.get(q.cap);
    if (!cap || cap.materia !== materia.id) {
      // Capitolo assente o non elencato fra quelli della materia: si crea un capitolo di ripiego.
      const idCap = `${materia.id}::${q.cap ?? 'altro'}`;
      cap = DB.capitoloPerId.get(idCap) ||
        aggiungiCapitolo(materia, idCap, q.cap ? `Capitolo ${q.cap}` : 'Altre domande', q.cap ? String(q.cap) : '—');
    }
    const d = {
      ...q,
      altre: Array.isArray(q.altre) ? q.altre : [],
      _materia: materia.id,
      _cap: cap.id,
      _pos: pos,
      _allenamento: eAllenamento(q),
    };
    tenute.push(d);
    DB.perId.set(d.id, d);
    materia.n++;
    cap.n++;
  });

  const ordineMateria = new Map(DB.materie.map((m, i) => [m.id, i]));
  tenute.sort((a, b) =>
    (ordineMateria.get(a._materia) - ordineMateria.get(b._materia)) ||
    (DB.capitoloPerId.get(a._cap).ordine - DB.capitoloPerId.get(b._cap).ordine) ||
    (a._pos - b._pos));
  tenute.forEach((d, i) => { d._ordine = i; });
  DB.domande = tenute;
  if (DB.scartate) console.warn(`domande.json: ${DB.scartate} domande scartate perché incomplete o doppie.`);
}

/** Materie che hanno almeno una domanda. */
export function materieConDomande() {
  return DB.materie.filter((m) => m.n > 0);
}

/** Domanda scritta sul modello dei compiti («fonte": "allenamento") e non presa da un compito. */
function eAllenamento(q) {
  return String(q.fonte ?? '').trim().toLowerCase() === 'allenamento';
}

/** Quante domande d'allenamento ci sono nell'archivio. */
export function contaAllenamento() {
  return DB.domande.reduce((n, q) => n + (q._allenamento ? 1 : 0), 0);
}

/* ---------- Domande dell'orale (data/orale.json) ---------- */
export const ORALE = { domande: [], perId: new Map(), errore: null, caricato: false };

export async function caricaOrale() {
  try {
    const r = await fetch('data/orale.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const lista = Array.isArray(j.domande) ? j.domande : [];
    ORALE.domande = [];
    ORALE.perId.clear();
    for (const q of lista) {
      if (!q || typeof q.id !== 'string' || typeof q.domanda !== 'string' || ORALE.perId.has(q.id)) continue;
      const d = {
        ...q,
        punti: (Array.isArray(q.punti) ? q.punti : [])
          .filter((p) => p && typeof p.testo === 'string')
          .map((p) => ({ testo: p.testo, parole: Array.isArray(p.parole) ? p.parole.map(String) : [] })),
        approfondimenti: Array.isArray(q.approfondimenti) ? q.approfondimenti : [],
        errori: Array.isArray(q.errori) ? q.errori : [],
        _materia: DB.materiaPerId.has(q.materia) ? q.materia : (q.materia ?? 'altro'),
      };
      ORALE.domande.push(d);
      ORALE.perId.set(d.id, d);
    }
    // Stesso ordine del manuale: materia, poi capitolo.
    const om = new Map(DB.materie.map((m, i) => [m.id, i]));
    const oc = (q) => DB.capitoloPerId.get(q.cap)?.ordine ?? 999;
    ORALE.domande.sort((a, b) => ((om.get(a._materia) ?? 99) - (om.get(b._materia) ?? 99)) || (oc(a) - oc(b)));
    ORALE.errore = null;
  } catch (e) {
    ORALE.errore = e;
  }
  ORALE.caricato = true;
}

/* ---------- Pagine del manuale (data/pagine.json) ---------- */
export const MAPPA = { edizioni: [], caricata: false };

export async function caricaMappa() {
  try {
    const r = await fetch('data/pagine.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    MAPPA.edizioni = (Array.isArray(j.edizioni) ? j.edizioni : []).filter((e) => e && e.ancore && typeof e.ancore === 'object');
  } catch (e) {
    MAPPA.edizioni = [];
  }
  MAPPA.caricata = true;
}

/** Indice dell'edizione in uso: quella del manuale collegato, altrimenti la versione di studio (la prima). */
export function edizioneAttiva(manuale) {
  const i = manuale?.edizione;
  return Number.isInteger(i) && i >= 0 && i < MAPPA.edizioni.length ? i : 0;
}

/** Pagina del manuale per un oggetto con sez e/o cap (domanda d'esame o d'orale). */
export function paginaPer(obj, manuale) {
  const ed = MAPPA.edizioni[edizioneAttiva(manuale)];
  if (!ed || !obj) return null;
  const a = ed.ancore;
  const p = (obj.sez != null && a[obj.sez]) || (obj.cap != null && a[obj.cap]) || null;
  return Number.isInteger(p) && p > 0 ? p : null;
}

/** Riconosce l'edizione dal numero di pagine (e dalla dimensione). -1 se non la riconosce. */
export function riconosciEdizione(pagine, byte) {
  const esatta = MAPPA.edizioni.findIndex((e) => e.pagine === pagine && e.byte === byte);
  if (esatta >= 0) return esatta;
  return MAPPA.edizioni.findIndex((e) => e.pagine === pagine);
}
