// Visualizzatore PDF interno, basato su PDF.js (copiato in vendor/pdfjs, nessuna CDN).
// Disegna una pagina alla volta su canvas, nitida sugli schermi ad alta densità.
// La libreria si carica solo la prima volta che serve.

import { leggiManuale } from './deposito.js';
import { icona } from './ui.js';

let libreria = null;
let documento = null;

/** Carica PDF.js su richiesta (import dinamico, percorsi relativi). */
export async function caricaLibreria() {
  if (!libreria) {
    libreria = await import('../vendor/pdfjs/pdf.mjs');
    libreria.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.mjs', import.meta.url).href;
  }
  return libreria;
}

/** Apre un PDF da un ArrayBuffer (ne passa una copia: PDF.js la trasferisce al worker). */
export async function apriPdf(buffer) {
  const lib = await caricaLibreria();
  return lib.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    isEvalSupported: false,
    enableXfa: false,
  }).promise;
}

export function impostaDocumento(doc) {
  if (documento && documento !== doc) documento.destroy?.();
  documento = doc;
}

export function chiudiDocumento() {
  if (documento) documento.destroy?.();
  documento = null;
}

/** Il documento del manuale collegato, letto da IndexedDB se serve. null se non c'è. */
export async function documentoManuale() {
  if (documento) return documento;
  const rec = await leggiManuale();
  if (!rec) return null;
  documento = await apriPdf(rec.buffer);
  return documento;
}

/* ---------- Interfaccia ---------- */
const ZOOM = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 2.5, 3];
const AREA_MASSIMA = 16_000_000; // pixel del canvas: oltre, i telefoni rifiutano di disegnare

let el = null;
let stato = { pagina: 1, zoom: 1, totale: 0, compito: null, sequenza: 0, daPop: false };

function costruisci() {
  el = document.createElement('dialog');
  el.className = 'visore';
  el.setAttribute('aria-labelledby', 'v-titolo');
  el.innerHTML = `
    <header class="v-testa">
      <button type="button" class="bottone v-chiudi" data-v="chiudi">${icona('indietro')}<span class="v-chiudi-testo">Torna alla domanda</span></button>
      <h2 class="v-titolo" id="v-titolo">Manuale</h2>
      <div class="v-zoom" role="group" aria-label="Zoom">
        <button type="button" class="bottone-icona" data-v="meno" aria-label="Riduci">−</button>
        <button type="button" class="v-perc" data-v="adatta" aria-label="Adatta alla larghezza" title="Adatta alla larghezza">100%</button>
        <button type="button" class="bottone-icona" data-v="piu" aria-label="Ingrandisci">+</button>
      </div>
    </header>
    <div class="v-foglio" id="v-foglio" tabindex="0" aria-label="Pagina del manuale">
      <div class="v-pagina"><canvas id="v-canvas" role="img" aria-label="Pagina del manuale"></canvas></div>
      <p class="v-stato" id="v-stato" role="status"></p>
    </div>
    <footer class="v-piede">
      <button type="button" class="bottone-icona" data-v="prec" aria-label="Pagina precedente">${icona('indietro')}</button>
      <form class="v-vai" id="v-vai">
        <label for="v-num">Pagina</label>
        <input type="number" id="v-num" inputmode="numeric" min="1" step="1" enterkeyhint="go">
        <span class="v-di" id="v-di">di —</span>
        <button type="submit" class="bottone">Vai</button>
      </form>
      <button type="button" class="bottone-icona" data-v="succ" aria-label="Pagina successiva">${icona('avanti')}</button>
    </footer>`;
  document.body.appendChild(el);

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    const a = b.dataset.v;
    if (a === 'chiudi') chiudi();
    else if (a === 'prec') vaiA(stato.pagina - 1);
    else if (a === 'succ') vaiA(stato.pagina + 1);
    else if (a === 'piu') cambiaZoom(1);
    else if (a === 'meno') cambiaZoom(-1);
    else if (a === 'adatta') { stato.zoom = 1; disegna(); }
  });
  el.querySelector('#v-vai').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = Number(el.querySelector('#v-num').value);
    if (Number.isFinite(n)) vaiA(Math.round(n));
  });
  el.addEventListener('cancel', (e) => { e.preventDefault(); chiudi(); });
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); vaiA(stato.pagina + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); vaiA(stato.pagina - 1); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); cambiaZoom(1); }
    else if (e.key === '-') { e.preventDefault(); cambiaZoom(-1); }
  });

  // Scorrimento orizzontale col dito per cambiare pagina (solo se la pagina non è ingrandita).
  const foglio = el.querySelector('#v-foglio');
  let x0 = null; let y0 = 0;
  foglio.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || stato.zoom > 1) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  foglio.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50) vaiA(stato.pagina + (dx < 0 ? 1 : -1));
  });

  let rit = 0;
  window.addEventListener('resize', () => {
    if (!el.open) return;
    clearTimeout(rit);
    rit = setTimeout(disegna, 150);
  });
  window.addEventListener('popstate', () => {
    if (el.open) { stato.daPop = true; chiudi(); }
  });
}

