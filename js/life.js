import * as THREE from 'three';
import { input } from './input.js';
import { load, store, settings } from './settings.js';
import { TYPES, pos, spawnCar, spawnPed, stepCars, stepPed, signal } from './sim.js';
import { W } from './weather.js';

const R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const lines = ['The delivery apps pay better after dark.', 'Your brother? A guy like him raced at the harbor.', 'Nice night. Too many black cars, though.', 'The Vale family owns half this city.', 'Watch the traffic, driver.'];
const box = new THREE.BoxGeometry(1, 1, 1);
const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .5, ...extra });

export function createLife(scene, world, player) {
  const head = mat(0xffffff, { emissive: 0xfff2c0 }), tail = mat(0xaa1122, { emissive: 0xff1133 });
  const glass = mat(0x182238, { metalness: .8, roughness: .1 }), tyre = mat(0x16161c), skin = mat(0xc98e6b);
  const part = (g, m, w, h, d, x, y, z, shadow) => {
    const o = new THREE.Mesh(box, m); o.scale.set(w, h, d); o.position.set(x, y, z); o.castShadow = !!shadow; g.add(o); return o;
  };
  const red = mat(0xff2233, { emissive: 0xff0000 }), blue = mat(0x2255ff, { emissive: 0x0033ff });
  const cars = Array.from({ length: 36 }, (_, i) => {
    const type = TYPES[i === 0 ? 4 : i % 4], { w, h, len, cab } = type, g = new THREE.Group();
    const paint = mat(type.siren ? 0xffffff : pick([0xff3d6e, 0x20c9b8, 0xffc53d, 0x6c5ce7, 0xeeeeee, 0x222831]), { metalness: .4, roughness: .25 });
    const top = .4 + h;
    part(g, paint, w, h, len, 0, .4 + h / 2, 0, true); part(g, glass, w - .25, .6, cab, 0, top + .3, -.3); part(g, paint, w - .2, .1, cab - .4, 0, top + .65, -.3);
    for (const x of [-w / 2, w / 2]) for (const z of [-len / 3, len / 3]) part(g, tyre, .35, .75, .75, x, .4, z);
    for (const x of [-.7, .7]) { part(g, head, .45, .22, .1, x, .85, len / 2); part(g, tail, .45, .22, .1, x, .85, -len / 2); }
    if (type.siren) { part(g, red, .6, .25, .4, -.4, top + .85, 0); part(g, blue, .6, .25, .4, .4, top + .85, 0); }
    g.visible = false; scene.add(g);
    return { g, type, parked: i >= 26, on: false, ai: false, mine: false };
  });
  const place = c => {
    const a = pos(c); c.g.position.set(a.x, 0, a.z);
    c.g.rotation.y = c.along ? (c.d > 0 ? 0 : Math.PI) : c.d * Math.PI / 2;
  };

  // pedestrians: one instanced mesh per body part
  const COUNT = 48, dummy = new THREE.Object3D(), root = new THREE.Object3D(), m4 = new THREE.Matrix4();
  const crowd = ['torso', 'head', 'hair', 'legL', 'legR', 'phone'].map(() => {
    const m = new THREE.InstancedMesh(box, mat(0xffffff), COUNT); m.frustumCulled = false; scene.add(m); return m;
  });
  const people = Array.from({ length: COUNT }, (_, i) => {
    const female = i % 2 === 1;
    const colors = [new THREE.Color().setHSL(Math.random(), .65, .55), new THREE.Color(pick([0xf1c7a5, 0xc98e6b, 0x8d5a3b])), new THREE.Color(pick([0x18120f, 0x5a3418, 0xd8b25a, 0x8a2f2f])),
      new THREE.Color(0x232a45), new THREE.Color(0x232a45), new THREE.Color(0x9ff7ff)];
    colors.forEach((c, k) => crowd[k].setColorAt(i, c));
    const n = { female, on: false, far: 0, x: 0, z: 0 }; spawnPed(n, player.model.position); return n;
  });
  const piece = (k, i, w, h, d, x, y, z, rx = 0) => {
    dummy.position.set(x, y, z); dummy.scale.set(w, h, d); dummy.rotation.set(rx, 0, 0); dummy.updateMatrix();
    crowd[k].setMatrixAt(i, m4.multiplyMatrices(root.matrix, dummy.matrix));
  };
  function drawPed(n, i) {
    const moving = n.state === 'walk' || n.state === 'run' || n.state === 'cross';
    const swing = moving ? Math.sin(n.phase) * (n.state === 'run' ? 1 : .55) : 0;
    root.position.set(n.x, .16, n.z); root.rotation.y = n.face; root.scale.setScalar(n.on ? (n.female ? .94 : 1) : 0); root.updateMatrix();
    piece(0, i, n.female ? .52 : .68, .8, .34, 0, 1.25, 0); piece(1, i, .38, .4, .38, 0, 1.88, 0);
    piece(2, i, .42, n.female ? .55 : .14, n.female ? .18 : .42, 0, n.female ? 1.85 : 2.13, n.female ? -.23 : 0);
    [-.16, .16].forEach((x, k) => piece(3 + k, i, .23, .85, .25, x, .43 + Math.abs(swing) * .05, Math.sin(k ? -swing : swing) * .35, k ? -swing : swing));
    const s = n.state === 'phone' ? 1 : 0; piece(5, i, .16 * s, .28 * s, .05 * s, .2, 1.5, .36);
  }

  let ac = null, ambient, engine, horn = 0;
  function startAudio() {
    if (ac) return ac.resume();
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A();
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), low = ac.createBiquadFilter(); src.buffer = buf; src.loop = true; low.frequency.value = 350;
    ambient = ac.createGain(); engine = { o: ac.createOscillator(), g: ac.createGain() }; engine.o.type = 'sawtooth'; engine.g.gain.value = 0;
    src.connect(low).connect(ambient).connect(ac.destination); engine.o.connect(engine.g).connect(ac.destination);
    src.start(); engine.o.start();
  }
  const beep = (f, len) => {
    if (!ac || !settings.audio) return;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.value = .05 * settings.audio;
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + len);
  };
  addEventListener('pointerdown', startAudio); addEventListener('keydown', startAudio);
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

  const menuBox = document.getElementById('main');
  const option = (key, label, values) => {
    const row = document.createElement('label'), sel = document.createElement('select');
    row.append(label + ' ', sel);
    for (const [v, t] of values) sel.add(new Option(t, v));
    sel.value = settings[key];
    sel.onchange = () => { settings[key] = key === 'ai' ? sel.value : +sel.value; store('settings', settings); if (key === 'dist') location.reload(); };
    menuBox.append(row);
  };
  const levels = [[0, 'Off'], [.5, 'Low'], [1, 'Normal'], [1.5, 'High']];
  option('traffic', 'Traffic', levels); option('peds', 'Pedestrians', levels);
  option('ai', 'AI quality', [['low', 'Low'], ['high', 'High']]);
  option('dist', 'View distance', [[0, 'Auto'], [130, 'Near'], [220, 'Medium'], [350, 'Far']]);
  option('audio', 'Sound', [[0, 'Off'], [.5, 'Normal'], [1, 'Loud']]);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { base: { value: new THREE.Color() }, time: { value: 0 }, night: { value: 0 }, cover: { value: 0 } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 base;uniform float time,night,cover;varying vec3 v;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){float y=max(v.y,0.);vec3 c=mix(base,base*vec3(.35,.45,.8),sqrt(y));
    vec2 p=v.xz/(y+.15)*2.+time*.02;float k=n(p)*.6+n(p*2.7)*.3+n(p*7.)*.1;
    c=mix(c,mix(vec3(1.,.93,.88),base*1.4,night),smoothstep(.5-cover*.45,.8-cover*.35,k)*smoothstep(0.,.2,y)*.85);
    c+=step(.996,h(floor(v.xz/(y+.3)*220.)))*night*y;gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
  scene.add(sky);

  const lamps = [true, false].map(along => {
    const m = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), 49);
    for (let i = 0; i < 49; i++) {
      const x = (i % 7 - 3) * 50, z = (Math.floor(i / 7) - 3) * 50, side = along ? 1 : -1;
      m.setMatrixAt(i, new THREE.Matrix4().makeScale(.6, .6, .6).setPosition(x + 5.6 * side, 5, z + 5.6));
      const pole = new THREE.Mesh(box, tyre); pole.scale.set(.18, 5, .18); pole.position.set(x + 5.6 * side, 2.5, z + 5.6); scene.add(pole);
    }
    m.frustumCulled = false; scene.add(m); return { m, along };
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 30, 16, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: .45, side: THREE.DoubleSide, depthWrite: false }));
  scene.add(beacon);
  let carrying = false;
  function nextStop() {
    const p = player.model.position;
    do beacon.position.set(Math.floor(R(-3, 4)) * 50, 15, Math.floor(R(-3, 4)) * 50);
    while (Math.hypot(beacon.position.x - p.x, beacon.position.z - p.z) < 60);
    beacon.material.color.set(carrying ? 0x35f5df : 0xffc53d);
  }

  const hud = document.getElementById('hud');
  const add = (tag, css) => { const e = document.createElement(tag); e.style.cssText = 'position:fixed;' + css; hud.append(e); return e; };
  const info = add('div', 'top:48px;left:12px;right:12px;pointer-events:none;text-shadow:0 1px 3px #000;white-space:pre-line');
  const use = add('button', 'right:16px;bottom:100px;min-width:90px');
  let auto = 1, frame = 0, driven = null, near = null, talker = null, talk = '', talkTime = 0, wanted = false, camYaw = 0, clock = 0;
  use.onclick = () => wanted = true;
  addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat && !hud.hidden) wanted = true; });

  const labels = on => { document.getElementById('run').textContent = on ? 'Gas' : 'Run'; document.getElementById('jump').textContent = on ? 'Brake' : 'Jump'; };
  const hit = (x, z) => cars.some(o => o !== driven && o.on && Math.hypot(o.g.position.x - x, o.g.position.z - z) < 3) || Math.abs(x) > 220 || z < -220 || z > 220 || world.solids.some(b => Math.abs(x - b.x) < b.hw + 1.4 && Math.abs(z - b.z) < b.hd + 1.4);
  function leave() {
    const p = driven.g.position, h = driven.g.rotation.y;
    const side = [1, -1].find(k => !hit(p.x + Math.cos(h) * 2.4 * k, p.z - Math.sin(h) * 2.4 * k)) || 0;
    player.model.position.set(p.x + Math.cos(h) * 2.4 * side, 0, p.z - Math.sin(h) * 2.4 * side);
    player.state.yaw = h + Math.PI; driven.speed = 0; driven.mine = true; driven = null; labels(false);
  }

  const life = {
    money: load('money') || 0,
    get driving() { return !!driven; },
    get car() { return driven; },
    cars, people, extra: [], stolen: false, impact: 0,
    reset(money) { if (driven) leave(); life.money = money ?? 0; store('money', life.money); carrying = false; nextStop(); },
    update(dt, camera, night, time) {
      const p = player.model.position, view = scene.fog.far;
      clock += dt; talkTime -= dt; horn -= dt; frame++;
      if (dt) auto = THREE.MathUtils.clamp(auto + (dt > .04 ? -.1 : dt < .025 ? .05 : 0) * dt, .4, 1);
      const rush = (time > 7 && time < 9) || (time > 17 && time < 19);
      const busy = (Math.hypot(p.x, p.z) < 90 ? 1 : .65) * (1 - night * .6) * auto;
      const wantCars = Math.round(18 * settings.traffic * busy * (rush ? 1.4 : 1)), wantPeds = Math.min(COUNT, Math.round(32 * settings.peds * busy * (1 - W.rain * .6)));

      let moving = 0;
      cars.forEach((c, i) => {
        if (c === driven) return;
        const far = c.on && c.g.position.distanceTo(p) > 140;
        const allowed = c.parked ? i < 26 + 10 * auto : moving++ < wantCars;
        if (far || (c.stuck > 20 && c.g.position.distanceTo(p) > 45)) { c.on = false; c.mine = false; }
        if (!c.on && allowed && !c.mine) { if (spawnCar(c, cars, p)) place(c); }
        else if (c.on && !allowed && !c.mine && c.g.position.distanceTo(p) > 60) c.on = false;
        c.g.visible = c.on && c.g.position.distanceTo(p) < view;
      });
      const walkers = people.filter(n => n.on && n.state === 'cross');
      if (dt) stepCars(cars, driven ? [...walkers, ...life.extra] : [p, ...walkers, ...life.extra], clock, dt, W.grip * (.6 + .4 * Math.min(1, W.vis)));
      for (const c of cars) {
        if (c.on && c.ai) place(c);
        if (c.on && c.honk && horn <= 0 && c.g.position.distanceTo(p) < 25) { beep(330, .35); horn = 4; }
      }
      const amb = cars[0];
      if (amb.on && amb.ai && amb.g.position.distanceTo(p) < 60 && horn <= 0) { beep(clock % 1 < .5 ? 700 : 950, .45); horn = .5; }
      red.emissiveIntensity = clock % .6 < .3 ? 3 : 0; blue.emissiveIntensity = 3 - red.emissiveIntensity;

      people.forEach((n, i) => {
        const dist = Math.hypot(n.x - p.x, n.z - p.z);
        if (dist > 120 || (!n.on && i < wantPeds)) { spawnPed(n, p); n.on = i < wantPeds; }
        else if (i >= wantPeds && dist > 50) n.on = false;
        n.far += dt;
        const every = dist < 45 ? 1 : settings.ai === 'low' ? 6 : 3;
        if (dt && n.on && (frame + i) % every === 0) {
          const danger = life.extra.some(q => Math.hypot(q.x - n.x, q.z - n.z) < 5) || (driven && Math.abs(driven.speed) > 5 && dist < 9) || cars.some(c => c.on && c.ai && c.speed > 6 && Math.hypot(c.g.position.x - n.x, c.g.position.z - n.z) < 3.5);
          if (!(n === talker && talkTime > 0)) stepPed(n, people, danger, clock, n.far);
          n.far = 0;
        } else if (!n.on) n.far = 0;
        drawPed(n, i);
      });
      for (const m of crowd) m.instanceMatrix.needsUpdate = true;
      if (ac) {
        const vol = document.getElementById('hud').hidden ? 0 : settings.audio;
        ambient.gain.value = vol * (.12 - night * .07);
        engine.g.gain.value = driven ? vol * .04 : 0;
        if (driven) engine.o.frequency.value = 45 + Math.abs(driven.speed) * 5;
      }

      if (driven) {
        const c = driven, g = c.g;
        const gas = input.run || input.y > .35, brake = input.jump || input.y < -.35;
        if (gas) c.speed = Math.min(28, c.speed + 12 * dt);
        if (brake) c.speed = Math.max(-8, c.speed - 24 * W.grip * dt);
        if (!gas && !brake) c.speed *= Math.pow(.6, dt);
        g.rotation.y -= input.x * dt * 2 * W.grip * THREE.MathUtils.clamp(c.speed / 8, -1, 1);
        const x = g.position.x + Math.sin(g.rotation.y) * c.speed * dt, z = g.position.z + Math.cos(g.rotation.y) * c.speed * dt;
        if (hit(x, z)) { life.impact = Math.abs(c.speed); c.speed *= -.25; } else g.position.set(x, 0, z);
        p.copy(g.position); player.model.visible = false;
        camYaw = (camYaw - input.lookX * .005 * settings.sens) * Math.pow(.4, dt);
        input.lookX = input.lookY = 0; input.view = false;
        const h = g.rotation.y + camYaw;
        camera.position.set(p.x - Math.sin(h) * 11, 5, p.z - Math.cos(h) * 11);
        camera.lookAt(p.x, 1.5, p.z);
        player.state.yaw = g.rotation.y + Math.PI;
      }

      near = null;
      if (!driven) {
        const car = cars.find(c => c.on && c.g.position.distanceTo(p) < 4.5);
        const npc = people.find(n => n.on && Math.hypot(n.x - p.x, n.z - p.z) < 3);
        near = car ? { car } : npc ? { npc } : null;
      }
      use.hidden = !driven && !near;
      use.textContent = driven ? 'Exit car' : near?.car ? 'Drive' : 'Talk';
      if (wanted && dt) {
        if (driven) leave();
        else if (near?.car) { life.stolen = !(near.car.parked || near.car.mine); driven = near.car; driven.ai = false; driven.parked = false; driven.mine = true; camYaw = 0; labels(true); }
        else if (near?.npc) { talker = near.npc; talk = pick(lines); talkTime = 4; }
      }
      wanted = false;

      if (dt && Math.hypot(beacon.position.x - p.x, beacon.position.z - p.z) < 4) {
        if (carrying) { life.money += 150; store('money', life.money); talk = 'Delivered! You earned $150.'; }
        else talk = 'Package picked up. Follow the blue light.';
        talkTime = 4; carrying = !carrying; nextStop();
      }
      const dist = Math.round(Math.hypot(beacon.position.x - p.x, beacon.position.z - p.z));
      info.textContent = `$${life.money}   ${carrying ? 'Drop off at the blue light' : 'Pick up at the yellow light'}: ${dist} m` + (talkTime > 0 ? '\n' + talk : '');

      head.emissiveIntensity = tail.emissiveIntensity = .2 + night * 2;
      for (const l of lamps) l.m.material.color.set({ g: 0x33ff66, y: 0xffcc22, r: 0xff2233 }[signal(l.along, clock)]);
      sky.position.copy(camera.position);
      sky.material.uniforms.base.value.copy(scene.fog.color);
      sky.material.uniforms.time.value = clock;
      sky.material.uniforms.night.value = night;
      sky.material.uniforms.cover.value = W.cover;
    }
  };
  nextStop();
  return life;
}
