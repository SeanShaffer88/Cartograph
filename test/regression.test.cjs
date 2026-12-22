const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {initialState,reduce,validateState}=require('../src/core.cjs');
const extraction=fs.readFileSync(path.join(__dirname,'../src/extract.js'),'utf8');
function productState(){return reduce(initialState(),{type:'product.save',product:{name:'Headphones',url:'https://www.bestbuy.com/site/headphones/123.p',collectionId:'inbox',price:100,target:80,shipping:0,tax:0,variant:'Black',seller:'Best Buy',notes:''}}).state;}
function check(s,price,extra={}){return reduce(s,{type:'price.result',id:s.products[0].id,price,currency:'USD',expectedRevision:s.products[0].revision,...extra});}
function edit(s,overrides){return reduce(s,{type:'product.save',product:{...s.products[0],...overrides}}).state;}
function extract(products){
  const document={title:'Product page',body:{innerText:''},querySelectorAll:()=>products.map(value=>({textContent:JSON.stringify(value)})),querySelector:()=>null};
  return vm.runInNewContext(extraction,{document,location:{href:'https://www.bestbuy.com/site/headphones/123.p'}});
}
function schema(offers){return {'@type':'Product',name:'Headphones',offers};}

test('stale in-flight prices cannot overwrite an edited product',()=>{
  const before=productState();const revision=before.products[0].revision;const edited=edit(before,{notes:'New choice'});const snapshot=structuredClone(edited);
  assert.throws(()=>check(edited,50,{expectedRevision:revision}),/changed during/);assert.deepEqual(edited,snapshot);
});
test('stale failure results cannot annotate a newly edited product',()=>{
  const before=productState();const revision=before.products[0].revision;const edited=edit(before,{url:'https://www.target.com/p/new-headphones'});
  assert.throws(()=>check(edited,undefined,{expectedRevision:revision,error:'Old request timed out'}),/changed during/);assert.equal(edited.products[0].checkError,null);
});
test('current-revision results continue to update successfully',()=>{
  const s=productState();const next=check(s,75).state;assert.equal(next.products[0].price,75);assert.equal(next.alerts.length,1);assert.ok(next.products[0].checkedAt);
});
test('URL, seller and variant edits each reset identity-specific price history and alerts',()=>{
  for(const change of [{url:'https://www.target.com/p/new-headphones'},{seller:'Different seller'},{variant:'Silver'}]){
    let s=check(productState(),75).state;assert.equal(s.alerts.length,1);s=edit(s,change);const p=s.products[0];
    assert.equal(p.checkedAt,null);assert.equal(p.checkError,null);assert.equal(p.alerted,false);assert.equal(s.alerts.length,0);assert.equal(p.history.length,1);assert.equal(p.history[0].source,'manual');
  }
});
test('manually editing a price removes the stale last-verified timestamp',()=>{
  let s=check(productState(),90).state;assert.ok(s.products[0].checkedAt);s=edit(s,{price:85});assert.equal(s.products[0].checkedAt,null);assert.equal(s.products[0].history.at(-1).source,'manual');
});
test('nonidentity metadata edits preserve verified history and last-checked time',()=>{
  let s=check(productState(),90).state;const before=structuredClone(s.products[0]);s=edit(s,{notes:'Need to check comfort'});assert.deepEqual(s.products[0].history,before.history);assert.equal(s.products[0].checkedAt,before.checkedAt);assert.ok(s.products[0].revision>before.revision);
});
test('blank, missing, boolean and string price results never become zero-dollar alerts',()=>{
  for(const price of [null,undefined,'',' ',false,true,'50',NaN,Infinity])assert.throws(()=>check(productState(),price),/valid price/);
});
test('an explicit numeric zero-dollar offer remains representable',()=>{
  const s=check(productState(),0).state;assert.equal(s.products[0].price,0);assert.equal(s.alerts[0].price,0);
});
test('import validation rejects malformed alerts and orphan product references',()=>{
  for(const overrides of [{name:{}},{at:'bad-date'},{read:'yes'},{price:null},{target:'80'},{productId:'missing'}]){
    const s=check(productState(),75).state;Object.assign(s.alerts[0],overrides);assert.throws(()=>validateState(s));
  }
});
test('import validation rejects structured text payloads and invalid product revisions',()=>{
  for(const overrides of [{name:{}},{notes:[]},{variant:1},{seller:null},{revision:0},{revision:1.5},{createdAt:'bad-date'}]){
    const s=productState();Object.assign(s.products[0],overrides);assert.throws(()=>validateState(s));
  }
});
test('multiple structured products are rejected rather than selecting the first',()=>{
  const p=extract([schema({price:99,priceCurrency:'USD'}),schema({price:5,priceCurrency:'USD'})]);assert.equal(p.price,null);assert.match(p.error,/Multiple products/);
});
test('multiple seller offers are rejected rather than selecting the first',()=>{
  const p=extract([schema([{price:99,priceCurrency:'USD'},{price:5,priceCurrency:'USD'}])]);assert.equal(p.price,null);assert.match(p.error,/Multiple offers/);
});
test('blank and malformed structured prices cannot masquerade as free products',()=>{
  for(const price of ['', '   ', null, false, 'not a price']){
    const p=extract([schema({price,priceCurrency:'USD'})]);assert.equal(p.price,null);assert.ok(p.error);
  }
});
