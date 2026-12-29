// Same requirements as e2e.js. Claude and the page database are stand-ins here.
const {chromium}=require('playwright'),a=require('assert/strict');
const mock=()=>{const doc=()=>({set:async()=>{},delete:async()=>{}}),db={doc,collection:()=>({doc,onSnapshot:f=>{setTimeout(()=>f({docs:[],metadata:{fromCache:false}}),20)}})};
 const ai=async()=>({text:'x'});ai.limits=async()=>({images:{maxCount:5,maxInputBytes:2e7,mediaTypes:['image/png','image/jpeg']}});
 ai.json=async(p,o)=>{window.sent={p,n:o.images.length,t:o.images[0].type};if(window.mode=='hang')return new Promise((_,j)=>o.signal.addEventListener('abort',()=>j({code:'cancelled'})));if(window.mode)throw{code:window.mode};
  return window.notChart?{chart:false}:{chart:true,sym:'XAUUSD',timeframe:'M5',side:'short',entry:2650.5,stop:2654.5,target:2638.5,exit:2641,summary:'Price swept the London high, failed to hold above it and sold off. The entry came after the rejection. <img src=x onerror="window.pwn=1">',checks:[{k:'context',v:'good',why:'Lower highs were in place before the entry.'},{k:'entry',v:'good',why:'You waited for the candle to close back under the high.'},{k:'stop',v:'mixed',why:'It sits right at the high, where a second sweep would reach it.'},{k:'management',v:'unclear',why:'The exit reason is not marked.'}],good:['Entry followed a clear rejection.'],improve:['The exit came before the target with no sign of a reversal.'],suggestions:['Test a stop a little above the sweep high over your last 20 gold shorts.','Write the reason next to each early exit.'],unsure:['Volume is not shown.']}};
 window.claude={use:async n=>({db,user:{id:async()=>'u1',profiles:async()=>({})},sample:ai}[n]??null)}};
const chart=()=>{const c=document.createElement('canvas');c.width=1100;c.height=620;const x=c.getContext('2d');x.fillStyle='#10141c';x.fillRect(0,0,1100,620);let v=250;for(let i=0;i<70;i++){const o=v;v+=i<24?-5+(i*7%6):4-(i*5%7)*.2+(i%4-1.5)*6;x.fillStyle=v<o?'#3ba776':'#d5544b';x.fillRect(20+i*14,Math.min(o,v),9,Math.abs(v-o)+2);x.fillRect(24+i*14,Math.min(o,v)-9,1.5,Math.abs(v-o)+18)}return c.toDataURL('image/png').split(',')[1]};
(async()=>{const b=await chromium.launch(),err=[],[s1,s2,s3]=process.argv.slice(2);
const c=await b.newContext({viewport:{width:1500,height:950}});c.setDefaultTimeout(6000);await c.addInitScript(mock);const p=await c.newPage();p.on('pageerror',e=>{err.push(e.stack);console.error('page error',e.stack)});await p.goto('http://localhost:8123/#review');await p.waitForSelector('.rev .tall');
const f={name:'x.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(chart),'base64')},R=()=>p.evaluate(()=>Object.values(D.reviews)),click=async s=>p.click(s);
a.ok(await p.isDisabled('[data-a=revRun]'));
// drop, add another, remove, paste
await p.evaluate(b64=>{const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),d=new DataTransfer;d.items.add(new File([u],'a.png',{type:'image/png'}));document.querySelector('.rev').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:d}));window.dt=d},f.buffer.toString('base64'));await p.waitForSelector('.rev img');
await p.evaluate(()=>document.body.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt})));await p.waitForFunction(()=>document.querySelectorAll('.rev img').length==2);
await p.setInputFiles('#revf',[f,f,f]);await p.waitForFunction(()=>document.querySelectorAll('.rev img').length==4);a.match(await p.textContent('.rev .warn'),/Up to 4/);
for(let i=0;i<3;i++)await click('[data-a=revDrop] >> nth=0');
await p.fill('#revn','Sweep of the London high');if(s1)await p.screenshot({path:s1});
// failures keep the picture and the note
for(const[m,t]of[['rate_limited',/Too many/],['not_granted',/permission/],['invalid_json',/incomplete/],['weird',/did not finish/]]){await p.evaluate(m=>window.mode=m,m);await click('[data-a=revRun]');await p.waitForSelector('.rev .warn');a.match(await p.textContent('.rev .warn'),t);a.equal(await p.inputValue('#revn'),'Sweep of the London high')}
await p.evaluate(()=>window.mode='hang');await click('[data-a=revRun]');await click('[data-a=revStop]');await p.waitForSelector('[data-a=revRun]:enabled');a.equal(await p.locator('.rev .warn').count(),0);
await p.evaluate(()=>{window.mode='';window.notChart=1});await click('[data-a=revRun]');await p.waitForSelector('.rev .warn');a.match(await p.textContent('.rev .warn'),/No price chart/);a.equal((await R()).length,0);
// good answer
await p.evaluate(()=>window.notChart=0);await click('[data-a=revRun]');await p.waitForSelector('.revc');a.match(await p.textContent('#main'),/3\.00R[\s\S]*swept the London high/);const sent=await p.evaluate(()=>sent);a.equal(sent.n,1);a.match(sent.p,/Sweep of the London high/);a.match(sent.p,/"logged_trade":null/);
a.ok(await p.isVisible('#demo'),'sample journal stays');a.equal((await R()).length,1);if(s2)await p.screenshot({path:s2,fullPage:true});
// into the journal
await click('[data-d^="trade:rev:"]');a.equal(await p.inputValue('#f-entry'),'2650.5');a.equal(await p.inputValue('#f-side'),'short');await p.fill('#f-size','1');await click('dialog footer .pri');await p.waitForSelector('dialog',{state:'hidden'});
const t=await p.evaluate(()=>Object.values(D.trades));a.equal(t.length,1);a.equal(t[0].shots.length,1);a.equal((await R())[0].trade,t[0].id);
await p.evaluate(id=>location.hash='#journal-'+id,t[0].id);await click('[data-d^="review-"]');await p.waitForSelector('.revc');a.ok(await p.isVisible('text=Open trade'));
// linked trade is sent; plan mode; review of a review survives reload
await click('.head [data-d=review]');await p.waitForSelector('.revl .card');await p.selectOption('#revt',t[0].id);await p.setInputFiles('#revf',f);await p.waitForSelector('.rev img');await click('[data-a=revRun]');await p.waitForSelector('.revc');a.match(await p.evaluate(()=>window.sent.p),/"logged_trade":\{.*"sym":"XAUUSD"/);
await click('[data-a=askDel]');await click('dialog .pri');await p.waitForSelector('.revl .card');a.equal((await R()).length,1);
await click('[data-d=plan][data-a=revMode]');a.equal(await p.locator('#revt').count(),0);await p.waitForTimeout(200);
await p.setViewportSize({width:390,height:844});await click('.revl .card');await p.waitForSelector('.revc');a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.waitForTimeout(3500);if(s3)await p.screenshot({path:s3,fullPage:true});
a.equal(await p.evaluate(()=>window.pwn),undefined);
// outside Claude
const q=await(await b.newContext()).newPage();await q.goto('http://localhost:8123/#review');await q.waitForSelector('.head');a.match(await q.textContent('#main'),/open in Claude/);
a.deepEqual(err,[]);console.log('review ok');await b.close()})().catch(e=>{console.error(e.stack);process.exit(1)});
