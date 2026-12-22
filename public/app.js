'use strict';
const $=s=>document.querySelector(s);
const svgIcon=(paths,fill)=>`<svg viewBox="0 0 24 24" ${fill?'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${paths}</svg>`;
const MIC_ICON=svgIcon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>');
const SEND_ICON=svgIcon('<path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8 21 3Z"/>');
const STOP_ICON=svgIcon('<rect x="7" y="7" width="10" height="10" rx="2"/>',true);
const SEARCH_ICON=svgIcon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>');
const VERIFIED_ICON='<svg class="verified" viewBox="0 0 24 24" aria-label="Channel"><path fill="#1ebe5d" d="M12 1.8 14.5 4l3.2-.4 1 3.1 3 1.3-1.2 3 1.2 3-3 1.3-1 3.1-3.2-.4L12 20.2 9.5 18l-3.2.4-1-3.1-3-1.3L3.5 11 2.3 8l3-1.3 1-3.1 3.2.4Z"/><path fill="#fff" d="m10.8 15.6-3-3 1.4-1.4 1.6 1.6 4-4 1.4 1.4Z"/></svg>';
const CHAN_COLORS=['#7c5cd6','#1d7fd1','#0aa37e','#e07b39','#d64570','#54656f'];
function chanColor(title){let h=0;for(const ch of String(title||''))h=(h*31+ch.charCodeAt(0))>>>0;return CHAN_COLORS[h%CHAN_COLORS.length];}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Persistent login: token + profile live in localStorage, so closing the
app/PWA and coming back goes straight into MuChat (sign in once). They
are cleared ONLY by explicit Sign out, a real 401 from the server, or the
manual-login link (?login=1 / ?fresh=1, used after deleting the app and
downloading it back) — never by a network error, going offline, hiding
the page, or a service-worker update. The normal link (no login param)
keeps sign-in-once and opens chats automatically. */
const TOKEN_KEY='chatapp_token',PROFILE_KEY='chatapp_profile';
function storedGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
let token=storedGet(TOKEN_KEY)||'';
let me=null;
try{const saved=storedGet(PROFILE_KEY);if(token&&saved)me=JSON.parse(saved);}catch(e){me=null;}
function saveSession(){try{localStorage.setItem(TOKEN_KEY,token);
  if(me)localStorage.setItem(PROFILE_KEY,JSON.stringify(me));}catch(e){}}
function clearSession(){token='';me=null;
  try{localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(PROFILE_KEY);}catch(e){}
  document.documentElement.classList.remove('has-session');}
/* Manual-login link: ?login=1 (or ?fresh=1) forces sign-out of the saved
session on THIS browser and shows "Sign in to your old MuChat account",
so the person types username/phone + password themselves — no automatic
login. This is the link to send after the app was deleted/downloaded
back. Without the param, sign-in-once auto-opens chats as before. */
const FORCE_MANUAL_LOGIN=(()=>{try{
  const q=new URLSearchParams(location.search);
  return q.get('login')==='1'||q.get('fresh')==='1';}catch(e){return false;}})();
if(FORCE_MANUAL_LOGIN){
  const oldToken=token;
  clearSession();
  try{Object.keys(localStorage).filter(k=>k.startsWith('chatapp_cache_')||
      k.startsWith('chatapp_draft_')||k==='chatapp_last_identifier')
    .forEach(k=>localStorage.removeItem(k));}catch(e){}
  /* End that saved session on the server too (best effort: the local
  sign-out above already guarantees no automatic login here). */
  if(oldToken){try{fetch('/api/auth/logout',{method:'POST',
    headers:{'Content-Type':'application/json',
      Authorization:'Bearer '+oldToken}}).catch(()=>{});}catch(e){}}}
/* Hidden means hidden even if CSS fails: keep the [hidden] attribute in
sync with the .hidden class everywhere, including sheets built later. */
function syncHiddenAttr(el){
  if(el&&el.classList)el.hidden=el.classList.contains('hidden');}
function syncHiddenTree(root){
  if(!root||!root.querySelectorAll)return;
  syncHiddenAttr(root);
  root.querySelectorAll('.hidden,[hidden]').forEach(syncHiddenAttr);}
syncHiddenTree(document.body);
if(window.MutationObserver){
  new MutationObserver(muts=>{
    for(const m of muts){
      if(m.type==='attributes')syncHiddenAttr(m.target);
      else m.addedNodes.forEach(n=>{if(n.nodeType===1)syncHiddenTree(n);});}
  }).observe(document.body,{subtree:true,childList:true,
    attributes:true,attributeFilter:['class']});}
/* Desktop placeholder has inline display:none so it can never show as
raw writing on a phone; only a wide signed-in screen turns it on. */
function syncDesktopPlaceholder(){
  const el=document.getElementById('desktopPlaceholder');if(!el)return;
  const show=window.innerWidth>=900&&
    document.documentElement.classList.contains('has-session')&&
    !document.body.classList.contains('conv-open');
  el.style.display=show?'flex':'none';}
window.addEventListener('resize',syncDesktopPlaceholder);

/* ---------- theme: Light / Dark / System (default Dark) ---------- */
const THEME_KEY='chatapp_theme';
let themeChoice=document.documentElement.dataset.themeChoice||'dark';
function resolvedTheme(choice){
  return choice==='system'
    ?((window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark')
    :choice;}
function applyTheme(choice,save){
  if(!['light','dark','system'].includes(choice))choice='dark';
  themeChoice=choice;
  document.documentElement.dataset.themeChoice=choice;
  document.documentElement.dataset.theme=resolvedTheme(choice);
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.setAttribute('content',document.documentElement.dataset.theme==='light'?'#ffffff':'#0b141a');
  if(save!==false){try{localStorage.setItem(THEME_KEY,choice);}catch(e){}}
  document.querySelectorAll('[data-theme-choice]').forEach(b=>
    b.classList.toggle('active',b.dataset.themeChoice===choice));}
function themeHTML(){
  const btn=(v,label)=>`<button type="button" class="theme-btn ${themeChoice===v?'active':''}" data-theme-choice="${v}">${label}</button>`;
  return `<div class="field theme-field"><label class="theme-label">Theme — app background</label>
    <div class="theme-row" role="group" aria-label="Theme">${btn('light','☀ Light')}${btn('dark','☾ Dark')}${btn('system','System')}</div>
    <p class="note theme-note">System follows your phone light/dark setting.</p></div>`;}
function bindThemeButtons(root){
  (root||document).querySelectorAll('[data-theme-choice]').forEach(b=>b.onclick=async()=>{
    applyTheme(b.dataset.themeChoice);
    toast('Theme: '+b.textContent.trim());
    if(me)me.theme=themeChoice;
    saveSession();
    if(token&&isOnline()){try{const d=await api('/api/me',{method:'PATCH',body:{theme:themeChoice}});
      me=d.profile;saveSession();}catch(e){}}
  });}
if(window.matchMedia){const mq=matchMedia('(prefers-color-scheme: light)');
  const onMq=()=>{if(themeChoice==='system')applyTheme('system',false);};
  if(mq.addEventListener)mq.addEventListener('change',onMq);else if(mq.addListener)mq.addListener(onMq);}
async function syncThemeOnReconnect(){
  if(!token||!me||!isOnline())return;
  if(me.theme&&me.theme!==themeChoice){
    try{const d=await api('/api/me',{method:'PATCH',body:{theme:themeChoice}});
      me=d.profile;saveSession();}catch(e){}}}
/* ---------- online-only: enter offline, operate only with data ---------- */
let netState=(navigator.onLine===false)?'offline':'online';
function isOnline(){return netState==='online';}
function netBannerHTML(){
  if(netState==='offline')
    return '<span class="net-dot"></span><span><b>No internet connection.</b> Waiting for network… '+
      'You can look at chats already on this phone, but turn on your data to send messages.</span>';
  if(netState==='connecting')
    return '<span class="net-dot"></span><span><b>Connecting…</b></span>';
  return '';}
function updateNetUI(){
  for(const id of['#netBanner','#convNetBanner']){
    const el=$(id);if(!el)continue;
    el.innerHTML=netBannerHTML();
    el.classList.toggle('hidden',netState==='online');
    el.classList.toggle('connecting',netState==='connecting');}
  const ao=$('#authOffline');if(ao){ao.classList.toggle('hidden',netState==='online');ao.hidden=netState==='online';}
  const sub=$('#convSub');
  if(sub&&currentConv&&netState==='offline')sub.textContent='Waiting for network…';
  updateDraftNote();}
function setNetState(state){
  if(netState===state){updateNetUI();return;}
  const was=netState;netState=state;updateNetUI();
  if(state==='online'&&was!=='online')onBackOnline();}
async function onBackOnline(){
  syncThemeOnReconnect();
  if(typeof mubotProcessQueue==='function')mubotProcessQueue();
  if(!token||!me)return;
  await refresh(false);
  if(currentConv)await loadMessages(false);
  else if(tab==='updates'||tab==='communities')render();
  else if(tab==='chats')render();
  if(!$('#selectContact').classList.contains('hidden'))openSelectContact();}
function requireOnline(what){
  if(isOnline())return true;
  toast('Turn on your data to '+(what||'do that')+'.');
  updateNetUI();return false;}
function offlineError(what){
  const e=new Error('Turn on your data to '+(what||'do that')+'.');
  e.status=0;e.network=true;e.offline=true;return e;}
window.addEventListener('offline',()=>setNetState('offline'));
window.addEventListener('online',async()=>{
  if(netState==='online')return;
  setNetState('connecting');
  try{await api('/api/me');setNetState('online');}
  catch(e){if(e.status!==401)setNetState('offline');}});
/* CONTACTS_PRIVATE: local caches are scoped to the signed-in account,
so contacts/chats cached for one account can never appear for another
account on the same phone. */
function cacheKey(key){return 'chatapp_cache_'+((me&&me.id)?me.id+'_':'anon_')+key;}
function cacheSet(key,value){
  try{localStorage.setItem(cacheKey(key),JSON.stringify(value));}catch(e){}}
function cacheGet(key){
  try{const v=localStorage.getItem(cacheKey(key));
    return v?JSON.parse(v):null;}catch(e){return null;}}
function stripMedia(obj){
  if(Array.isArray(obj))return obj.map(stripMedia);
  if(obj&&typeof obj==='object'){const o={};
    for(const k of Object.keys(obj)){
      if(k==='e2e'&&obj[k]&&typeof obj[k].ciphertext==='string'&&obj[k].ciphertext.length>200000)
        o[k]={v:1,stripped:true};
      else if(k==='_plain')o[k]=undefined; // never cache decrypted plaintext
      else if((k==='media_url'||k==='avatar_url')&&typeof obj[k]==='string'&&obj[k].startsWith('data:'))o[k]='';
      else o[k]=stripMedia(obj[k]);}
    return o;}
  return obj;}
function cacheConversations(){cacheSet('conversations',stripMedia(conversations));}
function loadCachedConversations(){
  const c=cacheGet('conversations');
  if(Array.isArray(c)&&c.length){conversations=c;updateChatsBadge();return true;}
  return false;}
function draftKey(id){return 'chatapp_draft_'+id;}
function saveDraft(){
  if(!currentConv)return;
  try{const v=$('#msgInput').value;
    if(v)localStorage.setItem(draftKey(currentConv),v);
    else localStorage.removeItem(draftKey(currentConv));}catch(e){}
  updateDraftNote();}
function restoreDraft(){
  const el=$('#msgInput');if(!el)return;
  let v='';try{v=localStorage.getItem(draftKey(currentConv))||'';}catch(e){}
  el.value=v;$('#micBtn').innerHTML=v.trim()?SEND_ICON:MIC_ICON;
  updateDraftNote();}
function clearDraft(id){
  try{localStorage.removeItem(draftKey(id||currentConv));}catch(e){}
  updateDraftNote();}
function updateDraftNote(){
  const el=$('#draftNote');if(!el)return;
  const hasDraft=!!(currentConv&&$('#msgInput')&&$('#msgInput').value.trim());
  el.classList.toggle('hidden',!(hasDraft&&!isOnline()));}
let tab='chats',conversations=[],currentConv=null,currentConvObj=null,pollTimer=null,signupMode=false,replyTo=null,currentMessages=[];
let deferredInstall=null,pollCount=0;
let chatFilter='all',chatSearchQ='',showArchived=false;
let contactsCache=[],editingContactId=null;
const MUCHAT_LINK='https://chatapp-website-production.up.railway.app';
const PIN_ICON=svgIcon('<path d="M12 21s-1-4.5-1-7V5a2 2 0 0 1 4 0v1h3a1 1 0 0 1 0 2h-3v6c0 2.5 1 7 1 7Z" transform="rotate(0 12 12)"/><path d="M9 3h6"/>');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;});
if('serviceWorker' in navigator){
  /* Update cleanly: when a new service worker takes over a page that an
  old one controlled, reload once so the phone never runs a mixed
  old-page/new-worker copy (which can show broken screens or raw code).
  A timestamp guard prevents reload loops. */
  const hadController=!!navigator.serviceWorker.controller;
  let swReloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!hadController||swReloading)return;
    /* SIGNUP_ENTER v39: never reload in the middle of creating an
    account / signing in, or just after entering chats — that dropped
    new people back on the sign-in screen. The new worker already
    controls the page; the next natural open gets the fresh shell. */
    if(window.__muchatAuthBusy)return;
    if(window.__muchatEnteredAt&&Date.now()-window.__muchatEnteredAt<20000)return;
    try{
      const last=Number(localStorage.getItem('chatapp_sw_reload_at')||0);
      if(Date.now()-last<60000)return;
      localStorage.setItem('chatapp_sw_reload_at',String(Date.now()));
    }catch(e){}
    swReloading=true;location.reload();});
  navigator.serviceWorker.register('/sw.js').then(reg=>{
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden){try{reg.update();}catch(e){}}});
  }).catch(()=>{});}
async function api(path,opts={}){
  const method=(opts.method||'GET').toUpperCase();
  const silent=path.endsWith('/typing')||/\/statuses\/[^/]+\/view$/.test(path);
  if(method!=='GET'&&!isOnline()&&!opts.allowOffline){
    if(silent)return{ok:true,offline:true};
    throw offlineError(opts.offlineWhat||'do that');}
  let r;
  const sentToken=token; // SIGNUP_ENTER v39: remember whose session this was
  const ctrl=('AbortController' in window)?new AbortController():null;
  const timer=ctrl?setTimeout(()=>ctrl.abort(),15000):null;
  try{r=await fetch(path,{method,
    headers:{'Content-Type':'application/json',...(sentToken?{Authorization:'Bearer '+sentToken}:{})},
    body:opts.body?JSON.stringify(opts.body):undefined,
    signal:ctrl?ctrl.signal:undefined});}
  catch(netErr){
    setNetState('offline');
    const what=path.startsWith('/api/auth/')?'sign in':'do that';
    const e=offlineError(opts.offlineWhat||what);
    if(path.startsWith('/api/auth/'))
      e.message='No internet connection. Turn on your data to '+
        (path.includes('signup')?'create your account'
         :path.includes('forgot')?'reset your password':'sign in')+'.';
    throw e;}
  finally{if(timer)clearTimeout(timer);}
  if(netState!=='online')setNetState('online');
  const data=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(data.error||'Something went wrong.');e.status=r.status;e.code=data.code||'';e.data=data;
    /* A late 401 for an OLD saved session (e.g. boot check still in
    flight while the person just created a new account) must never
    end the NEW session and bounce them back to sign-in. */
    if(r.status===401&&sentToken&&token===sentToken&&!path.startsWith('/api/auth/'))sessionEnded();
    throw e;}
  return data;}
function sessionEnded(){cleanupCall();if(typeof closeMubot==='function')closeMubot();clearSession();clearInterval(pollTimer);currentConv=null;
  showAuth('Please sign in to your old MuChat account again.');}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),3200);}
function initials(name){return String(name||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';}
function avatarHTML(url,name,online){return `<div class="avatar">${url?`<img src="${esc(url)}" alt="">`:esc(initials(name))}${online?'<span class="dot"></span>':''}</div>`;}
function fmtTime(iso){if(!iso)return'';const d=new Date(iso),today=new Date();
  if(d.toDateString()===today.toDateString())return d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  const y=new Date(today-864e5);if(d.toDateString()===y.toDateString())return'Yesterday';
  return d.toLocaleDateString([],{day:'numeric',month:'short'});}
function tickHTML(tick){if(tick==='read')return'<span class="ticks">✓✓</span>';
  if(tick==='delivered')return'<span class="ticks grey">✓✓</span>';
  return'<span class="ticks grey">✓</span>';}
function lastText(c){const m=c.last_message;if(!m)return'Tap to start chatting';
  if(m.deleted)return'<i>This message was deleted</i>';
  const pre=(c.is_group&&m.sender_id!==me.id)?esc(m.sender_name)+': ':'';
  if(isE2E(m)&&!m._plain)return pre+'🔒 Encrypted message';
  const body=msgType(m)==='image'?svgIcon('<path d="M4 8h2.5l1.8-2.5h7.4L17.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.4"/>')+' Photo'
    :msgType(m)==='voice'?svgIcon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>')+' Voice note'
    :esc(msgContent(m));
  return pre+body;}
function msgSnippet(m){if(!m)return'';if(m.deleted)return'This message was deleted';
  if(isE2E(m)&&!m._plain)return'🔒 Encrypted message';
  if(msgType(m)==='image')return msgContent(m)||'Photo';
  if(msgType(m)==='voice')return'Voice note';return msgContent(m)||'';}
function updateHeaderAvatar(){const b=$('#ownAvatarBtn');if(b&&me)
  b.innerHTML=me.avatar_url?`<img src="${esc(me.avatar_url)}" alt="">`:esc(initials(me.display_name));
  updatePhoneBanner();}
/* Older accounts may have no phone number: they can still use the app,
but prompt them to add it so people can find/chat them by number. */
function updatePhoneBanner(){const el=$('#phoneBanner');
  if(el)el.classList.toggle('hidden',!(me&&(me.needs_phone||!me.phone)));
  const sb=$('#securityBanner');
  if(sb)sb.classList.toggle('hidden',!(me&&me.needs_security_question));}
(()=>{const el=$('#phoneBanner');
  if(el)el.onclick=()=>{profileSheet();
    setTimeout(()=>{const f=$('#pfPhoneNumber');if(f)f.focus();},60);};
  const sb=$('#securityBanner');
  if(sb)sb.onclick=()=>securityQuestionSheet();})();
function fileToDataUrl(file,maxBytes){return new Promise((resolve,reject)=>{
  if(!file)return resolve('');
  if(maxBytes&&file.size>maxBytes)return reject(new Error('That recording is too long. Record a shorter one.'));
  const r=new FileReader();r.onload=()=>resolve(r.result);
  r.onerror=()=>reject(new Error('Could not read that file. Please try again.'));
  r.readAsDataURL(file);});}
/* ANY_PICTURE: a picture is never refused for being large. Whatever the
phone gives us (big camera photo, PNG screenshot, WebP, HEIC/HEIF or
AVIF where this browser can decode it) is decoded, resized and
compressed here until it fits, so the person never sees a
"file is large / choose another picture" message. The only failure
left is a file this phone truly cannot open as a picture. */
const IMAGE_ACCEPT='image/*,.heic,.heif,.avif,.bmp,.tif,.tiff,.jfif';
function looksLikePicture(file){
  if(!file)return false;
  if(file.type&&file.type.startsWith('image/'))return true;
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?|jfif)$/i.test(file.name||'');}
async function decodePicture(file){
  // createImageBitmap handles orientation and, on phones that support
  // it, HEIC/HEIF/AVIF; the <img> path is the fallback.
  if(window.createImageBitmap){
    try{return await createImageBitmap(file,{imageOrientation:'from-image'});}catch(e){}
    try{return await createImageBitmap(file);}catch(e){}}
  const url=URL.createObjectURL(file);
  try{return await new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);img.onerror=reject;img.src=url;});}
  finally{setTimeout(()=>URL.revokeObjectURL(url),4000);}}
function pictureSize(src){
  return{w:src.naturalWidth||src.width||0,h:src.naturalHeight||src.height||0};}
/* Encode a canvas as JPEG, stepping quality down first and then the
pixel size, until the data URL fits targetChars. Always succeeds for
a real picture: a 512px canvas at low quality is only a few tens of KB. */
function canvasToJpegDataUrl(canvas,targetChars){
  let cur=canvas;
  for(let round=0;round<8;round++){
    for(const q of [0.92,0.85,0.78,0.7,0.62,0.54,0.46,0.38,0.3]){
      const out=cur.toDataURL('image/jpeg',q);
      if(out.length<=targetChars)return out;}
    const w=Math.max(96,Math.round(cur.width*0.75));
    const h=Math.max(96,Math.round(cur.height*0.75));
    if(w===cur.width&&h===cur.height)break;
    const next=document.createElement('canvas');next.width=w;next.height=h;
    const x=next.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,w,h);
    x.drawImage(cur,0,0,w,h);cur=next;}
  return cur.toDataURL('image/jpeg',0.3);}
async function compressImageToDataUrl(file,opts){
  const o=opts||{};const maxDim=o.maxDim||1600;
  const targetChars=o.targetChars||1350000;
  if(!file)return'';
  let src;
  try{src=await decodePicture(file);}
  catch(e){throw new Error('This phone could not open that picture. If it is a special camera format, open it in your gallery, take a screenshot, and choose the screenshot.');}
  const{w:sw,h:sh}=pictureSize(src);
  if(!sw||!sh)throw new Error('This phone could not open that picture. Please try a screenshot of it.');
  const c=document.createElement('canvas');const x=c.getContext('2d');
  if(o.square){
    const side=Math.min(maxDim,512);c.width=side;c.height=side;
    const scale=Math.max(side/sw,side/sh);
    const w=sw*scale,h=sh*scale;
    x.fillStyle='#ffffff';x.fillRect(0,0,side,side);
    x.drawImage(src,(side-w)/2,(side-h)/2,w,h);
  }else{
    const scale=Math.min(1,maxDim/Math.max(sw,sh));
    c.width=Math.max(1,Math.round(sw*scale));
    c.height=Math.max(1,Math.round(sh*scale));
    x.fillStyle='#ffffff';x.fillRect(0,0,c.width,c.height);
    x.drawImage(src,0,0,c.width,c.height);}
  if(src.close)try{src.close();}catch(e){}
  return canvasToJpegDataUrl(c,targetChars);}

/* ---------- Version 2 Part 2: end-to-end encryption (1-on-1) ----------
Each device (phone or computer browser) makes its own ECDH P-256
keypair with WebCrypto. The private key stays on this device only —
in IndexedDB as a non-extractable key where the browser supports it
(some browsers, e.g. older Safari, cannot store CryptoKeys in
IndexedDB; there we fall back to a JWK in localStorage, which is
weaker and is labelled as such in Settings). Only the public key is
uploaded, so people can encrypt to this device.

Sending a 1-on-1 text/photo/voice note: the payload is encrypted with
a random AES-GCM content key; that key is wrapped for every device of
the other person AND every device of mine (so my computer can read
what my phone sent, if the computer was already linked). The server
stores ciphertext only and cannot read it.

Honest scope: groups, channels and status are NOT end-to-end
encrypted yet and are labelled that way. If the other person has no
device key yet (old version), messages fall back to plain with a
clear "not encrypted yet" note — never a fake lock. A brand-new
phone/browser is a new device: old encrypted messages that were not
wrapped for it cannot be decrypted there. */
const LOCK_ICON=svgIcon('<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>');
function clientDeviceLabel(){
  const ua=navigator.userAgent||'';
  const os=/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'Mac'
    :/Android/i.test(ua)?'Android phone':/iPhone|iPad/i.test(ua)?'iPhone/iPad'
    :/Linux/i.test(ua)?'Linux':'this device';
  const br=/Edg\//i.test(ua)?'Edge':/Chrome\//i.test(ua)?'Chrome'
    :/Firefox\//i.test(ua)?'Firefox':/Safari\//i.test(ua)?'Safari':'browser';
  return br+' on '+os;}
function myDeviceId(){
  let v=null;try{v=localStorage.getItem('chatapp_device_id');}catch(e){}
  if(!v){v=(window.crypto&&crypto.randomUUID)?crypto.randomUUID()
      :'dev-'+Date.now()+'-'+Math.random().toString(16).slice(2);
    try{localStorage.setItem('chatapp_device_id',v);}catch(e){}}
  return v;}
const b64urlEncode=buf=>{const bytes=new Uint8Array(buf);let bin='';
  for(let i=0;i<bytes.length;i+=8192)
    bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
function b64urlDecode(str){const s=String(str||'').replace(/-/g,'+').replace(/_/g,'/');
  const bin=atob(s+'='.repeat((4-s.length%4)%4));
  const out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
  return out.buffer;}
let e2eState=null; // {userId,privateKey,publicJwk,deviceId,fingerprint,storage}
let e2ePromise=null;
const deviceKeysCache={}; // userId -> {at,devices}
const e2eKeyWarnings={};  // userId -> true when their key changed
function idbOpen(){return new Promise((resolve,reject)=>{
  if(!window.indexedDB)return reject(new Error('no idb'));
  const req=indexedDB.open('chatapp-e2e',1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('keys');};
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);});}
async function idbGet(key){const db=await idbOpen();
  return new Promise((resolve,reject)=>{
    const r=db.transaction('keys','readonly').objectStore('keys').get(key);
    r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}
async function idbSet(key,value){const db=await idbOpen();
  return new Promise((resolve,reject)=>{
    const r=db.transaction('keys','readwrite').objectStore('keys').put(value,key);
    r.onsuccess=()=>resolve(true);r.onerror=()=>reject(r.error);});}
async function fingerprintJwk(jwk){
  try{const data=new TextEncoder().encode('chatapp-e2e:'+jwk.x+'.'+jwk.y);
    const hash=await crypto.subtle.digest('SHA-256',data);
    const hex=[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
    return hex.slice(0,40).replace(/(.{4})/g,'$1 ').trim().toUpperCase();}
  catch(e){return '';}}
async function ensureE2E(){
  if(!me||!me.id||!window.crypto||!crypto.subtle||!window.isSecureContext)return null;
  if(e2eState&&e2eState.userId===me.id)return e2eState;
  if(e2ePromise)return e2ePromise;
  e2ePromise=(async()=>{
    const deviceId=myDeviceId();
    let privateKey=null,publicJwk=null,storage='indexeddb';
    try{const saved=await idbGet('key_'+me.id);
      if(saved&&saved.privateKey&&saved.publicJwk){
        privateKey=saved.privateKey;publicJwk=saved.publicJwk;}}
    catch(e){}
    if(!privateKey){
      try{const saved=JSON.parse(localStorage.getItem('chatapp_e2e_key_'+me.id)||'null');
        if(saved&&saved.privateJwk&&saved.publicJwk){
          privateKey=await crypto.subtle.importKey('jwk',saved.privateJwk,
            {name:'ECDH',namedCurve:'P-256'},false,['deriveKey','deriveBits']);
          publicJwk=saved.publicJwk;storage='localstorage';}}
      catch(e){}}
    if(!privateKey){
      // Non-extractable private key first choice (IndexedDB).
      try{const pair=await crypto.subtle.generateKey(
          {name:'ECDH',namedCurve:'P-256'},false,['deriveKey','deriveBits']);
        publicJwk=await crypto.subtle.exportKey('jwk',pair.publicKey);
        await idbSet('key_'+me.id,{privateKey:pair.privateKey,
          publicJwk,deviceId,createdAt:Date.now()});
        privateKey=pair.privateKey;storage='indexeddb';}
      catch(e){
        // Fallback: extractable key stored as JWK in localStorage.
        // Weaker (any script on this origin could read it) — labelled
        // honestly in Settings/README.
        const pair=await crypto.subtle.generateKey(
          {name:'ECDH',namedCurve:'P-256'},true,['deriveKey','deriveBits']);
        publicJwk=await crypto.subtle.exportKey('jwk',pair.publicKey);
        const privateJwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
        try{localStorage.setItem('chatapp_e2e_key_'+me.id,
          JSON.stringify({privateJwk,publicJwk,deviceId}));}catch(_){}
        privateKey=pair.privateKey;storage='localstorage';}}
    publicJwk={kty:'EC',crv:'P-256',x:publicJwk.x,y:publicJwk.y};
    e2eState={userId:me.id,privateKey,publicJwk,deviceId,storage,
      fingerprint:await fingerprintJwk(publicJwk)};
    if(isOnline()&&token){
      try{await api('/api/devices/key',{method:'POST',
        body:{device_id:deviceId,public_key_jwk:publicJwk,
          label:clientDeviceLabel()},offlineWhat:'set up encryption'});}
      catch(e){}}
    return e2eState;})().finally(()=>{e2ePromise=null;});
  return e2ePromise;}
async function fetchDeviceKeys(userId){
  if(!userId)return[];
  const cached=deviceKeysCache[userId];
  if(cached&&Date.now()-cached.at<30000)return cached.devices;
  if(!isOnline())return cached?cached.devices:[];
  try{const d=await api('/api/devices/keys?user_id='+encodeURIComponent(userId));
    const devices=d.devices||[];
    deviceKeysCache[userId]={at:Date.now(),devices};
    if(me&&userId!==me.id&&devices.length)notePeerKeys(userId,devices);
    return devices;}
  catch(e){return cached?cached.devices:[];}}
async function notePeerKeys(userId,devices){
  // Key-change warning: remember the fingerprints we have seen for a
  // person; if a new device key appears that we never saw, warn in
  // the chat (it can be a new phone — or someone else. Verify the
  // safety number with them outside MuChat if unsure).
  try{const fps=[];
    for(const d of devices)fps.push(await fingerprintJwk(d.public_key_jwk));
    const key='chatapp_known_e2e_'+userId;
    const known=JSON.parse(localStorage.getItem(key)||'[]');
    if(known.length&&fps.some(f=>f&&!known.includes(f)))
      e2eKeyWarnings[userId]=true;
    localStorage.setItem(key,JSON.stringify([...new Set([...known,...fps])]));
  }catch(e){}}
async function deriveKek(privateKey,publicJwk,usages){
  const pub=await crypto.subtle.importKey('jwk',
    {kty:'EC',crv:'P-256',x:publicJwk.x,y:publicJwk.y},
    {name:'ECDH',namedCurve:'P-256'},false,[]);
  return crypto.subtle.deriveKey({name:'ECDH',public:pub},privateKey,
    {name:'AES-GCM',length:256},false,usages);}
async function encryptPayload(conv,payload){
  // Returns an envelope, or null when this chat cannot be E2E
  // (group, other person has no key yet, or no WebCrypto here).
  if(!conv||conv.is_group)return null;
  const mine=await ensureE2E();
  if(!mine)return null;
  const otherId=conv.is_self?me.id:conv.other_user_id;
  if(!otherId)return null;
  const [peerDevices,myDevices]=await Promise.all([
    fetchDeviceKeys(otherId),fetchDeviceKeys(me.id)]);
  if(!peerDevices.length)return null;
  const targets=[];const seen=new Set();
  const annotated=[...peerDevices.map(d=>({uid:otherId,d})),
                   ...myDevices.map(d=>({uid:me.id,d}))];
  for(const{uid,d}of annotated){
    const tag=uid+'|'+d.device_id;
    if(seen.has(tag))continue;seen.add(tag);
    targets.push({user_id:uid,device_id:d.device_id,public_key_jwk:d.public_key_jwk});}
  if(!targets.some(t=>t.user_id===me.id&&t.device_id===mine.deviceId))
    targets.push({user_id:me.id,device_id:mine.deviceId,public_key_jwk:mine.publicJwk});
  const contentKey=await crypto.subtle.generateKey(
    {name:'AES-GCM',length:256},true,['encrypt','decrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const aad=new TextEncoder().encode('chatapp-e2e:'+conv.id+':'+me.id);
  const ciphertext=await crypto.subtle.encrypt(
    {name:'AES-GCM',iv,additionalData:aad},contentKey,
    new TextEncoder().encode(JSON.stringify(payload)));
  const wraps=[];
  for(const t of targets.slice(0,16)){
    const kek=await deriveKek(mine.privateKey,t.public_key_jwk,['wrapKey']);
    const wrapIv=crypto.getRandomValues(new Uint8Array(12));
    const wrapped=await crypto.subtle.wrapKey('raw',contentKey,kek,
      {name:'AES-GCM',iv:wrapIv});
    wraps.push({user_id:t.user_id,device_id:t.device_id,
      iv:b64urlEncode(wrapIv),wrapped_key:b64urlEncode(wrapped)});}
  return{v:1,iv:b64urlEncode(iv),ciphertext:b64urlEncode(ciphertext),
    sender_device_id:mine.deviceId,sender_public_key_jwk:mine.publicJwk,wraps};}
async function decryptMessage(m){
  if(!m||m.type!=='e2e'||m.deleted||m._plain||m._decryptFailed)return m;
  const mine=await ensureE2E();
  if(!mine||!m.e2e){m._decryptFailed=true;return m;}
  const wrap=(m.e2e.wraps||[]).find(w=>
    w.user_id===me.id&&w.device_id===mine.deviceId);
  if(!wrap){m._decryptFailed=true;return m;}
  try{const kek=await deriveKek(mine.privateKey,
      m.e2e.sender_public_key_jwk,['unwrapKey']);
    const contentKey=await crypto.subtle.unwrapKey('raw',
      b64urlDecode(wrap.wrapped_key),kek,
      {name:'AES-GCM',iv:new Uint8Array(b64urlDecode(wrap.iv))},
      {name:'AES-GCM',length:256},false,['decrypt']);
    const aad=new TextEncoder().encode(
      'chatapp-e2e:'+m.conversation_id+':'+m.sender_id);
    const plain=await crypto.subtle.decrypt(
      {name:'AES-GCM',iv:new Uint8Array(b64urlDecode(m.e2e.iv)),
       additionalData:aad},contentKey,b64urlDecode(m.e2e.ciphertext));
    m._plain=JSON.parse(new TextDecoder().decode(plain));
  }catch(e){m._decryptFailed=true;}
  return m;}
async function decryptMessages(list){
  if(!Array.isArray(list))return list;
  await Promise.all(list.filter(m=>m&&m.type==='e2e').map(decryptMessage));
  return list;}
const isE2E=m=>!!(m&&m.type==='e2e');
const msgType=m=>isE2E(m)?((m._plain&&m._plain.type)||'text'):(m?m.type:'text');
const msgContent=m=>isE2E(m)?((m._plain&&m._plain.content)||''):(m?m.content||'':'');
const msgMedia=m=>isE2E(m)?((m._plain&&m._plain.media_url)||''):(m?m.media_url||'':'');
function e2eBannerHTML(c){
  if(!c)return'';
  if(c.is_group)
    return '<div class="e2e-banner">👥 Group chats are <b>not end-to-end encrypted yet</b>. '+
      'Messages here are stored on the MuChat server. 1-on-1 chats are encrypted.</div>';
  if(c.is_self)
    return '<div class="e2e-banner">🔒 Notes to yourself are <b>end-to-end encrypted</b> '+
      'for your linked devices.</div>';
  if(c.other_user_id&&e2eKeyWarnings[c.other_user_id])
    return '<div class="e2e-banner warn">⚠️ <b>'+esc(c.title)+' has a new device key.</b> '+
      'This can happen with a new phone or computer. Tap their name, then '+
      '<b>Verify encryption</b>, and compare the safety number with them if you are unsure.</div>';
  if(c.e2e_supported)
    return '<div class="e2e-banner">🔒 Messages are <b>end-to-end encrypted</b>. '+
      'Only you and '+esc(c.title)+' can read them on your devices — not MuChat.</div>';
  return '<div class="e2e-banner warn">🔓 <b>Not encrypted yet.</b> '+esc(c.title)+
    ' has not opened the new MuChat version, so messages in this chat are '+
    'stored on the server. Encryption starts automatically when they update.</div>';}
async function verifyEncryptionSheet(c){
  if(!c||c.is_group||!c.other_user_id){
    toast('Safety numbers are for 1-on-1 encrypted chats.');return;}
  sheet('<h2>🔒 Verify encryption</h2><p class="note">Loading device keys…</p>');
  const mine=await ensureE2E();
  const devices=await fetchDeviceKeys(c.other_user_id);
  if(!mine){sheet('<h2>🔒 Verify encryption</h2><p class="note">'+
    'Encryption needs a secure browser (https) with WebCrypto. '+
    'This browser cannot make a device key, so 1-on-1 messages from here are not encrypted.</p>'+
    '<button class="primary" id="vfClose">Close</button>');
    $('#vfClose').onclick=closeSheet;return;}
  const peerFps=[];
  for(const d of devices)
    peerFps.push({label:d.label||'their device',fp:await fingerprintJwk(d.public_key_jwk)});
  sheet(`<h2>🔒 Verify encryption</h2>
    <p class="note">Messages in this chat are end-to-end encrypted. To check nobody is in the middle,
    compare these numbers with ${esc(c.title)} outside MuChat (in person or on a call you trust).
    If they match on both phones, your chat is private.</p>
    <p class="note" style="margin-top:14px"><b>Your device</b> (${esc(clientDeviceLabel())})</p>
    <div class="safety-num">${esc(mine.fingerprint)}</div>
    ${peerFps.length?peerFps.map(x=>`<p class="note"><b>${esc(c.title)}</b> (${esc(x.label)})</p>
      <div class="safety-num">${esc(x.fp)}</div>`).join('')
      :'<p class="note">🔓 '+esc(c.title)+' has no device key yet, so this chat is not encrypted yet. It starts automatically when they open the new MuChat version.</p>'}
    <p class="note">A new phone or computer makes a new device key and a new number here.
    Old encrypted messages cannot be read on a brand-new device.</p>
    <button class="primary" id="vfCopy" style="margin:14px 0 10px">Copy my safety number</button>
    <button class="primary" id="vfClose" style="background:#1f2c34;color:#e9edef">Close</button>`);
  $('#vfCopy').onclick=()=>copyText(mine.fingerprint,'Safety number copied.');
  $('#vfClose').onclick=closeSheet;}
async function linkedDevicesSheet(){
  sheet('<h2>📱💻 Linked devices</h2><p class="note">Loading…</p>');
  const mine=await ensureE2E();
  let sessions=[];
  try{const d=await api('/api/sessions');sessions=d.sessions||[];}
  catch(e){sheet('<h2>📱💻 Linked devices</h2><p class="note">'+esc(e.message)+'</p>');return;}
  sheet(`<h2>📱💻 Linked devices</h2>
    <p class="note" style="margin-bottom:10px">Sign in with the same account on your computer browser
    and your chats, contacts, status and call history sync here. You stay signed in on each device
    until you sign out or remove it below.</p>
    ${sessions.map((x,i)=>`<div class="device-row">
      <span style="font-size:24px">${/Windows|Mac|Linux|Chrome|Edge|Firefox|Safari/i.test(x.device_label)&&!/phone|Android|iPhone/i.test(x.device_label)?'💻':'📱'}</span>
      <span class="mid"><b>${esc(x.device_label||'Device')}${x.current?' (this device)':''}</b>
      <span class="sub" style="display:block">Signed in ${esc(fmtTime(x.created_at))} · last active ${esc(fmtTime(x.last_used_at))}</span></span>
      ${x.current?'':`<button class="followbtn" data-revoke="${i}">Remove</button>`}
    </div>`).join('')||'<p class="note">No linked devices found.</p>'}
    ${sessions.length>1?'<button class="primary" id="ldRevokeOthers" style="margin:16px 0 10px;background:#b3261e">Sign out all other devices</button>':''}
    <div class="settings-box" style="margin-top:16px"><h3>🔒 Encryption on this device</h3>
    <p class="note">${mine
      ?'This device has its own encryption key ('+(mine.storage==='indexeddb'
        ?'private key kept non-extractable in this browser'
        :'private key kept in this browser storage — this browser cannot use the stronger storage')
        +'). Safety number:<br><b>'+esc(mine.fingerprint)+'</b>'
      :'This browser cannot make an encryption key (needs https + WebCrypto), so 1-on-1 messages from here are not end-to-end encrypted.'}
    <br><br>1-on-1 chats are end-to-end encrypted. Groups, channels and status are not encrypted yet.
    A brand-new phone/computer cannot read old encrypted messages.</p></div>
    <button class="primary" id="ldClose" style="background:#1f2c34;color:#e9edef">Close</button>`);
  document.querySelectorAll('[data-revoke]').forEach(el=>el.onclick=async()=>{
    const x=sessions[Number(el.dataset.revoke)];
    if(!confirm('Remove '+(x.device_label||'this device')+'? It will be signed out.'))return;
    try{await api('/api/sessions/'+x.id,{method:'DELETE',
        offlineWhat:'remove a linked device'});
      toast('Device removed and signed out.');linkedDevicesSheet();}
    catch(e){toast(e.message);}});
  const ro=$('#ldRevokeOthers');
  if(ro)ro.onclick=async()=>{
    if(!confirm('Sign out all other devices? This device stays signed in.'))return;
    try{await api('/api/sessions/revoke-others',{method:'POST',
        offlineWhat:'sign out other devices'});
      toast('Other devices signed out.');linkedDevicesSheet();}
    catch(e){toast(e.message);}};
  $('#ldClose').onclick=closeSheet;}


/* ---------- worldwide phone numbers ----------
People in any country can use MuChat: every phone field has a
country-code selector (default +234 Nigeria) plus a custom +code option,
and numbers are stored/matched in full international form (+44…, +1…).
Username search works worldwide regardless of country, the invite link
works globally, and message times use the viewer's own local timezone
(toLocaleTimeString). There is no Nigeria-only restriction. */
const COUNTRIES=[
 ['Nigeria','+234'],['Ghana','+233'],['Kenya','+254'],['South Africa','+27'],
 ['United Kingdom','+44'],['United States / Canada','+1'],['India','+91'],
 ['Cameroon','+237'],["Côte d'Ivoire",'+225'],['Senegal','+221'],
 ['Egypt','+20'],['Ethiopia','+251'],['Tanzania','+255'],['Uganda','+256'],
 ['Zambia','+260'],['Zimbabwe','+263'],['Angola','+244'],['Morocco','+212'],
 ['Algeria','+213'],['Mali','+223'],['Burkina Faso','+226'],['Niger','+227'],
 ['Benin','+229'],['Togo','+228'],['Liberia','+231'],['Sierra Leone','+232'],
 ['Guinea','+224'],['Rwanda','+250'],['Mozambique','+258'],['Botswana','+267'],
 ['Namibia','+264'],['Malawi','+265'],['DR Congo','+243'],['Congo','+242'],
 ['Gabon','+241'],['Chad','+235'],['Sudan','+249'],['Libya','+218'],
 ['Tunisia','+216'],['Pakistan','+92'],['Bangladesh','+880'],
 ['Indonesia','+62'],['Philippines','+63'],['Brazil','+55'],['Mexico','+52'],
 ['Germany','+49'],['France','+33'],['Spain','+34'],['Italy','+39'],
 ['Netherlands','+31'],['Ireland','+353'],['Portugal','+351'],
 ['UAE','+971'],['Saudi Arabia','+966'],['Qatar','+974'],['Turkey','+90'],
 ['China','+86'],['Japan','+81'],['South Korea','+82'],['Australia','+61'],
 ['New Zealand','+64']];
function splitPhone(value){
  const v=String(value||'').trim().replace(/[\s\-().]/g,'');
  if(!v)return{code:'+234',national:''};
  if(v.startsWith('+')){
    const codes=[...new Set(COUNTRIES.map(c=>c[1]))].sort((a,b)=>b.length-a.length);
    for(const code of codes)if(v.startsWith(code)&&v.length>code.length)
      return{code,national:v.slice(code.length)};
    const m=v.match(/^(\+\d{1,4})(\d+)$/);
    if(m)return{code:m[1],national:m[2],custom:true};
    return{code:'+234',national:v.slice(1)};}
  if(/^0\d{10}$/.test(v))return{code:'+234',national:v.slice(1)}; // Nigerian local
  return{code:'+234',national:v.replace(/^0/,'')};}
function phoneFieldHTML(prefix,value,inputClass){
  const parts=splitPhone(value);
  const known=COUNTRIES.some(c=>c[1]===parts.code)&&!parts.custom;
  const opts=COUNTRIES.map(([name,code])=>
    `<option value="${code}" ${known&&code===parts.code?'selected':''}>${esc(name)} ${code}</option>`).join('');
  return `<div class="phone-row">
    <select id="${prefix}Code" aria-label="Country code">${opts}
      <option value="custom" ${known?'':'selected'}>Other country…</option></select>
    <input id="${prefix}Number" class="${inputClass||''}" type="tel" autocomplete="tel"
      inputmode="tel" placeholder="Phone number" value="${esc(parts.national)}">
  </div>
  <input id="${prefix}Custom" class="${inputClass||''} phone-custom ${known?'hidden':''}" type="tel"
    inputmode="tel" placeholder="Country code, e.g. +353" value="${known?'':esc(parts.code)}">`;}
function bindPhoneField(prefix,onChange){
  const sel=$('#'+prefix+'Code'),num=$('#'+prefix+'Number'),custom=$('#'+prefix+'Custom');
  if(!sel||!num)return;
  const fire=()=>{if(custom)setHidden(custom,sel.value!=='custom');
    if(onChange)onChange();};
  sel.onchange=fire;num.oninput=fire;if(custom)custom.oninput=fire;}
function mountPhoneField(wrapId,prefix,value,onChange,inputClass){
  const wrap=$('#'+wrapId);if(!wrap)return;
  /* SIGNUP_PHONE v40: index.html ships static phone inputs so the
  field is visible before app.js loads; keep anything already typed
  (and the chosen country) when upgrading to the full country list. */
  const oldNum=$('#'+prefix+'Number'),oldCode=$('#'+prefix+'Code'),oldCustom=$('#'+prefix+'Custom');
  const typed=oldNum?oldNum.value:'';
  const typedCode=oldCode?oldCode.value:'';
  const typedCustom=oldCustom?oldCustom.value:'';
  wrap.innerHTML=phoneFieldHTML(prefix,value,inputClass);
  if(typed){const n=$('#'+prefix+'Number');if(n)n.value=typed;}
  if(typedCode){const s=$('#'+prefix+'Code');
    if(s&&[...s.options].some(o=>o.value===typedCode))s.value=typedCode;}
  if(typedCustom){const c=$('#'+prefix+'Custom');if(c)c.value=typedCustom;}
  bindPhoneField(prefix,onChange);
  const sel=$('#'+prefix+'Code'),cust=$('#'+prefix+'Custom');
  if(sel&&cust)setHidden(cust,sel.value!=='custom');}
function setPhoneValue(prefix,value){
  const sel=$('#'+prefix+'Code'),num=$('#'+prefix+'Number'),custom=$('#'+prefix+'Custom');
  if(!sel||!num)return;
  const parts=splitPhone(value);
  const known=COUNTRIES.some(c=>c[1]===parts.code)&&!parts.custom;
  sel.value=known?parts.code:'custom';
  if(custom){custom.value=known?'':parts.code;
    setHidden(custom,known);}
  num.value=parts.national;}
function getPhoneValue(prefix){
  const sel=$('#'+prefix+'Code'),num=$('#'+prefix+'Number'),custom=$('#'+prefix+'Custom');
  if(!sel||!num)return'';
  let national=num.value.trim().replace(/[\s\-().]/g,'');
  if(!national)return'';
  if(national.startsWith('+'))return national; // typed full international
  if(national.startsWith('00'))return '+'+national.slice(2);
  let code=sel.value;
  if(code==='custom'){code=String(custom?custom.value:'').trim().replace(/[\s\-().]/g,'');
    if(code&&!code.startsWith('+'))code='+'+code;
    if(!/^\+\d{1,4}$/.test(code))return national;} // server gives friendly error
  national=national.replace(/^0/,''); // drop local trunk 0, e.g. 0803… / 07700…
  return code+national;}
mountPhoneField('authPhoneWrap','authPhone','');
mountPhoneField('ncPhoneWrap','ncPhone','',()=>{if(typeof ncValidate==='function')ncValidate();},'nc-input');

/* ---------- auth: sign up once, sign in once, favorite question ---------- */
/* SIGNUP_PHONE v40: signup fields carry BOTH class="hidden" and the
hidden attribute, and critical CSS hides [hidden] with !important.
Toggling only the class left phone/name/security/photo invisible on
signup once app.js had loaded. Always sync both. */
function setHidden(el,hide){if(!el)return;el.classList.toggle('hidden',!!hide);el.hidden=!!hide;}
function showAuthPart(part){ // 'form' | 'forgot'
  setHidden($('#authForm'),part!=='form');
  setHidden($('#forgotForm'),part!=='forgot');
  setHidden($('#forgotRow'),part!=='form'||signupMode);
  setHidden($('#authSwitch'),part!=='form');
  const sub=document.querySelector('#auth p.sub');
  if(sub)setHidden(sub,part!=='form');}
/* Login knows everything: username any case/@/spaces, or phone in any
format (+ country selector for local numbers). Remember the last
identifier on this device so sign-in is prefilled. */
const LAST_ID_KEY='chatapp_last_identifier';
function fillCountrySelect(sel){if(!sel)return;
  sel.innerHTML=COUNTRIES.map(([name,code])=>
    `<option value="${code}" ${code==='+234'?'selected':''}>${esc(name)} ${code}</option>`).join('');}
fillCountrySelect($('#loginCountry'));fillCountrySelect($('#forgotCountry'));
try{const last=storedGet(LAST_ID_KEY);if(!FORCE_MANUAL_LOGIN&&last&&!$('#username').value)$('#username').value=last;}catch(e){}
function rememberIdentifier(v){try{localStorage.setItem(LAST_ID_KEY,String(v||'').trim());}catch(e){}}
function showAuthError(msg,code){const el=$('#authErr');
  el.innerHTML=esc(msg)+((code==='phone_taken'||code==='username_taken')
    ?'<button type="button" class="err-action" id="errSignIn">Sign in instead</button>':'');
  el.classList.remove('hidden');el.hidden=false;
  const b=$('#errSignIn');if(b)b.onclick=()=>{const typed=$('#username').value;
    setAuthMode(false);
    if(code==='phone_taken'){const ph=getPhoneValue('authPhone');if(ph)$('#username').value=ph;}
    else if(typed)$('#username').value=typed;
    $('#password').focus();};}
$('#pwEye').onclick=()=>{const pw=$('#password');
  const show=pw.type==='password';pw.type=show?'text':'password';
  $('#pwEye').textContent=show?'🙈':'👁';
  $('#pwEye').setAttribute('aria-label',show?'Hide password':'Show password');pw.focus();};
function pwWarn(e){const pw=$('#password'),hint=$('#pwHint');if(!hint)return;
  let msg='';
  if(e&&e.getModifierState&&e.getModifierState('CapsLock'))msg='Caps Lock is ON — password letters will be CAPITAL.';
  else if(pw.value&&pw.value!==pw.value.trim())msg='Your password starts or ends with a space. Spaces count in a password — remove them if they were a mistake.';
  hint.textContent=msg;setHidden(hint,!msg);}
$('#password').addEventListener('keyup',pwWarn);
$('#password').addEventListener('keydown',pwWarn);
$('#password').addEventListener('input',()=>pwWarn(null));
/* SIGNUP_TAP v38: the inline handler in index.html owns the
Create account / Sign in tap (works before this file loads); it calls
window.__muchatSetAuthMode once app.js is ready. No onclick here, so
one tap can never toggle twice. */
window.__muchatSetAuthMode=(signup)=>setAuthMode(signup);
$('#toForgot').onclick=()=>{showAuthPart('forgot');
  setHidden($('#forgotErr'),true);
  setHidden($('#forgotStep2'),true);$('#forgotAnswer').value='';
  const u=$('#username').value.trim();if(u)$('#forgotId').value=u;
  $('#forgotId').focus();};
$('#forgotBack').onclick=()=>setAuthMode(false);
function setAuthMode(signup){signupMode=signup;
  try{window.__muchatPendingSignup=signup;}catch(e){}
  const sub=$('#authSub');
  if(sub)sub.innerHTML=signup
    ?'<b>Create your MuChat account</b><br>Chat, groups, status updates, channels and calls with people in any country.'
    :'<b>Sign in to your old MuChat account</b><br>Welcome back. Enter your old username or phone number and password to enter your account — your chats, contacts, status and calls will come back.';
  $('#usernameLabel').textContent=signup?'Username':'Username or phone number';
  $('#username').placeholder=signup?'choose a username, e.g. yourname_1':'username, @username or 0803 123 4567';
  $('#username').maxLength=signup?24:32;
  $('#identifierHint').textContent=signup
    ?'Username is yours alone (big/small letters are the same). Your phone number below is for one account only.'
    :'Sign in with your username (big or small letters, @ is okay) or your phone number in any format. One phone number is for one MuChat account only.';
  setHidden($('#loginCountryField'),signup);
  if(!signup&&!FORCE_MANUAL_LOGIN){try{const last=storedGet(LAST_ID_KEY);
    if(last&&!$('#username').value)$('#username').value=last;}catch(e){}}
  setHidden($('#nameField'),!signup);
  setHidden($('#phoneField'),!signup);
  setHidden($('#securityField'),!signup);
  setHidden($('#photoField'),!signup);
  $('#authBtn').textContent=signup?'Create account':'Sign in';
  $('#password').setAttribute('autocomplete',signup?'new-password':'current-password');
  $('#authSwitch').innerHTML=signup?'Already have an account?<button type="button" class="auth-switch-btn" id="toLogin">Sign in</button>'
    :'New to MuChat?<button type="button" class="auth-switch-btn" id="toSignup">Create account</button>';
  showAuthPart('form');
  /* The switch sits below the form; scroll up so the person sees the
  signup fields open instead of thinking nothing happened. */
  try{window.scrollTo(0,0);}catch(e){}}
async function copyText(text,okMsg){
  try{await navigator.clipboard.writeText(text);toast(okMsg||'Copied.');return;}
  catch(e){}
  try{const ta=document.createElement('textarea');ta.value=text;
    ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);
    ta.select();document.execCommand('copy');ta.remove();toast(okMsg||'Copied.');}
  catch(e){toast('Copy it by hand: '+text);}}
/* First screen with no valid session is always sign-in to the old
account. Create account stays secondary below the form. */
function showAuth(msg){
  document.documentElement.classList.remove('has-session');
  document.body.classList.remove('conv-open');
  document.body.classList.remove('settings-open');
  document.body.classList.add('no-session');
  for(const id of['#main','#conv','#selectContact','#newContact',
    '#statusAdd','#statusEditor','#statusViewer','#callScreen',
    '#settingsScreen','#aboutScreen']){
    const el=$(id);if(el)el.classList.add('hidden');}
  closeSheet();syncDesktopPlaceholder();
  /* SIGNUP_TAP v38: if the person tapped Create account before app.js
  finished loading, open signup, not sign-in. A message (session
  ended) always lands on sign-in. */
  setAuthMode(!msg&&!!window.__muchatPendingSignup);
  if(FORCE_MANUAL_LOGIN){/* person types everything themselves */
    const u=$('#username'),p=$('#password');
    if(u){u.value='';u.setAttribute('autocomplete','off');}
    if(p){p.value='';p.setAttribute('autocomplete','off');}}
  $('#auth').classList.remove('hidden');
  updateNetUI();
  if(msg)showAuthError(msg);}
/* SIGNUP_ENTER v39: a successful signup (or sign-in) goes STRAIGHT
into chats and stays signed in. finishAuth saves the session first,
clears any manual-login flag from the address so a later reload can
never force sign-in again, then enterApp hides auth and shows chats
synchronously before any network refresh. */
function finishAuth(data){
  if(!data||!data.token||!data.profile||!data.profile.id)
    throw new Error('Sign-in did not finish. Please sign in to your old account again.');
  token=data.token;me=data.profile;saveSession();
  try{const q=new URLSearchParams(location.search);
    if(q.has('login')||q.has('fresh')){q.delete('login');q.delete('fresh');
      const qs=q.toString();
      history.replaceState(null,'',location.pathname+(qs?'?'+qs:'')+location.hash);}
  }catch(e){}
  try{window.__muchatPendingSignup=false;
    window.__muchatPendingAuthSubmit=false;
    window.__muchatAuthBusy=false;
    window.__muchatEnteredAt=Date.now();}catch(e){}
  document.documentElement.classList.add('has-session');enterApp();}
let authBusy=false;
$('#authForm').onsubmit=async e=>{e.preventDefault();
  if(authBusy)return; // one tap only: no double signup, no second error
  setHidden($('#authErr'),true);
  if(!isOnline()){const el=$('#authErr');
    el.textContent='No internet connection. Turn on your data to '+(signupMode?'create your account':'sign in')+'.';
    el.classList.remove('hidden');el.hidden=false;updateNetUI();return;}
  authBusy=true;try{window.__muchatAuthBusy=true;}catch(err){}
  const btn=$('#authBtn');btn.disabled=true;
  btn.textContent=signupMode?'Creating your account…':'Signing in…';
  const done=()=>{authBusy=false;try{window.__muchatAuthBusy=false;}catch(err){}
    btn.disabled=false;btn.textContent=signupMode?'Create account':'Sign in';};
  try{let data;
    if(signupMode&&!getPhoneValue('authPhone')){const el=$('#authErr');
      el.textContent='Enter your phone number with country code. People who have your number can add you and chat you by it.';
      el.classList.remove('hidden');el.hidden=false;const f=$('#authPhoneNumber');if(f)f.focus();done();return;}
    if(signupMode&&$('#securityAnswer').value.trim().length<2){const el=$('#authErr');
      el.textContent='Answer your favorite color/food question. Choose an answer only you know, and do not share it — it is how you change your password if you forget it.';
      el.classList.remove('hidden');el.hidden=false;$('#securityAnswer').focus();done();return;}
    if(signupMode){const avatar=await compressImageToDataUrl($('#photo').files[0],{square:true,maxDim:512,targetChars:450000});
      data=await api('/api/auth/signup',{method:'POST',offlineWhat:'create your account',body:{username:$('#username').value,display_name:$('#displayName').value,password:$('#password').value,avatar_url:avatar,phone:getPhoneValue('authPhone'),security_question:$('#securityQuestion').value,security_answer:$('#securityAnswer').value,device_label:clientDeviceLabel()}});}
    else data=await api('/api/auth/login',{method:'POST',body:{identifier:$('#username').value.trim(),country_code:$('#loginCountry').value,password:$('#password').value,device_label:clientDeviceLabel()}});
    rememberIdentifier(signupMode?$('#username').value.trim():$('#username').value.trim());
    finishAuth(data); // straight into chats; button stays as-is behind app
    authBusy=false;
  }catch(err){done();showAuthError(err.message,err.code);
    // Keep the identifier filled; put the cursor where the fix is.
    if(err.code==='wrong_password'){$('#password').focus();$('#password').select();}
    else if(err.code==='no_account')$('#username').focus();}};
$('#forgotAsk').onclick=async()=>{
  const errEl=$('#forgotErr');setHidden(errEl,true);
  const fail=msg=>{errEl.textContent=msg;errEl.classList.remove('hidden');};
  if(!isOnline()){fail('No internet connection. Turn on your data to reset your password.');updateNetUI();return;}
  if(!$('#forgotId').value.trim())return fail('Enter your username or phone number.');
  try{const d=await api('/api/auth/forgot-password/question',{method:'POST',offlineWhat:'reset your password',
      body:{identifier:$('#forgotId').value.trim(),country_code:$('#forgotCountry').value}});
    $('#forgotQuestionLabel').textContent=d.question;
    setHidden($('#forgotStep2'),false);
    $('#forgotAnswer').focus();
  }catch(err){fail(err.message);}};
$('#forgotForm').onsubmit=async e=>{e.preventDefault();
  const errEl=$('#forgotErr');setHidden(errEl,true);
  const fail=msg=>{errEl.textContent=msg;errEl.classList.remove('hidden');};
  if(!isOnline()){fail('No internet connection. Turn on your data to reset your password.');updateNetUI();return;}
  if($('#forgotStep2').classList.contains('hidden'))return $('#forgotAsk').click();
  if($('#forgotAnswer').value.trim().length<2)return fail('Enter your answer to your favorite question.');
  const pw=$('#forgotNewPw').value,pw2=$('#forgotNewPw2').value;
  if(pw.length<6)return fail('New password must be at least 6 characters.');
  if(pw!==pw2)return fail('The two new passwords are not the same. Type them again.');
  try{const data=await api('/api/auth/forgot-password',{method:'POST',offlineWhat:'reset your password',
      body:{identifier:$('#forgotId').value.trim(),country_code:$('#forgotCountry').value,security_answer:$('#forgotAnswer').value,new_password:pw,device_label:clientDeviceLabel()}});
    rememberIdentifier($('#forgotId').value.trim());
    toast('Password changed. You stay signed in on this phone.');
    finishAuth(data);
  }catch(err){fail(err.message);}};
async function enterApp(){
  if(!token||!me||!me.id){showAuth();return;} // never enter without a valid session
  document.documentElement.classList.add('has-session');
  $('#auth').classList.add('hidden');$('#main').classList.remove('hidden');updateHeaderAvatar();
  document.body.classList.remove('no-session');syncDesktopPlaceholder();
  ensureE2E(); // make this device's encryption key + upload public key
  if(me&&me.theme&&!storedGet(THEME_KEY))applyTheme(me.theme);
  loadCachedConversations();
  updateNetUI();
  render();
  await refresh();startPolling();}
function overlayOpen(){
  const root=document.getElementById('sheetRoot');
  if(root&&root.innerHTML.trim())return true;
  return ['settingsScreen','aboutScreen','mubotScreen'].some(id=>{
    const el=document.getElementById(id);
    return el&&!el.classList.contains('hidden');});}
function startPolling(){clearInterval(pollTimer);pollTimer=setInterval(async()=>{
  pollIncomingCall();
  /* While a menu/profile/settings popup is open, background polling
     must not re-render the app behind it (show/go flicker). */
  if(overlayOpen())return;
  if(currentConv)await loadMessages(false);
  else if(tab==='chats')await refresh(false);
  else if(tab==='updates'&&(++pollCount%8===0)&&$('#statusViewer').classList.contains('hidden')&&$('#statusAdd').classList.contains('hidden')&&$('#statusEditor').classList.contains('hidden')&&!pendingStatus)render();
},2000);}

/* ---------- tabs / lists ---------- */
function setTab(t){tab=t;showArchived=false;currentConv=null;currentConvObj=null;
  document.body.classList.remove('conv-open');$('#conv').classList.add('hidden');
  syncDesktopPlaceholder();
  document.body.dataset.tab=t;
  const title=document.querySelector('header.top h1');
  if(title)title.textContent=t==='updates'?'Updates':t==='communities'?'Communities':t==='calls'?'Calls':'MuChat';
  const cam=$('#cameraTopBtn');if(cam)cam.style.display=(t==='updates'||t==='communities'||t==='calls')?'none':'';
  const av=$('#ownAvatarBtn');if(av)av.style.display='none';
  const sb=$('#searchBtn');if(sb)sb.style.display=(t==='updates')?'':'none';
  document.querySelectorAll('#tabs button,#bottomNav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===t));
  $('#fab').style.display=(t==='chats')?'':'none';
  const muFab=$('#mubotFab');if(muFab)muFab.style.display=(t==='chats')?'':'none';
  render();}
document.querySelectorAll('#tabs button,#bottomNav button').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
function updateChatsBadge(){const n=conversations.reduce((a,c)=>a+(c.muted?0:(c.unread||0)),0);
  const b=$('#chatsBadge');if(!b)return;b.textContent=n>99?'99+':n;b.classList.toggle('hidden',!n);}
async function refresh(rerender=true){
  if(!isOnline()){loadCachedConversations();updateNetUI();
    if(rerender&&tab==='chats')render();return;}
  try{const d=await api('/api/conversations');conversations=d.conversations;
  await decryptMessages(conversations.map(c=>c.last_message).filter(Boolean));
  cacheConversations();updateChatsBadge();
  if(rerender&&tab==='chats')render();}
  catch(e){loadCachedConversations();updateNetUI();
    if(rerender&&tab==='chats')render();}}
function chatRow(c){return `<button class="row" data-conv="${c.id}">${avatarHTML(c.avatar_url,c.title,c.online)}
  <span class="mid"><span class="name">${esc(c.title)}</span><span class="last" style="display:block">${lastText(c)}</span></span>
  <span class="side"><span class="time ${c.unread?'unread':''}">${fmtTime(c.last_message?c.last_message.created_at:c.created_at)}</span>
  ${c.unread?`<br><span class="badge ${c.muted?'grey-badge':''}">${c.unread>999?'999+':c.unread}</span>`
    :(c.last_message&&c.last_message.sender_id===me.id?`<br>${tickHTML(c.last_message.tick)}`:'')}
  ${c.muted?`<br><span class="mute-ic" title="Muted">${MUTE_ICON}</span>`:''}
  ${c.pinned?`<br><span class="pin-ic" title="Pinned">${PIN_ICON}</span>`:''}</span></button>`;}
const MUTE_ICON=svgIcon('<path d="M4 10v4h3l5 4V6l-5 4H4Zm13 2 5-5m0 5-5-5"/>');
const ARCHIVE_ICON=svgIcon('<path d="M4 5h16v4H4zM6 9v10h12V9M10 13h4"/>');
const BLOCK_ICON=svgIcon('<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>');
const STAR_ICON=svgIcon('<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z"/>');
async function chatPref(c,body,okMsg){try{await api(`/api/conversations/${c.id}/prefs`,{method:'PATCH',body,offlineWhat:'change this chat'});
  closeSheet();await refresh(true);if(okMsg)toast(okMsg);}catch(e){toast(e.message);}}
function muteSheet(c){sheet(`<h2>Mute ${esc(c.title)}</h2>
  <p class="note" style="margin-bottom:8px">Muted chats still show unread messages in grey, but they do not count on the Chats badge.</p>
  <button class="actionbtn" data-mute="8h">${MUTE_ICON}Mute for 8 hours</button>
  <button class="actionbtn" data-mute="1week">${MUTE_ICON}Mute for 1 week</button>
  <button class="actionbtn" data-mute="always">${MUTE_ICON}Mute always</button>
  ${c.muted?`<button class="actionbtn" id="muteOff">${svgIcon('<path d="M4 10v4h3l5 4V6l-5 4H4Zm13.5-3.5a4 4 0 0 1 0 7"/>')}Unmute</button>`:''}
  <button class="actionbtn" id="muteCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  document.querySelectorAll('[data-mute]').forEach(b=>b.onclick=()=>chatPref(c,{mute:b.dataset.mute},'Chat muted.'));
  const off=$('#muteOff');if(off)off.onclick=()=>chatPref(c,{mute:'off'},'Chat unmuted.');
  $('#muteCancel').onclick=closeSheet;}
async function toggleBlock(c){const otherId=c.other_user_id;if(!otherId)return;
  if(!requireOnline(c.blocked_by_me?'unblock this person':'block this person'))return;
  if(c.blocked_by_me){try{await api(`/api/blocks/${otherId}`,{method:'DELETE',offlineWhat:'unblock this person'});
      closeSheet();toast('Unblocked. You can chat again.');await refresh(false);
      if(currentConv===c.id)loadMessages(false);}catch(e){toast(e.message);}return;}
  sheet(`<h2>Block ${esc(c.title)}?</h2>
    <p class="note" style="margin-bottom:16px">They will not be able to message you, and you will not be able to message them, until you unblock them. Their status will be hidden from you.</p>
    <button class="primary" id="blockYes" style="background:#b3261e;margin-bottom:10px">Block</button>
    <button class="primary" id="blockNo" style="background:#1f2c34;color:#e9edef">Cancel</button>`);
  $('#blockNo').onclick=closeSheet;
  $('#blockYes').onclick=async()=>{try{await api('/api/blocks',{method:'POST',body:{user_id:otherId},offlineWhat:'block this person'});
      closeSheet();toast('Blocked.');await refresh(false);
      if(currentConv===c.id)loadMessages(false);}catch(e){toast(e.message);}};}
function bindChatRows(v){v.querySelectorAll('[data-conv]').forEach(el=>{
  let timer=null,longPressed=false;
  el.addEventListener('contextmenu',e=>{e.preventDefault();
    const c=conversations.find(x=>x.id===el.dataset.conv);if(c)chatActions(c);});
  el.addEventListener('pointerdown',()=>{longPressed=false;
    timer=setTimeout(()=>{longPressed=true;
      const c=conversations.find(x=>x.id===el.dataset.conv);if(c)chatActions(c);},550);});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>clearTimeout(timer)));
  el.onclick=()=>{if(!longPressed)openConv(el.dataset.conv);};});}
function chatActions(c){sheet(`<h2>${esc(c.title)}</h2>
  <button class="actionbtn" id="caPin">${PIN_ICON}${c.pinned?'Unpin chat':'Pin chat'}</button>
  <button class="actionbtn" id="caFav">${STAR_ICON}${c.favorite?'Remove from Favorites':'Add to Favorites'}</button>
  <button class="actionbtn" id="caArchive">${ARCHIVE_ICON}${c.archived?'Unarchive chat':'Archive chat'}</button>
  <button class="actionbtn" id="caMute">${MUTE_ICON}${c.muted?'Unmute chat':'Mute chat'}</button>
  ${c.other_user_id?`<button class="actionbtn ${c.blocked_by_me?'':'danger'}" id="caBlock">${BLOCK_ICON}${c.blocked_by_me?'Unblock':'Block'}</button>`:''}
  <button class="actionbtn" id="caCall">${svgIcon('<path d="M5 4h4l1.5 4.5L8 10a12 12 0 0 0 6 6l1.5-2.5L20 15v4a1.6 1.6 0 0 1-1.7 1.6C10 20 4 14 3.4 5.7A1.6 1.6 0 0 1 5 4Z"/>')}Call</button>
  <button class="actionbtn" id="caCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  $('#caPin').onclick=()=>chatPref(c,{pinned:!c.pinned});
  $('#caFav').onclick=()=>chatPref(c,{favorite:!c.favorite});
  $('#caArchive').onclick=()=>chatPref(c,{archived:!c.archived},c.archived?'Chat unarchived.':'Chat archived.');
  $('#caMute').onclick=()=>muteSheet(c);
  const bl=$('#caBlock');if(bl)bl.onclick=()=>toggleBlock(c);
  $('#caCall').onclick=()=>callSheet(c.title,c.id);
  $('#caCancel').onclick=closeSheet;}
async function callSheet(name,convId){
  let c=conversations.find(x=>x.id===convId);
  if(!c&&convId){await refresh(false);c=conversations.find(x=>x.id===convId);}
  if(c&&c.is_group){groupCallSheet(c);return;}
  if(c&&c.is_self){toast('You cannot call yourself.');return;}
  const otherId=c?c.other_user_id:null;
  if(!otherId){toast('Open the chat with this person first, then tap call.');return;}
  sheet(`<h2>Call ${esc(c.title||name||'')}</h2>
  <p class="note" style="margin-bottom:14px">Voice and video calls work on MuChat now, including with people in other countries. Both phones need data.</p>
  <button class="actionbtn" id="callVoiceBtn">${PHONE_ICON}Voice call</button>
  <button class="actionbtn" id="callVideoBtn">${VIDEO_ICON}Video call</button>
  ${convId?`<button class="actionbtn" id="callChatNow">${svgIcon('<path d="M21 12a8 8 0 0 1-8 8H4l2.2-2.9A8 8 0 1 1 21 12Z"/>')}Chat now</button>`:''}
  <button class="actionbtn" id="callClose">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  $('#callVoiceBtn').onclick=()=>startCallTo(otherId,c.title,c.avatar_url,'voice');
  $('#callVideoBtn').onclick=()=>startCallTo(otherId,c.title,c.avatar_url,'video');
  const b=$('#callChatNow');if(b)b.onclick=()=>{closeSheet();
    $('#selectContact').classList.add('hidden');$('#newContact').classList.add('hidden');openConv(convId);};
  $('#callClose').onclick=closeSheet;}
async function render(){const v=$('#view');
  if(tab==='chats'){
    const activeConvs=conversations.filter(c=>!c.archived);
    const archivedConvs=conversations.filter(c=>c.archived);
    const unreadChats=activeConvs.filter(c=>c.unread>0).length;
    const groupCount=activeConvs.filter(c=>c.is_group).length;
    let list=(showArchived?archivedConvs:activeConvs).slice();
    if(chatFilter==='unread')list=list.filter(c=>c.unread>0);
    else if(chatFilter==='favorites')list=list.filter(c=>c.favorite);
    else if(chatFilter==='groups')list=list.filter(c=>c.is_group);
    if(chatSearchQ)list=list.filter(c=>(c.title+' '+(c.last_message?((c.last_message.deleted?'This message was deleted':msgSnippet(c.last_message))+' '+(c.last_message.sender_name||'')):'')).toLowerCase().includes(chatSearchQ));
    const chip=(key,label)=>`<button class="chip ${chatFilter===key?'active':''}" data-chip="${key}">${label}</button>`;
    const archivedUnread=archivedConvs.reduce((a,c)=>a+(c.unread||0),0);
    const archivedRow=(!showArchived&&archivedConvs.length&&!chatSearchQ&&chatFilter==='all')
      ?`<button class="row archived-row" id="archivedRow"><span class="arch-ic">${ARCHIVE_ICON}</span>
        <span class="mid"><span class="name">Archived</span></span>
        <span class="side"><span class="time">${archivedConvs.length}</span>
        ${archivedUnread?`<br><span class="badge">${archivedUnread>999?'999+':archivedUnread}</span>`:''}</span></button>`:'';
    const archivedHead=showArchived
      ?`<button class="row archived-row" id="archivedBack"><span class="arch-ic">${svgIcon('<path d="M19 12H5m6-7-7 7 7 7"/>')}</span>
        <span class="mid"><span class="name">Archived chats</span>
        <span class="last" style="display:block">New messages unarchive a chat</span></span></button>`:'';
    v.innerHTML=`<div class="chats-search">${SEARCH_ICON}<input id="listSearch" placeholder="Search" value="${esc(chatSearchQ)}"></div>
      <div class="chips">${chip('all','All')}${chip('unread','Unread'+(unreadChats?' '+unreadChats:''))}${chip('favorites','Favorites')}${chip('groups','Groups'+(groupCount?' '+groupCount:''))}<button class="chip plus-chip" id="chipPlus" aria-label="New chat">+</button></div>`
      +archivedHead+archivedRow+
      (list.length?list.map(chatRow).join('')
        :chatSearchQ?`<div class="search-empty">No chats match your search.<br>
            <button class="linkbtn" id="searchPeopleBtn" style="margin-top:10px;color:#25d366">Select contact to start a new chat</button></div>`
        :showArchived?'<div class="empty"><b>No archived chats</b><br>Press and hold a chat, then tap Archive chat.</div>'
        :chatFilter==='unread'?'<div class="empty"><b>No unread chats</b><br>You have read everything.</div>'
        :chatFilter==='favorites'?'<div class="empty"><b>No favorites yet</b><br>Press and hold a chat, then tap Add to Favorites.</div>'
        :chatFilter==='groups'?'<div class="empty"><b>No groups yet</b><br>Tap the green + button, then New group.</div>'
        :!isOnline()?`<div class="empty"><b>No internet connection</b><br>Turn on your data to load your chats.</div>`
        :`<div class="empty"><b>No chats yet</b><br>Tap the green + button to select a contact and start chatting.</div>`);
    bindChatRows(v);
    const ar=$('#archivedRow');if(ar)ar.onclick=()=>{showArchived=true;render();};
    const ab=$('#archivedBack');if(ab)ab.onclick=()=>{showArchived=false;render();};
    v.querySelectorAll('[data-chip]').forEach(el=>el.onclick=()=>{chatFilter=el.dataset.chip;showArchived=false;render();});
    $('#chipPlus').onclick=()=>openSelectContact();
    const sp=$('#searchPeopleBtn');if(sp)sp.onclick=()=>openSelectContact();
    const inp=$('#listSearch');
    inp.oninput=()=>{chatSearchQ=inp.value.trim().toLowerCase();
      const pos=inp.selectionStart;render();
      const n=$('#listSearch');n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}};
    return;}
  if(tab==='calls')return renderCalls(v);
  if(tab==='updates')return renderUpdates(v);
  if(tab==='communities')return renderCommunities(v);}
function statusPreviewHTML(s,profile){
  if(!s)return profile&&profile.avatar_url?`<img src="${esc(profile.avatar_url)}" alt="">`
    :`<div class="ud-textprev" style="background:#075e54">${esc(initials(profile?profile.display_name:'Me'))}</div>`;
  if(s.media_type==='video'&&s.media_url)return `<video src="${esc(s.media_url)}" muted preload="metadata" playsinline></video>`;
  if(s.media_url&&(s.media_type==='image'||!s.media_type))return `<img src="${esc(s.media_url)}" alt="">`;
  if(s.media_url)return `<div class="ud-textprev" style="background:linear-gradient(160deg,#075e54,#0b141a)">${esc(s.music_name||s.caption||'♪ Status')}</div>`;
  return `<div class="ud-textprev" style="background:${esc(s.background||'#008069')}">${esc((s.text||s.caption||'Status').slice(0,90))}</div>`;}
async function renderUpdates(v){
  const cachedU=cacheGet('updates');
  if(!cachedU)v.innerHTML='<div class="updates-dark"><div class="empty" style="color:#aebac1">Loading…</div></div>';
  try{let sd,cd;
    if(isOnline()){[sd,cd]=await Promise.all([api('/api/statuses'),api('/api/channels')]);
      cacheSet('updates',stripMedia({sd,cd}));}
    else if(cachedU){sd=cachedU.sd;cd=cachedU.cd;}
    else throw offlineError('see new status updates');
    // oldest first inside each person's group, so viewer plays 1st,2nd,3rd…
    const groups={};
    for(const s of sd.statuses.slice().reverse()){(groups[s.user_id]=groups[s.user_id]||[]).push(s);}
    myStatusesCache=groups[me.id]||[];
    const others=Object.values(groups).filter(g=>g[0].user_id!==me.id)
      .sort((a,b)=>{
        const aUnseen=a.some(s=>!s.viewed_by_me),bUnseen=b.some(s=>!s.viewed_by_me);
        if(aUnseen!==bUnseen)return aUnseen?-1:1;
        return b[b.length-1].created_at.localeCompare(a[a.length-1].created_at);});
    const myLatest=myStatusesCache[myStatusesCache.length-1];
    const cardHTML=(group,isMine)=>{
      const latest=group[group.length-1];
      const prof=isMine?me:(latest?latest.profile:{});
      const unseen=isMine||group.some(s=>!s.viewed_by_me);
      return `<button class="ud-card" data-status-user="${isMine?'me':latest.user_id}"
          data-search="${esc(((prof&&prof.display_name)||'')+' '+(isMine?'My status':'')).toLowerCase()}">
        ${statusPreviewHTML(latest,prof)}<span class="ud-shade"></span>
        <span class="ud-ava ${unseen?'':'seen'}">${avatarHTML(prof?prof.avatar_url:'',prof?prof.display_name:'')}</span>
        ${isMine?'<span class="ud-plus" data-add-status="1" role="button" aria-label="Add status">+</span>':''}
        ${group.length>1?`<span class="ud-count">${group.length}</span>`:''}
        <span class="ud-name">${isMine?'My status':esc(prof?prof.display_name:'Status')}</span>
      </button>`;};
    v.innerHTML=`<div class="updates-dark">
    <div class="ud-search hidden" id="updatesSearchWrap">${SEARCH_ICON}<input id="updatesSearch" placeholder="Search status and channels"></div>
    <div class="ud-h">Status</div>
    <div class="ud-cards" id="statusCards">
      ${cardHTML(myStatusesCache,true)}
      ${others.map(g=>cardHTML(g,false)).join('')}
    </div>
    ${pendingStatus?'<div style="padding:0 16px 10px"><span class="pending-chip" id="pendingStatusChip"></span></div>':''}
    ${others.length?'':'<p class="note" style="padding:0 16px 8px">No status from other people yet. Post yours with the green camera button, or ask friends to join MuChat.</p>'}
    <div class="ud-h" style="padding-top:8px">Channels</div>
    <div id="channelList">
    ${cd.channels.length?cd.channels.map(ch=>`
      <button class="ud-chan" data-channel="${ch.id}" data-search="${esc((ch.title+' '+(ch.last_post?ch.last_post.content||'':'')).toLowerCase())}">
        <span class="chan-ic" style="background:${chanColor(ch.title)}">${esc(initials(ch.title))}</span>
        <span class="mid"><span class="name">${esc(ch.title)} ${VERIFIED_ICON}</span>
        <span class="last">${ch.last_post?esc(ch.last_post.content||'Photo'):esc(ch.description||(ch.followers+' followers'))}</span></span>
        <span class="side"><span class="time">${ch.last_post?fmtTime(ch.last_post.created_at):''}</span>
        ${ch.unread?`<br><span class="badge">${ch.unread}</span>`:''}</span></button>`).join('')
      :'<p class="note" style="padding:6px 16px">No channels yet. Create one for your group, church, campus or business.</p>'}
    </div>
    <button class="create-row" id="newChannel">+ Create channel</button>
    <div style="height:74px"></div>
    <div class="ud-fabs">
      <button class="ud-fab-pencil" id="udTextStatus" aria-label="Text status"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 20h4.5L20 8.5a2.1 2.1 0 0 0-3-3L5.5 17 4 20Z"/></svg></button>
      <button class="ud-fab-cam" id="udCameraStatus" aria-label="Add status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h2.5l1.8-2.5h7.4L17.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.4"/><path d="M18.5 3v4M16.5 5h4" stroke-linecap="round"/></svg></button>
    </div>
    </div>`;
    updatePendingChip();
    const chip=$('#pendingStatusChip');
    if(chip)chip.onclick=()=>{if(pendingStatus&&pendingStatus.failed)retryPendingStatus();};
    v.querySelectorAll('[data-status-user]').forEach(el=>el.onclick=e=>{
      if(e.target.closest('[data-add-status]')){if(requireOnline('post a status'))statusComposer();return;}
      const uid=el.dataset.statusUser;
      if(uid==='me'){if(myStatusesCache.length)openStatusViewer(myStatusesCache,0);else statusComposer();}
      else openStatusViewer(groups[uid]||[],0);});
    $('#udTextStatus').onclick=()=>{if(requireOnline('post a status'))openStatusEditor({kind:'text',text:'',background:SS_BG[0]});};
    $('#udCameraStatus').onclick=()=>{if(requireOnline('post a status'))statusComposer();};
    $('#newChannel').onclick=()=>{if(requireOnline('create a channel'))channelComposer();};
    v.querySelectorAll('[data-channel]').forEach(el=>el.onclick=()=>openChannel(el.dataset.channel));
    const us=$('#updatesSearch');
    if(us)us.oninput=()=>{const q=us.value.trim().toLowerCase();
      v.querySelectorAll('[data-search]').forEach(el=>{
        el.style.display=(!q||el.dataset.search.includes(q))?'':'none';});};
  }catch(e){v.innerHTML=`<div class="updates-dark"><div class="empty" style="color:#aebac1">${esc(e.message)}</div></div>`;}}
async function renderCommunities(v){
  const cachedC=cacheGet('communities');
  if(!cachedC)v.innerHTML='<div class="empty">Loading…</div>';
  try{let comm;
    if(isOnline()){comm=await api('/api/communities');cacheSet('communities',stripMedia(comm));}
    else if(cachedC)comm=cachedC;
    else throw offlineError('see new communities');
    v.innerHTML=`
    <div class="comm-actions">
      <button id="commNewGroup">+ New group</button>
      <button id="commNewChannel">+ New channel</button>
    </div>
    <div class="section">Groups</div>
    ${comm.groups.length?comm.groups.map(g=>`<button class="row" data-conv="${g.id}"><span class="comm-thumb" style="background:${chanColor(g.title)}">${esc(initials(g.title))}</span><span class="mid"><span class="name">${esc(g.title)}</span><span class="last" style="display:block">${lastText(g)}</span></span><span class="side"><span class="time ${g.unread?'unread':''}">${fmtTime(g.last_message?g.last_message.created_at:g.created_at)}</span>${g.unread?`<br><span class="badge">${g.unread}</span>`:''}</span></button>`).join('')
      :'<p class="note" style="padding:6px 16px">No groups yet. Tap New group to create one.</p>'}
    <div class="section">Channels / Communities</div>
    ${comm.channels.length?comm.channels.map(ch=>`<div class="row" data-channel="${ch.id}" style="cursor:pointer"><span class="comm-thumb" style="background:${chanColor(ch.title)}">${esc(initials(ch.title))}</span><span class="mid"><span class="name">${esc(ch.title)} ${VERIFIED_ICON}</span><span class="last" style="display:block">${ch.last_post?esc(ch.last_post.content||'Photo'):('Channel · '+ch.followers+' followers')}</span></span><span class="side"><span class="time ${ch.unread?'unread':''}">${ch.last_post?fmtTime(ch.last_post.created_at):''}</span>${ch.unread?`<br><span class="badge">${ch.unread}</span>`:''}</span></div>`).join('')
      :'<p class="note" style="padding:6px 16px">Channels you create or follow will show here. Find more channels in Updates.</p>'}`;
    const evWrap=document.createElement('div');
    evWrap.innerHTML=`<div class="section">Events</div>`+
      ((comm.events&&comm.events.length)?comm.events.map(ev=>`<div class="row event-row"><span class="comm-thumb" style="background:#0d3b2e;color:#25d366">${svgIcon('<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>').replace('<svg','<svg width="26" height="26"')}</span><span class="mid"><span class="name">${esc(ev.title)}</span><span class="last" style="display:block">${esc(ev.description||('by '+(ev.owner?ev.owner.display_name:'')))}</span></span><span class="side"><span class="when">${ev.starts_at?esc(new Date(ev.starts_at).toLocaleString([],{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})):''}</span>${ev.mine?`<br><button class="linkbtn" data-del-event="${ev.id}" style="color:#ff6b60;font-size:12.5px;margin-top:4px">Delete</button>`:''}</span></div>`).join('')
      :'<p class="note" style="padding:6px 16px">No events yet. Tap the green + button, then New event.</p>');
    v.appendChild(evWrap);
    evWrap.querySelectorAll('[data-del-event]').forEach(el=>el.onclick=async()=>{
      if(!confirm('Delete this event?'))return;
      try{await api(`/api/events/${el.dataset.delEvent}`,{method:'DELETE'});render();}catch(e){toast(e.message);}});
    $('#commNewGroup').onclick=()=>{if(requireOnline('create a group'))groupComposer();};
    $('#commNewChannel').onclick=()=>{if(requireOnline('create a channel'))channelComposer();};
    bindChatRows(v);
    v.querySelectorAll('[data-channel]').forEach(el=>el.onclick=()=>openChannel(el.dataset.channel));
  }catch(e){v.innerHTML=`<div class="empty">${esc(e.message)}</div>`;}}
/* ---------- sheets ---------- */
/* If a mixed/broken cached copy ever loses its styling, a sheet must
never pop up as raw code/writing: check the sheet really is a fixed
overlay card, and if not, clear caches + service worker and reload the
clean live copy once (same heal as the head guard). */
let sheetHealTried=false;
function healBrokenStyle(){
  if(sheetHealTried)return;sheetHealTried=true;
  try{if(sessionStorage.getItem('chatapp_code_heal'))return;
    sessionStorage.setItem('chatapp_code_heal','1');}catch(e){}
  const done=()=>{const force=/[?&](login|fresh)=1(?:&|$)/.test(location.search);
    location.replace('/?v=36'+(force?'&login=1':''));};
  const jobs=[];
  if(window.caches&&caches.keys)jobs.push(caches.keys().then(ks=>
    Promise.all(ks.map(k=>caches.delete(k)))));
  if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)
    jobs.push(navigator.serviceWorker.getRegistrations().then(rs=>
      Promise.all(rs.map(r=>r.unregister()))));
  Promise.all(jobs).then(done,done);}
function sheetStyleOk(){
  const bg=$('#sheetBg');if(!bg)return true;
  const card=bg.querySelector('.card');if(!card)return false;
  try{const a=getComputedStyle(bg),b=getComputedStyle(card);
    const opaque=c=>{const m=/rgba?\(([^)]+)\)/.exec(c||'');
      if(!m)return c!=='transparent';
      const parts=m[1].split(',').map(x=>parseFloat(x));
      return parts.length<4||parts[3]>=0.99;};
    return bg.parentNode&&bg.parentNode.parentNode===document.body&&
      a.position==='fixed'&&a.display==='flex'&&opaque(a.backgroundColor)&&
      Number(a.zIndex)>=90&&opaque(b.backgroundColor);
  }catch(e){return true;}}
/* SETTINGS_PAGE v32: the guard must verify the INNER layout, not only
the container. The Settings-in-chat bug passed the old guard because
critical CSS styled #settingsScreen itself while .set-row/.s-title
(from the main stylesheet) were missing, so rows concatenated as
inline text over the chat composer. Now: body-level, fixed, opaque,
full-viewport, chat hidden underneath, and a real flex row layout —
anything less heals to the clean copy. */
function screenStyleOk(el){
  if(!el)return true;
  try{const a=getComputedStyle(el);
    if(el.parentNode!==document.body)return false;
    if(a.position!=='fixed'||a.display==='none')return false;
    if(a.backgroundColor==='rgba(0, 0, 0, 0)'||a.backgroundColor==='transparent')
      return false;
    if(Number(a.zIndex)<80)return false;
    const r=el.getBoundingClientRect();
    if(r.height<window.innerHeight*0.9)return false;
    if(r.width<Math.min(window.innerWidth,520)*0.9)return false;
    const conv=document.getElementById('conv');
    if(conv&&!conv.classList.contains('hidden')&&
       getComputedStyle(conv).visibility!=='hidden')return false;
    if(el.id==='settingsScreen'){
      const row=el.querySelector('.set-row'),title=el.querySelector('.s-title'),
        head=el.querySelector('.set-head'),photo=el.querySelector('.set-photo-btn');
      if(!row||!title||!head||!photo)return false;
      if(getComputedStyle(row).display!=='flex')return false;
      if(getComputedStyle(title).display!=='block')return false;
      if(getComputedStyle(head).position!=='relative')return false;
      /* SETTINGS_ARRANGED v35: arranged layout, not scattered —
         20px row padding, 120px photo, bubble centred in head,
         camera badge attached to the photo's bottom-right. */
      if(parseFloat(getComputedStyle(row).paddingLeft)<20)return false;
      const pr=photo.getBoundingClientRect();
      if(pr.width<110||pr.width>130)return false;
      const bubble=el.querySelector('.set-about-bubble'),
        cam=el.querySelector('.pf-camera');
      if(!bubble||!cam)return false;
      const br=bubble.getBoundingClientRect(),hr=head.getBoundingClientRect(),
        cr=cam.getBoundingClientRect();
      if(br.left<hr.left||br.right>hr.right)return false;
      if(Math.abs((br.left+br.width/2)-(hr.left+hr.width/2))>24)return false;
      if(cr.right<pr.left||cr.left>pr.right||cr.bottom<pr.top||cr.top>pr.bottom)
        return false;}
    if(el.id==='aboutScreen'){
      const head=el.querySelector('.about-head');
      if(!head||getComputedStyle(head).display!=='flex')return false;}
    return true;
  }catch(e){return true;}}
/* PROFILE_LAYER v31: profile/settings/about layers are direct
body-level fixed overlays, one at a time, with a solid opaque
backdrop — the outer app layer can never become part of, or show
through, the inner profile card (Muoneke's layer correction). */
function ensureBodyLayer(el){
  if(el&&el.parentNode!==document.body)document.body.appendChild(el);
  return el;}
function sheetRootEl(){
  let root=document.getElementById('sheetRoot');
  if(!root){root=document.createElement('div');root.id='sheetRoot';}
  ensureBodyLayer(root);
  /* Always last in body: above app, nav, conversation and Settings. */
  document.body.appendChild(root);
  return root;}
let sheetOpenedAt=0;
function sheet(html){
  sheetOpenedAt=Date.now();
  const root=sheetRootEl();
  /* Replace, never stack: exactly one sheet exists at any moment. */
  root.innerHTML=`<div class="sheet" id="sheetBg" role="dialog" aria-modal="true"><div class="card">${html}</div></div>`;
  document.body.classList.add('sheet-open');
  $('#sheetBg').onclick=e=>{e.stopPropagation();
    /* Ignore the ghost/same tap that opened this sheet: a popup must
       stay open until a real later tap outside, Back, or an item. */
    if(e.target.id==='sheetBg'&&Date.now()-sheetOpenedAt>450)closeSheet();};
  if(!sheetStyleOk()){closeSheet();healBrokenStyle();}}
function closeSheet(){
  const root=document.getElementById('sheetRoot');
  if(root)root.innerHTML='';
  document.body.classList.remove('sheet-open');}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(document.getElementById('sheetBg')||document.getElementById('waMenuBg')))closeSheet();});
$('#fab').onclick=()=>openSelectContact();
/* CONTACTS_PRIVATE: people pickers are built only from contacts this
signed-in user manually added. There is no all-users/discover list:
a fresh account sees nobody until they add a contact by phone/username. */
async function loadOwnContacts(){
  const d=await api('/api/contacts');
  contactsCache=d.contacts||[];
  cacheSet('contacts',stripMedia({contacts:contactsCache}));
  return contactsCache;}
function ownContactPeople(contacts){
  return (contacts||contactsCache||[])
    .filter(c=>c&&c.on_chatapp&&c.linked_user_id)
    .map(c=>({id:c.linked_user_id,
      display_name:c.name,
      username:(c.profile&&c.profile.username)||c.username||'',
      avatar_url:c.profile?c.profile.avatar_url:'',
      online:c.profile?!!c.profile.online:false,
      about:c.profile?(c.profile.about||''):'',
      blocked_by_me:c.profile?!!c.profile.blocked_by_me:false,
      phone:c.phone||'',contact:c}))
    .sort((a,b)=>a.display_name.localeCompare(b.display_name));}
function filterOwnPeople(people,q){
  const needle=String(q||'').trim().toLowerCase();
  if(!needle)return people;
  const digits=needle.replace(/\D/g,'');
  return people.filter(u=>{
    if((u.display_name+' @'+u.username).toLowerCase().includes(needle))return true;
    if(!digits||!u.phone)return false;
    const phoneDigits=u.phone.replace(/\D/g,'');
    const local=phoneDigits.startsWith('234')?'0'+phoneDigits.slice(3):phoneDigits;
    return phoneDigits.includes(digits)||local.includes(digits);});}
function noContactsHTML(actionId){
  return `<div class="empty" style="padding:24px 8px"><b>No contacts yet</b><br>
    Add someone by phone number or username. Nobody appears here until you add them.
    <br><button class="primary" id="${actionId}" style="margin-top:16px">Add contact</button></div>`;}
function bindAddContactButton(id){
  const b=$('#'+id);if(b)b.onclick=()=>{if(requireOnline('add a contact'))openNewContact(null);};}
async function newChatSheet(){if(!requireOnline('start a chat'))return;
  sheet(`<h2>New chat</h2>
    <div class="searchbar" style="margin:0 0 8px">${SEARCH_ICON}<input id="ncQ" placeholder="Search your contacts"></div>
    <div id="ncResults"><p class="note">Loading your contacts…</p></div>`);
  let people=[];
  try{people=ownContactPeople(await loadOwnContacts());}
  catch(e){const out=$('#ncResults');if(out)out.innerHTML=`<p class="note">${esc(e.message)}</p>`;return;}
  const out=$('#ncResults'),q=$('#ncQ');if(!out||!q)return;
  const draw=()=>{
    const list=filterOwnPeople(people,q.value);
    out.innerHTML=list.length?list.map(u=>`<button class="row" data-user="${u.id}">${avatarHTML(u.avatar_url,u.display_name,u.online)}
      <span class="mid"><span class="name">${esc(u.display_name)}</span><span class="last" style="display:block">@${esc(u.username)}${u.online?' · online':''}</span></span></button>`).join('')
      :(people.length?'<p class="note" style="padding:12px 4px">No contact found.</p>'
        :noContactsHTML('ncAddContact'));
    bindAddContactButton('ncAddContact');
    out.querySelectorAll('[data-user]').forEach(el=>el.onclick=async()=>{
      const u=list.find(x=>x.id===el.dataset.user);if(!u)return;
      try{const d=await api('/api/conversations',{method:'POST',body:{user_id:u.id}});
        closeSheet();await refresh(false);openConv(d.conversation.id);}
      catch(e){toast(e.message);}});};
  q.oninput=draw;draw();}
async function groupComposer(){if(!requireOnline('create a group'))return;sheet(`<h2>New group</h2>
  <input type="text" id="gTitle" placeholder="Group name" maxlength="80">
  <p class="note" style="margin-bottom:8px">Choose from your contacts:</p><div id="gMembers"></div>
  <button class="primary" id="gCreate" style="margin-top:14px">Create group</button>`);
  let people=[];
  try{people=ownContactPeople(await loadOwnContacts());}
  catch(e){toast(e.message);}
  const members=$('#gMembers');if(!members)return;
  members.innerHTML=people.length?people.map(u=>`<label class="checkrow"><input type="checkbox" value="${u.id}">
    ${avatarHTML(u.avatar_url,u.display_name,u.online)}<span><b>${esc(u.display_name)}</b><br><span class="note">@${esc(u.username)}</span></span></label>`).join('')
    :noContactsHTML('gAddContact');
  bindAddContactButton('gAddContact');
  $('#gCreate').onclick=async()=>{if(!requireOnline('create a group'))return;const ids=[...document.querySelectorAll('#gMembers input:checked')].map(x=>x.value);
    try{const r=await api('/api/conversations',{method:'POST',body:{is_group:true,title:$('#gTitle').value,member_ids:ids}});
      closeSheet();await refresh(false);setTab('communities');openConv(r.conversation.id);}catch(e){toast(e.message);}};}
/* ---------- status: Add status / editor / viewer (WhatsApp-style) ---------- */
let ssDraft=null;          // {kind:'image'|'video'|'voice'|'music'|'text'|'layout', file, blobUrl, text, background, overlay, rotate, cover}
let pendingStatus=null;    // optimistic post {label, progress, failed, retry}
let myStatusesCache=[];
const SS_BG=['#008069','#128c7e','#075e54','#6a5acd','#b23a48','#e07b39','#1d7fd1','#111b21','#7c5cd6','#0aa37e'];
const ssEsc=esc;
function ssKindOf(file){if(!file)return'image';
  if(file.type.startsWith('video/'))return'video';
  if(file.type.startsWith('audio/'))return'music';
  return'image';}
function openAddStatus(){if(!requireOnline('post a status'))return;closeSheet();
  $('#statusAdd').classList.remove('hidden');
  const grid=$('#ssGrid');
  grid.innerHTML=`
    <button class="ss-tile" id="ssCameraTile">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 8h2.5l1.8-2.5h7.4L17.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.4"/></svg>
      Camera</button>
    <button class="ss-tile" id="ssGalleryTile">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.5-4 3 3L16 12.5l3 3"/></svg>
      Photos &amp; videos</button>
    ${myStatusesCache.slice(0,10).map(s=>`<button class="ss-tile" data-my-status="${s.id}">
      ${s.media_type==='video'&&s.media_url?`<video src="${ssEsc(s.media_url)}" muted preload="metadata"></video><span class="dur">▶ video</span>`
        :s.media_url?`<img src="${ssEsc(s.media_url)}" alt="">`
        :`<span style="background:${ssEsc(s.background||'#008069')};width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff;padding:10px;text-align:center;font-weight:600">${ssEsc((s.text||s.caption||'Status').slice(0,60))}</span>`}
    </button>`).join('')}`;
  $('#ssCameraTile').onclick=()=>$('#ssCameraFile').click();
  $('#ssGalleryTile').onclick=()=>$('#ssGalleryFile').click();
  grid.querySelectorAll('[data-my-status]').forEach(el=>el.onclick=()=>{
    $('#statusAdd').classList.add('hidden');
    openStatusViewer(myStatusesCache,myStatusesCache.findIndex(s=>s.id===el.dataset.myStatus));});
}
function closeAddStatus(){$('#statusAdd').classList.add('hidden');}
function statusComposer(){if(requireOnline('post a status'))openAddStatus();}
$('#ssAddClose').onclick=closeAddStatus;
$('#ssGalleryFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openStatusEditor({kind:ssKindOf(f),file:f});};
$('#ssCameraFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openStatusEditor({kind:ssKindOf(f),file:f});};
$('#ssMusicFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openStatusEditor({kind:'music',file:f});};
$('#ssOptMusic').onclick=()=>$('#ssMusicFile').click();
$('#ssOptText').onclick=()=>openStatusEditor({kind:'text',text:'',background:SS_BG[0]});
$('#ssOptVoice').onclick=()=>openStatusEditor({kind:'voice',file:null});
$('#ssOptLayout').onclick=()=>$('#ssLayoutFiles').click();
$('#ssLayoutFiles').onchange=async e=>{const files=[...e.target.files].slice(0,4);e.target.value='';
  if(files.length<2){toast('Choose 2 to 4 photos for a layout status.');return;}
  try{const blob=await makeCollage(files);
    openStatusEditor({kind:'image',file:new File([blob],'layout.jpg',{type:'image/jpeg'}),layout:true});
  }catch(err){toast('This phone could not open one of those pictures. Try screenshots of them.');}};
function loadImageEl(src){return new Promise((res,rej)=>{const i=new Image();
  i.onload=()=>res(i);i.onerror=rej;i.src=src;});}
async function makeCollage(files){const W=1080,H=1350,c=document.createElement('canvas');
  c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#111b21';x.fillRect(0,0,W,H);
  const imgs=[];for(const f of files)imgs.push(await decodePicture(f));
  const cells=imgs.length===2?[[0,0,W,H/2],[0,H/2,W,H/2]]
    :imgs.length===3?[[0,0,W,H/2],[0,H/2,W/2,H/2],[W/2,H/2,W/2,H/2]]
    :[[0,0,W/2,H/2],[W/2,0,W/2,H/2],[0,H/2,W/2,H/2],[W/2,H/2,W/2,H/2]];
  imgs.forEach((img,i)=>{const[cx,cy,cw,ch]=cells[i];
    const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
    const scale=Math.max(cw/iw,ch/ih);
    const w=iw*scale,h=ih*scale;
    x.save();x.beginPath();x.rect(cx,cy,cw,ch);x.clip();
    x.drawImage(img,cx+(cw-w)/2,cy+(ch-h)/2,w,h);x.restore();});
  return new Promise(res=>c.toBlob(res,'image/jpeg',0.88));}
/* compress/resize a photo so any phone photo always posts */
async function prepareImageFile(file,rotate){
  if(file.type==='image/gif'&&!rotate&&file.size<=2400000)return file;
  let src;
  try{src=await decodePicture(file);}
  catch(e){throw new Error('This phone could not open that picture. If it is a special camera format, open it in your gallery, take a screenshot, and choose the screenshot.');}
  const{w:sw,h:sh}=pictureSize(src);
  if(!sw||!sh)throw new Error('This phone could not open that picture. Please try a screenshot of it.');
  const rot=((rotate||0)%360+360)%360;
  let max=1600;
  for(let round=0;round<7;round++){
    const scale=Math.min(1,max/Math.max(sw,sh));
    const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
    const c=document.createElement('canvas');
    c.width=(rot===90||rot===270)?h:w;c.height=(rot===90||rot===270)?w:h;
    const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,c.width,c.height);
    x.translate(c.width/2,c.height/2);x.rotate(rot*Math.PI/180);
    x.drawImage(src,-w/2,-h/2,w,h);
    for(const q of [0.9,0.84,0.78,0.72,0.64,0.56,0.48,0.4]){
      const blob=await new Promise(res=>c.toBlob(res,'image/jpeg',q));
      if(blob&&blob.size<=2400000){
        if(src.close)try{src.close();}catch(e){}
        return new File([blob],'status.jpg',{type:'image/jpeg'});}}
    max=Math.round(max*0.75);}
  if(src.close)try{src.close();}catch(e){}
  throw new Error('That picture could not be prepared. Please try a screenshot of it.');}
function openStatusEditor(draft){ssDraft={overlay:'',rotate:0,cover:false,...draft};
  closeAddStatus();closeSheet();
  $('#statusEditor').classList.remove('hidden');
  $('#ssCaption').value='';
  $('#ssUploadProgress').classList.add('hidden');
  renderStatusPreview();}
function closeStatusEditor(){$('#statusEditor').classList.add('hidden');
  if(ssDraft&&ssDraft.blobUrl)URL.revokeObjectURL(ssDraft.blobUrl);
  ssDraft=null;stopStatusVoice(true);}
function renderStatusPreview(){const p=$('#ssPreview');if(!ssDraft)return;
  p.classList.toggle('cover',!!ssDraft.cover);
  const overlay=ssDraft.overlay?`<div class="ss-overlay-text">${ssEsc(ssDraft.overlay)}</div>`:'';
  if(ssDraft.kind==='text'){
    p.innerHTML=`<div class="ss-textstatus" style="background:${ssEsc(ssDraft.background||SS_BG[0])}">
      <textarea id="ssTextInput" rows="4" maxlength="700" placeholder="Type a status">${ssEsc(ssDraft.text||'')}</textarea></div>
      <button class="ss-tool" id="ssBgCycle" aria-label="Change background colour" style="position:absolute;right:16px;bottom:16px;background:rgba(0,0,0,.35)"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="1.9"><circle cx="12" cy="12" r="8.5"/><circle cx="8.5" cy="10" r="1.3" fill="#fff"/><circle cx="15.5" cy="10" r="1.3" fill="#fff"/><circle cx="12" cy="15.5" r="1.3" fill="#fff"/></svg></button>`;
    const ta=$('#ssTextInput');ta.oninput=()=>ssDraft.text=ta.value;ta.focus();
    $('#ssBgCycle').onclick=()=>{const i=SS_BG.indexOf(ssDraft.background);
      ssDraft.background=SS_BG[(i+1)%SS_BG.length];renderStatusPreview();
      const t=$('#ssTextInput');t.focus();t.setSelectionRange(t.value.length,t.value.length);};
    return;}
  if(ssDraft.kind==='voice'&&!ssDraft.file){
    p.innerHTML=`<div class="ss-voice-ui">
      <div class="big-ic" style="width:96px;height:96px;border-radius:50%;background:#1f2c34;display:flex;align-items:center;justify-content:center;margin:0 auto 18px">
      <svg viewBox="0 0 24 24" width="44" height="44" fill="#00a884"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0h-2a4.5 4.5 0 0 1-9 0h-2ZM11 17.5h2V21h-2z"/></svg></div>
      <div id="ssVoiceState" style="color:#e9edef;font-size:17px;margin-bottom:18px">Tap record and speak your status</div>
      <button class="primary" id="ssVoiceRec" style="width:auto;padding:13px 30px">● Record voice status</button></div>`;
    $('#ssVoiceRec').onclick=toggleStatusVoice;return;}
  if(ssDraft.file&&!ssDraft.blobUrl)ssDraft.blobUrl=URL.createObjectURL(ssDraft.file);
  if(ssDraft.kind==='video'){
    p.innerHTML=`<video src="${ssDraft.blobUrl}" controls playsinline style="transform:rotate(${ssDraft.rotate||0}deg)"></video>${overlay}`;return;}
  if(ssDraft.kind==='music'||ssDraft.kind==='voice'){
    p.innerHTML=`<div class="ss-audio-card" style="width:100%;height:100%;background:linear-gradient(160deg,#075e54,#0b141a);display:flex;flex-direction:column;align-items:center;justify-content:center">
      <div class="big-ic"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 18.5A3.5 3.5 0 1 1 5.5 15c.5 0 1 .1 1.5.3V4l11-2v13.5a3.5 3.5 0 1 1-2-3.2V6.2L9 7.7v10.8Z"/></svg></div>
      <div style="color:#fff;font-weight:600;max-width:86%;word-wrap:break-word">${ssEsc(ssDraft.file?ssDraft.file.name:'Voice status')}</div>
      <audio controls src="${ssDraft.blobUrl}"></audio></div>${overlay}`;return;}
  p.innerHTML=`<img src="${ssDraft.blobUrl}" alt="" style="transform:rotate(${ssDraft.rotate||0}deg)">${overlay}`;}
$('#ssEdClose').onclick=closeStatusEditor;
$('#ssToolMusic').onclick=()=>$('#ssMusicFile').click();
$('#ssToolSticker').onclick=()=>{if(!ssDraft)return;
  sheet(`<h2>Add a sticker</h2>
    <div class="about-emoji-row" style="font-size:34px">
    ${['😊','❤️','🙏','🔥','🎉','💯','⭐','🌙','☀️','🎵','⚽','💪'].map(e=>
      `<button type="button" data-sticker="${e}" aria-label="Add ${e} sticker">${e}</button>`).join('')}
    </div>
    <button class="primary" id="stickerCancel" style="margin-top:16px;background:#1f2c34;color:#e9edef">Cancel</button>`);
  document.querySelectorAll('[data-sticker]').forEach(b=>b.onclick=()=>{
    ssDraft.overlay=((ssDraft.overlay||'')+' '+b.dataset.sticker).trim().slice(0,200);
    closeSheet();renderStatusPreview();});
  $('#stickerCancel').onclick=closeSheet;};
$('#ssToolCrop').onclick=()=>{if(!ssDraft)return;
  if(ssDraft.kind==='image'){ssDraft.rotate=((ssDraft.rotate||0)+90)%360;renderStatusPreview();toast('Photo rotated. Tap again to rotate more.');}
  else{ssDraft.cover=!ssDraft.cover;renderStatusPreview();toast(ssDraft.cover?'Filling the screen.':'Showing the whole picture.');}};
$('#ssToolText').onclick=()=>{if(!ssDraft)return;
  const t=prompt('Write words on your status (leave empty to remove):',ssDraft.overlay||'');
  if(t===null)return;ssDraft.overlay=t.trim().slice(0,200);renderStatusPreview();};
/* voice status recording */
let ssRecorder=null,ssChunks=[],ssStream=null;
function stopStatusVoice(silent){if(ssRecorder&&ssRecorder.state==='recording'){try{ssRecorder.stop();}catch{}}
  if(ssStream){ssStream.getTracks().forEach(t=>t.stop());ssStream=null;}}
async function toggleStatusVoice(){
  if(ssRecorder&&ssRecorder.state==='recording'){ssRecorder.stop();return;}
  try{ssStream=await navigator.mediaDevices.getUserMedia({audio:true});
    ssRecorder=new MediaRecorder(ssStream);ssChunks=[];
    ssRecorder.ondataavailable=e=>ssChunks.push(e.data);
    ssRecorder.onstop=()=>{if(ssStream){ssStream.getTracks().forEach(t=>t.stop());ssStream=null;}
      const blob=new Blob(ssChunks,{type:ssRecorder.mimeType||'audio/webm'});
      if(!ssDraft||ssDraft.kind!=='voice')return;
      ssDraft.file=new File([blob],'voice-status.webm',{type:blob.type});
      if(ssDraft.blobUrl)URL.revokeObjectURL(ssDraft.blobUrl);ssDraft.blobUrl='';
      renderStatusPreview();};
    ssRecorder.start();
    const st=$('#ssVoiceState'),btn=$('#ssVoiceRec');
    if(st)st.innerHTML='<span class="rec-dot" style="display:inline-block;margin:0 8px 0 0;vertical-align:middle"></span>Recording… speak now';
    if(btn)btn.textContent='■ Stop recording';
  }catch(e){toast('Microphone permission is needed for a voice status.');}}
/* posting: optimistic, caption optional, progress + retry */
function uploadStatusFile(file,caption,overlay,background,onProgress){
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();const sentToken=token;
    xhr.open('POST','/api/statuses/upload');
    xhr.setRequestHeader('Authorization','Bearer '+sentToken);
    xhr.setRequestHeader('Content-Type',file.type||'application/octet-stream');
    xhr.setRequestHeader('X-Status-Caption',encodeURIComponent(caption||''));
    xhr.setRequestHeader('X-Status-Text-Overlay',encodeURIComponent(overlay||''));
    xhr.setRequestHeader('X-Status-Background',encodeURIComponent(background||''));
    xhr.setRequestHeader('X-Status-Music-Name',encodeURIComponent(file&&file.name?file.name:''));
    xhr.upload.onprogress=e=>{if(e.lengthComputable&&onProgress)onProgress(Math.round(e.loaded/e.total*100));};
    xhr.onload=()=>{let d={};try{d=JSON.parse(xhr.responseText);}catch{}
      if(xhr.status>=200&&xhr.status<300)resolve(d);
      else{if(xhr.status===401&&sentToken&&token===sentToken)sessionEnded();
        const e=new Error(d.error||'Status did not post. Please tap retry.');e.status=xhr.status;reject(e);}};
    xhr.onerror=()=>{setNetState('offline');
      const e=offlineError('post your status');
      e.message='No internet connection. Turn on your data, then tap retry to post your status.';
      reject(e);};
    xhr.send(file);});}
async function doPostStatus(draft,caption){
  if(draft.kind==='text'){
    const text=(draft.text||'').trim();
    if(!text)throw new Error('Write your status first, then tap the green button.');
    return api('/api/statuses',{method:'POST',body:{text,caption:caption||'',background:draft.background||SS_BG[0],text_overlay:draft.overlay||'',music_name:''}});}
  if(!draft.file)throw new Error(draft.kind==='voice'?'Record your voice status first.':'Choose a photo or video first.');
  let file=draft.file;
  if(draft.kind==='image')file=await prepareImageFile(file,draft.rotate);
  return uploadStatusFile(file,caption||'',draft.overlay||'',draft.background||'',
    pct=>{if(pendingStatus){pendingStatus.progress=pct;updatePendingChip();}});}
function updatePendingChip(){const el=$('#pendingStatusChip');if(!el||!pendingStatus)return;
  el.textContent=pendingStatus.failed?'⚠ Not posted — tap to retry'
    :'Posting… '+(pendingStatus.progress?pendingStatus.progress+'%':'');
  el.className='pending-chip'+(pendingStatus.failed?' failed':'');}
$('#ssSend').onclick=async()=>{if(!ssDraft)return;
  if(!requireOnline('post a status'))return;
  const draft={...ssDraft};const caption=$('#ssCaption').value.trim(); // optional
  if(draft.kind==='text'&&!(draft.text||'').trim()){toast('Write your status first, then tap the green button.');return;}
  if(draft.kind==='voice'&&!draft.file){toast('Record your voice status first.');return;}
  closeStatusEditor();
  pendingStatus={progress:0,failed:false,draft,caption};
  setTab('updates'); // status appears immediately in Updates
  try{await doPostStatus(draft,caption);
    pendingStatus=null;toast('Status posted. It will disappear after 24 hours.');
    if(tab==='updates')render();
  }catch(e){if(pendingStatus){pendingStatus.failed=true;pendingStatus.error=e.message;}
    toast(e.message);if(tab==='updates')render();}};
async function retryPendingStatus(){if(!pendingStatus)return;
  if(!requireOnline('post your status'))return;
  pendingStatus.failed=false;pendingStatus.progress=0;updatePendingChip();
  try{await doPostStatus(pendingStatus.draft,pendingStatus.caption);
    pendingStatus=null;toast('Status posted. It will disappear after 24 hours.');
    if(tab==='updates')render();
  }catch(e){pendingStatus.failed=true;toast(e.message);updatePendingChip();}}
/* ---------- status viewer (WhatsApp-style) ---------- */
let svList=[],svIndex=0,svTimer=null,svRaf=null;
let svDuration=5000,svRemaining=5000,svStartedAt=0,svPaused=false,svMediaEl=null,svPressTimer=null,svHeld=false;
function timeAgo(iso){if(!iso)return'';const s=Math.max(0,(Date.now()-new Date(iso))/1000);
  if(s<60)return'now';if(s<3600)return Math.floor(s/60)+'m';
  if(s<86400)return Math.floor(s/3600)+'h';return fmtTime(iso);}
function showStatus(s){openStatusViewer([s],0);}
function openStatusViewer(list,index){svList=(list||[]).filter(Boolean);
  if(!svList.length)return;svIndex=Math.min(Math.max(index||0,0),svList.length-1);
  $('#statusViewer').classList.remove('hidden');renderStatusViewer();}
function stopSvClock(){clearTimeout(svTimer);cancelAnimationFrame(svRaf);}
function closeStatusViewer(){stopSvClock();
  if(svMediaEl){try{svMediaEl.pause();}catch(e){}}
  svMediaEl=null;svPaused=false;
  $('#statusViewer').classList.add('hidden');svList=[];
  if(tab==='updates')render();}
function svBarEl(){return document.querySelector(`[data-bar="${svIndex}"]`);}
function paintSvBar(){const bar=svBarEl();if(!bar)return;
  const elapsed=svPaused?(svDuration-svRemaining)
    :(svDuration-svRemaining)+(performance.now()-svStartedAt);
  bar.style.transform=`scaleX(${Math.min(1,Math.max(0,elapsed/svDuration))})`;}
function runSvClock(){stopSvClock();svStartedAt=performance.now();
  const step=()=>{paintSvBar();if(!svPaused)svRaf=requestAnimationFrame(step);};
  svRaf=requestAnimationFrame(step);
  svTimer=setTimeout(()=>svGo(1),Math.max(50,svRemaining));}
function setSvDuration(ms){svDuration=Math.max(1500,ms||5000);svRemaining=svDuration;
  if(!svPaused)runSvClock();else paintSvBar();}
function pauseStatus(){if(svPaused||!svList.length)return;svPaused=true;
  svRemaining=Math.max(0,svRemaining-(performance.now()-svStartedAt));
  stopSvClock();paintSvBar();
  if(svMediaEl&&!svMediaEl.paused)svMediaEl.pause();}
function resumeStatus(){if(!svPaused||!svList.length)return;svPaused=false;
  if(svMediaEl&&svMediaEl.paused)svMediaEl.play().catch(()=>{});
  runSvClock();}
async function recordStatusView(s){if(!s||s.user_id===me.id||!isOnline())return;
  s.viewed_by_me=true;
  try{await api(`/api/statuses/${s.id}/view`,{method:'POST'});}catch(e){}}
async function loadOwnViews(s){const pill=$('#svViewsPill');if(!pill)return;
  if(!isOnline()){pill.innerHTML='<span>'+(s.views_count!=null?s.views_count+' views':'Views')+'</span>';return;}
  try{const d=await api(`/api/statuses/${s.id}/views`);
    if(!svList[svIndex]||svList[svIndex].id!==s.id)return;
    s.views_count=d.views_count;s._viewers=d.viewers;
    const avas=d.viewers.slice(0,3).map(v=>avatarHTML(v.profile.avatar_url,v.profile.display_name)).join('');
    pill.innerHTML=`<span class="vavas">${avas}</span><span>${d.views_count} view${d.views_count===1?'':'s'}</span>`;
  }catch(e){pill.innerHTML='<span>'+(s.views_count!=null?s.views_count+' views':'Views')+'</span>';}}
function renderStatusViewer(){stopSvClock();svPaused=false;svMediaEl=null;
  const s=svList[svIndex];if(!s)return closeStatusViewer();
  recordStatusView(s);
  $('#svBars').innerHTML=svList.map((_,i)=>`<i><b data-bar="${i}"></b></i>`).join('');
  svList.forEach((_,i)=>{const b=document.querySelector(`[data-bar="${i}"]`);
    if(b)b.style.transform=`scaleX(${i<svIndex?1:0})`;});
  const prof=s.profile||{};const own=s.user_id===me.id;
  const music=s.music_name?` · ♪ ${esc(s.music_name.replace(/\.[^.]+$/,''))}`:'';
  $('#svHead').innerHTML=`
    <button class="ss-x" id="svBack" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6-7-7 7 7 7"/></svg></button>
    <span class="sv-ava-wrap">${avatarHTML(prof.avatar_url,prof.display_name)}${own?'<button class="sv-plus" id="svAdd" aria-label="Add another status">+</button>':''}</span>
    <div class="who"><b>${own?'My status':esc(prof.display_name||'Status')}</b>
    <span>${timeAgo(s.created_at)}${music}</span></div>
    <button class="ss-x" id="svMenu" aria-label="Status menu"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg></button>`;
  $('#svBack').onclick=closeStatusViewer;
  const add=$('#svAdd');if(add)add.onclick=e=>{e.stopPropagation();if(requireOnline('post a status')){closeStatusViewer();statusComposer();}};
  $('#svMenu').onclick=()=>statusViewerMenu(s);
  const media=$('#svMedia');
  media.querySelectorAll(':not(.sv-tap)').forEach(el=>el.remove());
  const overlay=s.text_overlay?`<div class="ss-overlay-text">${esc(s.text_overlay)}</div>`:'';
  const downloadBtn=s.media_url?`<button class="sv-download" id="svDownload" aria-label="Download status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5M5 20h14"/></svg></button>`:'';
  let durMs=5000;
  if(s.media_type==='video'&&s.media_url){
    media.insertAdjacentHTML('afterbegin',`<video src="${esc(s.media_url)}" autoplay playsinline></video>${overlay}${downloadBtn}`);
    svMediaEl=media.querySelector('video');durMs=0;
    svMediaEl.onended=()=>{if(!svPaused)svGo(1);};
    svMediaEl.onloadedmetadata=()=>setSvDuration((svMediaEl.duration||5)*1000);
    svMediaEl.play().catch(()=>{svMediaEl.muted=true;svMediaEl.play().catch(()=>{});});
  }else if((s.media_type==='voice'||s.media_type==='music'||(s.media_url&&/\.(mp3|m4a|ogg|wav|aac|webm)$/i.test(s.media_url)))&&s.media_url){
    media.insertAdjacentHTML('afterbegin',`<div class="ss-audio-card" style="width:100%;height:100%;background:linear-gradient(160deg,#075e54,#000);display:flex;flex-direction:column;align-items:center;justify-content:center">
      <div class="big-ic"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 18.5A3.5 3.5 0 1 1 5.5 15c.5 0 1 .1 1.5.3V4l11-2v13.5a3.5 3.5 0 1 1-2-3.2V6.2L9 7.7v10.8Z"/></svg></div>
      ${s.music_name?`<div style="color:#fff;font-weight:600;max-width:86%;word-wrap:break-word">${esc(s.music_name)}</div>`:''}
      <audio autoplay src="${esc(s.media_url)}"></audio></div>${overlay}${downloadBtn}`);
    svMediaEl=media.querySelector('audio');durMs=0;
    svMediaEl.onended=()=>{if(!svPaused)svGo(1);};
    svMediaEl.onloadedmetadata=()=>setSvDuration((svMediaEl.duration||5)*1000);
    svMediaEl.play().catch(()=>{});
  }else if(s.media_url){
    media.insertAdjacentHTML('afterbegin',`<img src="${esc(s.media_url)}" alt="">${overlay}${downloadBtn}`);
  }else{
    media.insertAdjacentHTML('afterbegin',`<div class="ss-textstatus" style="background:${esc(s.background||'#008069')};color:#fff;font-size:30px;font-weight:600;line-height:1.35;white-space:pre-wrap;word-wrap:break-word">${esc(s.text||s.caption||'')}</div>`);
  }
  const dl=$('#svDownload');if(dl)dl.onclick=e=>{e.stopPropagation();downloadStatus(s);};
  const cap=(s.media_url||s.text)?(s.caption||''):'';
  $('#svCaption').textContent=cap;
  $('#svCaption').style.display=cap?'':'none';
  $('#svBottom').innerHTML=`
    ${own?`<button class="sv-views" id="svViewsPill"><span>${s.views_count||0} views</span></button>`:'<span></span>'}
    <span class="sv-share-row">
      <button class="sv-round" id="svShare" aria-label="Share status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="m8.3 10.8 6.9-4M8.3 13.2l6.9 4"/></svg></button>
    </span>`;
  const pill=$('#svViewsPill');if(pill){pill.onclick=()=>showStatusViewers(s);loadOwnViews(s);}
  $('#svShare').onclick=()=>shareStatus(s);
  if(durMs)setSvDuration(durMs);
  else{svDuration=60000;svRemaining=60000;runSvClock();
    setTimeout(()=>{if(svList[svIndex]===s&&(!svMediaEl||!svMediaEl.duration))setSvDuration(8000);},1500);}}
function downloadStatus(s){if(!s.media_url)return;if(!requireOnline('download this status'))return;
  const a=document.createElement('a');
  a.href=s.media_url;a.download='muchat-status'+(s.media_url.match(/\.[a-z0-9]+$/i)||[''])[0];
  document.body.appendChild(a);a.click();a.remove();toast('Downloading status…');}
async function shareStatus(s){
  const url=s.media_url?new URL(s.media_url,location.href).href:location.href;
  const text=s.caption||s.text||'Status on MuChat';
  try{if(navigator.share){await navigator.share({title:'MuChat status',text,url});return;}}
  catch(e){if(e&&e.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(url);toast('Status link copied.');}
  catch(e){toast(url);}}
async function showStatusViewers(s){pauseStatus();
  sheet('<h2>Views</h2><p class="note">Loading…</p>');
  try{let d;
    if(isOnline()){d=await api(`/api/statuses/${s.id}/views`);s._viewers=d.viewers;s.views_count=d.views_count;}
    else if(s._viewers)d={viewers:s._viewers,views_count:s.views_count!=null?s.views_count:s._viewers.length};
    else throw offlineError('see who viewed your status');
    sheet(`<h2>${d.views_count} view${d.views_count===1?'':'s'}</h2>
      ${d.viewers.length?d.viewers.map(v=>`<div class="viewer-row">${avatarHTML(v.profile.avatar_url,v.profile.display_name)}
        <span class="mid" style="flex:1;min-width:0"><b>${esc(v.profile.display_name)}</b><br>
        <span class="note">@${esc(v.profile.username)} · ${timeAgo(v.viewed_at)} ago</span></span></div>`).join('')
        :'<p class="note">No one has viewed this status yet. Views will show here.</p>'}
      <button class="primary" id="viewsClose" style="margin-top:14px">Close</button>`);
  }catch(e){sheet(`<h2>Views</h2><p class="note">${esc(e.message)}</p>
    <button class="primary" id="viewsClose" style="margin-top:14px">Close</button>`);}
  const c=$('#viewsClose');if(c)c.onclick=()=>{closeSheet();resumeStatus();};
  const bg=$('#sheetBg');if(bg)bg.onclick=e=>{if(e.target.id==='sheetBg'){closeSheet();resumeStatus();}};}
function statusViewerMenu(s){pauseStatus();const own=s.user_id===me.id;
  sheet(`
    ${own?`<button class="actionbtn" id="svmAdd">${svgIcon('<path d="M12 5v14M5 12h14"/>')}Add another status</button>
    <button class="actionbtn" id="svmViews">${svgIcon('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>')}See views</button>
    <button class="actionbtn danger" id="svmDelete">${svgIcon('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7M10 11v6M14 11v6"/>')}Delete status</button>`
    :''}
    <button class="actionbtn" id="svmShare">${svgIcon('<circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="m8.3 10.8 6.9-4M8.3 13.2l6.9 4"/>')}Share</button>
    ${s.media_url?`<button class="actionbtn" id="svmDownload">${svgIcon('<path d="M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5M5 20h14"/>')}Download</button>`:''}
    <button class="actionbtn" id="svmCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  const resume=()=>{closeSheet();resumeStatus();};
  $('#svmCancel').onclick=resume;
  const bg=$('#sheetBg');if(bg)bg.onclick=e=>{if(e.target.id==='sheetBg')resume();};
  $('#svmShare').onclick=()=>{closeSheet();shareStatus(s);resumeStatus();};
  const dl=$('#svmDownload');if(dl)dl.onclick=()=>{downloadStatus(s);resume();};
  const add=$('#svmAdd');if(add)add.onclick=()=>{if(!requireOnline('post a status'))return;closeSheet();closeStatusViewer();statusComposer();};
  const views=$('#svmViews');if(views)views.onclick=()=>showStatusViewers(s);
  const del=$('#svmDelete');if(del)del.onclick=async()=>{if(!requireOnline('delete this status'))return;
    if(!confirm('Delete this status for everyone?')){resume();return;}
    try{await api(`/api/statuses/${s.id}`,{method:'DELETE'});
      closeSheet();svList.splice(svIndex,1);
      myStatusesCache=myStatusesCache.filter(x=>x.id!==s.id);
      toast('Status deleted.');
      if(!svList.length)closeStatusViewer();
      else{if(svIndex>=svList.length)svIndex=svList.length-1;renderStatusViewer();}
    }catch(e){toast(e.message);resume();}};}
function svGo(dir){const n=svIndex+dir;
  if(n<0){renderStatusViewer();return;}
  if(n>=svList.length){closeStatusViewer();return;}
  svIndex=n;renderStatusViewer();}
/* tap left = back, tap right = forward, hold = pause, swipe down = close */
function bindStatusTap(el,dir){
  el.addEventListener('pointerdown',()=>{svHeld=false;
    clearTimeout(svPressTimer);
    svPressTimer=setTimeout(()=>{svHeld=true;pauseStatus();},260);});
  el.addEventListener('pointerup',()=>{clearTimeout(svPressTimer);
    if(svHeld){svHeld=false;resumeStatus();return;}
    svGo(dir);});
  el.addEventListener('pointercancel',()=>{clearTimeout(svPressTimer);
    if(svHeld){svHeld=false;resumeStatus();}});
  el.addEventListener('contextmenu',e=>e.preventDefault());}
bindStatusTap($('#svNext'),1);
bindStatusTap($('#svPrev'),-1);
(function(){let startY=null;
  const viewer=$('#statusViewer');
  viewer.addEventListener('touchstart',e=>{startY=e.touches[0].clientY;},{passive:true});
  viewer.addEventListener('touchmove',e=>{if(startY===null)return;
    if(e.touches[0].clientY-startY>90){startY=null;closeStatusViewer();}},{passive:true});
  viewer.addEventListener('touchend',()=>{startY=null;},{passive:true});})();
function channelComposer(title){if(!requireOnline('create a channel'))return;sheet(`<h2>${esc(title||'Create channel')}</h2>
  <input type="text" id="chTitle" placeholder="Channel name" maxlength="80">
  <textarea id="chDesc" rows="2" placeholder="What is this channel about? (optional)" maxlength="300"></textarea>
  <button class="primary" id="chCreate">Create channel</button>`);
  $('#chCreate').onclick=async()=>{if(!requireOnline('create a channel'))return;try{const d=await api('/api/channels',{method:'POST',
    body:{title:$('#chTitle').value,description:$('#chDesc').value}});
    closeSheet();openChannel(d.channel.id);}catch(e){toast(e.message);}};}
async function openChannel(id){
  const cachedCh=cacheGet('channel_'+id);
  if(!cachedCh)sheet('<h2>Loading…</h2>');
  try{let d;
    if(!isOnline()){if(cachedCh)d=cachedCh;else throw offlineError('open this channel');}
    else try{d=await api(`/api/channels/${id}/posts`);cacheSet('channel_'+id,stripMedia(d));}
    catch(e){ // not following yet: show follow screen from channel list
      const list=await api('/api/channels');const ch=list.channels.find(c=>c.id===id);
      if(!ch)throw e;
      sheet(`<h2>${esc(ch.title)}</h2><p class="note">${esc(ch.description||'')}</p>
        <p class="note" style="margin:10px 0">${ch.followers} follower${ch.followers===1?'':'s'} · by ${esc(ch.owner?ch.owner.display_name:'')}</p>
        <button class="primary" id="followBtn">Follow channel</button>`);
      $('#followBtn').onclick=async()=>{if(!requireOnline('follow this channel'))return;try{await api(`/api/channels/${id}/follow`,{method:'POST'});openChannel(id);}catch(e){toast(e.message);}};
      return;}
    const ch=d.channel;
    sheet(`<h2>${esc(ch.title)}</h2><p class="note">${esc(ch.description||'')}</p>
      <p class="note" style="margin:8px 0">${ch.followers} follower${ch.followers===1?'':'s'} · by ${esc(ch.owner?ch.owner.display_name:'')}</p>
      ${ch.owner_id===me.id?`<textarea id="postText" rows="3" placeholder="Write an announcement…" maxlength="4000"></textarea>
        <div class="field"><label>Add a photo (optional)</label><input type="file" id="postPhoto" accept="${IMAGE_ACCEPT}"></div>
        <button class="primary" id="postBtn">Post to channel</button>`:''}
      <div style="margin-top:14px">${d.posts.length?d.posts.slice().reverse().map(pst=>`
        <div class="post" style="margin:10px 0"><b>${esc(pst.author?pst.author.display_name:'')}</b>
        ${pst.content?`<p style="margin-top:5px">${esc(pst.content)}</p>`:''}
        ${pst.media_url?`<img src="${esc(pst.media_url)}" alt="">`:''}
        <div class="when">${fmtTime(pst.created_at)}</div></div>`).join('')
        :'<p class="note">No announcements yet.</p>'}</div>`);
    const pb=$('#postBtn');if(pb)pb.onclick=async()=>{if(!requireOnline('post to this channel'))return;try{
      const media=await compressImageToDataUrl($('#postPhoto').files[0],{maxDim:1600,targetChars:1350000});
      await api(`/api/channels/${id}/posts`,{method:'POST',body:{content:$('#postText').value,media_url:media}});
      openChannel(id);}catch(e){toast(e.message);}};
  }catch(e){if(cachedCh&&!isOnline()){sheet(`<h2>${esc(cachedCh.channel.title)}</h2>
      <p class="note">No internet connection. Showing last known announcements. Turn on your data for new posts.</p>
      <div style="margin-top:14px">${(cachedCh.posts||[]).slice().reverse().map(pst=>`
        <div class="post" style="margin:10px 0"><b>${esc(pst.author?pst.author.display_name:'')}</b>
        ${pst.content?`<p style="margin-top:5px">${esc(pst.content)}</p>`:''}
        <div class="when">${fmtTime(pst.created_at)}</div></div>`).join('')||'<p class="note">No announcements yet.</p>'}</div>`);}
    else sheet(`<h2>Channel</h2><p class="note">${esc(e.message)}</p>`);}}

/* ---------- install + menu ---------- */
function installSheet(){sheet(`<h2>Install MuChat on your phone or computer</h2>
  <p class="note" style="margin-bottom:10px">MuChat is free and downloadable from <b>Chrome</b>.
  No Play Store or Apple Store needed. Open this link in Chrome:<br>
  <b style="word-break:break-all">https://chatapp-website-production.up.railway.app/</b></p>
  <p class="note" style="margin-bottom:6px"><b>On Android Chrome:</b></p>
  <ol class="steps">
    <li>Open the MuChat link above in <b>Chrome</b></li>
    <li>Tap the <b>three dots ⋮</b> at the top right of Chrome</li>
    <li>Tap <b>Install app</b> (or <b>Add to Home screen</b>)</li>
    <li>Tap <b>Install</b> / <b>Add</b> to confirm</li>
    <li>The green MuChat icon will be on your home screen — tap it to open MuChat like a normal app</li>
  </ol>
  <p class="note" style="margin:12px 0 6px"><b>On computer Chrome:</b> open the link, then click the
  <b>install icon</b> at the right end of the address bar (or Chrome menu ⋮ → <b>Install MuChat</b>).
  Sign in with the same account — your chats sync and you stay signed in.
  See <b>Linked devices</b> in Settings to manage devices.</p>
  <p class="note" style="margin-bottom:6px"><b>On iPhone Safari:</b> open the link, tap <b>Share</b>,
  then <b>Add to Home Screen</b>.</p>
  <p class="note">You can also search for MuChat on Google once Google has indexed it;
  until then, use the link above. After installing, you sign in once and stay signed in.</p>
  ${deferredInstall?'<button class="primary" id="doInstall" style="margin-top:14px">Install now</button>':''}
  <button class="primary" id="installClose" style="margin-top:10px;background:#1f2c34;color:#e9edef">Close</button>`);
  const b=$('#doInstall');if(b)b.onclick=async()=>{deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;closeSheet();};
  $('#installClose').onclick=backToSettingsOrProfile;}
$('#searchBtn').onclick=()=>{
  if(tab==='updates'){const w=$('#updatesSearchWrap');
    if(w){w.classList.toggle('hidden');if(!w.classList.contains('hidden'))$('#updatesSearch').focus();}
    return;}
  const w=$('#listSearchWrap');
  if(w){w.classList.toggle('hidden');if(!w.classList.contains('hidden'))$('#listSearch').focus();}
  else openSelectContact();};
$('#cameraTopBtn').onclick=()=>{if(requireOnline('post a status'))statusComposer();};
const CAMERA_ICON=svgIcon('<path d="M4 8h2.5l1.8-2.5h7.4L17.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.4"/>');
const PENCIL_ICON=svgIcon('<path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4Z"/><path d="m14.5 6.5 3 3"/>');
const PERSON_ICON=svgIcon('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/>');
const INFO_ICON=svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>');
function captureProfileDraft(){const n=$('#pfName');if(!n)return null;
  return{display_name:n.value,about:$('#pfAbout')?$('#pfAbout').value:'',phone:getPhoneValue('pfPhone')};}
let settingsOpen=false;
function backToProfile(draft){
  if(settingsOpen&&!draft){closeSheet();settingsScreen();}
  else profileSheet(draft);}
function backToSettingsOrProfile(){
  if(settingsOpen){closeSheet();settingsScreen();}
  else profileSheet();}
async function saveProfilePhoto(avatarUrl,draft,okMsg){
  const d=await api('/api/me',{method:'PATCH',offlineWhat:'change your profile picture',body:{avatar_url:avatarUrl}});
  me=d.profile;saveSession();updateHeaderAvatar();toast(okMsg);
  backToProfile(draft);refresh(false);if(tab==='updates'||tab==='calls')render();}
function profilePhotoOptions(draft){sheet(`<h2>Profile picture</h2>
  <p class="note" style="margin-bottom:8px">Take a new photo or choose one from your gallery.</p>
  <button class="actionbtn" id="pfTakePhoto">${CAMERA_ICON}Take photo</button>
  <button class="actionbtn" id="pfChoosePhoto">${svgIcon('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m5 17 4.5-4.5 3 3L16 12l3 3"/>')}Choose from gallery</button>
  ${me.avatar_url?`<button class="actionbtn danger" id="pfRemovePhoto">${svgIcon('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7M10 11v6M14 11v6"/>')}Remove photo</button>`:''}
  <button class="actionbtn" id="pfPhotoCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>
  <input id="pfCameraInput" type="file" accept="${IMAGE_ACCEPT}" capture="user" class="hidden">
  <input id="pfGalleryInput" type="file" accept="${IMAGE_ACCEPT}" class="hidden">`);
  const wire=(btn,input)=>{$(btn).onclick=()=>{if(!requireOnline('change your profile picture'))return;$(input).click();};
    $(input).onchange=()=>{const f=$(input).files[0];if(f)profilePhotoCrop(f,draft);};};
  wire('#pfTakePhoto','#pfCameraInput');wire('#pfChoosePhoto','#pfGalleryInput');
  const rm=$('#pfRemovePhoto');
  if(rm)rm.onclick=async()=>{if(!requireOnline('remove your profile picture'))return;
    if(!confirm('Remove your profile picture?'))return;
    try{await saveProfilePhoto('',draft,'Profile picture removed.');}catch(e){toast(e.message);backToProfile(draft);}};
  $('#pfPhotoCancel').onclick=()=>backToProfile(draft);}
async function profilePhotoCrop(file,draft){
  if(!looksLikePicture(file)){toast('That is not a picture. Choose a photo from your gallery or camera.');backToProfile(draft);return;}
  let img;
  try{img=await decodePicture(file);}
  catch(e){toast('This phone could not open that picture. If it is a special camera format, open it in your gallery, take a screenshot, and choose the screenshot.');backToProfile(draft);return;}
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
  if(!iw||!ih){toast('This phone could not open that picture. Please try a screenshot of it.');backToProfile(draft);return;}
  {sheet(`<div class="pf-crop-wrap"><h2>Move and zoom your picture</h2>
    <p class="note">Your profile picture will be the circle. Drag the sliders to fit your face in the circle.</p>
    <canvas id="pfCropCanvas" class="pf-crop" width="512" height="512"></canvas>
    <div class="field" style="text-align:left"><label>Zoom</label>
      <input id="pfCropZoom" class="pf-crop-range" type="range" min="100" max="300" value="100"></div>
    <div class="field" style="text-align:left"><label>Move left / right</label>
      <input id="pfCropX" class="pf-crop-range" type="range" min="-100" max="100" value="0"></div>
    <div class="field" style="text-align:left"><label>Move up / down</label>
      <input id="pfCropY" class="pf-crop-range" type="range" min="-100" max="100" value="0"></div>
    <button class="primary" id="pfCropSave" style="margin-bottom:10px">Use this picture</button>
    <button class="primary" id="pfCropCancel" style="background:#1f2c34;color:#e9edef">Cancel</button></div>`);
    const canvas=$('#pfCropCanvas'),ctx=canvas.getContext('2d');
    const draw=()=>{const zoom=Number($('#pfCropZoom').value)/100;
      const scale=Math.max(512/iw,512/ih)*zoom;
      const w=iw*scale,h=ih*scale;
      const maxX=Math.max(0,(w-512)/2),maxY=Math.max(0,(h-512)/2);
      const x=(512-w)/2+(Number($('#pfCropX').value)/100)*maxX;
      const y=(512-h)/2+(Number($('#pfCropY').value)/100)*maxY;
      ctx.fillStyle='#1f2c34';ctx.fillRect(0,0,512,512);ctx.drawImage(img,x,y,w,h);};
    ['#pfCropZoom','#pfCropX','#pfCropY'].forEach(id=>$(id).oninput=draw);draw();
    $('#pfCropCancel').onclick=()=>backToProfile(draft);
    $('#pfCropSave').onclick=async()=>{if(!requireOnline('change your profile picture'))return;
      try{// Any picture fits: quality and then size step down until small.
        const dataUrl=canvasToJpegDataUrl(canvas,450000);
        await saveProfilePhoto(dataUrl,draft,'Profile picture saved.');
      }catch(e){toast(e.message);}};}}
function profileSheet(draft){const nameVal=draft?draft.display_name:me.display_name;
  const aboutVal=draft?draft.about:(me.about||'');
  const phoneVal=draft?draft.phone:(me.phone||'');
  sheet(`<button class="actionbtn" id="pfBack" style="margin-bottom:10px">← Back</button>
  <h2>Profile</h2>
  <div class="profile-head">
    <button class="profile-photo-btn" id="pfPhotoBtn" aria-label="Change profile picture" title="Change profile picture">
      ${avatarHTML(me.avatar_url,me.display_name)}<span class="pf-camera">${CAMERA_ICON}</span></button>
    <div class="pf-photo-hint">Tap your picture to change it</div>
    <h2 style="margin-top:10px">${esc(me.display_name)}</h2>
    <p class="note">@${esc(me.username)}${me.phone?' · '+esc(me.phone):''}</p>
    ${me.about?`<p style="margin-top:8px">${esc(me.about)}</p>`:''}
  </div>
  <div class="pf-edit-row"><span class="pf-ic">${PERSON_ICON}</span>
    <div class="field"><label for="pfName">Name</label><input id="pfName" type="text" maxlength="60" autocomplete="name" placeholder="Write your name" value="${esc(nameVal)}">
    <div class="hint">This is the name people see on MuChat.</div></div>
    <button class="pf-pencil" id="pfNamePencil" aria-label="Edit your name" title="Edit your name">${PENCIL_ICON}</button></div>
  <div class="pf-edit-row"><span class="pf-ic">${INFO_ICON}</span>
    <div class="field"><label for="pfAbout">About</label><input id="pfAbout" type="text" maxlength="200" placeholder="Write a short line about yourself" value="${esc(aboutVal)}"></div>
    <button class="pf-pencil" id="pfAboutPencil" aria-label="Edit your About" title="Edit your About">${PENCIL_ICON}</button></div>
  <div class="field"><label>${me.phone?'Phone number (people can add and chat/call you by it)':'Add your phone number so people can find you and chat you by your number'}</label><div id="pfPhoneWrap"></div></div>
  <div class="field"><label>Username</label><input id="pfUsername" type="text" value="@${esc(me.username)}" disabled>
    <div class="hint">Username cannot be changed. People can contact you by phone number — username is optional for contacts.</div></div>
  ${themeHTML()}
  <button class="primary" id="pfSave" style="margin-bottom:14px">Save profile</button>
  <div class="settings-box">
    <h3>Password &amp; favorite question</h3>
    <p class="note" style="margin-bottom:12px">${me.has_security_question
      ?'Your question is <b>'+esc(me.security_question_text||'your favorite question')+'</b> If you forget your password, tap <b>Forgot password?</b> on the sign-in screen, answer it, and choose a new password. No code.'
      :'Set your <b>favorite color/food question</b> now. If you forget your password, MuChat will ask it so you can change your password. No code.'}</p>
    <button class="primary" id="pfSecurity" style="margin-bottom:10px;background:#e7f6ec;color:var(--teal)">${me.has_security_question?'Change favorite question':'Set favorite color/food question'}</button>
    <button class="primary" id="pfChangePw" style="background:#e7f6ec;color:var(--teal)">Change password</button>
  </div>
  <button class="actionbtn" id="pfStarred">${STAR_ICON}Starred messages</button>
  <button class="actionbtn" id="pfPrivacy">${svgIcon('<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6Z"/><path d="m9.5 12 2 2 3.5-4"/>')}Privacy</button>
  <button class="actionbtn" id="pfBlocked">${BLOCK_ICON}Blocked contacts</button>
  <button class="actionbtn" id="pfDevices">${svgIcon('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>')}Linked devices</button>
  <button class="primary" id="mInstall" style="margin:12px 0 10px;background:#e7f6ec;color:var(--teal)">Install app</button>
  <button class="primary" id="mLogout" style="background:#f0f2f5;color:#b3261e">Sign out / Use another account</button>`);
  $('#pfBack').onclick=()=>{if(settingsOpen){closeSheet();settingsScreen();}else closeSheet();};
  $('#pfStarred').onclick=starredSheet;$('#pfPrivacy').onclick=privacySheet;$('#pfBlocked').onclick=blockedSheet;
  $('#pfDevices').onclick=linkedDevicesSheet;
  bindThemeButtons();$('#mInstall').onclick=installSheet;$('#mLogout').onclick=logout;
  mountPhoneField('pfPhoneWrap','pfPhone',phoneVal);
  $('#pfSecurity').onclick=securityQuestionSheet;$('#pfChangePw').onclick=changePasswordSheet;
  $('#pfPhotoBtn').onclick=()=>profilePhotoOptions(captureProfileDraft());
  $('#pfNamePencil').onclick=()=>{const f=$('#pfName');f.focus();f.select();};
  $('#pfAboutPencil').onclick=()=>aboutEditor();
  $('#pfSave').onclick=async()=>{if(!requireOnline('save your profile'))return;
    if(!$('#pfName').value.trim()){toast('Write your name first.');$('#pfName').focus();return;}
    try{const body={display_name:$('#pfName').value,about:$('#pfAbout').value,phone:getPhoneValue('pfPhone')};
      const d=await api('/api/me',{method:'PATCH',body});me=d.profile;saveSession();updateHeaderAvatar();
      toast('Profile saved.');backToSettingsOrProfile();refresh(false);if(tab==='updates'||tab==='calls')render();
    }catch(e){toast(e.message);}};}
function securityQuestionSheet(){if(!requireOnline('set your favorite question'))return;
  const cur=me.security_question||'favorite_color';
  const opt=(v,t)=>`<option value="${v}" ${cur===v?'selected':''}>${t}</option>`;
  sheet(`<h2>${me.has_security_question?'Change favorite question':'Set your favorite color/food question'}</h2>
  <p class="note" style="margin-bottom:14px">If you forget your password, MuChat will ask this question so you can change your password. No code. Choose an answer only you know, and do not share it.</p>
  <div class="field"><label>Question</label><select id="sqQuestion">
    ${opt('favorite_color','What is your favorite color?')}
    ${opt('favorite_food','What is your favorite food?')}
    ${opt('favorite_animal','What is your favorite animal?')}
    ${opt('favorite_city','What is your favorite city?')}
  </select></div>
  <div class="field"><label>Your answer</label><input id="sqAnswer" type="text" autocomplete="off" maxlength="80" placeholder="Your answer"></div>
  <div class="field"><label>Current password</label><input id="sqPw" type="password" autocomplete="current-password"></div>
  <button class="primary" id="sqSave" style="margin-bottom:10px">Save favorite question</button>
  <button class="primary" id="sqCancel" style="background:#f0f2f5;color:#111b21">Cancel</button>`);
  $('#sqCancel').onclick=backToSettingsOrProfile;
  $('#sqSave').onclick=async()=>{if(!requireOnline('set your favorite question'))return;
    if($('#sqAnswer').value.trim().length<2)return toast('Enter your answer. Choose an answer only you know.');
    try{const d=await api('/api/auth/security-question',{method:'POST',offlineWhat:'set your favorite question',
        body:{password:$('#sqPw').value,security_question:$('#sqQuestion').value,security_answer:$('#sqAnswer').value}});
      if(d.profile){me=d.profile;saveSession();updatePhoneBanner();}
      toast('Favorite question saved.');
      backToSettingsOrProfile();
    }catch(e){toast(e.message);}};}
function changePasswordSheet(){if(!requireOnline('change your password'))return;
  sheet(`<h2>Change password</h2>
  <p class="note" style="margin-bottom:14px">This phone stays signed in. Any other phone signed in to your account will be signed out.</p>
  <div class="field"><label>Current password</label><input id="cpCurrent" type="password" autocomplete="current-password"></div>
  <div class="field"><label>New password</label><input id="cpNew" type="password" autocomplete="new-password"></div>
  <div class="field"><label>Repeat new password</label><input id="cpNew2" type="password" autocomplete="new-password"></div>
  <button class="primary" id="cpSave" style="margin-bottom:10px">Change password</button>
  <button class="primary" id="cpCancel" style="background:#f0f2f5;color:#111b21">Cancel</button>`);
  $('#cpCancel').onclick=backToSettingsOrProfile;
  $('#cpSave').onclick=async()=>{if(!requireOnline('change your password'))return;
    const pw=$('#cpNew').value;
    if(pw.length<6)return toast('New password must be at least 6 characters.');
    if(pw!==$('#cpNew2').value)return toast('The two new passwords are not the same. Type them again.');
    try{const d=await api('/api/auth/change-password',{method:'POST',offlineWhat:'change your password',
        body:{current_password:$('#cpCurrent').value,new_password:pw}});
      if(d.profile){me=d.profile;saveSession();}
      toast('Password changed. This phone stays signed in.');
      backToSettingsOrProfile();
    }catch(e){toast(e.message);}};}

function msgPreviewText(m){if(isE2E(m)&&!m._plain)return'🔒 Encrypted message';
  return msgType(m)==='image'?'📷 Photo':msgType(m)==='voice'?'🎤 Voice note':(msgContent(m)||'');}
async function starredSheet(){sheet('<h2>⭐ Starred messages</h2><p class="note">Loading…</p>');
  try{const d=isOnline()?await api('/api/starred'):{starred:[]};
    if(isOnline())cacheSet('starred',stripMedia(d));
    const list=d.starred||[];
    await decryptMessages(list.map(x=>x.message));
    sheet(`<h2>⭐ Starred messages</h2>
      ${list.length?list.map((x,i)=>`<button class="row" data-starred="${i}" style="padding-left:2px;padding-right:2px">
        <span class="mid"><span class="name">${esc(x.conversation_title)} <span class="star-ic">★</span></span>
        <span class="last" style="display:block">${esc(x.message.sender_id===me.id?'You':x.message.sender_name)}: ${esc(msgPreviewText(x.message))}</span></span>
        <span class="side"><span class="time">${fmtTime(x.message.created_at)}</span></span></button>`).join('')
      :'<p class="note">No starred messages yet. Press and hold a message, then tap Star message.</p>'}
      <button class="primary" id="starredClose" style="margin-top:14px;background:#1f2c34;color:#e9edef">Close</button>`);
    document.querySelectorAll('[data-starred]').forEach(el=>el.onclick=()=>{
      const x=list[Number(el.dataset.starred)];closeSheet();openConv(x.conversation_id);});
    $('#starredClose').onclick=closeSheet;
  }catch(e){sheet(`<h2>⭐ Starred messages</h2><p class="note">${esc(e.message)}</p>`);}}
function privacySheet(){const priv=me.privacy||{last_seen:'everyone',photo:'everyone',about:'everyone',read_receipts:true};
  const sel=(id,label,val,contacts)=>`<div class="field"><label>${label}</label>
    <select id="${id}"><option value="everyone" ${val==='everyone'?'selected':''}>Everyone</option>
    ${contacts?`<option value="contacts" ${val==='contacts'?'selected':''}>My contacts</option>`:''}
    <option value="nobody" ${val==='nobody'?'selected':''}>Nobody</option></select></div>`;
  sheet(`<h2>Privacy</h2>
    <p class="note" style="margin-bottom:14px">Blocked accounts, disappearing messages and who can see your information.</p>
    ${sel('pvLastSeen','Last seen and online',priv.last_seen)}
    ${sel('pvPhoto','Profile photo',priv.photo)}
    ${sel('pvAbout','About',priv.about,true)}
    <label class="saved-check"><input type="checkbox" id="pvReceipts" ${priv.read_receipts?'checked':''}>
      <span><b>Read receipts</b><br><span class="note">Blue ticks when messages are read. If you turn this off, you will not send blue ticks and you will not see other people's blue ticks either.</span></span></label>
    <button class="actionbtn" id="pvBlocked">${BLOCK_ICON}Blocked contacts</button>
    <p class="note" style="margin:12px 2px">⏳ <b>Disappearing messages</b> are set per chat: open a chat, tap the name at the top, then Disappearing messages (Off / 24 hours / 7 days).</p>
    <button class="primary" id="pvSave" style="margin-bottom:10px">Save privacy</button>
    <button class="primary" id="pvCancel" style="background:#1f2c34;color:#e9edef">Cancel</button>`);
  $('#pvBlocked').onclick=blockedSheet;
  $('#pvCancel').onclick=backToSettingsOrProfile;
  $('#pvSave').onclick=async()=>{if(!requireOnline('save your privacy settings'))return;
    try{const d=await api('/api/me',{method:'PATCH',offlineWhat:'save your privacy settings',
        body:{privacy:{last_seen:$('#pvLastSeen').value,photo:$('#pvPhoto').value,
          about:$('#pvAbout').value,read_receipts:$('#pvReceipts').checked}}});
      me=d.profile;saveSession();toast('Privacy saved.');backToSettingsOrProfile();
    }catch(e){toast(e.message);}};}
async function blockedSheet(){sheet('<h2>Blocked contacts</h2><p class="note">Loading…</p>');
  try{const d=await api('/api/blocks');const list=d.blocked||[];
    sheet(`<h2>Blocked contacts</h2>
      ${list.length?list.map((x,i)=>`<div class="viewer-row">${avatarHTML(x.profile.avatar_url,x.profile.display_name)}
        <span class="mid" style="flex:1;min-width:0"><b>${esc(x.profile.display_name)}</b><br>
        <span class="note">@${esc(x.profile.username)}</span></span>
        <button class="followbtn" data-unblock="${i}">Unblock</button></div>`).join('')
      :'<p class="note">You have not blocked anyone. Press and hold a chat, then tap Block.</p>'}
      <button class="primary" id="blockedClose" style="margin-top:14px;background:#1f2c34;color:#e9edef">Close</button>`);
    document.querySelectorAll('[data-unblock]').forEach(el=>el.onclick=async()=>{
      const x=list[Number(el.dataset.unblock)];
      if(!requireOnline('unblock this person'))return;
      try{await api(`/api/blocks/${x.user_id}`,{method:'DELETE',offlineWhat:'unblock this person'});
        toast('Unblocked '+x.profile.display_name+'.');await refresh(false);blockedSheet();
      }catch(e){toast(e.message);}});
    $('#blockedClose').onclick=backToSettingsOrProfile;
  }catch(e){sheet(`<h2>Blocked contacts</h2><p class="note">${esc(e.message)}</p>`);}}
/* ---- three-dots menu, Settings, About, broadcast, events, read all ---- */
let menuOpenedAt=0;
function menuSheet(e){
  if(e){e.preventDefault();e.stopPropagation();}
  /* One tap = one open. A duplicate/ghost tap right after opening
     must not toggle the menu shut (show/go flicker). */
  if(document.getElementById('waMenuBg')){
    if(Date.now()-menuOpenedAt>450)closeSheet();
    return;}
  menuOpenedAt=Date.now();sheetOpenedAt=menuOpenedAt;
  sheetRootEl().innerHTML=`<div class="wa-menu-wrap" id="waMenuBg">
    <nav class="wa-menu" aria-label="Menu">
      <button id="menuNewGroup">New group</button>
      <button id="menuNewBroadcast">New broadcast</button>
      <button id="menuDevices">Linked devices</button>
      <button id="menuStarred">Starred</button>
      <button id="menuReadAll">Read all</button>
      <button id="menuEvents">Events</button>
      <button id="menuSettings">Settings</button>
    </nav></div>`;
  document.body.classList.add('sheet-open');
  $('#waMenuBg').onclick=e=>{e.stopPropagation();
    if(e.target.id==='waMenuBg'&&Date.now()-menuOpenedAt>450)closeSheet();};
  const menuCard=document.querySelector('.wa-menu');
  if(menuCard)menuCard.onclick=e=>e.stopPropagation();
  $('#menuNewGroup').onclick=()=>{closeSheet();groupComposer();};
  $('#menuNewBroadcast').onclick=()=>broadcastSheet();
  $('#menuDevices').onclick=linkedDevicesSheet;
  $('#menuStarred').onclick=starredSheet;
  $('#menuReadAll').onclick=readAllChats;
  $('#menuEvents').onclick=eventsSheet;
  $('#menuSettings').onclick=()=>{closeSheet();settingsScreen();};}
$('#menuBtn').onclick=menuSheet;
let profileTapAt=0;
$('#ownAvatarBtn').onclick=e=>{e.preventDefault();e.stopPropagation();
  if(Date.now()-profileTapAt<500)return;profileTapAt=Date.now();
  settingsScreen();};
async function readAllChats(){
  if(!requireOnline('mark chats as read'))return;
  try{const d=await api('/api/conversations/read-all',{method:'POST',body:{},
      offlineWhat:'mark chats as read'});
    closeSheet();await refresh(true);
    toast(d.chats_read?'All chats marked as read.':'No chats yet.');
  }catch(e){toast(e.message);}}
async function eventsSheet(){
  sheet('<h2>Events</h2><p class="note">Loading…</p>');
  try{const d=await api('/api/events');const list=d.events||[];
    sheet(`<h2>Events</h2>
      ${list.length?list.map((ev,i)=>`<div class="viewer-row">
        <span style="font-size:24px">📅</span>
        <span class="mid" style="flex:1;min-width:0"><b>${esc(ev.title)}</b><br>
        <span class="note">${esc(ev.description||('by '+(ev.owner?ev.owner.display_name:'')))}
        ${ev.starts_at?' · '+esc(new Date(ev.starts_at).toLocaleString([],{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})):''}</span></span>
        ${ev.mine?`<button class="followbtn" data-del-ev="${i}">Delete</button>`:''}</div>`).join('')
      :'<p class="note">No events yet. Create one for your group, church, campus or business.</p>'}
      <button class="primary" id="evNew" style="margin:16px 0 10px">New event</button>
      <button class="primary" id="evClose" style="background:#1f2c34;color:#e9edef">Close</button>`);
    $('#evNew').onclick=()=>eventComposer();
    $('#evClose').onclick=closeSheet;
    document.querySelectorAll('[data-del-ev]').forEach(el=>el.onclick=async()=>{
      const ev=list[Number(el.dataset.delEv)];
      if(!confirm('Delete this event?'))return;
      try{await api('/api/events/'+ev.id,{method:'DELETE',offlineWhat:'delete this event'});
        toast('Event deleted.');eventsSheet();}catch(e){toast(e.message);}});
  }catch(e){sheet('<h2>Events</h2><p class="note">'+esc(e.message)+'</p>');}}
async function broadcastSheet(){
  if(!requireOnline('use broadcast'))return;
  sheet('<h2>Broadcast lists</h2><p class="note">Loading…</p>');
  try{const d=await api('/api/broadcasts');const lists=d.broadcasts||[];
    sheet(`<h2>Broadcast lists</h2>
      <p class="note" style="margin-bottom:12px">Send one message and it is delivered to each person in their own 1-on-1 chat. Broadcast messages are plain text and are marked “Broadcast” in the chat.</p>
      ${lists.length?lists.map((bl,i)=>`<button class="row" data-broadcast="${i}" style="padding-left:2px;padding-right:2px">
        <span class="chan-ic" style="background:#0d3b2e;color:#25d366">📣</span>
        <span class="mid"><span class="name">${esc(bl.name||('Broadcast ('+bl.recipient_ids.length+')'))}</span>
        <span class="last" style="display:block">${esc(bl.recipients.map(r=>r.display_name).join(', '))}</span></span></button>`).join('')
      :'<p class="note">No broadcast lists yet.</p>'}
      <button class="primary" id="bcNew" style="margin:16px 0 10px">New broadcast</button>
      <button class="primary" id="bcClose" style="background:#1f2c34;color:#e9edef">Close</button>`);
    $('#bcNew').onclick=()=>broadcastComposer(null);
    $('#bcClose').onclick=closeSheet;
    document.querySelectorAll('[data-broadcast]').forEach(el=>el.onclick=()=>
      broadcastComposer(lists[Number(el.dataset.broadcast)]));
  }catch(e){sheet('<h2>Broadcast lists</h2><p class="note">'+esc(e.message)+'</p>');}}
async function broadcastComposer(list){
  if(!requireOnline('use broadcast'))return;
  sheet('<h2>'+(list?'Broadcast list':'New broadcast')+'</h2><p class="note">Loading people…</p>');
  let people=[];
  try{const byId=new Map();
    for(const u of ownContactPeople(await loadOwnContacts()))
      byId.set(u.id,{id:u.id,name:u.display_name,
        sub:u.phone?u.phone+' · On MuChat':'@'+u.username,
        avatar:u.avatar_url,online:u.online});
    // People already manually chosen for this saved list stay visible
    // so the list can be edited; nobody new is discovered automatically.
    for(const r of (list&&list.recipients)||[])
      if(!byId.has(r.id))byId.set(r.id,{id:r.id,name:r.display_name,
        sub:'@'+r.username,avatar:r.avatar_url,online:r.online});
    people=[...byId.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }catch(e){sheet('<h2>New broadcast</h2><p class="note">'+esc(e.message)+'</p>');return;}
  const chosen=new Set(list?list.recipient_ids:[]);
  sheet(`<h2>${list?'Broadcast list':'New broadcast'}</h2>
    <input type="text" id="bcName" placeholder="List name (optional), e.g. Customers" maxlength="80"
      value="${esc(list?list.name||'':'')}">
    <p class="note" style="margin-bottom:8px">Choose people. Your message goes to each person in their own chat.</p>
    <div id="bcPeople">${people.length?people.map(u=>`<label class="checkrow">
      <input type="checkbox" value="${u.id}" ${chosen.has(u.id)?'checked':''}>
      ${avatarHTML(u.avatar,u.name,u.online)}
      <span><b>${esc(u.name)}</b><br><span class="note">${esc(u.sub)}</span></span></label>`).join('')
      :noContactsHTML('bcAddContact')}</div>
    <textarea id="bcMessage" rows="3" placeholder="Write your broadcast message..." maxlength="4000"></textarea>
    <button class="primary" id="bcSend" style="margin-bottom:10px">Send broadcast</button>
    ${list?'<button class="primary" id="bcSave" style="margin-bottom:10px;background:#1f2c34;color:#e9edef">Save list only</button>':''}
    ${list?'<button class="primary" id="bcDelete" style="margin-bottom:10px;background:#f0f2f5;color:#b3261e">Delete list</button>':''}
    <button class="primary" id="bcCancel" style="background:#1f2c34;color:#e9edef">Cancel</button>`);
  bindAddContactButton('bcAddContact');
  const picked=()=>[...document.querySelectorAll('#bcPeople input:checked')].map(x=>x.value);
  const saveList=async()=>{
    const ids=picked();
    if(!ids.length)throw new Error('Choose at least one person for this broadcast.');
    const body={name:$('#bcName').value.trim(),recipient_ids:ids};
    if(list){const d=await api('/api/broadcasts/'+list.id,{method:'PATCH',body,
        offlineWhat:'save this broadcast list'});return d.broadcast;}
    const d=await api('/api/broadcasts',{method:'POST',body,
      offlineWhat:'create this broadcast list'});return d.broadcast;};
  $('#bcSend').onclick=async()=>{
    const content=$('#bcMessage').value.trim();
    if(!content)return toast('Write the broadcast message first.');
    if(!requireOnline('send this broadcast'))return;
    try{const bl=await saveList();
      const d=await api('/api/broadcasts/'+bl.id+'/send',{method:'POST',
        body:{content},offlineWhat:'send this broadcast'});
      closeSheet();await refresh(false);
      toast('Broadcast sent to '+d.sent_count+' '+(d.sent_count===1?'person':'people')+'.');
    }catch(e){toast(e.message);}};
  const sv=$('#bcSave');
  if(sv)sv.onclick=async()=>{try{await saveList();toast('Broadcast list saved.');broadcastSheet();}
    catch(e){toast(e.message);}};
  const del=$('#bcDelete');
  if(del)del.onclick=async()=>{if(!confirm('Delete this broadcast list?'))return;
    try{await api('/api/broadcasts/'+list.id,{method:'DELETE',
        offlineWhat:'delete this broadcast list'});
      toast('Broadcast list deleted.');broadcastSheet();}catch(e){toast(e.message);}};
  $('#bcCancel').onclick=broadcastSheet;}
function disappearingSheet(c){
  const cur=c.disappearing_seconds||0;
  const btn=(v,label,sub)=>`<button class="actionbtn" data-disappear="${v}">
    ${svgIcon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')}
    <span>${label}${cur===(v==='off'?0:v==='24h'?86400:604800)?' ✓':''}<br>
    <span class="note">${sub}</span></span></button>`;
  sheet(`<h2>Disappearing messages</h2>
    <p class="note" style="margin-bottom:10px">New messages in this chat will disappear after the time you choose. Messages already sent stay.</p>
    ${btn('off','Off','Messages stay in the chat')}
    ${btn('24h','24 hours','New messages disappear after 1 day')}
    ${btn('7d','7 days','New messages disappear after 1 week')}
    <button class="actionbtn" id="disCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  document.querySelectorAll('[data-disappear]').forEach(b=>b.onclick=async()=>{
    try{const d=await api('/api/conversations/'+c.id+'/prefs',{method:'PATCH',
        body:{disappearing:b.dataset.disappear},offlineWhat:'change disappearing messages'});
      const i=conversations.findIndex(x=>x.id===c.id);
      if(i>=0)conversations[i]=d.conversation;
      closeSheet();toast(b.dataset.disappear==='off'
        ?'Disappearing messages off.':'Disappearing messages on for this chat.');
      if(currentConv===c.id)loadMessages(false);
    }catch(e){toast(e.message);}});
  $('#disCancel').onclick=closeSheet;}
function settingsScreen(){
  settingsOpen=true;closeSheet();
  /* Close the chat keyboard/composer focus and hide the chat under
     Settings: Settings is its own full-screen page, never text
     inside the conversation. */
  if(document.activeElement&&document.activeElement.blur)
    document.activeElement.blur();
  document.body.classList.add('settings-open');
  const scr=ensureBodyLayer($('#settingsScreen'));
  const ab=$('#aboutScreen');if(ab)ab.classList.add('hidden');
  scr.classList.remove('hidden');scr.hidden=false;
  const aboutText=(me&&me.about)||'';
  const row=(id,icon,title,sub,cls)=>`<button class="set-row ${cls||''}" id="${id}" data-set-search="${esc((title+' '+(sub||'')).toLowerCase())}">
    <span class="s-ic">${icon}</span><span class="s-mid">
    <span class="s-title">${title}</span>${sub?`<span class="s-sub">${sub}</span>`:''}</span></button>`;
  $('#settingsBody').innerHTML=`
  <div class="set-head">
    <div class="set-doodles" aria-hidden="true">✿ ♡ ☁ ✎ ♪ ☾ ✿ ♡ ☁ ✎ ♪ ☾ ✿ ♡ ☁ ✎ ♪ ☾ ✿ ♡ ☁ ✎ ♪ ☾</div>
    <div class="set-topbar">
      <button class="iconbtn" id="setBack" aria-label="Back">${svgIcon('<path d="M19 12H5m6-7-7 7 7 7"/>')}</button>
      <span class="spacer"></span>
      <button class="iconbtn" id="setSearchBtn" aria-label="Search settings">${SEARCH_ICON}</button>
      <button class="iconbtn" id="setQrBtn" aria-label="My MuChat code">${QR_ICON}</button>
      <button class="iconbtn" id="setEditBtn" aria-label="Edit profile">${PENCIL_ICON}</button>
    </div>
    <button class="set-about-bubble" id="setAboutBubble" aria-label="Edit your About">
      ${aboutText?esc(aboutText):'<span class="dim">Right now I\'m...</span>'}</button>
    <div class="set-photo-wrap">
      <button class="set-photo-btn" id="setPhotoBtn" aria-label="Change profile picture" title="Change profile picture">
        ${avatarHTML(me.avatar_url,me.display_name)}<span class="pf-camera">${CAMERA_ICON}</span></button>
    </div>
    <div class="set-hint">Tap your picture to change it · tap the bubble above to write your About</div>
    <button class="set-name" id="setNameBtn" aria-label="Edit your name" title="Edit your name">${esc(me.display_name)}${PENCIL_ICON} <span class="chev">⌄</span></button>
    <div class="set-sub">@${esc(me.username)}${me.phone?' · '+esc(me.phone):''}</div>
  </div>
  <div class="set-search hidden" id="setSearchWrap">${SEARCH_ICON}
    <input id="setSearch" placeholder="Search settings"></div>
  ${row('setDevices',svgIcon('<rect x="3" y="5" width="13" height="10" rx="2"/><path d="M7 19h6M10 15v4M19 9h2v10h-2"/>'),
    'Linked devices','Use MuChat on other devices')}
  ${row('setAccount',svgIcon('<circle cx="9" cy="14" r="5"/><path d="m12.5 10.5 8-8M17 5l3 3M14.5 7.5l2.5 2.5"/>'),
    'Account','Security notifications, change number')}
  ${row('setPrivacy',svgIcon('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
    'Privacy','Blocked accounts, disappearing messages')}
  <div class="set-section">General</div>
  <div class="set-theme">${themeHTML()}</div>
  ${row('setNotifications',svgIcon('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15ZM10 21a2.2 2.2 0 0 0 4 0"/>'),
    'Notifications','Message, group and call notifications')}
  ${row('setStarred',STAR_ICON,'Starred messages','Messages you starred')}
  ${row('setInstall',svgIcon('<path d="M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5M4 20h16"/>'),
    'Install app','Add MuChat to your home screen')}
  ${row('setHelp',svgIcon('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5A2.5 2.5 0 1 1 12 12v1.5M12 17.5v.5"/>'),
    'Help','How MuChat works')}
  ${row('setLogout',svgIcon('<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3M16 17l5-5-5-5M21 12H9"/>'),
    'Sign out / Use another account','You will type your username/phone and password again','danger')}
  <div style="height:26px"></div>`;
  $('#setBack').onclick=closeSettings;
  $('#setSearchBtn').onclick=()=>{const w=$('#setSearchWrap');
    w.classList.toggle('hidden');if(!w.classList.contains('hidden'))$('#setSearch').focus();};
  $('#setSearch').oninput=e=>{const q=e.target.value.trim().toLowerCase();
    document.querySelectorAll('[data-set-search]').forEach(el=>{
      el.style.display=(!q||el.dataset.setSearch.includes(q))?'':'none';});};
  $('#setQrBtn').onclick=myCodeSheet;
  $('#setEditBtn').onclick=()=>profileSheet();
  $('#setNameBtn').onclick=()=>profileSheet();
  $('#setAboutBubble').onclick=()=>aboutEditor();
  $('#setPhotoBtn').onclick=()=>profilePhotoOptions(null);
  $('#setDevices').onclick=linkedDevicesSheet;
  $('#setAccount').onclick=accountSheet;
  $('#setPrivacy').onclick=privacySheet;
  $('#setNotifications').onclick=notificationsSheet;
  $('#setStarred').onclick=starredSheet;
  $('#setInstall').onclick=installSheet;
  $('#setHelp').onclick=helpSheet;
  $('#setLogout').onclick=()=>{closeSettings();logout();};
  bindThemeButtons($('#settingsBody'));
  // Always open Settings at the very top so the profile picture, name and
  // About bubble are the first thing seen (never reopen at the bottom).
  const body=$('#settingsBody');body.scrollTop=0;
  requestAnimationFrame(()=>{body.scrollTop=0;});
  if(!screenStyleOk(scr))healBrokenStyle();}
function closeSettings(){settingsOpen=false;closeSheet();
  document.body.classList.remove('settings-open');
  const ab=$('#aboutScreen');if(ab)ab.classList.add('hidden');
  $('#settingsScreen').classList.add('hidden');
  const b=$('#settingsBody');if(b)b.scrollTop=0;}
function accountSheet(){
  sheet(`<h2>Account</h2>
  <p class="note" style="margin-bottom:14px">Security notifications, change number, password and your favorite question.</p>
  <div class="field"><label>Change number</label><div id="accPhoneWrap"></div>
    <div class="hint">One phone number is for one MuChat account only. People who have your new number can add and chat you by it.</div></div>
  <button class="primary" id="accSaveNumber" style="margin-bottom:14px">Save new number</button>
  <button class="actionbtn" id="accSecurity">${svgIcon('<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6Z"/><path d="m9.5 12 2 2 3.5-4"/>')}Security notifications</button>
  <button class="actionbtn" id="accFavorite">${svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>')}${me.has_security_question?'Change favorite question':'Set favorite color/food question'}</button>
  <button class="actionbtn" id="accChangePw">${svgIcon('<circle cx="9" cy="14" r="5"/><path d="m12.5 10.5 8-8"/>')}Change password</button>
  <button class="primary" id="accClose" style="margin-top:14px;background:#1f2c34;color:#e9edef">Close</button>`);
  mountPhoneField('accPhoneWrap','accPhone',me.phone||'');
  $('#accSaveNumber').onclick=async()=>{
    if(!requireOnline('change your number'))return;
    const phone=getPhoneValue('accPhone');
    if(!phone.replace(/\D/g,''))return toast('Enter your new phone number.');
    try{const d=await api('/api/me',{method:'PATCH',body:{phone},
        offlineWhat:'change your number'});
      me=d.profile;saveSession();updateHeaderAvatar();
      toast('Phone number saved.');backToSettingsOrProfile();
    }catch(e){toast(e.message);}};
  $('#accSecurity').onclick=()=>{sheet(`<h2>Security notifications</h2>
    <p class="note" style="margin-bottom:14px">🔒 1-on-1 chats are end-to-end encrypted. Open a 1-on-1 chat, tap the person's name, then <b>Verify encryption</b> to compare safety numbers. MuChat warns you in the chat if a person's encryption key changes.<br><br>Groups, channels and status are not end-to-end encrypted yet.</p>
    <button class="primary" id="secNotifClose">Done</button>`);
    $('#secNotifClose').onclick=accountSheet;};
  $('#accFavorite').onclick=securityQuestionSheet;
  $('#accChangePw').onclick=changePasswordSheet;
  $('#accClose').onclick=backToSettingsOrProfile;}
function notificationsSheet(){
  const perm=('Notification' in window)?Notification.permission:'unsupported';
  const on=storedGet('chatapp_notifications')!=='off';
  sheet(`<h2>Notifications</h2>
  <p class="note" style="margin-bottom:14px">MuChat rings and vibrates for calls while the app is open.
  If MuChat is fully closed, calls and messages show when you open it again (push notifications are not added yet).</p>
  <label class="saved-check"><input type="checkbox" id="notifOn" ${on?'checked':''}>
    <span><b>Call ringing and vibration</b><br>
    <span class="note">Ring and vibrate when someone calls you.</span></span></label>
  <p class="note" style="margin-bottom:14px">Browser notification permission: <b>${esc(perm)}</b></p>
  ${perm==='default'?'<button class="primary" id="notifAsk" style="margin-bottom:10px">Allow notifications</button>':''}
  <button class="primary" id="notifClose" style="background:#1f2c34;color:#e9edef">Close</button>`);
  $('#notifOn').onchange=e=>{try{localStorage.setItem('chatapp_notifications',
    e.target.checked?'on':'off');}catch(err){}
    toast(e.target.checked?'Call ringing on.':'Call ringing off.');};
  const ask=$('#notifAsk');
  if(ask)ask.onclick=async()=>{try{await Notification.requestPermission();}catch(e){}
    notificationsSheet();};
  $('#notifClose').onclick=backToSettingsOrProfile;}
function helpSheet(){
  sheet(`<h2>Help</h2>
  <p class="note" style="line-height:1.7;margin-bottom:14px">
  • Tap the green <b>+</b> button to select a contact. Add people by <b>phone number</b> — username is optional.<br>
  • One phone number creates one account only. You sign in once and stay signed in.<br>
  • Forgot password? Answer your favorite color/food question. No code.<br>
  • MuChat works online only: without data you can enter and read, but you cannot send.<br>
  • Voice/video calls and group calls (up to 5 people) work with people in other countries. Everyone needs data and MuChat open.<br>
  • Tap your picture in Settings to change it. Tap the About bubble to write what you are up to.</p>
  <button class="primary" id="helpInstall" style="margin-bottom:10px">Install app</button>
  <button class="primary" id="helpClose" style="background:#1f2c34;color:#e9edef">Close</button>`);
  $('#helpInstall').onclick=installSheet;
  $('#helpClose').onclick=backToSettingsOrProfile;}
function aboutEditor(){
  closeSheet();
  if(document.activeElement&&document.activeElement.blur)
    document.activeElement.blur();
  document.body.classList.add('settings-open');
  const scr=ensureBodyLayer($('#aboutScreen'));scr.classList.remove('hidden');scr.hidden=false;
  const suggestions=[
    ['✅','Available'],['🔴','Busy'],['💼','At work'],['😴','Sleeping'],
    ['✈️','Traveling'],['💪','At the gym'],['🌙','Away, leave a message'],
    ['🌱','It can only get better']];
  const dur=me.about_duration||'always';
  const aud=me.about_audience||(me.privacy&&me.privacy.about)||'everyone';
  $('#aboutBody').innerHTML=`
  <div class="about-head">
    <button class="iconbtn" id="aboutBack" aria-label="Back">${svgIcon('<path d="M19 12H5m6-7-7 7 7 7"/>')}</button>
    <h2>About</h2>
  </div>
  <div class="about-body">
    <div class="about-input">
      <button class="emoji-btn" id="aboutEmojiBtn" aria-label="Add emoji">😊</button>
      <input id="aboutText" maxlength="200" placeholder="Share what you're up to..."
        value="${esc(me.about||'')}" autocomplete="off">
    </div>
    <div class="about-emoji-row hidden" id="aboutEmojiRow">
      ${['😊','❤️','🙏','🔥','💼','🌙','✈️','💪','🎵','⚽'].map(e=>
        `<button type="button" data-about-emoji="${e}" aria-label="Add ${e}">${e}</button>`).join('')}
    </div>
    <div class="about-pills">
      <label class="about-pill">${svgIcon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')}
        <select id="aboutDuration" aria-label="About duration">
          <option value="1h" ${dur==='1h'?'selected':''}>1 hour</option>
          <option value="1day" ${dur==='1day'?'selected':''}>1 day</option>
          <option value="1week" ${dur==='1week'?'selected':''}>1 week</option>
          <option value="always" ${dur==='always'?'selected':''}>Always</option>
        </select></label>
      <label class="about-pill">${svgIcon('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3 2.7-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9.5" r="2.6"/><path d="M16.5 15.2c2.2.2 3.6 1.6 4 4"/>')}
        <select id="aboutAudience" aria-label="Who can see my About">
          <option value="everyone" ${aud==='everyone'?'selected':''}>Everyone</option>
          <option value="contacts" ${aud==='contacts'?'selected':''}>My contacts</option>
          <option value="nobody" ${aud==='nobody'?'selected':''}>Nobody</option>
        </select></label>
    </div>
    <p class="note">Your About disappears after the time you choose. “Always” keeps it until you change it.</p>
    <div class="about-sugg-h">Suggestions</div>
    ${suggestions.map(([ic,text])=>`<button class="about-sugg" data-about-sugg="${esc(text)}">
      <span class="a-ic">${ic}</span><span>${esc(text)}</span></button>`).join('')}
  </div>
  <div class="about-preview">
    <div class="p-mid"><div class="p-label">Preview</div>
      <div class="p-text" id="aboutPreview">${esc(me.about||"Right now I'm...")}</div></div>
    <button class="about-check" id="aboutSave" aria-label="Save About">
      ${svgIcon('<path d="m5 13 4.5 4.5L19 8"/>')}</button>
  </div>`;
  const input=$('#aboutText'),preview=$('#aboutPreview');
  const paint=()=>{preview.textContent=input.value.trim()||"Right now I'm...";};
  input.oninput=paint;paint();
  $('#aboutBack').onclick=closeAboutEditor;
  $('#aboutEmojiBtn').onclick=()=>$('#aboutEmojiRow').classList.toggle('hidden');
  document.querySelectorAll('[data-about-emoji]').forEach(b=>b.onclick=()=>{
    input.value=(input.value+b.dataset.aboutEmoji+' ').slice(0,200);paint();input.focus();});
  document.querySelectorAll('[data-about-sugg]').forEach(b=>b.onclick=()=>{
    input.value=b.dataset.aboutSugg;paint();input.focus();});
  $('#aboutSave').onclick=async()=>{
    if(!requireOnline('save your About'))return;
    try{const d=await api('/api/me',{method:'PATCH',offlineWhat:'save your About',
        body:{about:input.value.trim(),about_duration:$('#aboutDuration').value,
          about_audience:$('#aboutAudience').value}});
      me=d.profile;saveSession();toast('About saved.');
      closeAboutEditor();
      if(settingsOpen)settingsScreen();
      refresh(false);
    }catch(e){toast(e.message);}};
  if(!screenStyleOk(scr))healBrokenStyle();}
function closeAboutEditor(){$('#aboutScreen').classList.add('hidden');
  if(!settingsOpen)document.body.classList.remove('settings-open');}
async function logout(){ // explicit Sign out: end session on server + this phone
  if(callState||incomingCall)await endCurrentCall(true);
  const t=token;
  try{await fetch('/api/auth/logout',{method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+t}});}catch(e){}
  if(typeof closeMubot==='function')closeMubot();mubotHistory=null;
  clearSession();clearInterval(pollTimer);currentConv=null;conversations=[];
  try{Object.keys(localStorage).filter(k=>k.startsWith('chatapp_cache_')||k.startsWith('chatapp_draft_'))
    .forEach(k=>localStorage.removeItem(k));}catch(e){}
  showAuth();}

/* ---------- conversation ---------- */
async function openConv(id){currentConv=id;clearReply();$('#conv').classList.remove('hidden');
  document.body.classList.add('conv-open');syncDesktopPlaceholder();
  restoreDraft();updateNetUI();await loadMessages(true);}
$('#convBack').onclick=()=>{currentConv=null;currentConvObj=null;clearReply();
  document.body.classList.remove('conv-open');$('#conv').classList.add('hidden');syncDesktopPlaceholder();refresh();};
function convInfoSheet(){const c=conversations.find(x=>x.id===currentConv);if(!c)return;
  const other=c.other_user_id?(c.members||[]).find(m=>m.id===c.other_user_id):null;
  sheet(`<div class="profile-head">${avatarHTML(c.avatar_url,c.title,c.online)}
    <h2>${esc(c.title)}</h2>
    <p class="note">${c.is_group?c.members.length+' members':other?('@'+esc(other.username)+(other.online?' · online':other.last_seen_at?' · last seen '+fmtTime(other.last_seen_at):'')):''}</p>
    ${other&&other.about?`<p style="margin-top:8px">${esc(other.about)}</p>`:''}</div>
    <button class="actionbtn" id="ciMute">${MUTE_ICON}${c.muted?'Unmute chat':'Mute chat'}</button>
    <button class="actionbtn" id="ciArchive">${ARCHIVE_ICON}${c.archived?'Unarchive chat':'Archive chat'}</button>
    <button class="actionbtn" id="ciDisappear">${svgIcon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')}Disappearing messages${c.disappearing_seconds?' · '+(c.disappearing_seconds>=604800?'7 days':'24 hours'):''}</button>
    ${c.other_user_id?`<button class="actionbtn" id="ciVerify">${LOCK_ICON}Verify encryption</button>`:''}
    ${c.is_group?'<p class="note" style="margin:8px 2px">👥 Group chats are not end-to-end encrypted yet. 1-on-1 chats are encrypted.</p>':''}
    ${c.other_user_id?`<button class="actionbtn ${c.blocked_by_me?'':'danger'}" id="ciBlock">${BLOCK_ICON}${c.blocked_by_me?'Unblock':'Block'}</button>`:''}
    <button class="actionbtn" id="ciCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  $('#ciMute').onclick=()=>muteSheet(c);
  $('#ciDisappear').onclick=()=>disappearingSheet(c);
  $('#ciArchive').onclick=()=>chatPref(c,{archived:!c.archived},c.archived?'Chat unarchived.':'Chat archived.');
  const vf=$('#ciVerify');if(vf)vf.onclick=()=>verifyEncryptionSheet(c);
  const bl=$('#ciBlock');if(bl)bl.onclick=()=>toggleBlock(c);
  $('#ciCancel').onclick=closeSheet;}
document.querySelector('#conv header .who').onclick=convInfoSheet;
document.addEventListener('click',e=>{if(e.target.closest('#convAvatar'))convInfoSheet();});
document.querySelectorAll('[data-call]').forEach(b=>b.onclick=()=>{
  const c=conversations.find(x=>x.id===currentConv);
  if(!c)return;
  if(c.is_group){startGroupCallFromConv(c,b.dataset.call);return;}
  if(c.is_self||!c.other_user_id){toast('You cannot call yourself.');return;}
  startCallTo(c.other_user_id,c.title,c.avatar_url,b.dataset.call);});
$('#convMenu').onclick=()=>{const c=conversations.find(x=>x.id===currentConv);
  sheet(`<h2>${esc($('#convName').textContent)}</h2>
  <p class="note" style="margin-bottom:10px">${esc($('#convSub').textContent)}</p>
  ${c?`<button class="actionbtn" id="cmPin">${PIN_ICON}${c.pinned?'Unpin chat':'Pin chat'}</button>
  <button class="actionbtn" id="cmFav">${STAR_ICON}${c.favorite?'Remove from Favorites':'Add to Favorites'}</button>
  <button class="actionbtn" id="cmArchive">${ARCHIVE_ICON}${c.archived?'Unarchive chat':'Archive chat'}</button>
  <button class="actionbtn" id="cmMute">${MUTE_ICON}${c.muted?'Unmute chat':'Mute chat'}</button>
  ${c.other_user_id?`<button class="actionbtn ${c.blocked_by_me?'':'danger'}" id="cmBlock">${BLOCK_ICON}${c.blocked_by_me?'Unblock':'Block'}</button>`:''}`:''}
  ${c?`<button class="actionbtn" id="cmDisappear">${svgIcon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')}Disappearing messages</button>`:''}
  ${c&&c.other_user_id?`<button class="actionbtn" id="cmVerify">${LOCK_ICON}Verify encryption</button>`:''}
  <button class="actionbtn" id="cmCall">${svgIcon('<path d="M5 4h4l1.5 4.5L8 10a12 12 0 0 0 6 6l1.5-2.5L20 15v4a1.6 1.6 0 0 1-1.7 1.6C10 20 4 14 3.4 5.7A1.6 1.6 0 0 1 5 4Z"/>')}Call</button>
  <button class="actionbtn" id="cmInstall">${svgIcon('<path d="M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5M4 20h16"/>')}Install app</button>`);
  $('#cmInstall').onclick=installSheet;
  $('#cmCall').onclick=()=>callSheet($('#convName').textContent,currentConv);
  const cmv=$('#cmVerify');if(cmv&&c)cmv.onclick=()=>verifyEncryptionSheet(c);
  const cmd=$('#cmDisappear');if(cmd&&c)cmd.onclick=()=>disappearingSheet(c);
  if(c){$('#cmPin').onclick=()=>chatPref(c,{pinned:!c.pinned});
    $('#cmFav').onclick=()=>chatPref(c,{favorite:!c.favorite});
    $('#cmArchive').onclick=()=>chatPref(c,{archived:!c.archived},c.archived?'Chat unarchived.':'Chat archived.');
    $('#cmMute').onclick=()=>muteSheet(c);
    const bl=$('#cmBlock');if(bl)bl.onclick=()=>toggleBlock(c);}};

/* ---- WhatsApp-standard voice notes: playback ---- */
const voiceSpeeds={}; // message id -> 1 | 1.5 | 2
function fmtDur(sec){sec=Math.max(0,Math.round(sec||0));
  return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
function voicePeaks(m){let peaks=Array.isArray(m.voice_peaks)?m.voice_peaks.filter(v=>v>0):[];
  if(peaks.length<8){ // older voice notes: steady bars
    peaks=Array.from({length:28},(_,i)=>0.35+0.45*Math.abs(Math.sin(i*1.7)));}
  if(peaks.length>36){const step=peaks.length/36,out=[];
    for(let i=0;i<36;i++)out.push(peaks[Math.floor(i*step)]);peaks=out;}
  return peaks;}
function voiceBubbleHTML(m,c){
  const sender=(c.members||[]).find(x=>x.id===m.sender_id)||{};
  const listened=m.sender_id===me.id?m.voice_listened:m.voice_listened_by_me;
  const speed=voiceSpeeds[m.id]||1;
  return `<div class="voice-note" data-voice="${m.id}">
    <span class="voice-ava">${avatarHTML(sender.avatar_url||'',m.sender_name)}
      <span class="voice-mic ${listened?'listened':''}" title="${listened?'Listened':'Not listened yet'}">${svgIcon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>')}</span></span>
    <button class="voice-play" data-voice-play="${m.id}" aria-label="Play voice note">▶</button>
    <span class="voice-mid">
      <span class="voice-wave" data-voice-wave="${m.id}">${voicePeaks(m).map(v=>
        `<i style="height:${Math.max(4,Math.round(v*28))}px"></i>`).join('')}</span>
      <span class="voice-sub"><span data-voice-time="${m.id}">${fmtDur(m.voice_duration)}</span>
      <button class="voice-speed" data-voice-speed="${m.id}" aria-label="Playback speed">${speed}×</button></span>
    </span>
    <audio preload="metadata" src="${esc(msgMedia(m))}" data-voice-audio="${m.id}"></audio>
  </div>`;}
function paintVoice(m,audio){
  const wrap=document.querySelector(`[data-voice="${m.id}"]`);if(!wrap)return;
  const dur=(audio&&isFinite(audio.duration)&&audio.duration>0)?audio.duration:(m.voice_duration||0);
  const cur=audio?audio.currentTime||0:0;
  const bars=wrap.querySelectorAll('.voice-wave i');
  const played=dur?Math.floor(cur/dur*bars.length):0;
  bars.forEach((b,i)=>b.classList.toggle('played',i<played));
  const t=wrap.querySelector(`[data-voice-time="${m.id}"]`);
  if(t)t.textContent=fmtDur(cur>0&&dur?Math.max(0,dur-cur):dur);
  const btn=wrap.querySelector(`[data-voice-play="${m.id}"]`);
  if(btn)btn.textContent=(audio&&!audio.paused)?'⏸':'▶';}
function bindVoiceNotes(box,c){
  box.querySelectorAll('[data-voice]').forEach(wrap=>{
    const mid=wrap.dataset.voice;
    const m=currentMessages.find(x=>x.id===mid);if(!m)return;
    const audio=wrap.querySelector('audio');
    audio.playbackRate=voiceSpeeds[mid]||1;
    audio.onloadedmetadata=()=>paintVoice(m,audio);
    audio.ontimeupdate=()=>paintVoice(m,audio);
    audio.onplay=()=>{ // stop other voice notes
      box.querySelectorAll('audio[data-voice-audio]').forEach(a=>{if(a!==audio&&!a.paused)a.pause();});
      paintVoice(m,audio);
      if(m.sender_id!==me.id&&!m.voice_listened_by_me&&isOnline()){
        m.voice_listened_by_me=true;
        const mic=wrap.querySelector('.voice-mic');if(mic)mic.classList.add('listened');
        api(`/api/conversations/${currentConv}/messages/${mid}/listened`,{method:'POST'}).catch(()=>{});}};
    audio.onpause=()=>paintVoice(m,audio);
    audio.onended=()=>{audio.currentTime=0;paintVoice(m,audio);};
    wrap.querySelector(`[data-voice-play="${mid}"]`).onclick=e=>{e.stopPropagation();
      if(audio.paused)audio.play().catch(()=>toast('Tap play again to hear this voice note.'));
      else audio.pause();};
    wrap.querySelector(`[data-voice-wave="${mid}"]`).onclick=e=>{e.stopPropagation();
      const r=e.currentTarget.getBoundingClientRect();
      const ratio=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
      const dur=(isFinite(audio.duration)&&audio.duration>0)?audio.duration:(m.voice_duration||0);
      if(dur){audio.currentTime=ratio*dur;paintVoice(m,audio);}};
    wrap.querySelector(`[data-voice-speed="${mid}"]`).onclick=e=>{e.stopPropagation();
      const cur=voiceSpeeds[mid]||1;
      const next=cur===1?1.5:cur===1.5?2:1;
      voiceSpeeds[mid]=next;audio.playbackRate=next;
      e.currentTarget.textContent=next+'×';};
    paintVoice(m,audio);});}
function captureVoicePlayback(){
  const a=document.querySelector('#msgs audio[data-voice-audio]');
  const playing=[...document.querySelectorAll('#msgs audio[data-voice-audio]')]
    .find(x=>!x.paused||x.currentTime>0);
  if(!playing)return null;
  return{id:playing.dataset.voiceAudio,time:playing.currentTime,
    paused:playing.paused,speed:playing.playbackRate};}
function restoreVoicePlayback(state){
  if(!state)return;
  const audio=document.querySelector(`#msgs audio[data-voice-audio="${state.id}"]`);
  const m=currentMessages.find(x=>x.id===state.id);
  if(!audio||!m)return;
  audio.playbackRate=state.speed||1;
  const apply=()=>{try{audio.currentTime=state.time||0;}catch(e){}
    paintVoice(m,audio);
    if(!state.paused)audio.play().catch(()=>{});};
  if(audio.readyState>=1)apply();
  else audio.addEventListener('loadedmetadata',apply,{once:true});}
async function loadMessages(scroll){if(!currentConv)return;
  let d=null;
  if(isOnline()){try{d=await api(`/api/conversations/${currentConv}/messages`);
      cacheSet('msgs_'+currentConv,stripMedia({...d,messages:d.messages.slice(-100)}));}
    catch(e){if(e.status===401)return;}}
  if(!d){d=cacheGet('msgs_'+currentConv);
    if(!d){const c=conversations.find(x=>x.id===currentConv);
      $('#convName').textContent=c?c.title:'Chat';
      $('#convSub').textContent='Waiting for network…';
      $('#msgs').innerHTML='<div class="empty" style="color:#aebac1"><b>No internet connection</b><br>Turn on your data to load this chat. You can type a draft below — it will not send until data is on.</div>';
      updateNetUI();return;}}
  try{
    const c=d.conversation;currentConvObj=c;
    // keep list copy fresh for send/verify (e2e_supported etc.)
    const li=conversations.findIndex(x=>x.id===c.id);
    if(li>=0)conversations[li]={...conversations[li],...c,
      last_message:conversations[li].last_message};
    await decryptMessages(d.messages);
    if(c.other_user_id)fetchDeviceKeys(c.other_user_id);
    $('#convAvatar').outerHTML=avatarHTML(c.avatar_url,c.title,c.online).replace('class="avatar"','class="avatar" id="convAvatar"');
    $('#convName').textContent=c.title;
    const others=c.members.filter(m=>m.id!==me.id);
    $('#convSub').textContent=d.typing.length?d.typing.join(', ')+' typing…'
      :c.is_group?c.members.length+' members'
      :(others[0]&&others[0].online?'online':others[0]?'last seen '+fmtTime(others[0].last_seen_at):'');
    const box=$('#msgs');const nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<160;
    const voiceState=captureVoicePlayback();
    currentMessages=d.messages;
    if(c.blocked_by_me)$('#convSub').textContent='You blocked this person';
    input.disabled=!!c.blocked_by_me;
    input.placeholder=c.blocked_by_me?'You blocked this person. Unblock to message.':'Type a message...';
    const quoteText=m=>{if(!m.reply_to)return'';
      const orig=d.messages.find(x=>x.id===m.reply_to.id);
      return orig?msgSnippet(orig):msgSnippet(m.reply_to);};
    box.innerHTML='<div class="daypill"><span>Today</span></div>'+e2eBannerHTML(c)+d.messages.map(m=>`
      <div class="bubble ${m.sender_id===me.id?'me':''} ${m.deleted?'deleted':''}" data-mid="${m.id}">
        ${c.is_group&&m.sender_id!==me.id&&!m.deleted?`<div class="sender">${esc(m.sender_name)}</div>`:''}
        ${m.broadcast&&!m.deleted?`<div class="fwd-label">📣 Broadcast</div>`:''}
        ${m.forwarded&&!m.deleted?`<div class="fwd-label">↪ Forwarded</div>`:''}
        ${m.reply_to&&!m.deleted?`<div class="quote"><b>${esc(m.reply_to.sender_id===me.id?'You':m.reply_to.sender_name)}</b><span>${esc(quoteText(m))}</span></div>`:''}
        ${!m.deleted&&isE2E(m)&&!m._plain?`<i>🔒 Encrypted message — cannot decrypt on this device. It was sent before this phone/computer was linked, or to another device. Open it on the device that received it.</i>`:''}
        ${!m.deleted&&msgType(m)==='image'&&msgMedia(m)?`<img src="${esc(msgMedia(m))}" alt="Photo">`:''}
        ${!m.deleted&&msgType(m)==='voice'&&msgMedia(m)?voiceBubbleHTML(m,c):''}
        ${m.deleted?'This message was deleted':(msgType(m)!=='voice'&&msgContent(m)?esc(msgContent(m)):'')}
        <span class="meta">${isE2E(m)?'<span class="lock-ic" title="End-to-end encrypted">🔒</span> ':''}${m.starred_by_me?'<span class="star-ic">★</span> ':''}${fmtTime(m.created_at)} ${m.sender_id===me.id?tickHTML(m.tick):''}</span>
        ${!m.deleted&&m.reactions&&m.reactions.length?`<div class="reaction-chips">${m.reactions.map(r=>
          `<span class="reaction-chip ${r.mine?'mine':''}" title="${esc(r.users.map(u=>u.display_name).join(', '))}">${r.emoji}${r.count>1?' '+r.count:''}</span>`).join('')}</div>`:''}
      </div>`).join('')+'<div style="clear:both"></div>';
    bindVoiceNotes(box,c);restoreVoicePlayback(voiceState);
    box.querySelectorAll('[data-mid]').forEach(el=>{
      let pressTimer=null,longPressed=false;
      el.addEventListener('contextmenu',e=>{e.preventDefault();
        const m=currentMessages.find(x=>x.id===el.dataset.mid);if(m)messageActions(m);});
      el.addEventListener('pointerdown',()=>{longPressed=false;
        pressTimer=setTimeout(()=>{longPressed=true;
          const m=currentMessages.find(x=>x.id===el.dataset.mid);if(m)messageActions(m);},550);});
      ['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>clearTimeout(pressTimer)));
      el.addEventListener('click',e=>{if(longPressed)return;
        if(e.target.closest('audio,.voice-note,.reaction-chips'))return;
        const m=currentMessages.find(x=>x.id===el.dataset.mid);if(m)messageActions(m);});
    });
    if(scroll||nearBottom)box.scrollTop=box.scrollHeight;
    updateNetUI();
  }catch(e){if(isOnline())toast(e.message);}}
const input=$('#msgInput');
input.oninput=()=>{$('#micBtn').innerHTML=input.value.trim()?SEND_ICON:MIC_ICON;
  saveDraft();
  if(currentConv&&isOnline())api(`/api/conversations/${currentConv}/typing`,{method:'POST'}).catch(()=>{});};
function clearReply(){replyTo=null;const b=$('#replyBar');if(b)b.classList.add('hidden');}
function setReply(m){replyTo=m;
  $('#replyName').textContent=m.sender_id===me.id?'Replying to yourself':'Replying to '+m.sender_name;
  $('#replyText').textContent=msgSnippet(m);
  $('#replyBar').classList.remove('hidden');input.focus();}
$('#replyCancel').onclick=clearReply;
const REACTION_EMOJIS=['❤️','👍','😂','😮','😢','🙏'];
function messageActions(m){if(m.deleted)return;
  sheet(`<div class="react-row">${REACTION_EMOJIS.map(e=>
      `<button data-react="${e}" aria-label="React ${e}">${e}</button>`).join('')}</div>
    <div class="quote" style="background:rgba(0,0,0,.18);border-left:3.5px solid var(--teal2);border-radius:6px;padding:8px 10px;margin-bottom:8px">
      <b style="color:#25d366">${esc(m.sender_id===me.id?'You':m.sender_name)}</b><br>${esc(msgSnippet(m))}</div>
    <button class="actionbtn" id="actReply">${svgIcon('<path d="M9 17l-5-5 5-5M4 12h9a7 7 0 0 1 7 7v1"/>')}Reply</button>
    <button class="actionbtn" id="actStar">${STAR_ICON}${m.starred_by_me?'Unstar message':'Star message'}</button>
    <button class="actionbtn" id="actForward">${svgIcon('<path d="M15 7l5 5-5 5M20 12h-9a7 7 0 0 0-7 7v1"/>')}Forward</button>
    ${m.sender_id===me.id?`<button class="actionbtn danger" id="actDelete">${svgIcon('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7M10 11v6M14 11v6"/>')}Delete for everyone</button>`:''}
    <button class="actionbtn" id="actCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  document.querySelectorAll('[data-react]').forEach(b=>b.onclick=async()=>{
    if(!requireOnline('react to messages'))return;
    try{await api(`/api/conversations/${currentConv}/messages/${m.id}/reactions`,
        {method:'POST',body:{emoji:b.dataset.react},offlineWhat:'react to messages'});
      closeSheet();await loadMessages(false);
    }catch(e){toast(e.message);}});
  $('#actReply').onclick=()=>{closeSheet();setReply(m);};
  $('#actStar').onclick=async()=>{if(!requireOnline('star messages'))return;
    try{const d=await api(`/api/conversations/${currentConv}/messages/${m.id}/star`,
        {method:'POST',body:{starred:!m.starred_by_me},offlineWhat:'star messages'});
      closeSheet();toast(d.starred?'Message starred.':'Star removed.');
      await loadMessages(false);
    }catch(e){toast(e.message);}};
  $('#actForward').onclick=()=>forwardSheet(m);
  $('#actCancel').onclick=closeSheet;
  const del=$('#actDelete');if(del)del.onclick=async()=>{
    if(!requireOnline('delete this message'))return;
    if(!confirm('Delete this message for everyone?'))return;
    try{await api(`/api/conversations/${currentConv}/messages/${m.id}`,{method:'DELETE'});
      if(replyTo&&replyTo.id===m.id)clearReply();
      closeSheet();await loadMessages(false);refresh(false);
    }catch(e){toast(e.message);}};}

async function forwardSheet(m){if(!requireOnline('forward messages'))return;
  sheet(`<h2>Forward message</h2>
    <div class="quote" style="background:rgba(0,0,0,.18);border-left:3.5px solid var(--teal2);border-radius:6px;padding:8px 10px;margin-bottom:10px">${esc(msgSnippet(m))}</div>
    <div class="searchbar" style="margin:0 0 8px">${SEARCH_ICON}<input id="fwdQ" placeholder="Search chats and people"></div>
    <div id="fwdList"><p class="note">Loading…</p></div>`);
  let users=[];
  try{users=ownContactPeople(await loadOwnContacts());}catch(e){}
  const doForward=async body=>{try{
      if(isE2E(m)){
        if(!m._plain){toast('This encrypted message cannot be read on this device, so it cannot be forwarded from here.');return;}
        let targetId=body.target_conversation_id;
        if(!targetId){const cd=await api('/api/conversations',
          {method:'POST',body:{user_id:body.user_id},offlineWhat:'forward messages'});
          targetId=cd.conversation.id;}
        await refresh(false);
        const targetConv=conversations.find(x=>x.id===targetId);
        const payload={type:m._plain.type,
          content:(targetConv&&targetConv.is_group?'↪ Forwarded\n':'')+(m._plain.content||''),
          media_url:m._plain.media_url||''};
        if(targetConv&&targetConv.is_group)
          toast('Groups are not end-to-end encrypted yet, so this forward is plain there.');
        await sendMessageTo(targetId,payload,
          {voice_duration:m.voice_duration,voice_peaks:m.voice_peaks});
        closeSheet();toast('Message forwarded.');await refresh(false);
        openConv(targetId);return;}
      const d=await api(`/api/conversations/${currentConv}/messages/${m.id}/forward`,
        {method:'POST',body,offlineWhat:'forward messages'});
      closeSheet();toast('Message forwarded.');await refresh(false);
      openConv(d.conversation.id);
    }catch(e){toast(e.message);}};
  const draw=q=>{const list=$('#fwdList');if(!list)return;
    const chats=conversations.filter(c=>c.id!==currentConv&&
      (!q||c.title.toLowerCase().includes(q)));
    const people=filterOwnPeople(users,q);
    list.innerHTML=
      (chats.length?'<div class="section" style="padding-left:2px">Chats</div>'+chats.map(c=>
        `<button class="row" data-fwd-chat="${c.id}" style="padding-left:2px;padding-right:2px">${avatarHTML(c.avatar_url,c.title,c.online)}
          <span class="mid"><span class="name">${esc(c.title)}</span>
          <span class="last" style="display:block">${c.is_group?'Group':c.is_self?'Message yourself':'Chat'}</span></span></button>`).join(''):'')
      +(people.length?'<div class="section" style="padding-left:2px">Your contacts</div>'+people.map(u=>
        `<button class="row" data-fwd-user="${u.id}" style="padding-left:2px;padding-right:2px">${avatarHTML(u.avatar_url,u.display_name,u.online)}
          <span class="mid"><span class="name">${esc(u.display_name)}</span>
          <span class="last" style="display:block">@${esc(u.username)}</span></span></button>`).join(''):'')
      +((!chats.length&&!people.length)?(users.length?'<p class="note">No chat or contact found.</p>':noContactsHTML('fwdAddContact')):'');
    bindAddContactButton('fwdAddContact');
    list.querySelectorAll('[data-fwd-chat]').forEach(el=>el.onclick=()=>
      doForward({target_conversation_id:el.dataset.fwdChat}));
    list.querySelectorAll('[data-fwd-user]').forEach(el=>el.onclick=()=>
      doForward({user_id:el.dataset.fwdUser}));};
  draw('');
  const inp=$('#fwdQ');if(inp)inp.oninput=()=>draw(inp.value.trim().toLowerCase());}
async function sendMessageTo(convId,body,extra){
  if(!requireOnline('send messages'))throw offlineError('send messages');
  let conv=conversations.find(x=>x.id===convId)||
    (currentConvObj&&currentConvObj.id===convId?currentConvObj:null);
  if(!conv){await refresh(false);conv=conversations.find(x=>x.id===convId);}
  let out=body;
  if(conv&&!conv.is_group&&['text','image','voice'].includes(body.type)){
    const envelope=await encryptPayload(conv,
      {type:body.type,content:body.content||'',media_url:body.media_url||''});
    if(envelope)out={type:'e2e',e2e:envelope,
      voice_duration:(extra&&extra.voice_duration)||body.voice_duration||null,
      voice_peaks:(extra&&extra.voice_peaks)||body.voice_peaks||[]};
    // No envelope = other person has no key yet (or no WebCrypto here):
    // send plain; the chat banner already says "Not encrypted yet".
  }
  const d=await api(`/api/conversations/${convId}/messages`,
    {method:'POST',body:out,offlineWhat:'send messages'});
  return d;}
async function sendMessage(body){
  if(!requireOnline('send messages'))throw offlineError('send messages');
  if(replyTo)body={...body,reply_to_id:replyTo.id};
  await sendMessageTo(currentConv,body);
  clearReply();clearDraft();await loadMessages(true);refresh(false);}
/* ---- WhatsApp-standard voice notes: hold to record ----
Hold the mic: timer + live waveform bars. Slide left to cancel,
slide up to lock (hands-free), then pause/resume, delete or send.
Online-only: no data, no recording/sending. */
let rec=null,suppressMicClickUntil=0;
function recElapsed(){if(!rec)return 0;
  return ((rec.paused?rec.pauseStarted:Date.now())-rec.startedAt-rec.pausedMs)/1000;}
function recRenderWave(){const w=$('#recWave');if(!w||!rec)return;
  const peaks=rec.peaks.slice(-36);
  w.innerHTML=peaks.map(v=>`<i style="height:${Math.max(3,Math.round(v*30))}px"></i>`).join('');}
function recTick(){if(!rec)return;
  $('#recTimer').textContent=fmtDur(recElapsed());
  const lock=$('#recLock');
  if(lock){lock.textContent=rec.locked?'🔒':'🔓';
    lock.style.transform=rec.locked?'scale(1.25)':`translateY(${Math.min(0,rec.dy||0)}px)`;}
  const hint=$('#recHint');
  if(hint)hint.innerHTML=rec.cancelArm?'<b style="color:#ff6b60">Release to cancel</b>'
    :rec.locked?(rec.paused?'Paused — tap Resume, Delete or Send':'Recording locked — tap Pause, Delete or Send')
    :'‹ Slide left to cancel · Slide up to lock 🔒';}
function recCleanupUI(){$('#recBar').classList.add('hidden');
  $('#recActions').classList.add('hidden');
  $('#micBtn').classList.remove('recording');$('#micBtn').innerHTML=MIC_ICON;
  $('#recDot').classList.remove('paused');}
function recStopTracks(){if(!rec)return;
  if(rec.waveTimer)clearInterval(rec.waveTimer);
  if(rec.tickTimer)clearInterval(rec.tickTimer);
  if(rec.stream)rec.stream.getTracks().forEach(t=>t.stop());
  if(rec.audioCtx)rec.audioCtx.close().catch(()=>{});}
async function recStart(e){
  if(rec||input.value.trim())return;
  if(!requireOnline('send a voice note'))return;
  rec={starting:true,locked:false,paused:false,cancelArm:false,dx:0,dy:0,
    startX:e.clientX,startY:e.clientY,peaks:[],chunks:[],pausedMs:0,
    startedAt:Date.now(),discard:false};
  $('#recBar').classList.remove('hidden');$('#recActions').classList.add('hidden');
  $('#micBtn').classList.add('recording');recRenderWave();recTick();
  try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(!rec){stream.getTracks().forEach(t=>t.stop());return;}
    rec.stream=stream;rec.starting=false;rec.startedAt=Date.now();
    const recorder=new MediaRecorder(stream);rec.recorder=recorder;
    recorder.ondataavailable=ev=>{if(ev.data&&ev.data.size)rec.chunks.push(ev.data);};
    recorder.onstop=()=>recOnStop();
    recorder.start(200);
    // live waveform bars from the microphone level
    try{const AC=window.AudioContext||window.webkitAudioContext;
      if(AC){rec.audioCtx=new AC();
        const src=rec.audioCtx.createMediaStreamSource(stream);
        const analyser=rec.audioCtx.createAnalyser();analyser.fftSize=256;
        src.connect(analyser);rec.analyser=analyser;
        const buf=new Uint8Array(analyser.fftSize);
        rec.waveTimer=setInterval(()=>{if(!rec||rec.paused)return;
          analyser.getByteTimeDomainData(buf);
          let sum=0;for(const v of buf){const d=(v-128)/128;sum+=d*d;}
          const rms=Math.sqrt(sum/buf.length);
          rec.peaks.push(Math.min(1,Math.max(0.06,rms*3.2)));
          recRenderWave();},90);}}catch(err){}
    rec.tickTimer=setInterval(recTick,200);recTick();
  }catch(err){rec=null;recCleanupUI();
    toast('Microphone permission is needed for voice notes.');}}
function recFinish(discard){if(!rec)return;
  rec.discard=!!discard;
  suppressMicClickUntil=Date.now()+600;
  if(rec.starting){recStopTracks();rec=null;recCleanupUI();
    if(!discard)toast('Hold the mic to record a voice note.');return;}
  if(rec.recorder&&rec.recorder.state!=='inactive'){
    if(rec.recorder.state==='paused')rec.recorder.resume();
    rec.recorder.stop();} // onstop sends or discards
  else recOnStop();}
async function recOnStop(){if(!rec)return;
  const done=rec;const duration=recElapsed();
  const peaks=done.peaks.slice();
  recStopTracks();rec=null;recCleanupUI();
  if(done.discard){toast('Voice note cancelled.');return;}
  if(duration<0.5){toast('Hold the mic to record a voice note.');return;}
  if(!isOnline()){toast('Turn on your data to send a voice note. It was not sent.');return;}
  const blob=new Blob(done.chunks,{type:(done.recorder&&done.recorder.mimeType)||'audio/webm'});
  if(!blob.size){toast('That voice note did not record. Please try again.');return;}
  if(blob.size>1400000){toast('Voice note is too long. Record a shorter one.');return;}
  // downsample waveform peaks for the bubble
  let outPeaks=peaks;
  if(peaks.length>36){outPeaks=[];const step=peaks.length/36;
    for(let i=0;i<36;i++)outPeaks.push(Math.max(...peaks.slice(Math.floor(i*step),Math.ceil((i+1)*step))));}
  try{const media=await fileToDataUrl(blob,1400000);
    await sendMessage({type:'voice',content:'',media_url:media,
      voice_duration:Math.round(duration*10)/10,voice_peaks:outPeaks});
  }catch(e){toast(e.message);}}
$('#recDelete').onclick=()=>recFinish(true);
$('#recSend').onclick=()=>recFinish(false);
$('#recPause').onclick=()=>{if(!rec||!rec.recorder)return;
  if(rec.paused){rec.pausedMs+=Date.now()-rec.pauseStarted;rec.paused=false;
    if(rec.recorder.state==='paused')rec.recorder.resume();
    $('#recPause').textContent='⏸ Pause';$('#recDot').classList.remove('paused');}
  else{rec.paused=true;rec.pauseStarted=Date.now();
    if(rec.recorder.state==='recording')rec.recorder.pause();
    $('#recPause').textContent='▶ Resume';$('#recDot').classList.add('paused');}
  recTick();};
const micBtnEl=$('#micBtn');
micBtnEl.addEventListener('pointerdown',e=>{
  if(input.value.trim()||rec)return;
  e.preventDefault();
  try{micBtnEl.setPointerCapture(e.pointerId);}catch(err){}
  recStart(e);});
micBtnEl.addEventListener('pointermove',e=>{if(!rec||rec.locked)return;
  rec.dx=e.clientX-rec.startX;rec.dy=e.clientY-rec.startY;
  rec.cancelArm=rec.dx<-70;
  if(rec.dy<-70){rec.locked=true;rec.cancelArm=false;
    $('#recActions').classList.remove('hidden');
    $('#recPause').textContent='⏸ Pause';
    toast('Recording locked. Tap Pause, Delete or Send.');}
  recTick();});
const micRelease=()=>{if(!rec||rec.locked)return;
  recFinish(rec.cancelArm);};
micBtnEl.addEventListener('pointerup',micRelease);
micBtnEl.addEventListener('pointercancel',()=>{if(rec&&!rec.locked)recFinish(true);});
micBtnEl.addEventListener('contextmenu',e=>e.preventDefault());
$('#micBtn').onclick=async()=>{
  if(Date.now()<suppressMicClickUntil||rec)return;
  if(input.value.trim()){
    if(!requireOnline('send messages')){saveDraft();return;}
    const text=input.value.trim();
    try{await sendMessage({type:'text',content:text});
      input.value='';$('#micBtn').innerHTML=MIC_ICON;clearDraft();}
    catch(e){toast(e.message);input.value=text;saveDraft();}return;}
  toast('Hold the mic to record a voice note. Slide left to cancel, slide up to lock.');};
input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#micBtn').click();}};
$('#emojiBtn').onclick=()=>{input.value+='😊';input.focus();input.oninput();};
$('#attachBtn').onclick=()=>{if(requireOnline('send a photo'))$('#imgFile').click();};
$('#cameraBtn').onclick=()=>{if(!requireOnline('send a photo'))return;$('#imgFile').setAttribute('capture','environment');$('#imgFile').click();};
$('#imgFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';$('#imgFile').removeAttribute('capture');
  if(!f)return;if(!requireOnline('send a photo'))return;
  try{const media=await compressImageToDataUrl(f,{maxDim:1600,targetChars:1350000});
    const caption=input.value.trim();
    await sendMessage({type:'image',content:caption,media_url:media});
    input.value='';$('#micBtn').innerHTML=MIC_ICON;clearDraft();}catch(err){toast(err.message);}};


/* ---------- contacts: Select contact / New contact (dark, like WhatsApp) ---------- */
const QR_ICON=svgIcon('<path d="M4 4h6v6H4zM6 6v2h2V6zM14 4h6v6h-6zM16 6v2h2V6zM4 14h6v6H4zM6 16v2h2v-2zM14 14h3v3h-3zM18 18h2v2h-2zM14 18h2v2h-2zM18 14h2v2h-2z"/>',true);
async function startChatWith(userId){
  const existing=(me&&userId===me.id)
    ?conversations.find(c=>c.is_self)
    :conversations.find(c=>!c.is_group&&!c.is_self&&c.members&&
        c.members.some(m=>m.id===userId));
  if(!isOnline()&&existing){$('#selectContact').classList.add('hidden');
    $('#newContact').classList.add('hidden');closeSheet();openConv(existing.id);return;}
  if(!requireOnline('start a chat'))return;
  try{const d=await api('/api/conversations',{method:'POST',body:{user_id:userId}});
  $('#selectContact').classList.add('hidden');$('#newContact').classList.add('hidden');closeSheet();
  await refresh(false);openConv(d.conversation.id);}catch(e){toast(e.message);}}
async function inviteToMuChat(contact){const name=contact?contact.name:'';
  const text=`Hi${name?' '+name:''}, join me on MuChat so we can chat from any country: ${MUCHAT_LINK}`+
    (contact&&contact.phone?` Sign up with this same phone number (${contact.phone}) and we can chat straight away.`:'')+
    (me&&me.username?` My username is @${me.username}.`:'');
  try{if(navigator.share){await navigator.share({title:'MuChat',text,url:MUCHAT_LINK});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);toast('Invite copied. Paste it to send to them.');}
  catch(e){sheet(`<h2>Invite to MuChat</h2><p class="note" style="margin-bottom:12px">Send them this link. They must join MuChat with the same phone number you saved${contact&&contact.phone?' ('+esc(contact.phone)+')':''} — then this contact connects automatically and you can chat and call them.</p>
    <p style="word-break:break-all;margin-bottom:16px"><b>${MUCHAT_LINK}</b></p>
    <button class="primary" id="invClose">Done</button>`);$('#invClose').onclick=closeSheet;}}
function myCodeSheet(){sheet(`<h2>My MuChat code</h2>
  <div style="text-align:center;padding:8px 0 4px">${avatarHTML(me.avatar_url,me.display_name)}
  <h2 style="margin:12px 0 2px">${esc(me.display_name)}</h2>
  <p class="note">@${esc(me.username)}${me.phone?' · '+esc(me.phone):''}</p></div>
  <p class="note" style="margin:14px 0">Friends can add you in MuChat with your phone number or username, or open this link:</p>
  <p style="word-break:break-all;margin-bottom:16px"><b>${MUCHAT_LINK}</b></p>
  <button class="primary" id="codeShare" style="margin-bottom:10px">Share invite</button>
  <button class="primary" id="codeClose" style="background:#1f2c34;color:#e9edef">Close</button>`);
  $('#codeShare').onclick=()=>inviteToMuChat(null);
  $('#codeClose').onclick=closeSheet;}
async function openSelectContact(){closeSheet();
  $('#selectContact').classList.remove('hidden');
  const body=$('#scBody');
  const cached=cacheGet('contacts');
  // Ignore any old cached all-users list: only this account's manually
  // added contacts may ever render here.
  if(cached){contactsCache=cached.contacts||[];renderSelectContact('');}
  else body.innerHTML='<div class="empty" style="color:#aebac1">Loading contacts…</div>';
  if(!isOnline()){if(!cached)body.innerHTML='<div class="empty" style="color:#aebac1"><b>No internet connection</b><br>Turn on your data to load contacts.</div>';return;}
  try{await loadOwnContacts();renderSelectContact('');
  }catch(e){if(!cached)body.innerHTML=`<div class="empty" style="color:#aebac1">${esc(e.message)}</div>`;}}
function renderSelectContact(q){
  let people=contactsCache.map(c=>({kind:'contact',contact:c,
    name:c.name,sub:c.on_chatapp?((c.profile&&c.profile.about)
        ||(c.phone?c.phone+' · On MuChat':'@'+(c.profile?c.profile.username:c.username)))
      :(c.phone||('@'+c.username))+' · not on MuChat yet',
    avatar:c.profile?c.profile.avatar_url:'',online:c.profile?c.profile.online:false}))
    .sort((a,b)=>a.name.localeCompare(b.name));
  const total=people.length;
  $('#scCount').textContent=total+' contact'+(total===1?'':'s');
  if(q){const qDigits=q.replace(/\D/g,'');
    people=people.filter(x=>{
      if((x.name+' '+x.sub+' '+((x.contact&&(x.contact.phone+' '+x.contact.username))||'')).toLowerCase().includes(q))return true;
      if(!qDigits||!x.contact||!x.contact.phone)return false;
      const digits=x.contact.phone.replace(/\D/g,'');
      const local=digits.startsWith('234')?'0'+digits.slice(3):digits;
      return digits.includes(qDigits)||local.includes(qDigits);});}
  const act=(id,icon,label,extra)=>`<button class="cs-action" id="${id}"><span class="g-ic">${icon}</span>${label}${extra||''}</button>`;
  $('#scBody').innerHTML=`
    <div class="cs-search hidden" id="scSearchWrap">${SEARCH_ICON}<input id="scSearch" placeholder="Search contacts" value="${esc(q)}"></div>
    ${act('scNewGroup',svgIcon('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3 2.7-4.5 5.5-4.5s4.9 1.5 5.5 4.5M17 8v6M14 11h6"/>'),'New group')}
    ${act('scNewContact',svgIcon('<circle cx="10" cy="8.5" r="3.2"/><path d="M4.5 19.5c.6-3 2.7-4.5 5.5-4.5 1.2 0 2.3.3 3.2.9M17.5 14v6M14.5 17h6"/>'),'New contact',`<span class="qr" data-my-code="1" role="button" aria-label="My MuChat code">${QR_ICON}</span>`)}
    ${act('scNewCommunity',svgIcon('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3 2.7-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9.5" r="2.6"/><path d="M16.5 15.2c2.2.2 3.6 1.6 4 4"/>'),'New community')}
    ${act('scNewEvent',svgIcon('<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),'New event')}
    <div class="cs-label">Your contacts</div>
    <button class="cs-row" id="scSelf">${avatarHTML(me.avatar_url,me.display_name,true)}
      <span class="mid"><span class="name">${esc(me.display_name)} (You)</span>
      <span class="last" style="display:block">Message yourself</span></span></button>
    ${people.length?people.map((x,i)=>`<button class="cs-row" data-person="${i}">${avatarHTML(x.avatar,x.name,x.online)}
      <span class="mid"><span class="name">${esc(x.name)}</span>
      <span class="last" style="display:block">${esc(x.sub)}</span></span>
      ${!x.contact.on_chatapp?`<span class="invite-btn" data-invite="${i}" role="button">Invite</span>`
        :`<span class="cs-actions">
          <span class="cs-act" data-contact-action="chat" role="button" aria-label="Chat with ${esc(x.name)}" title="Chat">${svgIcon('<path d="M21 12a8 8 0 0 1-8 8H4l2.2-2.9A8 8 0 1 1 21 12Z"/>')}</span>
          <span class="cs-act" data-contact-action="voice" role="button" aria-label="Voice call ${esc(x.name)}" title="Voice call">${svgIcon('<path d="M5 4h4l1.5 4.5L8 10a12 12 0 0 0 6 6l1.5-2.5L20 15v4a1.6 1.6 0 0 1-1.7 1.6C10 20 4 14 3.4 5.7A1.6 1.6 0 0 1 5 4Z"/>')}</span>
          <span class="cs-act" data-contact-action="video" role="button" aria-label="Video call ${esc(x.name)}" title="Video call">${svgIcon('<rect x="3" y="7" width="12" height="10" rx="2"/><path d="m15 10.5 6-3.5v10l-6-3.5"/>')}</span>
        </span>`}
      </button>`).join('')
      :(q?'<p class="note" style="padding:10px 18px;color:#aebac1">No contact found.</p>'
        :noContactsHTML('scAddContact'))}`;
  bindAddContactButton('scAddContact');
  $('#scNewGroup').onclick=()=>{if(!requireOnline('create a group'))return;$('#selectContact').classList.add('hidden');groupComposer();};
  $('#scNewContact').onclick=e=>{if(e.target.closest('[data-my-code]')){myCodeSheet();return;}if(requireOnline('add a contact'))openNewContact(null);};
  $('#scNewCommunity').onclick=()=>{if(!requireOnline('create a community'))return;$('#selectContact').classList.add('hidden');channelComposer('New community');};
  $('#scNewEvent').onclick=()=>{if(requireOnline('create an event'))eventComposer();};
  $('#scSelf').onclick=()=>startChatWith(me.id);
  $('#scBody').querySelectorAll('[data-person]').forEach(el=>{
    const x=people[Number(el.dataset.person)];
    let timer=null,longPressed=false;
    el.addEventListener('contextmenu',e=>{e.preventDefault();contactActions(x.contact);});
    el.addEventListener('pointerdown',()=>{longPressed=false;
      timer=setTimeout(()=>{longPressed=true;contactActions(x.contact);},550);});
    ['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>clearTimeout(timer)));
    el.onclick=e=>{if(longPressed)return;
      if(e.target.closest('[data-invite]')){inviteToMuChat(x.contact);return;}
      const targetId=x.contact.on_chatapp?x.contact.linked_user_id:null;
      const actEl=e.target.closest('[data-contact-action]');
      if(actEl&&targetId){const action=actEl.dataset.contactAction;
        if(action==='chat')startChatWith(targetId);
        else startCallTo(targetId,x.name,x.avatar,action);
        return;}
      if(targetId)startChatWith(targetId);
      else contactActions(x.contact);};});
  const inp=$('#scSearch');
  inp.oninput=()=>{const pos=inp.selectionStart;renderSelectContact(inp.value.trim().toLowerCase());
    const w=$('#scSearchWrap');w.classList.remove('hidden');
    const n=$('#scSearch');n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}};}
$('#scBack').onclick=()=>$('#selectContact').classList.add('hidden');
$('#scSearchBtn').onclick=()=>{const w=$('#scSearchWrap');
  if(w){w.classList.toggle('hidden');if(!w.classList.contains('hidden'))$('#scSearch').focus();}};
$('#scMenuBtn').onclick=profileSheet;
function contactActions(c){sheet(`<h2>${esc(c.name)}</h2>
  <p class="note" style="margin-bottom:10px">${c.on_chatapp?'On MuChat · @'+esc(c.profile?c.profile.username:c.username):'Not on MuChat yet'}${c.phone?' · '+esc(c.phone):''}</p>
  ${c.on_chatapp?`<button class="actionbtn" id="ctChat">${svgIcon('<path d="M21 12a8 8 0 0 1-8 8H4l2.2-2.9A8 8 0 1 1 21 12Z"/>')}Chat</button>
  <button class="actionbtn" id="ctCall">${svgIcon('<path d="M5 4h4l1.5 4.5L8 10a12 12 0 0 0 6 6l1.5-2.5L20 15v4a1.6 1.6 0 0 1-1.7 1.6C10 20 4 14 3.4 5.7A1.6 1.6 0 0 1 5 4Z"/>')}Voice call</button>
  <button class="actionbtn" id="ctVideoCall">${svgIcon('<rect x="3" y="7" width="12" height="10" rx="2"/><path d="m15 10.5 6-3.5v10l-6-3.5"/>')}Video call</button>`
  :`<button class="actionbtn" id="ctInvite">${svgIcon('<path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8 21 3Z"/>')}Invite to MuChat</button>`}
  <button class="actionbtn" id="ctEdit">${svgIcon('<path d="M4 20h4.5L20 8.5a2.1 2.1 0 0 0-3-3L5.5 17 4 20Z"/>')}Edit contact</button>
  <button class="actionbtn danger" id="ctDelete">${svgIcon('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7M10 11v6M14 11v6"/>')}Delete contact</button>
  <button class="actionbtn" id="ctCancel">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  const chat=$('#ctChat');if(chat)chat.onclick=()=>startChatWith(c.linked_user_id);
  const call=$('#ctCall');if(call)call.onclick=()=>
    startCallTo(c.linked_user_id,c.name,c.profile?c.profile.avatar_url:'','voice');
  const vcall=$('#ctVideoCall');if(vcall)vcall.onclick=()=>
    startCallTo(c.linked_user_id,c.name,c.profile?c.profile.avatar_url:'','video');
  const inv=$('#ctInvite');if(inv)inv.onclick=()=>inviteToMuChat(c);
  $('#ctEdit').onclick=()=>{if(!requireOnline('edit this contact'))return;closeSheet();openNewContact(c);};
  $('#ctCancel').onclick=closeSheet;
  $('#ctDelete').onclick=async()=>{if(!requireOnline('delete this contact'))return;
    if(!confirm('Delete '+c.name+' from your contacts?'))return;
    try{await api(`/api/contacts/${c.id}`,{method:'DELETE'});closeSheet();toast('Contact deleted.');
      if(!$('#selectContact').classList.contains('hidden'))openSelectContact();
    }catch(e){toast(e.message);}};}
function ncValidate(){// Any name + phone number is enough — username optional.
  const phoneDigits=getPhoneValue('ncPhone').replace(/\D/g,'');
  const username=$('#ncUsername').value.trim().replace(/^@+/,'');
  const ok=$('#ncFirst').value.trim()&&(phoneDigits.length>=7||username.length>=3);
  $('#ncSave').disabled=!ok;}
function openNewContact(contact){editingContactId=contact?contact.id:null;
  $('#ncTitle').textContent=contact?'Edit contact':'New contact';
  $('#ncFirst').value=contact?contact.first_name:'';$('#ncLast').value=contact?contact.last_name:'';
  setPhoneValue('ncPhone',contact?(contact.phone||''):'');
  $('#ncUsername').value=contact?(contact.username?'@'+contact.username:''):'';
  $('#ncPhoneWrap').classList.toggle('hidden',!(contact&&contact.phone));
  $('#ncAddPhone').classList.toggle('hidden',!!(contact&&contact.phone));
  $('#ncUsername').classList.toggle('hidden',!(contact&&contact.username));
  $('#ncAddUsername').classList.toggle('hidden',!!(contact&&contact.username));
  $('#ncDelete').classList.toggle('hidden',!contact);
  $('#newContact').classList.remove('hidden');ncValidate();}
$('#ncBack').onclick=()=>$('#newContact').classList.add('hidden');
$('#ncQrBtn').onclick=myCodeSheet;
$('#ncAddPhone').onclick=()=>{$('#ncAddPhone').classList.add('hidden');
  $('#ncPhoneWrap').classList.remove('hidden');
  const f=$('#ncPhoneNumber');if(f)f.focus();ncValidate();};
$('#ncAddUsername').onclick=()=>{$('#ncAddUsername').classList.add('hidden');
  const f=$('#ncUsername');f.classList.remove('hidden');if(!f.value)f.value='@';f.focus();ncValidate();};
['ncFirst','ncLast','ncUsername'].forEach(id=>{$('#'+id).oninput=ncValidate;});
$('#ncDelete').onclick=async()=>{if(!editingContactId)return;
  if(!requireOnline('delete this contact'))return;
  if(!confirm('Delete this contact?'))return;
  try{await api(`/api/contacts/${editingContactId}`,{method:'DELETE'});
    $('#newContact').classList.add('hidden');toast('Contact deleted.');openSelectContact();
  }catch(e){toast(e.message);}};
$('#ncSave').onclick=async()=>{if(!requireOnline('save this contact'))return;const body={first_name:$('#ncFirst').value.trim(),last_name:$('#ncLast').value.trim(),
    phone:getPhoneValue('ncPhone'),username:$('#ncUsername').value.trim()};
  try{const d=editingContactId
      ?await api(`/api/contacts/${editingContactId}`,{method:'PATCH',body})
      :await api('/api/contacts',{method:'POST',body});
    const c=d.contact;$('#newContact').classList.add('hidden');
    if(c.on_chatapp){sheet(`<h2>${esc(c.name)} saved</h2>
      <p class="note" style="margin-bottom:16px">${esc(c.name)} is on MuChat${c.phone?' with that phone number':''}. You can chat and call now — no username needed.</p>
      <button class="primary" id="ncChatNow" style="margin-bottom:10px">Chat now</button>
      <button class="primary" id="ncCallNow" style="margin-bottom:10px;background:#1f2c34;color:#e9edef">Voice call</button>
      <button class="primary" id="ncVideoNow" style="margin-bottom:10px;background:#1f2c34;color:#e9edef">Video call</button>
      <button class="primary" id="ncDone" style="background:#1f2c34;color:#e9edef">Done</button>`);
      $('#ncChatNow').onclick=()=>startChatWith(c.linked_user_id);
      $('#ncCallNow').onclick=()=>startCallTo(c.linked_user_id,c.name,c.profile?c.profile.avatar_url:'','voice');
      $('#ncVideoNow').onclick=()=>startCallTo(c.linked_user_id,c.name,c.profile?c.profile.avatar_url:'','video');
      $('#ncDone').onclick=()=>{closeSheet();openSelectContact();};}
    else{sheet(`<h2>${esc(c.name)} saved</h2>
      <p class="note" style="margin-bottom:16px">${esc(c.name)} is not on MuChat yet, so you cannot chat here until they join. Invite them with the MuChat link — they must sign up with the same phone number you saved${c.phone?' ('+esc(c.phone)+')':''}, then this contact will connect automatically and you can chat and call them.</p>
      <button class="primary" id="ncInvite" style="margin-bottom:10px">Invite to MuChat</button>
      <button class="primary" id="ncDone" style="background:#1f2c34;color:#e9edef">Done</button>`);
      $('#ncInvite').onclick=()=>inviteToMuChat(c);
      $('#ncDone').onclick=()=>{closeSheet();openSelectContact();};}
  }catch(e){toast(e.message);}};
function eventComposer(){if(!requireOnline('create an event'))return;sheet(`<h2>New event</h2>
  <input type="text" id="evTitle" placeholder="Event name" maxlength="100">
  <div class="field"><label>Date and time</label><input type="datetime-local" id="evWhen" style="width:100%;padding:12px;border:1px solid #2a3942;border-radius:10px;background:#1f2c34;color:#e9edef"></div>
  <textarea id="evDesc" rows="2" placeholder="What is this event about? (optional)" maxlength="500"></textarea>
  <button class="primary" id="evCreate">Create event</button>`);
  $('#evCreate').onclick=async()=>{if(!requireOnline('create an event'))return;try{
    const when=$('#evWhen').value;
    await api('/api/events',{method:'POST',body:{title:$('#evTitle').value,
      starts_at:when?new Date(when).toISOString():'',description:$('#evDesc').value}});
    closeSheet();$('#selectContact').classList.add('hidden');
    toast('Event created. Find it in Communities.');setTab('communities');
  }catch(e){toast(e.message);}};}


/* ---------- Version 2 Part 1: voice + video calls (1-on-1 WebRTC) ----------
Signaling (offer/answer/ICE) goes through the MuChat server by polling;
the voice/video itself flows directly between the two phones, so people
in other countries can call each other. STUN helps phones find each
other; some networks also need a TURN relay (server env vars) — without
it a call on those networks may not connect, and the UI says so plainly.
If the app is fully closed there is no push notification yet, so an
incoming call then shows as a missed call in history when they open. */
const PHONE_ICON=svgIcon('<path d="M5 4h4l1.5 4.5L8 10a12 12 0 0 0 6 6l1.5-2.5L20 15v4a1.6 1.6 0 0 1-1.7 1.6C10 20 4 14 3.4 5.7A1.6 1.6 0 0 1 5 4Z"/>');
const VIDEO_ICON=svgIcon('<rect x="3" y="7" width="12" height="10" rx="2"/><path d="m15 10.5 6-3.5v10l-6-3.5"/>');
let callState=null;      // active outgoing/accepted call
let incomingCall=null;   // ringing incoming call not yet accepted
let callHistoryCache=[];
function callFmtDur(sec){sec=Math.max(0,Math.round(sec||0));
  const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),x=sec%60;
  return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0');}
function callMediaError(e,type){
  if(e&&(e.name==='NotAllowedError'||e.name==='SecurityError'))
    return 'MuChat needs your '+(type==='video'?'microphone and camera':'microphone')+
      ' for this call. Allow it in your browser settings, then try again.';
  if(e&&e.name==='NotFoundError')
    return 'No '+(type==='video'?'camera/microphone':'microphone')+' was found on this phone.';
  if(e&&e.name==='NotReadableError')
    return 'Your '+(type==='video'?'camera/microphone':'microphone')+' is busy in another app. Close it and try again.';
  return 'Could not start the call on this phone. '+(e&&e.message?e.message:'');}
async function getCallStream(type,facing){
  return navigator.mediaDevices.getUserMedia({
    audio:{echoCancellation:true,noiseSuppression:true},
    video:type==='video'?{facingMode:facing||'user',width:{ideal:640},height:{ideal:480}}:false});}
/* ringtone / ringback with WebAudio + vibration */
let ringCtx=null,ringTimer=null,vibrateTimer=null;
function ringBeep(freq,dur,delay){try{
  if(!ringCtx)ringCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(ringCtx.state==='suspended')ringCtx.resume();
  const o=ringCtx.createOscillator(),g=ringCtx.createGain();
  o.frequency.value=freq;o.type='sine';
  g.gain.setValueAtTime(0.0001,ringCtx.currentTime+delay);
  g.gain.exponentialRampToValueAtTime(0.12,ringCtx.currentTime+delay+0.03);
  g.gain.exponentialRampToValueAtTime(0.0001,ringCtx.currentTime+delay+dur);
  o.connect(g);g.connect(ringCtx.destination);
  o.start(ringCtx.currentTime+delay);o.stop(ringCtx.currentTime+delay+dur+0.05);
}catch(e){}}
function startRinging(incoming){
  stopRinging();
  const ring=()=>{if(incoming){ringBeep(880,0.35,0);ringBeep(880,0.35,0.5);}
    else ringBeep(440,0.9,0);};
  ring();ringTimer=setInterval(ring,incoming?2200:3000);
  if(incoming&&navigator.vibrate){
    const buzz=()=>{try{navigator.vibrate([450,250,450]);}catch(e){}};
    buzz();vibrateTimer=setInterval(buzz,2200);}}
function stopRinging(){clearInterval(ringTimer);ringTimer=null;
  clearInterval(vibrateTimer);vibrateTimer=null;
  if(navigator.vibrate){try{navigator.vibrate(0);}catch(e){}}}
function showCallScreen(peerName,peerAvatar,statusText,incoming){
  $('#callPeerName').textContent=peerName||'MuChat call';
  $('#callPeerAvatar').innerHTML=avatarHTML(peerAvatar||'',peerName||'?');
  $('#callStatusText').textContent=statusText||'';
  $('#callTimer').textContent='';
  $('#callCount').textContent='';
  $('#callNote').textContent='';
  $('#callGrid').classList.add('hidden');$('#callGrid').innerHTML='';
  document.querySelector('.call-spacer').classList.remove('hidden');
  document.querySelector('.call-top').style.paddingRight='90px';
  $('#callFootnote').textContent='Calls need good data on both phones. People in other countries can call you on MuChat too.';
  $('#callIncomingControls').classList.toggle('hidden',!incoming);
  $('#callInControls').classList.toggle('hidden',!!incoming);
  $('#callScreen').classList.remove('hidden');}
function hideCallScreen(){$('#callScreen').classList.add('hidden');
  const rv=$('#callRemoteVideo'),lv=$('#callLocalVideo');
  rv.srcObject=null;lv.srcObject=null;lv.classList.add('hidden');
  $('#callGrid').classList.add('hidden');$('#callGrid').innerHTML='';
  $('#callCount').textContent='';}
function setCallStatus(t){$('#callStatusText').textContent=t;}
function setCallNote(t){$('#callNote').textContent=t||'';}
function updateCallButtons(){
  const st=callState;if(!st)return;
  $('#callMuteBtn').classList.toggle('off',!!st.muted);
  $('#callMuteBtn').lastChild.textContent=st.muted?'Unmute':'Mute';
  $('#callSpeakerBtn').classList.toggle('off',!!st.speaker);
  const isVideo=st.type==='video';
  $('#callCameraBtn').classList.toggle('hidden',!isVideo);
  $('#callSwitchBtn').classList.toggle('hidden',!isVideo);
  $('#callCameraBtn').classList.toggle('off',!!st.camOff);
  $('#callCameraBtn').lastChild.textContent=st.camOff?'Camera on':'Camera off';
  $('#callLocalVideo').classList.toggle('hidden',!isVideo||!!st.camOff||!!st.isGroup);
  const addBtn=$('#callAddBtn');
  if(addBtn){
    const active=st.isGroup?(st.participants||[]).filter(x=>['ringing','joined'].includes(x.status)).length:2;
    addBtn.classList.remove('hidden');
    addBtn.classList.toggle('off',st.isGroup&&active>=GROUP_CALL_MAX);}
  $('#callEndBtn').lastChild.textContent=
    st.isGroup?(me&&st.hostId===me.id?'End for all':'Leave'):'End';}
function setupPeerConnection(st,iceServers){
  const pc=new RTCPeerConnection({iceServers:iceServers&&iceServers.length?iceServers:
    [{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]});
  st.pc=pc;
  for(const track of st.localStream.getTracks())pc.addTrack(track,st.localStream);
  pc.ontrack=e=>{
    if(e.streams&&e.streams[0])$('#callRemoteVideo').srcObject=e.streams[0];
    else{let ms=$('#callRemoteVideo').srcObject;
      if(!ms){ms=new MediaStream();$('#callRemoteVideo').srcObject=ms;}
      ms.addTrack(e.track);}
    $('#callRemoteVideo').play().catch(()=>{});};
  pc.onicecandidate=e=>{
    if(!e.candidate)return;
    st.pendingCandidates.push(e.candidate.toJSON?e.candidate.toJSON():e.candidate);
    flushCallCandidates();};
  const onState=()=>{
    if(callState!==st)return;
    const s=pc.connectionState||pc.iceConnectionState;
    if(s==='connected'||s==='completed'){setCallNote('');
      if(st.answeredAt)setCallStatus(st.type==='video'?'Video call':'Voice call');}
    else if(s==='disconnected')setCallNote('Poor connection… trying to reconnect. Check your data.');
    else if(s==='failed'){setCallNote('Call could not connect on this network.');
      toast('Call could not connect. Check data on both phones and try again. '+
        'Some networks need a TURN relay server for calls.');
      endCurrentCall(true);}};
  pc.onconnectionstatechange=onState;
  pc.oniceconnectionstatechange=onState;
  return pc;}
async function flushCallCandidates(){
  const st=callState;if(!st||!st.id||st.flushing)return;
  st.flushing=true;
  try{while(st.pendingCandidates.length&&callState===st){
      const cand=st.pendingCandidates.shift();
      await api(`/api/calls/${st.id}/signal`,{method:'POST',
        body:{kind:'candidate',candidate:cand},offlineWhat:'make a call'});}}
  catch(e){/* candidates are best-effort; later ones still flow */}
  st.flushing=false;}
function startCallTimer(st){
  clearInterval(st.timerInt);
  const tick=()=>{if(callState!==st||!st.answeredAt)return;
    $('#callTimer').textContent=callFmtDur((Date.now()-st.answeredAt)/1000);};
  tick();st.timerInt=setInterval(tick,500);}
function cleanupCall(message){
  stopRinging();
  const st=callState;callState=null;incomingCall=null;groupInviteDuringCall=null;
  if(st){clearInterval(st.pollInt);clearInterval(st.timerInt);clearTimeout(st.ringTimeout);
    clearInterval(st.speakInt);
    if(st.audioCtx){try{st.audioCtx.close();}catch(e){}}
    if(st.pc){try{st.pc.close();}catch(e){}}
    if(st.peers)for(const peer of st.peers.values()){
      try{peer.pc.close();}catch(e){}}
    if(st.localStream)st.localStream.getTracks().forEach(t=>{try{t.stop();}catch(e){}});}
  hideCallScreen();
  if(message)toast(message);
  if(tab==='calls')render();}
async function endCurrentCall(notify){
  const st=callState,inc=incomingCall;
  const id=st?st.id:(inc?inc.id:null);
  const isGroup=!!((st&&st.isGroup)||(inc&&inc.is_group));
  if(notify&&id&&isOnline()){
    try{await api(isGroup?`/api/group-calls/${id}/end`:`/api/calls/${id}/end`,
      {method:'POST',offlineWhat:'end the call'});}
    catch(e){}}
  cleanupCall();}
async function pollCallSignals(){
  const st=callState;if(!st||!st.id||st.polling)return;
  if(!isOnline()){setCallNote('No internet connection. Turn on your data.');return;}
  st.polling=true;
  try{const d=await api(`/api/calls/${st.id}`);
    if(callState!==st)return;
    const call=d.call,sig=d.signals||{};
    if(call.status==='rejected'){cleanupCall(st.peerName+' declined the call.');return;}
    if(call.status==='busy'){cleanupCall(st.peerName+' is busy on another call.');return;}
    if(call.status==='missed'){cleanupCall('No answer from '+st.peerName+'.');return;}
    if(call.status==='ended'){cleanupCall('Call ended.');return;}
    if(call.status==='accepted'&&!st.answeredAt){
      st.answeredAt=call.answered_at?new Date(call.answered_at).getTime():Date.now();
      stopRinging();setCallStatus('Connecting…');startCallTimer(st);updateCallButtons();}
    if(st.direction==='outgoing'&&sig.answer&&!st.remoteSet){
      st.remoteSet=true;
      await st.pc.setRemoteDescription(new RTCSessionDescription(sig.answer));
      setCallStatus('Connecting…');}
    for(const cand of(sig.candidates||[])){
      const key=JSON.stringify(cand);
      if(st.seenCandidates.has(key))continue;
      st.seenCandidates.add(key);
      try{await st.pc.addIceCandidate(new RTCIceCandidate(cand));}catch(e){}}
  }catch(e){if(e.status===404)cleanupCall('Call ended.');}
  finally{if(callState===st)st.polling=false;}}
function beginCallPolling(st){
  clearInterval(st.pollInt);
  st.pollInt=setInterval(pollCallSignals,1000);
  pollCallSignals();}
async function startCallTo(userId,peerName,peerAvatar,type){
  type=type==='video'?'video':'voice';
  if(callState||incomingCall){toast('You are already in a call.');return;}
  if(!userId){toast('Choose a person to call.');return;}
  if(me&&userId===me.id){toast('You cannot call yourself.');return;}
  if(!requireOnline('make a call'))return;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.RTCPeerConnection){
    toast('Calls need a newer browser with microphone'+(type==='video'?' and camera':'')+' support.');return;}
  closeSheet();
  $('#selectContact').classList.add('hidden');$('#newContact').classList.add('hidden');
  let stream;
  try{stream=await getCallStream(type,'user');}
  catch(e){toast(callMediaError(e,type));return;}
  const st={id:null,type,direction:'outgoing',peerId:userId,peerName:peerName||'MuChat user',
    peerAvatar:peerAvatar||'',localStream:stream,pc:null,pendingCandidates:[],
    seenCandidates:new Set(),remoteSet:false,answeredAt:null,muted:false,camOff:false,
    speaker:false,facing:'user',polling:false,flushing:false};
  callState=st;
  showCallScreen(st.peerName,st.peerAvatar,'Calling…',false);
  if(type==='video'){$('#callLocalVideo').srcObject=stream;}
  updateCallButtons();startRinging(false);
  st.ringTimeout=setTimeout(()=>{if(callState===st&&!st.answeredAt)
    cleanupCall('No answer from '+st.peerName+'.');},55000);
  try{const d=await api('/api/calls',{method:'POST',offlineWhat:'make a call',
      body:{callee_id:userId,type}});
    if(callState!==st)return;
    st.id=d.call.id;
    setupPeerConnection(st,d.ice_servers);
    flushCallCandidates();
    const offer=await st.pc.createOffer();
    await st.pc.setLocalDescription(offer);
    await api(`/api/calls/${st.id}/signal`,{method:'POST',offlineWhat:'make a call',
      body:{kind:'offer',sdp:st.pc.localDescription.sdp}});
    flushCallCandidates();
    beginCallPolling(st);
  }catch(e){
    if(st.id&&isOnline()){try{await api(`/api/calls/${st.id}/end`,{method:'POST'});}catch(_){}}
    if(callState===st)cleanupCall(e.message||'Could not start the call.');}}
function showIncomingCall(call){
  incomingCall=call;
  const name=call.profile?call.profile.display_name:'MuChat user';
  const avatar=call.profile?call.profile.avatar_url:'';
  showCallScreen(name,avatar,
    'MuChat '+(call.type==='video'?'video':'voice')+' call',true);
  startRinging(true);}
async function pollIncomingCall(){
  if(!token||!me||!me.id||incomingCall||!isOnline())return;
  if(callState&&callState.isGroup)return;
  try{const d=await api('/api/calls/pending');
    if(callState){ // 1-on-1 call: the other person may be adding people
      if(d.group_incoming)groupInviteDuringCallSheet(d.group_incoming);
      return;}
    if(d.group_incoming&&!incomingCall)showIncomingGroupCall(d.group_incoming);
    else if(d.incoming&&!incomingCall)showIncomingCall(d.incoming);
  }catch(e){}}
async function acceptIncomingCall(){
  const call=incomingCall;if(!call)return;
  if(call.is_group){await joinGroupCall(call);return;}
  if(!requireOnline('answer this call'))return;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.RTCPeerConnection){
    toast('Calls need a newer browser with microphone support.');return;}
  stopRinging();
  let stream;
  try{stream=await getCallStream(call.type,'user');}
  catch(e){toast(callMediaError(e,call.type));
    try{await api(`/api/calls/${call.id}/reject`,{method:'POST'});}catch(_){}
    cleanupCall();return;}
  const st={id:call.id,type:call.type,direction:'incoming',
    peerId:call.caller_id,peerName:call.profile?call.profile.display_name:'MuChat user',
    peerAvatar:call.profile?call.profile.avatar_url:'',localStream:stream,pc:null,
    pendingCandidates:[],seenCandidates:new Set(),remoteSet:false,answeredAt:null,
    muted:false,camOff:false,speaker:false,facing:'user',polling:false,flushing:false};
  callState=st;incomingCall=null;
  showCallScreen(st.peerName,st.peerAvatar,'Connecting…',false);
  if(st.type==='video')$('#callLocalVideo').srcObject=stream;
  updateCallButtons();
  try{const d=await api(`/api/calls/${st.id}/accept`,{method:'POST',offlineWhat:'answer this call'});
    if(callState!==st)return;
    st.answeredAt=d.call.answered_at?new Date(d.call.answered_at).getTime():Date.now();
    setupPeerConnection(st,d.ice_servers);
    flushCallCandidates();
    let offer=d.signals&&d.signals.offer;
    for(let i=0;!offer&&i<8;i++){ // caller may still be posting it
      await new Promise(r=>setTimeout(r,500));
      if(callState!==st)return;
      const again=await api(`/api/calls/${st.id}`);
      offer=again.signals&&again.signals.offer;}
    if(!offer)throw new Error('Call could not connect. Please try again.');
    await st.pc.setRemoteDescription(new RTCSessionDescription(offer));
    st.remoteSet=true;
    const answer=await st.pc.createAnswer();
    await st.pc.setLocalDescription(answer);
    await api(`/api/calls/${st.id}/signal`,{method:'POST',offlineWhat:'answer this call',
      body:{kind:'answer',sdp:st.pc.localDescription.sdp}});
    flushCallCandidates();
    startCallTimer(st);updateCallButtons();
    beginCallPolling(st);
  }catch(e){
    if(isOnline()){try{await api(`/api/calls/${st.id}/end`,{method:'POST'});}catch(_){}}
    if(callState===st)cleanupCall(e.message||'Call could not connect.');}}
async function declineIncomingCall(){
  const call=incomingCall;
  if(call&&call.is_group){await declineGroupCall(call);return;}
  stopRinging();
  if(call&&isOnline()){
    try{await api(`/api/calls/${call.id}/reject`,{method:'POST',offlineWhat:'decline this call'});}
    catch(e){}}
  cleanupCall();}
$('#callEndBtn').onclick=()=>endCurrentCall(true);
$('#callAcceptBtn').onclick=acceptIncomingCall;
$('#callDeclineBtn').onclick=declineIncomingCall;
$('#callMuteBtn').onclick=()=>{const st=callState;if(!st||!st.localStream)return;
  st.muted=!st.muted;
  st.localStream.getAudioTracks().forEach(t=>t.enabled=!st.muted);
  updateCallButtons();if(st.isGroup)renderGroupTiles(st);};
$('#callCameraBtn').onclick=()=>{const st=callState;if(!st||!st.localStream)return;
  st.camOff=!st.camOff;
  st.localStream.getVideoTracks().forEach(t=>t.enabled=!st.camOff);
  updateCallButtons();if(st.isGroup)renderGroupTiles(st);};
$('#callSwitchBtn').onclick=async()=>{const st=callState;
  if(!st||st.type!=='video'||(!st.pc&&!st.isGroup))return;
  const next=st.facing==='user'?'environment':'user';
  try{const stream=await getCallStream('video',next);
    const newTrack=stream.getVideoTracks()[0];
    const pcs=st.isGroup?[...st.peers.values()].map(x=>x.pc):[st.pc];
    for(const pc of pcs){
      const sender=pc.getSenders().find(s=>s.track&&s.track.kind==='video');
      if(sender&&newTrack)await sender.replaceTrack(newTrack);}
    st.localStream.getVideoTracks().forEach(t=>{try{t.stop();}catch(e){}});
    const audio=st.localStream.getAudioTracks();
    st.localStream=new MediaStream([...audio,...stream.getVideoTracks()]);
    st.localStream.getAudioTracks().forEach(t=>t.enabled=!st.muted);
    st.localStream.getVideoTracks().forEach(t=>t.enabled=!st.camOff);
    $('#callLocalVideo').srcObject=st.localStream;
    st.facing=next;updateCallButtons();
    if(st.isGroup)renderGroupTiles(st);
  }catch(e){toast('Could not switch camera on this phone.');}};
$('#callSpeakerBtn').onclick=async()=>{const st=callState;if(!st)return;
  const rv=$('#callRemoteVideo');
  const tileVideos=st.isGroup?[...document.querySelectorAll('#callGrid .call-tile:not(.self) video')]:[];
  if(typeof rv.setSinkId!=='function'&&!tileVideos.some(v=>typeof v.setSinkId==='function')){
    toast('Speaker button is not supported in this browser. Use your phone speaker/volume buttons.');
    return;}
  try{const devices=await navigator.mediaDevices.enumerateDevices();
    const outs=devices.filter(d=>d.kind==='audiooutput');
    const speaker=outs.find(d=>/speaker/i.test(d.label));
    const ear=outs.find(d=>/earpiece|receiver/i.test(d.label));
    const target=st.speaker?(ear?ear.deviceId:''):(speaker?speaker.deviceId:'default');
    if(typeof rv.setSinkId==='function')await rv.setSinkId(target);
    for(const v of tileVideos){
      if(typeof v.setSinkId==='function'){try{await v.setSinkId(target);}catch(e){}}}
    st.speaker=!st.speaker;updateCallButtons();
    toast(st.speaker?'Speaker on.':'Speaker off.');
  }catch(e){toast('Speaker control is not available on this phone/browser.');}};
window.addEventListener('offline',()=>{
  if(callState)setCallNote('No internet connection. The call needs data.');});

/* ---------- group voice/video calls: mesh WebRTC, max 5 people ----------
Muoneke asked for 4-5 people in a call. Every pair of joined people
makes its own peer connection (mesh): whoever joins later offers to
each person already in, who answers. Signaling is relayed per pair by
the server. Mesh uses more data/battery, so 5 people is the limit;
everyone needs data + the app open, and some networks may need TURN. */
const GROUP_CALL_MAX=5;
let groupInviteDuringCall=null; // group invite arriving during a 1-on-1 call
function groupCallTitle(call){
  return (call&&call.title)||'Group call';}
function showGroupCallScreen(st,statusText){
  $('#callPeerName').textContent=st.peerName;
  $('#callPeerAvatar').innerHTML='';
  $('#callStatusText').textContent=statusText||'';
  $('#callTimer').textContent='';
  $('#callNote').textContent='';
  $('#callFootnote').textContent='Group call: up to '+GROUP_CALL_MAX+
    ' people. Everyone needs good data and MuChat open. Group calls use more data than 1-on-1 calls.';
  $('#callRemoteVideo').srcObject=null;
  $('#callLocalVideo').classList.add('hidden');
  $('#callGrid').classList.remove('hidden');
  document.querySelector('.call-spacer').classList.add('hidden');
  document.querySelector('.call-top').style.paddingRight='20px';
  $('#callIncomingControls').classList.add('hidden');
  $('#callInControls').classList.remove('hidden');
  $('#callScreen').classList.remove('hidden');}
function makeGroupState(call,stream,iceServers){
  return{id:call.id,isGroup:true,type:call.type,direction:call.direction||'outgoing',
    hostId:call.host_id,peerName:groupCallTitle(call),peerAvatar:'',
    conversationId:call.conversation_id||null,participants:call.participants||[],
    localStream:stream,pc:null,peers:new Map(),tiles:new Map(),
    seenSignals:new Set(),iceServers:iceServers||null,
    answeredAt:call.started_at?new Date(call.started_at).getTime():Date.now(),
    muted:false,camOff:false,speaker:false,facing:'user',polling:false};}
function groupMyParticipant(st){
  return (st.participants||[]).find(x=>x.user_id===(me&&me.id));}
function renderGroupTiles(st){
  const grid=$('#callGrid');if(!grid)return;
  const shown=(st.participants||[]).filter(x=>['ringing','joined','busy'].includes(x.status));
  const shownIds=new Set(shown.map(x=>x.user_id));
  for(const [uid,tile] of [...st.tiles]){
    if(!shownIds.has(uid)){tile.remove();st.tiles.delete(uid);}}
  for(const part of shown){
    const uid=part.user_id,isSelf=me&&uid===me.id;
    const prof=part.profile||{};
    const name=isSelf?'You':(prof.display_name||'MuChat user');
    let tile=st.tiles.get(uid);
    if(!tile){
      tile=document.createElement('div');
      tile.className='call-tile'+(isSelf?' self':'');
      tile.innerHTML='<video autoplay playsinline'+(isSelf?' muted':'')+'></video>'
        +'<div class="tile-ava"></div><span class="tile-status hidden"></span>'
        +'<span class="tile-name"></span>'
        +'<span class="tile-mic hidden">'+MIC_ICON+'</span>';
      grid.appendChild(tile);st.tiles.set(uid,tile);}
    const video=tile.querySelector('video');
    const peer=st.peers.get(uid);
    const stream=isSelf?st.localStream:(peer?peer.stream:null);
    if(stream&&video.srcObject!==stream){video.srcObject=stream;
      video.play().catch(()=>{});}
    const hasVideo=st.type==='video'&&stream&&stream.getVideoTracks().some(t=>t.enabled||isSelf)
      &&!(isSelf&&st.camOff);
    tile.querySelector('.tile-ava').innerHTML=hasVideo?'':avatarHTML(prof.avatar_url||'',name);
    tile.querySelector('.tile-ava').classList.toggle('hidden',!!hasVideo);
    video.classList.toggle('hidden',!hasVideo&&!stream);
    tile.querySelector('.tile-name').textContent=name+(uid===st.hostId?' · host':'');
    const chip=tile.querySelector('.tile-status');
    const chipText=part.status==='ringing'?'Ringing…'
      :part.status==='busy'?'Busy'
      :(part.status==='joined'&&!isSelf&&!stream?'Connecting…':'');
    chip.textContent=chipText;chip.classList.toggle('hidden',!chipText);
    tile.querySelector('.tile-mic').classList.toggle('hidden',!(isSelf&&st.muted));}
  grid.className='call-grid n'+Math.max(1,Math.min(GROUP_CALL_MAX,shown.length));
  const joined=shown.filter(x=>x.status==='joined').length;
  const ringing=shown.filter(x=>x.status==='ringing').length;
  $('#callCount').textContent=joined+' in call'
    +(ringing?' · '+ringing+' ringing':'')+' · max '+GROUP_CALL_MAX+' people';}
function setupSpeaking(st,uid,stream){
  try{
    if(!st.audioCtx)st.audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(st.audioCtx.state==='suspended')st.audioCtx.resume();
    if(!st.analysers)st.analysers=new Map();
    if(st.analysers.has(uid))return;
    const src=st.audioCtx.createMediaStreamSource(stream);
    const analyser=st.audioCtx.createAnalyser();analyser.fftSize=512;
    src.connect(analyser);
    st.analysers.set(uid,{analyser,data:new Uint8Array(analyser.frequencyBinCount)});
    if(!st.speakInt)st.speakInt=setInterval(()=>{
      if(callState!==st||!st.analysers)return;
      for(const [id,a] of st.analysers){
        a.analyser.getByteTimeDomainData(a.data);
        let sum=0;for(const v of a.data){const d=(v-128)/128;sum+=d*d;}
        const rms=Math.sqrt(sum/a.data.length);
        const tile=st.tiles.get(id);
        if(tile)tile.classList.toggle('speaking',rms>0.045&&!(me&&id===me.id&&st.muted));}
    },180);
  }catch(e){/* speaking indicator is best-effort */}}
function ensureGroupPeer(st,uid){
  let peer=st.peers.get(uid);
  if(peer)return peer;
  const pc=new RTCPeerConnection({iceServers:st.iceServers&&st.iceServers.length?st.iceServers:
    [{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]});
  peer={pc,stream:null,pendingCandidates:[],pendingRemote:[],
    remoteSet:false,offerSent:false,flushing:false};
  st.peers.set(uid,peer);
  for(const track of st.localStream.getTracks())pc.addTrack(track,st.localStream);
  pc.ontrack=e=>{
    if(e.streams&&e.streams[0])peer.stream=e.streams[0];
    else{if(!peer.stream)peer.stream=new MediaStream();
      peer.stream.addTrack(e.track);}
    setupSpeaking(st,uid,peer.stream);
    renderGroupTiles(st);};
  pc.onicecandidate=e=>{
    if(!e.candidate)return;
    peer.pendingCandidates.push(e.candidate.toJSON?e.candidate.toJSON():e.candidate);
    flushGroupCandidates(st,uid);};
  const onState=()=>{
    if(callState!==st)return;
    const s=pc.connectionState||pc.iceConnectionState;
    if(s==='connected'||s==='completed')setCallNote('');
    else if(s==='disconnected')setCallNote('Poor connection with one person… check your data.');
    else if(s==='failed')setCallNote('One person could not connect on this network. Some networks need a TURN relay server for calls.');};
  pc.onconnectionstatechange=onState;
  pc.oniceconnectionstatechange=onState;
  return peer;}
async function flushGroupCandidates(st,uid){
  const peer=st.peers.get(uid);
  if(!peer||peer.flushing||!st.id)return;
  peer.flushing=true;
  try{while(peer.pendingCandidates.length&&callState===st){
      const cand=peer.pendingCandidates.shift();
      await api(`/api/group-calls/${st.id}/signal`,{method:'POST',
        body:{to_user_id:uid,kind:'candidate',candidate:cand},
        offlineWhat:'make a call'});}}
  catch(e){/* best-effort */}
  peer.flushing=false;}
async function groupSignal(st,uid,kind,sdp){
  await api(`/api/group-calls/${st.id}/signal`,{method:'POST',
    body:{to_user_id:uid,kind,sdp},offlineWhat:'make a call'});}
async function initiateGroupPeer(st,uid){
  const peer=ensureGroupPeer(st,uid);
  if(peer.offerSent||peer.remoteSet)return;
  peer.offerSent=true;
  try{const offer=await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    await groupSignal(st,uid,'offer',peer.pc.localDescription.sdp);
    flushGroupCandidates(st,uid);
  }catch(e){peer.offerSent=false;}}
async function handleGroupSignals(st,signals){
  for(const sig of(signals||[])){
    if(!sig||st.seenSignals.has(sig.seq))continue;
    st.seenSignals.add(sig.seq);
    const uid=sig.from_user_id;
    if(!uid||(me&&uid===me.id))continue;
    const peer=ensureGroupPeer(st,uid);
    try{
      if(sig.kind==='offer'&&sig.sdp){
        if(peer.remoteSet)continue;
        await peer.pc.setRemoteDescription(new RTCSessionDescription({type:'offer',sdp:sig.sdp}));
        peer.remoteSet=true;
        for(const c of peer.pendingRemote){
          try{await peer.pc.addIceCandidate(new RTCIceCandidate(c));}catch(e){}}
        peer.pendingRemote=[];
        const answer=await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        await groupSignal(st,uid,'answer',peer.pc.localDescription.sdp);
        flushGroupCandidates(st,uid);}
      else if(sig.kind==='answer'&&sig.sdp){
        if(peer.remoteSet)continue;
        await peer.pc.setRemoteDescription(new RTCSessionDescription({type:'answer',sdp:sig.sdp}));
        peer.remoteSet=true;
        for(const c of peer.pendingRemote){
          try{await peer.pc.addIceCandidate(new RTCIceCandidate(c));}catch(e){}}
        peer.pendingRemote=[];}
      else if(sig.kind==='candidate'&&sig.candidate){
        if(peer.remoteSet){
          try{await peer.pc.addIceCandidate(new RTCIceCandidate(sig.candidate));}catch(e){}}
        else peer.pendingRemote.push(sig.candidate);}
    }catch(e){/* one bad pair must not kill the whole group call */}}}
async function pollGroupCall(){
  const st=callState;
  if(!st||!st.isGroup||!st.id||st.polling)return;
  if(!isOnline()){setCallNote('No internet connection. Turn on your data.');return;}
  st.polling=true;
  try{const d=await api(`/api/group-calls/${st.id}`);
    if(callState!==st)return;
    const call=d.call;
    st.participants=call.participants||[];
    st.hostId=call.host_id;st.peerName=groupCallTitle(call);
    $('#callPeerName').textContent=st.peerName;
    if(call.status==='ended'){cleanupCall('Group call ended.');return;}
    const mine=groupMyParticipant(st);
    if(mine&&['left','declined','missed','busy'].includes(mine.status)){
      cleanupCall('You left the group call.');return;}
    const joinedOthers=st.participants.filter(x=>x.status==='joined'&&(!me||x.user_id!==me.id));
    if(joinedOthers.length)stopRinging();
    setCallStatus('Group '+(st.type==='video'?'video':'voice')+' call'
      +(joinedOthers.length?'':' · waiting for people to join…'));
    // Later joiner offers to each person already joined (no glare).
    const myJoined=mine&&mine.joined_at?new Date(mine.joined_at).getTime():0;
    for(const other of joinedOthers){
      ensureGroupPeer(st,other.user_id);
      const theirJoined=other.joined_at?new Date(other.joined_at).getTime():0;
      if(myJoined>theirJoined||(myJoined===theirJoined&&me&&me.id>other.user_id))
        initiateGroupPeer(st,other.user_id);}
    // Close peer connections to people who left/declined.
    for(const [uid,peer] of[...st.peers]){
      const part=st.participants.find(x=>x.user_id===uid);
      if(!part||part.status!=='joined'){
        try{peer.pc.close();}catch(e){}
        st.peers.delete(uid);
        if(st.analysers)st.analysers.delete(uid);}}
    await handleGroupSignals(st,d.signals);
    if(callState!==st)return;
    renderGroupTiles(st);updateCallButtons();
  }catch(e){if(e.status===404)cleanupCall('Group call ended.');}
  finally{if(callState===st)st.polling=false;}}
function beginGroupPolling(st){
  clearInterval(st.pollInt);
  st.pollInt=setInterval(pollGroupCall,1000);
  pollGroupCall();}
function enterGroupCall(call,stream,iceServers,keepSettings){
  const st=makeGroupState(call,stream,iceServers);
  if(keepSettings){st.muted=!!keepSettings.muted;st.camOff=!!keepSettings.camOff;
    st.facing=keepSettings.facing||'user';st.speaker=!!keepSettings.speaker;}
  callState=st;incomingCall=null;groupInviteDuringCall=null;
  showGroupCallScreen(st,'Group '+(st.type==='video'?'video':'voice')+' call');
  setupSpeaking(st,me?me.id:'me',stream);
  renderGroupTiles(st);updateCallButtons();startCallTimer(st);
  beginGroupPolling(st);
  return st;}
async function startGroupCall(opts){
  const type=opts.type==='video'?'video':'voice';
  if(callState||incomingCall){toast('You are already in a call.');return;}
  if(!opts.participantIds||!opts.participantIds.length){
    toast('Choose at least one person for the group call.');return;}
  if(opts.participantIds.length+1>GROUP_CALL_MAX){
    toast('A group call can have '+GROUP_CALL_MAX+' people at most, including you.');return;}
  if(!requireOnline('make a group call'))return;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.RTCPeerConnection){
    toast('Calls need a newer browser with microphone'+(type==='video'?' and camera':'')+' support.');return;}
  closeSheet();
  $('#selectContact').classList.add('hidden');$('#newContact').classList.add('hidden');
  let stream;
  try{stream=await getCallStream(type,'user');}
  catch(e){toast(callMediaError(e,type));return;}
  try{const d=await api('/api/group-calls',{method:'POST',offlineWhat:'make a group call',
      body:{type,title:opts.title||'',conversation_id:opts.conversationId||null,
        participant_ids:opts.participantIds}});
    const st=enterGroupCall(d.call,stream,d.ice_servers);
    startRinging(false);
    st.ringTimeout=setTimeout(()=>{if(callState===st)stopRinging();},55000);
  }catch(e){
    stream.getTracks().forEach(t=>{try{t.stop();}catch(_){}});
    toast(e.message||'Could not start the group call.');}}
function startGroupCallFromConv(c,type){
  const others=(c.members||[]).filter(m=>!me||m.id!==me.id);
  if(!others.length){toast('There is nobody else in this group to call.');return;}
  if(others.length+1<=GROUP_CALL_MAX){
    startGroupCall({type,title:c.title,conversationId:c.id,
      participantIds:others.map(m=>m.id)});return;}
  groupCallPicker({title:c.title,conversationId:c.id,type,
    candidates:others.map(m=>({id:m.id,display_name:m.display_name,
      username:m.username,avatar_url:m.avatar_url,online:m.online,about:m.about||''}))});}
function groupCallSheet(c){
  const others=(c.members||[]).filter(m=>!me||m.id!==me.id);
  sheet(`<h2>Group call — ${esc(c.title)}</h2>
  <p class="note" style="margin-bottom:14px">${others.length+1} people in this group. A group call can have ${GROUP_CALL_MAX} people at most, including you${others.length+1>GROUP_CALL_MAX?', so you will choose who to call':''}. Everyone needs data and MuChat open.</p>
  <button class="actionbtn" id="gcVoiceBtn">${PHONE_ICON}Group voice call</button>
  <button class="actionbtn" id="gcVideoBtn">${VIDEO_ICON}Group video call</button>
  <button class="actionbtn" id="gcClose">${svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')}Cancel</button>`);
  $('#gcVoiceBtn').onclick=()=>startGroupCallFromConv(c,'voice');
  $('#gcVideoBtn').onclick=()=>startGroupCallFromConv(c,'video');
  $('#gcClose').onclick=closeSheet;}
async function groupCallPicker(opts){
  opts=opts||{};
  if(!requireOnline('make a group call'))return;
  const fixedType=opts.type==='video'?'video':opts.type==='voice'?'voice':null;
  sheet(`<h2>New group call</h2>
    <p class="note" style="margin-bottom:10px">Choose up to ${GROUP_CALL_MAX-1} people (${GROUP_CALL_MAX} in the call including you), then start the call. People in any country on MuChat can join.</p>
    <div class="searchbar" style="margin:0 0 8px">${SEARCH_ICON}<input id="gcQ" placeholder="Search your contacts"></div>
    <div id="gcResults"><p class="note">Loading…</p></div>
    <p class="note" id="gcCount" style="margin:10px 0">0 chosen</p>
    ${fixedType
      ?`<button class="primary" id="gcStart">${fixedType==='video'?'Start group video call':'Start group voice call'}</button>`
      :`<button class="primary" id="gcStartVoice" style="margin-bottom:10px">Start group voice call</button>
        <button class="primary" id="gcStartVideo">Start group video call</button>`}`);
  const chosen=new Map();
  const out=$('#gcResults'),q=$('#gcQ');
  const paintCount=()=>{$('#gcCount').textContent=chosen.size+' chosen (max '+(GROUP_CALL_MAX-1)+')';};
  let allPeople=opts.candidates||null;
  const run=async()=>{
    if(!allPeople){
      try{allPeople=ownContactPeople(await loadOwnContacts());}
      catch(e){out.innerHTML='<p class="note">'+esc(e.message)+'</p>';return;}}
    const users=filterOwnPeople(allPeople,q.value);
    out.innerHTML=users.length?users.map(u=>`<label class="gc-check">
        <input type="checkbox" data-gc-user="${u.id}" ${chosen.has(u.id)?'checked':''}>
        ${avatarHTML(u.avatar_url,u.display_name,u.online)}
        <span class="mid"><span class="name">${esc(u.display_name)}</span>
        <span class="sub" style="display:block;color:#aebac1;font-size:13px">${esc(u.about||('@'+u.username))}${u.online?' · online':''}</span></span>
      </label>`).join('')
      :(allPeople.length?'<p class="note">No contact found.</p>':noContactsHTML('gcAddContact'));
    bindAddContactButton('gcAddContact');
    out.querySelectorAll('[data-gc-user]').forEach(box=>{
      box.onchange=()=>{
        const u=users.find(x=>x.id===box.dataset.gcUser);
        if(box.checked){
          if(chosen.size>=GROUP_CALL_MAX-1){
            box.checked=false;
            toast('A group call can have '+GROUP_CALL_MAX+' people at most, including you.');
            return;}
          if(u)chosen.set(u.id,u);}
        else chosen.delete(box.dataset.gcUser);
        paintCount();};});
    paintCount();};
  const start=type=>{
    if(!chosen.size){toast('Choose at least one person for the group call.');return;}
    startGroupCall({type,title:opts.title||'',conversationId:opts.conversationId||null,
      participantIds:[...chosen.keys()]});};
  if(fixedType)$('#gcStart').onclick=()=>start(fixedType);
  else{$('#gcStartVoice').onclick=()=>start('voice');
    $('#gcStartVideo').onclick=()=>start('video');}
  q.oninput=run;run();}
async function joinGroupCall(call,existingStream,keepSettings){
  if(!requireOnline('answer this call'))return;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.RTCPeerConnection){
    toast('Calls need a newer browser with microphone support.');return;}
  stopRinging();
  let stream=existingStream||null;
  if(!stream){
    try{stream=await getCallStream(call.type,'user');}
    catch(e){toast(callMediaError(e,call.type));
      try{await api(`/api/group-calls/${call.id}/decline`,{method:'POST'});}catch(_){}
      cleanupCall();return;}}
  try{const d=await api(`/api/group-calls/${call.id}/join`,
      {method:'POST',offlineWhat:'answer this call'});
    enterGroupCall(d.call,stream,d.ice_servers,keepSettings);
    if(callState)await handleGroupSignals(callState,d.signals);
  }catch(e){
    if(!existingStream)stream.getTracks().forEach(t=>{try{t.stop();}catch(_){}});
    cleanupCall(e.message||'Group call could not connect.');}}
function showIncomingGroupCall(call){
  incomingCall=call;
  const parts=(call.participants||[]).filter(x=>['ringing','joined'].includes(x.status));
  const host=call.profile?call.profile.display_name:'MuChat user';
  showCallScreen(groupCallTitle(call),'',
    'Group '+(call.type==='video'?'video':'voice')+' call · '+host+' is calling',true);
  $('#callPeerAvatar').innerHTML='<div class="avatar-stack">'
    +parts.slice(0,GROUP_CALL_MAX).map(x=>avatarHTML(
      x.profile?x.profile.avatar_url:'',
      x.profile?x.profile.display_name:'?')).join('')+'</div>';
  $('#callCount').textContent=parts.length+' people · max '+GROUP_CALL_MAX;
  $('#callFootnote').textContent='Group call: everyone needs good data and MuChat open. Group calls use more data than 1-on-1 calls.';
  startRinging(true);}
async function declineGroupCall(call){
  stopRinging();
  if(call&&isOnline()){
    try{await api(`/api/group-calls/${call.id}/decline`,
      {method:'POST',offlineWhat:'decline this call'});}catch(e){}}
  cleanupCall();}
async function addPersonToCallSheet(){
  const st=callState;
  if(!st){toast('Start a call first, then add people.');return;}
  if(!requireOnline('add a person to this call'))return;
  const inCall=new Set(st.isGroup
    ?(st.participants||[]).filter(x=>['ringing','joined'].includes(x.status)).map(x=>x.user_id)
    :[me?me.id:'',st.peerId]);
  if(st.isGroup&&inCall.size>=GROUP_CALL_MAX){
    toast('This call is full. A group call can have '+GROUP_CALL_MAX+' people at most, including the host.');
    return;}
  sheet(`<h2>Add person to call</h2>
    <p class="note" style="margin-bottom:10px">${st.isGroup
      ?'They will ring and can join this group call (max '+GROUP_CALL_MAX+' people).'
      :'This will change your 1-on-1 call into a group call with '+esc(st.peerName)+' and the person you choose (max '+GROUP_CALL_MAX+' people).'}</p>
    <div class="searchbar" style="margin:0 0 8px">${SEARCH_ICON}<input id="addCallQ" placeholder="Search your contacts"></div>
    <div id="addCallResults"><p class="note">Loading…</p></div>`);
  const out=$('#addCallResults'),q=$('#addCallQ');
  let allPeople=null;
  const run=async()=>{try{
      if(!allPeople)allPeople=ownContactPeople(await loadOwnContacts())
        .filter(u=>!inCall.has(u.id)&&!u.blocked_by_me);
      const users=filterOwnPeople(allPeople,q.value);
      out.innerHTML=users.length?users.map((u,i)=>`<div class="newcall-row">${avatarHTML(u.avatar_url,u.display_name,u.online)}
        <span class="mid"><span class="name">${esc(u.display_name)}</span>
        <span class="sub" style="display:block">${esc(u.about||('@'+u.username))}${u.online?' · online':''}</span></span>
        <button class="nc-call-ic" data-add-call="${i}" aria-label="Add ${esc(u.display_name)} to call">${svgIcon('<path d="M12 5v14M5 12h14"/>')}</button>
      </div>`).join('')
        :(allPeople.length?'<p class="note">No contact found to add.</p>':noContactsHTML('addCallAddContact'));
      bindAddContactButton('addCallAddContact');
      out.querySelectorAll('[data-add-call]').forEach(b=>b.onclick=()=>{
        const u=users[Number(b.dataset.addCall)];
        if(u)inviteToCurrentCall(u);});
    }catch(e){out.innerHTML='<p class="note">'+esc(e.message)+'</p>';}};
  q.oninput=run;run();}
async function inviteToCurrentCall(person){
  const st=callState;if(!st)return;
  closeSheet();
  if(st.isGroup){
    try{const d=await api(`/api/group-calls/${st.id}/invite`,{method:'POST',
        body:{user_id:person.id},offlineWhat:'add a person to this call'});
      if(callState===st){st.participants=d.call.participants||st.participants;
        renderGroupTiles(st);updateCallButtons();}
      toast('Calling '+person.display_name+' to join…');
    }catch(e){toast(e.message||'Could not add that person.');}
    return;}
  // Upgrade a 1-on-1 call into a group call, keeping this phone's
  // microphone/camera stream. The other person gets a group-call invite
  // to accept; the new person rings as well.
  const oldId=st.id,peerId=st.peerId,stream=st.localStream;
  const keep={muted:st.muted,camOff:st.camOff,facing:st.facing,speaker:st.speaker};
  try{const d=await api('/api/group-calls',{method:'POST',
      offlineWhat:'add a person to this call',
      body:{type:st.type,title:st.peerName+' group call',
        participant_ids:[peerId,person.id]}});
    clearInterval(st.pollInt);clearInterval(st.timerInt);clearTimeout(st.ringTimeout);
    if(st.pc){try{st.pc.close();}catch(e){}}
    if(oldId&&isOnline()){
      try{await api(`/api/calls/${oldId}/end`,{method:'POST'});}catch(e){}}
    const gst=enterGroupCall(d.call,stream,d.ice_servers,keep);
    startRinging(false);
    gst.ringTimeout=setTimeout(()=>{if(callState===gst)stopRinging();},55000);
    toast('Group call started. '+person.display_name+' is ringing.');
  }catch(e){toast(e.message||'Could not add that person.');}}
function groupInviteDuringCallSheet(call){
  if(groupInviteDuringCall&&groupInviteDuringCall.id===call.id)return;
  groupInviteDuringCall=call;
  const host=call.profile?call.profile.display_name:'MuChat user';
  sheet(`<h2>Group call invite</h2>
  <p class="note" style="margin-bottom:14px">${esc(host)} is adding people to this call. Join the group ${call.type==='video'?'video':'voice'} call (up to ${GROUP_CALL_MAX} people)?</p>
  <button class="primary" id="giJoin" style="margin-bottom:10px">Join group call</button>
  <button class="primary" id="giDecline" style="background:#1f2c34;color:#e9edef">Decline</button>`);
  $('#giJoin').onclick=async()=>{
    const st=callState;
    const stream=st?st.localStream:null;
    const keep=st?{muted:st.muted,camOff:st.camOff,facing:st.facing,speaker:st.speaker}:null;
    if(st){clearInterval(st.pollInt);clearInterval(st.timerInt);
      clearTimeout(st.ringTimeout);
      if(st.pc){try{st.pc.close();}catch(e){}}
      callState=null;}
    closeSheet();
    await joinGroupCall(call,stream,keep);};
  $('#giDecline').onclick=async()=>{
    groupInviteDuringCall=null;closeSheet();
    try{await api(`/api/group-calls/${call.id}/decline`,{method:'POST'});}catch(e){}
    toast('You declined the group call.');};}

$('#callAddBtn').onclick=addPersonToCallSheet;
/* ----- Calls tab: history + new call ----- */
function callStatusLabel(c){
  if(c.is_group){
    if(c.my_status==='missed')return{label:'Missed group call',cls:'missed',arrow:'↙'};
    if(c.my_status==='declined')return{label:'Declined group call',cls:'missed',arrow:'↙'};
    if(c.my_status==='busy')return{label:'Busy',cls:'missed',arrow:'↙'};
    if(c.status==='active')return{label:'Group call in progress',cls:'in',arrow:c.direction==='incoming'?'↙':'↗'};
    return{label:'Group '+(c.direction==='incoming'?'incoming':'outgoing')+
      (c.duration?' · '+callFmtDur(c.duration):''),
      cls:c.direction==='incoming'?'in':'out',arrow:c.direction==='incoming'?'↙':'↗'};}
  const missed=c.status==='missed'||(c.direction==='incoming'&&c.status==='ended'&&c.end_reason==='cancelled');
  if(missed)return{label:'Missed',cls:'missed',arrow:'↙'};
  if(c.status==='rejected')return{label:c.direction==='incoming'?'Declined':'Declined',cls:'missed',arrow:c.direction==='incoming'?'↙':'↗'};
  if(c.status==='busy')return{label:'Busy',cls:'missed',arrow:'↗'};
  if(c.status==='ringing')return{label:'Calling…',cls:c.direction==='incoming'?'in':'out',arrow:c.direction==='incoming'?'↙':'↗'};
  if(c.status==='accepted')return{label:'In call',cls:c.direction==='incoming'?'in':'out',arrow:c.direction==='incoming'?'↙':'↗'};
  if(c.end_reason==='cancelled')return{label:'Cancelled',cls:'out',arrow:'↗'};
  return{label:(c.direction==='incoming'?'Incoming':'Outgoing')+
    (c.duration?' · '+callFmtDur(c.duration):''),
    cls:c.direction==='incoming'?'in':'out',arrow:c.direction==='incoming'?'↙':'↗'};}
async function renderCalls(v){
  v.innerHTML='<div class="calls-head-note">Loading calls…</div>';
  let calls=[];
  try{if(isOnline()){const d=await api('/api/calls');calls=d.calls||[];
      callHistoryCache=calls;cacheSet('calls',stripMedia(calls));}
    else calls=cacheGet('calls')||callHistoryCache;
  }catch(e){calls=cacheGet('calls')||callHistoryCache;}
  const rows=calls.map((c,i)=>{
    const name=c.is_group?(c.title||'Group call'):(c.profile?c.profile.display_name:'MuChat user');
    const avatar=c.profile?c.profile.avatar_url:'';
    const st=callStatusLabel(c);
    const people=c.is_group?' · '+((c.participants||[]).map(x=>x.profile?x.profile.display_name:'').filter(Boolean).join(', ')):'';
    return `<button class="row call-row" data-call-back="${i}">${avatarHTML(avatar,name)}
      <span class="mid"><span class="name ${st.cls==='missed'?'missed-name':''}">${esc(name)}</span>
      <span class="last" style="display:block"><span class="call-dir ${st.cls}">${st.arrow}</span>${esc(st.label)}${esc(people)} · ${esc(fmtTime(c.started_at))}</span></span>
      <span class="call-type-ic" data-call-type-btn="${c.type}" role="button" aria-label="${c.type==='video'?'Video':'Voice'} call ${esc(name)}">${c.type==='video'?VIDEO_ICON:PHONE_ICON}</span>
    </button>`;}).join('');
  v.innerHTML=`<div class="calls-head-note">Voice and video calls on MuChat — 1-on-1 or group calls with up to ${GROUP_CALL_MAX} people, including people in other countries. Everyone needs data and MuChat open. If MuChat was fully closed, a call shows here as <b>Missed</b>.</div>
    <button class="actionbtn" id="newGroupCallBtn" style="margin:6px 14px;width:calc(100% - 28px)">${PHONE_ICON}New group call (up to ${GROUP_CALL_MAX} people)</button>`
    +(rows||`<div class="empty"><b>No calls yet</b><br>Tap the green call button to call someone, or open a chat and tap the phone/video icon.</div>`)
    +`<button class="call-fab" id="newCallBtn" aria-label="New call">${PHONE_ICON}</button>`;
  v.querySelectorAll('[data-call-back]').forEach(el=>el.onclick=e=>{
    const c=calls[Number(el.dataset.callBack)];if(!c)return;
    const typeBtn=e.target.closest('[data-call-type-btn]');
    const type=typeBtn?typeBtn.dataset.callTypeBtn:c.type;
    if(c.is_group){
      const ids=[...new Set((c.participants||[]).map(x=>x.user_id)
        .filter(x=>!me||x!==me.id))].slice(0,GROUP_CALL_MAX-1);
      if(ids.length)startGroupCall({type,title:c.title||'',
        conversationId:c.conversation_id||null,participantIds:ids});
      else toast('There is nobody else from that group call to call.');
      return;}
    const name=c.profile?c.profile.display_name:'MuChat user';
    const avatar=c.profile?c.profile.avatar_url:'';
    startCallTo(c.other_user_id,name,avatar,type);});
  $('#newCallBtn').onclick=newCallSheet;
  const gb=$('#newGroupCallBtn');if(gb)gb.onclick=()=>groupCallPicker({});}
async function newCallSheet(){
  if(!requireOnline('make a call'))return;
  sheet(`<h2>New call</h2>
    <p class="note" style="margin-bottom:10px">Choose from your contacts, then tap voice or video.</p>
    <button class="actionbtn" id="ncGroupCall">${PHONE_ICON}New group call (up to ${GROUP_CALL_MAX} people)</button>
    <div class="searchbar" style="margin:0 0 8px">${SEARCH_ICON}<input id="ncCallQ" placeholder="Search your contacts"></div>
    <div id="ncCallResults"><p class="note">Loading…</p></div>`);
  const out=$('#ncCallResults'),q=$('#ncCallQ');
  $('#ncGroupCall').onclick=()=>groupCallPicker({});
  let allPeople=null;
  const run=async()=>{try{
      if(!allPeople)allPeople=ownContactPeople(await loadOwnContacts());
      const users=filterOwnPeople(allPeople,q.value);
      out.innerHTML=users.length?users.map((u,i)=>`<div class="newcall-row">${avatarHTML(u.avatar_url,u.display_name,u.online)}
        <span class="mid"><span class="name">${esc(u.display_name)}</span>
        <span class="sub" style="display:block">${esc(u.about||('@'+u.username))}${u.online?' · online':''}</span></span>
        <button class="nc-call-ic" data-nc-voice="${i}" aria-label="Voice call ${esc(u.display_name)}">${PHONE_ICON}</button>
        <button class="nc-call-ic" data-nc-video="${i}" aria-label="Video call ${esc(u.display_name)}">${VIDEO_ICON}</button>
      </div>`).join('')
        :(allPeople.length?'<p class="note">No contact found.</p>':noContactsHTML('ncCallAddContact'));
      bindAddContactButton('ncCallAddContact');
      out.querySelectorAll('[data-nc-voice]').forEach(b=>b.onclick=()=>{
        const u=users[Number(b.dataset.ncVoice)];
        startCallTo(u.id,u.display_name,u.avatar_url,'voice');});
      out.querySelectorAll('[data-nc-video]').forEach(b=>b.onclick=()=>{
        const u=users[Number(b.dataset.ncVideo)];
        startCallTo(u.id,u.display_name,u.avatar_url,'video');});
    }catch(e){out.innerHTML='<p class="note">'+esc(e.message)+'</p>';}};
  q.oninput=run;run();}


/* ---------- boot: sign in once, stay signed in ---------- */
/* Fresh install / deleted app / Google link with no saved session:
sign-in to the old account is the first screen, always. A saved token
is validated with the server before entering; offline, a saved profile
restores the clean app shell. 401 or a failed profile load shows
sign-in, never a broken app. After old-account sign-in, profile,
contacts, chats, status and call history load back from the server,
and this phone stays signed in unless Sign out. */
(async()=>{
  /* ?login=1 / ?fresh=1 already signed this browser out above, so boot
  lands on manual old-account sign-in; normal link auto-opens chats. */
  if(FORCE_MANUAL_LOGIN||!token){showAuth();return;}
  if(!isOnline()){
    if(me&&me.id){enterApp();return;}
    showAuth();updateNetUI();return;}
  updateNetUI();
  try{const d=await api('/api/me');
    if(!d.profile||!d.profile.id)throw new Error('no profile');
    me=d.profile;
    if(me.theme&&!storedGet(THEME_KEY))applyTheme(me.theme);
    saveSession();ensureE2E();enterApp();
  }catch(e){
    if(e.status===401){/* api() already cleared session + showed sign-in */return;}
    if((e.network||e.offline||!isOnline())&&me&&me.id){enterApp();return;}
    showAuth('Please sign in to your old MuChat account.');}
})();
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return;
  if(navigator.onLine===false){setNetState('offline');return;}
  if(token&&me&&isOnline())refresh(false);});
applyTheme(themeChoice,false);updateNetUI();
/* SIGNUP_ENTER v39: app.js is ready now. If the person already tapped
Create account / Sign in while this file was still loading (the inline
guard in index.html held the tap instead of letting the form reload
the page back to sign-in), run that tap now in the mode they chose,
with everything they typed still in the fields. */
try{window.__muchatAppReady=true;
  if(window.__muchatPendingAuthSubmit&&!token){
    window.__muchatPendingAuthSubmit=false;
    setAuthMode(!!window.__muchatPendingSignup);
    const f=$('#authForm');
    if(f&&f.requestSubmit)f.requestSubmit();
    else if(f)f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));}
}catch(e){}

/* ---------- MUBOT_MEDIA v34: pictures + voice notes to Mubot ----------
Like Muse on WhatsApp: attach/camera a picture (any size, compressed
on the phone, preview + optional caption) or record a voice note
(timer + playback bubble). Picture reply uses honest client-side
analysis only (size, main colours, brightness; writing read only
when the phone's TextDetector OCR is available). Voice is turned to
writing only when the phone's speech recognition is available. */
/* ---------- MUBOT v33: smart built-in AI assistant ----------
MuChat's own AI, like Meta AI in WhatsApp. The Mubot button sits
directly above the green + new-chat button on the Chats home. Mubot
is NOT a contact: opening it adds nobody to contacts and creates no
chat. It is a built-in assistant (no API key, no cost, works from
the app itself): MuChat help, assignment mode (step-by-step maths
working, science/English/history basics, essay outlines, practice
questions, summaries), captions/messages, business ideas, simple
translations, date/time and jokes. Honest limit, stated in the UI:
needs an internet connection to reply (v36 gate), built-in brain
with no live browsing, so no real-time news/weather/prices, and it
cannot guarantee every question — always check important answers.
History is saved on this phone per account only. */
const MUBOT_ICON='<img class="mu-ava-img" src="/assets/mubot-avatar.jpg?v=33" alt="Mubot">';
const MUBOT_CHIPS=['📚 Help my assignment','🖼️ Send a picture','🎤 Send voice note','🧠 Quiz me on photosynthesis','🃏 Flashcards on demand and supply','✍️ Write a caption','🏷️ Hashtags for my business','💻 Python for loop example','✏️ Correct this sentence: he don\u2019t likes rice','🗓️ Make a study timetable','📄 Help me write my CV','💡 Business ideas','📱 Help me use MuChat'];
let mubotHistory=null,mubotBusy=false,mubotJokeIdx=0;
let mubotPendingImage=null,mubotRec=null;
function mubotKey(){return 'chatapp_mubot_'+(me&&me.id?me.id:'guest');}
function mubotLoad(){
  if(mubotHistory)return mubotHistory;
  try{const raw=localStorage.getItem(mubotKey());
    mubotHistory=raw?JSON.parse(raw):[];}catch(e){mubotHistory=[];}
  if(!Array.isArray(mubotHistory))mubotHistory=[];
  if(!mubotHistory.length)mubotHistory=[{role:'bot',ts:Date.now(),
    text:'Hello'+(me&&me.display_name?' '+String(me.display_name).split(' ')[0]:'')+'! I am Mubot 🤖, MuChat\u2019s smart AI assistant.\n\nI am smarter now — I remember our conversation, so you can say “explain more”, “give example”, “shorter”, “continue” or “quiz me on it”.\n\nI can help you:\n📚 Assignments: maths, English, science, history, geography, computer, business, economics\n🧠 Quiz, flashcards and study timetables\n✍️ Essays, letters, speeches, debates, grammar correction, captions and hashtags\n💻 Coding: HTML, CSS, JavaScript, Python\n💰 Budgeting, business/marketing, CV and interview help\n🌍 Translate phrases (Igbo, Yoruba, Hausa, French, Spanish)\n🖼️ Pictures (tap 📎 or 📷) and 🎤 voice notes\n\n📶 I reply only when your data/internet is on — turn on data for Mubot to reply. My brain is built into MuChat and I do not live-browse, so for news, weather or prices please check online.'}];
  return mubotHistory;}
function mubotSave(){
  /* Per-account history on this phone only. Pictures/voice notes are
  compressed small; if storage fills, oldest media messages drop
  first so saving never breaks the chat. */
  let list=(mubotHistory||[]).slice(-80);
  for(let guard=0;guard<90;guard++){
    try{const raw=JSON.stringify(list);
      if(raw.length>3800000&&list.length>1){
        const idx=list.findIndex(m=>m&&(m.image||m.audio));
        list.splice(idx>=0?idx:0,1);continue;}
      localStorage.setItem(mubotKey(),raw);
      mubotHistory=list;return;}
    catch(e){
      if(list.length<=1)return;
      const idx=list.findIndex(m=>m&&(m.image||m.audio));
      list.splice(idx>=0?idx:0,1);}}}
function mubotFmtDur(sec){
  sec=Math.max(0,Math.round(Number(sec)||0));
  return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
function mubotBubble(m,i){
  if(m.role!=='me')
    return `<div class="mu-row"><span class="mu-mini">${MUBOT_ICON}</span><div class="mu-bubble">${esc(m.text||'')}<button type="button" class="mu-copy" data-mu-copy="${i}">Copy</button></div></div>`;
  if(m.kind==='image'&&typeof m.image==='string'&&m.image.startsWith('data:image/')){
    const meta=m.meta||{};
    const metaText=[meta.w&&meta.h?meta.w+' × '+meta.h:'',
      meta.colors&&meta.colors.length?'Main colours: '+meta.colors.join(', '):'']
      .filter(Boolean).join(' · ');
    return `<div class="mu-row me"><div class="mu-bubble mu-media"><img class="mu-img" src="${esc(m.image)}" alt="Picture sent to Mubot">${m.caption?`<div class="mu-caption">${esc(m.caption)}</div>`:''}${metaText?`<div class="mu-media-meta">${esc(metaText)}</div>`:''}${m.queued?'<div class="mu-media-meta">⏳ Queued — turn on data/internet for Mubot to reply</div>':''}</div></div>`;}
  if(m.kind==='voice'&&typeof m.audio==='string'&&m.audio.startsWith('data:audio/')){
    return `<div class="mu-row me"><div class="mu-bubble"><div class="mu-voice"><span class="mu-voice-ava">${MUBOT_ICON}</span><div class="mu-voice-main"><audio controls preload="metadata" src="${esc(m.audio)}"></audio><div class="mu-voice-label">🎤 Voice note · ${mubotFmtDur(m.duration)}</div></div></div>${m.transcript?`<div class="mu-transcript">“${esc(m.transcript)}”</div>`:''}${m.queued?'<div class="mu-media-meta">⏳ Queued — turn on data/internet for Mubot to reply</div>':''}</div></div>`;}
  return `<div class="mu-row me"><div class="mu-bubble">${esc(m.text||'')}${m.queued?'<div class="mu-media-meta">⏳ Queued — turn on data/internet for Mubot to reply</div>':''}</div></div>`;}
function mubotRender(){
  const box=$('#muMsgs');if(!box)return;
  box.innerHTML=mubotLoad().map((m,i)=>mubotBubble(m,i)).join('');
  box.querySelectorAll('[data-mu-copy]').forEach(b=>b.onclick=()=>{
    const m=mubotHistory[+b.dataset.muCopy];if(!m)return;
    const done=()=>toast('Copied. Paste it anywhere.');
    if(navigator.clipboard&&navigator.clipboard.writeText)
      navigator.clipboard.writeText(m.text).then(done).catch(()=>toast('Copy did not work on this phone.'));
    else toast('Copy did not work on this phone.');});
  box.scrollTop=box.scrollHeight;}
function openMubot(){
  const scr=$('#mubotScreen');if(!scr)return;
  mubotHistory=null;mubotLoad();
  scr.classList.remove('hidden');
  document.body.classList.add('mubot-open');
  const chips=$('#muChips');
  if(chips&&!chips.innerHTML)chips.innerHTML=MUBOT_CHIPS.map(c=>
    `<button type="button" class="mu-chip">${esc(c)}</button>`).join('');
  if(chips)chips.querySelectorAll('.mu-chip').forEach(b=>
    b.onclick=()=>{
      const label=b.textContent;
      if(label.includes('Send a picture')){const f=$('#muImgFile');if(f)f.click();return;}
      if(label.includes('Send voice note')){mubotToggleVoice();return;}
      mubotSend(label.replace(/^[^A-Za-z]+/,'').trim());});
  mubotRender();mubotQueueNotice();mubotProcessQueue();
  const inp=$('#muInput');if(inp&&window.innerWidth>=900)inp.focus();}
function closeMubot(){
  if(typeof mubotStopVoice==='function')mubotStopVoice(true);
  const scr=$('#mubotScreen');if(scr)scr.classList.add('hidden');
  document.body.classList.remove('mubot-open');}
function mubotExchange(userMsg){
  /* MUBOT_SMARTER internet gate: the message is saved queued and
  Mubot replies ONLY after navigator.onLine + server ping succeed.
  Offline viewing of history stays allowed; chatting waits for data. */
  userMsg.queued=true;
  mubotLoad().push(userMsg);mubotSave();mubotRender();mubotQueueNotice();
  if(!mubotDeviceOnline())
    toast('Turn on data/internet for Mubot to reply. Your message is queued.');
  mubotProcessQueue();}
function mubotSend(preset){
  const inp=$('#muInput');
  const text=String(preset!=null?preset:(inp?inp.value:'')).trim();
  /* A previewed picture sends with the typed caption/question. */
  if(preset==null&&mubotPendingImage){
    const pending=mubotPendingImage;
    mubotClearPreview();
    if(inp){inp.value='';inp.style.height='auto';}
    mubotExchange({role:'me',kind:'image',image:pending.dataUrl,
      caption:text,text,meta:pending.meta,ts:Date.now()});
    return;}
  if(!text)return;
  if(inp){inp.value='';inp.style.height='auto';}
  mubotExchange({role:'me',text,ts:Date.now()});}
/* ---- Mubot pictures: any size, preview, honest basic analysis ---- */
function mubotColorName(r,g,b){
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/510;
  if(mx<38)return 'black';
  if(mn>218)return 'white';
  if(mx-mn<24)return l<0.32?'dark grey':l>0.72?'light grey':'grey';
  let h;
  if(mx===r)h=((g-b)/(mx-mn))*60;
  else if(mx===g)h=120+((b-r)/(mx-mn))*60;
  else h=240+((r-g)/(mx-mn))*60;
  if(h<0)h+=360;
  if(h<15||h>=345)return l<0.3?'dark red':'red';
  if(h<45)return l<0.32?'brown':'orange';
  if(h<70)return 'yellow';
  if(h<165)return l<0.3?'dark green':'green';
  if(h<200)return 'teal';
  if(h<260)return l<0.32?'dark blue':'blue';
  if(h<315)return 'purple';
  return 'pink';}
function mubotAnalyzePixels(data,w,h){
  /* Pure helper (also unit-tested): dominant colour names + brightness
  from RGBA pixels. No pretending to recognise objects or people. */
  const counts={};let bright=0,n=0;
  const step=Math.max(1,Math.floor((w*h)/4096));
  for(let p=0;p<w*h;p+=step){
    const i=p*4,r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
    if(a!==undefined&&a<16)continue;
    const name=mubotColorName(r,g,b);
    counts[name]=(counts[name]||0)+1;
    bright+=(0.2126*r+0.7152*g+0.0722*b)/255;n++;}
  const colors=Object.entries(counts).sort((a,b)=>b[1]-a[1])
    .slice(0,3).filter(([,c])=>n&&c/n>=0.06).map(([name])=>name);
  const brightness=n?Math.round((bright/n)*100):0;
  return{colors,brightness,
    brightnessLabel:brightness<28?'dark':brightness>68?'bright':'medium brightness'};}
async function mubotPreparePicture(file){
  if(!looksLikePicture(file))
    throw new Error('That file is not a picture. Choose a photo or screenshot.');
  let src;
  try{src=await decodePicture(file);}
  catch(e){throw new Error('This phone could not open that picture. If it is a special camera format, open it in your gallery, take a screenshot, and choose the screenshot.');}
  const{w:sw,h:sh}=pictureSize(src);
  if(!sw||!sh){if(src.close)try{src.close();}catch(e){}
    throw new Error('This phone could not open that picture. Please try a screenshot of it.');}
  /* Basic analysis on a small sample canvas. */
  let analysis={colors:[],brightness:0,brightnessLabel:'medium brightness'};
  try{
    const sc=document.createElement('canvas');
    const sScale=Math.min(1,96/Math.max(sw,sh));
    sc.width=Math.max(1,Math.round(sw*sScale));
    sc.height=Math.max(1,Math.round(sh*sScale));
    const sx=sc.getContext('2d',{willReadFrequently:true});
    sx.fillStyle='#ffffff';sx.fillRect(0,0,sc.width,sc.height);
    sx.drawImage(src,0,0,sc.width,sc.height);
    const px=sx.getImageData(0,0,sc.width,sc.height);
    analysis=mubotAnalyzePixels(px.data,sc.width,sc.height);
  }catch(e){}
  /* Writing in the picture: only when this phone offers OCR. */
  let ocr='';
  try{
    if('TextDetector' in window){
      const found=await new window.TextDetector().detect(src);
      ocr=(found||[]).map(t=>t&&t.rawValue?t.rawValue:'')
        .join('\n').trim().slice(0,2000);}
  }catch(e){ocr='';}
  /* Compress any size down for history storage; never refuse for size. */
  const maxDim=1280,scale=Math.min(1,maxDim/Math.max(sw,sh));
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(sw*scale));
  c.height=Math.max(1,Math.round(sh*scale));
  const x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,c.width,c.height);
  x.drawImage(src,0,0,c.width,c.height);
  if(src.close)try{src.close();}catch(e){}
  const dataUrl=canvasToJpegDataUrl(c,520000);
  const meta={w:sw,h:sh,colors:analysis.colors,
    brightness:analysis.brightness,
    brightnessLabel:analysis.brightnessLabel,ocr,
    orientation:sw>sh*1.08?'landscape (wide)':sh>sw*1.08?'portrait (tall)':'square'};
  return{dataUrl,meta,name:file.name||'Picture'};}
function mubotPictureReply(meta,caption){
  const m=meta||{},cap=String(caption||'').trim();
  const lines=['I received your picture 🖼️ Thank you!','',
    'What I can check on this phone:',
    '• Size: '+(m.w||'?')+' × '+(m.h||'?')+' pixels'+
      (m.orientation?', '+m.orientation:''),
    '• Main colours: '+((m.colors&&m.colors.length)?m.colors.join(', '):'mixed colours'),
    '• Light: '+(m.brightnessLabel||'medium brightness')+
      (typeof m.brightness==='number'?' ('+m.brightness+'%)':'')];
  const ocr=String(m.ocr||'').trim();
  if(ocr){
    lines.push('','✍️ Writing I could read in the picture:','“'+ocr+'”');
  }else{
    lines.push('','Honest limit: I cannot read all the writing in a picture yet on this phone, and I cannot truly recognise people or objects like a human.');}
  const question=cap||(ocr&&/[?]|solve|calculate|explain|assignment|homework/i.test(ocr)?ocr:'');
  if(question&&!/^(what is this|what do you see|describe( this| it)?|look at this|see this)\??$/i.test(question)){
    lines.push('','💡 About your question:','');
    try{lines.push(mubotReply(question));}
    catch(e){lines.push('Type the question in words and I will help step by step.');}
  }else if(/assignment|homework|question|school/i.test(cap+' '+ocr)){
    lines.push('','📚 For assignment help: type the exact question from the picture (subject + question), and I will solve/explain it step by step. A clear, straight, well-lit photo helps any writing reader.');
  }else{
    lines.push('','Tell me what you want about this picture — for example: “Write a caption for this”, “Help my assignment” then type the question, or ask me anything in words.');}
  return lines.join('\n');}
function mubotShowPreview(pending){
  mubotPendingImage=pending;
  const bar=$('#muPreview');if(!bar)return;
  const img=$('#muPreviewImg');if(img)img.src=pending.dataUrl;
  const nm=$('#muPreviewName');if(nm)nm.textContent=pending.name||'Picture ready';
  const mt=$('#muPreviewMeta');
  if(mt)mt.textContent=(pending.meta.w+' × '+pending.meta.h+
    ' · main colours: '+(pending.meta.colors.join(', ')||'mixed')+
    '. Add a caption/question below if you like, then tap send.');
  bar.classList.remove('hidden');bar.hidden=false;
  const inp=$('#muInput');if(inp)inp.placeholder='Caption or question about this picture...';}
function mubotClearPreview(){
  mubotPendingImage=null;
  const bar=$('#muPreview');if(bar){bar.classList.add('hidden');bar.hidden=true;}
  const img=$('#muPreviewImg');if(img)img.removeAttribute('src');
  const inp=$('#muInput');if(inp)inp.placeholder='Ask Mubot, or add a caption...';}
async function mubotPickPicture(file){
  if(!file||mubotBusy)return;
  toast('Preparing your picture for Mubot…');
  try{
    const pending=await mubotPreparePicture(file);
    mubotShowPreview(pending);
    toast('Picture ready. Add a caption if you like, then tap send.');
  }catch(e){toast(e.message||'That picture could not be prepared.');}}
/* ---- Mubot voice notes: record, timer, playback, transcription ---- */
function mubotVoiceReply(transcript,duration){
  const t=String(transcript||'').trim();
  if(t){
    let answer;
    try{answer=mubotReply(t);}catch(e){
      answer='Type that question in words and I will help step by step.';}
    return 'I received your voice note 🎤 ('+mubotFmtDur(duration)+').\n\n'+
      '✍️ I heard: “'+t+'”\n\n'+answer;}
  return 'I received your voice note 🎤 ('+mubotFmtDur(duration)+
    ') and saved it above so you can play it back.\n\n'+
    'Honest limit: this phone could not turn your voice into writing, so I could not answer the words yet. Please type your question below, or try the voice note again in Chrome with microphone permission allowed — I will answer straight away.';}
function mubotRecUI(){
  const bar=$('#muRecBar'),mic=$('#muMic');
  const on=!!mubotRec;
  if(bar){bar.classList.toggle('hidden',!on);bar.hidden=!on;}
  if(mic){mic.classList.toggle('recording',on);
    mic.setAttribute('aria-label',on?'Stop and send voice note to Mubot'
      :'Record a voice note for Mubot');}
  if(on){
    const time=$('#muRecTime');
    if(time)time.textContent=mubotFmtDur((Date.now()-mubotRec.startedAt)/1000);
    const words=$('#muRecWords');
    if(words)words.textContent=mubotRec.transcript
      ?'“'+mubotRec.transcript+'”'
      :(mubotRec.speech?'Recording… speak now, I am writing your words.'
        :'Recording… speak now, then tap Send voice.');}}
function mubotStopVoice(discard){
  if(!mubotRec)return;
  const rec=mubotRec;
  rec.discard=!!discard;
  if(rec.timer)clearInterval(rec.timer);
  if(rec.speech){try{rec.speech.onend=null;rec.speech.stop();}catch(e){}}
  if(rec.recorder&&rec.recorder.state!=='inactive'){
    try{rec.recorder.stop();}catch(e){mubotVoiceDone(rec);}
  }else mubotVoiceDone(rec);}
async function mubotVoiceDone(rec){
  if(mubotRec===rec)mubotRec=null;
  if(rec.timer)clearInterval(rec.timer);
  if(rec.stream)rec.stream.getTracks().forEach(t=>t.stop());
  mubotRecUI();
  if(rec.discard)return;
  const duration=Math.max(0,(Date.now()-rec.startedAt)/1000);
  if(duration<0.6){toast('Voice note too short. Tap the mic and speak a little longer.');return;}
  const blob=new Blob(rec.chunks,
    {type:(rec.recorder&&rec.recorder.mimeType)||'audio/webm'});
  if(!blob.size){toast('That voice note did not record. Please try again.');return;}
  if(blob.size>720000){
    toast('That voice note is too long to save here. Record a shorter one (about 1–2 minutes).');return;}
  let dataUrl;
  try{dataUrl=await fileToDataUrl(blob,720000);}
  catch(e){toast('That voice note could not be saved. Record a shorter one.');return;}
  const transcript=String(rec.transcript||'').trim();
  mubotExchange({role:'me',kind:'voice',audio:dataUrl,
    duration:Math.round(duration*10)/10,transcript,
    text:transcript,ts:Date.now()});}
async function mubotToggleVoice(){
  if(mubotRec){mubotStopVoice(false);return;}
  if(!mubotDeviceOnline()){toast('Turn on data/internet for Mubot to reply.');mubotQueueNotice();return;}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||
     typeof MediaRecorder==='undefined'){
    toast('Voice notes need a phone/browser with a microphone. Please type your question instead.');return;}
  let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true});}
  catch(e){
    toast(e&&e.name==='NotFoundError'
      ?'No microphone was found on this device. Please type your question.'
      :'Microphone permission is needed for a Mubot voice note. Allow the microphone for MuChat in your browser, then tap the mic again.');
    return;}
  const rec={stream,chunks:[],startedAt:Date.now(),transcript:'',
    finalTranscript:'',speech:null,recorder:null,timer:null,discard:false};
  mubotRec=rec;
  try{
    let recorder;
    try{recorder=new MediaRecorder(stream,{audioBitsPerSecond:32000});}
    catch(e){recorder=new MediaRecorder(stream);}
    rec.recorder=recorder;
    recorder.ondataavailable=ev=>{if(ev.data&&ev.data.size)rec.chunks.push(ev.data);};
    recorder.onstop=()=>mubotVoiceDone(rec);
    recorder.start(250);
  }catch(e){
    mubotRec=null;stream.getTracks().forEach(t=>t.stop());mubotRecUI();
    toast('Voice recording could not start on this phone. Please type your question.');return;}
  /* Turn voice into writing when this phone/browser supports it. */
  try{
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(SR){
      const speech=new SR();
      speech.lang=navigator.language||'en-NG';
      speech.interimResults=true;speech.continuous=true;
      speech.onresult=ev=>{
        let interim='';
        for(let i=ev.resultIndex;i<ev.results.length;i++){
          const txt=ev.results[i][0].transcript;
          if(ev.results[i].isFinal)rec.finalTranscript+=txt+' ';
          else interim+=txt;}
        rec.transcript=(rec.finalTranscript+interim).trim();
        mubotRecUI();};
      speech.onerror=()=>{};
      speech.onend=()=>{
        if(mubotRec===rec&&!rec.discard){
          try{speech.start();}catch(e){}}};
      rec.speech=speech;
      speech.start();}
  }catch(e){rec.speech=null;}
  rec.timer=setInterval(()=>{
    mubotRecUI();
    if(Date.now()-rec.startedAt>=120000)mubotStopVoice(false);
  },250);
  mubotRecUI();
  toast('Recording voice note for Mubot… tap Send voice when you finish.');}
/* Safe maths: tokenizer + shunting-yard, never eval(). */
function mubotCalc(expr){
  const src=String(expr).replace(/,/g,'').replace(/×/g,'*').replace(/÷/g,'/')
    .replace(/(\d)\s*x\s*(\d)/gi,'$1*$2').replace(/\^/g,'**');
  if(!/^[\d\s.+\-*/()%\*]+$/.test(src)||!/\d/.test(src))return null;
  const tokens=src.match(/\d+(?:\.\d+)?|\*\*|[+\-*/()%]/g);
  if(!tokens)return null;
  const prec={'+':1,'-':1,'*':2,'/':2,'%':2,'**':3};
  const out=[],ops=[];let prev=null;
  for(const t of tokens){
    if(/^\d/.test(t)){out.push(parseFloat(t));prev='num';}
    else if(t==='('){ops.push(t);prev='(';}
    else if(t===')'){while(ops.length&&ops[ops.length-1]!=='(')out.push(ops.pop());
      if(!ops.length)return null;ops.pop();prev='num';}
    else{
      if((t==='-'||t==='+')&&(prev===null||prev==='('||prev==='op')){
        out.push(0);}
      while(ops.length&&ops[ops.length-1]!=='('&&
        (prec[ops[ops.length-1]]>prec[t]||
         (prec[ops[ops.length-1]]===prec[t]&&t!=='**')))out.push(ops.pop());
      ops.push(t);prev='op';}}
  while(ops.length){const o=ops.pop();if(o==='(')return null;out.push(o);}
  const st=[];
  for(const t of out){
    if(typeof t==='number')st.push(t);
    else{const b=st.pop(),a=st.pop();
      if(a===undefined||b===undefined)return null;
      st.push(t==='+'?a+b:t==='-'?a-b:t==='*'?a*b:t==='/'?(b===0?NaN:a/b)
        :t==='%'?(b===0?NaN:a%b):Math.pow(a,b));}}
  if(st.length!==1||!isFinite(st[0]))return null;
  return Math.round(st[0]*1e10)/1e10;}
function mubotNum(n){
  if(Math.abs(n)>=1000&&Number.isInteger(n))return n.toLocaleString('en-NG');
  return String(n);}
const MUBOT_TOPICS={
  photosynthesis:'Photosynthesis is how green plants make their own food.\n\nStep by step:\n1. The leaf takes in sunlight, water from the roots, and carbon dioxide from the air.\n2. The green part of the leaf (chlorophyll) uses sunlight energy to join water + carbon dioxide.\n3. The plant makes glucose (food/energy) and releases oxygen into the air.\n\nEquation: carbon dioxide + water + sunlight → glucose + oxygen.\n\nWhy it matters: plants feed almost all living things and give us the oxygen we breathe.',
  gravity:'Gravity is the force that pulls objects toward each other. Earth is very big, so its gravity pulls everything toward its centre — that is why things fall down and why we stay on the ground.\n\nKey points:\n• The bigger the mass, the stronger the pull.\n• The Moon\u2019s gravity is weaker, so astronauts bounce there.\n• Gravity keeps the Moon going round Earth and Earth going round the Sun.',
  'water cycle':'The water cycle is how water moves round and round on Earth:\n\n1. Evaporation — the sun heats water in rivers, lakes and seas; it rises as vapour.\n2. Condensation — the vapour cools high up and forms clouds.\n3. Precipitation — water falls back as rain (or snow/hail).\n4. Collection — rain collects in rivers, lakes, seas and underground, and the cycle starts again.',
  electricity:'Electricity is the flow of tiny charged particles called electrons through a wire.\n\nRemember:\n• Voltage (volts) = the push.\n• Current (amps) = how much flows.\n• Resistance (ohms) = what slows the flow.\n• Ohm\u2019s law: Voltage = Current × Resistance (V = I × R).\n\nA complete circuit (battery → wire → bulb → back to battery) is needed for current to flow. If the circuit is broken, the bulb goes off.',
  cell:'A cell is the smallest unit of life — all living things are made of cells.\n\nMain parts:\n• Cell membrane — controls what enters and leaves.\n• Cytoplasm — jelly where reactions happen.\n• Nucleus — the control centre; holds DNA (instructions).\n• Mitochondria — releases energy from food.\n• Plant cells also have a cell wall (support) and chloroplasts (photosynthesis).',
  atom:'An atom is the smallest part of an element that still has its properties.\n\n• Centre (nucleus): protons (+) and neutrons (no charge).\n• Electrons (−) move around the nucleus in shells.\n• Atomic number = number of protons. It decides which element it is.\n• Example: hydrogen has 1 proton; oxygen has 8 protons.',
  fraction:'A fraction is a part of a whole, written like 3/4.\n\n• Top number (numerator) = parts you have: 3.\n• Bottom number (denominator) = equal parts the whole was divided into: 4.\n\nTo add fractions, first make the bottom numbers the same:\n1/2 + 1/4 = 2/4 + 1/4 = 3/4.\n\nAsk me a fraction question, e.g. “calculate 3/4 + 5/6”, and I will show the working.',
  democracy:'Democracy is a system of government where the people choose their leaders through free and fair elections.\n\nFeatures:\n• Regular elections and the right to vote.\n• Freedom of speech, press and association.\n• Rule of law — everybody, including leaders, must obey the law.\n• Separation of powers: legislature makes laws, executive carries them out, judiciary interprets them.\n• Protection of human rights.',
  noun:'A noun is a naming word — it names a person, place, animal or thing.\n\nExamples: Muoneke (person), Lagos (place), dog (animal), phone (thing), happiness (idea).\n\nTypes: common noun (city), proper noun (Abuja — capital letter), abstract noun (love, joy), collective noun (a team, a flock).',
  verb:'A verb is an action or doing word.\n\nExamples: run, eat, write, sing, think, is, are.\n\nIn “She sings well”, sings is the verb.\n\nTenses tell the time: past (sang), present (sings), future (will sing).',
  adjective:'An adjective describes a noun — it tells us more about a person or thing.\n\nExamples: a big house, a beautiful dress, three books, hot food.\n\nIn “The tall boy smiled”, tall is the adjective describing boy.',
  'climate change':'Climate change is the long-term warming of Earth, mainly because human activities release greenhouse gases (like carbon dioxide from burning fuel and cutting trees).\n\nEffects: hotter weather, flooding, drought, rising sea levels.\n\nSolutions: plant trees, use solar energy, reduce waste, use public transport, protect forests.',
  digestion:'Digestion is how the body breaks food into small parts it can use for energy and growth.\n\nJourney of food:\n1. Mouth — teeth chew; saliva starts breaking starch.\n2. Oesophagus — pushes food down.\n3. Stomach — acid and enzymes churn food into liquid.\n4. Small intestine — nutrients pass into the blood.\n5. Large intestine — water is absorbed.\n6. Anus — waste leaves the body.',
  ecosystem:'An ecosystem is all the living things in an area plus their environment (air, water, soil, sunlight) working together.\n\nExample — a pond: fish, frogs, plants, insects (living) + water, sunlight, mud (non-living).\n\nProducers (plants) make food, consumers (animals) eat, decomposers (bacteria, fungi) break down dead matter.',
  algebra:'Algebra uses letters (like x and y) to stand for unknown numbers.\n\nGolden rule: whatever you do to one side of the equation, do the same to the other side.\n\nExample: x + 5 = 12\nSubtract 5 from both sides: x = 12 − 5 = 7.\n\nGive me your equation, e.g. “solve 2x + 3 = 11”, and I will solve it step by step.',
  computer:'A computer is an electronic machine that takes in data (input), processes it, stores it, and gives out information (output).\n\nMain parts:\n• Monitor/screen — shows output.\n• Keyboard and mouse — input.\n• CPU — the brain that processes.\n• Memory (RAM) and storage — hold data.\n\nSoftware is the programs; hardware is the physical parts you can touch.',
  'artificial intelligence':'Artificial Intelligence (AI) is when computers are made to do things that normally need human intelligence — like understanding language, recognising pictures, or answering questions.\n\nExamples: chat assistants like me (Mubot), face unlock, video recommendations.\n\nAI learns from data and patterns. It is powerful, but it can make mistakes, so always check important answers.',
  ai:'Artificial Intelligence (AI) is when computers are made to do things that normally need human intelligence — like understanding language, recognising pictures, or answering questions.\n\nExamples: chat assistants like me (Mubot), face unlock, video recommendations.\n\nAI learns from data and patterns. It is powerful, but it can make mistakes, so always check important answers.',
  evaporation:'Evaporation is when a liquid turns into gas/vapour, usually because of heat. Example: wet clothes dry in the sun because the water evaporates into the air. It is part of the water cycle.',
  magnet:'A magnet attracts iron, steel, nickel and cobalt. It has two poles: north and south. Like poles repel (push away); unlike poles attract (pull together). Magnets are used in compasses, speakers, motors and fridge doors.',
  'solar system':'The solar system is the Sun and everything that goes round it: 8 planets — Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune — plus moons, asteroids and comets.\n\nRemember the order: My Very Excellent Mother Just Served Us Noodles.',
  'independence':'Nigeria gained independence from Britain on 1 October 1960. Dr Nnamdi Azikiwe became Governor-General, and Sir Abubakar Tafawa Balewa was Prime Minister. Nigeria became a republic on 1 October 1963, with Azikiwe as first President.',
  'nigeria':'Nigeria is a West African country, capital Abuja, largest city Lagos. It has 36 states and the FCT, over 200 million people, and many ethnic groups including Hausa, Yoruba and Igbo. Independence Day is 1 October 1960. The currency is the naira (₦).',
  'world war':'There were two world wars. World War I (1914–1918) began after the assassination of Archduke Franz Ferdinand. World War II (1939–1945) began when Germany invaded Poland; it ended in 1945 and led to the creation of the United Nations. Tell me which one and I will explain more.',
  'verb tense':'Verb tenses show time:\n• Present: I go / She goes.\n• Past: I went.\n• Future: I will go.\n• Present continuous (happening now): I am going.\n• Past continuous: I was going.\n• Present perfect: I have gone.\n\nGive me a sentence and I will help you change its tense.'};
const MUBOT_PHRASES={
  'hello':{igbo:'Nnọọ',yoruba:'Bawo ni',hausa:'Sannu',french:'Bonjour',spanish:'Hola'},
  'thank you':{igbo:'Daalụ',yoruba:'E se',hausa:'Na gode',french:'Merci',spanish:'Gracias'},
  'good morning':{igbo:'Ụtụtụ ọma',yoruba:'E kaaro',hausa:'Ina kwana',french:'Bonjour',spanish:'Buenos días'},
  'good night':{igbo:'Ka chi foo',yoruba:'O daaro',hausa:'Sai da safe',french:'Bonne nuit',spanish:'Buenas noches'},
  'how are you':{igbo:'Kedu ka ị mere?',yoruba:'Bawo ni?',hausa:'Lafiya lau?',french:'Comment allez-vous ?',spanish:'¿Cómo estás?'},
  'goodbye':{igbo:'Ka ọ dị',yoruba:'O dabọ',hausa:'Sai an jima',french:'Au revoir',spanish:'Adiós'},
  'please':{igbo:'Biko',yoruba:'Jọwọ',hausa:'Don Allah',french:"S'il vous plaît",spanish:'Por favor'},
  'yes':{igbo:'Ee',yoruba:'Bẹẹni',hausa:'I',french:'Oui',spanish:'Sí'},
  'no':{igbo:'Mba',yoruba:'Rara',hausa:'A\u2019a',french:'Non',spanish:'No'},
  'welcome':{igbo:'Nnọọ',yoruba:'Kaabo',hausa:'Barka da zuwa',french:'Bienvenue',spanish:'Bienvenido'},
  'i love you':{igbo:'A hụrụ m gị n\u2019anya',yoruba:'Mo nifẹ rẹ',hausa:'Ina son ka/ki',french:"Je t'aime",spanish:'Te quiero'},
  'congratulations':{igbo:'Ekele dịrị gị',yoruba:'Ku oriire',hausa:'Barka',french:'Félicitations',spanish:'Felicidades'}};
const MUBOT_JOKES=[
  'Why did the phone go to school? To improve its contacts! 😄',
  'Why did the maths book look sad? It had too many problems. 😄',
  'What do you call a fish with no eyes? A fsh! 😄',
  'Why did the student eat his homework? The teacher said it was a piece of cake! 😄',
  'What room has no doors? A mushroom! 😄',
  'Why did the bicycle fall over? It was two-tired! 😄'];
function mubotTopicAfter(q,words){
  let t=' '+q+' ';
  for(const w of words){
    const re=new RegExp('\\b'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','g');
    t=t.replace(re,' ');}
  return t.replace(/[?.!]+$/,'').replace(/\s+/g,' ').trim();}
/* ---------- MUBOT_SMARTER v36: smarter brain + internet gate ----------
Conversation context (explain more / example / shorter / continue /
quiz me on it), intent + subject detection, a much bigger built-in
knowledge base (maths, English, science, history, geography,
computer, business, economics), step-by-step word-problem solvers,
essay/letter/speech/debate writing, grammar correction, vocabulary,
coding help (HTML/CSS/JavaScript/Python), marketing/captions/
hashtags, money budgeting, general health information (safe, with
red-flag advice), relationship advice, Nigerian context, more
translation phrases, summarize/key points, quiz + flashcards,
study timetables, CV/interview help, and a structured clarifying
fallback instead of a generic one.
INTERNET GATE (Muoneke's rule): Mubot replies ONLY when data is on.
Before any text/picture/voice reply the app checks navigator.onLine
and pings the MuChat server (/api/ping). Offline, the message is
kept queued in the Mubot history with a plain "Turn on
data/internet for Mubot to reply" notice and is NOT answered until
the connection returns, then queued messages are answered in order.
Viewing chats and Mubot history offline is still allowed.
Honest wording: Mubot needs an internet connection to reply; its
brain is built into MuChat and it does not live-browse the web, so
no real-time news/weather/prices, and it cannot guarantee every
question — check important answers. */
let mubotCtx={topic:'',subject:'',lastQ:'',lastA:'',mode:'',quizAnswers:'',
  quizAwait:null,flashTopic:''};
let mubotQueueTimer=null,mubotProcessing=false;
const MUBOT_OFFLINE_MSG='Turn on data/internet for Mubot to reply. 📶\n\nYour message is saved here and queued — Mubot will answer it as soon as your internet connection is back. You can still read your chats and Mubot history while data is off.';
function mubotDeviceOnline(){
  return navigator.onLine!==false&&
    (typeof isOnline!=='function'||isOnline());}
async function mubotPing(){
  if(!mubotDeviceOnline())return false;
  try{
    const ctrl=('AbortController' in window)?new AbortController():null;
    const timer=ctrl?setTimeout(()=>ctrl.abort(),6000):null;
    const r=await fetch('/api/ping?t='+Date.now(),
      {method:'GET',cache:'no-store',
       signal:ctrl?ctrl.signal:undefined});
    if(timer)clearTimeout(timer);
    if(!r||!r.ok)return false;
    const d=await r.json().catch(()=>null);
    return !!(d&&d.ok);
  }catch(e){return false;}}
function mubotQueuedList(){
  return mubotLoad().filter(m=>m&&m.role==='me'&&m.queued);}
function mubotQueueNotice(){
  const note=document.querySelector('.mu-note');
  if(note)note.textContent=mubotQueuedList().length
    ?'📶 Turn on data/internet for Mubot to reply — '+
      mubotQueuedList().length+' message(s) queued, will be answered when you are back online.'
    :'Mubot needs an internet connection to reply. Send text, pictures or voice notes — built-in brain, no live browsing; it can make mistakes, check important answers.';}
async function mubotProcessQueue(){
  if(mubotProcessing)return;
  if(!mubotQueuedList().length){mubotQueueNotice();return;}
  mubotProcessing=true;
  try{
    while(mubotQueuedList().length){
      const online=await mubotPing();
      if(!online){
        mubotQueueNotice();
        if(!mubotQueueTimer)mubotQueueTimer=setInterval(()=>{
          if(!mubotQueuedList().length){
            clearInterval(mubotQueueTimer);mubotQueueTimer=null;return;}
          mubotProcessQueue();},5000);
        return;}
      if(mubotQueueTimer){clearInterval(mubotQueueTimer);mubotQueueTimer=null;}
      const msg=mubotQueuedList()[0];
      mubotBusy=true;mubotRender();
      const box=$('#muMsgs');
      if(box){box.insertAdjacentHTML('beforeend',
        `<div class="mu-row" id="muTyping"><span class="mu-mini">${MUBOT_ICON}</span><div class="mu-bubble mu-typing"><i></i><i></i><i></i></div></div>`);
        box.scrollTop=box.scrollHeight;}
      let reply;
      try{
        if(msg.kind==='image')reply=mubotPictureReply(msg.meta,msg.caption||msg.text||'');
        else if(msg.kind==='voice')reply=mubotVoiceReply(msg.transcript||'',msg.duration||0);
        else reply=mubotReply(msg.text||'');
      }catch(e){
        reply='Sorry, I could not work that one out. Try asking it another way, or tap “Help my assignment” and tell me the subject and question.';}
      const len=String(reply||'').length;
      await new Promise(r=>setTimeout(r,650+Math.min(900,len*2)));
      delete msg.queued;
      mubotLoad().push({role:'bot',text:reply,ts:Date.now()});
      mubotSave();mubotBusy=false;mubotRender();mubotQueueNotice();
    }
  }finally{mubotProcessing=false;mubotBusy=false;mubotQueueNotice();}}
/* More translation phrases (v36) */
Object.assign(MUBOT_PHRASES,{
  'good afternoon':{igbo:'Ehihie ọma',yoruba:'E kaasan',hausa:'Ina wuni',french:'Bonjour',spanish:'Buenas tardes'},
  'how much':{igbo:'Ego ole?',yoruba:'Elo ni?',hausa:'Nawa ne?',french:'Combien ?',spanish:'¿Cuánto cuesta?'},
  'where is':{igbo:'Ebee ka ọ dị?',yoruba:'Nibo ni?',hausa:'Ina ne?',french:'Où est ?',spanish:'¿Dónde está?'},
  'i need help':{igbo:'Achọrọ m enyemaka',yoruba:'Mo nilo iranlọwọ',hausa:'Ina bukatar taimako',french:"J'ai besoin d'aide",spanish:'Necesito ayuda'},
  'thank you very much':{igbo:'Daalụ nke ukwuu',yoruba:'E se pupọ',hausa:'Na gode sosai',french:'Merci beaucoup',spanish:'Muchas gracias'},
  'happy birthday':{igbo:'Ekele ụbọchị ọmụmụ',yoruba:'Ku ọjọ ibi',hausa:'Barka da ranar haihuwa',french:'Joyeux anniversaire',spanish:'Feliz cumpleaños'},
  'god bless you':{igbo:'Chineke gọzie gị',yoruba:'Ọlọrun a bukun fun ọ',hausa:'Allah ya albarkace ka',french:'Que Dieu vous bénisse',spanish:'Dios te bendiga'},
  'see you tomorrow':{igbo:'Ka anyị hụ echi',yoruba:'A o ri ọla',hausa:'Sai gobe',french:'À demain',spanish:'Hasta mañana'},
  'i am fine':{igbo:'Ọ dị m mma',yoruba:'Mo wa daadaa',hausa:'Lafiya lau',french:'Je vais bien',spanish:'Estoy bien'},
  'what is your name':{igbo:'Gịnị bụ aha gị?',yoruba:'Kini orukọ rẹ?',hausa:'Menene sunanka?',french:'Comment vous appelez-vous ?',spanish:'¿Cómo te llamas?'},
  'come here':{igbo:'Bịa ebe a',yoruba:'Wa sihin',hausa:'Zo nan',french:'Viens ici',spanish:'Ven aquí'},
  'sit down':{igbo:'Nọdụ ala',yoruba:'Joko',hausa:'Zauna',french:'Assieds-toi',spanish:'Siéntate'},
  'water':{igbo:'Mmiri',yoruba:'Omi',hausa:'Ruwa',french:'Eau',spanish:'Agua'},
  'food':{igbo:'Nri',yoruba:'Ounje',hausa:'Abinci',french:'Nourriture',spanish:'Comida'},
  'money':{igbo:'Ego',yoruba:'Owo',hausa:'Kudi',french:'Argent',spanish:'Dinero'},
  'school':{igbo:'Ụlọ akwụkwọ',yoruba:'Ile-iwe',hausa:'Makaranta',french:'École',spanish:'Escuela'},
  'friend':{igbo:'Enyi',yoruba:'Ọrẹ',hausa:'Aboki',french:'Ami',spanish:'Amigo'},
  'family':{igbo:'Ezinụlọ',yoruba:'Idile',hausa:'Iyali',french:'Famille',spanish:'Familia'},
  'i dont understand':{igbo:'Aghọtaghị m',yoruba:'Ko ye mi',hausa:'Ban gane ba',french:'Je ne comprends pas',spanish:'No entiendo'},
  'speak slowly':{igbo:'Kwuo nwayọọ',yoruba:'Sọro diẹdiẹ',hausa:'Yi magana a hankali',french:'Parlez lentement',spanish:'Habla despacio'}});
/* Bigger knowledge base: subject, answer, example, exam tip */
const MUBOT_KNOW={
 'pythagoras':{s:'Mathematics',a:'Pythagoras theorem: in a right-angled triangle, a² + b² = c², where c is the hypotenuse (longest side, opposite the right angle).',e:'Sides 3 cm and 4 cm: c² = 3² + 4² = 9 + 16 = 25, so c = 5 cm.',t:'Always identify the hypotenuse first — it is the longest side.'},
 'quadratic equation':{s:'Mathematics',a:'A quadratic equation looks like ax² + bx + c = 0. Solve by factorising, completing the square, or the quadratic formula: x = [−b ± √(b² − 4ac)] ÷ 2a.',e:'x² − 5x + 6 = 0 → (x − 2)(x − 3) = 0 → x = 2 or x = 3. Type “solve x^2 - 5x + 6 = 0” and I will work it.',t:'Check your roots by substituting back into the equation.'},
 'simultaneous equation':{s:'Mathematics',a:'Simultaneous equations are two equations with the same two unknowns (x and y). Solve by elimination (add/subtract to remove one unknown) or substitution.',e:'x + y = 10 and x − y = 4. Add: 2x = 14, x = 7. Then y = 3.',t:'Type both equations and I will solve them step by step.'},
 'probability':{s:'Mathematics',a:'Probability = number of favourable outcomes ÷ total possible outcomes. It is always between 0 (impossible) and 1 (certain).',e:'A fair die: P(rolling 6) = 1/6. P(even) = 3/6 = 1/2.',t:'List all outcomes first; that prevents most mistakes.'},
 'mean median mode':{s:'Mathematics',a:'Mean = sum of values ÷ how many values. Median = middle value when arranged in order. Mode = most frequent value.',e:'2, 4, 4, 6, 9: mean = 25 ÷ 5 = 5; median = 4; mode = 4.',t:'Always arrange numbers in order before finding the median.'},
 'simple interest':{s:'Mathematics',a:'Simple Interest: I = (P × R × T) ÷ 100. P = principal (money borrowed/saved), R = rate % per year, T = time in years. Amount = P + I.',e:'₦50,000 at 10% for 2 years: I = 50,000 × 10 × 2 ÷ 100 = ₦10,000.',t:'Convert months to years (6 months = 0.5 year).'},
 'compound interest':{s:'Mathematics',a:'Compound interest earns interest on interest: Amount = P(1 + R/100)^T.',e:'₦10,000 at 10% for 2 years: 10,000 × 1.1² = ₦12,100.',t:'Compound grows faster than simple interest over time.'},
 'ratio':{s:'Mathematics',a:'A ratio compares quantities, e.g. 2:3. To share in a ratio, add the parts, divide the total by the sum, then multiply by each part.',e:'Share ₦500 in ratio 2:3 → total parts 5, one part = ₦100, shares ₦200 and ₦300.',t:'Simplify ratios like fractions: 6:9 = 2:3.'},
 'indices':{s:'Mathematics',a:'Indices (powers): a^m × a^n = a^(m+n); a^m ÷ a^n = a^(m−n); (a^m)^n = a^(mn); a^0 = 1; a^−n = 1/a^n.',e:'2³ × 2² = 2⁵ = 32.',t:'Same base first — the laws only work with the same base.'},
 'logarithm':{s:'Mathematics',a:'A logarithm asks: “what power gives this number?” If 10² = 100, then log₁₀100 = 2. Laws: log(ab)=log a+log b; log(a/b)=log a−log b; log(a^n)=n log a.',e:'log₁₀1000 = 3 because 10³ = 1000.',t:'Log is the opposite (inverse) of power.'},
 'trigonometry':{s:'Mathematics',a:'Trigonometry in a right triangle: sin θ = Opposite/Hypotenuse; cos θ = Adjacent/Hypotenuse; tan θ = Opposite/Adjacent. Remember SOH-CAH-TOA.',e:'Hypotenuse 10, opposite 6: sin θ = 6/10 = 0.6.',t:'Label O, A, H from the angle you are given.'},
 'area of a circle':{s:'Mathematics',a:'Area of a circle = πr². Circumference = 2πr. r is the radius (half the diameter); π ≈ 3.142 or 22/7.',e:'r = 7 cm: area = 22/7 × 49 = 154 cm².',t:'If given diameter, halve it first to get radius.'},
 'lcm and hcf':{s:'Mathematics',a:'LCM = lowest common multiple (smallest number both divide into). HCF = highest common factor (largest number dividing both). Use prime factorisation.',e:'12 = 2²×3; 18 = 2×3². HCF = 2×3 = 6. LCM = 2²×3² = 36.',t:'HCF takes lowest powers; LCM takes highest powers.'},
 'prime number':{s:'Mathematics',a:'A prime number has exactly two factors: 1 and itself. Primes: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29… 1 is not prime; 2 is the only even prime.',e:'7 is prime (1×7 only). 9 is not (1, 3, 9).',t:'Check divisibility by 2, 3, 5, 7 first.'},
 'sets':{s:'Mathematics',a:'A set is a collection of distinct objects. ∩ means intersection (common to both), ∪ means union (everything in either), ⊂ means subset, ∅ is the empty set.',e:'A={1,2,3}, B={2,3,4}: A∩B={2,3}; A∪B={1,2,3,4}.',t:'Venn diagrams make set questions easy — draw them.'},
 'arithmetic progression':{s:'Mathematics',a:'Arithmetic progression (AP): each term adds a constant difference d. nth term = a + (n−1)d. Sum of n terms = n/2 × (2a + (n−1)d).',e:'2, 5, 8, 11… a=2, d=3. 10th term = 2 + 9×3 = 29.',t:'Find d by subtracting consecutive terms.'},
 'speed distance time':{s:'Mathematics/Physics',a:'Speed = Distance ÷ Time. Distance = Speed × Time. Time = Distance ÷ Speed.',e:'120 km in 2 hours: speed = 120 ÷ 2 = 60 km/h.',t:'Keep units consistent: km with hours, metres with seconds.'},
 'parts of speech':{s:'English',a:'The 8 parts of speech: noun (name), pronoun (he/she/it), verb (action), adjective (describes noun), adverb (describes verb), preposition (in/on/under), conjunction (and/but), interjection (wow!).',e:'“The tall boy ran quickly” — boy=noun, tall=adjective, ran=verb, quickly=adverb.',t:'Ask: what job is this word doing in the sentence?'},
 'figures of speech':{s:'English/Literature',a:'Simile compares with like/as (“brave as a lion”). Metaphor says one thing IS another (“time is money”). Personification gives human qualities to things (“the wind whispered”). Hyperbole exaggerates (“I waited forever”). Alliteration repeats starting sounds (“big black bag”).',e:'“Her smile was sunshine” = metaphor.',t:'Look for like/as first — that signals a simile.'},
 'active and passive voice':{s:'English',a:'Active: subject does the action (“The boy kicked the ball”). Passive: subject receives it (“The ball was kicked by the boy”). To change: object becomes subject + be-verb + past participle + by + old subject.',e:'Active: “Mama cooked rice.” Passive: “Rice was cooked by Mama.”',t:'Passive always has a form of “be” + past participle.'},
 'direct and indirect speech':{s:'English',a:'Direct speech quotes exact words: She said, “I am happy.” Indirect reports it: She said that she was happy. Pronouns and tenses usually shift back (am→was, will→would, today→that day).',e:'“I will come tomorrow,” he said → He said he would come the next day.',t:'Remove quotation marks and adjust pronoun + tense.'},
 'concord':{s:'English',a:'Concord (subject–verb agreement): singular subject takes singular verb (He goes), plural takes plural (They go). “Each/everybody” is singular. With “either…or”, the verb agrees with the nearer subject.',e:'“The list of names is ready” (list = singular).',t:'Find the true subject; ignore words between it and the verb.'},
 'comprehension':{s:'English',a:'For comprehension: read questions first, skim the passage, then read carefully and underline answers. Answer in your own words unless asked to quote. Vocabulary questions: use context clues around the word.',e:'If asked “why did he leave?”, find the sentence giving the reason and restate it.',t:'Never copy a whole paragraph — pick the exact point.'},
 'osmosis':{s:'Biology',a:'Osmosis is movement of water molecules from a dilute solution (more water) to a concentrated solution (less water) through a partially permeable membrane.',e:'Plant roots absorb water from soil by osmosis; a raisin swells in water.',t:'Osmosis is only about water; diffusion is any particles.'},
 'diffusion':{s:'Biology/Chemistry',a:'Diffusion is movement of particles from high concentration to low concentration until evenly spread. No energy needed.',e:'Perfume smell spreading across a room; oxygen entering blood in the lungs.',t:'Faster when hot, and over short distances.'},
 'respiration':{s:'Biology',a:'Respiration releases energy from glucose in cells. Aerobic (with oxygen): glucose + oxygen → carbon dioxide + water + energy. Anaerobic (without oxygen) in muscles makes lactic acid.',e:'Yeast anaerobic respiration makes alcohol + CO₂ (brewing/baking).',t:'Breathing moves air; respiration is the chemical reaction in cells.'},
 'human heart':{s:'Biology',a:'The heart pumps blood round the body. Four chambers: right atrium/ventricle send blood to lungs; left atrium/ventricle send oxygen-rich blood to the body. Valves stop backflow. Arteries carry blood away; veins return it.',e:'Left ventricle wall is thickest — it pumps to the whole body.',t:'Remember: Artery = Away from heart.'},
 'dna and genetics':{s:'Biology',a:'DNA carries genetic instructions in a double helix of bases A, T, C, G (A pairs T; C pairs G). Genes are sections of DNA coding for traits. Dominant traits show with one copy; recessive need two.',e:'Brown eyes (dominant) can hide blue-eye genes.',t:'Chromosomes are long DNA molecules; humans have 46.'},
 'food chain':{s:'Biology',a:'A food chain shows who eats whom: producer → herbivore → carnivore. Arrows point to the eater (energy flow). Many chains link into a food web.',e:'Grass → grasshopper → frog → snake → eagle.',t:'Producers (plants) always start the chain.'},
 'acids and bases':{s:'Chemistry',a:'Acids have pH below 7 (sour; e.g. lemon, HCl). Bases/alkalis have pH above 7 (soapy; e.g. soap, NaOH). Neutral is pH 7 (water). Acid + base → salt + water (neutralisation).',e:'Antacid (base) neutralises excess stomach acid.',t:'Universal indicator: red=strong acid, green=neutral, purple=strong alkali.'},
 'periodic table':{s:'Chemistry',a:'The periodic table arranges elements by atomic number. Groups (columns) share properties; periods (rows) show electron shells. Group 1 = alkali metals (very reactive); Group 7 = halogens; Group 0/18 = noble gases (unreactive).',e:'Sodium (Na, group 1) reacts violently with water.',t:'Learn symbols: H, O, C, N, Na, Fe, Cu, Zn, Cl, Ca.'},
 'states of matter':{s:'Chemistry/Physics',a:'Solid: particles packed, fixed shape/volume. Liquid: particles slide, fixed volume, takes container shape. Gas: particles far apart, fills space. Heating: solid→liquid (melting)→gas (evaporation). Cooling reverses it.',e:'Ice → water → steam is the same H₂O with more energy.',t:'Changes of state are physical, not chemical.'},
 'newtons laws':{s:'Physics',a:'Newton 1: objects stay still or keep moving unless a force acts (inertia). Newton 2: Force = mass × acceleration (F=ma). Newton 3: every action has an equal opposite reaction.',e:'Seatbelts protect you because your body keeps moving (law 1) when the car stops.',t:'F=ma: force in newtons, mass in kg, acceleration in m/s².'},
 'energy types':{s:'Physics',a:'Energy types: kinetic (movement), potential (stored/height), thermal (heat), light, sound, electrical, chemical, nuclear. Energy is never destroyed, only transferred/converted.',e:'A falling ball: potential → kinetic. A bulb: electrical → light + heat.',t:'State the conversion in exams: “X energy is converted to Y.”'},
 'light reflection refraction':{s:'Physics',a:'Reflection: light bounces off a surface; angle of incidence = angle of reflection. Refraction: light bends when entering a different medium (air→water) because its speed changes.',e:'A straw looks bent in water due to refraction; mirrors work by reflection.',t:'Normal line is 90° to the surface — measure angles from it.'},
 'amalgamation':{s:'History',a:'In 1914, Lord Lugard amalgamated (joined) the Northern and Southern Protectorates of Nigeria into one country. Reasons included easier administration and using southern revenue to support the north.',e:'Lugard became the first Governor-General of Nigeria.',t:'Date + person + reason = full marks: 1914, Lugard, administration/finance.'},
 'colonialism':{s:'History',a:'Colonialism is when a powerful country controls another land and its people for economic/political benefit. In Nigeria, Britain ruled indirectly through local rulers in the north and more directly in the south, exploiting resources and labour.',e:'Cash crops like cocoa and palm oil were exported to Britain.',t:'Effects: both exploitation and new infrastructure/education — discuss both sides.'},
 'slave trade':{s:'History',a:'The trans-Atlantic slave trade (1500s–1800s) forcibly took millions of Africans to the Americas to work on plantations. It depopulated communities, caused wars, and enriched European traders. Britain abolished its slave trade in 1807.',e:'Badagry and Calabar were Nigerian slave ports.',t:'Use respectful language: “enslaved people”, not just “slaves”.'},
 'latitude and longitude':{s:'Geography',a:'Latitude lines run east–west and measure distance north/south of the Equator (0°). Longitude lines run north–south and measure east/west of the Greenwich Meridian (0°). Together they give exact location.',e:'Lagos is about 6.5°N, 3.4°E.',t:'Latitude = flat lines (like a ladder); longitude = long lines pole to pole.'},
 'continents and oceans':{s:'Geography',a:'7 continents: Africa, Antarctica, Asia, Europe, North America, South America, Oceania/Australia. 5 oceans: Pacific (largest), Atlantic, Indian, Southern, Arctic.',e:'Africa is the second-largest continent; Nigeria is in West Africa.',t:'Asia is largest continent; Pacific is largest ocean.'},
 'plate tectonics':{s:'Geography',a:'Earth\u2019s crust is broken into plates that move slowly on molten rock. Where plates collide: mountains/earthquakes. Where they separate: new crust/volcanoes. Where they slide: earthquakes.',e:'The Himalayas formed by India plate colliding with Asia.',t:'Link movement type → landform/disaster.'},
 'climate zones':{s:'Geography',a:'Main climate zones: tropical (hot, wet near Equator — southern Nigeria), savanna (wet/dry seasons — northern Nigeria), desert (hot, dry), temperate (mild, four seasons), polar (freezing).',e:'Lagos: tropical rainforest climate; Kano: savanna.',t:'Climate = long-term pattern; weather = day-to-day.'},
 'nigeria states and capitals':{s:'Geography/Nigerian context',a:'Nigeria has 36 states + FCT (Abuja). Examples: Lagos–Ikeja, Kano–Kano, Rivers–Port Harcourt, Oyo–Ibadan, Kaduna–Kaduna, Enugu–Enugu, Borno–Maiduguri, Delta–Asaba, Anambra–Awka, Plateau–Jos, Kwara–Ilorin, Niger–Minna, Benue–Makurdi, Cross River–Calabar, Akwa Ibom–Uyo, Edo–Benin City, Ondo–Akure, Osun–Osogbo, Ogun–Abeokuta, Ekiti–Ado Ekiti, Imo–Owerri, Abia–Umuahia, Ebonyi–Abakaliki, Kogi–Lokoja, Nasarawa–Lafia, Taraba–Jalingo, Adamawa–Yola, Bauchi–Bauchi, Gombe–Gombe, Jigawa–Dutse, Katsina–Katsina, Kebbi–Birnin Kebbi, Sokoto–Sokoto, Zamfara–Gusau, Yobe–Damaturu, Bayelsa–Yenagoa.',e:'Ask “capital of Plateau” and I will answer from this list.',t:'Group states by geopolitical zone to memorise them.'},
 'demand and supply':{s:'Economics',a:'Demand: quantity buyers want at each price (falls as price rises). Supply: quantity sellers offer (rises as price rises). Equilibrium is where demand = supply — the market price.',e:'If fuel is scarce, supply falls and price rises.',t:'Draw axes: price vertical, quantity horizontal; demand slopes down, supply up.'},
 'inflation':{s:'Economics',a:'Inflation is a general rise in prices over time, reducing money\u2019s purchasing power. Causes: too much money chasing few goods, rising costs, currency depreciation. Effects: savings lose value; borrowers may gain.',e:'If inflation is 20%, ₦1,000 buys what about ₦833 bought last year.',t:'Distinguish inflation (rate of rise) from high prices themselves.'},
 'opportunity cost':{s:'Economics',a:'Opportunity cost is the next best alternative you give up when you choose. Scarcity forces choices.',e:'Spending ₦5,000 on data means giving up the shoes you could have bought — shoes are the opportunity cost.',t:'It is the forgone alternative, not the money spent.'},
 'factors of production':{s:'Economics',a:'Land (natural resources; reward: rent), Labour (human effort; wages), Capital (machines/money; interest), Entrepreneur (organises and takes risk; profit).',e:'A bakery: land=shop space, labour=bakers, capital=oven, entrepreneur=owner.',t:'Match each factor to its reward in exams.'},
 'marketing mix':{s:'Business',a:'The 4Ps of marketing: Product (what you sell), Price, Place (where/how customers get it), Promotion (advertising/social media). Good businesses balance all four.',e:'A wig seller: quality wigs (product), fair price, WhatsApp/MuChat orders (place), daily status videos (promotion).',t:'Give a real example for each P.'},
 'types of business ownership':{s:'Business',a:'Sole proprietorship: one owner, full control, unlimited liability. Partnership: 2–20 owners sharing capital/risk. Limited company: separate legal identity, limited liability, shares. Cooperative: members own together.',e:'Many small Nigerian shops are sole proprietorships.',t:'Liability is the key difference examiners test.'},
 'profit and loss':{s:'Business/Mathematics',a:'Profit = Selling price − Cost price (when SP > CP). Loss = Cost price − Selling price. %Profit = Profit/CP × 100.',e:'Buy ₦8,000, sell ₦10,000: profit ₦2,000 = 25%.',t:'Percentage profit/loss is always on cost price unless stated.'},
 'html':{s:'Computer/Coding',a:'HTML builds web page structure with tags: <h1> heading, <p> paragraph, <a href=""> link, <img> image, <button> button. Every page starts <!DOCTYPE html><html><head><title>…</title></head><body>…</body></html>.',e:'<button>Click me</button> creates a button. Ask “write HTML for a login form” for a full example.',t:'Most tags come in pairs: open <p> and close </p>.'},
 'css':{s:'Computer/Coding',a:'CSS styles web pages: colours, layout, spacing, fonts. Selector { property: value; } e.g. body { background: green; color: white; }. Flexbox (display:flex) aligns items; justify-content and align-items position them.',e:'To centre a div: display:flex; justify-content:center; align-items:center; on the parent.',t:'Class selector starts with a dot: .box { }.'},
 'javascript':{s:'Computer/Coding',a:'JavaScript makes web pages interactive. Variables: let name = "Ada"; Functions: function greet(){ return "Hello"; } Events: button.onclick = … Arrays hold lists; loops repeat actions.',e:'for (let i=1;i<=5;i++){ console.log(i); } prints 1 to 5.',t:'Use === for comparison; = assigns a value.'},
 'python':{s:'Computer/Coding',a:'Python is a beginner-friendly language. print() shows output; variables store data (name = "Ada"); if/else makes decisions; for/while loops repeat; def defines functions; lists use [ ]. Indentation (spaces) is part of the grammar.',e:'for i in range(1,6):\n    print(i)  → prints 1 to 5.',t:'Indentation errors are the most common Python mistake.'},
 'algorithm':{s:'Computer',a:'An algorithm is a step-by-step set of instructions to solve a problem. Flowcharts draw it: oval=start/end, rectangle=process, diamond=decision, parallelogram=input/output.',e:'Making tea: boil water → add tea bag → wait → add milk → serve.',t:'Good algorithms are clear, finite, and in the right order.'},
 'binary':{s:'Computer/Mathematics',a:'Binary is base-2 counting with only 0 and 1 — how computers store everything. Place values: 8, 4, 2, 1. So 1011₂ = 8+0+2+1 = 11.',e:'5 in binary is 101 (4+1).',t:'1 byte = 8 bits; 1 KB ≈ 1000 bytes.'},
 'internet and www':{s:'Computer',a:'The internet is the global network of connected computers. The World Wide Web (www) is the system of web pages on it, accessed with a browser using URLs. Email, calls and apps also use the internet but are not the web.',e:'MuChat uses the internet; its web link is opened in Chrome.',t:'Internet ≠ web: web is one service on the internet.'},
 'cybersecurity':{s:'Computer/Safety',a:'Stay safe online: strong unique passwords, never share OTP/PIN, beware phishing (fake messages asking for codes/money), check sender addresses, update apps, use screen lock, back up important files.',e:'A message saying “send your OTP to win” is a scam — delete it.',t:'No real bank/company asks for your password or OTP.'},
 'malaria':{s:'Health (general information)',a:'Malaria is caused by parasites spread by female Anopheles mosquito bites. Symptoms can include fever, chills, headache, body pain, vomiting. Prevention: insecticide-treated nets, clearing stagnant water, screens, repellent. This is general information, not a diagnosis.',e:'Fever in Nigeria should be tested for malaria at a clinic/pharmacy — do not just guess.',t:'Seek urgent care for convulsions, difficulty breathing, repeated vomiting, confusion, or fever in a baby/pregnant woman.'},
 'balanced diet':{s:'Health/Home Economics',a:'A balanced diet contains carbohydrates (energy: rice, yam), proteins (growth/repair: beans, egg, fish), fats/oils (energy), vitamins/minerals (protection: fruits, vegetables), fibre and water — in the right proportions.',e:'Rice + beans + vegetables + egg + orange is a balanced plate.',t:'Eat a variety of colours of fruits/vegetables daily.'},
 'first aid':{s:'Health (general information)',a:'Basic first aid: bleeding — press clean cloth firmly and raise limb; burns — cool running water 10–20 minutes, no ice/toothpaste; fainting — lay flat, raise legs; choking — encourage coughing, back blows if trained. Call for help/emergency services for serious cases.',e:'Do not move someone with a suspected neck/spine injury unless in danger.',t:'First aid is immediate help before professional care — always seek medical help for serious injury.'},
 'waec jamb tips':{s:'Nigerian context/Study',a:'WAEC/NECO/JAMB success: know the syllabus, practise past questions under time, master English + Maths basics, revise weak topics weekly, sleep well before exams, arrive early with required materials. For JAMB UTME, practise computer-based questions and speed/accuracy.',e:'Do one timed past paper every week and mark it honestly.',t:'I can quiz you topic by topic — say “quiz me on photosynthesis”.'},
 'nysc':{s:'Nigerian context',a:'NYSC (National Youth Service Corps) is a one-year programme for Nigerian graduates: orientation camp, primary assignment, community development, passing-out. It promotes national unity; graduates serve usually outside their home state.',e:'Corps members receive a monthly allowance (allawee) from the federal government.',t:'Exemption exists for some (e.g. age/health/armed forces) — check official NYSC rules.'}};
/* Vocabulary bank */
const MUBOT_WORDS={
  diligent:'hardworking and careful. Example: “She is diligent in her studies.” Synonym: industrious. Antonym: lazy.',
  honest:'truthful and sincere. Synonym: sincere. Antonym: dishonest.',
  brave:'ready to face danger or pain. Synonym: courageous. Antonym: cowardly.',
  ancient:'very old, from long ago. Synonym: antique. Antonym: modern.',
  rapid:'very fast. Synonym: swift. Antonym: slow.',
  scarce:'not enough; hard to find. Synonym: rare. Antonym: plentiful.',
  abundant:'plentiful; more than enough. Synonym: plenty. Antonym: scarce.',
  essential:'very important; necessary. Synonym: vital. Antonym: unnecessary.',
  purchase:'to buy something. Synonym: buy. Antonym: sell.',
  assist:'to help. Synonym: aid/support. Antonym: hinder.',
  commence:'to begin. Synonym: start. Antonym: finish/end.',
  conclude:'to finish or decide after thinking. Synonym: end/decide.',
  demonstrate:'to show clearly how something works. Synonym: illustrate.',
  environment:'the surroundings where people/animals/plants live.',
  government:'the group of people who rule/control a country or state.',
  education:'the process of teaching and learning knowledge and skills.',
  culture:'the customs, beliefs, art and way of life of a people.',
  tradition:'a custom passed from generation to generation.',
  journey:'travelling from one place to another; a trip.',
  victory:'success in a battle, game or struggle. Antonym: defeat.',
  defeat:'to beat someone, or being beaten. Antonym: victory.',
  protect:'to keep safe from harm. Synonym: guard/defend.',
  destroy:'to damage something so badly it no longer exists. Antonym: build/create.',
  create:'to make something new. Synonym: produce/invent.',
  discover:'to find something for the first time. Synonym: find/uncover.',
  explain:'to make something clear and easy to understand.',
  describe:'to say what someone/something is like.',
  compare:'to look at similarities and differences between things.',
  contrast:'to show differences between things.',
  significant:'important; having a special meaning. Synonym: important.',
  economy:'the system of money, trade and industry in a country.',
  technology:'machines, tools and methods developed from scientific knowledge.',
  opportunity:'a chance to do something. Synonym: chance.',
  challenge:'a difficult task or problem. Synonym: difficulty.',
  achieve:'to succeed in doing something good. Synonym: accomplish.',
  improve:'to become or make better. Synonym: enhance.',
  responsible:'having a duty; trustworthy. Antonym: irresponsible.',
  generous:'willing to give freely. Synonym: kind-hearted. Antonym: stingy.',
  polite:'having good manners. Antonym: rude.',
  intelligent:'able to learn and understand quickly. Synonym: smart/bright.'};
function mubotFindKnow(q){
  const keys=Object.keys(MUBOT_KNOW).sort((a,b)=>b.length-a.length);
  for(const k of keys){
    if(q.includes(k))return k;
    const stem=k.replace(/s$/,'');
    if(stem.length>4&&q.includes(stem))return k;}
  return null;}
function mubotKnowAnswer(key,deep){
  const it=MUBOT_KNOW[key];if(!it)return null;
  let out='📚 '+key.charAt(0).toUpperCase()+key.slice(1)+
    ' ('+it.s+')\n\n'+it.a;
  if(it.e)out+='\n\n💡 Example:\n'+it.e;
  if(deep)out+='\n\n🔍 Deeper understanding:\n• Say it in your own words in one sentence.\n• Connect it to daily life in Nigeria — where do you see it?\n• Watch for the common trap: '+it.t+
    '\n\n🎯 Exam tip: '+it.t+
    '\n\nWant me to quiz you on '+key+', give flashcards, or explain it shorter?';
  else out+='\n\n🎯 Key point: '+it.t+
    '\n\nSay “explain more”, “give example”, “quiz me on it” or “shorter” and I will continue from here.';
  return out;}
function mubotSubjectOf(q){
  const map=[
    ['Mathematics',/maths|math|algebra|equation|fraction|geometry|calculate|percentage|ratio|probability|trigonometry|pythagoras/],
    ['English',/english|grammar|essay|noun|verb|adjective|comprehension|vocabulary|letter|speech|debate|synonym|antonym/],
    ['Biology',/biology|photosynthesis|cell|osmosis|respiration|heart|dna|food chain|ecosystem|digestion/],
    ['Chemistry',/chemistry|acid|base|atom|periodic|element|compound|reaction/],
    ['Physics',/physics|gravity|electricity|force|energy|light|magnet|speed|newton/],
    ['History',/history|independence|colonial|slave trade|amalgamation|war|ancient/],
    ['Geography',/geography|latitude|longitude|continent|ocean|climate|plate|map|capital of|states/],
    ['Computer',/computer|html|css|javascript|python|coding|program|internet|binary|algorithm|software|hardware/],
    ['Business/Economics',/business|economics|marketing|demand|supply|inflation|profit|capital|entrepreneur|budget|money/],
    ['Health',/health|malaria|diet|fever|exercise|sleep|hygiene|first aid|sick|pain/]];
  for(const [s,re] of map)if(re.test(q))return s;
  return '';}
function mubotShorten(txt){
  const clean=String(txt||'').replace(/\n+/g,' ').trim();
  const sentences=clean.split(/(?<=[.!?])\s+/).filter(s=>s.length>12);
  const pick=sentences.slice(0,3).join(' ');
  return '✂️ Short version:\n\n'+(pick||clean.slice(0,280))+
    '\n\nWant the full explanation again? Say “explain more”.';}
function mubotQuiz(topic){
  const key=mubotFindKnow(topic)||
    Object.keys(MUBOT_TOPICS).find(k=>topic.includes(k))||'';
  const name=key||topic||mubotCtx.topic||'general knowledge';
  const qs=[
    '1. Define '+name+' in your own words.',
    '2. List three key points about '+name+'.',
    '3. Give one real-life example connected to '+name+'.',
    '4. Why is '+name+' important?',
    '5. Explain '+name+' to a younger student in 2–3 sentences.'];
  mubotCtx.quizAnswers='Model answer guide for '+name+':\n\n'+
    (key&&MUBOT_KNOW[key]?MUBOT_KNOW[key].a+'\n\nExample: '+MUBOT_KNOW[key].e
      :key&&MUBOT_TOPICS[key]?MUBOT_TOPICS[key]
      :'Compare your answers with your textbook/teacher notes: a good answer defines the term, lists accurate points, gives a correct example, and explains importance.')+
    '\n\nMark yourself honestly: 1 mark per accurate point. Tell me any answer and I will help you improve it.';
  mubotCtx.topic=name;mubotCtx.mode='quiz';
  return '🧠 Quiz on '+name+' — answer in your head or type your answers:\n\n'+
    qs.join('\n')+'\n\nWhen you are ready, say “answers” to see the model guide, or paste your answers and I will check them.';}
function mubotFlashcards(topic){
  const key=mubotFindKnow(topic)||
    Object.keys(MUBOT_TOPICS).find(k=>topic.includes(k))||'';
  const name=key||topic||mubotCtx.topic||'your topic';
  const body=key&&MUBOT_KNOW[key]?MUBOT_KNOW[key].a
    :key&&MUBOT_TOPICS[key]?MUBOT_TOPICS[key]:'';
  if(!body)return '🃏 Flashcards work best with a topic I know or your own notes.\n\nTry “flashcards on photosynthesis”, “flashcards on demand and supply”, or paste your notes and say “make flashcards from this: …”.';
  const points=body.split(/(?<=[.!?])\s+/).filter(s=>s.length>18).slice(0,5);
  mubotCtx.topic=name;mubotCtx.mode='flashcards';
  return '🃏 Flashcards: '+name+'\n\n'+points.map((p,i)=>
    'Card '+(i+1)+'\nFront: What is key point '+(i+1)+' about '+name+'?\nBack: '+p.trim()).join('\n\n')+
    '\n\nCover the Back, say it from memory, then check. Say “quiz me on it” when ready.';}
function mubotGrammar(text){
  let s=text.replace(/^[^:]*?(correct( this)?( sentence| grammar)?|fix( this)?( sentence| grammar)?|grammar check)[:\s]*/i,'').trim();
  if(s.length<3)return '✍️ Send the sentence like this:\n“Correct this sentence: he don\u2019t likes rice”\nand I will fix it and explain why.';
  const notes=[];let out=' '+s+' ';
  const fix=(re,rep,why)=>{if(re.test(out)){out=out.replace(re,rep);notes.push(why);}};
  fix(/\bi is\b/gi,' I am ','“I” goes with “am”, not “is”.');
  fix(/\bi are\b/gi,' I am ','“I” goes with “am”.');
  fix(/\b(he|she|it) don't\b/gi,' $1 doesn\u2019t ','He/she/it takes “doesn\u2019t”.');
  fix(/\b(he|she|it) (go|come|like|want|need|play|eat|write|read)\b/gi,' $1 $2s ','Add -s to the verb after he/she/it in present tense.');
  fix(/\bthey was\b/gi,' they were ','“They” goes with “were”.');
  fix(/\bwe was\b/gi,' we were ','“We” goes with “were”.');
  fix(/\byou was\b/gi,' you were ','“You” goes with “were”.');
  fix(/\bmore better\b/gi,' better ','“Better” is already comparative — no “more”.');
  fix(/\bmore faster\b/gi,' faster ','“Faster” is already comparative.');
  fix(/\bdid (went|came|saw|ate|took)\b/gi,(m,v)=>' did '+({went:'go',came:'come',saw:'see',ate:'eat',took:'take'}[v.toLowerCase()])+' ','After “did”, use the base verb.');
  fix(/\byour welcome\b/gi,' you\u2019re welcome ','“You\u2019re” = you are; “your” shows possession.');
  fix(/\btheir is\b/gi,' there is ','“There” shows place/existence; “their” shows possession.');
  fix(/\bme and my friend\b/gi,' my friend and I ','Put yourself last and use “I” as subject.');
  fix(/\bi\b/g,' I ','“I” is always capital.');
  out=out.replace(/\s+/g,' ').trim();
  out=out.charAt(0).toUpperCase()+out.slice(1);
  if(!/[.!?]$/.test(out))out+='.';
  if(out.replace(/[.!?]$/,'').toLowerCase()===s.replace(/[.!?]$/,'').toLowerCase()&&!notes.length)
    return '✅ Your sentence looks correct:\n\n“'+out+'”\n\nNice work. Send another sentence any time.';
  return '✍️ Corrected sentence:\n\n“'+out+'”\n\nWhy:\n'+
    (notes.length?notes.map(n=>'• '+n).join('\n'):'• Capital letter at the start and full stop at the end.')+
    '\n\nSend another sentence and I will check it too.';}
function mubotNumbers(q){
  return (q.replace(/,/g,'').match(/-?\d+(?:\.\d+)?/g)||[]).map(Number);}
function mubotSmarterReply(text,q){
  const has=(...ws)=>ws.some(w=>q.includes(w));
  const name=me&&me.display_name?String(me.display_name).split(' ')[0]:'';
  /* --- conversation context follow-ups --- */
  if(/^(explain more|tell me more|more|go deeper|continue explaining|why|how so|and then)\??$/.test(q)||
     has('explain more','tell me more about it','go deeper')){
    const key=mubotCtx.topic&&mubotFindKnow(mubotCtx.topic);
    if(key)return mubotKnowAnswer(key,true);
    if(mubotCtx.topic&&MUBOT_TOPICS[mubotCtx.topic])
      return '🔍 More on '+mubotCtx.topic+':\n\n'+MUBOT_TOPICS[mubotCtx.topic]+
        '\n\nDeeper check:\n• Can you define it without looking?\n• Can you give your own Nigerian example?\n• What mistake do students commonly make here?\n\nSay “quiz me on it” to test yourself, or “shorter” for the brief version.';
    if(mubotCtx.lastA)
      return '🔍 Let us go deeper on your last question'+
        (mubotCtx.lastQ?' (“'+mubotCtx.lastQ.slice(0,80)+'”)':'')+':\n\n'+
        mubotCtx.lastA+'\n\nNext step: tell me the exact part you do not understand, or say “give example” / “quiz me on it”.';
    return 'Tell me the topic first — for example “explain photosynthesis” — then say “explain more” and I will continue from there.';}
  if(/^(give( me)?( an| another)? example|example|for example)\??$/.test(q)||
     has('give me an example','give an example','example of it')){
    const key=mubotCtx.topic&&mubotFindKnow(mubotCtx.topic);
    if(key&&MUBOT_KNOW[key].e)
      return '💡 Example of '+key+':\n\n'+MUBOT_KNOW[key].e+
        '\n\nNow try your own example and paste it here — I will check it.';
    if(mubotCtx.topic)
      return '💡 Example: think of '+mubotCtx.topic+' in daily Nigerian life: at home, in school, in the market, or on your phone. Write one example sentence and I will check and improve it.';
    return 'Example of what? Tell me the topic, e.g. “give an example of a metaphor”.';}
  if(/^(shorter|make it shorter|brief|in short|summarize that|summarise that)\??$/.test(q)){
    if(mubotCtx.lastA)return mubotShorten(mubotCtx.lastA);
    return 'Ask me something first, then say “shorter” and I will compress my answer.';}
  if(/^(continue|go on|next|next paragraph)\??$/.test(q)){
    if(mubotCtx.mode==='essay'||mubotCtx.mode==='speech'||mubotCtx.mode==='debate')
      return '▶️ Continuing “'+(mubotCtx.topic||'your writing')+'”:\n\nNext paragraph you can adapt:\n“Furthermore, this matter affects people in different ways. For example, in our homes and schools, we can see its effects every day. Therefore, everybody has a role to play, and with unity, hard work and good leadership, positive change is possible.”\n\nSay “continue” again for the conclusion, or tell me your own point and I will write it properly.';
    const key=mubotCtx.topic&&mubotFindKnow(mubotCtx.topic);
    if(key)return mubotKnowAnswer(key,true);
    if(mubotCtx.lastA)return '▶️ Continuing:\n\n'+mubotCtx.lastA+
      '\n\nTell me which part to expand, or say “quiz me on it”.';
    return 'Continue what? Ask a question or start an essay first, then say “continue”.';}
  if(/^(answers?|show answers?|model answers?)\??$/.test(q)&&mubotCtx.quizAnswers)
    return '✅ '+mubotCtx.quizAnswers;
  if(has('quiz me','test me','quiz on','questions on it','practice questions on it')){
    const topic=mubotTopicAfter(q,['quiz me','test me','quiz','on','about','please','practice questions','it'])||mubotCtx.topic;
    return mubotQuiz(topic);}
  if(has('flashcard')){
    const topic=mubotTopicAfter(q,['make','flashcards','flashcard','on','about','for','please','from this'])||mubotCtx.topic;
    if(q.includes('from this')&&text.length>120){
      const body=text.split(/from this:?/i)[1]||'';
      const pts=body.split(/(?<=[.!?])\s+/).filter(s=>s.length>18).slice(0,6);
      if(pts.length)return '🃏 Flashcards from your notes:\n\n'+pts.map((p,i)=>
        'Card '+(i+1)+'\nFront: Recall point '+(i+1)+'.\nBack: '+p.trim()).join('\n\n');}
    return mubotFlashcards(topic);}
  /* --- grammar + vocabulary --- */
  if(has('correct this','correct the sentence','fix this sentence','grammar check','correct my grammar'))
    return mubotGrammar(text);
  const vocab=q.match(/(?:meaning of|define|what does)\s+([a-z]+)(?:\s+mean)?\??$/);
  if(vocab&&MUBOT_WORDS[vocab[1]])
    return '📖 '+vocab[1].charAt(0).toUpperCase()+vocab[1].slice(1)+': '+MUBOT_WORDS[vocab[1]]+
      '\n\nTry using it in your own sentence and I will check it.';
  const syn=q.match(/(synonym|antonym)s? (?:of|for) ([a-z]+)/);
  if(syn&&MUBOT_WORDS[syn[2]])
    return '📖 '+syn[2]+': '+MUBOT_WORDS[syn[2]];
  if(has('vocabulary','new words','words and meanings'))
    return '📖 Vocabulary builder — learn 5 today:\n\n'+
      ['diligent','scarce','essential','commence','generous']
      .map(w=>'• '+w+': '+MUBOT_WORDS[w]).join('\n')+
      '\n\nAsk “meaning of abundant” for any word, or say “more words”.';
  if(q==='more words')
    return '📖 More words:\n\n'+['rapid','ancient','victory','protect','significant']
      .map(w=>'• '+w+': '+MUBOT_WORDS[w]).join('\n');
  /* --- step-by-step word-problem solvers --- */
  const quad=q.match(/solve\s+(-?\d*\.?\d*)\s*x\s*(?:\^2|²|squared)\s*([+-]\s*\d*\.?\d*)\s*x\s*([+-]\s*\d+\.?\d*)?\s*=\s*0/);
  if(quad){
    const a=quad[1]===''?1:quad[1]==='-'?-1:parseFloat(quad[1]);
    const b=parseFloat((quad[2]||'0').replace(/\s/g,'').replace(/^([+-])$/,'$11'));
    const c=quad[3]?parseFloat(quad[3].replace(/\s/g,'')):0;
    const disc=b*b-4*a*c;
    if(disc<0)return '🧮 Discriminant b² − 4ac = '+mubotNum(disc)+' (negative), so this quadratic has no real roots.';
    const r1=(-b+Math.sqrt(disc))/(2*a),r2=(-b-Math.sqrt(disc))/(2*a);
    return '🧮 Quadratic formula: x = [−b ± √(b² − 4ac)] ÷ 2a\n\na = '+mubotNum(a)+', b = '+mubotNum(b)+', c = '+mubotNum(c)+
      '\nb² − 4ac = '+mubotNum(b*b)+' − '+mubotNum(4*a*c)+' = '+mubotNum(disc)+
      '\n√'+mubotNum(disc)+' = '+mubotNum(Math.round(Math.sqrt(disc)*1e10)/1e10)+
      '\n\n✅ x = '+mubotNum(Math.round(r1*1e10)/1e10)+'  or  x = '+mubotNum(Math.round(r2*1e10)/1e10)+
      '\n\nCheck by substituting each root back into the equation.';}
  if(has('simultaneous')||/x\s*[+-]\s*y\s*=/.test(q)){
    const eqs=[...q.matchAll(/(-?\d*\.?\d*)\s*x\s*([+-]\s*\d*\.?\d*)\s*y\s*=\s*(-?\d+\.?\d*)/g)];
    if(eqs.length>=2){
      const parse=m=>[m[1]===''?1:m[1]==='-'?-1:parseFloat(m[1]),
        parseFloat(m[2].replace(/\s/g,'').replace(/^([+-])$/,'$11')),
        parseFloat(m[3])];
      const [a1,b1,c1]=parse(eqs[0]),[a2,b2,c2]=parse(eqs[1]);
      const det=a1*b2-a2*b1;
      if(det!==0){
        const x=(c1*b2-c2*b1)/det,y=(a1*c2-a2*c1)/det;
        return '🧮 Simultaneous equations (elimination):\n\n'+
          mubotNum(a1)+'x '+(b1>=0?'+ ':'− ')+mubotNum(Math.abs(b1))+'y = '+mubotNum(c1)+'\n'+
          mubotNum(a2)+'x '+(b2>=0?'+ ':'− ')+mubotNum(Math.abs(b2))+'y = '+mubotNum(c2)+
          '\n\nEliminating y gives x = '+mubotNum(Math.round(x*1e10)/1e10)+
          '.\nSubstitute x into the first equation to get y = '+mubotNum(Math.round(y*1e10)/1e10)+
          '.\n\n✅ x = '+mubotNum(Math.round(x*1e10)/1e10)+',  y = '+mubotNum(Math.round(y*1e10)/1e10)+
          '\n\nCheck in both equations ✓';}}}
  if(has('simple interest')&&mubotNumbers(q).length>=3){
    const [p,r,t]=mubotNumbers(q);const i=p*r*t/100;
    return '🧮 Simple Interest I = (P × R × T) ÷ 100\n\nP = ₦'+mubotNum(p)+', R = '+mubotNum(r)+'%, T = '+mubotNum(t)+' year(s)\nI = ('+mubotNum(p)+' × '+mubotNum(r)+' × '+mubotNum(t)+') ÷ 100 = ₦'+mubotNum(i)+
      '\n\n✅ Interest = ₦'+mubotNum(i)+'\n✅ Total amount = ₦'+mubotNum(p+i);}
  if((has('profit','loss','margin','selling price','cost price'))&&mubotNumbers(q).length>=2&&has('calculate','how much','find','what is')){
    const [cp,sp]=mubotNumbers(q);
    if(sp>=cp)return '🧮 Profit = Selling price − Cost price\n= ₦'+mubotNum(sp)+' − ₦'+mubotNum(cp)+' = ₦'+mubotNum(sp-cp)+
      '\n%Profit = '+mubotNum(sp-cp)+' ÷ '+mubotNum(cp)+' × 100 = '+mubotNum(Math.round((sp-cp)/cp*10000)/100)+'%'+
      '\n\n✅ Profit ₦'+mubotNum(sp-cp)+' ('+mubotNum(Math.round((sp-cp)/cp*10000)/100)+'%)';
    return '🧮 Loss = Cost price − Selling price\n= ₦'+mubotNum(cp)+' − ₦'+mubotNum(sp)+' = ₦'+mubotNum(cp-sp)+
      '\n%Loss = '+mubotNum(cp-sp)+' ÷ '+mubotNum(cp)+' × 100 = '+mubotNum(Math.round((cp-sp)/cp*10000)/100)+'%';}
  if(has('mean of','median of','mode of','average of')){
    const nums=mubotNumbers(q);
    if(nums.length>=2){
      const sorted=[...nums].sort((a,b)=>a-b);
      const mean=nums.reduce((a,b)=>a+b,0)/nums.length;
      const mid=Math.floor(sorted.length/2);
      const median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
      const freq={};nums.forEach(n=>freq[n]=(freq[n]||0)+1);
      const maxF=Math.max(...Object.values(freq));
      const modes=Object.keys(freq).filter(k=>freq[k]===maxF);
      return '🧮 Numbers: '+nums.join(', ')+'\n\nMean = '+mubotNum(nums.reduce((a,b)=>a+b,0))+' ÷ '+nums.length+' = '+mubotNum(Math.round(mean*100)/100)+
        '\nMedian (middle of '+sorted.join(', ')+') = '+mubotNum(median)+
        '\nMode = '+(maxF>1?modes.join(', '):'none (all appear once)');}}
  if(has('pythagoras','hypotenuse')&&mubotNumbers(q).length>=2){
    const [a,b]=mubotNumbers(q);const c=Math.sqrt(a*a+b*b);
    return '🧮 Pythagoras: c² = a² + b²\nc² = '+mubotNum(a)+'² + '+mubotNum(b)+'² = '+mubotNum(a*a)+' + '+mubotNum(b*b)+' = '+mubotNum(a*a+b*b)+
      '\n\n✅ Hypotenuse c = √'+mubotNum(a*a+b*b)+' = '+mubotNum(Math.round(c*100)/100);}
  if(has('area of')&&mubotNumbers(q).length>=1){
    const nums=mubotNumbers(q);
    if(has('circle')){const r=nums[0];
      return '🧮 Area of circle = πr² = 3.142 × '+mubotNum(r)+'² = '+mubotNum(Math.round(3.142*r*r*100)/100)+' square units.\nCircumference = 2πr = '+mubotNum(Math.round(2*3.142*r*100)/100)+'.';}
    if(has('triangle')&&nums.length>=2)
      return '🧮 Area of triangle = ½ × base × height = ½ × '+mubotNum(nums[0])+' × '+mubotNum(nums[1])+' = '+mubotNum(nums[0]*nums[1]/2)+' square units.';
    if(nums.length>=2)
      return '🧮 Area = length × width = '+mubotNum(nums[0])+' × '+mubotNum(nums[1])+' = '+mubotNum(nums[0]*nums[1])+' square units.\nPerimeter = 2(length + width) = '+mubotNum(2*(nums[0]+nums[1]))+'.';}
  if(has('share')&&has('ratio')&&mubotNumbers(q).length>=3){
    const nums=mubotNumbers(q);const total=nums[0],parts=nums.slice(1);
    const sum=parts.reduce((a,b)=>a+b,0);
    return '🧮 Sharing '+mubotNum(total)+' in ratio '+parts.join(':')+
      '\nTotal parts = '+mubotNum(sum)+'; one part = '+mubotNum(total)+' ÷ '+mubotNum(sum)+' = '+mubotNum(Math.round(total/sum*100)/100)+
      '\n\n✅ Shares: '+parts.map(p=>mubotNum(Math.round(total*p/sum*100)/100)).join(', ');}
  if((has('speed','distance','journey'))&&mubotNumbers(q).length>=2&&has('calculate','how','find','what')){
    const [d,t]=mubotNumbers(q);
    if(t)return '🧮 Speed = Distance ÷ Time = '+mubotNum(d)+' ÷ '+mubotNum(t)+' = '+mubotNum(Math.round(d/t*100)/100)+' (units per hour if distance is km and time is hours).';}
  /* --- coding help --- */
  if(has('html','css','javascript','python','coding','programming','code for','write code','debug')){
    if(has('center a div','centre a div','center div','centre div'))
      return '💻 Centre a div with CSS flexbox:\n\n.parent {\n  display: flex;\n  justify-content: center; /* left-right */\n  align-items: center;     /* top-bottom */\n  height: 100vh;\n}\n\nPut your div inside .parent. That is the modern, reliable way.';
    if(has('login form','form'))
      return '💻 Simple HTML login form:\n\n<form>\n  <label>Username</label>\n  <input type="text" placeholder="Enter username" required>\n  <label>Password</label>\n  <input type="password" placeholder="Enter password" required>\n  <button type="submit">Sign in</button>\n</form>\n\nAdd CSS to style it, and JavaScript/server code to actually check the login. Never store real passwords in plain text.';
    if(has('button')&&has('html','javascript','click'))
      return '💻 Button that reacts when clicked:\n\n<button id="btn">Click me</button>\n<script>\ndocument.getElementById("btn").onclick = function(){\n  alert("Hello from MuChat!");\n};\n</script>\n\nChange the alert text to anything you like.';
    if(has('python')&&(has('loop','print numbers','for loop')))
      return '🐍 Python loop printing 1 to 10:\n\nfor i in range(1, 11):\n    print(i)\n\nrange(1, 11) counts 1…10 (stops before 11). The indented line is inside the loop.';
    if(has('python')&&has('function'))
      return '🐍 Python function:\n\ndef greet(name):\n    return "Hello, " + name + "!"\n\nprint(greet("Muoneke"))\n\ndef defines it, return sends back the answer, and you call it by name with brackets.';
    if(has('javascript')&&has('function'))
      return '💻 JavaScript function:\n\nfunction greet(name){\n  return "Hello, " + name + "!";\n}\nconsole.log(greet("Muoneke"));\n\nFunctions reuse code: define once, call many times.';
    if(has('error','debug','not working','bug'))
      return '🐞 Debugging steps:\n\n1. Read the error message — it names the line and problem.\n2. Check brackets/quotes are closed in pairs.\n3. Check spelling of variable names (name ≠ Name).\n4. Python: check indentation. JavaScript: check semicolons and === vs =.\n5. Change one small thing at a time and test.\n\nPaste your code + the exact error and I will help you spot it.';
    const lang=has('python')?'python':has('css')?'css':has('html')?'html':'javascript';
    return '💻 Coding help ('+lang+'):\n\n'+(MUBOT_KNOW[lang]?MUBOT_KNOW[lang].a:'')+
      '\n\nTry asking:\n• “Write HTML for a login form”\n• “How do I center a div in CSS?”\n• “Python for loop example”\n• “JavaScript function example”\n• Paste code + error and say “debug this”.';}
  /* --- speech / debate / argumentative writing --- */
  if(has('speech','debate','argumentative','for and against','motion')){
    const topic=mubotTopicAfter(q,['write','a','speech','debate','argumentative','essay','about','on','for','against','motion','please','give me','points'])||'education is the key to success';
    mubotCtx.topic=topic;mubotCtx.mode=has('debate')?'debate':'speech';
    if(has('debate','for and against'))
      return '🎤 Debate: “'+topic+'”\n\nFOR the motion:\n1. It brings clear benefits to individuals and society.\n2. Evidence/examples from daily life in Nigeria support it.\n3. It prepares us for the future and reduces problems.\n\nAGAINST the motion:\n1. It can cause harm or waste resources if misused.\n2. Not everybody benefits equally.\n3. Other priorities may matter more.\n\nStructure: greet → define motion → 3 points with examples → rebuttal (“My opponents said…, but…”) → strong conclusion.\n\nSay “continue” and I will write a sample opening paragraph.';
    return '🎤 Speech on “'+topic+'”\n\nOpening: “Good day, respected chairman, teachers, and fellow students. I stand to speak on '+topic+'.”\n\nBody (3 points):\n1. Meaning/importance, with an example.\n2. Benefits or effects on our school/community.\n3. Challenges and practical solutions.\n\nConclusion: “In conclusion, '+topic+' deserves our attention and action. Thank you for listening.”\n\nSay “continue” for a full sample paragraph, or tell me the occasion (assembly, graduation, wedding).';}
  /* --- marketing / social media / business operations --- */
  if(has('hashtag')){
    const topic=mubotTopicAfter(q,['give me','hashtags','hashtag','for','about','please','instagram','tiktok','facebook'])||'small business nigeria';
    const base=topic.split(/\s+/).filter(w=>w.length>2).map(w=>'#'+w.replace(/[^a-z0-9]/g,''));
    return '🏷️ Hashtags for '+topic+':\n\n'+[...new Set([...base,'#NigeriaBusiness','#SmallBusinessNigeria','#SupportSmallBusiness','#NaijaBusiness','#ShopLocal','#MuChat','#TrendingNow','#QualityYouCanTrust'])].join(' ')+
      '\n\nTip: use 5–10 relevant hashtags, not 30 random ones. Mix big tags with niche tags for your exact product.';}
  if(has('content calendar','content plan','posting plan','grow my page','grow followers','more followers','social media plan'))
    return '📱 7-day content plan:\n\nMon: Educational tip in your niche\nTue: Behind-the-scenes / how it is made\nWed: Product/service showcase with price + how to order\nThu: Customer review or testimonial\nFri: Funny/relatable short video (trend with your twist)\nSat: Offer/promo + clear call to action\nSun: Motivational post + question to spark comments\n\nRules: post consistently, reply to every comment fast, use clear first 3 seconds in videos, pin your best post. Tell me your niche and I will write the actual captions.';
  if(has('customer reply','reply to customer','price negotiation','customer says','too expensive'))
    return '💬 Customer reply scripts:\n\nPrice enquiry: “Hello, thank you for asking 😊 It is ₦[price]. Delivery is available. Shall I reserve one for you?”\n\n“Too expensive”: “I understand. This one is quality that lasts, and I can do ₦[best price] for you today. Would you like me to keep it?”\n\nAfter payment: “Payment received, thank you! 🙏 Your order will be sent [time]. I will update you here.”\n\nTell me your product and price and I will write exact replies.';
  if(has('product description','describe my product','advert for','flyer text'))
    return '📣 Product description template:\n\n“✨ [Product name] — [main benefit]!\n✅ Quality: [material/feature]\n✅ Size/options: [options]\n✅ Price: ₦[price] only\n🚚 Delivery available nationwide\n📩 Send a message now to order — limited stock!”\n\nTell me the product, price and benefit and I will write the finished version.';
  if(has('pricing','how much should i charge','set price','price my'))
    return '💰 Pricing guide:\n\nPrice = Cost + Expenses + Profit.\n1. Add ALL costs (product, transport, data, packaging).\n2. Add your time value.\n3. Add profit margin (many small businesses aim 20–50% on cost).\n\nExample: cost ₦8,000 + expenses ₦1,000 = ₦9,000. With 30% margin: ₦9,000 × 1.3 = ₦11,700 → round to ₦11,500/₦12,000.\n\nGive me your cost and I will calculate a price.';
  /* --- money budgeting --- */
  if(has('budget','budgeting','save money','saving','emergency fund','debt','manage my money','salary plan')){
    const nums=mubotNumbers(q);
    let calc='';
    if(nums.length&&nums[0]>=1000){
      const inc=nums[0];
      calc='\n\nFor ₦'+mubotNum(inc)+':\n• Needs (50%): ₦'+mubotNum(inc*0.5)+'\n• Wants (30%): ₦'+mubotNum(inc*0.3)+'\n• Savings/debt (20%): ₦'+mubotNum(inc*0.2);}
    return '💰 Simple money plan (50/30/20):'+calc+
      '\n\n1. Needs first: food, transport, rent, data for work.\n2. Save before spending — transfer savings the day money arrives.\n3. Emergency fund goal: start with ₦20,000, then 1 month of needs.\n4. Debt: pay smallest/highest-interest first; avoid borrowing for wants.\n5. Track every spending for 7 days to find leaks.\n\nTell me your monthly income (e.g. “budget for 100000”) and I will split it for you. This is general education, not financial advice for big decisions.';}
  /* --- health general info (safe) --- */
  if(has('fever','headache','stomach pain','body pain','cough','sick','illness','health tips','exercise','sleep well','drink water','hygiene')){
    if(has('fever','sick','pain','cough'))
      return '🏥 General health information (not a diagnosis):\n\n• Rest, drink clean water regularly, and monitor temperature if you can.\n• Fever in Nigeria is often malaria — get tested at a clinic/pharmacy rather than guessing.\n• Avoid self-medicating with antibiotics or unknown mixtures.\n\n⚠️ Go to hospital urgently for: difficulty breathing, convulsions, confusion, repeated vomiting, severe pain, bleeding, or fever in a baby/pregnant woman.\n\nPlease see a doctor/health worker for proper diagnosis and treatment.';
    return '💪 Healthy habits:\n\n• Sleep 7–9 hours; keep regular sleep/wake times.\n• Move daily: brisk walking counts — aim 30 minutes.\n• Eat balanced meals, more vegetables/fruits, less sugary drinks.\n• Drink clean water through the day.\n• Wash hands with soap before eating and after toilet.\n• Sleep under a treated net to prevent malaria.\n\nSmall daily habits beat occasional big efforts.';}
  /* --- relationship advice --- */
  if(has('relationship','my boyfriend','my girlfriend','my partner','my friend is angry','family problem','trust issue','long distance','apologize to','forgive'))
    return '💚 Relationship advice:\n\n1. Communicate calmly: say how you feel (“I feel… when…”) instead of accusing (“You always…”).\n2. Listen fully before replying; repeat back what you heard.\n3. Respect boundaries and consent — “no” must be respected, always.\n4. Apologise sincerely when wrong: name it, own it, change it.\n5. Trust is built by consistent actions over time, not promises alone.\n\nIf someone hurts, controls or threatens you, tell a trusted person and seek help — that is not love.\n\nTell me the exact situation and I will help you word a calm message.';
  /* --- CV / interview --- */
  if(has('cv','curriculum vitae','resume','interview','job application letter','cover letter')){
    if(has('interview'))
      return '🎤 Interview preparation:\n\n“Tell me about yourself” (60 seconds): who you are → your skills/experience → one achievement with numbers → why this job.\n\nCommon questions:\n• Strengths: pick 2 with examples.\n• Weakness: real but improving (“I used to… now I…”).\n• Why us? Show you know the company.\n• Salary: give a researched range, stay flexible.\n\nUse STAR for examples: Situation, Task, Action, Result.\n\nTell me the job title and I will practise questions with you — I ask, you answer, I correct.';
    return '📄 CV structure that works:\n\n1. Name + role title + phone/email + location\n2. Professional summary (2–3 lines: who you are, experience, strength)\n3. Skills (tools + abilities)\n4. Experience (role, place, dates, achievements with numbers)\n5. Education\n6. Portfolio/links\n\nTips: one page if early-career, no lies, tailor skills to the job advert, save as PDF.\n\nTell me your role and experience and I will draft your summary and bullet points.';}
  /* --- timetable / planning --- */
  if(has('timetable','study plan','revision plan','daily routine','plan my day','exam plan')){
    const subj=mubotSubjectOf(q);
    return '🗓️ Study timetable (adjust to your school hours):\n\n4:00–4:25pm — Subject 1 (weakest topic) + practice questions\n4:25–4:35pm — Rest, water, stretch\n4:35–5:00pm — Subject 2 (read + summarise from memory)\n5:00–5:10pm — Rest\n5:10–5:35pm — Maths/English practice (daily)\nEvening — 15 min revision of today\u2019s notes before sleep\n\nWeekly: one timed past paper + marking; Sunday light revision + plan the week.\n\nTell me your subjects and free hours'+(subj?' (I noted '+subj+')':'')+' and I will build your exact timetable.';}
  /* --- key points extraction --- */
  if(has('key points','main points','extract points')){
    const body=text.split(/key points:?|main points:?/i)[1]||'';
    if(body.trim().length<60)
      return 'Paste the text after “key points:” and I will extract the main points as bullets.';
    const pts=body.split(/(?<=[.!?])\s+/).filter(s=>s.trim().length>18).slice(0,7);
    return '🔑 Key points:\n\n'+pts.map(p=>'• '+p.trim()).join('\n');}
  /* --- Nigerian context quick facts --- */
  const cap=q.match(/capital of ([a-z ]+?)(?: state)?\??$/);
  if(cap){
    const caps={lagos:'Ikeja',kano:'Kano',rivers:'Port Harcourt',oyo:'Ibadan',kaduna:'Kaduna',enugu:'Enugu',borno:'Maiduguri',delta:'Asaba',anambra:'Awka',plateau:'Jos',kwara:'Ilorin',niger:'Minna',benue:'Makurdi','cross river':'Calabar','akwa ibom':'Uyo',edo:'Benin City',ondo:'Akure',osun:'Osogbo',ogun:'Abeokuta',ekiti:'Ado Ekiti',imo:'Owerri',abia:'Umuahia',ebonyi:'Abakaliki',kogi:'Lokoja',nasarawa:'Lafia',taraba:'Jalingo',adamawa:'Yola',bauchi:'Bauchi',gombe:'Gombe',jigawa:'Dutse',katsina:'Katsina',kebbi:'Birnin Kebbi',sokoto:'Sokoto',zamfara:'Gusau',yobe:'Damaturu',bayelsa:'Yenagoa',fct:'Abuja (Federal Capital Territory)'};
    const st=cap[1].trim();
    if(caps[st])return '🇳🇬 The capital of '+st.replace(/\b\w/g,c=>c.toUpperCase())+' is '+caps[st]+'.';
    return '🇳🇬 I know Nigerian state capitals — try “capital of Plateau” or “capital of Rivers”. Say “Nigeria states and capitals” for the full list.';}
  if(has('jamb','waec','neco','utme'))return mubotKnowAnswer('waec jamb tips',false);
  if(has('nysc'))return mubotKnowAnswer('nysc',false);
  /* --- knowledge base answers --- */
  const knowKey=mubotFindKnow(q);
  if(knowKey&&(has('explain','what is','what are','define','meaning','tell me','how does','how do','why','describe','notes on','assignment','homework')||q.split(/\s+/).length<=4)){
    mubotCtx.topic=knowKey;mubotCtx.subject=MUBOT_KNOW[knowKey].s;
    return mubotKnowAnswer(knowKey,has('in detail','detailed','full explanation'));}
  /* --- assignment with subject but no question --- */
  if(has('assignment','homework')&&mubotSubjectOf(q)&&q.split(/\s+/).length<=7){
    const s=mubotSubjectOf(q);mubotCtx.subject=s;
    return '📚 '+s+' assignment — I am ready.\n\nNow type the exact question (copy it as your teacher wrote it), and tell me your class if you can. I will:\n1. Explain what the question is asking\n2. Solve/explain step by step\n3. Give an example\n4. Quiz you to check understanding\n\nExample: “'+(s==='Mathematics'?'Solve 3x - 4 = 11':s==='English'?'Correct this sentence: they was happy':'Explain the main points')+'”';}
  /* --- structured clarifying fallback for questions --- */
  const coreIntents=/caption|business idea|translate|joke|who are you|your name|thank|bye|hello|hi\b|how do i|how to|help me use|essay|letter|practice question|summar|calculate|solve|date|time|sad|stressed|study tips|save money|mubot|news|weather|score|price of|hack|scam|password|otp|assignment|homework/;
  if(!coreIntents.test(q)&&(q.includes('?')||/^(what|why|how|when|where|who|which|can|could|should|is|are|do|does)\b/.test(q))){
    const subj=mubotSubjectOf(q);
    return '🤔 Good question'+(name?', '+name:'')+'. I need a little more detail to answer you well'+(subj?' — this looks like '+subj:'')+'.\n\nPlease tell me:\n1. The exact question/topic (copy it if it is an assignment)\n2. Your class/level, if it is school work\n3. What you have tried or where you got stuck\n\nMeanwhile, I am strong at: assignments step by step, maths working, English/grammar, science, history, geography, computer/coding, business/economics, captions/hashtags, budgeting, CV/interview, quiz/flashcards and timetables.\n\nHonest note: Mubot needs an internet connection to reply, my brain is built into MuChat and I do not live-browse, so I cannot guarantee every question — check important answers with your teacher/textbook.';}
  return null;}
function mubotReply(raw){
  const text=String(raw||'').trim();
  const q=text.toLowerCase().replace(/[’]/g,"'");
  let ans=null;
  try{ans=mubotSmarterReply(text,q);}catch(e){ans=null;}
  if(ans==null)ans=mubotReplyCore(raw);
  const knowKey=mubotFindKnow(q);
  if(knowKey){mubotCtx.topic=knowKey;mubotCtx.subject=MUBOT_KNOW[knowKey].s;}
  const coreKey=Object.keys(MUBOT_TOPICS).sort((a,b)=>b.length-a.length)
    .find(k=>q.includes(k));
  if(coreKey&&!knowKey)mubotCtx.topic=coreKey;
  if(/essay|composition/.test(q))mubotCtx.mode='essay';
  mubotCtx.lastQ=text;mubotCtx.lastA=ans;
  return ans;}
function mubotReplyCore(raw){
  const text=String(raw||'').trim();
  const q=text.toLowerCase().replace(/[’]/g,"'");
  const has=(...ws)=>ws.some(w=>q.includes(w));
  const name=me&&me.display_name?String(me.display_name).split(' ')[0]:'';
  /* Safety first */
  if(has('hack into','steal','scam people','fraud','make a bomb','exam malpractice','leak exam'))
    return 'I cannot help with that — it can harm people and get you into serious trouble. 🙏\n\nBut I can help you the right way: study for the exam, build a real business, or learn how technology works. Which one shall we do?';
  if(has('my password is','my otp','my pin is','bank details','card number'))
    return 'Please do not share passwords, OTP codes, PINs or bank details with anyone — not even with me. 🔒\n\nMuChat will never ask for your password in a chat. Keep them secret and only type your password on the MuChat sign-in screen.';
  if(has('news','weather','football score','match result','price of dollar','exchange rate','bitcoin price','who won'))
    return 'Honest answer: I need an internet connection to reply, but my brain is built into MuChat and I do not live-browse, so I cannot check today\u2019s news, weather, scores or prices. 🌐\n\nPlease check Google or a news app for that. But I can help right now with assignments, captions, maths, business ideas and MuChat help — what would you like?';
  /* Assignment mode entry */
  if(q==='help my assignment'||q==='help with my assignment'||q==='assignment'||q==='homework')
    return '📚 Assignment mode — let us do it together, step by step.\n\nTell me:\n1. The subject (Maths, English, Biology, History…)\n2. The exact question\n\nExamples you can type:\n• “Solve 2x + 3 = 11”\n• “Explain photosynthesis”\n• “Write an essay about my school”\n• “Give me practice questions on fractions”\n• Paste a long text and say “summarize this”\n\nYou can also send a picture of the assignment (tap 📎) with a caption, or a voice note (tap 🎤) — if I cannot read the writing in the picture, type the exact question. I will explain the working so you understand it, not just copy. And please check important answers with your teacher or textbook — I need data/internet on to reply, my brain is built-in with no live browsing, so I cannot guarantee every question.';
  /* Essay / composition */
  if(has('essay','composition','write about','letter to','write a letter')){
    const topic=mubotTopicAfter(q,['write','an','a','essay','composition','about','on','letter','to','for me','please','help','my assignment'])||'my school';
    const T=topic.charAt(0).toUpperCase()+topic.slice(1);
    if(has('letter'))
      return `Here is a letter outline you can copy and make your own:\n\n[Your address]\n[Date]\n\nDear ${T},\n\nParagraph 1: Greeting and why you are writing.\nParagraph 2: Your main points — explain them clearly, one idea per paragraph.\nParagraph 3: What you hope will happen / your request.\n\nClosing: Thank them, then sign:\nYours faithfully/sincerely,\n${name||'[Your name]'}\n\nTell me who the letter is for and what you want to say, and I will write the full letter with you.`;
    return `📝 Essay: “${T}”\n\nOUTLINE\n1. Introduction — introduce ${topic} and why it is important.\n2. Body paragraph 1 — first main point with an example.\n3. Body paragraph 2 — second main point with an example.\n4. Body paragraph 3 — challenges or another side, and solutions.\n5. Conclusion — summary and your final opinion.\n\nSAMPLE START\n“${T} is a topic that affects many people in our society today. It is important because it touches our daily lives in different ways. In this essay, I will discuss its meaning, its benefits, the challenges involved, and possible solutions.”\n\nNow write each body paragraph in your own words using the outline — teachers like original work. Want me to expand any paragraph? Tell me the paragraph number and your main point.`;}
  /* Practice questions */
  if(has('practice question','quiz me','test me','questions on','exam questions')){
    const topic=mubotTopicAfter(q,['give me','practice','questions','question','quiz me','test me','exam','on','about','for','please'])||'general knowledge';
    const key=Object.keys(MUBOT_TOPICS).find(k=>topic.includes(k));
    if(key)return `📚 Practice questions on ${key} — try them first, then ask me “answers” or explain any one:\n\n1. Define ${key} in your own words.\n2. List three key points about ${key}.\n3. Give two examples connected to ${key}.\n4. Why is ${key} important in daily life?\n5. Explain ${key} to a younger student in 3 sentences.\n\nWant the model answers? Type “explain ${key}” and compare with yours.`;
    return `📚 Practice questions on ${topic}:\n\n1. Define ${topic} in your own words.\n2. List three important facts about ${topic}.\n3. Give two real-life examples of ${topic}.\n4. What are the advantages and disadvantages connected to ${topic}?\n5. Write a short paragraph explaining ${topic} to a friend.\n\nAnswer them, then paste your answers here and I will check and correct them step by step.`;}
  /* Summarize pasted text */
  if(has('summarize','summarise','summary of','shorten this')){
    const body=text.replace(/^[^:]*?(summarize|summarise|summary of|shorten this)[:\s]*/i,'').trim();
    if(body.length<80)
      return 'Paste the full text after “summarize this:” and I will shorten it for you.\n\nExample:\nsummarize this: [paste your long passage here]';
    const sentences=body.split(/(?<=[.!?])\s+/).filter(s=>s.trim().length>15);
    const words={};
    body.toLowerCase().replace(/[^a-z\s]/g,' ').split(/\s+/)
      .filter(w=>w.length>4).forEach(w=>words[w]=(words[w]||0)+1);
    const scored=sentences.map((s,i)=>({s,i,
      score:s.toLowerCase().split(/\s+/).reduce((a,w)=>a+(words[w]||0),0)}))
      .sort((a,b)=>b.score-a.score).slice(0,Math.min(4,sentences.length))
      .sort((a,b)=>a.i-b.i);
    const keys=Object.entries(words).sort((a,b)=>b[1]-a[1]).slice(0,6).map(e=>e[0]);
    return `📄 Summary:\n\n${scored.map(x=>x.s.trim()).join(' ')}\n\n🔑 Key words: ${keys.join(', ')}\n\nThis is an automatic summary from your text — read the original too before your exam or submission.`;}
  /* Linear equation solver with working */
  const eq=q.match(/solve\s+(-?\d*\.?\d*)\s*x\s*([+-]\s*\d+\.?\d*)?\s*=\s*(-?\d+\.?\d*)/);
  if(eq){
    let a=eq[1]===''?1:eq[1]==='-'?-1:parseFloat(eq[1]);
    const b=eq[2]?parseFloat(eq[2].replace(/\s/g,'')):0;
    const c=parseFloat(eq[3]);
    if(a===0)return 'That equation has no x term to solve. Check the question and type it again, e.g. “solve 2x + 3 = 11”.';
    const rhs=c-b,x=rhs/a;
    return `🧮 Let us solve it step by step:\n\n${mubotNum(a)}x ${b>=0?'+':'−'} ${mubotNum(Math.abs(b))} = ${mubotNum(c)}\n\nStep 1: Move ${mubotNum(Math.abs(b))} to the other side (sign changes):\n${mubotNum(a)}x = ${mubotNum(c)} ${b>=0?'−':'+'} ${mubotNum(Math.abs(b))} = ${mubotNum(rhs)}\n\nStep 2: Divide both sides by ${mubotNum(a)}:\nx = ${mubotNum(rhs)} ÷ ${mubotNum(a)}\n\n✅ x = ${mubotNum(Math.round(x*1e10)/1e10)}\n\nCheck: ${mubotNum(a)} × ${mubotNum(Math.round(x*1e10)/1e10)} ${b>=0?'+':'−'} ${mubotNum(Math.abs(b))} = ${mubotNum(c)} ✓`;}
  /* Percentage of */
  const pct=q.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+([\d,]+(?:\.\d+)?)/);
  if(pct){const p=parseFloat(pct[1]),n=parseFloat(pct[2].replace(/,/g,''));
    return `🧮 Working:\n${mubotNum(p)}% of ${mubotNum(n)} = (${mubotNum(p)} ÷ 100) × ${mubotNum(n)}\n= ${mubotNum(p/100)} × ${mubotNum(n)}\n\n✅ Answer: ${mubotNum(Math.round(p*n/100*1e10)/1e10)}`;}
  /* Square / square root */
  const sq=q.match(/square root of\s+([\d,]+(?:\.\d+)?)/);
  if(sq){const n=parseFloat(sq[1].replace(/,/g,''));
    return `🧮 √${mubotNum(n)} = ${mubotNum(Math.round(Math.sqrt(n)*1e10)/1e10)}\n\nBecause ${mubotNum(Math.round(Math.sqrt(n)*1e10)/1e10)} × itself = ${mubotNum(n)}.`;}
  /* Plain arithmetic */
  if(has('calculate','what is','how much is','solve','+','*','/','×','÷')||
     /^\s*[\d(]/.test(q)){
    const expr=(q.match(/-?[\d(][\d\s.,+\-*/()×÷x%^*]*/)||[])[0];
    if(expr&&/[+\-*/×÷x%^]/.test(expr.replace(/^\s*-/,''))){
      const ans=mubotCalc(expr);
      if(ans!==null)
        return `🧮 ${expr.trim().replace(/\*/g,'×').replace(/\//g,'÷')} = ${mubotNum(ans)}\n\nWant the step-by-step working for a school question? Type the full question and I will break it down.`;}}
  /* Date / time */
  if(has('today','date','what day','what time','time now','current time')){
    const now=new Date();
    const d=now.toLocaleDateString('en-NG',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    const t=now.toLocaleTimeString('en-NG',{hour:'numeric',minute:'2-digit'});
    return `📅 Today is ${d}.\n🕐 The time on this phone is ${t}.`;}
  /* Translation */
  if(has('translate','in igbo','in yoruba','in hausa','in french','in spanish','how do you say')){
    const lang=['igbo','yoruba','hausa','french','spanish'].find(l=>q.includes(l));
    const phrase=Object.keys(MUBOT_PHRASES).sort((a,b)=>b.length-a.length)
      .find(p=>q.includes(p));
    if(lang&&phrase)
      return `🌍 “${phrase}” in ${lang.charAt(0).toUpperCase()+lang.slice(1)} is:\n\n“${MUBOT_PHRASES[phrase][lang]}”\n\nI know simple phrases in Igbo, Yoruba, Hausa, French and Spanish — try “good morning”, “how are you” or “congratulations”.`;
    return 'I can translate simple phrases into Igbo, Yoruba, Hausa, French and Spanish.\n\nTry: “Translate thank you to Igbo” or “How do you say good morning in Yoruba?”\n\nPhrases I know: hello, thank you, good morning, good night, how are you, goodbye, please, yes, no, welcome, congratulations.';}
  /* Caption */
  if(has('caption')){
    const topic=mubotTopicAfter(q,['write','a','caption','for','about','on','please','give me','instagram','facebook','tiktok','status'])||'my new post';
    const tags=topic.split(/\s+/).filter(w=>w.length>2).slice(0,3)
      .map(w=>'#'+w.replace(/[^a-z0-9]/g,'')).join(' ');
    return `✍️ Captions for ${topic} — pick your favourite:\n\n1. “${topic.charAt(0).toUpperCase()+topic.slice(1)} — small steps every day, big results tomorrow. 💪✨ ${tags} #MuChat”\n\n2. “Grateful for the journey. ${topic.charAt(0).toUpperCase()+topic.slice(1)} loading… stay tuned! 🔥 ${tags}”\n\n3. “They said it was impossible. Watch me. 😎 ${tags} #NeverGiveUp”\n\nTell me the mood — funny, business, birthday, or motivational — and I will write more in that style.`;}
  /* Message writing */
  if(has('write a message','write message','birthday message','apology','apologize','thank you message','invitation','advert','promote my')){
    if(has('birthday'))
      return '🎂 Birthday message:\n\n“Happy birthday! 🎉 May this new year bring you good health, open doors, and plenty of reasons to smile. Enjoy your day to the fullest — you deserve it! 🎂✨”\n\nTell me the person\u2019s name and I will personalise it.';
    if(has('apolog'))
      return '🙏 Apology message:\n\n“I am really sorry for what happened. I did not mean to hurt or disappoint you. Please forgive me — I value you and I will do better. Can we talk when you are ready?”\n\nTell me what happened and I will make it fit the situation.';
    if(has('advert','promote'))
      return '📣 Advert message template:\n\n“🔥 New arrival! Quality you can trust at a price you will love. Send me a message on MuChat to order yours today — delivery available. Don\u2019t miss out! 🛍️”\n\nTell me what you sell and the price, and I will write the full advert.';
    return '✍️ Here is a message you can use:\n\n“Hello! I hope you are doing well. I just wanted to reach out and say thank you for your support. Let us keep in touch — better days are ahead for us. 🙏✨”\n\nTell me who it is for and the occasion (birthday, business, apology, invitation) and I will write it exactly for that.';}
  /* Business ideas */
  if(has('business idea','business ideas','make money','start a business','side hustle')){
    const topic=mubotTopicAfter(q,['business','ideas','idea','for','about','make money','start a','side hustle','please','give me']);
    return `💡 Business ideas${topic?' for '+topic:''} you can start small:\n\n1. Social media management for local shops — help them post and reply to customers.\n2. AI video / short video editing for businesses and creators.\n3. Mini importation / reselling trending items on status and groups.\n4. Food/snacks delivery in your area with MuChat orders.\n5. Phone accessories, data/airtime resale, or printing & design services.\n6. Tutoring younger students in a subject you know well.\n\nStart-up steps:\n• Pick ONE idea you enjoy.\n• Start with people around you; post samples on your MuChat status daily.\n• Keep records of money in and out.\n• Reinvest profit before spending it.\n\nTell me your skills and how much you can start with, and I will build a simple plan.`;}
  /* MuChat help */
  if(has('how do i','how to','help me use muchat','use muchat')||q==='help'){
    if(has('add contact','add a contact','new contact','add someone','add person','save contact'))
      return '📱 To add a contact on MuChat:\n\n1. Tap the green + button on the Chats home.\n2. Tap Add contact / New contact.\n3. Type any name you like + their phone number (username is optional).\n4. Save. If that number is on MuChat, you can chat and call them straight away.\n\nNobody appears in your contacts until you add them yourself.';
    if(has('group'))
      return '👥 To create a group:\n\n1. Tap the green + button.\n2. Choose New group.\n3. Pick people from your added contacts.\n4. Give the group a name and create it.\n\nYou can also make group voice/video calls with up to 5 people.';
    if(has('status'))
      return '⭕ To post a status:\n\n1. Go to Updates.\n2. Tap the green camera button (photo/video) or pencil (text).\n3. Add a caption if you like, then tap send.\n\nYour status shows for 24 hours, and you can see who viewed it.';
    if(has('call'))
      return '📞 To call on MuChat:\n\n1. Open the person\u2019s chat.\n2. Tap the phone icon for voice call or camera icon for video call.\n\nPeople in other countries can call you too. Both phones need good data, and MuChat must be open to receive the call ring.';
    if(has('profile picture','change my picture','change picture','profile photo'))
      return '🖼️ To change your profile picture:\n\n1. Tap the three dots ⋮ → Settings.\n2. Tap your big profile picture.\n3. Choose any picture from your gallery or camera — big pictures shrink automatically, no “file too large” error.\n4. Crop and save.';
    if(has('login','sign in','deleted','downloaded back','password'))
      return '🔐 MuChat login:\n\n• Normal opening: sign in once and you stay signed in — no login every time.\n• If you delete MuChat and download it back, it will ask for your old username/phone + password. Type them yourself; it will not log in automatically.\n• Forgot password? Tap “Forgot password?” and answer your favorite color/food question — no code needed.\n\nNever share your password with anyone.';
    if(has('install','download muchat','home screen'))
      return '⬇️ To install MuChat:\n\n1. Open the MuChat link in Chrome.\n2. Tap the three dots in Chrome → Install app / Add to Home screen.\n3. The green MuChat icon will appear on your home screen like a normal app.\n\nNo Play Store or Apple Store needed.';
    if(has('block'))
      return '🚫 To block someone: open their chat → tap their name at the top (or chat menu) → Block. They will not be able to message you, and their status is hidden from you. You can unblock anytime in Settings → Privacy → Blocked accounts.';
    if(has('theme','dark','light'))
      return '🎨 To change theme: three dots ⋮ → Settings → Theme. Choose Light, Dark, or System (follows your phone).';
    if(has('voice note'))
      return '🎤 To send a voice note: open a chat, press and hold the green microphone button, speak, then release to send. Slide left to cancel, slide up to lock for a long recording.';
    return '📱 MuChat help — ask me things like:\n\n• “How do I add a contact?”\n• “How do I create a group?”\n• “How do I post status?”\n• “How do I make a video call?”\n• “How do I change my profile picture?”\n• “I deleted the app, how do I login?”\n• “How do I install MuChat?”\n\nYou can also send me a picture (📎) or voice note (🎤). Or tap “Help my assignment” for school work. What do you need?';}
  /* Study topics */
  if(has('explain','what is','what are','define','meaning of','tell me about','who is','who was')){
    const key=Object.keys(MUBOT_TOPICS).sort((a,b)=>b.length-a.length)
      .find(k=>q.includes(k));
    if(key)return '📚 '+MUBOT_TOPICS[key]+'\n\nWant practice questions on this? Type “practice questions on '+key+'”.';
    const topic=mubotTopicAfter(q,['explain','what is','what are','define','meaning of','tell me about','who is','who was','please','to me']);
    return `Good question${topic?' about “'+topic+'”':''}. I need an internet connection to reply; my brain is built-in with no live browsing, so I cannot guarantee every topic — but I know many school basics well.\n\nTry me on: photosynthesis, gravity, water cycle, electricity, cell, atom, fractions, algebra, democracy, noun/verb/adjective, climate change, digestion, ecosystem, solar system, Nigeria independence.\n\nOr paste your textbook passage and say “summarize this”, and I will break it down step by step. Always confirm important answers with your teacher/textbook.`;}
  /* Advice / feelings */
  if(has('i am sad','i feel sad','stressed','tired of','give up','depressed','lonely'))
    return 'I am sorry you feel this way. 💚 Please remember: hard days do not last forever, and asking for help is strength, not weakness.\n\nSmall steps that can help today:\n• Talk to someone you trust — family, a friend, or a teacher.\n• Rest, drink water, and take a short walk.\n• Write down one small thing you can do next, and do only that.\n\nIf you ever feel you might harm yourself, please tell a trusted person near you immediately or go to the nearest hospital. You matter.';
  if(has('study tips','how to study','pass my exam','read for exam'))
    return '📚 Study tips that work:\n\n1. Study in short sessions (25 minutes, then 5 minutes rest).\n2. Teach what you learned to someone else — or explain it to me here.\n3. Do past/practice questions; do not only read.\n4. Write key points from memory, then check.\n5. Sleep well before the exam; cramming all night reduces memory.\n\nTell me the subject and I will give you practice questions.';
  if(has('save money','saving money'))
    return '💰 Saving money, simple plan:\n\n1. When money comes, save first — even ₦500 counts.\n2. Separate needs (food, transport, data) from wants.\n3. Write every spending down for one week; you will see where money leaks.\n4. Set one clear goal and a date.\n\nSmall and steady beats big and once.';
  /* Identity / greeting / thanks / bye / joke */
  if(has('who are you','your name','are you ai','are you meta','mubot'))
    return 'I am Mubot 🤖 — MuChat\u2019s own smart AI assistant, created for MuChat by Muoneke Azubuike Barrack.\n\nI help with assignments, captions, maths, business ideas, translations and using MuChat. You can send me pictures (📎/📷) and voice notes (🎤) too. I reply only when your data/internet is on; my brain is built into MuChat and I do not live-browse for news or prices — and I can make mistakes, so check important answers. Say “explain more”, “give example”, “shorter”, “continue” or “quiz me on it” and I will remember our conversation.';
  if(has('joke','make me laugh','funny'))
    return MUBOT_JOKES[mubotJokeIdx++%MUBOT_JOKES.length]+'\n\nWant another one? Just say “joke” again.';
  if(/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(q))
    return `Hello${name?' '+name:''}! 👋 I am Mubot, your MuChat AI assistant.\n\nWhat shall we do — assignment, caption, maths, business idea, or MuChat help?`;
  if(has('thank you','thanks','daalu','e se','na gode'))
    return 'You are welcome! 😊 I am always here above the green + button whenever you need help.';
  if(has('bye','goodbye','good night','see you'))
    return 'Goodbye for now! 👋 Tap Mubot anytime you need help with assignments, captions or MuChat.';
  if(has('my name is')){
    const nm=text.split(/my name is/i)[1].trim().replace(/[.!]+$/,'');
    return `Nice to meet you, ${nm}! 😊 I will remember you in this chat. What can I help you with today?`;}
  if(has('what is my name','my name?'))
    return me&&me.display_name
      ?`Your MuChat name is ${me.display_name}. 😊`
      :'I do not know your name yet — tell me “my name is …” and I will remember it in this chat.';
  /* Fallback */
  return `I want to help with that${name?', '+name:''}. I need an internet connection to reply; my brain is built into MuChat with no live browsing, so I cannot guarantee every question — but I am strong at:\n\n📚 Assignments: “Explain photosynthesis”, “Solve 2x + 3 = 11”, “Write an essay about my school”, “Practice questions on fractions”\n🧮 Maths: “Calculate 15% of 50000”\n✍️ Writing: “Write a caption for my new wig business”\n💡 Ideas: “Give me business ideas”\n🌍 Translation: “Translate thank you to Yoruba”\n📱 MuChat: “How do I add a contact?”\n\nTry asking in one of those ways, and always check important answers with your teacher or textbook.`;}
(function bindMubot(){
  const fab=$('#mubotFab');if(fab)fab.onclick=openMubot;
  const back=$('#muBack');if(back)back.onclick=closeMubot;
  const send=$('#muSend');if(send)send.onclick=()=>mubotSend();
  const inp=$('#muInput');
  if(inp){
    inp.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();mubotSend();}});
    inp.addEventListener('input',()=>{
      inp.style.height='auto';
      inp.style.height=Math.min(110,inp.scrollHeight)+'px';});}
  const attach=$('#muAttach');
  if(attach)attach.onclick=()=>{const f=$('#muImgFile');if(f)f.click();};
  const camera=$('#muCamera');
  if(camera)camera.onclick=()=>{const f=$('#muCameraFile');if(f)f.click();};
  const imgFile=$('#muImgFile');
  if(imgFile)imgFile.onchange=e=>{
    const f=e.target.files&&e.target.files[0];e.target.value='';
    mubotPickPicture(f);};
  const camFile=$('#muCameraFile');
  if(camFile)camFile.onchange=e=>{
    const f=e.target.files&&e.target.files[0];e.target.value='';
    mubotPickPicture(f);};
  const previewX=$('#muPreviewX');
  if(previewX)previewX.onclick=()=>mubotClearPreview();
  const mic=$('#muMic');
  if(mic)mic.onclick=()=>mubotToggleVoice();
  const recCancel=$('#muRecCancel');
  if(recCancel)recCancel.onclick=()=>mubotStopVoice(true);
  const recSend=$('#muRecSend');
  if(recSend)recSend.onclick=()=>mubotStopVoice(false);
  const clear=$('#muClear');
  if(clear)clear.onclick=()=>{
    mubotStopVoice(true);mubotClearPreview();
    if(mubotQueueTimer){clearInterval(mubotQueueTimer);mubotQueueTimer=null;}
    mubotCtx={topic:'',subject:'',lastQ:'',lastA:'',mode:'',quizAnswers:'',quizAwait:null,flashTopic:''};
    mubotHistory=[];mubotSave();mubotHistory=null;mubotLoad();mubotSave();
    mubotRender();mubotQueueNotice();toast('Mubot chat cleared.');};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){const s=$('#mubotScreen');
      if(s&&!s.classList.contains('hidden'))closeMubot();}});
})();

