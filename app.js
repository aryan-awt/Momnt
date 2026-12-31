(() => {
const $ = s => document.querySelector(s);
const DAY = 864e5, EMOJI = ['❤️','😂','🔥','🥹'];
const sheet = $('#sheet');
const mem = {};
const ls = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } },
  set(k,v){ mem[k]=v; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
};
// el(): text is always inserted as text, never as HTML
function el(tag, props = {}, ...kids){
  const n = document.createElement(tag);
  for (const [k,v] of Object.entries(props)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.filter(k => k !== null && k !== false && k !== undefined));
  return n;
}
let toastT;
function toast(t){ $('#toast').textContent = t; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').textContent = '', 3500); }
const run = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message || 'Something went wrong. Try again.'); } };
const ago = t => { const m = Math.floor((Date.now()-t)/6e4); return m < 1 ? 'now' : m < 60 ? m+'m' : m < 1440 ? Math.floor(m/60)+'h' : Math.floor(m/1440)+'d'; };
const left = t => { const m = Math.ceil((t+DAY-Date.now())/6e4); return m <= 0 ? 'archived' : m > 60 ? Math.ceil(m/60)+'h left' : m+'m left'; };
const button = (text, onclick, alt) => el('button',{class:alt?'btn alt':'btn',type:'button',onclick},text);
const input = (ph, extra={}) => el('input',{class:'field',placeholder:ph,'aria-label':ph,...extra});
const avatar = (p, size='') => el('span',{class:'av '+size}, p.avatar ? el('img',{src:p.avatar,alt:''}) : (p.name||'?').slice(0,1).toUpperCase());

/* ---------- Demo backend: stays on this device, sample people ---------- */
function sample(a,b,r){
  const c = document.createElement('canvas'); c.width=480; c.height=600;
  const x = c.getContext('2d'), g = x.createLinearGradient(0,0,0,600);
  g.addColorStop(0,a); g.addColorStop(1,b); x.fillStyle=g; x.fillRect(0,0,480,600);
  x.fillStyle='rgba(255,255,255,.75)'; x.beginPath(); x.arc(330,210,r,0,7); x.fill();
  x.fillStyle='rgba(0,0,0,.35)'; x.beginPath(); x.moveTo(0,600); x.lineTo(0,430); x.quadraticCurveTo(160,330,300,450); x.quadraticCurveTo(400,520,480,420); x.lineTo(480,600); x.fill();
  return c.toDataURL('image/jpeg',.8);
}
function demo(){
  let d = ls.get('momnt-demo');
  if (!d){
    const old = ls.get('aaj-demo');   // keep posts made in the first version
    const post = (id,by,photo,note,h,extra={}) => ({id,by,photo,note,at:Date.now()-36e5*h,reacts:{},mine:{},comments:[],...extra});
    d = { people:{
        me:{id:'me',name:old?.name||'You',bio:'Tap Edit profile to write your bio.',state:'me'},
        n:{id:'n',name:'Nadia (sample)',bio:'Morning walks and tea.',state:'friend'},
        r:{id:'r',name:'Rafi (sample)',bio:'CSE, night owl.',state:'friend'},
        s:{id:'s',name:'Sami (sample)',bio:'Film photos.',state:'none',near:true},
        t:{id:'t',name:'Tania (sample)',bio:'Always sketching.',state:'incoming',near:true} },
      posts:[
        post('s1','n',sample('#7d8796','#d5d9de',60),'Fog on the way to class',2,{reacts:{'❤️':2},comments:[{who:'Rafi (sample)',body:'so calm'}]}),
        post('s2','r',sample('#2c3038','#8a8f99',38),'Last tea of the year',7),
        post('s3','me',sample('#555b66','#b6bbc3',48),'An older day, kept in your archive',80),
        ...(old?.posts||[]).filter(p=>p.own).map(p=>({...p,by:'me'})) ]};
  }
  const save = () => ls.set('momnt-demo', d) || toast('Storage is full or blocked. This will be lost on reload.');
  const find = id => d.posts.find(p => p.id === id);
  const full = p => ({...p, own:p.by==='me', who:d.people[p.by]});
  const newest = list => list.map(full).sort((a,b)=>b.at-a.at);
  const set = (id,state) => { d.people[id].state=state; save(); };
  let visible = false;
  return {
    demo:true,
    async me(){ return d.people.me; },
    async profile(id){ return d.people[id]; },
    async saveProfile(name,bio,avatarData){ Object.assign(d.people.me,{name,bio}); if (avatarData) d.people.me.avatar=avatarData; save(); },
    async feed(){ return newest(d.posts.filter(p => Date.now()-p.at < DAY && ['me','friend'].includes(d.people[p.by].state))); },
    async postsOf(id, archived){ return newest(d.posts.filter(p => p.by===id && (Date.now()-p.at >= DAY) === archived && ['me','friend'].includes(d.people[id].state))); },
    async publish(photo, note){ d.posts.push({id:String(Date.now()),by:'me',photo,note,at:Date.now(),reacts:{},mine:{},comments:[]}); save(); },
    async react(id,e){ const p=find(id), was=p.mine.e; if (was) p.reacts[was]--; if (was===e) p.mine={}; else { p.mine={e}; p.reacts[e]=(p.reacts[e]||0)+1; } save(); },
    async comment(id,body){ find(id).comments.push({who:d.people.me.name,body}); save(); },
    async remove(p){ d.posts = d.posts.filter(x=>x.id!==p.id); save(); },
    async friends(){ return Object.values(d.people).filter(p => ['friend','incoming','outgoing'].includes(p.state)); },
    async nearby(){ visible=true; return Object.values(d.people).filter(p => p.near && p.state!=='blocked'); },
    async hide(){ visible=false; }, visible:() => visible,
    async request(id){ set(id,'outgoing'); }, async accept(id){ set(id,'friend'); },
    async unfriend(id){ set(id,'none'); }, async block(id){ set(id,'blocked'); },
    async inviteCode(){ return null; },
    async addByCode(){ throw new Error('Demo mode. Connect Supabase to add real friends.'); }
  };
}

