// Physical positions stay fixed. Key tops and Shift legends are independent
// because a single model can move functions between both layers.
const faceplates=(()=>{
 const pre={'03':'Pre\nAns'};
 const comma={'53':';'};
 const french={'17':'Accueil','06':'Config','05':'Seconde','25':'Fonction','55':'Outils'};
 const dutch={ff:'Aan','17':'Start','06':'Instelling','15':'Variabele','25':'Functie','45':'Gids','55':'Opties','42':'UIT'};
 const spanish={'06':'Config','13':'Arc\nsen','23':'Arc\ncos','33':'Arc\ntan','41':'└'};
 const simple={'14':'','34':'','44':'','54':':','03':'Simp','53':'','12':'','22':''};
 const classic={'03':'Pre\nAns','44':'logBase'};
 const college={...french,'14':'','34':'logBase','03':':','53':'','12':'','41':'⊢'};
 const angle={'15':'f(x)','25':'Variable','12':'∠','31':'𝑒','41':'exp','30':'|▪|','60':'S+'};
 const qr={'15':'QR','25':'Variable','04':'','22':''};
 const decimal={'63':','};
 const equals={'60':'='};
 const logEquals={'54':'log',...equals};
 const degreeKeys={'15':'x','25':'Variable','04':'DMS',...logEquals};
 const qrKeys={'15':'QR','25':'Variable',...equals};
 const modern={'61':'↶'};
 const blue={finish:'ink',keys:'pearl'};
 const white={finish:'ivory',keys:'pearl'};
 const mint={finish:'mint',keys:'pearl'};
 const silver={finish:'silver',keys:'pearl'};
 const ocean={finish:'ocean',keys:'pearl'};
 const ice={finish:'ice',keys:'pearl'};
 // Models with the same keypad share a profile. The model ID stays on the housing.
 const table={};
 function add(ids,palette,caps={},legends={},options={}){
  for(const id of ids.split(' '))table[id]={...palette,caps,legends,...options};
 }
 function fy(ids,palette,caps={},legends={}){
  add(ids,palette,caps,{...modern,...legends},{list:true,off:true});
 }
 add('EY005',{});
 add('EY001',blue,{}, {'22':''});
 add('EY006',mint,{...decimal,'03':'Rép','54':';'},{...french,...simple,'41':'⊢'});
 add('EY007',mint,{...decimal,'54':';'},{...simple,'41':'÷R'});
 add('EY008',blue,{'13':'sen'},{...spanish,'03':'Simp','22':''});
 add('EY011',white,{'13':'sen'},{...spanish,...pre});
 add('EY012',blue,{...decimal,'03':'π'},{...comma,'03':'Ans','02':'','22':''});
 add('EY014 EY016',blue,decimal,{...comma,'22':''});
 add('EY015',{},decimal,comma);
 add('EY021',ocean,decimal,{...comma,'22':''});
 add('EY023',{}, {},pre);
 add('EY029 EY030',blue,logEquals,{...classic,'04':''});
 add('EY031 EY032',{},logEquals,classic);
 add('EY036',blue,{...decimal,'13':'sen'},{...spanish,...comma,'03':'Simp','22':''});
 add('EY039',{}, {...decimal,'13':'sen'},{...spanish,...comma,...pre});
 add('EY041',blue,{}, {'44':'recurring','22':''});
 add('EY044',blue,{},pre);
 add('EY047',blue,decimal,{...comma,'14':'','43':'','22':'','30':''});
 add('EY090',silver,{ff:'ON','03':',','54':'exp'},{...college,ff:'','61':'Rép'},{off:true});
 add('EY091',{...silver,keys:'carbon'},{ff:'ON','03':',','54':'exp'},{...college,...modern,ff:'','31':'Rép'},{list:true,off:true});
 fy('FY505 FY542',{});
 fy('FY506',mint,{...decimal,'03':';','54':'exp'},{...college,'34':'','44':'','22':'','31':'Rép'});
 fy('FY521',{finish:'lagoon',keys:'pearl'},decimal,{...comma,...dutch,'22':''});
 fy('FY523',{finish:'navy'}, {}, {...pre,'31':'|▪|','41':'%'});
 fy('FY529',ice,degreeKeys,{...classic,...angle,'04':''});
 fy('FY530',white,degreeKeys,{...classic,...angle,'04':''});
 fy('FY531 FY532',{},degreeKeys,{...classic,...angle});
 fy('FY535',{finish:'lime',keys:'pearl'},{...qrKeys,'54':'log'},{...qr,'44':''});
 fy('FY540',ice,{}, {'44':'recurring','22':''});
 fy('FY544',ice,{}, {...pre,'31':'nPr','41':'nCr'});
 fy('FY546',{},qrKeys,qr);
 return table;
})();

