// Grain Lab "Make": Pictures -> Label -> Train -> Use it, all in the browser.
const COLORS=['#3d63c4','#ea580c','#dc2626','#16a34a','#9333ea','#0891b2','#db2777','#65a30d'];
const SAMPLES=['sample-20261216-221124.jpg','sample-20261216-221142.jpg','sample-20261216-221307.jpg'];
const TARGET=20,MIN=5,ROUNDS=30,LR=0.0015;
const TFJS='https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
const TFWASM='https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm@4.22.0/dist/';
const MOBILENET='https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js';
const ORT='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const $=id=>document.getElementById(id);
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const cv=$('cv'),ctx=cv.getContext('2d'),vid=$('vid');
let kinds=JSON.parse(localStorage.getItem('gl-kinds')||'null')||['Lentil','Peanut'];
// What the model is for: each option brings its own starting kinds. Kids can still add more kinds.
const FOR={lp:['Lentil','Peanut'],bs:['Bluestem seed','Contaminant'],any:[]};let mfor=localStorage.getItem('gl-for')||'lp';
let kind=0,pics=[],cur=null,img=null,drag=null,step=1,stream=null,camFor=0,fileFor=1;
let head=null,headKinds=[],labelsV=0,trainedV=-1,training=false,lastRun=null,useSaved=null;
const kname=k=>kinds[k]||'?',kcol=k=>COLORS[k%8];
const srcOf=p=>p.demo||p.src==='sample'?'sample':(p.src||'mine'),SRCN={sample:'Sample',camera:'Camera',upload:'Uploaded',mine:'Yours'};
function setSrc(id,p){const t=$(id);if(!t)return;if(!p){t.hidden=true;return}const s=srcOf(p);t.className='srcbig '+(s==='sample'?'sample':'mine');t.textContent=s==='sample'?'SAMPLE picture, not yours':'Your picture · '+SRCN[s];t.hidden=false}
const trainedText=t=>!t?'':t.sample&&!t.own?`${t.sample} SAMPLE pictures only`:t.sample?`${t.sample} sample + ${t.own} of your own pictures`:`${t.own} of your own pictures`;

// ---- IndexedDB: one record per picture {id, blob, w, h, boxes:[{k,x1,y1,x2,y2,auto?}] in 0..1, demo?}
const dbp=new Promise((ok,no)=>{const r=indexedDB.open('grainlab',2);
  r.onupgradeneeded=e=>{
    if(e.oldVersion<1)r.result.createObjectStore('pics',{keyPath:'id'});
    r.result.createObjectStore('models');
  };
  r.onblocked=()=>$('saved').textContent='Close other Make tabs and reload to open your work.';
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(r.error)});
const tx=async(mode,fn,store='pics')=>{const db=await dbp;return new Promise((ok,no)=>{const t=db.transaction(store,mode),s=t.objectStore(store),r=fn(s);t.oncomplete=()=>ok(r&&r.result);t.onabort=t.onerror=()=>no(t.error)})};
const dbAll=()=>tx('readonly',s=>s.getAll());
const save=p=>tx('readwrite',s=>s.put({id:p.id,blob:p.blob,w:p.w,h:p.h,boxes:p.boxes,t:p.t,demo:p.demo,src:p.src}));
const dbDel=id=>tx('readwrite',s=>s.delete(id));
const loadURL=u=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u});
const picImg=p=>p.imgP||(p.imgP=loadURL(p.url));

// Shrink to at most 1280 px on the long side and keep as JPEG.
async function addFrom(el,w,h,extra){
  const s=Math.min(1,1280/Math.max(w,h)),c=document.createElement('canvas');
  c.width=Math.round(w*s);c.height=Math.round(h*s);c.getContext('2d').drawImage(el,0,0,c.width,c.height);
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));
  const p={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),blob,w:c.width,h:c.height,boxes:[],t:Date.now(),url:URL.createObjectURL(blob),...extra};
  p.fingerprint=crc32(new Uint8Array(await blob.arrayBuffer()));
  await save(p);pics.push(p);return p;
}

// ---- Steps
function counts(){const c={};for(const p of pics)for(const b of p.boxes)c[b.k]=(c[b.k]||0)+1;return c}
function ready(){
  const c=counts(),used=Object.keys(c).map(Number);
  const enough=used.length>=2&&used.every(k=>c[k]>=MIN);
  return {c,used,enough,ok:enough&&heldPictures(c).size>0};
}
const chosen=()=>(!!localStorage.getItem('gl-for')||pics.length>0)&&kinds.length>=2;
function reach(){if(!chosen())return 0;let r=1;if(pics.length)r=2;if(r===2&&ready().ok)r=3;if(r===3&&trainedV===labelsV)r=4;if(useSaved)r=4;return r}
function renderStepper(){
  const r=reach(),done=[chosen(),pics.length>0,ready().ok,trainedV===labelsV,false];
  document.querySelectorAll('#stepper button').forEach(b=>{
    const s=+b.dataset.s;b.disabled=s>r;b.classList.toggle('done',done[s]&&s!==step);
    b.querySelector('i').textContent=done[s]&&s!==step?'✓':s+1;
    if(s===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
  });
  $('go2').disabled=r<2;$('go3').disabled=r<3;$('go4').disabled=r<4;
  const N=['Model','Pictures','Label','Train','Use it'],why=[mfor==='any'&&kinds.length<2?'Add at least 2 labels':'Pick what it should find',`Add at least one picture`,`Each kind needs ${MIN} boxes`,'Train it first',''];
  $('back').disabled=step<=0||training;$('back').textContent=step>0?'← '+N[step-1]:'← Back';
  $('fwd').hidden=step>=4;$('fwd').disabled=step+1>r||training;$('fwd').textContent=N[step+1]?N[step+1]+' →':'';
  $('where').innerHTML=step<4&&step+1>r?why[step]:'';
  $('dl2').disabled=$('dl4').disabled=!pics.some(p=>p.boxes.length);$('dl1').disabled=!pics.length;
  const T=[['Your model','Pick what it should find. Check its labels. Give it a name.','Gets ready to learn these labels, and only these.'],
    ['Take pictures','Put your things on white paper. Use the camera or upload photos. Aim for 20.','Keeps your pictures on this device. Nothing is sent.'],
    ['Draw a box round every thing','Pick a kind, then drag a box round each thing, in every picture.','Turns each box into a flash card, with your name for it on the back.'],
    ['Teach your model','Give it a name, press Start training, then watch the three parts light up.','Practises on your practice cards for 30 rounds, then takes a test on cards it never saw.'],
    [useSaved?.name?`Try ${esc(useSaved.name)} on a new picture`:'Try your model on a new picture','Pick or take a picture it has never seen.','Your model finds each thing and names it.']][step];
  const C=step<4?['Your model: learns from this','Team model: does not change']:['Your model: finding things','Team model: only if you compare'];
  $('task').innerHTML=`<div class="tt"><h2>${T[0]}</h2><div class="chips"><span class="me">${C[0]}</span><span>${C[1]}</span></div></div><div class="dd"><div><b>You do</b>${T[1]}</div><div><b>The computer does</b>${T[2]}</div></div>`;
  {const c={sample:0,camera:0,upload:0,mine:0};pics.forEach(p=>c[srcOf(p)]++);const own=c.camera+c.upload+c.mine,el=$('srcnote');
    if(!pics.length||step===4)el.hidden=true;else{el.hidden=false;el.className='srcnote '+(c.sample?'sample':'mine');
      el.innerHTML=c.sample&&!own?`<b>These are SAMPLE pictures.</b> ${c.sample} ready-made practice photos, not yours. Take or upload your own to teach your own model.`:c.sample?`<b>${own} of yours + ${c.sample} samples.</b> Your pictures come first. <button class="linkbtn" id="rmSamples">Remove the samples</button>`:`<b>Your own pictures.</b> ${[c.camera&&c.camera+' taken with the camera',c.upload&&c.upload+' uploaded',c.mine&&c.mine+' yours'].filter(Boolean).join(', ')}.`}}
  $('demoBar').hidden=step!==1||pics.length>0;document.body.classList.toggle('working',step>1||pics.length>0);
}
function go(s){
  if(s>reach())return;
  stopCam();step=s;
  for(let i=0;i<=4;i++)$('s'+i).hidden=i!==s;
  if(s===0)renderFor();

  renderStepper();
  if(s===1)renderS1();
  if(s===2){renderLabel();openPic(cur&&pics.includes(cur)?cur:pics[0])}
  if(s===3){renderTrain();loadTF().catch(()=>{})}
  if(s===4)renderUse();
  if(s===1||s===4)renderModels();
  const top=$('stepper').getBoundingClientRect().top+scrollY-80;if(scrollY>top)scrollTo({top,behavior:'smooth'});
}
$('stepper').onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled)go(+b.dataset.s)};
$('back').onclick=()=>go(step-1);$('fwd').onclick=()=>go(step+1);$('go2').onclick=()=>go(2);$('go3').onclick=()=>go(3);$('go4').onclick=()=>go(4);
function changed(){
  labelsV++;
  if(lastRun){
    lastRun=null;
    $('saved').textContent=useSaved?'Labels changed. Your saved model still works. Train again to learn the new labels.':'Labels changed. Train again to use them.';
    modelTx('readwrite',s=>s.delete('current')).catch(console.warn);
  }
  renderStepper();
}