/* ---------- Live backend: Supabase ---------- */
async function live(cfg){
  const db = supabase.createClient(cfg.url, cfg.key);
  const ok = r => { if (r.error) throw new Error(r.error.message); return r.data; };
  const rpc = async (f,a) => ok(await db.rpc(f,a));
  let { data:{ session } } = await db.auth.getSession();
  if (!session) session = await signIn(db);
  const uid = session.user.id;
  await rpc('ensure_profile',{display:session.user.user_metadata.name || session.user.email.split('@')[0]});
  const code = ls.get('momnt-pending');
  if (code){
    try { await rpc('add_by_code',{invite:code}); toast('Friend request sent'); } catch(e){ toast(e.message); }
    ls.set('momnt-pending',null); history.replaceState(null,'',location.pathname);
  }
  const signed = async (bucket, paths) => paths.length ? Object.fromEntries(ok(await db.storage.from(bucket).createSignedUrls(paths,3600)).map(u=>[u.path,u.signedUrl])) : {};
  async function withAvatars(people){
    const urls = await signed('avatars', people.map(p=>p.avatar_path).filter(Boolean));
    return people.map(p => ({...p, avatar:urls[p.avatar_path]}));
  }
  async function profile(id){
    const row = ok(await db.from('profiles').select('*').eq('id',id).maybeSingle());
    if (!row) throw new Error('That profile is not available.');
    const [p] = await withAvatars([row]);
    p.state = id===uid ? 'me' : await rpc('relation',{other:id});
    return p;
  }
  async function posts(query){
    const rows = ok(await query);
    const urls = await signed('photos', rows.map(r=>r.photo_path));
    const people = await withAvatars([...new Map(rows.map(r=>[r.user_id,r.profiles])).values()]);
    return rows.map(r => {
      const reacts={}; let mine={};
      r.reactions.forEach(x => { reacts[x.emoji]=(reacts[x.emoji]||0)+1; if (x.user_id===uid) mine={e:x.emoji}; });
      return { id:r.id, path:r.photo_path, own:r.user_id===uid, who:people.find(p=>p.id===r.user_id), photo:urls[r.photo_path], note:r.note,
        at:Date.parse(r.created_at), reacts, mine,
        comments:r.comments.sort((a,b)=>a.created_at.localeCompare(b.created_at)).map(c=>({who:c.profiles?.name || 'Friend of a friend',body:c.body})) };
    });
  }
  const q = () => db.from('posts').select('*, profiles!posts_user_id_fkey(*), reactions(user_id,emoji), comments(body,created_at,profiles(name))').order('created_at',{ascending:false});
  const cutoff = () => new Date(Date.now()-DAY).toISOString();
  let visible = false;
  async function upload(bucket, data){
    const path = `${uid}/${crypto.randomUUID()}.jpg`;
    ok(await db.storage.from(bucket).upload(path, await (await fetch(data)).blob(), {contentType:'image/jpeg'}));
    return path;
  }
  return {
    me:() => profile(uid), profile,
    async saveProfile(name,bio,data){
      const change = {name,bio}; let old;
      if (data){ old = (await profile(uid)).avatar_path; change.avatar_path = await upload('avatars',data); }
      ok(await db.from('profiles').update(change).eq('id',uid));
      if (old) await db.storage.from('avatars').remove([old]);
    },
    feed:() => posts(q().gt('created_at',cutoff()).limit(40)),
    postsOf:(id,archived) => posts(archived ? q().eq('user_id',id).lte('created_at',cutoff()).limit(90) : q().eq('user_id',id).gt('created_at',cutoff())),
    async publish(data, note){ ok(await db.from('posts').insert({photo_path:await upload('photos',data), note})); },
    async react(id,e,p){
      if (p.mine.e===e) ok(await db.from('reactions').delete().match({post_id:id,user_id:uid}));
      else ok(await db.from('reactions').upsert({post_id:id,user_id:uid,emoji:e}));
    },
    async comment(id,body){ ok(await db.from('comments').insert({post_id:id,body})); },
    async remove(p){ ok(await db.storage.from('photos').remove([p.path])); ok(await db.from('posts').delete().eq('id',p.id)); },
    async friends(){ return withAvatars(await rpc('my_friends')); },
    async nearby(){
      const pos = await new Promise((res,rej) => navigator.geolocation.getCurrentPosition(res,
        e => rej(new Error(e.code===1 ? 'Location is off. Allow it in your browser settings.' : 'Could not find your location. Try again.')),
        {enableHighAccuracy:false, timeout:15000, maximumAge:60000}));
      const found = await rpc('go_nearby',{lat:pos.coords.latitude, lng:pos.coords.longitude});
      visible = true; return withAvatars(found);
    },
    async hide(){ await rpc('hide_nearby'); visible=false; }, visible:() => visible,
    request:id => rpc('request_friend',{other:id}), accept:id => rpc('accept_friend',{other:id}),
    unfriend:id => rpc('remove_friend',{other:id}), block:id => rpc('block_user',{other:id}),
    inviteCode:() => rpc('my_code'), addByCode:invite => rpc('add_by_code',{invite}),
    async signOut(){ await rpc('hide_nearby'); await db.auth.signOut(); location.reload(); }
  };
}

