const express = require('express'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), path = require('path');
const db = require('./db'), { reply, isCrisis } = require('./bot'), ai = require('./ai');
require('./seed')();

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
const DEMO_COUNSELLOR = (process.env.DEMO_COUNSELLOR_EMAIL ?? 'asha@mindspark.demo').trim().toLowerCase();
if (!process.env.JWT_SECRET) console.warn('JWT_SECRET is not set: using the insecure development secret. Set it in production.');
const app = express();
app.use(express.json({ limit: '50kb' }));
app.use((req, res, next) => { req.body = req.body || {}; next(); });   // Express 5 leaves req.body undefined when no JSON is sent
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- helpers & middleware ---------- */
const sign = u => jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: '7d' });
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });
function auth(req, res, next) {           // who is calling? (reads the JWT)
  try {
    const p = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET);
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(p.id);
    if (!u) throw new Error();
    req.user = u; next();
  } catch { res.status(401).json({ error: 'Not logged in' }); }
}
const role = r => (req, res, next) => req.user.role === r ? next() : res.status(403).json({ error: 'Forbidden' });
const S = role('student'), C = role('counsellor');
const clean = (v, n) => String(v || '').trim().slice(0, n);

/* ---------- auth ---------- */
app.post('/api/register', (req, res) => {
  const { name, email, password, consent } = req.body || {};
  if (!clean(name, 80) || !email || String(password || '').length < 6) return res.status(400).json({ error: 'Name, email and a 6+ character password are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(email, 120))) return res.status(400).json({ error: 'Please enter a valid email address' });
  if (!consent) return res.status(400).json({ error: 'Consent to share your data with your counsellor is required' });
  const mail = clean(email, 120).toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(mail)) return res.status(409).json({ error: 'Email already registered' });
  // Demo mode: every new student goes to the counsellor whose login is published (DEMO_COUNSELLOR_EMAIL).
  // Set DEMO_COUNSELLOR_EMAIL to an empty value to allot the counsellor with the fewest students instead.
  const c = (DEMO_COUNSELLOR && db.prepare("SELECT id FROM users WHERE role='counsellor' AND email=?").get(DEMO_COUNSELLOR))
    || db.prepare(`SELECT u.id FROM users u WHERE u.role='counsellor'
    ORDER BY (SELECT COUNT(*) FROM users s WHERE s.counsellor_id=u.id), u.id LIMIT 1`).get();
  const r = db.prepare("INSERT INTO users(name,email,password_hash,role,counsellor_id,consent) VALUES(?,?,?,'student',?,1)")
    .run(clean(name, 80), mail, bcrypt.hashSync(String(password), 10), c ? c.id : null);
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid);
  res.status(201).json({ token: sign(u), user: pub(u) });
});
app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(clean(email, 120).toLowerCase());
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: sign(u), user: pub(u) });
});
app.get('/api/me', auth, (req, res) => {
  const c = req.user.counsellor_id ? db.prepare('SELECT id,name,phone FROM users WHERE id=?').get(req.user.counsellor_id) : null;
  res.json({ user: pub(req.user), counsellor: c, ai: ai.enabled() });
});

