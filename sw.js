const CACHE='festival-checklist-pwa-v2';
const scope=self.registration.scope;
const shell=['./','index.html','manifest.webmanifest','icon.svg','checklist.json','planning.js'].map(p=>new URL(p,scope).href);
self.addEventListener('install',event=>{event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(shell.map(u=>new Request(u,{cache:'reload'})));await self.skipWaiting()})())});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('festival-checklist-pwa-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})())});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(scope)||req.headers.has('authorization'))return;
 const navigation=req.mode==='navigate';
 const canonical=new URL(url.pathname,url.origin).href;
 if(!navigation&&!shell.includes(canonical))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);
 try{const res=await fetch(req);if(res.ok)await cache.put(navigation?new URL('index.html',scope).href:canonical,res.clone());else if(res.status>=500)throw Error('Server unavailable');return res}
 catch(e){return (await cache.match(navigation?new URL('index.html',scope).href:canonical))||new Response('Offline — open the app online first.',{status:503,headers:{'Content-Type':'text/plain'}})}
 })());
});
