# Wikipedia Mind Palace

CS 1377 final project by Jasmine Liu, Steven Ding and Mateo Campoverde-Fordon.

The app turns a Wikipedia article into a 3D room. Each chunk of the article becomes a stop along a path,
and the reader picks the object that will hold it. Claude suggests up to 5 objects per stop, and
the reader still makes the final choice. The room is the same library for every article: only the objects change.

## Run it

```bash
npm install
npm run dev            # http://localhost:8000
```

To turn on Claude suggestions, copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. Without a key
everything still works: the app shows a notice and falls back to the offline keyword matcher. three.js
loads from jsDelivr, so the browser needs internet access.

The start page has two modes, the same on the deployed site and on your own computer:

- **Experiment** (`/`): shows how the user study worked. The same instructions, practice round, article
  (Chasse-galerie) and 15-minute timer that Mind Palace participants had, then a short page on what they did
  next. No sign-in, no Claude, no cost, and nothing is recorded.
- **Explore** (`/?explore`): any Wikipedia article, with Claude suggesting the objects. It asks
  for a user ID and password first, because Claude costs money (see "Sign-in for Explore").

The **Study session** (`/?study`), the version that real participants used, with sign-in and logging, still works for anyone with the
link, but the start page does not mention it.

| URL | What it opens |
|---|---|
| `/` | Experiment mode: the study's reading session, for anyone to try |
| `/?explore` | Explore mode: sign in, then search any article |
| `/?article=Roman%20Empire` | open that article: the ready-made palace if there is one (no timer), otherwise built live after signing in |
| `/?study` | **Study session mode** (see below): what participants open |
| `/?study=admin` | the research team's page: everyone who signed in, downloads |
| `/?study=local` | a study session kept in this browser only (no database) |
| `/gallery.html` | all 113 objects in the kit, for checking models (`?set=study` for the study objects, `?set=drawn` for the ones Claude has drawn; sign in to Explore first) |

## How the palace works

In short: the article is split into chunks, Claude shortlists 3 to 5 objects for each chunk, the reader picks
one, and the picked objects stand in order around the room. The objects come from a kit of 113. Where the kit
has nothing that fits, Claude draws a new object in the background, and it is kept for later articles.

| Part | Where it comes from | Changes with the article? |
|---|---|---|
| Text | Wikipedia, through its public API | yes |
| Chunks | fixed rules in our code (`js/wiki.js`), no AI | yes |
| 3D objects: the kit | 113 models, written in code for this project | no |
| 3D objects: new ones | drawn by the Claude API when the kit has nothing that fits | yes |
| Which objects a stop offers | the Claude API | yes |
| Which object stands at the stop | the reader | yes |
| Room | one library, the same for every article | no |

### Where the objects come from

