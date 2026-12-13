// Optional Gemini integration. Without GEMINI_API_KEY the app simply uses the rule-based bot.
const enabled = () => !!process.env.GEMINI_API_KEY;
const MODEL = () => process.env.GEMINI_MODEL || 'gemini-flash-latest';

// Strip identifiers BEFORE any text leaves the server.
function anonymise(text, names = []) {
  let t = String(text)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[phone]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[id]')
    .replace(/\b\d{8,}\b/g, '[number]');
  for (const n of names.filter(x => x && x.length > 2)) t = t.replace(new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), '[name]');
  return t;
}

async function gemini(system, contents, { json = false } = {}) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] }, contents,
      generationConfig: { maxOutputTokens: 1024, temperature: 0.8, ...(json && { responseMimeType: 'application/json' }) }
    }),
    signal: AbortSignal.timeout(+process.env.GEMINI_TIMEOUT_MS || 25000)
  });
  if (!r.ok) {
    let why = ''; try { const e = await r.json(); why = (e.error && e.error.message) || ''; } catch {}
    throw new Error('Gemini HTTP ' + r.status + (why ? ': ' + why.slice(0, 200) : '') + ' (model: ' + MODEL() + ')');
  }
  const d = await r.json();
  const text = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Empty AI reply');
  return text;
}

const CHAT_SYSTEM = `You are MindSpark, a warm, non-judgemental peer-support companion for Indian college students (stress, exams, placements, family pressure, loneliness).
Rules:
- Reply in 2 to 4 short sentences, in the language the student uses (English, Hindi or Hinglish).
- Reflect their feeling first, then offer at most ONE gentle question or ONE small practical suggestion.
- You are not a therapist or doctor. Never diagnose and never suggest medication or doses.
- When helpful, point to the app's Journal, the breathing exercise, or their allotted counsellor.
- If they hint at hopelessness or self-harm, encourage them to call Tele-MANAS 14416 or message their counsellor now.
- Never ask for names, phone numbers or other identifiers. Text like [name] is a privacy mask; ignore it.`;

async function chat(history, text, names) {
  const turns = history.slice(-6).map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: anonymise(m.text, names) }] }));
  while (turns.length && turns[0].role !== 'user') turns.shift();
  turns.push({ role: 'user', parts: [{ text: anonymise(text, names) }] });
  const out = await gemini(CHAT_SYSTEM, turns);
  if (/\b(\d+\s?mg|dosage|prescri|diagnos)/i.test(out)) throw new Error('Unsafe content filtered');
  return out.slice(0, 700);
}

const JOURNAL_SYSTEM = `You help a student reflect on a diary entry. Return ONLY JSON: {"reflection":"1-2 kind sentences; no medication advice, no diagnosis","sentiment":"positive|neutral|negative|mixed","themes":["up to 3 short lowercase themes"]}`;
async function reflectJournal(mood, tag, text, names) {
  const out = await gemini(JOURNAL_SYSTEM, [{ role: 'user', parts: [{ text: `Mood ${mood}/5. Stressor: ${tag}. Entry: ${anonymise(text, names)}` }] }], { json: true });
  const j = JSON.parse(out.replace(/```json|```/g, '').trim());
  return {
    reflection: String(j.reflection || '').slice(0, 400),
    sentiment: ['positive', 'neutral', 'negative', 'mixed'].includes(j.sentiment) ? j.sentiment : 'neutral',
    themes: Array.isArray(j.themes) ? j.themes.slice(0, 3).map(x => String(x).slice(0, 30)) : []
  };
}

// No-AI fallback so every entry still gets a reflection, sentiment and themes.
const THEMES = { exams: /exam|test|marks|study|backlog/i, loneliness: /lonely|alone|friends|isolated/i, placements: /placement|job|interview|career/i,
  family: /parents|family|mom|dad/i, sleep: /sleep|tired|insomnia/i, anxiety: /anxious|worried|nervous|panic|stress/i, relationships: /girlfriend|boyfriend|breakup|relationship/i };
function localJournal(mood, tag, text) {
  const themes = Object.keys(THEMES).filter(k => THEMES[k].test(text));
  if (tag && tag !== 'None' && !themes.includes(tag.toLowerCase())) themes.unshift(tag.toLowerCase());
  const reflection = mood >= 4 ? "It's good to see a brighter day. Noticing what helped can make it easier to repeat."
    : mood <= 2 ? "That sounds like a hard day, and writing it down took effort. Be gentle with yourself, and consider sharing this with your counsellor."
    : "Thanks for checking in with yourself. Small honest notes like this help you spot patterns over time.";
  return { reflection, sentiment: mood >= 4 ? 'positive' : mood <= 2 ? 'negative' : 'neutral', themes: themes.slice(0, 3) };
}
module.exports = { enabled, anonymise, chat, reflectJournal, localJournal };
