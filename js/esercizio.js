// Modalità Esercizio: scelta delle domande, una domanda alla volta con correzione immediata, riepilogo.

import { DB, materieConDomande, classeMateria, contaAllenamento } from './dati.js';
import {
  archivio, salva, registra, daRipassare, maiVista, preferita, difficile,
  cambiaPreferita, cambiaDifficile,
} from './archivio.js';
import { esc, testo, lettera, mescola, perc, plurale } from './util.js';
import {
  icona, metaDomanda, opzioniHTML, correggiOpzioni, schedaHTML, annuncia,
  frecceRadio, indiceDaTasto, conferma, abbrevia,
} from './ui.js';

/* ---------- Filtri ---------- */
export const QUALI = {
  tutte: { nome: 'Tutte', test: () => true },
  errori: { nome: 'Errori da ripassare', test: daRipassare },
  nuove: { nome: 'Mai viste', test: maiVista },
  preferite: { nome: 'Preferite', test: preferita },
  difficili: { nome: 'Difficili', test: difficile },
};

function filtriPredefiniti() {
  return { materie: materieConDomande().map((m) => m.id), capEsclusi: [], quali: 'tutte', quante: '20', ordine: 'casuale', fonte: 'tutte' };
}

function filtriCorrenti() {
  const f = { ...filtriPredefiniti(), ...(archivio.stato.filtri || {}) };
  f.materie = f.materie.filter((id) => DB.materiaPerId.has(id));
  if (!QUALI[f.quali]) f.quali = 'tutte';
  if (f.fonte !== 'compiti') f.fonte = 'tutte';
  return f;
}

function insieme(f) {
  const mat = new Set(f.materie);
  const escl = new Set(f.capEsclusi);
  const test = QUALI[f.quali].test;
  const soloCompiti = f.fonte === 'compiti';
  return DB.domande.filter((q) => mat.has(q._materia) && !escl.has(q._cap) && test(q.id) && !(soloCompiti && q._allenamento));
}

export function contaQuali(chiave) {
  const test = QUALI[chiave].test;
  let n = 0;
  for (const q of DB.domande) if (test(q.id)) n++;
  return n;
}

/* ---------- Sessione ---------- */
export function avviaSessione(ids, { titolo = 'Esercizio', i = 0 } = {}) {
  archivio.stato.sessione = { ids, i, risposte: {}, titolo, creata: Date.now(), finita: false };
  salva();
}

/** Avvia una sessione di scorciatoia (tutto l'archivio, ordine casuale). Restituisce false se non ci sono domande. */
export function avviaScorciatoia(chiave) {
  const ids = mescola(DB.domande.filter((q) => QUALI[chiave].test(q.id)).map((q) => q.id));
  if (!ids.length) return false;
  const titoli = { errori: 'Ripasso degli errori', nuove: 'Domande mai viste', preferite: 'Preferite', difficili: 'Difficili' };
  avviaSessione(ids, { titolo: titoli[chiave] || 'Esercizio' });
  return true;
}

function sessioneValida() {
  const s = archivio.stato.sessione;
  if (!s || !Array.isArray(s.ids)) return null;
  const ids = s.ids.filter((id) => DB.perId.has(id));
  if (!ids.length) { archivio.stato.sessione = null; salva(); return null; }
  if (ids.length !== s.ids.length) { s.ids = ids; s.i = Math.min(s.i, ids.length - 1); salva(); }
  s.risposte = s.risposte || {};
  return s;
}

function conteggi(s) {
  let giuste = 0; let sbagliate = 0;
  for (const id of s.ids) {
    const r = s.risposte[id];
    if (r === undefined) continue;
    if (r === DB.perId.get(id).r) giuste++; else sbagliate++;
  }
  return { giuste, sbagliate, risposte: giuste + sbagliate, totale: s.ids.length };
}

