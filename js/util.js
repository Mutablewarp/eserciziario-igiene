// Funzioni di servizio senza stato.

const MAPPA_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Testo sicuro da inserire in HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => MAPPA_ESC[c]);
}

/** Testo sicuro con gli a capo resi come <br>. */
export function testo(s) {
  return esc(s).replace(/\r?\n/g, '<br>');
}

/** Lettera dell'opzione: 0 → A, 1 → B… */
export function lettera(i) {
  return String.fromCharCode(65 + i);
}

/** Copia mescolata (Fisher–Yates). */
export function mescola(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Minuscolo e senza accenti, per la ricerca. */
export function normalizza(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Evidenzia con <mark> le occorrenze dei termini (già normalizzati) nel testo grezzo,
 * ignorando maiuscole e accenti. Restituisce HTML sicuro.
 */
export function evidenzia(grezzo, termini) {
  const s = String(grezzo ?? '');
  if (!termini.length) return esc(s);
  // Costruisce la versione normalizzata tenendo la corrispondenza degli indici.
  let norm = '';
  const mappa = [];
  for (let i = 0; i < s.length; i++) {
    const n = normalizza(s[i]);
    for (let k = 0; k < n.length; k++) { norm += n[k]; mappa.push(i); }
  }
  const segni = new Array(s.length).fill(false);
  for (const t of termini) {
    if (!t) continue;
    let da = 0;
    while (true) {
      const p = norm.indexOf(t, da);
      if (p < 0) break;
      for (let k = p; k < p + t.length; k++) segni[mappa[k]] = true;
      da = p + t.length;
    }
  }
  let out = '';
  let aperto = false;
  for (let i = 0; i < s.length; i++) {
    if (segni[i] && !aperto) { out += '<mark>'; aperto = true; }
    if (!segni[i] && aperto) { out += '</mark>'; aperto = false; }
    out += esc(s[i]);
  }
  if (aperto) out += '</mark>';
  return out;
}

/** Conto alla rovescia: mm:ss (o h:mm:ss). Arrotonda per eccesso. */
export function orologio(ms) {
  const neg = ms < 0;
  const tot = neg ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000);
  const h = Math.floor(tot / 3600);
  const m = Math.floor((tot % 3600) / 60);
  const s = tot % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return (neg ? '+' : '') + (h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`);
}

/** Durata leggibile: «18 min 32 s». */
export function durataTesto(ms) {
  const tot = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(tot / 3600);
  const m = Math.floor((tot % 3600) / 60);
  const s = tot % 60;
  if (h) return `${h} h ${m} min`;
  if (m) return s ? `${m} min ${s} s` : `${m} min`;
  return `${s} s`;
}

const fmtData = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDataOra = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtBreve = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
const fmtOra = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });

/** «2 dic, 13:15» (con l'anno solo se non è quello in corso). */
export function dataOraBreve(ts) {
  const d = new Date(ts);
  const giorno = d.getFullYear() === new Date().getFullYear() ? fmtBreve.format(d) : fmtData.format(d);
  return `${giorno}, ${fmtOra.format(d)}`;
}

export function data(ts) { return fmtData.format(new Date(ts)); }
export function dataOra(ts) { return fmtDataOra.format(new Date(ts)); }
export function dataBreve(ts) { return fmtBreve.format(new Date(ts)); }

/** Percentuale intera, o null se il denominatore è 0. */
export function perc(a, b) {
  return b > 0 ? Math.round((a / b) * 100) : null;
}

/** «1 domanda», «3 domande». */
export function plurale(n, uno, molti) {
  return `${n} ${n === 1 ? uno : molti}`;
}

/** Ripartizione di n posti secondo i pesi, con il metodo dei resti più alti (a parità vince l'ordine). */
export function ripartisci(n, pesi) {
  const somma = pesi.reduce((a, b) => a + b, 0);
  if (!somma) return pesi.map(() => 0);
  const quote = pesi.map((p) => (p * n) / somma);
  const base = quote.map(Math.floor);
  let resto = n - base.reduce((a, b) => a + b, 0);
  const ordine = quote.map((q, i) => ({ i, r: q - Math.floor(q) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; k < ordine.length && resto > 0; k++, resto--) base[ordine[k].i]++;
  return base;
}

/** Parametri della query string (?debug=1&durata=5). */
export const parametri = new URLSearchParams(location.search);
export const DEBUG = parametri.get('debug') === '1';
