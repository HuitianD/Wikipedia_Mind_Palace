// Vercel serverless function: /api/draw
//   GET   → { objects }: the objects drawn so far (gallery.html?set=drawn).
//   POST  Body: { title, name, look, detail } → { object }: a drawing of one object the kit
//         does not have. One that was drawn before is returned at once, without Claude.
// Like api/suggest.js this needs a sign-in, because drawing costs money.
import { describeError } from '../lib/palace-ai.js';
import { drawWithClaude, readDrawInput } from '../lib/draw-ai.js';
import { savedObjects, saveObject } from '../lib/object-store.js';
import { mayUseClaude } from '../lib/access.js';
import { drawnId } from '../js/drawn.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  if (!mayUseClaude(req)) return res.status(401).json({ error: 'Please sign in to use Explore.' });
  try {
    if (req.method === 'GET') return res.status(200).json({ objects: [...(await savedObjects()).values()] });
    const input = readDrawInput(typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body);
    const before = (await savedObjects()).get(drawnId(input.name));
    if (before) return res.status(200).json({ object: before, reused: true });
    const { object, usage } = await drawWithClaude(input);
    await saveObject(object);
    return res.status(200).json({ object, usage });
  } catch (err) {
    const { status, error } = describeError(err);
    if (status >= 500) console.error('draw api:', err?.name, err?.message);
    return res.status(status).json({ error });
  }
}