// ---- Step 1: Pictures
function thumbs(el,small){
  const mineFirst=[...pics.filter(p=>srcOf(p)!=='sample'),...pics.filter(p=>srcOf(p)==='sample')]; // your pictures first, samples last
  el.innerHTML=mineFirst.map(p=>[p,pics.indexOf(p)]).map(([p,i])=>`<button data-id="${p.id}" class="${cur===p?'on':''}" aria-label="Picture ${i+1} with ${p.boxes.length} boxes"><img src="${p.url}" alt=""><i class="src ${srcOf(p)==='sample'?'sample':'mine'}">${SRCN[srcOf(p)]}</i><span class="${p.boxes.length?'':'zero'}">${p.boxes.length}</span></button>`).join('');
}
function renderS1(){
  const n=pics.length;setSrc('src1',cur);
  $('count1').textContent=`${n} of ${TARGET} picture${TARGET>1?'s':''}`;
  $('meter1').style.width=Math.min(100,n/TARGET*100)+'%';
  thumbs($('thumbs1'));$('del1').disabled=!cur;
  if(!stream){
    const st=$('stage1');st.querySelector('img')?.remove();
    $('empty1').hidden=!!cur;
    if(cur){const i=document.createElement('img');i.src=cur.url;i.alt='Picked picture';i.style.cssText='display:block;width:100%;max-height:60vh;object-fit:contain';st.append(i)}
  }
  renderStepper();
}
$('thumbs1').onclick=e=>{const b=e.target.closest('button');if(b){cur=pics.find(p=>p.id===b.dataset.id);stopCam();renderS1()}};
$('add1').onclick=()=>{fileFor=1;$('file').click()};
$('add4').onclick=()=>{fileFor=4;$('file').click()};
$('file').onchange=async()=>{
  $('reset').disabled=true;
  try{
    const files=[...$('file').files];$('file').value='';
    for(const f of files){
      const u=URL.createObjectURL(f);
      const i=await loadURL(u).catch(()=>null);
      if(!i){URL.revokeObjectURL(u);continue}
      if(fileFor===1){cur=await addFrom(i,i.naturalWidth,i.naturalHeight,{src:'upload'});URL.revokeObjectURL(u)}
      else useOn(i,u,f.name,'upload');
    }
    if(fileFor===1){stopCam();renderS1()}
  }finally{$('reset').disabled=false}
};
$('srcnote').addEventListener('click',async e=>{
  if(!e.target.closest('#rmSamples'))return;
  const gone=pics.map((p,i)=>({del:p,i})).filter(x=>srcOf(x.del)==='sample');remember({dels:gone});
  for(const x of gone){await dbDel(x.del.id);pics.splice(pics.indexOf(x.del),1)}
  if(!pics.includes(cur))cur=pics[0]||null;
  changed();if(step===2)openPic(cur);else renderS1();
});
$('del1').onclick=async()=>{
  if(!cur)return;
  remember({del:cur,i:pics.indexOf(cur)});
  await dbDel(cur.id);const i=pics.indexOf(cur);pics.splice(i,1);cur=pics[Math.min(i,pics.length-1)]||null;changed();renderS1();
};

// ---- Camera (one video, moved into the step that uses it)
function stopCam(){
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
  $('camBox').hidden=true;$('cam1').textContent='Use camera';$('cam4').textContent='Use camera';
  if(camFor===4)$('stage4').hidden=true;
  if(camFor===1&&step===1){camFor=0;renderS1()}
  camFor=0;
}
async function startCam(n){
  if(stream){stopCam();return}
  if(!navigator.mediaDevices?.getUserMedia){alert('This browser cannot use the camera. Add photos instead.');return}
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false})}
  catch(e){alert('No camera, or it was not allowed. Add photos instead.');return}
  camFor=n;const st=$('stage'+n);
  if(n===1){st.querySelector('img')?.remove();$('empty1').hidden=true;$('cam1').textContent='Stop camera'}
  else{st.hidden=false;$('cam4').textContent='Stop camera'}
  st.append($('camBox'));$('camBox').hidden=false;vid.srcObject=stream;await vid.play();
}
$('cam1').onclick=()=>startCam(1);$('cam4').onclick=()=>startCam(4);
$('snap').onclick=async()=>{
  if(!vid.videoWidth)return;
  if(camFor===1){cur=await addFrom(vid,vid.videoWidth,vid.videoHeight,{src:'camera'});thumbs($('thumbs1'));const n=pics.length;$('count1').textContent=`${n} of ${TARGET} pictures`;$('meter1').style.width=Math.min(100,n/TARGET*100)+'%';$('del1').disabled=false;renderStepper()}
  else{const c=document.createElement('canvas');c.width=vid.videoWidth;c.height=vid.videoHeight;c.getContext('2d').drawImage(vid,0,0);useOn(c,c.toDataURL('image/jpeg',.9),'Camera picture','camera')}
};

// ---- Demo: our sample pictures with boxes already drawn (dashed, for kids to check)
function renderFor(){
  const has=pics.length>0;
  document.querySelectorAll('#forpick button').forEach(b=>{b.setAttribute('aria-pressed',!!localStorage.getItem('gl-for')&&b.dataset.for===mfor);b.disabled=has});
  $('forlock').hidden=!has;
  const free=pics.every(p=>!p.boxes.length);
  $('labels').innerHTML=kinds.map((k,i)=>`<span class="lab"><i style="background:${kcol(i)}"></i>${esc(k)}${free?`<button data-rm="${i}" aria-label="Remove ${esc(k)}">×</button>`:''}</span>`).join('')||'<span class="mut">No labels yet. Add at least 2.</span>';
  $('demo').hidden=mfor!=='lp';
  $('forhint').textContent=mfor==='lp'?'Practise with 3 ready-made pictures, or take or upload your own.':'Put your things on white paper, then Use camera or Upload photos.';
  if(document.activeElement!==$('mname0'))$('mname0').value=$('mname').value;
}
function saveKinds(){localStorage.setItem('gl-kinds',JSON.stringify(kinds));kind=Math.min(kind,Math.max(0,kinds.length-1));renderKinds();renderFor();renderStepper()}
$('forpick').onclick=e=>{
  const b=e.target.closest('[data-for]');if(!b||pics.length)return;
  mfor=b.dataset.for;localStorage.setItem('gl-for',mfor);kinds=FOR[mfor].slice();saveKinds();
};
$('labels').onclick=e=>{const b=e.target.closest('[data-rm]');if(!b||pics.some(p=>p.boxes.length))return;kinds.splice(+b.dataset.rm,1);saveKinds()};
$('addl').onsubmit=e=>{e.preventDefault();const v=$('newl').value.trim().slice(0,24);if(!v||kinds.some(k=>k.toLowerCase()===v.toLowerCase()))return;kinds.push(v);if(!localStorage.getItem('gl-for'))localStorage.setItem('gl-for',mfor);$('newl').value='';saveKinds()};
$('mname0').oninput=()=>{$('mname').value=$('mname0').value;localStorage.setItem('gl-name',$('mname0').value)};
$('mname').addEventListener('input',()=>localStorage.setItem('gl-name',$('mname').value));
$('mname').value=localStorage.getItem('gl-name')||'';
renderFor();
$('demo').onclick=async()=>{
  const btn=$('demo');$('reset').disabled=true;btn.disabled=true;btn.textContent='Loading…';
  try{
    const ki=n=>{let i=kinds.findIndex(k=>k.toLowerCase()===n.toLowerCase());if(i<0){kinds.push(n);i=kinds.length-1;localStorage.setItem('gl-kinds',JSON.stringify(kinds))}return i};
    const L=ki('Lentil'),P=ki('Peanut');
    const key=await fetch('/make/sample-boxes.json').then(r=>r.json());
    let first=null,added=false;
    for(const f of SAMPLES){
      let p=pics.find(x=>x.demo===f);
      if(!p){added=true;const i=await loadURL('/samples/'+f);p=await addFrom(i,i.naturalWidth,i.naturalHeight,{demo:f,src:'sample'});p.boxes=(key[f]||[]).map(b=>({...b,k:b.k?P:L,auto:true}));await save(p)}
      first=first||p;
    }
    cur=first;kind=L;if(added)changed();go(2);
  }catch(e){console.warn(e);alert('The sample pictures did not load. Check your internet.')}
  $('reset').disabled=false;btn.disabled=false;btn.textContent='Use sample pictures';
};

