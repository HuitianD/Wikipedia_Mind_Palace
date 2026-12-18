import * as THREE from 'three';
import { PI, V, std, glowing, put, box, cyl, plane, FLOOR, rng, canvasTexture,
  sun, stop, groupAt, batchBoxes, wash } from './common.js';

// Equirectangular sky, seen from inside the sphere. Keep the mountain
// ridges below the stars and close the panorama at the entrance meridian.
function nightSky(g) {
  const r = rng(77);
  const map = canvasTexture(4096, 1280, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of [[0, '#060924'], [0.48, '#111838'], [0.69, '#203969'],
      [0.79, '#61679b'], [0.85, '#d69699'], [1, '#261b43']]) sky.addColorStop(at, color);
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    // A band of stardust with clusters of different sizes.
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4200; i++) {
      const x = r() * w;
      const y = h * (0.53 + 0.23 * Math.sin(2 * PI * x / w)) + (r() + r() + r() - 1.5) * 90;
      const size = 2 + r() ** 3 * 64;
      const dust = c.createRadialGradient(x, y, 0, x, y, size);
      dust.addColorStop(0, i % 2 ? 'rgba(97,68,158,.054)' : 'rgba(67,145,180,.046)');
      dust.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = dust;
      c.fillRect(x - size, y - size, size * 2, size * 2);
      c.fillStyle = 'rgba(192,212,252,.64)';
      c.fillRect(x, y, 1.2, 1.2);
    }
    for (let i = 0; i < 8300; i++) {
      const x = r() * w, y = (0.08 + r() * 0.74) * h;
      const size = 0.6 + r() ** 8 * 2.5;
      c.fillStyle = i % 4 ? '#c6e2ff' : '#ffebc3';
      c.fillRect(x, y, size, size);
      if (size > 2.7) {
        c.fillStyle = 'rgba(176,210,255,.33)';
        c.fillRect(x - 5, y + 1, 13, 1); c.fillRect(x + 1, y - 5, 1, 13);
      }
    }
    c.globalCompositeOperation = 'source-over';
    ['#464978', '#292e59', '#111a3a'].forEach((color, i) => {
      c.fillStyle = color;
      c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) {
        const a = 2 * PI * x / w;
        const y = 1020 + i * 42 + 30 * Math.sin(11 * a + i) + 18 * Math.cos(23 * a - i) + 8 * Math.sin(61 * a) + r() * 9;
        c.lineTo(x, y);
      }
      c.lineTo(w, h); c.fill();
    });
    for (let i = 0; i < 55; i++) {
      const x = r() * w;
      c.fillStyle = '#f3b778';
      for (let j = 0; j < 18; j++) c.fillRect(x + 85 * r(), 1099 + 18 * r() + j, r() * 3, 1.4);
    }
  });
  put(g, new THREE.SphereGeometry(74, 96, 48, 0, 2 * PI, 0, 1.84),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, toneMapped: false }));
  const moon = groupAt(g, -13.5, 24, -53, 0.25);
  plane(moon, 31, 31, wash('#bbe3ff', 0.53, true), 0, 0, -0.15);
  const lunar = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#fffbe3'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = 'rgba(137,157,190,.13)';
      c.beginPath(); c.arc(w * r(), h * r(), 2 + r() * 24, 0, 2 * PI); c.fill();
    }
  });
  put(moon, new THREE.CircleGeometry(3.45, 64), new THREE.MeshBasicMaterial({ map: lunar, toneMapped: false }));

  const stars = [], lines = [];
  for (let i = 0; i < 16; i++) {
    let a = i * PI / 8;
    let el = 0.32 + r() * 0.74;
    for (let j = 0; j < 6; j++) {
      const p = V(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)).multiplyScalar(64);
      if (j) lines.push(stars.at(-1), p);
      stars.push(p);
      a += r() * 0.087; el += (r() - 0.5) * 0.19;
    }
  }
  g.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(stars), new THREE.PointsMaterial({ color: '#f6faff', size: 0.42 })));
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: '#a6d5ff', transparent: true, opacity: 0.48 })));
}

