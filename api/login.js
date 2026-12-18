// Vercel serverless function: POST /api/login, the sign-in for Explore mode.
//   { user, password } → sets the sign-in cookie
//   { signOut: true }  → clears it
// See lib/access.js for the environment variables.
import { checkPassword, sessionCookie, clearedCookie, signInConfigured } from '../lib/access.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  let body;
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
  } catch {
    return res.status(400).json({ error: 'Invalid JSON.' });
  }
  if (body.signOut) {
    res.setHeader('Set-Cookie', clearedCookie());
    return res.status(200).json({ ok: true });
  }
  if (!signInConfigured()) return res.status(503).json({ error: 'Sign-in is not set up on this server.' });
  if (!checkPassword(body.user, body.password)) {
    await new Promise((r) => setTimeout(r, 800)); // slows down guessing
    return res.status(401).json({ error: 'Wrong user ID or password.' });
  }
  res.setHeader('Set-Cookie', sessionCookie());
  return res.status(200).json({ ok: true });
}
