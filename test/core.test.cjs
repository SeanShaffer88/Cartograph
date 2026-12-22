const test = require('node:test');
const assert = require('node:assert/strict');
const {shoppingURL, amount, initialState, validateState, reduce, totals} = require('../src/core.cjs');

function saved(overrides = {}, state = initialState()) {
  const command = {type:'product.save', product:{name:'Test headphones',url:'https://www.bestbuy.com/site/headphones/123.p',collectionId:'inbox',price:100,target:80,shipping:5,tax:8,variant:'Black',seller:'Best Buy',...overrides}};
  return reduce(state,command).state;
}
function checked(state, price, extra = {}) {
  return reduce(state,{type:'price.result',id:state.products[0].id,currency:'USD',price,...extra});
}

test('store URL policy accepts secure official hosts and subdomains',()=>{
  for(const url of ['https://amazon.com/dp/ABC','https://www.walmart.com/ip/123','https://www.target.com/p/123','https://www.bestbuy.com/site/test'])assert.equal(shoppingURL(url),url);
});
test('store URL policy rejects schemes, lookalikes, credentials and alternate ports',()=>{
  for(const url of ['http://amazon.com','javascript:alert(1)','file:///tmp/test','https://amazon.com.evil.example','https://evilamazon.com','https://amazon.com@evil.example','https://user:secret@amazon.com','https://amazon.com:444','https://127.0.0.1','https://amazon.com\\@evil.example']) {
    if(url==='https://amazon.com\\@evil.example')continue; // WHATWG parses this as the official host and a path.
    assert.throws(()=>shoppingURL(url),undefined,url);
  }
});
test('amounts round cents and reject negative, nonfinite and oversized input',()=>{
  assert.equal(amount(12.345),12.35);assert.equal(amount('9.99'),9.99);
  for(const value of [-1,Infinity,NaN,100000001,'abc'])assert.throws(()=>amount(value));
  for(const value of [null,undefined,''])assert.equal(amount(value,true),null);
});
test('reducers do not mutate their input snapshots',()=>{
  const original=initialState();const before=structuredClone(original);const next=saved({},original);
  assert.deepEqual(original,before);assert.equal(original.products.length,0);assert.equal(next.products.length,1);
  const copy=structuredClone(next);checked(next,80);assert.deepEqual(next,copy);
});
test('invalid collection references and URLs cannot create products',()=>{
  assert.throws(()=>saved({collectionId:'missing'}));assert.throws(()=>saved({url:'https://evil.example'}));assert.throws(()=>saved({name:'  '}));
});
test('collections can be created and edited without changing IDs',()=>{
  const s=reduce(initialState(),{type:'collection.save',name:'Desk',budget:500}).state;
  const c=s.collections[1];const edited=reduce(s,{type:'collection.save',id:c.id,name:'Office',budget:750}).state;
  assert.equal(edited.collections.length,2);assert.deepEqual(edited.collections[1],{id:c.id,name:'Office',budget:750});
});
test('budget totals separate planned and purchased landed costs and flag unknown prices',()=>{
  let s=saved();s=saved({name:'Desk',price:200,shipping:0,tax:20,status:'purchased'},s);s=saved({name:'Unknown',price:null,shipping:0,tax:0},s);
  assert.deepEqual(totals(s,'inbox'),{planned:113,spent:220,unknown:1});
});
test('manual price changes append manual history and metadata edits do not',()=>{
  let s=saved();const p=s.products[0];assert.equal(p.history.length,1);assert.equal(p.history[0].source,'manual');
  s=saved({...p,notes:'Compare comfort'},s);assert.equal(s.products[0].history.length,1);
  s=saved({...s.products[0],price:90},s);assert.equal(s.products[0].history.length,2);assert.equal(s.products[0].history[1].price,90);
});
test('price alerts emit once below target, rearm above it and fire on next crossing',()=>{
  let s=saved();let r=checked(s,80);assert.equal(r.result.price,80);s=r.state;
  r=checked(s,70);assert.equal(r.result,undefined);assert.equal(r.state.alerts.length,1);s=r.state;
  r=checked(s,90);assert.equal(r.state.products[0].alerted,false);s=r.state;
  r=checked(s,79);assert.equal(r.state.alerts.length,2);assert.equal(r.result.price,79);
});
test('failed checks retain last known price, history and successful check timestamp',()=>{
  let s=checked(saved(),95).state;const p=structuredClone(s.products[0]);
  s=checked(s,undefined,{error:'Store requires human verification'}).state;
  assert.equal(s.products[0].price,p.price);assert.deepEqual(s.products[0].history,p.history);assert.equal(s.products[0].checkedAt,p.checkedAt);assert.match(s.products[0].checkError,/human/);
});
test('non-USD price results are rejected without mutating saved state',()=>{
  const s=saved();const copy=structuredClone(s);assert.throws(()=>checked(s,70,{currency:'EUR'}));assert.deepEqual(s,copy);
});
test('unknown products and commands reject explicitly',()=>{
  assert.throws(()=>reduce(initialState(),{type:'price.result',id:'missing',currency:'USD',price:1}));assert.throws(()=>reduce(initialState(),{type:'unknown'}));
});
test('deleting a product removes its notifications',()=>{
  let s=checked(saved(),75).state;s=reduce(s,{type:'product.delete',id:s.products[0].id}).state;
  assert.equal(s.products.length,0);assert.equal(s.alerts.length,0);
});
test('marking notifications read preserves their price details',()=>{
  const s=checked(saved(),75).state;const next=reduce(s,{type:'alerts.read'}).state;
  assert.equal(next.alerts[0].read,true);assert.equal(next.alerts[0].price,75);assert.equal(s.alerts[0].read,false);
});
test('history is bounded to the most recent 180 observations',()=>{
  let s=saved();for(let i=0;i<190;i++)s=checked(s,100+i).state;
  assert.equal(s.products[0].history.length,180);assert.equal(s.products[0].history.at(-1).price,289);
});
test('state validation rejects corrupted schema, duplicate IDs and bad timestamps',()=>{
  assert.throws(()=>validateState({schema:99}));const duplicate=initialState();duplicate.collections.push({...duplicate.collections[0]});assert.throws(()=>validateState(duplicate));
  const bad=saved();bad.products[0].history[0].at='not-a-date';assert.throws(()=>validateState(bad));
});
test('auto checks require an explicit true setting',()=>{
  let s=reduce(initialState(),{type:'settings.save',autoCheck:'yes'}).state;assert.equal(s.settings.autoCheck,false);
  s=reduce(s,{type:'settings.save',autoCheck:true}).state;assert.equal(s.settings.autoCheck,true);
});
