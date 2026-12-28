const t=require('node:test'),a=require('node:assert/strict'),{execFileSync:x}=require('child_process'),fs=require('fs'),os=require('os');
const C=require('../js/core.js');Object.assign(global,C);const M=require('../js/mt5.js');
const td=(r,h)=>'<tr>'+r.map((c,i)=>(h&&i==4?'<td class="hidden" colspan="8"></td>':'')+`<td>${c}</td>`).join('')+'</tr>';
const P=[['2026.12.21 10:00:05','501','EURUSD','buy','0.50','1.05000','1.04800','1.05500','2026.12.21 11:30:00','1.05200','-3.50','0.00','100.00'],['2026.12.22 09:00:00','502','XAUUSD.m','sell','0.10','2 650.00','2 645.00','','2026.12.22 09:40:00','2 640.00','0.00','-1.20','100.00'],['2026.12.23 09:00:00','503','USDJPY','buy','1.00','155.000','154.800','','2026.12.23 09:40:00','154.800','-7.00','0.00','-1 129.20']];
const O=[['2026.12.21 10:00:05','601','EURUSD','buy','0.50 / 0.50','market','1.048','1.055','2026.12.21 10:00:05','filled','']];
const D=[['2026.12.20 08:00:00','700','','balance','','','','','0.00','0.00','0.00','10 000.00','10 000.00','Deposit'],['2026.12.21 10:00:05','701','EURUSD','buy','in','0.50','1.05000','601','-3.50','0.00','0.00','0.00','9 996.50',''],['2026.12.24 08:00:00','702','','balance','','','','','0.00','0.00','0.00','-500.00','9 000.00','Withdrawal']];
const html=`<html><table><tr><th colspan="14">Trade History Report</th></tr><tr><td>Account:</td><td><b>1234567 (USD, Broker&amp;Co-Server, real, Hedge)</b></td></tr><tr><th>Positions</th></tr>${td(['Aika','Pozicija','Simbolis'])}${P.map(r=>td(r,1)).join('')}${O.map(r=>td(r)).join('')}${D.map(r=>td(r)).join('')}<tr><td>Total Net Profit:</td><td><b>-940.90</b></td></tr></table>`;
const check=R=>{a.equal(R.login,'1234567');a.equal(R.pos.length,3);a.equal(R.cash.length,2);a.equal(R.start,0);const z=M.mt5Trades(R,{shift:1});a.equal(z.net,R.total);a.equal(z.out[0].open,'2026-12-21T09:00');a.equal(z.out[0].pnl,96.5);a.equal(z.out[0].pv,100000);a.equal(z.trail,1);a.equal(z.out[1].stop,null);const d=C.derive(z.out[0]);a.ok(Math.abs(d.risk-100)<1e-6);a.ok(Math.abs(d.gross-100)<1e-6);a.deepEqual(M.mt5Trades(R,{shift:0}).out.map(x=>x.id),z.out.map(x=>x.id))};
t('HTML report, UTF-16, translated headers, hidden cells',()=>check(M.mt5Read(M.htmlRows(M.decodeText(Uint8Array.from([255,254,...Buffer.from(html,'utf16le')]).buffer)))));
t('Excel report',async()=>{const d=fs.mkdtempSync(os.tmpdir()+'/mt-'),rows=[['Trade History Report'],['Account:','','','1234567 (USD, Broker-Server, real, Hedge)'],...P,...O,...D,['Total Net Profit:','','','-940.90']];fs.writeFileSync(d+'/r.json',JSON.stringify(rows));
 x('python3',['-I','-c',`import json,zipfile,sys
from xml.sax.saxutils import escape
rows=json.load(open(sys.argv[1]+'/r.json'));ss=[];b=''
for i,r in enumerate(rows):
    b+='<row r="%d">'%(i+1)
    for j,c in enumerate(r):
        if c=='':continue
        ss.append(c);b+='<c r="%s%d" t="s"><v>%d</v></c>'%(chr(65+j),i+1,len(ss)-1)
    b+='</row>'
z=zipfile.ZipFile(sys.argv[1]+'/r.xlsx','w',zipfile.ZIP_DEFLATED)
z.writestr('xl/worksheets/sheet1.xml','<worksheet><sheetData>'+b+'</sheetData></worksheet>');z.writestr('xl/sharedStrings.xml','<sst>'+''.join('<si><t>%s</t></si>'%escape(s) for s in ss)+'</sst>');z.close()`,d]);
 const b=fs.readFileSync(d+'/r.xlsx');check(M.mt5Read(await M.xlsxRows(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))))});
t('bars exported by MetaTrader',()=>{const b=C.parseBars('<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>\n2026.12.21\t10:00:00\t1.05\t1.052\t1.049\t1.051\t88\t0\t1');a.equal(b[0][0],+new Date('2026-12-21T10:00')/6e4);a.deepEqual(b[0].slice(1),[1.05,1.052,1.049,1.051,88])});
t('other files are not mistaken for a report',()=>a.equal(M.mt5Read([['Symbol','Side'],['NQ','buy']]),null));
module.exports={html};
