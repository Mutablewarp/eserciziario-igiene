// Pezzi d'interfaccia condivisi: icone, opzioni, scheda spiegazione, dialoghi, annunci.

import { esc, testo, lettera } from './util.js';
import { DB, classeMateria, nomeMateria, paginaPer } from './dati.js';
import { archivio } from './archivio.js';

/* ---------- Icone (SVG in linea, tratto = currentColor) ---------- */
const P = {
  avanti: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  indietro: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  stella: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  stellaPiena: '<path fill="currentColor" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  bandiera: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>',
  spunta: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  croce: '<path d="M6 6l12 12M18 6L6 18"/>',
  pausa: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  orologio: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2h5"/>',
  libro: '<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z"/><path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>',
  lampadina: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.5 1.1-2.1A6 6 0 0 0 12 3z"/>',
  attenzione: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.01"/>',
  persone: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  calcolo: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11.5h.01M12 11.5h.01M16 11.5h.01M8 15.5h.01M12 15.5h.01M16 15.5h.01"/>',
  segnalibro: '<path d="M6 3h12v18l-6-4.5L6 21z"/>',
  domanda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.9-.9 1.5v.6M12 16.8v.01"/>',
  occhio: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  ripeti: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5"/>',
  invia: '<path d="M4 12 20 4l-6 16-2.6-6.4z"/><path d="M11.4 13.6 20 4"/>',
  sole: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  luna: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  griglia: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  matita: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  documento: '<path d="M6 3h9l4 4v14H6z"/><path d="M14.5 3v4.5H19M9 12h7M9 16h7"/>',
  cestino: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  microfono: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
  fumetto: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
};

export function icona(nome, classe = '') {
  return `<svg class="${classe}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[nome] || ''}</svg>`;
}

/* ---------- Materia e capitolo ---------- */
export function chip(idMateria, testoAlternativo) {
  return `<span class="chip ${classeMateria(idMateria)}"><span class="pallino" aria-hidden="true"></span>${esc(testoAlternativo ?? nomeMateria(idMateria))}</span>`;
}

export function metaDomanda(q, { id = true, capitolo = true, fonte = true } = {}) {
  const cap = DB.capitoloPerId.get(q._cap);
  return `<div class="meta-domanda">
    ${chip(q._materia)}
    ${capitolo && cap ? `<span class="cap" title="${esc(cap.titolo)}">${esc(cap.codice)} · ${esc(abbrevia(cap.titolo, 60))}</span>` : ''}
    ${fonte ? etichettaFonte(q) : ''}
    ${id ? `<span class="id">${esc(q.id)}</span>` : ''}
  </div>`;
}

/** Etichetta discreta sulla provenienza: «Dai compiti» oppure «Allenamento». */
export function etichettaFonte(q) {
  return q._allenamento
    ? '<span class="tag-fonte allenamento" title="Scritta sul modello dei compiti, non presa da un compito">Allenamento</span>'
    : '<span class="tag-fonte" title="Presa da un compito degli anni precedenti">Dai compiti</span>';
}

/* ---------- Manuale ---------- */
/** Testo del pulsante «Sul manuale», secondo che il PDF sia collegato o no. */
export function etichettaManuale(testoManuale, pagina) {
  const collegato = !!archivio.stato.manuale;
  if (collegato) return pagina ? `Apri nel manuale · pag. ${pagina}` : 'Apri il manuale';
  const base = testoManuale ? String(testoManuale) : 'Manuale';
  return pagina ? `${base}, pag. ${pagina} (collega il manuale per aprirlo)` : `${base} (collega il manuale per aprirlo)`;
}

/** Pulsante che apre il visualizzatore alla pagina giusta (la pagina si calcola al momento, secondo l'edizione). */
export function bottoneManuale(obj, testoManuale) {
  const pagina = paginaPer(obj, archivio.stato.manuale);
  return `<button type="button" class="bottone bottone-manuale" data-apri-manuale
    data-sez="${esc(obj.sez ?? '')}" data-cap="${esc(obj.cap ?? '')}" data-testo="${esc(testoManuale ?? '')}">
    ${icona('libro')}<span class="etichetta-manuale">${esc(etichettaManuale(testoManuale, pagina))}</span>
  </button>`;
}

