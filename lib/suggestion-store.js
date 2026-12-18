// Object suggestions prepared ahead of time for some articles, so that these articles open
// with a checked set of objects and without asking Claude again.
//   data/suggestions/<slug>.json   { title, model, stops: [[{ id, why, quote }]] }
// Each suggestion belongs to the sentence it quotes. Wikipedia articles change, so a
// suggestion is only used where the live text still has that sentence.
import fs from 'node:fs/promises';
import path from 'node:path';
import { OBJECT_BY_ID } from '../js/catalog.js';
import { slug } from '../js/drawn.js';

const DIR = path.join(process.cwd(), 'data', 'suggestions');
const PER_STOP = 5;
const ENOUGH = 3; // with fewer left, Claude is asked about the stop
const even = (s) => String(s).replace(/\s+/g, ' ');

/**
 * The prepared suggestions for these chunks, or null if the article has none.
 * Returns { chunks: [{ suggestions } | null], objects, source, model }; null marks a stop
 * whose text has changed too much.
 */
export async function savedSuggestions({ title, chunks }, saved) {
  let file;
  try {
    file = JSON.parse(await fs.readFile(path.join(DIR, `${slug(title)}.json`), 'utf8'));
  } catch { return null; }
  if (file.title !== title) return null;
  const all = file.stops.flat().filter((s) => OBJECT_BY_ID[s.id] || saved.has(s.id));
  const found = chunks.map((c) => {
    const text = even(c.text);
    const list = [];
    for (const s of all) {
      if (list.length < PER_STOP && text.includes(even(s.quote)) && !list.some((x) => x.id === s.id)) list.push(s);
    }
    return list.length >= ENOUGH ? { suggestions: list } : null;
  });
  const ids = new Set(found.flatMap((c) => c?.suggestions.map((s) => s.id) ?? []));
  return { chunks: found, objects: [...ids].filter((id) => saved.has(id)).map((id) => saved.get(id)), source: 'claude', model: file.model };
}
