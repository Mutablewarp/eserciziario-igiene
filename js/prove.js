// Simulazione ed Esame: composizione, timer, svolgimento, consegna, risultato con revisione.

import { DB, materieConDomande, nomeMateria, nomeBreve, contaAllenamento } from './dati.js';
import { archivio, salva, registra, stat, preferita, cambiaPreferita } from './archivio.js';
import { esc, testo, mescola, orologio, durataTesto, dataOra, ripartisci, plurale, DEBUG, parametri } from './util.js';
import {
  icona, chip, opzioniHTML, segnaScelta, schedaHTML, annuncia, avviso,
  frecceRadio, indiceDaTasto, conferma, barra, etichettaFonte,
} from './ui.js';
import { avviaSessione } from './esercizio.js';

const MINUTO = 60 * 1000;
const MAX_STORICO = 200;

/* ---------- Regole ---------- */
export function soglia(totale) {
  return totale === 30 ? 18 : Math.ceil(totale * 0.6);
}

function durataDebug() {
  if (!DEBUG) return null;
  const s = Number(parametri.get('durata'));
  return Number.isFinite(s) && s > 0 ? s * 1000 : null;
}

function pesiMaterie() {
  const pesi = DB.materie.map((m) => (m.n > 0 ? m.domande_esame : 0));
  if (pesi.some((p) => p > 0)) return pesi;
  return DB.materie.map((m) => (m.n > 0 ? 1 : 0));
}

/** Quante domande per materia. formato: completa | mini | materia:<id> */
export function quote(formato) {
  const pesi = pesiMaterie();
  let numeri;
  if (formato === 'completa') {
    // Di norma le quote vengono dai dati (domande_esame); se mancano, 30 divise in parti uguali.
    numeri = DB.materie.some((m) => m.n > 0 && m.domande_esame > 0) ? pesi : ripartisci(30, pesi);
  } else if (formato === 'mini') {
    numeri = ripartisci(10, pesi);
  } else if (formato.startsWith('materia:')) {
    const id = formato.slice(8);
    numeri = DB.materie.map((m) => (m.id === id ? (m.domande_esame || 10) : 0));
  } else {
    numeri = pesi;
  }
  const out = {};
  DB.materie.forEach((m, i) => { if (numeri[i] > 0) out[m.id] = numeri[i]; });
  return out;
}

/** Estrae le domande, preferendo quelle non viste o viste da più tempo. Di norma solo quelle dei compiti. */
function estrai(q, allenamento = false) {
  const giorno = 24 * 60 * MINUTO;
  const ids = [];
  for (const [mid, n] of Object.entries(q)) {
    const candidati = mescola(DB.domande.filter((d) => d._materia === mid && (allenamento || !d._allenamento)))
      .map((d) => {
        const t = stat(d.id)?.t;
        return { d, k: t ? Math.floor(t / giorno) : -1 };
      })
      .sort((a, b) => a.k - b.k)
      .map((x) => x.d.id);
    ids.push(...candidati.slice(0, n));
  }
  return mescola(ids);
}

export function descriviFormato(formato) {
  if (formato === 'completa') return 'Completa';
  if (formato === 'mini') return 'Mini';
  if (formato?.startsWith('materia:')) return `Solo ${nomeMateria(formato.slice(8))}`;
  return '';
}

/* ---------- Stato della prova ---------- */
export function provaInCorso(tipo) {
  const p = archivio.stato.prove?.[tipo];
  if (!p || !Array.isArray(p.ids)) return null;
  const ids = p.ids.filter((id) => DB.perId.has(id));
  if (!ids.length) { archivio.stato.prove[tipo] = null; salva(); return null; }
  if (ids.length !== p.ids.length) { p.ids = ids; p.i = Math.min(p.i || 0, ids.length - 1); salva(); }
  p.risposte = p.risposte || {};
  p.rivedere = p.rivedere || {};
  p.avvisi = p.avvisi || {};
  return p;
}

export function trascorso(p, ora = Date.now()) {
  return ora - p.inizio - (p.pausaTot || 0) - (p.pausaDa ? ora - p.pausaDa : 0);
}

export function rimasto(p, ora = Date.now()) {
  return p.durata - trascorso(p, ora);
}

function nuovaProva(tipo, formato, { allenamento = false } = {}) {
  const ids = estrai(quote(formato), allenamento);
  const durata = durataDebug() ?? (tipo === 'esame' ? 30 * MINUTO : ids.length * MINUTO);
  const p = {
    tipo, formato, allenamento, ids, risposte: {}, rivedere: {}, i: 0,
    inizio: Date.now(), durata, pausaTot: 0, pausaDa: null, ultimoTick: Date.now(), avvisi: {},
  };
  archivio.stato.prove[tipo] = p;
  salva();
  return p;
}

/** Mette in pausa la simulazione (uscita dalla pagina, ricaricamento). */
export function sospendiSimulazione(da = Date.now()) {
  const p = provaInCorso('simulazione');
  if (p && !p.pausaDa) {
    p.pausaDa = Math.max(p.inizio, Math.min(da, Date.now()));
    salva();
  }
}

