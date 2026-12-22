const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const core=require('../src/core.cjs');
// Real filesystem, mocked Electron boundary. Does not stand in for native acceptance.
async function fixture({corrupt=false}={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'cartograph-adapter-'));let readyResolve;const ready=new Promise(r=>readyResolve=r);const windows=[],views=[],handlers=new Map(),messages=[];let failWrite=false;
 if(corrupt)await fs.writeFile(path.join(root,'state.json'),'{broken');
 class Contents extends EventEmitter{constructor(){super();this.mainFrame={url:''};this.navigationHistory={canGoBack:()=>false,canGoForward:()=>false};}send(type,data){messages.push({type,data});}setWindowOpenHandler(fn){this.popup=fn;}getURL(){return this.url||'';}async loadURL(url){this.url=url;this.mainFrame.url=url;}async executeJavaScript(){return {name:'Fixture',url:this.url,price:25,currency:'USD',seller:'',variant:'',error:null};}close(){this.closed=true;}reload(){}}
 class Window extends EventEmitter{constructor(options){super();this.options=options;this.webContents=new Contents();this.contentView={addChildView:()=>{},removeChildView:()=>{}};windows.push(this);}async loadURL(url){await this.webContents.loadURL(url);if(this.options.show!==false)readyResolve();}isDestroyed(){return this.destroyed===true;}destroy(){this.destroyed=true;}getContentBounds(){return {width:1440,height:960};}}
 class View{constructor(options){this.options=options;this.webContents=new Contents();views.push(this);}setBounds(bounds){this.bounds=bounds;}setVisible(value){this.visible=value;}}
 const app=new EventEmitter();Object.assign(app,{isPackaged:false,setPath:(_name,target)=>{assert.equal(require('node:fs').existsSync(target),true,'Storage directory must exist before Electron setPath');},setAppUserModelId:()=>{},requestSingleInstanceLock:()=>true,whenReady:()=>Promise.resolve(),quit:()=>{app.quitCalled=true;readyResolve();}});
 const sessions=new Map();const session={fromPartition:partition=>{if(!sessions.has(partition)){const s=new EventEmitter();s.setPermissionRequestHandler=fn=>s.request=fn;s.setPermissionCheckHandler=fn=>s.check=fn;sessions.set(partition,s);}return sessions.get(partition);}};
 const dialog={showErrorBox:()=>{app.errorShown=true;},showSaveDialog:async()=>({canceled:false,filePath:path.join(root,'export.json')}),showOpenDialog:async()=>({canceled:false,filePaths:[path.join(root,'export.json')]}),showMessageBox:async()=>({response:1})};
 const electron={app,BrowserWindow:Window,WebContentsView:View,ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},session,Notification:{isSupported:()=>false},dialog};
 const fileSystem={...fs,writeFile:async(...args)=>{if(failWrite&&String(args[0]).endsWith('state.tmp'))throw Error('Synthetic disk write failure');return fs.writeFile(...args);}};
 const localRequire=name=>name==='electron'?electron:name==='node:fs/promises'?fileSystem:name==='./core.cjs'?core:require(name);
 const context={require:localRequire,__dirname:path.resolve(__dirname,'../src'),process:{env:{CARTOGRAPH_DATA_DIR:root},execPath:process.execPath},console,setTimeout,clearTimeout,URL};
 vm.runInNewContext(await fs.readFile(path.join(__dirname,'../src/main.cjs'),'utf8'),context,{filename:'main.cjs'});await ready;await new Promise(r=>setImmediate(r));
 const invoke=async(action,payload,trusted=true)=>{const win=windows[0];return handlers.get('shop')({sender:trusted?win.webContents:{},senderFrame:win.webContents.mainFrame},action,payload);};
 return {root,app,windows,views,sessions,invoke,setFail:value=>failWrite=value};
}
const product={name:'Fixture',url:'https://www.target.com/p/test',collectionId:'inbox',price:50,target:30,shipping:0,tax:0,variant:'',seller:'',notes:''};
test('main adapter rejects remote IPC and contains storage failures atomically',async()=>{
 const f=await fixture();assert.equal((await f.invoke('init',null,false)).ok,false);
 assert.equal((await f.invoke('command',{type:'product.save',product})).ok,true);
 const onDisk=JSON.parse(await fs.readFile(path.join(f.root,'state.json'),'utf8'));assert.equal(onDisk.products.length,1);
 f.setFail(true);assert.equal((await f.invoke('command',{type:'product.save',product:{...product,name:'Must not appear'}})).ok,false);
 assert.equal((await f.invoke('init')).data.state.products.length,1);assert.equal(JSON.parse(await fs.readFile(path.join(f.root,'state.json'),'utf8')).products.length,1);
 f.setFail(false);assert.equal((await f.invoke('command',{type:'collection.save',name:'Office',budget:100})).ok,true);assert.equal(JSON.parse(await fs.readFile(path.join(f.root,'state.backup.json'),'utf8')).collections.length,1);
});
test('store adapters are sandboxed, permissions denied, navigation and popup caps contained',async()=>{
 const f=await fixture();assert.equal(f.windows[0].options.webPreferences.sandbox,true);
 assert.equal((await f.invoke('tab.open',{url:'https://evil.example'})).ok,false);
 for(let i=0;i<10;i++){const r=await f.invoke('tab.open',{url:'https://www.amazon.com'});assert.equal(r.ok,true,r.error);}
 assert.equal((await f.invoke('tab.open',{url:'https://www.amazon.com'})).ok,false);
 for(const v of f.views){assert.equal(v.options.webPreferences.nodeIntegration,false);assert.equal(v.options.webPreferences.contextIsolation,true);assert.equal(v.options.webPreferences.sandbox,true);assert.equal(v.options.webPreferences.webSecurity,true);assert.equal(v.options.webPreferences.preload,undefined);}
 const wc=f.views[0].webContents;let prevented=false;wc.emit('will-navigate',{preventDefault:()=>prevented=true},'https://evil.example');assert.equal(prevented,true);assert.doesNotThrow(()=>wc.popup({url:'https://www.target.com'}));
 let allowed;f.sessions.get('persist:shopping').request(null,'camera',v=>allowed=v);assert.equal(allowed,false);assert.equal(f.sessions.get('price-check').check(),false);
});
test('main price-check adapter persists matched results and alerts, export/restore round-trips',async()=>{
 const f=await fixture();await f.invoke('command',{type:'product.save',product});assert.equal((await f.invoke('check')).ok,true);
 const s=(await f.invoke('init')).data.state;assert.equal(s.products[0].price,25);assert.equal(s.alerts.length,1);assert.equal(s.alerts[0].price,25);assert.ok(s.products[0].checkedAt);
 assert.equal((await f.invoke('export')).ok,true);assert.equal(JSON.parse(await fs.readFile(path.join(f.root,'export.json'),'utf8')).products.length,1);
 await f.invoke('command',{type:'product.delete',id:s.products[0].id});assert.equal((await f.invoke('import')).ok,true);assert.equal((await f.invoke('init')).data.state.products.length,1);
});
test('damaged persisted state stops startup without overwriting user bytes',async()=>{
 const f=await fixture({corrupt:true});assert.equal(f.app.quitCalled,true);assert.equal(f.app.errorShown,true);assert.equal(await fs.readFile(path.join(f.root,'state.json'),'utf8'),'{broken');assert.equal(f.windows.length,0);
});
