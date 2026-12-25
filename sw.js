// Keeps a copy of the app on the phone. Online: newest version. Offline or slow: the saved copy.
const N='say-when-1',FILES=['./','index.html','style.css','understand.js','core.js','store.js','app.js','geist.woff2','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(N).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('say-when-')&&x!==N).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
 const own=u.origin===location.origin,font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);if(!own&&!font)return;
 e.respondWith((async()=>{const c=await caches.open(N),hit=await c.match(r,{ignoreSearch:own});if(font&&hit)return hit;
  const net=fetch(r).then(x=>{if(x.ok||x.type==='opaque')e.waitUntil(c.put(r,x.clone()));return x});
  if(!hit)return net;net.catch(()=>{});return Promise.race([net.catch(()=>hit),new Promise(k=>setTimeout(()=>k(hit),2500))])})())});
