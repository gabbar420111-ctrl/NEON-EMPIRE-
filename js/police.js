import * as THREE from 'three';
import { createWanted, drive, place } from './wanted.js';
import { settings, preset, load, store } from './settings.js';
import { W } from './weather.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .35, metalness: .3, ...extra });
// patrol, motorcycle, patrol, SUV, response truck, patrol
const KINDS = [[2.1, .8, 4.4, 0x1b2236], [.6, .8, 2.2, 0xeeeeee], [2.1, .8, 4.4, 0x1b2236], [2.4, 1.3, 4.8, 0x10131c], [2.6, 2.2, 6, 0x2b3a2f], [2.1, .8, 4.4, 0x1b2236]];
const RADIO = ['', 'Dispatch: drive carefully, courier.', 'Dispatch: units 2 and 3, stop that courier.', 'Dispatch: all nearby patrols, respond.', 'Dispatch: Tactical Team Violet is rolling.', 'Dispatch: citywide alert. Lock down Neon City.'];
const STATION = { x: 44.5, z: -44.5 }, HOSPITAL = { x: -44.5, z: 44.5 };

export function createPolice(scene, player, life, solids) {
  settings.diff ||= 1;
  const w = createWanted();
  const red = mat(0xff2233, { emissive: 0xff0000 }), blue = mat(0x2255ff, { emissive: 0x0033ff }), dark = mat(0x16161c), uniform = mat(0x24407a), skin = mat(0xc98e6b);
  const part = (g, m, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(box, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); g.add(o); };
  const units = KINDS.map(([wide, h, len, color]) => {
    const car = new THREE.Group(), cop = new THREE.Group();
    part(car, mat(color), wide, h, len, 0, .4 + h / 2, 0); part(car, dark, wide * .85, .55, len * .4, 0, .65 + h, -.2);
    for (const z of [-len / 3, len / 3]) part(car, dark, wide + .15, .75, .7, 0, .4, z);
    part(car, red, wide * .35, .22, .35, -wide * .22, h + 1.05, -.2); part(car, blue, wide * .35, .22, .35, wide * .22, h + 1.05, -.2);
    part(cop, uniform, .65, .8, .4, 0, 1.25, 0); part(cop, skin, .4, .4, .4, 0, 1.9, 0); part(cop, dark, .45, .15, .45, 0, 2.16, 0); part(cop, dark, .45, .85, .3, 0, .43, 0);
    car.visible = cop.visible = false; scene.add(car, cop);
    return { car, cop, on: false, out: false };
  });
  const glow = new THREE.PointLight(0xff0000, 0, 30, 1.5); scene.add(glow);
  for (const [spot, text, color] of [[STATION, 'POLICE', '#3d7bff'], [HOSPITAL, 'HOSPITAL', '#ff4d6d']]) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.fillText(text, 128, 46);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
    sign.position.set(spot.x, 5, spot.z); sign.scale.set(8, 2, 1); scene.add(sign);
  }

  const hud = document.getElementById('hud');
  const add = (parent, tag, css) => { const e = document.createElement(tag); e.style.cssText = css; parent.append(e); return e; };
  const panel = add(hud, 'div', 'position:fixed;top:92px;left:12px;text-shadow:0 1px 3px #000;white-space:pre-line;font-weight:700');
  const screen = add(document.body, 'div', 'position:fixed;inset:0;background:#0b0a18ee;display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;text-align:center;padding:24px;white-space:pre-line;font-size:20px;z-index:5');
  const message = add(screen, 'div', ''), ok = add(screen, 'button', ''); ok.textContent = 'Continue'; screen.hidden = true; ok.onclick = () => screen.hidden = true;
  const row = add(document.getElementById('main'), 'label', ''), sel = add(row, 'select', '');
  row.prepend('Difficulty '); [['Easy', .6], ['Normal', 1], ['Hard', 1.5]].forEach(([n, v]) => sel.add(new Option(n, v))); sel.value = settings.diff;
  sel.onchange = () => { settings.diff = +sel.value; store('settings', settings); };

  let health = 100, rep = load('rep') || 0, clock = 0, hold = 0, crash = 0, last = new THREE.Vector3(), ac, siren, taps = 0;
  // testing shortcut: tap the stars five times to add a level
  panel.onclick = () => { if (++taps % 5 === 0) w.add([1, 2, 3, 4, 5, 5][w.stars]); };
  const audio = () => {
    const A = window.AudioContext || window.webkitAudioContext;
    if (ac || !A) return ac?.resume();
    ac = new A(); const o = ac.createOscillator(); siren = ac.createGain(); siren.gain.value = 0;
    o.connect(siren).connect(ac.destination); o.start(); siren.osc = o;
  };
  addEventListener('pointerdown', audio); addEventListener('keydown', audio);
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

  function reset() {
    w.clear(); health = 100; hold = 0; life.extra.length = 0; glow.intensity = 0;
    for (const u of units) u.on = u.out = u.car.visible = u.cop.visible = false;
  }
  function finish(arrested) {
    const fee = Math.min(life.money, Math.round((arrested ? 100 * w.stars : 100) * settings.diff));
    const car = life.car; if (car && arrested) { car.on = car.mine = car.g.visible = false; }
    rep -= arrested ? w.stars : 0; store('rep', rep);
    life.reset(life.money - fee); reset();
    if (car && arrested) car.mine = false;
    const to = arrested ? STATION : HOSPITAL; player.model.position.set(to.x, 0, to.z);
    message.textContent = `${arrested ? 'ARRESTED\nYour vehicle was impounded.' : 'HOSPITAL\nThe medics patched you up.'}\nFee: $${fee}\nAny delivery failed. Head to the yellow light to retry.`;
    screen.hidden = false;
  }

  function update(dt) {
    const p = player.model.position, car = life.car;
    const speed = dt ? Math.min(40, last.distanceTo(p) / dt) : 0; last.copy(p);
    clock += dt; crash -= dt;
    if (dt) {
      if (life.stolen) { life.stolen = false; w.add(1); }
      if (car && Math.abs(car.speed) > 6) {
        for (const n of life.people) if (n.on && n.state !== 'run' && Math.hypot(n.x - p.x, n.z - p.z) < 2) { n.state = 'run'; n.timer = 5; w.add(1.5); }
      }
      if (car && life.impact > 8 && crash <= 0) {
        health -= life.impact; crash = 1;
        if (life.cars.some(c => c !== car && c.on && Math.hypot(c.g.position.x - p.x, c.g.position.z - p.z) < 5)) w.add(1);
      }
      life.impact = 0;
      if (!car && crash <= 0 && life.cars.some(c => c.on && c.ai && c.speed > 5 && Math.hypot(c.g.position.x - p.x, c.g.position.z - p.z) < 1.8)) { health -= 35; crash = 2; }
      health = Math.min(100, health + dt);
    }
    const max = preset().shadow ? 6 : 3;
    const want = Math.min(max, [1, 1, 2, 3, 5, 6][w.stars]);
    let seen = false, arresting = false;
    life.extra.length = 0;
    units.forEach((u, i) => {
      const active = i < want;
      const dist = Math.hypot(u.x - p.x, u.z - p.z);
      if (active && (!u.on || dist > 180)) { place(u, p.x + (i % 2 ? 100 : -100), p.z + (i % 3 - 1) * 50); u.on = true; u.out = false; }
      if (!active && u.on && (dist > 60 || w.stars === 0 && i > 0)) u.on = u.out = false;
      u.car.visible = u.on; u.cop.visible = u.on && u.out;
      if (!u.on) return;
      const chasing = w.stars >= 2;
      if (chasing && dist < 45) seen = true;
      if (!u.out && dt) {
        const blocked = units.some(o => o !== u && o.on && Math.hypot(o.x - u.x - Math.sin(u.h) * 4, o.z - u.z - Math.cos(u.h) * 4) < 3);
        const v = (chasing ? 12 + w.stars * 2 * settings.diff : 8) * W.grip * (blocked ? .3 : 1);
        // level 0 and 1 patrol between junctions, higher levels pursue
        if (!u.goal || Math.hypot(u.goal.x - u.x, u.goal.z - u.z) < 10) u.goal = { x: (Math.floor(Math.random() * 7) - 3) * 50, z: (Math.floor(Math.random() * 7) - 3) * 50 };
        if (!(chasing && dist < 6)) drive(u, chasing ? p : u.goal, v, dt);
        if (chasing && !car && dist < 30) { u.out = true; u.cop.position.set(u.x, 0, u.z); }
      }
      u.car.position.set(u.x, 0, u.z); u.car.rotation.y = u.h; life.extra.push(u);
      let reach = dist;
      if (u.out) {
        const o = u.cop.position, dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1, step = Math.min(d, (4 + w.stars * .5) * settings.diff * dt);
        const x = o.x + dx / d * step, z = o.z + dz / d * step;
        if (!solids.some(b => Math.abs(x - b.x) < b.hw + .3 && Math.abs(z - b.z) < b.hd + .3)) o.set(x, Math.abs(Math.sin(clock * 10)) * .1, z);
        u.cop.rotation.y = Math.atan2(dx, dz); reach = d;
        if (d < 45) seen = true;
        if (car || d > 50 || !chasing) u.out = false;
      }
      if (chasing && reach < (car ? 7 : 2.5) && speed < 3) arresting = true;
    });
    const flash = clock % .5 < .25; red.emissiveIntensity = flash ? 3 : .2; blue.emissiveIntensity = flash ? .2 : 3;
    const lead = units[0];
    glow.intensity = lead.on && w.stars >= 2 && preset().shadow ? 40 : 0;
    glow.color.set(flash ? 0xff2233 : 0x2255ff); glow.position.set(lead.x || 0, 4, lead.z || 0);
    if (siren) { siren.gain.value = w.stars >= 2 && lead.on && !hud.hidden ? .04 * settings.audio * Math.max(0, 1 - Math.hypot(lead.x - p.x, lead.z - p.z) / 120) : 0; siren.osc.frequency.value = 650 + Math.sin(clock * 5) * 250; }
    if (!dt) return;
    w.update(dt, seen);
    hold = arresting ? hold + dt : Math.max(0, hold - dt);
    panel.textContent = '★'.repeat(w.stars) + '☆'.repeat(5 - w.stars) + `\nHealth ${Math.ceil(health)}  Rep ${rep}` +
      (hold > 0 ? '\nBeing arrested: move!' : w.stars >= 2 ? (seen ? '\nPursuit: you are seen' : '\nEvading: stay out of sight') : '') + (w.stars ? '\n' + RADIO[w.stars] : '');
    if (health <= 0) finish(false); else if (hold > 3 / settings.diff) finish(true);
  }
  return { update, reset };
}
