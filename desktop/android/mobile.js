// The Android build shares the browser's calculator, library and key map.
(()=>{
 const root=document.documentElement, body=document.body;
 const bridge=window.CWAndroid;
 const tablet=matchMedia('(min-width:760px) and (min-height:561px)');
 const dock=document.querySelector('footer');
 const controls=document.createElement('div');
 controls.id='controls';
 controls.innerHTML=`
  <button id="handle" aria-label="Calculator controls" aria-expanded="false"><i></i></button>
  <div id="tray" hidden>
   <div id="preferences">
    <label>Theme<select id="surface"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option><option value="black">AMOLED</option></select></label>
    <label><input id="feedback" type="checkbox">Key vibration</label>
    <label><input id="awake" type="checkbox">Keep screen on</label>
    <label id="sidebarChoice"><input id="sidebar" type="checkbox">Tablet sidebar</label>
   </div>
   <p>Swipe down for controls · Swipe across the display to switch · Pinch out to enlarge</p>
  </div>`;
 body.append(controls);
 const tray=el('tray');
 tray.prepend(dock);
 const side=document.createElement('aside');
 side.id='shelf';
 side.innerHTML=`<small>LIVE DISPLAY</small>
   <button id="mirror" aria-label="Enlarge display"><span></span><canvas width="768" height="252"></canvas></button>
   <div class="shelfHeading">Cartridges<button id="manage">Manage</button></div>
   <div id="slots"></div>`;
 body.prepend(side);
 el('manage').onclick=()=>el('libBtn').click();
 el('mirror').onclick=()=>el('zoom').click();
 // Android WebView delegates multiple-file selection to the system picker.
 el('pickFolder').hidden=true;
 el('firstRun').querySelector('p').textContent='Choose your simulator files and ROMs. You can select several files at once or add them one at a time.';
 document.querySelector('.displayActions p').textContent='Pinch inward or use Back to return.';
 el('pickFiles').lastChild.textContent='Choose files';
 const dark=matchMedia('(prefers-color-scheme:dark)');
 el('surface').value=readLocal('cwemu-surface')||'system';
 for(const id of ['feedback','awake','sidebar']){
   el(id).checked=(readLocal('cwemu-'+id)??(id==='awake'?'off':'on'))==='on';
 }
 function sync(){
   const mode=el('surface').value;
   root.dataset.surface=mode==='system'?(dark.matches?'dark':'light'):mode;
   bridge?.preferences(root.dataset.surface==='light',el('awake').checked&&!document.hidden);
   body.classList.toggle('withShelf',tablet.matches&&el('sidebar').checked);
   el('sidebarChoice').hidden=!tablet.matches;
   mirror();
 }
 tray.onchange=({target:t})=>{
   writeLocal('cwemu-'+t.id,t.type==='checkbox'?(t.checked?'on':'off'):t.value);
   sync();
 };
 window.cwInsets=(...values)=>{
   ['left','top','right','bottom'].forEach((edge,i)=>root.style.setProperty('--'+edge,values[i]+'px'));
 };
 bridge?.ready();
 function reveal(open){
   tray.hidden=!open;
   el('handle').setAttribute('aria-expanded',String(open));
 }
 el('handle').onclick=()=>reveal(tray.hidden);
 dock.addEventListener('click',()=>reveal(false));
 window.cwBack=()=>{
   stopRepeat();
   if(dialog.open)dialog.close();
   else if(!tray.hidden)reveal(false);
   else if(bayOpen)flip(false);
   else return false;
   return true;
 };
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!dialog.open&&!tray.hidden){e.preventDefault();e.stopPropagation();reveal(false)}
 },true);

 function refreshShelf(){
   el('slots').replaceChildren(...machines.map((m,i)=>{
     const button=document.createElement('button');
     button.append(miniCart(m,i),m.name);
     button.setAttribute('aria-pressed',String(i===active));
     button.onclick=()=>switchTo(i);
     return button;
   }));
   mirror();
 }
 function mirror(){
   if(!body.classList.contains('withShelf'))return;
   const m=machines[active], screen=el('mirror').querySelector('canvas');
   screen.hidden=!m?.screen||!!m.sleep;
   el('mirror').disabled=!m;
   el('mirror').firstChild.textContent=screen.hidden?
     (m?.sleep?'Standby':el('message').textContent):
     [...el('symbols').children].map(s=>s.classList.contains('lit')?s.textContent:'').join('  ');
   if(!screen.hidden)screen.getContext('2d').drawImage(canvas,0,0);
 }
 window.addEventListener('cw-display',mirror);
 window.addEventListener('cw-cartridges',refreshShelf);
 tablet.addEventListener('change',sync);
 dark.addEventListener('change',sync);
 document.addEventListener('visibilitychange',sync);
 sync();refreshShelf();

 async function switchTo(index){
   if(swapping||importing||bayOpen||dialog.open||index===active||machines.length<2)return;
   const target=machines[index];
   swapping=true;
   el('romBtn').disabled=true;
   const note=document.createElement('div');
   note.id='switchNote';note.role='status';note.textContent='Loading '+target.name+'…';
   body.append(note);
   try{
     await start(index);
     if(machines[index]!==target)return;
     pick=active;
     setFace(index);placeCards();trimLive();
     if(!reduceMotion.matches)el('unit').animate([{opacity:.65,transform:'translateX(12px)'},{opacity:1,transform:'translateX(0)'}],{duration:155});
     note.remove();
   }catch{
     note.textContent='Could not start '+target.name;
     setTimeout(()=>note.remove(),2300);
   }finally{
     swapping=false;
     el('romBtn').disabled=machines.length<2||importing;
   }
 }
 let repeat,gesture,pinch;
 function stopRepeat(){clearTimeout(repeat)}
 document.addEventListener('visibilitychange',stopRepeat);
 document.addEventListener('pointerdown',e=>{
   if(!tray.hidden&&!controls.contains(e.target)&&!dialog.open){
     reveal(false);suppressClick();e.stopPropagation();e.preventDefault();return;
   }
   if(dialog.open||swapping||e.button!==0||!tray.hidden)return;
   if(bayOpen&&!e.target.closest('#handle'))return;
   const key=e.target.closest('#keys button');
   if(key){
     if(el('feedback').checked)bridge?.feedback();
     stopRepeat();
     if(['26','46','35','37','32','56','57'].includes(key.dataset.id)){
       key.setPointerCapture(e.pointerId);
       const held=machines[active];
       function tick(){
         if(dialog.open||bayOpen||swapping||machines[active]!==held||held.sleep)return;
         press(key.dataset.id);repeat=setTimeout(tick,85);
       }
       repeat=setTimeout(tick,380);
     }
   }else if(!e.target.closest('button:not(#handle),aside,#tray'))gesture={x:e.clientX,y:e.clientY,id:e.pointerId};
 },true);
 for(const type of ['pointercancel','lostpointercapture','pointerup','blur'])window.addEventListener(type,stopRepeat);
 document.addEventListener('pointerup',e=>{
   if(!gesture||e.pointerId!==gesture.id||dialog.open)return;
   const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
   gesture=null;
   if(dy>48&&dy>Math.abs(dx)*1.5)reveal(true);
   else if(Math.abs(dx)>58&&Math.abs(dx)>Math.abs(dy)*1.6&&machines.length>1)
     switchTo((active+(dx<0?1:-1)+machines.length)%machines.length);
   else return;
   suppressClick();
 });
 document.addEventListener('pointercancel',()=>{gesture=null});
 function suppressClick(){
   // Only discard a click synthesized for this gesture. A new tap must work.
   const cancel=e=>{e.stopImmediatePropagation();e.preventDefault()};
   document.addEventListener('pointerdown',()=>document.removeEventListener('click',cancel,true),{capture:true,once:true});
   document.addEventListener('click',cancel,{capture:true,once:true});
   setTimeout(()=>document.removeEventListener('click',cancel,true),300);
 }
 const distance=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 el('panel').addEventListener('touchstart',e=>{
   if(e.touches.length===2){pinch=distance(e.touches);gesture=null}
 },{passive:true});
 el('panel').addEventListener('touchmove',e=>{
   if(!pinch||e.touches.length!==2)return;
   const scale=distance(e.touches)/pinch;
   if(!dialog.open&&scale>1.25){el('zoom').click();pinch=null}
   else if(dialog.open&&scale<.8){dialog.close();pinch=null}
 },{passive:true});
 el('panel').addEventListener('touchend',()=>{pinch=null});
})();
