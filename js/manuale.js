// Il manuale in PDF: collegamento (una volta sola, salvato in IndexedDB), riconoscimento dell'edizione,
// apertura nel visualizzatore alla pagina giusta.

import { MAPPA, paginaPer, riconosciEdizione, edizioneAttiva } from './dati.js';
import { archivio, salva } from './archivio.js';
import { salvaManuale, esisteManuale, cancellaManuale } from './deposito.js';
import { apriPdf, impostaDocumento, documentoManuale, apriVisore, chiudiDocumento } from './visore.js';
import { avviso, annuncia, etichettaManuale, conferma } from './ui.js';
import { esc } from './util.js';

const MB = 1024 * 1024;

export function manualeCollegato() {
  return archivio.stato.manuale;
}

export function nomeEdizione(meta = archivio.stato.manuale) {
  return MAPPA.edizioni[edizioneAttiva(meta)]?.nome ?? 'Versione di studio';
}

export function descriviManuale(meta = archivio.stato.manuale) {
  if (!meta) return '';
  const mb = (meta.byte / MB).toLocaleString('it-IT', { maximumFractionDigits: 1 });
  return `${meta.nome} · ${meta.pagine} pagine · ${mb} MB`;
}

/** Aggiorna il testo di tutti i pulsanti «Apri nel manuale» visibili (dopo collegamento o scollegamento). */
export function aggiornaBottoniManuale() {
  document.querySelectorAll('[data-apri-manuale]').forEach((b) => {
    const pagina = paginaPer({ sez: b.dataset.sez || null, cap: b.dataset.cap || null }, archivio.stato.manuale);
    const t = b.querySelector('.etichetta-manuale');
    if (t) t.textContent = etichettaManuale(b.dataset.testo, pagina);
  });
}

/**
 * Collega un file PDF: lo apre con PDF.js, riconosce l'edizione, lo salva in IndexedDB.
 * Restituisce true se il manuale è pronto da aprire.
 */
export async function collegaFile(file, stato = () => {}) {
  if (!file) return false;
  if (file.type && file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    stato('Questo file non è un PDF.');
    return false;
  }
  stato('Leggo il file…');
  let buffer;
  try {
    buffer = await file.arrayBuffer();
  } catch (e) {
    stato('Non riesco a leggere il file.');
    return false;
  }
  const testa = new TextDecoder('latin1').decode(new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength)));
  if (!testa.includes('%PDF')) {
    stato('Questo file non sembra un PDF.');
    return false;
  }
  stato('Apro il PDF…');
  let doc;
  try {
    doc = await apriPdf(buffer);
  } catch (e) {
    stato('Non riesco ad aprire questo PDF.');
    return false;
  }
  const pagine = doc.numPages;
  const idx = riconosciEdizione(pagine, file.size);
  const meta = {
    nome: file.name || 'manuale.pdf',
    byte: file.size,
    pagine,
    edizione: idx >= 0 ? idx : 0,
    riconosciuta: idx >= 0,
    data: Date.now(),
  };
  impostaDocumento(doc);
  stato('Salvo il manuale su questo dispositivo…');
  let salvato = true;
  try {
    await salvaManuale(buffer, meta);
    try { await navigator.storage?.persist?.(); } catch (e) { /* facoltativo */ }
  } catch (e) {
    salvato = false;
  }
  archivio.stato.manuale = { ...meta, soloSessione: !salvato };
  salva();
  aggiornaBottoniManuale();
  if (!salvato) {
    avviso('Non riesco a salvare il manuale su questo dispositivo: puoi usarlo finché la pagina resta aperta.', { durata: 7000 });
  } else if (!meta.riconosciuta) {
    avviso(`Non riconosco questa edizione (${pagine} pagine): uso i numeri di pagina della versione di studio.`, { durata: 8000 });
  } else {
    avviso(`Manuale collegato: ${nomeEdizione(meta)}.`);
  }
  annuncia('Manuale collegato.');
  stato('');
  return true;
}

export async function scollega() {
  try { await cancellaManuale(); } catch (e) { /* niente da cancellare */ }
  chiudiDocumento();
  archivio.stato.manuale = null;
  salva();
  aggiornaBottoniManuale();
}

/* ---------- Dialogo «Collega il tuo manuale» ---------- */
let dialogo = null;

function costruisciDialogo() {
  dialogo = document.createElement('dialog');
  dialogo.className = 'dialogo';
  dialogo.setAttribute('aria-labelledby', 'dm-titolo');
  dialogo.innerHTML = `
    <div class="dialogo-corpo">
      <h2 id="dm-titolo">Collega il tuo manuale</h2>
      <p id="dm-motivo"></p>
      <p>Scegli il PDF del manuale che hai sul dispositivo. <strong>Il file resta qui, salvato nel browser (IndexedDB): non viene caricato da nessuna parte.</strong> Lo colleghi una volta sola.</p>
      <p class="piccolo muto" id="dm-stato" role="status" aria-live="polite"></p>
    </div>
    <div class="dialogo-azioni">
      <button type="button" class="bottone" data-dm="annulla">Annulla</button>
      <label class="bottone primario scegli-file">Scegli il PDF<input type="file" accept="application/pdf,.pdf" class="sr" id="dm-file"></label>
    </div>`;
  document.body.appendChild(dialogo);
  dialogo.querySelector('[data-dm="annulla"]').addEventListener('click', () => dialogo.close('no'));
}

