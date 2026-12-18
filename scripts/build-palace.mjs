// Offline build script (proposal: "a build script we run offline to turn a
// Wikipedia article into a palace file"). Fetches the article, chunks it, asks
// Claude for the object suggestions once, and writes
// data/palaces/<slug>.json. Everyone who opens that article then gets exactly the
// same chunks and suggestions, with no waiting for Claude.
//
// The files named in READY below are listed in data/palaces/index.json, which the app
// reads: an article listed there opens ready-made (see js/main.js).
//
//   npm run build-palace -- "Chasse-galerie"               study article: complete text, nothing trimmed
//   npm run build-palace -- "Solar System" --explore       ready-made article for Explore mode: long
//                                                          sections trimmed, as when built live
//   npm run build-palace -- "Honey bee" --explore --from data/sample-honey-bee.json
//                                                          use a saved extract instead of fetching
//   npm run build-palace -- "Chasse-galerie" --keywords    no API call; keyword suggestions
//   npm run build-palace -- --index                        only rewrite index.json
// An existing file is never overwritten without --force (the study file must not change
// once the study has started).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchArticle, chunkArticle } from '../js/wiki.js';
import { suggestObjects, explain } from '../js/mapper.js';
import { suggestWithClaude, describeError } from '../lib/palace-ai.js';
import { drawWithClaude } from '../lib/draw-ai.js';
import { savedObjects, saveObject } from '../lib/object-store.js';
import { addDrawing, drawnId, fewAtATime } from '../js/drawn.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const fromAt = args.indexOf('--from');
const from = fromAt >= 0 ? args[fromAt + 1] : null;
const title = args.find((a, i) => !a.startsWith('--') && (fromAt < 0 || i !== fromAt + 1));
const keywordsOnly = args.includes('--keywords');
const explore = args.includes('--explore');
const dir = path.join(root, 'data', 'palaces');

// The palaces the site offers. The other files in data/palaces/ stay in the project but are
// not listed, and .vercelignore keeps them off the site: to add one, change both places.
const READY = ['chasse-galerie.json'];

/** List these palaces so the app knows which articles are ready-made. */
async function writeIndex() {
  const files = (await fs.readdir(dir)).filter((f) => READY.includes(f)).sort();
  const list = [];
  for (const f of files) {
    const p = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
    list.push({ title: p.title, file: `data/palaces/${f}`, stops: p.chunks.length });
  }
  list.sort((a, b) => a.title.localeCompare(b.title));
  await fs.writeFile(path.join(dir, 'index.json'), `${JSON.stringify(list, null, 2)}\n`);
  console.log(`index.json lists ${list.length} ready-made article${list.length === 1 ? '' : 's'}`);
}

if (args.includes('--index')) {
  await writeIndex();
  process.exit(0);
}
if (!title) {
  console.error('Usage: npm run build-palace -- "<Wikipedia title>" [--explore] [--from file.json] [--keywords] [--force]');
  process.exit(1);
}

const slug = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');

const article = from ? JSON.parse(await fs.readFile(path.resolve(root, from), 'utf8')) : await fetchArticle(title);
const out = path.join(dir, `${slug(article.title)}.json`);
if (!args.includes('--force') && await fs.access(out).then(() => true, () => false)) {
  console.error(`${path.relative(root, out)} already exists. Pass --force to replace it (never for the study article once the study has started).`);
  process.exit(1);
}
const chunks = chunkArticle(article.extract, explore ? {} : { complete: true });
console.log(`${article.title}: ${chunks.length} stops (${explore ? 'trimmed for Explore mode' : 'complete text'})`);

let suggestedBy;
let perChunk;
let objects = [];
if (keywordsOnly) {
  suggestedBy = { source: 'keywords', read: 'short', at: new Date().toISOString() };
  const used = new Set();
  perChunk = chunks.map((c) => {
    const s = suggestObjects(c, used);
    used.add(s[0].id);
    return s.map((m) => ({ id: m.id, why: `matches: ${explain(m)}` }));
  });
} else {
  try {
    const saved = await savedObjects();
    const out = await suggestWithClaude({
      title: article.title,
      chunks: chunks.map((c) => ({ heading: c.heading, text: c.parts.map((p) => `${p.heading}\n${p.text}`).join('\n\n') })),
    }, { saved });
    suggestedBy = { source: 'claude', model: out.model, read: 'short', at: new Date().toISOString() };
    perChunk = out.chunks.map((c) => c.suggestions);
    // draw what the kit does not have; where that fails, the stand-in stays
    objects = out.objects;
    await fewAtATime(perChunk.flat().filter((s) => s.draw), 4, async (s) => {
      try {
        let object = saved.get(drawnId(s.draw.name));
        if (!object) {
          ({ object } = await drawWithClaude({ title: article.title, ...s.draw, detail: s.why }));
          await saveObject(object);
        }
        addDrawing(object);
        if (!objects.some((o) => o.id === object.id)) objects.push(object);
        saved.set(object.id, object);
        s.id = object.id;
      } catch (err) { console.error(`not drawn: ${s.draw.name} (${err.message})`); }
      delete s.draw;
    });
    perChunk = perChunk.map((list) => list.filter((s) => s.id));
    console.log(`Claude (${out.model}) suggested the objects`);
    console.log(`tokens: ${out.usage.input_tokens} in / ${out.usage.output_tokens} out`);
  } catch (err) {
    console.error(`Claude call failed: ${describeError(err).error}`);
    console.error('Set ANTHROPIC_API_KEY (e.g. in .env, then run with node --env-file=.env), or pass --keywords.');
    process.exit(1);
  }
}

const palace = {
  format: 'wikipedia-mind-palace',
  version: 2,
  title: article.title,
  url: article.url,
  retrieved: article.retrieved || new Date().toISOString().slice(0, 10),
  license: 'Article text from Wikipedia, CC BY-SA 4.0',
  theme: 'library',
  suggestedBy,
  createdAt: new Date().toISOString(),
  chunks: chunks.map((c, i) => ({ ...c, suggestions: perChunk[i], objectId: null })),
  objects,
  recallSessions: [],
};

await fs.mkdir(dir, { recursive: true });
await fs.writeFile(out, `${JSON.stringify(palace, null, 2)}\n`);
console.log(`wrote ${path.relative(root, out)}`);
await writeIndex();
for (const [i, c] of palace.chunks.entries()) {
  console.log(`  ${i + 1}. ${c.heading}\n     ${c.suggestions.map((s) => `${s.id} (${s.why})`).join('\n     ')}`);
}