/* ---------- Vista: impostazione ---------- */
export function vistaImpostazione() {
  const f = filtriCorrenti();
  const s = sessioneValida();
  const materie = materieConDomande();

  const ripresa = s && !s.finita ? (() => {
    const c = conteggi(s);
    return `<div class="banner" role="region" aria-label="Sessione in corso">
      <p>Hai una sessione in corso <span class="muto">· ${esc(s.titolo)} · ${c.risposte} risposte su ${c.totale}</span></p>
      <div class="fila-bottoni" style="margin:0"><a class="bottone primario" href="#/esercizio/domanda">Riprendi ${icona('avanti')}</a></div>
    </div>`;
  })() : '';

  const scorciatoie = [
    ['errori', 'Ripassa gli errori', 'ripeti'],
    ['nuove', 'Domande mai viste', 'occhio'],
    ['preferite', 'Preferite', 'stella'],
    ['difficili', 'Difficili', 'bandiera'],
  ].map(([k, nome, ic]) => {
    const n = contaQuali(k);
    return `<button type="button" class="scorciatoia" data-scorciatoia="${k}"${n ? '' : ' disabled'}>
      <span class="nome">${icona(ic)}${esc(nome)}</span>
      <span class="n">${n ? plurale(n, 'domanda', 'domande') : 'nessuna'}</span>
    </button>`;
  }).join('');

  const chipMaterie = materie.map((m) => `
    <label class="scelta materia ${m.classe}">
      <input type="checkbox" name="materia" value="${esc(m.id)}"${f.materie.includes(m.id) ? ' checked' : ''}>
      <span><span class="pallino" aria-hidden="true"></span>${esc(m.nome)} <span class="n">${m.n}</span></span>
    </label>`).join('');

  const gruppiCap = materie.map((m) => `
    <details class="gruppo-cap ${m.classe}" data-materia="${esc(m.id)}"${f.materie.includes(m.id) ? '' : ' hidden'}>
      <summary>${icona('chevron', 'chevron')}<span>${esc(m.nome)}</span><span class="stato-cap" data-stato-cap="${esc(m.id)}"></span></summary>
      <div class="azioni-cap">
        <button type="button" class="link-bottone" data-cap-tutti="${esc(m.id)}">Seleziona tutti</button>
        <button type="button" class="link-bottone" data-cap-nessuno="${esc(m.id)}">Nessuno</button>
      </div>
      <ul class="lista-cap">
        ${m.capitoli.map((c) => `<li><label>
          <input type="checkbox" name="cap" value="${esc(c.id)}"${f.capEsclusi.includes(c.id) ? '' : ' checked'}${c.n ? '' : ' disabled'}>
          <span class="cap-id">${esc(c.codice)}</span>
          <span class="${c.n ? '' : 'vuoto'}">${esc(c.titolo)}</span>
          <span class="n" aria-label="${plurale(c.n, 'domanda', 'domande')}">${c.n}</span>
        </label></li>`).join('')}
      </ul>
    </details>`).join('');

  const radio = (nome, valore, etichetta, scelto) => `
    <label class="scelta"><input type="radio" name="${nome}" value="${esc(valore)}"${scelto ? ' checked' : ''}>
    <span>${icona('spunta', 'spunta')}${esc(etichetta)}</span></label>`;

  const html = `
    <h1 class="titolo-pagina">Esercizio</h1>
    <p class="sottotitolo">Una domanda alla volta: tocchi un'opzione e vedi subito se è giusta, con la spiegazione.</p>
    ${ripresa}
    <section aria-labelledby="t-scorc">
      <h2 id="t-scorc" class="etichetta">Scorciatoie</h2>
      <div class="scorciatoie">${scorciatoie}</div>
    </section>
    <form class="carta sezione" id="form-esercizio" novalidate>
      <h2 class="sr">Scegli le domande</h2>
      <fieldset class="gruppo-form">
        <legend class="etichetta">Materie</legend>
        <div class="scelte">${chipMaterie}</div>
      </fieldset>
      <fieldset class="gruppo-form">
        <legend class="etichetta">Capitoli</legend>
        <p class="piccolo muto" style="margin:0">Apri una materia per scegliere i capitoli.</p>
        <div id="gruppi-cap">${gruppiCap}</div>
      </fieldset>
      <fieldset class="gruppo-form">
        <legend class="etichetta">Quali domande</legend>
        <div class="scelte">${Object.entries(QUALI).map(([k, v]) => radio('quali', k, v.nome, f.quali === k)).join('')}</div>
      </fieldset>
      <fieldset class="gruppo-form">
        <legend class="etichetta">Provenienza</legend>
        <div class="scelte">${radio('fonte', 'tutte', 'Tutte', f.fonte !== 'compiti')}${radio('fonte', 'compiti', 'Solo domande dei compiti', f.fonte === 'compiti')}</div>
        <p class="piccolo muto" style="margin:8px 0 0">${(() => { const n = contaAllenamento(); return n ? `Nell'archivio ci sono ${plurale(n, 'domanda d\'allenamento', 'domande d\'allenamento')}, scritte sul modello dei compiti.` : 'Per ora tutte le domande vengono dai compiti degli anni precedenti.'; })()}</p>
      </fieldset>
      <fieldset class="gruppo-form">
        <legend class="etichetta">Quante</legend>
        <div class="scelte">${['10', '20', '50', 'tutte'].map((n) => radio('quante', n, n === 'tutte' ? 'Tutte' : n, f.quante === n)).join('')}</div>
      </fieldset>
      <fieldset class="gruppo-form">
        <legend class="etichetta">Ordine</legend>
        <div class="scelte">${radio('ordine', 'casuale', 'Casuale', f.ordine === 'casuale')}${radio('ordine', 'manuale', 'Come nel manuale', f.ordine === 'manuale')}</div>
      </fieldset>
      <div class="riepilogo-scelta">
        <p id="riassunto-scelta" aria-live="polite"></p>
        <button type="submit" class="bottone primario" id="b-inizia">Inizia ${icona('avanti')}</button>
      </div>
    </form>`;

  function monta(root, api) {
    const form = root.querySelector('#form-esercizio');

    const leggi = () => {
      const fd = new FormData(form);
      const materieSel = fd.getAll('materia');
      const tuttiCap = [...form.querySelectorAll('input[name="cap"]')];
      return {
        materie: materieSel,
        capEsclusi: tuttiCap.filter((c) => !c.checked && !c.disabled).map((c) => c.value),
        quali: fd.get('quali') || 'tutte',
        quante: fd.get('quante') || '20',
        ordine: fd.get('ordine') || 'casuale',
        fonte: fd.get('fonte') === 'compiti' ? 'compiti' : 'tutte',
      };
    };

    const aggiorna = () => {
      const nf = leggi();
      archivio.stato.filtri = nf;
      salva();
      for (const m of materie) {
        const g = form.querySelector(`.gruppo-cap[data-materia="${CSS.escape(m.id)}"]`);
        g.hidden = !nf.materie.includes(m.id);
        const caps = m.capitoli.filter((c) => c.n > 0);
        const sel = caps.filter((c) => !nf.capEsclusi.includes(c.id)).length;
        g.querySelector('[data-stato-cap]').textContent = sel === caps.length ? `tutti i capitoli (${caps.length})` : `${sel} di ${caps.length} capitoli`;
      }
      const n = insieme(nf).length;
      const fai = nf.quante === 'tutte' ? n : Math.min(n, Number(nf.quante));
      const p = root.querySelector('#riassunto-scelta');
      p.innerHTML = n
        ? `<strong>${n}</strong> ${n === 1 ? 'disponibile' : 'disponibili'} · ne farai <strong>${fai}</strong>`
        : 'Nessuna domanda con queste scelte.';
      root.querySelector('#b-inizia').disabled = !n;
    };

    form.addEventListener('change', aggiorna, { signal: api.signal });
    form.addEventListener('click', (e) => {
      const tutti = e.target.closest('[data-cap-tutti]');
      const nessuno = e.target.closest('[data-cap-nessuno]');
      const b = tutti || nessuno;
      if (!b) return;
      const mid = b.dataset.capTutti || b.dataset.capNessuno;
      form.querySelectorAll(`.gruppo-cap[data-materia="${CSS.escape(mid)}"] input[name="cap"]:not(:disabled)`)
        .forEach((c) => { c.checked = !!tutti; });
      aggiorna();
    }, { signal: api.signal });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const nf = leggi();
      let scelte = insieme(nf);
      if (!scelte.length) return;
      scelte = nf.ordine === 'manuale' ? scelte.slice().sort((a, b) => a._ordine - b._ordine) : mescola(scelte);
      if (nf.quante !== 'tutte') {
        // Con l'ordine del manuale si prende un campione casuale, poi lo si rimette in ordine.
        if (nf.ordine === 'manuale') {
          scelte = mescola(scelte).slice(0, Number(nf.quante)).sort((a, b) => a._ordine - b._ordine);
        } else {
          scelte = scelte.slice(0, Number(nf.quante));
        }
      }
      avviaSessione(scelte.map((q) => q.id), { titolo: nf.quali === 'tutte' ? 'Esercizio' : QUALI[nf.quali].nome });
      api.naviga('/esercizio/domanda');
    }, { signal: api.signal });

    root.querySelector('.scorciatoie').addEventListener('click', (e) => {
      const b = e.target.closest('[data-scorciatoia]');
      if (!b || b.disabled) return;
      if (avviaScorciatoia(b.dataset.scorciatoia)) api.naviga('/esercizio/domanda');
    }, { signal: api.signal });

    aggiorna();
  }

  return { titolo: 'Esercizio', sezione: 'esercizio', html, monta };
}

