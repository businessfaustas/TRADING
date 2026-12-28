// Same requirements as e2e.js
const {chromium}=require('playwright'),a=require('assert/strict'),{html}=require('./mt5.test.js');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1300,height:900}}),err=[];p.on('pageerror',e=>err.push(e.stack));await p.goto('http://localhost:8123/');await p.waitForSelector('.huge');
const f={name:'ReportHistory.html',mimeType:'text/html',buffer:Buffer.concat([Buffer.from([255,254]),Buffer.from(html,'utf16le')])};
const up=async()=>{await p.click('#top [data-d=wallet]');await p.click('dialog .seg [data-d=csv]');await p.setInputFiles('#csvf',f);await p.waitForSelector('#m-shift')};
await up();a.match(await p.textContent('#wb'),/3 new trades[\s\S]*Matches the report/);await p.selectOption('#m-shift','1');if(process.argv[2])await p.screenshot({path:process.argv[2]});await p.click('[data-a=mtGo]');await p.waitForTimeout(300);
const s=await p.evaluate(()=>{const A=accts()[0],z=aState(A);return{n:rowsAll().length,bal:Math.round(z.bal*100)/100,start:A.start,adj:A.adj.length,firm:A.firm}});a.deepEqual(s,{n:3,bal:8559.1,start:10000,adj:1,firm:'Broker&Co'});
await up();a.match(await p.textContent('#wb'),/0 new trades, 3 already/);a.equal(await p.inputValue('#m-shift'),'1');await p.click('dialog [data-a=close]');
await p.evaluate(()=>{location.hash='#journal-m1234567-501'});await p.waitForSelector('#bars',{state:'attached'});
const bars='<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>\n'+Array.from({length:180},(_,i)=>{const v=1.049+i*.00002;return`2026.12.21\t${String(9+Math.floor(i/60)).padStart(2,'0')}:${String(i%60).padStart(2,'0')}:00\t${v.toFixed(5)}\t${(v+.0003).toFixed(5)}\t${(v-.0003).toFixed(5)}\t${(v+.0001).toFixed(5)}\t50\t0\t1`}).join('\n');
await p.setInputFiles('#bars',{name:'EURUSD_M1.csv',mimeType:'text/csv',buffer:Buffer.from(bars)});await p.waitForSelector('.price svg');a.match(await p.textContent('.price'),/1\.050/);if(process.argv[3])await p.screenshot({path:process.argv[3]});
a.deepEqual(err,[]);console.log('mt5 ok');await b.close()})().catch(e=>{console.error(e.stack);process.exit(1)});
