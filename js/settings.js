// Palace settings: each one is a different building, not a recoloured box.
// A setting builds its own architecture and lights and tells the room where the
// stops are, which way each stop faces, where the visitor enters and where they
// may walk. The path through the stops has a different shape in each building
// (a ring, a U, a weave), so the route itself is a spatial memory cue.
//
// build() returns:
//   group     THREE.Group with all meshes and lights
//   stops     up to 8 × { pos: Vector3, view: Vector3 (unit, towards the viewer), maxDist? }
//   entrance  where the visitor stands on entering
//   overview  { pos, look } camera pose that shows the whole room
//   clamp(p)  keeps a walking position inside the building
//   path?(a, b, k, out) camera route between two points, when a straight line would hit something
//   update?(t) per-frame animation
import * as THREE from 'three';

const PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const glowing = (color) => new THREE.MeshBasicMaterial({ color });

function put(g, geo, material, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (o.r) m.rotation.set(o.r[0], o.r[1], o.r[2]);
  if (o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
  m.castShadow = !!o.cast;
  m.receiveShadow = o.receive ?? true;
  g.add(m);
  return m;
}
const box = (g, w, h, d, m, x, y, z, o) => put(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, o);
const cyl = (g, rt, rb, h, m, x, y, z, o, seg = 20) => put(g, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, o);
const plane = (g, w, h, m, x, y, z, o) => put(g, new THREE.PlaneGeometry(w, h), m, x, y, z, o);
const FLOOR = [-PI / 2, 0, 0];
const CEIL = [PI / 2, 0, 0];

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function tiled(tex, rx, ry) {
  const t = tex.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function sun(g, color, intensity, from, reach = 12) {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.copy(from);
  l.castShadow = true;
  l.shadow.mapSize.set(2048, 2048);
  Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 40 });
  l.shadow.bias = -0.0006;
  g.add(l, l.target);
  return l;
}

const stop = (x, z, vx, vz, extra = {}) => ({ pos: V(x, extra.y || 0, z), view: V(vx, 0, vz).normalize(), ...extra });
const rectClamp = (x0, x1, z0, z1) => (p) => {
  p.x = THREE.MathUtils.clamp(p.x, x0, x1);
  p.z = THREE.MathUtils.clamp(p.z, z0, z1);
};

// ---- textures ---------------------------------------------------------------------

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
      c.fillStyle = '#5b3a24';
      c.fillRect(0, base, w, 8);
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.fillRect(0, base + 8, w, 3);
    }
  });
}

function plankTexture() {
  return canvasTexture(256, 256, (c, w, h) => {
    const r = rng(7);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const shade = 96 + Math.floor(r() * 26);
      c.fillStyle = `rgb(${shade + 34},${shade - 6},${shade - 42})`;
      c.fillRect((i * w) / n, 0, w / n, h);
      c.fillStyle = 'rgba(40,22,10,.55)';
      c.fillRect((i * w) / n, 0, 2, h);
      c.fillRect((i * w) / n, Math.floor(r() * h), w / n, 2);
    }
  });
}

function marbleTexture() {
  return canvasTexture(256, 256, (c, w, h) => {
    const r = rng(19);
    const cols = ['#eee9df', '#c9c1b2'];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        c.fillStyle = cols[(i + j) % 2];
        c.fillRect((i * w) / 2, (j * h) / 2, w / 2, h / 2);
      }
    }
    c.strokeStyle = 'rgba(120,112,100,.22)';
    c.lineWidth = 1.2;
    for (let k = 0; k < 14; k++) {
      c.beginPath();
      let x = r() * w;
      let y = r() * h;
      c.moveTo(x, y);
      for (let s = 0; s < 5; s++) { x += (r() - 0.5) * 70; y += (r() - 0.3) * 50; c.lineTo(x, y); }
      c.stroke();
    }
    c.strokeStyle = 'rgba(90,84,74,.5)';
    c.lineWidth = 2;
    c.strokeRect(0, 0, w / 2, h / 2);
    c.strokeRect(w / 2, h / 2, w / 2, h / 2);
  });
}

function paintingTexture(seed) {
  return canvasTexture(256, 180, (c, w, h) => {
    const r = rng(seed);
    const skies = [['#f2c078', '#e07a5f'], ['#9ec5e8', '#e9f1f7'], ['#3d405b', '#8187a6'], ['#f4e3b2', '#a8c686']];
    const [a, b] = skies[seed % skies.length];
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, a);
    sky.addColorStop(1, b);
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,244,210,.9)';
    c.beginPath();
    c.arc(40 + r() * 170, 30 + r() * 40, 16, 0, PI * 2);
    c.fill();
    ['#5b7553', '#3f5a45', '#2c3f33'].forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 32) c.lineTo(x, h * (0.55 + i * 0.13) + Math.sin(x * 0.03 + r() * 6) * 14);
      c.lineTo(w, h);
      c.fill();
    });
  });
}