/** All'avvio: una simulazione rimasta «in corsa» riparte in pausa dall'ultimo istante noto. */
export function alCaricamento() {
  const p = provaInCorso('simulazione');
  if (p && !p.pausaDa) sospendiSimulazione(p.ultimoTick || Date.now());
}

/** Battito ogni secondo, da app.js. */
export function battito() {
  const s = provaInCorso('simulazione');
  if (s && !s.pausaDa && Date.now() - (s.ultimoTick || 0) > 5000) {
    s.ultimoTick = Date.now();
    salva();
  }
}

/** Consegna e registra. Restituisce il risultato salvato nello storico. */
export function consegna(tipo, { automatica = false } = {}) {
  const p = provaInCorso(tipo);
  if (!p) return null;
  const ora = Date.now();
  if (p.pausaDa) { p.pausaTot += ora - p.pausaDa; p.pausaDa = null; }
  let tempo = trascorso(p, ora);
  if (tipo === 'esame') tempo = Math.min(tempo, p.durata);
  const perMateria = {};
  let punti = 0;
  for (const id of p.ids) {
    const q = DB.perId.get(id);
    const m = q._materia;
    perMateria[m] = perMateria[m] || { g: 0, t: 0 };
    perMateria[m].t++;
    const s = p.risposte[id];
    const ok = s === q.r;
    if (ok) { punti++; perMateria[m].g++; }
    registra(id, s === undefined ? null : s, ok);
  }
  const totale = p.ids.length;
  const sg = soglia(totale);
  const ris = {
    id: ora, tipo, formato: p.formato, allenamento: !!p.allenamento, data: ora,
    ids: p.ids, risposte: p.risposte, rivedere: p.rivedere,
    punti, totale, su30: Math.round((punti * 30 / totale) * 10) / 10,
    soglia: sg, ammesso: punti >= sg,
    tempo, durata: p.durata, automatica,
  };
  const st = archivio.stato.storico;
  st.push(ris);
  if (st.length > MAX_STORICO) st.splice(0, st.length - MAX_STORICO);
  archivio.stato.prove[tipo] = null;
  salva();
  return ris;
}

/** Controllo globale: un esame scaduto viene consegnato anche se si è altrove. */
export function controllaScadenzaEsame() {
  const p = provaInCorso('esame');
  if (p && rimasto(p) <= 0) return consegna('esame', { automatica: true });
  return null;
}

/* ---------- Pezzi comuni ---------- */
function htmlTimer(id = 'timer') {
  return `<span class="timer" id="${id}" role="timer" aria-label="Tempo rimasto">${icona('orologio')}<span class="timer-testo">--:--</span></span>`;
}

function avvisiTempo(p, r) {
  // Annunci a 5 minuti e a 1 minuto dalla fine (solo se la prova è abbastanza lunga).
  for (const [soglia, msg] of [[5, 'Mancano 5 minuti.'], [1, 'Manca 1 minuto.']]) {
    const k = `m${soglia}`;
    if (!p.avvisi[k] && r <= soglia * MINUTO && r > 0 && p.durata > soglia * MINUTO * 1.5) {
      p.avvisi[k] = true;
      salva();
      annuncia(msg, true);
      avviso(msg, { durata: 3500 });
    }
  }
}

function disegnaTimer(el, p, ora = Date.now()) {
  const r = rimasto(p, ora);
  const t = el.querySelector('.timer-testo');
  const fermo = !!p.pausaDa;
  t.textContent = r > 0 ? orologio(r) : (p.tipo === 'esame' ? '00:00' : orologio(r));
  el.classList.toggle('ultimi', r > 0 && r <= 5 * MINUTO && !fermo);
  el.classList.toggle('lampeggia', r > 0 && r <= MINUTO && !fermo);
  el.classList.toggle('fuori', r <= 0);
  el.classList.toggle('fermo', fermo);
  el.setAttribute('aria-label', r > 0 ? `Tempo rimasto ${orologio(r)}${fermo ? ', in pausa' : ''}` : 'Tempo scaduto');
  return r;
}

/** Casella «Includi anche le domande d'allenamento». */
function htmlAllenamento(id) {
  const n = contaAllenamento();
  return `<label class="casella">
    <input type="checkbox" id="${id}" name="allenamento"${n ? '' : ' disabled'}>
    <span><strong>Includi anche le domande d'allenamento</strong>
    <span class="muto piccolo">${n ? `Di norma si pescano solo le domande dei compiti. Ci sono ${plurale(n, 'domanda d\'allenamento', 'domande d\'allenamento')}, scritte sul modello dei compiti.` : 'Per ora nell\'archivio ci sono solo domande dei compiti.'}</span></span>
  </label>`;
}