No model is downloaded or comes from an open-source model library. Every object is put together from simple
shapes (boxes, cylinders, spheres, cones). The open-source part is [three.js](https://threejs.org), the
library that draws them in the browser.

There are three sets:

- **The kit (113 objects), used in Explore.** General things that can stand for many ideas, such as a crown,
  a heart or a telescope. Every object has an entry in `js/catalog.js` with its name, a short description of
  what it can stand for (the crown: "kings, queens, empires, government, power, royalty") and keywords. See
  them all at `/gallery.html`. To add one, add an entry there and a model in `js/objects.js`.
- **Drawn objects, used in Explore.** Claude draws these when nothing in the kit fits, for example an octopus.
  A drawing is a list of shapes with sizes, places and colours, never code; `js/drawn.js` checks it and
  `js/objects.js` builds it. Each one is saved, so the next article that needs an octopus gets it at once.
- **The study objects (35), used only for Chasse-galerie**, in Experiment and the study. They were designed
  one by one for that text, 5 for each of its 7 stops, so the app does not ask Claude there (see "Study
  objects" below).

### What Claude does

Claude, called through the Anthropic API, has two jobs in the app.

**1. Matching meaning to objects** (`lib/palace-ai.js`). For each chunk, Claude

1. finds the most memorable concrete details in the text;
2. names the ideal object for each one, as if there were no kit ("Octopus");
3. looks for it among the descriptions of the kit and of the objects drawn before;
4. asks for a drawing if nothing really fits: at most 2 per chunk and 8 per article;
5. leaves the detail out if that does not work either. A stop may offer 3 objects instead of 5, because an
   object that does not fit is worse than none.

It also writes a short "hook" that ties each object to its detail. For example, in the article on jazz:

> **Piano:** "Classical players follow the score; jazz players never play a tune twice alike."

**2. Drawing the missing objects** (`api/draw.js`, `lib/draw-ai.js`). This happens in the background, the
first stops first, so the reader can start at once. One drawing takes about 10 to 15 seconds. Until it is
ready, or if it fails, an object from the kit stands in where Claude found a fair one. Nothing is drawn for a
stop where the reader has already chosen.

Claude does **not**:

- split the article into chunks;
- choose the room;
- make the final choice, which is the reader's.

Without an API key, or if Claude cannot be reached, a simple keyword matcher (`js/mapper.js`) picks the
objects instead.

### Step by step

1. **Get the article.** The text is fetched from the Wikipedia API (`js/wiki.js`). `extension/` is a Chrome
   content script that adds an “Open in Mind Palace” button on Wikipedia pages.
2. **Split it into chunks.** The text is cut at Wikipedia's own section headings. Sections that are not
   content (References, See also…) are dropped, short ones are merged with their neighbour, and there are at
   most 8 chunks, one per stop. Long sections are shortened to their first sentences, with the full text one
   click away. (The study article is never shortened: its long sections are split between paragraphs.)
3. **Claude shortlists objects.** The server (`api/suggest.js`, `lib/palace-ai.js`, model `claude-opus-5-5`)
   sends the chunks as the reader sees them, so every object stands for something on the page. They go out
   three at a time in parallel requests, which takes about 20 seconds for a whole article. The API key stays
   on the server. Missing objects are then drawn in the background.
4. **The reader builds.** At each stop the objects float in the order of the text, clockwise from the top.
   Pointing at one shows its hook and lights up the sentence it stands for (`js/anchors.js` matches the two
   by shared words). Clicking it sets it down. The reader can also pick any other object from the kit, and
   each object is used only once per room.
5. **The reader revisits.** The stops run clockwise from the left of the entrance, in the order of the
   article, joined by a dotted path (`js/room.js`). The reader can take a guided tour, walk freely, or
   (outside the study) do a self-recall test. Clicking an object opens its text, which fades out when the
   reader walks away from it; only another click opens a text again. (In the study it stays open.)

The room never changes on purpose: in a neutral place, the objects are the only thing in the room that
depends on the article.

### Study objects

The 35 models are in `js/study-objects.js`, their names in `STUDY_OBJECTS` in `js/catalog.js`. Three rules
keep them fair to the comparison with ordinary reading:

- **Objects only.** Nothing is written on them: no words, numbers or dates. Their names say what the object
  is ("Clapperboard"), not what the text says, and there is no hook sentence. An object can remind the reader
  of the text but cannot show it to them again.
- **They follow the text in order.** In `data/palaces/chasse-galerie.json` every object has
  `sentences: [first, last]`, a run of sentences counted from 1. The five runs of a stop cover all of its
  text with no gaps, so no sentence is singled out as more important than another.
- **Fixed places.** Around a stop the objects do not turn or travel. (This holds for every palace.)

They are not part of the kit: Claude and the "all objects" list never offer them. See them at
`/gallery.html?set=study` (add `&focus=<id>` for one by itself). The practice round follows the same rules
with kit objects.

### Where drawings are saved

- **On your computer:** one file per object in `data/drawn/`. Look through them now and then at
  `/gallery.html?set=drawn`, delete any that came out badly (it is drawn again when needed) and commit the
  rest: the deployed site then starts with them.
- **On the deployed site:** in the MongoDB collection `drawn_objects`, next to the study's collections but
  separate from them. Without `MONGODB_URI` the site still draws, but forgets the drawings.

A palace file (*Export*) carries the drawings it uses, so it opens anywhere. A new article costs very roughly
$0.40 in API credit, mostly for the drawings, and less as more objects can be reused.

## Ready-made articles

The palaces in `data/palaces/` were built ahead of time: their chunks and object suggestions are
fixed, so they open at once and Claude is not called.

The site offers **Chasse-galerie** only, the article of the user study, with its hand-made objects. It is the
one palace listed in `data/palaces/index.json`, and the one Experiment opens (set in `data/study.json`).

Nine more are kept in the project but not shown: Black hole, Great Wall of China, Honey bee, Jazz, Leonardo
da Vinci, Photosynthesis, Roman Empire, Solar System, Volcano. `.vercelignore` keeps their files off the
site. To look at one, sign in to Explore and use *Open a palace file*. (For these Claude read the
full sections, so an object's sentence may be missing from the short version; then *Read the full section*
lights up instead.) To put one on the site (at `/?article=…`), add its file
name to `READY` in `scripts/build-palace.mjs`, run `npm run build-palace -- --index`, and add a
`!data/palaces/<file>` line to `.vercelignore`.

To build another (uses `ANTHROPIC_API_KEY`, one Claude call):

```bash
npm run build-palace -- "Octopus" --explore
```

`--explore` chunks the article the way the live app does (long sections trimmed, full text one click
away). Without it the text is kept complete, which is what the study article uses. An existing file is
not replaced unless you pass `--force`; never do that to the study article once the study has started.


## Study session mode (`/?study`)

**How the study is run now.** The research team assigns people to the two groups by hand and sends each
group its own Qualtrics survey. The survey holds all the questions (familiarity, memory quiz, follow-up,
and the retake two days later). The standard-article group reads inside its survey. The Mind Palace group's
survey sends them to this site for the reading, and the site sends them back to the survey afterwards.

So the site is set up for one thing: **the Mind Palace reading session.** In `data/study.json`:

- `"conditions": ["palace"]`: everyone who signs in gets the Mind Palace.
- `"quiz": false`: the site asks no questions.
- `"afterReadingUrl": ""`: no link back. The survey opens the site in a new tab, so the closed screen
  just tells people to switch back to the survey tab. (Put an `https://` address here and the closed screen
  gets an *Open the survey* button; that reopens the survey rather than returning to the open one.)

The study has its own address, `/?study`; the start page does not link to it. (While the study was running,
every address of the deployed site opened the study. Now the plain address opens Experiment, so a survey that
sends people here must link to `/?study`.) Experiment shows the study's article, so do not give the plain
address to people who still have to take part.

What a participant goes through:

1. **Sign-in:** name, email and age, all required. The page asks for the same email address as in the
   survey, because that is how a session here is matched to the survey answers.
2. **Instructions:** two cards on what a mind palace is (a part of the text → an object you choose → a
   stop in the room), then a **practice round**: a two-stop text about pencils (`data/practice.json`, not
   from the study) in the real room. A small card in the corner asks them to read, point at a floating
   object, place one, do the second stop, and click an object to reread, and moves on by itself when they
   have done each thing. It is not timed and nothing in it is recorded. They can skip it or repeat it.
3. **Timed reading:** the countdown (15 min, from `data/study.json`) starts when they press *Start
   reading*, before any object is placed, so building the palace counts as reading time. It shows in the
   top bar and turns red in the last minute.
4. **Closed:** when time runs out, or they press *I'm done*, the room is taken off the page and stays
   closed. The screen tells them to switch back to the survey tab and continue there.

**The earlier design is still in the code** and comes back with two settings: `"conditions": ["palace",
"article"]` makes the site assign people itself, balanced between the Mind Palace and a plain article page
with highlighting; `"quiz": true` puts the memory quiz (`lib/study-quiz.js`, with `quizMinutes` and
`retakeAfterHours`) on the site after the reading. The notes below about the quiz, the retake and the
article page apply only then.

### With a database (participants on their own computers)

Set `MONGODB_URI` and `STUDY_ADMIN_KEY` (see `.env.example`) and `/?study` becomes a link you can send out:

- **The server assigns the condition**, balanced between Mind Palace and standard article (whichever has
  fewer people so far; a coin flip when level), and numbers participants P01, P02, …
- **The server keeps the clock.** A reload, another computer or a changed system clock cannot add time.
- **One email address, one session.** Signing in again with the same address, on any computer, continues
  that session with the clock still running, or shows the closed screen if it is over.
- **The link asks who is there, every time.** A finished session is not remembered by the browser, so the
  next person on the same computer gets the sign-in page, and only the same email address leads back to
  that session. The exception is a session in the middle of reading or of a quiz: a reload continues it at
  once, so no time is lost.
- **Progress is saved as they go** (about 1.5 s after each action, and when the page is closed), so a
  crash loses almost nothing. If nobody presses *I'm done* and the page is closed, the session counts as
  timed out once the 15 minutes have passed.
- **`/?study=admin`** (asks for `STUDY_ADMIN_KEY`) lists everyone with their status, and downloads all
  sessions as JSON, the summary table as CSV, or one session. *Delete* removes a session, for example your
  own test runs, and lets that address take part again.
- **The quiz is kept on the server.** The questions (`lib/study-quiz.js`) are only sent once that
  participant's reading has closed, the quiz clock is the server's, and the expected answers never go to a
  participant. A reload or another computer continues the quiz with the answers typed so far.
- **Grading:** the researcher page shows who has finished the quiz and the retake, and lists the expected
  answers. The CSV has one column per question and round (`q1`…, `retake_q1`…); the JSON puts each answer
  next to the question and the expected answer. It also records how long each round took, how long after
  the reading the quiz began, and how many hours after the quiz the retake began.
- **Forms after each round:** set `afterReadingUrl` in `data/study.json` to a form (an `https://` link),
  for example the follow-up questions, and the screen after the first quiz shows a *Continue to the
  questions* button. `afterRetakeUrl` does the same after the retake, for the second-session question.
- **Pulling the data to your computer:** `npm run pull-study` copies everything from the database into
  `study-data/` (git-ignored): `participants.csv` (one row per participant, with reading time, time per
  stop, quiz and retake times and every answer), `answers.csv` (one row per answer next to the question
  and the expected answer, for grading) and `sessions/P01.json` (the full record with the event log).
  `npm run pull-study -- --watch` keeps running and pulls again whenever someone signs in, finishes
  reading or hands in a quiz. It only reads; it uses `MONGODB_URI` from `.env`. Times are in UTC.
- **Nobody is reminded automatically.** The closed screen tells participants when to come back; send them
  the link again after two days. The researcher page shows whose retake is open and not yet started.

Setup: create a free cluster at MongoDB Atlas, add a database user, allow network access from anywhere
(Vercel's addresses change), and copy the connection string into `MONGODB_URI`. Data goes to the
`sessions` collection of the `mind_palace` database, one document per participant. Code: `api/study.js`,
`lib/study-api.js`, `lib/study-db.js`.

Things to know: the sign-in is not a real login (anyone who knows a participant's email address can open
that participant's session, though not their name or age), and the endpoint has no rate limit.

### Without a database (`/?study=local`, or when `MONGODB_URI` is not set)

A researcher sets the session up on their own computer: participant ID, condition (or random), article and
reading time. The participant then signs in, reads and takes the quiz as above. The log, with the quiz
answers, stays in that browser; download it under *Researcher* on the closed screen, or all of them from the
setup screen. The closed screen stays up after a reload until the researcher presses *New session*. The quiz
questions come from the local server (`npm run dev`); on a server that has a database, a `?study=local`
session ends without the quiz. There is no retake in this mode.

What keeps the two conditions comparable:

- **Same text.** Both conditions are built from the same pre-built palace file
  (`data/palaces/chasse-galerie.json`). The control page shows exactly the palace's text (no images in
  either condition). All 8 quiz answers are present.
- **Same suggestions and room for everyone.** Nothing is generated per participant. The palace file
  holds five hand-made objects for each stop (see "Study objects" above). Don't run `npm run build-palace -- "Chasse-galerie"` on it: that would
  replace them with Claude's picks from the kit. Don't change the file once the study has started.
- **Same quiz, no extra practice.** Both conditions get the same memory quiz after the reading. The
  palace's own self-recall test is hidden in study mode (it would be extra retrieval practice the control
  group doesn't get), and there are no outbound links.
- **Control condition:** a plain Wikipedia-style page. Participants highlight by selecting text and click
  a highlight to remove it, as in the proposal.

Each log contains timestamped events (stop views, object choices with the suggestion's rank or “full
list” and whether it was picked in the room or by name, rereads, tour/walk, highlights), the final objects, seconds per stop and how the session ended. A
reload mid-session resumes with the original start time.

Logs hold the participant's name, email and age (`person`), so treat the database and any downloaded
files as personal data: keep them out of the repo and share them only within the team.

The familiarity rating and the follow-up questions stay outside the app (e.g. a form). Don't change the
questions in `lib/study-quiz.js` once the study has started.

## Sign-in for Explore

Asking Claude about a new article spends API credit, so the server only does it for someone who signed in.
There is one shared account, set with two environment variables:

- `EXPLORE_USER` and `EXPLORE_PASSWORD`, in `.env` on your own computer and in the Vercel project's
  settings for the site. This repository is public, so never write them in a file that is committed.
- The deployed site says that Explore is not set up until both of them are set. Without `ANTHROPIC_API_KEY`
  signing in works, but objects are only matched by keywords. On your own computer Explore is open when they
  are not set.

The check happens on the server (`lib/access.js`, `api/login.js`, `api/suggest.js`): hiding the form in the
browser would not protect the key. A sign-in lasts 7 days. Changing the password signs everybody out.

There is no limit on how many palaces a signed-in person can build. Set a monthly spend limit in the
Anthropic Console as a backstop.

## Deploy (Vercel)

The repo deploys as-is: static files plus the functions in `api/`. Set these in the Vercel project's
environment variables, then redeploy (a change only reaches new deployments):

| Variable | For |
|---|---|
| `ANTHROPIC_API_KEY`, `EXPLORE_USER`, `EXPLORE_PASSWORD` | Explore |
| `MONGODB_URI`, `STUDY_ADMIN_KEY` | the study |

`vercel.json` makes sure the study function can read `data/`, and redirects requests for `lib/` and
`scripts/` so the quiz questions cannot be opened as a file. After deploying, check that
`https://<project>.vercel.app/lib/study-quiz.js` does not show them.

Article text from Wikipedia under CC BY-SA 4.0.

---
## User Study
To assess our interface's ability to aid immediate recall and long-term retention, we conducted a user study comparing two conditions:  
Wikipedia Mind Palace (n=9) vs. Standard Wikipedia Article (n=11).

The full user study design and links to the user study surveys can be found here: `user_study/user_study_design.pdf`  

Resulting data is in `user_study/Data` and analysis in `user_study/wiki_mind_palace.ipynb`