function starChartTexture(seed) {
  return canvasTexture(256, 190, (c, w, h) => {
    const r = rng(seed);
    c.fillStyle = '#101a3a';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(160,185,255,.25)';
    for (let k = 1; k < 4; k++) { c.beginPath(); c.arc(w / 2, h / 2, k * 30, 0, PI * 2); c.stroke(); }
    c.strokeStyle = 'rgba(200,170,100,.7)';
    c.fillStyle = '#f4f0dc';
    for (let k = 0; k < 5; k++) {
      let x = 30 + r() * (w - 60);
      let y = 25 + r() * (h - 50);
      c.beginPath();
      c.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        c.fillRect(x - 2, y - 2, 4, 4);
        x += (r() - 0.5) * 60;
        y += (r() - 0.5) * 50;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
}

function framed(g, tex, w, h, x, y, z, ry, frameMat) {
  const f = new THREE.Group();
  box(f, w + 0.18, h + 0.18, 0.06, frameMat, 0, 0, 0, { cast: true });
  plane(f, w, h, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), 0, 0, 0.035);
  f.position.set(x, y, z);
  f.rotation.y = ry;
  g.add(f);
}

// ---- 1. Observatory: a ring under a dome --------------------------------------------

function observatory() {
  const g = new THREE.Group();
  const R = 7.8;
  const H = 4.2;
  const stoneDark = std('#2a3358');
  const brass = std('#b8924a', { metalness: 0.6, roughness: 0.4 });
  const iron = std('#3a4058', { metalness: 0.4, roughness: 0.6 });

  // floor with brass inlay: rings and radial lines, like a sky map
  put(g, new THREE.CircleGeometry(R, 64), std('#2e3449', { roughness: 0.55 }), 0, 0, 0, { r: FLOOR });
  const inlay = std('#9c8450', { metalness: 0.5, roughness: 0.45 });
  for (const r of [1.7, 3.5, 6.7]) put(g, new THREE.RingGeometry(r, r + 0.06, 64), inlay, 0, 0.004, 0, { r: FLOOR });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * PI * 2;
    plane(g, 0.035, 5.0, inlay, Math.sin(a) * 4.2, 0.004, Math.cos(a) * 4.2, { r: [-PI / 2, 0, a] });
  }

  // drum wall, pilasters, cornice
  put(g, new THREE.CylinderGeometry(R, R, H, 64, 1, true), std('#3d4873', { side: THREE.BackSide }), 0, H / 2, 0);
  put(g, new THREE.TorusGeometry(R - 0.12, 0.16, 8, 64), stoneDark, 0, H, 0, { r: [PI / 2, 0, 0] });
  put(g, new THREE.TorusGeometry(R - 0.08, 0.1, 8, 64), stoneDark, 0, 0.1, 0, { r: [PI / 2, 0, 0] });
  const lamp = glowing('#ffd9a0');
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * PI * 2;
    const [sx, cz] = [-Math.sin(a), Math.cos(a)];
    box(g, 0.5, H, 0.22, stoneDark, sx * (R - 0.1), H / 2, cz * (R - 0.1), { r: [0, PI - a, 0] });
    put(g, new THREE.SphereGeometry(0.09, 10, 8), lamp, sx * (R - 0.36), 2.95, cz * (R - 0.36));
    box(g, 0.05, 0.05, 0.3, brass, sx * (R - 0.25), 2.86, cz * (R - 0.25), { r: [0, PI - a, 0] });
  }

  // dome with an open slit towards the back, and a planetarium of painted stars
  const SLIT = 0.25;
  const dome = new THREE.Group();
  dome.position.y = H;
  dome.scale.y = 0.85;
  g.add(dome);
  put(dome, new THREE.SphereGeometry(R, 48, 16, 1.5 * PI + SLIT, 2 * PI - 2 * SLIT, 0, PI / 2), std('#182042', { side: THREE.BackSide, roughness: 1 }));
  for (const phi of [1.5 * PI - SLIT, 1.5 * PI + SLIT]) {
    const [dx, dz] = [-Math.cos(phi), Math.sin(phi)];
    put(dome, new THREE.TorusGeometry(R - 0.06, 0.1, 6, 24, PI / 2), brass, 0, 0, 0, { r: [0, Math.atan2(-dz, dx), 0] });
  }
  const onDome = (theta, phi, r = R - 0.18) => V(-r * Math.cos(phi) * Math.sin(theta), r * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta));
  const rand = rng(77);
  const small = [];
  for (let i = 0; i < 420; i++) small.push(onDome(0.08 + rand() * 1.42, rand() * PI * 2));
  dome.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(small), new THREE.PointsMaterial({ color: '#c9d6ff', size: 0.05, sizeAttenuation: true })));
  const bright = [];
  const lines = [];
  for (let c = 0; c < 14; c++) {
    let theta = 0.25 + rand() * 1.05;
    let phi = rand() * PI * 2;
    if (Math.abs(phi - 1.5 * PI) < SLIT + 0.3) phi += 0.9;
    let prev = onDome(theta, phi);
    bright.push(prev);
    const n = 3 + Math.floor(rand() * 3);
    for (let s = 0; s < n; s++) {
      theta = THREE.MathUtils.clamp(theta + (rand() - 0.5) * 0.3, 0.15, 1.4);
      phi += (rand() - 0.5) * 0.36;
      const p = onDome(theta, phi);
      lines.push(prev, p);
      bright.push(p);
      prev = p;
    }
  }
  dome.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(bright), new THREE.PointsMaterial({ color: '#fff6d8', size: 0.13, sizeAttenuation: true })));
  dome.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: '#7f95d6', transparent: true, opacity: 0.55 })));

  // the real sky through the slit
  const sky = [];
  for (let i = 0; i < 700; i++) {
    const d = V(rand() - 0.5, rand() * 0.9 + 0.05, rand() - 0.5).normalize().multiplyScalar(45);
    sky.push(d);
  }
  g.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(sky), new THREE.PointsMaterial({ color: '#ffffff', size: 0.28, sizeAttenuation: true })));
  put(g, new THREE.SphereGeometry(1.7, 24, 16), glowing('#f3efd8'), 0, 25, -19, { receive: false });

  // landmark: the great telescope on its pier, aimed out through the slit
  cyl(g, 1.25, 1.3, 0.2, std('#3a4160', { roughness: 0.6 }), 0, 0.1, 0, {}, 40);
  cyl(g, 0.42, 0.56, 1.9, iron, 0, 1.15, 0, { cast: true });
  box(g, 0.12, 0.9, 0.5, iron, -0.44, 2.3, 0, { cast: true });
  box(g, 0.12, 0.9, 0.5, iron, 0.44, 2.3, 0, { cast: true });
  cyl(g, 0.07, 0.07, 1.0, brass, 0, 2.3, 0, { r: [0, 0, PI / 2] });
  const tel = new THREE.Group();
  tel.position.set(0, 2.3, 0);
  tel.rotation.x = -(PI / 2 - 0.9);
  g.add(tel);
  cyl(tel, 0.3, 0.3, 4.4, std('#e9e6dc', { roughness: 0.45 }), 0, 0.9, 0, { cast: true }, 24);
  for (const y of [-1.1, 0.9, 2.9]) put(tel, new THREE.TorusGeometry(0.31, 0.035, 8, 28), brass, 0, y, 0, { r: [PI / 2, 0, 0] });
  cyl(tel, 0.34, 0.34, 0.3, std('#20242f'), 0, 3.05, 0, { cast: true }, 24);
  cyl(tel, 0.09, 0.07, 0.5, brass, 0, -1.55, 0);
  cyl(tel, 0.07, 0.07, 1.3, brass, 0.4, 0.5, 0);

  // arched alcove behind every stop, and the door
  const alcove = std('#2b3560');
  const stops = [];
  for (let i = 0; i < 8; i++) {
    const a = THREE.MathUtils.degToRad(38 + i * (284 / 7));
    const [sx, cz] = [-Math.sin(a), Math.cos(a)];
    const niche = new THREE.Group();
    niche.position.set(sx * (R - 0.14), 0, cz * (R - 0.14));
    niche.rotation.y = PI - a;
    g.add(niche);
    plane(niche, 2.0, 2.3, alcove, 0, 1.15, 0);
    put(niche, new THREE.CircleGeometry(1.0, 24, 0, PI), alcove, 0, 2.3, 0);
    put(niche, new THREE.TorusGeometry(1.0, 0.05, 6, 24, PI), brass, 0, 2.3, 0.02);
    stops.push(stop(sx * 5.3, cz * 5.3, -sx, -cz, { maxDist: 3.8 }));
  }
  box(g, 1.7, 2.8, 0.14, std('#3a2a1e'), 0, 1.4, R - 0.1);
  put(g, new THREE.TorusGeometry(0.85, 0.07, 6, 24, PI), brass, 0, 2.8, R - 0.16);
  for (const [k, side] of [[0, -1], [1, 1]]) {
    const a = side * THREE.MathUtils.degToRad(17);
    framed(g, starChartTexture(5 + k), 1.3, 0.95, -Math.sin(a) * (R - 0.2), 2.3, Math.cos(a) * (R - 0.2), PI - a, brass);
  }

  // moonlight through the slit, warm lamps around the wall
  g.add(new THREE.HemisphereLight('#b4c2f2', '#2a2d3a', 1.35));
  sun(g, '#d3deff', 1.9, V(1.5, 11, -7));
  for (const deg of [60, 180, 300]) {
    const a = THREE.MathUtils.degToRad(deg);
    const p = new THREE.PointLight('#ffcf96', 34, 15, 1.5);
    p.position.set(-Math.sin(a) * 4.6, 3.3, Math.cos(a) * 4.6);
    g.add(p);
  }

  return {
    group: g,
    stops,
    entrance: V(0, 0, 6.3),
    overview: { pos: V(0, 3.7, 6.9), look: V(0, 1.1, -1) },
    clamp(p) {
      const r = Math.hypot(p.x, p.z) || 0.001;
      const k = r > R - 0.8 ? (R - 0.8) / r : r < 1.7 ? 1.7 / r : 1;
      p.x *= k;
      p.z *= k;
    },
    // camera flights circle the telescope instead of cutting through it
    path(a, b, k, out) {
      const ra = Math.hypot(a.x, a.z);
      const rb = Math.hypot(b.x, b.z);
      const ta = Math.atan2(a.x, a.z);
      let d = Math.atan2(b.x, b.z) - ta;
      d = ((d + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
      const r = Math.max(THREE.MathUtils.lerp(ra, rb, k), Math.min(ra, rb, 1.9));
      return out.set(Math.sin(ta + d * k) * r, THREE.MathUtils.lerp(a.y, b.y, k), Math.cos(ta + d * k) * r);
    },
  };
}

// ---- 2. Grand Library: a U-shaped walk past book alcoves ---------------------------------

function library() {
  const g = new THREE.Group();
  const W = 6;
  const Z0 = -8;
  const Z1 = 8;
  const H = 6.2;
  const BAL = 3.1;
  const wood = std('#6b4428');
  const dark = std('#3d2617');
  const brass = std('#c8a046', { metalness: 0.6, roughness: 0.4 });
  const books = bookTexture();
  const bookMat = (rx, ry) => new THREE.MeshStandardMaterial({ map: tiled(books, rx, ry), roughness: 0.9 });

  plane(g, W * 2, Z1 - Z0, new THREE.MeshStandardMaterial({ map: tiled(plankTexture(), 5, 6), roughness: 0.6 }), 0, 0, 0, { r: FLOOR });
  plane(g, 2.4, 13.6, std('#7a2e2e', { roughness: 1 }), 0, 0.006, -0.2, { r: FLOOR });
  for (const x of [-1.05, 1.05]) plane(g, 0.07, 13.4, std('#c8a046'), x, 0.008, -0.2, { r: FLOOR });

  // coffered ceiling
  plane(g, W * 2, Z1 - Z0, dark, 0, H, 0, { r: CEIL });
  for (const z of [-6, -3, 0, 3, 6]) box(g, W * 2, 0.3, 0.28, wood, 0, H - 0.15, z);
  for (const x of [-2, 2]) box(g, 0.28, 0.3, Z1 - Z0, wood, x, H - 0.15, 0);

  // book walls, two storeys high
  for (const side of [-1, 1]) {
    plane(g, Z1 - Z0, H, bookMat(6.4, 2.48), side * W, H / 2, 0, { r: [0, -side * PI / 2, 0] });
    // gallery with a railing
    box(g, 1.1, 0.16, Z1 - Z0, wood, side * (W - 0.55), BAL, 0, { cast: true });
    box(g, 0.07, 0.07, Z1 - Z0, brass, side * (W - 1.08), BAL + 0.98, 0);
    for (let z = Z0 + 0.4; z < Z1; z += 0.8) box(g, 0.045, 0.9, 0.045, dark, side * (W - 1.08), BAL + 0.53, z);
    // bookcases that jut out and split the wall into alcoves
    for (const z of [6.75, 2.25, -2.25, -6.75]) {
      const face = bookMat(0.44, 1.2);
      box(g, 1.1, BAL - 0.08, 0.45, [wood, wood, wood, wood, face, face], side * (W - 0.55), (BAL - 0.08) / 2, z, { cast: true });
      box(g, 0.2, BAL - 0.08, 0.55, dark, side * (W - 1.12), (BAL - 0.08) / 2, z, { cast: true });
    }
  }
  plane(g, W * 2, H, bookMat(4.8, 2.48), 0, H / 2, Z0);
  plane(g, W * 2, H, std('#5b3a24'), 0, H / 2, Z1, { r: [0, PI, 0] });
  box(g, 1.6, 2.7, 0.1, dark, 0, 1.35, Z1 - 0.06);
  box(g, 1.9, 0.16, 0.14, wood, 0, 2.78, Z1 - 0.08);

  // landmark: the tall arched window at the far end
  const glass = glowing('#ffe6b8');
  plane(g, 2.6, 3.0, glass, 0, 2.7, Z0 + 0.04, { receive: false });
  put(g, new THREE.CircleGeometry(1.3, 28, 0, PI), glass, 0, 4.2, Z0 + 0.04, { receive: false });
  put(g, new THREE.TorusGeometry(1.34, 0.09, 6, 28, PI), dark, 0, 4.2, Z0 + 0.08);
  for (const x of [-1.34, 1.34]) box(g, 0.14, 3.0, 0.12, dark, x, 2.7, Z0 + 0.08);
  for (const x of [-0.43, 0.43]) box(g, 0.05, 4.1, 0.06, dark, x, 3.25, Z0 + 0.07);
  for (const y of [2.2, 3.2, 4.2]) box(g, 2.6, 0.05, 0.06, dark, 0, y, Z0 + 0.07);
  box(g, 3.0, 0.14, 0.3, wood, 0, 1.15, Z0 + 0.15);

  // reading tables with green lamps, between the stops
  const shade = new THREE.MeshStandardMaterial({ color: '#2f7a4f', emissive: '#3fa060', emissiveIntensity: 0.7, roughness: 0.4 });
  for (const zc of [2.25, -2.25]) {
    box(g, 1.2, 0.08, 2.3, wood, 0, 0.8, zc, { cast: true });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0.09, 0.78, 0.09, dark, sx * 0.5, 0.39, zc + sz * 1.05, { cast: true });
    for (const dz of [-0.6, 0.6]) {
      cyl(g, 0.09, 0.11, 0.03, brass, 0, 0.855, zc + dz, {}, 12);
      cyl(g, 0.018, 0.018, 0.34, brass, 0, 1.02, zc + dz, {}, 8);
      box(g, 0.34, 0.1, 0.16, shade, 0, 1.22, zc + dz);
    }
    box(g, 0.34, 0.05, 0.26, std('#8c3b2a'), 0.3, 0.865, zc, { r: [0, 0.3, 0] });
    box(g, 0.3, 0.04, 0.24, std('#2f4f6b'), 0.3, 0.91, zc, { r: [0, -0.2, 0] });
  }

  // ladders against the shelves
  for (const [side, z] of [[-1, 7.35], [1, -7.35]]) {
    const ladder = new THREE.Group();
    ladder.position.set(side * (W - 0.95), 0, z);
    ladder.rotation.z = side * -0.26;
    g.add(ladder);
    for (const dz of [-0.22, 0.22]) box(ladder, 0.05, 3.0, 0.05, wood, 0, 1.5, dz, { cast: true });
    for (let y = 0.3; y < 2.9; y += 0.32) box(ladder, 0.035, 0.035, 0.44, wood, 0, y, 0);
  }

  // chandeliers
  const bulb = glowing('#ffe2a8');
  for (const z of [3.3, -3.3]) {
    cyl(g, 0.015, 0.015, H - 4.8, dark, 0, (H + 4.8) / 2, z, {}, 6);
    put(g, new THREE.TorusGeometry(0.75, 0.04, 8, 32), brass, 0, 4.8, z, { r: [PI / 2, 0, 0] });
    for (let k = 0; k < 8; k++) put(g, new THREE.SphereGeometry(0.07, 10, 8), bulb, Math.cos((k / 8) * PI * 2) * 0.75, 4.9, z + Math.sin((k / 8) * PI * 2) * 0.75);
    const p = new THREE.PointLight('#ffd9a0', 34, 16, 1.6);
    p.position.set(0, 4.5, z);
    g.add(p);
  }
  g.add(new THREE.HemisphereLight('#ffe6c4', '#3a2a1c', 1.05));
  sun(g, '#ffe2b8', 1.25, V(2.5, 10, -5));
  const fill = new THREE.DirectionalLight('#ffe9cf', 0.5);
  fill.position.set(-2, 5, 9);
  g.add(fill);

  return {
    group: g,
    stops: [
      stop(-3.9, 4.5, 1, 0), stop(-3.9, 0, 1, 0), stop(-3.9, -4.5, 1, 0),
      stop(-2.3, -6.2, 0, 1), stop(2.3, -6.2, 0, 1),
      stop(3.9, -4.5, -1, 0), stop(3.9, 0, -1, 0), stop(3.9, 4.5, -1, 0),
    ],
    entrance: V(0, 0, 6.8),
    overview: { pos: V(0, 4.6, 7.4), look: V(0, 1.1, -2.5) },
    clamp: rectClamp(-4.6, 4.6, -7.3, 7.4),
  };
}

