// Pure wanted-level and police navigation logic (testable without graphics).
const AT = [0, 1, 3, 6, 10, 15];
export function createWanted() {
  const w = {
    heat: 0, stars: 0, calm: 0,
    add(n) { w.heat = Math.min(18, w.heat + n); w.stars = AT.filter(a => w.heat >= a).length - 1; w.calm = 0; },
    clear() { w.heat = w.stars = w.calm = 0; },
    // one star drops after staying out of sight long enough
    update(dt, seen) {
      if (!w.stars) { w.heat = Math.max(0, w.heat - dt * .05); return; }
      w.calm = seen ? 0 : w.calm + dt;
      if (w.calm > 8 + w.stars * 4) { w.stars--; w.heat = AT[w.stars]; w.calm = 0; }
    }
  };
  return w;
}
const node = v => Math.max(-3, Math.min(3, Math.round(v / 50))) * 50;
// Units drive the road grid: to a junction, then the next junction closer to the target.
export function drive(u, target, speed, dt) {
  const limit = v => Math.max(-150, Math.min(150, v));
  let tx = limit(target.x), tz = limit(target.z), left = speed * dt;
  // aim for the closest point on a road
  if (Math.abs(tx - node(tx)) < Math.abs(tz - node(tz))) tx = node(tx); else tz = node(tz);
  for (let i = 0; i < 4 && left > 0; i++) {
    const dx = u.nx - u.x, dz = u.nz - u.z, d = Math.hypot(dx, dz);
    if (d > left) { u.x += dx / d * left; u.z += dz / d * left; u.h = Math.atan2(dx, dz); return; }
    u.x = u.nx; u.z = u.nz; left -= d;
    const onX = u.x === node(u.x), onZ = u.z === node(u.z), ex = node(tx) - u.x, ez = node(tz) - u.z;
    if (onX && tx === u.x && Math.abs(tz - u.z) <= 50) u.nz = tz;
    else if (onZ && tz === u.z && Math.abs(tx - u.x) <= 50) u.nx = tx;
    else if (onX && onZ) { if (ex && (Math.abs(ex) >= Math.abs(ez) || !ez)) u.nx += Math.sign(ex) * 50; else if (ez) u.nz += Math.sign(ez) * 50; else if (tx === u.x) u.nz = tz; else u.nx = tx; }
    else if (onX) u.nz = (tz > u.z ? Math.ceil(u.z / 50) : Math.floor(u.z / 50)) * 50;
    else u.nx = (tx > u.x ? Math.ceil(u.x / 50) : Math.floor(u.x / 50)) * 50;
    if (u.nx === u.x && u.nz === u.z) return;
  }
}
export function place(u, x, z) {
  u.x = u.nx = node(x); u.z = u.nz = node(z); u.h = 0;
}
