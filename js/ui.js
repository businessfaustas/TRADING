/* Shared interface pieces: formatting, icons, charts, dialogs, side panels. */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ver=0,memo={};const bump=()=>{ver++;memo={}};
const nf=(v,d)=>Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const money=(v,o={})=>{if(cfg().hide&&!o.show)return'••••';if(v==null||isNaN(v))return'–';const d=o.d??(Math.abs(v)>=10000?0:cfg().dec);const z=Math.round(v*10**d)/10**d;return(z<0?'−':o.plain?'':z>0?'+':'')+cfg().cur+nf(z,d)};
const short=v=>cfg().hide?'••':(v<0?'−':'')+cfg().cur+(Math.abs(v)>=1000?(Math.abs(v)/1000).toFixed(Math.abs(v)>=10000?0:1)+'k':Math.round(Math.abs(v)));
const f1=(v,d=2)=>v==null?'–':v===Infinity?'∞':v.toFixed(d);
const cls=v=>v>0?'up':v<0?'dn':'';
const dayName=(s,o={weekday:'long',month:'long',day:'numeric',year:'numeric'})=>s?new Date(s+'T12:00').toLocaleDateString('en-US',o):'';
const dur=m=>m==null?'–':m<60?Math.round(m)+'m':m<1440?Math.floor(m/60)+'h '+Math.round(m%60)+'m':Math.round(m/1440)+'d';
const IC={image:'M4 4h16v16H4zM4 16l5-5 5 5M13 15l3-3 4 4M15 8h.01',dash:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',journal:'M4 4h6a2 2 0 012 2v14a2 2 0 00-2-2H4zM20 4h-6a2 2 0 00-2 2v14a2 2 0 012-2h6z',star:'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z',target:'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',study:'M3 8l9-4 9 4-9 4zM7 10v5c3 2.5 7 2.5 10 0v-5',chart:'M4 20V10M10 20V4M16 20v-7M21 20H3',bank:'M4 10h16M12 3l8 5H4zM6 10v8M10 10v8M14 10v8M18 10v8M3 21h18',ai:'M12 3v4M12 17v4M3 12h4M17 12h4M8 8l1.5 1.5M14.5 14.5L16 16M16 8l-1.5 1.5M9.5 14.5L8 16',link:'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',people:'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500',plus:'M12 5v14M5 12h14',bolt:'M13 3L5 14h6l-1 7 8-11h-6z',share:'M7 14a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM17 8a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM17 21a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 10.500l6-3.500M9 13l6 4',eye:'M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7s-7-2-10-7zM12 9a3 3 0 100 6 3 3 0 000-6z',x:'M6 6l12 12M18 6L6 18',back:'M15 5l-7 7 7 7',edit:'M4 20l1-4L16 5l3 3L8 19z',trash:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',palette:'M12 3a9 9 0 100 18c2 0 2-1.500 1.500-2.500-.8-1.700.5-3 2-3H18a3 3 0 003-3c0-5-4-9.500-9-9.500zM8 10h.01M12 7.500h.01M16 10h.01',wallet:'M4 7h15a1 1 0 011 1v11H5a1 1 0 01-1-1zM4 7V6a2 2 0 012-2h11v3M16 13h.01',up:'M7 17L17 7M9 7h8v8',down:'M7 7l10 10M17 9v8H9',play:'M7 4l13 8-13 8z',search:'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',menu:'M4 7h16M4 12h16M4 17h16',clock:'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',cal:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',heart:'M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0112 7a4.500 4.500 0 019 1.500C21 12 19 15 12 20z',send:'M12 19V5M6 11l6-6 6 6',copy:'M8 8h12v12H8zM4 16V4h12'};
const ic=n=>`<svg class=ic viewBox="0 0 24 24" aria-hidden=true><path d="${IC[n]}"/></svg>`;
const btn=(a,label,o={})=>`<button type=button class="b ${o.c||''}" data-a="${a}" ${o.d?`data-d="${esc(o.d)}"`:''} ${o.t?`title="${o.t}" aria-label="${o.t}"`:''} ${o.x||''}>${o.i?ic(o.i):''}${label?`<span>${label}</span>`:''}</button>`;
const seg=(a,cur,items,c='')=>`<div class="seg ${c}" role=group>${items.map(([v,l])=>`<button type=button data-a="${a}" data-d="${esc(v)}" aria-pressed=${String(v)==String(cur)}>${l}</button>`).join('')}</div>`;
const opt=(list,cur)=>list.map(o=>{const[v,l]=Array.isArray(o)?o:[o,o];return`<option value="${esc(v)}" ${String(v)==String(cur??'')?'selected':''}>${esc(l)}</option>`}).join('');
const fld=(n,l,v,o={})=>`<label class="f ${o.w?'wide':''}"><span>${l}</span>${o.opts?`<select id="f-${n}" name="${n}">${opt(o.opts,v)}</select>`:o.area?`<textarea id="f-${n}" name="${n}" rows="${o.area}" placeholder="${o.ph||''}">${esc(v)}</textarea>`:`<input id="f-${n}" name="${n}" type="${o.type||'text'}" ${o.type=='number'?'step=any inputmode=decimal':''} value="${esc(v)}" placeholder="${o.ph||''}" ${o.req?'required':''} ${o.list?`list=${o.list}`:''} ${o.x||''}>`}${o.h?`<small>${o.h}</small>`:''}</label>`;
const tradeSym=s=>`<i class=sym style="--h:${[...String(s)].reduce((a,c)=>a*7+c.charCodeAt(0),3)%360}">${esc(String(s).slice(0,1))}</i>`;
const empty=(t,p,b='')=>`<div class=empty><b>${t}</b><p>${p}</p>${b}</div>`;
const card=(h,b,c='',x='')=>`<section class="card ${c}">${h?`<header><h3>${h}</h3>${x}</header>`:''}${b}</section>`;

/* Data views */
const rowsAll=()=>memo.all??=all('trades').map(t=>({t,d:derive({...t,hasC:t.hasC||!!col('candles')[t.id]},cfg())})).sort((a,b)=>a.t.open<b.t.open?-1:a.t.open>b.t.open?1:a.t.id<b.t.id?-1:1);
const acct=id=>col('accounts')[id];
const isPaper=id=>acct(id)?.kind=='paper';
function rows(o={}){let r=rowsAll().filter(x=>cfg().mode=='paper'?isPaper(x.t.acct):!isPaper(x.t.acct));
  if(o.once??cfg().copiesOnce){const s=new Set();r=r.filter(x=>!x.t.group||!s.has(x.t.group)&&s.add(x.t.group))}
  if(o.from)r=r.filter(x=>x.d.day>=o.from);if(o.to)r=r.filter(x=>x.d.day<=o.to);if(o.acct)r=r.filter(x=>x.t.acct==o.acct);return r}
const RANGE=[['all','All time'],['ytd','This year'],['90','90 days'],['30','30 days'],['month','This month'],['week','This week'],['today','Today']];
const rangeFrom=r=>r=='all'?'':r=='ytd'?today().slice(0,4)+'-01-01':r=='month'?today().slice(0,8)+'01':r=='week'?weekOf(today()):r=='today'?today():addDays(today(),1-r);
const accts=()=>all('accounts').filter(a=>!a.archived&&(cfg().mode=='paper'?a.kind=='paper':a.kind!='paper')).sort((a,b)=>(a.made||0)-(b.made||0));
const aState=a=>(memo['a'+a.id]??=acctState(a,rowsAll().filter(x=>x.t.acct==a.id)));

/* Charts: a placeholder is laid out first, then drawn at its real width. */
let charts=[];const ch=(h,fn,c='')=>{charts.push(fn);return`<div class="ch ${c}" style="height:${h}px" data-ch=${charts.length-1}></div>`};
const ro=new ResizeObserver(es=>es.forEach(e=>draw(e.target)));
function draw(el){const f=charts[el.dataset.ch],w=Math.round(el.clientWidth);if(!f||!w||el._w==w)return;el._w=w;el.innerHTML=f(w,el.clientHeight)}
const mountCharts=r=>$$('.ch',r).forEach(e=>{draw(e);ro.observe(e)});
const nice=(a,b,n=4)=>{if(a==b){a-=1;b+=1}const st=(b-a)/n,m=10**Math.floor(Math.log10(st)),s=[1,2,2.5,5,10].map(k=>k*m).find(k=>k>=st);const o=[];for(let v=Math.ceil(a/s)*s;v<=b+1e-9;v+=s)o.push(Math.abs(v)<1e-9?0:v);return o};
const svg=(w,h,b,l='')=>`<svg width=${w} height=${h} viewBox="0 0 ${w} ${h}" role=img aria-label="${esc(l)}">${b}</svg>`;
function lineChart(vals,o={}){return(w,h)=>{if(vals.length<2)return'<p class=mut>Two or more trades draw this line.</p>';
  const L=o.bare?2:46,T=10,B=o.bare?4:20,lo=Math.min(o.zero===false?Infinity:0,...vals),hi=Math.max(o.zero===false?-Infinity:0,...vals),R=o.bare?4:10,X=i=>L+i/(vals.length-1)*(w-L-R),Y=v=>T+(hi-v)/((hi-lo)||1)*(h-T-B);
  const p=vals.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join(''),base=Y(Math.max(lo,Math.min(hi,o.under?hi:0)));
  return svg(w,h,(o.bare?'':nice(lo,hi).map(v=>`<line class=gl x1=${L} x2=${w-R} y1=${Y(v)} y2=${Y(v)} /><text x=${L-8} y=${Y(v)+4} text-anchor=end>${short(v)}</text>`).join(''))+`<path class=area d="${p}L${X(vals.length-1)} ${base}L${L} ${base}Z"/><path class=ln d="${p}"/><circle class=dot cx=${X(vals.length-1)} cy=${Y(vals.at(-1))} r=4 />`+(o.labs?`<text x=${L} y=${h-3}>${esc(o.labs[0])}</text><text x=${w-R} y=${h-3} text-anchor=end>${esc(o.labs[1])}</text>`:''),o.label||'Line chart')}}
const hbars=(items,fmt=v=>money(v,{d:0}))=>{const m=Math.max(1,...items.map(i=>Math.abs(i.v)));return items.length?`<div class=hb>${items.map(i=>`<div title="${esc(i.tip||'')}"><span>${esc(i.k)}</span><div class=hbt><i class="${i.v<0?'neg':''}" style="width:${Math.max(1,Math.abs(i.v)/m*100)}%"></i></div><b class="${cls(i.v)}">${fmt(i.v)}</b><small>${esc(i.s||'')}</small></div>`).join('')}</div>`:'<p class=mut>No trades in this range.</p>'};
function radar(ax){return(w,h)=>{const cx=w/2,cy=h/2+4,R=Math.min(h/2-26,w/2-88),pt=(i,k)=>{const a=-Math.PI/2+i*2*Math.PI/5;return[cx+Math.cos(a)*R*k,cy+Math.sin(a)*R*k]},poly=k=>[0,1,2,3,4].map(i=>pt(i,typeof k=='number'?k:Math.max(.04,k[i])).map(v=>v.toFixed(1))).join(' ');
  return svg(w,h,[.25,.5,.75,1].map(k=>`<polygon class=web points="${poly(k)}"/>`).join('')+[0,1,2,3,4].map(i=>{const[x,y]=pt(i,1),[a,b]=pt(i,1.13);return`<line class=gl x1=${cx} y1=${cy} x2=${x} y2=${y} /><text x=${a} y=${b+(i==0?-2:i==2||i==3?2:-2)} text-anchor=${i==0?'middle':i<3?'start':'end'}>${i==0?ax[i].join(' '):`${ax[i][0]}<tspan x=${a} dy=15>${ax[i][1]}</tspan>`}</text>`}).join('')+`<polygon class=shape points="${poly(ax.map(a=>a[1]/100))}"/>`,'Score by spoke')}}
const ring=(p,l)=>`<svg class=ring viewBox="0 0 100 100" role=img aria-label="${l} ${Math.round(p)}%">${Array.from({length:48},(_,i)=>`<line x1=50 y1=5 x2=50 y2=14 transform="rotate(${i*7.5} 50 50)" class="${i/48*100<p?'on':''}"/>`).join('')}<text x=50 y=52 class=big>${Math.round(p)}%</text><text x=50 y=66>${l}</text></svg>`;
function calendar(ym,days){const f=new Date(ym+'-01T12:00'),n=new Date(f.getFullYear(),f.getMonth()+1,0).getDate(),off=(f.getDay()+6)%7,mx=Math.max(1,...Object.entries(days).filter(d=>d[0].startsWith(ym)).map(d=>Math.abs(d[1].v)));
  const cells=[...Array(off).fill('<i></i>'),...Array.from({length:n},(_,i)=>{const d=ym+'-'+pad(i+1),x=days[d];return`<button type=button data-a=openDay data-d=${d} class="${x?(x.v<0?'neg':'pos'):''} ${d==today()?'now':''}" ${x?`style="--k:${(18+Math.abs(x.v)/mx*62).toFixed(0)}%"`:''} aria-label="${dayName(d)}${x?', '+money(x.v):''}"><span>${i+1}</span>${x?`<b>${short(x.v)}</b><small>${x.n}</small>`:''}</button>`})];
  const mt=Object.entries(days).filter(d=>d[0].startsWith(ym));
  return`<div class=calh>${btn('calMove','',{i:'back',d:-1,t:'Previous month',c:'sq'})}<b>${f.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</b><span class="${cls(sum(mt.map(x=>x[1].v)))}">${money(sum(mt.map(x=>x[1].v)))}</span>${btn('calMove','',{i:'back',d:1,t:'Next month',c:'sq flip'})}</div><div class=cal>${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<em>${d}</em>`).join('')}${cells.join('')}</div>`}
const dayMap=r=>{const m={};r.forEach(x=>{const k=m[x.d.day]??={v:0,n:0};k.v+=x.d.net;k.n++});return m};

/* Dialogs and messages */
let modal=null;const dlg=()=>$('#dlg');
function open_(name,arg,vals){modal={name,arg};const m=M[name](arg);const d=dlg();d.className=m.c||'';d.innerHTML=`<form method=dialog data-f="${name}" novalidate><header><h2>${m.t}</h2>${btn('close','',{i:'x',t:'Close',c:'sq'})}</header><div class=body>${m.b}</div><p class=err id=ferr role=alert></p>${m.f?`<footer>${m.f}</footer>`:''}</form>`;if(!d.open)d.showModal();mountCharts(d);if(vals)for(const k in vals){const e=d.querySelector(`[name="${CSS.escape(k)}"]`);if(e&&e.type!='file'){if(e.type=='checkbox')e.checked=vals[k];else e.value=vals[k]}}m.after?.(d)}
function close_(){modal=null;stopShare();if(dlg().open)dlg().close()}
const formVals=f=>{const o={};$$('[name]',f).forEach(e=>{if(e.type=='file')return;if(e.type=='radio'){if(e.checked)o[e.name]=e.value}else o[e.name]=e.type=='checkbox'?e.checked:e.value});return o};
const ferr=m=>{const e=$('#ferr');if(e){e.textContent=m;e.scrollIntoView({block:'nearest'})}};
let toastT;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');try{t.showPopover?.()}catch{}clearTimeout(toastT);toastT=setTimeout(()=>{t.classList.remove('on');try{t.hidePopover?.()}catch{}},4200)}
const ask=(t,p,yes,fn)=>{S.askFn=fn;open_('ask',{t,p,yes})};

/* Safe, small Markdown */
function md(s){const inl=x=>esc(x).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g,'<span class=ts>$1</span>');
  let o='',ul=0;for(const l of String(s||'').split('\n')){const li=l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);if(ul&&!li){o+='</ul>';ul=0}if(li){if(!ul){o+='<ul>';ul=1}o+='<li>'+inl(li[1])+'</li>'}else if(/^#{1,4} /.test(l))o+='<h4>'+inl(l.replace(/^#+ /,''))+'</h4>';else if(/^> /.test(l))o+='<blockquote>'+inl(l.slice(2))+'</blockquote>';else if(l.trim())o+='<p>'+inl(l)+'</p>'}return o+(ul?'</ul>':'')}

/* Side panels */
const SES=[['Asia',1200,1440],['London',120,300],['New York',570,960]];
let sesSel='';
function sessionInfo(){const now=new Date(),m=nyMin(now),s=now.getSeconds(),wd=new Date(now.toLocaleString('en-US',{timeZone:'America/New_York'})).getDay();
  const L=SES.map(([n,a,b])=>{const open=d=>n=='Asia'?d>=0&&d<=4:d>=1&&d<=5;if(open(wd)&&m>=a&&m<b)return{n,a,b,live:true,left:(b-m)*60-s};let k=0,left=a-m;while(!(left>0&&open((wd+k)%7))){k++;left+=1440}return{n,a,b,left:left*60-s}});
  return{L,m,pick:L.find(x=>x.n==sesSel)||L.find(x=>x.live)||[...L].sort((a,b)=>a.left-b.left)[0]}}
const hms=s=>(s>=86400?Math.floor(s/86400)+'d ':'')+pad(Math.floor(s%86400/3600))+':'+pad(Math.floor(s%3600/60))+':'+pad(s%60);
const hm=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60);
function clockHTML(){const{L,m,pick:p}=sessionInfo(),arc=(a,b,r)=>{const f=x=>{const t=x/1440*2*Math.PI-Math.PI/2;return(60+Math.cos(t)*r).toFixed(2)+' '+(60+Math.sin(t)*r).toFixed(2)};return`M${f(a)}A${r} ${r} 0 ${b-a>720?1:0} 1 ${f(b-.5)}`},t=m/1440*360;
  const now=new Date(),loc=x=>{const d=new Date(+now+(x-m)*6e4);return pad(d.getHours())+':'+pad(d.getMinutes())};
  return`${seg('ses',p.n,L.map(x=>[x.n,x.n]),'sm')}<div class=clk><svg viewBox="0 0 120 120" aria-hidden=true><circle cx=60 cy=60 r=50 />${SES.map(([n,a,b])=>`<path d="${arc(a,b,50)}" class="${n==p.n?'on':''}"/>`).join('')}<line x1=60 y1=18 x2=60 y2=2 transform="rotate(${t} 60 60)"/></svg><div><small>${p.n} ${p.live?'closes':'opens'} in</small><b id=cd>${hms(p.left)}</b></div></div><dl><dt>New York time</dt><dd>${hm(p.a)} to ${hm(p.b)}</dd><dt>Your time</dt><dd>${loc(p.a)} to ${loc(p.b)}</dd></dl>`}
const dayDoc=d=>col('days')[d]||{id:d,plan:'',bias:'',levels:'',checks:{},mood:'',review:''};
function guardState(){const g=cfg().guard,r=rows({from:today(),to:today()}),net=sum(r.map(x=>x.d.net)),n=new Set(r.map(x=>x.t.group||x.t.id)).size,L=+g.maxLoss,T=+g.maxTrades;return{net,n,L,T,hit:[L&&net<=-L?'Daily loss limit reached':'',T&&n>=T?'Trade limit reached':''].filter(Boolean)}}
function leftPanel(){const G={};accts().forEach(a=>(G[{funded:'Funded',eval:'Evaluations',live:'Live',paper:'Paper'}[a.kind]]??=[]).push(a));const g=guardState();
  const line=a=>{const s=aState(a),v=a.kind=='live'?money(s.bal,{plain:1}):money(s.after,{d:0});return`<button type=button class=ac data-a=acctView data-d="${esc(a.id)}"><i style="background:${esc(a.color||'var(--ink)')}"></i><span>${esc(a.name)}${a.group?`<small>${esc(a.group)}${a.leader?', leader':''}</small>`:''}</span><b class="${a.kind=='live'?'':cls(s.after)}">${v}</b>${s.breach?'<em class=dn>Breached</em>':a.kind=='eval'&&s.prog!=null?`<em><u style="--p:${s.prog}%"></u>${s.passed?'Passed':Math.round(s.prog)+'% of target'}</em>`:s.ready?'<em class=acc>Payout ready</em>':s.next?`<em>${esc(s.next)}</em>`:''}</button>`};
  return`<div class=ph><b>Accounts</b><span>${accts().length} open</span></div>${Object.entries(G).map(([k,v])=>`<h6>${k}</h6>${v.map(line).join('')}`).join('')||'<p class=mut>No accounts yet.</p>'}${btn('modal','Add account',{i:'plus',d:'account',c:'ghost full'})}
  <div class=ph><b>Guardrails</b>${btn('modal','Edit',{d:'guard',c:'txt'})}</div>${g.L||g.T?`${g.L?`<div class=gr><span>Loss today</span><b>${money(Math.min(0,g.net),{d:0})} of ${money(g.L,{plain:1,d:0})}</b><u style="--p:${Math.min(100,Math.max(0,-g.net/g.L*100))}%"></u></div>`:''}${g.T?`<div class=gr><span>Trades today</span><b>${g.n} of ${g.T}</b><u style="--p:${Math.min(100,g.n/g.T*100)}%"></u></div>`:''}${g.hit.map(h=>`<p class=warn>${h}. Step away for today.</p>`).join('')}`:'<p class=mut>Set a daily loss and trade limit. The app warns you; it cannot block your broker.</p>'}
  ${seg('mode',cfg().mode,[['live','Live money'],['paper','Paper money']],'sm')}<p class=mut id=sync>${syncText()}</p>`}
function rightPanel(){const d=dayDoc(today()),ck=cfg().check,r=rows().slice(-6).reverse(),t=rows({from:today(),to:today()}),dn=ck.filter(c=>d.checks?.[c]).length,broke=t.filter(x=>x.t.plan=='no').length;
  return`<div id=clock>${clockHTML()}</div><div class=ph><b>The plan</b>${btn('modal',d.plan||d.bias?'Edit':'Write',{d:'plan',c:'txt'})}</div>${d.plan||d.bias||d.levels?`<p class=plan>${d.bias?`<b>${esc(d.bias)}</b> `:''}${esc(d.plan)}${d.levels?`<small>Levels: ${esc(d.levels)}</small>`:''}</p>`:'<p class=mut>No plan for today yet.</p>'}
  <div class=ph><b>Checklist</b><span>${dn}/${ck.length}</span>${btn('modal','Edit',{d:'checks',c:'txt'})}</div>${ck.map((c,i)=>`<label class=ck><input type=checkbox id=ck${i} data-c=check data-d="${esc(c)}" ${d.checks?.[c]?'checked':''}><span>${esc(c)}</span></label>`).join('')}
  <div class=ph><b>Session</b><span class="${cls(sum(t.map(x=>x.d.net)))}">${t.length?money(sum(t.map(x=>x.d.net))):'No trades today'}</span></div>${t.length?`<p class=mut>${broke?broke+' trade'+(broke>1?'s':'')+' off plan':'Rules kept'}</p>`:''}
  <div class=ph><b>Recent trades</b></div>${r.map(x=>`<button type=button class=rt data-a=trade data-d="${esc(x.t.id)}">${ic(x.t.side=='short'?'down':'up')}${tradeSym(x.t.sym)}<span>${esc(x.t.sym)}<small>${x.d.ses}</small></span><b class="${cls(x.d.net)}">${money(x.d.net)}<small>${dayName(x.d.day,{month:'short',day:'numeric'})}</small></b></button>`).join('')||'<p class=mut>Your last trades show here.</p>'}`}

/* Themes */
const TH={light:['Light','Grey page, white glass','#e9ebee','#ffffff','#0e1116'],paper:['Paper','White and quiet','#ffffff','#f4f4f2','#17181a'],midnight:['Midnight','True black','#050608','#121419','#f2f4f7'],onyx:['Onyx','Soft charcoal','#1b1e24','#262a32','#eef0f4'],sand:['Sand','Warm stone','#e4ddd2','#f7f3ec','#231d15'],harbor:['Harbor','Deep sea blue','#0a2233','#123247','#eaf4f8']};
const DARK=['midnight','onyx','harbor'],ACC=['#1f5cff','#0e1116','#e0482b','#0b8f6a','#d6247a','#8a5a2b','#0f8fb3','#f0a400'],FONTS=['Onest','Manrope','Space Grotesk','IBM Plex Sans','System'];
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
function applyTheme(){const c=cfg(),r=document.documentElement,vt=r.getAttribute('data-theme'),dark=vt?vt=='dark':matchMedia('(prefers-color-scheme:dark)').matches,th=c.theme=='auto'?(dark?'onyx':'light'):TH[c.theme]?c.theme:'light';let a=/^#[0-9a-f]{6}$/i.test(c.accent)?c.accent:'#1f5cff';if(DARK.includes(th)&&lum(a)<.02)a='#f2f4f7';
  document.body.dataset.t=th;document.body.dataset.dark=DARK.includes(th)?1:0;document.body.dataset.bg=c.bg;document.body.dataset.pl=c.plColor;document.body.dataset.btn=c.btn;
  const s=document.body.style;s.setProperty('--bg',TH[th][2]);s.setProperty('--card',TH[th][3]);s.setProperty('--ink',TH[th][4]);s.setProperty('--acc',a);s.setProperty('--on',lum(a)>.36?'#0e1116':'#fff');s.setProperty('--rad',(+c.radius||0)+'px');s.setProperty('--font',c.font=='System'?'system-ui':`"${FONTS.includes(c.font)?c.font:'Onest'}"`);
  s.setProperty('--bgimg',c.bgImg&&c.bg=='own'?`url("${imgSrc(c.bgImg)}")`:'none')}
