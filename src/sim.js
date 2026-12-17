// CWemu's interface to the simulator in simlib.js and simlib.wasm. The simulator
// runs the calculator's own firmware on an emulated nX-U8 core. This file loads
// a ROM, answers the firmware's stop requests (key wait, display update, AC
// break), and reads the LCD and user RAM back. Model IDs EY… and FY… only.

// build.py and library.js put SIM_WASM, the simulator module bytes, before this.
let simReady, simFailed;
const simStarted=new Promise((resolve,reject)=>{simReady=resolve;simFailed=reject});
var Module={wasmBinary:SIM_WASM, onRuntimeInitialized:()=>simReady(), onAbort:e=>simFailed(Error(String(e)))};

// Firmware and hardware addresses for EY and FY models.
const CW={
 STOP_TYPE:0x88E00, KI:0x88E01, KO:0x88E02,        // the firmware's mailbox to the host
 DD_LOWER:0xF800, DD_UPPER:0x89000,                // the two LCD bit planes
 RAM_TOP:0x9000, RAM_LEN:0x4000,                    // user memory kept between sessions
 NAME:0x71FEE, NAME_LEN:6, VERSION_LEN:2, SUM_LEN:2, // firmware ID string in the ROM
 MODER:0xF050, IRQ0:0xF014,
 RELEASE_BIT:5, KEY_RELEASE_BIT:1, MAILBOX_LEN:0x100,
 WIDTH:192, HEIGHT:63, LINE:256,
};
CW.DD_LEN=CW.LINE/8*(CW.HEIGHT+1);
// Why the firmware stopped and handed control back.
const STOP={KEY:1, AC_BREAK:2, OFF:3, DISPLAY:4, QR_IN:5, QR_OUT:6, QR_IN3:7, AC_BREAK_QUIET:8};
const RUN_STOPPED=2;
// AC and ON on the key matrix.
const AC_KEY=[4,16], ON_KEY=[0,0];
// Interrupt vectors: [vector, enable register, bit, request register, bit].
const INTERRUPTS=[
 [0x08,0x0000,0,0xF014,0],
 [0x0A,0xF010,1,0xF014,1],
 [0x0C,0xF010,2,0xF014,2],
 [0x0E,0xF010,3,0xF014,3],
 [0x10,0xF010,4,0xF014,4],
 [0x12,0xF010,5,0xF014,5],
 [0x14,0xF010,6,0xF014,6],
 [0x16,0xF010,7,0xF014,7],
 [0x18,0xF011,0,0xF015,0],
 [0x1A,0xF011,1,0xF015,1],
 [0x1C,0xF011,2,0xF015,2],
 [0x1E,0xF011,3,0xF015,3],
 [0x20,0xF011,4,0xF015,4],
 [0x22,0xF011,5,0xF015,5],
 [0x24,0xF011,6,0xF015,6],
 [0x26,0xF011,7,0xF015,7],
 [0x28,0xF012,0,0xF016,0],
 [0x2A,0xF012,1,0xF016,1],
];
// Status row: the byte in the lower plane that holds each LCD symbol, in the
// order the page shows them (S, √, D, R, G, FIX, SCI, E, i, ∠, ⇩, ✓, ◀ ▼ ▲ ▶, ⏸, ☼).
const SYMBOL_BYTES=[1,3,4,5,6,7,8,0xA,0xB,0xC,0xD,0xE,0x10,0x11,0x12,0x13,0x15,0x16];
const REG_PC=16, REG_SP=30;
const pause=ms=>new Promise(r=>setTimeout(r,ms));

