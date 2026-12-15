// MindSpark frontend: talks to the Express API using fetch() + a JWT.
const $ = s => document.querySelector(s);
// Tiny helper to build elements safely (text is inserted as text, never as HTML, which prevents XSS)
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e[k] = v : k === 'class' ? e.className = v : e.setAttribute(k, v);
  kids.flat().forEach(c => e.append(c)); return e;
};
const fmt = d => new Date(d.replace(' ', 'T') + 'Z').toLocaleString();
let token = localStorage.getItem('ms_token'), me = null, poll = null;

async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && token) logout(); throw new Error(d.error || 'Request failed'); }
  return d;
}
function bubble(box, text, cls) { const el = h('div', { class: 'b ' + cls }, text); box.append(el); box.scrollTop = 1e9; return el; }
function show(v) { ['auth', 'student', 'counsellor'].forEach(x => $('#' + x).hidden = x !== v); $('#logout').hidden = v === 'auth'; }
// Reload on logout so nothing from the previous account (chats, journal) stays in the page on a shared device
function logout() { token = null; localStorage.removeItem('ms_token'); clearInterval(poll); location.reload(); }
$('#logout').onclick = logout;

/* ----- login / register ----- */
let reg = false;
function setMode(r) {
  reg = r; $('#name').hidden = $('#consentRow').hidden = !r; $('#aErr').textContent = '';
  $('#aGo').textContent = r ? 'Create account' : 'Log in';
  $('#tLogin').classList.toggle('active', !r); $('#tReg').classList.toggle('active', r);
}
document.querySelectorAll('#demo [data-email]').forEach(r => r.onclick = () => { setMode(false); $('#email').value = r.dataset.email; $('#password').value = r.dataset.pw; });
$('#tLogin').onclick = () => setMode(false); $('#tReg').onclick = () => setMode(true);
$('#aGo').onclick = async () => {
  try {
    const d = await api(reg ? '/register' : '/login', 'POST', { name: $('#name').value, email: $('#email').value, password: $('#password').value, consent: $('#consent').checked });
    token = d.token; localStorage.setItem('ms_token', token); await boot();
  } catch (e) { $('#aErr').textContent = e.message; }
};
async function boot() {
  if (!token) return show('auth');
  try { const d = await api('/me'); me = d.user; me.counsellor = d.counsellor; me.ai = d.ai; } catch { return show('auth'); }
  if (me.role === 'student') { show('student'); initStudent(); } else { show('counsellor'); initCounsellor(); }
}

/* ----- student ----- */
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#tabs button,#student .tab').forEach(e => e.classList.remove('active'));
  b.classList.add('active'); $('#' + b.dataset.tab).classList.add('active');
  clearInterval(poll); if (b.dataset.tab === 'cchat') { loadCChat(); poll = setInterval(loadCChat, 4000); }
});
async function initStudent() {
  const box = $('#log'); box.replaceChildren();
  bubble(box, "Hi, I'm MindSpark 🌱 How are you feeling today?", 'bot');
  const hist = await api('/chatbot/history');
  session = hist.map(m => ({ role: m.sender === 'user' ? 'user' : 'bot', text: m.text }));
  hist.forEach(m => bubble(box, m.text, m.sender === 'user' ? 'me' : 'bot'));
  const note = me.ai ? 'AI mode on: messages are anonymised before being sent to Google Gemini.' : 'Supportive rule-based mode.';
  $('#aiNote').textContent = note; $('#aiStatus').textContent = note;
  loadJournal();
  const c = me.counsellor; $('#cname').textContent = c ? c.name : 'Not allotted yet';
  // A counsellor with a real phone number is dialled directly. The demo counsellors have none,
  // so Call opens a box with free 24x7 helplines instead.
  $('#call').hidden = !c;
  if (c && c.phone) { $('#call').href = 'tel:' + c.phone; $('#call').onclick = null; }
  else if (c) {
    $('#call').href = '#';
    $('#call').onclick = e => {
      e.preventDefault();
      $('#callMsg').textContent = `${c.name} is a demo counsellor and has no phone line. You can call one of these free 24×7 helplines instead:`;
      $('#callList').replaceChildren(...HELPLINES.map(x => h('a', { class: 'btn hl-opt', href: 'tel:' + x.tel, onclick: () => $('#callDlg').close() },
        h('b', {}, x.name), h('span', {}, x.show))));
      $('#callDlg').showModal();
    };
  }
}
// Free 24x7 helplines (India), used by the Call box and the crisis cards. Numbers checked Dec 2026
// on tele-manas / vandrevalafoundation.com / aasra.info; the Privacy tab lists the same ones.
const HELPLINES = [
  { name: 'Tele-MANAS (Govt. of India)', short: 'Tele-MANAS', tel: '14416', show: '14416' },
  { name: 'Vandrevala Foundation', short: 'Vandrevala', tel: '+919999666555', show: '+91 99996 66555' },
  { name: 'AASRA', short: 'AASRA', tel: '+912227546669', show: '022 2754 6669' }];
