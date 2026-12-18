// The objects Claude has drawn so far, so that later articles can use them again.
//   data/drawn/<id>.json   part of the project. On your own computer new drawings are saved
//                          here; commit them and the deployed site starts with them too.
//   MongoDB `drawn_objects` only on the deployed site, which cannot write files. It is a
//                          collection of its own: study sessions are never touched.
// Without a database the deployed site still draws, but forgets the drawings.
import fs from 'node:fs/promises';
import path from 'node:path';
import { checkDrawing } from '../js/drawn.js';
import { DEPLOYED } from './access.js';
import { collections, dbConfigured } from './study-db.js';

const DIR = path.join(process.cwd(), 'data', 'drawn');
const useDb = () => DEPLOYED && dbConfigured();

/** All saved drawings by id. A store that cannot be read counts as empty. */
export async function savedObjects() {
  const found = new Map();
  const add = (raw) => { const d = checkDrawing(raw); if (d) found.set(d.id, d); };
  if (useDb()) {
    try {
      const { drawn } = await collections();
      (await drawn.find({}, { projection: { _id: 0 } }).sort({ savedAt: -1 }).limit(400).toArray()).forEach(add);
    } catch (err) { console.error('object store (database):', err?.message); }
  }
  const files = (await fs.readdir(DIR).catch(() => [])).filter((f) => f.endsWith('.json'));
  await Promise.all(files.map(async (f) => {
    try { add(JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8'))); } catch { /* not a drawing */ }
  }));
  return found;
}

/** Save a new drawing. One that is already there stays as it is. Never throws. */
export async function saveObject(d) {
  try {
    if (useDb()) {
      const { drawn } = await collections();
      await drawn.updateOne({ _id: d.id }, { $setOnInsert: { ...d, savedAt: new Date() } }, { upsert: true });
    } else if (!DEPLOYED) {
      await fs.mkdir(DIR, { recursive: true });
      await fs.writeFile(path.join(DIR, `${d.id}.json`), `${JSON.stringify(d)}\n`, { flag: 'wx' });
    }
  } catch (err) {
    if (err?.code !== 'EEXIST') console.error('object store (save):', err?.message);
  }
}
