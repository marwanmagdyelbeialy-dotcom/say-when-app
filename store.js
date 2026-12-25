// Saving. Every tap is written to this device at once, copied to a second place on the device,
// and sent to the person's own account when there is one. Nothing here draws anything.
//
// Everything is kept as small named records:
//   t_ID a thing or task, y_ID a goal, h_ID_YEAR one year of what was logged for it,
//   l_ lists, e_ own emojis, n_ notes, set settings.
// A year per record keeps each one small for ever, and lets two devices log different days without a clash.
{
const {now}=Understand.dates;
// the same content always gives the same text, on every device
const canon=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((o,i)=>(o[i]=v[i],o),{}):v);
const parse=v=>{try{return JSON.parse(v)}catch{return undefined}},obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const dayOk=k=>{if(!/^\d{4}-\d\d-\d\d$/.test(k))return false;const[y,m,d]=k.split('-').map(Number),z=new Date(y,m-1,d,12);return z.getFullYear()===y&&z.getMonth()===m-1&&z.getDate()===d};
const H=['log','pl','skip'];

/* ---------- repairing what is read, so one odd value can never break a screen ---------- */
const days=(o,f)=>{const r={};if(obj(o))for(const k in o)if(dayOk(k)){const v=f(o[k]);if(v)r[k]=v}return r},numb=v=>Number.isFinite(+v)&&+v>0?+v:0;
const KINDS=['daily','weekly','monthly','yearly','once'],int=(v,a,b,d)=>Number.isFinite(+v)?Math.max(a,Math.min(b,Math.round(+v))):d,day=v=>dayOk(v||'')?v:'',time=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:'';
const steps=a=>(Array.isArray(a)?a:[]).filter(obj).map(s=>({t:String(s.t??''),d:!!s.d}));
const plan=p=>{const o={...p};if('kind'in o&&!KINDS.includes(o.kind))o.kind='daily';if('days'in o)o.days=[...new Set((Array.isArray(o.days)?o.days:[]).filter(d=>Number.isInteger(d)&&d>=0&&d<7))].sort();if('per'in o)o.per=int(o.per,1,99,1);if('every'in o)o.every=int(o.every,1,52,1);if('dom'in o)o.dom=int(o.dom,0,31,0);if('goal'in o)o.goal=numb(o.goal);if('unit'in o)o.unit=String(o.unit??'');if('due'in o)o.due=day(o.due);if('time'in o)o.time=time(o.time);if('times'in o)o.times=(Array.isArray(o.times)?o.times:[]).filter(x=>time(x));if('parts'in o&&!(Array.isArray(o.parts)&&o.parts.length&&o.parts.length<=30))delete o.parts;else if(o.parts)o.parts=o.parts.map(String);return o};
const cleanT=t=>{const o=plan({...Understand.blank(),steps:[],notes:'',...t});o.title=String(o.title??'')||'Untitled';o.at=Number.isFinite(+o.at)?+o.at:0;o.start=day(o.start);o.end=day(o.end);if(!o.end)delete o.end;o.steps=steps(o.steps);o.done=!!o.done;o.doneAt=numb(o.doneAt);if(o.doneOn&&!dayOk(o.doneOn))delete o.doneOn;if(o.kind==='yearly'&&!o.due)o.due=o.start||now();o.log=days(o.log,numb);const pl=days(o.pl,v=>v>>>0),sk=days(o.skip,v=>v?1:0);if(Object.keys(pl).length)o.pl=pl;else delete o.pl;if(Object.keys(sk).length)o.skip=sk;else delete o.skip;if(Array.isArray(o.old)&&o.old.length)o.old=o.old.filter(s=>obj(s)&&dayOk(s.to)).map(plan).sort((a,b)=>a.to<b.to?-1:1);if(!o.old?.length)delete o.old;return o};
const cleanG=g=>({icon:'star',unit:'',count:'hand',...g,title:String(g.title??'')||'Untitled',at:Number.isFinite(+g.at)?+g.at:0,p:/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(g.p)?g.p:now().slice(0,4),target:numb(g.target),base:numb(g.base),steps:steps(g.steps),tids:(Array.isArray(g.tids)?g.tids:[]).map(String),done:!!g.done,log:days(g.log,v=>Number.isFinite(+v)?+v:0)});

