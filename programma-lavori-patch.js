/* =====================================================================
   Programma Lavori Sardegna → myJournal
   Codice da aggiungere all'artifact "Programma Lavori Sardegna".
   Tre interventi:
   (1) nella vista Programma, accanto a "Aggiorna priorità", il pulsante:
         <button data-act="mjPub" title="Pubblica il programma degli operai su myJournal">Pubblica su myJournal</button>
   (2) nello switch dei click (document.addEventListener('click',…)) il caso:
         case'mjPub':mjPublish();break;case'mjSet':mjSettings();break;
   (3) le funzioni qui sotto, subito prima del commento "---------- eventi ----------"
   ===================================================================== */

/* periodo pubblicato: da 7 giorni fa a 28 giorni avanti */
const MJ={from:-7,to:28,salt:'bXlKb3VybmFsLUFyZ2VsYXRvLVNhcmRlZ25h',iter:250000,
  gh:{owner:'AIchnos80',repo:'myJournal',path:'data.enc.json',branch:'main'}};

/* dati per myJournal: operai, giornate con tappe, mezzo del giorno, assenze */
async function mjData(){const d0=addD(today(),MJ.from),d1=addD(today(),MJ.to);
  const q=await C('attivita').where('data','>=',d0).where('data','<=',d1).limit(3000).get();
  const A=q.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>a.data.localeCompare(b.data)||String(a.op).localeCompare(b.op)||(a.ordine||0)-(b.ordine||0));
  let G=[];try{const qg=await C('giornate').where('data','>=',d0).where('data','<=',d1).limit(3000).get();G=qg.docs.map(x=>x.data())}catch(e){}
  const days={};
  for(const a of A){const ch=a.tipo==='chiamata'?S.chiamate.find(c=>c.id===a.ref):null;const cant=a.tipo==='cantiere'?S.cantieri.find(c=>c.id===a.ref):null;const p=attPV(a);
    const it={tit:titOf(a),num:ch?String(ch.numero||''):cant?String(cant.odl||''):'',fonte:ch?ch.fonte:'',pv:a.pv||'',loc:locOf(a),
      ind:p?[p.indirizzo,p.comune].filter(Boolean).join(', '):(a.luogo||''),gest:p?.gestore||'',tel:p?.tel?String(p.tel):'',
      lat:hasXY(p)?num(p.lat):null,lng:hasXY(p)?num(p.lng):null,scad:a.tipo==='chiamata'?(a.scad||ch?.scadenza||''):'',
      prog:!!(ch&&isProg(ch)),xf:!!(ch&&isXF(ch)),chz:!!(ch&&ch.stato==='chiusa'),st:a.stato||'programmato',
      descr:ch?[ch.famiglia,ch.descr].filter(Boolean).join(' · '):(a.note||'')};
    const D=days[a.data]=days[a.data]||{};const O=D[a.op]=D[a.op]||{t:[]};O.t.push(it)}
  for(const d in days)for(const op in days[d]){const m=mezzoIl(op,d,G.filter(g=>g.data===d));if(m)days[d][op].mz=mzN(m)}
  return{v:1,gen:new Date().toISOString(),from:d0,to:d1,sede:sede(),fatt:fatt(),
    ops:opsAttivi().map(o=>({id:o.id,nome:o.nome,mz:o.mezzo?mzN(o.mezzo):''})),
    ass:S.assenze.filter(x=>(x.al||x.dal)>=d0&&x.dal<=d1).map(x=>({op:x.op,dal:x.dal,al:x.al||x.dal,tipo:ASS[x.tipo]||x.tipo})),days}}