/* ---------- Vista: una domanda alla volta ---------- */
export function vistaSessione() {
  const s = sessioneValida();
  if (!s) return { redirect: '/esercizio' };
  if (s.finita) { s.finita = false; salva(); }

  const html = `
    <h1 class="sr">Esercizio</h1>
    <div class="testa-sessione">
      <div class="riga-su">
        <span class="etichetta">${esc(s.titolo)}</span>
        <button type="button" class="link-bottone" data-azione="termina">Termina</button>
      </div>
      <div class="avanzamento" id="avanzamento" role="progressbar" aria-label="Avanzamento della sessione" aria-valuemin="0">
        <span class="ok"></span><span class="ko"></span>
      </div>
      <p class="conteggi" id="conteggi"></p>
    </div>
    <div id="area-domanda"></div>
    <div id="area-scheda"></div>
    <div class="barra-azioni">
      <div class="dentro">
        <button type="button" class="bottone" data-azione="indietro" aria-label="Indietro">${icona('indietro')}<span class="testo-lungo">Indietro</span></button>
        <button type="button" class="bottone solo-icona" data-azione="preferita" aria-label="Preferita" title="Preferita" aria-pressed="false">${icona('stella', 'stella-vuota')}${icona('stellaPiena', 'stella-piena')}<span class="lbl">Preferita</span></button>
        <button type="button" class="bottone solo-icona" data-azione="difficile" aria-label="Segnala come difficile" title="Segnala come difficile" aria-pressed="false">${icona('bandiera')}<span class="lbl">Difficile</span></button>
        <button type="button" class="bottone primario avanti" data-azione="avanti">Avanti ${icona('avanti')}</button>
      </div>
    </div>`;

  function monta(root, api) {
    const areaD = root.querySelector('#area-domanda');
    const areaS = root.querySelector('#area-scheda');
    const bInd = root.querySelector('[data-azione="indietro"]');
    const bPref = root.querySelector('[data-azione="preferita"]');
    const bDiff = root.querySelector('[data-azione="difficile"]');
    const bAvanti = root.querySelector('[data-azione="avanti"]');

    const corrente = () => DB.perId.get(s.ids[s.i]);

    const aggiornaTesta = () => {
      const c = conteggi(s);
      const av = root.querySelector('#avanzamento');
      av.querySelector('.ok').style.width = `${(c.giuste / c.totale) * 100}%`;
      av.querySelector('.ko').style.width = `${(c.sbagliate / c.totale) * 100}%`;
      av.setAttribute('aria-valuemax', String(c.totale));
      av.setAttribute('aria-valuenow', String(c.risposte));
      av.setAttribute('aria-valuetext', `${c.risposte} risposte su ${c.totale}: ${c.giuste} giuste, ${c.sbagliate} sbagliate`);
      root.querySelector('#conteggi').innerHTML = `
        <span class="pos">Domanda ${s.i + 1} di ${c.totale}</span>
        <span class="ok">✓ ${c.giuste} ${c.giuste === 1 ? 'giusta' : 'giuste'}</span>
        <span class="ko">✗ ${c.sbagliate} ${c.sbagliate === 1 ? 'sbagliata' : 'sbagliate'}</span>`;
    };

    const aggiornaBottoni = () => {
      const q = corrente();
      bInd.disabled = s.i === 0;
      bPref.setAttribute('aria-pressed', String(preferita(q.id)));
      bDiff.setAttribute('aria-pressed', String(difficile(q.id)));
      const ultima = s.i === s.ids.length - 1;
      bAvanti.innerHTML = ultima ? `Fine ${icona('avanti')}` : `Avanti ${icona('avanti')}`;
    };

    const disegnaDomanda = (fuoco) => {
      const q = corrente();
      const scelta = s.risposte[q.id];
      const risposta = scelta !== undefined;
      areaD.innerHTML = `
        <article class="domanda-carta" aria-labelledby="dq">
          ${metaDomanda(q)}
          <h2 class="testo-domanda" id="dq" tabindex="-1">${testo(q.d)}</h2>
          ${opzioniHTML(q, { modo: risposta ? 'corretta' : 'domanda', scelta: risposta ? scelta : null, etichettaId: 'dq' })}
        </article>`;
      areaS.innerHTML = risposta ? schedaHTML(q, scelta) : '';
      aggiornaTesta();
      aggiornaBottoni();
      if (fuoco) {
        window.scrollTo({ top: 0 });
        areaD.querySelector('#dq').focus({ preventScroll: true });
      }
    };

    const rispondi = (i) => {
      const q = corrente();
      if (s.risposte[q.id] !== undefined || i == null || i >= q.o.length) return;
      s.risposte[q.id] = i;
      const giusta = i === q.r;
      registra(q.id, i, giusta);
      salva();
      correggiOpzioni(areaD.querySelector('.opzioni'), q, i);
      areaS.innerHTML = schedaHTML(q, i);
      aggiornaTesta();
      annuncia(giusta
        ? `Giusto. La risposta ${lettera(q.r)} è corretta.`
        : `Sbagliato. Hai scelto ${lettera(i)}. La risposta giusta è ${lettera(q.r)}: ${q.o[q.r]}.`);
    };

    const vai = (delta) => {
      const j = s.i + delta;
      if (j < 0) return;
      if (j >= s.ids.length) { api.naviga('/esercizio/fine'); return; }
      s.i = j;
      salva();
      disegnaDomanda(true);
    };

    root.addEventListener('click', async (e) => {
      const op = e.target.closest('.opzione[role="radio"]');
      if (op && areaD.contains(op)) {
        if (op.getAttribute('aria-disabled') !== 'true') rispondi(Number(op.dataset.i));
        return;
      }
      const b = e.target.closest('[data-azione]');
      if (!b) return;
      const q = corrente();
      switch (b.dataset.azione) {
        case 'avanti': vai(1); break;
        case 'indietro': vai(-1); break;
        case 'preferita': {
          const v = cambiaPreferita(q.id);
          b.setAttribute('aria-pressed', String(v));
          annuncia(v ? 'Aggiunta alle preferite.' : 'Tolta dalle preferite.');
          break;
        }
        case 'difficile': {
          const v = cambiaDifficile(q.id);
          b.setAttribute('aria-pressed', String(v));
          annuncia(v ? 'Segnalata come difficile.' : 'Non è più segnalata come difficile.');
          break;
        }
        case 'termina': {
          const c = conteggi(s);
          if (c.risposte < c.totale) {
            const ok = await conferma({
              titolo: 'Terminare la sessione?',
              testo: `Hai risposto a ${c.risposte} domande su ${c.totale}. Vedrai il riepilogo di quelle fatte.`,
              si: 'Termina', no: 'Continua',
            });
            if (!ok) return;
          }
          api.naviga('/esercizio/fine');
          break;
        }
        default: break;
      }
    }, { signal: api.signal });

    api.tasti((e) => {
      const q = corrente();
      const risposta = s.risposte[q.id] !== undefined;
      if (frecceRadio(e, { assi: 'verticale' })) return;
      const t = document.activeElement;
      const suOpzione = t?.getAttribute?.('role') === 'radio';
      if (e.key === 'Enter') {
        // Invio: «Avanti», tranne quando il fuoco è su un altro comando.
        const altroComando = t && t !== document.body && t.matches('button, a, summary, input, select, textarea') && !suOpzione;
        if (altroComando) return;
        if (suOpzione && !risposta) return; // Invio sull'opzione: la sceglie
        if (risposta) { e.preventDefault(); vai(1); }
        return;
      }
      if (e.key === 'ArrowRight') { e.preventDefault(); vai(1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); vai(-1); return; }
      const i = indiceDaTasto(e.key, q.o.length);
      if (i !== null && !risposta) {
        e.preventDefault();
        rispondi(i);
        areaD.querySelector(`.opzione[data-i="${i}"]`)?.focus({ preventScroll: true });
      }
    });

    disegnaDomanda(false);
  }

  return { titolo: 'Esercizio', sezione: 'esercizio', html, monta, immersivo: true };
}

