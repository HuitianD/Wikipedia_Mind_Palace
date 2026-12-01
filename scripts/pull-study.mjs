// Pull the study data from MongoDB to this computer. Read-only: nothing in the database changes.
//
//   npm run pull-study                 pull everything once, then stop
//   npm run pull-study -- --watch      keep running, and pull again whenever a participant signs in,
//                                      finishes reading, or hands in a quiz (checks every 15 seconds)
//   npm run pull-study -- --watch --every 60     check every 60 seconds instead
//   npm run pull-study -- --out some/folder      write somewhere else (default: study-data/)
//
// Needs MONGODB_URI in .env (the same one the site uses). What it writes:
//
//   study-data/participants.csv   one row per participant: who, condition, status, reading time,
//                                 time per stop, quiz and retake times, and every answer
//   study-data/answers.csv        one row per answer, next to the question and the expected answer
//                                 (the layout for grading: grade in a copy, this file is rewritten)
//   study-data/sessions/P01.json  everything about one participant, including the event log
//
// These files hold names, email addresses and ages. study-data/ is git-ignored: keep it that way,
// and share the files only within the research team.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';
import { QUIZ } from '../lib/study-quiz.js';
import { OBJECT_BY_ID } from '../js/catalog.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

const watch = flag('--watch');
const everySeconds = Math.max(5, Number(option('--every', 15)) || 15);
const outDir = path.resolve(root, option('--out', 'study-data'));

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Put it in .env (see .env.example) and run this with `npm run pull-study`.');
  process.exit(1);
}

// ---- turning a stored session into a record ---------------------------------------------------

const iso = (d) => (d ? new Date(d).toISOString() : null);
const seconds = (ms) => (ms == null ? null : Math.round(ms / 1000));
const answered = (q) => Object.values(q?.answers || {}).filter((a) => String(a).trim()).length;

const palaceFiles = new Map();
/** The article's palace file (for the heading of each stop). */
async function palaceFile(file) {
  if (!palaceFiles.has(file)) {
    palaceFiles.set(file, await fs.readFile(path.join(root, file), 'utf8').then(JSON.parse).catch(() => null));
  }
  return palaceFiles.get(file);
}

/** One quiz round ('quiz' or 'retake') with its timing. */
function roundRecord(doc, name, at) {
  const q = doc[name];
  if (!q) {
    if (name === 'quiz') return { status: doc.endedAt ? 'Not started' : '', round: null };
    return { status: doc.quiz?.submittedAt ? 'Not started' : '', round: null };
  }
  const start = q.startedAt.getTime();
  const limit = q.minutes > 0 ? q.minutes * 60000 : Infinity;
  let status;
  let ms;
  if (q.submittedAt) {
    status = q.endReason === 'timeout' ? 'Time ran out' : 'Submitted';
    ms = q.submittedAt.getTime() - start;
  } else if (at - start < limit) {
    status = 'Answering now';
    ms = null;
  } else {
    status = 'Time ran out (page was closed)';
    ms = limit;
  }
  return {
    status,
    round: {
      status,
      startedAt: iso(q.startedAt),
      submittedAt: iso(q.submittedAt),
      seconds: seconds(ms),
      timeLimitMinutes: q.minutes || null,
      answered: answered(q),
      responses: QUIZ.map((x) => ({ id: x.id, question: x.text, expected: x.answer, answer: q.answers?.[x.id] ?? '' })),
    },
  };
}

