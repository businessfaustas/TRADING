/* Tidemark core: instruments, trade maths, account rules, CSV parsing, sample data. No DOM here, so Node can test it. */
const PV={NQ:20,MNQ:2,ES:50,MES:5,YM:5,MYM:.5,RTY:50,M2K:5,GC:100,MGC:10,SI:5000,SIL:1000,HG:25000,CL:1000,MCL:100,NG:10000,ZB:1000,ZN:1000,'6E':125000,'6B':62500,'6J':12500000,'6A':100000,'6C':100000,XAUUSD:100,EURUSD:1e5,GBPUSD:1e5,AUDUSD:1e5,NZDUSD:1e5};
const TICK={NQ:.25,MNQ:.25,ES:.25,MES:.25,YM:1,MYM:1,RTY:.1,M2K:.1,GC:.1,MGC:.1,CL:.01,MCL:.01,SI:.005,NG:.001};
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const dtstr=d=>dstr(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
const today=()=>dstr(new Date());
const addDays=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return dstr(d)};
const weekOf=s=>{const d=new Date(s+'T12:00');return addDays(s,-((d.getDay()+6)%7))};
const num=v=>v===''||v==null||!isFinite(+v)?null:+v;
const sum=a=>a.reduce((x,y)=>x+y,0);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const pointValue=(sym,own)=>(own&&own[sym])||PV[sym]||1;

const nyFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function nyMin(d){const p=nyFmt.formatToParts(d);return +p.find(x=>x.type=='hour').value*60+ +p.find(x=>x.type=='minute').value}
/* Session a trade belongs to, by New York time of entry. */
function sessionOf(open){const d=new Date(open);if(isNaN(d))return'';const m=nyMin(d);
  return m>=1080||m<120?'Asia':m<480?'London':m<720?'NY AM':m<840?'Midday':m<1080?'NY PM':''}

/* One trade -> everything derived from it. Net P&L is the typed or imported value when present, otherwise computed from prices. */
function derive(t,cfg={}){
  const pv=num(t.pv)||pointValue(t.sym,cfg.pv),size=+t.size||0,fees=+t.fees||0,sg=t.side=='short'?-1:1;
  const has=num(t.entry)!=null&&num(t.exit)!=null;
  const pts=has?(t.exit-t.entry)*sg:null;
  const net=num(t.pnl)!=null?+t.pnl:pts!=null?pts*pv*size-fees:0;
  const riskPts=num(t.stop)!=null&&num(t.entry)!=null?Math.abs(t.entry-t.stop):0;
  const risk=riskPts*pv*size||num(t.risk)||0;
  const r=risk?net/risk:null;
  const plannedR=riskPts&&num(t.target)!=null?Math.abs(t.target-t.entry)/riskPts:null;
  const be=cfg.be??5,out=Math.abs(net)<=be?'be':net>0?'win':'loss';
  const o=new Date(t.open),c=new Date(t.close||''),dur=isNaN(c)||isNaN(o)?null:Math.max(0,(c-o)/6e4);
  /* Execution score grades the process, not the result. */
  const parts=[['Followed the plan',t.plan=='yes'?35:t.plan=='no'?0:15,35],['Stop defined',risk?20:0,20],['Tagged to a strategy',t.strat?15:0,15],['Notes written',(t.notes||'').trim().length>20?15:0,15],['Screenshot or chart',(t.shots||[]).length||t.hasC?5:0,5],['Emotions logged',(t.pos||[]).length+(t.neg||[]).length?10:0,10]];
  const score=sum(parts.map(p=>p[1]));
  return{pts,ticks:pts!=null&&TICK[t.sym]?pts/TICK[t.sym]:null,net,gross:net+fees,risk,r,plannedR,out,dur,day:(t.open||'').slice(0,10),ses:sessionOf(t.open),score,parts,grade:score>=80?'Sharp':score>=65?'Solid':score>=40?'Mixed':'Loose'};
}

