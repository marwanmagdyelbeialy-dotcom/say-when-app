// The tracking engine: what was planned, what was done, and how it went. No screen code in here.
// A thing keeps its whole history. When its plan changes, the old plan is kept with its end date,
// so every past day is always judged by the plan that was in force on that day.
{
const {dk,fromK,plus,now:clock,pad}=Understand.dates;
let S={tasks:[],goals:[]},fake='',memo=new Map();
const now=()=>fake||clock(),min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const diff=(a,b)=>Math.round((fromK(a)-fromK(b))/864e5),last=m=>{const d=fromK(m.slice(0,7)+'-01');return new Date(d.getFullYear(),d.getMonth()+1,0).getDate()};
const addM=(m,i)=>{const d=fromK(m+'-01');d.setMonth(d.getMonth()+i);return dk(d).slice(0,7)},mEnd=m=>m+'-'+pad(last(m));
const FD0=(()=>{try{const l=new Intl.Locale(navigator.language);return((l.getWeekInfo?.()||l.weekInfo)?.firstDay??1)%7}catch{return 1}})();
// the first day of the week is remembered with the data, so weeks never shift between devices
const fd=()=>S.set?.fd??FD0;
const wk=k=>plus(k,-((fromK(k).getDay()-fd()+7)%7));

/* ---------- the plan on a given day ---------- */
const PF=['kind','days','per','every','dom','due','goal','unit','parts','times','time'],views=new WeakMap();
const at=(t,k)=>{if(t.old?.length)for(const s of t.old)if(k<=s.to){let v=views.get(s);if(!v||Object.getPrototypeOf(v)!==t){v=Object.assign(Object.create(t),{parts:undefined},s);views.set(s,v)}return v}return t};
const flex=c=>(c.kind==='weekly'&&!c.days.length)||(c.kind==='monthly'&&!c.dom);
const need=c=>c.kind==='once'?1:c.goal?c.goal:c.kind==='daily'?c.per||1:1;
const n=(t,k)=>t.log?.[k]||0;
const isDone=(t,k)=>t.kind==='once'?!!t.done:n(t,k)>=need(at(t,k));
const frac=(t,k)=>t.kind==='once'?+!!t.done:Math.min(1,n(t,k)/need(at(t,k)));
const doneK=t=>t.doneOn?t.doneOn:t.doneAt?dk(new Date(t.doneAt)):t.due;
const alive=(t,k)=>k>=(t.start||'0')&&k<=(t.end||'9')&&!t.skip?.[k];
const due=(c,k)=>{if(c.kind==='once')return c.due===k;if(flex(c))return false;if(c.kind==='daily')return true;if(c.kind==='weekly')return c.days.includes(fromK(k).getDay())&&(!(c.every>1)||Math.abs(Math.round(diff(wk(k),wk(c.start||k))/7))%c.every===0);if(c.kind==='monthly')return+k.slice(8)===Math.min(c.dom,last(k));return k.slice(5,7)===c.due.slice(5,7)&&+k.slice(8)===Math.min(+c.due.slice(8),last(k))};
const on=(t,k)=>t.kind==='once'?t.due===k:alive(t,k)&&due(at(t,k),k);
const rep=t=>t.kind!=='once'&&t.kind!=='yearly',running=t=>rep(t)&&(t.end||'9')>=now();
const samePlan=(a,b)=>PF.slice(0,9).every(f=>JSON.stringify(a[f]||0)===JSON.stringify(b[f]||0));
// change the plan from day "from" on; earlier days keep the plan they had
function replan(t,patch,from=now()){const old=Object.fromEntries(PF.map(f=>[f,structuredClone(t[f])]).filter(x=>x[1]!==undefined)),neu={...old,...patch};
 if(!samePlan(old,neu)&&t.kind!=='once'&&neu.kind!=='once'){
  // a changed number per week or month starts with that whole week or month, so it is judged as one piece
  if(from===now()&&flex(t)&&flex(neu)&&t.kind===neu.kind)from=t.kind==='weekly'?wk(from):from.slice(0,8)+'01';
  if(from>(t.start||'0')){const keep=(t.old||[]).filter(s=>s.to<plus(from,-1));t.old=[...keep,{...old,to:plus(from,-1)}]}else t.old=(t.old||[]).filter(s=>s.to<from)}
 Object.assign(t,neu);memo.clear();return t}

/* ---------- logging ---------- */
const bits=x=>{let c=0;while(x){c+=x&1;x>>=1}return c};
const mask=(t,k)=>t.pl?.[k]??(1<<Math.min(n(t,k),30))-1;
function setLog(t,k,v){t.log??={};v=Math.max(0,Math.round(v*100)/100);if(v)t.log[k]=v;else delete t.log[k];if(t.pl)delete t.pl[k];if(v&&t.skip)delete t.skip[k];const c=at(t,k);if(v>=(c.parts?.length||99)&&c.parts){(t.pl??={})[k]=(1<<c.parts.length)-1}memo.clear()}
function togglePart(t,k,i,to){const m=mask(t,k),b=1<<i,v=to===undefined?m^b:to?m|b:m&~b;t.log??={};t.pl??={};if(v){t.pl[k]=v;t.log[k]=bits(v)}else{delete t.pl[k];delete t.log[k]}if(v&&t.skip)delete t.skip[k];memo.clear()}

/* ---------- adding up one repeating thing between two days ----------
   got   how much was done, in whole times (3 of 5 prayers is 0.6 of a day)
   exp   how much could fairly be expected by now; today only counts once it is done
   plan  how much the plan asks for over the whole stretch                      */
function tally(t,a,b){const key=t.id+a+b,hit=memo.get(key);if(hit)return hit;const T=now(),r={got:0,exp:0,plan:0,amt:0,full:0,days:0,live:0,gone:0,skip:0,hits:[]},G={};
 for(let k=a;k<=b;k=plus(k,1)){const c=at(t,k),v=n(t,k),f=v?Math.min(1,v/need(c)):0;if(v){r.amt+=v;r.days++;r.got+=f;if(f>=1)r.full++;r.hits.push(k)}if(t.skip?.[k])r.skip++;if(k<=T)r.gone++;const al=alive(t,k);if(al&&k<=T)r.live++;
  if(flex(c)){const w=c.kind==='weekly',p=w?wk(k):k.slice(0,7),g=G[p+(c===t?'':'o')]??={p,w,c,d:0,f:0};if(al)g.d++;g.f+=f;continue}
  if(al&&due(c,k)){r.plan++;if(k<T)r.exp++;else if(k===T)r.exp+=f}}
 for(const g of Object.values(G)){const len=g.w?7:last(g.p),s=g.w?g.p:g.p+'-01',e=plus(s,len-1),full=g.c.per*g.d/len/(g.w&&g.c.every>1?g.c.every:1);r.plan+=full;if(s<=T){const miss=g.c.per-flexGot(t,g.p,g.w)-(e<T?0:diff(e,T)+(n(t,T)?0:1));r.exp+=Math.min(full,g.f+Math.max(0,miss))}}
 r.rate=r.exp>.001?Math.min(1,r.got/r.exp):r.got?1:null;memo.set(key,r);return r}
const flexGot=(t,p,w)=>{let c=0;const s=w?p:p+'-01',len=w?7:last(p);for(let i=0;i<len;i++)c+=frac(t,plus(s,i));return c};
// a flexible thing this week or month: how many done, how many days are left to do it
const period=(t,k)=>{const c=at(t,k),w=c.kind==='weekly',s=w?wk(k):k.slice(0,7)+'-01',len=w?7:last(k);let x=0;for(let i=0;i<len;i++)x+=isDone(t,plus(s,i))?1:0;return{c:x,per:c.per,left:len-diff(k,s),w}};
// the number people care about: visits, prayers, pages, dollars
const main=(t,r)=>{const c=t;return c.goal?{v:r.amt,u:c.unit}:c.kind==='daily'&&c.per>1?{v:r.amt,u:'times'}:{v:r.full,u:'times'}};
const partsOf=(t,a,b)=>{if(!t.parts?.length)return null;const P=t.parts.map(()=>0);let of=0;for(let k=a;k<=b&&k<=now();k=plus(k,1)){const m=t.pl?.[k];if(m)t.parts.forEach((_,i)=>P[i]+=m>>i&1);if(alive(t,k)&&(at(t,k).parts?.length)&&(m||!n(t,k))&&(k<now()||m))of++}return{P,of}};
// runs: days in a row, or weeks in a row for "3 times a week". Skipped days and today don't break a run.
function streak(t){const key='s'+t.id,h=memo.get(key);if(h)return h;const T=now(),z=at(t,T),ks=Object.keys(t.log||{}).sort(),r={cur:0,best:0,u:flex(z)?(z.kind==='weekly'?'weeks':'months'):z.kind==='daily'?'days':'times'};if(!ks.length)return r;let a=min(ks[0],t.start||ks[0]),c=0;
 if(flex(z)){const w=z.kind==='weekly';for(let p=w?wk(a):a.slice(0,7);p<=(w?T:T.slice(0,7));p=w?plus(p,7):addM(p,1)){const s=w?p:p+'-01',v=at(t,s),ok=flexGot(t,p,w)>=v.per-.001,open=w?plus(p,6)>=T:p===T.slice(0,7);if(ok)r.best=max(r.best,++c);else if(!open)c=0}}
 else for(let k=a;k<=T;k=plus(k,1)){if(n(t,k)&&isDone(t,k))r.best=max(r.best,++c);else if(k<T&&alive(t,k)&&due(at(t,k),k))c=0}
 r.cur=c;memo.set(key,r);return r}

/* ---------- ratings ----------
   Every repeating thing is rated by itself, then averaged, so a daily thing doesn't drown a weekly one.
   Important things count double. One-time tasks count together as one thing.
   Something tracked for only part of the stretch counts for that part. */
const SOLO=(a,b)=>{const T=now(),o={got:0,exp:0,list:[]};for(const t of S.tasks){if(t.kind==='once'){const k=t.done?(t.due||doneK(t)):t.due;if(!k||k<a||k>b)continue;if(t.done||k<T){o.exp++;o.got+=t.done?1:0;o.list.push(t)}}else if(t.kind==='yearly')for(let y=+a.slice(0,4);y<=+b.slice(0,4);y++){const m=t.due.slice(5),k=y+'-'+(m==='02-29'&&last(y+'-02')<29?'02-28':m);if(k<a||k>b||!alive(t,k)||k>T||(k===T&&!n(t,k)))continue;o.exp++;o.got+=n(t,k)?1:0}}return o};
function rate(a,b){const key='r'+a+b,h=memo.get(key);if(h)return h;let W=0,G=0,ev=0;const I=[],D=new Set();for(const t of S.tasks){if(!rep(t))continue;const r=tally(t,a,b);if(r.rate===null&&!r.plan)continue;const w=(t.pri>=2?2:1)*(r.gone?Math.max(.05,Math.min(1,(r.live||r.days)/r.gone)):1);if(r.rate!==null){W+=w;G+=w*r.rate;ev+=Math.max(r.exp,r.got)}r.hits.forEach(k=>D.add(k));I.push({t,...r,m:main(at(t,min(b,now())),r)})}
 const o=SOLO(a,b);if(o.exp){W+=1;G+=o.got/o.exp;ev+=o.exp}o.list.forEach(t=>D.add(t.due||doneK(t)));
 const x={score:ev>=3&&(D.size>1||ev>=6)&&W?Math.round(G/W*100):null,items:I,once:o};memo.set(key,x);return x}
const month=m=>rate(m+'-01',mEnd(m));
// one day: the average of everything that belonged to it
function dayP(k){const key='d'+k,h=memo.get(key);if(h!==undefined)return h;let s=0,c=0;const T=now();for(const t of S.tasks){if(t.kind==='once'){const d=t.done?(t.due||doneK(t)):t.due;if(d===k&&(t.done||k<=T)){c++;s+=+!!t.done}continue}const f=frac(t,k);if(f||on(t,k)){c++;s+=f}}const v=k>T||!c?null:s/c;memo.set(key,v);return v}
const year=y=>{const T=now(),M=Array.from({length:12},(_,i)=>{const m=y+'-'+pad(i+1);return m>T.slice(0,7)?null:month(m).score}),V=M.filter(x=>x!==null);return{M,score:V.length?Math.round(V.reduce((a,b)=>a+b,0)/V.length):null}};
const first=()=>{const h=memo.get('first');if(h)return h;let a=now();for(const t of S.tasks){if(t.start&&t.start<a)a=t.start;const l=Object.keys(t.log||{}).sort()[0];if(l&&l<a)a=l;if(t.doneAt&&doneK(t)<a)a=doneK(t)}memo.set('first',a);return a};

/* ---------- what belongs to a day ---------- */
const late=t=>{const d=now();if(t.kind==='once')return!t.done&&t.due&&t.due<d?t.due:'';if((t.kind!=='monthly'&&t.kind!=='yearly')||flex(t)||(t.end||'9')<d)return'';for(let i=1,done=n(t,d);i<=(t.kind==='yearly'?21:10);i++){const k=plus(d,-i);if(done)return'';if(on(t,k))return n(t,k)?'':k;done=n(t,k)}return''};
const nextT=(t,k)=>{const c=at(t,k);return c.kind==='daily'?(c.goal||c.parts?c.times?.[0]:c.times?.[n(t,k)])||'':c.time||''};
const order=k=>(a,b)=>(late(b)?1:0)-(late(a)?1:0)||(b.pri>=2)-(a.pri>=2)||(nextT(a,k)||'99').localeCompare(nextT(b,k)||'99')||a.at-b.at;
function day(k){const T=now(),o={todo:[],flex:[],any:[],done:[],skip:[]};for(const t of S.tasks){if(t.kind==='once'){if(t.done){if((doneK(t)===k)||(t.due===k&&k!==T&&doneK(t)<k))o.done.push(t)}else if(!t.due){if(k===T)o.any.push(t)}else if(t.due===k||(k===T&&t.due<k))o.todo.push(t);continue}
  if(t.skip?.[k]){o.skip.push(t);continue}const c=at(t,k);if(isDone(t,k)&&n(t,k)){o.done.push(t);continue}if(!alive(t,k)&&!n(t,k))continue;
  if(flex(c)){const p=period(t,k);if(n(t,k))o.todo.push(t);else if(p.c<p.per)(k===T&&p.left<=p.per-p.c?o.todo:k<T?o.skip:o.flex).push(t);continue}
  if(due(c,k)||n(t,k)||(k===T&&late(t)))o.todo.push(t)}
 o.skip=o.skip.filter(t=>t.skip?.[k]);const s=order(k);o.todo.sort(s);o.flex.sort(s);o.any.sort(s);const all=[...o.todo,...o.done];o.of=all.length;o.p=all.length?all.reduce((x,t)=>x+frac(t,k),0)/all.length:0;return o}
// things from the last days that were planned and have nothing logged at all
const blank=k=>k<first()?0:S.tasks.filter(t=>t.kind!=='once'&&on(t,k)&&!n(t,k)).length;

/* ---------- goals: something to reach in a year ("2027") or a month ("2027-01") ---------- */
// or by an exact date: g.by, with g.byT for a time and g.from for the day it began
const gFrom=g=>{const p=g.p||g;return g.by?min(g.from||g.start||g.by,g.by):p.length===4?p+'-01-01':p+'-01'},gTo=g=>{const p=g.p||g;return g.by||(p.length===4?p+'-12-31':mEnd(p))};
const hm=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};
const mine=(g,T=S.tasks)=>T.filter(t=>t.gid===g.id||g.tids?.includes(t.id));
const amtOf=(g,t,k)=>{const v=n(t,k),c=at(t,k);return g.count==='hand'?0:g.count==='sum'?v:c.goal?+(v>=c.goal):v};
function gsum(g,a,b,T){let s=0;for(const k in g.log)if(k>=a&&k<=b)s+=g.log[k];for(const t of mine(g,T))if(t.kind==='once'){if(t.done&&g.count==='times'){const k=doneK(t);if(k>=a&&k<=b)s++}}else for(const k in t.log)if(k>=a&&k<=b)s+=amtOf(g,t,k);return s}
function gstat(g,T){const a=gFrom(g),b=gTo(g),d=now(),st=min(max(a,g.start||a),b),over=d>b||(d===b&&!!g.by&&!!g.byT&&!fake&&hm()>=g.byT),soon=d<a,tot=diff(b,st)+1,gone=soon?0:over?tot:Math.max(0,diff(d,st)),s={a,b,st,over,soon,cur:0,kind:'check',p:0,e:gone/tot,left:Math.max(0,diff(b,max(d,a))+1)};
 if(g.target){s.kind='target';s.cur=(g.base||0)+gsum(g,a,b,T);s.p=s.cur/g.target;const b0=Math.min(1,((g.base||0)+(st>a?gsum(g,a,plus(st,-1),T):0))/g.target);s.e=b0+(1-b0)*s.e}
 else if(g.steps.length){s.kind='steps';s.cur=g.steps.filter(x=>x.d).length;s.p=s.cur/g.steps.length}
 else{const R=mine(g,T).filter(rep).map(t=>tally(t,st,b)).filter(r=>r.plan>0);if(R.length){s.kind='plan';const m=f=>R.reduce((x,r)=>x+f(r),0)/R.length;s.p=m(r=>Math.min(1,r.got/r.plan));s.e=m(r=>Math.min(1,r.exp/r.plan))}}
 s.done=!!g.done||s.p>=.9995;s.p=g.done?1:Math.min(1,s.p);const r=s.e>.001?s.p/s.e:1;s.st2=s.done?'done':over?'over':soon?'soon':s.kind==='check'?'check':gone<3&&r<1?'new':r>=1.08&&s.kind!=='plan'?'ahead':r>=.9?'on':r>=.6?'slip':'behind';return s}
