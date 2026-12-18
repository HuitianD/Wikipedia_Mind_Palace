// Vercel serverless function: /api/suggest
//   GET   → { explore, claude, signIn, signedIn, deployed }: whether this server offers
//           Explore mode, whether Claude makes the suggestions, whether Explore needs a
//           sign-in and whether this visitor has one.
//   POST  Body: { title, chunks: [{ heading, text }] } → Claude's object suggestions.
//
// Claude costs money, so POST is refused without a sign-in (api/login.js, lib/access.js).
// The deployed site offers Explore once the sign-in is set up there. Without ANTHROPIC_API_KEY
// it matches objects by keywords. The Experiment mode never comes here.
import { readInput, suggestWithClaude, describeError } from '../lib/palace-ai.js';
import { savedObjects } from '../lib/object-store.js';
import { savedSuggestions } from '../lib/suggestion-store.js';
import { DEPLOYED, mayUseClaude, signedIn, signInConfigured, signInRequired } from '../lib/access.js';

const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    return res.status(200).json({
      explore: !DEPLOYED || signInConfigured(),
      claude: hasKey(),
      signIn: signInRequired(),
      signedIn: signedIn(req),
      deployed: DEPLOYED,
    });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  if (!mayUseClaude(req)) return res.status(401).json({ error: 'Please sign in to use Explore.' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
    const input = readInput(body);
    const saved = await savedObjects();
    // prepared suggestions first; Claude is only asked about the stops that have none
    const ready = await savedSuggestions(input, saved);
    const open = input.chunks.filter((_, i) => !ready?.chunks[i]);
    if (!open.length) return res.status(200).json(ready);
    const out = await suggestWithClaude({ title: input.title, chunks: open }, { saved });
    if (ready) {
      const asked = [...out.chunks];
      out.chunks = ready.chunks.map((c) => c ?? asked.shift());
      out.objects = [...new Map([...ready.objects, ...out.objects].map((o) => [o.id, o])).values()];
    }
    return res.status(200).json(out);
  } catch (err) {
    const { status, error } = describeError(err);
    if (status >= 500) console.error('suggest api:', err?.name, err?.message);
    return res.status(status).json({ error });
  }
}
