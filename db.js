// SQLite database (single file) using Node's built-in node:sqlite, so no native compile step is needed.
// Tables: users, journal, bot_chat, messages.
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.DB_FILE || 'mindspark.db');
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('student','counsellor')),
  counsellor_id INTEGER REFERENCES users(id), phone TEXT, consent INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS journal(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  mood INTEGER NOT NULL CHECK(mood BETWEEN 1 AND 5), tag TEXT DEFAULT 'None',
  text TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS bot_chat(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  sender TEXT NOT NULL, text TEXT NOT NULL, flagged INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES users(id),
  sender_id INTEGER NOT NULL REFERENCES users(id), text TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
`);
// Journal reflection columns (added later; ignore the error if they already exist)
for (const col of ['reflection TEXT', 'sentiment TEXT', 'themes TEXT', 'flagged INTEGER DEFAULT 0']) { try { db.exec('ALTER TABLE journal ADD COLUMN ' + col); } catch {} }
try { db.exec('ALTER TABLE messages ADD COLUMN flagged INTEGER DEFAULT 0'); } catch {}   // crisis words in a message to the counsellor
// A counsellor's reply can quote a journal entry or chatbot message (like a WhatsApp reply)
for (const col of ['quote_text TEXT', 'quote_source TEXT', 'quote_at TEXT']) { try { db.exec('ALTER TABLE messages ADD COLUMN ' + col); } catch {} }
module.exports = db;
