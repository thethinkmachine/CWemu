// Runs only inside a new dedicated worker, with all assets held in memory.
const device = new Calculator();
let previous, lastSymbols, online = false, dirty = false, saveAfter = 0;
const fail = error => {
  postMessage({error: String(error?.message || error)});
  close();
};
self.addEventListener('unhandledrejection', e => fail(e.reason));
// The web ROM ignores OFF. At key delivery, use its real Shift annunciator
// so fast keyboard input and pointer taps behave identically.
const nextKey = device.nextKey.bind(device);
device.nextKey = function(){
  const key = nextKey();
  if (key && key[0] === AC_KEY[0] && key[1] === AC_KEY[1] && this.readScreen() && this.symbols()[0] === '1') {
    postMessage({standby:true, memory:this.saveRAM()});
    close();
    return null;
  }
  return key;
};
// Coalesce bursts of display requests. A new press bypasses the frame limit.
let nextFrame=0, frameTimer, poll, mobile=false;
function requestFrame(){
  if(device.paused)return;
  const delay=nextFrame-performance.now();
  if (delay<=0) report();
  else if (!frameTimer) frameTimer=setTimeout(report,delay);
}
function report() {
  clearTimeout(frameTimer);
  frameTimer=null;
  // Let the UI coalesce at the actual refresh rate (including 90/120 Hz).
  nextFrame=performance.now()+(mobile?8:16);
  if (!device.started || !device.readScreen()) return;
  const symbols = device.symbols();
  const pixels = device.screen;
  if (!previous || symbols !== lastSymbols || pixels.some((v,i) => v !== previous[i])) {
    previous = pixels.slice();
    lastSymbols = symbols;
    postMessage({pixels, symbols});
  }
  if (dirty && Date.now() > saveAfter && !device.keys.length) {
    dirty = false;
    postMessage({memory:device.saveRAM()});
  }
}
// The simulator looks models up by ID hash. A model it does not list needs a
// profile, which the page copies from a newer simulator build.
function hasProfile(hash) {
  const ids = new DataView(Module.HEAPU8.buffer, PROFILE_IDS, PROFILE_SLOTS*4);
  for (let i=0;i<PROFILE_SLOTS;i++) if (ids.getUint32(i*4,true)===hash) return true;
  return false;
}
self.onmessage = async ({data}) => {
  try {
    if (data.identify) {
      await device.attach();
      const match = data.candidates.find(([id, profile]) => {
        try { device.load(id, data.identify, profile); return device.romModel() === id.slice(0,5); }
        catch { return false; }
      });
      postMessage({identified: match ? match[0] : null});
      close();
    } else if (data.rom) {
      mobile=!!data.android;
      device.solar = !!data.solar;
      await device.attach();
      if (!data.profile && !hasProfile(data.hash))
        throw Error('This simulator does not list the model. Add a profile source to the cartridge.');
      await device.boot(data.id, data.rom, data.profile);
      const firmware = device.romVersion().replace(/\s+/g,' ').trim();
      // A cartridge being added has no expected version yet: it reports its own.
      if (data.expected && firmware !== data.expected) throw Error('Unrecognized firmware ' + firmware);
      for (let i=0;i<200 && !device.started;i++) await pause(20);
      if (!device.started) throw Error('Calculator did not start');
      if (data.memory?.length === CW.RAM_LEN) {
        device.loadRAM(data.memory);
        device.powerOn();
        // Wait for the reset to settle before accepting input.
        for (let i=0;i<120;i++) {
          await pause(15);
          if (device.readScreen() && device.screen.subarray(CW.LINE).some(Boolean)) break;
        }
      }
      online = true;
      postMessage({firmware, version:device.version()});
      device.onDisplay=requestFrame;
      report();
      // Catch changes outside display stops and flush idle RAM.
      poll=setInterval(report, mobile?250:100);
    } else if (online && typeof data.paused==='boolean' && !!device.paused!==data.paused) {
      device.paused=data.paused;
      if(data.paused){
        clearInterval(poll);
        clearTimeout(frameTimer);frameTimer=null;
        postMessage({memory:device.saveRAM()});
      }else{
        device.resume?.();device.resume=null;
        report();
        poll=setInterval(report,250);
      }
    } else if (data.suspend) {
      // Hand back the latest user RAM so the page can resume from it later.
      postMessage({suspended:true, memory:online?device.saveRAM():null});
      close();
    } else if (online && Number.isInteger(data.key)) {
      nextFrame=0;
      const k = data.key;
      if (k === 255) postMessage({restart:device.saveRAM()});
      else device.press(1 << (k & 15), 1 << (k >> 4));
      saveAfter = Date.now()+350;
      dirty = true;
    }
  } catch (e) { fail(e); }
};
