// One isolated worker per cartridge. Recently used cartridges keep running so
// their screens and key buffers survive a swap. Older ones are suspended: their
// user RAM is saved and the worker stops, and they cold-boot from that RAM later.
// Browser reloads restore user RAM the same way, without replaying keystrokes.
// Built-in cartridges come from the build. A bare build loads them from the
// library (library.js) instead, so the list can change while the page runs.
const machines=[];
// Workers kept running at once, the active one included. Each holds its own
// WebAssembly heap and LCD buffers.
const android=document.documentElement.classList.contains('android');
const LIVE_LIMIT=android?((navigator.deviceMemory??4)<=2?1:2):3;
// Reuse the same immutable worker script for probes, cold boots and resets.
// The Blob URL is scoped to the document and holds no cartridge data.
let workerURL, cachedSource;
function newSimulator(){
 if(cachedSource!==workerSource||!workerURL){
  if(workerURL)URL.revokeObjectURL(workerURL);
  cachedSource=workerSource;
  workerURL=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
 }
 return new Worker(workerURL);
}
function notifyMobile(event){
 if(android)window.dispatchEvent(new Event(event));
}
function syncActivity(){
 if(!android)return;
 for(const m of machines){
  if(!m.screen||!m.worker||m.suspending)continue;
  const paused=document.hidden||m!==machines[active];
  if(paused!==m.paused){
   m.paused=paused;
   m.worker.postMessage({paused});
  }
 }
}
if(android)document.addEventListener('visibilitychange',syncActivity);
let paintPending=false;
function requestLCD(){
 if(paintPending)return;
 paintPending=true;
 requestAnimationFrame(()=>{
  paintPending=false;
  if(machines[active]?.screen)drawMachine();
 });
}
const preference='cwemu-active-model';
function readLocal(k){try{return localStorage.getItem(k)}catch{return null}}
function writeLocal(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
let active=0, storageOK=writeLocal(preference,readLocal(preference)??'');
let online=false, useClock=0;
// Replace the cartridge list. Running workers are stopped, and their RAM has
// already been saved by their periodic reports.
function setMachines(list){
 for(const m of machines){m.worker?.terminate();m.worker=null}
 machines.splice(0,machines.length,...list.map(c=>({...c})));
 for(const m of machines)if(m.theme)themes.add(m.theme);
 // Older builds stored the model ID. Newer ones store the cartridge's storage key.
 const saved=readLocal(preference);
 active=machines.findIndex(m=>m.key===saved);
 if(active<0)active=Math.max(0,machines.findIndex(m=>m.id===saved));
}
function romOf(m){return m.romBytes?m.romBytes.slice():decode(firmwareData[m.rom])}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function showLCD(pixels,symbols){
 for(let y=0,i=0;y<63;y++) for(let x=0;x<192;x++){
  const color=tones[pixels[(y+1)*256+x]];
  frame.data[i++]=color[0];frame.data[i++]=color[1];frame.data[i++]=color[2];frame.data[i++]=255;
 }
 raw.putImageData(frame,0,0);
 ctx.drawImage(native,0,0,canvas.width,canvas.height);
 [...el('symbols').children].forEach((s,i)=>s.classList.toggle('lit',symbols[i]==='1'));
 el('keys').classList.toggle('shifted',symbols[0]==='1');
}
function showBoot(m){
 online=false;el('keys').inert=true;el('saveLCD').disabled=true;
 el('panel').classList.remove('off');
 el('keys').classList.remove('shifted');
 const message=el('message');
 message.classList.add('booting');
 message.textContent='Starting '+m.name+'…';
 message.hidden=false;notifyMobile('cw-display');
}
function drawMachine(){
 const m=machines[active];
 if(!m)return;
 if(!m.error&&!m.screen){showBoot(m);return}
 el('message').classList.remove('booting');
 if(m.error){
  el('panel').classList.remove('off');el('message').hidden=false;
  el('message').textContent=m.error+' Reload or switch ROMs.';
  online=false;el('keys').inert=true;notifyMobile('cw-display');return;
 }

 el('saveLCD').disabled=!!m.sleep;
 const asleep=!!m.sleep;
 showLCD(m.screen.pixels,m.screen.symbols);
 el('message').hidden=true;
 el('panel').classList.toggle('off',asleep);
 if(asleep)el('keys').classList.remove('shifted');
 el('display').setAttribute('aria-label',asleep?'Calculator off. Press ON or F4.':'Calculator LCD');
 online=true;el('keys').inert=false;notifyMobile('cw-display');
}
function updateInfo(){
 const m=machines[active];
 if(!m)return;
 el('fw').textContent=m.version||'Loading';
 el('ver').textContent=m.sim||'';
 el('bytes').textContent=m.file+' · '+m.bytes+' bytes';
 el('persistence').textContent=storageOK?(android?'Saved on this device':'Saved in this browser'):'Current session only';
}
function keepRAM(m,ram){
 m.ram=ram;
 if(storageOK && !writeLocal(m.key,btoa(String.fromCharCode(...ram)))){storageOK=false;updateInfo()}
}
// Stop a running worker and keep its user RAM. Resolves once it has stopped.
function suspend(index){
 const m=machines[index], w=m.worker;
 if(!w || m.pending || m.suspending)return m.suspending||Promise.resolve();
 m.suspending=new Promise(resolve=>{
   const done=ram=>{
     if(m.worker!==w)return;
     clearTimeout(timer);w.terminate();
     if(ram)keepRAM(m,ram);
     m.worker=null;m.screen=null;m.suspending=null;
     resolve();
   };
   // A worker that does not answer is stopped with the RAM it last reported.
   const timer=setTimeout(()=>done(null),1500);
   m.onSuspended=done;
   w.postMessage({suspend:true});
 });
 return m.suspending;
}
// Suspend the least recently used workers beyond LIVE_LIMIT.
function trimLive(keep){
 const live=machines.map((m,i)=>i).filter(i=>machines[i].worker && !machines[i].pending && i!==active && i!==keep)
   .sort((a,b)=>machines[a].used-machines[b].used);
 let extra=machines.filter(m=>m.worker).length-LIVE_LIMIT;
 for(const i of live){if(extra--<=0)break;suspend(i)}
}
function start(index, restart){
 const m=machines[index];
 m.used=++useClock;
 if(m.suspending)return m.suspending.then(()=>{
  const current=machines.indexOf(m);
  if(current!==-1)return start(current,restart);
 });
 if(m.pending)return m.pending;
 if(m.worker && m.screen && !restart)return Promise.resolve();
 if(machines[active]===m)showBoot(m);
 m.worker?.terminate();
 m.error=null;m.screen=null;m.sleep=null;
 let memory=restart||m.ram;
 const data=readLocal(m.key);
 if(!memory && data?.length===21848){try{memory=decode(data)}catch{}}
 trimLive(index);
 const task=new Promise((resolve,reject)=>{
   let w;
   try{w=newSimulator()}
   catch(error){
     m.worker=null;m.error=error.message||'Worker unavailable.';
     if(machines[active]===m)drawMachine();
     reject(error);return;
   }
   m.worker=w;m.paused=false;
   const timer=setTimeout(()=>fail('No LCD response.'),12000);
   function fail(msg){
     if(m.worker!==w)return;
     clearTimeout(timer);w.terminate();m.worker=null;m.error=msg;m.screen=null;
     if(machines[active]===m)drawMachine();
     reject(Error(msg));
   }
   w.onerror=e=>fail(e.message||'Worker unavailable.');
   w.onmessage=({data:d})=>{
    if(m.worker!==w)return;
    if(d.error){fail(d.error);return}
    if(d.suspended){m.onSuspended?.(d.memory);return}
    if(d.memory || d.restart)keepRAM(m,d.memory||d.restart);
    if(d.standby){
      m.sleep=m.ram;w.terminate();m.worker=null;
      if(machines[active]===m)drawMachine();return;
    }
    if(d.restart){start(machines.indexOf(m),d.restart).catch(()=>{});return}
    if(d.firmware){m.version=d.firmware;m.sim=d.version;if(machines[active]===m)updateInfo()}
    if(d.pixels){
     if(!m.screen && !d.pixels.subarray(256).some(Boolean))return;
     const first=!m.screen;
     clearTimeout(timer);m.screen=d;
     if(machines[active]===m){
      if(first)drawMachine();else requestLCD();
     }
     if(first)syncActivity();
     resolve();
    }
   };
   async function boot(){
    const rom=m.lazyROM?await store.get('rom:'+m.sha256):romOf(m);
    if(m.worker!==w)return;
    if(!rom)throw Error('Cartridge data unavailable.');
    w.postMessage({rom,id:m.id,hash:m.hash,profile:m.profile,solar:m.solar,expected:m.fw,memory,android},[rom.buffer]);
   }
   boot().catch(error=>fail(error.message));
 });
 m.pending=task.finally(()=>{m.pending=null});
 return m.pending;
}
const themes=new Set();
// With no cartridges, the face stays blank and explains what to do.
function showEmpty(text){
 el('message').classList.remove('booting');
 el('openSetup').hidden=!!machines.length;
 online=false;el('keys').inert=true;el('romBtn').disabled=el('zoom').disabled=true;
 el('panel').classList.remove('off');el('message').hidden=false;el('message').textContent=text;
 ctx.fillStyle='rgb(199,205,189)';ctx.fillRect(0,0,canvas.width,canvas.height);
 [...el('symbols').children].forEach(s=>s.classList.remove('lit'));
 for(const t of themes)el('front').classList.remove(t);
 applyFace({});
 el('keys').classList.remove('shifted');el('front').setAttribute('aria-label','Calculator');
 const model=el('front').querySelector('h1');model.hidden=true;
 document.title='CWemu';el('aboutModel').textContent='—';
 for(const id of ['fw','ver','bytes'])el(id).textContent='—';
 notifyMobile('cw-cartridges');
}
function setFace(index){
 active=index;
 const m=machines[index];
 el('openSetup').hidden=true;
 el('romBtn').disabled=machines.length<2||importing||swapping;
 el('zoom').disabled=false;
 m.used=++useClock;
 writeLocal(preference,m.key);
 const shell=el('front');
 for(const t of themes)shell.classList.toggle(t,t===m.theme);
 const model=shell.querySelector('h1');model.textContent=m.title;model.hidden=!m.title;
 shell.setAttribute('aria-label',m.name+' calculator');
 document.title=m.name+' · CWemu';
 el('aboutModel').textContent=m.name;
 applyFace(m);
 el('romStatus').textContent=m.name+' is active.';
 updateInfo();drawMachine();syncActivity();notifyMobile('cw-cartridges');
}
function press(id){
 if(!online||bayOpen||swapping)return;
 const button=buttons.get(id);
 button.classList.add('pressed');
 clearTimeout(button.release);
 button.release=setTimeout(()=>button.classList.remove('pressed'),110);
 const m=machines[active];
 if(m.sleep){
  if(id==='ff')start(active,m.sleep).catch(()=>{});
  return;
 }
 m.worker?.postMessage({key:parseInt(id,16)});
}
