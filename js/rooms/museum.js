import * as THREE from 'three';
import { PI, V, std, glowing, put, box, cyl, plane, FLOOR, CEIL, rng, canvasTexture, tiled,
  sun, stop, rectClamp, groupAt, batchBoxes, wash } from './common.js';

// Met Open Access. The aspect ratios are those of the local images, including
// any margins in the original photographs. See assets/gallery/README.md.
const works = [
  [436532, 502 / 625, 'Vincent van Gogh', 'Self-Portrait with a Straw Hat', '1887'],
  [436535, 599 / 477, 'Vincent van Gogh', 'Wheat Field with Cypresses', '1889'],
  [437984, 496 / 624, 'Vincent van Gogh', 'La Berceuse', '1889'],
  [437654, 600 / 401, 'Georges Seurat', 'Circus Sideshow', '1887–88'],
  [438817, 579 / 624, 'Edgar Degas', 'The Dance Class', '1874'],
  [436121, 600 / 488, 'Edgar Degas', 'A Woman Seated beside a Vase of Flowers', '1865'],
  [459080, 482 / 624, 'Hans Holbein the Younger', 'Erasmus of Rotterdam', 'ca. 1532'],
  [10457, 600 / 405, 'William P. Chappel', 'Old Ferry Stairs', '1870s'],
  [10497, 599 / 409, 'Thomas Cole', 'The Oxbow', '1836'],
  [436105, 599 / 399, 'Jacques Louis David', 'The Death of Socrates', '1787'],
];

function limestone() {
  return canvasTexture(512, 512, (c, w, h) => {
    const r = rng(46);
    c.fillStyle = '#ddd4c4';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 256, y = i < 2 ? 0 : 256;
      c.fillStyle = ['#e2d8ca', '#ede4d6', '#e9dfcf', '#e3daca'][i];
      c.fillRect(x, y, 255, 255);
      c.strokeStyle = '#b9b1a5';
      c.strokeRect(x, y, 256, 256);
    }
    for (let i = 0; i < 65; i++) {
      c.beginPath();
      let x = r() * 600, y = r() * 510;
      c.moveTo(x, y);
      for (let j = 0; j < 18; j++) {
        x -= r() * 10; y += (r() - 0.19) * 9;
        c.lineTo(x, y);
      }
      c.lineWidth = r() * 2;
      c.strokeStyle = 'rgba(145,126,98,.09)';
      c.stroke();
    }
  });
}

function plaque(artist, title, date) {
  const map = canvasTexture(512, 216, (c, w, h) => {
    c.fillStyle = '#faf5e9'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#212927';
    c.font = 'bold 32px Georgia, serif'; c.fillText(artist, 28, 61, 452);
    c.font = 'italic 28px Georgia, serif'; c.fillText(title, 28, 112, 452);
    c.font = '24px sans-serif'; c.fillText(date, 28, 170, 452);
  });
  return new THREE.MeshBasicMaterial({ map });
}

