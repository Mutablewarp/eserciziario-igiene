// Home, Progressi, Elenco domande, Info.

import { DB, materieConDomande, contaAllenamento } from './dati.js';
import { archivio, stat, esitoUltimo, preferita, difficile, daRipassare, maiVista, azzera } from './archivio.js';
import { esc, perc, plurale, normalizza, evidenzia, dataOra, dataBreve, dataOraBreve, orologio } from './util.js';
import { icona, chip, metaDomanda, barra, conferma, avviso } from './ui.js';
import { contaQuali, avviaScorciatoia, apriDaElenco } from './esercizio.js';
import { provaInCorso, rimasto, descriviFormato } from './prove.js';
import { statOrale } from './orale.js';
import { htmlRiquadroManuale, montaRiquadroManuale } from './manuale.js';

/* ---------- Statistiche ---------- */
function statInsieme(domande) {
  let viste = 0; let giuste = 0; let sbagliate = 0;
  for (const q of domande) {
    const s = stat(q.id);
    if (s?.v) viste++;
    const e = esitoUltimo(q.id);
    if (e === true) giuste++;
    else if (e === false) sbagliate++;
  }
  return { totale: domande.length, viste, giuste, sbagliate, perc: perc(giuste, giuste + sbagliate) };
}

function bannerProve() {
  const out = [];
  const e = provaInCorso('esame');
  if (e) {
    const r = rimasto(e);
    out.push(`<div class="banner" role="region" aria-label="Esame in corso">
      <p>Esame in corso <span class="muto">· ${r > 0 ? `${orologio(r)} rimasti` : 'tempo scaduto'}</span></p>
      <a class="bottone primario" href="#/esame/prova">Torna all'esame ${icona('avanti')}</a>
    </div>`);
  }
  const s = provaInCorso('simulazione');
  if (s) {
    out.push(`<div class="banner" role="region" aria-label="Simulazione in corso">
      <p>Simulazione in corso <span class="muto">· ${Object.keys(s.risposte).length} risposte su ${s.ids.length}${s.pausaDa ? ' · in pausa' : ''}</span></p>
      <a class="bottone primario" href="#/simulazione/prova">Riprendi ${icona('avanti')}</a>
    </div>`);
  }
  return out.join('');
}

