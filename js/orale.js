// Modalità Orale: domanda aperta, risposta scritta o dettata, controllo dei punti chiave, risposta modello.

import { DB, ORALE, materieConDomande } from './dati.js';
import { archivio, salva, tentativiOrale, aggiungiTentativo } from './archivio.js';
import { esc, testo, normalizza, mescola, plurale, orologio, dataOra, perc } from './util.js';
import { icona, chip, annuncia, avviso, bottoneManuale, abbrevia } from './ui.js';

/* ---------- Confronto con le parole chiave ---------- */
const PAROLE_VUOTE = new Set(['di', 'da', 'del', 'dello', 'della', 'dei', 'degli', 'delle', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'e', 'ed', 'o', 'a', 'al', 'allo', 'alla', 'ai', 'agli', 'alle', 'in', 'nel', 'nello', 'nella', 'nei', 'negli', 'nelle', 'per', 'con', 'su', 'sul', 'sulla', 'd', 'l', 'che', 'tra', 'fra']);

function parole(s) {
  return normalizza(s).split(/[^a-z0-9]+/).filter(Boolean);
}

/** Radice: senza le vocali finali, così «vaccinazione» trova anche «vaccinazioni». */
function radice(w) {
  if (w.length < 5 || /^\d+$/.test(w)) return w;
  const r = w.replace(/[aeiou]+$/, '');
  return r.length >= 4 ? r : w;
}

function corrisponde(tok, rad) {
  return tok.startsWith(rad) || (rad.length >= 6 && tok.includes(rad));
}

function trovaEspressione(toks, espressione) {
  let rads = parole(espressione);
  const piene = rads.filter((w) => !PAROLE_VUOTE.has(w));
  if (piene.length) rads = piene;
  rads = rads.map(radice);
  if (!rads.length) return false;
  for (let i = 0; i < toks.length; i++) {
    if (!corrisponde(toks[i], rads[0])) continue;
    let pos = i;
    let ok = true;
    for (let k = 1; k < rads.length && ok; k++) {
      ok = false;
      // Le parole di un'espressione possono essere separate da al massimo due parole.
      for (let j = pos + 1; j <= Math.min(toks.length - 1, pos + 3); j++) {
        if (corrisponde(toks[j], rads[k])) { pos = j; ok = true; break; }
      }
    }
    if (ok) return true;
  }
  return false;
}

/** Per ogni punto chiave: true se nel testo c'è almeno una delle sue parole (senza maiuscole, accenti e desinenze). */
export function valuta(testoRisposta, punti) {
  const toks = parole(testoRisposta);
  return punti.map((p) => p.parole.some((w) => trovaEspressione(toks, w)));
}

/* ---------- Sessione ---------- */
function sessione() {
  const s = archivio.stato.sessioneOrale;
  if (!s || !Array.isArray(s.ids)) return null;
  const ids = s.ids.filter((id) => ORALE.perId.has(id));
  if (!ids.length) { archivio.stato.sessioneOrale = null; salva(); return null; }
  s.ids = ids;
  s.i = Math.min(Math.max(0, s.i || 0), ids.length - 1);
  s.esiti = s.esiti || {};
  s.bozze = s.bozze || {};
  return s;
}

function avvia(ids, { titolo = 'Orale', simula = false } = {}) {
  archivio.stato.sessioneOrale = { ids, i: 0, titolo, simula, esiti: {}, bozze: {}, creata: Date.now() };
  salva();
}

function punteggio(t) {
  const n = t.trovati.filter(Boolean).length;
  return { n, tot: t.trovati.length };
}

const TIPI = { probabile: 'Probabile', trasversale: 'Trasversale', 'dai compiti': 'Dai compiti' };

function metaOrale(q) {
  const cap = DB.capitoloPerId.get(q.cap);
  return `<div class="meta-domanda">
    ${chip(q._materia)}
    ${cap ? `<span class="cap" title="${esc(cap.titolo)}">${esc(cap.codice)} · ${esc(abbrevia(cap.titolo, 56))}</span>` : ''}
    ${q.tipo ? `<span class="tag-fonte">${esc(TIPI[q.tipo] || q.tipo)}</span>` : ''}
  </div>`;
}

/* ================= SCELTA ================= */
const filtroOrale = { materia: '', cap: '' };

