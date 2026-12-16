# Wikipedia Mind Palace

CS 1377 final project by Jasmine Liu, Steven Ding and Mateo Campoverde-Fordon.

The app turns a Wikipedia article into a 3D room. Each chunk of the article becomes a stop along a path,
and the reader picks the object that will hold it. Claude suggests the room's theme and 3–5 objects per
stop, and the reader still makes the final choice.

## Run it

```bash
npm install
npm run dev            # http://localhost:8000
```

To turn on Claude suggestions, copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. Without a key
everything still works: the app shows a notice and falls back to the offline keyword matcher. Claude is
only used when the app runs on your own computer; the deployed site never calls it (see "Where Claude
runs"). three.js loads from jsDelivr, so the browser needs internet access.

On the deployed site only the Study session exists (see "Study session mode"). When you run the app
yourself it has three modes, switched at the top of the start page:

- **Demo** (`/`): the nine ready-made palaces (see below). No sign-in, no Claude, no cost.
- **Explore** (`/?explore`): the full app. Any Wikipedia article, with Claude suggesting the setting and
  objects. Only on your own computer (`npm run dev`); the deployed site has no Explore tab.
- **Study session** (`/?study`): the timed version for the user study. Sign-in with name, email and age,
  a fixed article, a countdown and the memory quiz. With a MongoDB database,
  participants can do this on their own computers and the data is collected in one place.

| URL | What it opens |
|---|---|
| `/` | Demo mode: the ready-made palaces |
| `/?explore` | Explore mode (local only): search any article |
| `/?article=Roman%20Empire` | open that article: the ready-made palace if there is one, otherwise built live (local only) |
| `/?sample` | the ready-made Honey bee palace |
| `/?study` | **Study session mode** (see below): what participants open |
| `/?study=admin` | the research team's page: everyone who signed in, downloads |
| `/?study=local` | a study session kept in this browser only (no database) |
| `/gallery.html` | all 113 objects in the kit, for checking models (`?set=study` for the study objects) |

## How a palace is made

1. **Article:** the text is fetched from the Wikipedia API (`js/wiki.js`). `extension/` is a Chrome
   content script that adds an “Open in Mind Palace” button on Wikipedia pages.
2. **Chunks:** non-content sections (References, See also…) are dropped and the text is split into at most
   8 stops. Normal mode trims long sections, with the full text one click away. *Complete* mode, used in
   the study, never trims: long sections are split by paragraph, so every sentence is kept.
3. **Claude:** `api/suggest.js` sends the chunks to Claude (`lib/palace-ai.js`, model `claude-opus-5-5`)
   with the object catalog. Claude returns one theme and 5 objects per chunk, each with a one-line
   “hook” tied to a detail in the text. Structured output limits Claude to object ids that exist. The
   API key stays on the server.
4. **Reader picks, in 3D:** the suggested objects float on a ring around the stop, slowly circling
   (`js/room.js`). Pointing at one opens its hook, shows a faint full-size preview on the stop and lights
   up the sentence it stands for in the text (`js/anchors.js` matches hook to sentence). Clicking it sends
   it down to the stop, where it grows to its real size. The panel lists the same objects by name (for
   keyboards and phones) and can open the full kit. Each object is used only once per room.
5. **Palace:** one of three buildings (`js/settings.js`), each with its own architecture, landmark and
   route. `js/room.js` adds the numbered stops, the dotted path and the camera. The reader can take a guided
   tour, walk freely, or (outside the study) do a self-recall test.

| Setting | For | Landmark | Route through the stops |
|---|---|---|---|
| **Observatory** | cosmology, physics, maths, science and technology | the great telescope aimed through the dome slit at the moon | a ring around the telescope |
| **Grand Library** | literature, legends, biography, philosophy, religion | the tall arched window | a U past the book alcoves |
| **Museum Gallery** | history, art, culture, geography, nature, society | the statue under the pediment | a weave from wall to wall |

Claude picks the setting from the article. The reader can change it from the top bar, and placed objects
move with it. To add a setting, write one builder function in `js/settings.js` and one entry in `THEMES`
in `js/catalog.js`.

Study setting: the study runs in the Grand Library, on purpose. A room that shows the article's own
scenery would be a second thing that differs from ordinary reading, next to the objects, so the place is
kept neutral. A setting built from the story does exist: the Timber Camp (`camp` in `js/settings.js`, listed
under `STUDY_THEMES` in `js/catalog.js`), a camp by the frozen Gatineau River on New Year's Eve with the
stops on both banks. It is not used in the study and is not offered for other articles; a palace file with
`"theme": "camp"` opens it, which is how to show it in a demo.

Object kit: `js/catalog.js` holds names, descriptions (what Claude reads) and keywords (for the fallback).
`js/objects.js` builds the 3D models from primitives, so no asset files are needed. To add an object, add
one line to each file.

Study objects: the study article does not use the kit. Each of its 7 stops offers 5 objects that were
designed for that part of the text. Their models are in `js/study-objects.js` and their names in
`STUDY_OBJECTS` in `js/catalog.js`. Three rules keep them fair to the comparison with ordinary reading:

- **Objects only.** Nothing is written on them: no words, numbers or dates. Their names say what the object
  is ("Clapperboard"), not what the text says, and there is no hook sentence. An object can remind the reader
  of the text but cannot show it to them again.
- **They follow the text in order.** In `data/palaces/chasse-galerie.json` every object has
  `sentences: [first, last]`, a run of sentences counted from 1. The five runs of a stop cover all of its
  text with no gaps, so no sentence is singled out as more important than another.
- **Fixed places.** Around a stop the objects do not turn or travel: the first one is at the top, the others
  follow clockwise. (This holds for every palace, not only the study.)

They are not part of the kit: Demo, Explore, Claude and the "all objects" list never offer them. See them at
`/gallery.html?set=study` (add `&focus=<id>` for one by itself). The practice round follows the same rules
with kit objects.

## Ready-made articles

The articles in `data/palaces/` were built ahead of time: their chunks, setting and object suggestions
are fixed, so they open at once and Claude is not called. They are listed in `data/palaces/index.json`
and shown as buttons on the landing page. Typing one of their titles, following a link to one, or
arriving from the extension opens the ready-made palace too. Any other article is built live with Claude.

Currently: Black hole, Great Wall of China, Honey bee, Jazz, Leonardo da Vinci, Photosynthesis, Roman
Empire, Solar System, Volcano.

The study's article (Chasse-galerie) has a pre-built palace too, but it is left out of this list on
purpose, so participants cannot read it in the Demo before or between their sessions. The build script
skips every article named in `data/study.json` when it writes the index; the study loads its file directly.

To add one (uses `ANTHROPIC_API_KEY`, one Claude call, and updates the index):

```bash
npm run build-palace -- "Octopus" --explore
```

`--explore` chunks the article the way the live app does (long sections trimmed, full text one click
away). Without it the text is kept complete, which is what the study article uses. An existing file is
not replaced unless you pass `--force`; never do that to the study article once the study has started.
To remove an article, delete its file and run `npm run build-palace -- --index`.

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

And **the deployed site is the study only**: every address opens the study sign-in, and there is no start
page, Demo or Explore (they are still there when you run the app yourself).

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
- **Same suggestions and setting for everyone.** Nothing is generated per participant. The palace file
  holds five hand-made objects for each stop (see "Study objects" above) and is set to the Grand Library
  (see "Study setting" above). Don't run `npm run build-palace -- "Chasse-galerie"` on it: that would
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

## Where Claude runs

Asking Claude about a new article spends API credit, and the site has no sign-in for it. So Claude is
only used where you run the app yourself:

- **On your own computer** (`npm run dev` with `ANTHROPIC_API_KEY` in `.env`): Explore mode asks Claude
  for the setting and objects of any article. Without a key it matches them by keywords instead.
- **On the deployed site**: Claude is switched off, whether or not a key is set there: `api/suggest.js`
  refuses every request when it runs on Vercel. The deployed site is the study only, which uses a palace
  that was built ahead of time, so nothing is missing.

To add a ready-made article, build it locally with `npm run build-palace` and push the new file.

## Deploy (Vercel)

The repo deploys as-is: static files plus the `api/suggest.js` and `api/study.js` functions. For the
study, set `MONGODB_URI` and `STUDY_ADMIN_KEY` in the Vercel project's environment variables. Do not add
`ANTHROPIC_API_KEY` there: the deployed site never uses it.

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