/* ---------- Sheets ---------- */
function open(...kids){ sheet.replaceChildren(el('div',{class:'stack'},...kids)); if (!sheet.open) sheet.showModal(); }
let stream;
const stopCam = () => { stream?.getTracks().forEach(t=>t.stop()); stream=null; };
sheet.addEventListener('close', stopCam);
sheet.addEventListener('click', e => { if (e.target===sheet && !sheet.dataset.locked) sheet.close(); });
sheet.addEventListener('cancel', e => { if (sheet.dataset.locked) e.preventDefault(); });

function signIn(db){
  return new Promise(done => {
    sheet.dataset.locked='1';
    const n=input('Your name',{maxlength:30,autocomplete:'name'}), e=input('Email',{type:'email',autocomplete:'email'}), p=input('Password (6 or more characters)',{type:'password',autocomplete:'current-password'});
    const go = isNew => run(async () => {
      if (isNew && !n.value.trim()) return toast('Add your name first.');
      const creds={email:e.value.trim(),password:p.value};
      const r = isNew ? await db.auth.signUp({...creds,options:{data:{name:n.value.trim()}}}) : await db.auth.signInWithPassword(creds);
      if (r.error) throw r.error;
      if (!r.data.session) return toast('Confirm your email, then sign in.');
      delete sheet.dataset.locked; sheet.close(); done(r.data.session);
    });
    open(el('h2',{},'Welcome to Momnt'), el('p',{},'One photo, a few words, only your friends.'), n,e,p, button('Create account',go(true)), button('I already have one',go(false),true));
  });
}

