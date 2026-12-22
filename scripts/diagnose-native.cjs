const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const executable=require('electron');
const bytes=fs.readFileSync(executable);
console.log(JSON.stringify({platform:process.platform,arch:process.arch,node:process.version,electron:require('electron/package.json').version,executable,bytes:bytes.length,header:bytes.subarray(0,2).toString('ascii'),cwd:process.cwd(),comspec:process.env.ComSpec||process.env.COMSPEC,runAsNode:process.env.ELECTRON_RUN_AS_NODE??null,overrideDist:!!process.env.ELECTRON_OVERRIDE_DIST_PATH}));
for(const mode of ['direct','shell','clean-shell']){
 const args=mode==='clean-shell'?['/d','/s','/c',`"${executable}" --version`]:['--version'];
 const command=mode==='clean-shell'?(process.env.ComSpec||path.join(process.env.SystemRoot,'System32','cmd.exe')):executable;
 const r=spawnSync(command,args,{encoding:'utf8',shell:mode==='shell',timeout:15000,windowsHide:true});
 console.log(JSON.stringify({mode,status:r.status,signal:r.signal,error:r.error?.message,stdout:r.stdout?.slice(0,3000),stderr:r.stderr?.slice(0,3000)}));
}
