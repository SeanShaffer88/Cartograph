const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('shop',Object.freeze({
  call:(action,payload)=>ipcRenderer.invoke('shop',action,payload),
  onEvent:callback=>{const fn=(_e,event)=>callback(event);ipcRenderer.on('shop:event',fn);return()=>ipcRenderer.removeListener('shop:event',fn);}
}));