const nice=x=>{if(x<=10)return Math.max(1,Math.ceil(x-.05));const u=10**(Math.floor(Math.log10(x))-1),q=x/u>50?5*u:u;return Math.ceil(x/q-.02)*q};
const MONEY=/^([$€£]|dollars?|euros?|pounds?|egp|usd|eur|gbp|aed|sar|riyals?|dirhams?|le)$/i;
// how often something has to happen to reach the target in time
function pace(g,cur=0){const a=max(now(),gFrom(g)),days=Math.max(1,diff(gTo(g),a)+1),rem=Math.max(0,g.target-cur),z={days:[],times:[],dom:0,every:1,time:'',due:'',parts:undefined};if(!g.target||g.count==='hand')return{...z,kind:'weekly',per:3,goal:0,unit:''};
 if(g.count==='times'){const w=rem/days*7;return w>6?{...z,kind:'daily',per:Math.min(12,Math.ceil(rem/days-.05)),goal:0,unit:''}:w>=.95?{...z,kind:'weekly',per:Math.min(7,Math.ceil(w-.1)),goal:0,unit:''}:{...z,kind:'monthly',per:Math.min(12,Math.max(1,Math.ceil(rem/days*30.4-.1))),goal:0,unit:''}}
 if(MONEY.test(g.unit))return days>45?{...z,kind:'monthly',dom:1,per:1,goal:nice(rem/(days/30.4)),unit:g.unit}:{...z,kind:'weekly',per:1,goal:nice(rem/(days/7)),unit:g.unit};return rem/days>=1?{...z,kind:'daily',per:1,goal:nice(rem/days),unit:g.unit}:{...z,kind:'weekly',per:1,goal:nice(rem/(days/7)),unit:g.unit}}