async function toRecord(doc, at) {
  const limit = doc.readingMinutes * 60000;
  const started = doc.startedAt ? doc.startedAt.getTime() : null;
  let status;
  let readingMs = null;
  if (!started) status = 'Signed in, not started';
  else if (doc.endedAt) { status = doc.endReason === 'timeout' ? 'Time ran out' : 'Finished early'; readingMs = doc.endedAtMs; }
  else if (at - started < limit) status = 'Reading now';
  else { status = 'Time ran out (page was closed)'; readingMs = limit; }

  // time on each stop / section, from the view events (same rule as the researcher page)
  const events = doc.events || [];
  const views = events.filter((e) => e.type === 'stop_view' || e.type === 'reread');
  const leave = events.filter((e) => ['free_walk', 'room_complete', 'end'].includes(e.type)).map((e) => e.t);
  const perStop = {};
  if (readingMs != null) {
    views.forEach((v, i) => {
      const next = Math.min(views[i + 1]?.t ?? Infinity, ...leave.filter((t) => t > v.t), readingMs);
      perStop[v.stop] = (perStop[v.stop] || 0) + Math.max(0, next - v.t);
    });
  }

  const record = {
    participant: doc.participant,
    name: doc.person?.name ?? '',
    email: doc.person?.email ?? '',
    age: doc.person?.age ?? null,
    condition: doc.condition,
    article: doc.article?.title ?? '',
    signedInAt: iso(doc.person?.signedInAt),
    reading: {
      status,
      startedAt: iso(doc.startedAt),
      endedAt: iso(doc.endedAt),
      seconds: seconds(readingMs),
      timeLimitMinutes: doc.readingMinutes,
      endReason: doc.endReason || (status.startsWith('Time ran out') ? 'timeout' : null),
      secondsPerStop: Object.fromEntries(Object.entries(perStop).map(([k, v]) => [k, Math.round(v / 1000)])),
    },
  };

  if (doc.condition === 'palace') {
    const p = await palaceFile(doc.article?.file);
    const choices = doc.choices || [];
    const picks = events.filter((e) => e.type === 'object_choose');
    record.reading.objects = Array.from({ length: doc.stops || choices.length }, (_, i) => {
      const last = [...picks].reverse().find((e) => e.stop === i + 1);
      return {
        stop: i + 1,
        heading: p?.chunks?.[i]?.heading ?? null,
        objectId: choices[i] ?? null,
        objectName: OBJECT_BY_ID[choices[i]]?.name ?? null,
        suggestionRank: last?.rank ?? null,
        fromFullList: last?.fromAll ?? null,
      };
    });
    record.reading.objectsPlaced = choices.filter(Boolean).length;
    record.reading.objectChanges = Math.max(0, picks.length - record.reading.objectsPlaced);
  } else {
    record.reading.highlights = (doc.highlights || []).map((h) => h.text);
    record.reading.highlightCount = (doc.highlights || []).length;
  }

  const quiz = roundRecord(doc, 'quiz', at);
  const retake = roundRecord(doc, 'retake', at);
  record.quiz = quiz.round;
  record.quizStatus = quiz.status;
  record.retake = retake.round;
  record.retakeStatus = retake.status;
  if (record.quiz && doc.endedAt) record.quiz.secondsAfterReading = Math.max(0, seconds(doc.quiz.startedAt - doc.endedAt));
  if (record.retake && doc.quiz?.submittedAt) record.retake.hoursAfterQuiz = Math.round((doc.retake.startedAt - doc.quiz.submittedAt) / 360000) / 10;

  record.events = events;
  record.lastSeenAt = iso(doc.lastSeenAt);
  return record;
}

// ---- files ------------------------------------------------------------------------------------

const cell = (v) => {
  let t = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; // a name or an answer must never run as a spreadsheet formula
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const csv = (rows) => `${rows.map((row) => row.map(cell).join(',')).join('\n')}\n`;

function participantsCsv(records) {
  const stops = Math.max(0, ...records.map((r) => Object.keys(r.reading.secondsPerStop).map(Number)).flat(), ...records.map((r) => r.reading.objects?.length || 0));
  const head = ['participant', 'name', 'email', 'age', 'condition', 'status', 'signed_in', 'reading_started', 'reading_seconds',
    'objects_placed', 'object_changes', 'highlights', ...Array.from({ length: stops }, (_, i) => `seconds_stop_${i + 1}`),
    'quiz_status', 'quiz_started', 'quiz_seconds', 'quiz_seconds_after_reading', 'quiz_answered', ...QUIZ.map((q) => q.id),
    'retake_status', 'retake_started', 'retake_seconds', 'retake_hours_after_quiz', 'retake_answered', ...QUIZ.map((q) => `retake_${q.id}`)];
  const answersOf = (round) => QUIZ.map((q) => round?.responses.find((x) => x.id === q.id)?.answer);
  const rows = records.map((r) => [
    r.participant, r.name, r.email, r.age, r.condition, r.reading.status, r.signedInAt, r.reading.startedAt, r.reading.seconds,
    r.reading.objectsPlaced, r.reading.objectChanges, r.reading.highlightCount,
    ...Array.from({ length: stops }, (_, i) => r.reading.secondsPerStop[i + 1]),
    r.quizStatus, r.quiz?.startedAt, r.quiz?.seconds, r.quiz?.secondsAfterReading, r.quiz?.answered, ...answersOf(r.quiz),
    r.retakeStatus, r.retake?.startedAt, r.retake?.seconds, r.retake?.hoursAfterQuiz, r.retake?.answered, ...answersOf(r.retake),
  ]);
  return csv([head, ...rows]);
}

function answersCsv(records) {
  const rows = [['participant', 'condition', 'round', 'round_status', 'round_seconds', 'question_id', 'question', 'expected_answer', 'answer']];
  for (const r of records) {
    for (const [name, round] of [['quiz', r.quiz], ['retake', r.retake]]) {
      if (!round) continue;
      for (const x of round.responses) rows.push([r.participant, r.condition, name, round.status, round.seconds, x.id, x.question, x.expected, x.answer]);
    }
  }
  return csv(rows);
}

/** Write a file only when its content changed. Returns true if it was written. */
async function writeIfChanged(file, text) {
  const old = await fs.readFile(file, 'utf8').catch(() => null);
  if (old === text) return false;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, text);
  return true;
}

