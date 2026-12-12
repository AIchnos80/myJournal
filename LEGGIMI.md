# myJournal – "Il mio giorno" per gli operai Argelato Sardegna

Indirizzo: https://aichnos80.github.io/myJournal/ (repository AIchnos80/myJournal, GitHub Pages dal branch main)

## Come funziona

1. **Programma Lavori Sardegna** (artifact su claude.ai) → pulsante **Pubblica su myJournal**: esporta le giornate degli operai da 7 giorni fa a 28 giorni avanti (tappe, PV, gestore, telefono, coordinate, scadenze, mezzo del giorno, assenze).
2. I dati vengono cifrati (PBKDF2-SHA256 250.000 iterazioni → AES-GCM 256, come i contatti di PhotoSurvey) e salvati in `data.enc.json` di questo repository.
3. L'operaio apre myJournal, inserisce nome, cognome e password (solo la prima volta: la chiave resta sul telefono). Se il nome corrisponde a un operaio dell'anagrafica vede la sua giornata.
4. Su ogni tappa: icona **Naviga** (segnaposto), **Foto DUVRI**, **Foto RDL**, **Segna esito**. Le pagine fotografate vengono ritagliate e raddrizzate (stesso `scan.js` di PhotoSurvey, caricato da https://aichnos80.github.io/photosurvey/scan.js), trasformate in PDF `<N. richiesta> <PV> DUVRI.pdf` / `… RDL.pdf` e spedite col relay Google Apps Script di PhotoSurvey. Senza rete restano in coda sul telefono e partono appena possibile.
5. Oggetto della mail: `MYJOURNAL <PV> <Utente> <N. richiesta>` (es. `MYJOURNAL 6523 Raffaello Sanna 1-12815329301`).

Gli utenti dell'ufficio (`ADMINS` in index.html: Raffaello, Claudio e Gianmarco Sanna, Fabrizio Lampis) entrano anche se non sono in anagrafica operai: scelgono l'operaio da vedere e hanno la pagina **Aggiorna dati**.

6. **Segna esito**: stesse scelte del Programma Lavori (Fatto / Non fatto / Ancora da fare; per le chiamate Risolta / Serve extra / Da ripassare; ora inizio e fine; note). L'esito resta sul telefono, viene cifrato con la chiave di myJournal e spedito al relay (coda offline come le foto). Quando l'ufficio preme **Pubblica su myJournal**, myJournal legge gli esiti dal relay, li mette nel programma pubblicato e li passa al Programma Lavori, che li segna con le regole del suo "Segna esito": tappa, compagni di squadra con lo stesso mezzo, stato della chiamata (risolta → da chiudere sul portale, extra → serve preventivo, altrimenti torna da pianificare). Un esito più vecchio dell'ultima modifica fatta in ufficio viene ignorato.

## Da fare una volta

### A. Pubblicare i file
Repository `AIchnos80/myJournal` (GitHub Pages: Settings → Pages → Deploy from branch `main`, cartella `/ (root)`). `data.enc.json` viene creato dalla prima pubblicazione.

### B. Token GitHub (per la pubblicazione con un tocco)
GitHub → Settings → Developer settings → Fine-grained tokens → nuovo token, solo repository `AIchnos80/myJournal`, permesso **Contents: Read and write**. Si inserisce una volta in myJournal › Aggiorna dati (e, se la pagina dell'artifact riesce a raggiungere GitHub, in Programma Lavori › Pubblica su myJournal › Pubblicazione diretta). Resta solo sul dispositivo.

Se l'artifact non può contattare GitHub (le pagine di claude.ai bloccano molti siti esterni) il pulsante scarica `myjournal-AAAA-MM-GG.json`: lo si carica da myJournal › **Aggiorna dati** › **Cifra e pubblica**. Il file scaricato non è cifrato: cancellarlo dopo.

### C. Relay Google Apps Script (quello di PhotoSurvey)
myJournal invia al relay gli stessi campi di PhotoSurvey (`token`, `siteId`, `name`, `photos`) più `app:"myjournal"`, `prefix`, `req` e `subject`. Il relay oggi compone da sé l'oggetto `PHOTOSURVEY <PV> <Utente>`: va cambiata la riga dove crea l'oggetto della mail, per esempio:

```js
// nel doPost, dove oggi c'è l'oggetto "PHOTOSURVEY " + siteId + " " + name
var subject = (body.app === 'myjournal' && /^MYJOURNAL /.test(body.subject || ''))
  ? body.subject
  : 'PHOTOSURVEY ' + body.siteId + ' ' + body.name;
```
Poi Distribuisci → Gestisci distribuzioni → modifica → **Nuova versione** (l'URL /exec resta lo stesso). Finché non è fatto, le mail di myJournal arrivano con oggetto PHOTOSURVEY.

### C2. Relay: ricevere e restituire gli esiti
Nello stesso script del relay:

1. Nel `doPost`, **subito dopo il controllo del token** e prima della parte che manda la mail, aggiungere:
```js
  if (body.app === 'myjournal' && body.type === 'esito') {
    mjSheet_().appendRow([new Date(), String(body.id || ''), Number(body.ts) || 0, String(body.blob || '')]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, esito: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }
```
2. In fondo allo script aggiungere (se c'è già una `doGet`, unire il blocco `if` dentro quella esistente):
```js
function mjSheet_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('MJ_SHEET'), ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else { ss = SpreadsheetApp.create('myJournal esiti'); p.setProperty('MJ_SHEET', ss.getId());
         ss.getSheets()[0].appendRow(['ricevuto', 'id', 'ts', 'blob']); }
  return ss.getSheets()[0];
}
function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.app === 'myjournal' && q.op === 'esiti' && q.token === 'ps_RHZvge1WZnZLKjpD6ZXSb59S') {
    var since = Number(q.since) || 0, rows = mjSheet_().getDataRange().getValues().slice(1);
    var list = rows.filter(function (r) { return Number(r[2]) >= since; })
                   .map(function (r) { return { id: r[1], ts: Number(r[2]), blob: r[3] }; });
    return ContentService.createTextOutput(JSON.stringify({ ok: true, list: list }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: false }))
    .setMimeType(ContentService.MimeType.JSON);
}
```
3. Distribuisci → Gestisci distribuzioni → modifica → **Nuova versione**. Alla prima esecuzione Google chiede di autorizzare Fogli Google: crea il foglio "myJournal esiti" nel Drive del proprietario dello script.

Gli esiti nel foglio sono cifrati (si leggono solo con la password comune). Finché il relay non è aggiornato, gli esiti restano in coda sui telefoni e partono da soli dopo.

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