/* ================= SIMULAZIONE ================= */
export function vistaImpostaSimulazione() {
  const p = provaInCorso('simulazione');
  const materie = materieConDomande();
  const qComp = quote('completa');
  const qMini = quote('mini');
  const totComp = Object.values(qComp).reduce((a, b) => a + b, 0);
  const totMini = Object.values(qMini).reduce((a, b) => a + b, 0);
  const chips = (q) => Object.entries(q).map(([m, n]) => chip(m, `${nomeBreve(m)} ${n}`)).join('');
  const formati = [
    ['completa', `Completa · ${totComp} domande, ${totComp} minuti`, 'Come all\'esame.', chips(qComp)],
    ['mini', `Mini · ${totMini} domande, ${totMini} minuti`, 'Per un ripasso veloce.', chips(qMini)],
    ...materie.map((m) => {
      const q = quote(`materia:${m.id}`);
      const n = q[m.id] || 0;
      return [`materia:${m.id}`, `Solo ${m.nome} · ${n} domande, ${n} minuti`, 'Una materia sola, con la stessa quota dell\'esame.', ''];
    }),
  ];

  const banner = p ? `<div class="banner" role="region" aria-label="Simulazione in corso">
      <p>Hai una simulazione in corso <span class="muto">· ${Object.keys(p.risposte).length} risposte su ${p.ids.length} · ${rimasto(p) > 0 ? `${orologio(rimasto(p))} rimasti` : 'tempo scaduto'}</span></p>
      <div class="fila-bottoni" style="margin:0">
        <a class="bottone primario" href="#/simulazione/prova">Riprendi ${icona('avanti')}</a>
        <button type="button" class="bottone leggero" data-azione="abbandona">Abbandona</button>
      </div>
    </div>` : '';

  const html = `
    <h1 class="titolo-pagina">Simulazione</h1>
    <p class="sottotitolo">Allenati in condizioni simili all'esame, ma con qualche aiuto: puoi mettere in pausa, cambiare risposta e segnare le domande da rivedere. La correzione arriva alla consegna.</p>
    ${banner}
    <form class="form-prova" id="form-sim">
      <fieldset>
        <legend class="etichetta">Formato</legend>
        <div class="formati">
          ${formati.map(([v, t, d, c], k) => `
            <label class="formato">
              <input type="radio" name="formato" value="${esc(v)}"${k === 0 ? ' checked' : ''}>
              <span class="faccia">
                <span class="tondo" aria-hidden="true"></span>
                <span class="titolo">${esc(t)}</span>
                <span class="descr">${esc(d)}</span>
                ${c ? `<span class="materie-formato">${c}</span>` : ''}
              </span>
            </label>`).join('')}
        </div>
      </fieldset>
      <div class="gruppo-form">${htmlAllenamento('sim-allenamento')}</div>
      <p class="piccolo muto" style="margin-top:14px">Le domande sono estratte a caso, evitando quando possibile quelle che hai visto di recente. Il tempo è di un minuto per domanda, come all'esame.</p>
      <div class="fila-bottoni">
        <button type="submit" class="bottone primario grande">Inizia la simulazione ${icona('avanti')}</button>
      </div>
    </form>`;

  function monta(root, api) {
    root.querySelector('#form-sim').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (provaInCorso('simulazione')) {
        const ok = await conferma({
          titolo: 'Nuova simulazione?',
          testo: 'Hai già una simulazione in corso. Se ne inizi una nuova, quella in corso viene abbandonata senza salvare il risultato.',
          si: 'Inizia la nuova', no: 'Annulla',
        });
        if (!ok) return;
      }
      const fd = new FormData(e.target);
      const formato = fd.get('formato') || 'completa';
      nuovaProva('simulazione', formato, { allenamento: fd.get('allenamento') === 'on' });
      api.naviga('/simulazione/prova');
    }, { signal: api.signal });
    root.querySelector('[data-azione="abbandona"]')?.addEventListener('click', async () => {
      const ok = await conferma({ titolo: 'Abbandonare la simulazione?', testo: 'Le risposte date finora non verranno salvate.', si: 'Abbandona', no: 'Annulla' });
      if (!ok) return;
      archivio.stato.prove.simulazione = null;
      salva();
      api.ridisegna();
    }, { signal: api.signal });
  }

  return { titolo: 'Simulazione', sezione: 'simulazione', html, monta };
}

