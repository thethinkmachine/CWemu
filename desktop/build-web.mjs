// Build the bare page (no ROMs, no simulator) into ../dist for Tauri to bundle.
import {spawnSync} from 'node:child_process';
const args=['../build.py','--bare','../dist/index.html'];
for(const python of ['python3','python','py']){
  const r=spawnSync(python,args,{stdio:'inherit'});
  if(!r.error)process.exit(r.status??1);
}
console.error('Python 3.9 or later is needed to build the page.');
process.exit(1);
