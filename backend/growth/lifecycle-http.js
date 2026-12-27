import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID,randomBytes,createHash } from 'node:crypto';
import pg from 'pg';
import { operate } from './provider-ops.js';
if(process.env.NODE_ENV!=='test'||process.env.GROWTH_PAYMENT_MODE!=='provider_fixture'||!process.env.PGHOST?.startsWith('/tmp/')||process.env.PGDATABASE!=='growth')throw Error('Private lifecycle fixture required');
const url=process.env.GROWTH_URL;
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('Loopback required');
const admin=new pg.Pool({options:'-c search_path=growth'}),payments=new pg.Pool({user:'growth_payments',options:'-c search_path=growth'});
const one=async(sql,...args)=>(await admin.query(sql,args)).rows[0];
async function actor(role='owner'){
 const org=await one("insert into organizations(name,city,kind,status) values($1,'Pune',$2,'verified') returning id",randomUUID(),role==='admin'?'platform':'supplier');
 const member=await one("insert into members(email,hash,org,role) values($1,'disabled',$2,$3) returning id",randomUUID()+'@example.test',org.id,role);
 const token=randomBytes(32).toString('hex'),digest=createHash('sha256').update(token).digest('hex');
 await admin.query('insert into sessions(digest,member) values($1,$2)',[digest,member.id]);
 const api=async(action,body,status=200,key)=>{
  const r=await fetch(url+'/v1/'+action,{method:body?'POST':'GET',headers:{cookie:'cu='+token,'X-Workspace':'growth','Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify(body)});
  const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;
 };
 return{org:org.id,id:member.id,api};
}
test('lifecycle reviews are owned, replay-safe, audited and financially inert',async()=>{
 try{
  const owner=await actor(),foreign=await actor(),operator=await actor('admin');
  const intent=randomUUID(),payment='pay_'+randomBytes(12).toString('hex');
  await admin.query("insert into provider_intents(id,org,plan,client_key,provider_plan_id,state,provider_id) values($1,$2,'Pro',$3,'plan_fixturePro','ready',$4)",[intent,owner.org,randomUUID(),'sub_'+intent.replaceAll('-','')]);
  await admin.query("insert into provider_settlements(payment_id,intent,amountminor,currency,period_end) values($1,$2,149900,'INR',now()+interval '30 days')",[payment,intent]);
  const snapshot=await one('select plan,ends,revision from organizations where id=$1',owner.org);
  const body={kind:'cancellation',intent,reason:'Please review my options'},key=randomUUID();
  await foreign.api('provider_review_request',body,404,randomUUID());
  await owner.api('provider_review_request',{...body,execute:true},400,randomUUID());
  const request=await owner.api('provider_review_request',body,200,key);
  assert.equal((await owner.api('provider_review_request',body,200,key)).id,request.id);
  await owner.api('provider_review_request',{...body,reason:'Changed'},409,key);
  await owner.api('provider_review_request',body,409,randomUUID());
  await owner.api('provider_review_decide',{id:request.id,note:'Reviewed'},403);
  await owner.api('provider_review_request',{kind:'refund',intent,payment:'pay_foreign',reason:'Review'},404,randomUUID());
  await owner.api('provider_review_request',{kind:'refund',intent,payment,reason:'Review this payment'},200,randomUUID());
  assert.equal((await foreign.api('state')).checkout.requests.length,0);
  const pending=(await operator.api('state')).checkout.requests;
  assert.ok(pending.some(r=>r.id===request.id));
  await operator.api('provider_review_decide',{id:request.id,note:'Policy undecided; no action executed'});
  assert.equal((await operator.api('provider_review_decide',{id:request.id,note:'Policy undecided; no action executed'})).replayed,true);
  await operator.api('provider_review_decide',{id:request.id,note:'Another note'},409);
  assert.equal((await owner.api('state')).checkout.requests.find(r=>r.id===request.id).state,'reviewed');
  const oldPending=randomUUID();
  await admin.query("insert into provider_reviews(id,org,intent,requester,client_key,kind,reason,created) values($1,$2,$3,$4,$5,'cancellation','Older pending request',now()-interval '1 day')",[oldPending,owner.org,intent,owner.id,randomUUID()]);
  for(let n=0;n<30;n++) await admin.query("insert into provider_reviews(id,org,intent,requester,client_key,kind,reason,state,reviewer,review_note,reviewed) values($1,$2,$3,$4,$5,'cancellation','Completed request','reviewed',$6,'Reviewed only',now())",[randomUUID(),owner.org,intent,owner.id,randomUUID(),operator.id]);
  const queue=(await operator.api('state')).checkout.requests;
  assert.ok(queue.some(r=>r.id===oldPending));
  assert.ok(queue.every(r=>r.state==='pending'));
  await owner.api('provider_cancel',{intent},404);
  await owner.api('provider_refund',{payment},404);
  assert.deepEqual(await one('select plan,ends,revision from organizations where id=$1',owner.org),snapshot);
  const ops=await actor(), uncertain=randomUUID(),providerId='sub_'+uncertain.replaceAll('-','');
  await admin.query("insert into provider_intents(id,org,plan,client_key,provider_plan_id,state) values($1,$2,'Pro',$3,'plan_fixturePro','uncertain')",[uncertain,ops.org,randomUUID()]);
  const source={id:providerId,notes:{intent:uncertain},plan_id:'plan_fixturePro',status:'active'};
  const client={fetchTestSubscription:async()=>source};
  const options={operation:'bind_intent',target:uncertain,providerId,operator:'fixture-reviewer',reason:'Verified provider record',client,env:process.env};
  await assert.rejects(operate(payments,{...options,client:{fetchTestSubscription:async()=>({...source,notes:{intent:randomUUID()}})}}),{code:'binding_rejected'});
  assert.equal((await operate(payments,options)).ok,true);
  await assert.rejects(operate(payments,options),{code:'binding_rejected'});
  assert.equal((await one('select plan from organizations where id=$1',ops.org)).plan,'Free');
  const event='event_'+randomBytes(8).toString('hex'),hash=randomBytes(32).toString('hex');
  await admin.query("insert into provider_events(id,body_hash,event,subscription_id,created_at,state,attempts) values($1,$2,'subscription.pending',$3,now(),'failed',5)",[event,hash,providerId]);
  await operate(payments,{operation:'retry_event',target:event,operator:'fixture-reviewer',reason:'Connectivity restored',env:process.env});
  for(let n=0;n<30;n++){if((await one('select state from provider_events where id=$1',event)).state==='ignored')break;await new Promise(r=>setTimeout(r,100));}
  assert.equal((await one('select state from provider_events where id=$1',event)).state,'ignored');
  assert.equal((await one('select body_hash from provider_events where id=$1',event)).body_hash,hash);
  await assert.rejects(operate(payments,{operation:'retry_event',target:event,operator:'fixture-reviewer',reason:'Duplicate',env:process.env}),{code:'event_retry_rejected'});
  assert.equal((await one('select count(*)::int n from provider_operations where target in ($1,$2)',uncertain,event)).n,2);
  const report=await operate(payments,{operation:'inspect',env:process.env});assert.ok(Array.isArray(report.events));
  await assert.rejects(payments.query('delete from provider_operations'),{code:'42501'});
  assert.equal((await one('select plan from organizations where id=$1',ops.org)).plan,'Free');
 }finally{await Promise.all([admin.end(),payments.end()]);}
});