/* ---------- an honest opinion, from the person's own record first ---------- */
const LEVEL=['Comfortable','Doable','A challenge','Too much for now'],r1=x=>x>=20?Math.round(x):Math.round(x*10)/10,fm=x=>r1(x).toLocaleString();
const perWeek=c=>{const f=c.kind==='daily'?7:c.kind==='weekly'?(c.days.length||c.per)/(c.every||1):c.kind==='monthly'?(c.dom?1:c.per)/4.35:0;return{f,w:c.goal?f*c.goal:c.kind==='daily'?f*(c.per||1):f}};
const past=(t,f=k=>n(t,k),N=28)=>{const e=plus(now(),-1),a=max(plus(now(),-N),min(t.start||'9',Object.keys(t.log||{}).sort()[0]||'9'));if(a==='9'||a>e)return null;const days=diff(e,a)+1;if(days<10)return null;let s=0;for(let k=a;k<=e;k=plus(k,1))s+=f(k);return{w:s/days*7,days}};
const HARD=/dumbbell|stopwatch/;
const lvl=r=>r<=1.08?0:r<=1.4?1:r<=1.9?2:3;
// c: the plan being considered, t: the thing as it is now, if it already exists
function verdict(c,t){if(!rep(c))return null;const W=perWeek(c),u=c.goal?c.unit:'times',h=t&&!(c.goal&&c.unit!==t.unit)&&!(!!c.goal!==!!t.goal)&&c.kind!=='monthly'?past(t):null,day=c.kind==='daily',say=x=>day&&(c.goal||c.per>1)?`${fm(x/7)} ${u} a day`:`${fm(x)} ${u} a week`;
 if(h){const span=h.days>=27?'the last 4 weeks':`the last ${h.days} days`,r=W.w/Math.max(h.w,W.w*.05,.2),l=lvl(r);let tip=null;
  if(l>=2){if(c.goal)tip={goal:nice(Math.max(h.w*1.25/W.f,c.goal*.1))};else if(c.kind==='weekly'&&!c.days.length){const p=Math.min(c.per-1,Math.max(Math.floor(h.w)+1,Math.ceil(h.w*1.25)));if(p>0&&p<c.per)tip={per:p}}else if(day&&c.per===1){const p=Math.max(1,Math.min(6,Math.floor(h.w)+1));tip={kind:'weekly',days:[],per:p}}}
  return{l,label:LEVEL[l],say:h.w<.05?`You haven’t done this in ${span}. Start small and raise it once it sticks.`:`You averaged ${say(h.w)} over ${span}. `+['This keeps it there.','This is a small step up.','This asks for a clear step up.',`This is ${r>=2.8?'about '+Math.round(r)+' times':r>=1.95?'about double':'far above'} that.`][l],tip}}
 let l=1,s='',tip=null;const f=W.f,g=c.goal/(day?1:7/Math.max(1,f));
 if(HARD.test(c.icon||'')&&!c.goal){l=f>=6?3:f>3.5?2:1;s=f>=6?'That leaves no day to recover. Start with 3 and see how a month feels.':f>3.5?'A lot to start with. It works if you already train.':'A good start for something new.';if(f>=6)tip={kind:'weekly',days:[],per:3}}
 else if(/steps/i.test(c.unit)&&c.goal){l=g>=14000?3:g>=9500?2:1;s=g>=14000?'That’s two hours or more of walking a day.':g>=9500?'That’s over an hour of walking a day. Doable if you already move a lot.':'A steady daily amount.';if(l>2)tip={goal:8000}}
 else if(/pages/i.test(c.unit)&&c.goal){l=g>=60?3:g>=30?2:1;s=g>=30?'That can take an hour or more a day.':'That’s a short daily read.';if(l>2)tip={goal:20}}
 else if(/min/i.test(c.unit)&&c.goal){l=g>=150?3:g>=75?2:1;s=g>=75?'That’s a big part of a free evening, every time.':'That fits into most days.';if(l>2)tip={goal:45}}
 else if(/^h(ou)?rs?$/i.test(c.unit)&&c.goal){l=g>=4?3:g>=2?2:1;s=g>=2?'That’s a big part of a day. Be sure about it.':'That fits into most days.'}
 else s=f>=6?(c.cue?'Every day is easier when it follows something you already do, like this.':'New, and every day. It sticks better right after something you already do.'):'New for you, at a calm pace.';
 return{l,label:LEVEL[l],say:s,tip,fresh:true}}