// ---- Step 2: Label
function renderKinds(){
  $('kinds').innerHTML=kinds.map((k,i)=>`<button class="kind" data-i="${i}" aria-pressed="${i===kind}" style="${i===kind?'color:'+kcol(i):''}"><i style="background:${kcol(i)}"></i><span style="color:var(--c-fg)">${esc(k)}</span></button>`).join('')+'<button class="kind add" data-add>+ New kind</button>';
}
$('kinds').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.add!==undefined){
    const n=(prompt('Name of the new kind (for example: Bead)')||'').trim().slice(0,24);
    if(!n||kinds.some(k=>k.toLowerCase()===n.toLowerCase()))return;
    kinds.push(n);localStorage.setItem('gl-kinds',JSON.stringify(kinds));kind=kinds.length-1;
  }else kind=+b.dataset.i;
  renderKinds();
};
function openPic(p){
  setSrc('src2',p);
  cur=p;img=null;thumbs($('thumbs2'));
  if(!p){cv.hidden=true;$('empty2').hidden=false;return}
  picImg(p).then(i=>{if(cur!==p)return;img=i;cv.width=p.w;cv.height=p.h;cv.hidden=false;$('empty2').hidden=true;draw()});
}
$('thumbs2').onclick=e=>{const b=e.target.closest('button');if(b)openPic(pics.find(p=>p.id===b.dataset.id))};
function draw(){
  if(!img||!cur)return;
  const w=cv.width,h=cv.height,lw=Math.max(2,w/300),fs=Math.max(14,Math.round(w/50));
  ctx.drawImage(img,0,0,w,h);ctx.lineWidth=lw;ctx.font=`600 ${fs}px Inter,sans-serif`;
  const all=drag&&drag.moved?[...cur.boxes,{k:kind,...norm(drag)}]:cur.boxes;
  for(const b of all){
    const c=kcol(b.k),x=b.x1*w,y=b.y1*h,bw=(b.x2-b.x1)*w,bh=(b.y2-b.y1)*h;
    ctx.setLineDash(b.auto?[lw*3,lw*2]:[]);ctx.strokeStyle=c;ctx.strokeRect(x,y,bw,bh);ctx.setLineDash([]);
    if(b.auto)continue;
    const t=kname(b.k),tw=ctx.measureText(t).width+fs*.6,th=fs*1.35,ty=y-th<0?y:y-th;
    if(bw<tw*.55)continue; // small boxes: colour only
    ctx.fillStyle=c;ctx.fillRect(x-lw/2,ty,tw,th);ctx.fillStyle='#fff';ctx.fillText(t,x+fs*.3-lw/2,ty+fs*1.02);
  }
}
const norm=d=>({x1:Math.min(d.x0,d.x),y1:Math.min(d.y0,d.y),x2:Math.max(d.x0,d.x),y2:Math.max(d.y0,d.y)});
function pt(e){const r=cv.getBoundingClientRect();return{x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))}}
cv.addEventListener('pointerdown',e=>{if(!cur)return;cv.setPointerCapture(e.pointerId);const p=pt(e);drag={x0:p.x,y0:p.y,x:p.x,y:p.y,moved:false,sx:e.clientX,sy:e.clientY}});
cv.addEventListener('pointermove',e=>{if(!drag)return;const p=pt(e);drag.x=p.x;drag.y=p.y;if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6)drag.moved=true;draw()});
cv.addEventListener('pointerup',async e=>{
  if(!drag)return;const d=drag;drag=null;
  const snap={p:cur,boxes:JSON.parse(JSON.stringify(cur.boxes))};
  if(d.moved){
    const b=norm(d),r=cv.getBoundingClientRect();
    if((b.x2-b.x1)*r.width>=4&&(b.y2-b.y1)*r.height>=4){remember(snap);cur.boxes.push({k:kind,...b})}
  }else{
    // Tap: the smallest box under the finger. Other kind (or a computer box) -> pick kind; same kind -> remove.
    const hit=cur.boxes.map((b,i)=>({b,i,a:(b.x2-b.x1)*(b.y2-b.y1)})).filter(o=>d.x0>=o.b.x1&&d.x0<=o.b.x2&&d.y0>=o.b.y1&&d.y0<=o.b.y2).sort((a,b)=>a.a-b.a)[0];
    if(!hit){draw();return}
    remember(snap);
    if(hit.b.k===kind&&!hit.b.auto)cur.boxes.splice(hit.i,1);else{hit.b.k=kind;delete hit.b.auto}
  }
  draw();changed();renderLabel();await save(cur);
});
cv.addEventListener('pointercancel',()=>{drag=null;draw()});

// A square crop around a box (box in source pixels), with a little paper around it.
function crop(src,b,size){
  const side=Math.max(b.x2-b.x1,b.y2-b.y1)*1.2,cx=(b.x1+b.x2)/2,cy=(b.y1+b.y2)/2;
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');
  x.fillStyle='#c8c8c8';x.fillRect(0,0,size,size);x.drawImage(src,cx-side/2,cy-side/2,side,side,0,0,size,size);return c;
}
const pxBox=(p,b)=>({x1:b.x1*p.w,y1:b.y1*p.h,x2:b.x2*p.w,y2:b.y2*p.h});
const bkey=(p,b)=>p.id+':'+[b.x1,b.y1,b.x2,b.y2].map(v=>v.toFixed(4)).join(',');
const thumbCache=new Map();
async function cardURL(p,b){const k=bkey(p,b);if(!thumbCache.has(k))thumbCache.set(k,crop(await picImg(p),pxBox(p,b),96).toDataURL('image/jpeg',.85));return thumbCache.get(k)}
function cardHTML(it,url){return `<button class="fc${it.b.auto?' auto':''}" data-id="${it.p.id}" data-key="${esc(it.key)}" title="${esc(kname(it.k))}"><img src="${url}" alt="${esc(kname(it.k))}"><span class="r"></span></button>`}
function items(){const a=[];for(const p of pics)for(const b of p.boxes)a.push({p,b,k:b.k,key:bkey(p,b)});return a}

