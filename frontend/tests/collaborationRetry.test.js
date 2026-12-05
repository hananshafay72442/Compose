import test from 'node:test';
import assert from 'node:assert/strict';
import {retryCollaborationTicket} from '../src/features/collaboration/collaborationRetry.js';
const transport=()=>Object.assign(new Error('Offline'),{code:'network_error'});
test('initial connection retries transient failures and returns the recovered ticket',async()=>{
 const controller=new AbortController(),waits=[];let calls=0;
 const ticket=await retryCollaborationTicket(async()=>{if(++calls<4)throw transport();return {token:'test'};},{signal:controller.signal,sleep:async ms=>waits.push(ms)});
 assert.deepEqual(ticket,{token:'test'});assert.deepEqual(waits,[1000,2000,4000]);
});
test('permission and missing-document errors are never retried',async()=>{
 for(const status of [400,401,403,404]){
  let calls=0;
  await assert.rejects(retryCollaborationTicket(async()=>{calls++;throw Object.assign(new Error('Denied'),{status});},{signal:new AbortController().signal,sleep:async()=>assert.fail('Unexpected retry')}),{status});
  assert.equal(calls,1);
 }
});
test('navigation cancels pending retries and discards late tickets',async()=>{
 const c=new AbortController();let calls=0;
 await assert.rejects(retryCollaborationTicket(async()=>{calls++;throw transport();},{signal:c.signal,sleep:async()=>c.abort()}),{name:'AbortError'});
 assert.equal(calls,1);
 const d=new AbortController();
 await assert.rejects(retryCollaborationTicket(async()=>{d.abort();return {token:'late'};},{signal:d.signal}),{name:'AbortError'});
});
test('rate limiting and repeated server failures use capped backoff',async()=>{
 let calls=0;const waits=[];
 await retryCollaborationTicket(async()=>{calls++;if(calls<=7)throw Object.assign(new Error('Unavailable'),{status:calls===1?429:503});return {};},{signal:new AbortController().signal,sleep:async ms=>waits.push(ms)});
 assert.deepEqual(waits,[10000,2000,4000,8000,10000,10000,10000]);
});