/* Aggregate stats. rows = [{t,d}] in time order. */
function stats(rows){
  const W=rows.filter(x=>x.d.out=='win'),L=rows.filter(x=>x.d.out=='loss');
  const gp=sum(rows.filter(x=>x.d.net>0).map(x=>x.d.net)),gl=-sum(rows.filter(x=>x.d.net<0).map(x=>x.d.net));
  let c=0,pk=0,dd=0,run=0,bw=0,bl=0;const eq=[];
  for(const x of rows){c+=x.d.net;pk=Math.max(pk,c);dd=Math.max(dd,pk-c);eq.push(c);
    if(x.d.out!='be'){run=x.d.out=='win'?(run>0?run+1:1):(run<0?run-1:-1);bw=Math.max(bw,run);bl=Math.min(bl,run)}}
  const days={};rows.forEach(x=>days[x.d.day]=(days[x.d.day]||0)+x.d.net);
  const dv=Object.values(days),posd=dv.filter(v=>v>0);
  const wr_=W.map(x=>x.d.r).filter(r=>r!=null),rs=rows.map(x=>x.d.r).filter(r=>r!=null);
  const avgW=W.length?sum(W.map(x=>x.d.net))/W.length:0,avgL=L.length?-sum(L.map(x=>x.d.net))/L.length:0;
  const ruled=rows.filter(x=>x.t.plan);
  return{n:rows.length,w:W.length,l:L.length,be:rows.length-W.length-L.length,net:c,gp,gl,pf:gl?gp/gl:gp?Infinity:0,wr:W.length+L.length?W.length/(W.length+L.length)*100:0,
    avgW,avgL,avgWinR:wr_.length?sum(wr_)/wr_.length:null,avgR:rs.length?sum(rs)/rs.length:null,exp:rows.length?c/rows.length:0,
    best:rows.length?Math.max(...rows.map(x=>x.d.net)):0,worst:rows.length?Math.min(...rows.map(x=>x.d.net)):0,maxDD:dd,bestRun:bw,worstRun:-bl,eq,days,nDays:dv.length,
    bestDay:posd.length?Math.max(...posd):0,topShare:posd.length?Math.max(...posd)/sum(posd)*100:0,greenDays:posd.length,
    fees:sum(rows.map(x=>+x.t.fees||0)),disc:ruled.length?ruled.filter(x=>x.t.plan=='yes').length/ruled.length*100:null};
}
/* Five-spoke score, each 0-100. */
function tideScore(s){
  const cl=v=>Math.round(Math.max(0,Math.min(100,v)));
  if(!s.n)return{total:0,ax:[['Win rate',0],['Profit factor',0],['Avg R',0],['Consistency',0],['Discipline',0]]};
  const ratio=s.avgL?s.avgW/s.avgL:s.avgW?3:0;
  const ax=[['Win rate',cl(s.wr/60*100)],['Profit factor',cl((Math.min(s.pf,9)-.5)/2*100)],['Avg R',cl(ratio/2.5*100)],['Consistency',s.greenDays>1?cl((100-s.topShare)/80*100):0],['Discipline',s.disc==null?0:cl(s.disc)]];
  return{total:Math.round(sum(ax.map(a=>a[1]))/5),ax};
}

