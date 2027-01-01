import { settings } from './settings.js';
export const input = { x: 0, y: 0, run: false, jump: false, lookX: 0, lookY: 0, view: false };
const keys = new Set(), pointers = new Map(), held = { run: false, jump: false };
const stick = document.getElementById('stick'), knob = stick.firstElementChild;
let detected = matchMedia('(pointer: coarse)').matches ? 'mobile' : 'pc', padView = false;
const mode = () => settings.controls === 'auto' ? detected : settings.controls;
export const applyMode = () => document.body.className = mode();

export function initInput(canvas) {
  addEventListener('keydown', e => {
    if (e.target.closest?.('#menu')) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code); detected = 'pc'; applyMode();
    if (e.code === 'KeyV' && !e.repeat) input.view = true;
  });
  addEventListener('keyup', e => keys.delete(e.code));
  canvas.addEventListener('pointerdown', e => {
    detected = e.pointerType === 'mouse' ? 'pc' : 'mobile'; applyMode();
    const move = mode() === 'mobile' && e.clientX < innerWidth / 2 && ![...pointers.values()].some(p => p.move);
    pointers.set(e.pointerId, { move, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (move) Object.assign(stick.style, { left: e.clientX - 55 + 'px', top: e.clientY - 55 + 'px', bottom: 'auto' });
  });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (!p.move) { input.lookX += e.clientX - p.x; input.lookY += e.clientY - p.y; }
    p.x = e.clientX; p.y = e.clientY;
  });
  const end = e => {
    if (pointers.get(e.pointerId)?.move) Object.assign(stick.style, { left: '', top: '', bottom: '' });
    pointers.delete(e.pointerId);
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, end);
  for (const id of ['run', 'jump']) {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', e => { held[id] = true; b.setPointerCapture(e.pointerId); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => held[id] = false);
  }
  document.getElementById('view').addEventListener('click', () => input.view = true);
  for (const t of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
  addEventListener('blur', clearInput);
  applyMode();
}
export function clearInput() {
  keys.clear(); pointers.clear(); held.run = held.jump = false;
  input.lookX = input.lookY = 0; input.view = false;
  knob.style.transform = '';
  Object.assign(stick.style, { left: '', top: '', bottom: '' });
}
export function pollInput(dt) {
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0;
  let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
  let y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
  let tx = 0, ty = 0;
  for (const p of pointers.values()) if (p.move) {
    const dx = p.x - p.sx, dy = p.y - p.sy, s = Math.max(1, Math.hypot(dx, dy) / 45);
    tx = dx / s; ty = dy / s; x += tx / 45; y -= ty / 45;
  }
  knob.style.transform = `translate(${tx}px,${ty}px)`;
  input.run = held.run || !!k('ShiftLeft', 'ShiftRight');
  input.jump = held.jump || keys.has('Space');
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (pad) {
    const a = i => Math.abs(pad.axes[i] || 0) > .15 ? pad.axes[i] : 0;
    x += a(0); y -= a(1);
    input.lookX += a(2) * 600 * dt; input.lookY += a(3) * 400 * dt;
    input.jump ||= pad.buttons[0]?.pressed;
    input.run ||= pad.buttons[1]?.pressed;
    const v = !!pad.buttons[3]?.pressed;
    if (v && !padView) input.view = true;
    padView = v;
  }
  const len = Math.max(1, Math.hypot(x, y));
  input.x = x / len; input.y = y / len;
}