/** Mostra il dialogo e restituisce true se alla fine il manuale è collegato. */
export function chiediManuale(motivo = '') {
  if (!dialogo) costruisciDialogo();
  const input = dialogo.querySelector('#dm-file');
  const st = dialogo.querySelector('#dm-stato');
  dialogo.querySelector('#dm-motivo').textContent = motivo;
  dialogo.querySelector('#dm-motivo').hidden = !motivo;
  st.textContent = '';
  input.value = '';
  return new Promise((risolvi) => {
    let fatto = false;
    const alCambio = async () => {
      const file = input.files?.[0];
      if (!file) return;
      input.disabled = true;
      const ok = await collegaFile(file, (t) => { st.textContent = t; });
      input.disabled = false;
      if (ok) { fatto = true; dialogo.close('si'); }
    };
    const allaChiusura = () => {
      input.removeEventListener('change', alCambio);
      dialogo.removeEventListener('close', allaChiusura);
      risolvi(fatto);
    };
    input.addEventListener('change', alCambio);
    dialogo.addEventListener('close', allaChiusura);
    dialogo.showModal();
    dialogo.querySelector('[data-dm="annulla"]').focus();
  });
}

/** Apre il manuale alla pagina di un riferimento {sez, cap}. Chiede di collegarlo se serve. */
export async function apriManuale(rif, { titolo } = {}) {
  let doc = null;
  if (archivio.stato.manuale) {
    try { doc = await documentoManuale(); } catch (e) { doc = null; }
    if (!doc) {
      archivio.stato.manuale = null;
      salva();
      aggiornaBottoniManuale();
      const ok = await chiediManuale('Il manuale non è più salvato su questo dispositivo: collegalo di nuovo.');
      if (!ok) return;
      doc = await documentoManuale();
    }
  } else {
    const ok = await chiediManuale();
    if (!ok) return;
    doc = await documentoManuale();
  }
  if (!doc) return;
  const pagina = paginaPer(rif, archivio.stato.manuale) || 1;
  apriVisore(pagina, { titolo: titolo || `Manuale · pag. ${pagina}` });
}

/** Ascolta i clic su tutti i pulsanti «Apri nel manuale» del sito. */
export function inizializzaManuale() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-apri-manuale]');
    if (!b) return;
    e.preventDefault();
    apriManuale({ sez: b.dataset.sez || null, cap: b.dataset.cap || null }, { titolo: b.dataset.testo || undefined });
  });
  // All'avvio: se il manuale risulta collegato ma il file non c'è più (memoria liberata dal sistema), lo si dice.
  if (archivio.stato.manuale?.soloSessione) {
    archivio.stato.manuale = null;
    salva();
  } else if (archivio.stato.manuale) {
    esisteManuale().then((c) => {
      if (!c) {
        archivio.stato.manuale = null;
        salva();
        aggiornaBottoniManuale();
      }
    });
  }
}

/* ---------- Riquadro per la pagina Info ---------- */
export function htmlRiquadroManuale() {
  const m = archivio.stato.manuale;
  return `
    <div id="riquadro-manuale">
      ${m ? `
        <p><strong>Collegato:</strong> ${esc(descriviManuale(m))}</p>
        <p class="muto">Edizione: ${esc(nomeEdizione(m))}${m.riconosciuta ? '' : ' (edizione non riconosciuta: uso i numeri di pagina della versione di studio)'}.</p>`
      : '<p class="muto">Nessun manuale collegato. Senza manuale vedi lo stesso il capitolo e la pagina di ogni domanda.</p>'}
      <p class="piccolo">Il PDF resta su questo dispositivo, salvato nel browser (IndexedDB): <strong>non viene caricato da nessuna parte</strong>. Edizioni riconosciute: ${MAPPA.edizioni.map((e) => `${esc(e.nome)} (${e.pagine} pagine)`).join('; ') || '—'}.</p>
      <div class="fila-bottoni">
        <label class="bottone primario scegli-file">${m ? 'Collega un altro PDF' : 'Collega il tuo manuale (PDF)'}<input type="file" accept="application/pdf,.pdf" class="sr" id="info-file"></label>
        ${m ? '<button type="button" class="bottone" data-azione="apri-manuale">Apri il manuale</button><button type="button" class="bottone leggero" data-azione="scollega">Scollega</button>' : ''}
      </div>
      <p class="piccolo muto" id="info-stato-manuale" role="status" aria-live="polite"></p>
    </div>`;
}

export function montaRiquadroManuale(root, api) {
  const area = root.querySelector('#riquadro-manuale');
  if (!area) return;
  const ridisegna = () => {
    area.outerHTML = htmlRiquadroManuale();
    montaRiquadroManuale(root, api);
  };
  area.querySelector('#info-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const st = area.querySelector('#info-stato-manuale');
    const ok = await collegaFile(file, (t) => { st.textContent = t; });
    if (ok) ridisegna();
  }, { signal: api.signal });
  area.querySelector('[data-azione="apri-manuale"]')?.addEventListener('click', async () => {
    const doc = await documentoManuale();
    if (doc) apriVisore(1, { titolo: 'Manuale', etichettaChiudi: 'Chiudi' });
    else ridisegna();
  }, { signal: api.signal });
  area.querySelector('[data-azione="scollega"]')?.addEventListener('click', async () => {
    const ok = await conferma({
      titolo: 'Scollegare il manuale?',
      testo: 'Il PDF viene tolto dalla memoria del browser. Il file originale sul tuo dispositivo non viene toccato.',
      si: 'Scollega', no: 'Annulla',
    });
    if (!ok) return;
    await scollega();
    ridisegna();
  }, { signal: api.signal });
}
