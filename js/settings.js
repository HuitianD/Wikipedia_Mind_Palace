// Palace settings: each one is a different building, not a recoloured box.
// A setting builds its own architecture and lights and tells the room where the
// stops are, which way each stop faces, where the visitor enters and where they
// may walk. In every building a reader can be given, the stops run clockwise from the
// left of the entrance, in the order of the article, so the next stop is always the next
// one along.
//
// build() returns:
//   group     THREE.Group with all meshes and lights
//   stops     up to 8 × { pos: Vector3, view: Vector3 (unit, towards the viewer), maxDist? }
//   entrance  where the visitor stands on entering
//   overview  { pos, look, zoom? } camera pose that shows the whole room
//   clamp(p)  keeps a walking position inside the building
//   path?(a, b, k, out) camera route between two points, when a straight line would hit something
//   update?(t, dt, backdrop) per-frame animation, with the current choice position if any
import * as THREE from 'three';

import { PI, V, std, glowing, put, box, cyl, plane, FLOOR, rng, canvasTexture, sun, stop, rectClamp } from './rooms/common.js';
import { library } from './rooms/library.js';
import { observatory } from './rooms/observatory.js';
import { museum } from './rooms/museum.js';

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