const helplineBtns = () => HELPLINES.map(x => h('a', { class: 'btn', href: 'tel:' + x.tel }, `📞 ${x.short} ${x.show}`));
// Crisis reply: message plus one-tap helplines and a shortcut to the counsellor chat
function crisisCard(text, alerted) {
  const c = me.counsellor, box = $('#log');
  box.append(h('div', { class: 'b bot crisis' }, h('p', {}, text),
    alerted ? h('p', { class: 'note' }, 'Because this may be serious, your counsellor has been alerted. Your message itself was not saved.') : '',
    h('div', { class: 'row wrap' },
      helplineBtns(),
      h('a', { class: 'btn', href: 'tel:112' }, '🚨 Emergency 112'),
      c && c.phone ? h('a', { class: 'btn', href: 'tel:' + c.phone }, '📞 ' + c.name) : '',
      h('button', { onclick: () => document.querySelector('#tabs [data-tab=cchat]').click() }, '💬 Message my counsellor'))));
  box.scrollTop = 1e9;
}
let session = [];   // recent messages of this chat, sent along so the reply has context
async function sendBot() {
  const t = $('#msg').value.trim(); if (!t) return; $('#msg').value = ''; bubble($('#log'), t, 'me');
  const wait = bubble($('#log'), '…', 'bot');
  try {
    const r = await api('/chatbot', 'POST', { text: t, history: session.slice(-6), private: $('#priv').checked });
    wait.remove(); r.flagged ? crisisCard(r.text, r.alerted) : bubble($('#log'), r.text, 'bot');
    session.push({ role: 'user', text: t }, { role: 'bot', text: r.text });
  } catch (e) { wait.textContent = e.message; }
}
// Enter sends a message (ignored while a phone keyboard is still composing a word)
const onEnter = fn => e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); fn(); } };
$('#send').onclick = sendBot; $('#msg').onkeydown = onEnter(sendBot);

