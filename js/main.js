import * as THREE from 'three';
import { settings, preset, load, store } from './settings.js';
import { initInput, pollInput, clearInput, applyMode } from './input.js';
import { buildWorld } from './world.js';
import { createPlayer } from './player.js';
import { createLife } from './life.js';
import { createWeather } from './weather.js';
import { createPolice } from './police.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('msg').textContent = 'WebGL is unavailable. Update your browser or enable hardware acceleration.'; throw e; }
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0, 40, 200);
const camera = new THREE.PerspectiveCamera(65, 1, .2, 1000);
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a3b52, 1);
const sun = new THREE.DirectionalLight(0xffd2a1, 2);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 250 });
sun.shadow.bias = -.0005; sun.shadow.normalBias = .05;
scene.add(hemi, sun, sun.target);
const world = buildWorld(scene), player = createPlayer(scene);
const life = createLife(scene, world, player);
const weather = createWeather(scene, renderer, sun, hemi);
weather.setTime = v => time = v;
const police = createPolice(scene, player, life, world.solids);

let playing = false, started = false, time = 17.5, scale = 1, last = 0, frames = 0, since = 0, saved = 0;
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, preset().ratio) * scale);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
function graphics() {
  const p = preset();
  sun.castShadow = p.shadow > 0;
  if (p.shadow) sun.shadow.mapSize.set(Math.min(p.shadow, renderer.capabilities.maxTextureSize), Math.min(p.shadow, renderer.capabilities.maxTextureSize));
  sun.shadow.map?.dispose(); sun.shadow.map = null;
  scene.fog.far = p.dist; scale = 1; resize();
}
const snapshot = () => ({ game: 'neon-empire', version: 1, x: player.model.position.x, z: player.model.position.z, yaw: player.state.yaw, time, money: life.money });
const valid = s => s?.game === 'neon-empire' && [s.x, s.z, s.yaw, s.time].every(Number.isFinite);
const save = () => { if (started) store('save', snapshot()); };
function menu(open) {
  playing = !open; clearInput();
  $('menu').hidden = !open; $('hud').hidden = open;
  $('resume').hidden = !started;
  $('cont').disabled = !valid(load('save'));
  $('export').disabled = !started && $('cont').disabled;
  if (open) save();
}
function start(data) {
  life.reset(data?.money); police.reset(); player.reset(data); time = data?.time ?? 17.5; started = true; menu(false); save();
}
$('new').onclick = () => { if (!valid(load('save')) || $('new').dataset.sure) { delete $('new').dataset.sure; $('new').textContent = 'New game'; start(); } else { $('new').dataset.sure = 1; $('new').textContent = 'Tap again to replace your save'; } };
$('cont').onclick = () => start(load('save'));
$('resume').onclick = () => menu(false);
$('pause').onclick = () => menu(true);
addEventListener('keydown', e => { if (e.code === 'Escape' && started) menu(playing); });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) menu(true); });
addEventListener('pagehide', save);
for (const id of ['quality', 'controls', 'sens', 'battery']) {
  const el = $(id), prop = el.type === 'checkbox' ? 'checked' : 'value';
  el[prop] = settings[id];
  el.onchange = () => {
    settings[id] = id === 'sens' ? +el.value : el[prop];
    store('settings', settings); applyMode(); graphics();
  };
}
$('full').hidden = !document.documentElement.requestFullscreen;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(started ? snapshot() : load('save'))], { type: 'application/json' }));
  a.download = 'neon-empire-save.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('import').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!valid(data)) throw new Error('invalid');
    store('save', data); start(data); $('msg').textContent = '';
  } catch { $('msg').textContent = 'That file is not a Neon Empire save. Choose an exported .json file.'; }
  e.target.value = '';
};
addEventListener('resize', resize);
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); save(); location.reload(); });

const night = new THREE.Color(0x141338), day = new THREE.Color(0x8fc4ee), dusk = new THREE.Color(0xf08a78);
function sky() {
  const a = (time - 6) / 24 * Math.PI * 2, h = Math.sin(a);
  const light = THREE.MathUtils.clamp(h * 2 + .3, 0, 1);
  scene.background.copy(night).lerp(day, light).lerp(dusk, Math.max(0, 1 - Math.abs(h) * 3) * .8);
  scene.fog.color.copy(scene.background);
  hemi.intensity = .45 + light; sun.intensity = Math.max(0, h) * 2.5 + .15;
  const p = player.model.position;
  sun.position.set(p.x + Math.cos(a) * 80, Math.max(Math.abs(h) * 100, 25), p.z + 40);
  sun.target.position.copy(p);
  world.night(1.2 * (1 - light));
}
function loop(now) {
  requestAnimationFrame(loop);
  const cap = settings.battery ? 30 : settings.fps;
  if (cap && now - last < 1000 / cap - 2) return;
  const raw = (now - last) / 1000, dt = Math.min(raw, .05); last = now;
  if (playing) {
    time = (time + dt * 24 / (settings.day * 60)) % 24;
    pollInput(dt);
    if ((saved += dt) > 10) { save(); saved = 0; }
    frames++; since += raw;
    if (since > 2) {
      const fps = frames / since, target = cap === 30 || matchMedia('(pointer: coarse)').matches ? 30 : 60;
      $('fps').textContent = Math.round(fps) + ' fps';
      if (settings.quality === 'auto') {
        const next = THREE.MathUtils.clamp(scale + (fps < target * .85 ? -.1 : fps > target * .95 ? .1 : 0), .6, 1);
        if (next !== scale) { scale = next; resize(); }
      }
      frames = since = 0;
    }
    $('clock').textContent = String(Math.floor(time)).padStart(2, '0') + ':' + String(Math.floor(time % 1 * 60)).padStart(2, '0');
  }
  if (!life.driving) player.update(playing ? dt : 0, camera, world.solids);
  const p = player.model.position;
  for (const c of world.chunks) c.group.visible = Math.hypot(c.x - p.x, c.z - p.z) < preset().dist + 35;
  sky();
  weather.update(playing ? dt : 0, camera, time, preset().dist, Math.min(raw, 1));
  life.update(playing ? dt : 0, camera, 1 - THREE.MathUtils.clamp(Math.sin((time - 6) / 12 * Math.PI) * 2 + .3, 0, 1), time);
  police.update(playing ? dt : 0);
  renderer.render(scene, camera);
}
initInput(canvas);
player.reset(load('save'));
graphics(); menu(true);
$('msg').textContent = ''; $('main').hidden = false;
requestAnimationFrame(loop);
