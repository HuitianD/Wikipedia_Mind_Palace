# Wikipedia Mind Palace

CSCI 1377 final project by Jasmine Liu, Steven Ding and Mateo Campoverde-Fordon.

Wikipedia Mind Palace turns a Wikipedia article into a 3D room. You pick one object for each part of the text,
and the objects help you remember it later.

## Try it online

**https://wikipedia-mind-palace.vercel.app** (nothing to install)

The start page has two modes:

- **Experiment:** the same 15-minute reading session our user study participants had, with one fixed article
  (*Chasse-galerie*). No sign-in, and nothing is recorded.
- **Explore:** build a palace from any Wikipedia article, with Claude suggesting the objects. It asks for a
  user ID and password because it uses our API credit. To try it without them, run the project locally with
  your own API key.

## Tech stack

- **Frontend:** plain HTML, CSS and JavaScript, with [three.js](https://threejs.org) for the 3D room
- **Backend:** Node.js serverless functions on Vercel
- **AI:** Claude API (Claude Haiku 5.5)
- **Database:** MongoDB Atlas, for study sessions and saved 3D objects
- **Article text:** Wikipedia API

## Run it locally

**Requirements:** Node.js 20.19 or newer, a modern browser with WebGL, and an internet connection.

```bash
git clone https://github.com/HuitianD/Wikipedia_Mind_Palace.git
cd Wikipedia_Mind_Palace
npm install
npm run dev
```

Then open http://localhost:8000.

This works without any setup: Experiment is complete, and Explore picks objects by simple keyword matching.
For the full version, copy the example file and fill in the variables you need:

```bash
cp .env.example .env
```

| Variable | What it turns on |
|---|---|
| `ANTHROPIC_API_KEY` | Claude's object suggestions and newly drawn objects in Explore. **This is the only one you need for the full Explore mode.** |
| `EXPLORE_USER`, `EXPLORE_PASSWORD` | The sign-in for Explore. Optional locally, required on a deployed site. |
| `MONGODB_URI`, `STUDY_ADMIN_KEY` | Saving study sessions to a database, and the researcher page. Only needed to run the study. |

Restart `npm run dev` after changing `.env`.

## User study

We compared Wikipedia Mind Palace (n=9) with the standard Wikipedia article (n=11) on immediate recall and on
recall about two days later. Everything is in [`user_study/`](user_study/):

| What | Where |
|---|---|
| Study design, quiz questions with answers, survey links | [`user_study_design.pdf`](user_study/user_study_design.pdf) |
| Participants' responses | [`Data/`](user_study/Data/) |
| – first session, Mind Palace group | `Data/Wiki MP_December 13, 2026_14.06.csv` |
| – first session, standard article group | `Data/Wiki MP - 2_December 13, 2026_14.07.csv` |
| – follow-up session, both groups | `Data/Wiki MP - follow-up_December 14, 2026_16.32.csv` |
| – cleaned and scored data used in the analysis | `Data/visualization_data.csv` |
| Data analysis and charts (Jupyter notebook) | [`wiki_mind_palace.ipynb`](user_study/wiki_mind_palace.ipynb) |