/* ---------- student: chatbot ---------- */
app.post('/api/chatbot', auth, S, async (req, res) => {
  try {
    const text = clean(req.body.text, 1000);
    if (!text) return res.status(400).json({ error: 'Empty message' });
    const priv = !!req.body.private, names = req.user.name.split(/\s+/);
    const hist = (Array.isArray(req.body.history) ? req.body.history : []).slice(-6)
      .map(m => ({ role: m && m.role === 'user' ? 'user' : 'bot', text: clean(m && m.text, 600) })).filter(m => m.text);
    const recent = priv ? [] : db.prepare("SELECT text FROM bot_chat WHERE user_id=? AND sender='bot' ORDER BY id DESC LIMIT 6").all(req.user.id).map(x => x.text);
    let r = reply(text, { name: names[0], avoid: hist.filter(m => m.role === 'bot').map(m => m.text).concat(recent) }), source = 'rules';
    if (!r.flagged && ai.enabled()) {          // crisis messages never go to the AI
      try { r = { flagged: false, text: await ai.chat(hist, text, names) }; source = 'ai'; }
      catch (e) { console.warn('AI unavailable, using rules:', e.message); }
    }
    if (!priv) {                                // private chat is neither saved nor shown to the counsellor
      const ins = db.prepare('INSERT INTO bot_chat(user_id,sender,text,flagged) VALUES(?,?,?,?)');
      ins.run(req.user.id, 'user', text, r.flagged ? 1 : 0); ins.run(req.user.id, 'bot', r.text, 0);
    }
    const alerted = priv && r.flagged;          // private + crisis keyword: counsellor gets an alert WITHOUT the message text
    if (alerted) db.prepare("INSERT INTO bot_chat(user_id,sender,text,flagged) VALUES(?,'system',?,1)")
      .run(req.user.id, 'Crisis keyword detected in a private chat (message text not saved).');
    res.json({ ...r, source, saved: !priv, alerted });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/chatbot/history', auth, S, (req, res) =>
  res.json(db.prepare("SELECT sender,text,flagged,created_at FROM bot_chat WHERE user_id=? AND sender!='system' ORDER BY id DESC LIMIT 50").all(req.user.id).reverse()));

/* ---------- student: journal ---------- */
app.post('/api/journal', auth, S, async (req, res) => {
  try {
    const mood = Math.round(+req.body.mood), text = clean(req.body.text, 5000), tag = clean(req.body.tag, 30) || 'None';
    if (!(mood >= 1 && mood <= 5) || !text) return res.status(400).json({ error: 'Mood (1-5) and text are required' });
    const flagged = isCrisis(text);               // crisis words in a journal entry alert the counsellor (and never go to the AI)
    let ref = null;
    if (!flagged && ai.enabled()) { try { ref = await ai.reflectJournal(mood, tag, text, req.user.name.split(/\s+/)); } catch (e) { console.warn('AI reflection fallback:', e.message); } }
    ref = ref || ai.localJournal(mood, tag, text);
    db.prepare('INSERT INTO journal(user_id,mood,tag,text,reflection,sentiment,themes,flagged) VALUES(?,?,?,?,?,?,?,?)')
      .run(req.user.id, mood, tag, text, ref.reflection, ref.sentiment, JSON.stringify(ref.themes), flagged ? 1 : 0);
    res.status(201).json({ ...ref, flagged });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/journal', auth, S, (req, res) =>
  res.json(db.prepare('SELECT id,mood,tag,text,reflection,sentiment,themes,created_at FROM journal WHERE user_id=? ORDER BY id DESC').all(req.user.id)));
app.delete('/api/journal/:id', auth, S, (req, res) => {
  db.prepare('DELETE FROM journal WHERE id=? AND user_id=?').run(+req.params.id, req.user.id);
  res.json({ ok: true });
});

/* ---------- student <-> counsellor chat ---------- */
const thread = sid => db.prepare('SELECT m.id,m.sender_id,u.name,m.text,m.flagged,m.quote_text,m.quote_source,m.quote_at,m.created_at FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.student_id=? ORDER BY m.id').all(sid);
const post = (sid, from, text, flagged = 0) => db.prepare('INSERT INTO messages(student_id,sender_id,text,flagged) VALUES(?,?,?,?)').run(sid, from, text, flagged);
app.get('/api/counsellor-chat', auth, S, (req, res) => res.json(thread(req.user.id)));
app.post('/api/counsellor-chat', auth, S, (req, res) => {
  const text = clean(req.body.text, 1000);
  if (!text || !req.user.counsellor_id) return res.status(400).json({ error: 'Cannot send' });
  const flagged = isCrisis(text);
  post(req.user.id, req.user.id, text, flagged ? 1 : 0); res.status(201).json({ ok: true, flagged });
});

/* ---------- counsellor: only their own allotted students ---------- */
const mine = (req, res, next) => {
  const s = db.prepare("SELECT * FROM users WHERE id=? AND role='student' AND counsellor_id=?").get(+req.params.id, req.user.id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  req.student = s; next();
};
app.get('/api/students', auth, C, (req, res) => res.json(db.prepare(`
  SELECT u.id, u.name,
    (SELECT ROUND(AVG(mood),1) FROM journal j WHERE j.user_id=u.id AND j.created_at>=datetime('now','-7 days')) AS mood_7d,
    (SELECT MAX(created_at) FROM journal j WHERE j.user_id=u.id) AS last_entry,
    (SELECT COUNT(*) FROM bot_chat b WHERE b.user_id=u.id AND b.flagged=1)
      + (SELECT COUNT(*) FROM journal j WHERE j.user_id=u.id AND j.flagged=1)
      + (SELECT COUNT(*) FROM messages m WHERE m.student_id=u.id AND m.sender_id=u.id AND m.flagged=1) AS flags
  FROM users u WHERE u.counsellor_id=? AND u.role='student' ORDER BY flags DESC, mood_7d IS NULL, mood_7d`).all(req.user.id)));
// Crisis alerts from all three places a student can write: chatbot, journal and counsellor chat
app.get('/api/alerts', auth, C, (req, res) => res.json(db.prepare(`
  SELECT * FROM (
    SELECT CASE WHEN b.sender='system' THEN 'private' ELSE 'chatbot' END AS source, b.id, b.user_id AS student_id, u.name, b.text, b.created_at FROM bot_chat b JOIN users u ON u.id=b.user_id WHERE u.counsellor_id=? AND b.flagged=1
    UNION ALL
    SELECT 'journal', j.id, j.user_id, u.name, j.text, j.created_at FROM journal j JOIN users u ON u.id=j.user_id WHERE u.counsellor_id=? AND j.flagged=1
    UNION ALL
    SELECT 'chat', m.id, m.student_id, u.name, m.text, m.created_at FROM messages m JOIN users u ON u.id=m.student_id WHERE u.counsellor_id=? AND m.sender_id=m.student_id AND m.flagged=1
  ) ORDER BY created_at DESC, id DESC LIMIT 50`).all(req.user.id, req.user.id, req.user.id)));
app.get('/api/inbox', auth, C, (req, res) => res.json(db.prepare(`
  SELECT u.id, u.name, m.text, m.sender_id, m.created_at FROM users u
  LEFT JOIN messages m ON m.id=(SELECT MAX(id) FROM messages WHERE student_id=u.id)
  WHERE u.counsellor_id=? AND u.role='student' ORDER BY m.id IS NULL, m.id DESC`).all(req.user.id)));
app.get('/api/students/:id/summary', auth, C, mine, (req, res) => {
  const id = req.student.id;
  res.json({
    student: { id, name: req.student.name, email: req.student.email },
    weekly: db.prepare(`SELECT strftime('%Y-W%W',created_at) AS week, ROUND(AVG(mood),1) AS avg_mood, COUNT(*) AS entries
      FROM journal WHERE user_id=? GROUP BY week ORDER BY week DESC LIMIT 8`).all(id).reverse(),
    journal: db.prepare('SELECT id,mood,tag,text,sentiment,themes,flagged,created_at FROM journal WHERE user_id=? ORDER BY id DESC LIMIT 30').all(id),
    bot: db.prepare('SELECT id,sender,text,flagged,created_at FROM bot_chat WHERE user_id=? ORDER BY id DESC LIMIT 50').all(id).reverse()
  });
});
app.get('/api/students/:id/chat', auth, C, mine, (req, res) => res.json(thread(req.student.id)));
app.post('/api/students/:id/chat', auth, C, mine, (req, res) => {
  const text = clean(req.body.text, 1000);
  if (!text) return res.status(400).json({ error: 'Empty message' });
  const r = post(req.student.id, req.user.id, text);
  // Optional quote: the server looks the text up itself, and only in this student's own journal or chatbot history
  const q = req.body.quote || {}, sid = req.student.id;
  const src = q.source === 'journal' ? db.prepare('SELECT text, created_at FROM journal WHERE id=? AND user_id=?').get(+q.id, sid)
    : q.source === 'chatbot' ? db.prepare("SELECT text, created_at FROM bot_chat WHERE id=? AND user_id=? AND sender='user'").get(+q.id, sid)
    // A private-chat alert has no saved text, so its quote carries only the date, never any content
    : q.source === 'private' ? db.prepare("SELECT '' AS text, created_at FROM bot_chat WHERE id=? AND user_id=? AND sender='system' AND flagged=1").get(+q.id, sid) : null;
  if (src) db.prepare('UPDATE messages SET quote_text=?, quote_source=?, quote_at=? WHERE id=?')
    .run(src.text.length > 300 ? src.text.slice(0, 300) + '…' : src.text, q.source, src.created_at, r.lastInsertRowid);
  res.status(201).json({ ok: true });
});

/* ---------- student: mood trend, privacy controls ---------- */
app.get('/api/mood-trend', auth, S, (req, res) => res.json(db.prepare(
  "SELECT date(created_at) AS d, ROUND(AVG(mood),1) AS m FROM journal WHERE user_id=? AND created_at>=datetime('now','-30 days') GROUP BY d ORDER BY d").all(req.user.id)));
app.get('/api/me/export', auth, S, (req, res) => res.json({
  exported_at: new Date().toISOString(), account: { name: req.user.name, email: req.user.email },
  journal: db.prepare('SELECT mood,tag,text,reflection,sentiment,themes,created_at FROM journal WHERE user_id=? ORDER BY id').all(req.user.id),
  chatbot: db.prepare('SELECT sender,text,created_at FROM bot_chat WHERE user_id=? ORDER BY id').all(req.user.id),
  counsellor_chat: thread(req.user.id).map(m => ({ from: m.name, text: m.text, created_at: m.created_at }))
}));
const wipe = id => { db.prepare('DELETE FROM journal WHERE user_id=?').run(id); db.prepare('DELETE FROM bot_chat WHERE user_id=?').run(id); db.prepare('DELETE FROM messages WHERE student_id=?').run(id); };
app.delete('/api/me', auth, S, (req, res) => { wipe(req.user.id); db.prepare('DELETE FROM users WHERE id=?').run(req.user.id); res.json({ ok: true }); });

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`MindSpark running at http://localhost:${PORT}`));