function dial() {
  return canvasTexture(1536, 1536, (c, w, h) => {
    c.translate(w / 2, h / 2);
    const blue = c.createRadialGradient(0, 0, 5, 0, 0, w / 2);
    blue.addColorStop(0, '#182744'); blue.addColorStop(0.53, '#384766'); blue.addColorStop(1, '#1c2946');
    c.fillStyle = blue; c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = '#d9ac61';
    for (const radius of [128, 133, 286, 312, 318, 414, 691, 697, 729]) {
      c.lineWidth = radius === 312 ? 4 : 2;
      c.beginPath(); c.arc(0, 0, radius, 0, 2 * PI); c.stroke();
    }
    for (let i = 0; i < 180; i++) {
      c.rotate(PI / 90);
      c.fillStyle = '#ebc87f';
      for (const y of [292, 704]) c.fillRect(-1, y, 2, i % 5 ? 8 : 16);
    }
    for (let i = 0; i < 16; i++) {
      const tip = i % 2 ? 214 : 283;
      for (const sign of [-1, 1]) {
        c.fillStyle = sign === 1 ? '#d3af76' : '#765849';
        c.beginPath(); c.moveTo(0, -tip); c.lineTo(sign * 23, -135); c.lineTo(0, -135); c.fill();
      }
      if (i % 4 === 0) {
        c.fillStyle = '#efd299';
        c.font = '44px Georgia, serif'; c.textAlign = 'center';
        c.fillText('NESW'[i / 4], 0, -348);
      }
      c.rotate(PI / 8);
    }
  });
}

function telescope(g, brass, iron) {
  const pier = groupAt(g, 0, 0, 0, -0.91);
  cyl(pier, 1.53, 1.65, 0.22, iron, 0, 0.11, 0, {}, 64);
  cyl(pier, 1.39, 1.46, 0.13, brass, 0, 0.28, 0, {}, 64);
  cyl(pier, 1.29, 1.4, 0.16, iron, 0, 0.42, 0, {}, 64);
  cyl(pier, 0.39, 0.74, 1.65, iron, 0, 1.32, 0, { cast: true });
  for (const [y, radius] of [[0.56, 0.8], [0.77, 0.74], [1.96, 0.49], [2.18, 0.65]]) {
    cyl(pier, radius, radius, 0.12, brass, 0, y, 0);
  }
  for (const side of [-1, 1]) {
    box(pier, 0.17, 0.87, 0.49, iron, side * 0.51, 2.55, 0, { cast: true });
    for (const [x, radius, mat] of [[0.57, 0.4, brass], [0.66, 0.31, iron], [0.71, 0.14, brass]]) {
      cyl(pier, radius, radius, 0.14, mat, side * x, 2.94, 0, { r: [0, 0, PI / 2] }, 32);
    }
  }
  const tube = groupAt(pier, 0, 2.94, 0);
  tube.rotation.x = -0.99;
  cyl(tube, 0.46, 0.28, 5, std('#d7e1ea', { roughness: 0.4 }), 0, 0.85, 0, { cast: true }, 32);
  for (const y of [-1.63, -1.4, -0.36, 0.38, 2.47, 2.68, 3.32]) {
    const rad = 0.37 + y * 0.036;
    cyl(tube, rad, rad, 0.12, brass, 0, y, 0, {}, 32);
  }
  cyl(tube, 0.55, 0.49, 0.64, iron, 0, 3.68, 0, { cast: true }, 32);
  cyl(tube, 0.58, 0.58, 0.1, brass, 0, 4, 0, {}, 32);
  cyl(tube, 0.49, 0.49, 0.03, std('#3b96bc', { roughness: 0.16 }), 0, 4.05, 0, {}, 32);
  cyl(tube, 0.28, 0.15, 0.38, iron, 0, -1.86, 0);
  cyl(tube, 0.12, 0.12, 0.45, brass, 0, -2.2, 0);
  cyl(tube, 0.14, 0.16, 0.18, iron, 0, -2.45, 0);
  cyl(tube, 0.09, 0.07, 1.65, brass, 0, -0.46, 0.54);
  for (const y of [-0.96, 0.16]) box(tube, 0.07, 0.07, 0.24, iron, 0, y, 0.42);
}