class Calculator{
 constructor(){
  this.screen=new Uint8Array(CW.LINE*(CW.HEIGHT+1));  // 1 byte per dot: bit 0 lower, bit 1 upper plane
  this.lower=new Uint8Array(CW.DD_LEN);
  this.upper=new Uint8Array(CW.DD_LEN);
  this.keys=[];          // pending [ki, ko] presses
  this.started=false;    // the firmware has reached its first stop request
  this.solar=false;      // keep ☼ lit, as on solar models
  this.running=false;
 }
 // Bind the simulator's C functions once the module is ready.
 async attach(){
  await simStarted;
  const n='number', f=(name,args,ret=n)=>Module.cwrap(name,ret,args);
  this.api={
   version:f('Version',[],'string'),
   memoryModel:f('SetMemoryModel',[n]), codeSize:f('SetCodeMemorySize',[n,n]),
   dataSize:f('SetDataMemorySize',[n,n]), romWindow:f('SetRomWindowSize',[n,n]),
   periBCD:f('SetPeriBCD',[n]), defaultCode:f('SetCodeMemoryDefaultCode',[n]),
   interrupt:f('SetInterruptTableEntry',[n,n,n,n,n,n,'string']),
   loadHex:f('LoadHexFile',['string',n,n]),
   simRun:f('GetSimRun',[]), executeWhileRun:f('ExecuteWhileRun',[]), reset:f('SimReset',[]),
   readCode:f('ReadCodeMemory',[n,n,n]), writeCode:f('WriteCodeMemory',[n,n,n]),
   read:f('ReadDataMemory',[n,n,n]), write:f('WriteDataMemory',[n,n,n]),
   writeBit:f('WriteBitDataMemory',[n,n,n]), writeReg:f('WriteReg',[n,n]),
  };
 }
 // Copy bytes between JavaScript and simulator memory through a scratch buffer.
 withBuffer(length,fn){
  const at=Module._malloc(Math.max(1,length));
  try{return fn(at)}finally{Module._free(at)}
 }
 fetchBytes(reader,address,length){
  return this.withBuffer(length,at=>reader(address,length,at)===0?Module.HEAPU8.slice(at,at+length):null);
 }
 read(address,length){return this.fetchBytes(this.api.read,address,length)}
 readCode(address,length){return this.fetchBytes(this.api.readCode,address,length)}
 putBytes(writer,address,bytes){
  return this.withBuffer(bytes.length,at=>{Module.HEAPU8.set(bytes,at);return writer(address,bytes.length,at)});
 }
 write(address,bytes){return this.putBytes(this.api.write,address,bytes)}
 release(bit=CW.RELEASE_BIT){this.api.writeBit(CW.IRQ0,bit,1)}

