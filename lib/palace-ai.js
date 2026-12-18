// Object suggestions from Claude (proposal step 3). Runs on the server only:
// the API key must never reach the browser. Used by api/suggest.js (Vercel),
// server.mjs (local dev) and scripts/build-palace.mjs (pre-built study palaces).
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { OBJECTS } from '../js/catalog.js';
import { drawnId, kitByName, slug } from '../js/drawn.js';
import { suggestObjects, explain } from '../js/mapper.js';

// Haiku costs a small fraction of what Opus does, for suggestions and for drawings alike.
export const MODEL = process.env.MIND_PALACE_MODEL || 'claude-haiku-5-5';

const OBJECT_IDS = OBJECTS.map((o) => o.id);
const MAX_CHUNKS = 12;
// Claude reads the whole text of a stop, as the reader does. Stops of the longest articles
// have about 15,000 characters; this cap only guards the endpoint against huge requests.
const MAX_CHARS_PER_CHUNK = 40000;

// At most this many new objects are drawn for one article, to limit waiting and cost.
const MAX_DRAW_PER_CHUNK = 2;
const MAX_DRAW = 8;
const CHUNKS_PER_REQUEST = 1; // all at the same time, so the reader waits for one chunk's worth

const Suggestions = z.object({
  chunks: z.array(z.object({
    index: z.number().int(),
    suggestions: z.array(z.object({
      ideal: z.string(),
      source: z.enum(['catalog', 'draw']),
      object_id: z.string(),
      look: z.string(),
      hook: z.string(),
      quote: z.string(),
    })),
  })),
});

const SYSTEM = `You help readers build a memory palace for a Wikipedia article.

The article has been split into chunks. Each chunk will sit at one stop along a path in a small 3D room, and the reader will choose ONE object to stand at that stop. Looking at the object later should bring back what that chunk said. You shortlist the objects the reader chooses from.

There is a catalog of ready-made objects, and a modeller who can draw new ones from simple shapes. For every chunk, work in this order:

1. Find the 5 most memorable concrete details in the chunk: a thing, an animal, a place, an event, an image. Read the chunk to its end and take the details from all over it: its beginning, middle and end, not mainly its opening paragraphs.
2. For each detail, name the one physical object that would bring it back best, as if there were no catalog. This is "ideal": a short, plain, general name of at most 3 words that other articles could use too, such as "Octopus" or "Suspension bridge".
3. Then look in the catalog, where it may have another name (a balance is Scales of justice). If an object there is that thing, or a symbol of the detail that people would understand without an explanation (a crown for a king, an hourglass for time running out), use it: source "catalog", its id in object_id, look "".
4. If nothing in the catalog really fits, and the ideal object has a shape people would recognise, ask for a drawing: source "draw". In look, describe in one sentence its shape, colours and telling features. In object_id, give the id of a catalog object that can fairly stand in until the drawing is ready, or "" if there is none. Ask for at most ${MAX_DRAW_PER_CHUNK} drawings per chunk, for the details that matter most. Do not ask for text, diagrams, maps, abstract ideas or portraits of real people.
5. If neither works, leave the detail out, or take another detail. Never force a link: a cat for "red dwarf stars are common" or a lab bench for "methane stays frozen" is worse than nothing. Test every link: someone who sees the object and reads the hook should think "of course". Sharing one word or a vague mood with the text is not enough.

Give 3 to 5 suggestions per chunk, best first; 5 when there are 5 good ones. You get only some of the article's chunks; others choose for the rest at the same time. So tie every object to what is special about its own chunk, not to the article's topic in general, and use each object only once. The options within a chunk must differ from each other, so that the reader has a real choice.

For each suggestion write a "hook": one sentence of at most 15 words that links the object to its detail, for example "The lumberjacks paddle their canoe through the night sky." Do not start the hook with the object's name; the interface already shows it. Hooks must be accurate to the chunk's text; never add facts that are not in it.

Also give a "quote": the first 8 words of the sentence in the chunk that the detail comes from, copied exactly, letter for letter. The interface lights up that sentence when the reader points at the object.

Catalog (id — name: what it can stand for):
${OBJECTS.map((o) => `${o.id} — ${o.name}: ${o.desc}`).join('\n')}`;