/* Prop / live account state. Works on closed trades, so intraday unrealised drawdown is not seen. */
function acctState(a,rows,now=today()){
  const R=a.rules||{},start=+a.start||0,maxDD=+R.maxDD||0;
  const moves=[...rows.map(x=>({day:x.d.day,at:x.t.close||x.t.open,v:x.d.net,k:'t'})),...(a.payouts||[]).map(p=>({day:p.date,at:p.date+'T23:58',v:-p.amt,k:'p'})),...(a.adj||[]).map(p=>({day:p.date,at:p.date+'T00:00',v:+p.amt,k:'a'}))].sort((x,y)=>x.at<y.at?-1:x.at>y.at?1:0);
  let bal=start,peak=start,floor=maxDD?start-maxDD:null,breach='',prev='',curve=[start];
  const lift=()=>{if(maxDD&&R.ddType!='static'){let f=peak-maxDD;if(R.lock)f=Math.min(f,start);floor=Math.max(floor,f)}};
  const byDay={};
  for(const m of moves){
    if(R.ddType=='eod'&&prev&&m.day!=prev){peak=Math.max(peak,bal);lift()}
    prev=m.day;
    bal+=m.v;
    if(m.k=='t'){byDay[m.day]=(byDay[m.day]||0)+m.v;
      if(R.ddType!='eod'){peak=Math.max(peak,bal);lift()}
      if(!breach&&floor!=null&&bal<=floor)breach='Max drawdown hit on '+m.day;
      if(!breach&&+R.dailyLoss&&byDay[m.day]<=-R.dailyLoss)breach='Daily loss limit hit on '+m.day;}
    curve.push(bal);
  }
  if(R.ddType=='eod'&&prev&&prev<now){peak=Math.max(peak,bal);lift()}
  peak=Math.max(peak,bal);
  const paid=sum((a.payouts||[]).map(p=>+p.amt)),adj=sum((a.adj||[]).map(p=>+p.amt));
  const profit=sum(rows.map(x=>x.d.net)),last=(a.payouts||[]).map(p=>p.date).sort().pop()||'';
  const cyc=Object.entries(byDay).filter(([d])=>d>last),cp=sum(cyc.map(x=>x[1])),best=Math.max(0,...cyc.map(x=>x[1]));
  const cons=cp>0?best/cp*100:null,consOk=!+R.consistency||(cons!=null&&cons<=+R.consistency);
  const winDays=cyc.filter(x=>x[1]>=(+R.winDay||.01)).length,need=Math.max(0,(+R.payoutDays||0)-winDays);
  const min=+R.payoutMin||0,ready=a.kind=='funded'&&!breach&&cp>0&&cp>=min&&need==0&&consOk;
  const next=a.kind!='funded'?'':breach?'Account breached':ready?'Payout ready':need?need+(need==1?' more green day':' more green days'):cp<min?'Profit short by '+Math.ceil(min-cp):!consOk?'Best day too large':'No profit yet';
  const td=byDay[now]||0,target=+R.target||0;
  const passed=a.kind=='eval'&&!breach&&target&&profit>=target&&Object.keys(byDay).length>=(+R.minDays||0)&&consOk;
  return{bal,peak,floor,room:floor==null?null:bal-floor,breach,curve,paid,adj,profit,after:profit-paid,cons,consOk,winDays,need,ready,next,today:td,dayLeft:+R.dailyLoss?+R.dailyLoss+Math.min(0,td):null,target,prog:target?Math.max(0,Math.min(100,profit/target*100)):null,days:Object.keys(byDay).length,passed,cyc:cp,n:rows.length};
}

