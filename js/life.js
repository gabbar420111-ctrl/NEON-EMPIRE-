import * as THREE from 'three';
import { input } from './input.js';
import { load, store, settings } from './settings.js';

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
  const cars = Array.from({ length: 18 }, (_, i) => {
    const g = new THREE.Group(), paint = mat(pick([0xff3d6e, 0x20c9b8, 0xffc53d, 0x6c5ce7, 0xeeeeee]), { metalness: .4, roughness: .25 });
    part(g, paint, 2.2, .7, 4.4, 0, .75, 0, true); part(g, glass, 1.9, .6, 2.2, 0, 1.4, -.3); part(g, paint, 1.95, .1, 1.7, 0, 1.75, -.3);
    for (const x of [-1.1, 1.1]) for (const z of [-1.4, 1.4]) part(g, tyre, .35, .75, .75, x, .4, z);
    for (const x of [-.7, .7]) { part(g, head, .45, .22, .1, x, .85, 2.22); part(g, tail, .45, .22, .1, x, .85, -2.22); }
    scene.add(g);
    const car = { g, along: i % 2 === 0, road: ((i % 7) - 3) * 50, d: i % 4 < 2 ? 1 : -1, s: R(-200, 200), speed: 0, ai: true };
    place(car); return car;
  });
  function place(c) {
    if (c.along) { c.g.position.set(c.road - c.d * 2.5, 0, c.s); c.g.rotation.y = c.d > 0 ? 0 : Math.PI; }
    else { c.g.position.set(c.s, 0, c.road + c.d * 2.5); c.g.rotation.y = c.d * Math.PI / 2; }
  }
  const people = Array.from({ length: 28 }, () => {
    const g = new THREE.Group(), shirt = mat(new THREE.Color().setHSL(Math.random(), .65, .55));
    part(g, shirt, .65, .8, .38, 0, 1.25, 0); part(g, skin, .4, .4, .4, 0, 1.9, 0);
    const legs = [-.17, .17].map(x => part(g, tyre, .25, .85, .25, x, .43, 0));
    scene.add(g); return { g, legs, t: 0, cx: 0, cz: 0, wait: 0, speed: R(1.5, 2.8), far: true };
  });
  function respawn(n, p) {
    const snap = v => THREE.MathUtils.clamp(Math.floor((v + R(-80, 80)) / 50), -4, 3) * 50 + 25;
    n.cx = snap(p.x); n.cz = snap(p.z); n.t = R(0, 156); n.far = false;
  }

  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { base: { value: new THREE.Color() }, time: { value: 0 }, night: { value: 0 } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 base;uniform float time,night;varying vec3 v;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){float y=max(v.y,0.);vec3 c=mix(base,base*vec3(.35,.45,.8),sqrt(y));
    vec2 p=v.xz/(y+.15)*2.+time*.02;float k=n(p)*.6+n(p*2.7)*.3+n(p*7.)*.1;
    c=mix(c,mix(vec3(1.,.93,.88),base*1.4,night),smoothstep(.5,.8,k)*smoothstep(0.,.2,y)*.85);
    c+=step(.996,h(floor(v.xz/(y+.3)*220.)))*night*y;gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
  scene.add(sky);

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
  let driven = null, near = null, talker = null, talk = '', talkTime = 0, wanted = false, camYaw = 0, clock = 0;
  use.onclick = () => wanted = true;
  addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat && !hud.hidden) wanted = true; });

  const labels = on => { document.getElementById('run').textContent = on ? 'Gas' : 'Run'; document.getElementById('jump').textContent = on ? 'Brake' : 'Jump'; };
  const hit = (x, z) => Math.abs(x) > 220 || z < -220 || z > 220 || world.solids.some(b => Math.abs(x - b.x) < b.hw + 1.4 && Math.abs(z - b.z) < b.hd + 1.4);
  function leave() {
    const p = driven.g.position, h = driven.g.rotation.y;
    const side = [1, -1].find(k => !hit(p.x + Math.cos(h) * 2.4 * k, p.z - Math.sin(h) * 2.4 * k)) || 0;
    player.model.position.set(p.x + Math.cos(h) * 2.4 * side, 0, p.z - Math.sin(h) * 2.4 * side);
    player.state.yaw = h + Math.PI; driven.speed = 0; driven = null; labels(false);
  }

  const life = {
    money: load('money') || 0,
    get driving() { return !!driven; },
    reset(money) { if (driven) leave(); life.money = money ?? 0; store('money', life.money); carrying = false; nextStop(); },
    update(dt, camera, night) {
      const p = player.model.position;
      clock += dt; talkTime -= dt;
      for (const c of cars) {
        if (!c.ai) continue;
        const blocked = [p, ...cars.filter(o => o !== c).map(o => o.g.position)].some(o => {
          const ahead = ((c.along ? o.z : o.x) - c.s) * c.d, side = Math.abs((c.along ? o.x - c.g.position.x : o.z - c.g.position.z));
          return ahead > 0 && ahead < 8 && side < 2;
        });
        c.speed = blocked ? 0 : Math.min(11, c.speed + 6 * dt);
        c.s += c.speed * c.d * dt;
        if (Math.abs(c.s) > 215) c.s = -215 * c.d;
        place(c);
      }
      for (const n of people) {
        if (n.far || n.g.position.distanceTo(p) > 130) respawn(n, p);
        const moving = n !== talker || talkTime <= 0;
        if (moving) n.t = (n.t + n.speed * dt) % 156;
        const s = Math.floor(n.t / 39), a = n.t % 39 - 19.5;
        n.g.position.set(n.cx + [a, 19.5, -a, -19.5][s], .16, n.cz + [-19.5, a, 19.5, -a][s]);
        n.g.rotation.y = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][s];
        n.legs.forEach((l, i) => l.rotation.x = moving ? Math.sin(n.t * 4 + i * Math.PI) * .6 : 0);
      }

      if (driven) {
        const c = driven, g = c.g;
        const gas = input.run || input.y > .35, brake = input.jump || input.y < -.35;
        if (gas) c.speed = Math.min(28, c.speed + 12 * dt);
        if (brake) c.speed = Math.max(-8, c.speed - 24 * dt);
        if (!gas && !brake) c.speed *= Math.pow(.6, dt);
        g.rotation.y -= input.x * dt * 2 * THREE.MathUtils.clamp(c.speed / 8, -1, 1);
        const x = g.position.x + Math.sin(g.rotation.y) * c.speed * dt, z = g.position.z + Math.cos(g.rotation.y) * c.speed * dt;
        if (hit(x, z)) c.speed *= -.25; else g.position.set(x, 0, z);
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
        const car = cars.find(c => c.g.position.distanceTo(p) < 4.5);
        const npc = people.find(n => n.g.position.distanceTo(p) < 3);
        near = car ? { car } : npc ? { npc } : null;
      }
      use.hidden = !driven && !near;
      use.textContent = driven ? 'Exit car' : near?.car ? 'Drive' : 'Talk';
      if (wanted && dt) {
        if (driven) leave();
        else if (near?.car) { driven = near.car; driven.ai = false; camYaw = 0; labels(true); }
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
      sky.position.copy(camera.position);
      sky.material.uniforms.base.value.copy(scene.fog.color);
      sky.material.uniforms.time.value = clock;
      sky.material.uniforms.night.value = night;
    }
  };
  nextStop();
  return life;
}