function cambiaZoom(verso) {
  let i = ZOOM.findIndex((z) => Math.abs(z - stato.zoom) < 0.001);
  if (i < 0) i = ZOOM.indexOf(1);
  const j = Math.min(ZOOM.length - 1, Math.max(0, i + verso));
  if (j === i) return;
  stato.zoom = ZOOM[j];
  disegna();
}

function vaiA(n) {
  if (!stato.totale) return;
  const p = Math.min(stato.totale, Math.max(1, n));
  if (p === stato.pagina) { el.querySelector('#v-num').value = String(p); return; }
  stato.pagina = p;
  el.querySelector('#v-foglio').scrollTo({ top: 0, left: 0 });
  disegna();
}

async function disegna() {
  if (!documento || !el?.open) return;
  const seq = ++stato.sequenza;
  const msg = el.querySelector('#v-stato');
  const canvas = el.querySelector('#v-canvas');
  const foglio = el.querySelector('#v-foglio');
  el.querySelector('#v-num').value = String(stato.pagina);
  el.querySelector('#v-num').max = String(stato.totale);
  el.querySelector('#v-di').textContent = `di ${stato.totale}`;
  el.querySelector('[data-v="prec"]').disabled = stato.pagina <= 1;
  el.querySelector('[data-v="succ"]').disabled = stato.pagina >= stato.totale;
  el.querySelector('.v-perc').textContent = `${Math.round(stato.zoom * 100)}%`;
  el.querySelector('[data-v="meno"]').disabled = stato.zoom <= ZOOM[0];
  el.querySelector('[data-v="piu"]').disabled = stato.zoom >= ZOOM[ZOOM.length - 1];
  msg.textContent = `Carico la pagina ${stato.pagina}…`;
  try {
    const pagina = await documento.getPage(stato.pagina);
    if (seq !== stato.sequenza) return;
    const base = pagina.getViewport({ scale: 1 });
    const disponibile = Math.max(200, Math.min(foglio.clientWidth - 16, 900));
    const scala = (disponibile / base.width) * stato.zoom;
    const vp = pagina.getViewport({ scale: scala });
    let dpr = window.devicePixelRatio || 1;
    if (vp.width * vp.height * dpr * dpr > AREA_MASSIMA) dpr = Math.sqrt(AREA_MASSIMA / (vp.width * vp.height));
    if (stato.compito) { stato.compito.cancel(); stato.compito = null; }
    const temp = document.createElement('canvas');
    temp.width = Math.floor(vp.width * dpr);
    temp.height = Math.floor(vp.height * dpr);
    const compito = pagina.render({
      canvasContext: temp.getContext('2d', { alpha: false }),
      viewport: vp,
      transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
    });
    stato.compito = compito;
    await compito.promise;
    if (seq !== stato.sequenza) return;
    // Si copia sul canvas visibile solo a disegno finito: niente pagine bianche a metà.
    canvas.width = temp.width;
    canvas.height = temp.height;
    canvas.style.width = `${Math.floor(vp.width)}px`;
    canvas.style.height = `${Math.floor(vp.height)}px`;
    canvas.getContext('2d').drawImage(temp, 0, 0);
    canvas.setAttribute('aria-label', `Pagina ${stato.pagina} di ${stato.totale} del manuale`);
    msg.textContent = '';
    stato.compito = null;
    pagina.cleanup?.();
  } catch (err) {
    if (err?.name === 'RenderingCancelledException') return;
    if (seq === stato.sequenza) msg.textContent = 'Non riesco a mostrare questa pagina.';
  }
}

/**
 * Apre il visualizzatore sul documento già caricato, alla pagina data.
 * etichettaChiudi: testo del pulsante di ritorno.
 */
export function apriVisore(pagina, { titolo = 'Manuale', etichettaChiudi = 'Torna alla domanda' } = {}) {
  if (!documento) return false;
  if (!el) costruisci();
  stato.totale = documento.numPages;
  stato.pagina = Math.min(stato.totale, Math.max(1, Number(pagina) || 1));
  stato.zoom = 1;
  stato.daPop = false;
  el.querySelector('#v-titolo').textContent = titolo;
  el.querySelector('.v-chiudi-testo').textContent = etichettaChiudi;
  el.querySelector('.v-chiudi').setAttribute('aria-label', etichettaChiudi);
  if (!el.open) {
    el.showModal();
    document.documentElement.classList.add('visore-aperto');
    // Il tasto «indietro» del telefono chiude il visualizzatore invece di lasciare la pagina.
    history.pushState({ visore: true }, '');
  }
  el.querySelector('.v-chiudi').focus();
  disegna();
  return true;
}

export function chiudi() {
  if (!el || !el.open) return;
  stato.sequenza++;
  if (stato.compito) { stato.compito.cancel(); stato.compito = null; }
  el.close();
  document.documentElement.classList.remove('visore-aperto');
  if (!stato.daPop && history.state?.visore) history.back();
  stato.daPop = false;
}

export function visoreAperto() {
  return !!el?.open;
}