/* CSV */
function parseCSV(txt){
  txt=txt.replace(/^\uFEFF/,'');const line=txt.split(/\r?\n/).find(l=>l.trim())||'';
  const del=[',',';','\t'].map(d=>[d,line.split(d).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const rows=[];let r=[],c='',q=false;
  for(let i=0;i<txt.length;i++){const h=txt[i];
    if(q){if(h=='"'){if(txt[i+1]=='"'){c+='"';i++}else q=false}else c+=h}
    else if(h=='"')q=true;else if(h==del){r.push(c);c=''}else if(h=='\n'){r.push(c);rows.push(r);r=[];c=''}else if(h!='\r')c+=h}
  if(c||r.length){r.push(c);rows.push(r)}
  return rows.map(r=>r.map(x=>x.trim())).filter(r=>r.some(x=>x));
}
function parseNum(s){
  if(s==null||s==='')return null;s=String(s).trim();const neg=/\([^)]*\d[^)]*\)/.test(s)||/^[^\d]*[-\u2212]/.test(s);
  s=s.replace(/[^\d.,]/g,'');if(!s)return null;
  const c=s.lastIndexOf(','),p=s.lastIndexOf('.');
  if(c>-1&&p>-1)s=c>p?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');
  else if(c>-1)s=/^\d{1,3}(,\d{3})+$/.test(s)?s.replace(/,/g,''):s.replace(',','.');
  const v=parseFloat(s);return isNaN(v)?null:neg?-v:v;
}
function parseDate(s,dmy){
  if(!s)return'';s=String(s).trim();
  if(/^\d{10}$|^\d{13}$/.test(s))return dtstr(new Date(s.length==10?s*1000:+s));
  if(/(Z|[+-]\d{2}:?\d{2})$/.test(s)&&/\d:\d/.test(s)){const m0=s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})\s+(\d{1,2}:\d{2}(?::\d{2})?)\S*\s*(Z|[+-]\d{2}:?\d{2})$/);
    let iso=s;if(m0){const[a,b]=dmy?[m0[2],m0[1]]:[m0[1],m0[2]];iso=m0[3]+'-'+pad(a)+'-'+pad(b)+'T'+(m0[4].length<5||m0[4].indexOf(':')<2?'0':'')+m0[4]+m0[5].replace(/^([+-]\d{2})(\d{2})$/,'$1:$2')}else iso=s.replace(' ','T').replace(/\s+/,'');
    const d=new Date(iso);return isNaN(d)?'':dtstr(d)}
  const T=s.match(/(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*([ap]m)?/i);let h=T?+T[1]:0;if(T&&T[3]){h=h%12+(/p/i.test(T[3])?12:0)}
  let y,m,d,x;
  if(x=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))[,y,m,d]=x;
  else if(x=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/)){[,m,d,y]=x;if(dmy||+m>12)[m,d]=[d,m];if(y.length==2)y='20'+y}
  else{const g=new Date(s);return isNaN(g)?'':dtstr(g)}
  if(+m>12||+d>31||!+m||!+d)return'';
  return y+'-'+pad(+m)+'-'+pad(+d)+'T'+pad(h)+':'+(T?T[2]:'00');
}
const FIELDS={sym:['symbol','contract','contractname','instrument','ticker','market','item'],side:['side','type','direction','b/s','market pos.','market pos','position type'],size:['size','qty','quantity','volume','contracts','lots','closed size'],entry:['entry price','entryprice','entry','open price','price','avg entry price','avg. entry price'],exit:['exit price','exitprice','exit','close price','price 2','avg exit price','avg. exit price'],stop:['stop','stop loss','s/l','sl'],target:['target','take profit','t/p','tp'],open:['entry time','enteredat','entered at','open time','opened','time','date','open date','entry date','created time','date/time'],close:['exit time','exitedat','exited at','close time','closed','time 2','close date','exit date','trade time','updated time'],pnl:['pnl','p&l','profit','net profit','net p&l','realized pnl','closed p&l','closed pnl','profit/loss','net pnl','p/l'],fees:['fees','commission','commissions','fee','comm','comm.'],swap:['swap'],notes:['notes','note','comment','comments'],buyP:['buyprice','buy price'],sellP:['sellprice','sell price'],buyT:['boughttimestamp','bought timestamp','buy time'],sellT:['soldtimestamp','sold timestamp','sell time']};
function headers(row){const seen={};return row.map(h=>{const k=h||'column';seen[k]=(seen[k]||0)+1;return seen[k]>1?k+' '+seen[k]:k})}
function guessMap(hs){const low=hs.map(h=>h.toLowerCase().trim()),m={};for(const f in FIELDS){m[f]=-1;for(const a of FIELDS[f]){const i=low.indexOf(a);if(i>-1){m[f]=i;break}}}return m}
function findHeader(rows){let best=0,bs=-1;rows.slice(0,15).forEach((r,i)=>{const n=Object.values(guessMap(headers(r))).filter(x=>x>-1).length;if(n>bs){bs=n;best=i}});return best}
const rootSym=s=>{s=(s||'').toUpperCase().replace(/^[@\/]/,'').replace(/\s.*$/,'').replace(/^CME(_MINI)?:/,'');const m=s.match(/^([A-Z0-9]{1,4}?)([FGHJKMNQUVXZ])(\d{1,2})$/);return m&&PV[m[1]]?m[1]:s.replace(/1!$/,'')};
function rowsToTrades(rows,hi,map,o={}){
  const out=[],bad=[],seen={};
  rows.slice(hi+1).forEach((r,i)=>{const g=f=>map[f]>-1?r[map[f]]:'',n=f=>parseNum(g(f));
    let sym=rootSym(g('sym')),sd=(g('side')||'').toLowerCase(),side=/short|sell|^s$/.test(sd)?'short':/long|buy|^b$/.test(sd)?'long':'';
    let entry=n('entry'),exit=n('exit'),open=parseDate(g('open'),o.dmy),close=parseDate(g('close'),o.dmy);
    if(n('buyP')!=null&&n('sellP')!=null){const rb=g('buyT'),rs=g('sellT'),b=parseDate(rb,o.dmy),s=parseDate(rs,o.dmy),tb=+new Date(rb),ts=+new Date(rs);const lng=!isNaN(tb)&&!isNaN(ts)&&!o.dmy?tb<=ts:b<=s;side=lng?'long':'short';entry=lng?n('buyP'):n('sellP');exit=lng?n('sellP'):n('buyP');open=lng?b:s;close=lng?s:b}
    const size=Math.abs(n('size')??1);let pnl=n('pnl');
    if(!sym||!open||(pnl==null&&(entry==null||exit==null))){bad.push(i+hi+2);return}
    if(!side)side=pnl!=null&&entry!=null&&exit!=null?((exit-entry)*pnl>=0?'long':'short'):'long';
    let fees=Math.abs(n('fees')||0)+(+o.feePer||0)*size;const swap=n('swap')||0;
    if(pnl!=null&&!o.netCol)pnl=pnl-fees+swap;
    if(pnl!=null)pnl=Math.round(pnl*100)/100;
    const key=[sym,side,size,entry,exit,open,close,o.acct].join('|');seen[key]=(seen[key]||0)+1;
    let h=5381;for(const ch of key+'#'+seen[key])h=(h*33^ch.charCodeAt(0))>>>0;let h2=7;for(const ch of key)h2=(h2*131+ch.charCodeAt(0))>>>0;
    const t={id:'i'+h.toString(36)+h2.toString(36)+(seen[key]>1?'-'+seen[key]:''),acct:o.acct,sym,side,size,entry,exit,stop:n('stop')||null,target:n('target')||null,open,close:close||'',fees:Math.round(fees*100)/100,pnl,notes:g('notes')||'',src:'csv'};
    out.push(t)});
  return{out,bad};
}
/* Price bars: any CSV with time, open, high, low, close. */
function parseBars(txt){const R=parseCSV(txt),h=(R[0]||[]).map(x=>x.toLowerCase().replace(/[<>]/g,'')),dt=h[0]=='date'&&h[1]=='time',ix=k=>h.findIndex(x=>x==k),t=h.findIndex(x=>/^(time|date|datetime|timestamp|date\/time)$/.test(x));
  if(t<0||['open','high','low','close'].some(k=>ix(k)<0))return null;const v=h.findIndex(x=>/^(vol|tickvol)/.test(x));
  return R.slice(1).map(r=>[Math.round(+new Date(parseDate(dt?r[0]+' '+r[1]:r[t]))/6e4),...['open','high','low','close'].map(k=>parseNum(r[ix(k)])),v>-1?parseNum(r[v])||0:0]).filter(b=>b.every(x=>x!=null&&!isNaN(x))).sort((a,b)=>a[0]-b[0])}
