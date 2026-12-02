# Eserciziario · Igiene, Medicina del Lavoro e Statistica medica

Un eserciziario interattivo per lo scritto e l'orale del corso integrato **21343 «Igiene, Medicina del Lavoro e Statistica medica»** (Medicina e Chirurgia, Università di Palermo, canale Chirone).

**Sito:** https://mutablewarp.github.io/eserciziario-igiene/

Funziona da telefono e da computer, anche senza connessione. Sul telefono, dal menu del browser, scegli «Aggiungi a schermata Home».

## Cosa contiene

- **436 domande dai compiti degli anni precedenti**, trascritte da foto e screenshot di compiti reali (Igiene 225, Medicina del Lavoro 94, Statistica 117).
- **224 domande d'allenamento** scritte sul modello di quelle vere. Coprono gli argomenti del programma che i compiti toccano poco e hanno l'etichetta «Allenamento».
- **111 domande d'orale** a risposta aperta, con punti chiave, risposta modello, domande di approfondimento ed errori da evitare.

Ogni domanda a crocette ha sempre la stessa scheda di spiegazione:
1. risposta giusta;
2. perché è giusta;
3. perché le altre sono sbagliate;
4. spiegato semplice;
5. calcolo passo per passo (per le domande di calcolo);
6. frase da ricordare;
7. rimando al manuale;
8. che cosa avevano segnato gli studenti, quando la loro scelta era sbagliata;
9. avviso, quando la domanda è ambigua.

## Modalità

| Modalità | Come funziona |
|---|---|
| **Esercizio** | Scegli materie, capitoli e numero di domande. La correzione arriva subito, con la spiegazione. Puoi anche ripassare gli errori, le domande mai viste o quelle preferite. |
| **Simulazione** | 30 domande come all'esame (14 di Igiene, 8 di Medicina del Lavoro, 8 di Statistica) in 30 minuti. Puoi mettere in pausa e cambiare risposta; la correzione completa arriva alla fine. |
| **Esame** | Condizioni reali: 30 domande, 30 minuti senza pausa, «Invia» in fondo. Allo scadere la prova si consegna da sola. Soglia: 18. |
| **Orale** | Rispondi per scritto o a voce, dove il browser lo permette. Il sito segna i punti chiave toccati e quelli dimenticati, poi mostra la risposta modello. |

## Il manuale si apre alla pagina giusta

In **Info → Collega il tuo manuale** scegli il PDF del manuale salvato sul dispositivo: la versione di studio da 1.542 pagine oppure quella estesa da 2.089. Da quel momento il pulsante «Apri nel manuale» di ogni domanda apre il PDF dentro il sito, già sulla pagina del paragrafo. Il PDF resta sul tuo dispositivo, nel browser, e non viene caricato da nessuna parte.

## Come sono state verificate le risposte

- **Risposte:** ricavate dal manuale di studio, scritto sulle lezioni dei docenti, e, dove serviva, dalle fonti ufficiali (Ministero della Salute, ISS, INAIL, Gazzetta Ufficiale, ECDC).
- **Segni degli studenti:** usati come indizio. Quando non coincidevano con le fonti, la domanda è stata ricontrollata a fondo.
- **Revisione avversariale:** ogni domanda, comprese quelle d'allenamento e d'orale, è passata da revisori diversi da chi l'aveva scritta. Il loro compito era dimostrare che un'altra opzione fosse quella giusta. Le domande ambigue o mal poste nel compito originale hanno l'avviso e l'indicazione di cosa rispondere all'esame.

Questo non è materiale ufficiale del corso. Norme, piani e dati sono aggiornati a dicembre 2026; prima dell'appello conviene controllare eventuali novità.

## Dettagli tecnici

Sito statico in HTML, CSS e JavaScript, senza dipendenze esterne. Il visualizzatore PDF è [PDF.js](https://mozilla.github.io/pdf.js/), con licenza Apache-2.0 (in `vendor/pdfjs/`). I progressi si salvano solo nel browser (`localStorage`).
