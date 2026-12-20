'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
try{for(const line of fs.readFileSync(path.join(__dirname,'.env'),'utf8').split(/\r?\n/)){const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);if(m&&!(m[1] in process.env))process.env[m[1]]=m[2].replace(/^["']|["']$/g,'');}}catch{}
const PORT=process.env.PORT||3000;
const DATA_DIR=process.env.DATA_DIR||path.join(__dirname,'data');
const DB=path.join(DATA_DIR,'chatapp.json');
const PUB=path.join(__dirname,'public');
fs.mkdirSync(DATA_DIR,{recursive:true});
const empty=()=>({profiles:[],credentials:[],sessions:[],conversations:[],conversation_members:[],messages:[],statuses:[],channels:[],channel_followers:[],channel_posts:[]});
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
const publicProfile=p=>p?{id:p.id,username:p.username,display_name:p.display_name,avatar_url:p.avatar_url,about:p.about||'',last_seen_at:p.last_seen_at,online:Date.now()-(presence.get(p.id)||0)<ONLINE_MS}:null;
function hashPassword(pw,salt){return crypto.scryptSync(pw,salt,64).toString('hex');}
function makeSession(userId){const token=crypto.randomBytes(32).toString('hex');
  db.sessions=db.sessions.filter(s=>new Date(s.expires_at)>new Date());
  db.sessions.push({token_hash:crypto.createHash('sha256').update(token).digest('hex'),user_id:userId,expires_at:new Date(Date.now()+30*24*3600*1000).toISOString()});save();return token;}
function authUser(req){const t=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!t)return null;
  const h=crypto.createHash('sha256').update(t).digest('hex');
  const s=db.sessions.find(x=>x.token_hash===h&&new Date(x.expires_at)>new Date());if(!s)return null;
  const p=profileById(s.user_id);if(!p)return null;
  presence.set(p.id,Date.now());p.last_seen_at=now();return p;}
const membersOf=cid=>db.conversation_members.filter(m=>m.conversation_id===cid);
const isMember=(cid,uid)=>membersOf(cid).some(m=>m.user_id===uid);
function validDataUrl(v,kinds,maxChars){if(!v)return true;if(typeof v!=='string'||v.length>maxChars)return false;
  return kinds.some(k=>v.startsWith('data:'+k+';base64,'));}
function tickFor(msg){const others=membersOf(msg.conversation_id).filter(m=>m.user_id!==msg.sender_id);
  if(!others.length)return 'sent';
  if(others.every(m=>m.last_read_at&&m.last_read_at>=msg.created_at))return 'read';
  if(others.some(m=>(m.last_delivered_at&&m.last_delivered_at>=msg.created_at)||Date.now()-(presence.get(m.user_id)||0)<ONLINE_MS))return 'delivered';
  return 'sent';}
function replyPreview(m){if(!m.reply_to_id)return null;
  const orig=db.messages.find(x=>x.id===m.reply_to_id&&x.conversation_id===m.conversation_id);
  if(!orig)return null;const sender=profileById(orig.sender_id);
  return{id:orig.id,sender_id:orig.sender_id,sender_name:sender?sender.display_name:'',type:orig.type,
    content:orig.deleted?'This message was deleted':orig.content,deleted:!!orig.deleted};}
function publicMessage(m){const sender=profileById(m.sender_id);
  return{id:m.id,conversation_id:m.conversation_id,sender_id:m.sender_id,sender_name:sender?sender.display_name:'',
    type:m.type,content:m.deleted?'This message was deleted':m.content,media_url:m.deleted?'':m.media_url,
    created_at:m.created_at,tick:tickFor(m),reply_to_id:m.reply_to_id||null,reply_to:replyPreview(m),deleted:!!m.deleted};}
function conversationView(conv,me){const mem=membersOf(conv.id);
  const others=mem.filter(m=>m.user_id!==me.id).map(m=>publicProfile(profileById(m.user_id))).filter(Boolean);
  const msgs=db.messages.filter(m=>m.conversation_id===conv.id);
  const last=msgs.length?msgs[msgs.length-1]:null;
  const myMem=mem.find(m=>m.user_id===me.id);
  const unread=msgs.filter(m=>m.sender_id!==me.id&&(!myMem.last_read_at||m.created_at>myMem.last_read_at)).length;
  const title=conv.is_group?conv.title:(others[0]?others[0].display_name:'Chat');
  const avatar=conv.is_group?'':(others[0]?others[0].avatar_url:'');
  const online=!conv.is_group&&others[0]?others[0].online:false;
  return{id:conv.id,is_group:conv.is_group,title,created_at:conv.created_at,avatar_url:avatar,online,
    members:mem.map(m=>({...publicProfile(profileById(m.user_id)),role:m.role,last_read_at:m.last_read_at})),
    last_message:last?publicMessage(last):null,unread};}
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain','.xml':'application/xml'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'");
 const url=new URL(req.url,'http://x'),p=url.pathname;
 try{
  if(p.startsWith('/api/')){
   // ---- auth (no session needed) ----
   if(p==='/api/auth/signup'&&req.method==='POST'){const b=await body(req);
     const username=String(b.username||'').trim().toLowerCase();
     const display=String(b.display_name||'').trim().slice(0,60);
     const pw=String(b.password||'');
     if(!/^[a-z0-9_]{3,24}$/.test(username))return json(res,400,{error:'Username: 3-24 letters, numbers or underscore.'});
     if(!display)return json(res,400,{error:'Enter your display name.'});
     if(pw.length<6)return json(res,400,{error:'Password must be at least 6 characters.'});
     if(!validDataUrl(b.avatar_url,['image/png','image/jpeg','image/webp'],700000))return json(res,400,{error:'Profile photo is too large or not an image.'});
     if(db.profiles.some(x=>x.username===username))return json(res,409,{error:'That username is taken. Choose another.'});
     const prof={id:id(),username,display_name:display,avatar_url:b.avatar_url||'',about:String(b.about||'').trim().slice(0,200),last_seen_at:now()};
     const salt=crypto.randomBytes(16).toString('hex');
     db.profiles.push(prof);
     db.credentials.push({user_id:prof.id,username,salt,password_hash:hashPassword(pw,salt)});
     presence.set(prof.id,Date.now());
     return json(res,201,{token:makeSession(prof.id),profile:publicProfile(prof)});}
   if(p==='/api/auth/login'&&req.method==='POST'){const b=await body(req);
     const username=String(b.username||'').trim().toLowerCase();
     const key=(req.socket.remoteAddress||'')+'|'+username;const a=attempts.get(key)||{n:0,until:0};
     if(a.until>Date.now())return json(res,429,{error:'Too many tries. Wait a few minutes and try again.'});
     const cred=db.credentials.find(c=>c.username===username);
     const given=cred?Buffer.from(hashPassword(String(b.password||''),cred.salt)):Buffer.alloc(0);
     const real=cred?Buffer.from(cred.password_hash):Buffer.alloc(0);
     const ok=cred&&given.length===real.length&&crypto.timingSafeEqual(given,real);
     if(!ok){a.n++;if(a.n>=8){a.until=Date.now()+5*60*1000;a.n=0;}attempts.set(key,a);
       return json(res,401,{error:'Wrong username or password.'});}
     attempts.delete(key);const prof=profileById(cred.user_id);
     presence.set(prof.id,Date.now());prof.last_seen_at=now();
     return json(res,200,{token:makeSession(prof.id),profile:publicProfile(prof)});}
   const me=authUser(req);
   if(!me)return json(res,401,{error:'Login needed.'});
   if(p==='/api/auth/logout'&&req.method==='POST'){const t=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
     const h=crypto.createHash('sha256').update(t).digest('hex');
     db.sessions=db.sessions.filter(s=>s.token_hash!==h);save();return json(res,200,{ok:true});}
   if(p==='/api/me'&&req.method==='GET')return json(res,200,{profile:publicProfile(me)});
   if((p==='/api/me'&&(req.method==='PATCH'||req.method==='PUT'))||(p==='/api/me/profile'&&req.method==='POST')){
     const b=await body(req);
     // Own profile only: refuse any attempt to target another user or rename username.
     if((b.id&&b.id!==me.id)||(b.user_id&&b.user_id!==me.id))return json(res,403,{error:'You can only update your own profile.'});
     if(b.username!==undefined&&String(b.username).trim().toLowerCase()!==me.username)
       return json(res,403,{error:'Username cannot be changed.'});
     if(b.display_name!==undefined){const display=String(b.display_name||'').trim().slice(0,60);
       if(!display)return json(res,400,{error:'Enter your display name.'});me.display_name=display;}
     if(b.about!==undefined)me.about=String(b.about||'').trim().slice(0,200);
     if(b.avatar_url!==undefined){
       if(b.avatar_url!==''&&!validDataUrl(b.avatar_url,['image/png','image/jpeg','image/webp'],700000))
         return json(res,400,{error:'Profile photo is too large or not an image.'});
       me.avatar_url=b.avatar_url||'';}
     save();return json(res,200,{profile:publicProfile(me)});}
   if(p==='/api/users'&&req.method==='GET'){const q=String(url.searchParams.get('q')||'').trim().toLowerCase();
     const users=db.profiles.filter(x=>x.id!==me.id&&(!q||x.username.includes(q)||x.display_name.toLowerCase().includes(q))).slice(0,30).map(publicProfile);
     return json(res,200,{users});}
   // ---- conversations ----
   if(p==='/api/conversations'&&req.method==='GET'){
     // fetching the list marks messages delivered to me
     let changed=false;
     for(const m of db.conversation_members)if(m.user_id===me.id){m.last_delivered_at=now();changed=true;}
     if(changed)save();
     const mine=db.conversations.filter(c=>isMember(c.id,me.id)).map(c=>conversationView(c,me));
     mine.sort((a,b)=>String(b.last_message?.created_at||b.created_at).localeCompare(String(a.last_message?.created_at||a.created_at)));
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
     if(!other||other.id===me.id)return json(res,400,{error:'Choose a person to chat with.'});
     let conv=db.conversations.find(c=>!c.is_group&&isMember(c.id,me.id)&&isMember(c.id,other.id)&&membersOf(c.id).length===2);
     if(!conv){conv={id:id(),is_group:false,title:'',created_at:now()};db.conversations.push(conv);
       db.conversation_members.push({conversation_id:conv.id,user_id:me.id,role:'member',last_read_at:now(),last_delivered_at:now()});
       db.conversation_members.push({conversation_id:conv.id,user_id:other.id,role:'member',last_read_at:null,last_delivered_at:null});
       save();}
     return json(res,201,{conversation:conversationView(conv,me)});}
   const delMatch=p.match(/^\/api\/conversations\/([\w-]+)\/messages\/([\w-]+)$/)||p.match(/^\/api\/messages\/([\w-]+)$/);
   if(delMatch&&req.method==='DELETE'){
     const msg=db.messages.find(m=>m.id===(delMatch[2]||delMatch[1])&&(!delMatch[2]||m.conversation_id===delMatch[1]));
     if(!msg||!isMember(msg.conversation_id,me.id))return json(res,404,{error:'Message not found.'});
     if(msg.sender_id!==me.id)return json(res,403,{error:'You can only delete your own messages.'});
     msg.deleted=true;msg.content='';msg.media_url='';msg.deleted_at=now();save();
     return json(res,200,{message:publicMessage(msg)});}
   const convMatch=p.match(/^\/api\/conversations\/([\w-]+)\/(messages|read|typing)$/);
   if(convMatch){const conv=db.conversations.find(c=>c.id===convMatch[1]);
     if(!conv||!isMember(conv.id,me.id))return json(res,404,{error:'Chat not found.'});
     const myMem=membersOf(conv.id).find(m=>m.user_id===me.id);
     if(convMatch[2]==='messages'&&req.method==='GET'){
       myMem.last_delivered_at=now();myMem.last_read_at=now();save();
       const tmap=typing.get(conv.id)||new Map();
       const typingUsers=[...tmap.entries()].filter(([uid,until])=>uid!==me.id&&until>Date.now())
         .map(([uid])=>{const pr=profileById(uid);return pr?pr.display_name:'';}).filter(Boolean);
       return json(res,200,{conversation:conversationView(conv,me),
         messages:db.messages.filter(m=>m.conversation_id===conv.id).slice(-200).map(publicMessage),
         typing:typingUsers});}
     if(convMatch[2]==='messages'&&req.method==='POST'){const b=await body(req);
       const type=b.type;
       if(!['text','image','voice'].includes(type))return json(res,400,{error:'Invalid message type.'});
       const content=String(b.content||'').trim().slice(0,4000);
       if(type==='text'&&!content)return json(res,400,{error:'Write a message first.'});
       if(type==='image'&&!validDataUrl(b.media_url,['image/png','image/jpeg','image/webp','image/gif'],2000000)||type==='image'&&!b.media_url)
         return json(res,400,{error:'Image is too large or not an image.'});
       if(type==='voice'&&(!b.media_url||!validDataUrl(b.media_url,['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/x-m4a'],2000000)))
         return json(res,400,{error:'Voice note is too large or not audio.'});
       let replyToId=null;
       if(b.reply_to_id){const orig=db.messages.find(m=>m.id===b.reply_to_id&&m.conversation_id===conv.id);
         if(!orig)return json(res,400,{error:'The message you are replying to was not found in this chat.'});
         replyToId=orig.id;}
       const msg={id:id(),conversation_id:conv.id,sender_id:me.id,type,content,media_url:type==='text'?'':b.media_url,created_at:now(),reply_to_id:replyToId,deleted:false};
       db.messages.push(msg);myMem.last_read_at=now();myMem.last_delivered_at=now();save();
       return json(res,201,{message:publicMessage(msg)});}
     if(convMatch[2]==='read'&&req.method==='POST'){myMem.last_read_at=now();myMem.last_delivered_at=now();save();return json(res,200,{ok:true});}
     if(convMatch[2]==='typing'&&req.method==='POST'){
       if(!typing.has(conv.id))typing.set(conv.id,new Map());
       typing.get(conv.id).set(me.id,Date.now()+4000);return json(res,200,{ok:true});}
     return json(res,404,{error:'Not found.'});}
   // ---- statuses (24 hours) ----
   if(p==='/api/statuses'&&req.method==='GET'){const t=now();
     const list=db.statuses.filter(s=>s.expires_at>t)
       .map(s=>({...s,profile:publicProfile(profileById(s.user_id))}))
       .sort((a,b)=>b.created_at.localeCompare(a.created_at));
     return json(res,200,{statuses:list});}
   if(p==='/api/statuses'&&req.method==='POST'){const b=await body(req);
     const caption=String(b.caption||'').trim().slice(0,500);
     if(!caption&&!b.media_url)return json(res,400,{error:'Write something or add a photo for your status.'});
     if(!validDataUrl(b.media_url,['image/png','image/jpeg','image/webp','image/gif'],2000000))
       return json(res,400,{error:'Status photo is too large or not an image.'});
     const st={id:id(),user_id:me.id,media_url:b.media_url||'',caption,created_at:now(),
       expires_at:new Date(Date.now()+24*3600*1000).toISOString()};
     db.statuses.push(st);save();return json(res,201,{status:{...st,profile:publicProfile(me)}});}
   // ---- channels / broadcasts ----
   const channelView=ch=>({id:ch.id,owner_id:ch.owner_id,title:ch.title,description:ch.description,created_at:ch.created_at,
     owner:publicProfile(profileById(ch.owner_id)),
     followers:db.channel_followers.filter(f=>f.channel_id===ch.id).length,
     following:db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id),
     last_post:(()=>{const posts=db.channel_posts.filter(x=>x.channel_id===ch.id);return posts.length?posts[posts.length-1]:null;})()});
   if(p==='/api/channels'&&req.method==='GET')return json(res,200,{channels:db.channels.map(channelView)});
   if(p==='/api/channels'&&req.method==='POST'){const b=await body(req);
     const title=String(b.title||'').trim().slice(0,80);
     if(!title)return json(res,400,{error:'Enter a channel name.'});
     const ch={id:id(),owner_id:me.id,title,description:String(b.description||'').trim().slice(0,300),created_at:now()};
     db.channels.push(ch);
     db.channel_followers.push({channel_id:ch.id,user_id:me.id,created_at:now()});
     save();return json(res,201,{channel:channelView(ch)});}
   const chMatch=p.match(/^\/api\/channels\/([\w-]+)\/(follow|posts)$/);
   if(chMatch){const ch=db.channels.find(c=>c.id===chMatch[1]);
     if(!ch)return json(res,404,{error:'Channel not found.'});
     if(chMatch[2]==='follow'&&req.method==='POST'){
       if(!db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id)){
         db.channel_followers.push({channel_id:ch.id,user_id:me.id,created_at:now()});save();}
       return json(res,200,{channel:channelView(ch)});}
     if(chMatch[2]==='posts'&&req.method==='GET'){
       if(ch.owner_id!==me.id&&!db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id))
         return json(res,403,{error:'Follow this channel to read its posts.'});
       return json(res,200,{channel:channelView(ch),
         posts:db.channel_posts.filter(x=>x.channel_id===ch.id).slice(-100)
           .map(x=>({...x,author:publicProfile(profileById(x.author_id))}))});}
     if(chMatch[2]==='posts'&&req.method==='POST'){
       if(ch.owner_id!==me.id)return json(res,403,{error:'Only the channel owner can post here.'});
       const b=await body(req);const content=String(b.content||'').trim().slice(0,4000);
       if(!content&&!b.media_url)return json(res,400,{error:'Write an announcement first.'});
       if(!validDataUrl(b.media_url,['image/png','image/jpeg','image/webp','image/gif'],2000000))
         return json(res,400,{error:'Photo is too large or not an image.'});
       const post={id:id(),channel_id:ch.id,author_id:me.id,content,media_url:b.media_url||'',created_at:now()};
       db.channel_posts.push(post);save();
       return json(res,201,{post:{...post,author:publicProfile(me)}});}
     return json(res,404,{error:'Not found.'});}
   if(p==='/api/communities'&&req.method==='GET'){
     const groups=db.conversations.filter(c=>c.is_group&&isMember(c.id,me.id)).map(c=>conversationView(c,me));
     const chans=db.channels.filter(ch=>ch.owner_id===me.id||db.channel_followers.some(f=>f.channel_id===ch.id&&f.user_id===me.id)).map(channelView);
     return json(res,200,{groups,channels:chans});}
   return json(res,404,{error:'Not found.'});
  }
  // ---- static ----
  let file=p==='/'?'/index.html':decodeURIComponent(p);
  const full=path.normalize(path.join(PUB,file));
  if(!full.startsWith(PUB)||!fs.existsSync(full)||fs.statSync(full).isDirectory()){
    res.writeHead(200,{'Content-Type':MIME['.html'],'Cache-Control':'no-store, no-cache, must-revalidate'});
    return res.end(fs.readFileSync(path.join(PUB,'index.html')));}
  res.writeHead(200,{'Content-Type':MIME[path.extname(full)]||'application/octet-stream',
    'Cache-Control':['/index.html','/sw.js','/manifest.webmanifest'].includes(file)?'no-store, no-cache, must-revalidate':'public, max-age=604800'});
  fs.createReadStream(full).pipe(res);
 }catch(e){json(res,e.message==='too large'?413:400,{error:e.message==='too large'?'That file is too large.':'Something went wrong. Please try again.'});}
});
server.listen(PORT,()=>console.log(`ChatApp listening on ${PORT}`));