export function vistaProvaSimulazione() {
  const p = provaInCorso('simulazione');
  if (!p) return { redirect: '/simulazione' };
  p.i = Math.min(Math.max(0, p.i || 0), p.ids.length - 1);

  const html = `
    <h1 class="sr">Simulazione in corso</h1>
    <div class="testa-prova">
      ${htmlTimer()}
      <button type="button" class="bottone b-pausa" data-azione="pausa" id="b-pausa" aria-label="Metti in pausa">${icona('pausa')}<span class="lbl">Pausa</span></button>
      <span class="risposte-n spinta"><span class="sr">Risposte date: </span><strong id="n-risposte">0</strong>/${p.ids.length}</span>
      <button type="button" class="bottone primario" data-azione="consegna">Consegna</button>
    </div>
    <div class="layout-sim">
      <section class="colonna-domanda" id="colonna-domanda" aria-label="Domanda"></section>
      <aside class="colonna-griglia carta" id="colonna-griglia" aria-labelledby="t-griglia">
        <h2 id="t-griglia" class="etichetta">Vai alla domanda</h2>
        <div class="griglia" id="griglia"></div>
        <ul class="legenda">
          <li><span class="campione data" aria-hidden="true"></span>Risposta data</li>
          <li><span class="campione" aria-hidden="true"></span>Senza risposta</li>
          <li><span class="campione rivedere" aria-hidden="true"></span>Da rivedere</li>
        </ul>
      </aside>
    </div>
    <div class="barra-azioni" id="barra-sim">
      <div class="dentro" style="grid-template-columns:auto 1fr auto">
        <button type="button" class="bottone" data-azione="prec" aria-label="Domanda precedente">${icona('indietro')}<span class="testo-lungo">Precedente</span></button>
        <button type="button" class="bottone bandierina" data-azione="rivedere" aria-pressed="false" style="justify-self:center">${icona('bandiera')}<span>Da rivedere</span></button>
        <button type="button" class="bottone primario" data-azione="succ" aria-label="Domanda successiva"><span class="testo-lungo">Successiva</span>${icona('avanti')}</button>
      </div>
    </div>`;

  function monta(root, api) {
    const col = root.querySelector('#colonna-domanda');
    const griglia = root.querySelector('#griglia');
    const timer = root.querySelector('#timer');
    const bPausa = root.querySelector('#b-pausa');
    const barraSim = root.querySelector('#barra-sim');
    const colGriglia = root.querySelector('#colonna-griglia');

    const disegnaGriglia = () => {
      griglia.innerHTML = p.ids.map((id, k) => {
        const data = p.risposte[id] !== undefined;
        const riv = !!p.rivedere[id];
        const stato = `${data ? 'risposta data' : 'senza risposta'}${riv ? ', da rivedere' : ''}`;
        return `<button type="button" class="cella${data ? ' data' : ''}${riv ? ' rivedere' : ''}" data-vai="${k}" aria-current="${k === p.i}" aria-label="Domanda ${k + 1}: ${stato}">${k + 1}</button>`;
      }).join('');
      root.querySelector('#n-risposte').textContent = String(Object.keys(p.risposte).filter((id) => p.ids.includes(id)).length);
    };

    const disegnaDomanda = (fuoco) => {
      const id = p.ids[p.i];
      const q = DB.perId.get(id);
      const scelta = p.risposte[id];
      col.innerHTML = `
        <div class="pos-domanda"><span class="n">Domanda ${p.i + 1} di ${p.ids.length}</span>${chip(q._materia)}</div>
        <article class="domanda-carta">
          <h2 class="testo-domanda" id="dq" tabindex="-1">${testo(q.d)}</h2>
          ${opzioniHTML(q, { modo: 'domanda', scelta: scelta === undefined ? null : scelta, etichettaId: 'dq' })}
          <button type="button" class="link-bottone cancella-scelta" data-azione="cancella"${scelta === undefined ? ' hidden' : ''}>Cancella risposta</button>
        </article>`;
      const riv = root.querySelector('[data-azione="rivedere"]');
      riv.setAttribute('aria-pressed', String(!!p.rivedere[id]));
      root.querySelector('[data-azione="prec"]').disabled = p.i === 0;
      root.querySelector('[data-azione="succ"]').disabled = p.i === p.ids.length - 1;
      disegnaGriglia();
      if (fuoco) col.querySelector('#dq').focus({ preventScroll: true });
    };

    const disegnaPausa = () => {
      col.innerHTML = `<div class="velo-pausa">
        <div>
          ${icona('pausa', 'grande')}
          <h2>In pausa</h2>
          <p class="muto">Il timer è fermo e le domande sono nascoste.</p>
          <button type="button" class="bottone primario grande" data-azione="riprendi">${icona('play')}Riprendi</button>
        </div>
      </div>`;
      col.querySelector('[data-azione="riprendi"]').focus();
    };

    const applicaPausa = () => {
      const fermo = !!p.pausaDa;
      bPausa.innerHTML = fermo ? `${icona('play')}<span class="lbl">Riprendi</span>` : `${icona('pausa')}<span class="lbl">Pausa</span>`;
      bPausa.setAttribute('aria-label', fermo ? 'Riprendi la simulazione' : 'Metti in pausa');
      barraSim.hidden = fermo;
      colGriglia.hidden = fermo;
      root.querySelector('.layout-sim').classList.toggle('in-pausa', fermo);
      if (fermo) disegnaPausa(); else disegnaDomanda(false);
      disegnaTimer(timer, p);
    };

    const pausa = (on) => {
      if (on && !p.pausaDa) { p.pausaDa = Date.now(); }
      else if (!on && p.pausaDa) { p.pausaTot += Date.now() - p.pausaDa; p.pausaDa = null; p.ultimoTick = Date.now(); }
      salva();
      applicaPausa();
      annuncia(on ? 'Simulazione in pausa.' : 'Simulazione ripresa.');
    };

    const scegli = (i) => {
      if (p.pausaDa) return;
      const id = p.ids[p.i];
      const q = DB.perId.get(id);
      if (i == null || i >= q.o.length) return;
      p.risposte[id] = i;
      salva();
      segnaScelta(col.querySelector('.opzioni'), i);
      col.querySelector('[data-azione="cancella"]').hidden = false;
      disegnaGriglia();
    };

    const vai = (k) => {
      if (p.pausaDa || k < 0 || k >= p.ids.length) return;
      p.i = k;
      salva();
      disegnaDomanda(true);
      window.scrollTo({ top: 0 });
    };

    const consegnaConferma = async () => {
      const vuote = p.ids.filter((id) => p.risposte[id] === undefined).length;
      const ok = await conferma({
        titolo: 'Consegnare la simulazione?',
        testo: vuote
          ? `Hai lasciato ${plurale(vuote, 'domanda', 'domande')} senza risposta: consegnare?`
          : 'Hai risposto a tutte le domande. Dopo la consegna vedrai il punteggio e la correzione.',
        si: 'Consegna', no: 'Torna alla prova',
      });
      if (!ok) return;
      const ris = consegna('simulazione');
      if (ris) api.naviga(`/risultato/${ris.id}`);
    };

    root.addEventListener('click', (e) => {
      const op = e.target.closest('.opzione[role="radio"]');
      if (op) { scegli(Number(op.dataset.i)); return; }
      const cella = e.target.closest('[data-vai]');
      if (cella) { vai(Number(cella.dataset.vai)); return; }
      const b = e.target.closest('[data-azione]');
      if (!b) return;
      const id = p.ids[p.i];
      switch (b.dataset.azione) {
        case 'pausa': pausa(!p.pausaDa); break;
        case 'riprendi': pausa(false); col.querySelector('#dq')?.focus({ preventScroll: true }); break;
        case 'prec': vai(p.i - 1); break;
        case 'succ': vai(p.i + 1); break;
        case 'rivedere':
          if (p.rivedere[id]) delete p.rivedere[id]; else p.rivedere[id] = true;
          salva();
          b.setAttribute('aria-pressed', String(!!p.rivedere[id]));
          disegnaGriglia();
          break;
        case 'cancella':
          delete p.risposte[id];
          salva();
          segnaScelta(col.querySelector('.opzioni'), null);
          b.hidden = true;
          disegnaGriglia();
          col.querySelector('.opzione')?.focus();
          break;
        case 'consegna': consegnaConferma(); break;
        default: break;
      }
    }, { signal: api.signal });

    api.tasti((e) => {
      if (p.pausaDa) return;
      if (frecceRadio(e, { assi: 'verticale', seleziona: (j) => scegli(j) })) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); vai(p.i + 1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); vai(p.i - 1); return; }
      const q = DB.perId.get(p.ids[p.i]);
      const i = indiceDaTasto(e.key, q.o.length);
      if (i !== null) {
        e.preventDefault();
        scegli(i);
        col.querySelector(`.opzione[data-i="${i}"]`)?.focus({ preventScroll: true });
      }
    });

    // Se esci dalla pagina la simulazione va in pausa (app.js): qui si mostra subito il velo.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') sospendiSimulazione();
      if (p.pausaDa && !col.querySelector('.velo-pausa')) applicaPausa();
    }, { signal: api.signal });

    let notificataScadenza = !!p.avvisi.scaduta;
    const tick = () => {
      const r = disegnaTimer(timer, p);
      if (!p.pausaDa) avvisiTempo(p, r);
      if (r <= 0 && !notificataScadenza) {
        notificataScadenza = true;
        p.avvisi.scaduta = true;
        salva();
        annuncia('Tempo scaduto. Puoi consegnare o continuare: il tempo in più viene conteggiato.', true);
        avviso('Tempo scaduto: puoi consegnare o continuare, il tempo in più viene conteggiato.', { durata: 6000 });
      }
    };
    const t = setInterval(tick, 250);
    api.signal.addEventListener('abort', () => clearInterval(t));

    applicaPausa();
    tick();
  }

  return { titolo: 'Simulazione in corso', sezione: 'simulazione', html, monta, immersivo: true, classe: 'pagina-sim' };
}