let labelTick=0;
async function renderLabel(){
  renderKinds();thumbs($('thumbs2'));
  const t=++labelTick,its=items(),{c,used,ok,enough}=ready();
  $('autonote').hidden=!its.some(i=>i.b.auto);
  const need=used.filter(k=>c[k]<MIN);
  {const show=[...new Set([...kinds.map((_,i)=>i).slice(0,2),...used])],np=pics.filter(p=>p.boxes.length).length;
   $('need').className='need'+(ok?' ok':'');
   $('need').innerHTML=ok?'<b>Ready!</b> Tap <b>Train →</b> to teach your model.'
     :'<b>Train unlocks at:</b> '+show.map(k=>`<span class="${(c[k]||0)>=MIN?'d':''}"><i style="background:${kcol(k)}"></i>${esc(kname(k))} ${Math.min(c[k]||0,MIN)}/${MIN}</span>`).join('')+`<span class="${np>=2?'d':''}">Pictures ${Math.min(np,2)}/2</span>`;}
  $('coach').className='coach'+(ok?' go':'');
  $('coach').innerHTML=ok?`<b>Ready to train.</b> Every kind has ${MIN} or more boxes. More boxes usually means a smarter model.`
    :enough?'Label another picture with the same kinds. We need a whole picture for the test and examples of every kind for practice.'
    :used.length<2?`<b>Box at least 2 kinds, ${MIN} boxes each.</b> Use at least 2 different pictures.${used.length?` So far: ${used.map(k=>`${esc(kname(k))} ${c[k]}`).join(', ')}.`:''}`
    :`<b>Train unlocks at ${MIN} boxes per kind.</b> ${need.map(k=>`${esc(kname(k))}: ${c[k]}, box ${MIN-c[k]} more`).join('. ')}.`;
  const groups=used.map(k=>({k,its:its.filter(i=>i.k===k)}));
  const urls=await Promise.all(its.map(i=>cardURL(i.p,i.b)));if(t!==labelTick)return;
  const u=new Map(its.map((i,j)=>[i,urls[j]]));
  $('decks').innerHTML=groups.map(g=>`<div class="deck"><h3><i style="background:${kcol(g.k)}"></i>${esc(kname(g.k))} <em>${g.its.length} flash card${g.its.length>1?'s':''}${g.its.length<MIN?` · need ${MIN}`:' ✓'}</em></h3><div class="cards">${g.its.map(i=>cardHTML(i,u.get(i))).join('')}</div></div>`).join('');
  renderStepper();
}
$('decks').onclick=e=>{const b=e.target.closest('.fc');if(b)openPic(pics.find(p=>p.id===b.dataset.id))};

// ---- Libraries, loaded only when needed
const loadScript=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Could not load '+src));document.head.append(s)});
let tfP=null;
function loadTF(){
  return tfP||(tfP=(async()=>{
    await loadScript(TFJS);await loadScript(MOBILENET);await tf.ready();
    if(tf.getBackend()!=='webgl'){try{await loadScript(TFWASM+'tf-backend-wasm.min.js');tf.wasm.setWasmPaths(TFWASM);await tf.setBackend('wasm')}catch(e){await tf.setBackend('cpu')}}
    return mobilenet.load({version:2,alpha:1.0});
  })().catch(e=>{tfP=null;throw e}));
}
// Turn crops into MobileNet "fingerprints" (embeddings), 16 at a time.
async function embed(net,canvases,onStep){
  const out=[];
  for(let i=0;i<canvases.length;i+=16){
    const x=tf.tidy(()=>tf.stack(canvases.slice(i,i+16).map(c=>tf.browser.fromPixels(c))));
    const e=net.infer(x,true),d=await e.data(),D=e.shape[1];x.dispose();e.dispose();
    for(let j=0;j*D<d.length;j++)out.push(d.slice(j*D,(j+1)*D));
    onStep&&onStep(out.length);await tf.nextFrame();
  }
  return out;
}
const embCache=new Map();

// ---- Step 3: Train
let split=null;
// Keep identical JPEGs together, including repeat imports of a sample.
function heldPictures(count){
  const groups=new Map(),left={...count},held=new Set();
  for(const p of pics){
    if(!p.boxes.length)continue;
    const key=p.fingerprint??p.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(p);
  }
  const target=Math.max(1,Math.round(groups.size/5));
  let n=0;
  for(const group of [...groups.values()].reverse()){
    const take={};
    for(const p of group)for(const b of p.boxes)take[b.k]=(take[b.k]||0)+1;
    if(Object.keys(take).some(k=>take[k]>=left[k]))continue;
    for(const k in take)left[k]-=take[k];
    group.forEach(p=>held.add(p));
    if(++n===target)break;
  }
  return held;
}
function makeSplit(){
  const c=counts(),used=Object.keys(c).map(Number),held=heldPictures(c),practice=[],test=[];
  for(const i of items())(held.has(i.p)?test:practice).push(i);
  return {practice,test,used,held:[...held]};
}
async function renderTrain(){
  const fresh=trainedV===labelsV&&lastRun;
  split=fresh?lastRun.split:makeSplit();
  $('ncards').textContent=split.practice.length+split.test.length;$('ncardsS').textContent=`${split.practice.length} practice · ${split.test.length} test`;
  {const n=split.used.map(kname);$('q').textContent=n.length===2?`Can your model tell ${n[0]} from ${n[1]}?`:`Can your model tell ${n.slice(0,-1).join(', ')} and ${n.at(-1)} apart?`}if(!fresh)$('answer').textContent='Press Start training to find out.';
  $('held').innerHTML='<b>Test pictures, kept aside:</b>'+split.held.map(p=>
    `<span><img width="56" style="vertical-align:middle;border-radius:8px" src="${p.url}" alt=""> Picture ${pics.indexOf(p)+1}</span>`).join('');
  const all=[...split.practice,...split.test],urls=await Promise.all(all.map(i=>cardURL(i.p,i.b)));
  const u=new Map(all.map((i,j)=>[i,urls[j]]));
  $('pdeck').innerHTML=`<div class="deck"><h3>Practice cards <em>${split.practice.length} · it studies these</em></h3><div class="cards" id="pcards">${split.practice.map(i=>cardHTML(i,u.get(i))).join('')}</div></div>`;
  $('tdeck').innerHTML=`<div class="deck"><h3>Test cards <em>${split.test.length} · kept aside</em></h3><div class="cards" id="tcards">${split.test.map(i=>cardHTML(i,u.get(i))).join('')}</div></div>`;
  phase(fresh?4:0);
  if(fresh){showScores(lastRun.pred,lastRun.losses);summary(lastRun.pred);$('prog').textContent='';$('train').textContent='Train again'}
  else{
    drawLoss([]);$('lossV').textContent='';$('round').textContent='0';$('score').textContent='–';$('pscore').textContent='–';$('scoreBar').style.width='0';$('summary').hidden=true;$('train').textContent='Start training';
    $('prog').textContent=`${split.practice.length} practice cards and ${split.test.length} test cards. Press Start training.`;
  }
}
const PHN=['Three parts run in order: cut, practise, test.','Part 1: cutting every box into a small picture card, then making each card\'s fingerprint.','Part 2: each round it guesses every practice card, checks your name for it, and fixes itself a little. Watch the mistakes line go down.','Part 3: the fair test. Cards from pictures it never practised on.','Done. Practice cards taught it; test cards checked it.'];
let PH=0;function phase(n){PH=n;[1,2,3].forEach(i=>{const e=$('ph'+i);e.classList.toggle('on',i===n);e.classList.toggle('done',i<n)});$('phnote').textContent=PHN[n]||''}
function showScores(pred,losses){
  const r=losses.length-1;
  paintRings(pred);
  const np=split.practice.length,pr=pred.slice(0,np).filter((k,j)=>k===split.practice[j].k).length,tr=pred.slice(np).filter((k,j)=>k===split.test[j].k).length,nt=split.test.length;
  $('round').textContent=r;$('pscore').textContent=Math.round(pr/np*100)+'%';
  const tOn=PH===0||PH>=3;$('score').textContent=tOn&&nt?`${tr} of ${nt}`:'–';$('scoreBar').style.width=(tOn&&nt?tr/nt*100:0)+'%';
  $('lossV').textContent=losses[r].toFixed(2);drawLoss(losses);
}
function paintRings(pred){
  const all=[...split.practice,...split.test],btns=[...$('pcards').children,...$('tcards').children];
  const tOn=PH===0||PH>=3,np=split.practice.length;all.forEach((it,j)=>{const b=btns[j];if(!b||(!tOn&&j>=np))return;const ok=pred[j]===it.k;b.classList.toggle('ok',ok);b.classList.toggle('bad',!ok);b.querySelector('.r').textContent=ok?'✓':'✗';b.title=ok?`${kname(it.k)}, right`:`${kname(it.k)}, it said ${kname(pred[j])}`});
}
function drawLoss(L){
  const c=$('lossCv'),dpr=devicePixelRatio||1,W=c.clientWidth||600,H=c.clientHeight||220;
  c.width=W*dpr;c.height=H*dpr;const x=c.getContext('2d');x.scale(dpr,dpr);
  const col=v=>{const e=document.createElement('i');e.style.color=`var(${v})`;document.body.append(e);const r=getComputedStyle(e).color;e.remove();return r};
  const line=col('--c-line'),pri=col('--c-pri'),mut=col('--c-mut');
  const pad=8,max=Math.max(.01,...L,L.length?0:1);
  x.strokeStyle=line;x.lineWidth=1;for(let g=0;g<=4;g++){const y=pad+(H-2*pad)*g/4;x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()}
  if(!L.length){x.fillStyle=mut;x.font='600 15px Inter,sans-serif';x.textAlign='center';x.fillText('The mistakes line will appear here.',W/2,H/2);return}
  const px=i=>pad+(W-2*pad)*i/ROUNDS,py=v=>pad+(H-2*pad)*(1-v/max);
  x.strokeStyle=pri;x.lineWidth=3;x.lineJoin='round';x.beginPath();L.forEach((v,i)=>i?x.lineTo(px(i),py(v)):x.moveTo(px(i),py(v)));x.stroke();
  x.fillStyle=pri;L.forEach((v,i)=>{x.beginPath();x.arc(px(i),py(v),i===L.length-1?5:2.5,0,7);x.fill()});
}
addEventListener('resize',()=>{if(step===3&&lastRun&&!training)drawLoss(lastRun.losses)});

