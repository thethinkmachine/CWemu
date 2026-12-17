// Startup, and the cartridge library for bare builds.
// A built-in page starts its cartridges straight away. A bare page has no
// simulator or ROMs: people add their own files, which are checked by hash,
// boot-tested, then kept in this browser's IndexedDB.
const ID_PATTERN=/^[A-Z]{2}[0-9]{3}S?$/;

// Small IndexedDB key-value store, with an in-memory fallback.
const store=(()=>{
 const memory=new Map();let opened;
 const open=()=>opened??=new Promise((resolve,reject)=>{
  const r=indexedDB.open('cwemu',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('files');
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
 }).catch(()=>null);
 const run=async(mode,fn)=>{
  const db=await open();
  if(!db)return fn(null)?.result;
  return new Promise((resolve,reject)=>{
   const t=db.transaction('files',mode);let request;
   request=fn(t.objectStore('files'));
   t.oncomplete=()=>resolve(request?.result);t.onerror=()=>reject(t.error);
  });
 };
 return {
  persistent:async()=>!!await open(),
  get:k=>run('readonly',s=>s?s.get(k):{result:memory.get(k)}),
  put:(k,v)=>run('readwrite',s=>s?s.put(v,k):void memory.set(k,v)),
  del:k=>run('readwrite',s=>s?s.delete(k):void memory.delete(k)),
 };
})();

const toBase64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s)};
const sha256=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
const crcTable=[...Array(256)].map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0});
const crc32=bytes=>{let c=~0;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return((~c)>>>0).toString(16).toUpperCase().padStart(8,'0')};
const modelHash=id=>[...id].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,0);

