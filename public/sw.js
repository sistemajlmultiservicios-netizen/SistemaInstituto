// Solo archivos públicos. Nunca almacenar sesiones, respuestas Supabase ni datos personales.
const CACHE='jlopez-shell-v180';
const ASSETS=['/offline.html','/style.css?v=180','/app.js?v=180','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png','/icons/maskable-512.png','/icons/apple-touch-icon.png'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('jlopez-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin)return;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req,{cache:'no-store'}).catch(()=>caches.open(CACHE).then(c=>c.match('/offline.html'))));
 }else if(ASSETS.includes(url.pathname+url.search)){
  event.respondWith(fetch(req,{cache:'no-cache'}).catch(()=>caches.open(CACHE).then(c=>c.match(req))));
 }
});
