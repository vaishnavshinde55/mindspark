// Rule-based, crisis-aware chatbot with variety: many topics, negation handling,
// reflection of what the user said, personalisation, and no immediate repeats.
const CRISIS = /(suicid|sucid|suiside|sucide|kill(ing)? my ?self|kill me\b|end(ing)? (my life|it all)|want(ed)? to die|wanna die|feel(ing)? like dying|wish i (was|were) dead|don'?t want to (live|be here|exist)|not worth living|no reason to live|no point (in )?(living|life)|self.?harm|cut(ting)? myself|hurt(ing)? myself|hang(ing)? myself|jump(ing)? off (a|the) (building|bridge|roof)|overdos|give up on (life|everything)|better off (dead|without me)|can'?t go on|take my (own )?life|(i'?m|i am) done with (life|everything)|disappear forever)/i;

const RULES = [
  // Negated positives first, so "not good" is never read as "good"
  [/(\bnot\b|n't\b|\bnever\b|\bno longer\b)[^.!?]{0,12}\b(good|great|fine|okay|ok|well|happy|better)\b|\b(bad|terrible|awful|horrible|worst|rough|tough|hard) (day|week|time|month|semester)\b/i, [
    "{name}, I'm sorry today has been rough. What's been weighing on you the most?",
    "That sounds like a heavy day. Do you want to vent, or would you like some ideas to feel a little lighter?",
    "Thanks for being honest about it. Was it one big thing or lots of small things piling up?",
    "I'm here. Tell me what made today feel bad, in as much or as little detail as you like."]],
  [/(overwhelm|burn(ed|t)? ?out|too much|can'?t handle|drain(ed)?|exhaust)/i, [
    "Feeling overwhelmed usually means too many things at once. Could you name the top three, and we pick just one to start?",
    "That sounds exhausting. A 2-minute breathing break in the Stress Relief tab can help you reset before tackling anything.",
    "You don't have to fix everything today. What is the one thing that, if done, would make tomorrow lighter?"]],
  [/(homesick|miss(ing)? (home|my (family|parents|mom|dad|mother|father)))/i, [
    "Missing home is very common when you live away. Have you been able to talk to your family lately?",
    "Homesickness is a sign of how much those people matter to you. A call home, or a small routine from home, can help.",
    "That feeling does ease with time. What do you miss the most?"]],
  [/(lonely|alone|no friends|isolated|nobody|left out)/i, [
    "Feeling lonely is far more common on campus than it looks. Is there one person you could message today, even just to say hi?",
    "Thank you for trusting me with that. Clubs, study groups or a short walk with a classmate can slowly help. What feels doable?",
    "You're not alone in feeling alone. Would you like to talk about what's made it hard to connect lately?",
    "I'm glad you said it out loud. Your counsellor is also just a message away in the My Counsellor tab."]],
  [/(parents|mom|dad|mother|father|family|expectation)/i, [
    "Family expectations can feel heavy, especially when you care about them. What do you feel they expect from you right now?",
    "It's hard when you want to make your family proud and also stay sane. Have you been able to tell them how you really feel?",
    "{name}, wanting to meet expectations and feeling pressured can exist together. What part feels the most stressful?"]],
  [/(girlfriend|boyfriend|breakup|break up|crush|relationship|partner|heartbreak|\bex\b)/i, [
    "Relationship stress can affect everything else. Do you want to tell me what happened?",
    "That sounds painful. Give yourself permission to feel it. How long has this been on your mind?",
    "I'm here to listen, no judgment. What do you need most right now, comfort or a way forward?"]],
  [/(friend|roommate|classmate|bully|bullied|fight with)/i, [
    "Conflicts with people close to us hurt a lot. What happened between you two?",
    "That sounds upsetting. Do you want help thinking through how to talk to them?",
    "Friendships can be tough to navigate. What outcome would feel good to you?"]],
  [/(exam|\btests?\b|marks|grades|backlog|result|viva|syllabus|study|studying|cgpa|sgpa|fail(ed|ing)? )/i, [
    "Exam pressure is real. Try one 25-minute focus block, then a 5-minute break. Which subject is worrying you most?",
    "Marks matter, but they are not the measure of you. Want to break your syllabus into small daily chunks together?",
    "{name}, you've handled tough phases before. What's one topic you could finish today?",
    "It's normal to feel anxious before exams. Have you been sleeping and eating properly? Those affect focus a lot."]],
  [/(placement|job|interview|career|resume|offer|internship)/i, [
    "Placement season is stressful for almost everyone. Focus on one small step today, like one application or one practice question.",
    "Comparing yourself with others during placements is tough. What's one skill you feel confident about?",
    "Rejections hurt, but they aren't a verdict on your worth. How are you feeling about the process right now?"]],
  [/(sleep|insomnia|tired(?! of)|can'?t sleep|awake all night|nightmare)/i, [
    "Poor sleep makes everything feel heavier. Try no screens 30 minutes before bed, and the breathing exercise in Stress Relief.",
    "How many hours have you been sleeping lately? Even a steadier bedtime can help.",
    "That sounds draining. Is it racing thoughts keeping you up, or more of a routine problem?"]],
  [/(anxious|anxiety|panic|nervous|scared|afraid|worried|worry|stress(ed)?|tense|restless)/i, [
    "Let's slow down together: breathe in for 4, hold 4, out for 4. The Stress Relief tab has a guided version.",
    "Anxiety makes things feel bigger than they are. Try naming 5 things you can see right now, it brings you back to the present.",
    "I'm glad you told me. What is the worry that keeps coming back the most?",
    "Stress is your mind's alarm. What do you think it's trying to warn you about?"]],
  [/(hate myself|failure|not good enough|stupid|dumb|worthless|useless|no confidence|i can'?t do anything|everyone is better)/i, [
    "I'm sorry you're being so hard on yourself. Would you talk to a friend that way? What would you say to them?",
    "That inner voice is loud, but it isn't always right. Can you tell me one thing you've done recently that took effort?",
    "Struggling doesn't make you a failure. It means you're human. What triggered this feeling today?"]],
  [/(\bsad\b|depress|\b(feeling|feel|so) down\b|hopeless|cry(ing)?|empty|numb|miserable|unhappy)/i, [
    "I'm sorry you're feeling this way. You don't have to carry it alone. Writing in your Journal or messaging your counsellor can help.",
    "That sounds really heavy. How long have you been feeling like this?",
    "Thank you for telling me. Is there something specific behind it, or does it feel more like a general low?",
    "I'm here with you. Would you like to talk it through, or try a calming exercise first?"]],
  [/(angry|frustrat|irritat|mad at|furious|annoyed|hate)/i, [
    "Anger often hides stress or hurt. Try a 2-minute breathing break, then tell me what triggered it.",
    "That sounds really frustrating. What happened?",
    "It's okay to feel angry. What would help you let some of it out safely, a walk, writing it down, or talking?"]],
  [/(motivat|procrastinat|lazy|can'?t focus|no focus|distract|bored|boring)/i, [
    "Low motivation is often tiredness or overload in disguise. Try the 5-minute rule: start the task for just 5 minutes.",
    "Focus is hard when your mind is busy. What's pulling your attention away the most?",
    "Be kind to yourself. What's the smallest possible first step you could take?"]],
  [/(money|fees|loan|financial)/i, [
    "Money worries are stressful. Is there someone, like a faculty member or the college office, who could help you explore options?",
    "That's a lot to carry. How much is it affecting your daily life?"]],
  [/(thank|thanks|thx|helpful|appreciate)/i, [
    "You're welcome. I'm glad I could be here. Anything else on your mind?",
    "Happy to help, {name}. Remember your Journal and counsellor are there whenever you need them.",
    "Anytime. Take care of yourself today."]],
  [/\b(bye|goodnight|good night|see you|gtg)\b/i, [
    "Take care, {name}. I'm here whenever you want to talk.",
    "Goodbye for now. Be gentle with yourself today.",
    "Rest well. Come back any time."]],
  [/(who are you|what are you|are you (a )?(bot|human|real)|what can you do|how do you work)/i, [
    "I'm MindSpark's support chatbot. I'm not a human or a therapist, but I can listen, suggest ways to cope, and connect you to your counsellor.",
    "I'm an automated companion. I can chat, point you to calming exercises, and help you reach your allotted counsellor."]],
  [/(help me|what should i do|any advice|suggest|tips)/i, [
    "Here are three things that can help right now: 1) the breathing exercise in Stress Relief, 2) writing it down in your Journal, 3) messaging your counsellor. Which one feels easiest?",
    "A good first step is to name how you feel in one word. What would your word be?"]],
  [/\b(happy|good|great|better|fine|awesome|excited|proud|relieved|calm|well)\b/i, [
    "That's great to hear! What's one thing that went well today?",
    "Love that, {name}. What do you think helped you feel this way?",
    "Nice! Noting good moments in your Journal helps them stick."]],
  [/\b(hi|hello|hey|hii+|namaste|good (morning|afternoon|evening))\b/i, [
    "Hi {name}! I'm here to listen. How are you feeling today?",
    "Hello! How has your day been so far?",
    "Hey {name}, good to see you. What's on your mind?"]]
];

const SHORT = /^\s*(yes|yeah|yep|yup|no|nope|ok|okay|hmm+|idk|i don'?t know|maybe|sure|nothing|nah|k)\W*$/i;
const SHORT_REPLIES = [
  "That's okay. Would you like to tell me a bit more, or try a calming exercise first?",
  "Take your time, {name}. I'm not going anywhere.",
  "Sometimes it's hard to put things into words. Is it more of a heavy feeling, or a busy mind?",
  "Thanks for sharing. What would feel most helpful right now: talking, writing in your Journal, or a breathing break?"];
const FOLLOWUPS = [
  "What do you think is behind that feeling?",
  "When did you first notice this?",
  "What would help most right now: venting, a plan, or a break?",
  "Has anything made it even a little better recently?",
  "What's one small thing you could do for yourself today?"];
const FALLBACK = [
  "Tell me more, I'm listening.",
  "That sounds important. How long has it been like this?",
  "I want to understand better. Can you say a little more about what happened?",
  "How is this affecting your day-to-day routine?",
  "Thank you for sharing that, {name}. How are you feeling about it right now?",
  "That makes sense. What's been the hardest part?"];

const fill = (t, name) => name ? t.replace('{name}', name) : t.replace('{name}, ', '').replace('{name}', '');
const choose = (list, avoid) => {
  const fresh = list.filter(x => !avoid.includes(x)), src = fresh.length ? fresh : list;
  return src[Math.floor(Math.random() * src.length)];
};
// "I feel tired of my exams" -> "tired of your exams"
function reflect(t) {
  const m = t.match(/\bi(?:'m| am| feel| felt| am feeling| have been feeling)\s+([^.!?,;]{3,50})/i);
  return m ? m[1].replace(/\bmyself\b/gi, 'yourself').replace(/\bmy\b/gi, 'your').replace(/\bme\b/gi, 'you').replace(/\bi\b/gi, 'you').trim() : null;
}

function reply(t, { name = '', avoid = [] } = {}) {
  if (CRISIS.test(t)) return { flagged: true, text: "I'm really glad you told me. You matter, and you deserve support right now. Please call Tele-MANAS at 14416 (free, 24x7), or 112 if you're in immediate danger. Your counsellor is also available in the My Counsellor tab, and please reach out to someone you trust." };
  const pickFrom = list => choose(list.map(x => fill(x, name)), avoid);
  if (SHORT.test(t)) return { flagged: false, text: pickFrom(SHORT_REPLIES) };
  const hit = RULES.find(([re]) => re.test(t));
  if (hit) return { flagged: false, text: pickFrom(hit[1]) };
  const x = reflect(t);                                     // no topic found: mirror what they said
  if (x) return { flagged: false, text: `I hear that you're ${x}. ` + pickFrom(FOLLOWUPS) };
  return { flagged: false, text: pickFrom(FALLBACK) };
}
const isCrisis = t => CRISIS.test(String(t || ''));
module.exports = { reply, isCrisis };
