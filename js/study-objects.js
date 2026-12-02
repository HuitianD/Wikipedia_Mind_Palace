// 3D models made for one article: the study's Chasse-galerie palace. Each stop of that
// palace offers five of these instead of objects from the general kit. The five follow
// the text in order: each stands for one run of sentences, and together they cover the
// stop. They are objects only: no words, numbers or dates are written on them.
// Names and descriptions are in catalog.js (STUDY_OBJECTS). objects.js hands over its
// building blocks and adds these builders to its own, so buildObject(id) finds them.
import * as THREE from 'three';

export function studyBuilders(kit) {
  const { mesh, box, cyl, sph, ball, cone, tor, oct, dod, glow, metal, gold, glass, PI, rng, G, at, plinth, table, pole } = kit;

  // ---- pictures on flat faces --------------------------------------------------------
  // Pictures only. The objects carry no words, numbers or dates: an object should remind
  // the reader of a part of the text, not show it to them again.
  function picture({ w = 512, h = 512, bg = '#f6f0e0', border = null, draw = null } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = Math.min(w, h) * 0.025;
      g.strokeRect(w * 0.05, h * 0.04, w * 0.9, h * 0.92);
    }
    if (draw) draw(g, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const faceMat = (map, lit) => new THREE.MeshStandardMaterial({ map, roughness: 0.8, ...(lit ? { emissive: '#ffffff', emissiveMap: map, emissiveIntensity: lit } : {}) });
  const place = (m, x, y, z, r) => { m.position.set(x, y, z); if (r) m.rotation.set(r[0], r[1], r[2]); return m; };

  /** A flat face with a picture, wd × ht, looking along +z. */
  function plate(wd, ht, x, y, z, o = {}) {
    const { r, lit, ...t } = o;
    const map = picture({ w: 512, h: Math.max(64, Math.round(512 * ht / wd)), ...t });
    return place(new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), faceMat(map, lit)), x, y, z, r);
  }
  /** A round face with a picture. */
  function disc(rad, x, y, z, o = {}) {
    const { r, lit, ...t } = o;
    return place(new THREE.Mesh(new THREE.CircleGeometry(rad, 40), faceMat(picture(t), lit)), x, y, z, r);
  }
  /** A label wrapped round a bottle, centred on the side that faces +z. */
  function wrapLabel(rad, ht, arc, x, y, z, o = {}) {
    const map = picture({ w: 512, h: Math.max(64, Math.round(512 * ht / (rad * arc))), ...o });
    return place(new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, ht, 24, 1, true, -arc / 2, arc), faceMat(map)), x, y, z);
  }
  /** Printed rules across a cover: lines, not letters. ys are shares of the height. */
  function rules(g, w, h, ys, color) {
    g.strokeStyle = color;
    g.lineWidth = h * 0.012;
    g.lineCap = 'round';
    for (const y of ys) { g.beginPath(); g.moveTo(w * 0.22, h * y); g.lineTo(w * 0.78, h * y); g.stroke(); }
  }
  function fourStar(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 ? r * 0.3 : r;
      g.lineTo(x + Math.sin(i * Math.PI / 4) * rad, y - Math.cos(i * Math.PI / 4) * rad);
    }
    g.fill();
  }

  /** A canoe seen from the side, for covers, labels and screens. crew: [[x, colour], …] */
  function drawCanoe(g, cx, cy, L, color, crew = []) {
    g.save();
    g.translate(cx, cy);
    g.scale(L / 120, L / 120);
    for (const [x, c] of crew) {
      g.fillStyle = c;
      g.fillRect(x - 7, -8, 14, 18);
      g.beginPath(); g.arc(x, -15, 7, 0, 7); g.fill();
      g.beginPath(); g.moveTo(x - 7, -19); g.lineTo(x, -35); g.lineTo(x + 7, -19); g.fill();
    }
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-60, -12); g.quadraticCurveTo(-48, 0, -36, 0); g.lineTo(36, 0); g.quadraticCurveTo(48, 0, 60, -12);
    g.quadraticCurveTo(52, 18, 26, 18); g.lineTo(-26, 18); g.quadraticCurveTo(-52, 18, -60, -12);
    g.fill();
    g.restore();
  }
  function nightSky(g, w, h, moonX = 0.74, moonY = 0.28) {
    g.fillStyle = '#2b3350';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f7ecb5';
    g.beginPath(); g.arc(w * moonX, h * moonY, Math.min(w, h) * 0.13, 0, 7); g.fill();
    g.fillStyle = '#ffffff';
    for (const [x, y] of [[0.15, 0.2], [0.32, 0.1], [0.5, 0.26], [0.1, 0.55], [0.9, 0.6], [0.6, 0.12]]) g.fillRect(w * x, h * y, w * 0.012, w * 0.012);
  }
  const CREW = [[-26, '#c0283a'], [0, '#e0b040'], [26, '#4a7ab5']];

  // ---- shared 3D pieces ------------------------------------------------------------
  /** A canoe along x. Its rim is at y = 0, the bottom about 0.28 below. */
  function canoe(len = 1.6, color = '#b8793f', trim = '#5a361f', o = {}) {
    const W = 0.26;
    const D = 0.28;
    const bend = (geo) => {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = Math.min(1, Math.abs(p.getX(i)) / 0.5);
        p.setXYZ(i, p.getX(i) * len, (p.getY(i) / 0.5) * D * (1 - 0.35 * u * u) + 0.5 * D * u ** 3, (p.getZ(i) / 0.5) * W * (1 - 0.25 * u * u));
      }
      geo.computeVertexNormals();
      return geo;
    };
    return G(
      mesh(bend(new THREE.SphereGeometry(0.5, 20, 8, 0, PI * 2, PI / 2, PI / 2)), color, 0, 0, 0, { side: THREE.DoubleSide, ...o }),
      mesh(bend(new THREE.TorusGeometry(0.5, 0.04, 6, 40).rotateX(PI / 2)), trim, 0, 0, 0, o),
      [-0.2, 0.2].map((f) => box(0.04, 0.02, W * 1.7, trim, f * len, -0.04, 0)),
    );
  }
  /** A small figure in a toque, 0.47 tall at scale 1, standing on y = 0. */
  function person(coat = '#b3392f', hat = '#c0283a', s = 1) {
    const g = G(
      cyl(0.075, 0.095, 0.24, coat, 0, 0.12, 0, {}, 10),
      ball(0.07, '#e8b98f', 0, 0.3, 0),
      cone(0.072, 0.12, hat, 0, 0.4, 0, {}, 10),
      ball(0.024, '#f6f0e0', 0, 0.465, 0),
    );
    g.scale.setScalar(s);
    return g;
  }
  const COATS = [['#b3392f', '#c0283a'], ['#2f5d8c', '#e0b040'], ['#3e7a4f', '#c0283a'], ['#7a4a8c', '#2f5d8c']];
  /** A row of paddlers sitting in a canoe (its rim at y = 0). */
  const crew = (xs, s = 1, dark = false) => xs.map((x, i) => at(dark ? person('#2a2226', '#6e1a1a', s) : person(...COATS[i % 4], s), x, -0.2, 0));
  function paddle(x, z) {
    const g = G(cyl(0.013, 0.013, 0.56, '#e6cfa0', 0, 0, 0), box(0.07, 0.2, 0.015, '#e6cfa0', 0, -0.36, 0));
    g.position.set(x, 0.02, z);
    g.rotation.set(z > 0 ? -0.25 : 0.25, 0, 0.3);
    return g;
  }
  /** The Devil, 0.66 tall at scale 1, looking along +z. */
  function devil(s = 1, smile = false) {
    const red = '#c0281f';
    const g = G(
      cyl(0.09, 0.13, 0.36, red, 0, 0.18, 0, {}, 10),
      ball(0.115, red, 0, 0.47, 0),
      cone(0.03, 0.13, '#2b2b33', -0.07, 0.6, 0, { r: [0, 0, 0.4] }, 8), cone(0.03, 0.13, '#2b2b33', 0.07, 0.6, 0, { r: [0, 0, -0.4] }, 8),
      sph(0.022, '#ffe066', -0.045, 0.49, 0.1, glow('#ffd94a', 1.4), 0), sph(0.022, '#ffe066', 0.045, 0.49, 0.1, glow('#ffd94a', 1.4), 0),
      cone(0.03, 0.08, '#2b2b33', 0, 0.37, 0.09, { r: [PI, 0, 0] }, 6),
      tor(0.13, 0.014, '#8c1a14', 0.16, 0.14, -0.06, { r: [0, 0, -0.5] }, PI),
      cone(0.03, 0.08, '#8c1a14', 0.28, 0.23, -0.06, {}, 4),
      smile ? tor(0.045, 0.009, '#fffdf5', 0, 0.445, 0.105, { r: [0, 0, PI] }, PI) : [],
    );
    g.scale.setScalar(s);
    return g;
  }
  const pitchfork = (h = 1.3, c = '#2b2b33') => G(
    cyl(0.02, 0.02, h, c, 0, h / 2, 0), box(0.24, 0.03, 0.03, c, 0, h, 0),
    [-0.11, 0, 0.11].map((x) => cone(0.022, x ? 0.22 : 0.28, c, x, h + (x ? 0.11 : 0.14), 0, {}, 6)),
  );
  function flames(n, R, y, h = 0.4, seed = 3) {
    const r = rng(seed);
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * PI * 2;
      const rr = R * (0.3 + r() * 0.7);
      const hh = h * (0.6 + r() * 0.6);
      const c = i % 2 ? '#ffb02e' : '#ff6a1f';
      return cone(0.08 + r() * 0.05, hh, c, Math.cos(a) * rr, y + hh / 2, Math.sin(a) * rr, glow(c, 1.1), 6);
    });
  }
  const cloud = (x, y, z, s = 1, c = '#eef2f6') => [[0, 0, 0, 0.26], [0.26, -0.03, 0.05, 0.2], [-0.27, -0.04, -0.03, 0.21], [0.05, 0.1, -0.05, 0.18]]
    .map(([dx, dy, dz, r]) => sph(r * s, c, x + dx * s, y + dy * s, z + dz * s, { s: [1, 0.7, 1] }, 1));
  const star = (x, y, z, s = 0.045) => oct(s, '#fff6c9', x, y, z, glow('#fff0a0', 1.5));
  function note(x, y, z, c = '#1e2227', s = 1) {
    const g = G(sph(0.05, c, 0, 0, 0, { s: [1.2, 0.85, 0.7] }, 1), box(0.014, 0.2, 0.014, c, 0.05, 0.1, 0), box(0.08, 0.035, 0.014, c, 0.085, 0.185, 0, { r: [0, 0, -0.4] }));
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    return g;
  }
  const cup = (x, y, z, o) => at(G(cyl(0.05, 0.06, 0.03, '#c8a046', 0, 0.015, 0, o), cyl(0.012, 0.012, 0.07, '#c8a046', 0, 0.06, 0, o), cyl(0.06, 0.025, 0.1, '#c8a046', 0, 0.14, 0, o)), x, y, z);
  const silver = { color: '#d5dbe0', metalness: 0.4, roughness: 0.35 };
  // the kit's `metal` turns dark without reflections; this keeps light steel light
  const steel = { metalness: 0.35, roughness: 0.4 };
  /** A book standing upright with a picture on its cover, facing +z. */
  const book = (w, h, d, color, draw) => G(
    box(w, h, d, color, 0, h / 2, 0), box(w, h - 0.05, d - 0.05, '#efe6d0', 0.012, h / 2, 0),
    plate(w - 0.06, h - 0.06, 0.01, h / 2, d / 2 + 0.003, { bg: color, border: '#e0b040', draw }),
  );

  const stripes = (g, w, h) => {
    g.fillStyle = '#16161a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fffdf5';
    for (let x = -h; x < w; x += w / 5) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + w / 10, h); g.lineTo(x + w / 10 + h, 0); g.lineTo(x + h, 0); g.fill();
    }
  };
  const water = { transparent: true, opacity: 0.9, roughness: 0.2 };

  // ---- the objects, stop by stop ---------------------------------------------------
  return {
    // ======== stop 1: overview and origin ========
    wolfhowl: () => {
      const fur = '#8d9299';
      const dark = '#5b6068';
      return G(
        dod(0.5, '#6f6a63', 0, 0.26, 0, { s: [1.3, 0.55, 1.0] }),
        sph(0.3, '#f4f6f8', -0.32, 0.44, 0.12, { s: [1.2, 0.25, 1] }),
        box(0.36, 0.3, 0.28, fur, -0.12, 0.64, 0),
        box(0.26, 0.56, 0.24, fur, 0.02, 0.88, 0, { r: [0, 0, -0.3] }),
        [-0.08, 0.08].map((z) => box(0.07, 0.5, 0.07, dark, 0.2, 0.72, z)),
        box(0.22, 0.24, 0.22, fur, 0.12, 1.24, 0, { r: [0, 0, 0.7] }),
        box(0.11, 0.28, 0.12, '#c9ccd1', 0.25, 1.44, 0, { r: [0, 0, -0.55] }),
        sph(0.03, '#222', 0.33, 1.57, 0, {}, 0),
        [-0.07, 0.07].map((z) => cone(0.05, 0.14, dark, 0.0, 1.34, z, { r: [0, 0, 0.9] }, 4)),
        cyl(0.04, 0.07, 0.42, dark, -0.36, 0.56, 0, { r: [0, 0, 1.2] }),
        tor(0.3, 0.07, '#f7ecb5', -0.3, 1.72, -0.25, { ...glow('#f2dc7a', 0.9), r: [0, 0, 2.2] }, PI * 1.1),
      );
    },

    nightrider: () => {
      const h = '#2b2b33';
      const horse = G(
        box(0.7, 0.26, 0.24, h, 0, 0, 0),
        box(0.09, 0.4, 0.08, h, 0.42, -0.14, 0.07, { r: [0, 0, 1.0] }), box(0.09, 0.4, 0.08, h, 0.46, -0.06, -0.07, { r: [0, 0, 1.25] }),
        box(0.09, 0.4, 0.08, h, -0.44, -0.14, 0.07, { r: [0, 0, -1.0] }), box(0.09, 0.4, 0.08, h, -0.48, -0.06, -0.07, { r: [0, 0, -1.25] }),
        box(0.16, 0.42, 0.16, h, 0.4, 0.26, 0, { r: [0, 0, -0.6] }),
        box(0.3, 0.14, 0.14, h, 0.6, 0.44, 0, { r: [0, 0, -0.25] }),
        [-0.05, 0.05].map((z) => cone(0.03, 0.09, h, 0.5, 0.56, z, {}, 4)),
        box(0.05, 0.4, 0.05, '#c9ccd1', 0.33, 0.32, 0, { r: [0, 0, -0.6] }),
        cyl(0.02, 0.06, 0.4, '#c9ccd1', -0.5, 0.1, 0, { r: [0, 0, 1.1] }),
        [-0.075, 0.075].map((z) => sph(0.025, '#ff5a3c', 0.66, 0.5, z, glow('#ff3a1c', 1.5), 0)),
        cyl(0.08, 0.1, 0.3, '#5a1f2a', 0, 0.28, 0, { r: [0, 0, -0.15] }),
        ball(0.075, '#e8b98f', 0.05, 0.5, 0),
        cyl(0.13, 0.13, 0.02, '#3b2a1e', 0.05, 0.56, 0), cyl(0.07, 0.08, 0.1, '#3b2a1e', 0.05, 0.62, 0),
        cone(0.02, 0.2, '#f6f0e0', 0.0, 0.72, 0.05, { r: [0, 0, 0.6] }, 5),
        cone(0.05, 0.24, '#c8a046', 0.22, 0.46, 0.1, { ...gold, r: [0, 0, 1.2] }),
      );
      horse.position.y = 1.2;
      const g = G(
        [[-0.3, 0.42, 0.05, 0.3], [0.1, 0.36, -0.05, 0.36], [0.45, 0.42, 0.08, 0.26], [-0.02, 0.5, 0.12, 0.24]].map(([x, y, z, r]) => sph(r, '#39415e', x, y, z, { s: [1, 0.8, 1] }, 1)),
        star(-0.55, 1.75, -0.1), star(0.6, 1.95, 0), star(-0.2, 2.0, -0.15),
        horse,
      );
      g.userData.float = horse;
      return g;
    },

    emptypew: () => {
      const w = '#9a6a3e';
      const d = '#5a361f';
      return G(
        box(1.1, 0.07, 0.36, w, 0, 0.42, 0.1), box(1.1, 0.6, 0.06, w, 0, 0.72, -0.08),
        [-0.58, 0.58].map((x) => box(0.07, 0.95, 0.46, d, x, 0.475, 0.08)),
        [-0.58, 0.58].map((x) => sph(0.06, d, x, 0.98, 0.08, {}, 0)),
        // the hunting hat left on the seat
        cyl(0.17, 0.17, 0.02, '#2f5d3a', 0.2, 0.47, 0.12), cone(0.11, 0.16, '#3a7048', 0.2, 0.56, 0.12, {}, 10),
        cone(0.02, 0.26, '#c0283a', 0.29, 0.63, 0.12, { r: [0, 0, -0.6] }, 5),
        // stained-glass window behind
        box(0.56, 1.1, 0.06, '#8b8478', 0, 1.3, -0.3), cyl(0.28, 0.28, 0.06, '#8b8478', 0, 1.85, -0.3, { r: [PI / 2, 0, 0] }, 20),
        [['#c0283a', -0.12, 1.1], ['#2f6fb5', 0.12, 1.1], ['#f2c94c', -0.12, 1.55], ['#3e8a55', 0.12, 1.55]].map(([c, x, y]) => box(0.2, 0.4, 0.02, c, x, y, -0.262, glow(c, 0.55))),
        cyl(0.2, 0.2, 0.02, '#e08a2e', 0, 1.88, -0.262, { ...glow('#e08a2e', 0.6), r: [PI / 2, 0, 0] }, 20),
      );
    },

    century1892: () => {
      const mag = G(
        box(0.66, 0.9, 0.04, '#e9dfc8', 0, 0.45, 0), box(0.03, 0.9, 0.05, '#8c2f39', -0.33, 0.45, 0),
        plate(0.6, 0.84, 0.01, 0.45, 0.022, {
          border: '#8c2f39',
          draw: (g, w, h) => {
            rules(g, w, h, [0.14, 0.2, 0.76, 0.82, 0.88], '#8c2f39');
            drawCanoe(g, w / 2, h * 0.5, w * 0.6, '#5a361f', CREW.map(([x]) => [x, '#5a361f']));
          },
        }),
      );
      mag.position.set(-0.04, 0.76, -0.1);
      mag.rotation.x = -0.2;
      return G(
        plinth(0.7, '#7a5230'), mag,
        box(0.5, 0.3, 0.03, '#5a361f', -0.04, 0.9, -0.24, { r: [-0.5, 0, 0] }),
        cyl(0.07, 0.08, 0.1, '#2b2b33', 0.22, 0.8, 0.2), cyl(0.05, 0.05, 0.02, '#3a3d42', 0.22, 0.86, 0.2),
        cone(0.035, 0.42, '#f6f0e0', 0.27, 1.05, 0.2, { r: [0, 0, -0.3], s: [1, 1, 0.3] }, 6),
      );
    },

    barkcanoe: () => {
      const boat = G(canoe(1.25, '#e8dcc0', '#8a6a48'), crew([-0.24, 0.24]), paddle(-0.16, 0.26), paddle(0.32, 0.26));
      boat.position.set(0, 0.34, 0.22);
      boat.rotation.y = 0.15;
      const onlooker = (x, coat, hat) => at(G(
        cyl(0.07, 0.09, 0.28, coat, 0, 0.14, 0, {}, 10), ball(0.07, '#e8b98f', 0, 0.35, 0),
        cyl(0.09, 0.09, 0.015, hat, 0, 0.42, 0, {}, 12), cyl(0.055, 0.055, 0.1, hat, 0, 0.47, 0, {}, 12),
        box(0.035, 0.22, 0.035, coat, -0.12, 0.31, 0, { r: [0, 0, 0.6] }), box(0.035, 0.22, 0.035, coat, 0.12, 0.31, 0, { r: [0, 0, -0.6] }),
      ), x, 0.16, -0.46);
      return G(
        box(1.5, 0.06, 0.8, '#3d7fc1', 0, 0.03, 0.2, water), box(1.5, 0.16, 0.45, '#cdb98a', 0, 0.08, -0.42),
        boat,
        onlooker(-0.45, '#2f4d7a', '#1e2227'), onlooker(0, '#7a3b2f', '#1e2227'), onlooker(0.45, '#3e6a4a', '#5a361f'),
      );
    },

    // ======== stop 2: the journey ========
    sweetheart: () => {
      const frame = G(
        cyl(0.36, 0.36, 0.05, '#c8a046', 0, 0, 0, { ...gold, r: [PI / 2, 0, 0], s: [1, 1, 1.3] }, 28),
        disc(0.3, 0, 0, 0.027, {
          bg: '#f1e6c8',
          draw: (g, w) => {
            g.fillStyle = '#5a361f';
            g.beginPath(); g.ellipse(w * 0.5, w * 1.02, w * 0.36, w * 0.36, 0, 0, 7); g.fill();     // shoulders
            g.beginPath(); g.ellipse(w * 0.5, w * 0.42, w * 0.2, w * 0.16, 0, 0, 7); g.fill();      // hair
            g.beginPath(); g.ellipse(w * 0.66, w * 0.3, w * 0.09, w * 0.07, 0, 0, 7); g.fill();     // bun
            g.fillStyle = '#e8b98f';
            g.beginPath(); g.ellipse(w * 0.5, w * 0.48, w * 0.15, w * 0.13, 0, 0, 7); g.fill();     // face
            g.fillStyle = '#c0283a';
            g.beginPath(); g.ellipse(w * 0.5, w * 0.76, w * 0.07, w * 0.04, 0, 0, 7); g.fill();     // brooch
          },
        }),
      );
      frame.children[1].scale.y = 1.3;
      frame.position.set(0, 1.04, 0);
      frame.rotation.x = -0.12;
      const red = { ...glow('#b01515', 0.5), flatShading: false };
      const flame = cone(0.03, 0.1, '#ffb02e', 0.32, 0.79, 0.2, glow('#ffb02e', 1.4), 6);
      const g = G(
        cyl(0.36, 0.4, 0.52, '#7a5230', 0, 0.26, 0, {}, 12), cyl(0.34, 0.34, 0.02, '#c9a26a', 0, 0.53, 0, {}, 12),
        box(0.06, 0.5, 0.06, '#5a361f', 0, 0.78, -0.14, { r: [0.25, 0, 0] }),
        frame,
        // a heart above the portrait
        [-0.075, 0.075].map((x) => ball(0.1, '#d92b2b', x, 1.72, 0, red)),
        cone(0.165, 0.24, '#d92b2b', 0, 1.56, 0, { ...red, r: [PI, 0, 0] }, 16),
        cyl(0.035, 0.035, 0.2, '#f6f0e0', 0.32, 0.64, 0.2), flame,
      );
      g.userData.flicker = [flame];
      return g;
    },

    flyingcrew: () => {
      const xs = [-0.5, -0.17, 0.17, 0.5];
      const boat = G(canoe(1.7), crew(xs, 1.05), xs.map((x, i) => paddle(x + 0.1, i % 2 ? -0.28 : 0.28)));
      boat.position.y = 1.3;
      boat.rotation.z = 0.08;
      const house = (x, z, c, roof) => [box(0.2, 0.14, 0.16, c, x, 0.12, z), cone(0.17, 0.12, roof, x, 0.25, z, { r: [0, PI / 4, 0] }, 4), box(0.05, 0.05, 0.01, '#f2c94c', x, 0.12, z + 0.081, glow('#f2c94c', 1.2))];
      const g = G(
        cyl(0.7, 0.72, 0.05, '#f4f6f8', 0, 0.025, 0, {}, 24),
        house(-0.4, 0.1, '#7a5230', '#8c2f39'), house(-0.05, 0.3, '#9a6a3e', '#5a361f'), house(0.2, -0.15, '#7a5230', '#8c2f39'),
        box(0.09, 0.26, 0.09, '#d8d0bf', 0.46, 0.18, 0.1), cone(0.08, 0.2, '#c9d1d9', 0.46, 0.41, 0.1, { ...metal, r: [0, PI / 4, 0] }, 4),
        cloud(0, 0.72, 0, 0.8), star(-0.7, 1.9, 0), star(0.75, 1.75, -0.1),
        boat,
      );
      g.userData.float = boat;
      return g;
    },

    devilpact: () => {
      const d = devil(2.4);
      d.position.set(0, 0, -0.22);
      const scroll = G(
        box(0.5, 0.6, 0.02, '#efe2bd', 0, 0, 0),
        [0.3, -0.3].map((y) => cyl(0.035, 0.035, 0.56, '#e2d3a8', 0, y, 0, { r: [0, 0, PI / 2] })),
        plate(0.46, 0.54, 0, 0, 0.012, {
          bg: '#efe2bd',
          draw: (g, w, h) => {
            g.strokeStyle = '#7a6a4a';
            g.lineWidth = h * 0.014;
            g.lineCap = 'round';
            for (const [y, len] of [[0.16, 0.74], [0.27, 0.6], [0.38, 0.7], [0.49, 0.52], [0.6, 0.66]]) { g.beginPath(); g.moveTo(w * 0.13, h * y); g.lineTo(w * (0.13 + len), h * y); g.stroke(); }
            g.strokeStyle = '#2a2018';
            g.beginPath(); g.moveTo(w * 0.14, h * 0.82);
            g.bezierCurveTo(w * 0.22, h * 0.7, w * 0.28, h * 0.92, w * 0.36, h * 0.8);
            g.bezierCurveTo(w * 0.42, h * 0.72, w * 0.46, h * 0.88, w * 0.54, h * 0.8);
            g.stroke();
          },
        }),
        cyl(0.065, 0.065, 0.02, '#c0283a', 0.13, -0.17, 0.02, { r: [PI / 2, 0, 0] }, 12),
      );
      scroll.position.set(0, 0.76, 0.14);
      scroll.rotation.x = -0.16;
      return G(
        cyl(0.32, 0.36, 0.4, '#7a5230', 0, 0.2, 0.1, {}, 12), cyl(0.3, 0.3, 0.02, '#c9a26a', 0, 0.41, 0.1, {}, 12),
        d, scroll,
        at(pitchfork(1.5), -0.52, 0, -0.2),
        ball(0.07, '#c0281f', -0.29, 0.8, 0.12), ball(0.07, '#c0281f', 0.29, 0.8, 0.12),
      );
    },

    steeple: () => {
      const boat = G(canoe(1.4), crew([-0.3, 0.3]));
      boat.scale.setScalar(0.36);
      boat.position.set(0.5, 1.72, 0.05);
      boat.rotation.z = 0.25;
      return G(
        cyl(0.55, 0.6, 0.05, '#f4f6f8', 0, 0.025, 0, {}, 20),
        box(0.56, 0.8, 0.56, '#d8d0bf', 0, 0.45, 0), box(0.16, 0.34, 0.02, '#5a361f', 0, 0.22, 0.285),
        box(0.64, 0.06, 0.64, '#b9b1a0', 0, 0.88, 0),
        box(0.44, 0.34, 0.44, '#d8d0bf', 0, 1.08, 0),
        box(0.16, 0.22, 0.46, '#2a2622', 0, 1.08, 0), box(0.46, 0.22, 0.16, '#2a2622', 0, 1.08, 0),
        ball(0.06, '#c8a046', 0, 1.06, 0, gold),
        cone(0.36, 0.2, '#c9d1d9', 0, 1.35, 0, { ...steel, r: [0, PI / 4, 0] }, 4),
        cone(0.2, 0.62, '#e8eef3', 0, 1.66, 0, { metalness: 0.4, roughness: 0.25, r: [0, PI / 4, 0] }, 4),
        box(0.035, 0.26, 0.035, '#f2c94c', 0, 2.08, 0, { ...gold, ...glow('#f2c94c', 0.9) }), box(0.16, 0.035, 0.035, '#f2c94c', 0, 2.11, 0, { ...gold, ...glow('#f2c94c', 0.9) }),
        boat,
      );
    },

    pinecrash: () => {
      const boat = canoe(1.4);
      boat.scale.setScalar(0.75);
      boat.position.set(0.1, 1.18, 0.16);
      boat.rotation.set(0.25, 0.4, -0.7);
      const stars = G([0, 1, 2].map((i) => star(Math.cos(i * 2.09) * 0.16, 0, Math.sin(i * 2.09) * 0.16, 0.04)));
      stars.position.set(-0.62, 0.5, 0.36);
      const out = person('#b3392f', '#c0283a', 1);
      out.rotation.z = PI / 2;
      out.position.set(-0.22, 0.24, 0.36);
      const g = G(
        cyl(0.09, 0.13, 0.5, '#6b4226', 0, 0.25, 0),
        cone(0.62, 0.7, '#2f6b3f', 0, 0.75, 0), cone(0.5, 0.65, '#357846', 0, 1.2, 0), cone(0.36, 0.6, '#3c8650', 0, 1.65, 0),
        cone(0.13, 0.2, '#f4f6f8', 0, 1.87, 0),
        [[0.4, 0.5, 0.2], [-0.38, 0.52, -0.1], [0.28, 0.98, -0.2], [-0.3, 0.98, 0.15]].map(([x, y, z]) => sph(0.1, '#f4f6f8', x, y, z, { s: [1.3, 0.5, 1.3] }, 1)),
        sph(0.55, '#f4f6f8', -0.38, 0.03, 0.34, { s: [1, 0.32, 0.75] }, 2),
        boat, out, stars,
      );
      g.userData.spin = [[stars, 2.2, 'y']];
      return g;
    },

    // ======== stop 3: other endings and names ========
    hellcanoe: () => {
      const fl = flames(9, 0.42, 0.22, 0.6, 5);
      const boat = G(canoe(1.4, '#3a2a22', '#8a5a40'), crew([-0.32, 0, 0.32], 1, true));
      boat.position.y = 1.35;
      boat.rotation.z = -0.1;
      const g = G(
        dod(0.6, '#2a2224', 0, 0.1, 0, { s: [1.15, 0.3, 1.15] }),
        cyl(0.48, 0.48, 0.03, '#ff5a10', 0, 0.22, 0, glow('#ff3a00', 1.2), 18),
        fl,
        [[-0.6, 0.8, 0.1, 0.09], [-0.7, 1.0, 0, 0.06], [0.62, 0.9, -0.1, 0.1], [0.72, 1.12, 0, 0.06]].map(([x, y, z, r]) => sph(r, '#5a5560', x, y, z, { transparent: true, opacity: 0.5 }, 1)),
        boat,
      );
      g.userData.float = boat;
      g.userData.flicker = fl;
      return g;
    },

    axehandle: () => {
      const xs = [-0.6, -0.3, 0, 0.3];
      const ride = G(
        cyl(0.035, 0.045, 1.7, '#c9a26a', 0, 0, 0, { r: [0, 0, PI / 2] }),
        box(0.18, 0.3, 0.08, '#aab2b8', 0.8, -0.02, 0, steel), box(0.1, 0.44, 0.05, '#e4e9ed', 0.93, -0.04, 0, steel),
        box(0.06, 0.14, 0.09, '#c0283a', 0.68, 0, 0),
        xs.map((x, i) => at(person(...COATS[i], 0.95), x, 0.03, 0)),
        xs.map((x, i) => box(0.07, 0.14, 0.2, COATS[i][0], x, -0.06, 0)),
      );
      ride.position.y = 1.15;
      ride.rotation.z = 0.08;
      const arrow = '#1f5a7a';
      const g = G(
        cloud(0, 0.3, 0, 0.9), star(-0.7, 1.75, 0), star(0.8, 1.7, -0.1),
        box(1.2, 0.03, 0.03, arrow, 0, 0.72, 0.2, glow(arrow, 0.4)),
        cone(0.07, 0.16, arrow, -0.68, 0.72, 0.2, { ...glow(arrow, 0.4), r: [0, 0, PI / 2] }, 8), cone(0.07, 0.16, arrow, 0.68, 0.72, 0.2, { ...glow(arrow, 0.4), r: [0, 0, -PI / 2] }, 8),
        ride,
      );
      g.userData.float = ride;
      return g;
    },

    deviloverboard: () => {
      const boat = G(canoe(1.4), crew([-0.4, -0.12, 0.16]), box(0.2, 0.035, 0.035, '#b3392f', 0.32, 0.02, 0, { r: [0, 0, 0.2] }));
      boat.position.set(-0.2, 1.4, 0);
      boat.rotation.z = 0.14;
      const dv = devil(1.5);
      dv.rotation.z = 3.7;
      dv.position.set(0.5, 1.28, 0.1);
      const fork = pitchfork(0.8);
      fork.rotation.z = 0.6;
      fork.position.set(0.36, 0.2, 0.2);
      const g = G(cloud(-0.3, 0.32, 0, 0.9), boat, dv, fork,
        [[0.92, 1.3], [1.0, 1.05], [0.72, 1.42]].map(([x, y]) => box(0.025, 0.16, 0.025, '#aab2b8', x, y, 0.1, { r: [0, 0, -0.5] })));
      g.userData.float = boat;
      return g;
    },

    newyearsky: () => {
      const boat = G(canoe(1.4, '#2b2b33', '#2b2b33'), [-0.34, 0, 0.34].map((x) => at(person('#2b2b33', '#2b2b33', 1), x, -0.2, 0)));
      boat.scale.setScalar(0.6);
      boat.position.set(0, 1.36, 0.1);
      boat.rotation.z = 0.16;
      // fireworks stand for the night of the year: no calendar, no date
      const burst = (x, y, c, rad) => [
        ...Array.from({ length: 8 }, (_, i) => sph(0.032, c, x + Math.cos(i * PI / 4) * rad, y + Math.sin(i * PI / 4) * rad, 0.05, glow(c, 1.5), 0)),
        ...Array.from({ length: 8 }, (_, i) => sph(0.02, c, x + Math.cos(i * PI / 4 + 0.39) * rad * 0.55, y + Math.sin(i * PI / 4 + 0.39) * rad * 0.55, 0.05, glow(c, 1.5), 0)),
      ];
      const g = G(
        pole(0.9),
        cyl(0.55, 0.55, 0.05, '#f7ecb5', 0, 1.35, 0, { ...glow('#f2dc7a', 0.75), r: [PI / 2, 0, 0], flatShading: false }, 32),
        [[-0.22, 1.55, 0.09], [0.24, 1.12, 0.11], [0.18, 1.62, 0.05], [-0.28, 1.1, 0.06]].map(([x, y, r]) => cyl(r, r, 0.012, '#e9da98', x, y, 0.03, { ...glow('#d8c880', 0.5), r: [PI / 2, 0, 0] }, 12)),
        burst(-0.72, 1.86, '#ff6a5a', 0.17), burst(0.76, 1.78, '#7ad0ff', 0.15), burst(0.66, 0.82, '#f2c94c', 0.13),
        boat,
      );
      g.userData.float = boat;
      return g;
    },

    twonames: () => {
      const ink = '#2a2018';
      const board = (w, y, dir, c, draw) => G(
        box(w, 0.3, 0.05, c, dir * 0.2, y, 0.05),
        box(0.212, 0.212, 0.05, c, dir * (0.2 + w / 2), y, 0.05, { r: [0, 0, PI / 4] }),
        plate(w - 0.04, 0.27, dir * 0.2, y, 0.077, { bg: c, draw }),
      );
      return G(
        sph(0.4, '#f4f6f8', 0, 0.02, 0, { s: [1, 0.3, 1] }, 2),
        cyl(0.045, 0.055, 1.85, '#6b4226', 0, 0.925, 0), cone(0.07, 0.1, '#5a361f', 0, 1.9, 0, {}, 8),
        // one board shows a canoe, the other a hunting horn under stars: two names, no letters
        board(0.86, 1.6, 1, '#b5814e', (g, w, h) => drawCanoe(g, w / 2, h * 0.5, w * 0.5, ink)),
        board(0.92, 1.18, -1, '#a0713d', (g, w, h) => {
          g.fillStyle = ink;
          g.beginPath(); g.moveTo(w * 0.24, h * 0.5); g.lineTo(w * 0.5, h * 0.2); g.lineTo(w * 0.5, h * 0.8); g.fill();
          g.fillRect(w * 0.17, h * 0.43, w * 0.09, h * 0.14);
          g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * 0.025, h * 0.3, 0, 0, 7); g.fill();
          fourStar(g, w * 0.64, h * 0.3, h * 0.17, ink); fourStar(g, w * 0.78, h * 0.58, h * 0.22, ink); fourStar(g, w * 0.66, h * 0.76, h * 0.12, ink);
        }),
      );
    },

    // ======== stop 4: written and staged versions ========
    sixoclock: () => {
      // the hands say six o'clock; ticks instead of numbers, the one at six in red
      const face = disc(0.4, 0, 1.0, 0.103, {
        bg: '#fffdf5',
        draw: (g, w) => {
          const c = w / 2;
          g.lineCap = 'round';
          for (let h = 0; h < 12; h++) {
            const [s, co] = [Math.sin(h * PI / 6), Math.cos(h * PI / 6)];
            const long = h % 3 === 0;
            g.strokeStyle = h === 6 ? '#c0283a' : '#5a6068';
            g.lineWidth = w * (h === 6 ? 0.045 : long ? 0.025 : 0.014);
            g.beginPath(); g.moveTo(c + s * w * (long ? 0.33 : 0.37), c - co * w * (long ? 0.33 : 0.37)); g.lineTo(c + s * w * 0.42, c - co * w * 0.42); g.stroke();
          }
          g.strokeStyle = '#1e2227';
          g.lineWidth = w * 0.035; g.beginPath(); g.moveTo(c, c); g.lineTo(c, w * 0.16); g.stroke();
          g.lineWidth = w * 0.06; g.beginPath(); g.moveTo(c, c); g.lineTo(c, w * 0.74); g.stroke();
          g.fillStyle = '#c0283a'; g.beginPath(); g.arc(c, c, w * 0.04, 0, 7); g.fill();
        },
      });
      const sun = '#ffb347';
      return G(
        sph(0.72, '#f4f6f8', 0, 0, 0, { s: [1.1, 0.36, 0.8] }, 2),
        cyl(0.36, 0.36, 0.04, sun, 0.5, 0.42, -0.34, { ...glow('#ff9a2e', 1.0), r: [PI / 2, 0, 0] }, 24),
        [-0.9, -0.3, 0.3, 0.9].map((a) => box(0.035, 0.16, 0.03, sun, 0.5 + Math.sin(a) * 0.5, 0.42 + Math.cos(a) * 0.5, -0.34, { ...glow('#ff9a2e', 1.0), r: [0, 0, -a] })),
        cyl(0.5, 0.5, 0.2, '#c0392b', 0, 1.0, 0, { r: [PI / 2, 0, 0], flatShading: false }, 32), face,
        [-0.3, 0.3].map((x) => ball(0.14, '#c9d1d9', x, 1.5, 0, steel)),
        cyl(0.02, 0.02, 0.16, '#555a60', 0, 1.56, 0), ball(0.045, '#555a60', 0, 1.65, 0),
        [-1, 1].map((s) => cyl(0.035, 0.035, 0.34, '#8c1a2a', s * 0.34, 0.5, 0.02, { r: [0, 0, s * 0.45] })),
      );
    },

    generousdevil: () => G(
      devil(2.5, true),
      tor(0.2, 0.025, '#f2c94c', 0, 1.72, 0, { ...gold, ...glow('#f2c94c', 0.9), r: [PI / 2 - 0.25, 0, 0] }),
      [-0.22, 0.22].map((x) => box(0.08, 0.08, 0.36, '#c0281f', x, 0.74, 0.18, { r: [0.45, 0, 0] })),
      box(0.36, 0.28, 0.32, '#3e8a55', 0, 0.56, 0.4), box(0.4, 0.07, 0.36, '#4fa468', 0, 0.735, 0.4),
      box(0.07, 0.36, 0.33, '#f2c94c', 0, 0.6, 0.4, gold), box(0.37, 0.36, 0.07, '#f2c94c', 0, 0.6, 0.4, gold),
      [-0.07, 0.07].map((x) => sph(0.07, '#f2c94c', x, 0.82, 0.4, { ...gold, s: [1.2, 0.7, 0.7] }, 1)),
    ),

    legends1931: () => {
      const b = book(0.52, 0.7, 0.14, '#7a2e2e', (g, w, h) => {
        rules(g, w, h, [0.16, 0.22, 0.8, 0.86], '#e0b040');
        drawCanoe(g, w / 2, h * 0.5, w * 0.56, '#e0b040');
      });
      b.position.set(-0.2, 0.63, 0);
      b.rotation.y = 0.18;
      return G(
        table(0.6, 1.0, 0.5), b,
        cyl(0.1, 0.1, 0.34, '#dff4ff', 0.3, 0.8, 0.06, glass, 16), cyl(0.085, 0.085, 0.24, '#ffffff', 0.3, 0.76, 0.06, { transparent: true, opacity: 0.55 }, 16),
        cyl(0.035, 0.1, 0.1, '#dff4ff', 0.3, 1.02, 0.06, glass, 16), cyl(0.035, 0.035, 0.12, '#dff4ff', 0.3, 1.12, 0.06, glass, 12),
        cyl(0.03, 0.035, 0.06, '#c9a26a', 0.3, 1.2, 0.06),
        wrapLabel(0.103, 0.14, 1.9, 0.3, 0.8, 0.06, { bg: '#fffdf5', border: '#8a6a48' }),
      );
    },

    nightingalebook: () => {
      const b = book(0.48, 0.66, 0.13, '#2f5d8c', (g, w, h) => {
        rules(g, w, h, [0.16, 0.22, 0.8, 0.86], '#f2d27a');
        drawCanoe(g, w / 2, h * 0.5, w * 0.54, '#f2d27a');
      });
      b.position.set(-0.05, 0.6, -0.14);
      const bird = G(
        sph(0.09, '#9a6a3e', 0, 0, 0, { s: [1.4, 1, 1] }, 2), sph(0.07, '#d9b98a', 0.04, -0.025, 0, { s: [1.2, 0.9, 0.95] }, 1),
        ball(0.06, '#9a6a3e', 0.11, 0.08, 0),
        cone(0.02, 0.07, '#e08a2e', 0.185, 0.1, 0, { r: [0, 0, -1.2] }, 6), cone(0.016, 0.06, '#c06a1e', 0.18, 0.07, 0, { r: [0, 0, -1.8] }, 6),
        [-0.045, 0.045].map((z) => sph(0.012, '#1e2227', 0.14, 0.1, z, {}, 0)),
        box(0.16, 0.02, 0.07, '#7a5230', -0.17, 0.03, 0, { r: [0, 0, -0.3] }),
        [-0.03, 0.03].map((z) => cyl(0.006, 0.006, 0.08, '#5a361f', 0.01, -0.11, z)),
      );
      bird.position.set(-0.08, 1.41, -0.14);
      return G(
        plinth(0.55), b, bird,
        [0, 1, 2].map((i) => box(0.52 - i * 0.03, 0.035, 0.24, i % 2 ? '#ddd6c4' : '#f3efe4', 0.02 * (i - 1), 0.62 + i * 0.036, 0.16, { r: [0, 0.08 * (i - 1), 0] })),
        note(0.2, 1.5, -0.1), note(0.42, 1.7, -0.1, '#1e2227', 0.8),
      );
    },

    storefrontstage: () => {
      const small = G(canoe(1.4), crew([-0.3, 0.3]));
      small.scale.setScalar(0.43);
      const prop = G(small, [-0.2, 0.2].map((x) => cyl(0.004, 0.004, 0.5, '#8c8798', x, 0.25, 0)));
      prop.position.set(0, 0.72, -0.05);
      const g = G(
        box(1.3, 0.12, 0.7, '#7a5230', 0, 0.06, 0), box(1.3, 1.25, 0.06, '#2b2338', 0, 0.745, -0.32),
        [-0.6, 0.6].map((x) => box(0.09, 1.25, 0.09, '#ece7dc', x, 0.745, 0.3)),
        box(1.34, 0.3, 0.1, '#1f2a44', 0, 1.52, 0.3),
        Array.from({ length: 9 }, (_, i) => sph(0.04, '#f2d27a', -0.56 + i * 0.14, 1.52, 0.36, glow('#f2c94c', 1.4), 0)),   // marquee lights
        [-3, -2, -1, 0, 1, 2, 3].map((i) => box(1.3 / 7, 0.02, 0.32, i % 2 ? '#f6f0e0' : '#c0283a', i * (1.3 / 7), 1.3, 0.47, { r: [0.5, 0, 0] })),
        [-0.45, 0.45].map((x) => box(0.2, 1.1, 0.04, '#8c1a2a', x, 0.67, 0.2)),
        prop, note(-0.3, 0.42, 0.1, '#f2d27a', 0.8), note(0.28, 0.5, 0.1, '#f2d27a', 0.8),
        cup(-0.42, 0.12, 0.29, gold), cup(-0.27, 0.12, 0.29, gold), cup(0.27, 0.12, 0.29, silver), cup(0.42, 0.12, 0.29, silver),
      );
      g.userData.float = prop;
      return g;
    },

    // ======== stop 5: in popular culture ========
    stamp40: () => {
      const s = G(
        box(0.9, 1.1, 0.03, '#fffdf5', 0, 0, 0),
        Array.from({ length: 9 }, (_, i) => [0.55, -0.55].map((y) => cyl(0.04, 0.04, 0.03, '#fffdf5', -0.4 + i * 0.1, y, 0, { r: [PI / 2, 0, 0] }, 10))).flat(),
        Array.from({ length: 11 }, (_, i) => [0.45, -0.45].map((x) => cyl(0.04, 0.04, 0.03, '#fffdf5', x, -0.5 + i * 0.1, 0, { r: [PI / 2, 0, 0] }, 10))).flat(),
        plate(0.76, 0.96, 0, 0, 0.017, {
          draw: (g, w, h) => {
            nightSky(g, w, h, 0.72, 0.26);
            g.save(); g.translate(w * 0.48, h * 0.52); g.rotate(-0.14); drawCanoe(g, 0, 0, w * 0.76, '#b8793f', CREW); g.restore();
            // a postmark: rings and wavy lines, nothing to read
            g.strokeStyle = '#fffdf5'; g.lineWidth = w * 0.008;
            for (const rad of [0.13, 0.09]) { g.beginPath(); g.arc(w * 0.76, h * 0.8, w * rad, 0, 7); g.stroke(); }
            for (const y of [0.76, 0.8, 0.84]) {
              g.beginPath(); g.moveTo(w * 0.1, h * y);
              g.bezierCurveTo(w * 0.2, h * (y - 0.03), w * 0.3, h * (y + 0.03), w * 0.4, h * y);
              g.bezierCurveTo(w * 0.48, h * (y - 0.03), w * 0.54, h * (y + 0.03), w * 0.6, h * y);
              g.stroke();
            }
          },
        }),
      );
      s.position.y = 0.85;
      s.rotation.z = -0.06;
      return G(box(0.6, 0.08, 0.3, '#3a3d42', 0, 0.04, 0), box(0.12, 0.5, 0.04, '#555a60', 0, 0.3, -0.06, { r: [0.15, 0, 0] }), s);
    },

    logride: () => {
      const rider = (x, c) => at(G(person(...c), box(0.035, 0.2, 0.035, c[0], -0.11, 0.27, 0, { r: [0, 0, 0.5] }), box(0.035, 0.2, 0.035, c[0], 0.11, 0.27, 0, { r: [0, 0, -0.5] })), x, 0.22, 0);
      const wood = '#9a6a3e';
      const run = G(
        box(1.5, 0.04, 0.4, '#3d7fc1', 0, 0, 0, water), box(1.5, 0.03, 0.48, '#7a5230', 0, -0.04, 0),
        [-0.22, 0.22].map((z) => box(1.5, 0.16, 0.04, wood, 0, 0.04, z)),
        cyl(0.17, 0.17, 0.8, '#8a5a32', 0.1, 0.16, 0, { r: [0, 0, PI / 2] }, 10),
        cyl(0.13, 0.13, 0.01, '#d9b98a', 0.505, 0.16, 0, { r: [0, 0, PI / 2] }, 10),
        box(0.56, 0.06, 0.2, '#5a361f', 0.14, 0.31, 0),
        rider(0.32, COATS[1]), rider(0.06, COATS[2]),
        box(0.16, 0.36, 0.26, '#c0283a', -0.24, 0.46, 0), box(0.04, 0.22, 0.26, '#8c1a2a', -0.33, 0.7, 0),
        at(devil(0.75), -0.22, 0.64, 0),
      );
      run.rotation.z = -0.2;
      run.position.y = 0.8;
      return G(
        [-0.6, 0, 0.6].flatMap((x) => [-0.2, 0.2].map((z) => box(0.05, 0.76 - x * 0.2, 0.05, '#7a5230', x, (0.76 - x * 0.2) / 2, z))),
        [-0.6, 0, 0.6].map((x) => box(0.04, 0.04, 0.44, '#7a5230', x, 0.3 - x * 0.1, 0)),
        run,
        [[0.82, 0.62, 0.1], [0.9, 0.72, -0.05], [0.78, 0.74, -0.12]].map(([x, y, z]) => sph(0.05, '#bfd9f0', x, y, z, {}, 1)),
      );
    },

    maudite: () => G(
      cyl(0.4, 0.4, 0.6, '#8a5a32', 0, 0.3, 0, {}, 16), [0.1, 0.5].map((y) => tor(0.405, 0.02, '#444', 0, y, 0, { ...metal, r: [PI / 2, 0, 0] })),
      cyl(0.39, 0.39, 0.02, '#b5814e', 0, 0.61, 0, {}, 16),
      cyl(0.13, 0.13, 0.5, '#4a2a12', -0.12, 0.87, 0, { roughness: 0.25, flatShading: false }, 20),
      cyl(0.045, 0.13, 0.16, '#4a2a12', -0.12, 1.2, 0, { roughness: 0.25, flatShading: false }, 20),
      cyl(0.045, 0.045, 0.2, '#4a2a12', -0.12, 1.38, 0, { roughness: 0.25, flatShading: false }, 16),
      cyl(0.05, 0.05, 0.04, '#c8a046', -0.12, 1.5, 0, gold, 12),
      wrapLabel(0.134, 0.32, 2.2, -0.12, 0.86, 0, {
        bg: '#b01e1e', border: '#e0b040',
        draw: (g, w, h) => { g.fillStyle = '#f7ecb5'; g.beginPath(); g.arc(w * 0.68, h * 0.46, h * 0.1, 0, 7); g.fill(); g.save(); g.translate(w * 0.46, h * 0.62); g.rotate(-0.14); drawCanoe(g, 0, 0, w * 0.5, '#f2d27a', CREW.map(([x]) => [x, '#f2d27a'])); g.restore(); },
      }),
      cyl(0.11, 0.075, 0.24, '#c8751f', 0.2, 0.86, 0.1, { transparent: true, opacity: 0.88, roughness: 0.15, flatShading: false }, 16),
      cyl(0.115, 0.11, 0.07, '#fff6e0', 0.2, 1.01, 0.1, {}, 16),
      cyl(0.015, 0.015, 0.12, '#dff4ff', 0.2, 0.69, 0.1, glass), cyl(0.07, 0.07, 0.015, '#dff4ff', 0.2, 0.63, 0.1, glass),
    ),

    starcanoe: () => {
      const hull = { metalness: 0.4, roughness: 0.3 };
      const fl = [-0.09, 0.09].map((z) => cone(0.07, 0.34, '#ffb02e', -0.98, -0.06, z, { ...glow('#ff8a1f', 1.3), r: [0, 0, PI / 2] }, 8));
      const ship = G(
        canoe(1.5, '#dfe6ec', '#8d98a5', hull),
        sph(0.5, '#8d98a5', 0, -0.02, 0, { s: [1.38, 0.08, 0.46], ...hull }, 2),
        at(person('#b3392f', '#c0283a', 0.6), 0.15, -0.04, 0),
        ball(0.2, '#9fe3ff', 0.15, 0, 0, { transparent: true, opacity: 0.45, roughness: 0.1 }),
        [-0.09, 0.09].map((z) => cyl(0.07, 0.09, 0.26, '#555a60', -0.72, -0.06, z, { ...metal, r: [0, 0, PI / 2] })),
        fl,
        box(0.3, 0.26, 0.02, '#8c1a2a', -0.5, 0.16, 0, { r: [0, 0, 0.5] }),
      );
      ship.position.set(0.15, 1.2, 0);
      ship.rotation.z = 0.14;
      const g = G(pole(0.85), star(-0.6, 0.5, 0.1), star(0.7, 1.8, -0.1), star(-0.5, 1.85, 0), ship);
      g.userData.float = ship;
      g.userData.flicker = fl;
      return g;
    },

    ufo: () => {
      const lights = G(Array.from({ length: 8 }, (_, i) => sph(0.04, '#f2c94c', Math.cos(i * PI / 4) * 0.46, -0.04, Math.sin(i * PI / 4) * 0.46, glow('#f2c94c', 1.4), 0)));
      const saucer = G(
        sph(0.55, '#a9bcb8', 0, 0, 0, { s: [1, 0.2, 1], ...steel }, 2), cyl(0.3, 0.42, 0.08, '#7f9490', 0, -0.1, 0, steel, 16),
        sph(0.09, '#6bd16a', 0, 0.15, 0, { s: [1, 1.2, 1] }, 1),
        [-0.035, 0.035].map((x) => sph(0.025, '#1e2227', x, 0.16, 0.08, { s: [1, 1.5, 0.6] }, 0)),
        ball(0.24, '#9ff5c0', 0, 0.07, 0, { transparent: true, opacity: 0.4, ...glow('#5fe09a', 0.3) }),
        lights,
      );
      saucer.position.set(-0.15, 1.55, 0);
      saucer.rotation.z = 0.14;
      const ray = glow('#9ff06a', 1.2);
      const away = canoe(1.4, '#d5dbe0', '#8d98a5', steel);
      away.scale.setScalar(0.36);
      away.position.set(0.62, 0.62, 0);
      away.rotation.z = 0.5;
      const g = G(
        cyl(0.5, 0.55, 0.05, '#2b3350', 0, 0.025, 0, {}, 20),
        box(0.07, 0.5, 0.07, '#b6f36a', -0.08, 1.15, 0, { ...ray, r: [0, 0, 0.3] }), box(0.07, 0.3, 0.07, '#b6f36a', 0.03, 0.88, 0, { ...ray, r: [0, 0, -1.1] }), box(0.07, 0.56, 0.07, '#b6f36a', 0.08, 0.58, 0, { ...ray, r: [0, 0, 0.2] }),
        oct(0.16, '#f2c94c', 0.14, 0.28, 0, glow('#f2c94c', 1.2)), oct(0.11, '#ffb02e', 0.14, 0.28, 0, { ...glow('#ffb02e', 1.2), r: [0, PI / 4, PI / 4] }),
        away, [[0.34, 0.4], [0.44, 0.5]].map(([x, y]) => box(0.14, 0.025, 0.025, '#aab2b8', x, y, 0, { r: [0, 0, 0.5] })),
        star(-0.6, 0.7, 0), star(0.75, 1.5, -0.1),
        saucer,
      );
      g.userData.float = saucer;
      g.userData.spin = [[lights, 1.2, 'y']];
      return g;
    },

    // ======== stop 6: music, film and the Olympics ========
    olympiccanoe: () => {
      const fiddler = G(
        cyl(0.075, 0.095, 0.26, '#1e2227', 0, 0.13, 0, {}, 10), ball(0.07, '#e8b98f', 0, 0.33, 0), sph(0.072, '#5a361f', 0, 0.36, -0.01, { s: [1, 0.6, 1] }, 1),
        sph(0.06, '#a8612c', 0.1, 0.24, 0.06, { s: [1.5, 0.5, 0.9], r: [0, 0, 0.5] }, 1), box(0.14, 0.015, 0.02, '#5a361f', 0.2, 0.3, 0.06, { r: [0, 0, 0.5] }),
        cyl(0.005, 0.005, 0.3, '#e6cfa0', 0.12, 0.3, 0.1, { r: [0, 0, -0.9] }),
      );
      fiddler.position.set(0, -0.15, 0);
      fiddler.scale.setScalar(1.3);
      const hull = canoe(1.5);
      hull.scale.setScalar(0.72);
      const hang = G(hull, fiddler, [-0.4, 0.4].map((x) => cyl(0.006, 0.006, 0.95, '#1e2227', x, 0.46, 0)));
      hang.position.y = 0.8;
      const steel = '#555a60';
      const torch = [cone(0.12, 0.36, '#ff6a1f', 0, 2.12, 0, glow('#ff6a1f', 1.2), 6), cone(0.07, 0.24, '#ffb02e', 0.03, 2.08, 0.04, glow('#ffb02e', 1.3), 6)];
      const g = G(
        [-0.72, 0.72].map((x) => [cyl(0.03, 0.03, 1.75, steel, x, 0.875, 0, metal), cyl(0.1, 0.12, 0.04, steel, x, 0.02, 0, metal)]).flat(),
        box(1.56, 0.06, 0.1, '#3a3d42', 0, 1.78, 0, metal), box(1.56, 0.03, 0.1, '#3a3d42', 0, 1.62, 0, metal),
        Array.from({ length: 10 }, (_, i) => box(0.02, 0.2, 0.02, steel, -0.64 + i * 0.142, 1.7, 0, { ...metal, r: [0, 0, i % 2 ? 0.7 : -0.7] })),
        cyl(0.17, 0.08, 0.14, '#c8a046', 0, 1.88, 0, gold, 12), torch,   // the flame of the Games, in place of a banner
        hang,
      );
      g.userData.float = hang;
      g.userData.flicker = torch;
      return g;
    },

    projector: () => {
      const reel = (y, z, r) => {
        const d = G(cyl(r, r, 0.03, '#6e7884', 0, 0, 0, { ...metal, r: [0, 0, PI / 2] }, 20), [0, 1, 2].map((i) => cyl(r * 0.24, r * 0.24, 0.034, '#2b2b33', 0, Math.cos(i * 2.09) * r * 0.55, Math.sin(i * 2.09) * r * 0.55, { r: [0, 0, PI / 2] }, 8)));
        d.position.set(0.1, y, z);
        return d;
      };
      const reels = [reel(0.3, -0.12, 0.17), reel(0.28, 0.14, 0.14)];
      const proj = G(
        box(0.18, 0.26, 0.42, '#3a3d42', 0, 0, 0), cyl(0.06, 0.07, 0.14, '#1e2227', 0, 0, 0.27, { r: [PI / 2, 0, 0] }),
        reels,
        cone(0.34, 1.0, '#fff3b0', 0, 0, 0.84, { r: [-PI / 2, 0, 0], transparent: true, opacity: 0.16, depthWrite: false, ...glow('#fff3b0', 0.6) }, 16),
      );
      proj.position.set(-0.45, 0.72, 0.42);
      proj.lookAt(0.15, 1.22, -0.36);
      const screen = G(
        box(1.0, 0.72, 0.03, '#3a3d42', 0, 0, 0),
        plate(0.92, 0.64, 0, 0, 0.017, {
          lit: 0.45,
          draw: (g, w, h) => { nightSky(g, w, h); g.save(); g.translate(w * 0.45, h * 0.55); g.rotate(-0.12); drawCanoe(g, 0, 0, w * 0.56, '#b8793f', CREW); g.restore(); },
        }),
      );
      screen.position.set(0.15, 1.22, -0.36);
      screen.rotation.y = 0.2;
      const g = G(
        at(G(pole(0.6)), -0.45, 0, 0.42), at(G(pole(0.86)), 0.15, 0, -0.38), screen, proj,
        cyl(0.2, 0.2, 0.07, '#c9d0d6', 0.42, 0.035, 0.42, metal, 20),
        cyl(0.2, 0.2, 0.07, '#aab2b8', 0.36, 0.105, 0.36, { ...metal, r: [0, 0, 0] }, 20),
      );
      g.userData.spin = reels.map((r) => [r, 1.4, 'x']);
      return g;
    },

    livealbum: () => {
      const mic = G(cyl(0.035, 0.028, 0.2, '#2b2b33', 0, 0, 0), ball(0.07, '#c9d1d9', 0, 0.15, 0, steel), tor(0.07, 0.008, '#6e7884', 0, 0.15, 0, { ...steel, r: [PI / 2, 0, 0] }));
      mic.position.set(0.42, 1.22, 0.26);
      mic.rotation.z = 0.45;
      return G(
        cyl(0.7, 0.72, 0.06, '#2a2226', 0, 0.03, 0, {}, 24),
        box(0.5, 0.2, 0.2, '#555a60', -0.14, 0.16, -0.14),
        cyl(0.5, 0.5, 0.02, '#16161a', -0.14, 0.76, -0.14, { r: [PI / 2, 0, 0], roughness: 0.3, flatShading: false }, 40),
        [0.28, 0.36, 0.44].map((r) => tor(r, 0.004, '#3a3a44', -0.14, 0.76, -0.128)),
        disc(0.2, -0.14, 0.76, -0.127, {
          bg: '#c0283a',
          draw: (g, w) => {
            g.strokeStyle = '#f2d27a'; g.lineWidth = w * 0.02;
            g.beginPath(); g.arc(w / 2, w / 2, w * 0.36, 0, 7); g.stroke();
            g.fillStyle = '#16161a'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.04, 0, 7); g.fill();
          },
        }),
        at(G(pole(1.15)), 0.5, 0, 0.26), mic,
        note(0.2, 1.5, 0.1), note(0.55, 1.62, 0.1, '#1e2227', 0.8),
      );
    },

    smilingboot: () => {
      const b = '#7a4a26';
      const d = '#3a2412';
      const mid = '#8a5a32';
      return G(
        box(0.9, 0.07, 0.34, d, 0.06, 0.125, 0), box(0.24, 0.1, 0.32, d, -0.26, 0.05, 0), box(0.44, 0.09, 0.32, d, 0.28, 0.045, 0),
        box(0.52, 0.3, 0.32, mid, -0.1, 0.31, 0),
        sph(0.2, mid, 0.28, 0.3, 0, { s: [1.2, 0.8, 0.8] }, 2), sph(0.16, '#6b4226', 0.38, 0.27, 0, { s: [1, 0.8, 0.86] }, 2),
        cyl(0.19, 0.2, 0.66, b, -0.2, 0.78, 0, {}, 14), cyl(0.205, 0.205, 0.08, d, -0.2, 1.12, 0, {}, 14),
        [0.6, 0.73, 0.86, 0.99].map((y) => box(0.03, 0.03, 0.2, '#f1e6c8', -0.012, y, 0, { r: [0.35, 0, 0] })),
        // the face, on the side of the shaft
        ball(0.06, '#fffdf5', -0.27, 0.92, 0.165), ball(0.06, '#fffdf5', -0.12, 0.92, 0.165),
        ball(0.028, '#1e2227', -0.26, 0.92, 0.215), ball(0.028, '#1e2227', -0.11, 0.92, 0.215),
        tor(0.1, 0.022, '#fffdf5', -0.195, 0.76, 0.185, { r: [0, 0, PI] }, PI),
        [-0.32, -0.07].map((x) => sph(0.035, '#e08a7a', x, 0.8, 0.165, { s: [1, 1, 0.4] }, 1)),
        note(0.25, 0.9, 0), note(0.5, 1.15, 0, '#1e2227', 0.85), note(0.2, 1.35, 0, '#1e2227', 0.7),
      );
    },

    metalcover: () => {
      const fl = flames(4, 0.16, 0.0, 0.26, 9);
      const fire = G(fl);
      fire.position.set(0.4, 0, 0.3);
      const sleeve = G(
        box(0.7, 0.7, 0.03, '#16161a', 0, 0, 0),
        plate(0.66, 0.66, 0, 0, 0.017, {
          bg: '#16161a',
          draw: (g, w, h) => {
            for (const [x, s, c] of [[0.2, 0.2, '#ff6a1f'], [0.4, 0.28, '#ffb02e'], [0.6, 0.24, '#ff6a1f'], [0.8, 0.18, '#ffb02e']]) {
              g.fillStyle = c; g.beginPath(); g.moveTo(w * (x - 0.1), h * 0.9); g.quadraticCurveTo(w * (x - 0.08), h * (0.9 - s), w * x, h * (0.9 - s * 1.6)); g.quadraticCurveTo(w * (x + 0.1), h * (0.9 - s * 0.6), w * (x + 0.1), h * 0.9); g.fill();
            }
            g.save(); g.translate(w / 2, h * 0.4); g.rotate(-0.12); drawCanoe(g, 0, 0, w * 0.62, '#e4e9ed', CREW.map(([x]) => [x, '#e4e9ed'])); g.restore();
          },
        }),
      );
      sleeve.position.set(-0.3, 0.96, -0.1);
      sleeve.rotation.x = -0.1;
      const red = { roughness: 0.3 };
      const guitar = G(
        box(0.16, 0.6, 0.05, '#b01515', -0.13, 0.3, 0, { ...red, r: [0, 0, -0.5] }), box(0.16, 0.6, 0.05, '#b01515', 0.13, 0.3, 0, { ...red, r: [0, 0, 0.5] }),
        box(0.22, 0.24, 0.05, '#b01515', 0, 0.52, 0, red),
        box(0.06, 0.78, 0.035, '#5a361f', 0, 0.98, 0), box(0.1, 0.16, 0.035, '#16161a', 0, 1.42, 0),
        [0.48, 0.58].map((y) => box(0.12, 0.04, 0.02, '#d5dbe0', 0, y, 0.03, metal)),
        box(0.02, 0.9, 0.005, '#e4e9ed', 0, 0.95, 0.021, metal),
      );
      guitar.position.set(0.4, 0.02, 0.12);
      guitar.rotation.set(-0.12, -0.2, -0.1);
      const g = G(
        box(0.66, 0.6, 0.3, '#1b1b1f', -0.3, 0.3, -0.1), box(0.56, 0.4, 0.02, '#3a3d42', -0.3, 0.26, 0.055),
        [-0.5, -0.4, -0.3].map((x) => cyl(0.025, 0.025, 0.02, '#c8a046', x, 0.53, 0.06, { ...gold, r: [PI / 2, 0, 0] })),
        sleeve, guitar, fire,
      );
      g.userData.flicker = fl;
      return g;
    },

    // ======== stop 7: adaptations ========
    cartoon1996: () => G(
      table(0.5, 0.9, 0.55),
      box(0.86, 0.64, 0.5, '#7a5230', 0, 0.85, 0), box(0.6, 0.5, 0.02, '#2b2b33', -0.09, 0.86, 0.251),
      plate(0.54, 0.44, -0.09, 0.86, 0.263, {
        lit: 0.5,
        draw: (g, w, h) => {
          g.fillStyle = '#3b3f7a'; g.fillRect(0, 0, w, h);
          g.fillStyle = '#f7ecb5'; g.beginPath(); g.arc(w * 0.76, h * 0.25, h * 0.11, 0, 7); g.fill();
          g.save(); g.translate(w * 0.46, h * 0.52); g.rotate(-0.1); drawCanoe(g, 0, 0, w * 0.62, '#e08a2e', [[-26, '#e0503a'], [0, '#4fa468'], [26, '#5a9be0']]); g.restore();
        },
      }),
      [0.98, 0.84].map((y) => cyl(0.045, 0.045, 0.03, '#2b2b33', 0.32, y, 0.26, { r: [PI / 2, 0, 0] })),
      [0.68, 0.72, 0.76].map((y) => box(0.12, 0.012, 0.01, '#4a2c16', 0.32, y, 0.252)),
      [-1, 1].map((s) => cyl(0.008, 0.008, 0.5, '#555a60', s * 0.14, 1.4, 0, { ...metal, r: [0, 0, -s * 0.55] })),
      [-1, 1].map((s) => sph(0.025, '#555a60', s * 0.27, 1.61, 0, metal, 0)),
    ),

    radio2001: () => {
      const wave = glow('#f2c94c', 0.9);
      return G(
        table(0.6, 0.9, 0.5),
        box(0.62, 0.36, 0.3, '#7a4a26', 0, 0.81, 0), cyl(0.31, 0.31, 0.3, '#7a4a26', 0, 0.99, 0, { r: [PI / 2, 0, 0] }, 24),
        cyl(0.19, 0.19, 0.02, '#d9c79a', 0, 1.04, 0.151, { r: [PI / 2, 0, 0] }, 20),
        [-0.1, -0.05, 0, 0.05, 0.1].map((x) => box(0.018, Math.sqrt(0.035 - x * x) * 1.8, 0.012, '#7a4a26', x, 1.04, 0.163)),
        box(0.34, 0.07, 0.012, '#f2d27a', 0, 0.76, 0.152, glow('#f2c94c', 0.9)), box(0.012, 0.07, 0.014, '#c0283a', -0.04, 0.76, 0.154),
        [-0.2, 0.2].map((x) => cyl(0.04, 0.04, 0.03, '#2b2b33', x, 0.68, 0.16, { r: [PI / 2, 0, 0] })),
        [0.12, 0.2, 0.28].map((r) => tor(r, 0.012, '#f2c94c', 0.3, 1.28, 0, { ...wave, r: [0, 0, 0.1] }, 1.3)),
        [0.12, 0.2, 0.28].map((r) => tor(r, 0.012, '#f2c94c', -0.3, 1.28, 0, { ...wave, r: [0, 0, PI - 1.4] }, 1.3)),
      );
    },

    wildrun: () => {
      const arm = G(box(1.0, 0.1, 0.05, '#16161a', 0.5, 0.05, 0), plate(1.0, 0.1, 0.5, 0.05, 0.027, { draw: stripes }));
      arm.position.set(-0.5, 0.73, 0);
      arm.rotation.z = 0.3;
      const board = G(
        box(1.0, 0.62, 0.04, '#16161a', 0, 0.31, 0),
        // the slate is ruled but blank: no title, no date
        plate(0.94, 0.56, 0, 0.31, 0.022, {
          bg: '#16161a',
          draw: (g, w, h) => {
            g.strokeStyle = '#c9ccd1';
            g.lineWidth = h * 0.014;
            for (const y of [0.34, 0.66]) { g.beginPath(); g.moveTo(w * 0.04, h * y); g.lineTo(w * 0.96, h * y); g.stroke(); }
            for (const [x, y0, y1] of [[0.36, 0.66, 0.98], [0.66, 0.66, 0.98], [0.5, 0.34, 0.66]]) { g.beginPath(); g.moveTo(w * x, h * y0); g.lineTo(w * x, h * y1); g.stroke(); }
          },
        }),
        box(1.0, 0.1, 0.05, '#16161a', 0, 0.67, 0), plate(1.0, 0.1, 0, 0.67, 0.027, { draw: stripes }),
        arm, cyl(0.035, 0.035, 0.07, '#aab2b8', -0.48, 0.73, 0, { ...metal, r: [PI / 2, 0, 0] }),
      );
      board.position.set(0.08, 0.5, -0.05);
      board.rotation.x = -0.12;
      const reel = G(
        cyl(0.3, 0.3, 0.04, '#6e7884', 0, 0, 0, { ...metal, r: [PI / 2, 0, 0] }, 24),
        [0, 1, 2, 3, 4].map((i) => cyl(0.065, 0.065, 0.045, '#2b2b33', Math.sin(i * 1.257) * 0.17, Math.cos(i * 1.257) * 0.17, 0, { r: [PI / 2, 0, 0] }, 10)),
        cyl(0.05, 0.05, 0.05, '#1e2227', 0, 0, 0, { r: [PI / 2, 0, 0] }, 10),
      );
      reel.position.set(-0.5, 0.3, 0.3);
      const g = G(
        [-0.3, 0.46].map((x) => cyl(0.02, 0.02, 0.56, '#555a60', x, 0.26, -0.08, metal)),
        board, reel,
        box(0.7, 0.012, 0.09, '#2b2b33', 0.1, 0.006, 0.34, { r: [0, 0.2, 0] }),
      );
      g.userData.spin = [[reel, 0.8]];
      return g;
    },

    directorchair: () => {
      const w = '#8a5a32';
      const cloth = '#1f2a44';
      return G(
        // folding legs, crossed at the front and at the back
        [-0.28, 0.28].flatMap((z) => [0.55, -0.55].map((a) => box(0.05, 1.0, 0.05, w, 0, 0.42, z, { r: [0, 0, a] }))),
        [-0.32, 0.32].flatMap((x) => [box(0.05, 0.05, 0.62, w, x, 0.82, 0), box(0.07, 0.04, 0.62, w, x, 1.1, 0), box(0.05, 0.3, 0.05, w, x, 0.96, 0.28), box(0.05, 0.78, 0.05, w, x, 1.2, -0.28)]),
        box(0.62, 0.03, 0.56, cloth, 0, 0.83, 0), box(0.66, 0.26, 0.03, cloth, 0, 1.44, -0.28),
        // a megaphone and a rolled script on the seat
        cyl(0.15, 0.045, 0.42, '#c0283a', 0.06, 0.98, 0.06, { r: [0, 0, PI / 2 - 0.25] }, 14),
        cyl(0.155, 0.155, 0.02, '#f6f0e0', 0.26, 1.03, 0.06, { r: [0, 0, PI / 2 - 0.25] }, 14),
        box(0.03, 0.12, 0.03, '#2b2b33', -0.02, 0.9, 0.06),
        cyl(0.045, 0.045, 0.4, '#efe2bd', -0.16, 0.89, 0.18, { r: [PI / 2, 0, 0.3] }, 10),
      );
    },

    soulpepper: () => {
      const skin = { roughness: 0.3, flatShading: false };
      const pepper = G(
        sph(0.2, '#d92b2b', 0, 0.95, 0, { s: [1, 1.15, 1], ...skin }, 3),
        cone(0.185, 0.56, '#d92b2b', 0.03, 0.6, 0, { ...skin, ...glow('#8c1616', 0.9), r: [0, 0, PI + 0.15] }, 14),
        cone(0.15, 0.1, '#3e8a55', 0, 1.2, 0, {}, 6), cyl(0.025, 0.035, 0.18, '#3e8a55', 0.03, 1.32, 0, { r: [0, 0, -0.35] }),
        [-0.07, 0.07].map((x) => ball(0.03, '#1e2227', x, 1.0, 0.185)),
        sph(0.05, '#6e0e0e', 0, 0.88, 0.185, { s: [1, 1.25, 0.5] }, 1),
      );
      const g = G(
        box(1.3, 0.22, 0.7, '#5a361f', 0, 0.11, 0),
        box(1.2, 1.3, 0.05, '#2b2338', 0, 0.87, -0.32),
        [-0.5, 0.5].map((x) => box(0.22, 1.2, 0.07, '#8c1a2a', x, 0.82, -0.24)), box(1.3, 0.18, 0.12, '#8c1a2a', 0, 1.5, -0.22),
        cone(0.42, 1.25, '#fff3b0', 0, 0.86, 0, { transparent: true, opacity: 0.13, depthWrite: false, ...glow('#fff3b0', 0.5) }, 16),
        pepper,
        note(-0.4, 0.8, 0.1, '#f2d27a'), note(0.36, 0.95, 0.1, '#f2d27a', 0.85), note(0.42, 0.55, 0.15, '#f2d27a', 0.7),
      );
      pepper.position.y = 0.2;
      g.userData.float = pepper;
      return g;
    },
  };
}