/* ================= ESAME ================= */
export function vistaRegoleEsame() {
  const p = provaInCorso('esame');
  const q = quote('completa');
  const tot = Object.values(q).reduce((a, b) => a + b, 0);
  const parti = Object.entries(q).map(([m, n]) => `${n} di ${nomeMateria(m)}`);
  const elenco = parti.length > 1 ? `${parti.slice(0, -1).join(', ')} e ${parti[parti.length - 1]}` : parti.join('');

  const banner = p ? `<div class="banner" role="region" aria-label="Esame in corso">
      <p>Hai un esame in corso <span class="muto">· ${Object.keys(p.risposte).length} risposte su ${p.ids.length} · ${orologio(Math.max(0, rimasto(p)))} rimasti</span></p>
      <a class="bottone primario" href="#/esame/prova">Torna all'esame ${icona('avanti')}</a>
    </div>` : '';

  const html = `
    <h1 class="titolo-pagina">Esame</h1>
    <p class="sottotitolo">Condizioni reali, come nel modulo dello scritto. Leggi le regole e inizia quando sei pronto.</p>
    ${banner}
    <div class="carta">
      <ul class="regole">
        <li><span class="icona-regola" aria-hidden="true">${tot}</span><div><strong>${tot} domande, 30 minuti</strong><span class="muto">${esc(elenco)}, estratte a caso.</span></div></li>
        <li><span class="icona-regola" aria-hidden="true">+1</span><div><strong>1 punto per ogni risposta giusta</strong><span class="muto">0 per una risposta sbagliata o lasciata vuota.</span></div></li>
        <li><span class="icona-regola" aria-hidden="true">${soglia(tot)}</span><div><strong>Soglia: ${soglia(tot)}</strong><span class="muto">Con almeno ${soglia(tot)} risposte giuste accedi all'orale.</span></div></li>
        <li><span class="icona-regola" aria-hidden="true">${icona('orologio')}</span><div><strong>Il tempo non si ferma</strong><span class="muto">Niente pausa e niente spiegazioni. Se lasci la pagina la prova resta salvata e il timer continua. Allo scadere la prova viene consegnata da sola.</span></div></li>
        <li><span class="icona-regola" aria-hidden="true">${icona('invia')}</span><div><strong>Alla fine premi «Invia»</strong><span class="muto">Tutte le domande sono in una sola pagina che scorre. Come nel modulo vero, se non premi «Invia» la prova non vale.</span></div></li>
      </ul>
      ${p ? '' : `<div class="gruppo-form">${htmlAllenamento('esame-allenamento')}</div>
      <div class="fila-bottoni">
        <button type="button" class="bottone primario grande" data-azione="inizia">Inizia l'esame ${icona('avanti')}</button>
      </div>`}
    </div>`;

  function monta(root, api) {
    root.querySelector('[data-azione="inizia"]')?.addEventListener('click', () => {
      nuovaProva('esame', 'completa', { allenamento: !!root.querySelector('#esame-allenamento')?.checked });
      api.naviga('/esame/prova');
    }, { signal: api.signal });
  }

  return { titolo: 'Esame', sezione: 'esame', html, monta };
}