export function abbrevia(s, n) {
  s = String(s ?? '');
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

/* ---------- Opzioni ---------- */
/**
 * modo: 'domanda' (si può scegliere), 'corretta' (dopo la risposta in esercizio), 'statica' (revisione).
 */
export function opzioniHTML(q, { modo = 'domanda', scelta = null, etichettaId = '' } = {}) {
  const corretta = modo !== 'domanda';
  const tabAttivo = scelta !== null && scelta !== undefined ? scelta : 0;
  const voci = q.o.map((o, i) => {
    let cls = 'opzione';
    let esito = '';
    if (corretta) {
      if (i === q.r) {
        cls += ' giusta';
        esito = scelta === i ? '✓ Giusta: la tua risposta' : '✓ Risposta giusta';
      } else if (i === scelta) {
        cls += ' sbagliata';
        esito = '✗ Sbagliata: la tua risposta';
      } else {
        cls += ' spenta';
      }
    }
    const scelto = scelta === i;
    const interno = `<span class="lettera">${lettera(i)}</span><span class="corpo"><span class="testo-opz">${testo(o)}</span>${esito ? `<span class="esito-opz">${esito}</span>` : ''}</span>`;
    if (modo === 'statica') {
      return `<li class="${cls}">${interno}</li>`;
    }
    return `<button type="button" role="radio" class="${cls}" data-i="${i}" aria-checked="${scelto}" tabindex="${i === tabAttivo ? 0 : -1}"${corretta ? ' aria-disabled="true"' : ''}>${interno}</button>`;
  }).join('');
  if (modo === 'statica') {
    return `<ul class="opzioni statiche" aria-label="Opzioni">${voci}</ul>`;
  }
  return `<div class="opzioni" role="radiogroup" aria-labelledby="${esc(etichettaId)}" data-qid="${esc(q.id)}">${voci}</div>`;
}

/** Corregge sul posto un gruppo di opzioni già disegnato (esercizio), senza perdere il fuoco. */
export function correggiOpzioni(gruppo, q, scelta) {
  gruppo.querySelectorAll('[role="radio"]').forEach((b) => {
    const i = Number(b.dataset.i);
    b.setAttribute('aria-disabled', 'true');
    b.setAttribute('aria-checked', String(i === scelta));
    b.tabIndex = i === scelta ? 0 : -1;
    let esito = '';
    if (i === q.r) {
      b.classList.add('giusta', 'appena');
      esito = scelta === i ? '✓ Giusta: la tua risposta' : '✓ Risposta giusta';
    } else if (i === scelta) {
      b.classList.add('sbagliata', 'appena');
      esito = '✗ Sbagliata: la tua risposta';
    } else {
      b.classList.add('spenta');
    }
    if (esito) {
      const s = document.createElement('span');
      s.className = 'esito-opz';
      s.textContent = esito;
      b.querySelector('.corpo').appendChild(s);
    }
  });
}

/** Aggiorna lo stato «scelta» di un gruppo di opzioni (simulazione, esame). */
export function segnaScelta(gruppo, scelta) {
  gruppo.querySelectorAll('[role="radio"]').forEach((b) => {
    const i = Number(b.dataset.i);
    b.setAttribute('aria-checked', String(i === scelta));
    b.tabIndex = i === (scelta ?? 0) ? 0 : -1;
  });
}

/**
 * Frecce dentro un gruppo di opzioni (pattern radiogroup).
 * assi: 'verticale' (solo su/giù) oppure 'entrambi'. Se seleziona è dato, la freccia seleziona anche.
 */
export function frecceRadio(e, { assi = 'verticale', seleziona = null } = {}) {
  const corrente = document.activeElement;
  if (!corrente || corrente.getAttribute('role') !== 'radio') return false;
  const gruppo = corrente.closest('[role="radiogroup"]');
  if (!gruppo) return false;
  const voci = [...gruppo.querySelectorAll('[role="radio"]')];
  const i = voci.indexOf(corrente);
  const n = voci.length;
  let j = null;
  const avanti = assi === 'entrambi' ? ['ArrowDown', 'ArrowRight'] : ['ArrowDown'];
  const indietro = assi === 'entrambi' ? ['ArrowUp', 'ArrowLeft'] : ['ArrowUp'];
  if (avanti.includes(e.key)) j = (i + 1) % n;
  else if (indietro.includes(e.key)) j = (i - 1 + n) % n;
  else if (e.key === 'Home') j = 0;
  else if (e.key === 'End') j = n - 1;
  if (j === null) return false;
  e.preventDefault();
  voci.forEach((v, k) => { v.tabIndex = k === j ? 0 : -1; });
  voci[j].focus();
  if (seleziona) seleziona(j, gruppo);
  return true;
}

/** Indice dell'opzione da un tasto: 1–9 oppure A–Z. Restituisce null se il tasto non c'entra. */
export function indiceDaTasto(key, nOpzioni) {
  if (/^[1-9]$/.test(key)) {
    const i = Number(key) - 1;
    return i < nOpzioni ? i : null;
  }
  if (/^[a-zA-Z]$/.test(key)) {
    const i = key.toUpperCase().charCodeAt(0) - 65;
    return i < nOpzioni ? i : null;
  }
  return null;
}

/* ---------- Scheda spiegazione ---------- */
function righeCalcolo(c) {
  const righe = Array.isArray(c) ? c : String(c).split(/\r?\n/);
  return righe.map((r) => String(r).replace(/^\s*\d+\s*[.)]\s*/, '').trim()).filter(Boolean);
}

