// PhotoSurvey – foto di documenti (DUVRI cartaceo, rapporto di lavoro): ritaglio sui 4 angoli, raddrizzamento
// prospettico, formato A4, pulizia dello sfondo e PDF. Tutto avviene sul telefono; le pagine restano solo in memoria.
(function(){
const A4W=1240, A4H=1754;            // A4 a 150 dpi
const SRC_MAX=2600;                  // lato lungo massimo della foto di lavoro
const PDFLIB='https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js';

const css=`#mScan{position:fixed;inset:0;z-index:3000;background:#0d1b2a;display:none;flex-direction:column;touch-action:none}
#mScan.open{display:flex}
#mScan .sh{color:#fff;padding:10px 14px;font:600 15px system-ui,sans-serif;display:flex;justify-content:space-between;align-items:center;gap:8px}
#mScan .sh small{font-weight:400;opacity:.8;font-size:12.5px}
#mScan .cw{flex:1;position:relative;overflow:hidden}
#mScan canvas{position:absolute;left:0;top:0}
#mScan .sb{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom))}
#mScan .sb button{flex:1;border:0;border-radius:12px;padding:13px 6px;font:600 14.5px system-ui,sans-serif;background:#eef0f3;color:#0d2a4a}
#mScan .sb button.ok{background:#f2a900}
#mScan .busy{position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#fff;font:600 15px system-ui,sans-serif;background:rgba(13,27,42,.7)}
#mScan .busy.on{display:flex}`;
let st=null;
function ui(){
  if(document.getElementById('mScan')) return;
  const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s);
  const d=document.createElement('div'); d.id='mScan';
  d.innerHTML=`<div class="sh"><span id="scT">Pagina</span><small>Trascina i 4 cerchi sugli angoli del foglio</small></div>
  <div class="cw" id="scW"><canvas id="scC"></canvas><div class="busy" id="scB">Elaboro la pagina…</div></div>
  <div class="sb"><button id="scX">✕ Annulla</button><button id="scR">⟳ Ruota</button><button id="scF">⛶ Tutta</button><button class="ok" id="scO">✓ Usa</button></div>`;
  document.body.appendChild(d);
  const c=document.getElementById('scC');
  let drag=-1;
  const pos=e=>{ const r=c.getBoundingClientRect(); return [(e.clientX-r.left)/st.k,(e.clientY-r.top)/st.k]; };
  c.addEventListener('pointerdown',e=>{ if(!st) return; const [x,y]=pos(e); let best=-1,bd=1e9;
    st.q.forEach((p,i)=>{ const dd=Math.hypot(p[0]-x,p[1]-y); if(dd<bd){bd=dd;best=i;} });
    if(bd*st.k<60){ drag=best; c.setPointerCapture(e.pointerId); st.mag=[x,y]; draw(); } });
  c.addEventListener('pointermove',e=>{ if(drag<0) return; const [x,y]=pos(e);
    st.q[drag]=[Math.max(0,Math.min(st.w,x)),Math.max(0,Math.min(st.h,y))]; st.mag=st.q[drag]; draw(); });
  const up=()=>{ if(drag>=0){ drag=-1; st.mag=null; draw(); } };
  c.addEventListener('pointerup',up); c.addEventListener('pointercancel',up);
  window.addEventListener('resize',()=>{ if(st) fit(); });
}
function fit(){
  const w=document.getElementById('scW'), c=document.getElementById('scC');
  const W=w.clientWidth, H=w.clientHeight, k=Math.min(W/st.w,H/st.h);
  st.k=k; c.width=Math.round(st.w*k); c.height=Math.round(st.h*k);
  c.style.left=Math.round((W-c.width)/2)+'px'; c.style.top=Math.round((H-c.height)/2)+'px'; draw();
}
function draw(){
  const c=document.getElementById('scC'), x=c.getContext('2d'), k=st.k;
  x.drawImage(st.cv,0,0,c.width,c.height);
  const q=st.q.map(p=>[p[0]*k,p[1]*k]);
  x.save(); x.fillStyle='rgba(13,27,42,.45)'; x.beginPath(); x.rect(0,0,c.width,c.height);
  x.moveTo(q[0][0],q[0][1]); for(let i=3;i>=1;i--) x.lineTo(q[i][0],q[i][1]); x.closePath(); x.fill('evenodd');
  x.strokeStyle='#f2a900'; x.lineWidth=3; x.beginPath(); q.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])); x.closePath(); x.stroke();
  q.forEach((p,i)=>{ x.beginPath(); x.arc(p[0],p[1],15,0,7); x.fillStyle=i===st.rot?'rgba(242,169,0,.9)':'rgba(255,255,255,.85)'; x.fill(); x.lineWidth=3; x.strokeStyle='#0d2a4a'; x.stroke(); });
  // lente d'ingrandimento sull'angolo che si sta spostando
  if(st.mag){ const R=60, Z=3, m=st.mag, cx=m[0]*k<c.width/2?c.width-R-10:R+10, cy=R+10;
    x.save(); x.beginPath(); x.arc(cx,cy,R,0,7); x.clip();
    x.drawImage(st.cv,m[0]-R/Z,m[1]-R/Z,2*R/Z,2*R/Z,cx-R,cy-R,2*R,2*R);
    x.strokeStyle='#f2a900'; x.lineWidth=2; x.beginPath(); x.moveTo(cx-12,cy); x.lineTo(cx+12,cy); x.moveTo(cx,cy-12); x.lineTo(cx,cy+12); x.stroke(); x.restore();
    x.beginPath(); x.arc(cx,cy,R,0,7); x.lineWidth=3; x.strokeStyle='#fff'; x.stroke(); }
  x.restore();
}
async function decode(file){
  const tries=[()=>createImageBitmap(file,{imageOrientation:'from-image',resizeWidth:2000,resizeQuality:'high'}),
    ()=>createImageBitmap(file,{imageOrientation:'from-image'}),()=>createImageBitmap(file),
    ()=>new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>ko(new Error('img')); i.src=URL.createObjectURL(file); })];
  for(const t of tries){ try{ if(!window.createImageBitmap&&t!==tries[2]) continue; const im=await t(); const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height; if(w&&h) return {im,w,h}; }catch(_){} }
  throw new Error('Foto non leggibile');
}
// Angoli del foglio: il foglio è la zona chiara più grande (soglia di Otsu sulla luminosità, componente connessa maggiore)
function detect(cv){
  const S=320, k=Math.min(1,S/Math.max(cv.width,cv.height)), w=Math.max(1,Math.round(cv.width*k)), h=Math.max(1,Math.round(cv.height*k));
  const t=document.createElement('canvas'); t.width=w; t.height=h; const x=t.getContext('2d'); x.drawImage(cv,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data, g=new Uint8Array(w*h), hist=new Array(256).fill(0);
  for(let i=0;i<w*h;i++){ const v=(d[4*i]*77+d[4*i+1]*150+d[4*i+2]*29)>>8; g[i]=v; hist[v]++; }
  let sum=0; for(let i=0;i<256;i++) sum+=i*hist[i];
  let sB=0,wB=0,best=0,th=128; for(let i=0;i<256;i++){ wB+=hist[i]; if(!wB) continue; const wF=w*h-wB; if(!wF) break; sB+=i*hist[i];
    const mB=sB/wB, mF=(sum-sB)/wF, v=wB*wF*(mB-mF)*(mB-mF); if(v>best){best=v;th=i;} }
  const lab=new Int32Array(w*h).fill(-1), stack=new Int32Array(w*h); let bestN=0,bestL=-1,L=0;
  for(let s=0;s<w*h;s++){ if(g[s]<=th||lab[s]>=0) continue; let sp=0,n=0; stack[sp++]=s; lab[s]=L;
    while(sp){ const p=stack[--sp]; n++; const px=p%w, py=(p-px)/w;
      if(px>0&&g[p-1]>th&&lab[p-1]<0){lab[p-1]=L;stack[sp++]=p-1;} if(px<w-1&&g[p+1]>th&&lab[p+1]<0){lab[p+1]=L;stack[sp++]=p+1;}
      if(py>0&&g[p-w]>th&&lab[p-w]<0){lab[p-w]=L;stack[sp++]=p-w;} if(py<h-1&&g[p+w]>th&&lab[p+w]<0){lab[p+w]=L;stack[sp++]=p+w;} }
    if(n>bestN){bestN=n;bestL=L;} L++; }
  const frac=bestN/(w*h);
  if(bestL<0||frac<0.12||frac>0.97) return null;
  let tl=[0,0,1e9],tr=[0,0,-1e9],br=[0,0,-1e9],bl=[0,0,1e9];
  for(let p=0;p<w*h;p++){ if(lab[p]!==bestL) continue; const px=p%w, py=(p-px)/w;
    if(px+py<tl[2]) tl=[px,py,px+py]; if(px+py>br[2]) br=[px,py,px+py]; if(px-py>tr[2]) tr=[px,py,px-py]; if(px-py<bl[2]) bl=[px,py,px-py]; }
  const q=[tl,tr,br,bl].map(p=>[(p[0]+.5)/k,(p[1]+.5)/k]);
  const area=Math.abs(q.reduce((a,p,i)=>{ const n=q[(i+1)%4]; return a+p[0]*n[1]-n[0]*p[1]; },0))/2;
  return area/(cv.width*cv.height)>0.1?q:null;
}
// Omografia: punti di destinazione (u,v) → punti sorgente (x,y)
function homography(dst,src){
  const A=[],b=[];
  for(let i=0;i<4;i++){ const [u,v]=dst[i],[x,y]=src[i];
    A.push([u,v,1,0,0,0,-u*x,-v*x]); b.push(x); A.push([0,0,0,u,v,1,-u*y,-v*y]); b.push(y); }
  for(let c=0;c<8;c++){ let m=c; for(let r=c+1;r<8;r++) if(Math.abs(A[r][c])>Math.abs(A[m][c])) m=r;
    [A[c],A[m]]=[A[m],A[c]]; [b[c],b[m]]=[b[m],b[c]];
    for(let r=0;r<8;r++){ if(r===c) continue; const f=A[r][c]/A[c][c]; for(let k=c;k<8;k++) A[r][k]-=f*A[c][k]; b[r]-=f*b[c]; } }
  return b.map((v,i)=>v/A[i][i]).concat(1);
}
function warp(){
  const q=st.q.slice(st.rot).concat(st.q.slice(0,st.rot)); // ⟳ Ruota: l'angolo in alto a sinistra cambia
  const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const wq=(len(q[0],q[1])+len(q[3],q[2]))/2, hq=(len(q[0],q[3])+len(q[1],q[2]))/2;
  const W=wq>hq?A4H:A4W, H=wq>hq?A4W:A4H;
  const Hm=homography([[0,0],[W,0],[W,H],[0,H]],q);
  const sx=st.cv.getContext('2d').getImageData(0,0,st.w,st.h), sd=sx.data, SW=st.w, SH=st.h;
  const out=document.createElement('canvas'); out.width=W; out.height=H; const ox=out.getContext('2d'); const od=ox.createImageData(W,H), o=od.data;
  for(let v=0;v<H;v++){ for(let u=0;u<W;u++){
    const z=Hm[6]*u+Hm[7]*v+Hm[8]; let x=(Hm[0]*u+Hm[1]*v+Hm[2])/z, y=(Hm[3]*u+Hm[4]*v+Hm[5])/z;
    x=Math.max(0,Math.min(SW-1.001,x)); y=Math.max(0,Math.min(SH-1.001,y));
    const x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,i=(y0*SW+x0)*4,j=i+SW*4,p=(v*W+u)*4;
    for(let c=0;c<3;c++) o[p+c]=(sd[i+c]*(1-fx)+sd[i+4+c]*fx)*(1-fy)+(sd[j+c]*(1-fx)+sd[j+4+c]*fx)*fy;
    o[p+3]=255; } }
  whiten(o,W,H); ox.putImageData(od,0,0); return out;
}
// Pulizia "da scanner": stima la luce del foglio a blocchi e la porta al bianco (ombre e dominanti attenuate, inchiostro conservato)
function whiten(o,W,H){
  const B=48, bw=Math.ceil(W/B), bh=Math.ceil(H/B), bg=new Float32Array(bw*bh);
  for(let by=0;by<bh;by++) for(let bx=0;bx<bw;bx++){ const hs=new Uint32Array(64); let n=0;
    for(let y=by*B;y<Math.min(H,by*B+B);y+=3) for(let x=bx*B;x<Math.min(W,bx*B+B);x+=3){ const p=(y*W+x)*4; hs[((o[p]*77+o[p+1]*150+o[p+2]*29)>>8)>>2]++; n++; }
    let c=0,t=n*0.9,i=0; for(;i<64;i++){ c+=hs[i]; if(c>=t) break; } bg[by*bw+bx]=Math.max(60,i*4+2); }
  const sm=new Float32Array(bw*bh); // media 3x3 per evitare salti tra blocchi
  for(let y=0;y<bh;y++) for(let x=0;x<bw;x++){ let s=0,n=0; for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X=x+dx,Y=y+dy; if(X>=0&&Y>=0&&X<bw&&Y<bh){ s+=bg[Y*bw+X]; n++; } } sm[y*bw+x]=s/n; }
  for(let y=0;y<H;y++){ const fy=Math.min(bh-1,Math.max(0,y/B-.5)), y0=fy|0, y1=Math.min(bh-1,y0+1), ty=fy-y0;
    for(let x=0;x<W;x++){ const fx=Math.min(bw-1,Math.max(0,x/B-.5)), x0=fx|0, x1=Math.min(bw-1,x0+1), tx=fx-x0;
      const b=(sm[y0*bw+x0]*(1-tx)+sm[y0*bw+x1]*tx)*(1-ty)+(sm[y1*bw+x0]*(1-tx)+sm[y1*bw+x1]*tx)*ty;
      const f=Math.min(2.6,Math.max(1,245/b)), p=(y*W+x)*4;
      for(let c=0;c<3;c++){ let v=o[p+c]*f; v=v>235?255:v; o[p+c]=v>255?255:v; } } }
}
function busy(on,t){ const b=document.getElementById('scB'); b.textContent=t||'Elaboro la pagina…'; b.classList.toggle('on',on); }
// Apre l'editor sulla foto; risolve con il JPEG A4 della pagina, oppure null se annullato
async function edit(file,title){
  ui(); const M=document.getElementById('mScan'); document.getElementById('scT').textContent=title||'Pagina';
  const c0=document.getElementById('scC'); c0.width=c0.height=0; M.classList.add('open'); busy(true,'Carico la foto…');
  await new Promise(r=>setTimeout(r,50));
  let dec; try{ dec=await decode(file); }catch(e){ M.classList.remove('open'); throw e; }
  const {im,w,h}=dec;
  const k=Math.min(1,SRC_MAX/Math.max(w,h)), cv=document.createElement('canvas'); cv.width=Math.round(w*k); cv.height=Math.round(h*k);
  cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height); if(im.close) try{im.close();}catch(_){}
  const W=cv.width,H=cv.height, full=[[0,0],[W,0],[W,H],[0,H]], m=.04;
  st={cv,w:W,h:H,rot:0,mag:null,q:detect(cv)||[[W*m,H*m],[W*(1-m),H*m],[W*(1-m),H*(1-m)],[W*m,H*(1-m)]]};
  busy(false); fit();
  return new Promise(res=>{
    const close=v=>{ document.getElementById('mScan').classList.remove('open'); st=null; res(v); };
    document.getElementById('scX').onclick=()=>close(null);
    document.getElementById('scF').onclick=()=>{ st.q=full.map(p=>p.slice()); draw(); };
    document.getElementById('scR').onclick=()=>{ st.rot=(st.rot+1)%4; const n=['in alto','a destra','in basso','a sinistra'][st.rot];
      if(window.toast) toast('La parte '+n+' della foto diventa la parte alta della pagina',2200); };
    document.getElementById('scO').onclick=()=>{ busy(true);
      setTimeout(async()=>{ try{ const out=warp(); const b=await new Promise(r=>out.toBlob(r,'image/jpeg',.8)); out.width=out.height=0; close(b); }
        catch(e){ busy(false); if(window.toast) toast('Elaborazione non riuscita: '+e.message,3500); } },30); };
  });
}
function loadLib(){ if(window.PDFLib) return Promise.resolve(); return new Promise((ok,ko)=>{ const s=document.createElement('script'); s.src=PDFLIB; s.onload=ok; s.onerror=()=>ko(new Error('Libreria PDF non disponibile: serve la rete')); document.head.appendChild(s); }); }
// PDF con una pagina A4 per ogni immagine
async function isPdf(b){ if(!b) return false; if(b.type==='application/pdf'||/\.pdf$/i.test(b.name||'')) return true;
  try{ return new TextDecoder().decode(await b.slice(0,5).arrayBuffer())==='%PDF-'; }catch(_){ return false; } }
