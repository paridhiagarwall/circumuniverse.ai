import test from 'node:test';
import assert from 'node:assert/strict';
import { lifecycleReview } from './provider-lifecycle.js';
import { operate, main } from './provider-ops.js';
const id='12345678-1234-4234-8234-123456789abc';
const check=(ok,status=400)=>{if(!ok)throw Object.assign(Error('denied'),{status});};
const base={config:{available:true},body:{kind:'cancellation',intent:id,reason:'Review requested'},me:{id:7,org:8,role:'owner',kind:'supplier',status:'verified'},key:id,check,allow:ok=>check(ok,403),conflict:ok=>check(ok,409),one:async()=>null,rows:async()=>assert.fail('unexpected write'),event:async()=>assert.fail('unexpected event')};
test('lifecycle requests deny role spoofing, invalid fields and foreign resources',async()=>{
 await assert.rejects(lifecycleReview({...base,me:{...base.me,role:'sales'}}),{status:403});
 for(const body of [{...base.body,execute:true},{...base.body,kind:'refund'},{...base.body,payment:'pay_fake'}])
  await assert.rejects(lifecycleReview({...base,body}),{status:400});
 await assert.rejects(lifecycleReview({...base,key:undefined}),{status:400});
 await assert.rejects(lifecycleReview(base),{status:404});
 await assert.rejects(lifecycleReview({...base,action:'provider_review_decide',body:{id,note:'Review'},me:base.me}),{status:403});
});
test('same-key review replay compares all immutable request fields',async()=>{
 const prior={id,intent:id,kind:'cancellation',payment_id:null,reason:base.body.reason};
 assert.equal((await lifecycleReview({...base,one:async()=>prior})).replayed,true);
 await assert.rejects(lifecycleReview({...base,one:async()=>({...prior,reason:'Other'})}),{status:409});
});
test('operator tools refuse disabled/production modes and incomplete arguments before connecting',async()=>{
 const pool={connect:async()=>assert.fail('connection')};
 for(const env of [{},{NODE_ENV:'production',GROWTH_PAYMENT_MODE:'provider_fixture'},{NODE_ENV:'test',GROWTH_PAYMENT_MODE:'razorpay_test'}])
  await assert.rejects(operate(pool,{operation:'inspect',env}));
 await assert.rejects(main({env:{NODE_ENV:'test',GROWTH_PAYMENT_MODE:'provider_fixture',PGUSER:'growth_runtime'},argv:['inspect']}));
 await assert.rejects(operate(pool,{operation:'retry_event',target:'fake',env:{NODE_ENV:'test',GROWTH_PAYMENT_MODE:'provider_fixture'}}),{code:'operator_input'});
});