// The same worker script build.py assembles, from files the person added.
function assembleWorker(sim){
 let glue=sim.glue;
 for(const [from,to] of library.glueCuts)glue=glue.slice(0,glue.indexOf('function '+from+'('))+glue.slice(glue.indexOf('function '+to+'('));
 return ['const SIM_WASM=Uint8Array.from(atob("'+toBase64(sim.wasm)+'"),c=>c.charCodeAt(0));',
  library.sim,'(function(Module){',library.bindings,glue,'}).call(self,Module);',
  'const PROFILE_IDS='+library.runtime.tables[0][0]+', PROFILE_SLOTS='+library.runtime.slots+';',
  library.worker].join('\n');
}
// Profiles for models the simulator lacks come from a newer simlib.wasm, as in
// build.py: the tables are found from records both builds share, not offsets.
const unscramble=bytes=>bytes.subarray(1).map(b=>255-b);
const isModule=m=>m[0]===0&&m[1]===0x61&&m[2]===0x73&&m[3]===0x6d;
function heapReader(m){
 const leb=i=>{let v=0,s=0,b;do{b=m[i++];v+=(b&127)*2**s;s+=7}while(b&128);return [v,i]};
 const segments=[];
 for(let i=8;i<m.length;){
  const kind=m[i];let [size,at]=leb(i+1);const end=at+size;
  if(kind===11){
   let [count,j]=leb(at);
   while(count--){
    let flag,where=null,length;[flag,j]=leb(j);
    if(flag!==1){if(flag===2)[,j]=leb(j);[where,j]=leb(j+1);j++}
    [length,j]=leb(j);segments.push([where,j,length]);j+=length;
   }
  }
  i=end;
 }
 return (address,length)=>{
  for(const [where,start,size] of segments)
   if(where!==null&&where<=address&&address+length<=where+size)return m.subarray(start+address-where,start+address-where+length);
  return null;
 };
}
function findBytes(hay,needle,from=0){
 outer:for(let i=hay.indexOf(needle[0],from);i!==-1&&i<=hay.length-needle.length;i=hay.indexOf(needle[0],i+1)){
  for(let k=1;k<needle.length;k++)if(hay[i+k]!==needle[k])continue outer;
  return i;
 }
 return -1;
}
const findOnce=(hay,needle)=>{const at=findBytes(hay,needle);return at!==-1&&findBytes(hay,needle,at+1)===-1?at:-1};
function profileLayout(runtime,donor){
 const read=heapReader(runtime), [[idsAt],...records]=library.runtime.tables, n=library.runtime.slots;
 const view=new DataView(donor.buffer,donor.byteOffset,donor.byteLength);
 const ids=[...Array(n)].map((_,i)=>new DataView(read(idsAt,4*n).slice().buffer).getUint32(i*4,true));
 for(let slot=0;slot<n;slot++){
  if(!ids[slot])continue;
  const at=records.map(([address,size])=>{const r=read(address+slot*size,size);return r?findOnce(donor,r):-1});
  if(at.includes(-1)||(at[2]-at[0])%48)continue;
  const slots=(at[2]-at[0])/48, index=(32*slots-(at[1]-at[0]))/16;
  if(!Number.isInteger(index)||index<0)continue;
  const table=at[0]-32*index;
  const key=new Uint8Array(new Uint32Array([ids[slot]]).buffer);
  for(let p=findBytes(donor,key);p!==-1;p=findBytes(donor,key,p+1)){
   const start=p-4*index;
   if(start<0||start+4*slots>donor.length)continue;
   const listed=new Set([...Array(slots)].map((_,i)=>view.getUint32(start+i*4,true)));
   if(ids.filter(h=>h&&listed.has(h)).length>=8)return {slots,tables:[start,table,table+32*slots,table+48*slots]};
  }
 }
 return null;
}
// Which models the simulator lists, and which a newer build adds.
const MODEL_IDS=['EY','FY'].flatMap(s=>[...Array(1000)].flatMap((_,n)=>{const id=s+String(n).padStart(3,'0');return [id,id+'S']}));
let models;
function catalog(sim){
 if(models?.wasm===sim.wasm&&models?.donor===sim.donor)return models;
 const runtime=unscramble(sim.wasm), read=heapReader(runtime), n=library.runtime.slots;
 const view=new DataView(read(library.runtime.tables[0][0],4*n).slice().buffer);
 const listed=new Set([...Array(n)].map((_,i)=>view.getUint32(i*4,true)).filter(Boolean));
 const extra=new Map();let donor=null,layout=null;
 if(sim.donor){
  donor=unscramble(sim.donor);layout=profileLayout(runtime,donor);
  const ids=layout&&new DataView(donor.buffer,donor.byteOffset);
  for(let i=0;layout&&i<layout.slots;i++){
   const h=ids.getUint32(layout.tables[0]+i*4,true);
   if(h&&!listed.has(h)&&!extra.has(h))extra.set(h,i);
  }
 }
 return models={wasm:sim.wasm,donor:sim.donor,listed,extra,bytes:donor,layout};
}
const knowsModel=(sim,id)=>{const c=catalog(sim),h=modelHash(id);return c.listed.has(h)||c.extra.has(h)};
// Copy one model's profile out of a newer build.
function profileFields(sim,id){
 const c=catalog(sim), slot=c.extra.get(modelHash(id));
 if(slot===undefined)return null;
 return c.layout.tables.map((src,k)=>{
  const [dst,size]=library.runtime.tables[k], at=src+slot*size;
  return [dst+library.runtime.spare*size,toBase64(c.bytes.subarray(at,at+size))];
 });
}
function runWorker(message,onReply,timeout,timeoutMessage){
 return new Promise((resolve,reject)=>{
  const w=newSimulator();
  const finish=(error,value)=>{clearTimeout(timer);w.terminate();error?reject(error):resolve(value)};
  const timer=setTimeout(()=>finish(Error(timeoutMessage)),timeout);
  w.onerror=e=>finish(Error(e.message||'The simulator could not start.'));
  w.onmessage=({data:d})=>d.error?finish(Error(d.error)):onReply(d,finish);
  w.postMessage(message);
 });
}
// Boot a ROM once and return the firmware version it reports.
function probe(rom,id,profile){
 let firmware;
 return runWorker({rom:rom.slice(),id,hash:modelHash(id),profile,solar:false,expected:null,memory:null},(d,finish)=>{
  if(d.firmware)firmware=d.firmware;
  if(firmware&&d.pixels?.subarray(256).some(Boolean))finish(null,firmware);
 },15000,'The calculator did not start.');
}
// Work out which model a ROM is for from its contents.
async function identify(item,sim){
 const known=library.known[item.sha]?.id;
 if(known)return known;
 if(item.bytes.length%0x10000===0&&item.bytes.length>0x72000){
  const id=new TextDecoder().decode(item.bytes.subarray(0x71FEE,0x71FF4)).replace('-','');
  if(ID_PATTERN.test(id))return id;
 }
 const candidates=MODEL_IDS.filter(id=>knowsModel(sim,id)).map(id=>[id,profileFields(sim,id)]);
 return runWorker({identify:item.bytes.slice(),candidates},(d,finish)=>finish(null,d.identified),30000,'The ROM could not be read.').catch(()=>null);
}

