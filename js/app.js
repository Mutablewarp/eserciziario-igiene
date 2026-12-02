// Avvio, instradamento con hash (#/home, #/esercizio…), tema, tastiera, service worker.

import { DB, caricaDati, caricaOrale, caricaMappa } from './dati.js';
import { archivio, carica, salva } from './archivio.js';
import { DEBUG } from './util.js';
import { avviso, annuncia } from './ui.js';
import { vistaImpostazione, vistaSessione, vistaRiepilogo } from './esercizio.js';
import {
  vistaImpostaSimulazione, vistaProvaSimulazione, vistaRegoleEsame, vistaProvaEsame, vistaRisultato,
  controllaScadenzaEsame, sospendiSimulazione, alCaricamento, battito, accorcia, provaInCorso,
} from './prove.js';
import { vistaHome, vistaProgressi, vistaElenco, vistaInfo } from './pagine.js';
import { vistaOraleScelta, vistaOraleDomanda, vistaOraleFine } from './orale.js';
import { inizializzaManuale } from './manuale.js';

const vista = document.getElementById('vista');
let corrente = null;
let primoDisegno = true;

/* ---------- Tema ---------- */
const scuroSistema = window.matchMedia('(prefers-color-scheme: dark)');

function temaEffettivo() {
  const t = archivio.stato.tema;
  if (t === 'chiaro' || t === 'scuro') return t;
  return scuroSistema.matches ? 'scuro' : 'chiaro';
}

const ICONA_LUNA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const ICONA_SOLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

function applicaTema() {
  const t = archivio.stato.tema;
  const html = document.documentElement;
  if (t === 'chiaro' || t === 'scuro') html.setAttribute('data-tema', t);
  else html.removeAttribute('data-tema');
  const eff = temaEffettivo();
  const b = document.getElementById('cambia-tema');
  if (b) {
    b.innerHTML = eff === 'scuro' ? ICONA_SOLE : ICONA_LUNA;
    b.setAttribute('aria-label', eff === 'scuro' ? 'Passa al tema chiaro' : 'Passa al tema scuro');
    b.title = b.getAttribute('aria-label');
  }
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((m) => {
    const scuro = t === 'scuro' || (t !== 'chiaro' && m.media.includes('dark'));
    m.setAttribute('content', (t === 'chiaro' || t === 'scuro') ? (t === 'scuro' ? '#151412' : '#F4F1EA') : (scuro ? '#151412' : '#F4F1EA'));
  });
}

export function impostaTema(t) {
  archivio.stato.tema = t === 'chiaro' || t === 'scuro' ? t : 'auto';
  salva();
  applicaTema();
}

/* ---------- Instradamento ---------- */
const ROTTE = [
  [/^\/(home)?$/, () => vistaHome()],
  [/^\/esercizio$/, () => vistaImpostazione()],
  [/^\/esercizio\/domanda$/, () => vistaSessione()],
  [/^\/esercizio\/fine$/, () => vistaRiepilogo()],
  [/^\/simulazione$/, () => vistaImpostaSimulazione()],
  [/^\/simulazione\/prova$/, () => vistaProvaSimulazione()],
  [/^\/esame$/, () => vistaRegoleEsame()],
  [/^\/esame\/prova$/, () => vistaProvaEsame()],
  [/^\/risultato\/(\d+)$/, (m) => vistaRisultato(m[1])],
  [/^\/orale$/, () => vistaOraleScelta()],
  [/^\/orale\/domanda$/, () => vistaOraleDomanda()],
  [/^\/orale\/fine$/, () => vistaOraleFine()],
  [/^\/progressi$/, () => vistaProgressi()],
  [/^\/elenco$/, () => vistaElenco()],
  [/^\/info$/, () => vistaInfo({ impostaTema })],
];

function percorso() {
  const h = location.hash || '#/home';
  if (!h.startsWith('#/')) return null;
  return h.slice(1).split('?')[0];
}

export function naviga(p, sostituisci = false) {
  const nuovo = `#${p}`;
  if (location.hash === nuovo) { disegna(); return; }
  if (sostituisci) {
    history.replaceState(history.state, '', nuovo);
    disegna();
  } else {
    location.hash = nuovo;
  }
}