export function observatory() {
  const g = new THREE.Group();
  const R = 12, H = 7.4;
  const brass = std('#eab36a', { metalness: 0.42, roughness: 0.39, emissive: '#593113' });
  const iron = std('#233353', { metalness: 0.26, roughness: 0.48 });
  const stone = std('#354469'), lamp = glowing('#ffdc95');
  const halo = wash('#fda742', 0.55, true);
  nightSky(g);
  put(g, new THREE.CircleGeometry(R, 120), std('#ffffff', { map: dial(), roughness: 0.54 }), 0, 0, 0, { r: FLOOR });
  plane(g, 5.6, 5.6, wash('#090d22', 0.92), 0, 0.007, 0, { r: FLOOR });
  // An open dome with a low parapet leaves the horizon visible at eye level.
  for (const [radius, thickness, y, mat] of [[R, 0.15, 0.17, stone], [R, 0.055, 1.03, brass],
    [R, 0.19, H, iron], [R, 0.047, H - 0.23, brass], [2.55, 0.13, H + 5.86, brass]]) {
    put(g, new THREE.TorusGeometry(radius, thickness, 8, 120), mat, 0, y, 0, { r: FLOOR });
  }
  for (let i = 0; i < 10; i++) {
    const sector = groupAt(g, 0, 0, 0, i * PI / 5);
    cyl(sector, 0.17, 0.24, H, iron, 0, H / 2, R);
    for (const y of [0.31, 1.09, H - 0.28]) cyl(sector, 0.32, 0.36, 0.26, brass, 0, y, R);
    put(sector, new THREE.TorusGeometry(R, 0.12, 8, 36, Math.acos(2.55 / R)), brass, 0, H, 0,
      { r: [0, -PI / 2, 0], s: [1, 0.5, 1] });
    box(sector, 0.1, 0.09, 0.58, brass, 0, 1.55, R - 0.23);
    cyl(sector, 0.13, 0.13, 0.54, lamp, 0, 1.87, R - 0.46);
    for (const y of [1.57, 2.17]) cyl(sector, 0.17, 0.2, 0.09, brass, 0, y, R - 0.46);
    plane(sector, 2.6, 2.6, halo, 0, 1.87, R - 0.62, { r: [0, PI, 0] });
    for (let k = 1; k < 12; k++) {
      const a = k * PI / 60;
      box(sector, 0.04, 0.93, 0.04, iron, R * Math.sin(a), 0.56, R * Math.cos(a));
    }
  }
  telescope(g, brass, iron);
  const stops = Array.from({ length: 8 }, (_, i) => {
    const a = (1.5 + i) * PI / 5;
    return stop(-8.3 * Math.sin(a), 8.3 * Math.cos(a), Math.sin(a), -Math.cos(a), { maxDist: 5.7 });
  });
  g.add(new THREE.HemisphereLight('#c8d8ff', '#5e6489', 1.43));
  sun(g, '#b9d7ff', 2.2, V(-7, 12, -8), 14);
  for (const x of [-5, 5]) {
    const fill = new THREE.PointLight('#ffcd88', 35, 16, 1.65);
    fill.position.set(x, 4.6, 4);
    g.add(fill);
  }
  batchBoxes(g);
  return {
    group: g, stops,
    entrance: V(0, 0, 10.8),
    overview: { pos: V(0, 5.3, 11.15), look: V(0, 1.75, -1), zoom: 0.75 },
    clamp(p) {
      const r = Math.hypot(p.x, p.z);
      if (!r) p.z = 2.6;
      else {
        const k = THREE.MathUtils.clamp(r, 2.6, R - 0.95) / r;
        p.x *= k;
        p.z *= k;
      }
    },
    // camera flights circle the telescope instead of cutting through it
    path(a, b, k, out) {
      const ra = Math.hypot(a.x, a.z);
      const rb = Math.hypot(b.x, b.z);
      const ta = Math.atan2(a.x, a.z);
      let d = Math.atan2(b.x, b.z) - ta;
      d = ((d + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
      const r = THREE.MathUtils.lerp(ra, rb, k);
      return out.set(Math.sin(ta + d * k) * r, THREE.MathUtils.lerp(a.y, b.y, k), Math.cos(ta + d * k) * r);
    },
  };
}