export function vistaProvaEsame() {
  const p = provaInCorso('esame');
  if (!p) return { redirect: '/esame' };
  if (rimasto(p) <= 0) {
    const ris = consegna('esame', { automatica: true });
    return { redirect: ris ? `/risultato/${ris.id}` : '/esame' };
  }

  const voci = p.ids.map((id, k) => {
    const q = DB.perId.get(id);
    const scelta = p.risposte[id];
    return `<li class="domanda-esame" id="q-${k + 1}" data-qid="${esc(id)}">
      <span class="num">Domanda ${k + 1} di ${p.ids.length}</span>
      <h2 class="testo-domanda" id="dq-${k}">${testo(q.d)}</h2>
      ${opzioniHTML(q, { modo: 'domanda', scelta: scelta === undefined ? null : scelta, etichettaId: `dq-${k}` })}
      <button type="button" class="link-bottone cancella-scelta" data-azione="cancella"${scelta === undefined ? ' hidden' : ''}>Cancella selezione</button>
    </li>`;
  }).join('');

  const html = `
    <div class="testa-prova">
      ${htmlTimer()}
      <span class="avviso-timer" id="avviso-timer"></span>
      <span class="risposte-n spinta">Risposte <strong id="n-risposte">0</strong> di ${p.ids.length}</span>
    </div>
    <h1 class="sr">Esame in corso</h1>
    <p class="nota-invia">${icona('attenzione')}<span>Ricorda: la prova vale solo se premi <strong>«Invia»</strong> in fondo alla pagina. Allo scadere del tempo viene consegnata da sola.</span></p>
    <ol class="lista-esame">${voci}</ol>
    <div class="fondo-esame">
      <button type="button" class="bottone primario grande" data-azione="invia">${icona('invia')}Invia</button>
      <p>Dopo l'invio vedi subito il punteggio e la correzione.</p>
    </div>`;

  function monta(root, api) {
    const timer = root.querySelector('#timer');
    const nRisp = root.querySelector('#n-risposte');
    const contaRisposte = () => { nRisp.textContent = String(Object.keys(p.risposte).filter((id) => p.ids.includes(id)).length); };

    const scegli = (li, i) => {
      const id = li.dataset.qid;
      const q = DB.perId.get(id);
      if (i == null || i >= q.o.length) return;
      p.risposte[id] = i;
      salva();
      segnaScelta(li.querySelector('.opzioni'), i);
      li.querySelector('[data-azione="cancella"]').hidden = false;
      contaRisposte();
    };

    let inviata = false;
    const chiudi = (automatica) => {
      if (inviata) return;
      inviata = true;
      const ris = consegna('esame', { automatica });
      if (!ris) return;
      if (automatica) {
        annuncia('Tempo scaduto: la prova è stata consegnata da sola.', true);
        avviso('Tempo scaduto: la prova è stata consegnata da sola.', { durata: 6000 });
      }
      api.naviga(`/risultato/${ris.id}`);
    };

    root.addEventListener('click', async (e) => {
      const op = e.target.closest('.opzione[role="radio"]');
      if (op) { scegli(op.closest('.domanda-esame'), Number(op.dataset.i)); return; }
      const b = e.target.closest('[data-azione]');
      if (!b) return;
      if (b.dataset.azione === 'cancella') {
        const li = b.closest('.domanda-esame');
        delete p.risposte[li.dataset.qid];
        salva();
        segnaScelta(li.querySelector('.opzioni'), null);
        b.hidden = true;
        contaRisposte();
        li.querySelector('.opzione')?.focus();
      } else if (b.dataset.azione === 'invia') {
        const vuote = p.ids.filter((id) => p.risposte[id] === undefined).length;
        const ok = await conferma({
          titolo: 'Inviare le risposte?',
          testo: vuote
            ? `Hai lasciato ${plurale(vuote, 'domanda', 'domande')} senza risposta: inviare lo stesso?`
            : 'Dopo l\'invio non puoi più cambiare le risposte.',
          si: 'Invia', no: 'Torna alla prova',
        });
        if (ok && provaInCorso('esame')) chiudi(false);
      }
    }, { signal: api.signal });

    api.tasti((e) => {
      if (frecceRadio(e, { assi: 'entrambi', seleziona: (j, gruppo) => scegli(gruppo.closest('.domanda-esame'), j) })) return;
      const li = document.activeElement?.closest?.('.domanda-esame');
      if (!li) return;
      const q = DB.perId.get(li.dataset.qid);
      const i = indiceDaTasto(e.key, q.o.length);
      if (i !== null) {
        e.preventDefault();
        scegli(li, i);
        li.querySelector(`.opzione[data-i="${i}"]`)?.focus({ preventScroll: true });
      }
    });

    const avvisoTimer = root.querySelector('#avviso-timer');
    const tick = () => {
      if (inviata) return;
      if (!provaInCorso('esame')) { inviata = true; return; }
      const r = disegnaTimer(timer, p);
      avvisoTimer.textContent = r <= 5 * MINUTO && r > 0 ? 'Ultimi minuti' : '';
      avvisiTempo(p, r);
      if (r <= 0) chiudi(true);
    };
    const t = setInterval(tick, 250);
    api.signal.addEventListener('abort', () => clearInterval(t));
    contaRisposte();
    tick();
  }

  return { titolo: 'Esame in corso', sezione: 'esame', html, monta, immersivo: true };
}