// Long journal text shows 4 lines with a "Read more" toggle; short text shows no toggle.
// A ResizeObserver decides, so it also works for entries rendered in a hidden tab.
function longText(text, open = false) {
  const p = h('p', { class: 'jtext' + (open ? '' : ' clamp') }, text);
  const more = h('button', { class: 'more', hidden: '' }, open ? 'Show less' : 'Read more');
  const toggle = () => { const c = p.classList.toggle('clamp'); more.textContent = c ? 'Read more' : 'Show less'; };
  more.onclick = e => { e.stopPropagation(); toggle(); };
  p.onclick = () => { if (!more.hidden && p.classList.contains('clamp')) toggle(); };
  new ResizeObserver(() => {
    if (!p.clientWidth) return;                       // still in a hidden tab
    const was = p.classList.contains('clamp'); p.classList.add('clamp');
    more.hidden = p.scrollHeight <= p.clientHeight + 2;   // is it longer than 4 lines?
    if (!was) p.classList.remove('clamp');
  }).observe(p);
  return h('div', {}, p, more);
}
const themesOf = e => { try { return JSON.parse(e.themes || '[]'); } catch { return []; } };
async function loadJournal() {
  const box = $('#entries'); box.replaceChildren();
  (await api('/journal')).forEach(e => box.append(h('div', { class: 'entry' },
    h('small', {}, `${fmt(e.created_at)} · mood ${e.mood}/5 · ${e.tag}${e.sentiment ? ' · ' + e.sentiment : ''} `, h('button', { onclick: async () => { await api('/journal/' + e.id, 'DELETE'); loadJournal(); } }, '✕')),
    longText(e.text),
    e.reflection ? h('p', { class: 'reflect' }, '💭 ' + e.reflection) : '')));
  drawTrend();
}
$('#save').onclick = async () => {
  const text = $('#entry').value.trim(); if (!text) return;
  const r = await api('/journal', 'POST', { mood: +$('#mood').value, tag: $('#tag').value, text });
  $('#entry').value = ''; $('#reflectBox').textContent = '💭 ' + r.reflection + (r.themes.length ? '  (themes: ' + r.themes.join(', ') + ')' : '');
  if (r.flagged) $('#reflectBox').append(h('div', { class: 'crisis jcrisis' },
    h('p', {}, "It sounds like you may be going through something really painful. You don't have to face it alone. Your counsellor has been alerted so they can check on you."),
    h('div', { class: 'row wrap' }, helplineBtns(), h('a', { class: 'btn', href: 'tel:112' }, '🚨 Emergency 112'))));
  $('#reflectBox').hidden = false;
  loadJournal();
};
// Mood trend as a small SVG line chart (no chart library needed)
async function drawTrend() {
  const d = await api('/mood-trend'), box = $('#trend');
  if (d.length < 2) { box.textContent = 'Write entries on at least two different days to see your trend.'; return; }
  const t0 = new Date(d[0].d).getTime(), span = Math.max(1, new Date(d[d.length - 1].d).getTime() - t0), y = v => 100 - (v - 1) / 4 * 80;
  const pts = d.map(p => [20 + (new Date(p.d).getTime() - t0) / span * 270, y(p.m), p]);
  box.innerHTML = '<svg viewBox="0 0 300 120" width="100%" role="img" aria-label="Mood trend">' +
    [1, 3, 5].map(v => `<line x1="20" x2="290" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".15"/><text x="2" y="${y(v) + 4}" font-size="9" fill="currentColor" opacity=".6">${v}</text>`).join('') +
    `<polyline fill="none" stroke="#2a9d8f" stroke-width="2.5" points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}"/>` +
    pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="#2a9d8f"><title>${p[2].d}: ${p[2].m}</title></circle>`).join('') + '</svg>';
}
// A chat message, with the quoted journal entry or chatbot message above it when there is one
const shortDate = d => new Date(d.replace(' ', 'T') + 'Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
function msgBubble(box, x, forStudent) {
  const whose = forStudent ? 'your' : 'their';
  const label = !x.quote_source ? '' : x.quote_source === 'private'
    ? (forStudent ? `🔒 Your counsellor is following up on your private chat from ${shortDate(x.quote_at)}` : `🔒 Re: crisis alert from a private chat, ${shortDate(x.quote_at)}`)
    : `↩ From ${whose} ${x.quote_source === 'journal' ? 'journal' : 'chatbot chat'}, ${shortDate(x.quote_at)}`;
  const el = h('div', { class: 'b ' + (x.sender_id === me.id ? 'me' : 'bot') + (x.flagged ? ' flag' : '') },
    x.quote_source ? h('div', { class: 'quote' }, h('small', {}, label), x.quote_text ? h('span', {}, x.quote_text) : '') : '',
    (x.flagged ? '⚠ ' : '') + x.text);
  el.dataset.ref = x.id; box.append(el); return el;
}
async function loadCChat() {
  const box = $('#clog'), m = await api('/counsellor-chat'); box.replaceChildren();
  if (!m.length) bubble(box, 'Say hello to your counsellor 👋', 'bot');
  m.forEach(x => msgBubble(box, x, true)); box.scrollTop = 1e9;
}
async function sendCChat() {
  const t = $('#cmsg').value.trim(); if (!t) return; $('#cmsg').value = '';
  await api('/counsellor-chat', 'POST', { text: t }); loadCChat();
}
$('#csend').onclick = sendCChat; $('#cmsg').onkeydown = onEnter(sendCChat);

$('#callNo').onclick = () => $('#callDlg').close();

/* ----- games ----- */
let bTimer = null;
$('#bstart').onclick = () => {
  const el = $('#breath');
  if (bTimer) { clearInterval(bTimer); bTimer = null; el.textContent = 'Start'; el.style.transform = 'scale(1)'; return; }
  const steps = [['Inhale', 'scale(1.5)'], ['Hold', 'scale(1.5)'], ['Exhale', 'scale(1)'], ['Hold', 'scale(1)']]; let i = 0;
  const tick = () => { el.textContent = steps[i][0]; el.style.transform = steps[i][1]; i = (i + 1) % 4; };
  tick(); bTimer = setInterval(tick, 4000);
};
let score = 0;
setInterval(() => {
  if (!$('#games').classList.contains('active')) return;
  const f = $('#field'), s = 28 + Math.random() * 30, b = h('div', { class: 'bub' });
  b.style.cssText = `width:${s}px;height:${s}px;left:${Math.random() * (f.clientWidth - s)}px;top:${f.clientHeight - s}px`;
  b.onclick = () => { b.remove(); $('#score').textContent = ++score; };
  f.append(b); setTimeout(() => b.remove(), 6000);
}, 700);
$('#bubbleReset').onclick = () => { score = 0; $('#score').textContent = 0; $('#field').replaceChildren(); };

/* ----- counsellor ----- */
// Three sections, like the student side: Overview, Students, Alerts. Chat lives inside each student's profile.
let cStudents = [], waiting = new Set(), openId = null;
const EMOJI = ['😞', '😕', '😐', '🙂', '😄'];                 // same scale as the student's journal
const moodTxt = m => m == null ? '–' : `${m} ${EMOJI[Math.min(5, Math.max(1, Math.round(m))) - 1]}`;
const cTab = name => {
  clearInterval(poll);
  document.querySelectorAll('#ctabs button,#counsellor > .tab').forEach(e => e.classList.toggle('active', e.id === name || e.dataset.tab === name));
};
document.querySelectorAll('#ctabs button').forEach(b => b.onclick = () => { cTab(b.dataset.tab); loadCounsellorTab(b.dataset.tab); });
function loadCounsellorTab(t) {
  if (t === 'cOverview') loadOverview();
  if (t === 'cStudents') renderStudentList();
  if (t === 'cAlerts') loadAlerts();
}
async function initCounsellor() {
  $('#hello').textContent = 'Welcome, ' + me.name;
  $('#cDetail').replaceChildren(h('p', { class: 'note' }, 'Select a student to see their mood, journal, chatbot conversations and to chat.'));
  openId = null; $('#cSearch').value = ''; cTab('cOverview'); await loadOverview();
}
const low = s => s.mood_7d != null && s.mood_7d <= 2.5;
const quiet = s => !s.last_entry || Date.now() - new Date(s.last_entry.replace(' ', 'T') + 'Z') > 7 * 864e5;
const badge = (el, n) => { el.textContent = n; el.hidden = !n; };

async function loadOverview() {
  const [list, inbox] = await Promise.all([api('/students'), api('/inbox')]);
  cStudents = list;
  waiting = new Set(inbox.filter(m => m.sender_id === m.id).map(m => m.id));
  const flags = list.reduce((a, s) => a + s.flags, 0);
  const moods = list.filter(s => s.mood_7d != null), avg = moods.length ? +(moods.reduce((a, s) => a + s.mood_7d, 0) / moods.length).toFixed(1) : null;
  badge($('#alertCount'), flags);
  const stat = (n, label, tab) => h('div', { class: tab ? 'stat link' : 'stat', onclick: tab ? () => $(`#ctabs [data-tab=${tab}]`).click() : null }, h('b', {}, String(n)), h('span', {}, label));
  $('#stats').replaceChildren(
    stat(list.length, 'Students', 'cStudents'),
    stat(moodTxt(avg), `Average mood of all your students, last 7 days (${moods.length} of ${list.length} wrote entries)`),
    stat(flags, 'Crisis alerts', 'cAlerts'), stat(waiting.size, 'Students waiting for your reply', 'cStudents'));
  const box = $('#attention'); box.replaceChildren();
  const need = list.map(s => ({ s, why: [
    s.flags && `⚠ ${s.flags} alert${s.flags > 1 ? 's' : ''}`, low(s) && 'Low mood',
    waiting.has(s.id) && '💬 Waiting for reply', quiet(s) && 'No journal entry in 7 days'].filter(Boolean) })).filter(x => x.why.length);
  if (!list.length) box.append(h('p', { class: 'note' }, 'No students allotted yet.'));
  else if (!need.length) box.append(h('p', { class: 'note' }, 'Nothing needs your attention right now.'));
  need.forEach(({ s, why }) => box.append(h('div', { class: 'stu', onclick: () => openStudent(s.id) },
    h('b', {}, s.name), h('small', {}, '7-day mood: ' + moodTxt(s.mood_7d)), h('div', { class: 'chips' }, why.map(w => h('span', { class: 'chip' }, w))))));
}