/* ================= HOME ================= */
export function vistaHome() {
  const tutte = statInsieme(DB.domande);
  const materie = materieConDomande();
  const errori = contaQuali('errori');
  const storico = archivio.stato.storico;
  const ultimoEsame = [...storico].reverse().find((r) => r.tipo === 'esame');
  const ultimaSim = [...storico].reverse().find((r) => r.tipo === 'simulazione');
  const sess = archivio.stato.sessione;
  const sessioneAperta = sess && !sess.finita && Array.isArray(sess.ids) && sess.ids.some((id) => DB.perId.has(id));

  const righeMaterie = materie.map((m) => {
    const st = statInsieme(DB.domande.filter((q) => q._materia === m.id));
    return `<div class="riga-stat ${m.classe}">
      ${chip(m.id)}
      <span class="valore">${st.perc === null ? 'non ancora' : `${st.perc}% giuste`}</span>
      ${barra(st.perc ?? 0, { etichetta: st.perc === null ? `${m.nome}: nessuna risposta` : `${m.nome}: ${st.perc}% di risposte giuste` })}
    </div>`;
  }).join('');

  const esitoBreve = (r) => r.ammesso
    ? `<span class="si-no si">✓ ${r.tipo === 'esame' ? 'Ammesso' : 'Sopra soglia'}</span>`
    : `<span class="si-no no">✗ ${r.tipo === 'esame' ? 'Non ammesso' : 'Sotto soglia'}</span>`;

  const html = `
    <section class="intro">
      <p class="etichetta">Scritto · 30 domande in 30 minuti · soglia 18</p>
      <h1>Eserciziario</h1>
      <p>Igiene, Medicina del Lavoro e Statistica medica.</p>
    </section>
    ${bannerProve()}
    ${sessioneAperta ? `<p class="piccolo" style="margin:-4px 0 14px"><a href="#/esercizio/domanda">Riprendi la sessione di esercizio in corso</a></p>` : ''}
    <nav class="modi" aria-label="Modalità">
      <a class="modo modo-esercizio" href="#/esercizio">
        <span class="numero" aria-hidden="true">01</span>
        <h2>Esercizio</h2>
        <p>Una domanda alla volta, con la spiegazione subito dopo la risposta.</p>
        <span class="freccia" aria-hidden="true">${icona('avanti')}</span>
      </a>
      <a class="modo modo-simulazione" href="#/simulazione">
        <span class="numero" aria-hidden="true">02</span>
        <h2>Simulazione</h2>
        <p>30 domande in 30 minuti, con pausa e correzione completa alla fine.</p>
        <span class="freccia" aria-hidden="true">${icona('avanti')}</span>
      </a>
      <a class="modo modo-esame" href="#/esame">
        <span class="numero" aria-hidden="true">03</span>
        <h2>Esame</h2>
        <p>Come lo scritto vero: tempo che non si ferma, niente aiuti, «Invia» in fondo.</p>
        <span class="freccia" aria-hidden="true">${icona('avanti')}</span>
      </a>
      <a class="modo modo-orale" href="#/orale">
        <span class="numero" aria-hidden="true">04</span>
        <h2>Orale</h2>
        <p>Domande aperte: rispondi a voce o per iscritto e controlla i punti chiave.</p>
        <span class="freccia" aria-hidden="true">${icona('avanti')}</span>
      </a>
    </nav>
    <button type="button" class="ripassa" data-azione="ripassa"${errori ? '' : ' disabled'}>
      <span>${errori ? 'Ripassa gli errori' : 'Ripassa gli errori: per ora nessuno'}</span>
      <span class="conta" aria-label="${plurale(errori, 'errore', 'errori')} da ripassare">${errori}</span>
    </button>
    <div class="home-griglia">
      <section class="sezione carta" aria-labelledby="t-prog">
        <h2 id="t-prog">I tuoi progressi</h2>
        <div class="sintesi-righe">
          <div class="riga-stat">
            <span>Domande viste</span>
            <span class="valore">${tutte.viste} su ${tutte.totale}</span>
            ${barra(perc(tutte.viste, tutte.totale) ?? 0, { etichetta: `${tutte.viste} domande viste su ${tutte.totale}` })}
          </div>
          ${righeMaterie}
        </div>
        <p class="piccolo muto" style="margin:12px 0 0">Percentuale di giuste all'ultimo tentativo, sulle domande a cui hai risposto. <a href="#/progressi">Tutti i progressi</a></p>
      </section>
      <section class="sezione carta" aria-labelledby="t-ultimo">
        <h2 id="t-ultimo">Ultimo esame</h2>
        ${ultimoEsame ? `
          <div class="ultimo-esame">
            <div>
              <div class="punteggio-grande" style="margin:0 0 6px"><span class="n" style="font-size:2.6rem">${ultimoEsame.punti}</span><span class="su" style="font-size:1.2rem">/${ultimoEsame.totale}</span></div>
              ${esitoBreve(ultimoEsame)}
              <p class="piccolo muto" style="margin:6px 0 0">${esc(dataOra(ultimoEsame.data))}</p>
            </div>
            <a class="bottone" href="#/risultato/${ultimoEsame.id}">Rivedi</a>
          </div>`
        : `<p class="muto">Non hai ancora fatto un esame. Quando ti senti pronto, provalo in condizioni reali.</p>
           <a class="bottone" href="#/esame">Vai all'esame</a>`}
        ${ultimaSim ? `<p class="piccolo muto" style="margin:14px 0 0">Ultima simulazione: <a href="#/risultato/${ultimaSim.id}">${ultimaSim.punti}/${ultimaSim.totale}</a> · ${esc(dataBreve(ultimaSim.data))}</p>` : ''}
      </section>
    </div>`;

  function monta(root, api) {
    root.querySelector('[data-azione="ripassa"]').addEventListener('click', () => {
      if (avviaScorciatoia('errori')) api.naviga('/esercizio/domanda');
    }, { signal: api.signal });
  }

  return { titolo: '', sezione: 'home', html, monta, classe: 'pagina-larga' };
}

/* ================= PROGRESSI ================= */
function graficoSVG(punti, larghezza) {
  const W = Math.max(280, Math.round(larghezza));
  const H = 220;
  const L = 30; const R = 12; const T = 12; const B = 30;
  const n = punti.length;
  const x = (i) => (n === 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (n - 1));
  const y = (v) => T + ((30 - v) * (H - T - B)) / 30;
  const griglia = [0, 6, 12, 24, 30].map((v) => `
    <line class="griglia-g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>
    <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const soglia = `<line class="soglia" x1="${L}" x2="${W - R}" y1="${y(18)}" y2="${y(18)}"/>
    <text class="testo-soglia" x="${L - 6}" y="${y(18) + 4}" text-anchor="end">18</text>`;
  const linea = n > 1 ? `<polyline class="linea" points="${punti.map((p, i) => `${x(i).toFixed(1)},${y(p.su30).toFixed(1)}`).join(' ')}"/>` : '';
  const segni = punti.map((p, i) => {
    const cx = x(i).toFixed(1); const cy = y(p.su30).toFixed(1);
    const titolo = `<title>${esc(dataOra(p.data))} · ${p.tipo === 'esame' ? 'Esame' : 'Simulazione'} · ${p.punti}/${p.totale}</title>`;
    return p.tipo === 'esame'
      ? `<circle class="punto-esame" cx="${cx}" cy="${cy}" r="5.5">${titolo}</circle>`
      : `<rect class="punto-sim" x="${(cx - 5).toFixed(1)}" y="${(cy - 5).toFixed(1)}" width="10" height="10" transform="rotate(45 ${cx} ${cy})">${titolo}</rect>`;
  }).join('');
  // Etichette delle date: prima, ultima e alcune in mezzo, senza sovrapporle.
  const passo = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L - R) / 70))));
  const date = punti.map((p, i) => ((i % passo === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < passo && i !== 0)
    ? `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="${n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${esc(dataBreve(p.data))}</text>` : '')).join('');
  const ultimo = punti[n - 1];
  const descr = `Andamento dei punteggi su 30 in ${plurale(n, 'prova', 'prove')}. Ultima: ${String(ultimo.su30).replace('.', ',')} su 30. Soglia 18.`;
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(descr)}">
    <line class="asse" x1="${L}" x2="${L}" y1="${T}" y2="${H - B}"/>
    ${griglia}${soglia}${linea}${segni}${date}
  </svg>`;
}

export function vistaProgressi() {
  const materie = materieConDomande();
  const tutte = statInsieme(DB.domande);
  const storico = archivio.stato.storico;

  const blocchi = materie.map((m) => {
    const st = statInsieme(DB.domande.filter((q) => q._materia === m.id));
    const caps = m.capitoli.filter((c) => c.n > 0).map((c) => {
      const sc = statInsieme(DB.domande.filter((q) => q._cap === c.id));
      return `<li>
        <div class="titolo-cap"><span class="cap-id">${esc(c.codice)}</span><span>${esc(c.titolo)}</span></div>
        <div class="dati-cap">
          <span>viste ${sc.viste}/${sc.totale}</span>
          <span class="ok">✓ ${sc.giuste}</span>
          <span class="ko">✗ ${sc.sbagliate}</span>
          <span class="${sc.perc === null ? 'zero' : ''}">${sc.perc === null ? '—' : `${sc.perc}%`}</span>
        </div>
        ${barra(sc.perc ?? 0, { classe: 'sottile', etichetta: sc.perc === null ? `${c.codice}: nessuna risposta` : `${c.codice}: ${sc.perc}% giuste` })}
      </li>`;
    }).join('');
    return `<section class="carta blocco-materia ${m.classe}" aria-labelledby="pm-${esc(m.id)}">
      <div class="testa-materia">
        <h3 id="pm-${esc(m.id)}" style="margin:0">${esc(m.nome)}</h3>
        <div class="numeri">
          <span>Viste <strong>${st.viste}</strong>/${st.totale}</span>
          <span class="ok">✓ Giuste <strong>${st.giuste}</strong></span>
          <span class="ko">✗ Sbagliate <strong>${st.sbagliate}</strong></span>
          <span><strong>${st.perc === null ? '—' : `${st.perc}%`}</strong> giuste</span>
        </div>
        ${barra(st.perc ?? 0, { etichetta: st.perc === null ? `${m.nome}: nessuna risposta` : `${m.nome}: ${st.perc}% giuste` })}
      </div>
      <details>
        <summary>Capitoli (${m.capitoli.filter((c) => c.n > 0).length})${icona('chevron', 'chevron')}</summary>
        <ul class="righe-cap">${caps}</ul>
      </details>
    </section>`;
  }).join('');

  const righeStorico = [...storico].reverse().map((r) => `
    <tr>
      <td class="data-storico"><a href="#/risultato/${r.id}">${esc(dataOraBreve(r.data))}</a></td>
      <td>${r.tipo === 'esame' ? 'Esame' : `Simulazione <span class="muto piccolo">${esc(descriviFormato(r.formato))}</span>`}</td>
      <td class="cifre">${r.punti}/${r.totale}</td>
      <td>${r.ammesso ? '<span class="si-no si">✓ Sì</span>' : '<span class="si-no no">✗ No</span>'}</td>
    </tr>`).join('');

  const html = `
    <h1 class="titolo-pagina">Progressi</h1>
    <p class="sottotitolo">Hai visto <strong>${tutte.viste}</strong> domande su ${tutte.totale}. Giuste e sbagliate si contano all'ultimo tentativo di ogni domanda.</p>
    <section aria-labelledby="t-materie">
      <h2 id="t-materie" class="sr">Per materia e capitolo</h2>
      ${blocchi}
    </section>
    ${(() => {
      const so = statOrale();
      if (!so.totale) return '';
      return `<section class="sezione carta" aria-labelledby="t-orale">
        <h2 id="t-orale">Orale</h2>
        <p class="muto">Hai provato <strong>${so.provate}</strong> domande su ${so.totale}${so.perc !== null ? `; all'ultimo tentativo hai toccato in media il <strong>${so.perc}%</strong> dei punti chiave` : ''}.</p>
        <ul class="righe-orale">
          ${so.righe.map((r) => `<li class="${DB.materiaPerId.get(r.q._materia)?.classe || 'm-altra'}">
            <div class="titolo-cap">${chip(r.q._materia)}<span>${esc(r.q.domanda)}</span></div>
            <div class="dati-cap">${r.tentativi
              ? `<span>${plurale(r.tentativi, 'tentativo', 'tentativi')}</span><span>ultimo ${r.ultimo.n}/${r.tot}</span><span>migliore ${r.migliore}/${r.tot}</span>`
              : '<span class="zero">mai provata</span>'}</div>
            ${barra(r.ultimo ? (r.ultimo.n / r.tot) * 100 : 0, { classe: 'sottile', etichetta: r.ultimo ? `ultimo tentativo ${r.ultimo.n} su ${r.tot}` : 'mai provata' })}
          </li>`).join('')}
        </ul>
        <a class="bottone" href="#/orale">Vai all'orale</a>
      </section>`;
    })()}
    <section class="sezione carta" aria-labelledby="t-storico">
      <h2 id="t-storico">Storico di esami e simulazioni</h2>
      ${storico.length ? `
        <div id="grafico" style="margin:8px 0 6px"></div>
        <ul class="legenda" aria-hidden="true" style="margin-bottom:14px">
          <li><svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5" fill="currentColor"/></svg>Esame</li>
          <li><svg width="14" height="14" viewBox="0 0 14 14"><rect x="3" y="3" width="8" height="8" transform="rotate(45 7 7)" fill="none" stroke="currentColor" stroke-width="2"/></svg>Simulazione (punteggio riportato su 30)</li>
          <li><svg width="22" height="14" viewBox="0 0 22 14"><line x1="0" x2="22" y1="7" y2="7" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4"/></svg>Soglia 18</li>
        </ul>
        <div style="overflow-x:auto">
          <table class="tabella-storico">
            <thead><tr><th scope="col">Data</th><th scope="col">Prova</th><th scope="col">Punti</th><th scope="col">Ammesso</th></tr></thead>
            <tbody>${righeStorico}</tbody>
          </table>
        </div>`
      : '<p class="muto">Ancora nessuna prova. Fai una simulazione o un esame e qui vedrai l\'andamento.</p>'}
    </section>
    <section class="sezione carta" aria-labelledby="t-azzera">
      <h2 id="t-azzera">Ricominciare da capo</h2>
      <p class="muto">Cancella risposte, preferite, segnalazioni e storico salvati su questo dispositivo.</p>
      <button type="button" class="bottone" data-azione="azzera">${icona('cestino')}Azzera i progressi</button>
    </section>`;

  function monta(root, api) {
    const cont = root.querySelector('#grafico');
    if (cont) {
      const punti = storico.slice(-40);
      const disegna = () => { cont.innerHTML = graficoSVG(punti, cont.clientWidth || 600); };
      disegna();
      let rit = 0;
      window.addEventListener('resize', () => { clearTimeout(rit); rit = setTimeout(disegna, 150); }, { signal: api.signal });
    }
    root.querySelector('[data-azione="azzera"]').addEventListener('click', async () => {
      const ok = await conferma({
        titolo: 'Azzerare i progressi?',
        testo: 'Verranno cancellati risposte, preferite, domande difficili, storico degli esami e prove in corso. Non si può annullare.',
        si: 'Azzera', no: 'Annulla',
      });
      if (!ok) return;
      azzera();
      avviso('Progressi azzerati.');
      api.ridisegna();
    }, { signal: api.signal });
  }

  return { titolo: 'Progressi', sezione: 'progressi', html, monta };
}

/* ================= ELENCO ================= */
const filtriElenco = { testo: '', materia: '', cap: '', stato: '', fonte: '' };

const STATI = {
  '': 'Tutte',
  nuove: 'Mai viste',
  errori: 'Da ripassare',
  preferite: 'Preferite',
  difficili: 'Difficili',
};

function testStato(k, id) {
  switch (k) {
    case 'nuove': return maiVista(id);
    case 'errori': return daRipassare(id);
    case 'preferite': return preferita(id);
    case 'difficili': return difficile(id);
    default: return true;
  }
}

function opzioniCapitoli(materia) {
  const mats = materia ? [DB.materiaPerId.get(materia)].filter(Boolean) : materieConDomande();
  return `<option value="">Tutti</option>` + mats.map((m) => `
    <optgroup label="${esc(m.nome)}">
      ${m.capitoli.filter((c) => c.n > 0).map((c) => `<option value="${esc(c.id)}"${filtriElenco.cap === c.id ? ' selected' : ''}>${esc(c.codice)} · ${esc(c.titolo)}</option>`).join('')}
    </optgroup>`).join('');
}

export function vistaElenco() {
  const materie = materieConDomande();
  if (filtriElenco.cap && DB.capitoloPerId.get(filtriElenco.cap)?.materia !== filtriElenco.materia && filtriElenco.materia) filtriElenco.cap = '';

  const html = `
    <h1 class="titolo-pagina">Elenco domande</h1>
    <p class="sottotitolo">Cerca una domanda e toccala per aprirla in modalità esercizio.</p>
    <form class="filtri-elenco" role="search" onsubmit="return false">
      <div class="campo campo-cerca">
        <label for="f-testo">Cerca nel testo</label>
        <input type="search" id="f-testo" autocomplete="off" spellcheck="false" placeholder="es. prevalenza, amianto, chi quadrato" value="${esc(filtriElenco.testo)}">
      </div>
      <div class="campo">
        <label for="f-materia">Materia</label>
        <select id="f-materia">
          <option value="">Tutte</option>
          ${materie.map((m) => `<option value="${esc(m.id)}"${filtriElenco.materia === m.id ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="campo">
        <label for="f-cap">Capitolo</label>
        <select id="f-cap">${opzioniCapitoli(filtriElenco.materia)}</select>
      </div>
      <div class="campo">
        <label for="f-stato">Stato</label>
        <select id="f-stato">${Object.entries(STATI).map(([k, v]) => `<option value="${k}"${filtriElenco.stato === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
      </div>
      <div class="campo">
        <label for="f-fonte">Provenienza</label>
        <select id="f-fonte">
          <option value="">Tutte</option>
          <option value="compiti"${filtriElenco.fonte === 'compiti' ? ' selected' : ''}>Dai compiti</option>
          <option value="allenamento"${filtriElenco.fonte === 'allenamento' ? ' selected' : ''}>Allenamento${contaAllenamento() ? '' : ' (nessuna)'}</option>
        </select>
      </div>
    </form>
    <p class="conta-elenco" id="conta-elenco" aria-live="polite"></p>
    <ul class="lista-elenco" id="lista-elenco"></ul>`;

  function monta(root, api) {
    const lista = root.querySelector('#lista-elenco');
    const conta = root.querySelector('#conta-elenco');
    const fTesto = root.querySelector('#f-testo');
    const fMat = root.querySelector('#f-materia');
    const fCap = root.querySelector('#f-cap');
    const fStato = root.querySelector('#f-stato');
    const fFonte = root.querySelector('#f-fonte');
    let correnti = [];

    const disegna = () => {
      const termini = normalizza(filtriElenco.testo).split(/\s+/).filter(Boolean);
      correnti = DB.domande.filter((q) => {
        if (filtriElenco.materia && q._materia !== filtriElenco.materia) return false;
        if (filtriElenco.cap && q._cap !== filtriElenco.cap) return false;
        if (filtriElenco.stato && !testStato(filtriElenco.stato, q.id)) return false;
        if (filtriElenco.fonte === 'compiti' && q._allenamento) return false;
        if (filtriElenco.fonte === 'allenamento' && !q._allenamento) return false;
        if (termini.length) {
          if (!q._cerca) q._cerca = normalizza(`${q.id} ${q.d} ${q.o.join(' ')}`);
          return termini.every((t) => q._cerca.includes(t));
        }
        return true;
      });
      conta.textContent = correnti.length
        ? `${plurale(correnti.length, 'domanda', 'domande')}${correnti.length < DB.domande.length ? ` su ${DB.domande.length}` : ''}`
        : 'Nessuna domanda corrisponde ai filtri.';
      lista.innerHTML = correnti.map((q, k) => {
        const e = esitoUltimo(q.id);
        const stato = [
          e === true ? '<span class="ok">✓ giusta</span>' : e === false ? '<span class="ko">✗ sbagliata</span>' : (maiVista(q.id) ? '<span class="nuova">mai vista</span>' : ''),
          preferita(q.id) ? '<span class="pref">★ preferita</span>' : '',
          difficile(q.id) ? '<span class="pref">⚑ difficile</span>' : '',
        ].filter(Boolean).join('');
        return `<li><button type="button" class="voce-elenco" data-k="${k}">
          ${metaDomanda(q)}
          <span class="t">${evidenzia(q.d, termini)}</span>
          ${stato ? `<span class="stato-voce">${stato}</span>` : ''}
        </button></li>`;
      }).join('');
    };

    let rit = 0;
    fTesto.addEventListener('input', () => {
      clearTimeout(rit);
      rit = setTimeout(() => { filtriElenco.testo = fTesto.value; disegna(); }, 140);
    }, { signal: api.signal });
    fMat.addEventListener('change', () => {
      filtriElenco.materia = fMat.value;
      if (filtriElenco.cap && DB.capitoloPerId.get(filtriElenco.cap)?.materia !== filtriElenco.materia) filtriElenco.cap = '';
      fCap.innerHTML = opzioniCapitoli(filtriElenco.materia);
      disegna();
    }, { signal: api.signal });
    fCap.addEventListener('change', () => {
      filtriElenco.cap = fCap.value;
      if (fCap.value) {
        const m = DB.capitoloPerId.get(fCap.value)?.materia;
        if (m && !filtriElenco.materia) { filtriElenco.materia = m; fMat.value = m; fCap.innerHTML = opzioniCapitoli(m); }
      }
      disegna();
    }, { signal: api.signal });
    fStato.addEventListener('change', () => { filtriElenco.stato = fStato.value; disegna(); }, { signal: api.signal });
    fFonte.addEventListener('change', () => { filtriElenco.fonte = fFonte.value; disegna(); }, { signal: api.signal });
    lista.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      apriDaElenco(correnti.map((q) => q.id), Number(b.dataset.k));
      api.naviga('/esercizio/domanda');
    }, { signal: api.signal });

    disegna();
  }

  return { titolo: 'Elenco domande', sezione: 'elenco', html, monta };
}

/* ================= INFO ================= */
export function vistaInfo({ impostaTema }) {
  const materie = DB.materie.filter((m) => m.n > 0);
  const tema = archivio.stato.tema || 'auto';
  const radioTema = (v, t) => `<label class="scelta"><input type="radio" name="tema" value="${v}"${tema === v ? ' checked' : ''}><span>${icona('spunta', 'spunta')}${t}</span></label>`;

  const html = `
    <h1 class="titolo-pagina">Info</h1>
    <p class="sottotitolo">Come è fatto l'eserciziario e come usarlo al meglio.</p>
    <section class="carta avviso-ufficiale prosa" aria-labelledby="t-avviso">
      <h2 id="t-avviso">Non è materiale ufficiale</h2>
      <p>L'eserciziario è uno strumento di studio personale e <strong>non è materiale ufficiale del corso</strong>. Può contenere errori: in caso di dubbio fanno fede il manuale e le indicazioni dei docenti.</p>
    </section>
    <section class="sezione carta prosa" aria-labelledby="t-manuale">
      <h2 id="t-manuale">Il manuale (PDF)</h2>
      <p>Collega il PDF del manuale una volta sola: da ogni spiegazione potrai aprirlo alla pagina giusta, dentro il sito.</p>
      ${htmlRiquadroManuale()}
    </section>
    <section class="sezione carta prosa" aria-labelledby="t-come">
      <h2 id="t-come">Come è costruito</h2>
      <ul>
        <li><strong>Fonti delle domande:</strong> i compiti degli anni precedenti, trascritti dalle foto e dai PDF dei moduli d'esame (etichetta «Dai compiti»). Le domande con l'etichetta «Allenamento» sono scritte sul modello dei compiti veri, ma non vengono dai compiti.</li>
        <li><strong>Fonti delle risposte:</strong> il manuale di studio del corso. Ogni domanda rimanda al capitolo e al paragrafo dove ripassare.</li>
        <li><strong>Verifica:</strong> le risposte sono state controllate sul manuale e con una revisione indipendente. Le domande ambigue sono segnalate.</li>
        <li><strong>Segni degli studenti:</strong> quando nelle foto dei compiti c'era una risposta segnata diversa da quella giusta, la scheda lo dice e spiega perché è sbagliata.</li>
      </ul>
      <p class="piccolo muto">Archivio: ${plurale(DB.domande.length, 'domanda', 'domande')} (${materie.map((m) => `${esc(m.nome)} ${m.n}`).join(', ')})${DB.versione ? ` · versione dei dati «${esc(DB.versione)}»` : ''}.</p>
    </section>
    <section class="sezione carta prosa" aria-labelledby="t-scritto">
      <h2 id="t-scritto">Lo scritto</h2>
      <ul>
        <li>30 domande a crocette in 30 minuti, estratte a caso: ${materie.filter((m) => m.domande_esame).map((m) => `${m.domande_esame} di ${esc(m.nome)}`).join(', ')}.</li>
        <li>5 opzioni per domanda, una sola giusta. Si risponde dal cellulare, su un modulo Google.</li>
        <li>Servono almeno 18 risposte giuste per accedere all'orale.</li>
      </ul>
    </section>
    <section class="sezione carta" aria-labelledby="t-tasti">
      <h2 id="t-tasti">Da tastiera</h2>
      <dl class="tasti">
        <dt><kbd>1</kbd>–<kbd>5</kbd> o <kbd>A</kbd>–<kbd>E</kbd></dt><dd>Scegli un'opzione</dd>
        <dt><kbd>Invio</kbd></dt><dd>Avanti, dopo aver risposto (esercizio)</dd>
        <dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Domanda precedente o successiva (esercizio e simulazione)</dd>
        <dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Spostati fra le opzioni</dd>
        <dt><kbd>←</kbd> <kbd>→</kbd> nel manuale</dt><dd>Pagina precedente o successiva; <kbd>+</kbd> e <kbd>−</kbd> per lo zoom, <kbd>Esc</kbd> per tornare alla domanda</dd>
      </dl>
    </section>
    <section class="sezione carta" aria-labelledby="t-tema">
      <h2 id="t-tema">Tema</h2>
      <fieldset>
        <legend class="sr">Tema dei colori</legend>
        <div class="scelte" id="scelta-tema">${radioTema('auto', 'Come il sistema')}${radioTema('chiaro', 'Chiaro')}${radioTema('scuro', 'Scuro')}</div>
      </fieldset>
    </section>
    <section class="sezione carta prosa" aria-labelledby="t-dati">
      <h2 id="t-dati">I tuoi dati</h2>
      <p>I progressi restano solo su questo dispositivo, nella memoria del browser. Non c'è nessun account, nessun tracciamento e nessuna richiesta a server esterni.</p>
      ${archivio.disponibile ? '' : '<p><strong>In questa modalità del browser il salvataggio non è disponibile:</strong> puoi esercitarti, ma i progressi andranno persi quando chiudi la pagina.</p>'}
      <p>Funziona anche offline. Dal telefono puoi aggiungerlo alla schermata Home: su iPhone con Safari, «Condividi» → «Aggiungi alla schermata Home»; su Android con Chrome, menu ⋮ → «Aggiungi a schermata Home».</p>
    </section>`;

  function monta(root, api) {
    root.querySelector('#scelta-tema').addEventListener('change', (e) => {
      if (e.target.name === 'tema') impostaTema(e.target.value);
    }, { signal: api.signal });
    montaRiquadroManuale(root, api);
  }

  return { titolo: 'Info', sezione: 'info', html, monta };
}