function groupBars(b,m){const o=[];for(const x of b){const k=Math.floor(x[0]/m)*m,l=o[o.length-1];if(l&&l[0]==k){l[2]=Math.max(l[2],x[2]);l[3]=Math.min(l[3],x[3]);l[4]=x[4];l[5]+=x[5]}else o.push([k,...x.slice(1)])}return o}
function excursion(t,bars,cfg){const a=+new Date(t.open)/6e4,b=+new Date(t.close||t.open)/6e4,w=bars.filter(x=>x[0]>=a&&x[0]<=b);if(!w.length||num(t.entry)==null)return null;
  const hi=Math.max(...w.map(x=>x[2])),lo=Math.min(...w.map(x=>x[3])),k=(num(t.pv)||pointValue(t.sym,cfg&&cfg.pv))*(+t.size||0),up=t.side=='short'?t.entry-lo:hi-t.entry,dn=t.side=='short'?hi-t.entry:t.entry-lo;return{mfe:Math.max(0,up*k),mae:Math.max(0,dn*k)}}
/* "MNQ short 6 27933.75 > 27872 sl 27946 tp 27860 fees 6" or "NQ long +450" */
function quickParse(s){const t={},w=' '+s.trim().replace(/,/g,'')+' ';let m;
  t.side=/\b(short|sell|sold)\b/i.test(w)?'short':'long';
  for(const[k,re]of[['stop',/\b(?:sl|stop)\s*@?\s*([\d.]+)/i],['target',/\b(?:tp|target)\s*@?\s*([\d.]+)/i],['fees',/\bfees?\s*\$?([\d.]+)/i]])if(m=w.match(re))t[k]=+m[1];
  if(m=w.match(/([\d.]+)\s*(?:>|->|→|to)\s*([\d.]+)/i)){t.entry=+m[1];t.exit=+m[2]}
  if(m=w.match(/\s([+-])\s?\$?([\d.]+)\s/))t.pnl=+(m[1]+m[2]);
  const rest=w.replace(/\b(?:sl|stop|tp|target|fees?)\s*@?\s*\$?[\d.]+/ig,' ').replace(/[\d.]+\s*(?:>|->|→|to)\s*[\d.]+/i,' ').replace(/\s[+-]\s?\$?[\d.]+\s/,' ');
  if(m=rest.match(/\b(\d+(?:\.\d+)?)\s*(?:x|lots?|contracts?|cons?)?\s/i))t.size=+m[1];else t.size=1;
  const sy=rest.match(/\b(?!short\b|long\b|buy\b|sell\b|sold\b|bought\b|lots?\b|contracts?\b|cons?\b)([A-Za-z][A-Za-z0-9]{1,9}|6[A-Za-z])\b/i);t.sym=sy?rootSym(sy[1]):'';
  return t.sym&&(t.pnl!=null||t.entry!=null&&t.exit!=null)?t:null}

