"""Exercise the desktop page without a native window, simulator or ROM."""
from pathlib import Path
import shutil
import subprocess

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]

# Use the real worker, queue, stop handler and LCD reporting. Stand in for
# the native simulator with a mailbox that lights one new pixel per press.
firmware = """
Calculator.prototype.attach=function(){};
Calculator.prototype.romVersion=()=>'test';
Calculator.prototype.boot=function(){
  this.started=this.running=true;
  const check=new Calculator();
  check.write=check.release=()=>{};
  check.press(1,1);
  check.checkBreak(false);
  if(check.keys.length!==1)throw Error('Dropped input during calculation');
  check.press(...AC_KEY);
  check.checkBreak(false);
  if(check.keys.length)throw Error('AC did not interrupt');
  this.api={version:()=>'fake',executeWhileRun(){},simRun:()=>RUN_STOPPED};
  this.read=()=>[STOP.KEY];
  this.readScreen=()=>true;
  this.write=()=>{};
  let count=0;
  this.release=bit=>{
    if(bit===CW.KEY_RELEASE_BIT)this.screen[256+(++count)]=3;
  };
  this.loop();
};
const receive=self.onmessage;
self.onmessage=e=>{
  if(e.data.ready) {device.screen[256]=3;report()}
  else receive(e);
};
"""

def run(page):
    page.add_init_script("""window.calls=[];
      window.__TAURI__={window:{getCurrentWindow:()=>({
        isMaximized:async()=>false,
        startDragging:()=>calls.push('drag'), minimize:()=>calls.push('min'),
        toggleMaximize:()=>calls.push('max'), close:()=>calls.push('close')
      })}}""")
    page.route('https://cwemu.test/', lambda r:r.fulfill(
        path=root/'dist/index.html', content_type='text/html'))
    page.goto('https://cwemu.test/')
    page.locator('dialog #windowBar .grip').click()
    for button in page.locator('#windowBar button').all():
        button.click()
    assert page.evaluate('calls') == ['drag','min','max','close']
    page.locator('#close').click()
    page.evaluate(r"""fake=>{
      workerSource=['const SIM_WASM=null;',library.sim,library.worker,fake].join('\n');
      setMachines([{id:'EY005',key:'test',name:'fx-991CW',romBytes:new Uint8Array(1),profile:[]}]);
      setFace(0);
      start(0);
    }""", firmware)
    page.locator('#fw',has_text='test').wait_for(state='attached',timeout=3000)
    assert page.locator('#message.booting').is_visible()
    assert page.evaluate("el('keys').inert")
    for width,height in [(330,640),(900,640),(430,900)]:
        page.set_viewport_size({'width':width,'height':height})
        assert page.evaluate("""()=>document.documentElement.scrollHeight<=innerHeight &&
          document.documentElement.scrollWidth<=innerWidth &&
          el('front').getBoundingClientRect().top>=34""")
    page.evaluate('machines[0].worker.postMessage({ready:true})')
    page.locator('#message').wait_for(state='hidden',timeout=3000)
    page.locator('[data-id="02"]').hover()
    page.mouse.down()
    page.wait_for_function('()=>machines[0].screen.pixels[257]===3',timeout=1000)
    page.mouse.up()
    page.keyboard.press('2')
    page.evaluate("buttons.get('10').click()")
    page.wait_for_function('()=>machines[0].screen.pixels[259]===3',timeout=1000)
    page.wait_for_timeout(120)
    assert page.evaluate('machines[0].screen.pixels[260]===0')
    page.evaluate("""async()=>{
      workerSource='onmessage=()=>postMessage({error:\"Test boot failure\"})';
      await start(0,new Uint8Array()).catch(()=>{});
    }""")
    assert 'Test boot failure' in page.locator('#message:not(.booting)').inner_text()
    assert page.evaluate("el('keys').inert")
    print('PASS desktop controls, sizing, blank LCD, boot, pointer and keyboard dispatch')

if __name__ == '__main__':
    subprocess.run(['node','build-web.mjs'], cwd=root/'desktop', check=True)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'))
        page=browser.new_page(viewport={'width':430,'height':900})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        run(page)
        assert not errors, errors
        browser.close()
