const db = supabase.createClient(window.JDS_SUPABASE_URL, window.JDS_SUPABASE_ANON_KEY);
const view = document.getElementById('view'), nav = document.getElementById('nav');
let user, member;

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const card = (...k) => el('div', { className: 'card' }, ...k);
const button = (text, onclick) => el('button', { type: 'button', textContent: text, onclick });
const field = (placeholder, type = 'text') => el('input', { placeholder, type });
const show = (title, ...k) => { document.getElementById('title').textContent = title; view.replaceChildren(...k); };
async function run(query) { const { data, error } = await query; if (error) { alert(error.message); throw error; } return data; }

async function start() {
  if (window.JDS_SUPABASE_URL.includes('YOUR_PROJECT')) return show('Setup needed', card('Add your Supabase URL and key in supabase-config.js'));
  user = (await db.auth.getSession()).data.session?.user;
  if (!user) return login();
  member = (await run(db.from('organization_members').select('organization_id,role').eq('user_id', user.id).limit(1)))[0];
  nav.replaceChildren(button('Home', home), button('Chats', chats), button('Sign out', async () => { await db.auth.signOut(); location.reload(); }));
  home();
}

function login() {
  const name = field('Full name (new tenants)'), email = field('Email', 'email'), pass = field('Password (8+ characters)', 'password');
  const done = async q => { const d = await run(q); if (d.session) location.reload(); else alert('Check your email to confirm, then sign in.'); };
  show('Welcome', card(name, email, pass,
    button('Sign in', () => done(db.auth.signInWithPassword({ email: email.value, password: pass.value }))),
    button('Create tenant account', () => done(db.auth.signUp({ email: email.value, password: pass.value, options: { data: { full_name: name.value, account_type: 'tenant' }, emailRedirectTo: location.href } })))),
    card(el('a', { href: 'auth.html', textContent: 'Landlord sign in / register' })));
}

async function home() {
  const mine = await run(db.rpc('my_homes'));
  if (!member) {
    const code = field('Invite code from your landlord');
    return show('My home', ...mine.map(h => card(h.property + ' · ' + h.unit, el('br'), 'Rent UGX ' + Number(h.rent).toLocaleString())),
      card(code, button('Join a house', async () => { await run(db.rpc('join_with_code', { p_code: code.value })); home(); })));
  }
  const org = member.organization_id;
  const props = await run(db.from('properties').select('id,name,address_line,units(id,unit_code)').eq('organization_id', org));
  const name = field('House / property name'), address = field('Location'), count = field('Number of rooms or units', 'number'), rent = field('Monthly rent per unit (UGX)', 'number');
  const add = async () => {
    await run(db.rpc('add_property', { p_org: org, p_name: name.value, p_address: address.value, p_units: +count.value, p_rent: +rent.value }));
    home();
  };
  show('My houses (' + props.length + ')',
    ...props.map(p => card(el('b', { textContent: p.name }), el('div', { textContent: p.address_line || '' }),
      ...p.units.map(u => button('Invite tenant: ' + u.unit_code, async () => prompt('Send this code to the tenant (valid 7 days)', await run(db.rpc('create_invite', { p_unit: u.id }))))))),
    card(el('b', { textContent: 'Add a house' }), name, address, count, rent, button('Save', add)));
}

async function chats() {
  const people = await run(db.rpc('chat_people'));
  const threads = await run(db.from('threads').select('id,name,organization_id').order('created_at', { ascending: false }));
  const group = field('Group name');
  const picks = people.map(p => ({ p, box: el('input', { type: 'checkbox', style: 'width:auto' }) }));
  const create = async (org, ids, title) => open(await run(db.rpc('start_thread', { p_org: org, p_users: ids, p_name: title })), title || 'Chat', people);
  show('Chats',
    ...threads.map(t => card(button(t.name || 'Direct message', () => open(t.id, t.name || 'Chat', people)))),
    card(el('b', { textContent: 'Message someone' }), ...people.map(p => button(p.full_name + ' · ' + p.role, () => create(p.organization_id, [p.user_id], null)))),
    card(el('b', { textContent: 'New group' }), group, ...picks.map(x => el('label', {}, x.box, ' ' + x.p.full_name, el('br'))),
      button('Create group', () => { const s = picks.filter(x => x.box.checked); if (!s.length || !group.value.trim()) return alert('Name the group and pick people.'); create(s[0].p.organization_id, s.map(x => x.p.user_id), group.value.trim()); })));
}

let channel;
async function open(id, title, people) {
  const list = el('div'), text = field('Message'), file = field('', 'file');
  file.accept = 'image/*,video/*';
  const who = uid => uid === user.id ? 'You' : people.find(p => p.user_id === uid)?.full_name || 'Member';
  const draw = async m => {
    if (document.getElementById(m.id)) return;
    const box = el('div', { id: m.id, className: 'card' + (m.sender_id === user.id ? ' me' : '') }, el('small', { textContent: who(m.sender_id) }), el('div', { textContent: m.body || '' }));
    list.append(box);
    if (m.media_path) {
      const url = (await db.storage.from('chat').createSignedUrl(m.media_path, 3600)).data?.signedUrl;
      if (url) box.append(el(m.media_type.startsWith('video') ? 'video' : 'img', { src: url, controls: true }));
    }
  };
  const send = button('Send', async () => {
    const f = file.files[0], body = text.value.trim();
    if (!f && !body) return;
    if (f && f.size > 25e6) return alert('File must be under 25 MB.');
    send.disabled = true;
    try {
      let path = null;
      if (f) { path = id + '/' + crypto.randomUUID(); await run(db.storage.from('chat').upload(path, f)); }
      draw(await run(db.from('messages').insert({ thread_id: id, sender_id: user.id, body, media_path: path, media_type: f?.type || null }).select().single()));
      text.value = ''; file.value = '';
    } finally { send.disabled = false; }
  });
  show(title, list, card(text, file, send));
  if (channel) db.removeChannel(channel);
  channel = db.channel('t' + id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'thread_id=eq.' + id }, e => draw(e.new)).subscribe();
  const old = await run(db.from('messages').select('*').eq('thread_id', id).order('created_at', { ascending: false }).limit(100));
  for (const m of old.reverse()) draw(m);
}
start();
