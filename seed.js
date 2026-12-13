// Demo data, created only when the database is empty.
const bcrypt = require('bcryptjs');
const db = require('./db');
function seed() {
  if (db.prepare('SELECT COUNT(*) n FROM users').get().n) return;
  const u = db.prepare('INSERT INTO users(name,email,password_hash,role,counsellor_id,phone,consent) VALUES(?,?,?,?,?,?,?)');
  const c1 = u.run('Dr. Asha Rao', 'asha@mindspark.demo', bcrypt.hashSync('counsellor123', 10), 'counsellor', null, '+910000000001', 0).lastInsertRowid;
  u.run('Dr. Rohan Mehta', 'rohan@mindspark.demo', bcrypt.hashSync('counsellor123', 10), 'counsellor', null, '+910000000002', 0);
  const s = u.run('Demo Student', 'student@mindspark.demo', bcrypt.hashSync('student123', 10), 'student', c1, null, 1).lastInsertRowid;
  const j = db.prepare("INSERT INTO journal(user_id,mood,tag,text,created_at) VALUES(?,?,?,?,datetime('now',?))");
  [[27, 4, 'None', 'Good start to the semester, felt energetic.'], [24, 4, 'Sleep', 'Slept late but managed a good day.'],
   [20, 3, 'Exams', 'Unit tests are coming up, feeling a bit nervous.'], [16, 3, 'Exams', 'Studied a lot, not sure it is enough.'],
   [12, 2, 'Loneliness', 'Everyone is busy. I ate alone again.'], [9, 2, 'Exams', 'Mid-sem pressure is high and I cannot focus.'],
   [5, 3, 'Family', 'Spoke with my parents, felt a little better.'], [2, 3, 'Placements', 'Placement prep is stressful but I made a plan.']]
    .forEach(([d, m, t, x]) => j.run(s, m, t, x, `-${d} days`));
  db.prepare('INSERT INTO messages(student_id,sender_id,text) VALUES(?,?,?)').run(s, c1, 'Hi! I am Dr. Asha, your allotted counsellor. Message me any time.');
}
module.exports = seed;