// A faceted bronze stag on the longitudinal axis. Antlers, legs and neck
// are tapered segments so the silhouette reads from both sides of the hall.
function stag(g) {
  const bronze = std('#966440', { flatShading: true, metalness: 0.47, roughness: 0.36 });
  const patina = std('#503b30', { flatShading: true, metalness: 0.38, roughness: 0.41 });
  const eye = std('#160d0c');
  function form(x, y, z, a, b, c, tilt = 0, mat = bronze) {
    put(g, new THREE.IcosahedronGeometry(1, 1), mat, x, y, z, { s: [a, b, c], r: [0, 0, tilt], cast: true });
  }
  function limb(points, mat = bronze) {
    for (let i = 1; i < points.length; i++) {
      const a = V(...points[i - 1]), b = V(...points[i]);
      const mid = a.clone().lerp(b, 0.5);
      const rod = cyl(g, points[i][3], points[i - 1][3], a.distanceTo(b), mat, mid.x, mid.y, mid.z, { cast: true }, 9);
      rod.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize());
    }
  }
  form(0, 1.44, 0, 1.01, 0.46, 0.37);
  form(0.62, 1.46, 0, 0.45, 0.55, 0.41);
  form(-0.7, 1.48, 0, 0.48, 0.53, 0.41);
  form(-1.12, 1.49, 0, 0.12, 0.29, 0.12, -0.48);
  limb([[0.57, 1.51, 0, 0.42], [0.94, 2.13, 0, 0.28], [1.02, 2.61, 0, 0.19]]);
  form(1.14, 2.59, 0, 0.37, 0.24, 0.23, -0.09);
  limb([[1.23, 2.58, 0, 0.2], [1.65, 2.49, 0, 0.105]]);
  form(1.65, 2.5, 0, 0.09, 0.08, 0.12, 0, patina);
  for (const s of [-1, 1]) {
    const z = 0.22 * s;
    const x = 0.72 + 0.16 * s;
    const rear = -0.8 - 0.22 * s;
    form(x, 1.36, z, 0.2, 0.44, 0.16, -0.12);
    limb([[x, 1.28, z, 0.14], [x + 0.03, 0.75, z, 0.081], [x + 0.12 * s, 0.14, z, 0.05]]);
    form(-0.71, 1.3, z, 0.3, 0.43, 0.22, 0.36);
    limb([[-0.66, 1.32, z, 0.22], [-0.53, 1.02, z, 0.16], [rear, 0.64, z, 0.08], [rear - 0.04, 0.13, z, 0.05]]);
    for (const hoof of [x + 0.12 * s, rear - 0.04]) form(hoof + 0.02, 0.09, z, 0.11, 0.1, 0.08, 0, patina);
    form(1.26, 2.66, 0.19 * s, 0.047, 0.047, 0.037, 0, eye);
    form(0.87, 2.71, 0.22 * s, 0.23, 0.085, 0.1, -0.57);
    limb([[1.06, 2.69, 0.12 * s, 0.076], [1, 2.95, 0.34 * s, 0.064], [0.63, 3.31, 0.56 * s, 0.051],
      [0.44, 3.66, 0.73 * s, 0.037], [0.33, 4.02, 0.78 * s, 0.002]]);
    limb([[1, 2.95, 0.34 * s, 0.049], [1.24, 3.12, 0.42 * s, 0.033], [1.37, 3.39, 0.47 * s, 0.002]]);
    limb([[0.63, 3.31, 0.56 * s, 0.044], [0.78, 3.51, 0.64 * s, 0.034], [0.83, 3.86, 0.66 * s, 0.002]]);
    limb([[0.44, 3.66, 0.73 * s, 0.032], [0.08, 3.92, 0.88 * s, 0.002]]);
  }
}