$('train').onclick=async()=>{
  if(training)return;
  trainedV=-1;lastRun=null;
  $('reset').disabled=true;
  $('saved').textContent='';
  training=true;$('train').disabled=true;$('go4').disabled=true;renderStepper();$('summary').hidden=true;
  document.querySelectorAll('#stepper button').forEach(b=>b.disabled=true);$('demo').disabled=true;
  const prog=$('prog');
  try{
    await renderTrain();
    prog.textContent='Getting ready: loading the picture model (about 14 MB, once). It already knows shapes and colours, so your model only has to learn your kinds.';
    const net=await loadTF();
    const all=[...split.practice,...split.test],need=all.filter(i=>!embCache.has(i.key));
    $('answer').textContent='Training… the answer comes after the test.';$('prog').scrollIntoView({behavior:'smooth',block:'start'});
    phase(1);prog.textContent=`Part 1 of 3, cutting cards: each of your ${all.length} boxes becomes a small card, then 1,280 numbers about its shape, colour and texture. 0 of ${need.length} done.`;
    const crops=await Promise.all(need.map(async i=>crop(await picImg(i.p),pxBox(i.p,i.b),224)));
    const embs=await embed(net,crops,n=>prog.textContent=`Part 1 of 3, cutting cards: each of your ${all.length} boxes becomes a small card, then 1,280 numbers about its shape, colour and texture. ${n} of ${need.length} done.`);
    need.forEach((i,j)=>embCache.set(i.key,embs[j]));
    const used=split.used,ci=Object.fromEntries(used.map((k,j)=>[k,j]));
    const X=a=>tf.tensor2d(a.map(i=>Array.from(embCache.get(i.key)))),Y=a=>tf.oneHot(tf.tensor1d(a.map(i=>ci[i.k]),'int32'),used.length);
    const Xp=X(split.practice),Yp=Y(split.practice),Xa=X(all);
    if(head)head.dispose();
    head=tf.sequential({layers:[tf.layers.dense({inputShape:[Xp.shape[1]],units:used.length,activation:'softmax',kernelInitializer:'zeros'})]});
    head.compile({optimizer:tf.train.sgd(LR),loss:'categoricalCrossentropy'});
    headKinds=used;let pred=[];
    const lossNow=async()=>{const t=head.evaluate(Xp,Yp,{batchSize:64}),v=(await t.data())[0];t.dispose();return v};
    const losses=[await lossNow()];
    phase(2);prog.textContent='Part 2 of 3, practising: starting.';
    for(let r=1;r<=ROUNDS;r++){
      await head.fit(Xp,Yp,{epochs:1,batchSize:8,shuffle:true});
      losses.push(await lossNow());
      const P=head.predict(Xa),A=P.argMax(1);pred=Array.from(await A.data()).map(j=>used[j]);P.dispose();A.dispose();
      showScores(pred,losses);
      prog.textContent=`Part 2 of 3, practising: round ${r} of ${ROUNDS}. It guesses all ${split.practice.length} practice cards, checks your names, and fixes itself a little.`;
      await sleep(140);
    }
    phase(3);prog.textContent=`Part 3 of 3, testing: it names the ${split.test.length} cards it never practised on. No fixing now: this is the real score.`;showScores(pred,losses);await sleep(900);
    Xp.dispose();Yp.dispose();Xa.dispose();
    cardsU.length=0;$('results').replaceChildren();
    trainedV=labelsV;lastRun={split,pred,losses};
    await saveModel();
    phase(4);summary(pred);{const np=split.practice.length,nt=split.test.length,right=pred.slice(np).filter((k,j)=>k===split.test[j].k).length;prog.textContent=`Done. ${useSaved?`Trained on ${trainedText(useSaved.trainedOn)}. `:''}It practised on ${np} cards for ${ROUNDS} rounds, then got ${right} of ${nt} test cards right. Saved as "${useSaved?useSaved.name:'your model'}" in this browser only.`}$('train').textContent='Train again';
  }catch(e){console.warn(e);prog.textContent='Something went wrong while training. Check your internet and try again.';if(useSaved){head=null;headKinds=useSaved.used.slice()}}
  training=false;$('reset').disabled=false;$('train').disabled=false;$('demo').disabled=false;renderStepper();
};
function summary(pred){
  const np=split.practice.length,nt=split.test.length;
  const wrongT=split.test.filter((it,j)=>pred[np+j]!==it.k),wrongP=split.practice.filter((it,j)=>pred[j]!==it.k);
  const right=nt-wrongT.length,pct=nt?Math.round(right/nt*100):0;
  const card=it=>`<span class="fc bad" title="${esc(kname(it.k))}, it said ${esc(kname(pred[(split.test.includes(it)?np+split.test.indexOf(it):split.practice.indexOf(it))]))}"><img src="${thumbCache.get(it.key)}" alt=""><span class="r">✗</span></span>`;
  const verdict=pct>=90?'Yes.':pct>=60?'Mostly.':'Not yet.';
  $('answer').innerHTML=`${verdict} ${right} of ${nt} test cards right.<small>Test cards come from pictures it never practised on. ${wrongT.length||wrongP.length?'The wrong cards are below.':'Next, use it on a new picture.'}</small>`;
  $('summary').innerHTML=wrongT.length||wrongP.length?`<h2>Wrong cards are clues</h2>
    ${wrongT.length?`<p>Test cards it still gets wrong:</p><div class="cards">${wrongT.map(card).join('')}</div>`:''}
    ${wrongP.length?`<p style="margin-top:10px">Practice cards it still gets wrong:</p><div class="cards">${wrongP.map(card).join('')}</div>`:''}
    <p style="margin-top:10px">Is the box tight? Is the name right? Do you need more of that kind? Fix them in Label, then train again.</p>`:'';
  $('summary').hidden=!(wrongT.length||wrongP.length);
}