// ---- 3. Museum Gallery: weaving between exhibits on both walls ------------------------------

function museum() {
  const g = new THREE.Group();
  const W = 6;
  const Z0 = -8.6;
  const Z1 = 8;
  const L = Z1 - Z0;
  const ZC = (Z0 + Z1) / 2;
  const H = 5.6;
  const marble = std('#f1ede5', { roughness: 0.5 });
  const wall = std('#ddd3c1');
  const trim = std('#c7bcaa');
  const recess = std('#8c9faa');
  const gold = std('#b8924a', { metalness: 0.6, roughness: 0.4 });

  plane(g, W * 2, L, new THREE.MeshStandardMaterial({ map: tiled(marbleTexture(), 7.5, L / 1.6), roughness: 0.35 }), 0, 0, ZC, { r: FLOOR });
  plane(g, W * 2, L, std('#f3efe8'), 0, H, ZC, { r: CEIL });

  // long skylight
  plane(g, 3.6, 13, glowing('#f6fbff'), 0, H - 0.02, ZC, { r: CEIL, receive: false });
  for (let z = ZC - 6.5; z <= ZC + 6.5; z += 1.625) box(g, 3.7, 0.1, 0.07, trim, 0, H - 0.05, z);
  for (const x of [-1.85, 0, 1.85]) box(g, 0.07, 0.1, 13, trim, x, H - 0.05, ZC);

  plane(g, W * 2, H, wall, 0, H / 2, Z0);
  plane(g, W * 2, H, wall, 0, H / 2, Z1, { r: [0, PI, 0] });
  const stops = [];
  for (const side of [-1, 1]) {
    plane(g, L, H, wall, side * W, H / 2, ZC, { r: [0, -side * PI / 2, 0] });
    box(g, 0.08, 0.2, L, trim, side * (W - 0.04), 0.1, ZC);
    box(g, 0.1, 0.12, L, trim, side * (W - 0.05), 1.05, ZC);
    box(g, 0.9, 0.5, L, trim, side * (W - 0.45), 4.95, ZC, { cast: true });
    for (const z of [6.6, 3.4, 0.2, -3.0, -6.2]) {
      box(g, 0.74, 0.26, 0.74, marble, side * 5.55, 0.13, z);
      cyl(g, 0.26, 0.3, 4.2, marble, side * 5.55, 2.36, z, { cast: true }, 18);
      box(g, 0.74, 0.26, 0.74, marble, side * 5.55, 4.59, z);
    }
    // an arched niche and a low plinth in every bay
    for (const z of [5.0, 1.8, -1.4, -4.6]) {
      const niche = new THREE.Group();
      niche.position.set(side * (W - 0.03), 0, z);
      niche.rotation.y = -side * PI / 2;
      g.add(niche);
      plane(niche, 2.2, 2.3, recess, 0, 1.15 + 1.05, 0);
      put(niche, new THREE.CircleGeometry(1.1, 24, 0, PI), recess, 0, 3.35, 0);
      put(niche, new THREE.TorusGeometry(1.1, 0.05, 6, 24, PI), trim, 0, 3.35, 0.02);
      cyl(g, 1.05, 1.1, 0.1, marble, side * 3.6, 0.05, z, {}, 36);
    }
  }
  // weave: left, right, left, right … down the hall
  for (const z of [5.0, 1.8, -1.4, -4.6]) {
    stops.push(stop(-3.6, z, 1, 0, { y: 0.1 }), stop(3.6, z, -1, 0, { y: 0.1 }));
  }

  // landmark at the far end: a statue under a pediment
  for (const x of [-1.6, 1.6]) {
    box(g, 0.6, 0.22, 0.6, marble, x, 0.11, Z0 + 0.5);
    cyl(g, 0.22, 0.25, 3.5, marble, x, 1.97, Z0 + 0.5, { cast: true }, 18);
    box(g, 0.6, 0.22, 0.6, marble, x, 3.83, Z0 + 0.5);
  }
  box(g, 4.2, 0.3, 0.8, marble, 0, 4.09, Z0 + 0.5, { cast: true });
  cyl(g, 2.3, 2.3, 0.7, marble, 0, 4.63, Z0 + 0.5, { r: [-PI / 2, 0, 0], s: [1, 1, 0.34], cast: true }, 3);
  plane(g, 2.6, 3.7, recess, 0, 1.85, Z0 + 0.03);
  box(g, 1.3, 0.9, 1.3, marble, 0, 0.45, Z0 + 1.3, { cast: true });
  const bronze = std('#6f5a3a', { metalness: 0.55, roughness: 0.45 });
  put(g, new THREE.ConeGeometry(0.46, 1.5, 14), bronze, 0, 1.65, Z0 + 1.3, { cast: true });
  box(g, 0.62, 0.2, 0.3, bronze, 0, 2.3, Z0 + 1.3, { cast: true });
  put(g, new THREE.SphereGeometry(0.19, 16, 12), bronze, 0, 2.6, Z0 + 1.3, { cast: true });
  cyl(g, 0.06, 0.07, 0.8, bronze, 0.38, 2.62, Z0 + 1.3, { r: [0, 0, -0.5], cast: true }, 10);
  put(g, new THREE.SphereGeometry(0.1, 12, 10), glowing('#ffd27a'), 0.6, 3.02, Z0 + 1.3, { receive: false });
  for (const x of [-1.2, 1.2]) {
    cyl(g, 0.14, 0.16, 0.04, gold, x, 0.02, Z0 + 2.5, {}, 14);
    cyl(g, 0.03, 0.03, 0.9, gold, x, 0.47, Z0 + 2.5, {}, 10);
    put(g, new THREE.SphereGeometry(0.06, 10, 8), gold, x, 0.95, Z0 + 2.5);
  }
  cyl(g, 0.025, 0.025, 2.4, std('#8c2f39'), 0, 0.82, Z0 + 2.5, { r: [0, 0, PI / 2] }, 8);

  // entrance wall: doors and two paintings
  box(g, 2.0, 3.0, 0.1, std('#4a3322'), 0, 1.5, Z1 - 0.06);
  box(g, 2.4, 0.2, 0.16, trim, 0, 3.1, Z1 - 0.09);
  framed(g, paintingTexture(1), 1.9, 1.3, -3.6, 2.5, Z1 - 0.06, PI, gold);
  framed(g, paintingTexture(2), 1.9, 1.3, 3.6, 2.5, Z1 - 0.06, PI, gold);

  g.add(new THREE.HemisphereLight('#ffffff', '#bdb5a6', 1.25));
  sun(g, '#fff8ec', 1.7, V(4, 11, 3));

  return {
    group: g,
    stops,
    entrance: V(0, 0, 6.9),
    overview: { pos: V(0, 4.3, 7.5), look: V(0, 0.8, -2.5) },
    clamp: rectClamp(-5.0, 5.0, -5.9, 7.4),
  };
}

