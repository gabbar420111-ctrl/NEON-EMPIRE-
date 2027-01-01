export const PRESETS = {
  lite:   { ratio: .6,  shadow: 0,    dist: 110 },
  low:    { ratio: .75, shadow: 0,    dist: 130 },
  medium: { ratio: 1,   shadow: 1024, dist: 180 },
  high:   { ratio: 1.5, shadow: 2048, dist: 260 },
  ultra:  { ratio: 2,   shadow: 4096, dist: 420 },
  cinematic: { ratio: 2, shadow: 4096, dist: 520 }
};
const KEY = 'neonEmpire.';
export function load(name) {
  try { return JSON.parse(localStorage.getItem(KEY + name)); } catch { return null; }
}
export function store(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch { /* storage blocked */ }
}
export const settings = { quality: 'auto', controls: 'auto', sens: 1, battery: false, traffic: 1, peds: 1, ai: 'high', audio: .5, dist: 0, res: 1, shadows: -1, reflect: 1, particles: .6, fps: 0, day: 12, ...load('settings') };
const weak = (navigator.deviceMemory || 4) <= 3 || (navigator.hardwareConcurrency || 4) <= 4;
const touch = matchMedia('(pointer: coarse)').matches;
export function preset() {
  const p = base();
  return { ratio: p.ratio * settings.res, shadow: settings.shadows < 0 ? p.shadow : settings.shadows, dist: +settings.dist || p.dist };
}
function base() {
  if (settings.battery) return PRESETS.low;
  return PRESETS[settings.quality] || PRESETS[weak ? 'low' : touch ? 'medium' : 'high'];
}