const load=()=>{const A=S.tasks.filter(running),f=A.reduce((s,t)=>s+Math.min(1,perWeek(at(t,now())).f/7),0),r=rate(plus(now(),-28),plus(now(),-1)).score;return{n:Math.round(f),kept:r}};
function gverdict(g,T){if(gTo(g)<now()||g.done)return null;const s=gstat(g,T);if(!g.target)return g.steps.length?{l:null,say:`${g.steps.length} steps, ${s.left} days. That’s one every ${fm(s.left/g.steps.length)} days.`}:null;const rem=Math.max(0,g.target-s.cur),w=rem/(s.left/7),L=mine(g,T).filter(rep),d=w/7,u=g.unit||'times';if(!rem)return null;
 const need=d>=1?`${fm(d)} ${u} a day`:w>=1?`${fm(w)} ${u} a week`:s.left>45?`${fm(w*4.35)} ${u} a month`:`${fm(rem)} ${u} in ${s.left} days`;let h=null;if(g.count!=='hand'&&L.length){const P=L.map(t=>past(t,k=>amtOf(g,t,k))).filter(Boolean);if(P.length)h=P.reduce((x,p)=>x+p.w,0)}else if(g.count==='hand'&&Object.keys(g.log||{}).length>1&&!s.soon){const el=diff(now(),s.st)+1;if(el>=21)h=gsum(g,s.st,now())/el*7}
 if(h!==null&&h>0){const l=lvl(w/h);const got=d>=1?`${fm(h/7)} a day`:w>=1?`${fm(h)} a week`:`${fm(h*4.35)} a month`;return{l,label:LEVEL[l],say:`It needs ${need}. You’ve been doing ${got}.`,at:l>=2?nice(s.cur+h*1.2*s.left/7):0}}
 let l=null;if(g.count==='times')l=HARD.test(g.icon||'')?w>5.5?3:w>3.5?2:1:w>40?3:1;else if(/steps/i.test(u))l=d>=14000?3:d>=9500?2:1;else if(/pages/i.test(u))l=d>=60?3:d>=30?2:1;else if(/book/i.test(u))l=w>=1.5?3:w>=.7?2:1;else if(s.left<=10&&g.count==='hand')l=d>=1?3:2;
 return{l,label:l===null?'':LEVEL[l],say:`It needs ${need} from ${s.soon?'day one':'now on'}.`+(l===null?MONEY.test(u)?' Only you know if your budget has room for that.':'':''),at:0}}

