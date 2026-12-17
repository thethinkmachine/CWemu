'use strict';
const el=id=>document.getElementById(id);
const inputs=new Map(), buttons=new Map();
const matrix = {
 nav:[
  ['ff','ON','','F4'],['17','Home','','Home h'],['37','▲','','ArrowUp','Up'],['57','⇈','','PageUp','Page up'],
  ['06','Settings','','w'],['16','Back','','Escape b'],['26','◂','','ArrowLeft','Left'],['36','OK','','o'],['46','▸','','ArrowRight','Right'],['56','⇊','','PageDown','Page down'],
  ['05','Shift','','q'],['15','Variable','','v'],['25','f(x)','','f'],['35','▼','','ArrowDown','Down'],['45','Catalog','','k'],['55','Tools','','u']
 ],
 science:[
  ['04','𝑥','QR','x'],['14','□/□','▢ □/□','d','Fraction'],['24','√□','ⁿ√□','r','Square root'],['34','xʸ','x⁻¹','^ p','Power'],['44','x²','log','i','Square'],['54','logₐ','ln','l','Logarithm'],
  ['03','Ans','','n'],['13','sin','sin⁻¹','s'],['23','cos','cos⁻¹','c'],['33','tan','tan⁻¹','t'],['43','(','=','('],['53',')',',',')']
 ],
 numbers:[
  ['02','7','π','7'],['12','8','e','8'],['22','9','𝑖','9'],['32','DEL','INS','Backspace Delete'],['42','AC','OFF','a'],
  ['01','4','A','4'],['11','5','B','5'],['21','6','C','6'],['31','×','','*'],['41','÷','','/'],
  ['00','1','D','1'],['10','2','E','2'],['20','3','F','3'],['30','+','°′″','+'],['40','−','(−)','-'],
  ['64','0','𝑥','0'],['63','.','𝑦','.'],['62','×10ˣ','𝑧','e'],['61','FORMAT','','g'],['60','EXE','≈','Enter =']
 ]
};
// Independent 360 by 756 design grid. Both touch and keyboard dispatch KI/KO.
const icons={
 '05':'M2 11 12 1l10 10h-6v11H8V11Z','ff':'M12 2v10M7.5 5a8.5 8.5 0 1 0 9 0',
 '17':'M3 10 12 3l9 7v10H3z',
 '06':'M2 5h5m4 0h11M2 12h12m4 0h4M2 19h5m4 0h11 M7 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 '16':'M9 4 3 9l6 5M4 9h11a5 5 0 1 1 0 10H5',
 '37':'M5 15l7-8 7 8','35':'M5 9l7 8 7-8','26':'M15 5l-8 7 8 7','46':'M9 5l8 7-8 7',
 '57':'M5 17l7-7 7 7M5 10l7-7 7 7','56':'M5 7l7 7 7-7M5 14l7 7 7-7',
 '45':'m2 7 10-4 10 4v11l-10 4-10-4zM2 7l10 4 10-4M12 11v11',
 '55':'M2 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M18 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 '15':'M8 3h14v18H8M1 8h7L6 6M8 15H1l2 2M12 9q2-2 3 3t4 3M19 9q-1 0-4 3t-4 3',
 '14':'M7 3h10v6H7zM3 12h18M7 15h10v6H7z',
 '24':'M2 13h2l3 7 4-16h11M12 11h8v8h-8z',
 '34':'M3 10h11v11H3zM16 3h5v5h-5z'
};
// Vector print and relief details, sized independently from the input targets.
function graphic(parts){
 return '<svg viewBox="0 0 32 28" aria-hidden="true">'+parts+'</svg>';
}
// Keycap numerals. Draw the unfooted 1, diagonal 2, open 6 and 9,
// flat-sided 0 and square decimal point on a common baseline.
const numerals = {
 '0':'M4 9Q4 3 10.5 3T17 9V21Q17 27 10.5 27T4 21Z',
 '1':'M4.5 8 11.5 3V28.5',
 '2':'M3.3 10C3 1 16-.1 17 8Q17.3 11.2 14.5 14.2L3.5 25.9V26.6H19',
 '3':'M3.6 8.5C4 1 16.5 1 16.5 8.8Q16.5 14.4 10.1 14.4H8.4M10 14.4C20.8 13.7 19.3 27.4 10 27Q3.9 26.9 3 21.2',
 '4':'M14.7 28.5V3H13L2 19V20H19.8',
 '5':'M17.6 3.7H5L4.4 14.4H5Q6.5 11.8 10.8 11.8C19.6 11.8 20.1 27 10.4 27Q4.8 27 3.3 21.7',
 '6':'M14.8 2 5.4 14.8C.8 21.1 5.5 27 10.4 27 20.2 27 19.8 12.4 10.6 12.4Q7 12.4 5.4 14.8',
 '7':'M1.8 3.7H17.9L6.2 28',
 '8':'M10.5 14.2C2.2 14.2 2.2 3 10.5 3S18.8 14.2 10.5 14.2C1 14.2 1 27 10.5 27S20 14.2 10.5 14.2Z',
 '9':'M6 28 15.7 15.2C20.2 8.8 15.5 3 10.5 3 .8 3 1.2 17.65 10.5 17.65Q13.9 17.65 15.7 15.2'
};
function digitPrint(n) {
 return '<svg class="numeral" viewBox="0 0 21 30" aria-hidden="true"><path d="'+numerals[n]+'"/></svg>';
}