/** La scheda completa, sempre nello stesso ordine. */
export function schedaHTML(q, scelta = null) {
  const parti = [];
  const r = q.r;

  parti.push(`<div role="group" class="blocco blocco-giusta" aria-label="Risposta giusta">
    <div class="etichetta">${icona('spunta')}Risposta giusta</div>
    <div class="risposta-giusta"><span class="lettera">${lettera(r)}</span><span>${testo(q.o[r])}</span></div>
  </div>`);

  if (q.perche) {
    parti.push(`<div role="group" class="blocco" aria-label="Perché è giusta">
      <div class="etichetta">${icona('domanda')}Perché è giusta</div>
      <p class="testo">${testo(q.perche)}</p>
    </div>`);
  }

  const altre = q.o.map((o, i) => ({ i, o, spieg: q.altre?.[i] }))
    .filter((x) => x.i !== r && x.spieg != null && String(x.spieg).trim() !== '');
  if (altre.length) {
    parti.push(`<details class="blocco blocco-altre">
      <summary><span class="etichetta">${icona('croce')}Perché le altre no</span>${icona('chevron', 'chevron')}</summary>
      <ul class="lista-altre">
        ${altre.map((x) => `<li><span class="lettera" aria-hidden="true">${lettera(x.i)}</span><div><span class="opz-testo"><span class="sr">Opzione ${lettera(x.i)}: </span>${testo(x.o)}</span><span class="muto">${testo(x.spieg)}</span></div></li>`).join('')}
      </ul>
    </details>`);
  }

  if (q.semplice) {
    parti.push(`<div role="group" class="blocco-semplice" aria-label="Spiegato semplice">
      <div class="etichetta">${icona('lampadina')}Spiegato semplice</div>
      <p class="testo">${testo(q.semplice)}</p>
    </div>`);
  }

  if (q.calcolo && righeCalcolo(q.calcolo).length) {
    parti.push(`<div role="group" class="blocco blocco-calcolo" aria-label="Il calcolo, passo per passo">
      <div class="etichetta">${icona('calcolo')}Il calcolo, passo per passo</div>
      <ol>${righeCalcolo(q.calcolo).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    </div>`);
  }

  if (q.ricorda) {
    parti.push(`<div role="group" class="blocco blocco-ricorda" aria-label="Da ricordare">
      <div class="etichetta">${icona('segnalibro')}Da ricordare</div>
      <p class="frase"><span>${testo(q.ricorda)}</span></p>
    </div>`);
  }

  const cap = DB.capitoloPerId.get(q._cap);
  if (q.manuale || cap) {
    const rif = { sez: q.sez, cap: q.cap };
    parti.push(`<div role="group" class="blocco blocco-manuale" aria-label="Sul manuale">
      <div class="etichetta">${icona('libro')}Sul manuale</div>
      <div class="testo">
        ${q.manuale ? `<span>${testo(q.manuale)}</span>` : ''}
        ${cap ? `<span class="muto piccolo">${esc(cap.codice)} · ${esc(cap.titolo)}</span>` : ''}
        ${paginaPer(rif, archivio.stato.manuale) ? bottoneManuale(rif, q.manuale || (cap ? `Cap. ${cap.codice}` : '')) : ''}
        ${q.fonte ? `<span class="fonte">${q._allenamento ? 'Domanda d\'allenamento, scritta sul modello dei compiti' : `Dai compiti · ${esc(q.fonte)}`}</span>` : ''}
      </div>
    </div>`);
  }

  const ss = q.segno_studenti;
  if (ss && Number.isInteger(ss.indice) && ss.indice !== r && ss.indice >= 0 && ss.indice < q.o.length) {
    parti.push(`<div role="group" class="blocco blocco-studenti" aria-label="Gli studenti avevano segnato">
      <div class="etichetta">${icona('persone')}Gli studenti avevano segnato…</div>
      <p class="testo"><strong>${lettera(ss.indice)}</strong> («${testo(q.o[ss.indice])}»), ma la risposta giusta è <strong>${lettera(r)}</strong>.</p>
      ${ss.nota ? `<p class="testo muto">${testo(ss.nota)}</p>` : ''}
    </div>`);
  }

  if (q.dubbia) {
    parti.push(`<div role="group" class="blocco blocco-ambigua" aria-label="Attenzione, domanda ambigua">
      <div class="etichetta">${icona('attenzione')}Attenzione, domanda ambigua</div>
      <p class="testo">${q.nota_dubbia ? testo(q.nota_dubbia) : 'Questa domanda è formulata in modo ambiguo: controlla l\'argomento sul manuale.'}</p>
    </div>`);
  }

  return `<div class="scheda">${parti.join('')}</div>`;
}

