/* Storage. Every change is written to this browser (IndexedDB) at once. Inside Claude it also syncs to the
   viewer's private area of the page database; changes made before that connects wait in `pend`. */
const COLS=['trades','accounts','strategies','notes','boards','days','candles','certs','links','chats','reviews','settings'];
/* Kept for real even while the sample journal is showing. */
const REAL={settings:1,reviews:1};
const DEF={id:'main',name:'',theme:'auto',accent:'#1f5cff',font:'Onest',radius:18,bg:'orbs',btn:'pill',cur:'$',dec:2,plColor:'mono',mode:'live',be:5,copiesOnce:false,hide:false,guard:{maxLoss:'',maxTrades:''},check:['Higher timeframe bias marked','Key levels drawn','News checked','Risk per trade set'],pv:{},started:false};
const D={},pend={},S={ready:false,cloud:null,status:'local',demo:null,feed:{},likes:{},people:{},me:'me'};
COLS.forEach(c=>{D[c]={};pend[c]={}});
const cfg=()=>S.cfg||(S.cfg={...DEF,...(D.settings.main||{}),guard:{...DEF.guard,...((D.settings.main||{}).guard||{})}});
let idb;
const idbOpen=()=>new Promise(r=>{try{const q=indexedDB.open('tidemark',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const kvGet=k=>new Promise(r=>{if(!idb)return r();const q=idb.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>r(q.result);q.onerror=()=>r()});
let kvT={};const kvSet=(k,f)=>{clearTimeout(kvT[k]);kvT[k]=setTimeout(()=>{if(!idb)return;try{idb.transaction('kv','readwrite').objectStore('kv').put(f(),k)}catch(e){console.warn(e)}},60)};
const saveLocal=c=>{kvSet('col:'+c,()=>D[c]);kvSet('pend:'+c,()=>pend[c])};
const isDemo=()=>S.ready&&!cfg().started&&!Object.keys(D.trades).length&&!Object.keys(D.accounts).length;
/* Everything reads through here, so the sample journal never mixes with real data. */
const col=c=>{if(!REAL[c]&&isDemo()){S.demo??=sampleData();return S.demo[c]||{}}return D[c]};
const all=c=>Object.values(col(c));
const clean=o=>JSON.parse(JSON.stringify(o));
function put(c,o,quiet){o=clean(o);
  if(!REAL[c]&&isDemo()){(S.demo??=sampleData())[c]??={};S.demo[c][o.id]=o;bump();if(!quiet)render();return o}
  D[c][o.id]=o;pend[c][o.id]=1;if(c=='settings')S.cfg=null;saveLocal(c);bump();push(c,o.id);if(!quiet)render();return o}
function del(c,id){if(!REAL[c]&&isDemo()){delete S.demo[c][id];bump();render();return}
  delete D[c][id];pend[c][id]=1;saveLocal(c);bump();push(c,id);render()}
const setCfg=(o,quiet)=>put('settings',{...cfg(),...o},quiet);
function startReal(){if(!isDemo())return false;S.cfg=null;D.settings.main={...cfg(),started:true};S.cfg=null;put('settings',D.settings.main,true);S.demo=null;bump();return true}
/* One write at a time per document, six documents at once. */
const queue=[],busy=new Set();let active=0,failT;
function push(c,id){if(!S.cloud||!S.cloud.got[c])return;const k=c+'/'+id;if(!queue.includes(k))queue.push(k);pump()}
function pump(){while(active<6){const i=queue.findIndex(k=>!busy.has(k));if(i<0)break;const k=queue.splice(i,1)[0],[c,id]=k.split('/');busy.add(k);active++;setStatus('saving');
    const v=D[c][id],ref=S.cloud.db.collection(S.cloud.base+c).doc(id);
    (v?ref.set(v):ref.delete()).then(()=>{if(D[c][id]===v){delete pend[c][id];saveLocal(c)}else if(!queue.includes(k))queue.push(k)},e=>{console.warn('save failed',k,e.code);S.err=e.code;
      if(['unavailable','resource_exhausted'].includes(e.code)){clearTimeout(failT);failT=setTimeout(flush,6000+Math.random()*4000)}
      else if(!S.warned){S.warned=1;toast(e.code=='quota_exceeded'?'Online storage is full. Changes stay in this browser.':'This change could not be saved online. It is kept in this browser.')}
    }).finally(()=>{busy.delete(k);active--;if(!active&&!queue.length)setStatus(COLS.some(c=>Object.keys(pend[c]).length)?'waiting':'saved');pump()})}}
function flush(){if(S.cloud)COLS.forEach(c=>Object.keys(pend[c]).forEach(id=>push(c,id)))}
function setStatus(s){S.status=s;const e=document.getElementById('sync');if(e)e.textContent=syncText()}
const syncText=()=>({local:'Saved in this browser',connecting:'Connecting…',saving:'Saving…',saved:'Synced',waiting:'Waiting to sync',offline:'Saved in this browser, sync not reached'}[S.status]);
async function boot(){
  idb=await idbOpen();
  await Promise.all(COLS.map(async c=>{D[c]=await kvGet('col:'+c)||{};pend[c]=await kvGet('pend:'+c)||{}}));
  S.feed=await kvGet('feed')||{};S.cfg=null;
  const has=Object.keys(D.trades).length||Object.keys(D.accounts).length||cfg().started;
  if(!window.claude?.use){S.ready=true;return}
  S.status='connecting';if(has)S.ready=true;
  const t=setTimeout(()=>{S.ready=true;setStatus('offline');render()},10000);
  const[db,user]=await Promise.all([claude.use('db'),claude.use('user')]);const id=db&&user?await user.id():null;
  S.user=user;S.me=id||'me';
  if(!db||!id){clearTimeout(t);S.ready=true;setStatus('local');render();return}
  S.cloud={db,base:'data/users/'+id+'/lists/',got:{}};
  COLS.forEach(c=>db.collection(S.cloud.base+c).onSnapshot(s=>{
    const m={};s.docs.forEach(d=>m[d.id]=d.data());
    if(s.metadata.fromCache&&!Object.keys(m).length)return;
    for(const id in pend[c])if(c=='settings'&&m[id]&&D[c][id]&&!S.cloud.got[c])m[id]={...m[id],...D[c][id]};else if(D[c][id])m[id]=D[c][id];else delete m[id];
    D[c]=m;if(c=='settings'){S.cfg=null;applyTheme()}
    if(!s.metadata.fromCache&&!S.cloud.got[c]){S.cloud.got[c]=true;Object.keys(pend[c]).forEach(id=>push(c,id))}
    saveLocal(c);bump();
    if(S.cloud.got.trades&&S.cloud.got.accounts&&S.cloud.got.settings){clearTimeout(t);S.ready=true;if(!active&&!queue.length)setStatus('saved')}
    softRender()},e=>{clearTimeout(t);S.ready=true;setStatus('offline');softRender()}));
  const sub=(p,k)=>db.collection(p).onSnapshot(async s=>{S[k]=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));if(k=='feed'&&user.profiles){const ids=[...new Set(Object.values(S.feed).map(x=>String(x.uid)))].slice(0,100);try{S.people=await user.profiles(ids)||{}}catch{}}if(route.p=='community')softRender()},()=>{});
  sub('feed','feed');sub('likes','likes');
  [S.assets,S.dl,S.ai]=await Promise.all(['assets','downloads','sample'].map(n=>claude.use(n)));S.aiImg=(await Promise.resolve(S.ai?.limits?.()).catch(()=>null))?.images;softRender();
}
addEventListener('online',flush);
/* Shared feed */
function putFeed(k,id,o){if(S.cloud){const r=S.cloud.db.doc(k+'/'+id);return(o?r.set(clean(o)):r.delete()).catch(()=>toast('That could not be posted. You may only have view access.'))}
  if(o)S[k][id]=clean(o);else delete S[k][id];kvSet('feed',()=>S.feed);render()}
/* Pictures: uploaded where the page allows it, otherwise shrunk and kept with the entry. */
async function saveImage(file){if(!/^image\//.test(file.type))throw Error('Choose an image file.');
  const bm=await createImageBitmap(file).catch(()=>{throw Error('That image could not be read.')});
  const enc=(max,q)=>{const k=Math.min(1,max/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=bm.width*k;c.height=bm.height*k;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bm,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)};
  if(S.assets&&!isDemo()){const b=atob(enc(2000,.88).split(',')[1]),u=Uint8Array.from(b,c=>c.charCodeAt(0));return(await S.assets.upload(new Blob([u],{type:'image/jpeg'}))).id}
  for(const[m,q]of[[1300,.8],[1000,.72],[800,.62],[560,.55]]){const d=enc(m,q);if(d.length<(window.claude?.use?9e4:9e5))return d}return enc(400,.5)}
const imgSrc=i=>String(i).startsWith('data:image/')?i:'/_blob/'+encodeURIComponent(i);
async function download(name,data,type){
  if(window.claude?.use){if(!S.dl)return toast('Saving files is not available in this view.');try{await S.dl.save({filename:name,data});toast('Saved '+name)}catch(e){if(e.code!='declined')toast(e.code=='rate_limited'?'A save is already open. Try again in a moment.':'The file could not be saved here. Try in a desktop browser.')}return}
  const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