async function loadSimulator(){
 const [glue,wasm,donor]=await Promise.all(['glue','wasm','donor'].map(k=>store.get('sim:'+k)));
 return {glue,wasm,donor:donor?.bytes||donor||null};
}
const simulatorReady=sim=>!!(sim.glue&&sim.wasm);

// Reuse each cartridge's pixel art and colors in the library and About.
function miniCart(m,index){
 const body=document.createElement('span');
 body.className='miniCart';body.setAttribute('aria-hidden','true');
 const paint=m?.paint||palette[index%palette.length];
 for(const [k,v] of Object.entries(paint))body.style.setProperty('--'+k,v);
 body.innerHTML='<span class="miniSticker">'+pixelArt(index%glyphs.length)+'</span>';
 return body;
}
const sampleCards=el('sampleCards');
sampleCards.append(miniCart(null,1),miniCart(null,0));
let importing=false,removedCart=null;
function log(text,bad){
 const li=document.createElement('li');li.textContent=text;li.classList.toggle('bad',!!bad);
 const list=el('libLog');
 if(!bad)list.querySelectorAll('li:not(.bad)').forEach(node=>node.remove());
 list[bad?'prepend':'append'](li);
}
function filterCarts(){
 const query=el('findCart').value.trim().toLowerCase();
 let count=0;
 for(const li of el('libCarts').children){
  li.hidden=!li.dataset.search.includes(query);
  if(!li.hidden)count++;
 }
 el('noMatches').hidden=count>0||!machines.length;
}
el('findCart').oninput=filterCarts;
function chooseCartridge(m){
 const index=machines.indexOf(m);
 if(index<0||importing||swapping)return;
 dialog.close();
 if(index===active)return;
 // Keep the physical exchange animation even when jumping across the library.
 pick=index;flip(true);
 setTimeout(()=>{
  if(bayOpen&&!swapping&&machines[pick]===m)exchange();
 },reduceMotion.matches?0:660);
}
function renderCarts(){
 const list=el('libCarts'),n=machines.length;
 el('collection').hidden=!n;el('firstRun').hidden=!!n;
 el('cartCount').textContent=String(n).padStart(2,'0');
 el('findCart').hidden=n<5;
 if(n<5)el('findCart').value='';
 list.replaceChildren();
 machines.forEach((m,i)=>{
  const li=document.createElement('li'),button=document.createElement('button');
  li.dataset.search=(m.id+' '+m.name+' '+m.fw).toLowerCase();
  li.classList.toggle('selected',i===active);
  button.className='chooseCart';button.disabled=importing;
  button.setAttribute('aria-label',(i===active?'Return to ':'Load ')+m.name);
  const label=document.createElement('span'),name=document.createElement('b'),fw=document.createElement('small');
  name.textContent=m.name;fw.textContent=m.fw;
  label.append(name,fw);
  const state=document.createElement('span');state.className='cartState';
  state.textContent=i===active?'Open':'Load →';
  button.append(miniCart(m,i),label,state);
  button.onclick=()=>chooseCartridge(m);li.append(button);
  if(library){
   const remove=document.createElement('button');
   remove.className='removeCart';remove.disabled=importing;
   remove.title='Remove '+m.name;remove.setAttribute('aria-label',remove.title);
   remove.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>';
   remove.onclick=()=>removeCartridge(m.sha256).catch(e=>log(e.message,true));
   li.append(remove);
  }
  list.append(li);
 });
 filterCarts();
}
async function renderLibrary(sim){
 renderCarts();
 el('importTools').hidden=!library;el('builtNote').hidden=!!library;
 if(!library)return;
 sim??=await loadSimulator();
 const have=['glue','wasm'].filter(k=>sim[k]).length;
 el('libSim').textContent=have===2?'Ready':have?'1 of 2 files':'Not added';
 el('libDonor').textContent=sim.donor?(sim.wasm?plural(catalog(sim).extra.size,'more model'):'Added'):'Not added';
 el('libSim').classList.toggle('ready',have===2);
 el('libDonor').classList.toggle('ready',!!sim.donor);
 el('donorHint').hidden=!!sim.donor;
 for(const row of el('fileCheck').children){
  const key=row.dataset.part,ok=key==='rom'?!!machines.length:!!sim[key];
  row.classList.toggle('ready',ok);row.setAttribute('aria-label',row.textContent+(ok?' added':' required'));
 }
}
function enteringLibrary(){
 el('findCart').value='';
 if(!importing)el('libLog').querySelectorAll('li:not(.bad)').forEach(node=>node.remove());
 el('filesNeeded').open=!machines.length;
 openPanel('library','Cartridges');
 renderLibrary().catch(e=>log(e.message,true));
}
el('libBtn').onclick=el('openSetup').onclick=enteringLibrary;
el('pickFiles').onclick=()=>el('libFiles').click();
el('pickFolder').onclick=()=>el('libFolder').click();

