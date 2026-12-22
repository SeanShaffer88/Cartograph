const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=fs.readFileSync(require('node:path').join(__dirname,'../src/extract.js'),'utf8');
function extract(data,{title='Headphones',body='',meta={}}={}) {
  const document={title,body:{innerText:body},querySelectorAll:selector=>selector==='script[type="application/ld+json"]'?data.map(value=>({textContent:typeof value==='string'?value:JSON.stringify(value)})):[],querySelector:selector=>selector==='h1'?{textContent:title}:meta[selector]===undefined?null:{content:meta[selector]}};
  return vm.runInNewContext(script,{document,location:{href:'https://www.bestbuy.com/site/headphones'}});
}
test('extracts explicit USD offers and seller identity from JSON-LD',()=>{
  const p=extract([{'@type':'Product',name:'Headphones',sku:'ABC',offers:{'@type':'Offer',price:'149.99',priceCurrency:'USD',seller:{name:'Best Buy'}}}]);
  assert.equal(p.price,149.99);assert.equal(p.currency,'USD');assert.equal(p.name,'Headphones');assert.equal(p.seller,'Best Buy');assert.equal(p.variant,'ABC');assert.equal(p.error,null);
});
test('reads graph-wrapped Product data',()=>{
  const p=extract([{'@graph':[{'@type':'Product',name:'Keyboard',offers:{price:42,priceCurrency:'USD'}}]}]);assert.equal(p.price,42);assert.equal(p.name,'Keyboard');
});
test('recognizes human verification and never extracts a fake blocked-page price',()=>{
  const p=extract([],{title:'Robot Check',body:'Verify you are human'});assert.match(p.error,/human check/);assert.equal(p.price,undefined);
});
test('malformed and missing structured data produce a manual-entry fallback',()=>{
  const p=extract(['{invalid json']);assert.equal(p.price,null);assert.match(p.error,/manually/);
});
test('foreign currencies are not eligible for USD price checks',()=>{
  const p=extract([{'@type':'Product',name:'Keyboard',offers:{price:42,priceCurrency:'EUR'}}]);assert.notEqual(p.currency,'USD');assert.ok(p.error);
});