export function museum() {
  const g = new THREE.Group();
  const W = 8.6, L = 13.5, H = 8.2;
  const ivory = std('#f5ead7'), trim = std('#cebda5'), bronze = std('#524133');
  const green = std('#224849'), deep = std('#183234');
  const gold = std('#e3b86b', { metalness: 0.35, roughness: 0.42 });
  const stone = std('#f7f4e9', { map: tiled(limestone(), 8, 12.5), roughness: 0.44 });
  const shadow = wash('#1b191b', 0.56), light = wash('#ffe7ae', 0.29, true);
  const bulb = glowing('#fff4d1');
  plane(g, 2 * W, 2 * L, stone, 0, 0, 0, { r: FLOOR });
  for (const s of [-1, 1]) {
    for (const [offset, width, mat] of [[0, 0.18, deep], [0.2, 0.05, bronze], [-0.2, 0.04, bronze]]) {
      plane(g, width, 22.9, mat, s * (3.15 + offset), 0.004, 0, { r: FLOOR });
      plane(g, 6.3 + 2 * offset, width, mat, 0, 0.005, s * (11.25 + offset), { r: FLOOR });
    }
  }

  // Recessed roof lantern with transverse beams and clerestory glass.
  plane(g, W * 2, L * 2, ivory, 0, H, 0, { r: CEIL });
  plane(g, 7.8, 23, glowing('#f2faff'), 0, H - 0.02, 0, { r: CEIL });
  for (let x = -3.9; x < 4; x += 1.3) box(g, 0.07, 0.15, 23, bronze, x, H - 0.1, 0);
  for (let z = -11.25; z <= 11.25; z += 1.125) box(g, 7.8, 0.17, 0.07, bronze, 0, H - 0.11, z);
  for (const s of [-1, 1]) {
    box(g, 0.54, 0.66, 27, ivory, s * 4.14, H - 0.33, 0);
    box(g, 0.69, 0.08, 27, trim, s * 4.14, H - 0.65, 0);
  }

  const loader = new THREE.TextureLoader();
  function display(parent, index, x, y, width) {
    const [id, aspect, artist, title, date] = works[index];
    const h = Math.min(width / aspect, 2.65), w = h * aspect;
    const f = groupAt(parent, x, y, 0.08);
    const map = loader.load(new URL('../../assets/gallery/' + id + '.jpg', import.meta.url).href);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    plane(f, w + 1.7, h + 1.8, shadow, 0, -0.2, -0.06);
    for (const [extra, mat, z] of [[0.38, bronze, 0], [0.32, gold, 0.04], [0.2, bronze, 0.06], [0.11, gold, 0.08]]) {
      box(f, w + extra, h + extra, 0.09, mat, 0, 0, z);
    }
    const painting = plane(f, w, h, new THREE.MeshBasicMaterial({ map, toneMapped: false }), 0, 0, 0.132);
    plane(f, 0.74, 0.312, plaque(artist, title, date), w / 2 - 0.16, -h / 2 - 0.51, 0.01);
    box(f, 0.05, 0.06, 0.48, bronze, 0, h / 2 + 0.38, 0.17);
    box(f, 1.08, 0.12, 0.18, gold, 0, h / 2 + 0.36, 0.39);
    box(f, 1, 0.04, 0.15, bulb, 0, h / 2 + 0.29, 0.39);
    plane(f, 4.8, 4.5, light, 0, h / 2 - 0.26, -0.04);
    return painting.material;
  }
  function cornice(wall, length) {
    box(wall, length, H, 0.2, green, 0, H / 2, -0.1);
    for (const [y, h, d, mat] of [[0.54, 1.08, 0.13, ivory], [0.13, 0.26, 0.22, trim],
      [1.12, 0.12, 0.21, trim], [1.22, 0.052, 0.23, gold], [6.44, 0.24, 1.05, trim],
      [6.95, 0.8, 0.92, ivory], [6.75, 0.05, 0.97, gold], [7.41, 0.17, 1.18, trim],
      [7.58, 0.18, 1.36, ivory], [7.92, 0.55, 0.78, trim]]) {
      box(wall, length, h, d, mat, 0, y, d / 2);
    }
    plane(wall, 1.6 * length, 4, shadow, 0, 0.008, 0, { r: FLOOR });
  }
  function column(wall, x) {
    const col = groupAt(wall, x, 0, 0.58);
    for (const [y, h, w, mat] of [[0.17, 0.34, 1, trim], [0.45, 0.22, 0.91, ivory],
      [5.98, 0.22, 0.89, ivory], [6.2, 0.25, 1.04, trim]]) box(col, w, h, w, mat, 0, y, 0);
    cyl(col, 0.32, 0.39, 5.36, ivory, 0, 3.23, 0, {}, 24);
    for (let i = 0; i < 16; i++) {
      const flute = groupAt(col, 0, 0, 0, i * PI / 8);
      box(flute, 0.054, 5, 0.06, ivory, 0, 3.2, 0.355, { r: [-0.013, 0, 0] });
    }
    for (const y of [0.66, 5.78]) cyl(col, 0.44, 0.45, 0.16, gold, 0, y, 0, {}, 32);
    plane(col, 3, 2.8, shadow, 0, 0.009, 0, { r: FLOOR });
  }

  const bays = [6.75, 2.25, -2.25, -6.75];
  const stops = [], paintings = [];
  for (const side of [-1, 1]) {
    const wall = groupAt(g, side * W, 0, 0, -side * PI / 2);
    cornice(wall, L * 2);
    for (let x = -9; x <= 9; x += 4.5) column(wall, x);
    for (const z of side < 0 ? bays : [...bays].reverse()) {
      const x = side * z;
      put(wall, new THREE.TorusGeometry(2.25, 0.135, 8, 42, PI), ivory, x, 4.11, 0.58);
      put(wall, new THREE.TorusGeometry(2.05, 0.027, 6, 42, PI), gold, x, 4.11, 0.58);
      paintings.push(display(wall, stops.length, x, 3.39, 2.93));
      const px = side * 5.2;
      plane(g, 3.7, 3.7, shadow, px, 0.009, z, { r: FLOOR });
      for (const [radius, y, h, mat] of [[1.18, 0.06, 0.12, deep], [1.15, 0.14, 0.04, gold], [1.12, 0.21, 0.1, ivory]]) {
        cyl(g, radius, radius, h, mat, px, y, z, {}, 48);
      }
      stops.push(stop(px, z, -side, 0, { y: 0.26 }));
    }
  }

  const rear = groupAt(g, 0, 0, -L);
  cornice(rear, 2 * W);
  for (const s of [-1, 1]) {
    column(rear, s * 3.05);
    display(rear, s < 0 ? 8 : 9, s * 5.75, 3.57, 3.82);
  }
  put(rear, new THREE.CircleGeometry(2.28, 80), deep, 0, 3.6, 0.04);
  for (const radius of [2.17, 2.28]) put(rear, new THREE.TorusGeometry(radius, 0.034, 8, 80), gold, 0, 3.6, 0.08);
  plane(rear, 5.5, 5.5, light, 0, 3.65, 0.15);
  const exhibit = groupAt(rear, 0, 0, 2.68);
  for (const [w, h, y, mat] of [[4.2, 0.18, 0.09, trim], [3.94, 0.96, 0.66, ivory], [4.08, 0.09, 1.185, gold], [4.18, 0.1, 1.28, deep]]) {
    box(exhibit, w, h, w * 0.52, mat, 0, y, 0, { cast: true });
  }
  plane(exhibit, 1.02, 0.43, plaque('The Stag', 'Mind Palace', 'Bronze study'), 1.11, 0.73, 1.03);
  stag(groupAt(exhibit, 0, 1.33, 0, -0.54));
  const velvet = std('#972639');
  for (const x of [-2.6, 0, 2.6]) {
    cyl(exhibit, 0.12, 0.2, 0.095, gold, x, 0.05, 1.72);
    cyl(exhibit, 0.034, 0.05, 0.94, gold, x, 0.51, 1.72);
    put(exhibit, new THREE.SphereGeometry(0.087, 12, 8), gold, x, 1, 1.72);
    if (x === 2.6) continue;
    const rope = new THREE.QuadraticBezierCurve3(V(x, 0.92, 1.72), V(x + 1.3, 0.24, 1.72), V(x + 2.6, 0.92, 1.72));
    put(exhibit, new THREE.TubeGeometry(rope, 18, 0.036, 8), velvet);
  }
  const front = groupAt(g, 0, 0, L, PI);
  cornice(front, 2 * W);
  box(front, 3.8, 4.6, 0.48, trim, 0, 2.3, 0.24);
  for (const s of [-1, 1]) {
    box(front, 1.56, 4.28, 0.16, bronze, s * 0.8, 2.14, 0.48);
    box(front, 0.06, 0.86, 0.13, gold, s * 0.22, 1.46, 0.6);
    column(front, s * 2.3);
  }
  g.add(new THREE.HemisphereLight('#fffbf2', '#c8bba7', 1.54));
  sun(g, '#ffefd9', 1.58, V(-6, 15, 5), 17);
  const key = new THREE.PointLight('#ffdfac', 64, 10, 1.8);
  key.position.set(1.8, 5.9, -8.9);
  const fill = new THREE.DirectionalLight('#fff8ef', 0.68);
  fill.position.set(6, 4, 0);
  g.add(key, fill);
  batchBoxes(g);
  return {
    group: g, stops,
    entrance: V(0, 0, 11.72),
    overview: { pos: V(0, 4.45, 12.15), look: V(0, 1.6, -2), zoom: 0.78 },
    clamp: rectClamp(-7, 7, -8.35, 12.22),
    // Only soften the painting immediately behind the floating choices.
    update(t, dt, backdrop) {
      paintings.forEach((mat, i) => {
        const target = stops[i].pos === backdrop ? 0.18 : 1;
        mat.color.setScalar(THREE.MathUtils.damp(mat.color.r, target, 7, dt));
      });
    },
  };
}