// numero di pagine di un PDF (errore se il file non è un PDF leggibile)
async function pdfPages(b){ await loadLib(); const d=await window.PDFLib.PDFDocument.load(new Uint8Array(await b.arrayBuffer()),{ignoreEncryption:true}); return d.getPageCount(); }
// PDF con una pagina A4 per ogni immagine; i PDF scelti dal telefono/PC entrano con tutte le loro pagine.
// Se c'è un solo PDF e nessuna foto, il file resta quello originale (non si rompono eventuali firme digitali)
async function pdf(blobs,title){
  if(blobs.length===1&&await isPdf(blobs[0])) return new Blob([blobs[0]],{type:'application/pdf'});
  await loadLib(); const L=window.PDFLib, doc=await L.PDFDocument.create();
  doc.setTitle(title||'Documento'); doc.setProducer('myJournal'); doc.setCreator('myJournal');
  for(const b of blobs){ const u8=new Uint8Array(await b.arrayBuffer());
    if(await isPdf(b)){ const src=await L.PDFDocument.load(u8,{ignoreEncryption:true}); (await doc.copyPages(src,src.getPageIndices())).forEach(pg=>doc.addPage(pg)); continue; }
    const img=await doc.embedJpg(u8);
    const land=img.width>img.height, pw=land?841.89:595.28, ph=land?595.28:841.89;
    doc.addPage([pw,ph]).drawImage(img,{x:0,y:0,width:pw,height:ph}); }
  return new Blob([await doc.save()],{type:'application/pdf'});
}

