# myJournal – "Il mio giorno" per gli operai Argelato Sardegna

Indirizzo: https://aichnos80.github.io/myJournal/ (repository AIchnos80/myJournal, GitHub Pages dal branch main)

## Come funziona

1. **Programma Lavori Sardegna** (artifact su claude.ai) → pulsante **Pubblica su myJournal**: esporta le giornate degli operai da 7 giorni fa a 28 giorni avanti (tappe, PV, gestore, telefono, coordinate, scadenze, mezzo del giorno, assenze).
2. I dati vengono cifrati (PBKDF2-SHA256 250.000 iterazioni → AES-GCM 256, come i contatti di PhotoSurvey) e salvati in `data.enc.json` di questo repository.
3. L'operaio apre myJournal, inserisce nome, cognome e password (solo la prima volta: la chiave resta sul telefono). Se il nome corrisponde a un operaio dell'anagrafica vede la sua giornata.
4. Su ogni tappa: icona **Naviga** (segnaposto), **Foto DUVRI**, **Foto RDL**, **Segna esito**. Le pagine fotografate vengono ritagliate e raddrizzate (stesso `scan.js` di PhotoSurvey, caricato da https://aichnos80.github.io/photosurvey/scan.js), trasformate in PDF `<N. richiesta> <PV> DUVRI.pdf` / `… RDL.pdf` e spedite col relay Google Apps Script di myJournal (separato da quello di PhotoSurvey). Senza rete restano in coda sul telefono e partono appena possibile.
5. Oggetto della mail: `MYJOURNAL <PV> <Utente> <N. richiesta>` (es. `MYJOURNAL 6523 Raffaello Sanna 1-12815329301`).

Gli utenti dell'ufficio (`ADMINS` in index.html: Raffaello, Claudio e Gianmarco Sanna, Fabrizio Lampis) entrano anche se non sono in anagrafica operai: scelgono l'operaio da vedere e hanno la pagina **Aggiorna dati**.

6. **Segna esito**: stesse scelte del Programma Lavori (Fatto / Non fatto / Ancora da fare; per le chiamate Risolta / Serve extra / Da ripassare; ora inizio e fine; note). L'esito resta sul telefono, viene cifrato con la chiave di myJournal e spedito al relay (coda offline come le foto). Quando l'ufficio preme **Pubblica su myJournal**, myJournal legge gli esiti dal relay, li mette nel programma pubblicato e li passa al Programma Lavori, che li segna con le regole del suo "Segna esito": tappa, compagni di squadra con lo stesso mezzo, stato della chiamata (risolta → da chiudere sul portale, extra → serve preventivo, altrimenti torna da pianificare). Un esito più vecchio dell'ultima modifica fatta in ufficio viene ignorato.

## Da fare una volta

### A. Pubblicare i file
Repository `AIchnos80/myJournal` (GitHub Pages: Settings → Pages → Deploy from branch `main`, cartella `/ (root)`). `data.enc.json` viene creato dalla prima pubblicazione.

### B. Token GitHub (per la pubblicazione con un tocco)
GitHub → Settings → Developer settings → Fine-grained tokens → nuovo token, solo repository `AIchnos80/myJournal`, permesso **Contents: Read and write**. Si inserisce una volta in myJournal › Aggiorna dati (e, se la pagina dell'artifact riesce a raggiungere GitHub, in Programma Lavori › Pubblica su myJournal › Pubblicazione diretta). Resta solo sul dispositivo.

Se l'artifact non può contattare GitHub (le pagine di claude.ai bloccano molti siti esterni) il pulsante scarica `myjournal-AAAA-MM-GG.json`: lo si carica da myJournal › **Aggiorna dati** › **Cifra e pubblica**. Il file scaricato non è cifrato: cancellarlo dopo.

### C. Relay Google Apps Script di myJournal
myJournal ha un relay suo, separato da quello di PhotoSurvey (che non è stato toccato e continua a funzionare come prima).
- Progetto Apps Script **myJournal relay** nell'account rsanna.argelato@gmail.com, pubblicato come app web (esegui come: io; accesso: chiunque).
- Codice: `relay/Codice.gs` di questo repository. Indirizzo e chiave sono in `RELAY_URL` / `RELAY_TOKEN` di index.html.
- Foto: manda i PDF a r.sanna@argelato.onmicrosoft.com con oggetto `MYJOURNAL <PV> <Utente> <N. richiesta>` (limite Gmail personale: circa 100 mail al giorno).
- Esiti: li conserva cifrati nel foglio Google **myJournal esiti** (nel Drive dello stesso account) e li restituisce con `GET ?op=esiti`.
- Se si cambia il codice: Esegui il deployment → Gestisci deployment → modifica (matita) → Versione: **Nuova versione** → Esegui il deployment. L'indirizzo /exec resta lo stesso.
- Se si cambia la chiave (`TOKEN` nello script), va cambiata anche `RELAY_TOKEN` in index.html.

### C3. Registro aggiornamenti (Microsoft List RDL_Update)
Lista https://argelato.sharepoint.com/sites/Sardegna/Lists/RDL_Update — un elemento per ogni evento su una richiesta:
- invio di DUVRI/RDL (mail `MYJOURNAL <PV> <Utente> <N. richiesta>` con gli allegati) → Esito "DUVRI inviato", "RDL inviato" o "DUVRI e RDL inviati";
- pressione di **Segna esito** su una tappa con numero di richiesta (mail `MYJOURNAL ESITO <PV> <Utente> <N. richiesta>`, senza allegati) → Esito "Fatto – Risolta, si può chiudere", "Non fatto – Serve preventivo extra", "Ancora da fare", …

Colonne: **Id** (è la colonna Titolo rinominata) = numero progressivo dell'elemento (lo stesso ID interno di SharePoint: 1, 2, 3…), **PV** = codice del punto vendita senza prefisso, **Num** = numero della richiesta, **DataModifica** (data e ora) = momento in cui l'operaio ha fatto l'azione sul telefono, **Manutentore** = nome dell'operaio, **Esito**. Le mail arrivano dal mittente **myJournal** <rsanna.argelato@gmail.com>.

Ogni mail del relay contiene nel testo la riga `MJREG:<base64 di {num,pv,data,utente,esito}>:MJREG`. Il flusso Power Automate **MYJOURNAL registro RDL_Update** (account r.sanna@argelato.onmicrosoft.com):
1. trigger *All'arrivo di un nuovo messaggio di posta elettronica (V3)*, filtro oggetto `MYJOURNAL`, condizione trigger `@contains(triggerOutputs()?['body/body'],'MJREG:')`;
2. *Componi*: `json(base64ToString(first(split(last(split(triggerOutputs()?['body/body'],'MJREG:')),':MJREG'))))`;
3. SharePoint *Crea elemento* su Sardegna / RDL_Update con `outputs('Componi')?['pv']`, `['num']`, `['data']`, `['utente']`, `['esito']`;
4. SharePoint *Aggiorna elemento* sullo stesso elemento (`outputs('Crea_elemento')?['body/ID']`) con Titolo = `string(outputs('Crea_elemento')?['body/ID'])`, così la colonna Id è progressiva e univoca.

Una mail per evento: con il limite Gmail (circa 100 mail al giorno) si potrà valutare in seguito di raggruppare gli eventi.

### D. Power Automate
Duplicare il flusso PHOTOSURVEY e cambiarlo così:
- Trigger *Quando arriva un nuovo messaggio (V3)*: Filtro oggetto `MYJOURNAL`, Includi allegati = Sì, Solo con allegati = Sì.
- *Applica a ciascuno* sugli allegati → *Crea file* (OneDrive for Business) con Percorso cartella `/Ai80 Share Point/Sardegna - PPVV Q8/_DA CHIUDERE SIEBEL` e Nome file = nome dell'allegato.
  (Se "Ai80 Share Point" è una raccolta SharePoint sincronizzata, usare *Crea file* di SharePoint sul sito e sulla raccolta corrispondenti, cartella `Sardegna - PPVV Q8/_DA CHIUDERE SIEBEL`.)
- Nel flusso PHOTOSURVEY aggiungere, se serve, una condizione che ignori gli oggetti che iniziano con `MYJOURNAL`.

### E. Pulsante nel Programma Lavori
Vedi `programma-lavori-patch.js`: un pulsante, un caso nello switch dei click e le funzioni di esportazione e cifratura.

## Note
- La password comune non è scritta nel codice: chi non la conosce vede solo il file cifrato.
- Cambiare password = cambiare la password in Pubblicazione diretta / rientrare in myJournal con la nuova: i telefoni chiederanno di rientrare.
- GitHub Pages pubblica gli aggiornamenti in circa un minuto.
