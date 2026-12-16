// Cartridge exchange. Only commit a swap after the target has produced a live LCD.
let bayOpen=false, swapping=false, audioContext;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let audioOn=readLocal('cwemu-sound')==='yes';
function audioLabel(){
 el('sound').setAttribute('aria-pressed',String(audioOn));
 el('sound').querySelector('span').textContent=audioOn?'Sound on':'Sound off';
}
function beep(notes){
 if(!audioOn)return;
 try{
   audioContext??=new (window.AudioContext||window.webkitAudioContext)();
   const ac=audioContext;ac.resume().catch(()=>{});
   notes.forEach(([frequency,ms,duration=70])=>{
    const t=ac.currentTime+ms/1000, end=t+duration/1000;
    const osc=ac.createOscillator(), gain=ac.createGain();
    osc.type='triangle';osc.frequency.value=frequency;
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.095,t+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    osc.connect(gain).connect(ac.destination);osc.start(t);osc.stop(end+.005);
   });
 }catch{}
}
el('sound').onclick=()=>{
 audioOn=!audioOn;audioLabel();writeLocal('cwemu-sound',audioOn?'yes':'no');
 beep([[659,0],[988,70]]);
};
audioLabel();
const glyphs=[
 ['.....aaaa.......','...aaabbbaa.....','..aabbbbbbaa....','..abbbbaabba..aa','.abbbbbbbbaaaa.a','.abbbbbbaaaa.aa.','.abbbaaaaabbba..','..aaaaabbbbba...','.aa.abbbbbbaa...','aa...aaaaaa.....'],
 ['.......a........','......aa........','.....aa.........','....aaaaaaa.....','...aaaaaaa......','..aaaaaaa.......','......aaa.......','.....aaa........','....aa..........','...a............']
];
function pixelArt(index){
 const art=glyphs[index];
 let code='<svg class="sprite" viewBox="0 0 16 10" aria-hidden="true">';
 for(let y=0;y<art.length;y++)for(let x=0;x<art[y].length;x++){
  const dot=art[y][x];
  if(dot!=='.')code+='<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+(dot==='a'?'currentColor':'#ffffff69')+'"/>';
 }
 return code+'</svg>';
}
// Cartridge colourways, cycled by bay position unless the manifest sets colours.
const palette=[
 {accent:'#a1f0d1',plastic:'#365e5c',paint:'#0e403d',ink:'#123f36',wave:'#318777',led:'#76f0c6',edge:'#6fbb9e'},
 {accent:'#ffbd81',plastic:'#67476b',paint:'#442358',ink:'#4d203c',wave:'#994867',led:'#ffbf78',edge:'#e79250'},
 {accent:'#b9d4ff',plastic:'#3c4f78',paint:'#1d2c55',ink:'#1b2a4d',wave:'#4f6fb3',led:'#9cc4ff',edge:'#6c90cf'},
 {accent:'#f4e48a',plastic:'#5d5a35',paint:'#3a3714',ink:'#3c3812',wave:'#8f8a3c',led:'#f2e07a',edge:'#c4b257'},
 {accent:'#ffb3c4',plastic:'#6b3d4b',paint:'#4a1c2c',ink:'#4b1a2a',wave:'#a24b67',led:'#ffa8bc',edge:'#d47790'},
 {accent:'#d3c2ff',plastic:'#4f4270',paint:'#2d2050',ink:'#2c1f4d',wave:'#6f59ab',led:'#c8b5ff',edge:'#977fd6'}
];
let carts=[], pick=0;
// (Re)create the cartridges for the current list. The rack starts on the one
// after the inserted cartridge, and later on the last one used.
function buildCarts(){
 machines.forEach((m,i)=>{m.paint={...palette[i%palette.length],...m.colors}});
 el('carts').replaceChildren();
 carts=machines.map((m,i)=>{
  const cart=document.createElement('button');cart.type='button';cart.className='cart cart'+i;
  for(const [k,v] of Object.entries(m.paint))cart.style.setProperty('--'+k,v);
  cart.innerHTML='<span class="pins"></span><span class="plastic"><i></i><span class="sticker"><span class="sticker-head"><b>ROM / '+String(i+1).padStart(2,'0')+'</b><span>'+m.id+'</span></span>'+
  '<span class="art">'+pixelArt(i%glyphs.length)+'</span><strong></strong><span class="cart-meta"><span></span><em></em></span></span></span>';
  cart.querySelector('strong').textContent=m.name;
  // Manifest text goes in as text, never markup.
  cart.querySelector('.cart-meta span').textContent='REV '+(m.fw.split(' ')[1]||'?')+' \u00a0•\u00a0 '+m.fw.slice(-5,-1);
  cart.onclick=()=>{if(i===pick)exchange()};
  el('carts').append(cart);return cart;
 });
 pick=machines.length>1?(active+1)%machines.length:active;
 el('picker').hidden=machines.length<3;
}
const runText=(line,detail)=>{
 el('consoleLine').textContent=line;el('checksum').textContent=detail;
};
function browse(step){
 if(swapping||!bayOpen||machines.length<3)return;
 do pick=(pick+step+machines.length)%machines.length; while(pick===active);
 placeCards();beep([[400,0,40]]);
}
el('prevCart').onclick=()=>browse(-1);
el('nextCart').onclick=()=>browse(1);
function placeCards(){
 const m=machines[active], n=machines.length;
 if(!m)return;
 if(pick===active && n>1)pick=(active+1)%n;
 const bay=el('bay');
 bay.style.setProperty('--led',m.paint.led);bay.style.setProperty('--edge',m.paint.edge);
 carts.forEach((cart,i)=>{
   cart.classList.toggle('inserted',i===active);
   cart.classList.toggle('stowed',i!==active && i!==pick);
   cart.setAttribute('aria-label',(i===active?'In use, ':'Insert ')+machines[i].name);
   cart.disabled=i!==pick || i===active;
 });
 el('seat').textContent='IN SLOT';
 el('swapBtn').disabled=n<2;
 el('swapBtn').querySelector('span').textContent=n<2?'No other cartridge':'Load '+machines[pick].name;
 const rank=[...machines.keys()].filter(i=>i!==active).indexOf(pick)+1;
 el('pickCount').textContent=rank+' / '+(n-1);
 el('swapBtn').setAttribute('aria-label','Load '+machines[pick].name+' ('+rank+' of '+(n-1)+')');
 runText(m.id+' / '+(m.sleep?'STANDBY':m.worker?'ONLINE':'SUSPENDED'),'CRC32  '+m.crc);
}
function flip(back){
 if(swapping||dialog.open)return;
 if(back&&(machines.length<2||importing)){el('libBtn').click();return}
 bayOpen=back;
 el('unit').classList.toggle('flipped',back);
 el('front').inert=back;el('bay').inert=!back;
 el('romBtn').setAttribute('aria-expanded',String(back));
 el('romBtn').querySelector('span').textContent=back?'Return':'Swap ROM';
 for(const id of ['help','info','zoom','libBtn'])el(id).disabled=back;
 if(back){
  placeCards();el('swapBtn').focus({preventScroll:true});
  beep([[230,0,55],[470,60,65]]);
 }else{
  document.activeElement?.blur();
 }
}
function travel(cart,entering,duration){
 if(!duration)return;
 const y=cart.offsetWidth*1.01;
 const frame=(progress,side,z,tilt,offset)=>{
  const level=entering?1-progress:progress;
  return {offset,transform:'translate3d('+side*cart.offsetWidth+'px,'+y*level+'px,'+z*cart.offsetWidth+'px) rotate('+tilt+'deg) scale('+(1-level*.12)+')'};
 };
 const dir=entering?-1:1;
 return cart.animate([
  frame(0,0,0,0,0),
  frame(entering?.035:-.145,.03*dir,.09,dir*3,.2),
  frame(.48,.41*dir,entering?.36:.1,dir*14,.49),
  frame(entering?1.115:.99,.025*dir,.1,dir*3,.79),
  frame(.985,0,0,0,.94),frame(1,0,0,0,1)
 ],{duration,easing:'cubic-bezier(.35,0,.52,1)',fill:'both'});
}
async function exchange(){
 if(swapping||!bayOpen||pick===active)return;
 swapping=true;const target=pick,previous=active,m=machines[target];
 const trans=reduceMotion.matches?0:1170;
 const bay=el('bay');
 bay.classList.add('busy');bay.setAttribute('aria-busy','true');
 for(const id of ['swapBtn','returnBtn','romBtn','prevCart','nextCart'])el(id).disabled=true;
 el('seat').textContent='EJECT';
 el('swapBtn').querySelector('span').textContent='Switching…';
 runText('EJECT / '+machines[active].id,'RAM STORED SEPARATELY');
 beep([[280,0],[150,90]]);
 const motions=[travel(carts[active],false,trans),travel(carts[target],true,trans)].filter(Boolean);
 const booting=start(target).then(()=>null,err=>err);
 let committed=false;
 try{
  await wait(trans*.48);
  el('seat').textContent='INSERT';
  runText('LOAD / '+m.id,'CRC32  '+m.crc);
  await Promise.all(motions.map(a=>a.finished));
  const error=await booting;
  if(error||m.error)throw error||Error(m.error);
  if(m.version!==m.fw)throw Error('Unexpected firmware');
  setFace(target);pick=previous;placeCards();committed=true;
  trimLive();
  for(const a of motions)a.cancel();
  runText(m.id+' / READY','ROM  '+m.fw);
  el('seat').textContent='LOCKED';
  beep([[523,0],[659,75],[988,150,155]]);
  await wait(trans?550:90);
 }catch(err){
  for(const a of motions)a.cancel();
  placeCards();runText('LOAD FAILED','KEPT '+machines[active].id+' • RETRY');
  el('romStatus').textContent='Could not start '+m.name+'. Your previous calculator is still active.';
  beep([[180,0,140],[125,160,120]]);
 }finally{
  swapping=false;bay.classList.remove('busy');bay.removeAttribute('aria-busy');
  for(const id of ['returnBtn','romBtn','prevCart','nextCart'])el(id).disabled=false;
  el('swapBtn').disabled=machines.length<2;
  if(committed)flip(false);
 }
}
el('romBtn').onclick=()=>flip(!bayOpen);
el('returnBtn').onclick=()=>flip(false);
el('swapBtn').onclick=exchange;
