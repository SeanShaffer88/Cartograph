const {app,BrowserWindow,WebContentsView,ipcMain,session,Notification,dialog}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {STORES,shoppingURL,initialState,validateState,reduce}=require('./core.cjs');
// Keep all state next to the app, never in the registry or a shared browser profile.
const root=path.resolve(process.env.CARTOGRAPH_DATA_DIR||path.join(app.isPackaged?path.dirname(process.execPath):path.resolve(__dirname,'..'),'data'));
try {
  require('node:fs').mkdirSync(path.join(root,'browser'),{recursive:true});
  app.setPath('userData',root);
  app.setPath('sessionData',path.join(root,'browser'));
}catch(error){dialog.showErrorBox('Cartograph storage unavailable','Choose a writable app folder. '+error.message);app.exit(1);}
app.setAppUserModelId('Cartograph.Shopping');
let win,state,extractSource,writeQueue=Promise.resolve(),busy=false,autoTimer,shuttingDown=false,quitReady=false;
const tabs=new Map();let active=null;let bounds={x:256,y:154,width:900,height:600};let browserVisible=false;
const uiURL=pathToFileURL(path.join(__dirname,'index.html')).href;
function emit(type,data) {if(win&&!win.isDestroyed())win.webContents.send('shop:event',{type,data});}
async function log(message) {try{const file=path.join(root,'run.log');const stat=await fs.stat(file).catch(()=>null);if(stat?.size>1024*1024)await fs.rename(file,path.join(root,'run.previous.log'));await fs.appendFile(file,`${new Date().toISOString()} ${String(message).replace(/https?:\/\/\S+/g,'[URL]').slice(0,1000)}\n`);}catch{}}
async function persist(next) {
  const temp=path.join(root,'state.tmp');
  await fs.writeFile(temp,JSON.stringify(next,null,2),{mode:0o600});
  try {await fs.copyFile(path.join(root,'state.json'),path.join(root,'state.backup.json'));}catch(e){if(e.code!=='ENOENT')throw e;}
  await fs.rename(temp,path.join(root,'state.json'));
}
function transact(command) {
  const task=writeQueue.then(async()=>{const change=reduce(state,command);await persist(change.state);state=change.state;emit('state',state);return change.result;});
  writeQueue=task.catch(()=>{});return task;
}
function safeNavigation(url) {try{return shoppingURL(url);}catch{return null;}}
function secureContents(wc) {
  wc.setWindowOpenHandler(({url})=>{try{const allowed=safeNavigation(url);if(allowed)openTab(allowed);else emit('notice','This destination is outside the supported stores.');}catch(e){emit('notice',e.message);}return {action:'deny'};});
  const guard=(e,url)=>{if(!safeNavigation(url)){e.preventDefault();emit('notice','This destination is outside the supported stores. Checkout redirects may require your regular browser.');}};
  wc.on('will-navigate',guard);wc.on('will-redirect',guard);
}
function tabList(){return [...tabs.values()].map(t=>({id:t.id,title:t.title,url:t.url,loading:t.loading,error:t.error,active:t.id===active}));}
function updateTabs(){emit('tabs',tabList());}
function layout(){for(const t of tabs.values()) {t.view.setVisible(browserVisible&&t.id===active);if(t.id===active)t.view.setBounds(bounds);}}
function openTab(url) {
  url=shoppingURL(url);if(tabs.size>=10)throw Error('Close a tab before opening another (maximum 10).');
  const id=require('node:crypto').randomUUID();const view=new WebContentsView({webPreferences:{partition:'persist:shopping',sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,allowRunningInsecureContent:false}});
  const tab={id,view,url,title:new URL(url).hostname,loading:true,error:null};tabs.set(id,tab);active=id;win.contentView.addChildView(view);secureContents(view.webContents);
  view.webContents.on('page-title-updated',(_e,title)=>{tab.title=title.slice(0,90);updateTabs();});
  view.webContents.on('did-start-loading',()=>{tab.loading=true;tab.error=null;updateTabs();});
  view.webContents.on('did-stop-loading',()=>{tab.loading=false;tab.url=view.webContents.getURL()||tab.url;updateTabs();});
  view.webContents.on('did-navigate',(_e,url)=>{tab.url=url;updateTabs();});
  view.webContents.on('did-fail-load',(_e,code,_desc,_url,isMain)=>{if(isMain&&code!==-3){tab.error='This store could not load. Try reloading or another store.';tab.loading=false;updateTabs();}});
  view.webContents.on('render-process-gone',()=>{tab.error='The store tab stopped. Close and reopen it.';updateTabs();});
  view.webContents.loadURL(url).catch(()=>{});layout();updateTabs();return id;
}
function closeTab(id) {const t=tabs.get(id);if(!t)return;win.contentView.removeChildView(t.view);t.view.webContents.close();tabs.delete(id);if(active===id)active=[...tabs.keys()].at(-1)||null;layout();updateTabs();}
async function capture() {const t=tabs.get(active);if(!t)throw Error('Open a product in a shopping tab first.');let timeout;try{const value=await Promise.race([t.view.webContents.executeJavaScript(extractSource),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('The page is not responding. Try reloading it.')),10000);})]);value.url=shoppingURL(t.view.webContents.getURL());return value;}finally{clearTimeout(timeout);}}
async function checkProduct(p) {
  // Fetch only the user's saved retailer URL in an isolated, temporary renderer.
  const check=new BrowserWindow({show:false,width:1100,height:800,webPreferences:{partition:'price-check',sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}});
  secureContents(check.webContents);
  check.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  let timeout;
  try {
    const result=await Promise.race([(async()=>{await check.loadURL(shoppingURL(p.url));return check.webContents.executeJavaScript(extractSource);})(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('The store did not respond within 25 seconds.')),25000);})]);
    if(result.error||result.price===null||result.currency!=='USD')throw Error(result.error||'No verified price found.');
    if(p.variant&&result.variant!==p.variant)throw Error('The page model does not match your saved variant. Verify this price manually.');
    if(p.seller&&result.seller!==p.seller)throw Error('The page seller does not match your saved seller. Verify this price manually.');
    const alert=await transact({type:'price.result',id:p.id,expectedRevision:p.revision,price:result.price,currency:result.currency});
    if(alert&&Notification.isSupported())new Notification({title:'Cartograph · Target price reached',body:`${p.name}: $${result.price.toFixed(2)}`}).show();
  }catch(error){if(state.products.some(current=>current.id===p.id&&current.revision===p.revision)){try{await transact({type:'price.result',id:p.id,expectedRevision:p.revision,error:error.message});}catch{}}await log('Price check failed: '+error.message);}
  finally {clearTimeout(timeout);if(!check.isDestroyed())check.destroy();}
}
async function checkPrices(id) {
  if(busy)throw Error('A price check is already running.');
  busy=true;emit('checking',true);
  try {const products=state.products.filter(p=>(!id||p.id===id)&&p.status==='planned'&&p.target!==null);for(const p of products){if(shuttingDown)break;await checkProduct(p);}}finally{busy=false;emit('checking',false);}
}
function schedule() {clearTimeout(autoTimer);if(!state.settings.autoCheck||shuttingDown)return;autoTimer=setTimeout(async()=>{try{await checkPrices();}catch(e){await log(e.message);}schedule();},60*60*1000);autoTimer.unref();}
async function action(name,payload) {
  switch(name){
    case 'init':return {state,stores:STORES,tabs:tabList(),dataPath:root};
    case 'command':{const result=await transact(payload);if(payload.type==='settings.save')schedule();return result;}
    case 'tab.open':return openTab(payload.url);
    case 'tab.select':if(!tabs.has(payload.id))throw Error('Tab no longer exists.');active=payload.id;layout();updateTabs();return;
    case 'tab.close':closeTab(payload.id);return;
    case 'tab.navigate':{const t=tabs.get(active);if(!t)throw Error('Open a tab first.');await t.view.webContents.loadURL(shoppingURL(payload.url));return;}
    case 'tab.back':{const wc=tabs.get(active)?.view.webContents;if(wc?.navigationHistory.canGoBack())wc.navigationHistory.goBack();return;}
    case 'tab.forward':{const wc=tabs.get(active)?.view.webContents;if(wc?.navigationHistory.canGoForward())wc.navigationHistory.goForward();return;}
    case 'tab.reload':tabs.get(active)?.view.webContents.reload();return;
    case 'browser.layout':{
      browserVisible=payload.visible===true;
      const content=win.getContentBounds();const x=Math.max(0,Math.min(content.width,Math.round(Number(payload.x)||0)));const y=Math.max(0,Math.min(content.height,Math.round(Number(payload.y)||0)));
      bounds={x,y,width:Math.max(0,Math.min(content.width-x,Math.round(Number(payload.width)||0))),height:Math.max(0,Math.min(content.height-y,Math.round(Number(payload.height)||0)))};layout();return;
    }
    case 'capture':return capture();
    case 'check':await checkPrices(payload?.id);return;
    case 'export':{
      const result=await dialog.showSaveDialog(win,{defaultPath:'Cartograph-backup.json',filters:[{name:'Cartograph backup',extensions:['json']}]});
      if(!result.canceled){await fs.writeFile(result.filePath,JSON.stringify(state,null,2));return true;}return false;
    }
    case 'import':{
      const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Cartograph backup',extensions:['json']}]});if(result.canceled)return false;
      const file=result.filePaths[0];if((await fs.stat(file)).size>10*1024*1024)throw Error('Backup is too large.');
      const data=validateState(JSON.parse(await fs.readFile(file,'utf8')));
      const confirm=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Replace my data'],defaultId:0,cancelId:0,message:'Replace your collections, products and alerts?',detail:'Your current state will be kept in state.backup.json.'});if(confirm.response!==1)return false;
      const task=writeQueue.then(async()=>{await persist(data);state=data;schedule();emit('state',state);});writeQueue=task.catch(()=>{});await task;return true;
    }
    default:throw Error('Unsupported action.');
  }
}
if(!app.requestSingleInstanceLock()){app.quit();}else{
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
  app.whenReady().then(async()=>{
    await fs.mkdir(root,{recursive:true});extractSource=await fs.readFile(path.join(__dirname,'extract.js'),'utf8');
    try{state=validateState(JSON.parse(await fs.readFile(path.join(root,'state.json'),'utf8')));}catch(e){
      if(e.code==='ENOENT')state=initialState();else {await log('State load failed. Stopped to preserve data.');dialog.showErrorBox('Cartograph could not read your saved data','Your data has not been overwritten. Restore data/state.backup.json or move the damaged state.json aside before restarting.');app.quit();return;}
    }
    for(const partition of ['persist:shopping','price-check']){
      const ses=session.fromPartition(partition);ses.setPermissionRequestHandler((_wc,_p,cb)=>cb(false));ses.setPermissionCheckHandler(()=>false);
      ses.on('will-download',(e)=>{e.preventDefault();emit('notice','Downloads are disabled in this first version.');});
    }
    win=new BrowserWindow({width:1440,height:960,minWidth:1080,minHeight:720,backgroundColor:'#f6f7f9',title:'Cartograph',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}});
    win.on('closed',()=>{shuttingDown=true;app.quit();});
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
    ipcMain.handle('shop',async(event,name,payload)=>{
      if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==uiURL)return {ok:false,error:'Untrusted request.'};
      try{return {ok:true,data:await action(name,payload)};}catch(error){await log(`${name}: ${error.message}`);return {ok:false,error:error.message};}
    });
    win.webContents.on('render-process-gone',async()=>{await log('Interactive interface stopped unexpectedly.');dialog.showErrorBox('Cartograph stopped','Restart the app. Saved data remains on disk. See data/run.log for details.');});
    await win.loadURL(uiURL);schedule();await log('Cartograph started');
  }).catch(async e=>{await log(e.message);dialog.showErrorBox('Cartograph could not start',e.message);app.quit();});
  app.on('before-quit',event=>{shuttingDown=true;clearTimeout(autoTimer);if(!quitReady){event.preventDefault();writeQueue.finally(()=>{quitReady=true;app.quit();});}});
  app.on('window-all-closed',()=>app.quit());
}
