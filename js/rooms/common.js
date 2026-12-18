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
function tiled(t, rx, ry) {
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

function groupAt(parent, x, y, z, yaw = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  parent.add(group);
  return group;
}

// Repeated architecture is static. Draw its boxes in one pass per finish,
// even when the pieces came from differently oriented walls or galleries.
function batchBoxes(root) {
  root.updateMatrixWorld(true);
  const batches = new Map();
  root.traverse((m) => {
    if (m.geometry?.type !== 'BoxGeometry' || m.material.transparent) return;
    const key = [m.material.id, m.castShadow, m.receiveShadow].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(m);
  });
  const cube = new THREE.BoxGeometry();
  for (const items of batches.values()) {
    if (items.length < 3) continue;
    const first = items[0];
    const mesh = new THREE.InstancedMesh(cube, first.material, items.length);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    items.forEach((m, i) => {
      const { width, height, depth } = m.geometry.parameters;
      mesh.setMatrixAt(i, m.matrixWorld.clone().scale(V(width, height, depth)));
      m.removeFromParent();
      m.geometry.dispose();
    });
    root.add(mesh);
  }
}

// Soft contact shadows and pools of light without additional shadow maps.
function wash(color, opacity, additive = false) {
  const map = canvasTexture(128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.58)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
  });
  return new THREE.MeshBasicMaterial({ color, map, transparent: true, depthWrite: false, opacity,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
}

export { PI, V, std, glowing, put, box, cyl, plane, FLOOR, CEIL, rng, canvasTexture, tiled,
  sun, stop, rectClamp, groupAt, batchBoxes, wash };
