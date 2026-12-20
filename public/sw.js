const CACHE='chatapp-v20-owner-picture';
const ASSETS=['/','/manifest.webmanifest','/assets/icon-192.png','/assets/icon-512.png','/assets/icon-maskable-512.png','/assets/apple-touch-icon.png','/assets/favicon.png','/assets/logo.png','/assets/owner-muoneke.jpg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  // Online-only app: API and media are ALWAYS live network, never cached
  // or faked. Only the app shell/icons are cached so the installed app
  // can open without data (read-only last-known chats; sending needs data).
  // The SW never touches localStorage (saved login/theme/drafts stay).
  if(e.request.method!=='GET'||url.origin!==location.origin||
     url.pathname.startsWith('/api/')||url.pathname.startsWith('/media/'))return;
  e.respondWith(fetch(e.request).then(r=>{
      if(r&&r.ok){const copy=r.clone();
        caches.open(CACHE).then(c=>c.put(e.request,copy));}
      return r;})
    .catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))));
});