/* ---------- Barre ---------- */
export function barra(percentuale, { classe = '', etichetta = '' } = {}) {
  const p = Math.max(0, Math.min(100, percentuale ?? 0));
  return `<div class="barra ${classe}" role="img" aria-label="${esc(etichetta || `${Math.round(p)}%`)}"><span style="width:${p}%"></span></div>`;
}

/* ---------- Annunci per lettori di schermo ---------- */
let timerAnnuncio = 0;
export function annuncia(msg, urgente = false) {
  const el = document.getElementById(urgente ? 'annunci-urgenti' : 'annunci');
  if (!el) return;
  el.textContent = '';
  clearTimeout(timerAnnuncio);
  timerAnnuncio = setTimeout(() => { el.textContent = msg; }, 60);
}

/* ---------- Avvisi a comparsa ---------- */
export function avviso(msg, { azione = null, durata = 4500 } = {}) {
  const zona = document.getElementById('avvisi');
  if (!zona) return;
  const el = document.createElement('div');
  el.className = 'avviso';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>`;
  if (azione) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = azione.testo;
    b.addEventListener('click', () => { el.remove(); azione.fn(); });
    el.appendChild(b);
  }
  zona.appendChild(el);
  if (durata) setTimeout(() => el.remove(), durata);
}

/* ---------- Dialogo di conferma ---------- */
export function conferma({ titolo, testo: t, si = 'Conferma', no = 'Annulla' }) {
  const d = document.getElementById('dialogo');
  if (!d || typeof d.showModal !== 'function') {
    return Promise.resolve(window.confirm(`${titolo}\n\n${t}`));
  }
  d.querySelector('#dialogo-titolo').textContent = titolo;
  d.querySelector('#dialogo-testo').textContent = t;
  d.querySelector('#dialogo-si').textContent = si;
  d.querySelector('#dialogo-no').textContent = no;
  d.returnValue = '';
  return new Promise((risolvi) => {
    const chiudi = () => {
      d.removeEventListener('close', chiudi);
      risolvi(d.returnValue === 'si');
    };
    d.addEventListener('close', chiudi);
    d.showModal();
    d.querySelector('#dialogo-no').focus();
  });
}

export function dialogoAperto() {
  return !!document.getElementById('dialogo')?.open;
}
