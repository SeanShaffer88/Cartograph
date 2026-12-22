const fs=require('node:fs/promises');
const path=require('node:path');
// Portable packaging works with a reviewed runtime already on disk, without an installer.
(async()=>{
  const runtime=process.argv[2]||path.dirname(require('electron'));
  const root=path.resolve(__dirname,'..');const out=path.join(root,'dist','Cartograph');
  try{await fs.access(out);throw Error('Output already exists. Choose a fresh checkout/output before packaging.');}catch(e){if(e.code!=='ENOENT')throw e;}
  await fs.access(path.join(runtime,'electron.exe'));
  await fs.cp(runtime,out,{recursive:true,filter:file=>!['default_app.asar'].includes(path.basename(file))});
  await fs.rename(path.join(out,'electron.exe'),path.join(out,'Cartograph.exe'));
  const app=path.join(out,'resources','app');await fs.mkdir(app,{recursive:true});
  for(const file of ['src','package.json','README.md','LICENSE','VERIFICATION.md'])await fs.cp(path.join(root,file),path.join(app,file),{recursive:true});
  await fs.copyFile(path.join(root,'README.md'),path.join(out,'START-HERE.md'));
  console.log(out);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