// Show the change in the bay without restarting calculators that are running.
function refreshBay(){
 buildCarts();
 if(!machines.length){el('filesNeeded').open=true;showEmpty('Add your simulator and ROM files under Cartridges to start.');return}
 if(active>=machines.length)active=0;
 setFace(active);placeCards();
 start(active).catch(()=>{});
}
function setRemoved(record){
 removedCart=record;el('removed').hidden=!record;
 el('removed').querySelector('span').textContent=record?'Removed '+record.item.name+'. Memory kept.':'';
}
async function removeCartridge(sha){
 const index=machines.findIndex(m=>m.sha256===sha);
 if(index<0||swapping||importing)return;
 const records=await store.get('carts')||[];
 const item=records.find(r=>r.sha256===sha);
 const bytes=machines[index]?.romBytes||await store.get('rom:'+sha);
 if(!item||machines[index]?.sha256!==sha)return;
 await store.put('carts',records.filter(r=>r.sha256!==sha));
 const [m]=machines.splice(index,1);
 m.worker?.terminate();m.worker=null;
 if(index<active)active--;else if(index===active)active=0;
 setRemoved({item,index,bytes});
 el('libLog').replaceChildren();
 refreshBay();renderLibrary();
 await store.del('rom:'+sha);
}
el('undo').onclick=async()=>{
 if(importing||!removedCart)return;
 const {item,index,bytes}=removedCart;
 el('undo').disabled=true;
 try{
  const records=await store.get('carts')||[];
  if(records.some(r=>r.sha256===item.sha256)){setRemoved(null);return}
  records.splice(index,0,item);
  await store.put('rom:'+item.sha256,bytes);await store.put('carts',records);
  if(machines.length&&index<=active)active++;
  machines.splice(index,0,{...item,romBytes:bytes});
  setRemoved(null);refreshBay();renderLibrary();
 }catch(e){log(e.message,true)}
 finally{el('undo').disabled=false}
};