// ---- Step 4: Use it
// Find things: dark or coloured spots on white paper (threshold, connected parts, drop tiny ones).
function findThings(el,w,h){
  const s=Math.min(1,480/Math.max(w,h)),W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s));
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(el,0,0,W,H);
  const d=x.getImageData(0,0,W,H).data,N=W*H,lum=new Float32Array(N),hist=new Uint32Array(256),m=new Uint8Array(N);
  for(let i=0;i<N;i++){const l=(d[i*4]+d[i*4+1]+d[i*4+2])/3;lum[i]=l;hist[l|0]++}
  let bg=0;for(let a=0,i=0;i<256;i++){a+=hist[i];if(a>=N/2){bg=i;break}}
  for(let i=0;i<N;i++){const r=d[i*4],g=d[i*4+1],b=d[i*4+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);m[i]=lum[i]<bg-45||(mx-mn)/(mx+1)>.16?1:0}
  const lab=new Int32Array(N),st=new Int32Array(N),comps=[];
  for(let i=0;i<N;i++){
    if(!m[i]||lab[i])continue;
    const id=comps.length+1;let sp=0,n=0,x1=W,y1=H,x2=0,y2=0;st[sp++]=i;lab[i]=id;
    while(sp){
      const j=st[--sp],px=j%W,py=(j/W)|0;n++;
      if(px<x1)x1=px;if(px>x2)x2=px;if(py<y1)y1=py;if(py>y2)y2=py;
      if(px>0&&m[j-1]&&!lab[j-1]){lab[j-1]=id;st[sp++]=j-1}
      if(px<W-1&&m[j+1]&&!lab[j+1]){lab[j+1]=id;st[sp++]=j+1}
      if(py>0&&m[j-W]&&!lab[j-W]){lab[j-W]=id;st[sp++]=j-W}
      if(py<H-1&&m[j+W]&&!lab[j+W]){lab[j+W]=id;st[sp++]=j+W}
    }
    comps.push({n,x1,y1,x2:x2+1,y2:y2+1});
  }
  const big=comps.filter(c=>c.n>=6);if(!big.length)return[];
  const med=big.map(c=>c.n).sort((a,b)=>a-b)[big.length>>1];
  return big.filter(c=>c.n>=.25*med&&c.n<.3*N).map(c=>({x1:Math.max(0,(c.x1-1)/s),y1:Math.max(0,(c.y1-1)/s),x2:Math.min(w,(c.x2+1)/s),y2:Math.min(h,(c.y2+1)/s)}));
}
const sure=()=>$('sure').value/100;
const cardsU=[];
function boxesOn(x,w,list,label,min){
  const lw=Math.max(2,w/320),fs=Math.max(13,Math.round(w/55));x.font=`600 ${fs}px Inter,sans-serif`;x.lineWidth=lw;
  for(const b of list){
    const ok=b.p>=min,c=ok?b.c:'#64748b';
    x.setLineDash(ok?[]:[lw*2,lw*2]);x.strokeStyle=c;x.strokeRect(b.x1,b.y1,b.x2-b.x1,b.y2-b.y1);x.setLineDash([]);
    if(!ok)continue;
    const t=`${label(b)} ${Math.round(b.p*100)}%`,tw=x.measureText(t).width+fs*.6,th=fs*1.35,ty=b.y1-th<0?b.y1:b.y1-th;
    if(b.x2-b.x1<tw*.55)continue; // small seeds: coloured box only
    x.fillStyle=c;x.fillRect(b.x1-lw/2,ty,tw,th);x.fillStyle='#fff';x.fillText(t,b.x1+fs*.3-lw/2,ty+fs*1.02);
  }
}
function drawU(c){
  const x=c.out.getContext('2d'),r=c.r;x.drawImage(c.el,0,0,c.out.width,c.out.height);
  c.cnt={};
  if(!c.found){c.cap.innerHTML=`Looking…<small>${esc(c.name)}</small>`;return}
  const list=c.found.map(b=>({x1:b.x1*r,y1:b.y1*r,x2:b.x2*r,y2:b.y2*r,p:b.p,k:b.k,c:kcol(b.k)}));
  boxesOn(x,c.out.width,list,b=>kname(b.k),sure());
  for(const b of c.found)if(b.p>=sure())c.cnt[b.k]=(c.cnt[b.k]||0)+1;
  const unsure=c.found.filter(b=>b.p<sure()).length;
  c.cap.innerHTML=`${headKinds.map(k=>`${esc(kname(k))} ${c.cnt[k]||0}`).join(' · ')}<small>${c.found.length} things found${unsure?`, ${unsure} not sure (grey)`:''}. Things that touch count as one. ${esc(c.name)}</small>`;
  if(c.ours){
    const o=c.ours.getContext('2d');o.drawImage(c.el,0,0,c.ours.width,c.ours.height);
    if(c.yolo)boxesOn(o,c.ours.width,c.yolo.map(b=>({...b,x1:b.x1*r,y1:b.y1*r,x2:b.x2*r,y2:b.y2*r,c:YK[b.k]?.c||'#64748b'})).filter(b=>b.p>=sure()),b=>YK[b.k]?.n||'?',0);
  }
}
function totalsU(){
  const t={};let n=0;for(const c of cardsU)if(c.found){n++;for(const k in c.cnt)t[k]=(t[k]||0)+c.cnt[k]}
  $('foundc').hidden=!n; // nothing to show until a picture has been checked
  $('tiles').innerHTML=headKinds.map(k=>`<div class="tile"><span><i style="background:${kcol(k)}"></i>${esc(kname(k))}</span><b>${n?t[k]||0:'–'}</b></div>`).join('');
  let s=n?`Total across ${n} picture${n>1?'s':''}.`:'Totals across your pictures.';
  if($('cmp').checked){const y=[0,0,0];let m=0;for(const c of cardsU)if(c.yolo){m++;for(const b of c.yolo)if(b.p>=sure())y[b.k]++}if(m)s+=` Team model: ${y[0]} lentils, ${y[1]} peanuts${y[2]?`, ${y[2]} bad lentils`:''}.`}
  $('tsum').textContent=s;
}
function renderUse(){
  $('samples4').innerHTML=SAMPLES.map(f=>`<button data-f="${f}" aria-label="Use this sample picture"><img src="/samples/${f}" alt="Lentils and peanuts on white paper" loading="lazy"></button>`).join('');
  $('dl').disabled=!pics.some(p=>p.boxes.length);
  totalsU();
}
$('samples4').onclick=e=>{const b=e.target.closest('button');if(b)useURL('/samples/'+b.dataset.f,b.dataset.f)};
async function useURL(u,name){try{const i=await loadURL(u);await useOn(i,u,name,'sample')}catch(e){console.warn(e)}}
let useLock=Promise.resolve();
function useOn(el,url,name,src){
  const w=el.naturalWidth||el.width,h=el.naturalHeight||el.height,r=Math.min(1,1200/Math.max(w,h));
  const card=document.createElement('article');card.className='res'+($('cmp').checked?' three':'');
  card.innerHTML=`<div class="pair"><figure><figcaption>${src==='sample'?'<span class="src sample">Sample</span> picture':'<span class="src mine">'+(src==='camera'?'Camera':'Uploaded')+'</span> picture'}</figcaption><img alt="Original picture"></figure><figure><figcaption>Your model found</figcaption><canvas role="img" aria-label="New picture with boxes from your model"></canvas></figure><figure class="ours" ${$('cmp').checked?'':'hidden'}><figcaption>Team model found</figcaption><canvas role="img" aria-label="New picture with boxes from our model"></canvas></figure></div><p class="cap"></p>`;
  card.querySelector('img').src=url;
  const out=card.querySelector('canvas'),ours=card.querySelector('.ours canvas');
  out.width=ours.width=Math.round(w*r);out.height=ours.height=Math.round(h*r);
  const c={el,w,h,r,name,out,ours,card,cap:card.querySelector('.cap'),found:null,yolo:null,cnt:{}};
  cardsU.push(c);$('results').prepend(card);drawU(c);
  if($('cmp').checked)runOurs(c);
  const job=useLock.then(async()=>{
    const net=await loadTF(),boxes=findThings(el,w,h);
    const embs=await embed(net,boxes.map(b=>crop(el,b,224)));
    if(!head)head=await tf.loadLayersModel(tf.io.fromMemory((useSaved||lastRun).artifacts));
    const P=tf.tidy(()=>head.predict(tf.tensor2d(embs.map(e=>Array.from(e))))),p=await P.array();P.dispose();
    c.found=boxes.map((b,i)=>{let j=0;p[i].forEach((v,q)=>{if(v>p[i][j])j=q});return{...b,k:headKinds[j],p:p[i][j]}});
    card.dataset.done=c.found.length;drawU(c);totalsU();
  }).catch(e=>{console.warn(e);c.cap.textContent='Could not read this picture.'});
  useLock=job;return job;
}
$('sure').oninput=()=>{$('sureV').textContent=$('sure').value+'%';cardsU.forEach(drawU);totalsU()};
$('cmp').onchange=()=>{
  const on=$('cmp').checked;
  for(const c of cardsU){c.card.classList.toggle('three',on);c.card.querySelector('.ours').hidden=!on;if(on&&!c.yolo)runOurs(c)}
  totalsU();
};