/* ---------- Camera and gallery (used for posts and profile pictures) ---------- */
function shrink(source, w, h, square){
  const side=Math.min(w,h), sw=square?side:w, sh=square?side:h;
  const k=Math.min(1,(square?400:1080)/Math.max(sw,sh)), c=document.createElement('canvas');
  c.width=Math.round(sw*k); c.height=Math.round(sh*k);
  c.getContext('2d').drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.8);
}
let picked;   // { square, then, back }
for (const id of ['#gal','#cam']) $(id).onchange = run(async e => {
  const f=e.target.files[0]; e.target.value=''; if (!f) return;
  const url=URL.createObjectURL(f), img=new Image(); img.src=url;
  try { await img.decode(); } catch { throw new Error('That file could not be opened as a photo.'); }
  stopCam(); picked.then(shrink(img,img.naturalWidth,img.naturalHeight,picked.square)); URL.revokeObjectURL(url);
});
const embedded = /claude/.test(location.hostname) || window.self !== window.top;
async function camera(facing){
  if (embedded || !navigator.mediaDevices?.getUserMedia) return $('#cam').click();
  stopCam();
  try { stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1440}}}); }
  catch { toast('Camera not allowed here. Using your phone camera instead.'); return $('#cam').click(); }
  const v=el('video',{autoplay:'',playsinline:''}); v.muted=true; v.srcObject=stream;
  open(v, el('div',{class:'btns'}, button('Flip',()=>camera(facing==='user'?'environment':'user'),true),
    button('Capture',()=>{ if (!v.videoWidth) return; const data=shrink(v,v.videoWidth,v.videoHeight,picked.square); stopCam(); picked.then(data); }),
    button('Back',()=>{ stopCam(); picked.back(); },true)));
}
function pick(title, square, then, back){
  picked={square,then,back:()=>pick(title,square,then,back)};
  open(el('h2',{},title), button('Take photo',()=>camera(square?'user':'environment')), button('Choose from gallery',()=>$('#gal').click(),true),
    button('Cancel',back||(()=>sheet.close()),true));
}
function compose(data){
  const note=el('textarea',{class:'field',rows:2,maxlength:140,placeholder:'What happened today?','aria-label':'Note'});
  const send=button('Share', run(async () => {
    send.disabled=true;
    try { await api.publish(data, note.value.trim()); sheet.close(); await show({tab:'home'}); }
    finally { send.disabled=false; }
  }));
  open(el('div',{class:'ph'},el('img',{src:data,alt:'Your photo'})), note, send, button('Discard',()=>sheet.close(),true));
}

/* ---------- Views ---------- */
let api, at={tab:'home'}, turn=0;
const refresh = () => show(at, true);
const visit = id => run(async () => { if (sheet.open) sheet.close(); await show({tab:id===myId?'me':'user', id}); })();
let myId;

function card(p, inSheet){
  const reply=input('Reply…',{maxlength:200});
  const after = async () => { if (inSheet){ sheet.close(); } await refresh(); };
  const form=el('form',{class:'reply'}, reply, el('button',{class:'btn'},'Send'));
  form.onsubmit = run(async ev => { ev.preventDefault(); const t=reply.value.trim(); if (!t) return; await api.comment(p.id,t); reply.value=''; await after(); });
  return el('article',{class:inSheet?'card':'card glass','data-id':p.id},
    el('div',{class:'ph'}, el('img',{src:p.photo,alt:p.note||'Photo by '+p.who.name}),
      el('button',{class:'tag glass who',onclick:()=>visit(p.who.id)}, avatar(p.who,'s'), p.who.name, el('small',{},ago(p.at))),
      p.note ? el('div',{class:'tag glass note'},p.note) : null),
    el('div',{class:'row'}, ...EMOJI.map(e => el('button',{class:'chip','aria-pressed':String(p.mine.e===e),onclick:run(async()=>{ await api.react(p.id,e,p); await after(); })}, e+(p.reacts[e]?' '+p.reacts[e]:''))),
      el('span',{class:'end'},left(p.at)),
      p.own ? el('button',{class:'chip',onclick:run(async ev=>{ const b=ev.target; if (b.textContent!=='Sure?'){ b.textContent='Sure?'; return; } await api.remove(p); await after(); })},'Delete') : null),
    p.comments.length ? el('div',{class:'replies'}, ...p.comments.map(c=>el('div',{},el('b',{},c.who),c.body))) : null,
    form);
}
function actions(p){
  const act = (label, fn, alt, sure) => button(label, run(async ev => {
    if (sure && ev.target.textContent!=='Sure?'){ ev.target.textContent='Sure?'; return; }
    await fn(p.id); await refresh(); }), alt);
  if (p.state==='friend') return [act('Remove',id=>api.unfriend(id),true,true)];
  if (p.state==='incoming') return [act('Accept',id=>api.accept(id)), act('Decline',id=>api.unfriend(id),true)];
  if (p.state==='outgoing') return [act('Cancel request',id=>api.unfriend(id),true)];
  return [act('Add friend',id=>api.request(id))];
}
const person = p => el('div',{class:'item'}, avatar(p), el('button',{class:'name',onclick:()=>visit(p.id)}, p.name, el('small',{},p.bio||'')), ...actions(p));
const list = people => el('div',{class:'list glass'}, ...people.map(person));
const empty = t => el('div',{class:'empty'},t);