function renderStudentList() {
  const q = $('#cSearch').value.trim().toLowerCase(), box = $('#cList'); box.replaceChildren();
  const list = cStudents.filter(s => s.name.toLowerCase().includes(q));
  if (!list.length) box.append(h('p', { class: 'note' }, cStudents.length ? 'No match.' : 'No students allotted yet.'));
  list.forEach(s => box.append(h('div', { class: s.id === openId ? 'stu sel' : 'stu', onclick: () => openStudent(s.id) },
    h('b', {}, s.name), waiting.has(s.id) ? h('span', { class: 'chip' }, '💬 Waiting for reply') : '',
    h('small', {}, '7-day mood: ' + moodTxt(s.mood_7d) + (s.flags ? ` · ⚠ ${s.flags} alert(s)` : '')),
    h('small', {}, s.last_entry ? 'Last journal: ' + fmt(s.last_entry) : 'No journal entries yet'))));
}
$('#cSearch').oninput = renderStudentList;

// A chat box with one student; used in the student profile and in Messages
function chatBox(id, name, focus, quote) {
  const log = h('div', { class: 'log' }), inp = h('input', { placeholder: 'Message ' + name, autocomplete: 'off' });
  // Reply preview above the input (set by "Reply in chat"), dismissable with ✕
  const preview = h('div', { class: 'quote preview', hidden: '' });
  const setQuote = q => {
    quote = q; preview.hidden = !q; if (!q) return;
    preview.replaceChildren(h('small', {}, q.source === 'private' ? `🔒 Re: crisis alert from a private chat, ${shortDate(q.at)}`
      : `↩ Replying to their ${q.source === 'journal' ? 'journal' : 'chatbot chat'}, ${shortDate(q.at)}`),
      q.source === 'private' ? h('span', {}, 'The message itself is private. The student will see that you are following up on it.') : h('span', {}, q.text), h('button', { class: 'x', title: 'Remove quote', onclick: () => setQuote(null) }, '✕'));
  };
  setQuote(quote);
  const refresh = async () => {
    const m = await api(`/students/${id}/chat`); log.replaceChildren(); if (!m.length) bubble(log, 'No messages yet.', 'bot');
    m.forEach(x => msgBubble(log, x, false)); log.scrollTop = 1e9;
    if (focus) { highlight(log, focus); focus = null; }   // jump to the alert once, then behave like a normal chat
  };
  const send = async () => {
    if (!inp.value.trim()) return;
    await api(`/students/${id}/chat`, 'POST', { text: inp.value, quote: quote && { source: quote.source, id: quote.id } });
    inp.value = ''; setQuote(null); refresh(); $('#waitChip')?.remove(); await loadOverview(); renderStudentList();
  };
  inp.onkeydown = onEnter(send);
  refresh(); clearInterval(poll); poll = setInterval(refresh, 4000);
  if (quote) setTimeout(() => inp.focus(), 50);
  return h('div', {}, log, preview, h('div', { class: 'row' }, inp, h('button', { onclick: send }, 'Send')));
}