// ---- Our model (YOLO, same code as /try/)
const YK=[{n:'lentil',c:'#3d63c4'},{n:'peanut',c:'#ea580c'},{n:'bad lentil',c:'#dc2626'}];
let ortP=null;
function getOurs(){
  return ortP||(ortP=(async()=>{
    await loadScript(ORT+'ort.min.js');ort.env.wasm.wasmPaths=ORT;ort.env.wasm.numThreads=1;
    return ort.InferenceSession.create('/model/lentils.onnx',{executionProviders:['wasm']});
  })().catch(e=>{ortP=null;throw e}));
}
const S=640,pre=document.createElement('canvas');pre.width=pre.height=S;const pctx=pre.getContext('2d',{willReadFrequently:true});
async function yolo(el,w,h){
  const s=await getOurs();
  const r=Math.min(S/w,S/h),nw=Math.round(w*r),nh=Math.round(h*r),px=(S-nw)/2,py=(S-nh)/2;
  pctx.fillStyle='rgb(114,114,114)';pctx.fillRect(0,0,S,S);pctx.drawImage(el,px,py,nw,nh);
  const d=pctx.getImageData(0,0,S,S).data,N=S*S,f=new Float32Array(3*N);
  for(let i=0;i<N;i++){f[i]=d[i*4]/255;f[i+N]=d[i*4+1]/255;f[i+2*N]=d[i*4+2]/255}
  const out=await s.run({images:new ort.Tensor('float32',f,[1,3,S,S])});
  const o=out.output0.data,res=[];
  for(let i=0;i<o.length;i+=6){if(o[i+4]<0.05)continue;res.push({x1:(o[i]-px)/r,y1:(o[i+1]-py)/r,x2:(o[i+2]-px)/r,y2:(o[i+3]-py)/r,p:o[i+4],k:Math.round(o[i+5])})}
  return res;
}
let yLock=Promise.resolve();
function runOurs(c){
  c.ours.getContext('2d').drawImage(c.el,0,0,c.ours.width,c.ours.height);
  yLock=yLock.then(()=>yolo(c.el,c.w,c.h)).then(d=>{c.yolo=d;c.card.dataset.ours=d.length;drawU(c);totalsU()}).catch(e=>console.warn(e));
}

// ---- Download for training (YOLO format zip, store-only)
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
function zip(files){
  const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  for(const f of files){
    const name=enc.encode(f.name),d=f.data,crc=crc32(d);
    const h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint16(10,0,true);h.setUint16(12,0x21,true);
    h.setUint32(14,crc,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,name.length,true);h.setUint16(28,0,true);
    parts.push(h,name,d);
    const c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);c.setUint16(12,0,true);c.setUint16(14,0x21,true);
    c.setUint32(16,crc,true);c.setUint32(20,d.length,true);c.setUint32(24,d.length,true);c.setUint16(28,name.length,true);c.setUint32(42,off,true);
    cen.push(c,name);off+=30+name.length+d.length;
  }
  const size=cen.reduce((a,x)=>a+x.byteLength,0),e=new DataView(new ArrayBuffer(22));
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,e],{type:'application/zip'});
}
$('dl2').onclick=$('dl4').onclick=()=>$('dl').onclick();
$('dl').onclick=async()=>{
  const enc=new TextEncoder(),files=[],f6=n=>n.toFixed(6);let n=0;
  const stamp=new Date().toISOString().slice(0,16).replace(/[-:]/g,'').replace('T','-')+'-'+Math.random().toString(36).slice(2,6);
  for(const p of pics){
    if(!p.boxes.length)continue;
    const base=`img-${stamp}-`+String(++n).padStart(3,'0');
    files.push({name:`images/${base}.jpg`,data:new Uint8Array(await p.blob.arrayBuffer())});
    const txt=p.boxes.map(b=>`${b.k} ${f6((b.x1+b.x2)/2)} ${f6((b.y1+b.y2)/2)} ${f6(b.x2-b.x1)} ${f6(b.y2-b.y1)}`).join('\n')+'\n';
    files.push({name:`labels/${base}.txt`,data:enc.encode(txt)});
  }
  const yaml=`# Made with Grain Lab (grainlab.twirbo.com)\npath: .\ntrain: images\nval: images\nnames:\n${kinds.map((k,i)=>`  ${i}: ${JSON.stringify(k.toLowerCase())}`).join('\n')}\n`;
  files.push({name:'data.yaml',data:enc.encode(yaml)});
  const a=document.createElement('a');a.href=URL.createObjectURL(zip(files));a.download=`grain-lab-labels-${stamp}.zip`;document.body.append(a);a.click();a.remove();
};

// Save the classifier and its quiz together. Never pair weights with edited labels.
const modelTx=(mode,fn)=>tx(mode,fn,'models');
function signature(){
  return JSON.stringify(pics.filter(p=>p.boxes.length).map(p=>[p.id,p.boxes]));
}
async function saveModel(){
  $('saved').textContent='Saving your model…';$('prog').textContent='Saving your model in this browser. Nothing is sent anywhere.';
  try{
    const {pred,losses,split}=lastRun;
    const held=split.held.map(p=>p.id);
    await head.save(tf.io.withSaveHandler(async artifacts=>{
      await modelTx('readwrite',s=>s.put({artifacts,pred,losses,held,labels:signature(),kinds},'current'));
      const all=((await modelTx('readonly',s=>s.getAll()).catch(()=>[]))||[]).filter(m=>m&&m.id);
      const typed=$('mname').value.trim(),same=useSaved&&(!typed||typed===useSaved.name)&&all.some(m=>m.id===useSaved.id),id=same?useSaved.id:'m'+Date.now().toString(36),name=(typed||(same?useSaved.name:`Model ${all.length+1}`)).slice(0,30); // Train again without a new name updates the model in use
      const sc={sample:0,own:0};pics.filter(p=>p.boxes.length).forEach(p=>srcOf(p)==='sample'?sc.sample++:sc.own++);
      const rec={id,name,t:Date.now(),artifacts,pred,losses,kinds:kinds.slice(),used:headKinds.slice(),trainedOn:sc};
      await modelTx('readwrite',s=>s.put(rec,'m:'+id));
      useSaved=rec;
      return {modelArtifactsInfo:tf.io.getModelArtifactsInfoForJSON(artifacts)};
    }));
    $('saved').textContent=`Saved as "${useSaved.name}" on this device`;
  }catch(e){
    console.warn(e);
    $('saved').textContent='Could not save your model. You can still use it in this tab.';
  }
}
async function restoreModel(){
  const saved=await modelTx('readonly',s=>s.get('current'));
  if(!saved||saved.labels!==signature()||!ready().ok)return;
  const split=makeSplit();
  if(JSON.stringify(saved.held)!==JSON.stringify(split.held.map(p=>p.id)))return;
  if(split.used.some(k=>saved.kinds[k]!==kinds[k]))return;
  // Load the runtime only when a picture needs a prediction.
  lastRun={split,pred:saved.pred,losses:saved.losses,artifacts:saved.artifacts};
  headKinds=split.used;
  trainedV=labelsV;
  $('saved').textContent='Saved on this device';
}
$('reset').onclick=async()=>{
  if(training||!confirm('Delete all Make pictures, boxes, kinds and your trained model from this browser?'))return;
  stopCam();
  document.querySelector('main').inert=true;
  try{
    const db=await dbp;
    await new Promise((ok,no)=>{
      const t=db.transaction(['pics','models'],'readwrite');
      t.oncomplete=ok;t.onabort=()=>no(t.error);
      t.objectStore('pics').clear();
      t.objectStore('models').clear();
    });
    localStorage.removeItem('gl-kinds');localStorage.removeItem('gl-for');localStorage.removeItem('gl-name');mfor='lp';
    location.reload();
  }catch(e){
    console.warn(e);
    document.querySelector('main').inert=false;
    $('saved').textContent='Could not clear your work. Try again.';
  }
};

