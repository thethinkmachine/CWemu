if(window.__TAURI__){
  const win=window.__TAURI__.window.getCurrentWindow();
  const bar=document.createElement('div');
  bar.id='windowBar';
  bar.innerHTML=`
    <div class="grip"><img alt="">CWemu</div>
    <button title="Minimize" aria-label="Minimize"><svg viewBox="0 0 16 16"><path d="M2 11h12"/></svg></button>
    <button title="Maximize" aria-label="Maximize"><svg viewBox="0 0 16 16"><path d="M3 3h10v10H3z"/></svg></button>
    <button title="Close window" aria-label="Close window"><svg viewBox="0 0 16 16"><path d="M3 3l10 10M13 3 3 13"/></svg></button>`;
  bar.querySelector('img').src=document.querySelector('link[rel=icon]').href;
  const [minimize,maximize,quit]=bar.querySelectorAll('button');
  minimize.onclick=()=>win.minimize();
  maximize.onclick=()=>win.toggleMaximize();
  quit.onclick=()=>win.close();
  bar.querySelector('.grip').onmousedown=e=>{
    if(e.button!==0)return;
    if(e.detail===2)win.toggleMaximize();
    else win.startDragging();
  };
  async function syncSize(){
    const full=await win.isMaximized();
    maximize.title=full?'Restore':'Maximize';
    maximize.setAttribute('aria-label',maximize.title);
    maximize.querySelector('path').setAttribute('d',full?'M2 5h9v9H2zM5 5V2h9v9h-3':'M3 3h10v10H3z');
  }
  window.addEventListener('resize',syncSize);
  syncSize();

  // A modal makes the rest of the document inert, including window controls.
  const modal=document.getElementById('modal');
  const placeBar=()=>(modal.open?modal:document.body).prepend(bar);
  new MutationObserver(placeBar).observe(modal,{attributes:true,attributeFilter:['open']});
  placeBar();
  document.body.classList.add('desktop');
}
