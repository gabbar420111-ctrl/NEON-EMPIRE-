import * as THREE from 'three';
import { input } from './input.js';
import { LIMIT } from './world.js';
import { settings } from './settings.js';

export function createPlayer(scene) {
  const model = new THREE.Group();
  const part = (w, h, d, color, x, y, parent = model) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
    m.position.set(x, y, 0); m.castShadow = true; parent.add(m); return m;
  };
  part(.7, .8, .4, 0xff5fa2, 0, 1.3);
  part(.42, .42, .42, 0xc98e6b, 0, 1.95);
  const limb = (x, y, color, w) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); model.add(pivot);
    part(w, .85, w, color, 0, -.42, pivot); return pivot;
  };
  const limbs = [limb(-.18, .9, 0x27304f, .28), limb(.18, .9, 0x27304f, .28), limb(-.47, 1.65, 0xc98e6b, .2), limb(.47, 1.65, 0xc98e6b, .2)];
  scene.add(model);
  const state = { yaw: 0, pitch: .3, vy: 0, walk: 0, first: false };

  function reset(save) {
    model.position.set(save?.x ?? 0, 0, save?.z ?? 0);
    state.yaw = save?.yaw ?? 0; state.vy = 0;
  }
  function update(dt, camera, solids) {
    const p = model.position;
    state.yaw -= input.lookX * .005 * settings.sens;
    state.pitch = THREE.MathUtils.clamp(state.pitch + input.lookY * .004 * settings.sens, -.5, 1.2);
    input.lookX = input.lookY = 0;
    if (input.view) { state.first = !state.first; input.view = false; }
    const speed = input.run ? 12 : 5, s = Math.sin(state.yaw), c = Math.cos(state.yaw);
    const dx = (c * input.x - s * input.y) * speed * dt, dz = (-s * input.x - c * input.y) * speed * dt;
    const free = (x, z) => Math.abs(x) < LIMIT && z > -LIMIT && z < LIMIT + 55 &&
      !solids.some(b => Math.abs(x - b.x) < b.hw + .4 && Math.abs(z - b.z) < b.hd + .4);
    if (free(p.x + dx, p.z)) p.x += dx;
    if (free(p.x, p.z + dz)) p.z += dz;
    if (input.jump && p.y === 0) state.vy = 7;
    state.vy -= 20 * dt; p.y = Math.max(0, p.y + state.vy * dt);
    if (p.y === 0) state.vy = 0;
    const moving = Math.hypot(dx, dz) > .001;
    if (moving) {
      const diff = Math.atan2(dx, dz) - model.rotation.y;
      model.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 12);
      state.walk += dt * speed * 1.8;
    }
    const swing = moving ? Math.sin(state.walk) * .7 : 0;
    limbs.forEach((l, i) => l.rotation.x = (i === 0 || i === 3 ? 1 : -1) * swing);

    model.visible = !state.first;
    const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
    if (state.first) {
      camera.position.set(p.x, p.y + 1.95, p.z);
      camera.lookAt(p.x - s * cp, p.y + 1.95 - sp, p.z - c * cp);
    } else {
      let d = 0;
      while (d < 8) {
        const n = d + .5, x = p.x + s * cp * n, z = p.z + c * cp * n, y = p.y + 1.7 + sp * n;
        if (solids.some(b => y < b.h && Math.abs(x - b.x) < b.hw + .3 && Math.abs(z - b.z) < b.hd + .3)) break;
        d = n;
      }
      camera.position.set(p.x + s * cp * d, Math.max(.4, p.y + 1.7 + sp * d), p.z + c * cp * d);
      camera.lookAt(p.x, p.y + 1.7, p.z);
    }
  }
  return { model, state, reset, update };
}
