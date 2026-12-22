const {randomUUID} = require('node:crypto');
const STORES = Object.freeze([
  {id:'amazon',name:'Amazon',host:'amazon.com',url:'https://www.amazon.com',search:'https://www.amazon.com/s?k=',color:'#f5a623'},
  {id:'walmart',name:'Walmart',host:'walmart.com',url:'https://www.walmart.com',search:'https://www.walmart.com/search?q=',color:'#2373d9'},
  {id:'target',name:'Target',host:'target.com',url:'https://www.target.com',search:'https://www.target.com/s?searchTerm=',color:'#cc3434'},
  {id:'bestbuy',name:'Best Buy',host:'bestbuy.com',url:'https://www.bestbuy.com',search:'https://www.bestbuy.com/site/searchpage.jsp?st=',color:'#b49c00'}
]);
function shoppingURL(value) {
  if(typeof value !== 'string' || value.length>4096) throw Error('Enter a valid store URL.');
  const url=new URL(value);
  if(url.protocol!=='https:' || url.username || url.password || (url.port && url.port!=='443')) throw Error('Only secure store URLs are supported.');
  if(!STORES.some(s=>url.hostname===s.host || url.hostname.endsWith('.'+s.host))) throw Error('Choose Amazon, Walmart, Target or Best Buy.');
  return url.href;
}
function amount(value, optional=false) {
  if(optional && (value===null || value===undefined || typeof value==='string'&&!value.trim())) return null;
  if(!['number','string'].includes(typeof value)||typeof value==='string'&&!value.trim())throw Error('Enter a valid numeric amount.');
  const n=Number(value);
  if(!Number.isFinite(n) || n<0 || n>1e8) throw Error('Enter an amount between 0 and 100,000,000.');
  return Math.round((n+Number.EPSILON)*100)/100;
}
function plain(value,max=500) {return String(value??'').trim().slice(0,max);}
function initialState() {return {schema:1,collections:[{id:'inbox',name:'My wishlist',budget:1000}],products:[],alerts:[],settings:{autoCheck:false},updatedAt:new Date().toISOString()};}
function validateState(s) {
  if(!s || s.schema!==1 || !Array.isArray(s.collections) || !Array.isArray(s.products) || !Array.isArray(s.alerts)) throw Error('Unsupported or damaged data file.');
  if(!s.collections.length || s.collections.length>200 || s.products.length>10000 || s.alerts.length>20000) throw Error('Data limits exceeded.');
  const ids=new Set();
  const string=(value,max,required=false)=>typeof value==='string'&&value.length<=max&&(!required||value.trim().length>0);
  const identifier=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
  const date=value=>value===null||typeof value==='string'&&Number.isFinite(Date.parse(value));
  for(const c of s.collections) {if(!identifier(c.id)||ids.has(c.id)||!string(c.name,80,true))throw Error('Invalid collection.'); ids.add(c.id); c.budget=amount(c.budget);}
  const products=new Set();
  for(const p of s.products) {
    if(!identifier(p.id)||products.has(p.id)||!ids.has(p.collectionId)||!string(p.name,200,true)||!string(p.variant,200)||!string(p.seller,120)||!string(p.notes,2000))throw Error('Invalid product.');
    if(!date(p.createdAt)||!p.createdAt||!date(p.checkedAt)||!date(p.attemptedAt??null))throw Error('Invalid product timestamp.');
    if(p.checkError!==null&&!string(p.checkError,300))throw Error('Invalid check error.');
    products.add(p.id); p.url=shoppingURL(p.url);p.price=amount(p.price,true);p.target=amount(p.target,true);p.shipping=amount(p.shipping??0);p.tax=amount(p.tax??0);
    if(p.currency!=='USD') throw Error('Only USD comparisons are supported in this version.');
    if(!['planned','purchased'].includes(p.status))throw Error('Invalid purchase status.');
    if(!Array.isArray(p.history)||p.history.length>180)throw Error('Invalid price history.');
    for(const h of p.history) {if(h.price===null||h.price===''||!['manual','store'].includes(h.source))throw Error('Invalid price history.');h.price=amount(h.price);if(!Number.isFinite(Date.parse(h.at)))throw Error('Invalid price timestamp.');}
    if(p.revision===undefined)p.revision=1;
    if(!Number.isSafeInteger(p.revision)||p.revision<1)throw Error('Invalid product revision.');
  }
  const alerts=new Set();
  for(const a of s.alerts){if(!identifier(a.id)||alerts.has(a.id)||!products.has(a.productId)||!string(a.name,200,true)||!date(a.at)||!a.at||typeof a.read!=='boolean'||typeof a.price!=='number'||typeof a.target!=='number')throw Error('Invalid alert.');alerts.add(a.id);a.price=amount(a.price);a.target=amount(a.target);}
  s.settings={autoCheck:s.settings?.autoCheck===true};
  return s;
}
function reduce(state,command) {
  const s=structuredClone(state); const now=new Date().toISOString(); let result;
  switch(command.type) {
    case 'collection.save': {
      const name=plain(command.name,80);if(!name)throw Error('Give your collection a name.');
      const c={id:command.id||randomUUID(),name,budget:amount(command.budget)};
      const at=s.collections.findIndex(x=>x.id===c.id);if(at<0)s.collections.push(c);else s.collections[at]=c;break;
    }
    case 'product.save': {
      const d=command.product;if(!d)throw Error('Missing product.');
      const old=s.products.find(p=>p.id===d.id);const price=amount(d.price,true);
      const p={id:old?.id||randomUUID(),name:plain(d.name,200),url:shoppingURL(d.url),collectionId:d.collectionId,currency:'USD',price,target:amount(d.target,true),shipping:amount(d.shipping??0),tax:amount(d.tax??0),variant:plain(d.variant,200),seller:plain(d.seller,120),notes:plain(d.notes,2000),status:d.status==='purchased'?'purchased':'planned',createdAt:old?.createdAt||now,checkedAt:old?.checkedAt||null,checkError:old?.checkError||null,history:old?.history||[],alerted:old?.target===amount(d.target,true)?old?.alerted:false};
      const identityChanged=old&&(old.url!==p.url||old.variant!==p.variant||old.seller!==p.seller);
      if(identityChanged){p.history=[];p.checkedAt=null;p.checkError=null;p.alerted=false;s.alerts=s.alerts.filter(a=>a.productId!==p.id);}
      if(old&&old.price!==p.price){p.checkedAt=null;p.checkError=null;}
      p.revision=(old?.revision||0)+1;
      if(!p.name)throw Error('Give your product a name.');
      if(price!==null && (identityChanged||price!==old?.price)) {p.history.push({price,at:now,source:'manual'});p.history=p.history.slice(-180);}
      if(old)s.products[s.products.findIndex(x=>x.id===old.id)]=p;else s.products.push(p);result=p.id;break;
    }
    case 'product.delete':s.products=s.products.filter(p=>p.id!==command.id);s.alerts=s.alerts.filter(a=>a.productId!==command.id);break;
    case 'price.result': {
      const p=s.products.find(p=>p.id===command.id);if(!p)throw Error('Product no longer exists.');
      if(command.expectedRevision!==undefined&&command.expectedRevision!==p.revision)throw Error('Product changed during the check; result discarded.');
      if(command.error) {p.checkError=plain(command.error,300);p.attemptedAt=now;break;}
      if(command.currency!=='USD')throw Error('The store did not provide a verified USD price.');
      if(typeof command.price!=='number'||!Number.isFinite(command.price))throw Error('The store did not provide a valid price.');
      p.price=amount(command.price);p.checkedAt=now;p.attemptedAt=now;p.checkError=null;
      p.history.push({price:p.price,at:now,source:'store'});p.history=p.history.slice(-180);
      if(p.target!==null && p.price<=p.target && !p.alerted) {
        const a={id:randomUUID(),productId:p.id,name:p.name,price:p.price,target:p.target,at:now,read:false};s.alerts.unshift(a);p.alerted=true;result=a;
      } else if(p.target===null || p.price>p.target) p.alerted=false;
      s.alerts=s.alerts.slice(0,200);break;
    }
    case 'alerts.read':s.alerts.forEach(a=>a.read=true);break;
    case 'settings.save':s.settings={autoCheck:command.autoCheck===true};break;
    default:throw Error('Unknown command.');
  }
  s.updatedAt=now;validateState(s);return {state:s,result};
}
function totals(s,id) {
  const p=s.products.filter(p=>p.collectionId===id);const sum=status=>Math.round(p.filter(p=>p.status===status).reduce((a,p)=>a+(p.price??0)+p.shipping+p.tax,0)*100)/100;
  return {planned:sum('planned'),spent:sum('purchased'),unknown:p.filter(p=>p.price===null).length};
}
module.exports={STORES,shoppingURL,amount,initialState,validateState,reduce,totals};