export class InputError extends Error {
  constructor(message) { super(message); this.status = 400; }
}

/** Check and normalise the request body: { title, chunks: [{ heading, text }] }. */
export function readInput(body) {
  const title = String(body?.title ?? '').trim().slice(0, 300);
  const chunks = Array.isArray(body?.chunks) ? body.chunks : null;
  if (!title || !chunks?.length) throw new InputError('Expected { title, chunks: [{ heading, text }] }.');
  if (chunks.length > MAX_CHUNKS) throw new InputError(`At most ${MAX_CHUNKS} chunks.`);
  return {
    title,
    chunks: chunks.map((c) => ({
      heading: String(c?.heading ?? '').slice(0, 300),
      text: String(c?.text ?? '').slice(0, MAX_CHARS_PER_CHUNK),
    })),
  };
}

/**
 * Turn Claude's answer into the list for each stop. Ids that do not exist and repeats
 * within a stop are dropped. A wish for something that exists already becomes a normal
 * suggestion, and two wishes for nearly the same thing ("Ringed planet", "Ringed giant
 * planet") become one drawing. The same object may be offered at two stops: once the reader
 * has used it, the page no longer offers it at the other.
 */
export function shortlist(out, chunks, saved = new Map()) {
  const known = (id) => OBJECT_IDS.includes(id) || saved.has(id);
  const words = (name) => slug(name).split('-');
  const within = (a, b) => words(a).every((w) => words(b).includes(w));
  const wishes = []; // one { name, look } per object to draw
  return chunks.map((chunk, i) => {
    const list = [];
    const ids = new Set();
    const add = (s) => { if (!ids.has(s.id)) { ids.add(s.id); list.push(s); } };
    for (const s of out.chunks.find((c) => c.index === i)?.suggestions ?? []) {
      if (list.length >= 5) break;
      const why = tidy(s.hook);
      const quote = (s.quote || '').trim().slice(0, 200);
      const name = s.ideal.trim().slice(0, 40);
      if (s.source === 'catalog' || !slug(name)) {
        if (known(s.object_id)) add({ id: s.object_id, why, quote });
        continue;
      }
      const standIn = known(s.object_id) ? s.object_id : null;
      const inKit = kitByName(name)?.id ?? (standIn && within(name, nameOf(standIn, saved)) ? standIn : null);
      const exists = inKit ?? (saved.has(drawnId(name)) ? drawnId(name) : null);
      if (exists) { add({ id: exists, why, quote }); continue; }
      let wish = wishes.find((w) => within(w.name, name) || within(name, w.name));
      const here = list.filter((x) => x.draw);
      if (here.some((x) => x.draw === wish)) continue;
      if (!wish && wishes.length < MAX_DRAW && here.length < MAX_DRAW_PER_CHUNK) {
        wish = { name: name[0].toUpperCase() + name.slice(1), look: s.look.trim().slice(0, 400) };
        wishes.push(wish);
      }
      if (wish) {
        list.push({ id: ids.has(standIn) ? null : standIn, why, quote, draw: wish });
        if (standIn) ids.add(standIn);
      } else if (standIn) add({ id: standIn, why, quote });
    }
    if (!list.length) {
      const local = { heading: chunk.heading, parts: [{ heading: chunk.heading, full: chunk.text }] };
      const [m] = suggestObjects(local);
      list.push({ id: m.id, why: `matches: ${explain(m)}` });
    }
    return { suggestions: list };
  });
}
// now and then a hook runs on into other versions of itself (…club.','The club…) or ends in a
// stray quotation mark: keep the first version, cleanly
const tidy = (hook) => {
  const h = hook.trim().split(/['"]\s*,\s*['"]/)[0].trim();
  const odd = (h.match(/"/g) || []).length % 2;
  return h.replace(odd ? /([.!?])['",]+$/ : /([.!?])[',]+$/, '$1').slice(0, 200);
};
const nameOf = (id, saved) => (saved.get(id) ?? OBJECTS.find((o) => o.id === id)).name;

/**
 * Ask Claude for 3–5 object suggestions per chunk. `saved` are the objects drawn for
 * earlier articles (lib/object-store.js), offered next to the kit.
 * Returns { chunks: [{ suggestions: [{ id, why, quote, draw? }] }], objects, source, model }.
 * With `draw: { name, look }` the fitting object still has to be drawn (api/draw.js); `id`
 * is then what stands in for it, or null. `objects` are the saved drawings that were used.
 */
export async function suggestWithClaude({ title, chunks }, { saved = new Map(), client = new Anthropic() } = {}) {
  const drawnBefore = saved.size
    ? `The catalog also has these objects, drawn for earlier articles:\n${[...saved.values()].map((o) => `${o.id} — ${o.name}: ${o.desc}`).join('\n')}\n\n`
    : '';
  // the reader waits for the slowest request instead of for the whole article
  const groups = [];
  for (let i = 0; i < chunks.length; i += CHUNKS_PER_REQUEST) groups.push([...chunks.keys()].slice(i, i + CHUNKS_PER_REQUEST));
  const settled = await Promise.allSettled(groups.map((group) => {
    const texts = group.map((i) => `<chunk index="${i}" heading="${chunks[i].heading.replace(/"/g, "'")}">\n${chunks[i].text}\n</chunk>`);
    return askClaude(`${drawnBefore}Article: ${title}\nAll its chunks: ${chunks.map((c) => c.heading).join(' | ')}\n\n${texts.join('\n\n')}`, client);
  }));

  // if one group fails, its stops get keyword suggestions and the others keep theirs
  const answers = settled.filter((s) => s.status === 'fulfilled').map((s) => s.value);
  if (!answers.length) throw settled[0].reason;
  for (const s of settled) if (s.status === 'rejected') console.error('suggestions for some stops failed:', s.reason?.message);

  const result = shortlist({ chunks: answers.flatMap((a) => a.out.chunks) }, chunks, saved);
  const tokens = (kind) => answers.reduce((n, a) => n + a.usage[kind], 0);
  return {
    chunks: result,
    objects: [...new Set(result.flatMap((c) => c.suggestions.map((s) => s.id)))].filter((id) => saved.has(id)).map((id) => saved.get(id)),
    source: 'claude',
    model: answers[0].model,
    usage: { input_tokens: tokens('input_tokens'), output_tokens: tokens('output_tokens') },
  };
}

async function askClaude(content, client) {
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { format: betaZodOutputFormat(Suggestions), effort: 'medium' },
    system: SYSTEM,
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') throw new Error('Claude declined this article.');
  if (response.stop_reason === 'max_tokens') throw new Error('Claude ran out of output tokens.');
  const out = response.parsed_output;
  if (!out) throw new Error('Claude returned no structured output.');

  return { out, model: response.model, usage: response.usage };
}

/** Map SDK errors to an HTTP status and a message that is safe to show. */
export function describeError(err) {
  if (err instanceof InputError) return { status: 400, error: err.message };
  if (err instanceof Anthropic.AuthenticationError) return { status: 503, error: 'Claude API key is missing or invalid on the server.' };
  if (err instanceof Anthropic.RateLimitError) return { status: 429, error: 'Claude is rate-limited; try again shortly.' };
  if (err instanceof Anthropic.APIError) return { status: 502, error: `Claude API error (${err.status ?? 'network'}).` };
  if (/api key|apiKey|authToken|credentials/i.test(err?.message || '')) return { status: 503, error: 'No Claude API key configured on the server.' };
  return { status: 500, error: err?.message || 'Unknown error' };
}
