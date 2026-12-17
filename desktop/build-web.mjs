// Build the bare page (no ROMs, no simulator) into ../dist for Tauri to bundle.
import {readFileSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const args=['../build.py','--bare','../dist/index.html'];
for(const python of ['python3','python','py']){
  const r=spawnSync(python,args,{stdio:'inherit'});
  if(r.error)continue;
  if(r.status!==0)process.exit(r.status??1);
  // Keep native controls and IPC access out of browser builds.
  const read=path=>readFileSync(path,'utf8');
  const page=read(args[2])
    .replace("connect-src 'none'",'connect-src ipc: http://ipc.localhost')
    .replace('</head>',()=>'<style>'+read('window.css')+'</style></head>')
    .replace('</body>',()=>'<script>'+read('window.js')+'</script></body>');
  writeFileSync(args[2],page);
  process.exit(0);
}
console.error('Python 3.9 or later is needed to build the page.');
process.exit(1);
