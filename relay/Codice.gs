/* myJournal relay – separato da quello di PhotoSurvey
   - POST foto: manda i PDF DUVRI/RDL a MAILBOX con oggetto "MYJOURNAL <PV> <Utente> <N. richiesta>"
   - POST esito: conserva l'esito cifrato nel foglio "myJournal esiti" e, se la tappa ha un numero di richiesta,
     manda a MAILBOX la mail "MYJOURNAL ESITO <PV> <Utente> <N. richiesta>"
   - GET ?op=esiti: restituisce gli esiti (cifrati) dal momento "since"
   Registro RDL_Update: ogni mail porta nel testo la riga MJREG:<base64 di {num,pv,data,utente,esito,note}>:MJREG
   che Power Automate legge per creare un elemento nella lista Microsoft "RDL_Update" (sito Sardegna). */
var TOKEN = 'mj_mAnYNH4XrR3lmo8tV1K3_GLf';
var MAILBOX = 'r.sanna@argelato.onmicrosoft.com';
var SENDER_NAME = 'myJournal';   // nome del mittente nelle mail (come "PhotoSurvey" per PhotoSurvey)

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function mjSheet_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('MJ_SHEET'), ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create('myJournal esiti');
    p.setProperty('MJ_SHEET', ss.getId());
    ss.getSheets()[0].appendRow(['ricevuto', 'id', 'ts', 'blob']);
  }
  return ss.getSheets()[0];
}

/* riga del registro per Power Automate: JSON in base64 (UTF-8), così attraversa l'HTML della mail senza alterazioni */
function reg_(r) {
  var o = { num: String(r.num || ''), pv: String(r.pv || ''), data: String(r.data || new Date().toISOString()),
            utente: String(r.utente || ''), esito: String(r.esito || ''), note: String(r.note || '') };
  return 'MJREG:' + Utilities.base64Encode(Utilities.newBlob(JSON.stringify(o)).getBytes()) + ':MJREG';
}

function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.token !== TOKEN) return out_({ ok: false, error: 'token non valido' });

    if (b.type === 'esito') {
      if (!b.id || !b.blob) return out_({ ok: false, error: 'esito non valido' });
      var lock = LockService.getScriptLock(); lock.waitLock(20000);
      try { mjSheet_().appendRow([new Date(), String(b.id), Number(b.ts) || 0, String(b.blob)]); }
      finally { lock.releaseLock(); }
      var r = b.reg;
      if (r && r.num) {
        MailApp.sendEmail({
          to: MAILBOX,
          name: SENDER_NAME,
          subject: ('MYJOURNAL ESITO ' + (r.pv || '') + ' ' + (r.utente || '') + ' ' + r.num).replace(/\s+/g, ' ').trim(),
          body: 'Esito segnato in myJournal\nRichiesta: ' + r.num + '\nPV: ' + (r.pv || '') + '\nOperaio: ' + (r.utente || '') +
                '\nEsito: ' + (r.esito || '') + (r.note ? '\nNote: ' + r.note : '') + '\n\n' + reg_(r)
        });
      }
      return out_({ ok: true, esito: true });
    }

    var photos = b.photos || [];
    if (!photos.length) return out_({ ok: false, error: 'nessun file: invio non valido' });
    var subject = /^MYJOURNAL /.test(b.subject || '') ? String(b.subject)
      : ('MYJOURNAL ' + (b.siteId || '') + ' ' + (b.name || '') + ' ' + (b.req || '')).replace(/\s+/g, ' ').trim();
    var att = photos.map(function (p) {
      return Utilities.newBlob(Utilities.base64Decode(p.b64), 'application/pdf', String(p.name || 'documento.pdf'));
    });
    var kinds = (b.kinds && b.kinds.length) ? b.kinds : photos.map(function (p) {
      var m = /(DUVRI|RDL)\.pdf$/i.exec(p.name || ''); return m ? m[1].toUpperCase() : 'Documento';
    });
    var esito = kinds.join(' e ') + (kinds.length > 1 ? ' inviati' : ' inviato');
    MailApp.sendEmail({
      to: MAILBOX,
      name: SENDER_NAME,
      subject: subject,
      body: 'Inviato da myJournal\nPV: ' + (b.siteId || '') + '\nOperaio: ' + (b.name || '') +
            '\nRichiesta: ' + (b.req || '') + '\nFile: ' + photos.map(function (p) { return p.name; }).join(', ') +
            '\nDocumenti: ' + esito,
      // niente riga MJREG: i documenti non scrivono nel registro RDL_Update, dove l'Esito è solo quello scelto con "Aggiorna"
      // (l'archiviazione dei PDF in _DA CHIUDERE SIEBEL resta, perché la fa il flusso sugli allegati)
      attachments: att
    });
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.token !== TOKEN) return out_({ ok: false, error: 'token non valido' });
  if (q.op === 'esiti') {
    var since = Number(q.since) || 0;
    var rows = mjSheet_().getDataRange().getValues().slice(1);
    var list = rows.filter(function (r) { return Number(r[2]) >= since; })
                   .map(function (r) { return { id: String(r[1]), ts: Number(r[2]), blob: String(r[3]) }; });
    return out_({ ok: true, list: list });
  }
  return out_({ ok: true, app: 'myJournal relay' });
}

/* da eseguire una volta dall'editor (Esegui → autorizza): crea il foglio e chiede i permessi di posta */
function prova() {
  mjSheet_();
  Logger.log('Foglio esiti: ' + PropertiesService.getScriptProperties().getProperty('MJ_SHEET'));
  Logger.log('Invii mail rimasti oggi: ' + MailApp.getRemainingDailyQuota());
}
