// Run against CARTOGRAPH_PACKAGED_EXE from a fresh ZIP extraction, or set CARTOGRAPH_ELECTRON for the source checkout.
// Synthetic retailer pages validate mechanics, not live retailer compatibility.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const os=require('node:os');
const {_electron}=require(process.env.CARTOGRAPH_PLAYWRIGHT||'playwright');
test('native desktop: collections, capture, comparisons, budgets, alerts and persistence',async()=>{
 const packaged=process.env.CARTOGRAPH_PACKAGED_EXE;
 const root=path.resolve(__dirname,'..');
 const data=packaged?path.join(path.dirname(packaged),'data'):await fs.mkdtemp(path.join(os.tmpdir(),'cartograph-desktop-'));
 const screenshot=process.env.CARTOGRAPH_SCREENSHOT||path.join(root,'..','cartograph-desktop.png');
 const env={...process.env};
 if(packaged){
  await assert.rejects(fs.access(data),{code:'ENOENT'},'The preview must be tested from a fresh extraction.');
  delete env.CARTOGRAPH_DATA_DIR;
 }else env.CARTOGRAPH_DATA_DIR=data;
 const errors=[];let electron,page;
 const launch=async()=>{
  electron=await _electron.launch({executablePath:packaged||process.env.CARTOGRAPH_ELECTRON,args:packaged?[]:[root],env});
  page=await electron.firstWindow();
  page.on('pageerror',e=>errors.push(e.message));
  await page.getByRole('heading',{name:'Good finds. Better decisions.'}).waitFor();
 };
 try{
 await launch();
 const call=(action,payload)=>page.evaluate(async({action,payload})=>window.shop.call(action,payload),{action,payload});
 // No web requests escape: replace the retailer protocol in both isolated sessions.
 await electron.evaluate(({session})=>{
  const fixture=request=>{
   const {hostname,pathname}=new URL(request.url);
   const lamp=hostname==='www.target.com'&&pathname==='/p/fixture-lamp';
   if(!lamp&&hostname!=='www.bestbuy.com')return new Response('Unknown fixture',{status:404});
   const name=lamp?'Desk lamp':'Fixture headphones';
   const product={'@type':'Product',name,sku:lamp?'fixture-lamp':'fixture-black',offers:{'@type':'Offer',price:lamp?'45.00':'79.99',priceCurrency:'USD',seller:{name:'Fixture seller'}}};
   const html=`<!doctype html><title>${name}</title><h1>${name}</h1><script type="application/ld+json">${JSON.stringify(product)}</script>`;
   return new Response(html,{headers:{'content-type':'text/html'}});
  };
  for(const partition of ['persist:shopping','price-check'])session.fromPartition(partition).protocol.handle('https',fixture);
 });
 await page.locator('#add-collection').click();await page.locator('#collection-form input[name="name"]').fill('Desk refresh');await page.locator('#collection-form input[name="budget"]').fill('250');await page.locator('#collection-form .primary').click();
 await page.getByRole('button',{name:/Desk refresh/}).click();
 await page.locator('#add-product').click();const form=page.locator('#product-form');await form.locator('[name="name"]').fill('Desk lamp');await form.locator('[name="url"]').fill('https://www.target.com/p/fixture-lamp');await form.locator('[name="price"]').fill('45');await form.locator('[name="shipping"]').fill('5');await form.locator('[name="tax"]').fill('4');await form.locator('[name="target"]').fill('40');await form.locator('.primary').click();
 await page.getByRole('heading',{name:'Desk lamp',exact:true}).waitFor();
 assert.match(await page.locator('#content').innerText(),/\$54\.00/);
 await page.locator('[data-compare]').check();await page.getByRole('button',{name:/Shopping tabs/}).click();await page.locator('[data-store="bestbuy"]').click();
 await page.locator('#capture-product').waitFor();await page.waitForFunction(()=>document.querySelector('.tab-title')?.textContent.includes('Fixture headphones'));
 await page.locator('#capture-product').click();await form.locator('[name="name"]').waitFor();assert.equal(await form.locator('[name="name"]').inputValue(),'Fixture headphones');assert.equal(await form.locator('[name="price"]').inputValue(),'79.99');await form.locator('[name="target"]').fill('90');await form.locator('[name="collectionId"]').selectOption({label:'Desk refresh'});await form.locator('.primary').click();
 await page.getByRole('button',{name:/Desk refresh/}).click();await page.locator('[data-compare]').first().check();await page.locator('.nav[data-page="compare"]').click();assert.equal(await page.locator('.compare-product').count(),2);assert.match(await page.locator('.comparison').innerText(),/Fixture seller/);
 await page.locator('.nav[data-page="budgets"]').click();assert.match(await page.locator('#content').innerText(),/\$133\.99/);
 await page.locator('.nav[data-page="alerts"]').click();await page.locator('#check-prices').click();await page.waitForFunction(()=>document.querySelector('#check-prices')?.textContent.includes('Check prices now'));
 const snapshot=(await call('init')).data.state;assert.equal(snapshot.alerts.length,1);assert.equal(snapshot.alerts[0].price,79.99);assert.equal(snapshot.products.find(p=>p.name==='Desk lamp').price,45);assert.equal(snapshot.products.find(p=>p.name==='Fixture headphones').price,79.99);
 // Retailer pages have no privileged bridge.
 const remoteCount=await electron.evaluate(({webContents})=>webContents.getAllWebContents().filter(w=>w.getURL().startsWith('https://')).length);assert.equal(remoteCount,1);
 assert.equal((await call('tab.open',{url:'https://evil.example'})).ok,false);
 const current=await electron.evaluate(async({webContents})=>{const wc=webContents.getAllWebContents().find(w=>w.getURL().startsWith('https://'));return wc.executeJavaScript('typeof window.shop');});assert.equal(current,'undefined');
 // Rendered product text is escaped, not executed.
 const malicious={name:'<img src=x onerror=alert(1)>',url:'https://www.amazon.com/dp/test',collectionId:snapshot.collections[0].id,price:'0',target:'',shipping:'0',tax:'0',variant:'',seller:'',notes:'',status:'planned'};assert.equal((await call('command',{type:'product.save',product:malicious})).ok,true);await page.locator('.nav[data-page="overview"]').click();assert.equal(await page.locator('.product-card img').count(),0);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:screenshot,fullPage:true});
 await electron.close();electron=null;await launch();assert.match(await page.locator('#content').innerText(),/Fixture headphones/);const after=(await call('init')).data.state;assert.equal(after.products.length,3);assert.equal(after.collections.length,2);
 assert.deepEqual(JSON.parse(await fs.readFile(path.join(data,'state.json'),'utf8')).products,after.products);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({packaged:Boolean(packaged),products:after.products.length,collections:after.collections.length,alerts:after.alerts.length,rendererErrors:errors.length}));
 }catch(error){
  if(page&&!page.isClosed())await page.screenshot({path:screenshot.replace(/\.png$/i,'-failure.png'),fullPage:true,timeout:3000}).catch(()=>{});
  throw error;
 }finally{if(electron)await electron.close();}
});
