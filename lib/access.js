// Sign-in for Explore mode. Explore asks Claude, which costs money, so the server only
// does that for someone who signed in with the team's user name and password:
//   EXPLORE_USER, EXPLORE_PASSWORD   set in .env and in the Vercel project's environment
//                                    variables. This repository is public: never write them here.
// On the deployed site Explore is off until both are set. On your own computer it is open
// without them.
//
// A successful sign-in sets a signed cookie that page scripts cannot read. Nothing is
// stored on the server; changing the password or the API key signs everybody out.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const DEPLOYED = !!process.env.VERCEL; // set by Vercel on every deployment
const COOKIE = 'wmp_explore';
const MAX_AGE = 7 * 24 * 60 * 60; // seconds

export const signInConfigured = () => !!(process.env.EXPLORE_USER && process.env.EXPLORE_PASSWORD);
export const signInRequired = () => DEPLOYED || signInConfigured();

const sha = (s) => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b)); // hashed first, so the lengths always match
const userKey = (s) => String(s ?? '').trim().toLowerCase();

const sign = (body) => createHmac('sha256', sha(JSON.stringify([process.env.EXPLORE_USER, process.env.EXPLORE_PASSWORD, process.env.ANTHROPIC_API_KEY || ''])))
  .update(body).digest('base64url');

export function checkPassword(user, password) {
  if (!signInConfigured()) return false;
  const userOk = same(userKey(user), userKey(process.env.EXPLORE_USER));
  const passwordOk = same(password ?? '', process.env.EXPLORE_PASSWORD);
  return userOk && passwordOk;
}

const cookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${DEPLOYED ? '; Secure' : ''}`;

export function sessionCookie() {
  const expires = String(Date.now() + MAX_AGE * 1000);
  return cookie(`${expires}.${sign(expires)}`, MAX_AGE);
}
export const clearedCookie = () => cookie('', 0);

/** Whether this request carries a valid, unexpired sign-in. */
export function signedIn(req) {
  if (!signInConfigured()) return false;
  const value = String(req.headers?.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [expires, signature] = (value || '').split('.');
  if (!expires || !signature || !same(signature, sign(expires))) return false;
  return Number(expires) > Date.now();
}

/** Whether this request may spend Claude credit. */
export const mayUseClaude = (req) => !signInRequired() || signedIn(req);