function aggiornaNav(sezione) {
  document.querySelectorAll('[data-rotta]').forEach((a) => {
    if (a.dataset.rotta === sezione) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function disegna() {
  const p = percorso();
  if (p === null) return;
  for (const [re, fn] of ROTTE) {
    const m = p.match(re);
    if (m) { mostra(fn(m)); return; }
  }
  naviga('/home', true);
}

function mostra(v) {
  if (v.redirect) { naviga(v.redirect, true); return; }
  corrente?.ctrl.abort();
  const ctrl = new AbortController();
  corrente = { ctrl, tasti: null };
  document.title = v.titolo ? `${v.titolo} · Eserciziario` : 'Eserciziario · Igiene, Medicina del Lavoro e Statistica';
  document.body.classList.toggle('immersivo', !!v.immersivo);
  vista.className = `pagina ${v.classe || ''}`;
  vista.innerHTML = v.html;
  vista.classList.remove('vista-entra');
  void vista.offsetWidth;
  vista.classList.add('vista-entra');
  aggiornaNav(v.sezione);
  const api = {
    signal: ctrl.signal,
    naviga,
    ridisegna: disegna,
    tasti(fn) { corrente.tasti = fn; },
  };
  try {
    v.monta?.(vista, api);
  } catch (err) {
    console.error(err);
    avviso('Qualcosa non ha funzionato in questa pagina.');
  }
  window.scrollTo(0, 0);
  if (!primoDisegno) {
    const f = vista.querySelector('[data-fuoco]') || vista.querySelector('h1') || vista.querySelector('h2');
    if (f) {
      if (!f.hasAttribute('tabindex')) f.setAttribute('tabindex', '-1');
      f.focus({ preventScroll: true });
    }
  }
  primoDisegno = false;
}

/* ---------- Tastiera ---------- */
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const t = e.target;
  if (t instanceof Element && t.closest('input, textarea, select, [contenteditable="true"]')) return;
  corrente?.tasti?.(e);
});

/* ---------- Controlli periodici ---------- */
function controlloGlobale() {
  const ris = controllaScadenzaEsame();
  if (ris) {
    const suEsame = percorso() === '/esame/prova';
    if (suEsame) {
      naviga(`/risultato/${ris.id}`, true);
      avviso('Tempo scaduto: la prova è stata consegnata da sola.', { durata: 6000 });
    } else {
      avviso('Tempo dell\'esame scaduto: la prova è stata consegnata da sola.', {
        durata: 10000,
        azione: { testo: 'Vedi', fn: () => naviga(`/risultato/${ris.id}`) },
      });
    }
    annuncia('Tempo dell\'esame scaduto: la prova è stata consegnata da sola.', true);
  }
  battito();
}

/* ---------- Service worker ---------- */
function registraSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const avevaControllo = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline non disponibile */ });
  let avvisato = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!avevaControllo || avvisato) return;
    avvisato = true;
    avviso('È disponibile una versione aggiornata.', {
      durata: 0,
      azione: { testo: 'Ricarica', fn: () => location.reload() },
    });
  });
}

/* ---------- Debug (?debug=1) ---------- */
function attivaDebug() {
  document.getElementById('debug-badge').hidden = false;
  window.eserciziario = {
    /** Lascia solo «secondi» secondi alla prova in corso (esame per primo, altrimenti simulazione). */
    accorcia(secondi, tipo) { return accorcia(secondi, tipo); },
    stato() { return JSON.parse(JSON.stringify(archivio.stato)); },
    provaInCorso(tipo) { return provaInCorso(tipo); },
    dati: DB,
  };
}

/* ---------- Avvio ---------- */
async function avvia() {
  carica();
  applicaTema();
  scuroSistema.addEventListener?.('change', applicaTema);
  document.getElementById('cambia-tema').addEventListener('click', () => {
    impostaTema(temaEffettivo() === 'scuro' ? 'chiaro' : 'scuro');
    if (percorso() === '/info') disegna();
  });
  document.querySelector('[data-salta]').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('contenuto').focus();
  });

  try {
    await Promise.all([caricaDati(), caricaMappa()]);
    await caricaOrale();
  } catch (err) {
    console.error(err);
    vista.innerHTML = `<div class="carta errore-dati">
      <h1>Non riesco a caricare le domande</h1>
      <p>Controlla la connessione e ricarica la pagina. Se il problema resta, il file <code>data/domande.json</code> potrebbe essere danneggiato.</p>
      <button type="button" class="bottone primario" onclick="location.reload()">Ricarica</button>
    </div>`;
    return;
  }

  alCaricamento();
  inizializzaManuale();
  if (DEBUG) attivaDebug();
  // Ogni modifica è già salvata al momento: uscendo dalla pagina si mette solo in pausa la simulazione.
  // (Registrato prima del primo disegno, così scatta prima degli ascoltatori delle viste.)
  const sospendi = () => { sospendiSimulazione(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sospendi(); });
  window.addEventListener('pagehide', sospendi);
  window.addEventListener('hashchange', disegna);
  // Se l'esame è scaduto mentre la pagina era chiusa, lo si consegna subito.
  controlloGlobale();
  disegna();
  setInterval(controlloGlobale, 1000);

  registraSW();
}

avvia();