// Scroll to an alerted item inside a pane and highlight it briefly
function highlight(root, ref) {
  const el = root.querySelector(`[data-ref="${ref}"]`); if (!el) return;
  el.classList.add('hl'); el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function openStudent(id, { tab, focus } = {}) {
  openId = id; cTab('cStudents'); renderStudentList();
  const d = await api(`/students/${id}/summary`), box = $('#cDetail');
  const panes = {
    Mood: () => d.weekly.length ? h('div', {}, h('h3', {}, 'Weekly average mood (1–5)'), h('div', { class: 'bars' }, d.weekly.map(w => h('div', { style: `height:${w.avg_mood / 5 * 100}%` }, h('span', { class: 'emo' }, EMOJI[Math.round(w.avg_mood) - 1]), String(w.avg_mood), h('span', {}, w.week.slice(5))))))
      : h('p', { class: 'note' }, 'No journal entries yet.'),
    Journal: () => d.journal.length ? h('div', {}, d.journal.map(e => h('div', { class: 'entry' + (e.flagged ? ' flag' : ''), 'data-ref': e.id }, h('small', {}, `${e.flagged ? '⚠ ' : ''}${fmt(e.created_at)} · mood ${e.mood}/5 ${EMOJI[e.mood - 1]} · ${e.tag}${e.sentiment ? ' · ' + e.sentiment : ''}${themesOf(e).length ? ' · themes: ' + themesOf(e).join(', ') : ''}`), longText(e.text, tab === 'Journal' && e.id === focus), replyBtn('journal', e))))
      : h('p', { class: 'note' }, 'No journal entries yet.'),
    Chatbot: () => d.bot.length ? h('div', {}, d.bot.map(m => m.sender === 'system'
      // Private-chat alert: no message text exists, so show a content-free card the counsellor can still reply to
      ? h('div', { class: 'b bot flag private', 'data-ref': m.id }, `🔒 Crisis words detected in a private conversation, ${fmt(m.created_at)}. Content is private.`, replyBtn('private', m))
      : h('div', { class: 'b ' + (m.sender === 'user' ? 'me' : 'bot') + (m.flagged ? ' flag' : ''), 'data-ref': m.id }, (m.flagged ? '⚠ ' : '') + m.text,
        m.sender === 'user' && m.flagged ? replyBtn('chatbot', m) : '')))
      : h('p', { class: 'note' }, 'No saved chatbot conversations.'),
    Chat: () => chatBox(id, d.student.name, tab === 'Chat' && focus, pending)
  };
  const body = h('div', {}), nav = h('nav', { class: 'subtabs' });
  let pending = null;   // quote waiting to be attached when switching to Chat
  const replyBtn = (source, x) => h('button', { class: 'more reply', onclick: ev => {
    ev.stopPropagation(); pending = { source, id: x.id, text: source === 'private' ? '' : x.text.length > 300 ? x.text.slice(0, 300) + '…' : x.text, at: x.created_at }; pick('Chat'); pending = null;
  } }, '↩ Reply in chat');
  const pick = k => { clearInterval(poll); nav.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.textContent === k)); body.replaceChildren(panes[k]()); };
  const first = tab || (waiting.has(id) ? 'Chat' : 'Mood');
  Object.keys(panes).forEach(k => nav.append(h('button', { onclick: () => pick(k) }, k)));
  box.replaceChildren(h('h2', {}, d.student.name), h('p', { class: 'note' }, d.student.email),
    waiting.has(id) ? h('p', {}, h('span', { class: 'chip', id: 'waitChip', style: 'margin:0' }, '💬 Waiting for your reply in Chat')) : '', nav, body);
  pick(first);
  if (focus && first !== 'Chat') highlight(body, focus);           // Chat highlights itself after it loads
  else if (window.innerWidth <= 700) box.scrollIntoView({ behavior: 'smooth' });
}