const prints={
 '63':'<span class="decimal"></span>',
 '43':graphic('<path d="M19 2Q10 14 19 26"/>'),
 '53':graphic('<path d="M13 2Q22 14 13 26"/>'),
 'ff':'<span class="notch"></span>',
 '05':graphic('<path d="M3 14 16 2l13 12h-7v12H10V14Z"/>'),
 '15':graphic('<path d="M12 7V3h18v22H12v-3M2 10h9L8 7m0 6 3-3M11 18H2l3-3m0 6-3-3"/><path d="M15 12q3-4 5 2t5 2M25 10q-2 0-5 4t-5 4"/>'),
 '25':'<span class="formula">f<small>(𝑥)</small></span>',
 '04':'<span class="math">𝑥</span>',
 '14':graphic('<path fill="currentColor" stroke="none" d="M8 2h16v9H8Z"/><path d="M3 14h26M9 18h14v7H9Z"/>'),
 '24':graphic('<path d="M2 13h4l4 10 6-19h14"/><path fill="currentColor" stroke="none" d="M17 13h11v11H17Z"/>'),
 '34':graphic('<path fill="currentColor" stroke="none" d="M2 11h15v15H2Z"/><path d="M21 3h8v8h-8Z"/>'),
 '44':graphic('<path fill="currentColor" stroke="none" d="M2 11h15v15H2Z"/><path d="M20 6q.2-4 4-4c3 0 6 4 1 8l-5 4h9"/>'),
 '54':'<span class="logprint">log<span></span><i></i></span>',
 '32':graphic('<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M10 3H31V25H10L1 14ZM13 9l5 5-5 5 2 2 5-5 5 5 2-2-5-5 5-5-2-2-5 5-5-5Z"/>'),
 '62':graphic('<path d="M1 12l8 10M9 12 1 22M11 10l4-3v16M20 11q0-4 3-4t3 4v8q0 4-3 4t-3-4Z"/><path fill="currentColor" stroke="none" d="M27 1h5v5h-5Z"/>'),
 '61':'<span class="format">FORMAT</span>'+graphic('<path d="M6 6q9-9 20 0h-5m5 0V2M26 22q-9 9-20 0h5m-5 0v4"/>'),
 '31':graphic('<path d="M8 6l16 16M8 22 24 6"/>'),
 '41':graphic('<path d="M5 14h22M16 4v.4m0 19V24"/>'),
 '30':graphic('<path d="M5 14h22M16 3v22"/>'),
 '40':graphic('<path d="M5 14h22"/>')
};
const shiftMarks={
 '14':graphic('<path stroke="none" fill="currentColor" d="M0 8h11v12H0ZM15 2H30V10H15Z"/><path d="M13 14h19m-16 5h13v7H16Z"/>'),
 '24':graphic('<path d="M1 1h9v9H1Z" fill="currentColor"/><path d="M6 14h4l4 10 6-20h11M21 15h8v9h-8Z"/>'),
 '34':'▪⁻¹','12':'𝑒','22':'𝑖','64':'𝑥','63':'𝑦','62':'𝑧'
};

