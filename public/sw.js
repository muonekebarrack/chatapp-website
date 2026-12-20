const CACHE='chatapp-v22-no-code-popup';
const ASSETS=['/manifest.webmanifest','/assets/icon-192.png','/assets/icon-512.png','/assets/icon-maskable-512.png','/assets/apple-touch-icon.png','/assets/favicon.png','/assets/logo.png','/assets/owner-muoneke.jpg'];
/* A cached app shell is only trusted when it is a COMPLETE page: it ends
with </html>, contains the app root, and its <script> tags are balanced.
A truncated or mixed copy (which can render raw code as page text, as
seen on a phone after an update) is never cached and never served. */
function isCompleteShell(txt){
  if(!txt||txt.length<1000)return false;
  if(!/<\/html>\s*$/.test(txt))return false;
  if(txt.indexOf('id="app"')<0)return false;
  const opens=(txt.match(/<script[\s>]/g)||[]).length;
  const closes=(txt.match(/<\/script>/g)||[]).length;
  return opens>0&&opens===closes;
}
function shellResponse(txt){
  return new Response(txt,{headers:{'Content-Type':'text/html; charset=utf-8'}});
}
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(CACHE);
    /* Cache assets one by one: one missing icon must not block the
    whole service-worker update. */
    await Promise.all(ASSETS.map(a=>c.add(a).catch(()=>{})));
    try{
      const r=await fetch('/',{cache:'no-store'});
      if(r&&r.ok){
        const txt=await r.clone().text();
        if(isCompleteShell(txt))await c.put('/',shellResponse(txt));
      }
    }catch(err){}
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys()
    .then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  /* Online-only app: API and media are ALWAYS live network, never cached
  or faked. Only the app shell/icons are cached so the installed app
  can open without data. The SW never touches localStorage (saved
  login/theme/drafts stay). */
  if(e.request.method!=='GET'||url.origin!==location.origin||
     url.pathname.startsWith('/api/')||url.pathname.startsWith('/media/'))return;
  const isShell=e.request.mode==='navigate'||
    url.pathname==='/'||url.pathname==='/index.html';
  e.respondWith((async()=>{
    try{
      const r=await fetch(e.request);
      if(r&&r.ok){
        if(isShell){
          const type=r.headers.get('content-type')||'';
          if(type.indexOf('text/html')>-1){
            const copy=r.clone();
            e.waitUntil(copy.text().then(txt=>{
              if(!isCompleteShell(txt))return;
              return caches.open(CACHE).then(c=>c.put('/',shellResponse(txt)));
            }).catch(()=>{}));
          }
        }else{
          const copy=r.clone();
          e.waitUntil(caches.open(CACHE)
            .then(c=>c.put(e.request,copy)).catch(()=>{}));
        }
      }
      return r;
    }catch(err){
      const cached=await caches.match(e.request)||await caches.match('/');
      if(cached){
        if(!isShell)return cached;
        const txt=await cached.clone().text().catch(()=>'');
        if(isCompleteShell(txt))return cached;
        /* Broken cached shell: throw it away instead of showing code. */
        await caches.delete(CACHE).catch(()=>{});
      }
      if(isShell)return shellResponse(
        '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'+
        '<meta name="viewport" content="width=device-width,initial-scale=1">'+
        '<title>ChatApp</title></head><body style="font-family:sans-serif;'+
        'background:#0b141a;color:#e9edef;text-align:center;padding:48px 24px">'+
        '<h1>ChatApp</h1><p>No internet connection. Turn on your data, '+
        'then open ChatApp again.</p></body></html>');
      throw err;
    }
  })());
});