async function loadAlerts() {
  const a = await api('/alerts'), box = $('#alerts'); box.replaceChildren();
  if (!a.length) return box.append(h('p', { class: 'note card' }, 'No crisis alerts. Alerts appear here when a student uses words that suggest they may be in danger, in the chatbot, their journal or a message to you.'));
  const TAB = { chatbot: 'Chatbot', private: 'Chatbot', journal: 'Journal', chat: 'Chat' };
  const LABEL = { chatbot: 'Chatbot', private: 'Private chat', journal: 'Journal', chat: 'Chat' };
  a.forEach(x => box.append(h('div', { class: 'entry alert', onclick: () => openStudent(x.student_id, { tab: TAB[x.source], focus: x.id }) },
    h('small', {}, h('span', { class: 'chip src' }, LABEL[x.source]), ` ${fmt(x.created_at)} · ${x.name}`),
    h('p', {}, x.source === 'private' ? '🔒 Crisis words detected in a private conversation. Content is private.' : '⚠ ' + x.text))));
}

/* ----- privacy controls ----- */
$('#export').onclick = async () => {
  const d = await api('/me/export');
  h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })), download: 'mindspark-my-data.json' }).click();
};
$('#delacc').onclick = async () => {
  if (!confirm('Permanently delete your account and ALL your data, including from your counsellor\'s view? This cannot be undone.')) return;
  await api('/me', 'DELETE'); logout();
};

/* ----- installable app (PWA) ----- */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#install').hidden = false; });
$('#install').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#install').hidden = true; };
window.addEventListener('appinstalled', () => { $('#install').hidden = true; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
boot();