// ---------- Fotocamera dentro l'app (non dipende dall'app fotocamera del telefono) ----------
const ccss=`#mCam{position:fixed;inset:0;z-index:3100;background:#000;display:none;flex-direction:column}
#mCam.open{display:flex}
#mCam .ch{color:#fff;padding:10px 14px;font:600 15px system-ui,sans-serif;display:flex;justify-content:space-between;align-items:center}
#mCam .cv{flex:1;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center}
#mCam video{max-width:100%;max-height:100%}
#mCam video+.msg{position:absolute;left:0;right:0;bottom:8px;padding:8px 14px;background:rgba(0,0,0,.55)}
#mCam .msg{color:#fff;font:15px system-ui,sans-serif;text-align:center;padding:20px;line-height:1.45}
#mCam .cb{display:flex;align-items:center;justify-content:space-around;padding:14px 10px calc(16px + env(safe-area-inset-bottom))}
#mCam .cb button{border:0;border-radius:12px;padding:12px 8px;font:600 14px system-ui,sans-serif;background:#eef0f3;color:#0d2a4a;min-width:70px}
#mCam .cb .shot{width:72px;height:72px;min-width:72px;border-radius:50%;background:#fff;border:5px solid #f2a900;padding:0}
#mCam .cb .shot:disabled{opacity:.4}`;
function camUi(){
  if(document.getElementById('mCam')) return;
  const s=document.createElement('style'); s.textContent=ccss; document.head.appendChild(s);
  const d=document.createElement('div'); d.id='mCam';
  d.innerHTML=`<div class="ch"><span id="cmT">Foto</span><button id="cmL" style="background:none;border:0;color:#fff;font-size:22px" hidden aria-label="Torcia">🔦</button></div>
  <div class="cv"><video id="cmV" playsinline muted autoplay></video><div class="msg" id="cmM" hidden></div></div>
  <div class="cb"><button id="cmX">✕ Annulla</button><button class="shot" id="cmS" aria-label="Scatta"></button><button id="cmG">🖼️ Galleria</button><button id="cmP">📄 PDF</button></div>`;
  document.body.appendChild(d);
}
function pickFile(capture,accept){ // da chiamare dentro un tocco dell'utente
  return new Promise(res=>{ const i=document.createElement('input'); i.type='file'; i.accept=accept||'image/*'; if(capture) i.setAttribute('capture','environment');
    i.style.display='none'; document.body.appendChild(i); i.onchange=()=>{ const f=i.files&&i.files[0]; i.remove(); res(f||null); }; i.click(); });
}
// Apre la fotocamera nella pagina; risolve con la foto (Blob/File) oppure null se annullato
// onShot (facoltativo): modalità a più scatti, la fotocamera resta aperta e ogni foto va a onShot; si chiude con ✓ Fine
async function shoot(title,onShot){
  camUi(); const M=document.getElementById('mCam'), V=document.getElementById('cmV'), S=document.getElementById('cmS'), G=document.getElementById('cmG'),
    X=document.getElementById('cmX'), L=document.getElementById('cmL'), MSG=document.getElementById('cmM');
  document.getElementById('cmT').textContent=title||'Foto'; M.classList.add('open'); V.hidden=false; MSG.hidden=true; S.disabled=true; L.hidden=true;
  let stream=null, torch=false;
  const stop=()=>{ if(stream) stream.getTracks().forEach(t=>t.stop()); stream=null; V.srcObject=null; };
  const fail=t=>{ stop(); V.hidden=true; MSG.hidden=false; MSG.innerHTML=t+'<br><br><button id="cmA" style="border:0;border-radius:12px;padding:12px 16px;font:600 15px system-ui,sans-serif;background:#f2a900;color:#0d2a4a">📷 Usa la fotocamera del telefono</button>'; S.disabled=true; };
  return new Promise(async res=>{
    let n=0; X.textContent=onShot?'✓ Fine':'✕ Annulla';
    const done=v=>{ stop(); M.classList.remove('open'); res(v); };
    const got=async b=>{ if(!onShot){ done(b); return; } n++; try{ await onShot(b); }catch(_){}
      MSG.hidden=false; MSG.textContent=`✓ ${n} foto aggiunte – scatta ancora o tocca ✓ Fine`; S.disabled=false; X.textContent=`✓ Fine (${n})`;
      V.style.opacity=.3; setTimeout(()=>V.style.opacity=1,120); };
    X.onclick=()=>done(onShot?n:null);
    G.onclick=async()=>{ const f=await pickFile(false); if(f) got(f); };
    const P=document.getElementById('cmP'); P.hidden=!!onShot; // un PDF scelto torna com'è: niente ritaglio
    P.onclick=async()=>{ const f=await pickFile(false,'application/pdf,.pdf'); if(f) done(f); };
    M.onclick=async e=>{ if(e.target&&e.target.id==='cmA'){ const f=await pickFile(true); if(f) got(f); } };
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){ fail('Questo browser non permette di usare la fotocamera dentro l\'app.<br>Usa la fotocamera del telefono oppure 🖼️ Galleria.'); return; }
    try{ stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:4096},height:{ideal:3072}}}); }
    catch(e){ fail(/NotAllowed|Permission/i.test(e.name+e.message)?'Accesso alla fotocamera negato.<br>Consenti la fotocamera per questo sito nelle impostazioni del browser, oppure:':'Fotocamera non disponibile ('+e.name+').'); return; }
    if(!M.classList.contains('open')){ stop(); return; }
    V.srcObject=stream; try{ await V.play(); }catch(_){}
    const track=stream.getVideoTracks()[0];
    try{ const cp=track.getCapabilities&&track.getCapabilities(); if(cp&&cp.torch){ L.hidden=false; L.onclick=async()=>{ torch=!torch; try{ await track.applyConstraints({advanced:[{torch}]}); }catch(_){} L.style.opacity=torch?1:.6; }; L.style.opacity=.6; } }catch(_){}
    S.disabled=false;
    const frame=()=>new Promise(r=>{ const w=V.videoWidth,h=V.videoHeight; if(!w||!h) return r(null);
      const c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').drawImage(V,0,0,w,h); c.toBlob(b=>r(b&&b.size>1000?b:null),'image/jpeg',.92); });
    const dims=async b=>{ try{ const bm=await createImageBitmap(b); const d=[bm.width,bm.height]; if(bm.close) bm.close(); return d; }catch(_){ return null; } };
    S.onclick=async()=>{ S.disabled=true; MSG.hidden=false; MSG.textContent='Scatto…';
      try{
        if(!V.videoWidth) await new Promise(r=>{ V.onloadedmetadata=r; setTimeout(r,2000); });
        let blob=await frame(); const fd=blob&&await dims(blob);           // 1) fotogramma dell'anteprima (sempre affidabile)
        if(window.ImageCapture&&(!fd||Math.max(fd[0],fd[1])<2400)){        // 2) foto ad alta risoluzione, solo se valida e con lo stesso orientamento
          try{ const p=await Promise.race([new ImageCapture(track).takePhoto(),new Promise((_,ko)=>setTimeout(()=>ko(new Error('timeout')),4000))]);
            const pd=p&&p.size>1000&&await dims(p);
            if(pd&&(!fd||((pd[1]>pd[0])===(fd[1]>fd[0])&&pd[0]*pd[1]>fd[0]*fd[1]))) blob=p; }catch(_){}
        }
        if(!blob) blob=await frame();
        if(!blob) throw new Error('la fotocamera non ha restituito l\'immagine');
        await got(blob);
      }catch(e){ MSG.textContent='⚠️ Scatto non riuscito: '+e.message+'. Riprova oppure usa 🖼️ Galleria.'; S.disabled=false; }
    };
  });
}
window.Scan={edit,pdf,shoot,isPdf,pdfPages};
})();