 // Write a model profile into this worker's private copy of the simulator, for a
 // model it does not list. fields: [heap address, base64 bytes] pairs.
 installProfile(fields){
  for(const [address,encoded] of fields||[])Module.HEAPU8.set(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),address);
 }

 // Set up memory and load a ROM (core.dat) for a model such as EY005.
 load(modelId,rom,profile){
  const a=this.api;
  this.installProfile(profile);
  a.memoryModel(1);
  a.codeSize(0,0x7FFFF);a.dataSize(0,0x18FFFF);a.romWindow(0,0x8FFF);
  a.periBCD(1);a.defaultCode(0);
  INTERRUPTS.forEach((v,i)=>a.interrupt(i,...v,'IRQ'+i));
  this.write(CW.STOP_TYPE-1,new Uint8Array(CW.MAILBOX_LEN));
  // A plain image fills whole 64 KB pages. Anything else is the packed hex form.
  if(rom.length%0x10000===0)this.putBytes(a.writeCode,0,rom);
  else this.withBuffer(rom.length,at=>{Module.HEAPU8.set(rom,at);return a.loadHex(modelId,at,rom.length)});
 }
 // The model the loaded ROM names, as in "EY005".
 romModel(){
  const id=this.readCode(CW.NAME,CW.NAME_LEN);
  return id?new TextDecoder().decode(id).replace('-',''):'';
 }
 // Start the firmware of a ROM for a model such as EY005.
 async boot(modelId,rom,profile){
  if(!/^[EF]Y\d{3}S?$/.test(modelId))throw Error('CWemu supports EY and FY models, not '+modelId+'.');
  await this.attach();
  // Models with an S suffix keep their mailbox a few bytes further on.
  if(modelId.endsWith('S'))Object.assign(CW,{STOP_TYPE:CW.STOP_TYPE+7,KI:CW.KI+4,KO:CW.KO+6});
  this.load(modelId,rom,profile);
  const a=this.api;
  this.write(CW.MODER,new Uint8Array(1));
  this.reset();
  for(let r=0;r<16;r++)a.writeReg(r,0);
  const start=this.readCode(0,4);
  if(!start)throw Error('Unable to load the ROM');
  a.writeReg(REG_SP,start[0]+256*start[1]);
  a.writeReg(REG_PC,start[2]+256*start[3]);
  this.started=false;this.running=true;
  this.loop();
 }
 reset(){
  const zero=new Uint8Array(1);
  this.write(CW.KI,zero);this.write(CW.KO,zero);
  this.screen.fill(0);this.lower.fill(0);this.upper.fill(0);
  this.write(CW.DD_LOWER,this.lower);this.write(CW.DD_UPPER,this.upper);
  this.api.reset();
 }
 version(){return this.api?.version()||''}
 // Model name, version and checksum, as in "EY-005 A (608C)".
 romVersion(){
  const id=this.readCode(CW.NAME,CW.NAME_LEN+CW.VERSION_LEN+CW.SUM_LEN);
  if(!id)return 'unknown';
  const text=new TextDecoder(), sum=id[8]*256+id[9];
  return `${text.decode(id.subarray(0,6))} ${text.decode(id.subarray(6,8))} (${sum.toString(16).toUpperCase().padStart(4,'0')})`;
 }

 // Run until the firmware stops, answer it, and go again.
 async loop(){
  this.yieldAt=performance.now()+5;
  while(this.running){
   if(this.paused)await new Promise(resolve=>{this.resume=resolve});
   this.api.executeWhileRun();
   if(this.api.simRun()===RUN_STOPPED){this.started=true;await this.answer()}
   // Run short bursts without a timer between every firmware request.
   // Yield to incoming keys and suspend messages during long calculations.
   if(performance.now()>=this.yieldAt){
    await pause(0);
    this.yieldAt=performance.now()+5;
   }
  }
 }
 async answer(){
  switch(this.read(CW.STOP_TYPE,1)?.[0]){
   case STOP.KEY: return this.deliverKey();
   case STOP.AC_BREAK: return this.checkBreak(true);
   case STOP.AC_BREAK_QUIET: return this.checkBreak(false);
   case STOP.DISPLAY: this.onDisplay?.(); return this.release();
   case STOP.OFF: case STOP.QR_IN: case STOP.QR_IN3: case STOP.QR_OUT: return this.release();
   default:
    this.write(CW.KI,new Uint8Array(1));this.write(CW.KO,new Uint8Array(1));
    return this.release();
  }
 }
 // The firmware waits for a key. Give it the next one, or let it idle.
 async deliverKey(){
  this.onDisplay?.();
  if(!this.keys.length){
   // Preserve the firmware's idle tick, but wake immediately on input.
   await new Promise(resolve=>{
    const timer=setTimeout(resolve,540);
    this.wake=()=>{clearTimeout(timer);resolve()};
   });
   this.wake=null;
   this.yieldAt=performance.now()+5;
  }
  const key=this.nextKey();
  if(key&&key[0]===ON_KEY[0]&&key[1]===ON_KEY[1]){this.powerOn();return}
  this.write(CW.KI,new Uint8Array([key?key[0]:0]));
  this.write(CW.KO,new Uint8Array([key?key[1]:0]));
  this.release(key?CW.KEY_RELEASE_BIT:CW.RELEASE_BIT);
 }
 // During a long calculation the firmware asks whether AC was pressed.
 checkBreak(refresh){
  if(refresh)this.onDisplay?.();
  // Leave ordinary typing queued until the next key request.
  const ac=this.keys.findIndex(([ki,ko])=>ki===AC_KEY[0]&&ko===AC_KEY[1]);
  // At the front, let nextKey handle Shift+AC as usual. During a long
  // operation an AC behind queued digits must still be able to interrupt.
  const stop=ac===0?!!this.nextKey():ac>0;
  if(stop)this.keys.length=0;
  this.write(CW.STOP_TYPE,new Uint8Array([stop?1:0]));
  this.release();
 }
 nextKey(){return this.keys.shift()||null}
 press(ki,ko){this.keys.push([ki,ko]);this.wake?.()}
 powerOn(){this.keys.length=0;this.reset();this.wake?.()}

 // Combine both LCD planes into one byte per dot. Returns false if unreadable.
 readScreen(){
  const lower=this.read(CW.DD_LOWER,CW.DD_LEN), upper=this.read(CW.DD_UPPER,CW.DD_LEN);
  if(!lower||!upper)return false;
  this.lower.set(lower);this.upper.set(upper);
  const rowBytes=CW.LINE/8, shown=CW.WIDTH/8;
  this.screen.fill(0);
  for(let y=0;y<=CW.HEIGHT;y++)for(let x=0;x<shown;x++){
   const i=y*rowBytes+x, lo=lower[i], hi=upper[i];
   for(let b=0;b<8;b++){
    const mask=0x80>>b;
    this.screen[y*CW.LINE+x*8+b]=(lo&mask?1:0)|(hi&mask?2:0);
   }
  }
  return true;
 }
 // One character per status symbol, '1' when lit.
 symbols(){
  return SYMBOL_BYTES.map((byte,i)=>i===SYMBOL_BYTES.length-1&&this.solar?'1':String(this.lower[byte]&1)).join('');
 }
 saveRAM(){return this.read(CW.RAM_TOP,CW.RAM_LEN)}
 loadRAM(ram){if(ram?.length===CW.RAM_LEN)this.write(CW.RAM_TOP,ram)}
}
