// Demo data. Creates the demo accounts if they are missing (safe to run on every start).
const bcrypt = require('bcryptjs');
const db = require('./db');
const byEmail = e => db.prepare('SELECT id FROM users WHERE email=?').get(e);
const addUser = db.prepare('INSERT INTO users(name,email,password_hash,role,counsellor_id,phone,consent) VALUES(?,?,?,?,?,?,?)');
const { isCrisis } = require('./bot');
const journal = db.prepare("INSERT INTO journal(user_id,mood,tag,text,flagged,created_at) VALUES(?,?,?,?,?,datetime('now',?))");
const addJournal = { run: (u, m, t, x, when) => journal.run(u, m, t, x, isCrisis(x) ? 1 : 0, when) };
const addBot = db.prepare("INSERT INTO bot_chat(user_id,sender,text,flagged,created_at) VALUES(?,?,?,?,datetime('now',?))");
const addMsg = db.prepare("INSERT INTO messages(student_id,sender_id,text,created_at) VALUES(?,?,?,datetime('now',?))");

function seed() {
  if (!byEmail('asha@mindspark.demo')) {
    addUser.run('Dr. Asha Rao', 'asha@mindspark.demo', bcrypt.hashSync('counsellor123', 10), 'counsellor', null, null, 0);   // demo counsellors have no phone line
    addUser.run('Dr. Rohan Mehta', 'rohan@mindspark.demo', bcrypt.hashSync('counsellor123', 10), 'counsellor', null, null, 0);
  }
  // Older databases gave the demo counsellors fake numbers; remove them so no button dials a made-up number
  db.prepare("UPDATE users SET phone=NULL WHERE phone IN ('+910000000001','+910000000002')").run();
  const asha = byEmail('asha@mindspark.demo').id;

  // Demo Student 1: a steady semester with an exam-time dip
  if (!byEmail('student@mindspark.demo')) {
    const s = addUser.run('Demo Student 1', 'student@mindspark.demo', bcrypt.hashSync('student123', 10), 'student', asha, null, 1).lastInsertRowid;
    [[27, 4, 'None', 'Good start to the semester, felt energetic.'], [24, 4, 'Sleep', 'Slept late but managed a good day.'],
     [20, 3, 'Exams', 'Unit tests are coming up, feeling a bit nervous.'], [16, 3, 'Exams', 'Studied a lot, not sure it is enough.'],
     [12, 2, 'Loneliness', 'Everyone is busy. I ate alone again.'], [9, 2, 'Exams', 'Mid-sem pressure is high and I cannot focus.'],
     [5, 3, 'Family', 'Spoke with my parents, felt a little better.'], [2, 3, 'Placements', 'Placement prep is stressful but I made a plan.']]
      .forEach(([d, m, t, x]) => addJournal.run(s, m, t, x, `-${d} days`));
    addMsg.run(s, asha, 'Hi! I am Dr. Asha, your allotted counsellor. Message me any time.', '-27 days');
  }

  // Demo Student 2: mood falling over recent weeks, crisis alerts from the chatbot and the journal, and an unanswered message
  if (!byEmail('student2@mindspark.demo')) {
    const s = addUser.run('Demo Student 2', 'student2@mindspark.demo', bcrypt.hashSync('student123', 10), 'student', asha, null, 1).lastInsertRowid;
    [[26, 4, 'None', 'Joined the coding club today, met some nice people.'], [22, 3, 'Placements', 'Seniors keep talking about placements. Feeling behind.'],
     [18, 3, 'Sleep', 'Stayed up till 3 am finishing an assignment.'], [13, 2, 'Placements', 'Got rejected in the first round of an internship test.'],
     [8, 2, 'Loneliness', 'Skipped the club meeting. Did not feel like talking to anyone.'], [4, 1, 'Family', 'Parents asked about marks again. Sometimes I think everyone would be better off without me.'],
     [1, 2, 'Sleep', 'Could not sleep properly this week. Tired all the time.']]
      .forEach(([d, m, t, x]) => addJournal.run(s, m, t, x, `-${d} days`));
    [['user', 'I failed the internship test and everyone else got through', 0, '-13 days'],
     ['bot', 'Rejections hurt, but they aren\'t a verdict on your worth. How are you feeling about the process right now?', 0, '-13 days'],
     ['user', 'honestly i just want to give up on everything', 1, '-4 days'],
     ['bot', require('./bot').reply('give up on everything').text, 0, '-4 days']]
      .forEach(([who, x, f, d]) => addBot.run(s, who, x, f, d));
    addMsg.run(s, asha, 'Hi! I am Dr. Asha, your allotted counsellor. Message me any time.', '-26 days');
    addMsg.run(s, s, 'Hello ma\'am, can I book a session this week? Things have been hard lately.', '-1 days');
  }
}
module.exports = seed;