// ---- pulling ----------------------------------------------------------------------------------

const clock = () => new Date().toLocaleTimeString('en-US', { hour12: false });
const mmss = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

/** What happened to one participant since the last pull, in words. */
function news(before, r) {
  const out = [];
  const who = `${r.participant} (${r.condition})`;
  if (!before) out.push(`${who} signed in`);
  if (r.reading.startedAt && !before?.reading.startedAt) out.push(`${who} started reading`);
  if (r.reading.seconds != null && before?.reading.seconds == null) out.push(`${who} finished reading: ${mmss(r.reading.seconds)}, ${r.reading.status.toLowerCase()}`);
  for (const [name, label] of [['quiz', 'the quiz'], ['retake', 'the retake']]) {
    const now = r[name];
    const was = before?.[name];
    if (now && !was) out.push(`${who} started ${label}`);
    if (now?.seconds != null && was?.seconds == null) out.push(`${who} finished ${label}: ${now.answered}/${QUIZ.length} answered in ${mmss(now.seconds)}`);
  }
  return out;
}

let previous = new Map(); // participant → record from the last pull
let firstPull = true;

async function pull(sessions) {
  const at = Date.now();
  const docs = await sessions.find({}, { projection: { tokenHashes: 0 } }).sort({ createdAt: 1 }).toArray();
  const records = [];
  for (const doc of docs) records.push(await toRecord(doc, at));

  let changed = 0;
  for (const r of records) {
    if (await writeIfChanged(path.join(outDir, 'sessions', `${r.participant}.json`), `${JSON.stringify(r, null, 2)}\n`)) changed++;
    if (!firstPull) for (const line of news(previous.get(r.participant), r)) console.log(`${clock()}  ${line}`);
  }
  const tables = [
    await writeIfChanged(path.join(outDir, 'participants.csv'), participantsCsv(records)),
    await writeIfChanged(path.join(outDir, 'answers.csv'), answersCsv(records)),
  ].some(Boolean);

  // a participant deleted on the researcher page no longer comes back from the database
  const gone = [...previous.keys()].filter((id) => !records.some((r) => r.participant === id));
  for (const id of gone) console.log(`${clock()}  ${id} is no longer in the database (its file in sessions/ is kept)`);

  if (firstPull || changed || tables) {
    const n = (f) => records.filter(f).length;
    console.log(`${clock()}  ${records.length} participant${records.length === 1 ? '' : 's'}: ${n((r) => r.condition === 'palace')} Mind Palace, ${n((r) => r.condition === 'article')} standard article · `
      + `${n((r) => r.reading.seconds != null)} finished reading · ${n((r) => r.quiz?.seconds != null)} finished the quiz · ${n((r) => r.retake?.seconds != null)} finished the retake`
      + `  →  ${path.relative(process.cwd(), outDir) || '.'}/`);
  }
  previous = new Map(records.map((r) => [r.participant, r]));
  firstPull = false;
}

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  await client.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

try {
  await client.connect();
} catch (err) {
  console.error(`Could not connect to MongoDB (${err.name}). Check MONGODB_URI in .env, and that this computer's address is allowed under Network Access in Atlas.`);
  process.exit(1);
}
const sessions = client.db(process.env.MONGODB_DB || 'mind_palace').collection('sessions');

await pull(sessions);
if (!watch) await stop();

console.log(`Watching for new data every ${everySeconds} seconds. Press Ctrl+C to stop.`);
for (;;) {
  await new Promise((r) => { setTimeout(r, everySeconds * 1000); });
  if (stopping) break;
  try {
    await pull(sessions);
  } catch (err) {
    console.error(`${clock()}  Could not reach the database (${err.name}); trying again in ${everySeconds} seconds.`);
  }
}