/* ---------- the whole state as records, and back ---------- */
const split=(id,x,o)=>{const Y={},r={...x};for(const f of H){delete r[f];for(const k in x[f]||{})((Y[k.slice(0,4)]??={})[f]??={})[k]=x[f][k]}for(const y in Y)o['h_'+id+'_'+y]=canon(Y[y]);return canon(r)};
function flat(s){const o={};for(const k in s.orph||{})o[k]=s.orph[k];o.set=canon(s.set);for(const x of s.tasks)o['t_'+x.id]=split(x.id,x,o);for(const x of s.goals)o['y_'+x.id]=split(x.id,x,o);s.lists.forEach((x,n)=>o['l_'+x.id]=canon({...x,n}));for(const x of s.emos)o['e_'+x.id]=canon(x);for(const y in s.notes)if(s.notes[y])o['n_'+y]=canon(s.notes[y]);return o}
// anything that can't be read is kept as it is, never thrown away
function unflat(o,fresh,upgrade){const s=fresh(),L=[],T=[],g=[],own={},hist=[],orph={};for(const[k,v]of Object.entries(o)){const x=parse(v),p=k.slice(0,2);if(x===undefined||x===null){orph[k]=v;continue}
  if(k==='set'&&obj(x))s.set={...s.set,...x};else if(p==='n_')s.notes[k.slice(2)]=String(x);else if(!obj(x))orph[k]=v;else if(p==='h_')hist.push([k,x,v]);else if(p==='t_')T.push({...x,id:k.slice(2)});else if(p==='y_')s.goals.push(own[k.slice(2)]=cleanG({...x,id:k.slice(2)}));else if(p==='l_')L.push({...x,id:k.slice(2)});else if(p==='e_'&&typeof x.src==='string')s.emos.push({...x,id:k.slice(2),name:String(x.name??'')});else if(k[0]==='g')g.push(x);else orph[k]=v}
 s.tasks=T.map(t=>own[t.id]=cleanT(upgrade(t,g)));
 for(const[k,x,v]of hist){const i=k.lastIndexOf('_'),t=own[k.slice(2,i)];if(!t){orph[k]=v;continue}const c=t.kind?cleanT({...t,log:x.log,pl:x.pl,skip:x.skip}):cleanG({...t,log:x.log});for(const f of H)if(c[f])for(const d in c[f])(t[f]??={})[d]=c[f][d]}
 const by=(a,b)=>a.at-b.at||(a.id<b.id?-1:1);s.tasks.sort(by);s.goals.sort(by);s.emos.sort(by);if(L.length)s.lists=L.sort((a,b)=>a.n-b.n);if(Object.keys(orph).length)s.orph=orph;return s}
// records written by an earlier version held the whole history inside the thing itself
function expand(o){const r={...o};for(const k in o)if((k[0]==='t'||k[0]==='y')&&/"(log|pl|skip)":/.test(o[k])){const x=parse(o[k]);if(!obj(x)||!H.some(f=>obj(x[f])))continue;const h={};r[k]=split(k.slice(2),x,h);for(const i in h)r[i]=r[i]===undefined?h[i]:hist3(undefined,r[i],h[i])}return r}

/* ---------- bringing two devices together: base is what both last agreed on ---------- */
const eq=(a,b)=>a===b||canon(a??null)===canon(b??null);
function obj3(b,m,t){const r={};b=obj(b)?b:{};for(const k of new Set([...Object.keys(m),...Object.keys(t)])){const v=eq(m[k],b[k])?t[k]:eq(t[k],b[k])?m[k]:obj(m[k])&&obj(t[k])?obj3(b[k],m[k],t[k]):m[k]===undefined?t[k]:t[k]===undefined||canon(m[k])>canon(t[k])?m[k]:t[k];if(v!==undefined)r[k]=v}return r}
const bits=x=>{let c=0;for(;x;x&=x-1)c++;return c};
// day by day; on the very same day, prayers ticked on either device both count and the larger amount stays
function hist3(bv,mv,tv){const[b,m,t]=[bv,mv,tv].map(v=>parse(v??'{}')||{}),D=new Set(),r={};for(const x of[b,m,t])for(const f of H)for(const k in x[f]||{})D.add(k);const get=(x,k)=>H.map(f=>x[f]?.[k]);
 for(const k of D){const B=get(b,k),M=get(m,k),T=get(t,k);let v=eq(M,B)?T:eq(T,B)?M:null;if(!v){if(M[1]||T[1]){const x=(M[1]&T[1])|(M[1]&~B[1])|(T[1]&~B[1]);v=[bits(x)||undefined,x||undefined,undefined]}else{const x=Math.max(M[0]||0,T[0]||0);v=[x||undefined,undefined,x?undefined:M[2]||T[2]||undefined]}}H.forEach((f,i)=>{if(v[i])(r[f]??={})[k]=v[i]})}
 return Object.keys(r).length?canon(r):undefined}