/* ---------- Vista: riepilogo ---------- */
export function vistaRiepilogo() {
  const s = sessioneValida();
  if (!s) return { redirect: '/esercizio' };
  s.finita = true;
  salva();
  const c = conteggi(s);
  const saltate = c.totale - c.risposte;
  const p = perc(c.giuste, c.risposte);
  const sbagliate = s.ids.filter((id) => s.risposte[id] !== undefined && s.risposte[id] !== DB.perId.get(id).r);

  const righe = s.ids.map((id, k) => {
    const q = DB.perId.get(id);
    const r = s.risposte[id];
    const esito = r === undefined
      ? '<span class="esito-breve vuota">— Saltata</span>'
      : r === q.r ? '<span class="esito-breve ok">✓ Giusta</span>' : '<span class="esito-breve ko">✗ Sbagliata</span>';
    return `<li><button type="button" data-vai="${k}">
      <span class="n">${k + 1}</span>${esito}<span class="t">${esc(abbrevia(q.d, 160))}</span>
    </button></li>`;
  }).join('');

  const html = `
    <h1 class="titolo-pagina" data-fuoco>Riepilogo</h1>
    <p class="sottotitolo">${esc(s.titolo)}</p>
    <div class="carta">
      <p class="etichetta">Risposte giuste</p>
      <div class="punteggio-grande"><span class="n">${p === null ? '—' : `${p}%`}</span></div>
      <p>${c.risposte
        ? `Hai risposto a ${plurale(c.risposte, 'domanda', 'domande')} su ${c.totale}: <strong style="color:var(--giusto)">✓ ${c.giuste} ${c.giuste === 1 ? 'giusta' : 'giuste'}</strong>, <strong style="color:var(--sbagliato)">✗ ${c.sbagliate} ${c.sbagliate === 1 ? 'sbagliata' : 'sbagliate'}</strong>${saltate ? `, ${saltate} ${saltate === 1 ? 'saltata' : 'saltate'}` : ''}.`
        : 'Non hai risposto a nessuna domanda.'}</p>
      <div class="fila-bottoni">
        ${sbagliate.length ? `<button type="button" class="bottone primario" data-azione="ripeti">${icona('ripeti')}Ripeti le sbagliate <span class="conta">${sbagliate.length}</span></button>` : ''}
        <a class="bottone${sbagliate.length ? '' : ' primario'}" href="#/esercizio">Nuova scelta</a>
        <a class="bottone leggero" href="#/home">Home</a>
      </div>
    </div>
    <section class="sezione" aria-labelledby="t-lista">
      <h2 id="t-lista">Le domande della sessione</h2>
      <p class="piccolo muto">Tocca una domanda per rivederla.</p>
      <ol class="lista-riepilogo">${righe}</ol>
    </section>`;

  function monta(root, api) {
    root.addEventListener('click', (e) => {
      const v = e.target.closest('[data-vai]');
      if (v) {
        s.i = Number(v.dataset.vai);
        s.finita = false;
        salva();
        api.naviga('/esercizio/domanda');
        return;
      }
      if (e.target.closest('[data-azione="ripeti"]')) {
        avviaSessione(mescola(sbagliate), { titolo: 'Ripeti le sbagliate' });
        api.naviga('/esercizio/domanda');
      }
    }, { signal: api.signal });
  }

  return { titolo: 'Riepilogo', sezione: 'esercizio', html, monta };
}

/* Usata dall'elenco: apre una domanda in modalità esercizio, dentro la lista filtrata. */
export function apriDaElenco(ids, i) {
  avviaSessione(ids, { titolo: 'Dall\'elenco', i });
}

export { classeMateria };