/* ---------- the month in plain words, from the numbers only ---------- */
const DN=i=>new Date(2023,0,1+i,12).toLocaleDateString([],{weekday:'long'}),pc=x=>Math.round(x*100)+'%';
function words(m){const X=month(m),P=month(addM(m,-1)),o=[],I=X.items.filter(x=>x.rate!==null&&x.exp>=1.5).sort((a,b)=>b.rate-a.rate),cur=m===now().slice(0,7);if(X.score===null||!I.length)return o;const hi=I[0],lo=I.at(-1);
 if(hi.rate>=.75)o.push({k:'Strongest',t:hi.t,s:hi.rate>=.995?'everything you planned':pc(hi.rate)+' of what you planned'});
 if(lo!==hi&&lo.rate<.75)o.push({k:'Weakest',t:lo.t,s:lo.rate<.005?'not once':`${pc(lo.rate)} of what you planned`});
 let mv=null;for(const x of I){const y=P.items.find(z=>z.t===x.t);if(!y||y.rate===null||y.exp<3)continue;const d=x.rate-y.rate;if(Math.abs(d)>=.12&&(!mv||Math.abs(d)>Math.abs(mv.d)))mv={x,d}}if(mv)o.push({k:mv.d>0?'Most improved':'Slipped most',t:mv.x.t,s:`${mv.d>0?'up':'down'} ${Math.round(Math.abs(mv.d)*100)} points on last month`});
 for(const x of I){const q=partsOf(x.t,m+'-01',mEnd(m));if(!q||q.of<5)continue;const i=q.P.indexOf(Math.min(...q.P)),j=q.P.indexOf(Math.max(...q.P));if(q.P[j]-q.P[i]>=3)o.push({k:'Missed most often',t:x.t,s:`${x.t.parts[i]}, done on ${q.P[i]} of ${q.of} days`})}
 const W=Array.from({length:7},()=>[0,0]);for(let k=m+'-01';k<=mEnd(m)&&k<now();k=plus(k,1)){const v=dayP(k);if(v!==null){const w=W[fromK(k).getDay()];w[0]+=v;w[1]++}}const A=W.map((w,i)=>[i,w[1]>=3?w[0]/w[1]:null]).filter(x=>x[1]!==null).sort((a,b)=>b[1]-a[1]);if(A.length>4&&A[0][1]-A.at(-1)[1]>=.12)o.push({k:'Hardest day',s:`${DN(A.at(-1)[0])}, ${pc(A.at(-1)[1])} on average. Your best is ${DN(A[0][0])}, ${pc(A[0][1])}.`});
 return o}