/* cifratura: identica a myJournal (PBKDF2-SHA256 → AES-GCM 256, gzip) */
const mjB64=u=>{u=new Uint8Array(u);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
async function mjEncrypt(obj,pw){const salt=Uint8Array.from(atob(MJ.salt),c=>c.charCodeAt(0));
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:MJ.iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt']);
  const pt=new Uint8Array(await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,pt);
  return{v:1,app:'myJournal',salt:MJ.salt,iter:MJ.iter,gz:1,gen:obj.gen,iv:mjB64(iv),ct:mjB64(ct)}}

/* pubblicazione: con token e password salvati → GitHub; altrimenti (o se la pagina non può raggiungere GitHub) → file da caricare in myJournal › Aggiorna dati */
async function mjSave(name,text){let ok=false;try{const dl=await window.claude.use('downloads');if(dl){await dl.save({filename:name,data:new Blob([text],{type:'application/json'})});ok=true}}catch(e){}
  if(!ok){try{const u=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();ok=true}catch(e){}}return ok}
async function mjPublish(){if(!db)return;toast('Preparo il programma per myJournal…');let data;try{data=await mjData()}catch(e){toast('Errore nel leggere il programma: '+(e.message||e));return}
  const n=Object.values(data.days).reduce((s,D)=>s+Object.values(D).reduce((t,o)=>t+o.t.length,0),0);
  const tok=LS.get('mj_gh'),pw=LS.get('mj_pw');
  if(tok&&pw){try{const env=await mjEncrypt(data,pw);const text=JSON.stringify(env);const g=MJ.gh;
      const api=`https://api.github.com/repos/${g.owner}/${g.repo}/contents/${g.path}`;const H={Authorization:'Bearer '+tok,Accept:'application/vnd.github+json'};
      let sha;const r0=await fetch(api+'?ref='+g.branch,{headers:H,cache:'no-store'});if(r0.ok)sha=(await r0.json()).sha;else if(r0.status!==404)throw new Error('GitHub '+r0.status);
      const r=await fetch(api,{method:'PUT',headers:H,body:JSON.stringify({message:'myJournal: programma aggiornato '+data.gen.slice(0,16),content:mjB64(new TextEncoder().encode(text)),branch:g.branch,...(sha?{sha}:{})})});
      if(!r.ok)throw new Error('GitHub '+r.status);toast(`myJournal aggiornato: ${n} tappe dal ${fD(data.from)} al ${fD(data.to)}. Gli operai le vedono tra circa un minuto.`);return}
    catch(e){if(!(e instanceof TypeError)){toast('Pubblicazione non riuscita: '+(e.message||e)+' · scarico il file da caricare a mano');}}}
  const fn='myjournal-'+today()+'.json';
  if(await mjSave(fn,JSON.stringify(data)))modal('Programma pronto per myJournal',`<p>Ho scaricato <b>${esc(fn)}</b> con ${n} tappe dal ${esc(fD(data.from))} al ${esc(fD(data.to))}.</p><p class="mut">Questa pagina non può scrivere direttamente su GitHub: apri myJournal (aichnos80.github.io/myJournal), tocca <b>Aggiorna dati</b>, scegli il file e premi <b>Cifra e pubblica</b>. Il file non è cifrato: dopo il caricamento cancellalo dai download.</p>`,null,'',`<button type="button" data-act="mjSet" style="margin-right:auto">Pubblicazione diretta…</button>`);
  else toast('Download non disponibile: apri il programma da computer')}
function mjSettings(){modal('Pubblicazione diretta su GitHub',`<p class="mut">Se questa pagina può raggiungere GitHub, con token e password salvati qui “Pubblica su myJournal” aggiorna l'app senza passaggi a mano. Restano solo su questo browser.</p>`+
  fl('Token GitHub (Contents: Read and write sul repository AIchnos80/myJournal)','tok','','password','autocomplete="off" placeholder="'+(LS.get('mj_gh')?'salvato':'github_pat_…')+'"')+fl('Password comune di myJournal','pw','','password','autocomplete="off" placeholder="'+(LS.get('mj_pw')?'salvata':'')+'"'),
  async v=>{if(v.tok)LS.set('mj_gh',v.tok.trim());if(v.pw)LS.set('mj_pw',v.pw);toast('Impostazioni salvate su questo browser')})}