// Keep Make running while the guide or a guide search opens separately.
document.addEventListener('click',e=>{
  const link=e.target.closest('a[href]');
  if(!link||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const url=new URL(link.href);
  if(url.origin===location.origin&&(url.pathname==='/learn'||url.pathname.startsWith('/learn/'))){
    e.preventDefault();
    window.open(url.href,'_blank','noopener');
  }
});
document.addEventListener('submit',e=>{
  const url=new URL(e.target.action);
  if(!e.defaultPrevented&&url.origin===location.origin&&(url.pathname==='/learn'||url.pathname.startsWith('/learn/'))){
    e.preventDefault();
    url.search=new URLSearchParams(new FormData(e.target));
    window.open(url.href,'_blank','noopener');
  }
});

// ---- Start
document.querySelector('main').inert=true;
(async()=>{
  renderKinds();
  pics=(await dbAll()).sort((a,b)=>a.t-b.t);
  for(const p of pics){
    p.url=URL.createObjectURL(p.blob);
    p.fingerprint=crc32(new Uint8Array(await p.blob.arrayBuffer()));
  }
  await restoreModel();
  const want=new URLSearchParams(location.search).get('use');
  if(want){const m=await modelTx('readonly',s=>s.get('m:'+want)).catch(()=>null);if(m)adopt(m)}
  cur=pics[pics.length-1]||null;
  go((lastRun||useSaved)?4:pics.length?2:chosen()?1:0);
})().catch(e=>{
  console.warn(e);
  $('saved').textContent='Could not open saved work. Check browser storage and reload.';
}).finally(()=>document.querySelector('main').inert=false);

$('dl1').onclick=async()=>{
  const files=[];let n=0;
  const stamp=new Date().toISOString().slice(0,16).replace(/[-:]/g,'').replace('T','-');
  for(const p of pics)files.push({name:`images/picture-${String(++n).padStart(3,'0')}.jpg`,data:new Uint8Array(await p.blob.arrayBuffer())});
  const a=document.createElement('a');a.href=URL.createObjectURL(zip(files));a.download=`grain-lab-pictures-${stamp}.zip`;document.body.append(a);a.click();a.remove();
};
// ---- Your models: every trained model is saved by name in this browser, and can be downloaded
function adopt(m){useSaved=m;head=null;headKinds=m.used.slice()}
async function renderModels(){
  const list=((await modelTx('readonly',s=>s.getAll()).catch(()=>[]))||[]).filter(m=>m&&m.id).sort((a,b)=>b.t-a.t);
  const html='<h2 class="h3">Your models</h2>'+(list.length?list.map(m=>{const on=useSaved&&useSaved.id===m.id;
    return `<div class="mrow${on?' on':''}"><input class="mn" data-id="${m.id}" value="${esc(m.name)}" maxlength="30" aria-label="Model name"><small>${esc(m.used.map(k=>m.kinds[k]||'?').join(', '))} · ${new Date(m.t).toLocaleDateString()}</small>${m.trainedOn?`<small>${m.trainedOn.sample&&!m.trainedOn.own?'<b class="src sample">Trained on sample pictures only</b>':'Trained on '+esc(trainedText(m.trainedOn))}</small>`:''}<span class="mact"><button class="btn sm" data-act="use" data-id="${m.id}">${on?'In use':'Use it'}</button><button class="btn sm" data-act="dl" data-id="${m.id}">Download</button><button class="linkbtn" data-act="del" data-id="${m.id}">Delete</button></span></div>`}).join(''):'<p class="mut" style="margin:0;font-size:15px">Train a model and it shows up here with its name.</p>')+'<p class="mut" style="margin:10px 0 0;font-size:14px">Saved in this browser only. Nothing is sent to us.</p>';
  for(const id of ['mm1','mm4']){const e=$(id);if(e)e.innerHTML=html}
}
function downloadModel(m){
  const enc=new TextEncoder(),a=m.artifacts,wd=a.weightData;
  const weights=wd instanceof ArrayBuffer?new Uint8Array(wd):new Uint8Array(wd.buffer||wd);
  const model={modelTopology:a.modelTopology,format:a.format,generatedBy:a.generatedBy,convertedBy:a.convertedBy,weightsManifest:[{paths:['weights.bin'],weights:a.weightSpecs}]};
  const info={name:m.name,made:new Date(m.t).toISOString(),kinds:m.used.map(k=>m.kinds[k]||'?'),input:'1280 numbers: a MobileNet v2 (alpha 1.0) fingerprint of one cropped thing',output:'one sureness number per kind, in the order of "kinds"'};
  const readme='Made with Grain Lab (grainlab.twirbo.com), Make.\nThis is the small learning layer of your model. It names a thing from its MobileNet v2 fingerprint.\nLoad it with TensorFlow.js: tf.loadLayersModel("model.json"). See kinds.json for the order of the kinds.\n';
  const files=[{name:'model.json',data:enc.encode(JSON.stringify(model))},{name:'weights.bin',data:weights},{name:'kinds.json',data:enc.encode(JSON.stringify(info,null,2))},{name:'README.txt',data:enc.encode(readme)}];
  const a2=document.createElement('a');a2.href=URL.createObjectURL(zip(files));a2.download=`grain-lab-model-${m.name.replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'')||'model'}.zip`;document.body.append(a2);a2.click();a2.remove();
}
document.addEventListener('change',async e=>{
  const i=e.target.closest('.mn');if(!i)return;
  const m=await modelTx('readonly',s=>s.get('m:'+i.dataset.id)).catch(()=>null);if(!m)return;
  m.name=i.value.trim().slice(0,30)||m.name;await modelTx('readwrite',s=>s.put(m,'m:'+m.id));
  if(useSaved&&useSaved.id===m.id)useSaved.name=m.name;renderModels();
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('#mm1 [data-act],#mm4 [data-act]');if(!b)return;
  const m=await modelTx('readonly',s=>s.get('m:'+b.dataset.id)).catch(()=>null);if(!m)return;
  if(b.dataset.act==='use'){adopt(m);go(4);renderModels()}
  else if(b.dataset.act==='dl')downloadModel(m);
  else if(confirm(`Delete "${m.name}"?`)){
    await modelTx('readwrite',s=>s.delete('m:'+m.id));
    if(useSaved&&useSaved.id===m.id){useSaved=null;head=null}
    renderModels();if(step>reach())go(reach());else renderStepper();
  }
});

// ---- Undo: box changes and deleted pictures, newest first (button or Ctrl/Cmd+Z).
const hist=[];
function remember(h){hist.push(h);if(hist.length>100)hist.shift();undoBtns()}
function undoBtns(){document.querySelectorAll('.undo').forEach(b=>{b.hidden=!hist.length;b.disabled=training})}
async function undo(){
  const h=hist.pop();if(!h||training)return;
  if(h.dels){for(const x of h.dels){pics.splice(Math.min(x.i,pics.length),0,x.del);await save(x.del)}cur=h.dels[0].del}
  else if(h.del){pics.splice(Math.min(h.i,pics.length),0,h.del);await save(h.del);cur=h.del}
  else{h.p.boxes=h.boxes;cur=h.p;await save(h.p)}
  changed();undoBtns();
  if(step===1)renderS1();else if(step===2){renderLabel();openPic(cur)}
}
document.querySelectorAll('.undo').forEach(b=>b.onclick=undo);
addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)&&step<=2){e.preventDefault();undo()}});
undoBtns();
