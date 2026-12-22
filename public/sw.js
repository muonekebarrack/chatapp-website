const CACHE='muchat-v40-signup-phone';
const ASSETS=['/manifest.webmanifest','/assets/icon-192.png?v=30','/assets/icon-512.png?v=30','/assets/icon-maskable-512.png?v=30','/assets/apple-touch-icon.png?v=30','/favicon.ico?v=30','/assets/favicon.png?v=30','/assets/favicon-48.png?v=30','/assets/favicon-96.png?v=30','/assets/favicon-192.png?v=30','/assets/logo.png?v=30','/assets/mubot-avatar.jpg?v=33'];
/* v40: SIGNUP_PHONE — phone number field clearly visible on signup (hidden class+attribute synced, static phone inputs before app.js loads, phone near top of form). v39: SIGNUP_ENTER — after creating an account the person goes straight into chats and stays signed in: an early Create account tap before app.js loads is held and run when ready (no form reload back to sign-in), a late 401 for an old session cannot end a fresh signup session, and a service-worker update never reloads mid-signup. v38: SIGNUP_TAP — Create account is a big full-width button with an inline tap handler that works before app.js loads on slow data; v37 SEO Google pages kept. v36: Mubot smarter — conversation context follow-ups, bigger subject/coding/grammar/business/health/Nigerian knowledge, quiz/flashcards/timetables/CV help, structured clarifying fallback; replies ONLY when data/internet is on (navigator.onLine + /api/ping, offline messages queue with plain notice, viewing offline allowed; built-in brain, no live browsing). v35: Settings arranged — polished WhatsApp-like layout (centred About bubble with tail, 120px photo with camera badge attached bottom-right, centred name/username, consistent 20px rows with inset dividers, segmented Light/Dark/System theme control); root cause was the critical '#settingsScreen *' margin/padding reset outranking every .set-* class rule. v34: Mubot pictures + voice notes (attach/camera any-size picture with preview/caption and honest client-side analysis/OCR when available; mic voice note with timer/playback and speech transcription when available). v33: Mubot smart AI assistant above the green + button (assignment mode, captions, maths, business ideas; built-in, no live internet, not a contact). v32: Settings page — every Settings/About class styled in critical CSS, full-screen above chat/composer, inner-layout guard. v31: profile layer — sheets/settings/about are solid body-level overlays, one at a time, no outer layer showing through. v30: MuChat icon text (ChatApp word removed from icon artwork, ?v=30 cache-bust; contacts-private/login/calls unchanged). v29: contacts privacy — no all-users/discover list; Select contact, New chat/group/broadcast/forward/call pickers show only contacts the signed-in user manually added (existing chats/group members remain), and /api/users is exact phone/username lookup only. v28: renamed ChatApp -> MuChat (same live link, sessions and data unchanged). v27: any picture accepted — profile/signup/chat/channel/status photos are resized+compressed on the phone, never refused for size. v26: owner picture/bio removed from app UI; owner picture is
the primary Google/OG image only. v25: ?login=1 / ?fresh=1 forces manual old-account sign-in (no auto
login); normal link keeps sign-in-once. v24: sign-in to the old account
is the default first screen;
the shell must carry that copy + Google icons to be trusted. v23: the main app code lives in external /app.js, NOT inline in the
page. Even a truncated/mixed cached HTML shell therefore has no app
code in it to render as page text. A cached shell is only trusted when
it is a COMPLETE page that loads /app.js; a cached /app.js is only
trusted when it is complete, valid-looking JavaScript. */
function isCompleteShell(txt){
  if(!txt||txt.length<1000)return false;
  if(!/<\/html>\s*$/.test(txt))return false;
  if(txt.indexOf('id="app"')<0)return false;
  if(txt.indexOf('src="/app.js"')<0)return false;
  if(txt.indexOf('Sign in to your old MuChat account')<0)return false;
  if(txt.indexOf('favicon-48.png')<0)return false;
  if(txt.indexOf('id="critical"')<0)return false;
  if(txt.indexOf('SETTINGS_PAGE')<0)return false;
  if(txt.indexOf('MUBOT')<0)return false;
  if(txt.indexOf('MUBOT_MEDIA')<0)return false;
  if(txt.indexOf('SETTINGS_ARRANGED')<0)return false;
  if(txt.indexOf('MUBOT_SMARTER')<0)return false;
  if(txt.indexOf('SIGNUP_TAP')<0)return false;
  if(txt.indexOf('SIGNUP_ENTER')<0)return false;
  if(txt.indexOf('SIGNUP_PHONE')<0)return false;
  const opens=(txt.match(/<script[\s>]/g)||[]).length;
  const closes=(txt.match(/<\/script>/g)||[]).length;
  return opens>0&&opens===closes;
}
function isValidAppJs(txt){
  if(!txt||txt.length<10000)return false;
  if(txt.indexOf('</html>')>-1||txt.indexOf('<!DOCTYPE')>-1)return false;
  return txt.indexOf("'use strict'")>-1&&
    txt.indexOf('serviceWorker')>-1&&
    txt.indexOf('showAuth')>-1&&
    txt.indexOf('FORCE_MANUAL_LOGIN')>-1&&
    txt.indexOf('ANY_PICTURE')>-1&&
    txt.indexOf('CONTACTS_PRIVATE')>-1&&
    txt.indexOf('PROFILE_LAYER')>-1&&
    txt.indexOf('SETTINGS_PAGE')>-1&&
    txt.indexOf('MUBOT')>-1&&
    txt.indexOf('MUBOT_MEDIA')>-1&&
    txt.indexOf('SETTINGS_ARRANGED')>-1&&
    txt.indexOf('MUBOT_SMARTER')>-1&&
    txt.indexOf('SIGNUP_TAP')>-1&&
    txt.indexOf('SIGNUP_ENTER')>-1&&
    txt.indexOf('SIGNUP_PHONE')>-1&&
    txt.indexOf('__muchatSetAuthMode')>-1;
}
function shellResponse(txt){
  return new Response(txt,{headers:{'Content-Type':'text/html; charset=utf-8'}});
}
function appJsResponse(txt){
  return new Response(txt,{headers:{'Content-Type':'text/javascript; charset=utf-8'}});
}
async function cacheFresh(c,path,validate,make){
  try{
    const r=await fetch(path,{cache:'no-store'});
    if(r&&r.ok){
      const txt=await r.clone().text();
      if(validate(txt))await c.put(path,make(txt));
    }
  }catch(err){}
}
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(CACHE);
    /* Cache assets one by one: one missing icon must not block the
    whole service-worker update. */
    await Promise.all(ASSETS.map(a=>c.add(a).catch(()=>{})));
    await cacheFresh(c,'/',isCompleteShell,shellResponse);
    await cacheFresh(c,'/app.js',isValidAppJs,appJsResponse);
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
  or faked. Only the app shell/app.js/icons are cached so the installed
  app can open without data. The SW never touches localStorage (saved
  login/theme/drafts stay). */
  if(e.request.method!=='GET'||url.origin!==location.origin||
     url.pathname.startsWith('/api/')||url.pathname.startsWith('/media/'))return;
  const isShell=e.request.mode==='navigate'||
    url.pathname==='/'||url.pathname==='/index.html';
  const isAppJs=url.pathname==='/app.js';
  e.respondWith((async()=>{
    try{
      /* Shell and app.js always revalidate against the network so an
      update is never mixed with a stale copy. */
      const r=(isShell||isAppJs)
        ?await fetch(e.request,{cache:'no-store'})
        :await fetch(e.request);
      if(r&&r.ok){
        if(isShell||isAppJs){
          const copy=r.clone();
          e.waitUntil(copy.text().then(txt=>{
            if(isShell&&!isCompleteShell(txt))return;
            if(isAppJs&&!isValidAppJs(txt))return;
            return caches.open(CACHE).then(c=>c.put(
              isShell?'/':'/app.js',
              isShell?shellResponse(txt):appJsResponse(txt)));
          }).catch(()=>{}));
        }else{
          const copy=r.clone();
          e.waitUntil(caches.open(CACHE)
            .then(c=>c.put(e.request,copy)).catch(()=>{}));
        }
      }
      return r;
    }catch(err){
      if(isAppJs){
        const cached=await caches.match('/app.js');
        if(cached){
          const txt=await cached.clone().text().catch(()=>'');
          if(isValidAppJs(txt))return cached;
          await caches.delete(CACHE).catch(()=>{});
        }
        throw err;
      }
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
        '<title>MuChat</title></head><body style="font-family:sans-serif;'+
        'background:#0b141a;color:#e9edef;text-align:center;padding:48px 24px">'+
        '<h1>MuChat</h1><p>No internet connection. Turn on your data, '+
        'then open MuChat again.</p></body></html>');
      throw err;
    }
  })());
});