/* ---------- reminders, as a calendar file: the phone's own calendar rings even when the app is closed ---------- */
function ics(o){const z=s=>String(s).replace(/([\\;,])/g,'\\$1').replace(/\n/g,'\\n'),dt=(k,t)=>k.replace(/-/g,'')+'T'+t.replace(':','')+'00',BD=['SU','MO','TU','WE','TH','FR','SA'],L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Say When//EN','CALSCALE:GREGORIAN'],st=new Date().toISOString().replace(/[-:]|\.\d+/g,'');
 const ev=(id,k,t,title,rule,txt)=>L.push('BEGIN:VEVENT','UID:'+id+'@say-when','DTSTAMP:'+st,'DTSTART:'+dt(k,t),'DURATION:PT10M','SUMMARY:'+z(title),...(rule?['RRULE:'+rule]:[]),...(txt?['DESCRIPTION:'+z(txt)]:[]),'TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+z(title),'TRIGGER:PT0M','END:VALARM','END:VEVENT');const T=now(),un=t=>t.end?';UNTIL='+t.end.replace(/-/g,'')+'T235959':'';
 if(o.check)ev('check',T,o.check,'Say When: log your day','FREQ=DAILY',o.url||'');if(o.month)ev('month',addM(T.slice(0,7),1)+'-01','10:00','Say When: see last month and set up this one','FREQ=MONTHLY;BYMONTHDAY=1',o.url||'');
 for(const t of S.tasks){if(o.off?.includes(t.id)||(t.end&&t.end<T))continue;const a=max(T,t.start||T);if(t.kind==='once'){if(!t.done&&t.due>=T&&t.time)ev(t.id,t.due,t.time,t.title);continue}if(t.kind==='daily')t.times.forEach((h,i)=>ev(t.id+'-'+i,a,h,t.parts?.[i]||t.title,'FREQ=DAILY'+un(t)));else if(t.time&&!flex(t)){let k=a;for(let i=0;i<800&&!on(t,k);i++)k=plus(k,1);if(!on(t,k))continue;ev(t.id,k,t.time,t.title,(t.kind==='weekly'?`FREQ=WEEKLY;INTERVAL=${t.every||1};WKST=${BD[fd()]};BYDAY=${t.days.map(d=>BD[d]).join(',')}`:t.kind==='monthly'?t.dom>28?`FREQ=MONTHLY;BYMONTHDAY=${Array.from({length:t.dom-27},(_,i)=>28+i).join(',')};BYSETPOS=-1`:`FREQ=MONTHLY;BYMONTHDAY=${t.dom}`:'FREQ=YEARLY')+un(t))}}
 L.push('END:VCALENDAR');const enc=new TextEncoder();return{n:L.filter(x=>x==='BEGIN:VEVENT').length,text:L.map(l=>{let out='',w=0;for(const ch of l){const b=enc.encode(ch).length;if(w+b>73){out+='\r\n ';w=1}out+=ch;w+=b}return out}).join('\r\n')+'\r\n'}}

// the next notifications one by one, so something already done is never asked for again. A phone keeps 64 at most.
function alerts(o,days=30,cap=60){const T=now(),d=new Date(),hm=pad(d.getHours())+':'+pad(d.getMinutes()),L=[],add=(id,k,h,title,body)=>{if(h&&(k>T||h>hm))L.push({id:id+'|'+k,k,h,title,body})};
 for(let i=0;i<=days;i++){const k=plus(T,i);if(o.check&&(i||!day(T).of||day(T).todo.length))add('check',k,o.check,'How did today go?','Log your day while you remember it.');if(o.month&&k.slice(8)==='01')add('month',k,'10:00','A new month','See how the last one went, then set up this one.');
  for(const t of S.tasks){if(o.off?.includes(t.id)||!on(t,k)||isDone(t,k)&&(t.kind==='once'||n(t,k)))continue;const c=at(t,k);if(t.kind==='daily')(c.times||[]).forEach((h,j)=>{if(c.parts?mask(t,k)>>j&1&&n(t,k):!c.goal&&n(t,k)>j)return;add(t.id+'-'+j,k,h,c.parts?.[j]||t.title,c.parts?t.title:c.goal?`${c.goal} ${c.unit}`:'')});else if(t.time&&!flex(c))add(t.id,k,t.time,t.title,'')}}
 for(const g of S.goals){if(!g.by||g.by<T||gstat(g).done)continue;const e=plus(T,days);for(const[i,s]of[[7,'One week left'],[1,'Due tomorrow'],[0,'Due today']]){const k=plus(g.by,-i);if(k>=T&&k<=e&&k>=(g.start||T))add('by'+i+'-'+g.id,k,i||!g.byT||g.byT>'10:00'?'09:00':'07:00',g.title,s+(!i&&g.byT?' at '+g.byT:''))}}
 L.sort((a,b)=>(a.k+a.h).localeCompare(b.k+b.h));if(L.length>cap){const z=L[cap-1];L.length=cap-1;L.push({...z,id:'end|'+z.k,title:'Your reminders pause here',body:'Open Say When once to keep them coming.'})}return L}

window.Core={alerts,use(s){S=s;memo.clear()},touch(){memo.clear()},setNow(k){fake=k||'';memo.clear()},now,min,max,diff,last,addM,mEnd,fd,FD0,wk,at,flex,need,n,isDone,frac,alive,on,rep,running,replan,setLog,togglePart,mask,tally,period,main,partsOf,streak,rate,month,dayP,year,first,late,nextT,day,blank,gFrom,gTo,mine,gsum,gstat,nice,MONEY,pace,verdict,load,gverdict,words,ics,doneK,perWeek};
}