for(const [group, rows] of Object.entries(matrix)){
 rows.forEach(([id,label,alt,shortcuts,name],index)=>{
  const button=document.createElement('button');
  const topRow={ff:[44,292],17:[99,296],37:[210,296],57:[320,300]};
  let x,y;
  if(group==='nav'){
   [x,y]=index<4?topRow[id]:[44+55.2*((index-4)%6),index<10?345:402];
  }else if(group==='science'){
   x=44+55.2*(index%6);y=index<6?451:500;
  }else{x=46+67*(index%5);y=555+56*Math.floor(index/5)}
  button.style.left=x/3.6+'%';
  button.style.top=y/7.56+'%';
  button.dataset.id=id;
  const cap=document.createElement('span');cap.className='cap';
  const legend=document.createElement('span');legend.className='legend';
  if(group==='nav' && !['26','36','46','35','37','56','57'].includes(id)){
    legend.textContent=({'25':'Function','15':'Variable'})[id]||label;
  }else legend.textContent=alt;
  if(alt && group!=='nav'){
    legend.classList.add('gold');
    if(shiftMarks[id])legend.innerHTML=shiftMarks[id];
  }
  if(numerals[label]){
    cap.innerHTML=digitPrint(label);
  }else if(prints[id]){
    cap.innerHTML=prints[id];
  }else if(icons[id]){
    cap.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[id]+'"/></svg>';
  }else {
    const ink=document.createElement('span');
    ink.className='ink';
    ink.textContent=label;
    cap.append(ink);
  }
  button.append(legend,cap);
  button.title=(name||label)+' · '+shortcuts.split(' ').join(' / ');
  button.setAttribute('aria-label',name||label);
  if(group==='numbers')button.className=/^[0-9.]$/.test(label)?'digit':'op';
  if(['26','37','46','35','36'].includes(id))button.className='direction';
  if(['56','57'].includes(id))button.className='page';
  button.addEventListener('pointerdown',event=>{
    if(event.button===0)press(id);
  });
  // Keyboard and accessibility activations have no preceding pointer press.
  button.addEventListener('click',event=>{
    if(event.detail===0)press(id);
    else button.blur();
  });
  el(group).append(button);
  for(const key of shortcuts.split(' '))inputs.set(key,id);
  buttons.set(id,button);
 });
}
const labels=['S','√','D','R','G','FIX','SCI','E','𝑖','∠','⇩','✓','◂','▼','▲','▸','II','☼'];
el('symbols').replaceChildren(...labels.map(ch=>{const s=document.createElement('span');s.textContent=ch;return s}));
const canvas=el('display'), ctx=canvas.getContext('2d');
const native=document.createElement('canvas');
native.width=192;native.height=63;
const raw=native.getContext('2d'),frame=raw.createImageData(192,63);
ctx.imageSmoothingEnabled=false;
const tones=[[199,205,189],[147,154,140],[76,85,77],[22,30,28]];
/*FACES*/
/*MACHINES*/
const dialog=el('modal');
function openPanel(section,title){
 for(const name of ['big','about','shortcuts','library']) el(name).hidden=name!==section;
 const iconButton={big:'zoom',about:'info',shortcuts:'help',library:'libBtn'}[section];
 el('panelIcon').replaceChildren(el(iconButton).querySelector('svg').cloneNode(true));
 el('title').textContent=title;
 dialog.dataset.panel=section;
 dialog.classList.toggle('expanded',section==='big');
 if(section==='big'){
  el('wide').append(el('panel'));
  el('saveLCD').disabled=!machines[active]?.screen||!!machines[active]?.sleep;
 }
 dialog.showModal();
 el('title').focus({preventScroll:true});
 dialog.scrollTop=0;
}
el('help').onclick=()=>openPanel('shortcuts','Keyboard shortcuts');
el('appLogo').src=document.querySelector('link[rel=icon]').href;
el('info').onclick=()=>{
 const m=machines[active];
 el('device').hidden=!m;
 el('aboutModel').textContent=m?.name||'CWemu';
 el('aboutArt').replaceChildren(miniCart(m,active));
 el('specs').hidden=el('memoryActions').hidden=!m;
 el('reset').disabled=!!m?.pending;
 el('about').querySelector('details').open=false;
 openPanel('about','About CWemu');
};
el('zoom').onclick=()=>openPanel('big','Calculator display');
el('panel').onclick=()=>{
 if(!dialog.open&&!bayOpen&&!swapping&&machines.length)el('zoom').click();
};
el('saveLCD').onclick=()=>{
 const a=document.createElement('a');
 a.href=canvas.toDataURL('image/png');
 a.download='CWemu-'+machines[active].id+'.png';
 a.click();
};
el('close').onclick=()=>dialog.close();
dialog.onclose=()=>{
 if(dialog.open)return;
 if(el('wide').contains(el('panel')))document.querySelector('.bezel').append(el('panel'));
 if(!bayOpen)document.activeElement?.blur();
};
dialog.addEventListener('click',e=>{
 if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
el('reset').onclick=()=>{
 const m=machines[active];
 if(!m||m.pending||!confirm('Clear all saved data for '+m.name+' and restart it? This cannot be undone.'))return;
 m.worker?.terminate();m.worker=null;m.ram=null;m.sleep=null;
 try {localStorage.removeItem(m.key)}catch{}
 dialog.close();
 start(active).catch(()=>{});
};
el('license').textContent=licenseText;
function renderShortcuts(caps){
 const groups=[
  ['Navigation',[
   ['Move','←','↑','↓','→'],['Page up / down','PgUp','PgDn'],
   ['OK / '+(caps['60']||'EXE'),'O','Enter'],['Home / Back','H','Esc'],
   ['Shift / ON','Q','F4'],['Power off','Q','then','A'],
   ['Delete / AC','Bksp','A'],['Settings / Tools','W','U']
  ]],
  ['Calculator',[
   inputs.has('f')?['Variable / Function','V','F']:['Variable','V'],
   ['Catalog / Format','K','G'],['Answer / x','N','X'],['Fraction / Root','D','R'],
   ['Power / Square','P','I'],[(caps['13']||'sin')+' / cos / tan','S','C','T'],
   inputs.has('l')?['Log / ×10ˣ','L','E']:['×10ˣ','E'],
   ...(inputs.has('j')?[[faceNames[caps[inputs.get('j')]]||'QR','J']]:[]),
   caps['63']===','?['Decimal',',','or','.']:['Decimal','.']
  ]],
  ['Cartridge bay',[
   ['Open / return','M'],['Choose a cartridge','←','→'],['Load','Enter'],['Cancel','Esc']
  ]],
  ['Workspace',[['Cartridges','Shift','+','L'],['Enlarge display','Z'],['Shortcuts','?']]]
 ];
 el('map').replaceChildren();
 for(const [heading,rows] of groups){
  const group=document.createElement('div'),header=document.createElement('h3'),dl=document.createElement('dl');
  header.textContent=heading;group.append(header,dl);el('map').append(group);
  for(const [label,...keys] of rows){
   const dt=document.createElement('dt'),dd=document.createElement('dd');
   dt.textContent=label;
   for(const key of keys){
    if(key==='or'||key==='then'||key==='+'){dd.append(key);continue}
    const cap=document.createElement('kbd');cap.textContent=key;dd.append(cap);
   }
   dl.append(dt,dd);
  }
 }
}
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(swapping)return;
 if(!dialog.open && e.key.toLowerCase()==='m'){
   e.preventDefault();if(!e.repeat)flip(!bayOpen);return;
 }
 if(bayOpen){
   if(e.key==='Escape'){e.preventDefault();flip(false)}
   else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();browse(e.key==='ArrowLeft'?-1:1)}
   return;
 }
 if(dialog.open && (el('big').hidden || e.key==='Escape'))return;
 if(!dialog.open&&e.shiftKey&&e.key.toLowerCase()==='l'){e.preventDefault();el('libBtn').click();return}
 if(e.key.toLowerCase()==='z'&&!e.repeat){
  e.preventDefault();if(dialog.open)dialog.close();else el('zoom').click();return;
 }
 if(e.key==='?'&&!dialog.open){e.preventDefault();el('help').click();return}
 if(e.key==='Enter'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
 const key=e.key.length===1?e.key.toLowerCase():e.key;
 const id=inputs.get(key);
 if(!id)return;
 e.preventDefault();
 if(e.repeat && !['ArrowUp','ArrowLeft','ArrowRight','ArrowDown','Backspace','Delete'].includes(key))return;
 if(Array.isArray(id))id.forEach(press);else press(id);
});