function rec3(k,b,m,t){if(m===t||t===b)return m;if(m===b)return t;if(k.startsWith('h_'))return hist3(b,m,t);if(m===undefined)return undefined;if(t===undefined)return m;const M=parse(m),T=parse(t);return obj(M)&&obj(T)?canon(obj3(parse(b??'{}'),M,T)):m>t?m:t}
function merge(b,m,t){const r={};for(const k of new Set([...Object.keys(m),...Object.keys(t)])){const v=rec3(k,b[k],m[k],t[k]);if(v!==undefined)r[k]=v}return r}
const same=(a,b)=>{const A=Object.keys(a);return A.length===Object.keys(b).length&&A.every(k=>a[k]===b[k])};

/* ---------- the second place on the device, which also keeps older copies ---------- */
function shelf(name='say-when'){let db=null;const open=()=>db??=new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onsuccess=()=>{r.result.onclose=()=>db=null;r.result.onversionchange=()=>{r.result.close();db=null};ok(r.result)};r.onerror=()=>{db=null;no(r.error)}});
 const run=async(mode,f)=>{const d=await open();return new Promise((ok,no)=>{const t=d.transaction('k',mode),q=f(t.objectStore('k'));t.oncomplete=()=>ok(q?.result);t.onabort=t.onerror=()=>no(t.error)})};
 return{get:k=>run('readonly',s=>s.get(k)),keys:()=>run('readonly',s=>s.getAllKeys()),
  async keep(rec,today){await run('readwrite',s=>{s.put(rec,'now');return s.put(rec,'day-'+today)});const K=(await this.keys()).filter(k=>/^day-/.test(k)).sort().reverse(),M=new Set(),out=[];K.forEach((k,i)=>{const m=k.slice(4,11);if(i<14)return M.add(m);if(M.has(m)||M.size>=14)out.push(k);else M.add(m)});if(out.length)await run('readwrite',s=>{out.forEach(k=>s.delete(k))})}}}

/* ---------- the keeper ---------- */
// Every single value (one tick, one amount, one title) is a cell with its own stamp: "value|count.window".
// The count is always higher than any count seen before, so the newest change wins, the same way on every device,
// in whatever order things arrive, and without trusting any clock. Removing leaves an empty cell, so nothing comes back.
// Each device holds everything and sends whatever the account is missing, so a write that got lost is simply sent again.
const bitsOf=m=>{const r=[];for(let i=0;i<31;i++)if(m>>>i&1)r.push(i);return r};
function cellsOf(k,str){const o={};if(str===undefined)return o;const x=parse(str);if(k.startsWith('n_')&&typeof x==='string')return{_:str};if(!obj(x))return{_r:JSON.stringify(str)};
 if(k.startsWith('h_')){for(const d in x.pl||{}){const e=d.slice(5,7)+d.slice(8);for(const i of bitsOf(x.pl[d]))o[e+'.'+i]='1'}for(const d in x.log||{})if(!(x.pl?.[d]&&bits(x.pl[d])===x.log[d]))o[d.slice(5,7)+d.slice(8)]=JSON.stringify(x.log[d]);for(const d in x.skip||{})o[d.slice(5,7)+d.slice(8)+'s']='1';return o}
 o._='1';for(const i in x)if(x[i]!==undefined&&x[i]!==null)o['='+i]=canon(x[i]);return o}
const val=c=>c.slice(0,c.lastIndexOf('|')),cnt=c=>parseInt(c.slice(c.lastIndexOf('|')+1),36)||0,win=c=>c.slice(c.lastIndexOf('.')+1);
function docOf(k,c){if(c._r&&val(c._r))return parse(val(c._r));if(k.startsWith('n_'))return c._&&val(c._)||undefined;
 if(k.startsWith('h_')){const y=k.slice(k.lastIndexOf('_')+1),r={},n={};let any=false;for(const e in c){const v=val(c[e]);if(!v)continue;any=true;const d=y+'-'+e.slice(0,2)+'-'+e.slice(2,4);if(e[4]==='.')n[d]=(n[d]||0)|1<<+e.slice(5);else if(e[4]==='s')(r.skip??={})[d]=1;else(r.log??={})[d]=parse(v)}for(const d in n){(r.pl??={})[d]=n[d]>>>0;(r.log??={})[d]??=bits(n[d])}return any?canon(r):undefined}
 if(!c._||!val(c._))return undefined;const r={};for(const i in c)if(i[0]==='='){const v=val(c[i]);if(v)r[i.slice(1)]=parse(v)}return canon(r)}