async function home(){
  const posts = await api.feed();
  return posts.length ? posts.map(p=>card(p)) : [empty('Nothing yet today. Tap Post to share a moment.')];
}
async function addPage(){
  const code = input('Paste a friend’s link or code',{id:'friendcode',autocapitalize:'off'});
  const byLink = el('form',{class:'reply'}, code, el('button',{class:'btn'},'Add'));
  byLink.onsubmit = run(async ev => { ev.preventDefault();
    const v = code.value.trim().split('#add=').pop(); if (!v) return;
    await api.addByCode(v); code.value=''; toast('Friend request sent'); });
  const top = el('div',{class:'hero glass'}, el('h2',{},'Add friends'), button('Share my invite link',invite), byLink);
  const intro = el('div',{class:'hero glass'}, el('h2',{},'People near you'),
    el('p',{},'Only people who have this turned on can see you, and you them. You show as nearby, never as a point on a map. It switches off after 10 minutes.'));
  if (!api.visible()){
    intro.append(button(api.demo?'Show sample people':'Turn on and look', run(async () => { at.found = await api.nearby(); await refresh(); })));
    return [top, intro];
  }
  intro.append(el('div',{class:'btns'}, button('Search again', run(async()=>{ at.found = await api.nearby(); await refresh(); })),
    button('Turn off', run(async()=>{ await api.hide(); at.found=null; await refresh(); }),true)));
  // reload each person so the button reflects the current friend state
  const found = await Promise.all((at.found || (at.found = await api.nearby())).map(p => api.profile(p.id).catch(()=>null)));
  const shown = found.filter(p => p && p.state!=='blocked');
  return [top, intro, shown.length ? list(shown) : empty('No one nearby has this on right now. Ask a friend to turn it on too.')];
}
async function profilePage(id){
  const p = await api.profile(id), mine = p.state==='me';
  const hero = el('div',{class:'hero glass'}, avatar(p,'l'), el('h2',{},p.name), el('p',{},p.bio||''),
    el('div',{class:'btns'}, ...(mine ? [button('Edit profile',()=>editProfile(p),true), button('Invite',invite,true), button('Settings',settings,true)]
      : [...actions(p), button('Block', run(async ev => { if (ev.target.textContent!=='Sure?'){ ev.target.textContent='Sure?'; return; }
          await api.block(p.id); await show({tab:'home'}); }),true)])));
  if (!mine){
    const posts = p.state==='friend' ? await api.postsOf(id,false) : [];
    return [hero, ...(posts.length ? posts.map(x=>card(x)) : [empty(p.state==='friend'?'No moments today.':'Become friends to see their moments.')])];
  }
  const friends = await api.friends(), asks = friends.filter(f=>f.state==='incoming'), rest = friends.filter(f=>f.state!=='incoming');
  const tab = at.seg || 'today';
  const seg = el('div',{class:'seg'}, ...[['today','Today'],['archive','Archive'],['friends','Friends']].map(([k,label]) =>
    el('button',{'aria-pressed':String(tab===k),onclick:run(async()=>{ at.seg=k; await refresh(); })},label)));
  let body;
  if (tab==='friends') body = [rest.length ? list(rest) : empty('No friends yet. Open the Add tab to invite someone.')];
  else if (tab==='archive'){
    const posts = await api.postsOf(id,true);
    body = posts.length ? [el('div',{class:'grid'}, ...posts.map(x => el('button',{'aria-label':x.note||'Archived photo',onclick:()=>open(card(x,true), button('Close',()=>sheet.close(),true))}, el('img',{src:x.photo,alt:''})))), el('p',{class:'empty'},'Only you can see your archive.')]
      : [empty('Moments older than 24 hours are kept here. Only you can see them.')];
  } else {
    const posts = await api.postsOf(id,false);
    body = posts.length ? posts.map(x=>card(x)) : [empty('Nothing posted today.')];
  }
  return [hero, asks.length ? el('h3',{},'Friend requests') : null, asks.length ? list(asks) : null, seg, ...body];
}
async function show(where, keep){
  const mine = ++turn, drafts = {};
  if (keep) document.querySelectorAll('#view .card').forEach(c => drafts[c.dataset.id]=c.querySelector('.reply input').value);
  const moved = where.tab!==at.tab || where.id!==at.id; at = where;
  const nodes = await (at.tab==='home' ? home() : at.tab==='add' ? addPage() : profilePage(at.tab==='me' ? myId : at.id));
  if (mine !== turn) return;   // a newer tap won
  $('#view').replaceChildren(...nodes.filter(Boolean));
  document.querySelectorAll('#view .card').forEach(c => { if (drafts[c.dataset.id]) c.querySelector('.reply input').value = drafts[c.dataset.id]; });
  $('#title').textContent = {home:'Momnt',add:'Add',me:'Profile',user:'Profile'}[at.tab];
  document.querySelectorAll('[data-tab]').forEach(b => b.dataset.tab===at.tab ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
  if (moved) scrollTo(0,0);
  const waiting = (await api.friends()).some(f=>f.state==='incoming');
  const tabMe = $('[data-tab="me"]'); tabMe.querySelector('.dot')?.remove(); if (waiting) tabMe.append(el('span',{class:'dot'}));
}

function editProfile(p, draft={name:p.name,bio:p.bio||'',photo:null}){
  const n=input('Name',{maxlength:30,value:draft.name}), b=el('textarea',{class:'field',rows:3,maxlength:120,placeholder:'Bio','aria-label':'Bio'}); b.value=draft.bio;
  const keep = photo => editProfile(p,{name:n.value,bio:b.value,photo:photo||draft.photo});
  const save = button('Save', run(async()=>{ if (!n.value.trim()) return toast('Add your name.'); save.disabled=true;
    try { await api.saveProfile(n.value.trim(), b.value.trim(), draft.photo); sheet.close(); await refresh(); } finally { save.disabled=false; } }));
  open(el('h2',{},'Edit profile'), el('div',{class:'btns'},avatar({name:draft.name,avatar:draft.photo||p.avatar},'l')),
    button('Change photo',()=>{ const d={name:n.value,bio:b.value,photo:draft.photo}; pick('Profile picture',true,photo=>editProfile(p,{...d,photo}),()=>editProfile(p,d)); },true),
    n, b, save, button('Cancel',()=>sheet.close(),true));
}
const invite = run(async () => {
  const code = await api.inviteCode();
  if (!code) return toast('Demo mode. Connect Supabase to invite friends.');
  const link = location.origin + location.pathname + '#add=' + code;
  if (navigator.share) return navigator.share({title:'Momnt', text:'Add me on Momnt', url:link}).catch(()=>{});
  open(el('h2',{},'Invite a friend'), el('p',{},'Send this link. You will get a request to accept.'), input('Invite link',{value:link,readonly:''}), button('Close',()=>sheet.close(),true));
});
let installer;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer=e; });
function settings(){
  const ios=/iphone|ipad/i.test(navigator.userAgent);
  open(el('h2',{},'Settings'),
    installer ? button('Install app', ()=>{ installer.prompt(); installer=null; sheet.close(); })
      : el('p',{}, ios ? 'To install: open in Safari, tap Share, then Add to Home Screen.' : 'To install: open in Chrome, tap ⋮, then Add to Home screen.'),
    api.signOut ? button('Sign out',api.signOut,true) : null, button('Close',()=>sheet.close(),true));
}

/* ---------- Start ---------- */
$('#shoot').onclick = () => pick('New moment', false, compose);
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = run(() => show({tab:b.dataset.tab}, b.dataset.tab===at.tab)));
run(async () => {
  const cfg = window.MOMNT_CONFIG || {};
  const code = new URLSearchParams(location.hash.slice(1)).get('add');
  if (code) ls.set('momnt-pending', code);   // survives sign-up
  if (cfg.url && cfg.key){
    if (!window.supabase) await new Promise((res,rej)=>document.head.append(el('script',{src:'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',onload:res,onerror:()=>rej(new Error('No connection. Reopen when you are online.'))})));
    api = await live(cfg);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheet.open) run(refresh)(); });
  } else api = demo();
  myId = (await api.me()).id;
  await show({tab:'home'});
  if (api.demo) toast('Demo mode with sample people');
})();
if ('serviceWorker' in navigator && !embedded) navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