/* Sample journal, seeded so it looks the same each day. */
function sampleData(){
  let s=20261;const rnd=()=>(s=(s*1103515245+12345)%2147483648)/2147483648,pick=a=>a[Math.floor(rnd()*a.length)];
  const acc=(id,name,o)=>({id,name,kind:'funded',start:25000,firm:'Sample firm',payouts:[],adj:[],rules:{maxDD:1500,ddType:'eod',lock:true,dailyLoss:0,consistency:50,payoutDays:5,winDay:100,payoutMin:500},made:1,...o});
  const accounts=[acc('d1','Funded 25K A',{group:'Set A',leader:true,made:1}),acc('d2','Funded 25K B',{group:'Set A',made:2}),acc('d3','Funded 25K C',{group:'Set A',made:3}),acc('d4','Evaluation 50K',{kind:'eval',start:50000,made:4,rules:{target:3000,maxDD:2000,ddType:'eod',lock:true,dailyLoss:1100,consistency:50,minDays:5}}),acc('d5','Broker account',{kind:'live',firm:'Sample broker',start:12000,rules:{},adj:[{date:addDays(today(),-20),amt:1500,note:'Deposit'}],made:5}),acc('d6','Paper practice',{kind:'paper',firm:'',start:50000,rules:{},made:6})];
  const strategies=[{id:'s1',name:'Inverse gap reversal',color:'#1f5cff',desc:'Sweep of a session high or low, then a close back through the gap.',rules:['Higher timeframe bias is clear','Liquidity taken first','Candle closes through the gap','Target is at least 1R away']},{id:'s2',name:'Opening range break',color:'#111418',desc:'Break and retest of the first 15 minutes.',rules:['Range is under 60 points on NQ','Break has volume','Enter on the retest only']},{id:'s3',name:'London continuation',color:'#e0702b',desc:'Trend resumes after a shallow pullback.',rules:['Asia range is broken','Pullback holds 50%']}];
  const N=['Waited for the sweep and took the close back through. Trailed the stop once price reached 1R.','Entered early before the candle closed. The idea was right, the timing was not.','Clean setup, planned before the open. Took the first target and left it alone.','Chased the move after missing the first entry. No more of these.','Bias from the four hour chart held. Second entry of the session.',''];
  const trades=[],candles=[];let px=27200,id=0;
  for(let i=62;i>=0;i--){const day=addDays(today(),-i),wd=new Date(day+'T12:00').getDay();if(wd==0||wd==6||rnd()<.22)continue;px+=(rnd()-.42)*140;
    const n=1+Math.floor(rnd()*3);for(let k=0;k<n;k++){const sess=pick([[3,1],[4,1],[9,2],[10,2],[10,3],[13,1]]),sym=pick(['MNQ','MNQ','MNQ','NQ','MES','MGC']),base=sym.includes('NQ')?px:sym=='MES'?px/3.9:px/6.4,u=sym.includes('NQ')?1:sym=='MES'?.22:.35;
      const side=rnd()<.52?'long':'short',sg=side=='long'?1:-1,rk=Math.round((9+rnd()*13)*u*4)/4,strat=pick(['s1','s1','s1','s2','s2','s3','']),win=rnd()<(strat=='s1'?.6:strat=='s2'?.48:.4),be=rnd()<.1;
      const size=sym=='NQ'?1:pick([3,4,5,6]),entry=Math.round(base*4)/4,rr=be?0:win?.8+rnd()*2.1:-1+(rnd()<.2?rnd()*.6:0),exit=Math.round((entry+sg*rk*rr)*4)/4;
      const hh=(sess[0]+Math.round((new Date(day+'T12:00')-new Date(new Date(day+'T12:00').toLocaleString('en-US',{timeZone:'America/New_York'})))/36e5)+24)%24,mm=Math.floor(rnd()*58),open=day+'T'+pad(hh)+':'+pad(mm),dur=4+Math.floor(rnd()*34),close=dtstr(new Date(+new Date(open)+dur*6e4));
      if(close>dtstr(new Date()))continue;const plan=win||rnd()<.6?'yes':'no',t={acct:'',sym,side,size,entry,exit,stop:entry-sg*rk,target:Math.round((entry+sg*rk*2)*4)/4,open,close,fees:Math.round(size*(sym=='NQ'?4:1)*100)/100,pnl:null,strat,plan,notes:N[win?pick([0,2,4]):pick([1,3,5])],pos:plan=='yes'?[pick(['Patient','Calm','Focused'])]:[],neg:plan=='no'?[pick(['FOMO','Rushed','Revenge'])]:[],hasC:true,star:win&&rr>2.3};
      const c=pick(['c','c','d4','d5','d6']),ids=c=='c'?['d1','d2','d3']:[c],g=ids.length>1?'g'+id:'';
      ids.forEach(a=>trades.push({...t,id:'t'+(id++),acct:a,group:g,star:t.star&&a==ids[0]}));
    }}
  accounts[0].payouts=[{date:addDays(today(),-12),amt:400,note:'Sample payout'}];
  const notes=[{id:'n1',folder:'Models',title:'Inverse gap reversal, refined',body:'# What it is\nA reversal model: line up the higher timeframe bias, find the gap that price has not filled, and enter when it closes through.\n\n> Bias first, level second, target third, entry last.\n\n# Checklist\n- Session high or low has been taken\n- Gap is on the 1 to 5 minute chart\n- Take the 1:1, do not force a 1:3\n\n[02:15] Example of a clean close through\n[07:40] The failed one, and why',at:Date.now()},{id:'n2',folder:'Reviews',title:'What my losing days share',body:'- Second trade came within 5 minutes of the first loss\n- No level marked before entry\n- Size went up, not down',at:Date.now()-864e5}];
  const boards=[{id:'b1',name:'This month',cards:[{id:'c1',x:4,y:6,c:0,t:'One setup only: inverse gap reversal'},{id:'c2',x:38,y:16,c:1,t:'No trades in the first 5 minutes'},{id:'c3',x:14,y:52,c:2,t:'Review every loss the same evening'}]}];
  return{trades:Object.fromEntries(trades.map(t=>[t.id,t])),accounts:Object.fromEntries(accounts.map(t=>[t.id,t])),strategies:Object.fromEntries(strategies.map(t=>[t.id,t])),notes:Object.fromEntries(notes.map(t=>[t.id,t])),boards:Object.fromEntries(boards.map(t=>[t.id,t])),days:{},candles:{},certs:{},links:{},chats:{}};
}
/* Sample bars for a sample trade: random path that passes through its entry and exit. */
function sampleBars(t){let s=0;for(const c of (t.group||t.id)+t.open)s=(s*31+c.charCodeAt(0))%2147483647;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  const o=Math.round(+new Date(t.open)/6e4),c=Math.round(+new Date(t.close)/6e4),n=c-o,v=Math.abs(t.entry-t.stop)/3.2,P={};P[0]=t.entry;for(let i=1;i<=n;i++)P[i]=P[i-1]+(rnd()-.5)*v*1.5;
  const gap=t.exit-P[n],sg=t.side=='short'?-1:1;for(let i=1;i<=n;i++){P[i]+=gap*i/n;if((P[i]-t.stop)*sg<v*.3)P[i]=t.stop+sg*v*.3}P[n]=t.exit;
  for(let i=-1;i>=-45;i--)P[i]=P[i+1]+(rnd()-.5+.05*(t.side=='short'?-1:1))*v*1.7;for(let i=n+1;i<=n+18;i++)P[i]=P[i-1]+(rnd()-.5)*v*1.6;
  const b=[],q=x=>Math.round(x*4)/4;for(let i=-44;i<=n+18;i++){const a=P[i-1],z=P[i],lo=Math.min(a,z)-rnd()*v*.3,hi=Math.max(a,z)+rnd()*v*.3;b.push([o+i,q(a),q(hi),q(lo),q(z),Math.round(200+rnd()*900)])}return b}