/* ================= RISULTATO E REVISIONE ================= */
let filtroRevisione = 'tutte';

export function vistaRisultato(idStr) {
  const id = Number(idStr);
  const ris = archivio.stato.storico.find((r) => r.id === id);
  if (!ris) {
    return {
      titolo: 'Risultato',
      sezione: 'progressi',
      html: `<h1 class="titolo-pagina">Risultato non trovato</h1>
        <p class="sottotitolo">Questo risultato non è più nello storico (forse hai azzerato i progressi).</p>
        <a class="bottone primario" href="#/progressi">Vai ai progressi</a>`,
    };
  }
  const esame = ris.tipo === 'esame';
  const voci = ris.ids.map((qid, k) => ({ q: DB.perId.get(qid), k, s: ris.risposte[qid] })).filter((x) => x.q);
  const esitoDi = (x) => (x.s === undefined || x.s === null ? 'vuota' : x.s === x.q.r ? 'ok' : 'ko');
  const n = { tutte: voci.length, ko: voci.filter((x) => esitoDi(x) === 'ko').length, vuota: voci.filter((x) => esitoDi(x) === 'vuota').length };

  const perMateria = {};
  for (const x of voci) {
    const m = x.q._materia;
    perMateria[m] = perMateria[m] || { g: 0, t: 0 };
    perMateria[m].t++;
    if (esitoDi(x) === 'ok') perMateria[m].g++;
  }

  const verdetto = esame
    ? (ris.ammesso
      ? `<span class="verdetto si">${icona('spunta')}Ammesso all'orale</span>`
      : `<span class="verdetto no">${icona('croce')}Non ammesso</span>`)
    : (ris.ammesso
      ? `<span class="verdetto si">${icona('spunta')}≥ ${ris.soglia}: accederesti all'orale</span>`
      : `<span class="verdetto no">${icona('croce')}Sotto ${ris.soglia}: non accederesti all'orale</span>`);

  const equivalente = ris.totale !== 30 ? `<span>Su 30 sarebbero <strong>${String(ris.su30).replace('.', ',')}</strong></span>` : '';
  const sbagliateOVuote = voci.filter((x) => esitoDi(x) !== 'ok').map((x) => x.q.id);

  const rev = voci.map((x) => {
    const e = esitoDi(x);
    const etich = e === 'ok' ? '<span class="esito-breve ok">✓ Giusta</span>'
      : e === 'ko' ? '<span class="esito-breve ko">✗ Sbagliata</span>'
        : '<span class="esito-breve vuota">— Senza risposta</span>';
    const pref = preferita(x.q.id);
    return `<li class="rev ${e}" data-esito="${e}">
      <div class="testa-rev">
        <span class="n">${x.k + 1}</span>${chip(x.q._materia)}${etich}${etichettaFonte(x.q)}
        ${ris.rivedere?.[x.q.id] ? '<span class="piccolo muto">segnata da rivedere</span>' : ''}
        <button type="button" class="bottone leggero solo-icona stella-rev" data-stella="${esc(x.q.id)}" aria-pressed="${pref}" aria-label="Preferita" title="Preferita">${icona('stella', 'stella-vuota')}${icona('stellaPiena', 'stella-piena')}</button>
      </div>
      <h3 class="testo-domanda" id="rq-${x.k}">${testo(x.q.d)}</h3>
      ${opzioniHTML(x.q, { modo: 'statica', scelta: x.s ?? null })}
      <details class="spieg"${e === 'ok' ? '' : ' open'}>
        <summary>${icona('chevron', 'chevron')}Spiegazione</summary>
        ${schedaHTML(x.q, x.s ?? null)}
      </details>
    </li>`;
  }).join('');

  const html = `
    <h1 class="titolo-pagina" data-fuoco>${esame ? 'Risultato dell\'esame' : 'Risultato della simulazione'}</h1>
    <p class="sottotitolo">${esc(dataOra(ris.data))}${esame ? '' : ` · ${esc(descriviFormato(ris.formato))}`}${ris.allenamento ? ' · anche domande d\'allenamento' : ''}</p>
    <section class="carta esito-testa" aria-label="Esito">
      <p class="etichetta">Punteggio</p>
      <div class="punteggio-grande"><span class="n">${ris.punti}</span><span class="su">/${ris.totale}</span></div>
      ${verdetto}
      <div class="dati-esito">
        <span>Tempo impiegato: <strong>${esc(durataTesto(ris.tempo))}</strong></span>
        ${equivalente}
        <span>Soglia: <strong>${ris.soglia}</strong></span>
      </div>
      ${ris.automatica ? '<p class="piccolo muto" style="margin:10px 0 0">Tempo scaduto: la prova è stata consegnata da sola.</p>' : ''}
    </section>
    <section class="sezione carta" aria-labelledby="t-materie">
      <h2 id="t-materie">Per materia</h2>
      <div class="per-materia">
        ${DB.materie.filter((m) => perMateria[m.id]).map((mm) => [mm.id, perMateria[mm.id]]).map(([m, v]) => `
          <div class="riga-stat ${DB.materiaPerId.get(m)?.classe || 'm-altra'}">
            ${chip(m)}
            <span class="valore">${v.g}/${v.t}</span>
            ${barra((v.g / v.t) * 100, { etichetta: `${nomeMateria(m)}: ${v.g} giuste su ${v.t}` })}
          </div>`).join('')}
      </div>
    </section>
    <div class="fila-bottoni">
      ${sbagliateOVuote.length ? `<button type="button" class="bottone" data-azione="esercita">${icona('ripeti')}Esercitati sulle sbagliate <span class="conta">${sbagliateOVuote.length}</span></button>` : ''}
      <a class="bottone primario" href="#/${esame ? 'esame' : 'simulazione'}">${esame ? 'Nuovo esame' : 'Nuova simulazione'}</a>
      <a class="bottone leggero" href="#/progressi">Progressi</a>
    </div>
    <section class="sezione" aria-labelledby="t-rev">
      <h2 id="t-rev">Revisione</h2>
      <div class="filtro-rev" role="group" aria-label="Mostra">
        <button type="button" class="bottone" data-filtro="tutte" aria-pressed="false">Tutte <span class="conta">${n.tutte}</span></button>
        <button type="button" class="bottone" data-filtro="ko" aria-pressed="false">Solo sbagliate <span class="conta">${n.ko}</span></button>
        <button type="button" class="bottone" data-filtro="vuota" aria-pressed="false">Solo non risposte <span class="conta">${n.vuota}</span></button>
      </div>
      <ol class="lista-rev" id="lista-rev">${rev}</ol>
      <p class="nessuna-rev carta" id="nessuna-rev" hidden>Nessuna domanda in questo gruppo.</p>
    </section>`;

  function monta(root, api) {
    const applica = () => {
      root.querySelectorAll('[data-filtro]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filtro === filtroRevisione)));
      let visibili = 0;
      root.querySelectorAll('.rev').forEach((li) => {
        const vis = filtroRevisione === 'tutte' || li.dataset.esito === filtroRevisione;
        li.hidden = !vis;
        if (vis) visibili++;
      });
      root.querySelector('#nessuna-rev').hidden = visibili > 0;
    };
    filtroRevisione = 'tutte';
    applica();
    root.addEventListener('click', (e) => {
      const f = e.target.closest('[data-filtro]');
      if (f) { filtroRevisione = f.dataset.filtro; applica(); return; }
      const st = e.target.closest('[data-stella]');
      if (st) {
        const v = cambiaPreferita(st.dataset.stella);
        st.setAttribute('aria-pressed', String(v));
        annuncia(v ? 'Aggiunta alle preferite.' : 'Tolta dalle preferite.');
        return;
      }
      if (e.target.closest('[data-azione="esercita"]')) {
        avviaSessione(sbagliateOVuote, { titolo: 'Sbagliate della prova' });
        api.naviga('/esercizio/domanda');
      }
    }, { signal: api.signal });
  }

  return { titolo: esame ? 'Risultato dell\'esame' : 'Risultato della simulazione', sezione: esame ? 'esame' : 'simulazione', html, monta };
}

/* ---------- Debug (?debug=1) ---------- */
export function accorcia(secondi, tipo) {
  const t = tipo || (provaInCorso('esame') ? 'esame' : 'simulazione');
  const p = provaInCorso(t);
  if (!p) return false;
  const ora = Date.now();
  // Imposta il tempo trascorso in modo che restino «secondi» secondi.
  const trascorsoVoluto = p.durata - secondi * 1000;
  p.inizio = ora - trascorsoVoluto - (p.pausaTot || 0) - (p.pausaDa ? ora - p.pausaDa : 0);
  p.avvisi = {};
  salva();
  return true;
}