async function addCartridge(item,id){
 const records=await store.get('carts')||[];
 if(records.some(r=>r.sha256===item.sha)){log(item.path+' is already in the bay.');return}
 const sim=await loadSimulator();
 const profile=profileFields(sim,id);
 let firmware;
 try{firmware=await probe(item.bytes,id,profile)}
 catch(e){
  log(/does not list/.test(e.message)
   ?item.path+': the simulator does not know '+id+'. Add the extra model profiles file, then add this ROM again.'
   :item.path+' did not start as '+id+'. Check that the model ID is right.',true);
  return;
 }
 // The firmware names its own model, which catches a wrong ID.
 if(!firmware.startsWith(id.slice(0,2)+'-'+id.slice(2,5))){
  log(item.path+' reports '+firmware+', which is not '+id+'.',true);return;
 }
 const face=library.faces[id]||{}, known=library.known[item.sha]||{};
 const record={id,name:id,title:id,fw:firmware,sha256:item.sha,file:item.path,
  key:known.storage||id.toLowerCase()+'-'+item.sha.slice(0,8)+'-v1',
  bytes:item.bytes.length.toLocaleString('en'),crc:crc32(item.bytes),
  solar:!!face.solar,theme:face.theme||'',labels:face.labels||{},colors:face.colors||{},
  hash:modelHash(id),profile};
 await store.put('rom:'+item.sha,item.bytes);
 await store.put('carts',[...records,record]);
 machines.push(android&&await store.persistent()?{...record,lazyROM:true}:{...record,romBytes:item.bytes});
 if(record.theme)themes.add(record.theme);
 log(id+' is ready.');
 if(machines.length===1)active=0;
 refreshBay();
}

// Files whose model could not be worked out wait here for an ID.
const waiting=[];
function askNext(){
 const item=waiting[0];
 el('libAsk').hidden=!item;
 if(!item)return;
 el('libAskName').textContent=item.path;el('libAskId').value='';el('libAskId').focus();
}
el('libAsk').onsubmit=async e=>{
 e.preventDefault();
 const id=el('libAskId').value.trim().toUpperCase();
 if(!ID_PATTERN.test(id)){log(id+' is not a model ID such as EY005.',true);return}
 if(importing)return;
 const item=waiting.shift();el('libAsk').hidden=true;
 await processImport(()=>addCartridge(item,id));
};
el('libAskSkip').onclick=()=>{waiting.shift();askNext()};