const newer=(a,b)=>{const x=cnt(a),y=cnt(b);if(x!==y)return x>y;const p=win(a),q=win(b);return p!==q?p>q:val(a)>val(b)};
// brings the cells of one record into another; says whether anything changed
const into=(a,b)=>{let ch=false;for(const e in b)if(a[e]!==b[e]&&(a[e]===undefined||newer(b[e],a[e]))){a[e]=b[e];ch=true}return ch};
const goodCells=x=>obj(x)&&Object.values(x).every(v=>typeof v==='string'&&/\|[0-9a-z]+\.[a-z0-9]*$/.test(v));

// io: {key, oldKeys, store, shelf, fresh, upgrade, get, set, changed, status}
function Keeper(io){const{key,store,fresh,upgrade}=io,me0=Math.random().toString(36).slice(2,6);let C={},R=null,f={},text={},top=2,stamp=0,remote=null,busy=false,again=false,stuck={},tries=0,shT=0,paused=false;const st={local:true,shelf:null,account:false,waiting:0,refused:0,at:0};
 const ser=k=>text[k]??=canon(C[k]),open=()=>R?Object.keys(C).filter(k=>ser(k)!==R[k]):[];
 const tell=()=>{const o=open();st.refused=o.filter(k=>stuck[k]===ser(k)).length;st.waiting=o.length-st.refused;io.status?.({...st})};
 const see=c=>{for(const e in c){const n=cnt(c[e]);if(n>top)top=n}};
 const join=D=>{const ch=[];for(const k in D)if(goodCells(D[k])){see(D[k]);if(into(C[k]??={},D[k])){delete text[k];ch.push(k)}}return ch};
 // what changed on screen since last time gets a new stamp; what was filled in by itself gets the lowest one
 const mark=(from,to,n)=>{for(const k of new Set([...Object.keys(from),...Object.keys(to)])){if(from[k]===to[k])continue;const a=cellsOf(k,from[k]),b=cellsOf(k,to[k]),c=C[k]??={};for(const e of new Set([...Object.keys(a),...Object.keys(b)]))if(a[e]!==b[e])c[e]=(b[e]??'')+'|'+n.toString(36)+'.'+me0;delete text[k]}};
 const plain=(F,n,only)=>{const D={};for(const k in F)if(!only||only(k)){const c=cellsOf(k,F[k]);for(const e in c)c[e]+='|'+(typeof n==='function'?n(k):n).toString(36)+'.';D[k]=c}return D};
 const fill=()=>{const D=plain(f,0);for(const k in D)for(const e in D[k])if(C[k]?.[e]===undefined){(C[k]??={})[e]=D[k][e];delete text[k]}};
 const docs=c=>{const o={};for(const k in c){const v=docOf(k,c[k]);if(v!==undefined)o[k]=v}return o};
 const show=()=>{io.set(unflat(docs(C),fresh,upgrade));f=flat(io.get());fill()};
 // records of the first versions, turned into cells
 const old=(F,n)=>{const has=p=>Object.keys(F).some(k=>k.startsWith(p));return plain(flat(unflat(expand(F),fresh,upgrade)),n,k=>k==='set'?'set'in F:k.startsWith('l_')?has('l_'):true)};
 const cellsIn=j=>{if(obj(j?.c))return j.c;if(!obj(j?.f))return null;const d=new Set((Array.isArray(j.d)?j.d:[]).map(k=>k.slice(2)));return old(j.f,k=>k==='set'?d.has('t')?2:1:[...d].some(i=>i&&(k.slice(2)===i||k.startsWith('h_'+i+'_')))?2:1)};
 const readStore=k=>{try{return parse(store.getItem(k)||'')}catch{}};
 function write(){if(paused)return;let moved=false;try{if(+(store.getItem(key+':at')||0)>stamp){const j=readStore(key);if(j?.c&&join(j.c).length){show();moved=true}stamp=Math.max(stamp,+j?.at||0)}}catch{}
  stamp=Math.max(Date.now(),stamp+1);st.local=false;try{store.setItem(key,JSON.stringify({v:3,at:stamp,c:C}));store.setItem(key+':at',String(stamp));st.local=true;st.at=stamp}catch(e){console.warn('This browser has no room to save',e)}
  const go=()=>{shT=0;return io.shelf?.keep({v:3,at:stamp,c:C},now()).then(()=>{st.shelf=true;st.at=stamp;tell()},e=>{st.shelf=false;console.warn('Second copy failed',e);tell()})};if(!st.local){clearTimeout(shT);go()}else if(!shT)shT=setTimeout(go,300);tell();if(moved)io.changed?.('tab')}
 const limit=(p,ms)=>{let t;return Promise.race([p,new Promise((_,no)=>t=setTimeout(()=>no({code:'timeout'}),ms))]).finally(()=>clearTimeout(t))};
 const me={status:()=>({...st}),flat:()=>f,cells:()=>{const o={};for(const k in C)o[k]=ser(k);return o},
  load(){let c=null;for(const k of[key,...(io.oldKeys||[])]){const j=readStore(k);c=cellsIn(j);if(c){if(j.c)stamp=+j.at||0;break}}if(c){join(c);show()}else{f=flat(io.get());fill()}return!!c},
  // the second copy is always joined in, so a cleared or damaged browser store loses nothing
  async rescue(){let r;try{r=await io.shelf?.get('now')}catch{return false}if(!obj(r?.c)||!join(r.c).length)return false;const a=f;show();write();me.push();if(same(a,f))return false;io.changed?.('rescue');return true},
  save(){if(paused)return;const x=flat(io.get());if(!same(x,f)||!stamp){mark(f,x,++top);f=x;write()}me.push()},
  pause(v){paused=v;if(v)clearTimeout(me.t)},
  // another tab or window saved something
  reread(){if(paused)return false;const j=readStore(key);if(!j?.c||!(+j.at>stamp))return false;stamp=+j.at;if(!join(j.c).length)return false;show();io.changed?.('tab');me.push();return true},
  async push(){if(!remote||!R)return;if(busy){again=true;return}busy=true;let fail=null;
   try{for(let k;!paused&&remote&&(k=open().filter(k=>stuck[k]!==ser(k)).sort((a,b)=>(b.startsWith('h_')-a.startsWith('h_'))||(a<b?-1:1))[0]);){const v=ser(k);try{await limit(remote.doc(k).set({c:v}),30000)}catch(e){if(['invalid_argument','quota_exceeded','transform_error'].includes(e?.code)){stuck[k]=v;console.warn('The account refused',k,e);continue}throw e}if(R)R[k]=v;tries=0}}catch(e){fail=e}busy=false;tell();
   if(fail){const ms=Math.min(300000,4000*2**tries++);console.warn('Will save again in '+ms/1000+' s',fail);clearTimeout(me.t);me.t=setTimeout(()=>me.push(),ms)}else if(again){again=false;me.push()}},
  attach(col){remote=col;st.account=true;tell()},detach(){remote=null;R=null;st.account=false;tell()},
  nudge(){tries=0;clearTimeout(me.t);me.push()},
  // everything the account holds: [{id,c}], or {id,v} from the first versions
  take(list){if(paused)return;const T={},D={},O={};for(const d of list)if(typeof d.c==='string'){T[d.id]=d.c;if(!C[d.id]||ser(d.id)!==d.c){const x=parse(d.c);if(goodCells(x))D[d.id]=x}}else if(typeof d.v==='string')O[d.id]=d.v;
   R=T;let ch=join(D);if(Object.keys(O).length)ch=ch.concat(join(old(O,1)));if(ch.length){const a=f;show();write();if(!same(a,f))io.changed?.('account')}tell();me.push()},
  file:()=>canon({app:'say-when',v:3,at:Date.now(),f}),
  // checks a backup before anything is replaced
  open(txt){const j=typeof txt==='string'?parse(txt):txt,F=obj(j?.f)?j.f:obj(j?.c)?docs(j.c):null;if(!F||!Object.keys(F).some(k=>/^(t|y)_/.test(k)))return null;return unflat(expand(F),fresh,upgrade)},
  async copies(){try{return(await io.shelf.keys()).filter(k=>/^day-/.test(k)).map(k=>k.slice(4)).sort().reverse()}catch{return[]}},copy:d=>io.shelf.get('day-'+d)};
 return me}
window.Store={flat,unflat,expand,merge,canon,shelf,Keeper,cleanT};
}