export function vistaOraleScelta() {
  if (!ORALE.domande.length) {
    return {
      titolo: 'Orale', sezione: 'orale',
      html: `<h1 class="titolo-pagina">Orale</h1>
        <div class="carta"><p>${ORALE.errore ? 'Non riesco a caricare le domande dell\'orale (data/orale.json). Controlla la connessione e ricarica la pagina.' : 'Per ora non ci sono domande per l\'orale.'}</p>
        <a class="bottone" href="#/home">Torna alla Home</a></div>`,
    };
  }
  const materie = materieConDomande().filter((m) => ORALE.domande.some((q) => q._materia === m.id));
  const s = sessione();
  const inCorso = s && !s.finita;

  const html = `
    <h1 class="titolo-pagina">Orale</h1>
    <p class="sottotitolo">Domande aperte: rispondi per iscritto o a voce, poi controlla i punti chiave e confronta con la risposta modello.</p>
    ${inCorso ? `<div class="banner" role="region" aria-label="Orale in corso">
      <p>${esc(s.titolo)} in corso <span class="muto">· domanda ${s.i + 1} di ${s.ids.length}</span></p>
      <a class="bottone primario" href="#/orale/domanda">Riprendi ${icona('avanti')}</a></div>` : ''}
    <div class="scorciatoie scorciatoie-orale">
      <button type="button" class="scorciatoia" data-azione="simula">
        <span class="nome">${icona('persone')}Simula l'orale</span>
        <span class="n">${materie.length} domande, una per materia</span>
      </button>
      <button type="button" class="scorciatoia" data-azione="sorpresa">
        <span class="nome">${icona('domanda')}Domanda a sorpresa</span>
        <span class="n" id="n-sorpresa"></span>
      </button>
    </div>
    <section class="sezione carta" aria-labelledby="t-scegli">
      <h2 id="t-scegli">Scegli la domanda</h2>
      <div class="filtri-elenco filtri-orale">
        <div class="campo">
          <label for="o-materia">Materia</label>
          <select id="o-materia"><option value="">Tutte</option>
            ${materie.map((m) => `<option value="${esc(m.id)}"${filtroOrale.materia === m.id ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}
          </select>
        </div>
        <div class="campo">
          <label for="o-cap">Capitolo</label>
          <select id="o-cap"></select>
        </div>
      </div>
      <ul class="lista-elenco" id="lista-orale" style="margin-top:14px"></ul>
    </section>`;

  function monta(root, api) {
    const selM = root.querySelector('#o-materia');
    const selC = root.querySelector('#o-cap');
    const lista = root.querySelector('#lista-orale');
    let correnti = [];

    const opzioniCap = () => {
      const caps = new Map();
      for (const q of ORALE.domande) {
        if (filtroOrale.materia && q._materia !== filtroOrale.materia) continue;
        const c = DB.capitoloPerId.get(q.cap);
        caps.set(q.cap, c ? `${c.codice} · ${c.titolo}` : q.cap);
      }
      if (filtroOrale.cap && !caps.has(filtroOrale.cap)) filtroOrale.cap = '';
      selC.innerHTML = '<option value="">Tutti</option>' +
        [...caps].map(([id, t]) => `<option value="${esc(id)}"${filtroOrale.cap === id ? ' selected' : ''}>${esc(t)}</option>`).join('');
    };

    const disegna = () => {
      correnti = ORALE.domande.filter((q) => (!filtroOrale.materia || q._materia === filtroOrale.materia) && (!filtroOrale.cap || q.cap === filtroOrale.cap));
      root.querySelector('#n-sorpresa').textContent = `fra ${plurale(correnti.length, 'domanda', 'domande')}${filtroOrale.materia || filtroOrale.cap ? ' filtrate' : ''}`;
      lista.innerHTML = correnti.length ? correnti.map((q, k) => {
        const t = tentativiOrale(q.id);
        const ultimo = t[t.length - 1];
        const p = ultimo ? punteggio(ultimo) : null;
        return `<li><button type="button" class="voce-elenco" data-k="${k}">
          ${metaOrale(q)}
          <span class="t">${esc(q.domanda)}</span>
          <span class="stato-voce">${p ? `<span>${plurale(t.length, 'tentativo', 'tentativi')} · ultimo ${p.n}/${p.tot} punti chiave</span>` : '<span class="nuova">mai provata</span>'}</span>
        </button></li>`;
      }).join('') : '<li class="muto">Nessuna domanda con questi filtri.</li>';
    };

    selM.addEventListener('change', () => { filtroOrale.materia = selM.value; opzioniCap(); disegna(); }, { signal: api.signal });
    selC.addEventListener('change', () => { filtroOrale.cap = selC.value; disegna(); }, { signal: api.signal });
    lista.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const k = Number(b.dataset.k);
      avvia(correnti.map((q) => q.id), { titolo: 'Orale' });
      archivio.stato.sessioneOrale.i = k;
      salva();
      api.naviga('/orale/domanda');
    }, { signal: api.signal });
    root.querySelector('[data-azione="simula"]').addEventListener('click', () => {
      const ids = materie.map((m) => mescola(ORALE.domande.filter((q) => q._materia === m.id))[0]?.id).filter(Boolean);
      if (!ids.length) return;
      avvia(ids, { titolo: 'Simulazione dell\'orale', simula: true });
      api.naviga('/orale/domanda');
    }, { signal: api.signal });
    root.querySelector('[data-azione="sorpresa"]').addEventListener('click', () => {
      if (!correnti.length) return;
      const q = mescola(correnti)[0];
      avvia([q.id], { titolo: 'Domanda a sorpresa' });
      api.naviga('/orale/domanda');
    }, { signal: api.signal });

    opzioniCap();
    disegna();
  }

  return { titolo: 'Orale', sezione: 'orale', html, monta };
}

/* ================= DOMANDA ================= */
const Riconoscimento = window.SpeechRecognition || window.webkitSpeechRecognition || null;

function htmlEsito(q, t, idx, precedenti) {
  const { n, tot } = punteggio(t);
  const mancanti = q.punti.map((p, k) => ({ p, k })).filter((x) => !t.trovati[x.k]);
  return `
    <section class="carta esito-orale" aria-labelledby="t-punti">
      <div class="testa-esito">
        <div>
          <h2 id="t-punti" class="etichetta">Punti chiave</h2>
          <div class="punteggio-grande"><span class="n" id="o-n">${n}</span><span class="su">/${tot}</span></div>
        </div>
        <p class="piccolo muto">Tocca un punto per correggere la spunta, se il controllo automatico ha sbagliato.</p>
      </div>
      <ul class="punti-chiave">
        ${q.punti.map((p, k) => `<li><button type="button" class="punto${t.trovati[k] ? ' trovato' : ''}" data-punto="${k}" aria-pressed="${!!t.trovati[k]}">
          <span class="segno" aria-hidden="true">${t.trovati[k] ? '✓' : '○'}</span>
          <span class="testo-punto">${esc(p.testo)}</span>
          <span class="stato-punto">${t.trovati[k] ? 'trovato' : 'mancante'}${t.auto && t.auto[k] !== t.trovati[k] ? ' · corretto da te' : ''}</span>
        </button></li>`).join('')}
      </ul>
    </section>
    <section class="blocco blocco-dimenticato" id="o-dimenticato" aria-labelledby="t-dim"${mancanti.length ? '' : ' hidden'}>
      <h2 class="etichetta" id="t-dim">${icona('attenzione')}Ho dimenticato…</h2>
      <ul>${mancanti.map((x) => `<li>${esc(x.p.testo)}</li>`).join('')}</ul>
    </section>
    <div class="scheda">
      <section class="blocco" aria-labelledby="t-modello">
        <h2 class="etichetta" id="t-modello">${icona('spunta')}Risposta modello</h2>
        <div class="testo risposta-modello">${String(q.risposta_modello || '').split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      </section>
      ${q.approfondimenti.length ? `<section class="blocco" aria-labelledby="t-appr">
        <h2 class="etichetta" id="t-appr">${icona('domanda')}Il docente potrebbe chiederti anche</h2>
        <ol class="lista-semplice">${q.approfondimenti.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>
      </section>` : ''}
      ${q.errori.length ? `<section class="blocco blocco-errori" aria-labelledby="t-err">
        <h2 class="etichetta" id="t-err">${icona('croce')}Errori da evitare</h2>
        <ul class="lista-semplice">${q.errori.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      </section>` : ''}
      ${q.semplice ? `<section class="blocco-semplice" aria-labelledby="t-sempl">
        <h2 class="etichetta" id="t-sempl">${icona('lampadina')}Spiegato semplice</h2>
        <p class="testo">${testo(q.semplice)}</p>
      </section>` : ''}
      ${(q.sez || q.cap) ? `<section class="blocco blocco-manuale" aria-labelledby="t-man">
        <h2 class="etichetta" id="t-man">${icona('libro')}Sul manuale</h2>
        <div class="testo">${bottoneManuale({ sez: q.sez, cap: q.cap }, DB.capitoloPerId.get(q.cap) ? `Cap. ${DB.capitoloPerId.get(q.cap).codice}` : 'Manuale')}</div>
      </section>` : ''}
      ${q.perche_probabile ? `<section class="blocco" aria-labelledby="t-perche">
        <h2 class="etichetta" id="t-perche">${icona('fumetto')}Perché è una domanda probabile</h2>
        <p class="testo muto">${esc(q.perche_probabile)}</p>
      </section>` : ''}
      ${precedenti.length ? `<section class="blocco" aria-labelledby="t-prec">
        <h2 class="etichetta" id="t-prec">${icona('ripeti')}I tuoi tentativi precedenti</h2>
        <ul class="tentativi">${precedenti.map(({ t: pt, i }) => {
          const ps = punteggio(pt);
          return `<li><details><summary><span>${esc(dataOra(pt.data))}</span><strong>${ps.n}/${ps.tot}</strong>${pt.tempo ? `<span class="muto">${orologio(pt.tempo)}</span>` : ''}</summary>
            <p class="testo-tentativo">${pt.testo ? testo(pt.testo) : '<em>Risposta data a voce, senza testo.</em>'}</p></details></li>`;
        }).join('')}</ul>
      </section>` : ''}
    </div>`;
}

export function vistaOraleDomanda() {
  const s = sessione();
  if (!s) return { redirect: '/orale' };
  if (s.finita) { s.finita = false; salva(); }
  const q = ORALE.perId.get(s.ids[s.i]);
  const tutti = tentativiOrale(q.id);
  const idxEsito = s.esiti[q.id];
  const tEsito = Number.isInteger(idxEsito) ? tutti[idxEsito] : null;
  const valutata = !!tEsito;
  const bozza = valutata ? tEsito.testo : (s.bozze[q.id] || '');
  const precedenti = tutti.map((t, i) => ({ t, i })).filter((x) => x.i !== idxEsito).reverse();
  const ultima = s.i === s.ids.length - 1;

  const html = `
    <div class="testa-sessione">
      <div class="riga-su">
        <span class="etichetta">${esc(s.titolo)}${s.ids.length > 1 ? ` · domanda ${s.i + 1} di ${s.ids.length}` : ''}</span>
        <a class="link-bottone" href="#/orale">Termina</a>
      </div>
    </div>
    <article class="domanda-carta domanda-orale">
      ${metaOrale(q)}
      <h1 class="testo-domanda" id="dq" tabindex="-1">${esc(q.domanda)}</h1>
    </article>
    <section class="carta cronometro" aria-labelledby="t-crono">
      <div class="crono-riga">
        <div>
          <h2 class="etichetta" id="t-crono">Cronometro (facoltativo)</h2>
          <p class="crono-obiettivo" id="crono-stato">Obiettivo: 3–5 minuti</p>
        </div>
        <span class="timer" id="crono" role="timer" aria-label="Tempo trascorso">${icona('orologio')}<span class="timer-testo">00:00</span></span>
      </div>
      <div class="fila-bottoni" style="margin-top:10px">
        <button type="button" class="bottone" data-azione="crono">${icona('play')}<span>Avvia</span></button>
        <button type="button" class="bottone leggero" data-azione="crono-zero">Azzera</button>
      </div>
    </section>
    <section class="carta risposta-orale" aria-labelledby="t-risp">
      <label for="risposta" id="t-risp" class="etichetta">La tua risposta</label>
      <textarea id="risposta" rows="10" placeholder="Scrivi qui la risposta come la diresti all'orale…"${valutata ? ' readonly' : ''}>${esc(bozza)}</textarea>
      <p class="anteprima-voce muto piccolo" id="anteprima" aria-live="polite"></p>
      <div class="fila-bottoni azioni-risposta">
        ${Riconoscimento && !valutata ? `<button type="button" class="bottone" data-azione="detta" aria-pressed="false">${icona('microfono')}<span>Detta</span></button>` : ''}
        ${valutata
          ? `<button type="button" class="bottone" data-azione="riprova">${icona('ripeti')}Riprova</button>`
          : `<button type="button" class="bottone primario" data-azione="valuta">${icona('spunta')}Valuta</button>`}
      </div>
      ${Riconoscimento && !valutata ? '<p class="piccolo muto nota-voce">La dettatura usa il riconoscimento vocale del browser: in alcuni browser (per esempio Chrome) l\'audio viene elaborato dai server del produttore del browser, non da questo sito.</p>' : ''}
      ${!valutata ? '<p class="piccolo muto" style="margin:8px 0 0">Puoi anche rispondere ad alta voce senza scrivere: premi «Valuta» e segna tu i punti che hai detto.</p>' : ''}
    </section>
    <div id="esito-orale">${valutata ? htmlEsito(q, tEsito, idxEsito, precedenti) : ''}</div>
    <div class="fila-bottoni fondo-orale">
      ${s.i > 0 ? `<button type="button" class="bottone" data-azione="indietro">${icona('indietro')}Indietro</button>` : ''}
      <button type="button" class="bottone${valutata ? ' primario' : ''}" data-azione="avanti">${ultima ? (s.ids.length > 1 ? 'Fine' : 'Torna alla scelta') : 'Avanti'} ${icona('avanti')}</button>
    </div>`;

  function monta(root, api) {
    const area = root.querySelector('#risposta');
    const esitoEl = root.querySelector('#esito-orale');
    const anteprima = root.querySelector('#anteprima');

    /* Cronometro */
    const crono = root.querySelector('#crono');
    const cronoStato = root.querySelector('#crono-stato');
    const bCrono = root.querySelector('[data-azione="crono"]');
    const cr = { avvio: null, accumulato: valutata ? (tEsito.tempo || 0) : (s.bozze[`${q.id}:tempo`] || 0) };
    const tempo = () => cr.accumulato + (cr.avvio ? Date.now() - cr.avvio : 0);
    const disegnaCrono = () => {
      const ms = tempo();
      crono.querySelector('.timer-testo').textContent = orologio(ms).replace('+', '');
      const min = ms / 60000;
      cronoStato.textContent = min < 3 ? 'Obiettivo: 3–5 minuti' : min <= 5 ? 'Sei nel tempo giusto (3–5 minuti)' : 'Oltre 5 minuti: prova a essere più sintetico';
      crono.classList.toggle('fermo', !cr.avvio);
    };
    const fermaCrono = () => {
      if (cr.avvio) { cr.accumulato += Date.now() - cr.avvio; cr.avvio = null; }
      if (!valutata) { s.bozze[`${q.id}:tempo`] = cr.accumulato; salva(); }
      bCrono.innerHTML = `${icona('play')}<span>${cr.accumulato ? 'Riprendi' : 'Avvia'}</span>`;
      disegnaCrono();
    };
    bCrono.addEventListener('click', () => {
      if (cr.avvio) { fermaCrono(); return; }
      cr.avvio = Date.now();
      bCrono.innerHTML = `${icona('pausa')}<span>Ferma</span>`;
      disegnaCrono();
    }, { signal: api.signal });
    root.querySelector('[data-azione="crono-zero"]').addEventListener('click', () => {
      cr.avvio = null; cr.accumulato = 0;
      fermaCrono();
    }, { signal: api.signal });
    const tCrono = setInterval(() => { if (cr.avvio) disegnaCrono(); }, 500);
    api.signal.addEventListener('abort', () => { clearInterval(tCrono); if (cr.avvio) fermaCrono(); });
    disegnaCrono();
    if (cr.accumulato) bCrono.innerHTML = `${icona('play')}<span>Riprendi</span>`;

    /* Bozza */
    let ritBozza = 0;
    area.addEventListener('input', () => {
      if (valutata) return;
      clearTimeout(ritBozza);
      ritBozza = setTimeout(() => { s.bozze[q.id] = area.value; salva(); }, 400);
    }, { signal: api.signal });

    /* Dettatura */
    const bDetta = root.querySelector('[data-azione="detta"]');
    let rec = null;
    let ascolto = false;
    const aggiungi = (t) => {
      const pulito = t.trim();
      if (!pulito) return;
      area.value = (area.value.trim() ? `${area.value.trimEnd()} ` : '') + pulito;
      s.bozze[q.id] = area.value;
      salva();
    };
    const fermaDettatura = () => {
      ascolto = false;
      try { rec?.stop(); } catch (e) { /* già fermo */ }
      if (bDetta) {
        bDetta.setAttribute('aria-pressed', 'false');
        bDetta.innerHTML = `${icona('microfono')}<span>Detta</span>`;
      }
      anteprima.textContent = '';
    };
    if (bDetta) {
      bDetta.addEventListener('click', () => {
        if (ascolto) { fermaDettatura(); annuncia('Dettatura fermata.'); return; }
        try {
          rec = new Riconoscimento();
          rec.lang = 'it-IT';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let provvisorio = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const r = ev.results[i];
              if (r.isFinal) aggiungi(r[0].transcript);
              else provvisorio += r[0].transcript;
            }
            anteprima.textContent = provvisorio ? `… ${provvisorio}` : '';
          };
          rec.onerror = (ev) => {
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
              avviso('Il browser non ha il permesso di usare il microfono.');
              fermaDettatura();
            } else if (ev.error === 'network') {
              avviso('La dettatura ha bisogno della connessione.');
              fermaDettatura();
            }
          };
          rec.onend = () => {
            // Alcuni browser si fermano dopo una pausa: si riparte finché non premi «Ferma».
            if (ascolto) { try { rec.start(); } catch (e) { fermaDettatura(); } }
          };
          rec.start();
          ascolto = true;
          bDetta.setAttribute('aria-pressed', 'true');
          bDetta.innerHTML = `${icona('microfono')}<span>Ferma la dettatura</span>`;
          annuncia('Dettatura attiva: parla pure.');
        } catch (e) {
          avviso('Non riesco ad avviare la dettatura.');
          fermaDettatura();
        }
      }, { signal: api.signal });
      api.signal.addEventListener('abort', fermaDettatura);
    }

    /* Valuta */
    const montaEsito = (idx) => {
      esitoEl.querySelectorAll('[data-punto]').forEach((b) => {
        b.addEventListener('click', () => {
          const t = tentativiOrale(q.id)[idx];
          const k = Number(b.dataset.punto);
          t.trovati[k] = !t.trovati[k];
          salva();
          const ok = t.trovati[k];
          b.classList.toggle('trovato', ok);
          b.setAttribute('aria-pressed', String(ok));
          b.querySelector('.segno').textContent = ok ? '✓' : '○';
          b.querySelector('.stato-punto').textContent = `${ok ? 'trovato' : 'mancante'}${t.auto && t.auto[k] !== ok ? ' · corretto da te' : ''}`;
          const { n } = punteggio(t);
          esitoEl.querySelector('#o-n').textContent = String(n);
          const mancanti = q.punti.filter((p, j) => !t.trovati[j]);
          const dim = esitoEl.querySelector('#o-dimenticato');
          dim.hidden = !mancanti.length;
          dim.querySelector('ul').innerHTML = mancanti.map((p) => `<li>${esc(p.testo)}</li>`).join('');
          annuncia(`${ok ? 'Segnato come trovato' : 'Segnato come mancante'}. Punteggio ${n} su ${t.trovati.length}.`);
        }, { signal: api.signal });
      });
    };

    root.querySelector('[data-azione="valuta"]')?.addEventListener('click', () => {
      fermaDettatura();
      fermaCrono();
      const testoRisp = area.value.trim();
      const auto = valuta(testoRisp, q.punti);
      const t = { data: Date.now(), testo: testoRisp, auto, trovati: auto.slice(), tempo: cr.accumulato };
      const idx = aggiungiTentativo(q.id, t);
      s.esiti[q.id] = idx;
      delete s.bozze[q.id];
      delete s.bozze[`${q.id}:tempo`];
      salva();
      const { n, tot } = punteggio(t);
      annuncia(`Hai toccato ${n} punti chiave su ${tot}.`);
      api.ridisegna();
      requestAnimationFrame(() => document.querySelector('#esito-orale')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }, { signal: api.signal });

    root.querySelector('[data-azione="riprova"]')?.addEventListener('click', () => {
      delete s.esiti[q.id];
      s.bozze[q.id] = '';
      s.bozze[`${q.id}:tempo`] = 0;
      salva();
      api.ridisegna();
      requestAnimationFrame(() => document.querySelector('#risposta')?.focus());
    }, { signal: api.signal });

    root.querySelector('[data-azione="avanti"]').addEventListener('click', () => {
      if (s.i < s.ids.length - 1) { s.i++; salva(); api.ridisegna(); return; }
      if (s.ids.length > 1) { api.naviga('/orale/fine'); return; }
      s.finita = true; salva();
      api.naviga('/orale');
    }, { signal: api.signal });
    root.querySelector('[data-azione="indietro"]')?.addEventListener('click', () => {
      if (s.i > 0) { s.i--; salva(); api.ridisegna(); }
    }, { signal: api.signal });

    if (valutata) montaEsito(idxEsito);
  }

  return { titolo: 'Orale', sezione: 'orale', html, monta };
}

/* ================= FINE (più domande) ================= */
export function vistaOraleFine() {
  const s = sessione();
  if (!s) return { redirect: '/orale' };
  s.finita = true;
  salva();
  let somma = 0; let totale = 0; let fatte = 0;
  const righe = s.ids.map((id, k) => {
    const q = ORALE.perId.get(id);
    const idx = s.esiti[id];
    const t = Number.isInteger(idx) ? tentativiOrale(id)[idx] : null;
    const p = t ? punteggio(t) : null;
    if (p) { somma += p.n; totale += p.tot; fatte++; }
    return `<li><button type="button" data-vai="${k}">
      <span class="n">${k + 1}</span>
      <span class="esito-breve ${p ? '' : 'vuota'}">${p ? `${p.n}/${p.tot}` : '— saltata'}</span>
      <span class="t">${chip(q._materia)} ${esc(abbrevia(q.domanda, 140))}</span>
    </button></li>`;
  }).join('');
  const pc = perc(somma, totale);

  const html = `
    <h1 class="titolo-pagina" data-fuoco>Com'è andato l'orale</h1>
    <p class="sottotitolo">${esc(s.titolo)}</p>
    <div class="carta">
      <p class="etichetta">Punti chiave toccati</p>
      <div class="punteggio-grande"><span class="n">${somma}</span><span class="su">/${totale || '—'}</span></div>
      <p>${fatte ? `Hai risposto a ${fatte} ${fatte === 1 ? 'domanda' : 'domande'} su ${s.ids.length}${pc !== null ? `, coprendo il ${pc}% dei punti chiave` : ''}.` : 'Non hai valutato nessuna risposta.'}</p>
      <div class="fila-bottoni">
        ${s.simula ? '<button type="button" class="bottone primario" data-azione="rifai">Rifai la simulazione</button>' : ''}
        <a class="bottone${s.simula ? '' : ' primario'}" href="#/orale">Torna all'orale</a>
      </div>
    </div>
    <section class="sezione">
      <h2>Le domande</h2>
      <ol class="lista-riepilogo">${righe}</ol>
    </section>`;

  function monta(root, api) {
    root.addEventListener('click', (e) => {
      const v = e.target.closest('[data-vai]');
      if (v) { s.i = Number(v.dataset.vai); s.finita = false; salva(); api.naviga('/orale/domanda'); return; }
      if (e.target.closest('[data-azione="rifai"]')) {
        const materie = [...new Set(ORALE.domande.map((q) => q._materia))];
        const ordine = DB.materie.map((m) => m.id).filter((m) => materie.includes(m));
        const ids = ordine.map((m) => mescola(ORALE.domande.filter((q) => q._materia === m))[0]?.id).filter(Boolean);
        avvia(ids, { titolo: 'Simulazione dell\'orale', simula: true });
        api.naviga('/orale/domanda');
      }
    }, { signal: api.signal });
  }

  return { titolo: 'Orale', sezione: 'orale', html, monta };
}

/* ---------- Per i progressi ---------- */
export function statOrale() {
  const righe = ORALE.domande.map((q) => {
    const t = tentativiOrale(q.id);
    const ultimo = t[t.length - 1];
    const migliore = t.reduce((m, x) => Math.max(m, punteggio(x).n), 0);
    return { q, tentativi: t.length, ultimo: ultimo ? punteggio(ultimo) : null, migliore, tot: q.punti.length };
  });
  const provate = righe.filter((r) => r.tentativi > 0);
  const sommaN = provate.reduce((a, r) => a + r.ultimo.n, 0);
  const sommaT = provate.reduce((a, r) => a + r.ultimo.tot, 0);
  return { righe, provate: provate.length, totale: ORALE.domande.length, perc: perc(sommaN, sommaT) };
}

