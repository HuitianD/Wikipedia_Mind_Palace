// Objects Claude draws when the kit has nothing that fits. A drawing is plain data: a list
// of simple shapes with sizes, places and colours. It is never code, so a drawing from the
// server or from a palace file can only ever become shapes. objects.js turns it into a
// model. No three.js and no DOM here: the server uses this file too.
import { OBJECTS, OBJECT_BY_ID } from './catalog.js';

export const SHAPES = ['box', 'ball', 'cylinder', 'ring', 'tube', 'lathe', 'plate'];
export const FINISHES = ['matte', 'shiny', 'metal', 'glass', 'glow'];
const MAX_PARTS = 60;
const MAX_MESHES = 160;

export const slug = (name) => String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export const drawnId = (name) => `drawn-${slug(name)}`;
const ID = /^drawn-[a-z0-9-]{1,40}$/;

/** The kit object with this name ("Bee hive" finds Beehive), if there is one. */
export const kitByName = (name) => OBJECTS.find((o) => slug(o.name).replaceAll('-', '') === slug(name).replaceAll('-', ''));

const num = (v, lo, hi, or = 0) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const triple = (a, lo, hi) => [0, 1, 2].map((i) => num(a?.[i], lo, hi));
const line = (s, max) => String(s ?? '').replace(/[<>&"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

function checkPart(p) {
  if (!p || !SHAPES.includes(p.shape)) return null;
  const at = triple(p.at, -4, 4);
  const turn = triple(p.turn, -360, 360);
  const color = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color.toLowerCase() : '#b9b2a6';
  const finish = FINISHES.includes(p.finish) ? p.finish : 'matte';
  const size = (Array.isArray(p.size) ? p.size : []).slice(0, 3).map((v) => num(v, 0, 360));
  const dims = { tube: 3, lathe: 2, plate: 2 }[p.shape];
  const points = dims
    ? (Array.isArray(p.points) ? p.points : []).filter((q) => Array.isArray(q) && q.length >= dims && q.slice(0, dims).every(Number.isFinite))
      .slice(0, 40).map((q) => q.slice(0, dims).map((v) => num(v, -4, 4)))
      .filter((q, i, all) => !i || q.some((v, k) => v !== all[i - 1][k]))
    : [];
  const big = (n) => size.length >= n && size.slice(0, n).every((v) => v > 0.002 && v <= 6);
  const ok = {
    box: () => big(3),
    ball: () => big(3),
    cylinder: () => size.length >= 3 && size[2] > 0.002 && size[2] <= 6 && Math.max(size[0], size[1]) > 0.002 && Math.max(size[0], size[1]) <= 4,
    ring: () => big(2),
    tube: () => points.length >= 2 && size[0] > 0.002 && size[0] <= 2,
    lathe: () => points.length >= 2,
    plate: () => points.length >= 3 && size[0] > 0.002 && size[0] <= 4,
  }[p.shape]();
  if (!ok) return null;
  return { shape: p.shape, size, points, at, turn, color, finish, mirror: p.mirror === true, around: Math.round(num(p.around, 1, 16, 1)) };
}

/**
 * Check a drawing and keep only what is known to be safe to build. Returns
 * { id, name, icon, desc, parts } or null when there is too little left to show.
 */
export function checkDrawing(d) {
  const name = line(d?.name, 40);
  const id = ID.test(d?.id) ? d.id : drawnId(name);
  if (!name || !ID.test(id) || !Array.isArray(d.parts)) return null;
  const given = d.parts.slice(0, MAX_PARTS);
  const parts = [];
  let meshes = 0;
  for (const p of given.map(checkPart)) {
    if (!p) continue;
    meshes += p.around * (p.mirror ? 2 : 1);
    if (meshes > MAX_MESHES) break;
    parts.push(p);
  }
  // a drawing that lost many of its parts is a broken one
  if (meshes < 3 || parts.length < given.length * 0.8) return null;
  const icon = line(d.icon, 8);
  return { id, name, icon: /\p{Extended_Pictographic}/u.test(icon) ? icon : '✨', desc: line(d.desc, 200), parts };
}

const DRAWINGS = new Map();
export const drawingOf = (id) => DRAWINGS.get(id);

/** Make a drawn object available like one of the kit. Returns the checked drawing, or null. */
export function addDrawing(raw) {
  const d = checkDrawing(raw);
  if (!d) return null;
  DRAWINGS.set(d.id, d);
  OBJECT_BY_ID[d.id] = { id: d.id, name: d.name, icon: d.icon, desc: d.desc, keywords: [], drawn: true };
  return d;
}

/** Run fn over items, a few at a time, in order. */
export async function fewAtATime(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}
