'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
try{for(const line of fs.readFileSync(path.join(__dirname,'.env'),'utf8').split(/\r?\n/)){const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);if(m&&!(m[1] in process.env))process.env[m[1]]=m[2].replace(/^["']|["']$/g,'');}}catch{}
const PORT=process.env.PORT||3000;
const DATA_DIR=process.env.DATA_DIR||path.join(__dirname,'data');
const DB=path.join(DATA_DIR,'chatapp.json');
const PUB=path.join(__dirname,'public');
const MEDIA_DIR=path.join(DATA_DIR,'media');
fs.mkdirSync(MEDIA_DIR,{recursive:true});
const empty=()=>({profiles:[],credentials:[],sessions:[],conversations:[],conversation_members:[],messages:[],statuses:[],status_views:[],channels:[],channel_followers:[],channel_posts:[],channel_reads:[],contacts:[],events:[],reactions:[],starred:[],blocks:[],calls:[],group_calls:[],device_keys:[],broadcasts:[]});
let db=empty();try{db={...empty(),...JSON.parse(fs.readFileSync(DB,'utf8'))};}catch{}
function save(){const t=DB+'.tmp';fs.writeFileSync(t,JSON.stringify(db,null,2));fs.renameSync(t,DB);}
const now=()=>new Date().toISOString();
const id=()=>crypto.randomUUID();
const presence=new Map(); // user_id -> timestamp ms (in memory)
const typing=new Map();   // conversation_id -> Map(user_id -> until ms)
const attempts=new Map(); // ip|username -> {n,until}
const ONLINE_MS=15000;
function json(res,code,obj){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
function body(req){return new Promise((resolve,reject)=>{let s='';req.on('data',c=>{s+=c;if(s.length>3500000){reject(new Error('too large'));req.destroy();}});req.on('end',()=>{try{resolve(s?JSON.parse(s):{});}catch{reject(new Error('bad json'));}});});}
const profileById=uid=>db.profiles.find(p=>p.id===uid);
// Worldwide numbers: stored/matched in full international form
// (+234 Nigeria, +233 Ghana, +44 UK, +1 US/Canada, +91 India, ...).
// The UI country-code selector sends the full +code form; a Nigerian
// local 0803… number is still understood as +234 for old contacts.
function normalizePhone(raw){let v=String(raw||'').trim().replace(/[\s\-().]/g,'');if(!v)return'';
  if(v.startsWith('00'))v='+'+v.slice(2);
  else if(v.startsWith('+')){}
  else if(/^0\d{10}$/.test(v))v='+234'+v.slice(1); // Nigerian local number
  else if(/^234\d{10}$/.test(v))v='+'+v;
  else if(/^\d{7,15}$/.test(v))v='+'+v;
  // People often write +234 (0)803… / +44 (0)7700…: drop the trunk 0
  // after the country code for countries that use one.
  const trunk=v.match(/^\+(234|233|254|27|44|237|225|221|20|251|255|256|260|263|244|212|213|223|226|227|229|228|231|232|224|250|258|267|264|265|243|242|241|235|249|218|216|92|880|62|63|49|33|34|353|351|90|86|82|61|64)0(\d+)$/);
  if(trunk)v='+'+trunk[1]+trunk[2];
  return /^\+[1-9]\d{7,14}$/.test(v)?v:null;}
// Login "knows everything": one identifier field accepts a username
// (any case, optional @, stray spaces) OR a phone number in any format
// (0803…, +234 803…, 0044…, spaces/dashes) with an optional country
// code for local numbers from other countries. One phone number = one
// account, one username = one account (case-insensitive), like WhatsApp.
const normalizeUsername=raw=>String(raw||'').trim().replace(/\s+/g,'').replace(/^@+/,'').toLowerCase();
function phoneFromIdentifier(identifier,countryCode){
  const raw=String(identifier||'').trim();
  const compact=raw.replace(/[\s\-().]/g,'');
  if(!/^[+\d][\d]*$/.test(compact))return null; // not phone-shaped
  if(compact.startsWith('+')||compact.startsWith('00'))return normalizePhone(raw);
  const digits=compact.replace(/^\+/,'');
  if(digits.length<7)return null;
  const code=String(countryCode||'').trim().replace(/[\s\-().]/g,'');
  // A chosen country (e.g. UK +44 with local 07700…) wins over the
  // Nigerian-local guess, which would otherwise claim any 0… number.
  if(/^\+\d{1,4}$/.test(code)&&code!=='+234')
    return normalizePhone(code+digits.replace(/^0/,'')); // drop trunk 0
  // Nigerian local / bare international forms normalizePhone already knows.
  if(/^0\d{10}$/.test(digits)||/^234\d{10}$/.test(digits))return normalizePhone(raw);
  if(/^\+\d{1,4}$/.test(code))
    return normalizePhone(code+digits.replace(/^0/,'')); // drop trunk 0
  return normalizePhone(raw);}
function profileByIdentifier(identifier,countryCode){
  const phone=phoneFromIdentifier(identifier,countryCode);
  if(phone){const byPhone=db.profiles.find(x=>x.phone&&x.phone===phone);
    if(byPhone)return byPhone;}
  const username=normalizeUsername(identifier);
  if(username)return db.profiles.find(x=>String(x.username||'').toLowerCase()===username)||null;
  return null;}
const PHONE_TAKEN_MSG='This phone number is already used for a MuChat account. Sign in instead.';
// Privacy settings (Version 1): last seen/online, profile photo and
// About can be Everyone or Nobody; read receipts can be off (reciprocal:
// you do not send blue ticks and you do not see other people's either).
// Enforced here on the server in every profile/message response.
const privacyOf=p=>({last_seen:['everyone','nobody'].includes(p&&p.privacy_last_seen)?p.privacy_last_seen:'everyone',
  photo:['everyone','nobody'].includes(p&&p.privacy_photo)?p.privacy_photo:'everyone',
  about:['everyone','contacts','nobody'].includes(p&&(p.about_audience||p.privacy_about))?(p.about_audience||p.privacy_about):'everyone',
  read_receipts:!(p&&p.read_receipts===false)});
// About ("Share what you're up to...") can expire after 1 hour / 1 day /
// 1 week (or stay always) and can be shown to Everyone, My contacts or
// Nobody. Expiry and audience are enforced here on the server in every
// profile response (settings bubble, contact info, select-contact list).
const ABOUT_DURATIONS={'1h':3600,'1hour':3600,'1day':86400,'1week':604800,'always':0};
const aboutExpired=p=>!!(p&&p.about_expires_at&&new Date(p.about_expires_at)<=new Date());
function isContactOf(ownerId,viewerId){
  if(!ownerId||!viewerId||ownerId===viewerId)return true;
  if(db.contacts.some(c=>(c.owner_id===ownerId&&c.linked_user_id===viewerId)||
    (c.owner_id===viewerId&&c.linked_user_id===ownerId)))return true;
  return db.conversations.some(c=>!c.is_group&&isMember(c.id,ownerId)&&isMember(c.id,viewerId));}
function aboutVisible(p,viewerId){
  if(!p||!p.about||aboutExpired(p))return false;
  if(viewerId&&p.id===viewerId)return true;
  const aud=privacyOf(p).about;
  if(aud==='nobody')return false;
  if(aud==='contacts')return isContactOf(p.id,viewerId);
  return true;}
const blockedBy=(blockerId,blockedId)=>db.blocks.some(b=>b.blocker_id===blockerId&&b.blocked_id===blockedId);
const blockBetween=(a,b)=>a!==b&&(blockedBy(a,b)||blockedBy(b,a));
const publicProfile=(p,selfId)=>{if(!p)return null;
  const isSelf=!!(selfId&&p.id===selfId);const priv=privacyOf(p);
  return{id:p.id,username:p.username,display_name:p.display_name,
  avatar_url:(isSelf||priv.photo==='everyone')?(p.avatar_url||''):'',
  about:aboutVisible(p,selfId)?(p.about||''):'',
  ...(isSelf?{phone:p.phone||'',needs_phone:!p.phone,theme:p.theme||'dark',privacy:priv,
about_duration:p.about_duration||'always',about_audience:priv.about,
    about_expires_at:aboutExpired(p)?null:(p.about_expires_at||null),
    ...securityQuestionInfo(db.credentials.find(c=>c.user_id===p.id))}:{}),
  ...(selfId&&!isSelf?{blocked_by_me:blockedBy(selfId,p.id)}:{}),
  has_e2e_key:db.device_keys.some(k=>k.user_id===p.id),
  last_seen_at:(isSelf||priv.last_seen==='everyone')?p.last_seen_at:null,
  online:(isSelf||priv.last_seen==='everyone')&&Date.now()-(presence.get(p.id)||0)<ONLINE_MS};};

const STATUS_MAX_BYTES=80*1024*1024; // 80 MB per status video/media file
const STATUS_MIME={ 'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif',
  'video/mp4':'.mp4','video/webm':'.webm','video/quicktime':'.mov','video/3gpp':'.3gp',
  'audio/webm':'.webm','audio/ogg':'.ogg','audio/mp4':'.m4a','audio/mpeg':'.mp3','audio/wav':'.wav','audio/x-m4a':'.m4a','audio/aac':'.aac'};
function statusMediaType(mime){return mime.startsWith('image/')?'image':mime.startsWith('video/')?'video':'voice';}
function statusView(st,me){const views=db.status_views.filter(v=>v.status_id===st.id);
  return{id:st.id,user_id:st.user_id,
  media_url:st.media_file?('/media/'+st.media_file):(st.media_url||''),
  media_type:st.media_type||(st.media_url?'image':'text'),
  caption:st.caption||'',text:st.text||'',background:st.background||'',
  text_overlay:st.text_overlay||'',music_name:st.music_name||'',created_at:st.created_at,expires_at:st.expires_at,
  viewed_by_me:!!(me&&views.some(v=>v.viewer_id===me.id)),
  views_count:(me&&st.user_id===me.id)?views.length:null,
  profile:publicProfile(profileById(st.user_id),me&&me.id)};}
function cleanupExpiredStatuses(){const t=now();let changed=false;
  const expiredIds=new Set();
  db.statuses=db.statuses.filter(st=>{if(st.expires_at>t)return true;
    changed=true;expiredIds.add(st.id);
    if(st.media_file){try{fs.unlinkSync(path.join(MEDIA_DIR,path.basename(st.media_file)));}catch{}}
    return false;});
  const liveIds=new Set(db.statuses.map(st=>st.id));
  const before=db.status_views.length;
  db.status_views=db.status_views.filter(v=>liveIds.has(v.status_id)&&!expiredIds.has(v.status_id));
  if(db.status_views.length!==before)changed=true;
  if(changed)save();return changed;}
setInterval(()=>{try{cleanupExpiredStatuses();}catch{}},30*60*1000).unref();
function makeStatus(me,fields){const st={id:id(),user_id:me.id,media_url:'',media_file:'',media_type:'text',
  caption:'',text:'',background:'',text_overlay:'',music_name:'',...fields,created_at:now(),
  expires_at:new Date(Date.now()+24*3600*1000).toISOString()};
  db.statuses.push(st);save();return st;}
function hashPassword(pw,salt){return crypto.scryptSync(pw,salt,64).toString('hex');}
// ---- account recovery: favorite color/food question, no code ----
function verifySecret(given,salt,hashHex){
  if(!salt||!hashHex)return false;
  const a=Buffer.from(hashPassword(String(given||''),salt)),b=Buffer.from(hashHex);
  return a.length===b.length&&crypto.timingSafeEqual(a,b);}
const verifyPassword=(cred,pw)=>!!cred&&verifySecret(pw,cred.salt,cred.password_hash);
// ---- security question (favorite color / food) replaces recovery code ----
// Muoneke asked for no code again: to change a forgotten password the
// user answers their own question, e.g. "What is your favorite color?"
// or "What is your favorite food?". Only a scrypt hash of the normalized
// answer (trim, lowercase, collapse spaces) is stored, never the answer.
const SECURITY_QUESTIONS={
  favorite_color:'What is your favorite color?',
  favorite_food:'What is your favorite food?',
  favorite_animal:'What is your favorite animal?',
  favorite_city:'What is your favorite city?'};
const normalizeSecurityAnswer=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
function securityQuestionInfo(cred){
  const key=cred&&SECURITY_QUESTIONS[cred.security_question]&&cred.security_answer_hash
    ?cred.security_question:null;
  return{has_security_question:!!key,needs_security_question:!key,
    security_question:key,security_question_text:key?SECURITY_QUESTIONS[key]:''};}
function setSecurityQuestion(cred,question,answer){
  cred.security_question=question;
  cred.security_answer_salt=crypto.randomBytes(16).toString('hex');
  cred.security_answer_hash=hashPassword(normalizeSecurityAnswer(answer),cred.security_answer_salt);
  cred.security_question_set_at=now();}
const verifySecurityAnswer=(cred,answer)=>!!cred&&!!cred.security_answer_hash&&
  verifySecret(normalizeSecurityAnswer(answer),cred.security_answer_salt,cred.security_answer_hash);
function validSecurityInput(b){
  const question=String((b&&b.security_question)||'').trim();
  const answer=normalizeSecurityAnswer(b&&b.security_answer);
  if(!SECURITY_QUESTIONS[question])
    return{error:'Choose your security question: your favorite color or your favorite food.',code:'security_question_needed'};
  if(answer.length<2)
    return{error:'Enter your answer. Choose an answer only you know, and do not share it.',code:'security_answer_needed'};
  if(answer.length>80)
    return{error:'That answer is too long. Keep it short so you can remember it.',code:'security_answer_too_long'};
  return{question,answer};}
function setPassword(cred,pw){cred.salt=crypto.randomBytes(16).toString('hex');
  cred.password_hash=hashPassword(pw,cred.salt);cred.password_changed_at=now();}
// Rate limiting shared by login / reset / password changes.
function rateLimited(key){const a=attempts.get(key);return !!(a&&a.until>Date.now());}
function noteFailedAttempt(key,max){const a=attempts.get(key)||{n:0,until:0};
  a.n++;if(a.n>=max){a.until=Date.now()+5*60*1000;a.n=0;}attempts.set(key,a);}
// Sign in once, stay signed in: sessions last a year and slide forward on
// use, so leaving/closing/reopening the app (or the installed PWA) never
// asks for login again. Only explicit logout (or expiry after a year of
// no use at all) ends a session. Tokens are still stored hashed only.
const SESSION_MS=365*24*3600*1000;
function deviceLabel(req,bodyLabel){
  const given=String(bodyLabel||'').trim().slice(0,80);
  if(given)return given;
  const ua=String((req&&req.headers&&req.headers['user-agent'])||'');
  const os=/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'Mac'
    :/Android/i.test(ua)?'Android phone':/iPhone|iPad/i.test(ua)?'iPhone/iPad'
    :/Linux/i.test(ua)?'Linux':'this device';
  const br=/Edg\//i.test(ua)?'Edge':/Chrome\//i.test(ua)?'Chrome'
    :/Firefox\//i.test(ua)?'Firefox':/Safari\//i.test(ua)?'Safari':'browser';
  return br+' on '+os;}
function makeSession(userId,req,bodyLabel){const token=crypto.randomBytes(32).toString('hex');
  db.sessions=db.sessions.filter(s=>new Date(s.expires_at)>new Date());
  db.sessions.push({id:id(),token_hash:crypto.createHash('sha256').update(token).digest('hex'),user_id:userId,
    device_label:deviceLabel(req,bodyLabel),
    created_at:now(),last_used_at:now(),expires_at:new Date(Date.now()+SESSION_MS).toISOString()});save();return token;}
function currentSession(req){const t=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!t)return null;
  const h=crypto.createHash('sha256').update(t).digest('hex');
  return db.sessions.find(x=>x.token_hash===h&&new Date(x.expires_at)>new Date())||null;}
function authUser(req){const t=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!t)return null;
  const h=crypto.createHash('sha256').update(t).digest('hex');
  const s=db.sessions.find(x=>x.token_hash===h&&new Date(x.expires_at)>new Date());if(!s)return null;
  const p=profileById(s.user_id);if(!p)return null;
  // Sliding refresh: any use pushes expiry back out to a full year.
  // Existing (e.g. old 30-day) sessions are extended the same way.
  // Only write when expiry actually moves by a day or more, so the
  // 2-second polling does not rewrite the DB on every request.
  let dirty=false;
  if(!s.id){s.id=id();dirty=true;}
  if(!s.device_label){s.device_label=deviceLabel(req);dirty=true;}
  if(!s.last_used_at||Date.now()-new Date(s.last_used_at).getTime()>5*60*1000){
    s.last_used_at=now();dirty=true;}
  if(new Date(s.expires_at).getTime()<Date.now()+SESSION_MS-24*3600*1000){
    s.expires_at=new Date(Date.now()+SESSION_MS).toISOString();s.last_used_at=now();dirty=true;}
  if(dirty)save();
  presence.set(p.id,Date.now());p.last_seen_at=now();return p;}
const membersOf=cid=>db.conversation_members.filter(m=>m.conversation_id===cid);
const isMember=(cid,uid)=>membersOf(cid).some(m=>m.user_id===uid);
// Disappearing messages (per chat: off / 24 hours / 7 days). Only
// messages sent while the setting is on get an expiry; expired ones are
// removed lazily whenever chats/messages are read.
function cleanupDisappearing(){const t=now();
  const gone=new Set(db.messages.filter(m=>m.expires_at&&m.expires_at<=t).map(m=>m.id));
  if(!gone.size)return false;
  db.messages=db.messages.filter(m=>!gone.has(m.id));
  db.reactions=db.reactions.filter(r=>!gone.has(r.message_id));
  db.starred=db.starred.filter(x=>!gone.has(x.message_id));
  save();return true;}
function validDataUrl(v,kinds,maxChars){if(!v)return true;if(typeof v!=='string'||v.length>maxChars)return false;
  const kind=kinds.find(k=>v.startsWith('data:'+k+';base64,'));if(!kind)return false;
  const payload=v.slice(('data:'+kind+';base64,').length);
  return payload.length>=8&&/^[A-Za-z0-9+/]+={0,2}$/.test(payload);}
function tickFor(msg){const others=membersOf(msg.conversation_id).filter(m=>m.user_id!==msg.sender_id);
  if(!others.length)return 'sent';
  // Read receipts off is reciprocal: a sender with receipts off never
  // sees blue ticks, and a recipient with receipts off never sends them.
  const sender=profileById(msg.sender_id);
  const canRead=privacyOf(sender).read_receipts&&others.every(m=>{
    const rp=profileById(m.user_id);
    return privacyOf(rp).read_receipts&&m.last_read_at&&m.last_read_at>=msg.created_at;});
  if(canRead)return 'read';
  if(others.some(m=>(m.last_delivered_at&&m.last_delivered_at>=msg.created_at)||Date.now()-(presence.get(m.user_id)||0)<ONLINE_MS))return 'delivered';
  return 'sent';}
const REACTION_EMOJIS=['❤️','👍','😂','😮','😢','🙏'];
function reactionsFor(msg,viewerId){
  const list=db.reactions.filter(r=>r.message_id===msg.id);
  const byEmoji=new Map();
  for(const r of list){if(!byEmoji.has(r.emoji))byEmoji.set(r.emoji,[]);
    byEmoji.get(r.emoji).push(r);}
  return[...byEmoji.entries()].map(([emoji,rs])=>({emoji,count:rs.length,
    mine:!!(viewerId&&rs.some(r=>r.user_id===viewerId)),
    users:rs.map(r=>{const pr=profileById(r.user_id);
      return{user_id:r.user_id,display_name:pr?pr.display_name:''};})}))
    .sort((a,b)=>b.count-a.count||REACTION_EMOJIS.indexOf(a.emoji)-REACTION_EMOJIS.indexOf(b.emoji));}
function replyPreview(m){if(!m.reply_to_id)return null;
  const orig=db.messages.find(x=>x.id===m.reply_to_id&&x.conversation_id===m.conversation_id);
  if(!orig)return null;const sender=profileById(orig.sender_id);
  return{id:orig.id,sender_id:orig.sender_id,sender_name:sender?sender.display_name:'',type:orig.type,
    content:orig.deleted?'This message was deleted':orig.type==='e2e'?'🔒 Encrypted message':orig.content,
    deleted:!!orig.deleted};}
function publicMessage(m,viewerId){const sender=profileById(m.sender_id);
  return{id:m.id,conversation_id:m.conversation_id,sender_id:m.sender_id,sender_name:sender?sender.display_name:'',
    type:m.type,content:m.deleted?'This message was deleted':m.type==='e2e'?'':m.content,
    media_url:m.deleted||m.type==='e2e'?'':m.media_url,
    e2e:(!m.deleted&&m.type==='e2e'&&m.e2e)?m.e2e:null,
    created_at:m.created_at,expires_at:m.expires_at||null,tick:tickFor(m),reply_to_id:m.reply_to_id||null,reply_to:replyPreview(m),deleted:!!m.deleted,
    forwarded:!!m.forwarded,forwarded_from_name:m.forwarded_from_name||'',broadcast:!!m.broadcast_id,
    voice_duration:((m.type==='voice'||m.type==='e2e')&&m.voice_duration)?m.voice_duration:null,
    voice_peaks:((m.type==='voice'||m.type==='e2e')&&Array.isArray(m.voice_peaks))?m.voice_peaks:[],
    voice_listened_by_me:!!(viewerId&&Array.isArray(m.listened_by)&&m.listened_by.includes(viewerId)),
    voice_listened:!!(Array.isArray(m.listened_by)&&m.listened_by.some(uid=>uid!==m.sender_id)),
    reactions:m.deleted?[]:reactionsFor(m,viewerId),
    starred_by_me:!!(viewerId&&db.starred.some(x=>x.user_id===viewerId&&x.message_id===m.id))};}
function conversationView(conv,me){const mem=membersOf(conv.id);
  const others=mem.filter(m=>m.user_id!==me.id).map(m=>publicProfile(profileById(m.user_id),me.id)).filter(Boolean);
  const msgs=db.messages.filter(m=>m.conversation_id===conv.id);
  const last=msgs.length?msgs[msgs.length-1]:null;
  const myMem=mem.find(m=>m.user_id===me.id);
  const unread=msgs.filter(m=>m.sender_id!==me.id&&(!myMem.last_read_at||m.created_at>myMem.last_read_at)).length;
  const isSelf=!conv.is_group&&mem.length===1&&mem[0].user_id===me.id;
  const title=conv.is_group?conv.title:isSelf?(me.display_name+' (You)'):(others[0]?others[0].display_name:'Chat');
  const avatar=conv.is_group?'':isSelf?(me.avatar_url||''):(others[0]?others[0].avatar_url:'');
  const online=!conv.is_group&&(isSelf||(others[0]?others[0].online:false));
  const otherId=!conv.is_group&&!isSelf&&others[0]?others[0].id:null;
  const muted=!!(myMem&&myMem.muted_until&&new Date(myMem.muted_until)>new Date());
  return{id:conv.id,is_group:conv.is_group,is_self:isSelf,title,created_at:conv.created_at,avatar_url:avatar,online,
    pinned:!!(myMem&&myMem.pinned),favorite:!!(myMem&&myMem.favorite),
    archived:!!(myMem&&myMem.archived),muted,muted_until:muted?myMem.muted_until:null,
other_user_id:otherId,blocked_by_me:!!(otherId&&blockedBy(me.id,otherId)),
    disappearing_seconds:conv.disappearing_seconds||0,
    // E2E is 1-on-1 only for now. Groups/channels/status stay
    // server-readable and the UI must not claim a lock there.
    e2e_supported:!conv.is_group&&!!otherId&&db.device_keys.some(k=>k.user_id===otherId),
    e2e_device_count:otherId?db.device_keys.filter(k=>k.user_id===otherId).length:0,
    members:mem.map(m=>{const mp=profileById(m.user_id);
      const hideRead=m.user_id!==me.id&&(!privacyOf(mp).read_receipts||!privacyOf(me).read_receipts);
      return{...publicProfile(mp,me.id),role:m.role,
        last_read_at:hideRead?null:m.last_read_at};}),
    last_message:last?publicMessage(last,me.id):null,unread};}

// ---- Version 2 Part 2: end-to-end encryption (1-on-1) + desktop sync ----
// 1-on-1 text/photo/voice payloads are encrypted on the sender's device
// (ECDH P-256 per device + AES-GCM envelope) and stored here as
// ciphertext only. Groups, channels and status are NOT end-to-end
// encrypted yet and remain server-readable; the UI labels them honestly.
// Desktop sync: the same account signs in on a computer browser, chats /
// contacts / status / call history sync from this server by polling, and
// Settings lists linked devices (sessions) with revoke / sign-out-others.

// ---- Version 2 Part 1: 1-on-1 voice/video calls (WebRTC) ----
// Signaling (offer/answer/ICE candidates) is relayed through this server
// by authenticated polling and kept in memory only — SDP/candidates are
// useless after the call, so they are never written to the JSON DB. Call
// records (who/when/type/status/duration) ARE stored for call history.
// Media itself flows peer-to-peer between the two phones (WebRTC), so
// people in other countries can call each other. STUN helps phones find
// each other; some networks/countries also need a TURN relay, which can
// be configured with TURN_URL/TURN_USERNAME/TURN_CREDENTIAL env vars
// (a TURN server may cost money — none is purchased or required here).
const CALL_RING_MS=45000; // ringing timeout -> missed call
const callSignals=new Map(); // call_id -> {offer,answer,candidates:{caller:[],callee:[]}}
function iceServers(){
  const list=[{urls:'stun:stun.l.google.com:19302'},
              {urls:'stun:stun1.l.google.com:19302'}];
  const turnUrl=String(process.env.TURN_URL||'').trim();
  if(turnUrl){
    const entry={urls:turnUrl.split(',').map(u=>u.trim()).filter(Boolean)};
    if(process.env.TURN_USERNAME)entry.username=process.env.TURN_USERNAME;
    if(process.env.TURN_CREDENTIAL)entry.credential=process.env.TURN_CREDENTIAL;
    list.push(entry);}
  return list;}
function expireRingingCalls(){let changed=false;const t=Date.now();
  for(const c of db.calls){
    if(c.status==='ringing'&&t-new Date(c.started_at).getTime()>CALL_RING_MS){
      c.status='missed';c.ended_at=now();c.duration=0;changed=true;
      callSignals.delete(c.id);}}
  if(expireGroupRinging())changed=true;
  if(changed)save();return changed;}
setInterval(()=>{try{expireRingingCalls();}catch{}},10000).unref();
const activeCallFor=uid=>db.calls.find(c=>(c.caller_id===uid||c.callee_id===uid)&&
  (c.status==='ringing'||c.status==='accepted'))||activeGroupCallFor(uid);
function callDuration(c){
  if(c.duration!=null)return c.duration;
  if(c.answered_at&&c.ended_at)
    return Math.max(0,Math.round((new Date(c.ended_at)-new Date(c.answered_at))/1000));
  return 0;}
function callView(c,me){const outgoing=c.caller_id===me.id;
  const other=profileById(outgoing?c.callee_id:c.caller_id);
  return{id:c.id,caller_id:c.caller_id,callee_id:c.callee_id,type:c.type,
    status:c.status,end_reason:c.end_reason||'',direction:outgoing?'outgoing':'incoming',
    other_user_id:other?other.id:(outgoing?c.callee_id:c.caller_id),
    profile:publicProfile(other,me.id),
    started_at:c.started_at,answered_at:c.answered_at||null,
    ended_at:c.ended_at||null,duration:callDuration(c)};}
function signalsFor(c,me){const sig=callSignals.get(c.id)||{offer:null,answer:null,candidates:{caller:[],callee:[]}};
  const mine=c.caller_id===me.id?'caller':'callee';
  const theirs=mine==='caller'?'callee':'caller';
  return{offer:mine==='callee'?sig.offer:null,
         answer:mine==='caller'?sig.answer:null,
         candidates:sig.candidates[theirs]||[]};}

// ---- group voice/video calls: mesh WebRTC, max 5 people total ----
// One room, host + up to 4 others. Every pair of joined participants
// makes its own peer connection (mesh): the later joiner offers to each
// person already joined, who answers. Signaling is relayed per pair
// through server memory only (never stored); the room record (host,
// title, participants + statuses, duration) is stored for history.
// Mesh uses more data/battery than a 1-on-1 call, so 5 is the limit;
// everyone needs data + the app open (no push if fully closed), and
// some networks may need a TURN relay, same as 1-on-1 calls.
const GROUP_CALL_MAX=5;
const groupSignals=new Map(); // room_id -> [{seq,from,to,kind,sdp,candidate}]
let groupSignalSeq=0;
function groupRoomById(rid){return (db.group_calls||[]).find(r=>r.id===rid);}
function groupParticipant(room,uid){return room?room.participants.find(x=>x.user_id===uid):null;}
function groupActiveCount(room){return room.participants.filter(x=>['ringing','joined'].includes(x.status)).length;}
function activeGroupCallFor(uid){return (db.group_calls||[]).find(r=>r.status==='active'&&
  r.participants.some(x=>x.user_id===uid&&['ringing','joined'].includes(x.status)));}
function expireGroupRinging(){let changed=false;const t=Date.now();
  for(const room of(db.group_calls||[])){
    if(room.status!=='active')continue;
    for(const part of room.participants){
      if(part.status==='ringing'&&t-new Date(part.invited_at).getTime()>CALL_RING_MS){
        part.status='missed';part.left_at=now();changed=true;}}
    // Nobody joined and nobody still ringing: the room is over.
    if(!room.participants.some(x=>['ringing','joined'].includes(x.status))){
      room.status='ended';room.ended_at=room.ended_at||now();
      room.duration=room.duration!=null?room.duration:0;
      groupSignals.delete(room.id);changed=true;}}
  return changed;}
function groupCallDuration(room){
  if(room.duration!=null)return room.duration;
  if(room.ended_at)return Math.max(0,Math.round(
    (new Date(room.ended_at)-new Date(room.started_at))/1000));
  return 0;}
function groupCallView(room,me){
  const mine=groupParticipant(room,me.id);
  const host=profileById(room.host_id);
  return{id:room.id,is_group:true,host_id:room.host_id,
    title:room.title||((host?host.display_name:'MuChat')+' group call'),
    conversation_id:room.conversation_id||null,type:room.type,
    status:room.status,end_reason:room.end_reason||'',
    direction:room.host_id===me.id?'outgoing':'incoming',
    my_status:mine?mine.status:null,max_participants:GROUP_CALL_MAX,
    participant_count:groupActiveCount(room),
    participants:room.participants.map(x=>({user_id:x.user_id,status:x.status,
      invited_at:x.invited_at,joined_at:x.joined_at||null,left_at:x.left_at||null,
      invited_by:x.invited_by||null,profile:publicProfile(profileById(x.user_id),me.id)})),
    profile:publicProfile(host,me.id),other_user_id:room.host_id,
    started_at:room.started_at,answered_at:room.started_at,
    ended_at:room.ended_at||null,duration:groupCallDuration(room)};}
function groupSignalsFor(room,me){
  return (groupSignals.get(room.id)||[]).filter(x=>x.to===me.id)
    .map(x=>({seq:x.seq,from_user_id:x.from,kind:x.kind,
      sdp:x.sdp||null,candidate:x.candidate||null}));}
function endGroupRoom(room,reason){
  if(room.status==='ended')return;
  room.status='ended';room.end_reason=reason||'ended';room.ended_at=now();
  room.duration=groupCallDuration(room);
  for(const part of room.participants){
    if(part.status==='ringing'){part.status='missed';part.left_at=now();}
    else if(part.status==='joined'){part.status='left';part.left_at=now();}}
  groupSignals.delete(room.id);}
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.jpg':'image/jpeg','.png':'image/png','.ico':'image/x-icon','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain','.xml':'application/xml'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' stun: turn: turns:");
 const url=new URL(req.url,'http://x'),p=url.pathname;
 try{
  if(p.startsWith('/api/')){
   // ---- auth (no session needed) ----
   if(p==='/api/auth/signup'&&req.method==='POST'){const b=await body(req);
     const username=normalizeUsername(b.username);
     const display=String(b.display_name||'').trim().slice(0,60);
     const pw=String(b.password||'');
     if(!/^[a-z0-9_]{3,24}$/.test(username))return json(res,400,{error:'Username must be 3-24 letters, numbers or underscore, for example yourname_1.',code:'bad_username'});
     if(!display)return json(res,400,{error:'Enter your display name.'});
     if(pw.length<6)return json(res,400,{error:'Password is too short. Use at least 6 characters.',code:'password_too_short'});
     if(!validDataUrl(b.avatar_url,['image/png','image/jpeg','image/webp'],1000000))return json(res,400,{error:'That profile picture could not be saved. Please try again.'});
     if(db.profiles.some(x=>String(x.username||'').toLowerCase()===username))return json(res,409,{error:'That username is already taken. Choose another username, or sign in if it is yours.',code:'username_taken'});
     // Phone number is the main identity (like WhatsApp): it is required
     // at signup so anyone who has your number can add you by that number
     // (with any name they choose) and chat/call you — no username needed.
     if(!String(b.phone||'').trim())
       return json(res,400,{error:'Enter your phone number with country code, for example +234 801 234 5678. People who have your number can add you and chat you by it.',code:'phone_needed'});
     const phone=normalizePhone(b.phone);
     if(!phone)return json(res,400,{error:'That phone number does not look correct. Enter it with country code, for example +234 801 234 5678 or +44 7700 900123.',code:'bad_phone'});
     if(db.profiles.some(x=>x.phone&&x.phone===phone))return json(res,409,{error:PHONE_TAKEN_MSG,code:'phone_taken'});
     // No recovery code: the user picks a security question (favorite
     // color / favorite food) and answer, used to reset a forgotten
     // password. Answer is stored hashed only.
     const sec=validSecurityInput(b);
     if(sec.error)return json(res,400,{error:sec.error,code:sec.code});
     const prof={id:id(),username,display_name:display,avatar_url:b.avatar_url||'',about:String(b.about||'').trim().slice(0,200),phone,theme:['light','dark','system'].includes(b.theme)?b.theme:'dark',privacy_last_seen:'everyone',privacy_photo:'everyone',privacy_about:'everyone',about_audience:'everyone',about_duration:'always',about_expires_at:null,read_receipts:true,last_seen_at:now()};
     const salt=crypto.randomBytes(16).toString('hex');
     db.profiles.push(prof);
     const cred={user_id:prof.id,username,salt,password_hash:hashPassword(pw,salt)};
     setSecurityQuestion(cred,sec.question,sec.answer);
     db.credentials.push(cred);
     // Connect saved contacts that were waiting for this phone number
     // (or username): they can chat/call this person straight away now.
     for(const c of db.contacts)if(!c.linked_user_id&&
       ((c.phone&&c.phone===phone)||(c.username&&c.username===username))){
       c.linked_user_id=prof.id;c.updated_at=now();}
     save();
     presence.set(prof.id,Date.now());
     return json(res,201,{token:makeSession(prof.id,req,b.device_label),profile:publicProfile(prof,prof.id)});}
   if(p==='/api/auth/login'&&req.method==='POST'){const b=await body(req);
     // One field knows everything: username (any case, optional @) or
     // phone number in any format. Exact helpful errors, rate-limited.
     const identifier=String(b.identifier||b.username||b.phone||'').trim();
     if(!identifier)return json(res,400,{error:'Enter your username or phone number.',code:'identifier_needed'});
     const prof0=profileByIdentifier(identifier,b.country_code);
     const key='login|'+(req.socket.remoteAddress||'')+'|'+(prof0?prof0.id:normalizeUsername(identifier));
     if(rateLimited(key))return json(res,429,{error:'Too many tries. Wait a few minutes and try again.',code:'rate_limited'});
     if(!prof0){hashPassword(String(b.password||''),'chatapp-dummy-salt'); // steady timing
       noteFailedAttempt(key,8);
       return json(res,401,{error:'No MuChat account with that username/phone number. Check it or Create account.',code:'no_account'});}
     const cred=db.credentials.find(c=>c.user_id===prof0.id);
     if(!verifyPassword(cred,String(b.password||''))){noteFailedAttempt(key,8);
       return json(res,401,{error:'Password is incorrect for @'+prof0.username+'. Try again or tap Forgot password.',code:'wrong_password',username:prof0.username});}
     attempts.delete(key);const prof=prof0;
     presence.set(prof.id,Date.now());prof.last_seen_at=now();
     return json(res,200,{token:makeSession(prof.id,req,b.device_label),profile:publicProfile(prof,prof.id)});}
   if(p==='/api/auth/forgot-password/question'&&req.method==='POST'){const b=await body(req);
     // Step 1 of forgot password: show the account's own security
     // question (favorite color / food) so the user can answer it.
     const identifier=String(b.identifier||b.username||'').trim();
     if(!identifier)return json(res,400,{error:'Enter your username or phone number.',code:'identifier_needed'});
     const prof=profileByIdentifier(identifier,b.country_code);
     const key='resetq|'+(req.socket.remoteAddress||'')+'|'+(prof?prof.id:normalizeUsername(identifier));
     if(rateLimited(key))return json(res,429,{error:'Too many tries. Wait a few minutes and try again.',code:'rate_limited'});
     if(!prof){noteFailedAttempt(key,10);
       return json(res,404,{error:'No MuChat account with that username/phone number. Check it or Create account.',code:'no_account'});}
     const cred=db.credentials.find(c=>c.user_id===prof.id);
     const info=securityQuestionInfo(cred);
     if(!info.has_security_question)
       return json(res,409,{error:'This account has no favorite color/food question yet. Sign in with your password, then set it in Settings. If you cannot sign in, create a new account with a different number.',code:'no_security_question'});
     return json(res,200,{username:prof.username,security_question:info.security_question,
       question:info.security_question_text});}
   if(p==='/api/auth/forgot-password'&&req.method==='POST'){const b=await body(req);
     const identifier=String(b.identifier||b.username||'').trim();
     const newPw=String(b.new_password||b.password||'');
     if(newPw.length<6)return json(res,400,{error:'New password must be at least 6 characters.'});
     const phone=phoneFromIdentifier(identifier,b.country_code);
     const username=normalizeUsername(identifier);
     const prof=profileByIdentifier(identifier,b.country_code);
     const key='reset|'+(req.socket.remoteAddress||'')+'|'+(prof?prof.id:(phone||username));
     if(rateLimited(key))return json(res,429,{error:'Too many tries. Wait a few minutes and try again.',code:'rate_limited'});
     const cred=prof?db.credentials.find(c=>c.user_id===prof.id):null;
     if(!prof||!cred){hashPassword(normalizeSecurityAnswer(b.security_answer),'chatapp-dummy-salt');
       noteFailedAttempt(key,5);
       return json(res,401,{error:'No MuChat account with that username/phone number. Check it or Create account.',code:'no_account'});}
     if(!securityQuestionInfo(cred).has_security_question)
       return json(res,409,{error:'This account has no favorite color/food question yet. Sign in with your password, then set it in Settings.',code:'no_security_question'});
     if(!verifySecurityAnswer(cred,b.security_answer)){
       noteFailedAttempt(key,5);
       return json(res,401,{error:'That answer is not correct. Think of the answer you chose when you created your account and try again.',code:'wrong_security_answer'});}
     attempts.delete(key);
     setPassword(cred,newPw);
     // Sign out every other phone; this reset signs in fresh below, and
     // that session then stays signed in (sign in once) as usual.
     db.sessions=db.sessions.filter(s=>s.user_id!==prof.id);save();
     presence.set(prof.id,Date.now());prof.last_seen_at=now();
     return json(res,200,{token:makeSession(prof.id,req,b.device_label),profile:publicProfile(prof,prof.id),
       message:'Password changed. You stay signed in on this phone.'});}
   // Mubot internet gate: lightweight public ping so the app can
   // confirm a real server connection before Mubot replies.
   if(p==='/api/ping'&&req.method==='GET')return json(res,200,{ok:true,service:'muchat',time:now()});
   const me=authUser(req);
   if(!me)return json(res,401,{error:'Login needed.'});
   if(p==='/api/auth/logout'&&req.method==='POST'){const t=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
     const h=crypto.createHash('sha256').update(t).digest('hex');
     db.sessions=db.sessions.filter(s=>s.token_hash!==h);save();return json(res,200,{ok:true});}
   if(p==='/api/auth/security-question'&&req.method==='POST'){const b=await body(req);
     // Set/change the favorite color/food question. This is also how
     // existing accounts (from the recovery-code days, or with no
     // question yet) set theirs. Requires the current password.
     const sec=validSecurityInput(b);
     if(sec.error)return json(res,400,{error:sec.error,code:sec.code});
     const key='securityq|'+me.id;
     if(rateLimited(key))return json(res,429,{error:'Too many tries. Wait a few minutes and try again.',code:'rate_limited'});
     const cred=db.credentials.find(c=>c.user_id===me.id);
     if(!cred||!verifyPassword(cred,String(b.password||b.current_password||''))){
       noteFailedAttempt(key,5);
       return json(res,401,{error:'Your current password is not correct.',code:'wrong_password'});}
     attempts.delete(key);
     setSecurityQuestion(cred,sec.question,sec.answer);save();
     return json(res,200,{ok:true,profile:publicProfile(me,me.id),
       message:'Your favorite question is saved. Use it if you forget your password.'});}
   if(p==='/api/auth/change-password'&&req.method==='POST'){const b=await body(req);
     const newPw=String(b.new_password||'');
     if(newPw.length<6)return json(res,400,{error:'New password must be at least 6 characters.'});
     const key='changepw|'+me.id;
     if(rateLimited(key))return json(res,429,{error:'Too many tries. Wait a few minutes and try again.'});
     const cred=db.credentials.find(c=>c.user_id===me.id);
     if(!verifyPassword(cred,String(b.current_password||''))){noteFailedAttempt(key,5);
       return json(res,401,{error:'Your current password is not correct.'});}
     attempts.delete(key);setPassword(cred,newPw);
     // Keep THIS phone signed in (sign in once); sign out other phones.
     const t=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
     const h=crypto.createHash('sha256').update(t).digest('hex');
     db.sessions=db.sessions.filter(s=>s.user_id!==me.id||s.token_hash===h);save();
     return json(res,200,{ok:true,profile:publicProfile(me,me.id),
       message:'Password changed. This phone stays signed in; other phones were signed out.'});}
   if(p==='/api/me'&&req.method==='GET')return json(res,200,{profile:publicProfile(me,me.id)});
   if((p==='/api/me'&&(req.method==='PATCH'||req.method==='PUT'))||(p==='/api/me/profile'&&req.method==='POST')){
     const b=await body(req);
     // Own profile only: refuse any attempt to target another user or rename username.
     if((b.id&&b.id!==me.id)||(b.user_id&&b.user_id!==me.id))return json(res,403,{error:'You can only update your own profile.'});
     if(b.username!==undefined&&normalizeUsername(b.username)!==String(me.username||'').toLowerCase())
       return json(res,403,{error:'Username cannot be changed.'});
     // Validate EVERYTHING into `pending` first, then apply at once, so a
     // rejected save (bad photo, taken phone, ...) never half-applies.
     const pending={};
     if(b.display_name!==undefined){const display=String(b.display_name||'').trim().slice(0,60);
       if(!display)return json(res,400,{error:'Enter your display name.'});pending.display_name=display;}
     let aboutTouched=false;
     if(b.about!==undefined){pending.about=String(b.about||'').trim().slice(0,200);aboutTouched=true;}
     if(b.about_duration!==undefined){
       if(!Object.prototype.hasOwnProperty.call(ABOUT_DURATIONS,b.about_duration))
         return json(res,400,{error:'About duration must be 1h, 1day, 1week or always.'});
       pending.about_duration=b.about_duration;aboutTouched=true;}
     if(b.about_audience!==undefined){
       if(!['everyone','contacts','nobody'].includes(b.about_audience))
         return json(res,400,{error:'About audience must be everyone, contacts or nobody.'});
       pending.about_audience=b.about_audience;pending.privacy_about=b.about_audience;}
     if(aboutTouched){
       const finalAbout=pending.about!==undefined?pending.about:(aboutExpired(me)?'':(me.about||''));
       const dur=pending.about_duration||me.about_duration||'always';
       const secs=ABOUT_DURATIONS[dur]||0;
       pending.about=finalAbout;
       pending.about_expires_at=(finalAbout&&secs)
         ?new Date(Date.now()+secs*1000).toISOString():null;}
     if(b.theme!==undefined){if(!['light','dark','system'].includes(b.theme))
       return json(res,400,{error:'Theme must be light, dark or system.'});pending.theme=b.theme;}
     // Privacy: accept {privacy:{last_seen,photo,about,read_receipts}}
     // or flat privacy_last_seen / privacy_photo / privacy_about / read_receipts.
     const privIn=(b.privacy&&typeof b.privacy==='object')?b.privacy:{};
     const privFields=[['last_seen','privacy_last_seen'],['photo','privacy_photo'],['about','privacy_about']];
     for(const[key,field]of privFields){
       const val=privIn[key]!==undefined?privIn[key]:b[field];
       if(val!==undefined){const allowed=key==='about'?['everyone','contacts','nobody']:['everyone','nobody'];
         if(!allowed.includes(val))
         return json(res,400,{error:'Privacy choices must be everyone or nobody.'});
         pending[field]=val;if(key==='about')pending.about_audience=val;}}
     const rr=privIn.read_receipts!==undefined?privIn.read_receipts:b.read_receipts;
     if(rr!==undefined){if(typeof rr!=='boolean')
       return json(res,400,{error:'Read receipts must be true or false.'});
       pending.read_receipts=rr;}
     if(b.avatar_url!==undefined){
       if(b.avatar_url!==''&&!validDataUrl(b.avatar_url,['image/png','image/jpeg','image/webp'],1000000))
         return json(res,400,{error:'That profile picture could not be saved. Please try again.'});
       pending.avatar_url=b.avatar_url||'';}
     let linkPhone=null;
     if(b.phone!==undefined){if(!String(b.phone||'').trim()){
         // Existing accounts without a phone can still use the app (the
         // UI prompts them to add one), but once a number is on the
         // account it stays — it is how people find/chat this person.
         if(me.phone)return json(res,400,{error:'Your phone number is needed so people can add and chat you by it. You can change it, but not remove it.'});
         pending.phone='';}
       else{const phone=normalizePhone(b.phone);
         if(!phone)return json(res,400,{error:'That phone number does not look correct. Enter it with country code, for example +234 801 234 5678 or +44 7700 900123.',code:'bad_phone'});
         if(db.profiles.some(x=>x.id!==me.id&&x.phone&&x.phone===phone))
           return json(res,409,{error:PHONE_TAKEN_MSG,code:'phone_taken'});
         pending.phone=phone;linkPhone=phone;}}
     Object.assign(me,pending);
     if(linkPhone){
       // Anyone who saved this number as a contact connects now.
       for(const c of db.contacts)if(c.owner_id!==me.id&&!c.linked_user_id&&c.phone===linkPhone){
         c.linked_user_id=me.id;c.updated_at=now();}}
     save();return json(res,200,{profile:publicProfile(me,me.id)});}
   if(p==='/api/users'&&req.method==='GET'){
     // CONTACTS_PRIVATE: this is an exact lookup for manually adding a
     // person only. An empty/partial/name search never lists MuChat
     // users, so a fresh account cannot discover anyone automatically.
     const q=String(url.searchParams.get('q')||'').trim();
     if(!q)return json(res,200,{users:[]});
     const username=normalizeUsername(q);
     const qPhone=phoneFromIdentifier(q,url.searchParams.get('country_code')||'');
     const found=db.profiles.find(x=>x.id!==me.id&&
       ((qPhone&&x.phone&&x.phone===qPhone)||
        (username&&String(x.username||'').toLowerCase()===username)));
     return json(res,200,{users:found?[publicProfile(found,me.id)]:[]});}
   // ---- contacts (saved per user; linked to a MuChat account by phone/username) ----
   const contactView=c=>{const linked=c.linked_user_id?profileById(c.linked_user_id):null;
     return{id:c.id,first_name:c.first_name,last_name:c.last_name,
       name:((c.first_name||'')+' '+(c.last_name||'')).trim(),phone:c.phone||'',username:c.username||'',
       linked_user_id:linked?linked.id:null,on_chatapp:!!linked,
       matched_by:linked?((c.phone&&linked.phone===c.phone)?'phone':'username'):null,
       profile:linked?publicProfile(linked,me.id):null,created_at:c.created_at,updated_at:c.updated_at||c.created_at};};
   // Phone number is the main identity: match by phone first; username
   // is only an optional extra way to find the person.
   const matchContact=(phone,username)=>{
     if(phone){const u=db.profiles.find(x=>x.phone&&x.phone===phone);if(u)return u;}
     if(username){const u=db.profiles.find(x=>x.username===username);if(u)return u;}
     return null;};
   const parseContact=b=>{
     const first=String(b.first_name||'').trim().slice(0,60);
     const last=String(b.last_name||'').trim().slice(0,60);
     let phone='';if(String(b.phone||'').trim()){phone=normalizePhone(b.phone);
       if(!phone)return{error:'Enter a correct phone number with country code, for example +234 801 234 5678 or +44 7700 900123.'};}
     let username=String(b.username||'').trim().replace(/^@+/,'').toLowerCase();
     if(username&&!/^[a-z0-9_]{3,24}$/.test(username))return{error:'Username: 3-24 letters, numbers or underscore.'};
     if(!first)return{error:'Enter a name — any name you want to save this person with.'};
     if(!phone&&!username)return{error:'Add their phone number. Username is optional.'};
     const linked=matchContact(phone,username);
     return{first_name:first,last_name:last,phone,username,linked_user_id:linked?linked.id:null};};
   const dupContact=(fields,excludeId)=>db.contacts.find(c=>c.owner_id===me.id&&c.id!==excludeId&&(
     (fields.linked_user_id&&c.linked_user_id===fields.linked_user_id)||
     (fields.phone&&c.phone===fields.phone)||
     (fields.username&&c.username===fields.username)));
   if(p==='/api/contacts'&&req.method==='GET'){
     // Re-match saved contacts: the person may have joined MuChat since.
     let changed=false;
     for(const c of db.contacts)if(c.owner_id===me.id){
       // Phone first: (re)link to whoever is on MuChat with the saved
       // number — including someone who joined after the contact was
       // saved. Username only links when there is no phone match.
       const linked=matchContact(c.phone,c.username);
       if(linked&&c.linked_user_id!==linked.id){
         c.linked_user_id=linked.id;c.updated_at=now();changed=true;}}
     if(changed)save();
     const list=db.contacts.filter(c=>c.owner_id===me.id).map(contactView)
       .sort((a,b)=>a.name.localeCompare(b.name));
     return json(res,200,{contacts:list});}
   if(p==='/api/contacts'&&req.method==='POST'){const b=await body(req);
     const fields=parseContact(b);if(fields.error)return json(res,400,{error:fields.error});
     const dup=dupContact(fields,null);
     if(dup)return json(res,409,{error:'This person is already in your contacts.',contact:contactView(dup)});
     const c={id:id(),owner_id:me.id,...fields,created_at:now(),updated_at:now()};
     db.contacts.push(c);save();return json(res,201,{contact:contactView(c)});}
   const contactMatch=p.match(/^\/api\/contacts\/([\w-]+)$/);
   if(contactMatch){const c=db.contacts.find(x=>x.id===contactMatch[1]&&x.owner_id===me.id);
     if(!c)return json(res,404,{error:'Contact not found.'});
     if(req.method==='PATCH'||req.method==='PUT'){const b=await body(req);
       const fields=parseContact({first_name:b.first_name??c.first_name,last_name:b.last_name??c.last_name,
         phone:b.phone!==undefined?b.phone:c.phone,username:b.username!==undefined?b.username:c.username});
       if(fields.error)return json(res,400,{error:fields.error});
       const dup=dupContact(fields,c.id);
       if(dup)return json(res,409,{error:'This person is already in your contacts.',contact:contactView(dup)});
       Object.assign(c,fields,{updated_at:now()});save();
       return json(res,200,{contact:contactView(c)});}
     if(req.method==='DELETE'){db.contacts=db.contacts.filter(x=>x.id!==c.id);save();
       return json(res,200,{ok:true,deleted:true});}
     return json(res,404,{error:'Not found.'});}
   // ---- events (basic, listed in Communities) ----
   const eventView=ev=>({id:ev.id,owner_id:ev.owner_id,title:ev.title,description:ev.description||'',
     starts_at:ev.starts_at||'',created_at:ev.created_at,
     owner:publicProfile(profileById(ev.owner_id),me.id),mine:ev.owner_id===me.id});
   if(p==='/api/events'&&req.method==='GET'){
     const list=db.events.map(eventView)
       .sort((a,b)=>String(a.starts_at||a.created_at).localeCompare(String(b.starts_at||b.created_at)));
     return json(res,200,{events:list});}
   if(p==='/api/events'&&req.method==='POST'){const b=await body(req);
     const title=String(b.title||'').trim().slice(0,100);
     if(!title)return json(res,400,{error:'Enter an event name.'});
     const starts=String(b.starts_at||'').trim().slice(0,40);
     if(starts&&isNaN(Date.parse(starts)))return json(res,400,{error:'Choose a correct event date.'});
     const ev={id:id(),owner_id:me.id,title,description:String(b.description||'').trim().slice(0,500),
       starts_at:starts,created_at:now()};
     db.events.push(ev);save();return json(res,201,{event:eventView(ev)});}
   const eventMatch=p.match(/^\/api\/events\/([\w-]+)$/);
   if(eventMatch&&req.method==='DELETE'){
     const ev=db.events.find(x=>x.id===eventMatch[1]);
     if(!ev)return json(res,404,{error:'Event not found.'});
     if(ev.owner_id!==me.id)return json(res,403,{error:'You can only delete your own event.'});
     db.events=db.events.filter(x=>x.id!==ev.id);save();
     return json(res,200,{ok:true,deleted:true});}
   // ---- blocks ----
   if(p==='/api/blocks'&&req.method==='GET'){
     const list=db.blocks.filter(b=>b.blocker_id===me.id)
       .sort((a,b)=>b.created_at.localeCompare(a.created_at))
       .map(b=>({user_id:b.blocked_id,created_at:b.created_at,
         profile:publicProfile(profileById(b.blocked_id),me.id)}))
       .filter(x=>x.profile);
     return json(res,200,{blocked:list});}
   if(p==='/api/blocks'&&req.method==='POST'){const b=await body(req);
     const target=profileById(String(b.user_id||''));
     if(!target)return json(res,404,{error:'Person not found.'});
     if(target.id===me.id)return json(res,400,{error:'You cannot block yourself.'});
     if(!blockedBy(me.id,target.id))
       db.blocks.push({id:id(),blocker_id:me.id,blocked_id:target.id,created_at:now()});
     save();return json(res,201,{ok:true,blocked:true,user_id:target.id,
       profile:publicProfile(target,me.id)});}
   const blockMatch=p.match(/^\/api\/blocks\/([\w-]+)$/);
   if(blockMatch&&req.method==='DELETE'){
     const before=db.blocks.length;
     db.blocks=db.blocks.filter(b=>!(b.blocker_id===me.id&&b.blocked_id===blockMatch[1]));
     save();return json(res,200,{ok:true,blocked:false,removed:before-db.blocks.length});}
   // ---- starred messages ----
   if(p==='/api/starred'&&req.method==='GET'){cleanupDisappearing();
     const list=db.starred.filter(x=>x.user_id===me.id)
       .sort((a,b)=>b.created_at.localeCompare(a.created_at))
       .map(x=>{const msg=db.messages.find(m=>m.id===x.message_id);
         const conv=msg?db.conversations.find(c=>c.id===msg.conversation_id):null;
         if(!msg||msg.deleted||!conv||!isMember(conv.id,me.id))return null;
         const view=conversationView(conv,me);
         return{starred_at:x.created_at,conversation_id:conv.id,
           conversation_title:view.title,is_group:conv.is_group,
           other_user_id:view.other_user_id,
           message:publicMessage(msg,me.id)};})
       .filter(Boolean);
     return json(res,200,{starred:list});}
   // ---- Version 2 Part 2: device keys (E2E) + linked devices ----
   // Each phone/computer browser makes its own ECDH P-256 keypair.
   // The private key never leaves that device; only the public key is
   // uploaded here so other people can encrypt messages to this device.
   const deviceKeyView=k=>({device_id:k.device_id,label:k.label||'',
     public_key_jwk:k.public_key_jwk,created_at:k.created_at,updated_at:k.updated_at});
   if(p==='/api/devices/key'&&req.method==='POST'){const b=await body(req);
     const deviceId=String(b.device_id||'').trim().slice(0,80);
     const jwk=b.public_key_jwk||{};
     const b64=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{20,120}$/.test(v);
     if(!deviceId||jwk.kty!=='EC'||jwk.crv!=='P-256'||!b64(jwk.x)||!b64(jwk.y))
       return json(res,400,{error:'That device key could not be saved.'});
     const clean={kty:'EC',crv:'P-256',x:jwk.x,y:jwk.y};
     let rec=db.device_keys.find(k=>k.user_id===me.id&&k.device_id===deviceId);
     if(rec){rec.public_key_jwk=clean;rec.label=String(b.label||rec.label||'').slice(0,80);
       rec.updated_at=now();}
     else{rec={id:id(),user_id:me.id,device_id:deviceId,
       label:String(b.label||'').slice(0,80),public_key_jwk:clean,
       created_at:now(),updated_at:now()};db.device_keys.push(rec);}
     // Keep the newest 8 devices per account so envelopes stay small.
     const mine=db.device_keys.filter(k=>k.user_id===me.id)
       .sort((a,b2)=>b2.updated_at.localeCompare(a.updated_at));
     if(mine.length>8){const drop=new Set(mine.slice(8).map(k=>k.id));
       db.device_keys=db.device_keys.filter(k=>!drop.has(k.id));}
     save();return json(res,200,{device:deviceKeyView(rec),
       devices:db.device_keys.filter(k=>k.user_id===me.id).map(deviceKeyView)});}
   if(p==='/api/devices/keys'&&req.method==='GET'){
     const targetId=String(url.searchParams.get('user_id')||me.id);
     const target=profileById(targetId);
     if(!target)return json(res,404,{error:'Person not found.'});
     if(target.id!==me.id&&blockBetween(me.id,target.id))
       return json(res,403,{error:'You cannot message this person.'});
     return json(res,200,{user_id:target.id,
       devices:db.device_keys.filter(k=>k.user_id===target.id).map(deviceKeyView)});}
   const sessionView=(sess,cur)=>({id:sess.id,device_label:sess.device_label||'this device',
     created_at:sess.created_at,last_used_at:sess.last_used_at||sess.created_at,
     expires_at:sess.expires_at,current:!!(cur&&sess.id===cur.id)});
   if(p==='/api/sessions'&&req.method==='GET'){
     const cur=currentSession(req);
     const list=db.sessions.filter(x=>x.user_id===me.id&&new Date(x.expires_at)>new Date())
       .sort((a,b)=>String(b.last_used_at||b.created_at).localeCompare(String(a.last_used_at||a.created_at)))
       .map(x=>sessionView(x,cur));
     return json(res,200,{sessions:list});}
   if(p==='/api/sessions/revoke-others'&&req.method==='POST'){
     const cur=currentSession(req);
     const before=db.sessions.length;
     db.sessions=db.sessions.filter(x=>x.user_id!==me.id||(cur&&x.id===cur.id));
     save();return json(res,200,{ok:true,revoked:before-db.sessions.length});}
   const sessMatch=p.match(/^\/api\/sessions\/([\w-]+)$/);
   if(sessMatch&&req.method==='DELETE'){
     const cur=currentSession(req);
     const target=db.sessions.find(x=>x.id===sessMatch[1]&&x.user_id===me.id);
     if(!target)return json(res,404,{error:'Device not found.'});
     if(cur&&target.id===cur.id)
       return json(res,400,{error:'This is the device you are using. Use Sign out to leave here.'});
     db.sessions=db.sessions.filter(x=>x.id!==target.id);save();
     return json(res,200,{ok:true,revoked:1});}
   // ---- broadcast lists (one message, delivered to each 1-on-1 chat) ----
   const directConversation=other=>{
     let conv=db.conversations.find(c=>!c.is_group&&isMember(c.id,me.id)&&isMember(c.id,other.id)&&membersOf(c.id).length===2);
     if(!conv){conv={id:id(),is_group:false,title:'',created_at:now()};db.conversations.push(conv);
       db.conversation_members.push({conversation_id:conv.id,user_id:me.id,role:'member',last_read_at:now(),last_delivered_at:now()});
       db.conversation_members.push({conversation_id:conv.id,user_id:other.id,role:'member',last_read_at:null,last_delivered_at:null});}
     return conv;};
   const broadcastView=bl=>({id:bl.id,name:bl.name||'',recipient_ids:bl.recipient_ids||[],
     recipients:(bl.recipient_ids||[]).map(uid=>publicProfile(profileById(uid),me.id)).filter(Boolean),
     created_at:bl.created_at,updated_at:bl.updated_at||bl.created_at});
   const parseRecipients=raw=>{
     const ids=[...new Set(Array.isArray(raw)?raw:[])].map(x=>String(x));
     if(!ids.length)return{error:'Choose at least one person for this broadcast.'};
     if(ids.length>50)return{error:'A broadcast list can have up to 50 people.'};
     for(const uid of ids){const u=profileById(uid);
       if(!u)return{error:'One of those people was not found.'};
       if(uid===me.id)return{error:'You cannot add yourself to a broadcast list.'};
       if(blockBetween(me.id,uid))return{error:'You cannot broadcast to a blocked person.'};}
     return{ids};};
   const sendBroadcast=(bl,content)=>{
     const sent=[];const skipped=[];
     for(const uid of bl.recipient_ids){const other=profileById(uid);
       if(!other||blockBetween(me.id,uid)){skipped.push(uid);continue;}
       const conv=directConversation(other);
       const msg={id:id(),conversation_id:conv.id,sender_id:me.id,type:'text',content,
         media_url:'',e2e:null,created_at:now(),reply_to_id:null,deleted:false,
         voice_duration:null,voice_peaks:[],listened_by:[],broadcast_id:bl.id,
         expires_at:conv.disappearing_seconds
           ?new Date(Date.now()+conv.disappearing_seconds*1000).toISOString():null};
       db.messages.push(msg);
       for(const m of membersOf(conv.id)){m.archived=false;
         if(m.user_id===me.id){m.last_read_at=now();m.last_delivered_at=now();}}
       sent.push({user_id:uid,conversation_id:conv.id,message_id:msg.id});}
     bl.updated_at=now();save();
     return{sent_count:sent.length,skipped,deliveries:sent};};
   if(p==='/api/broadcasts'&&req.method==='GET'){
     return json(res,200,{broadcasts:db.broadcasts.filter(x=>x.owner_id===me.id)
       .sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)))
       .map(broadcastView)});}
   if((p==='/api/broadcasts'||p==='/api/broadcast')&&req.method==='POST'){const b=await body(req);
     const parsed=parseRecipients(b.recipient_ids||b.recipients);
     if(parsed.error)return json(res,400,{error:parsed.error});
     const content=String(b.content||b.message||'').trim().slice(0,4000);
     const bl={id:id(),owner_id:me.id,
       name:String(b.name||'').trim().slice(0,80),recipient_ids:parsed.ids,
       created_at:now(),updated_at:now()};
     db.broadcasts.push(bl);save();
     const result=content?sendBroadcast(bl,content):null;
     return json(res,201,{broadcast:broadcastView(bl),
       ...(result?{sent_count:result.sent_count,skipped:result.skipped,deliveries:result.deliveries}:{})});}
   const bcMatch=p.match(/^\/api\/broadcasts\/([\w-]+)(\/send)?$/);
   if(bcMatch){const bl=db.broadcasts.find(x=>x.id===bcMatch[1]&&x.owner_id===me.id);
     if(!bl)return json(res,404,{error:'Broadcast list not found.'});
     if(bcMatch[2]&&req.method==='POST'){const b=await body(req);
       const content=String(b.content||b.message||'').trim().slice(0,4000);
       if(!content)return json(res,400,{error:'Write the broadcast message first.'});
       const result=sendBroadcast(bl,content);
       return json(res,201,{broadcast:broadcastView(bl),sent_count:result.sent_count,
         skipped:result.skipped,deliveries:result.deliveries});}
     if(!bcMatch[2]&&(req.method==='PATCH'||req.method==='PUT')){const b=await body(req);
       if(b.name!==undefined)bl.name=String(b.name||'').trim().slice(0,80);
       if(b.recipient_ids!==undefined||b.recipients!==undefined){
         const parsed=parseRecipients(b.recipient_ids||b.recipients);
         if(parsed.error)return json(res,400,{error:parsed.error});
         bl.recipient_ids=parsed.ids;}
       bl.updated_at=now();save();
       return json(res,200,{broadcast:broadcastView(bl)});}
     if(!bcMatch[2]&&req.method==='DELETE'){
       db.broadcasts=db.broadcasts.filter(x=>x.id!==bl.id);save();
       return json(res,200,{ok:true,deleted:true});}
     return json(res,404,{error:'Not found.'});}
   // ---- read all chats ----
   if((p==='/api/conversations/read-all'||p==='/api/read-all')&&req.method==='POST'){
     cleanupDisappearing();let count=0;
     for(const m of db.conversation_members)if(m.user_id===me.id){
       m.last_read_at=now();m.last_delivered_at=now();count++;}
     save();return json(res,200,{ok:true,chats_read:count,unread:0});}
   // ---- conversations ----
   if(p==='/api/conversations'&&req.method==='GET'){cleanupDisappearing();
     // fetching the list marks messages delivered to me
     let changed=false;
     for(const m of db.conversation_members)if(m.user_id===me.id){m.last_delivered_at=now();changed=true;}
     if(changed)save();
     const mine=db.conversations.filter(c=>isMember(c.id,me.id)).map(c=>conversationView(c,me));
     mine.sort((a,b)=>(b.pinned-a.pinned)||String(b.last_message?.created_at||b.created_at).localeCompare(String(a.last_message?.created_at||a.created_at)));
     return json(res,200,{conversations:mine});}
   if(p==='/api/conversations'&&req.method==='POST'){const b=await body(req);
     if(b.is_group){const title=String(b.title||'').trim().slice(0,80);
       const memberIds=[...new Set(Array.isArray(b.member_ids)?b.member_ids:[])].filter(x=>x!==me.id&&profileById(x));
       if(!title)return json(res,400,{error:'Enter a group name.'});
       if(!memberIds.length)return json(res,400,{error:'Add at least one member.'});
       const conv={id:id(),is_group:true,title,created_at:now()};db.conversations.push(conv);
       db.conversation_members.push({conversation_id:conv.id,user_id:me.id,role:'admin',last_read_at:now(),last_delivered_at:now()});
       for(const uid of memberIds)db.conversation_members.push({conversation_id:conv.id,user_id:uid,role:'member',last_read_at:null,last_delivered_at:null});
       save();return json(res,201,{conversation:conversationView(conv,me)});}
     const other=profileById(String(b.user_id||''));
     if(!other)return json(res,400,{error:'Choose a person to chat with.'});
     if(other.id!==me.id&&blockBetween(me.id,other.id))
       return json(res,403,{error:blockedBy(me.id,other.id)
         ?'You blocked this person. Unblock them to chat.'
         :'You cannot message this person.'});
     if(other.id===me.id){ // Message yourself
       let selfConv=db.conversations.find(c=>!c.is_group&&membersOf(c.id).length===1&&isMember(c.id,me.id));
       if(!selfConv){selfConv={id:id(),is_group:false,title:'',created_at:now()};db.conversations.push(selfConv);
         db.conversation_members.push({conversation_id:selfConv.id,user_id:me.id,role:'member',last_read_at:now(),last_delivered_at:now()});
         save();}
       return json(res,201,{conversation:conversationView(selfConv,me)});}
     let conv=db.conversations.find(c=>!c.is_group&&isMember(c.id,me.id)&&isMember(c.id,other.id)&&membersOf(c.id).length===2);
     if(!conv){conv={id:id(),is_group:false,title:'',created_at:now()};db.conversations.push(conv);
       db.conversation_members.push({conversation_id:conv.id,user_id:me.id,role:'member',last_read_at:now(),last_delivered_at:now()});
       db.conversation_members.push({conversation_id:conv.id,user_id:other.id,role:'member',last_read_at:null,last_delivered_at:null});
       save();}
     return json(res,201,{conversation:conversationView(conv,me)});}
   const prefMatch=p.match(/^\/api\/conversations\/([\w-]+)\/prefs$/);
   if(prefMatch&&(req.method==='PATCH'||req.method==='POST')){
     const conv=db.conversations.find(c=>c.id===prefMatch[1]);
     if(!conv||!isMember(conv.id,me.id))return json(res,404,{error:'Chat not found.'});
     const b=await body(req);const myMem=membersOf(conv.id).find(m=>m.user_id===me.id);
     if(b.pinned!==undefined)myMem.pinned=!!b.pinned;
     if(b.favorite!==undefined)myMem.favorite=!!b.favorite;
     if(b.archived!==undefined)myMem.archived=!!b.archived;
     if(b.disappearing!==undefined||b.disappearing_seconds!==undefined){
       const choice=b.disappearing!==undefined?b.disappearing:b.disappearing_seconds;
       const map={'off':0,'0':0,0:0,'24h':86400,'1day':86400,86400:86400,'7d':604800,'7days':604800,'1week':604800,604800:604800};
       if(!Object.prototype.hasOwnProperty.call(map,choice))
         return json(res,400,{error:'Disappearing messages must be off, 24h or 7d.'});
       conv.disappearing_seconds=map[choice];}
     if(b.mute!==undefined||b.muted!==undefined){
       const choice=b.mute!==undefined?b.mute:b.muted;
       const durations={'8h':8*3600*1000,'1week':7*24*3600*1000,'week':7*24*3600*1000,
         'always':100*365*24*3600*1000};
       if(choice==='off'||choice===false||choice===null)myMem.muted_until=null;
       else if(durations[choice])myMem.muted_until=new Date(Date.now()+durations[choice]).toISOString();
       else if(choice===true)myMem.muted_until=new Date(Date.now()+durations.always).toISOString();
       else return json(res,400,{error:'Mute choice must be 8h, 1week, always or off.'});}
     save();return json(res,200,{conversation:conversationView(conv,me)});}
   const delMatch=p.match(/^\/api\/conversations\/([\w-]+)\/messages\/([\w-]+)$/)||p.match(/^\/api\/messages\/([\w-]+)$/);
   if(delMatch&&req.method==='DELETE'){
     const msg=db.messages.find(m=>m.id===(delMatch[2]||delMatch[1])&&(!delMatch[2]||m.conversation_id===delMatch[1]));
     if(!msg||!isMember(msg.conversation_id,me.id))return json(res,404,{error:'Message not found.'});
     if(msg.sender_id!==me.id)return json(res,403,{error:'You can only delete your own messages.'});
     msg.deleted=true;msg.content='';msg.media_url='';msg.e2e=null;msg.deleted_at=now();
     db.reactions=db.reactions.filter(r=>r.message_id!==msg.id);save();
     return json(res,200,{message:publicMessage(msg,me.id)});}
   // ---- reactions / star / forward on one message ----
   const msgAction=p.match(/^\/api\/conversations\/([\w-]+)\/messages\/([\w-]+)\/(reactions|star|forward|listened)$/);
   if(msgAction){const conv=db.conversations.find(c=>c.id===msgAction[1]);
     if(!conv||!isMember(conv.id,me.id))return json(res,404,{error:'Chat not found.'});
     const msg=db.messages.find(m=>m.id===msgAction[2]&&m.conversation_id===conv.id);
     if(!msg)return json(res,404,{error:'Message not found.'});
     if(msg.deleted)return json(res,400,{error:'This message was deleted.'});
     const otherMem=!conv.is_group?membersOf(conv.id).find(m=>m.user_id!==me.id):null;
     if(msgAction[3]==='listened'&&req.method==='POST'){
       if(msg.type!=='voice'&&!(msg.type==='e2e'&&msg.voice_duration))return json(res,400,{error:'That is not a voice note.'});
       if(msg.sender_id!==me.id){msg.listened_by=Array.isArray(msg.listened_by)?msg.listened_by:[];
         if(!msg.listened_by.includes(me.id)){msg.listened_by.push(me.id);save();}}
       return json(res,200,{message:publicMessage(msg,me.id)});}
     if(msgAction[3]==='reactions'&&(req.method==='POST'||req.method==='DELETE')){
       if(otherMem&&blockBetween(me.id,otherMem.user_id))
         return json(res,403,{error:'You cannot react in this chat.'});
       if(req.method==='DELETE'){
         db.reactions=db.reactions.filter(r=>!(r.message_id===msg.id&&r.user_id===me.id));
         save();return json(res,200,{message:publicMessage(msg,me.id)});}
       const b=await body(req);const emoji=String(b.emoji||'');
       if(!REACTION_EMOJIS.includes(emoji))
         return json(res,400,{error:'Choose one of these reactions: '+REACTION_EMOJIS.join(' ')});
       const existing=db.reactions.find(r=>r.message_id===msg.id&&r.user_id===me.id);
       if(existing&&existing.emoji===emoji)
         db.reactions=db.reactions.filter(r=>r.id!==existing.id); // tap again removes
       else if(existing){existing.emoji=emoji;existing.updated_at=now();} // change
       else db.reactions.push({id:id(),message_id:msg.id,conversation_id:conv.id,
         user_id:me.id,emoji,created_at:now(),updated_at:now()});
       save();return json(res,200,{message:publicMessage(msg,me.id)});}
     if(msgAction[3]==='star'&&(req.method==='POST'||req.method==='DELETE')){
       const b=req.method==='POST'?await body(req):{};
       const want=req.method==='DELETE'?false
         :(b.starred!==undefined?!!b.starred
           :!db.starred.some(x=>x.user_id===me.id&&x.message_id===msg.id));
       if(want&&!db.starred.some(x=>x.user_id===me.id&&x.message_id===msg.id))
         db.starred.push({id:id(),user_id:me.id,message_id:msg.id,
           conversation_id:conv.id,created_at:now()});
       if(!want)db.starred=db.starred.filter(x=>!(x.user_id===me.id&&x.message_id===msg.id));
       save();return json(res,200,{starred:want,message:publicMessage(msg,me.id)});}
     if(msgAction[3]==='forward'&&req.method==='POST'){const b=await body(req);
       // The server cannot read or re-wrap an E2E message. The client
       // decrypts it locally and sends a fresh (re-encrypted) copy.
       if(msg.type==='e2e')return json(res,400,{error:'Encrypted messages are forwarded from your phone, not the server.'});
       let target=null;
       if(b.target_conversation_id){
         target=db.conversations.find(c=>c.id===b.target_conversation_id);
         if(!target||!isMember(target.id,me.id))
           return json(res,404,{error:'Choose a chat you are in to forward to.'});}
       else if(b.user_id){const other=profileById(String(b.user_id));
         if(!other)return json(res,404,{error:'Person not found.'});
         if(other.id===me.id){
           target=db.conversations.find(c=>!c.is_group&&membersOf(c.id).length===1&&isMember(c.id,me.id));
           if(!target){target={id:id(),is_group:false,title:'',created_at:now()};
             db.conversations.push(target);
             db.conversation_members.push({conversation_id:target.id,user_id:me.id,role:'member',last_read_at:now(),last_delivered_at:now()});}}
         else{
           if(blockBetween(me.id,other.id))
             return json(res,403,{error:blockedBy(me.id,other.id)
               ?'You blocked this person. Unblock them to forward to them.'
               :'You cannot message this person.'});
           target=db.conversations.find(c=>!c.is_group&&isMember(c.id,me.id)&&isMember(c.id,other.id)&&membersOf(c.id).length===2);
           if(!target){target={id:id(),is_group:false,title:'',created_at:now()};
             db.conversations.push(target);
             db.conversation_members.push({conversation_id:target.id,user_id:me.id,role:'member',last_read_at:now(),last_delivered_at:now()});
             db.conversation_members.push({conversation_id:target.id,user_id:other.id,role:'member',last_read_at:null,last_delivered_at:null});}}}
       else return json(res,400,{error:'Choose where to forward this message.'});
       if(!target.is_group){const tOther=membersOf(target.id).find(m=>m.user_id!==me.id);
         if(tOther&&blockBetween(me.id,tOther.user_id))
           return json(res,403,{error:blockedBy(me.id,tOther.user_id)
             ?'You blocked this person. Unblock them to forward to them.'
             :'You cannot message this person.'});}
       const origSender=profileById(msg.sender_id);
       const fwd={id:id(),conversation_id:target.id,sender_id:me.id,type:msg.type,
         content:msg.content,media_url:msg.media_url,created_at:now(),reply_to_id:null,
         voice_duration:msg.voice_duration||null,voice_peaks:msg.voice_peaks||[],listened_by:[],
         deleted:false,forwarded:true,expires_at:target.disappearing_seconds?new Date(Date.now()+target.disappearing_seconds*1000).toISOString():null,
         forwarded_from_name:origSender?origSender.display_name:''};
       db.messages.push(fwd);
       for(const m of membersOf(target.id)){m.archived=false;
         if(m.user_id===me.id){m.last_read_at=now();m.last_delivered_at=now();}}
       save();return json(res,201,{message:publicMessage(fwd,me.id),
         conversation:conversationView(target,me)});}
     return json(res,404,{error:'Not found.'});}
   const convMatch=p.match(/^\/api\/conversations\/([\w-]+)\/(messages|read|typing)$/);
   if(convMatch){const conv=db.conversations.find(c=>c.id===convMatch[1]);
     if(!conv||!isMember(conv.id,me.id))return json(res,404,{error:'Chat not found.'});
     const myMem=membersOf(conv.id).find(m=>m.user_id===me.id);
     if(convMatch[2]==='messages'&&req.method==='GET'){cleanupDisappearing();
       myMem.last_delivered_at=now();myMem.last_read_at=now();save();
       const tmap=typing.get(conv.id)||new Map();
       const typingUsers=[...tmap.entries()].filter(([uid,until])=>uid!==me.id&&until>Date.now())
         .map(([uid])=>{const pr=profileById(uid);return pr?pr.display_name:'';}).filter(Boolean);
       return json(res,200,{conversation:conversationView(conv,me),
         messages:db.messages.filter(m=>m.conversation_id===conv.id).slice(-200).map(m=>publicMessage(m,me.id)),
         typing:typingUsers});}
     if(convMatch[2]==='messages'&&req.method==='POST'){const b=await body(req);
       const type=b.type;
       if(!['text','image','voice','e2e'].includes(type))return json(res,400,{error:'Invalid message type.'});
       // End-to-end encrypted 1-on-1 message: the client encrypts the
       // payload (text / photo / voice data) with a random AES-GCM key
       // and wraps that key for each recipient+sender device using
       // ECDH P-256. The server stores ciphertext only and cannot read
       // it. Groups are NOT end-to-end encrypted yet, so e2e is refused
       // there instead of faking a lock.
       let e2e=null;
       if(type==='e2e'){
         if(conv.is_group)return json(res,400,{error:'Group chats are not end-to-end encrypted yet.'});
         const env=b.e2e;
         const b64=v=>typeof v==='string'&&/^[A-Za-z0-9_-]+$/.test(v);
         if(!env||env.v!==1||!b64(env.iv)||env.iv.length>64||
            !b64(env.ciphertext)||env.ciphertext.length>2800000||
            !Array.isArray(env.wraps)||!env.wraps.length||env.wraps.length>16||
            !env.sender_public_key_jwk||env.sender_public_key_jwk.kty!=='EC'||
            env.sender_public_key_jwk.crv!=='P-256'||
            !b64(env.sender_public_key_jwk.x)||!b64(env.sender_public_key_jwk.y))
           return json(res,400,{error:'That encrypted message could not be sent. Please try again.'});
         for(const w of env.wraps){
           if(!w||typeof w.user_id!=='string'||typeof w.device_id!=='string'||
              !b64(w.iv)||w.iv.length>64||!b64(w.wrapped_key)||w.wrapped_key.length>512)
             return json(res,400,{error:'That encrypted message could not be sent. Please try again.'});}
         e2e={v:1,iv:env.iv,ciphertext:env.ciphertext,
           sender_device_id:String(env.sender_device_id||'').slice(0,80),
           sender_public_key_jwk:{kty:'EC',crv:'P-256',x:env.sender_public_key_jwk.x,y:env.sender_public_key_jwk.y},
           wraps:env.wraps.map(w=>({user_id:w.user_id,device_id:String(w.device_id).slice(0,80),
             iv:w.iv,wrapped_key:w.wrapped_key}))};}
       const content=type==='e2e'?'':String(b.content||'').trim().slice(0,4000);
       if(type==='text'&&!content)return json(res,400,{error:'Write a message first.'});
       if(type==='image'&&!validDataUrl(b.media_url,['image/png','image/jpeg','image/webp','image/gif'],2000000)||type==='image'&&!b.media_url)
         return json(res,400,{error:'That picture could not be sent. Please try again.'});
       if(type==='voice'&&(!b.media_url||!validDataUrl(b.media_url,['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/x-m4a'],2000000)))
         return json(res,400,{error:'Voice note is too large or not audio.'});
       let replyToId=null;
       if(b.reply_to_id){const orig=db.messages.find(m=>m.id===b.reply_to_id&&m.conversation_id===conv.id);
         if(!orig)return json(res,400,{error:'The message you are replying to was not found in this chat.'});
         replyToId=orig.id;}
       if(!conv.is_group){const otherMem=membersOf(conv.id).find(m=>m.user_id!==me.id);
         if(otherMem&&blockBetween(me.id,otherMem.user_id))
           return json(res,403,{error:blockedBy(me.id,otherMem.user_id)
             ?'You blocked this person. Unblock them to send a message.'
             :'You cannot message this person.'});}
       const msg={id:id(),conversation_id:conv.id,sender_id:me.id,type,content,media_url:(type==='text'||type==='e2e')?'':b.media_url,e2e,created_at:now(),reply_to_id:replyToId,deleted:false,
         voice_duration:(type==='voice'||type==='e2e')&&Number.isFinite(Number(b.voice_duration))?Math.max(0,Math.min(3600,Number(b.voice_duration))):null,
         voice_peaks:(type==='voice'||type==='e2e')&&Array.isArray(b.voice_peaks)?b.voice_peaks.slice(0,80).map(v=>Math.max(0,Math.min(1,Number(v)||0))):[],
         listened_by:[],expires_at:conv.disappearing_seconds
           ?new Date(Date.now()+conv.disappearing_seconds*1000).toISOString():null};
       db.messages.push(msg);
       // A new message unarchives the chat for everyone (WhatsApp-like).
       for(const m of membersOf(conv.id))m.archived=false;
       myMem.last_read_at=now();myMem.last_delivered_at=now();save();
       return json(res,201,{message:publicMessage(msg,me.id)});}
     if(convMatch[2]==='read'&&req.method==='POST'){myMem.last_read_at=now();myMem.last_delivered_at=now();save();return json(res,200,{ok:true});}
     if(convMatch[2]==='typing'&&req.method==='POST'){
       if(!typing.has(conv.id))typing.set(conv.id,new Map());
       typing.get(conv.id).set(me.id,Date.now()+4000);return json(res,200,{ok:true});}
     return json(res,404,{error:'Not found.'});}
   // ---- statuses (24 hours) ----
   if(p==='/api/statuses'&&req.method==='GET'){cleanupExpiredStatuses();
     const list=db.statuses.filter(st=>st.user_id===me.id||!blockBetween(me.id,st.user_id))
       .map(st=>statusView(st,me))
       .sort((a,b)=>b.created_at.localeCompare(a.created_at));
     return json(res,200,{statuses:list});}
   // Raw binary upload for status photo/video/voice/music: streams to disk,
   // so normal phone videos are not squeezed into base64 JSON.
   if(p==='/api/statuses/upload'&&req.method==='POST'){
     cleanupExpiredStatuses();
     const mime=String(req.headers['content-type']||'').split(';')[0].trim().toLowerCase();
     const ext=STATUS_MIME[mime];
     if(!ext){req.resume();return json(res,400,{error:'Please choose a photo, video or voice recording for your status.'});}
     const dec=v=>{try{return decodeURIComponent(String(v||''));}catch{return String(v||'');}};
     const caption=dec(req.headers['x-status-caption']).trim().slice(0,500); // optional
     const textOverlay=dec(req.headers['x-status-text-overlay']).trim().slice(0,200);
     const background=dec(req.headers['x-status-background']).trim().slice(0,40);
     const musicName=dec(req.headers['x-status-music-name']).trim().slice(0,200);
     const filename=id()+ext;
     const dest=path.join(MEDIA_DIR,filename);
     const out=fs.createWriteStream(dest);
     let size=0,failed=false;
     await new Promise(resolve=>{
       req.on('data',c=>{size+=c.length;
         if(size>STATUS_MAX_BYTES&&!failed){failed=true;out.destroy();
           try{fs.unlinkSync(dest);}catch{}}
         else if(!failed)out.write(c);});
       req.on('end',()=>{if(!failed)out.end(()=>resolve());else resolve();});
       req.on('error',()=>{failed=true;out.destroy();try{fs.unlinkSync(dest);}catch{}resolve();});
     });
     if(failed||size===0){try{fs.unlinkSync(dest);}catch{}
       return json(res,failed?413:400,{error:failed
         ?'This one is bigger than 80 MB. Please choose a shorter video (under 80 MB) and it will post.'
         :'That file did not come through. Please choose it again.'});}
     const st=makeStatus(me,{media_file:filename,media_type:statusMediaType(mime),
       caption,text_overlay:textOverlay,background,music_name:musicName});
     return json(res,201,{status:statusView(st,me)});}
   if(p==='/api/statuses'&&req.method==='POST'){const b=await body(req);
     cleanupExpiredStatuses();
     const caption=String(b.caption||'').trim().slice(0,500); // always optional
     const text=String(b.text||'').trim().slice(0,700);
     const background=String(b.background||'').trim().slice(0,40);
     const textOverlay=String(b.text_overlay||'').trim().slice(0,200);
     const musicName=String(b.music_name||'').trim().slice(0,200);
     // Text status (coloured background) — caption not needed.
     if(text&&!b.media_url){
       const st=makeStatus(me,{media_type:'text',caption,text,background,text_overlay:textOverlay,music_name:musicName});
       return json(res,201,{status:statusView(st,me)});}
     // Backward-compatible small data-URL photo status; caption optional.
     if(b.media_url){
       if(!validDataUrl(b.media_url,['image/png','image/jpeg','image/webp','image/gif'],6000000))
         return json(res,400,{error:'Please choose a photo for your status, or post it from the gallery so it can be prepared for posting.'});
       const st=makeStatus(me,{media_url:b.media_url,media_type:'image',caption,background,text_overlay:textOverlay,music_name:musicName});
       return json(res,201,{status:statusView(st,me)});}
     return json(res,400,{error:'Write something, or choose a photo, video or voice recording for your status.'});}
   const stMatch=p.match(/^\/api\/statuses\/([\w-]+)(\/(view|views))?$/);
   if(stMatch){cleanupExpiredStatuses();
     const st=db.statuses.find(x=>x.id===stMatch[1]);
     if(!st||(st.user_id!==me.id&&blockBetween(me.id,st.user_id)))
       return json(res,404,{error:'Status not found or it has expired.'});
     if(stMatch[3]==='view'&&req.method==='POST'){
       if(st.user_id!==me.id){const existing=db.status_views.find(v=>v.status_id===st.id&&v.viewer_id===me.id);
         if(existing)existing.viewed_at=now();
         else db.status_views.push({id:id(),status_id:st.id,viewer_id:me.id,viewed_at:now()});
         save();}
       return json(res,200,{ok:true,status:statusView(st,me)});}
     if(stMatch[3]==='views'&&req.method==='GET'){
       if(st.user_id!==me.id)return json(res,403,{error:'Only the person who posted this status can see its views.'});
       const viewers=db.status_views.filter(v=>v.status_id===st.id)
         .sort((a,b)=>b.viewed_at.localeCompare(a.viewed_at))
         .map(v=>({viewer_id:v.viewer_id,viewed_at:v.viewed_at,profile:publicProfile(profileById(v.viewer_id),me.id)}))
         .filter(v=>v.profile);
       return json(res,200,{views_count:viewers.length,viewers});}
     if(!stMatch[3]&&req.method==='DELETE'){
       if(st.user_id!==me.id)return json(res,403,{error:'You can only delete your own status.'});
       if(st.media_file){try{fs.unlinkSync(path.join(MEDIA_DIR,path.basename(st.media_file)));}catch{}}
       db.statuses=db.statuses.filter(x=>x.id!==st.id);
       db.status_views=db.status_views.filter(v=>v.status_id!==st.id);
       save();return json(res,200,{ok:true,deleted:true});}
     return json(res,404,{error:'Not found.'});}

   // ---- calls (Version 2 Part 1: voice + video, 1-on-1 WebRTC) ----
   if(p==='/api/calls/config'&&req.method==='GET'){
     return json(res,200,{ice_servers:iceServers(),
       turn_configured:!!String(process.env.TURN_URL||'').trim(),
       ring_timeout_seconds:CALL_RING_MS/1000,group_max_participants:GROUP_CALL_MAX});}
   if(p==='/api/calls'&&req.method==='GET'){expireRingingCalls();
     const list=[...db.calls.filter(c=>c.caller_id===me.id||c.callee_id===me.id)
       .map(c=>callView(c,me)),
       ...(db.group_calls||[]).filter(r=>groupParticipant(r,me.id))
       .map(r=>groupCallView(r,me))]
       .sort((a,b)=>b.started_at.localeCompare(a.started_at)).slice(0,100);
     return json(res,200,{calls:list});}
   if(p==='/api/calls/pending'&&req.method==='GET'){expireRingingCalls();
     const incoming=db.calls.find(c=>c.callee_id===me.id&&c.status==='ringing');
     const active=db.calls.find(c=>(c.caller_id===me.id||c.callee_id===me.id)&&
       (c.status==='ringing'||c.status==='accepted'));
     const gIncoming=(db.group_calls||[]).find(r=>r.status==='active'&&
       r.participants.some(x=>x.user_id===me.id&&x.status==='ringing'));
     const gActive=activeGroupCallFor(me.id);
     return json(res,200,{incoming:incoming?callView(incoming,me):null,
       active:active?callView(active,me):null,
       group_incoming:gIncoming?groupCallView(gIncoming,me):null,
       group_active:gActive?groupCallView(gActive,me):null});}
   if(p==='/api/calls'&&req.method==='POST'){expireRingingCalls();
     const b=await body(req);
     const type=b.type;
     if(!['voice','video'].includes(type))
       return json(res,400,{error:'Call type must be voice or video.'});
     const callee=profileById(String(b.callee_id||b.user_id||''));
     if(!callee)return json(res,404,{error:'Person not found.'});
     if(callee.id===me.id)return json(res,400,{error:'You cannot call yourself.'});
     if(blockBetween(me.id,callee.id))
       return json(res,403,{error:blockedBy(me.id,callee.id)
         ?'You blocked this person. Unblock them to call.'
         :'You cannot call this person.'});
     if(activeCallFor(me.id))
       return json(res,409,{error:'You are already in a call.'});
     if(activeCallFor(callee.id)){
       const busy={id:id(),caller_id:me.id,callee_id:callee.id,type,status:'busy',
         end_reason:'busy',started_at:now(),answered_at:null,ended_at:now(),duration:0};
       db.calls.push(busy);save();
       return json(res,409,{error:callee.display_name+' is busy on another call.',
         call:callView(busy,me)});}
     const call={id:id(),caller_id:me.id,callee_id:callee.id,type,status:'ringing',
       end_reason:'',started_at:now(),answered_at:null,ended_at:null,duration:null};
     db.calls.push(call);
     callSignals.set(call.id,{offer:null,answer:null,candidates:{caller:[],callee:[]}});
     save();return json(res,201,{call:callView(call,me),ice_servers:iceServers()});}
   // ---- group calls (mesh WebRTC, max 5 people including host) ----
   if(p==='/api/group-calls'&&req.method==='POST'){expireRingingCalls();
     const b=await body(req);const type=b.type;
     if(!['voice','video'].includes(type))
       return json(res,400,{error:'Call type must be voice or video.'});
     let conv=null;
     if(b.conversation_id){
       conv=db.conversations.find(c=>c.id===String(b.conversation_id));
       if(!conv||!isMember(conv.id,me.id))
         return json(res,404,{error:'Group not found.'});}
     let ids=Array.isArray(b.participant_ids)?b.participant_ids:[];
     ids=[...new Set(ids.map(x=>String(x||'')).filter(x=>x&&x!==me.id))];
     if(conv&&conv.is_group&&!ids.length)
       ids=membersOf(conv.id).map(m=>m.user_id).filter(x=>x!==me.id);
     if(!ids.length)
       return json(res,400,{error:'Choose at least one person for the group call.'});
     if(ids.length+1>GROUP_CALL_MAX)
       return json(res,409,{error:'A group call can have '+GROUP_CALL_MAX+
         ' people at most, including you. Choose up to '+(GROUP_CALL_MAX-1)+' people.'});
     const people=ids.map(x=>profileById(x));
     if(people.some(x=>!x))return json(res,404,{error:'Person not found.'});
     if(conv&&conv.is_group&&ids.some(x=>!isMember(conv.id,x)))
       return json(res,403,{error:'Only people in this group can join its call.'});
     for(const person of people)if(blockBetween(me.id,person.id))
       return json(res,403,{error:blockedBy(me.id,person.id)
         ?'You blocked '+person.display_name+'. Unblock them to add them to a call.'
         :'You cannot add '+person.display_name+' to a call.'});
     if(activeCallFor(me.id))
       return json(res,409,{error:'You are already in a call.'});
     const room={id:id(),host_id:me.id,
       title:String(b.title||(conv?conv.title:'')||'').trim().slice(0,80),
       conversation_id:conv?conv.id:null,type,status:'active',end_reason:'',
       started_at:now(),ended_at:null,duration:null,
       participants:[{user_id:me.id,status:'joined',invited_at:now(),
         joined_at:now(),left_at:null,invited_by:me.id},
         ...people.map(person=>({user_id:person.id,
           status:activeCallFor(person.id)?'busy':'ringing',
           invited_at:now(),joined_at:null,left_at:null,invited_by:me.id}))]};
     db.group_calls.push(room);groupSignals.set(room.id,[]);save();
     return json(res,201,{call:groupCallView(room,me),ice_servers:iceServers()});}
   const gMatch=p.match(/^\/api\/group-calls\/([\w-]+)(\/(signal|join|decline|leave|end|invite))?$/);
   if(gMatch){expireRingingCalls();
     const room=groupRoomById(gMatch[1]);
     const mine=room?groupParticipant(room,me.id):null;
     if(!room||!mine)return json(res,404,{error:'Group call not found.'});
     const action=gMatch[3];
     if(!action&&req.method==='GET'){
       return json(res,200,{call:groupCallView(room,me),
         signals:groupSignalsFor(room,me),ice_servers:iceServers()});}
     if(action==='join'&&req.method==='POST'){
       if(room.status!=='active')
         return json(res,409,{error:'This group call has ended.'});
       if(mine.status==='joined')
         return json(res,200,{call:groupCallView(room,me),
           signals:groupSignalsFor(room,me),ice_servers:iceServers()});
       if(mine.status!=='ringing')
         return json(res,409,{error:'This group call is no longer ringing for you.'});
       const other=db.calls.find(c=>(c.caller_id===me.id||c.callee_id===me.id)&&
         (c.status==='ringing'||c.status==='accepted'));
       const otherGroup=(db.group_calls||[]).find(r=>r.id!==room.id&&r.status==='active'&&
         r.participants.some(x=>x.user_id===me.id&&['ringing','joined'].includes(x.status)));
       if(other||otherGroup)
         return json(res,409,{error:'You are already in a call.'});
       mine.status='joined';mine.joined_at=now();mine.left_at=null;save();
       return json(res,200,{call:groupCallView(room,me),
         signals:groupSignalsFor(room,me),ice_servers:iceServers()});}
     if(action==='decline'&&req.method==='POST'){
       if(mine.status==='ringing'){mine.status='declined';mine.left_at=now();
         if(!room.participants.some(x=>['ringing','joined'].includes(x.status)))
           endGroupRoom(room,'ended');
         save();}
       return json(res,200,{call:groupCallView(room,me)});}
     if(action==='leave'&&req.method==='POST'){
       if(room.status==='active'){
         if(room.host_id===me.id)endGroupRoom(room,'ended');
         else if(['ringing','joined'].includes(mine.status)){
           mine.status=mine.status==='ringing'?'declined':'left';mine.left_at=now();
           if(!room.participants.some(x=>['ringing','joined'].includes(x.status)))
             endGroupRoom(room,'ended');}
         save();}
       return json(res,200,{call:groupCallView(room,me)});}
     if(action==='end'&&req.method==='POST'){
       if(room.status==='active'){
         // Host ends the call for everyone; anyone else just leaves.
         if(room.host_id===me.id)endGroupRoom(room,'ended');
         else if(['ringing','joined'].includes(mine.status)){
           mine.status=mine.status==='ringing'?'declined':'left';mine.left_at=now();
           if(!room.participants.some(x=>['ringing','joined'].includes(x.status)))
             endGroupRoom(room,'ended');}
         save();}
       return json(res,200,{call:groupCallView(room,me)});}
     if(action==='invite'&&req.method==='POST'){const b=await body(req);
       if(room.status!=='active')
         return json(res,409,{error:'This group call has ended.'});
       if(mine.status!=='joined')
         return json(res,403,{error:'Join the call before adding people.'});
       let ids=Array.isArray(b.participant_ids)?b.participant_ids
         :(b.user_id?[b.user_id]:[]);
       ids=[...new Set(ids.map(x=>String(x||'')).filter(Boolean))];
       if(!ids.length)return json(res,400,{error:'Choose a person to add.'});
       // People who left/declined/missed can be invited again; people
       // already ringing/joined are not counted twice.
       const fresh=ids.filter(x=>{const ex=groupParticipant(room,x);
         return !ex||!['ringing','joined'].includes(ex.status);});
       if(groupActiveCount(room)+fresh.length>GROUP_CALL_MAX)
         return json(res,409,{error:'This call is full. A group call can have '+
           GROUP_CALL_MAX+' people at most, including the host.'});
       const people=fresh.map(x=>profileById(x));
       if(people.some(x=>!x))return json(res,404,{error:'Person not found.'});
       if(people.some(x=>x.id===me.id))
         return json(res,400,{error:'You are already in this call.'});
       for(const person of people)if(blockBetween(me.id,person.id))
         return json(res,403,{error:blockedBy(me.id,person.id)
           ?'You blocked '+person.display_name+'. Unblock them to add them to a call.'
           :'You cannot add '+person.display_name+' to a call.'});
       for(const person of people){
         const status=activeCallFor(person.id)?'busy':'ringing';
         const ex=groupParticipant(room,person.id);
         if(ex){ex.status=status;ex.invited_at=now();ex.joined_at=null;
           ex.left_at=null;ex.invited_by=me.id;}
         else room.participants.push({user_id:person.id,status,
           invited_at:now(),joined_at:null,left_at:null,invited_by:me.id});}
       save();return json(res,200,{call:groupCallView(room,me)});}
     if(action==='signal'&&req.method==='POST'){const b=await body(req);
       if(room.status!=='active')
         return json(res,409,{error:'This group call has ended.'});
       if(mine.status!=='joined')
         return json(res,403,{error:'Join the call before sending call signals.'});
       const to=groupParticipant(room,String(b.to_user_id||''));
       if(!to||to.user_id===me.id)
         return json(res,404,{error:'Person is not in this group call.'});
       if(to.status!=='joined')
         return json(res,409,{error:'That person has not joined the call yet.'});
       const kind=b.kind;
       if(!['offer','answer','candidate'].includes(kind))
         return json(res,400,{error:'Signal kind must be offer, answer or candidate.'});
       if(!groupSignals.has(room.id))groupSignals.set(room.id,[]);
       const list=groupSignals.get(room.id);
       const entry={seq:++groupSignalSeq,from:me.id,to:to.user_id,kind};
       if(kind==='candidate'){
         if(!b.candidate||typeof b.candidate!=='object')
           return json(res,400,{error:'Candidate is missing.'});
         if(JSON.stringify(b.candidate).length>4000)
           return json(res,400,{error:'Candidate is too large.'});
         entry.candidate=b.candidate;}
       else{const sdp=String(b.sdp||'');
         if(!sdp||sdp.length>30000)
           return json(res,400,{error:'Call description is missing or too large.'});
         entry.sdp=sdp;}
       list.push(entry);
       if(list.length>2000)list.splice(0,list.length-2000);
       return json(res,200,{ok:true,call:groupCallView(room,me)});}
     return json(res,404,{error:'Not found.'});}
   const callMatch=p.match(/^\/api\/calls\/([\w-]+)(\/(signal|accept|reject|end))?$/);
   if(callMatch){expireRingingCalls();
     const call=db.calls.find(c=>c.id===callMatch[1]);
     if(!call||(call.caller_id!==me.id&&call.callee_id!==me.id))
       return json(res,404,{error:'Call not found.'});
     const action=callMatch[3];
     if(!action&&req.method==='GET'){
       return json(res,200,{call:callView(call,me),signals:signalsFor(call,me),
         ice_servers:iceServers()});}
     if(action==='signal'&&req.method==='POST'){const b=await body(req);
       if(!['ringing','accepted'].includes(call.status))
         return json(res,409,{error:'This call has ended.'});
       const kind=b.kind;
       if(!['offer','answer','candidate'].includes(kind))
         return json(res,400,{error:'Signal kind must be offer, answer or candidate.'});
       const mine=call.caller_id===me.id?'caller':'callee';
       if(kind==='offer'&&mine!=='caller')
         return json(res,403,{error:'Only the caller can send the offer.'});
       if(kind==='answer'&&mine!=='callee')
         return json(res,403,{error:'Only the person called can send the answer.'});
       if(!callSignals.has(call.id))
         callSignals.set(call.id,{offer:null,answer:null,candidates:{caller:[],callee:[]}});
       const sig=callSignals.get(call.id);
       if(kind==='candidate'){
         if(!b.candidate||typeof b.candidate!=='object')
           return json(res,400,{error:'Candidate is missing.'});
         const cand=JSON.stringify(b.candidate);
         if(cand.length>4000)return json(res,400,{error:'Candidate is too large.'});
         if(sig.candidates[mine].length<200)sig.candidates[mine].push(b.candidate);}
       else{const sdp=String(b.sdp||'');
         if(!sdp||sdp.length>30000)
           return json(res,400,{error:'Call description is missing or too large.'});
         sig[kind]={type:kind,sdp};}
       return json(res,200,{ok:true,call:callView(call,me)});}
     if(action==='accept'&&req.method==='POST'){
       if(call.callee_id!==me.id)
         return json(res,403,{error:'Only the person called can accept.'});
       if(call.status!=='ringing')
         return json(res,409,{error:'This call is no longer ringing.'});
       call.status='accepted';call.answered_at=now();save();
       return json(res,200,{call:callView(call,me),signals:signalsFor(call,me),
         ice_servers:iceServers()});}
     if(action==='reject'&&req.method==='POST'){
       if(call.callee_id!==me.id)
         return json(res,403,{error:'Only the person called can reject.'});
       if(call.status==='ringing'){call.status='rejected';call.end_reason='rejected';
         call.ended_at=now();call.duration=0;callSignals.delete(call.id);save();}
       return json(res,200,{call:callView(call,me)});}
     if(action==='end'&&req.method==='POST'){
       if(call.status==='ringing'){
         if(call.caller_id===me.id){call.status='ended';call.end_reason='cancelled';}
         else{call.status='rejected';call.end_reason='rejected';}
         call.ended_at=now();call.duration=0;}
       else if(call.status==='accepted'){
         call.status='ended';call.end_reason='ended';call.ended_at=now();
         call.duration=callDuration(call);}
       callSignals.delete(call.id);save();
       return json(res,200,{call:callView(call,me)});}
     return json(res,404,{error:'Not found.'});}
   // ---- channels / broadcasts ----
   const channelView=ch=>({id:ch.id,owner_id:ch.owner_id,title:ch.title,description:ch.description,created_at:ch.created_at,
     owner:publicProfile(profileById(ch.owner_id),me.id),
     followers:db.channel_followers.filter(f=>f.channel_id===ch.id).length,
     following:db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id),
     unread:(()=>{const r=db.channel_reads.find(x=>x.channel_id===ch.id&&x.user_id===me.id);
       return db.channel_posts.filter(x=>x.channel_id===ch.id&&x.author_id!==me.id&&(!r||x.created_at>r.last_read_at)).length;})(),
     last_post:(()=>{const posts=db.channel_posts.filter(x=>x.channel_id===ch.id);return posts.length?posts[posts.length-1]:null;})()});
   if(p==='/api/channels'&&req.method==='GET')return json(res,200,{channels:db.channels.map(channelView)});
   if(p==='/api/channels'&&req.method==='POST'){const b=await body(req);
     const title=String(b.title||'').trim().slice(0,80);
     if(!title)return json(res,400,{error:'Enter a channel name.'});
     const ch={id:id(),owner_id:me.id,title,description:String(b.description||'').trim().slice(0,300),created_at:now()};
     db.channels.push(ch);
     db.channel_followers.push({channel_id:ch.id,user_id:me.id,created_at:now()});
     db.channel_reads.push({channel_id:ch.id,user_id:me.id,last_read_at:now()});
     save();return json(res,201,{channel:channelView(ch)});}
   const chMatch=p.match(/^\/api\/channels\/([\w-]+)\/(follow|posts)$/);
   if(chMatch){const ch=db.channels.find(c=>c.id===chMatch[1]);
     if(!ch)return json(res,404,{error:'Channel not found.'});
     if(chMatch[2]==='follow'&&req.method==='POST'){
       if(!db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id)){
         db.channel_followers.push({channel_id:ch.id,user_id:me.id,created_at:now()});
         if(!db.channel_reads.some(r=>r.channel_id===ch.id&&r.user_id===me.id))
           db.channel_reads.push({channel_id:ch.id,user_id:me.id,last_read_at:now()});
         save();}
       return json(res,200,{channel:channelView(ch)});}
     if(chMatch[2]==='posts'&&req.method==='GET'){
       if(ch.owner_id!==me.id&&!db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id))
         return json(res,403,{error:'Follow this channel to read its posts.'});
       const readRec=db.channel_reads.find(r=>r.channel_id===ch.id&&r.user_id===me.id);
       if(readRec)readRec.last_read_at=now();
       else db.channel_reads.push({channel_id:ch.id,user_id:me.id,last_read_at:now()});
       save();
       return json(res,200,{channel:channelView(ch),
         posts:db.channel_posts.filter(x=>x.channel_id===ch.id).slice(-100)
           .map(x=>({...x,author:publicProfile(profileById(x.author_id))}))});}
     if(chMatch[2]==='posts'&&req.method==='POST'){
       if(ch.owner_id!==me.id)return json(res,403,{error:'Only the channel owner can post here.'});
       const b=await body(req);const content=String(b.content||'').trim().slice(0,4000);
       if(!content&&!b.media_url)return json(res,400,{error:'Write an announcement first.'});
       if(!validDataUrl(b.media_url,['image/png','image/jpeg','image/webp','image/gif'],2000000))
         return json(res,400,{error:'That picture could not be posted. Please try again.'});
       const post={id:id(),channel_id:ch.id,author_id:me.id,content,media_url:b.media_url||'',created_at:now()};
       db.channel_posts.push(post);save();
       return json(res,201,{post:{...post,author:publicProfile(me,me.id)}});}
     return json(res,404,{error:'Not found.'});}
   if(p==='/api/communities'&&req.method==='GET'){
     const groups=db.conversations.filter(c=>c.is_group&&isMember(c.id,me.id)).map(c=>conversationView(c,me));
     const chans=db.channels.filter(ch=>ch.owner_id===me.id||db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id)).map(channelView);
     return json(res,200,{groups,channels:chans,events:db.events.map(ev=>({id:ev.id,owner_id:ev.owner_id,title:ev.title,description:ev.description||'',starts_at:ev.starts_at||'',created_at:ev.created_at,owner:publicProfile(profileById(ev.owner_id),me.id),mine:ev.owner_id===me.id})).sort((a,b)=>String(a.starts_at||a.created_at).localeCompare(String(b.starts_at||b.created_at)))});}
   return json(res,404,{error:'Not found.'});
  }
  // ---- status media files (unguessable uuid names; statuses are visible
  // to signed-in MuChat users, same as the status list) ----
  if(p.startsWith('/media/')&&(req.method==='GET'||req.method==='HEAD')){
    cleanupExpiredStatuses();
    const name=path.basename(decodeURIComponent(p.slice(7)));
    if(!/^[\w-]+\.(jpg|png|webp|gif|mp4|webm|mov|3gp|ogg|m4a|mp3|wav|aac)$/.test(name))
      {res.writeHead(404);return res.end('Not found');}
    const full=path.join(MEDIA_DIR,name);
    if(!fs.existsSync(full)){res.writeHead(404);return res.end('Not found');}
    const ext=path.extname(name).toLowerCase();
    const type={'.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif',
      '.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.3gp':'video/3gpp',
      '.ogg':'audio/ogg','.m4a':'audio/mp4','.mp3':'audio/mpeg','.wav':'audio/wav','.aac':'audio/aac'}[ext]||'application/octet-stream';
    const size=fs.statSync(full).size;
    const range=req.headers.range&&String(req.headers.range).match(/bytes=(\d*)-(\d*)/);
    res.setHeader('Content-Type',type);res.setHeader('Accept-Ranges','bytes');
    res.setHeader('Cache-Control','private, max-age=86400');
    if(range){const start=range[1]?parseInt(range[1],10):0;
      const end=range[2]?Math.min(parseInt(range[2],10),size-1):size-1;
      if(start>end){res.writeHead(416);return res.end();}
      res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});
      if(req.method==='HEAD')return res.end();
      return fs.createReadStream(full,{start,end}).pipe(res);}
    res.writeHead(200,{'Content-Length':size});
    if(req.method==='HEAD')return res.end();
    return fs.createReadStream(full).pipe(res);}
  // ---- static ----
  let file=p==='/'?'/index.html':decodeURIComponent(p);
  const full=path.normalize(path.join(PUB,file));
  if(!full.startsWith(PUB)||!fs.existsSync(full)||fs.statSync(full).isDirectory()){
    res.writeHead(200,{'Content-Type':MIME['.html'],'Cache-Control':'no-store, no-cache, must-revalidate'});
    return res.end(fs.readFileSync(path.join(PUB,'index.html')));}
  res.writeHead(200,{'Content-Type':MIME[path.extname(full)]||'application/octet-stream',
    'Cache-Control':['/index.html','/sw.js','/app.js','/manifest.webmanifest'].includes(file)?'no-store, no-cache, must-revalidate':'public, max-age=604800'});
  fs.createReadStream(full).pipe(res);
 }catch(e){json(res,e.message==='too large'?413:400,{error:e.message==='too large'?'That could not be sent. Please try again.':'Something went wrong. Please try again.'});}
});
server.listen(PORT,()=>console.log(`MuChat listening on ${PORT}`));
