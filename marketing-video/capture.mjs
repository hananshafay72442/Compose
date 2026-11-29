import {chromium} from 'playwright';
import {readFile,mkdir} from 'node:fs/promises';
const root='http://127.0.0.1:5173';
async function waitFor(fn){for(let i=0;i<120;i++){try{const v=await fn();if(v)return v;}catch{}await new Promise(r=>setTimeout(r,1000));}throw Error('Demo server not ready');}
const demo=await waitFor(async()=>JSON.parse(await readFile('/tmp/compose-film.json','utf8')));
await waitFor(async()=>(await fetch(root+'/api/auth/csrf')).ok);
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const route='/dashboard/rooms/'+demo.room;
for(const [format,width,height] of [['landscape',1920,1080],['portrait',1080,1920]]){
 const dir='public/captures/'+format;await mkdir(dir,{recursive:true});
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
 await context.addCookies([{name:'session',value:demo.cookie,domain:'127.0.0.1',path:'/'}]);
 const page=await context.newPage();
 page.on('pageerror',e=>console.error('Page error',e.message));
 async function snap(id,path,expect){
   if(path)await page.goto(root+path,{waitUntil:'domcontentloaded'});
   if(expect){try{await page.getByText(expect,{exact:false}).first().waitFor({state:'visible',timeout:25000});}catch(e){await page.screenshot({path:dir+'/FAILED-'+id+'.png'});console.error('Capture failed:',id,(await page.locator('body').innerText()).slice(0,1500));throw e;}}
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(750);
   if(page.url().includes('/login'))throw Error('Demo session not authorized');
   if(await page.locator('vite-error-overlay').count())throw Error('Vite overlay: '+id);
   await page.screenshot({path:dir+'/'+id+'.png',animations:'disabled'});console.log('Captured',format,id);
 }
 await snap('dashboard','/dashboard','Prototype review');
 await snap('rooms','/dashboard/rooms','Atlas Studio');
 await snap('chat',route+'?view=chat&group='+demo.group,'research notes are ready');
 await snap('tasks',route+'?view=tasks','Build prototype');
 await snap('calendar',route+'?view=calendar',null);
 await page.goto(root+route+'?view=documents&document='+demo.document,{waitUntil:'domcontentloaded'});
 await page.getByText('Atlas project brief',{exact:true}).first().waitFor({timeout:25000});
 await page.getByRole('button',{name:'Edit',exact:true}).first().waitFor({timeout:20000}).catch(e=>console.warn('Editor not live; showing saved document only',e.message));
 await snap('documents',null,'Atlas project brief');
 // Second authorized user performs a genuine edit when collaboration is available.
 const peer=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
 await peer.addCookies([{name:'session',value:demo.second,domain:'127.0.0.1',path:'/'}]);
 const p=await peer.newPage();
 await p.goto(root+route+'?view=documents&document='+demo.document);
 try{
   await p.getByRole('button',{name:'Edit',exact:true}).first().click({timeout:15000});
   const field=p.getByRole('textbox',{name:'Block content'}).first();
   await field.fill('A better campus experience — reviewed');
   await page.getByText('A better campus experience — reviewed',{exact:true}).waitFor({timeout:15000});
 }catch(e){console.error('Live edit not verified',e.message);}
 await snap('documents-after',null,'Atlas project brief');await peer.close();
 await snap('visual-board',route+'?view=visual-board',null);
 // Capture the actual board after creating a connection through its authorized API.
 const csrf=await page.request.get(root+'/api/auth/csrf').then(r=>r.json());
 const workspace=await page.request.get(root+'/api/room/'+demo.room+'/workspace').then(r=>r.json());
 const response=await page.request.post(root+'/api/rooms/'+workspace.room.id+'/visual-board/threads',{headers:{'X-CSRFToken':csrf.csrf_token},data:{fromPinId:demo.pins[2],toPinId:demo.pins[3]}});
 if(!response.ok()&&response.status()!==409)console.error('Board connection not created',response.status());
 await snap('visual-board-after',route+'?view=visual-board',null);
 await snap('whiteboard',route+'?view=board',null);
 await snap('whiteboard-after',null,null);
 // Show the real library and its existing sharing control; no third-party video frames.
 await snap('video',route+'?view=videos','Watch, annotate, discuss.');
 await snap('video-after',null,'Watch, annotate, discuss.');
 await snap('library',route+'?view=library&folder='+demo.folder,'Interview findings');
 await snap('university','/dashboard/university','Moellim');
 await snap('pulse',route+'?view=pulse','Contribution Pulse');
 await snap('notifications','/dashboard/notifications','Notifications');
 await snap('violet','/dashboard','Prototype review');
 if(((await page.locator('html').getAttribute('data-palette'))||'violet')!=='violet')throw Error('Violet palette not active');
 // Actual toggle controls, not recolored screenshots.
 for(const [id,label] of [['cobalt','Cobalt'],['green','Green']]){
   const trigger=page.getByRole('button',{name:'Choose accent color'}).filter({visible:true}).first();
   if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click();
   await page.getByRole('button',{name:label,exact:true}).filter({visible:true}).first().click();
   await page.locator('body').click({position:{x:20,y:20},force:true});
   await page.mouse.move(20,20);await page.waitForTimeout(850);
   if((await page.locator('html').getAttribute('data-palette'))!==id)throw Error('Palette did not change: '+id);
   await snap(id,null,'Prototype review');
 }
 await page.getByRole('button',{name:'Dark mode'}).filter({visible:true}).first().click();await page.mouse.move(20,20);await page.waitForTimeout(750);
 if((await page.locator('html').getAttribute('data-theme'))!=='dark')throw Error('Dark theme did not activate');
 await snap('dark',null,'Prototype review');
 await context.close();
}
await browser.close();