// ---- plain floor for gallery.html (not a palace setting) -------------------------------------

function studio() {
  const g = new THREE.Group();
  plane(g, 18, 16, std('#d9d4ca'), 0, 0, 0, { r: FLOOR });
  g.add(new THREE.HemisphereLight('#ffffff', '#b8b0a0', 1.3));
  sun(g, '#ffffff', 1.4, V(-4, 10, 5));
  return {
    group: g,
    stops: Array.from({ length: 8 }, (_, i) => stop(-7 + i * 2, -6, 0, 1)),
    entrance: V(0, 0, 7),
    overview: { pos: V(0, 5, 8), look: V(0, 0, 0) },
    clamp: rectClamp(-8.5, 8.5, -7.5, 9),
  };
}

// ---- 5. Timber camp: down the frozen river ----------------------------------------------
// Made for the study article (Chasse-galerie): the camp by the Gatineau River on New
// Year's Eve. It is outdoors, so there are no walls: the stops stand on the two banks,
// the visitor walks on the ice between them, and the route ends facing the lights of
// Montreal. Every stop has a lantern, and most have a landmark from the story behind it.

function camp() {
  const g = new THREE.Group();
  const r = rng(41);
  const flat = { flatShading: true };
  const snow = std('#aebfd6', { roughness: 1 });
  const white = std('#e6edf5', { roughness: 1 });
  const log = std('#6b4226', flat);
  const darkWood = std('#3a2412');
  const stone = std('#5a5560');
  const amber = glowing('#ffcf8a');
  const greens = ['#1f4a33', '#245639', '#2a6341'].map((c) => std(c, flat));

  const HW = 2.2;   // half the width of the river
  /** x of the middle of the river at z: it winds past the camp and runs straight to the horizon */
  const mid = (z) => (z > -14 ? 1.5 * Math.sin(0.4 * z) : 0.947 * Math.max(0, (z + 30) / 16));

  // snow, and the river as a ribbon of ice
  plane(g, 200, 200, snow, 0, 0, -20, { r: FLOOR });
  const ice = canvasTexture(128, 256, (c, w, h) => {
    c.fillStyle = '#6f97c4';
    c.fillRect(0, 0, w, h);
    const q = rng(7);
    c.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(200, 222, 244, ${0.25 + q() * 0.4})`;
      c.lineWidth = 1 + q() * 2.5;
      const [x, y] = [q() * w, q() * h];
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (q() - 0.5) * 60, y + (q() - 0.5) * 14); c.stroke();
    }
  });
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0, z = 14; z >= -72; z -= 1, i++) {
    pos.push(mid(z) - HW, 0.004, z, mid(z) + HW, 0.004, z);
    uv.push(0, i / 5, 1, i / 5);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const river = new THREE.BufferGeometry();
  river.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  river.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  river.setIndex(idx);
  river.computeVertexNormals();
  put(g, river, new THREE.MeshStandardMaterial({ map: ice, roughness: 0.3, metalness: 0.1 }));

  // the sky: stars, dark hills all round, and the glow of Montreal where the river ends
  const stars = [];
  for (let i = 0; i < 520; i++) {
    const a = r() * PI * 2;
    const up = 0.08 + r() * 0.9;
    const flatR = Math.sqrt(1 - up * up);
    stars.push(Math.cos(a) * flatR * 88, up * 88, Math.sin(a) * flatR * 88);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
  g.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#f4f6f8', size: 0.42, sizeAttenuation: true })));
  const hill = glowing('#122040');
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * PI * 2;
    if (Math.abs(a - PI) < 0.42) continue;          // the river valley stays open
    const rad = 13 + r() * 9;
    put(g, new THREE.SphereGeometry(rad, 12, 8), hill, Math.sin(a) * 66, 0, Math.cos(a) * 66, { s: [1.4, 0.32 + r() * 0.2, 1], receive: false });
  }
  const halo = canvasTexture(256, 128, (c, w, h) => {
    const grad = c.createRadialGradient(w / 2, h, 4, w / 2, h, w / 2);
    grad.addColorStop(0, 'rgba(255, 207, 138, 0.75)');
    grad.addColorStop(0.5, 'rgba(255, 207, 138, 0.22)');
    grad.addColorStop(1, 'rgba(255, 207, 138, 0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
  });
  plane(g, 64, 18, new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false }), 0, 9, -62, { receive: false });
  for (let i = 0; i < 70; i++) box(g, 0.28, 0.28, 0.1, amber, (r() - 0.5) * 34, 0.3 + r() * 2.4, -52 - r() * 6, { receive: false });
  const silver = std('#c9d1d9', { ...flat, metalness: 0.3, roughness: 0.4 });
  for (const [x, z, h] of [[-6, -50, 4.2], [3.5, -53, 5], [10, -51, 3.6]]) {
    box(g, 1.0, h, 1.0, std('#8b8478'), x, h / 2, z);
    cyl(g, 0, 0.8, 2.6, silver, x, h + 1.3, z, { r: [0, PI / 4, 0] }, 4);
    box(g, 0.1, 0.7, 0.1, amber, x, h + 2.9, z, { receive: false });
    box(g, 0.42, 0.1, 0.1, amber, x, h + 3.0, z, { receive: false });
  }

  // pines on both banks, well back from the stops
  function pine(x, z, s, cast = false, lift = 0) {
    cyl(g, 0.1 * s, 0.14 * s, (0.7 + lift) * s, darkWood, x, (0.35 + lift / 2) * s, z, { cast }, 6);
    [[0.95, 1.5, 1.35], [0.75, 1.3, 2.2], [0.5, 1.1, 2.95]].forEach(([rad, h, y], k) =>
      cyl(g, 0, rad * s, h * s, greens[k], x, (y + lift) * s, z, { cast }, 7));
    cyl(g, 0, 0.2 * s, 0.36 * s, white, x, (3.36 + lift) * s, z, {}, 7);
  }
  const keepOut = [[-10.8, -5, 3.6, 9.6], [-10.6, -5.8, -13.6, -9.2], [-10.3, -6.9, -4.1, -0.7], [4.6, 7.4, 0.2, 2.8], [5.6, 9.4, -7.8, -3.8]];
  const free = (x, z) => !keepOut.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  for (let i = 0; i < 96; i++) {
    const z = 13 - r() * 60;
    const side = r() < 0.5 ? -1 : 1;
    const x = mid(z) + side * (HW + 4.8 + r() * (z < -16 ? 26 : 15));
    if (free(x, z)) pine(x, z, 0.9 + r() * 0.9, z > -14 && Math.abs(x) < 12);
  }
  pine(7.4, -5.8, 2.2, true, 0.8);       // landmark: the tall pine
  for (const [x, y, z] of [[6.5, 4.3, -5.2], [8.2, 6.1, -6.4], [7.1, 7.7, -6.0]]) put(g, new THREE.SphereGeometry(0.34, 8, 6), white, x, y, z, { s: [1.4, 0.4, 1.2] });

  // landmark: the camp shanty, with lit windows facing the river
  const logWall = new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasTexture(64, 64, (c, w, h) => {
    c.fillStyle = '#6b4226';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#4a2c16';
    for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 3);
  }) });
  logWall.map.repeat.set(1, 2.5);
  box(g, 3.4, 2.3, 4.6, logWall, -7.6, 1.15, 6.6, { cast: true });
  const gable = new THREE.Shape();
  gable.moveTo(-1.7, 0); gable.lineTo(1.7, 0); gable.lineTo(0, 1.16); gable.lineTo(-1.7, 0);
  for (const z of [4.3, 8.9]) put(g, new THREE.ShapeGeometry(gable), new THREE.MeshStandardMaterial({ color: '#5e3a20', side: THREE.DoubleSide }), -7.6, 2.3, z);
  for (const side of [-1, 1]) box(g, 2.4, 0.18, 5.1, white, -7.6 + side * 0.98, 2.92, 6.6, { r: [0, 0, -side * 0.6], cast: true });
  box(g, 0.08, 1.75, 0.95, darkWood, -5.88, 0.875, 6.6);
  for (const z of [5.15, 8.05]) {
    box(g, 0.06, 0.72, 0.84, amber, -5.88, 1.38, z, { receive: false });
    box(g, 0.08, 0.72, 0.06, darkWood, -5.87, 1.38, z);
    box(g, 0.08, 0.06, 0.84, darkWood, -5.87, 1.38, z);
  }
  box(g, 0.5, 1.3, 0.5, stone, -8.3, 3.2, 7.7, { cast: true });
  box(g, 0.6, 0.1, 0.6, white, -8.3, 3.9, 7.7);
  const smokeMat = new THREE.MeshBasicMaterial({ color: '#8fa0b8', transparent: true, opacity: 0.18, depthWrite: false });
  const smoke = [0, 1, 2, 3].map((k) => put(g, new THREE.SphereGeometry(0.2 + k * 0.06, 10, 8), smokeMat, -8.3, 4.3 + k * 0.7, 7.7, { receive: false }));
  const door = new THREE.PointLight('#ffc27a', 20, 11, 1.6);
  door.position.set(-4.9, 1.7, 6.6);
  g.add(door);

  // landmark: the canoe waiting on the ice
  const hullGeo = new THREE.SphereGeometry(0.5, 18, 8, 0, PI * 2, PI / 2, PI / 2);
  const hp = hullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const u = Math.min(1, Math.abs(hp.getX(i)) / 0.5);
    hp.setXYZ(i, hp.getX(i) * 3.4, (hp.getY(i) / 0.5) * 0.36 * (1 - 0.35 * u * u) + 0.2 * u ** 3, (hp.getZ(i) / 0.5) * 0.42 * (1 - 0.25 * u * u));
  }
  hullGeo.computeVertexNormals();
  const canoe = new THREE.Group();
  canoe.position.set(2.0, 0.37, 7.8);
  canoe.rotation.set(0, 0.9, 0.06);
  g.add(canoe);
  put(canoe, hullGeo, std('#b8793f', { ...flat, side: THREE.DoubleSide }), 0, 0, 0, { cast: true });
  for (const x of [-0.7, 0.7]) box(canoe, 0.06, 0.03, 0.72, darkWood, x, -0.05, 0);
  for (const [x, a] of [[-0.3, 0.2], [0.35, -0.25]]) {
    cyl(canoe, 0.02, 0.02, 1.3, std('#e6cfa0'), x, 0.06, 0.1, { r: [PI / 2 - 0.12, 0, a] }, 6);
    box(canoe, 0.14, 0.02, 0.36, std('#e6cfa0'), x - Math.sin(a) * 0.8, -0.03, 0.9, { r: [-0.12, 0, a] });
  }

  // landmark: the campfire
  for (const a of [0, 1.05, 2.1]) cyl(g, 0.07, 0.07, 1.0, log, 5.9, 0.1, 1.4, { r: [PI / 2, 0, a] }, 6);
  const flames = [['#ff6a1f', 0.26, 0.8, 0], ['#ffb02e', 0.17, 0.6, 0.12], ['#ffd76a', 0.1, 0.4, -0.1]].map(([c, rad, h, dx]) =>
    cyl(g, 0, rad, h, glowing(c), 5.9 + dx, 0.14 + h / 2, 1.4 + dx, { receive: false }, 6));
  const fire = new THREE.PointLight('#ff9a3c', 16, 9, 1.8);
  fire.position.set(5.9, 0.9, 1.4);
  g.add(fire);

  // landmark: the log pile
  [[0.28, [-0.87, -0.29, 0.29, 0.87]], [0.78, [-0.58, 0, 0.58]], [1.28, [-0.29, 0.29]]].forEach(([y, xs]) =>
    xs.forEach((dx) => {
      cyl(g, 0.28, 0.28, 2.4, log, -8.6 + dx, y, -2.4, { r: [PI / 2, 0, 0], cast: true }, 8);
      cyl(g, 0.2, 0.2, 2.42, std('#c9a26a'), -8.6 + dx, y, -2.4, { r: [PI / 2, 0, 0] }, 8);
    }));
  box(g, 1.0, 0.1, 2.3, white, -8.6, 1.6, -2.4);

  // landmark: the chapel
  const wall = std('#d8d0bf');
  box(g, 2.4, 2.2, 3.0, wall, -8.6, 1.1, -11.4, { cast: true });
  for (const side of [-1, 1]) box(g, 2.6, 0.16, 2.0, white, -8.6, 2.62, -11.4 + side * 0.78, { r: [side * 0.55, 0, 0], cast: true });
  box(g, 1.1, 3.7, 1.1, wall, -7.0, 1.85, -11.4, { cast: true });
  cyl(g, 0, 0.86, 1.9, silver, -7.0, 4.65, -11.4, { r: [0, PI / 4, 0], cast: true }, 4);
  box(g, 0.07, 0.6, 0.07, amber, -7.0, 5.9, -11.4, { receive: false });
  box(g, 0.34, 0.07, 0.07, amber, -7.0, 6.0, -11.4, { receive: false });
  box(g, 0.06, 1.4, 0.6, darkWood, -6.44, 0.7, -11.4);
  box(g, 0.06, 0.6, 0.36, amber, -6.44, 2.5, -11.4, { receive: false });

  // the stops: left and right banks in turn, the last one on the ice facing the city
  const stops = [
    stop(-3.2, 6.5, 1, 0), stop(5.0, 4.5, -1, 0), stop(-2.9, 1.5, 1, 0), stop(3.7, 0.2, -1, 0),
    stop(2.4, -3.6, -1, 0), stop(-5.0, -4.8, 1, 0), stop(-3.5, -8.2, 1, 0), stop(0.8, -11.2, 0, 1),
  ];
  // a lantern on a post behind each stop, a little to one side
  for (const s of stops) {
    const x = s.pos.x - s.view.x * 1.7 + s.view.z * 1.25;
    const z = s.pos.z - s.view.z * 1.7 - s.view.x * 1.25;
    cyl(g, 0.04, 0.055, 1.75, darkWood, x, 0.875, z, { cast: true }, 6);
    box(g, 0.2, 0.26, 0.2, amber, x, 1.72, z, { receive: false });
    cyl(g, 0, 0.19, 0.14, darkWood, x, 1.92, z, { r: [0, PI / 4, 0] }, 4);
    const l = new THREE.PointLight('#ffcf8a', 9, 7.5, 1.7);
    l.position.set(x, 1.7, z);
    g.add(l);
  }

  // night light that still shows the objects clearly: cool from above, warm from the lanterns
  g.add(new THREE.HemisphereLight('#a9c0ea', '#56637f', 1.2));
  sun(g, '#c3d4fb', 1.25, V(-6, 13, 7), 17);
  const fill = new THREE.DirectionalLight('#dbe6ff', 0.45);
  fill.position.set(5, 6, -8);
  g.add(fill);

  return {
    group: g,
    stops,
    entrance: V(0.8, 0, 9.4),
    overview: { pos: V(1, 9, 15), look: V(0, 0, -3) },
    clamp: rectClamp(-5.2, 6.6, -13, 10.8),
    update: (t) => {
      fire.intensity = 15 + Math.sin(t * 11) * 2.2 + Math.sin(t * 5.3) * 1.6;
      flames.forEach((f, k) => { f.scale.y = 1 + Math.sin(t * 9 + k * 2) * 0.16; });
      smoke.forEach((m, k) => {
        const rise = (t * 0.25 + k / 4) % 1;
        m.position.set(-8.3 + rise * 0.7, 4.2 + rise * 2.6, 7.7);
        m.scale.setScalar(0.7 + rise * 1.1);
      });
    },
  };
}

export const SETTINGS = { observatory, library, museum, studio, camp };

/** Free the GPU memory of a setting that is being replaced. */
export function disposeSetting(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      m.map?.dispose();
      m.dispose();
    }
    o.dispose?.();
  });
}