const plural=(n,word)=>n+' '+word+(n===1?'':'s');
async function importFiles(list){
 const items=await Promise.all(list.map(async ([file,path])=>{
  const bytes=new Uint8Array(await file.arrayBuffer());
  return {path,bytes,sha:await sha256(bytes)};
 }));
 // Simulator files first, so the rest of the batch can be checked.
 const kinds=Object.fromEntries(Object.entries(library.simulator).map(([k,v])=>[v,k]));
 const rest=[];
 for(const item of items){
  const kind=kinds[item.sha];
  if(!kind){rest.push(item);continue}
  await store.put('sim:'+kind,kind==='wasm'?item.bytes:new TextDecoder().decode(item.bytes));
  log('Added simulator file '+item.path+'.');
 }
 const pending=await store.get('pending')||[];
 for(const item of rest){
  if(item.bytes.length>4&&isModule(unscramble(item.bytes))){
   const sim=await loadSimulator();
   if(sim.wasm){
    const c=catalog({...sim,donor:item.bytes});
    if(!c.layout){log(item.path+' has no model profiles CWemu can read.',true);continue}
    log('Added extra profiles from '+item.path+': '+plural(c.extra.size,'more model')+'.');
   }else log('Added extra profiles from '+item.path+'.');
   await store.put('sim:donor',item.bytes);
  }else if(item.bytes.length>=0x40000&&item.bytes.length<=0x800000){
   if(!pending.some(p=>p.sha===item.sha))pending.push(item);
  }else if(items.length<20)log(item.path+' is not a file CWemu uses.',true);
 }
 await store.put('pending',pending);
 const sim=await loadSimulator();
 if(simulatorReady(sim)&&!workerSource){
  workerSource=assembleWorker(sim);
  // Cartridges stored earlier can run now too.
  setMachines(await loadRecords());if(machines.length)refreshBay();
 }
 await renderLibrary(sim);
 await settlePending(sim);
}
// Add the ROMs whose model and files are all here. The rest wait for the files they need.
async function settlePending(sim){
 const pending=await store.get('pending')||[];
 if(!pending.length)return;
 if(!workerSource){log(plural(pending.length,'ROM')+' will be added once simlib.js and simlib.wasm are here.');return}
 const keep=[];let n=0;
 for(const item of pending){
  el('progress').textContent='Checking ROM '+(++n)+' of '+pending.length+'…';
  const id=await identify(item,sim);
  if(id&&knowsModel(sim,id))await addCartridge(item,id);
  else if(!sim.donor)keep.push(item);
  else{
   const folder=item.path.split('/').slice(-2,-1)[0]?.toUpperCase();
   if(ID_PATTERN.test(folder||''))await addCartridge(item,folder);
   else waiting.push(item);
  }
 }
 await store.put('pending',keep);
 if(keep.length)log(plural(keep.length,'ROM')+' will be added once the extra profiles file (a newer simlib.wasm) is here.');
}
async function processImport(task){
 if(importing)return;
 importing=true;
 el('libLog').replaceChildren();setRemoved(null);
 el('progress').hidden=false;el('progress').textContent='Checking files…';
 el('romBtn').disabled=true;
 for(const id of ['pickFiles','pickFolder'])el(id).disabled=true;
 renderCarts();
 try{await task()}
 catch(e){log(e.message,true)}
 finally{
  importing=false;el('romBtn').disabled=machines.length<2;
  el('progress').hidden=true;
  for(const id of ['pickFiles','pickFolder'])el(id).disabled=false;
  el('filesNeeded').open=!machines.length;
  await renderLibrary();
  if(waiting.length)askNext();
 }
}
for(const input of [el('libFiles'),el('libFolder')]){
 input.onchange=()=>{
  const files=[...input.files].map(f=>[f,f.webkitRelativePath||f.name]);input.value='';
  if(files.length)processImport(()=>importFiles(files));
 };
}
// Files from a drop, including everything inside dropped folders.
async function droppedFiles(entries,files){
 if(!entries.length)return files.map(f=>[f,f.name]);
 const found=[];
 const walk=async(entry,path)=>{
  if(entry.isFile){found.push([await new Promise((ok,fail)=>entry.file(ok,fail)),path+entry.name]);return}
  const reader=entry.createReader();
  for(let batch;(batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail))).length;)
   for(const e of batch)await walk(e,path+entry.name+'/');
 };
 for(const e of entries)await walk(e,'');
 return found;
}
for(const type of ['dragover','dragleave','drop']){
 dialog.addEventListener(type,e=>{
  if(!library||el('library').hidden||!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();
  if(type==='dragleave'&&dialog.contains(e.relatedTarget))return;
  dialog.classList.toggle('dragging',type==='dragover'&&!importing);
  if(type==='drop'&&!importing){
   const entries=[...e.dataTransfer.items].map(i=>i.webkitGetAsEntry?.()).filter(Boolean), files=[...e.dataTransfer.files];
   if(entries.length||files.length)processImport(async()=>importFiles(await droppedFiles(entries,files)));
  }
 });
}

// Stored cartridges, with their ROM bytes.
async function loadRecords(){
 const records=await store.get('carts')||[];
 // A full Android library can contain dozens of ROMs. Load just the
 // selected one, using a fresh IndexedDB copy for each transferable buffer.
 if(android&&await store.persistent())return records.map(r=>({...r,lazyROM:true}));
 const list=[];
 for(const r of records){const romBytes=await store.get('rom:'+r.sha256);if(romBytes)list.push({...r,romBytes})}
 return list;
}
async function startLibrary(){

 if(!window.crypto?.subtle){showEmpty('This page must be opened from a secure address to check files.');return}
 const sim=await loadSimulator();
 if(simulatorReady(sim))workerSource=assembleWorker(sim);
 if(!(await store.persistent()))el('storageNote').textContent='Storage unavailable. Files last until this tab closes.';
 setMachines(workerSource?await loadRecords():[]);
 buildCarts();
 if(!machines.length){
  showEmpty('Add your simulator and ROM files under Cartridges to start.');
  el('libBtn').click();return;
 }
 setFace(active);placeCards();start(active).catch(()=>{});
}

if(library)startLibrary().catch(e=>showEmpty('Could not open the cartridge library: '+e.message));
else{
 setMachines(cartridgeData);buildCarts();
 setFace(active);placeCards();start(active).catch(()=>{});
}