/* Answers from Claude are checked field by field before they are kept or shown. */
function cleanReview(o){if(!o||typeof o!='object'||Array.isArray(o))return null;const s=(x,n)=>typeof x=='string'?x.trim().slice(0,n):'',l=x=>(Array.isArray(x)?x:[]).map(v=>s(v,400)).filter(Boolean).slice(0,5),n=x=>x==null||x===''||typeof x=='boolean'?null:Number.isFinite(+x)&&+x>0?+x:null,seen={};
  const r={chart:o.chart!==false,sym:s(o.sym,20),timeframe:s(o.timeframe,20),side:['long','short'].includes(o.side)?o.side:'',entry:n(o.entry),stop:n(o.stop),target:n(o.target),exit:n(o.exit),summary:s(o.summary,900),checks:(Array.isArray(o.checks)?o.checks:[]).filter(c=>c&&['context','entry','stop','target','management','rules'].includes(c.k)&&['good','mixed','weak','unclear'].includes(c.v)&&!seen[c.k]&&(seen[c.k]=1)).map(c=>({k:c.k,v:c.v,why:s(c.why,400)})),good:l(o.good),improve:l(o.improve),suggestions:l(o.suggestions),unsure:l(o.unsure)};
  return!r.chart||r.summary||r.suggestions.length?r:null}
/* Reward against risk, only when the prices make sense for the direction. */
function planRR(r){if([r.entry,r.stop,r.target].some(x=>x==null)||!r.side)return null;const k=r.side=='short'?-1:1,a=(r.entry-r.stop)*k,b=(r.target-r.entry)*k;return a>0&&b>0?b/a:null}
if(typeof module!='undefined')module.exports={cleanReview,planRR,num,sum,dtstr,derive,stats,tideScore,acctState,parseCSV,parseNum,parseDate,headers,guessMap,findHeader,rowsToTrades,rootSym,quickParse,sampleData,sampleBars,excursion,parseBars,groupBars,sessionOf,weekOf,addDays,today};
