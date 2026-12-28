/* MetaTrader 5 report reader. Handles the HTML and Excel versions of History > Report, in any terminal language:
   rows are recognised by their shape, not by header text. */
const MTD=/^\d{4}[.\/-]\d{2}[.\/-]\d{2}\s+\d{1,2}:\d{2}/;
const ent=s=>s.replace(/&nbsp;|&#160;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&apos;/gi,"'").replace(/&amp;/gi,'&');
function htmlRows(h){const out=[];for(const r of h.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){const c=[];for(const m of r[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi))if(!/class\s*=\s*["']?[^"'>]*\bhidden\b/i.test(m[1]))c.push(ent(m[2].replace(/<[^>]+>/g,' ')).replace(/[\s\u00a0]+/g,' ').trim());out.push(c)}return out}
/* Text files from MetaTrader are often UTF-16. */
function decodeText(buf){const b=new Uint8Array(buf);let e='utf-8';if(b[0]==0xff&&b[1]==0xfe)e='utf-16le';else if(b[0]==0xfe&&b[1]==0xff)e='utf-16be';else if(b.length>3&&b[1]==0&&b[3]==0)e='utf-16le';return new TextDecoder(e).decode(b)}
async function unzip(buf,want){const v=new DataView(buf),n=buf.byteLength;let p=n-22;while(p>=0&&v.getUint32(p,true)!=0x06054b50)p--;if(p<0)throw Error('That Excel file could not be opened.');
  let o=v.getUint32(p+16,true);const k=v.getUint16(p+10,true),res={};for(let i=0;i<k;i++){const m=v.getUint16(o+10,true),cs=v.getUint32(o+20,true),nl=v.getUint16(o+28,true),el=v.getUint16(o+30,true),cl=v.getUint16(o+32,true),lo=v.getUint32(o+42,true),name=new TextDecoder().decode(new Uint8Array(buf,o+46,nl));
    if(want.test(name)){const s=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true),d=new Uint8Array(buf,s,cs);res[name]=new TextDecoder().decode(m==0?d:await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())}
    o+=46+nl+el+cl}return res}
const serial=x=>{const d=new Date(Math.round((x-25569)*864e5));return d.toISOString().slice(0,19).replace('T',' ').replace(/-/g,'.')};
async function xlsxRows(buf){const f=await unzip(buf,/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/),tx=s=>ent([...s.matchAll(/<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>m[1]).join('')),ss=[...(f['xl/sharedStrings.xml']||'').matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m=>tx(m[1]));
  const sh=Object.keys(f).filter(k=>/sheet/.test(k)).sort()[0];if(!sh)throw Error('That Excel file has no sheet in it.');
  return[...f[sh].matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)].map(r=>{const o=[];for(const c of r[1].matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){const a=c[1].match(/\br="([A-Z]+)/),i=a?[...a[1]].reduce((x,h)=>x*26+h.charCodeAt(0)-64,0)-1:o.length,t=(c[1].match(/\bt="(\w+)"/)||[])[1],v=((c[2]||'').match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/)||[])[1];o[i]=t=='s'?ss[+v]||'':t=='inlineStr'?tx(c[2]||''):ent(v||'')}
    const w=Array.from(o,x=>String(x??'').trim());for(const i of[0,8])if(/^[2-7]\d{4}(\.\d+)?$/.test(w[i]||''))w[i]=serial(+w[i]);return w})}
const isN=s=>s!=null&&/^[-\u2212]?[\d\s.,]+$/.test(s)&&/\d/.test(s);
/* rows -> {pos, cash, login, start, total}. Returns null when this is not an MT5 report. */
function mt5Read(rows){const pos=[],cash=[];let login='',firm='',start=null,total=null,open_=0;
  rows.forEach((c,ri)=>{if(!login&&ri<12){const a=c.map(x=>x.match(/^(\d{4,})\s*\(([^)]*)\)/)).find(Boolean);if(a){login=a[1];firm=(a[2].split(',').map(x=>x.trim()).find(x=>/[-]|server|live|demo/i.test(x)&&x.length>5)||'').replace(/-.*$/,'')}}
    const d0=MTD.test(c[0]||''),tk=/^\d+$/.test(c[1]||''),sd=/^(buy|sell)$/i.test(c[3]||'');
    if(d0&&tk&&sd&&MTD.test(c[8]||'')&&isN(c[4])&&isN(c[9])&&isN(c[12]))pos.push({tk:c[1],open:c[0],sym:c[2],side:/buy/i.test(c[3])?'long':'short',size:parseNum(c[4]),entry:parseNum(c[5]),stop:parseNum(c[6])||null,target:parseNum(c[7])||null,close:c[8],exit:parseNum(c[9]),comm:parseNum(c[10])||0,swap:parseNum(c[11])||0,profit:parseNum(c[12])});
    else if(d0&&tk&&!MTD.test(c[8]||'')&&c.length>=11){/* deals: ..., Commission, [Fee], Swap, Profit, Balance, Comment */
      const n=isN(c[12])?12:isN(c[11])?11:-1;if(n<0)return;const pr=parseNum(c[n-1])||0,all=pr+sum(c.slice(8,n-1).map(x=>parseNum(x)||0));if(start==null)start=Math.round((parseNum(c[n])-all)*100)/100;
      if(!c[2]&&c[3]&&pr)cash.push({tk:c[1],date:c[0],amt:pr,note:c[n+1]||c[3]})}
    const L=(c[0]||'').toLowerCase();if(/^total net profit/.test(L)){const v=c.slice(1).find(isN);if(v)total=parseNum(v)}});
  return pos.length||cash.length?{pos,cash,login,firm,start,total}:null}
const shiftTime=(s,h)=>{if(!s||!+h)return s;const d=new Date(s);d.setMinutes(d.getMinutes()-h*60);return dtstr(d)};
/* o.shift = hours the broker's clock is ahead of yours. */
function mt5Trades(R,o={}){const v={},notes={trail:0};
  R.pos.forEach(p=>{const k=v[p.sym]??=[0,0];if(p.entry!=p.exit){k[0]+=Math.abs(p.profit);k[1]+=Math.abs(p.exit-p.entry)*p.size}});
  const out=R.pos.map(p=>{const sg=p.side=='short'?-1:1;let stop=p.stop;if(stop!=null&&(p.entry-stop)*sg<=0){stop=null;notes.trail++}
    const r2=x=>Math.round(x*100)/100,k=v[p.sym];return{id:'m'+(R.login||'0')+'-'+p.tk,acct:o.acct||'',sym:p.sym.toUpperCase(),side:p.side,size:p.size,entry:p.entry,exit:p.exit,stop,target:p.target,open:shiftTime(parseDate(p.open),o.shift),close:shiftTime(parseDate(p.close),o.shift),fees:r2(-(p.comm+p.swap)),pnl:r2(p.profit+p.comm+p.swap),...(k[1]&&k[0]?{pv:+(k[0]/k[1]).toPrecision(8)}:{}),notes:'',src:'mt5'}});
  return{out,bad:[],trail:notes.trail,net:Math.round(sum(out.map(t=>t.pnl))*100)/100}}
if(typeof module!='undefined')module.exports={htmlRows,xlsxRows,decodeText,mt5Read,mt5Trades,shiftTime};
