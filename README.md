# MindSpark: Student Mental Wellness Platform

![CI](https://github.com/vaishnavshinde55/mindspark/actions/workflows/ci.yml/badge.svg)

> Smart India Hackathon 2025 project (team of 5), built for **Problem Statement 25092: Digital Mental Health and Psychological Support System for Students in Higher Education**. A full-stack, installable web app where students can chat with a supportive companion, journal, relax with stress-relief games, and stay connected to **one allotted counsellor** who can follow their wellbeing week by week.

**Live demo:** https://mindspark-7u24.onrender.com (first load may take about a minute; demo logins are listed on the login page)

## The problem
Students face loneliness and exam/placement pressure, but stigma and limited access keep many from seeking help. Counsellors rarely see early warning signs.

## Four modules
| Module | What it does |
|---|---|
| **Chatbot** | Supportive conversation. Optional **Gemini AI mode** (anonymised), with a rule-based fallback. Crisis language is detected *before* any AI is called, and shows one-tap helpline (Tele-MANAS, Vandrevala, AASRA), 112 and counsellor buttons. |
| **Journal** | Mood (1–5), stressor and free text. Each entry gets a short reflection, sentiment and themes. Students see a 30-day mood trend. Crisis words in an entry show helplines and alert the counsellor. |
| **Stress-relief games** | Guided box breathing (4-4-4-4) and bubble pop. |
| **My Counsellor** | Every student is auto-allotted **one counsellor**: in the demo, new sign-ups go to Dr. Asha Rao so they appear in her dashboard; in a real deployment, to the counsellor with the fewest students. Chat (refreshes every 4 s) or call. Call dials the counsellor's own number; the demo counsellors have none, so Call offers free 24x7 helplines instead (Tele-MANAS, Vandrevala Foundation, AASRA). |

**Counsellor dashboard,** in three sections:
- **Overview:** student count, average 7-day mood across all of the counsellor's students, crisis alerts, students waiting for a reply, and a "needs attention" list (alerts, low mood, unanswered messages, no journal entry in 7 days).
- **Students:** searchable list with each student's 7-day mood; each profile has Mood (weekly chart with mood emoji), Journal (with sentiment and themes), Chatbot and Chat tabs.
- **Alerts:** crisis words from the chatbot (including private chats, shown without their text), journal entries and messages to the counsellor, each labelled with its source. Clicking an alert opens that student's Chatbot, Journal or Chat tab and highlights the exact message or entry. **Reply in chat** on a journal entry or flagged chatbot message opens Chat with that text quoted (like a WhatsApp reply), and the student sees the quote too. For a private-chat alert the quote only says it is a follow-up, with no content.

A counsellor only sees their **own** students.

## Privacy
- Saved journal entries and chats are stored on the server and visible to the student's counsellor. Students **consent at sign-up**.
- **Private chat** mode: nothing is saved and the counsellor cannot read it. **Safety exception:** if a crisis keyword is detected, the counsellor receives an alert with no message text, and can follow up in chat (the reply only says it is about a private chat, never what was written).
- Students can **export** their data, or **delete their account** (which erases everything, including the counsellor's view) from the Privacy tab.
- **AI mode (optional):** each message is **anonymised first** (names, emails, phone numbers, ID numbers and links removed) and then sent to Google Gemini. This is *not* end-to-end encryption, and anonymising can't catch everything. Crisis messages and journal entries are never sent to the AI.
- The Gemini **free tier may use prompts to improve Google products**; use a paid key, or leave AI off, for real users. The public demo uses fake data. **Please don't enter real personal feelings in the demo.**
- Not therapy or medical advice.

## Architecture
```
Browser / installed app (PWA)  ──fetch + JWT──▶  Express API (Node.js)  ──SQL──▶  SQLite
   public/                                          server.js · bot.js · ai.js        db.js · seed.js
                                                         └──(optional, anonymised)──▶ Google Gemini
```

## Tech stack
Node.js · Express · SQLite (`node:sqlite`) · JWT + bcrypt · Gemini API (optional) · Vanilla JS/HTML/CSS · PWA (manifest + service worker) · GitHub Actions CI

## Run locally
Requires Node.js 22.13+ (Node 24 works).
```bash
git clone https://github.com/vaishnavshinde55/mindspark.git
cd mindspark
npm install
npm start          # http://localhost:3000
```
Demo accounts (created on first run):

| Role | Email | Password |
|---|---|---|
| Student 1 | student@mindspark.demo | student123 |
| Student 2 | student2@mindspark.demo | student123 |
| Counsellor | asha@mindspark.demo | counsellor123 |

**Enable AI mode (optional):** get a key from Google AI Studio and set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, default `gemini-flash-latest`). Without a key, the rule-based chatbot is used. Never commit your key; on Render add it under *Environment Variables*.

Other variables: `JWT_SECRET` (set a long random value), `PORT`, `DEMO_COUNSELLOR_EMAIL` (counsellor who receives every new sign-up, default `asha@mindspark.demo`; set it to an empty value to allot the counsellor with the fewest students instead).

**Note:** on Render's free tier the SQLite file is wiped whenever the service redeploys, restarts, or sleeps after 15 minutes without visitors, so accounts registered on the live demo disappear then. The demo accounts are recreated automatically on the next start.

## Install as an app
Open the live link in Chrome or Edge and click **Install app**. On a phone: browser menu → *Add to Home Screen*. An Android package can be generated from the live URL with PWABuilder.

## API
| Method | Route | Who | Purpose |
|---|---|---|---|
| POST | `/api/register`, `/api/login` | all | Create account / log in (JWT) |
| GET | `/api/me` | any | Current user, counsellor, AI status |
| POST / GET | `/api/chatbot`, `/api/chatbot/history` | student | Chat (optionally private), history |
| POST / GET / DELETE | `/api/journal` | student | Entries with reflection, sentiment, themes |
| GET | `/api/mood-trend` | student | 30-day daily average mood |
| GET / DELETE | `/api/me/export`, `/api/me` | student | Export data, delete account and all data |
| GET / POST | `/api/counsellor-chat` | student | Chat with own counsellor |
| GET | `/api/students`, `/api/students/:id/summary` | counsellor | Allotted students, weekly mood, journal, chat log |
| GET | `/api/alerts`, `/api/inbox` | counsellor | Crisis alerts, latest message per student (for "waiting for reply") |
| GET / POST | `/api/students/:id/chat` | counsellor | Chat with a student (optionally quoting a journal entry or chatbot message) |

## Database
`users` (role, `counsellor_id` = allotment) · `journal` (+ reflection, sentiment, themes, `flagged`) · `bot_chat` (with `flagged`) · `messages` (student↔counsellor, with `flagged` and an optional quote)

## Background research
- Consulted psychology interns from nearby colleges to shape the support resources.

## Helplines (India)
Tele-MANAS **14416** / 1800-891-4416 (24x7, free) · Vandrevala Foundation +91 99996 66555 (24x7) · iCall 9152987821 (Mon–Sat) · AASRA 022 2754 6669 (24x7) · Emergency **112**. Numbers can change; verify before relying on them.

## Limitations & roadmap
- Chat uses 4-second polling → WebSockets.
- "Call" opens the phone dialer (`tel:`); in-app calls would need WebRTC.
- Add rate limiting, email verification and a persistent production database (PostgreSQL/MongoDB). Free hosts like Render wipe local SQLite files when the service sleeps or redeploys.
- Encrypt journal entries at rest; weekly pattern detection across entries.

## License
MIT
