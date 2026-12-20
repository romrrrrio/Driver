const CACHE='marshrut-kontrol-shell-v45-auto';
const ROOT=self.registration.scope;
const files=['index-v45.html','index-v44.html','index-v43.html','','index.html','finance.js','wallet.js',
  'guide.html','manifest.webmanifest','icon.svg','apple-touch-icon.png','icon-192.png',
  'icon-512.png','mk-icon-180.png','mk-icon-192.png','mk-icon-512.png'];
const urls=files.map(f=>new URL(f,ROOT).href);
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(urls.map(u=>new Request(u,{cache:'reload'}))))
    .then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('marshrut-kontrol-shell-') && k!==CACHE)
    .map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const req=e.request, u=new URL(req.url);
  if(req.method!=='GET' || u.origin!==self.location.origin || !u.href.startsWith(ROOT)) return;
  const clean=new URL(u);clean.search='';clean.hash='';
  if(req.mode==='navigate' && /^index-v[0-9]+\.html$/.test(clean.href.slice(ROOT.length))){
    e.respondWith((async()=>await (await caches.open('mk-approved-v1')).match(clean.href)||await (await caches.open(CACHE)).match(clean.href)||fetch(req))());return;
  }
  if(req.mode==='navigate') {
    e.respondWith((async()=>{
      const cache=await caches.open(CACHE), controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),2500);
      try {
        const r=await fetch(req,{signal:controller.signal});
        if(r.ok && (clean.href===ROOT || clean.href===new URL('index.html',ROOT).href)) {
          // The installed shell remains the offline fallback until the next worker activates.
          return r;
        }
        return r;
      } catch {
        return (await cache.match(clean.href)) ||
          (clean.href===ROOT || clean.href===new URL('index.html',ROOT).href
            ? await cache.match(new URL('index.html',ROOT).href) : null) ||
          new Response('Для першого відкриття цього розділу потрібен інтернет.',{status:503,
            headers:{'content-type':'text/plain; charset=utf-8'}});
      } finally {clearTimeout(timeout);}
    })());
    return;
  }
  if(!urls.includes(clean.href)) return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    return (await cache.match(clean.href)) || fetch(req);
  })());
});
