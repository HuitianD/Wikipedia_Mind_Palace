import * as THREE from 'three';
import { PI, V, std, glowing, put, box, cyl, plane, FLOOR, CEIL, rng, canvasTexture, tiled,
  sun, stop, rectClamp, groupAt, batchBoxes, wash } from './common.js';

/** A wall of book spines on shelves; one tile is about 2.5 m square. */
function bookTexture() {
  return canvasTexture(512, 512, (c, w, h) => {
    const r = rng(42);
    const spines = ['#7a2e2e', '#8c3b2a', '#2f4f6b', '#3e5f46', '#6d5a3a', '#4a3350', '#a8813c', '#2b2b33', '#c9b88f', '#5a2a2a', '#365a6b'];
    c.fillStyle = '#2e1c11';
    c.fillRect(0, 0, w, h);
    const rows = 6;
    const rh = h / rows;
    for (let row = 0; row < rows; row++) {
      const base = (row + 1) * rh - 8;
      let x = 3;
      while (x < w - 6) {
        const bw = 9 + Math.floor(r() * 15);
        const bh = rh * (0.62 + r() * 0.22);
        if (r() > 0.06) {
          c.fillStyle = spines[Math.floor(r() * spines.length)];
          c.fillRect(x, base - bh, bw - 1, bh);
          if (r() > 0.55) {
            c.fillStyle = 'rgba(226,190,110,.75)';
            c.fillRect(x + 1, base - bh * (0.75 + r() * 0.1), bw - 3, 2);
            if (r() > 0.5) c.fillRect(x + 1, base - bh * 0.25, bw - 3, 2);
          }
          c.fillStyle = 'rgba(0,0,0,.22)';
          c.fillRect(x + bw - 2, base - bh, 1, bh);
        }
        x += bw;
      }
      const shade = c.createLinearGradient(0, base - rh, 0, base);
      shade.addColorStop(0, 'rgba(15,6,5,.92)');
      shade.addColorStop(0.65, 'rgba(15,6,5,.05)');
      shade.addColorStop(1, 'rgba(15,6,5,.3)');
      c.fillStyle = shade;
      c.fillRect(0, base - rh + 8, w, rh - 8);
      c.fillStyle = '#5b3a24';
      c.fillRect(0, base, w, 8);
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.fillRect(0, base + 8, w, 3);
    }
  });
}

// Herringbone parquet. Each vertical stave ends against a horizontal one.
function parquet() {
  return canvasTexture(512, 512, (c) => {
    const r = rng(7);
    c.fillStyle = '#462b1e';
    c.fillRect(0, 0, 512, 512);
    for (let y = -4; y < 16; y++) {
      for (let x = -4; x < 16; x++) {
        if ((x + y) % 8) continue;
        for (const turn of [false, true]) {
          c.save();
          c.translate(x * 32, y * 32);
          if (turn) { c.translate(160, 0); c.rotate(PI / 2); }
          c.fillStyle = 'hsl(24, 39%, ' + (31 + r() * 10) + '%)';
          c.fillRect(0, 0, 127, 31);
          c.fillStyle = 'rgba(56,22,5,.1)';
          for (let i = 0; i < 28; i++) c.fillRect(r() * 75, r() * 30, 12 + r() * 40, 1);
          c.restore();
        }
      }
    }
  });
}

function runner() {
  return canvasTexture(512, 1024, (c, w, h) => {
    c.fillStyle = '#722637';
    c.fillRect(0, 0, w, h);
    for (const x of [0, w]) {
      c.save();
      c.translate(x, 0);
      if (x) c.scale(-1, 1);
      c.fillStyle = '#3f2230';
      c.fillRect(12, 0, 52, h);
      c.fillStyle = '#d6a566';
      for (const i of [6, 12, 60, 67]) c.fillRect(i, 0, 3, h);
      for (let y = 16; y < h; y += 32) {
        c.save(); c.translate(38, y); c.rotate(PI / 4);
        c.fillRect(-7, -7, 14, 14);
        c.restore();
      }
      c.restore();
    }
    c.strokeStyle = '#903b43';
    c.lineWidth = 4;
    for (let y = 128; y < h; y += 256) {
      c.beginPath();
      for (let i = 0; i <= 16; i++) {
        const radius = i % 2 ? 46 : 95;
        c.lineTo(w / 2 + radius * Math.cos(i * PI / 8), y + radius * Math.sin(i * PI / 8));
      }
      c.stroke();
    }
  });
}

