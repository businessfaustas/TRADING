// Run: python3 -m http.server 8123, then node tests/e2e.js (needs Playwright with Chromium)
const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs');
const TMP=fs.mkdtempSync(require('os').tmpdir()+'/tide-'),PNG=TMP+'/a.png';fs.writeFileSync(PNG,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64'));
const URL_='http://localhost:8123/',X='<img src=x onerror="window.pwn=1">';
const mock=()=>{const K='mockdb',load=()=>JSON.parse(localStorage[K]||'{}'),subs=[];const save=d=>localStorage[K]=JSON.stringify(d);
 const snap=(p,c)=>({docs:Object.entries(load()).filter(([k])=>k.startsWith(p+'/')&&!k.slice(p.length+1).includes('/')).map(([k,v])=>({id:k.slice(p.length+1),data:()=>Object.freeze(v)})),metadata:{fromCache:!!c}});
 const fire=p=>subs.filter(s=>p.startsWith(s.p+'/')).forEach(s=>s.f(snap(s.p)));
 const doc=p=>({set:async v=>{await new Promise(r=>setTimeout(r,20));if(window.failing)throw{code:'unavailable'};const d=load();d[p]=v;save(d);fire(p)},delete:async()=>{const d=load();delete d[p];save(d);fire(p)}});
 const db={doc,collection:p=>{if(p.split('/').length%2==0)throw TypeError('parity '+p);return{doc:i=>doc(p+'/'+i),onSnapshot:f=>{subs.push({p,f});setTimeout(()=>f({docs:[],metadata:{fromCache:true}}),5);setTimeout(()=>f(snap(p)),window.slow||60)}}}};
 window.claude={use:async n=>({db,user:{id:async()=>'u1',profiles:async()=>({})},downloads:{save:async r=>{window.saved=r}},assets:null,sample:async(m,o)=>{window.asked=m;o.onText({text:'**Cut** '+'<img src=x onerror="window.pwn=1">'});return{text:'**Cut** the losers. <img src=x onerror="window.pwn=1">'}}}[n]??null)}};
(async()=>{const b=await chromium.launch();const errs=[];
const flow=async cloud=>{const c=await b.newContext({viewport:{width:1500,height:950},acceptDownloads:true});if(cloud)await c.addInitScript(mock);const p=await c.newPage();p.on('pageerror',e=>errs.push(e.stack));
 const open=async h=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(150)},T=()=>p.evaluate(()=>Object.values(D.trades));
 await p.goto(URL_);await p.waitForSelector('.huge');assert.ok(await p.isVisible('#demo'));
 await p.click('#demo button');await p.click('dialog .pri');await p.waitForTimeout(200);assert.ok(!await p.isVisible('#demo'));
 for(const n of['Leader','Copy 1']){await open('#propfirm');await p.click('#main [data-d=account]');await p.click('dialog [data-d="account:+funded"]');await p.fill('#f-name',n+X);await p.fill('#f-start','25000');await p.fill('#f-group','S');await p.fill('#f-r_maxDD','1000');if(n=='Leader')await p.check('[name=leader]');await p.click('dialog footer .pri');await p.waitForTimeout(100)}
 await open('#journal');await p.click('#main .pri');await p.fill('#f-sym','mnqh7');await p.selectOption('#f-side','short');await p.fill('#f-size','6');await p.fill('#f-open','2026-12-22T10:30');await p.fill('#f-close','2026-12-22T10:46');await p.fill('#f-entry','27933.75');await p.fill('#f-exit','27872');await p.fill('#f-stop','27946.25');await p.fill('#f-fees','6');await p.fill('#f-notes',X);
 assert.match(await p.textContent('#calc'),/\+\$735\.00.*4\.90R/);await p.setInputFiles('#tf',PNG);await p.click('dialog footer .pri');await p.waitForTimeout(500);
 let t=await T();assert.equal(t.length,2);assert.equal(t[0].sym,'MNQ');assert.equal(t[0].group,t[1].group);assert.equal(t[0].shots.length,1);
 await p.click('#main [data-d=quick]');await p.fill('#ql','NQ long -120');await p.click('dialog footer .pri');assert.equal((await T()).length,4);
 // import twice
 const csv='symbol,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp\n'+Array.from({length:30},(_,i)=>`MNQH7,1,2790${i%9},27950,$${i%3?'50.00':'(80.00)'},12/${String(1+i%20).padStart(2,'0')}/2026 10:20:${String(i).padStart(2,'0')},12/${String(1+i%20).padStart(2,'0')}/2026 10:30:05`).join('\n');fs.writeFileSync(TMP+'/t'+!!cloud+'.csv',csv);
 for(let i=0;i<2;i++){await open('#journal');await p.click('#top [data-d=wallet]');await p.click('dialog [data-d=csv]');await p.setInputFiles('#csvf',TMP+'/t'+!!cloud+'.csv');await p.waitForSelector('#m-sym');if(i==0){assert.match(await p.textContent('#wb'),/30 new trades/);await p.click('[data-a=impGo]');await p.waitForTimeout(300)}else{assert.match(await p.textContent('#wb'),/0 new trades, 30 already/);await p.click('dialog [data-a=close]')}}
 t=await T();assert.equal(t.length,34);assert.equal(t.filter(x=>x.pnl==-80).length,10);
 // trade page: plan, emotion, notes, bars, drawing
 const id=t.find(x=>x.group).id;await open('#journal-'+id);await p.click('[data-a=plan] >> nth=0');await p.click('[data-d$="|pos|Calm"]');await p.fill('#tn','Waited '+X);
 const bars='time,open,high,low,close,volume\n'+Array.from({length:60},(_,i)=>{const d=new Date(new Date('2026-12-22T10:10').getTime()+i*6e4);const v=27935-i;return[d.toISOString(),v,v+3,v-3,v-1,100].join(',')}).join('\n');fs.writeFileSync(TMP+'/b'+!!cloud+'.csv',bars);await p.setInputFiles('#bars',TMP+'/b'+!!cloud+'.csv');await p.waitForSelector('.price svg');
 await p.click('[data-a=tool][data-d=line]');await p.waitForTimeout(250);const bx=await p.locator('.price').first().boundingBox();await p.mouse.move(bx.x+80,bx.y+80);await p.mouse.down();await p.mouse.move(bx.x+260,bx.y+160);await p.mouse.up();await p.waitForTimeout(100);
 let q=(await T()).find(x=>x.id==id);assert.equal(q.plan,'yes');assert.deepEqual(q.pos,['Calm']);assert.match(q.notes,/^Waited/);assert.equal(q.draws.length,1);
 // payout, note, board, plan, checklist
 await open('#propfirm');await p.click('.ax [data-d^=payout]');await p.fill('#f-amt','300');await p.click('dialog footer .pri');assert.match(await p.textContent('.ax'),/\$300/);
 await open('#study');await p.click('[data-a=newNote] >> nth=0');await p.fill('#nt','My note');await p.fill('#nb','# Head\n- item '+X);await p.click('[data-a=edit][data-d="0"]');assert.match(await p.textContent('.note'),/My note[\s\S]*Head/);
 await p.click('[data-d=boards]');await p.click('[data-a=newBoard] >> nth=0');await p.click('[data-a=addCard]');await p.keyboard.type('hello');await p.waitForTimeout(700);const g=await p.locator('.grip').boundingBox();await p.mouse.move(g.x+20,g.y+10);await p.mouse.down();await p.mouse.move(g.x+220,g.y+110);await p.mouse.up();
 const card=await p.evaluate(()=>Object.values(D.boards)[0].cards[0]);assert.equal(card.t,'hello');assert.ok(card.x>10);
 await p.click('#ck0');await p.click('#right [data-d=plan]');await p.fill('#f-plan','Only A setups');await p.click('dialog footer .pri');assert.match(await p.textContent('#right'),/Only A setups[\s\S]*1\/4/);
 // share card
 await open('#journal-'+id);await p.click('.head [data-a=share]');await p.waitForTimeout(200);for(const s of['bg:tide','f:story','mode:r'])await p.click(`[data-a=shs][data-d="${s}"]`);
 if(cloud){await p.click('[data-a=shPng]');await p.waitForFunction(()=>window.saved);assert.match(await p.evaluate(()=>saved.filename),/\.png$/)}else{const[d]=await Promise.all([p.waitForEvent('download'),p.click('[data-a=shPng]')]);assert.ok(fs.statSync(await d.path()).size>9000);
  await p.click('[data-a=shVid]');await p.waitForSelector('[data-a=shVidSave]',{timeout:9000});assert.ok(await p.evaluate(()=>S.vid.b.size)>5000)}
 await p.click('dialog [data-a=close]');
 for(const h of['analytics','strategy','showcase','links','coach','community','themes'])await open('#'+h);await open('#analytics');await p.click('[data-a=mc]');assert.match(await p.textContent('#main'),/Typical result/);
 await open('#community');await p.fill('#pt','Hi '+X);await p.click('.askbox .pri');await p.waitForTimeout(200);assert.match(await p.textContent('.post'),/Hi <img/);
 if(cloud){await open('#coach');await p.fill('#msg','why?');await p.keyboard.press('Enter');await p.waitForTimeout(200);assert.match(await p.textContent('.msg.assistant'),/Cut the losers/);assert.match(await p.evaluate(()=>asked[0].content),/drawdownRoom/)}
 // delete, then reload and compare
 await open('#journal-'+(await T()).find(x=>x.src).id);await p.click('.head [data-a=askDel]');await p.click('dialog footer .pri');await p.waitForTimeout(100);await open('#themes');await p.click('[data-d="theme:midnight"]');
 await p.waitForTimeout(700);const before=(await T()).map(x=>JSON.stringify(x)).sort();assert.equal(before.length,33);
 if(cloud){assert.equal(await p.textContent('#sync'),'Synced');await p.evaluate(()=>new Promise(r=>{const q=indexedDB.deleteDatabase('tidemark');idb.close();q.onsuccess=r}));}
 await p.reload();await p.waitForTimeout(700);assert.deepEqual((await T()).map(x=>JSON.stringify(Object.fromEntries(Object.entries(x)))).sort(),before);assert.equal(await p.evaluate(()=>document.body.dataset.t),'midnight');
 if(cloud){ // offline write is kept and retried
  await p.evaluate(()=>{window.failing=true;saveTrades([{sym:'ES',side:'long',size:1,pnl:10,open:'2026-12-23T10:00',close:'',acct:''}])});await p.waitForTimeout(300);assert.equal(await p.textContent('#sync'),'Waiting to sync');await p.reload();await p.waitForTimeout(700);assert.equal((await T()).length,34);assert.equal(await p.evaluate(()=>Object.keys(JSON.parse(localStorage.mockdb)).filter(k=>k.includes('/trades/')).length),34)}
 assert.equal(await p.evaluate(()=>window.pwn),undefined);await c.close();console.log(cloud?'cloud':'local','ok')};
const r=await Promise.allSettled([flow(false),flow(true)]);r.forEach(x=>x.reason&&console.log(x.reason.message.slice(0,900),(x.reason.stack||'').split('\n').filter(l=>/e2e.js/.test(l)).slice(0,2).join('\n')));console.log(errs.length?errs.slice(0,3).join('\n'):'no page errors');await b.close();process.exit(errs.length||r.some(x=>x.reason)?1:0)})();