// Original vector artwork; the regular number and function keys come from app.js.
const faceMarks={
 DMS:graphic('<circle cx="4" cy="11" r="2.8"/><path d="M14 8l-2 7M23 8l-2 7M29 8l-2 7"/>'),
 QR:graphic('<path d="M2 1h10v10H2zM20 1h10v10H20zM2 17h10v10H2z"/><path fill="currentColor" stroke="none" d="M5 4h4v4H5zM23 4h4v4h-4zM5 20h4v4H5zM17 16h6v5h-6zM26 16h5v5h-5zM22 21h5v5h-5zM17 24h3v3h-3z"/>'),
 '=':graphic('<path d="M4 9h24M4 19h24"/>'),
 ',':graphic('<path fill="currentColor" stroke="none" d="M12 18a4 4 0 1 1 8 0q0 6-6 10l-2-2q4-3 4-5-4 0-4-3"/>'),
 ';':graphic('<circle fill="currentColor" stroke="none" cx="16" cy="6" r="4"/><path fill="currentColor" stroke="none" d="M12 17a4 4 0 1 1 8 0q0 6-6 10l-2-2q4-3 4-5-4 0-4-3"/>'),
 '↶':graphic('<path d="M28 10A12 12 0 0 0 6 9m22-7v8h-8M4 18a12 12 0 0 0 22 1M4 26v-8h8"/>'),
 '|▪|':graphic('<path d="M2 3v22M30 3v22"/><path fill="currentColor" stroke="none" d="M7 6h18v16H7z"/>'),
 recurring:graphic('<circle cx="16" cy="4" r="2" fill="currentColor"/><path fill="currentColor" stroke="none" d="M7 10h18v17H7z"/>'),
 logBase:prints['54'],x:prints['04'],Variable:prints['15'],
 exp:'<span class="exp">e<sup></sup></span>',
 'f(x)':'<span class="fn">f(𝑥)</span>'
};
const faceNames={DMS:'Degrees, minutes, seconds',exp:'e to a power',logBase:'Log base',recurring:'Recurring decimal','↶':'Cycle format','|▪|':'Absolute value','π':'Pi',',':'Comma',';':'Semicolon','=':'Equals'};
const baseKeys=new Map([...buttons].map(([id,b])=>[id,{
 cap:b.querySelector('.cap').innerHTML, legend:b.querySelector('.legend').innerHTML,
 gold:b.querySelector('.legend').classList.contains('gold'),name:b.getAttribute('aria-label')
}]));
const baseInputs=new Map(inputs);
function printMark(node,value){
 if(Object.hasOwn(faceMarks,value))node.innerHTML=faceMarks[value];
 else node.textContent=value;
}
function applyFace(m){
 const shell=el('front'), face=faceplates[m.id]||{}, caps=face.caps||{};
 const legends={'16':'',...face.legends,...m.labels};
 shell.dataset.finish=face.finish||'graphite';
 shell.dataset.keys=face.keys||'slate';
 shell.classList.toggle('catalog-list',!!face.list);
 shell.classList.toggle('off-badge',!!face.off);
 shell.classList.toggle('cross-seven',face.finish==='mint');
 configureShortcuts(caps,legends);
 for(const [id,b] of buttons){
  const base=baseKeys.get(id), cap=b.querySelector('.cap'), mark=b.querySelector('.legend');
  const top=caps[id], alt=legends[id];
  const hasShift=alt===undefined?base.gold:!!alt&&(base.gold||!el('nav').contains(b)||alt==='f(x)');
  if(top===undefined)cap.innerHTML=base.cap;
  else printMark(cap,top);
  cap.dataset.print=top||'';
  if(alt===undefined)mark.innerHTML=base.legend;
  else if(['logBase','recurring','exp','f(x)','|▪|','↶'].includes(alt))printMark(mark,alt);
  else mark.textContent=alt;
  mark.className='legend'+(hasShift?' gold':'');
  mark.classList.toggle('stacked',!!alt?.includes('\n'));
  mark.classList.toggle('wide',!hasShift&&mark.textContent.length>=9);
  mark.dataset.mark=alt||'';
  const name=faceNames[top]||top||(!hasShift&&alt?alt:base.name);
  const keys=[...inputs].filter(([,key])=>key===id).map(([key])=>key);
  b.setAttribute('aria-label',name);
  b.title=keys.length?name+' · '+keys.join(' / '):name;
 }
}

// Keyboard bindings follow the function printed on the current calculator.
// An array denotes a shifted action, delivered through the same key queue.
function configureShortcuts(caps,legends){
 inputs.clear();
 for(const [key,id] of baseInputs)inputs.set(key,id);
 if(caps['25']==='Variable'){
  inputs.set('v','25');
  if(caps['15']==='x'){
   inputs.set('x','15');inputs.set('f',['05','15']);inputs.set('j','04');
  }else{
   inputs.delete('f');inputs.set('j','15');
  }
 }
 if(caps['03']==='π')inputs.set('n',['05','03']);
 if(caps['03']===','||caps['03']===';'){
  inputs.set('n',['05',legends['61']==='Rép'?'61':'31']);
  inputs.set(caps['03'],'03');
 }
 if(caps['63']===',')inputs.set(',','63');
 if(caps['54']===';'){inputs.set(';','54');inputs.delete('l')}
 if(caps['54']==='exp'){
  if(legends['44']==='log')inputs.set('l',['05','44']);
  else inputs.delete('l');
  inputs.set('j','54');
 }
 const separator=legends['53']??',';
 if(separator)inputs.set(separator,['05','53']);
 renderShortcuts(caps);
}
