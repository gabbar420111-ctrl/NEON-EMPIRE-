import * as THREE from 'three';
const PITCH = 50, N = 4, dummy = new THREE.Object3D();
export const LIMIT = N * PITCH + 20;
let seed = 7;
const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647);
const box = new THREE.BoxGeometry(1, 1, 1);
const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...extra });

function windows() {
  const make = lit => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = lit ? '#000' : '#fff'; g.fillRect(0, 0, 128, 128);
    for (let x = 6; x < 128; x += 20) for (let y = 6; y < 128; y += 16) {
      g.fillStyle = lit ? (rnd() < .4 ? '#ffd38a' : '#000') : '#456';
      g.fillRect(x, y, 12, 9);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  return mat(0xffffff, { map: make(false), emissiveMap: make(true), emissive: 0xffffff });
}
function instances(group, geo, material, list, cast = true) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, material, list.length);
  list.forEach(([x, y, z, sx, sy, sz, color], i) => {
    dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    if (color !== undefined) m.setColorAt(i, new THREE.Color(color));
  });
  m.castShadow = cast; m.receiveShadow = true;
  m.computeBoundingSphere();
  group.add(m);
}
export function buildWorld(scene) {
  const solids = [], chunks = [];
  const side = windows(), roof = mat(0x55525f);
  const facade = [side, side, roof, roof, side, side];
  const trunk = mat(0x6b4630), leaf = mat(0x2f8a58), pole = mat(0x333344), paint = mat(0xf1e3a0);
  const bulb = mat(0xffe2a8, { emissive: 0xffc46b });
  const neon = new THREE.MeshBasicMaterial();
  const cyl = new THREE.CylinderGeometry(.5, .5, 1, 6), cone = new THREE.IcosahedronGeometry(.5, 1);
  const plane = (w, d, color, x, y, z, extra) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color, extra));
    p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; scene.add(p);
  };
  const edge = N * PITCH;
  plane(edge * 2 + 50, edge * 2 + 50, 0x2e2d36, 0, 0, 0);
  plane(900, 60, 0xe6c58f, 0, -.05, edge + 55);
  plane(900, 500, 0x167d94, 0, -.02, edge + 335, { roughness: .12, metalness: .6 });
  plane(900, 900, 0x4d6b45, 0, -.15, -250);

  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    const cx = i * PITCH + 25, cz = j * PITCH + 25, group = new THREE.Group();
    const walks = [[cx, .08, cz, 40, .16, 40]], builds = [], trunks = [], leaves = [];
    const poles = [], bulbs = [], marks = [], signs = [];
    const tree = (x, z) => {
      trunks.push([x, 1.4, z, .5, 2.8, .5]);
      const s = rnd(2.5, 4); leaves.push([x, 3.6, z, s, s * 1.2, s]);
    };
    const downtown = Math.hypot(cx, cz) < 90;
    const park = rnd() < .14 || (i === 0 && j === 0);
    if (park) {
      walks.push([cx, .18, cz, 32, .06, 32, 0x4f9a55]);
      for (let t = 0; t < 14; t++) tree(cx + rnd(-15, 15), cz + rnd(-15, 15));
    } else {
      for (const ox of [-9, 9]) for (const oz of [-9, 9]) {
        const w = rnd(11, 15), d = rnd(11, 15), h = downtown ? rnd(20, 65) : rnd(5, 13);
        const color = [0xf2a88f, 0x8fc7c9, 0xe8dcc2, 0xa99bd1, 0x7f93b8][Math.floor(rnd(0, 5))];
        builds.push([cx + ox, h / 2, cz + oz, w, h, d, color]);
        solids.push({ x: cx + ox, z: cz + oz, hw: w / 2, hd: d / 2, h });
        if (rnd() < .3) signs.push([cx + ox, 4, cz + oz + d / 2 + .15, w * .7, .9, .2, rnd() < .5 ? 0xff3d94 : 0x35f5df]);
      }
      for (const t of [-12, 0, 12]) { tree(cx + t, cz - 18.5); tree(cx - 18.5, cz + t); }
    }
    for (const [x, z] of [[-19, -19], [19, 19]]) {
      poles.push([cx + x, 3, cz + z, .25, 6, .25]); bulbs.push([cx + x, 6.1, cz + z, .9, .35, .9]);
    }
    for (let t = -20; t <= 20; t += 8) {
      marks.push([cx + t, .03, cz - 25, 3.5, .02, .25], [cx - 25, .03, cz + t, .25, .02, 3.5]);
    }
    instances(group, box, mat(0xffffff), walks.map(w => [...w.slice(0, 6), w[6] ?? 0x8d8a94]), false);
    instances(group, box, facade, builds);
    instances(group, cyl, trunk, trunks);
    instances(group, cone, leaf, leaves);
    instances(group, cyl, pole, poles);
    instances(group, box, bulb, bulbs, false);
    instances(group, box, paint, marks, false);
    instances(group, box, neon, signs, false);
    scene.add(group);
    chunks.push({ group, x: cx, z: cz });
  }
  return { solids, chunks, night(n) { side.emissiveIntensity = n; bulb.emissiveIntensity = n * 3; } };
}
