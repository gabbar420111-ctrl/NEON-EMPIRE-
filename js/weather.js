import * as THREE from 'three';
import { settings, store } from './settings.js';

// cover, rain, visibility, wind, storm
const KINDS = { 'Clear': [0, 0, 1.15, .2, 0], 'Partly cloudy': [.35, 0, 1, .3, 0], 'Overcast': [.9, 0, .85, .4, 0], 'Light rain': [.8, .35, .75, .4, 0],
  'Heavy rain': [1, .8, .55, .7, 0], 'Thunderstorm': [1, 1, .5, 1, 1], 'Morning fog': [.4, 0, .4, .1, 0], 'Heavy fog': [.6, 0, .22, .1, 0], 'Strong wind': [.5, 0, .95, 1, 0] };
export const W = { cover: .3, rain: 0, vis: 1, wind: .3, storm: 0, wet: 0, grip: 1 };
const $ = id => document.getElementById(id);

export function createWeather(scene, renderer, sun, hemi) {
  let kind = 'Partly cloudy', timer = 100, flash = 0, thunder = 0, t = 0, sunScale = 1, mats, ac, rainGain, noise, env, stats = 0, frames = 0;
  const MAX = 2400, pts = new Float32Array(MAX * 6);
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbfd6ff, transparent: true, opacity: .45 }));
  rain.frustumCulled = false; scene.add(rain);
  const drops = Array.from({ length: MAX }, () => [Math.random() * 50 - 25, Math.random() * 25, Math.random() * 50 - 25]);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false }));
  scene.add(moon);

  const planes = scene.children.filter(o => o.geometry?.type === 'PlaneGeometry');
  const road = planes[0].material, sea = planes[2].material;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#222';
  for (let i = 0; i < 60; i++) { g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 14, 2 + Math.random() * 7, Math.random() * 3, 0, 7); g.fill(); }
  road.roughnessMap = new THREE.CanvasTexture(c); road.roughnessMap.wrapS = road.roughnessMap.wrapT = THREE.RepeatWrapping; road.roughnessMap.repeat.set(10, 10);

  function environment() {
    if (!env) {
      const s = new THREE.Scene();
      s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
        vertexShader: 'varying float y;void main(){y=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying float y;void main(){gl_FragColor=vec4(y>0.?mix(vec3(.9,.7,.6),vec3(.25,.45,.9),sqrt(y)):vec3(.12,.11,.13),1.);}' })));
      const gen = new THREE.PMREMGenerator(renderer); env = gen.fromScene(s).texture; gen.dispose();
    }
    scene.environment = settings.reflect ? env : null;
  }
  const wind = { time: { value: 0 }, power: { value: 0 } };
  function prepare() {
    mats = new Set(); scene.traverse(o => [].concat(o.material || []).forEach(m => { if (m.isMeshStandardMaterial) mats.add(m); }));
    for (const m of mats) if (m.color.getHex() === 0x2f8a58) {
      m.onBeforeCompile = s => {
        s.uniforms.wTime = wind.time; s.uniforms.wPower = wind.power;
        s.vertexShader = 'uniform float wTime,wPower;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x+=sin(wTime*2.+instanceMatrix[3].x+instanceMatrix[3].z)*wPower*.1*(position.y+.5);');
      };
      m.needsUpdate = true;
    }
    environment();
  }
  function audio() {
    if (ac) return ac.resume();
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    rainGain = play(2500, 0, true);
  }
  function play(freq, vol, loop) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gain = ac.createGain();
    s.buffer = noise; s.loop = loop; f.type = 'lowpass'; f.frequency.value = freq; gain.gain.value = vol;
    s.connect(f).connect(gain).connect(ac.destination); s.start(); return gain;
  }
  addEventListener('pointerdown', audio); addEventListener('keydown', audio);
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

  // settings
  const apply = () => { $('quality').onchange(); if (mats) environment(); };
  for (const v of ['lite', 'cinematic']) $('quality').add(new Option(v, v));
  $('quality').value = settings.quality;
  const option = (key, label, values) => {
    const row = document.createElement('label'), sel = document.createElement('select');
    row.append(label + ' ', sel); values.forEach(([v, n]) => sel.add(new Option(n, v))); sel.value = settings[key];
    sel.onchange = () => { settings[key] = +sel.value; apply(); }; $('main').append(row);
  };
  option('res', 'Resolution', [[.6, '60%'], [.8, '80%'], [1, '100%']]);
  option('shadows', 'Shadows', [[-1, 'Auto'], [0, 'Off'], [1024, 'Low'], [2048, 'High']]);
  option('reflect', 'Reflections', [[1, 'On'], [0, 'Off']]);
  option('particles', 'Rain detail', [[.3, 'Low'], [.6, 'Medium'], [1, 'High']]);
  option('fps', 'FPS limit', [[0, 'None'], [30, '30'], [60, '60']]);
  option('day', 'Day length', [[6, '6 min'], [12, '12 min'], [24, '24 min'], [48, '48 min']]);

  // developer menu: tap the clock 5 times, or press F2
  const dev = document.createElement('div');
  dev.style.cssText = 'position:fixed;top:80px;right:8px;background:#000c;padding:8px;display:flex;flex-direction:column;gap:6px;font-size:13px;max-width:220px';
  dev.hidden = true; $('hud').append(dev);
  const pick = document.createElement('select'); Object.keys(KINDS).forEach(k => pick.add(new Option(k)));
  pick.onchange = () => { kind = pick.value; timer = 300; Object.assign(W, Object.fromEntries(['cover', 'rain', 'vis', 'wind', 'storm'].map((k, i) => [k, KINDS[kind][i]]))); W.wet = W.rain ? 1 : 0; };
  const slider = (label, min, max, fn) => { const l = document.createElement('label'), i = document.createElement('input'); Object.assign(i, { type: 'range', min, max, step: .1 }); i.oninput = () => fn(+i.value); l.append(label, i); dev.append(l); return i; };
  dev.append(pick);
  const api = { setTime: null };
  slider('Time', 0, 23.9, v => api.setTime?.(v));
  slider('Sun', 0, 2, v => sunScale = v).value = 1;
  const info = document.createElement('div'); dev.append(info);
  let taps = 0, lastTap = 0;
  $('clock').addEventListener('click', () => { taps = performance.now() - lastTap < 800 ? taps + 1 : 1; lastTap = performance.now(); if (taps >= 5) { dev.hidden = !dev.hidden; taps = 0; } });
  addEventListener('keydown', e => { if (e.code === 'F2') dev.hidden = !dev.hidden; });

  api.update = (dt, camera, time, dist, raw) => {
    if (!mats) prepare();
    t += dt; timer -= dt;
    if (timer <= 0) { const keys = Object.keys(KINDS); kind = time > 5 && time < 8 && Math.random() < .4 ? 'Morning fog' : keys[Math.floor(Math.random() * keys.length)]; timer = 90 + Math.random() * 90; }
    const k = Math.min(1, dt * .12), target = KINDS[kind];
    ['cover', 'rain', 'vis', 'wind', 'storm'].forEach((n, i) => W[n] += (target[i] - W[n]) * k);
    W.wet = THREE.MathUtils.clamp(W.wet + dt * (W.rain > .1 ? W.rain * .08 : -.015), 0, 1);
    W.grip = 1 - W.wet * .3;

    const h = Math.sin((time - 6) / 24 * Math.PI * 2), day = THREE.MathUtils.clamp(h * 2 + .3, 0, 1);
    const grey = new THREE.Color(.35, .38, .44).multiplyScalar(.15 + day);
    scene.fog.color.lerp(grey, W.cover * .75); scene.background.copy(scene.fog.color);
    scene.fog.far = dist * W.vis; scene.fog.near = Math.min(40, scene.fog.far * .2);
    sun.color.set(h < 0 ? 0x8fa8ff : h < .3 ? 0xff9a55 : 0xfff0dc);
    sun.intensity *= (1 - W.cover * .75) * sunScale; if (h < 0) sun.intensity = .35 * (1 - W.cover * .6);
    if (W.storm > .6 && dt && Math.random() < dt * .12) { flash = .25; thunder = .5 + Math.random() * 2; }
    flash = Math.max(0, flash - dt);
    if (flash > 0) { hemi.intensity += 5 * (flash / .25); scene.fog.color.lerp(new THREE.Color(0xdde4ff), flash * 2); }
    if (thunder > 0 && (thunder -= dt) <= 0 && ac && settings.audio) play(180, .8 * settings.audio, false).gain.exponentialRampToValueAtTime(.001, ac.currentTime + 2);
    if (rainGain) rainGain.gain.value = $('hud').hidden ? 0 : W.rain * .12 * settings.audio;

    road.roughness = .85 - W.wet * .6; road.metalness = W.wet * .45; road.color.set(0x2e2d36).multiplyScalar(1 - W.wet * .35);
    sea.roughness = .08 + W.wind * .2;
    for (const m of mats) m.envMapIntensity = m === road ? .1 + W.wet * (.2 + day * .6) : .1 + day * .45;
    wind.time.value = t; wind.power.value = W.wind;

    const count = Math.floor(MAX * W.rain * settings.particles * (settings.battery ? .3 : 1)), p = camera.position;
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d[1] -= 28 * dt; d[0] += W.wind * 6 * dt; if (d[1] < 0) d[1] += 25; if (d[0] > 25) d[0] -= 50;
      pts.set([p.x + d[0], d[1], p.z + d[2], p.x + d[0] - W.wind * .2, d[1] + .8, p.z + d[2]], i * 6);
    }
    rainGeo.setDrawRange(0, count * 2); rainGeo.attributes.position.needsUpdate = true;
    const a = (time - 6) / 24 * Math.PI * 2;
    moon.position.set(p.x - Math.cos(a) * 500, -h * 350, p.z - 300); moon.visible = h < 0 && W.cover < .7;

    frames++; stats += raw;
    if (stats > .5) {
      if (!dev.hidden) info.textContent = `${Math.round(frames / stats)} fps · ${renderer.info.render.calls} draws · ${renderer.info.render.triangles} triangles · ${kind}`;
      frames = stats = 0;
    }
  };
  return api;
}
