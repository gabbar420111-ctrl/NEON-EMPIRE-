// Pure traffic and pedestrian logic (no graphics), so it can be tested on its own.
const R = (a, b) => a + Math.random() * (b - a), ri = n => Math.floor(Math.random() * n);
export const TYPES = [
  { w: 2.1, h: .7, len: 4.4, cab: 2.2, max: 12 }, { w: 2.1, h: .5, len: 4, cab: 1.5, max: 14 },
  { w: 2.2, h: 1.6, len: 5, cab: 3.6, max: 10 }, { w: 2.4, h: 2.3, len: 7, cab: 5.5, max: 8 },
  { w: 2.2, h: 1.5, len: 5, cab: 3, max: 13, siren: true }];
export const pos = c => { const off = c.parked ? 4.3 : 2; return c.along ? { x: c.road - c.d * off, z: c.s } : { x: c.s, z: c.road + c.d * off }; };
export function signal(along, t) {
  const p = (t % 24 + (along ? 0 : 12)) % 24;
  return p < 8 ? 'g' : p < 10 ? 'y' : 'r';
}
export function spawnCar(c, cars, p) {
  for (let i = 0; i < 20; i++) {
    c.along = Math.random() < .5; c.road = (ri(7) - 3) * 50; c.d = Math.random() < .5 ? 1 : -1;
    const mid = Math.max(-175, Math.min(125, Math.floor((c.along ? p.z : p.x) / 50) * 50));
    c.s = c.parked ? mid + (ri(3) - 1) * 50 + R(18, 32) : Math.max(-210, Math.min(210, (c.along ? p.z : p.x) + R(-110, 110)));
    c.speed = 0; c.stuck = 0; c.ai = !c.parked;
    const a = pos(c), nearJunction = Math.abs(c.s - Math.round(c.s / 50) * 50) < 14;
    if (!nearJunction && Math.hypot(a.x - p.x, a.z - p.z) > 30 && cars.every(o => o === c || !o.on || Math.hypot(a.x - pos(o).x, a.z - pos(o).z) > 12)) return c.on = true;
  }
  return c.on = false;
}
export function stepCars(cars, blockers, t, dt, grip = 1) {
  const sirens = cars.filter(c => c.on && c.ai && c.type.siren).map(pos);
  for (const c of cars) {
    if (!c.on || !c.ai) continue;
    const len = c.type.len, here = pos(c);
    let gap = 99, blockedByPerson = false;
    for (const o of cars) {
      if (o === c || !o.on) continue;
      const q = pos(o), ahead = ((c.along ? q.z : q.x) - c.s) * c.d;
      if (ahead > 0 && Math.abs(c.along ? q.x - here.x : q.z - here.z) < 2) gap = Math.min(gap, ahead - (len + o.type.len) / 2);
    }
    for (const q of blockers) {
      const ahead = ((c.along ? q.z : q.x) - c.s) * c.d - len / 2;
      if (ahead > -1 && ahead < gap && Math.abs(c.along ? q.x - here.x : q.z - here.z) < 2.2) { gap = ahead; blockedByPerson = true; }
    }
    let target = Math.min(c.type.max * grip, Math.sqrt(12 * grip * Math.max(0, gap - 2)));
    for (let k = -3; k <= 3; k++) {
      const line = (k * 50 - c.s) * c.d - 8 - len / 2;
      if (line < -.5 || line > 40) continue;
      const jx = c.along ? c.road : k * 50, jz = c.along ? k * 50 : c.road;
      let light = signal(c.along, t);
      // an ambulance turns cross traffic red
      if (!c.type.siren && sirens.some(s => Math.hypot(s.x - jx, s.z - jz) < 35 && (Math.abs(s.x - jx) < 3) !== c.along)) light = 'r';
      if (light === 'r' || (light === 'y' && line > c.speed * c.speed / (16 * grip))) target = Math.min(target, Math.sqrt(12 * grip * Math.max(0, line)));
    }
    c.speed = target < c.speed ? target : Math.min(target, c.speed + 5 * dt);
    c.honk = blockedByPerson && c.speed < .5;
    c.stuck = c.speed < .5 ? c.stuck + dt : 0;
    c.s += c.speed * c.d * dt;
    if (c.s * c.d > 215) c.on = false;
  }
}
const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
export function spawnPed(n, p) {
  const snap = v => Math.max(-4, Math.min(3, Math.floor((v + R(-70, 70)) / 50))) * 50 + 25;
  Object.assign(n, { cx: snap(p.x), cz: snap(p.z), t: R(0, 156), state: 'walk', timer: 0, speed: R(1.4, 2.6), phase: 0 });
  walkPos(n);
}
function walkPos(n) {
  const s = Math.floor(n.t / 39), a = n.t % 39 - 19.5;
  n.x = n.cx + [a, 19.5, -a, -19.5][s]; n.z = n.cz + [-19.5, a, 19.5, -a][s];
  n.face = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][s];
}
export function stepPed(n, peds, danger, time, dt) {
  n.timer -= dt;
  if (danger && n.state !== 'cross') { n.state = 'run'; n.timer = 3; }
  if (n.state === 'phone' || n.state === 'chat') { if (n.timer <= 0) n.state = 'walk'; return; }
  if (n.state === 'wait') {
    const p = time % 24, start = n.alongX ? 12 : 0;
    if (p >= start && p < start + 1.5) n.state = 'cross';
    else if (n.timer <= 0) n.state = 'walk';
    return;
  }
  if (n.state === 'cross') {
    const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz), step = Math.max(2.4, n.speed) * dt;
    n.face = Math.atan2(dx, dz); n.phase += step * 3;
    if (d <= step) { n.cx = n.ncx; n.cz = n.ncz; n.t = n.nt; n.state = 'walk'; walkPos(n); }
    else { n.x += dx / d * step; n.z += dz / d * step; }
    return;
  }
  if (n.state === 'run' && n.timer <= 0) n.state = 'walk';
  const speed = n.state === 'run' ? 5 : n.speed, side = Math.floor(n.t / 39);
  n.t = (n.t + speed * dt) % 156; n.phase += speed * dt * 3; walkPos(n);
  const now = Math.floor(n.t / 39);
  if (n.state !== 'walk') return;
  if (now !== side && Math.random() < .4) {
    const [sx, sz] = corner[now], alongX = Math.random() < .5;
    const ncx = n.cx + (alongX ? sx * 50 : 0), ncz = n.cz + (alongX ? 0 : sz * 50);
    if (Math.abs(ncx) > 175 || Math.abs(ncz) > 175) return;
    const j = corner.findIndex(c => c[0] === (alongX ? -sx : sx) && c[1] === (alongX ? sz : -sz));
    n.t = now * 39; walkPos(n);
    Object.assign(n, { state: 'wait', timer: 26, alongX, ncx, ncz, nt: j * 39, tx: ncx + corner[j][0] * 19.5, tz: ncz + corner[j][1] * 19.5 });
  } else if (Math.random() < dt * .04) {
    const mate = peds.find(o => o !== n && o.state === 'walk' && Math.hypot(o.x - n.x, o.z - n.z) < 4);
    n.state = mate ? 'chat' : 'phone'; n.timer = R(4, 9);
    if (mate) { mate.state = 'chat'; mate.timer = n.timer; n.face = Math.atan2(mate.x - n.x, mate.z - n.z); mate.face = n.face + Math.PI; }
  }
}
