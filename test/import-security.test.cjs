const {test}=require('node:test');
const assert=require('node:assert/strict');
const {initialState,validateState,amount}=require('../src/core.cjs');
test('imported identifiers cannot inject HTML attributes into collection controls',()=>{
 for(const id of ['bad" autofocus onfocus="x','<img>','space id','../escape','']){
  const state=initialState();state.collections[0].id=id;assert.throws(()=>validateState(state));
 }
});
test('required financial amounts reject coercible booleans, null and blank text',()=>{
 for(const value of [true,false,null,undefined,'','   ',{}])assert.throws(()=>amount(value));
 assert.equal(amount('   ',true),null);assert.equal(amount(0),0);
});
