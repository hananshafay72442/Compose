import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const worker = readFileSync(new URL('../public/notifications-sw.js', import.meta.url), 'utf8');
const template = readFileSync(new URL('../src/pages/errors/offline.html', import.meta.url), 'utf8');
const html = '<html><meta name="compose-offline" content="v1">Compose offline</html>';
function harness() {
  const listeners = new Map(), stores = new Map(), requests=[];
  let network = async () => new Response(html, {headers:{'Content-Type':'text/html'}});
  let skipped=false, claimed=false;
  const caches = {
    async open(name) {
      if(!stores.has(name))stores.set(name,new Map());
      const store=stores.get(name);
      return {put:async (key,response)=>store.set(key,response.clone()),match:async key=>store.get(key)?.clone()};
    },
    keys:async()=>[...stores.keys()],
    delete:async key=>stores.delete(key)
  };
  const self={location:{origin:'https://createcompose.com'},navigator:{},registration:{},
    addEventListener:(name,listener)=>listeners.set(name,listener),
    skipWaiting:async()=>{skipped=true;},clients:{claim:async()=>{claimed=true;}}};
  vm.runInNewContext(worker,{self,caches,URL,Response,fetch:(...args)=>{requests.push(args);return network(...args);},Map,Promise});
  const event=(name)=>{let promise;listeners.get(name)({waitUntil:p=>{promise=p;}});return promise;};
  function navigate(path, options={}) {
    let response;
    listeners.get('fetch')({request:{url:'https://createcompose.com'+path,method:'GET',mode:'navigate',...options},respondWith:p=>{response=p;}});
    return response;
  }
  return {event,navigate,stores,requests,setNetwork:fn=>{network=fn;},skipped:()=>skipped,claimed:()=>claimed,listeners};
}
test('only public fallback is precached, existing push listeners survive',async()=>{
  const h=harness();
  h.stores.set('compose-offline-v0',new Map());h.stores.set('other-cache',new Map());
  await h.event('install');assert.equal(h.skipped(),true);
  assert.deepEqual([...h.stores.get('compose-offline-v1').keys()],['/offline.html']);
  assert.equal(h.requests[0][1].credentials,'omit');
  await h.event('activate');assert.equal(h.claimed(),true);
  assert.equal(h.stores.has('compose-offline-v0'),false);assert.equal(h.stores.has('other-cache'),true);
  assert.ok(h.listeners.has('push')&&h.listeners.has('notificationclick'));
});
test('network-first navigation returns original successful and HTTP error responses; offline uses public page',async()=>{
  const h=harness();await h.event('install');
  h.setNetwork(async()=>new Response('private content',{status:200}));
  assert.equal(await (await h.navigate('/dashboard/rooms/abc?document=42')).text(),'private content');
  assert.deepEqual([...h.stores.get('compose-offline-v1').keys()],['/offline.html']);
  h.setNetwork(async()=>new Response('Not found',{status:404}));
  assert.equal((await h.navigate('/missing')).status,404);
  h.setNetwork(async()=>{throw Error('Disconnected');});
  const response=await h.navigate('/dashboard/rooms/abc?document=42');
  assert.equal(response.status,503);assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
  assert.equal(await response.text(),html);
  h.setNetwork(async()=>new Response('Gateway unavailable',{status:502}));
  assert.equal(await (await h.navigate('/dashboard')).text(),html);
});
test('non-navigation, API, OAuth callback and download requests are not intercepted',()=>{
  const h=harness();
  for(const path of ['/api/auth/google/callback','/internal/data','/assets/bundle.js','/socket.io','/collab','/download.pdf'])assert.equal(h.navigate(path),undefined);
  assert.equal(h.navigate('/dashboard',{method:'POST'}),undefined);
  assert.equal(h.navigate('/dashboard',{mode:'cors'}),undefined);
  assert.equal(h.navigate('/dashboard',{url:'https://example.com/'}),undefined);
});
test('an accidental app-shell response cannot populate the offline cache',async()=>{
  const h=harness();h.setNetwork(async()=>new Response('<html>Private dashboard</html>',{headers:{'Content-Type':'text/html'}}));
  await assert.rejects(h.event('install'),/Invalid offline page/);
  assert.equal(h.skipped(),false);assert.equal(h.stores.size,0);
});
test('fallback template has retry, no external dependencies and version marker',()=>{
  assert.match(template,/name="compose-offline" content="v1"/);
  assert.match(template,/id="retry"/);
  assert.match(template,/location\.reload\(\)/);
  assert.doesNotMatch(template,/<(?:script|img|link)\b[^>]*\b(?:src|href)=/i);
});
