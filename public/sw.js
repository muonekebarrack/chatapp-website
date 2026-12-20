const CACHE='chatapp-v7-status-viewer-views';
const ASSETS=['/','/manifest.webmanifest','/assets/icon-192.png','/assets/icon-512.png','/assets/favicon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.pathname.startsWith('/api/')||url.pathname.startsWith('/media/'))return; // chat data always live; SW never clears the saved login (localStorage is untouched)
  e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();
    caches.open(CACHE).then(c=>c.put(e.request,copy));return r;})
    .catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))));
});