export function library() {
  const g = new THREE.Group();
  const W = 9.6, L = 12.8, H = 8.6;
  const wood = std('#75412a'), dark = std('#402322');
  const brass = std('#e2ae5e', { metalness: 0.34, roughness: 0.36 });
  const lamp = glowing('#ffedba');
  const shade = std('#185346', { emissive: '#167357', roughness: 0.3 });
  const books = std('#f0dcc2', { map: bookTexture() });
  const shadow = wash('#1e0d11', 0.68);
  const light = wash('#ffae51', 0.32, true);
  plane(g, 2 * W, 2 * L, std('#ffffff', { map: tiled(parquet(), 6, 8), roughness: 0.61 }), 0, 0, 0, { r: FLOOR });
  plane(g, 3.6, 21.6, std('#ffffff', { map: tiled(runner(), 1, 3) }), 0, 0.006, 0, { r: FLOOR });

  // Tall book bays with a continuous balcony and narrow brass balusters.
  function wall(length, count, x, z, yaw) {
    const wall = groupAt(g, x, 0, z, yaw);
    const step = length / count;
    box(wall, length, H, 0.2, dark, 0, H / 2, -0.1);
    for (const [y, h, d, mat] of [[0.23, 0.46, 0.46, wood], [0.47, 0.04, 0.5, brass],
      [4.12, 0.32, 1.45, wood], [4.18, 0.04, 1.5, brass], [4.32, 0.12, 1.51, dark],
      [8.34, 0.52, 0.6, wood], [8.13, 0.05, 0.66, brass]]) {
      box(wall, length, h, d, mat, 0, y, d / 2);
    }
    for (const y of [4.5, 5.19]) box(wall, length, 0.06, 0.07, brass, 0, y, 1.39);
    for (let i = 0; i <= count * 10; i++) box(wall, 0.036, 0.8, 0.036, wood, -length / 2 + i * step / 10, 4.78, 1.39);
    for (let i = 0; i <= count; i++) {
      const bx = -length / 2 + i * step;
      if (i < count) {
        for (const y of [2.22, 6.24]) plane(wall, step, 3.7, books, bx + step / 2, y, 0.11);
      }
      box(wall, 0.21, H, 0.38, wood, bx, H / 2, 0.23);
      box(wall, 0.13, 0.89, 0.13, dark, bx, 4.83, 1.39);
      if (i % 2 === 0 || i === count) continue;
      box(wall, 0.36, 4, 0.65, dark, bx, 2, 0.5);
      for (const y of [0.36, 3.72]) box(wall, 0.53, 0.18, 0.93, wood, bx, y, 0.47);
      box(wall, 0.07, 0.1, 0.34, brass, bx, 2.9, 0.94);
      box(wall, 0.17, 0.48, 0.17, lamp, bx, 3.1, 1.07);
      for (const y of [2.85, 3.35]) box(wall, 0.23, 0.06, 0.23, brass, bx, y, 1.07);
      plane(wall, 2.2, 2.2, light, bx, 3.1, 1.18);
    }
    plane(wall, length * 1.6, 4.2, shadow, 0, 0.009, 0, { r: FLOOR });
  }

  // A glazed barrel vault above the central aisle.
  const sky = new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: canvasTexture(32, 256, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#90b8cc'); grad.addColorStop(1, '#fff1ce');
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
  }) });
  put(g, new THREE.CylinderGeometry(4.8, 4.8, L * 2, 48, 1, true, PI / 2, PI), sky, 0, H, 0,
    { r: [PI / 2, 0, 0], s: [1, 1, 0.55] });
  for (let i = 0; i <= 16; i++) {
    const z = -L + i * 1.6;
    put(g, new THREE.TorusGeometry(4.8, i % 4 ? 0.045 : 0.16, 6, 48, PI), dark, 0, H, z, { s: [1, 0.55, 1] });
  }
  for (let i = 0; i <= 10; i++) {
    box(g, 0.065, 0.08, 2 * L, wood, 4.8 * Math.cos(i * PI / 10), H + 2.64 * Math.sin(i * PI / 10), 0);
  }
  for (const side of [-1, 1]) {
    wall(2 * L, 8, side * W, 0, -side * PI / 2);
    wall(4.8, 2, side * 7.2, -L, 0);
    plane(g, 4.8, L * 2, dark, side * 7.2, H, 0, { r: CEIL });
    for (let z = -L; z <= L + 0.01; z += 3.2) box(g, 4.9, 0.36, 0.28, wood, side * 7.2, H - 0.17, z);
    put(g, new THREE.CircleGeometry(4.8, 48, 0, PI), wood, 0, H, side * L, { r: [0, side > 0 ? PI : 0, 0], s: [1, 0.55, 1] });
  }
  wall(2 * W, 6, 0, L, PI);
  box(g, 2.8, 3.8, 0.95, wood, 0, 1.9, L - 0.5);
  for (const x of [-0.59, 0.59]) {
    box(g, 1.12, 3.5, 0.08, dark, x, 1.75, L - 1);
    box(g, 0.05, 0.8, 0.09, brass, x * 0.3, 1.52, L - 1.08);
  }

  // Fanlight tracery, amber panes and a wash of sunlight on the parquet.
  box(g, 9.6, H, 0.2, wood, 0, H / 2, -L - 0.1);
  const glass = new THREE.MeshBasicMaterial({ map: canvasTexture(256, 512, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#fff8d9'); grad.addColorStop(0.6, '#ffdf9b'); grad.addColorStop(1, '#cb8250');
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
  }), toneMapped: false });
  for (const x of [-3.13, 0, 3.13]) {
    const top = x ? 5.2 : 6.55;
    const win = groupAt(g, x, 0, -L + 0.15);
    plane(win, 2.6, top - 0.8, glass, 0, (top + 0.8) / 2, 0);
    put(win, new THREE.CircleGeometry(1.3, 40, 0, PI), lamp, 0, top, 0);
    for (const rad of [0.52, 1.31, 1.48]) put(win, new THREE.TorusGeometry(rad, rad === 1.31 ? 0.11 : 0.032, 6, 36, PI), dark, 0, top, 0.06);
    for (let i = -3; i <= 3; i++) {
      const a = i * PI / 8;
      box(win, 0.045, 0.8, 0.05, dark, -Math.sin(a) * 0.91, top + Math.cos(a) * 0.91, 0.07, { r: [0, 0, a] });
    }
    for (const u of [-1.31, -0.52, 0.52, 1.31]) box(win, Math.abs(u) > 1 ? 0.21 : 0.07, top, 0.17, dark, u, top / 2, 0.06);
    for (let y = top; y > 1; y -= 1.36) box(win, 2.6, 0.06, 0.08, dark, 0, y, 0.08);
    box(win, 3, 0.16, 0.53, wood, 0, 0.8, 0.16);
    plane(win, 4.7, 9.6, light, 0, 3.6, 0.32);
  }
  plane(g, 14, 14, light, 0, 0.009, -10, { r: FLOOR });

  // Reading stations sit between stops, clear of the central route.
  for (const side of [-1, 1]) {
    for (const z of [-3.2, 3.2]) {
      const desk = groupAt(g, side * 7.25, 0, z, -side * PI / 2);
      plane(desk, 4.2, 2.7, shadow, 0, 0.008, 0, { r: FLOOR });
      box(desk, 2.25, 0.1, 1.02, wood, 0, 0.87, 0, { cast: true });
      box(desk, 2.08, 0.22, 0.91, dark, 0, 0.71, 0);
      for (const x of [-0.94, 0.94]) for (const dz of [-0.36, 0.36]) box(desk, 0.11, 0.82, 0.11, wood, x, 0.41, dz);
      cyl(desk, 0.11, 0.17, 0.06, brass, 0, 0.95, 0);
      cyl(desk, 0.027, 0.027, 0.44, brass, 0, 1.18, 0);
      cyl(desk, 0.2, 0.31, 0.25, shade, 0, 1.44, 0, { s: [1, 1, 0.66] });
      cyl(desk, 0.3, 0.3, 0.025, lamp, 0, 1.32, 0, { s: [1, 1, 0.66] });
      plane(desk, 1.8, 1, light, 0, 0.93, 0, { r: FLOOR });
      for (const i of [0, 1, 2]) box(desk, 0.43, 0.075, 0.32, [shade, dark, wood][i], 0.64, 0.96 + i * 0.075, 0.1, { r: [0, 0.16 - i * 0.22, 0] });
    }
  }

  for (const z of [-6.4, 0, 6.4]) {
    const y = 6.25;
    cyl(g, 0.032, 0.032, 4.9, brass, 0, y + 2.45, z);
    for (const radius of [1.26, 1.32]) put(g, new THREE.TorusGeometry(radius, 0.055, 8, 48), brass, 0, y, z, { r: FLOOR });
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      const s = groupAt(g, 0, y, z, a);
      cyl(s, 0.09, 0.13, 0.17, brass, 0, 0.08, 1.3);
      cyl(s, 0.086, 0.102, 0.36, lamp, 0, 0.32, 1.3);
      if (i % 3 === 0) box(s, 0.03, 2.03, 0.03, brass, 0, 0.8, 0.64, { r: [-0.68, 0, 0] });
    }
    plane(g, 5, 2.5, light, 0, y + 0.2, z);
    const p = new THREE.PointLight('#ffd19a', 47, 13, 1.66);
    p.position.set(0, y - 0.4, z);
    g.add(p);
  }
  g.add(new THREE.HemisphereLight('#fff1dc', '#977369', 1.18));
  sun(g, '#ffe5be', 1.73, V(-6, 14, -8), 17);
  batchBoxes(g);
  return {
    group: g,
    stops: [
      stop(-6.3, 6.4, 1, 0), stop(-6.3, 0, 1, 0), stop(-6.3, -6.4, 1, 0),
      stop(-3.15, -10, 0, 1), stop(3.15, -10, 0, 1),
      stop(6.3, -6.4, -1, 0), stop(6.3, 0, -1, 0), stop(6.3, 6.4, -1, 0),
    ],
    entrance: V(0, 0, 11),
    overview: { pos: V(0, 4.8, 10.95), look: V(0, 1.55, -1), zoom: 0.65 },
    clamp: rectClamp(-6.4, 6.4, -11.7, 11.4),
  };
}
