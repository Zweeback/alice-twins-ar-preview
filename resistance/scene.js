// RESISTANCE Stufe 1 · Deck (Don Karnage) -> harter Cut -> Nano-Lunge mit Wellen, Wirkstoffen
// und lebender Resistenz-Tabelle. Spielregeln: game/rules.js · HUD: game/hud.js.
// Art Direction nach Benjamins Referenzbildern: Deck = heller 80er/90er-Anime-Tag (blauer Himmel,
// Wolkenmeer, weiss-orange Industrie-Luftschiffe, Doppeldecker, Pilot in Orange mit hellblauem Helm).
// Nano-Ebene = biomechanisches Zellschiff im violetten Nebel: Voronoi-Membran, gluehender Nucleus,
// gruene/tuerkise Leitbahnen, DNA-Helix. Pathogene bleiben cyan/rot (Lesbarkeit).
import * as THREE from 'three';
import {
  createCellShadeMaterial, addInkOutline, updateOutlineResolution, syncLightsToCamera, CELL_SHADE_VERSION,
} from './shaders/cellShade.js';
import { Run, normalizeTable, relax, TABLE_VERSION } from './game/rules.js';
import { botDecide } from './game/bot.js';
import { createHud } from './game/hud.js';

const params = new URLSearchParams(location.search);
const vrmUrl = params.get('vrm'); // optional, z. B. ?vrm=../nyx/Nyx-A.vrm — alice.vrm wird nie geladen
const startLevel = params.get('level') === 'lung' ? 'lung' : 'deck';
const demo = params.has('demo'); // Autopilot (Attract-Modus / Stream)
const resetTable = params.has('reset'); // lebende Tabelle + Fortschritt verwerfen
const seedParam = Math.floor(Number(params.get('seed'))) || 0;
const timeScale = Math.min(8, Math.max(0.25, Number(params.get('speed')) || 1)); // Zeitraffer, z. B. ?demo&speed=3

const canvas = document.getElementById('c');
const statsEl = document.getElementById('stats');
const errEl = document.getElementById('err');
const levelNameEl = document.getElementById('levelname');
const errors = [];
window.addEventListener('error', (e) => { errors.push(String(e.message)); errEl.textContent = errors.join('\n'); });

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 400);

// Kaltes, hartes Key-Licht + cyan Rim.
const KEY_DIR = new THREE.Vector3(-0.45, 0.8, 0.4);
const RIM_DIR = new THREE.Vector3(0.7, 0.25, -0.65);

const cellMaterials = [];
const outlines = [];
function shade(mesh, color, opts = {}) {
  const m = createCellShadeMaterial({
    color, keyDir: KEY_DIR, rimDir: RIM_DIR,
    shadowTint: opts.shadowTint ?? 0x3a4660, rimColor: opts.rimColor ?? 0x2fd8ff,
    bands: opts.bands ?? 3, specStep: opts.specStep ?? 0.5, rimStep: opts.rimStep ?? 0.22,
    side: opts.side, opacity: opts.opacity,
  });
  mesh.material = m;
  cellMaterials.push(m);
  if (opts.outline !== false) outlines.push(addInkOutline(mesh, { thicknessPx: opts.thicknessPx ?? 2.4, inkColor: 0x02030a }));
  return mesh;
}
function M(geo, color, opts) { return shade(new THREE.Mesh(geo, null), color, opts); }
function neon(geo, color, opacity = 1) {
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
}

let seed = 4711;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

// =====================================================================
// LEVEL 1 · Don-Karnage-Luftschiff-Deck
// =====================================================================
const deck = new THREE.Group(); deck.name = 'level-deck';
scene.add(deck);
const deckAnim = [];

// Himmel: heller Anime-Tag – Blauverlauf, cel-gebaenderte Cumuli, Wolkenmeer unter dem Horizont
const skyUniforms = { uTime: { value: 0 } };
{
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform float uTime;
        varying vec3 vP;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
        void main(){
          vec3 d = normalize(vP);
          float y = d.y;
          vec3 zenith = vec3(0.09, 0.36, 0.80), horizon = vec3(0.70, 0.86, 0.97);
          vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.55, y));
          vec2 wind = vec2(uTime * 0.035, 0.0);
          // Cumulus-Tuerme ueber dem Horizont: zwei harte Baender (Licht / hellblauer Schatten)
          vec2 uv = d.xz / (abs(y) + 0.22) * 1.3 + wind;
          float n = fbm(uv) - smoothstep(0.0, 0.45, y) * 0.55;
          float lit = step(0.50, n), shadow = step(0.44, n);
          col = mix(col, vec3(0.74, 0.84, 0.95), shadow * step(0.0, y));
          col = mix(col, vec3(1.0), lit * step(0.0, y) * step(0.5, fbm(uv * 1.7 + 3.0) + 0.3));
          // Wolkenmeer unter dem Horizont
          if (y < 0.02) {
            vec2 sea = d.xz / (abs(y) + 0.06) * 0.9 + wind * 2.0;
            float s = fbm(sea);
            vec3 seaCol = mix(vec3(0.70, 0.79, 0.92), vec3(0.97, 0.98, 1.0), step(0.47, s));
            seaCol = mix(seaCol, vec3(0.86, 0.91, 0.98), step(0.62, s) * 0.6);
            col = mix(col, seaCol, smoothstep(0.02, -0.03, y));
          }
          // Sonnenhof
          vec3 sun = normalize(vec3(-0.5, 0.45, 0.75));
          float sd = max(dot(d, sun), 0.0);
          col += vec3(1.0, 0.95, 0.8) * (step(0.9985, sd) * 0.6 + pow(sd, 40.0) * 0.25);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  sky.name = 'tag-himmel';
  deck.add(sky);
  deckAnim.push((t) => { skyUniforms.uTime.value = t; });
}

// Tageslicht-Paletten: weisser Stahl, Signal-Orange, kuehle helle Schatten
const DAY = { shadowTint: 0x8a96b0, rimColor: 0xfff3dc };
const HULL_WHITE = 0xeeeae2, ORANGE = 0xe8641e, ORANGE_DK = 0xc9501a, STEEL = 0x9aa3ad;

// Deck: helle Stahlplatten mit Fugen und orangen Laufwegen
const plankColors = [0xd9d4c8, 0xcfcabe, 0xe2ddd2, 0xc8c3b6];
for (let i = -14; i <= 14; i++) {
  const p = M(new THREE.BoxGeometry(46, 0.35, 0.92), plankColors[(i + 14) % 4], { ...DAY, bands: 3, thicknessPx: 1.2, specStep: 1.1 });
  p.position.set(0, -0.17, i * 1.0);
  deck.add(p);
}
for (const z of [-11.5, 11.5]) {
  const walk = M(new THREE.BoxGeometry(44, 0.06, 0.35), ORANGE, { ...DAY, bands: 2, outline: false });
  walk.position.set(0, 0.03, z);
  deck.add(walk);
}
// Wartungsluken
for (const [x, z, w, d] of [[-12, 4, 6, 3], [9, -6, 5, 4], [14, 7, 4, 3]]) {
  const plate = M(new THREE.BoxGeometry(w, 0.12, d), 0x8f9bab, { ...DAY, bands: 3 });
  plate.position.set(x, 0.06, z);
  deck.add(plate);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const bolt = M(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), 0x5d6673, { ...DAY, outline: false });
    bolt.position.set(x + sx * (w / 2 - 0.3), 0.14, z + sz * (d / 2 - 0.3));
    deck.add(bolt);
  }
}

// Rumpf / Reling: weisser Rumpf, orange Reling + Zierstreifen
for (const side of [-1, 1]) {
  const hull = M(new THREE.BoxGeometry(48, 2.2, 0.6), HULL_WHITE, { ...DAY, bands: 3 });
  hull.position.set(0, 0.9, side * 14.6);
  deck.add(hull);
  const rail = M(new THREE.CylinderGeometry(0.12, 0.12, 48, 10), ORANGE, { ...DAY, bands: 2 });
  rail.rotation.z = Math.PI / 2; rail.position.set(0, 2.3, side * 14.6);
  deck.add(rail);
  for (let x = -23; x <= 23; x += 3.3) {
    const post = M(new THREE.BoxGeometry(0.22, 1.5, 0.22), ORANGE_DK, { ...DAY, bands: 2 });
    post.position.set(x, 1.6, side * 14.6);
    deck.add(post);
  }
  const strip = M(new THREE.BoxGeometry(48, 0.32, 0.05), ORANGE, { ...DAY, bands: 2, outline: false });
  strip.position.set(0, 0.55, side * 14.28);
  deck.add(strip);
}
for (const end of [-1, 1]) {
  const hull = M(new THREE.BoxGeometry(0.6, 2.2, 29), HULL_WHITE, { ...DAY, bands: 3 });
  hull.position.set(end * 23.3, 0.9, 0);
  deck.add(hull);
  const rail = M(new THREE.CylinderGeometry(0.12, 0.12, 29, 10), ORANGE, { ...DAY, bands: 2 });
  rail.rotation.x = Math.PI / 2; rail.position.set(end * 23.3, 2.3, 0);
  deck.add(rail);
}

// Rauchwoelkchen-Pool fuer die Schornsteine
const smoke = [];
function smokeStack(x, y, z, count) {
  for (let i = 0; i < count; i++) {
    const puff = M(new THREE.SphereGeometry(0.7, 12, 8), 0xf4f1ea, { ...DAY, bands: 2, outline: false, opacity: 0.9 });
    puff.userData = { x, y, z, phase: i / count };
    deck.add(puff); smoke.push(puff);
  }
}
deckAnim.push((t) => {
  for (const p of smoke) {
    const k = (t * 0.22 + p.userData.phase) % 1;
    p.position.set(p.userData.x + k * 7, p.userData.y + k * 5, p.userData.z + Math.sin(k * 6 + p.userData.phase * 9) * 0.4);
    p.scale.setScalar(0.5 + k * 1.6);
    p.material.uniforms.uOpacity.value = 0.9 * (1 - k * k);
  }
});

// Maschinenhaus mit zwei orangen Schornsteinen (Backbord achtern)
{
  const engine = M(new THREE.BoxGeometry(6, 4.2, 5), HULL_WHITE, { ...DAY, bands: 3 });
  engine.position.set(-16, 2.1, -9); deck.add(engine);
  const housing = M(new THREE.CylinderGeometry(1.8, 2.0, 2.2, 18), ORANGE, { ...DAY, bands: 3 });
  housing.rotation.x = Math.PI / 2; housing.position.set(-16, 2.4, -6.2); deck.add(housing);
  for (let i = 0; i < 3; i++) {
    const pipe = M(new THREE.CylinderGeometry(0.28, 0.28, 5.5, 10), STEEL, { ...DAY, bands: 2 });
    pipe.position.set(-18 + i * 1.6, 6.6, -10.5); deck.add(pipe);
  }
  for (const [sx, sz] of [[-19, -7], [-16.4, -7.4]]) {
    const stack = M(new THREE.CylinderGeometry(1.0, 1.2, 6, 16), ORANGE, { ...DAY, bands: 3 });
    stack.position.set(sx, 6.8, sz); deck.add(stack);
    const cap = M(new THREE.CylinderGeometry(1.06, 1.06, 0.7, 16), 0x2a2c33, { ...DAY, bands: 2 });
    cap.position.set(sx, 9.6, sz); deck.add(cap);
    smokeStack(sx, 10.2, sz, 5);
  }
  // rote Positionsleuchte
  const beacon = neon(new THREE.SphereGeometry(0.35, 14, 10), 0xff1f33);
  beacon.position.set(-16, 4.5, -9); deck.add(beacon);
  deckAnim.push((t) => { const k = Math.sin(t * 4) > 0 ? 1 : 0.35; beacon.material.color.setRGB(k, 0.12 * k, 0.12 * k); });
  // Zahnraeder
  for (const [gx, gy, gr] of [[-13.2, 2.6, 1.1], [-12.2, 1.2, 0.7]]) {
    const gear = M(new THREE.CylinderGeometry(gr, gr, 0.3, 12), ORANGE_DK, { ...DAY, bands: 2 });
    gear.rotation.x = Math.PI / 2; gear.position.set(gx, gy, -6.3); deck.add(gear);
    deckAnim.push((t) => { gear.rotation.y = t * (gr > 1 ? 0.8 : -1.2); });
  }
}

// Propeller am Heck
{
  const hub = M(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 14), STEEL, { ...DAY, bands: 2 });
  hub.rotation.z = Math.PI / 2; hub.position.set(24.2, 3.2, 0); deck.add(hub);
  const prop = new THREE.Group(); prop.position.set(24.6, 3.2, 0); deck.add(prop);
  for (let i = 0; i < 3; i++) {
    const blade = M(new THREE.BoxGeometry(0.12, 4.6, 0.7), 0x4a505a, { ...DAY, bands: 2 });
    blade.position.y = 2.3;
    const tip = M(new THREE.BoxGeometry(0.14, 0.7, 0.72), ORANGE, { ...DAY, bands: 2, outline: false });
    tip.position.y = 4.3;
    const pivot = new THREE.Group(); pivot.rotation.x = (i / 3) * Math.PI * 2; pivot.add(blade, tip);
    prop.add(pivot);
  }
  deckAnim.push((t) => { prop.rotation.x = t * 6; });
  const mast = M(new THREE.CylinderGeometry(0.35, 0.45, 3.2, 10), STEEL, { ...DAY, bands: 2 });
  mast.position.set(24.2, 1.6, 0); deck.add(mast);
}

// Bruecke / Steuerhaus vorn: weiss mit orangem Dach und hellblauen Scheiben
{
  const bridge = M(new THREE.BoxGeometry(7, 4.5, 6), 0xf2eee6, { ...DAY, bands: 3 });
  bridge.position.set(17, 2.25, 8.5); deck.add(bridge);
  for (let i = 0; i < 3; i++) {
    const win = neon(new THREE.PlaneGeometry(1.2, 0.9), 0x8fd0ee);
    win.position.set(13.49, 3.0, 6.8 + i * 1.7); win.rotation.y = -Math.PI / 2; deck.add(win);
  }
  const roof = M(new THREE.BoxGeometry(7.6, 0.4, 6.6), ORANGE, { ...DAY, bands: 2 });
  roof.position.set(17, 4.7, 8.5); deck.add(roof);
}

// Mast mit orangem Wimpel
{
  const mast = M(new THREE.CylinderGeometry(0.25, 0.35, 14, 10), 0x6a5240, { ...DAY, bands: 2 });
  mast.position.set(2, 7, -12.5); deck.add(mast);
  const spar = M(new THREE.BoxGeometry(7, 0.25, 0.25), 0x6a5240, { ...DAY, bands: 2 });
  spar.position.set(2, 12.5, -12.5); deck.add(spar);
  const flag = M(new THREE.PlaneGeometry(3.2, 1.4), ORANGE, { ...DAY, bands: 2, side: THREE.DoubleSide, outline: false });
  flag.position.set(3.8, 11.6, -12.5); deck.add(flag);
  deckAnim.push((t) => { flag.rotation.y = Math.sin(t * 3) * 0.25; });
}

// Ferne Industrie-Luftschiffe (weiss/orange) im Wolkenmeer
function airship(scale) {
  const g = new THREE.Group();
  const o = { ...DAY, bands: 3, thicknessPx: 1.3 };
  const env = M(new THREE.SphereGeometry(1, 24, 14), HULL_WHITE, o);
  env.scale.set(9, 2.6, 2.6); g.add(env);
  const band = M(new THREE.CylinderGeometry(2.66, 2.66, 0.9, 24, 1, true), ORANGE, { ...o, outline: false, side: THREE.DoubleSide });
  band.rotation.z = Math.PI / 2; band.position.x = 3.2; g.add(band);
  const gond = M(new THREE.BoxGeometry(7, 1.6, 2.2), 0xf2eee6, o);
  gond.position.set(-0.5, -3.1, 0); g.add(gond);
  const stripe = M(new THREE.BoxGeometry(7.05, 0.35, 2.25), ORANGE, { ...o, outline: false });
  stripe.position.set(-0.5, -2.7, 0); g.add(stripe);
  for (const sx of [-2.4, -0.2]) {
    const st = M(new THREE.CylinderGeometry(0.45, 0.5, 2.6, 12), ORANGE, o);
    st.position.set(sx, -1.4, 1.9); g.add(st);
  }
  for (const [ry, rz] of [[0, 0], [Math.PI / 2, 0]]) {
    const fin = M(new THREE.BoxGeometry(2.6, 3.4, 0.18), ORANGE, o);
    fin.position.x = -8.2; fin.rotation.set(ry, 0, rz); g.add(fin);
  }
  g.scale.setScalar(scale);
  deck.add(g);
  return g;
}
for (const [x, y, z, s, ry, ph] of [[-52, 1, 58, 1.1, -0.6, 0], [-92, -7, 18, 1.5, -0.35, 2], [14, 7, 92, 1.3, -0.85, 4]]) {
  const ship = airship(s);
  ship.rotation.y = ry;
  deckAnim.push((t) => { ship.position.set(x + Math.sin(t * 0.05 + ph) * 4, y + Math.sin(t * 0.6 + ph) * 0.6, z); });
}

// Doppeldecker, die das Schiff umkreisen
function biplane(color) {
  const g = new THREE.Group();
  const o = { ...DAY, bands: 2, thicknessPx: 1.2 };
  const body = M(new THREE.CapsuleGeometry(0.35, 2.6, 4, 10), color, o);
  body.rotation.z = Math.PI / 2; g.add(body);
  for (const wy of [0.55, -0.3]) {
    const wing = M(new THREE.BoxGeometry(0.9, 0.08, 5.2), HULL_WHITE, o);
    wing.position.set(0.4, wy, 0); g.add(wing);
  }
  const tail = M(new THREE.BoxGeometry(0.6, 0.8, 0.08), color, o);
  tail.position.set(-1.6, 0.4, 0); g.add(tail);
  const prop = M(new THREE.BoxGeometry(0.06, 1.3, 0.14), 0x3a2c22, { ...o, outline: false });
  prop.position.set(1.75, 0, 0); g.add(prop);
  deck.add(g);
  return { g, prop };
}
for (const [col, r, h, sp, ph] of [[ORANGE, 30, 12, 0.22, 0], [0x3f86c8, 38, 16, 0.17, 2.4]]) {
  const { g, prop } = biplane(col);
  deckAnim.push((t) => {
    const a = t * sp + ph;
    g.position.set(-18 + Math.cos(a) * r, h + Math.sin(t * 0.7 + ph) * 1.5, 24 + Math.sin(a) * r);
    g.rotation.set(0, -a - Math.PI, 0);
    g.rotateX(-0.45);
    prop.rotation.x = t * 40;
  });
}

// Anker-Bake: hier bleibt der Koerper des Jungen verankert
const anchorBeacon = new THREE.Group(); anchorBeacon.name = 'anker-bake';
deck.add(anchorBeacon);
{
  const base = M(new THREE.CylinderGeometry(1.6, 1.9, 0.5, 8), 0x5d6673, { ...DAY, bands: 3 });
  base.position.set(-8, 0.25, -3); anchorBeacon.add(base);
  const column = neon(new THREE.CylinderGeometry(0.18, 0.18, 3.2, 10), 0x27e0ff, 0.85);
  column.position.set(-8, 2.0, -3); anchorBeacon.add(column);
  const ring = neon(new THREE.TorusGeometry(1.25, 0.06, 8, 40), 0x27e0ff);
  ring.rotation.x = Math.PI / 2; ring.position.set(-8, 0.55, -3); anchorBeacon.add(ring);
  const runeRing = neon(new THREE.TorusGeometry(0.9, 0.04, 8, 6), 0xff2a3c);
  runeRing.rotation.x = Math.PI / 2; runeRing.position.set(-8, 3.7, -3); anchorBeacon.add(runeRing);
  const light = new THREE.PointLight(0x27e0ff, 25, 14, 2); light.position.set(-8, 2.5, -3); anchorBeacon.add(light);
  deckAnim.push((t) => { runeRing.rotation.z = t * 0.8; ring.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05); });
}

// =====================================================================
// LEVEL 2 · Nano-Ebene (Zellschiff im violetten Nebel, Nucleus, DNA-Helix)
// =====================================================================
const lung = new THREE.Group(); lung.name = 'level-lunge';
scene.add(lung);
const pulsing = [];
const veins = [];

const lungUniforms = { uTime: { value: 0 } };
const GLSL_NOISE = `
  float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  vec3 hash33(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
  float noise3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash3(i), hash3(i+vec3(1,0,0)), f.x), mix(hash3(i+vec3(0,1,0)), hash3(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i+vec3(0,0,1)), hash3(i+vec3(1,0,1)), f.x), mix(hash3(i+vec3(0,1,1)), hash3(i+vec3(1,1,1)), f.x), f.y), f.z); }
  // Voronoi: x = Abstand zum Zellkern, y = Abstand zur Zellwand
  vec2 voronoi3(vec3 x, float t){
    vec3 n = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0;
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec3 g = vec3(i, j, k); vec3 o = hash33(n + g); o = 0.5 + 0.4 * sin(t + 6.2831 * o);
      vec3 r = g + o - f; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return vec2(sqrt(d1), sqrt(d2) - sqrt(d1));
  }
  vec2 hash22(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  vec2 voronoi2(vec2 x){
    vec2 n = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(i, j); vec2 o = 0.1 + 0.8 * hash22(n + g);
      vec2 r = g + o - f; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return vec2(sqrt(d1), sqrt(d2) - sqrt(d1));
  }`;

// Prozedurale Muster einmalig per GPU in eine Textur backen: im Spiel kostet jeder Pixel nur noch
// einen Texture-Lookup (wichtig fuer Handys; Fragment-Rauschen pro Frame war zu teuer).
// Bakes bleiben erhalten und werden nach einem WebGL-Context-Loss (Handy, Tab im Hintergrund) neu gerendert.
const bakes = [];
function renderBake(b) {
  renderer.setRenderTarget(b.rt);
  renderer.render(b.scene, b.camera);
  renderer.setRenderTarget(null);
}
function bakeTexture(w, h, body) {
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
  rt.texture.generateMipmaps = true;
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  rt.texture.wrapS = THREE.RepeatWrapping;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv;\n${GLSL_NOISE}\n${body}`,
  }));
  const b = { rt, scene: new THREE.Scene().add(quad), camera: new THREE.Camera() };
  renderBake(b);
  bakes.push(b);
  return rt.texture;
}
canvas.addEventListener('webglcontextrestored', () => bakes.forEach(renderBake));
const FLOOR_SPAN = 56;
// Boden-Textur: R = Zellwand (gross), G = Abstand zum Zellkern, B = feine Zellwaende
const floorTex = bakeTexture(1024, 1024, `
  void main(){
    vec2 p = (vUv - 0.5) * ${FLOOR_SPAN.toFixed(1)};
    vec2 big = voronoi2(p * 0.16);
    vec2 small = voronoi2(p * 0.55 + 7.0);
    gl_FragColor = vec4(smoothstep(0.07, 0.0, big.y), clamp(big.x, 0.0, 1.0), smoothstep(0.10, 0.0, small.y), 1.0);
  }`);

// Boden: dunkle Zellmembran mit violett pulsierenden Voronoi-Waenden
const lfloor = new THREE.Mesh(
  new THREE.CylinderGeometry(26, 27, 1.2, 64),
  new THREE.ShaderMaterial({
    uniforms: { uTime: lungUniforms.uTime, uMap: { value: floorTex } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float uTime; uniform sampler2D uMap; varying vec3 vW;
      void main(){
        vec3 m = texture2D(uMap, vW.xz / ${FLOOR_SPAN.toFixed(1)} + 0.5).rgb;
        vec3 col = mix(vec3(0.10, 0.04, 0.18), vec3(0.04, 0.015, 0.08), smoothstep(0.0, 0.9, m.g));
        col += vec3(0.30, 0.12, 0.55) * m.b * 0.45;
        float pulse = 0.75 + 0.25 * sin(uTime * 1.6 + m.g * 6.0);
        col = mix(col, vec3(0.62, 0.30, 1.0) * pulse, m.r);
        col *= 1.0 - smoothstep(18.0, 27.0, length(vW.xz)) * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }),
);
lfloor.position.y = -0.6; lfloor.name = 'zell-membran';
lung.add(lfloor);
// Membran-Ringe im Boden
for (let i = 0; i < 9; i++) {
  const rib = M(new THREE.TorusGeometry(6 + (i % 3) * 5, 0.18, 8, 60), 0x2a1840, { bands: 2, outline: false, shadowTint: 0x3a2a5a, rimColor: 0x8a4cff });
  rib.rotation.x = Math.PI / 2; rib.position.y = 0.02;
  lung.add(rib);
}

const BIO = { bands: 3, shadowTint: 0x3a2a5a, rimColor: 0x8a4cff, specStep: 0.8 };
const VEIN_COLORS = [0x5dff7a, 0x2fffd8];

// Biomechanische Boegen: schwarz-violett mit gruenen und tuerkisen Leitbahnen
for (let i = 0; i < 7; i++) {
  const a = (i / 7) * Math.PI * 2 + 0.3;
  const r = 11 + rnd() * 4;
  const arch = M(new THREE.TorusGeometry(2.2 + rnd() * 0.8, 0.55, 12, 28, Math.PI), i % 2 ? 0x1c1428 : 0x241a34, BIO);
  arch.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  arch.rotation.y = -a + Math.PI / 2;
  lung.add(arch);
  const vein = neon(new THREE.TorusGeometry(2.2 + (i % 2) * 0.8, 0.07, 6, 28, Math.PI), VEIN_COLORS[i % 2]);
  vein.position.copy(arch.position); vein.rotation.copy(arch.rotation);
  lung.add(vein); veins.push(vein);
}

// Stachel-Kranz am Rand (schwarze Zellschiff-Panzerung)
for (let i = 0; i < 18; i++) {
  const a = (i / 18) * Math.PI * 2 + rnd() * 0.15;
  const h = 3 + rnd() * 4;
  const spike = M(new THREE.ConeGeometry(0.55 + rnd() * 0.3, h, 5), 0x15101f, { ...BIO, bands: 2 });
  spike.position.set(Math.cos(a) * 25, h * 0.4, Math.sin(a) * 25);
  spike.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
  lung.add(spike);
}

// Eintritts-Roehren (Spawn-Punkte der Pathogene)
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2 + 1.1;
  const tube = M(new THREE.CylinderGeometry(1.1, 1.5, 5 + rnd() * 2, 20, 1, true), 0x241a34, { ...BIO, side: THREE.DoubleSide });
  tube.position.set(Math.cos(a) * 17, 2.4, Math.sin(a) * 17);
  tube.rotation.z = (rnd() - 0.5) * 0.3;
  lung.add(tube);
  const rim = neon(new THREE.TorusGeometry(1.12, 0.09, 8, 28), 0x2fffd8);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(tube.position.x, tube.position.y + 2.6, tube.position.z);
  lung.add(rim);
}

// Alveolen: pulsierende violette Kuppeln mit pinkem Rand
function alveolusCluster(cx, cz, count, scale) {
  for (let i = 0; i < count; i++) {
    const s = (0.7 + rnd() * 0.9) * scale;
    const dome = M(new THREE.SphereGeometry(s, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), i % 3 === 0 ? 0x8a4cff : 0x6b3cc8, { bands: 3, shadowTint: 0x3a2a6a, rimColor: 0xff7ad9 });
    const ang = rnd() * Math.PI * 2, dist = rnd() * 1.8 * scale;
    dome.position.set(cx + Math.cos(ang) * dist, 0, cz + Math.sin(ang) * dist);
    dome.userData.phase = rnd() * Math.PI * 2;
    pulsing.push(dome);
    lung.add(dome);
  }
}
[[-6, -4], [6.5, -5], [-8, 4], [7.5, 5], [0, -9], [-13, -1], [13, 1], [3, 9], [-4, 9], [0, 13]]
  .forEach(([x, z], i) => alveolusCluster(x, z, 4 + (i % 3), 0.9 + (i % 2) * 0.3));

// Leitbahnen ueber den Boden
for (let i = 0; i < 10; i++) {
  const a = rnd() * Math.PI * 2, r0 = 3 + rnd() * 6;
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const rr = r0 + k * 2.2;
    pts.push(new THREE.Vector3(Math.cos(a + Math.sin(k) * 0.25) * rr, 0.05, Math.sin(a + Math.sin(k) * 0.25) * rr));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const v = neon(new THREE.TubeGeometry(curve, 24, 0.06, 6, false), VEIN_COLORS[i % 2]);
  lung.add(v); veins.push(v);
}

// Hintergrund: violett-magenta Nebel mit Sternen (gebacken, Equirect-Mapping wie SphereGeometry)
const nebulaTex = bakeTexture(2048, 1024, `
  float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise3(p); p *= 2.07; a *= 0.5; } return v; }
  void main(){
    float phi = vUv.x * 6.28318, theta = (1.0 - vUv.y) * 3.14159;
    vec3 d = vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta));
    float n = fbm3(d * 2.4);
    float m = fbm3(d * 4.1 + 11.0);
    vec3 col = vec3(0.025, 0.01, 0.06);
    col = mix(col, vec3(0.30, 0.08, 0.52), smoothstep(0.42, 0.78, n));
    col = mix(col, vec3(0.72, 0.16, 0.55), smoothstep(0.62, 0.86, n * m * 1.6) * 0.8);
    col += vec3(0.03, 0.22, 0.28) * smoothstep(0.55, 0.8, m) * 0.5;
    col += vec3(0.9, 0.85, 1.0) * step(0.9975, hash3(floor(d * 260.0)));
    gl_FragColor = vec4(col, 1.0);
  }`);
const lwall = new THREE.Mesh(
  new THREE.SphereGeometry(160, 40, 24),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uMap: { value: nebulaTex } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0); }',
  }),
);
lwall.renderOrder = -1;
lung.add(lwall);

// Der Nucleus: riesiger Zellkern mit gluehendem Voronoi-Muster hinter dem Spielfeld
const nucleus = new THREE.Mesh(
  new THREE.SphereGeometry(13, 64, 40),
  new THREE.ShaderMaterial({
    uniforms: lungUniforms,
    vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vV;
      void main(){ vO = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vO; varying vec3 vN; varying vec3 vV;
      ${GLSL_NOISE}
      void main(){
        vec2 v = voronoi3(vO * 0.32, uTime * 0.5);
        vec3 col = mix(vec3(0.62, 0.32, 1.0), vec3(0.16, 0.04, 0.32), smoothstep(0.0, 0.8, v.x));
        col = mix(col, vec3(0.95, 0.78, 1.0), smoothstep(0.08, 0.0, v.y));
        float fres = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.5);
        col += vec3(1.0, 0.45, 0.85) * fres * 0.9;
        col *= 0.85 + 0.15 * sin(uTime * 1.2);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }),
);
nucleus.position.set(-20, -9, -44); nucleus.name = 'nucleus';
lung.add(nucleus);
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.font = '600 60px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#c08bff'; g.shadowBlur = 18; g.fillStyle = '#f3e6ff';
  g.fillText('Nucleus', 256, 50);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  label.scale.set(12, 2.25, 1);
  label.position.set(-20, 7, -44);
  lung.add(label);
}

// DNA-Helix im Nebel
const helix = new THREE.Group(); helix.position.set(38, -6, -30); helix.rotation.z = 0.35; helix.name = 'dna-helix';
lung.add(helix);
{
  const turns = 4, height = 46, R = 3.2, steps = 120;
  for (const [off, col] of [[0, 0x2fffd8], [Math.PI, 0xff4fd8]]) {
    const pts = [];
    for (let k = 0; k <= steps; k++) {
      const a = (k / steps) * turns * Math.PI * 2 + off;
      pts.push(new THREE.Vector3(Math.cos(a) * R, (k / steps) * height - height / 2, Math.sin(a) * R));
    }
    helix.add(neon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.28, 8, false), col));
  }
  for (let k = 0; k < turns * 8; k++) {
    const a = (k / (turns * 8)) * turns * Math.PI * 2;
    const rung = neon(new THREE.CylinderGeometry(0.12, 0.12, R * 2, 6), k % 2 ? 0x5dff7a : 0x9a6bff, 0.9);
    rung.position.y = (k / (turns * 8)) * height - height / 2;
    rung.rotation.set(0, -a, Math.PI / 2);
    helix.add(rung);
  }
}

// ---------- Glyphen-Pathogene (Grimm / Rumpelstilzchen) ----------
function glyphTexture(glyph, color, ring) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = ring; g.lineWidth = 10;
  g.beginPath();
  if (ring === 'virus') { /* placeholder */ }
  g.stroke();
  g.strokeStyle = color; g.lineWidth = 8;
  if (ring === 'hex') {
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; const x = 128 + Math.cos(a) * 108, y = 128 + Math.sin(a) * 108; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.stroke();
  } else {
    g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 86, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); g.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); g.stroke(); }
  }
  g.fillStyle = color;
  g.shadowColor = color; g.shadowBlur = 24;
  g.font = 'bold 140px "Noto Sans Runic", "Segoe UI Symbol", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(glyph, 128, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const glyphTex = {};
function pathogenTexture(type) {
  if (!glyphTex[type]) glyphTex[type] = type === 'virus' ? glyphTexture('\u16c9', '#ff2a3c', 'spike') : glyphTexture('\u16a6', '#27e0ff', 'hex');
  return glyphTex[type];
}
// Baut die Ansicht eines Pathogens. Die Logik (Position, LP, Verhalten) liegt in game/rules.js.
function buildPathogen(type) {
  const grp = new THREE.Group();
  const isVirus = type === 'virus';
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: pathogenTexture(type), transparent: true, depthWrite: false }));
  const baseScale = isVirus ? 2.4 : 2.0;
  sprite.scale.setScalar(baseScale);
  grp.add(sprite);
  // Koerper darunter: Bakterium = Kapsel/Stab, Virus = Ikosaeder mit Stacheln
  if (isVirus) {
    const core = M(new THREE.IcosahedronGeometry(0.55, 0), 0x5a1220, { bands: 2, thicknessPx: 2 });
    core.position.y = -1.6; grp.add(core);
    for (let i = 0; i < 8; i++) {
      const st = M(new THREE.ConeGeometry(0.09, 0.5, 6), 0xff2a3c, { outline: false, bands: 2 });
      const a = (i / 8) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.7, -1.6 + Math.sin(a * 2) * 0.3, Math.sin(a) * 0.7);
      st.lookAt(grp.position.clone().set(Math.cos(a) * 3, st.position.y + Math.sin(a * 2), Math.sin(a) * 3));
      st.rotateX(Math.PI / 2);
      grp.add(st);
    }
  } else {
    const rod = M(new THREE.CapsuleGeometry(0.32, 1.1, 6, 12), 0x1d4a5a, { bands: 2, thicknessPx: 2, rimColor: 0x27e0ff });
    rod.rotation.z = Math.PI / 2; rod.position.y = -1.4; grp.add(rod);
  }
  // Resistenz-Panzer: Sechseck-Ring, der mit der Resistenz aus der Tabelle waechst
  const armor = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff4a5a, transparent: true, opacity: 0, depthWrite: false }));
  armor.rotation.x = Math.PI / 2; armor.position.y = isVirus ? -1.6 : -1.4;
  grp.add(armor);
  grp.userData = { type, sprite, armor, baseScale, flash: 0, flashColor: new THREE.Color(), dying: 0 };
  updateOutlineResolution(grp, innerWidth, innerHeight);
  lung.add(grp);
  return grp;
}
const pathogenPool = { bacterium: [], virus: [] };
const pathogenViews = new Map(); // Sim-ID -> Gruppe
const dyingViews = [];
function acquirePathogen(type) {
  const g = pathogenPool[type].pop() || buildPathogen(type);
  g.visible = true; g.scale.setScalar(1); g.userData.dying = 0; g.userData.flash = 0;
  return g;
}
function releasePathogen(g) { g.visible = false; pathogenPool[g.userData.type].push(g); }

// ---------- Wirkstoff-Projektile, Effekt-Ringe, Artefakte ----------
const WHITE = new THREE.Color(0xffffff);
function agentHex(id) { return id === 'fieber' ? '#ff8a3c' : (table?.wirkstoffe.find((a) => a.id === id)?.farbe || '#ffffff'); }
const projGeo = new THREE.SphereGeometry(0.2, 10, 8);
const projGlowGeo = new THREE.SphereGeometry(0.45, 10, 8);
const projPool = [];
const projViews = new Map();
function acquireProj(hex) {
  let m = projPool.pop();
  if (!m) {
    m = new THREE.Mesh(projGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const glow = new THREE.Mesh(projGlowGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.add(glow); m.userData.glow = glow;
    lung.add(m);
  }
  const c = new THREE.Color(hex);
  m.material.color.copy(c).lerp(WHITE, 0.5);
  m.userData.glow.material.color.copy(c);
  m.visible = true;
  return m;
}
const ringGeo = new THREE.TorusGeometry(1, 0.06, 6, 48);
const fxPool = [];
const fxLive = [];
function ringFx(x, z, color, r0, r1, dur, y = 0.2) {
  const m = fxPool.pop() || new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.material.color.set(color); m.material.opacity = 1;
  m.rotation.x = Math.PI / 2; m.position.set(x, y, z); m.visible = true;
  lung.add(m);
  fxLive.push({ m, t: 0, dur, r0, r1 });
}
function updateFx(dt) {
  for (let i = fxLive.length - 1; i >= 0; i--) {
    const f = fxLive[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.dur), e = 1 - (1 - k) ** 3;
    const s = f.r0 + (f.r1 - f.r0) * e;
    f.m.scale.set(s, s, 1 + s * 0.3);
    f.m.material.opacity = 1 - k;
    if (k >= 1) { f.m.visible = false; fxPool.push(f.m); fxLive.splice(i, 1); }
  }
}
const pickupViews = new Map();
const pickupPool = [];
function acquirePickup(pk) {
  const g = pickupPool.pop() || buildPickup();
  g.position.set(pk.x, 0, pk.z);
  g.visible = true;
  return g;
}
function releasePickup(g) { g.visible = false; pickupPool.push(g); }
function buildPickup() {
  const g = new THREE.Group();
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTexture('\u16c8', '#ffc94a', 'ring'), transparent: true, depthWrite: false }));
  sprite.scale.setScalar(2.2); sprite.position.y = 2.6; g.add(sprite);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  column.position.y = 3; g.add(column);
  const ring = neon(new THREE.TorusGeometry(1.4, 0.06, 8, 40), 0xffc94a);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring);
  g.userData.sprite = sprite;
  lung.add(g);
  return g;
}
function clearViews() {
  for (const v of pathogenViews.values()) releasePathogen(v);
  pathogenViews.clear();
  for (const v of dyingViews.splice(0)) releasePathogen(v);
  for (const m of projViews.values()) { m.visible = false; projPool.push(m); }
  projViews.clear();
  for (const g of pickupViews.values()) releasePickup(g);
  pickupViews.clear();
}

// ---------- Resistenz-Tabelle (lebend, in localStorage) ----------
const STORE_TABLE = 'resistance.table.stufe1';
const STORE_PROGRESS = 'resistance.progress.stufe1';
const START_INFECTION = 20; // ohne Sieg sinkt die Infektion auf dem Deck nicht darunter
const COLLAPSE_INFECTION = 65;
let baseTable = null; // Ausgangstabelle aus data/resistance-table.json
let table = null; // lebende Tabelle: mutiert nach jeder Welle
function readStore(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function writeStore(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* privat/voll */ } }
const progress = { bestWave: 0, wins: 0, runs: 0, ...(resetTable ? {} : readStore(STORE_PROGRESS) || {}) };
async function loadTable() {
  let raw = null;
  try {
    const res = await fetch('./data/resistance-table.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    raw = await res.json();
  } catch (e) {
    console.warn('[resistance] Tabelle nicht geladen, Fallback:', e?.message || e);
  }
  baseTable = normalizeTable(raw);
  const stored = resetTable ? null : readStore(STORE_TABLE);
  table = normalizeTable(baseTable);
  if (stored?.version === TABLE_VERSION) {
    try {
      table = normalizeTable(stored);
      hud.renderTable(table, baseTable);
    } catch (e) {
      console.warn('[resistance] gespeicherte Tabelle unbrauchbar, Ausgangstabelle wird genutzt:', e?.message || e);
      table = normalizeTable(baseTable);
    }
  }
  if (resetTable) { writeStore(STORE_TABLE, table); writeStore(STORE_PROGRESS, progress); }
  hud.renderTable(table, baseTable);
}
function setTable(t) {
  table = t;
  writeStore(STORE_TABLE, table);
  hud.renderTable(table, baseTable);
}

// ---------- Spielzustand ----------
const touch = matchMedia('(pointer:coarse)').matches;
let run = null; // laufender Abstieg (game/rules.js Run) oder null auf dem Deck
let gameReady = false;
let agentId = 'penicillin';
let fireHeld = false;
let bodyInfection = START_INFECTION;
let relaxT = 0, demoT = 0, aimTimer = 0, aimYaw = 0, recoil = 0, hudT = 0, lastResistPop = 0, demoFire = false;
const told = {};
const hud = createHud({
  onAgent: (id) => selectAgent(id),
  onPulse: () => tryPulse(),
  onFire: (on) => { fireHeld = on; },
  onCopy: () => copyTable(),
  onReset: () => resetLivingTable(),
});

// =====================================================================
// JUNGE · schaerfere Silhouette, taktisches Visier, kalter Anker
// =====================================================================
const boy = new THREE.Group(); boy.name = 'junge';
scene.add(boy);
const boyRig = new THREE.Group(); boy.add(boyRig);

// Fliegeranzug (Referenz: Piloten in Orange mit hellblauem Helm)
const BOY_LOOK = { shadowTint: 0xa49cc0, rimColor: 0xfff3dc, rimStep: 0.3 };
const SKIN = 0xf3c9a5, HELMET = 0xbfe3ef, COAT = 0xe0702a, PANTS = 0xc85a22, SCARF = 0xc4202c, BOOT = 0x4a3020, GLOVE = 0x5a3b28;
const legs = [];
function part(geo, color, x, y, z, opts = {}) {
  const m = M(geo, color, { bands: 3, thicknessPx: 2.6, ...BOY_LOOK, ...opts });
  m.position.set(x, y, z);
  boyRig.add(m);
  return m;
}
for (const s of [-1, 1]) {
  const pivot = new THREE.Group(); pivot.position.set(s * 0.26, 1.15, 0); boyRig.add(pivot);
  const leg = M(new THREE.CapsuleGeometry(0.19, 0.7, 6, 14), PANTS, { bands: 3, thicknessPx: 2.6, ...BOY_LOOK });
  leg.position.y = -0.45; pivot.add(leg);
  const boot = M(new THREE.BoxGeometry(0.36, 0.26, 0.62), BOOT, { bands: 2, thicknessPx: 2.2, ...BOY_LOOK });
  boot.position.set(0, -1.02, 0.1); pivot.add(boot);
  legs.push(pivot);
}
// Fliegerjacke: kantig, nach unten ausgestellt
const coat = part(new THREE.CylinderGeometry(0.55, 0.95, 1.5, 8), COAT, 0, 1.75, 0);
coat.rotation.y = Math.PI / 8;
const chest = part(new THREE.BoxGeometry(0.95, 0.6, 0.62), 0xcf5f26, 0, 2.35, 0);
part(new THREE.BoxGeometry(0.06, 1.3, 0.03), 0x3a3f48, 0, 1.85, 0.72, { outline: false });
// Arme, leicht nach vorn (angespannte Haltung)
const armL = part(new THREE.CapsuleGeometry(0.17, 0.65, 6, 14), COAT, -0.78, 1.95, 0.12); armL.rotation.z = 0.28; armL.rotation.x = -0.35;
const armR = part(new THREE.CapsuleGeometry(0.17, 0.65, 6, 14), COAT, 0.78, 1.95, 0.12); armR.rotation.z = -0.28; armR.rotation.x = -0.35;
part(new THREE.BoxGeometry(0.26, 0.26, 0.3), GLOVE, -0.9, 1.5, 0.32);
part(new THREE.BoxGeometry(0.26, 0.26, 0.3), GLOVE, 0.9, 1.5, 0.32);
// Kragen hoch + roter Schal, flatternd
const collar = part(new THREE.CylinderGeometry(0.5, 0.42, 0.45, 8), 0xeee6d6, 0, 2.72, -0.05);
const scarf = part(new THREE.TorusGeometry(0.42, 0.13, 10, 24), SCARF, 0, 2.66, 0); scarf.rotation.x = Math.PI / 2;
const scarfTail = part(new THREE.BoxGeometry(0.22, 0.95, 0.08), SCARF, -0.25, 2.2, -0.55); scarfTail.rotation.x = 0.35;
// Kopf, kantiger
const head = part(new THREE.SphereGeometry(0.62, 20, 16), SKIN, 0, 3.22, 0);
head.scale.set(0.95, 1.05, 0.95);
// Fliegerhelm: hellblau, nach hinten gekippt, orange Mittelstreifen, Ohrschalen und Brille
const helmet = part(new THREE.SphereGeometry(0.7, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, 0, 3.24, -0.04);
helmet.rotation.x = -0.35;
const helmetStripe = part(new THREE.TorusGeometry(0.71, 0.05, 6, 28, Math.PI), 0xe8641e, 0, 3.24, -0.04, { outline: false });
helmetStripe.rotation.set(-0.35, Math.PI / 2, 0);
for (const s of [-1, 1]) {
  const ear = part(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14), 0x8fc3d6, s * 0.64, 3.12, -0.02);
  ear.rotation.z = Math.PI / 2;
  const goggle = part(new THREE.TorusGeometry(0.12, 0.045, 6, 16), 0x6b4a2e, s * 0.2, 3.56, 0.52, { thicknessPx: 1.6 });
  goggle.rotation.x = -0.6;
  const glass = neon(new THREE.CircleGeometry(0.1, 16), 0x9fd8f0);
  glass.position.set(s * 0.2, 3.56, 0.53); glass.rotation.x = -0.6; boyRig.add(glass);
}
// Taktisches Visier: cyan Band mit rotem Scan-Schlitz
const visor = neon(new THREE.BoxGeometry(1.02, 0.2, 0.12), 0x06202a);
visor.position.set(0, 3.22, 0.56); boyRig.add(visor);
const visorGlow = neon(new THREE.BoxGeometry(0.9, 0.07, 0.04), 0x27e0ff);
visorGlow.position.set(0, 3.22, 0.63); boyRig.add(visorGlow);
const visorStrap = part(new THREE.TorusGeometry(0.63, 0.05, 6, 24), 0x0d0f14, 0, 3.22, 0, { outline: false }); visorStrap.rotation.x = Math.PI / 2;
// Anker-Ring: kalt cyan mit rotem Kern
const anchor = neon(new THREE.TorusGeometry(1.1, 0.05, 8, 48), 0x27e0ff);
anchor.rotation.x = Math.PI / 2; anchor.position.y = 0.05; anchor.name = 'anker-glow';
boy.add(anchor);
const anchorInner = neon(new THREE.TorusGeometry(0.8, 0.03, 6, 6), 0xff2a3c);
anchorInner.rotation.x = Math.PI / 2; anchorInner.position.y = 0.05;
boy.add(anchorInner);

let vrmLoaded = false;
async function tryLoadVrm() {
  if (!vrmUrl) return;
  if (/alice\.vrm(\?|$)/i.test(vrmUrl)) { console.warn('[resistance] alice.vrm ist gesperrt, Hook ignoriert.'); return; }
  try {
    const [{ GLTFLoader }, { VRMLoaderPlugin, VRMUtils }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'), import('@pixiv/three-vrm'),
    ]);
    const loader = new GLTFLoader();
    loader.register((p) => new VRMLoaderPlugin(p));
    const gltf = await loader.loadAsync(vrmUrl);
    const vrm = gltf.userData.vrm;
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((o) => {
      if (o.isMesh) {
        const col = o.material?.color ? o.material.color.getHex() : 0xffffff;
        shade(o, col, { bands: 3, thicknessPx: 2.2 });
      }
    });
    boyRig.visible = false;
    boy.add(vrm.scene);
    vrmLoaded = true;
  } catch (e) {
    console.warn('[resistance] VRM-Hook fehlgeschlagen, Platzhalter bleibt:', e?.message || e);
  }
}

// =====================================================================
// LEVEL-WECHSEL · harter Cut mit Glyphen-Bruecke
// =====================================================================
let level = startLevel;
let camYaw = Math.PI * 0.8;
let camPitch = 0.32, camDist = 9;
const INTRO_TIME = 2.4; // Kamerafahrt beim Eintritt in die Nano-Ebene
let introT = 0;
const LEVELS = {
  deck: { bg: 0xa9c8e0, fog: [0xbcd6ea, 60, 170], bound: 21.5, label: 'Level 1 · Don-Karnage-Luftschiff · Deck', spawn: [-2, 0, 2] },
  lung: { bg: 0x0c0618, fog: [0x140a24, 40, 120], bound: 23, label: 'Level 2 · Nano-Ebene · Lunge', spawn: [0, 0, 3] },
};
function applyLevel(next) {
  const prev = level;
  level = next;
  deck.visible = level === 'deck';
  lung.visible = level === 'lung';
  const L = LEVELS[level];
  scene.background = new THREE.Color(L.bg);
  scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]);
  levelNameEl.textContent = L.label;
  boy.position.set(L.spawn[0], 0, L.spawn[2]);
  boy.rotation.y = level === 'deck' ? Math.PI * 0.85 : Math.PI;
  camYaw = level === 'deck' ? Math.PI * 0.8 : Math.PI * 0.12;
  camDist = level === 'deck' ? 9 : 12.5;
  camPitch = level === 'deck' ? 0.32 : 0.62;
  introT = level === 'lung' ? INTRO_TIME : 0;
  hud.setLevel(level);
  if (gameReady) onLevelChange(prev, level);
}
applyLevel(startLevel);

const bridgeEl = document.getElementById('bridge');
const flashEl = document.getElementById('flash');
const glyphEl = document.getElementById('glyph');
let cutting = false;
function hardCut() {
  if (cutting) return;
  cutting = true;
  const next = level === 'deck' ? 'lung' : 'deck';
  glyphEl.textContent = next === 'lung' ? '\u16b1 \u16df \u16d7' : '\u16c9 \u16da \u16be';
  glyphEl.style.color = next === 'lung' ? '#ff2a3c' : '#27e0ff';
  // Bruecke: Glyphen-Runen aufblenden, dann harter Schnitt (Weissblitz), dann neues Level.
  bridgeEl.style.transition = 'opacity 120ms linear';
  bridgeEl.style.opacity = '1';
  setTimeout(() => {
    flashEl.style.transition = 'none'; flashEl.style.opacity = '1';
    applyLevel(next);
    setTimeout(() => { flashEl.style.transition = 'opacity 180ms linear'; flashEl.style.opacity = '0'; bridgeEl.style.opacity = '0'; cutting = false; }, 90);
  }, 420);
}
document.getElementById('cut').addEventListener('click', hardCut);

const tableEl = document.getElementById('table');
function toggleTable() { tableEl.style.display = tableEl.style.display === 'block' ? 'none' : 'block'; }
document.getElementById('tbl').addEventListener('click', toggleTable);

// =====================================================================
// INPUT · WASD / Pfeile / Touch-Joystick
// =====================================================================
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if ((k === 'e' || k === 'tab') && !e.repeat) { e.preventDefault(); hardCut(); }
  if (k === 'r' && !e.repeat) toggleTable();
  if (k === 'q' && !e.repeat) tryPulse();
  const agent = table?.wirkstoffe.find((a) => a.taste === e.key);
  if (agent && !e.repeat) selectAgent(agent.id);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => { keys.clear(); fireHeld = false; });

const joy = { x: 0, y: 0, id: null };
const joyEl = document.getElementById('joy');
const knobEl = document.getElementById('knob');
function joyUpdate(t) {
  const r = joyEl.getBoundingClientRect();
  let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
  const len = Math.hypot(dx, dy), max = 40;
  if (len > max) { dx *= max / len; dy *= max / len; }
  joy.x = dx / max; joy.y = dy / max;
  knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
}
joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyUpdate(e); });
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyUpdate(e); });
const joyEnd = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; knobEl.style.transform = ''; } };
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);

// Maus-/Touch-Orbit (auf dem Canvas, nicht auf dem Joystick)
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  camYaw -= (e.clientX - drag.x) * 0.006;
  camPitch = THREE.MathUtils.clamp(camPitch + (e.clientY - drag.y) * 0.004, 0.05, 1.2);
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => { camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.01, 4, 20); e.preventDefault(); }, { passive: false });

// =====================================================================
// SPIEL · Abstieg, Wirkstoffe, Ereignisse -> Ansicht
// =====================================================================
function currentInfection() { return run ? run.infection : bodyInfection; }
function infectionFloor() { return progress.wins > 0 ? 0 : START_INFECTION; }

function selectAgent(id, quiet = false) {
  const a = table?.wirkstoffe.find((x) => x.id === id);
  if (!a) return;
  const unlocked = run ? run.isUnlocked(id) : (a.freiAbWelle ?? 1) <= 1;
  if (!unlocked) { if (!quiet) hud.toast(`${a.name} wird ab Welle ${a.freiAbWelle} frei.`, 1800); return; }
  agentId = id;
}

function tryFire() {
  if (!run || level !== 'lung' || cutting) return;
  const rot = boy.rotation.y;
  const r = run.fire(agentId, { x: boy.position.x, z: boy.position.z }, { x: Math.sin(rot), z: Math.cos(rot) });
  if (r) { aimYaw = Math.atan2(r.dir.x, r.dir.z); aimTimer = 0.3; recoil = 1; }
}

function tryPulse() {
  if (!run || level !== 'lung' || cutting) return;
  if (!run.pulse({ x: boy.position.x, z: boy.position.z }) && run.phase === 'welle') {
    hud.toast(`${run.table.puls.name} lädt noch ${Math.ceil(run.pulseCooldown)} s.`, 1000);
  }
}

function startRun() {
  clearViews();
  const seed = seedParam || ((Date.now() % 100000) + 1);
  run = new Run(table, { seed, infection: bodyInfection });
  progress.runs++;
  writeStore(STORE_PROGRESS, progress);
  if (!run.isUnlocked(agentId)) agentId = run.availableAgents()[0].id;
  handleEvents(run.start());
}

function endRun() {
  if (!run) return;
  if (run.phase === 'welle' || run.phase === 'mutation') {
    hud.toast('Rückzug: Die laufende Welle ist verloren – die Tabelle behält ihre Mutationen.', 3500);
  }
  bodyInfection = run.phase === 'niederlage' ? COLLAPSE_INFECTION : run.infection;
  run = null;
  fireHeld = false;
  clearViews();
}

function onLevelChange(prev, next) {
  if (next === 'lung') startRun();
  else if (prev === 'lung') endRun();
  relaxT = 0; demoT = 0;
}

const projV = new THREE.Vector3();
function popAt(x, y, z, text, color) {
  projV.set(x, y, z).project(camera);
  if (projV.z > 1) return;
  hud.pop((projV.x * 0.5 + 0.5) * innerWidth, (-projV.y * 0.5 + 0.5) * innerHeight, text, color);
}
function once(key, text, ms) { if (told[key]) return; told[key] = true; hud.toast(text, ms); }

function killView(id) {
  const v = pathogenViews.get(id);
  if (!v) return;
  pathogenViews.delete(id);
  v.userData.dying = 0.001;
  dyingViews.push(v);
}

function handleEvents(events) {
  for (const e of events) {
    switch (e.type) {
      case 'welle-start':
        hud.banner(`WELLE ${e.index + 1}/${run.waveCount}`, e.index === 0 ? 'Säubere die Lunge des Jungen' : '', '#3fe3ff', 1500);
        if (e.index === 0) {
          once('intro', touch
            ? 'ᚦ Bazillen → Penicillin · ᛉ Viren → Virostatikum · FEUER halten (zielt automatisch) · PULS sprengt angedockte Viren ab'
            : 'ᚦ Bazillen → 1 Penicillin · ᛉ Viren → 2 Virostatikum · Leertaste halten (Auto-Ziel) · Q Fieber-Puls', 7000);
        }
        for (const id of e.unlocked) {
          const a = run.agent(id);
          hud.toast(`NEU: ${a.name} (${a.taste}) – dagegen sind die Bazillen kaum resistent.`, 5000);
        }
        break;
      case 'spawn':
        ringFx(e.x, e.z, e.pathogen === 'virus' ? 0xff2a3c : 0x27e0ff, 0.4, 2.2, 0.5);
        break;
      case 'treffer': {
        const v = pathogenViews.get(e.id);
        if (v) { v.userData.flash = 0.14; v.userData.flashColor.set(agentHex(e.agent)); }
        popAt(e.x, 3.6, e.z, `−${Math.round(e.dmg)}`, agentHex(e.agent));
        break;
      }
      case 'immun':
        popAt(e.x, 4.0, e.z, 'IMMUN', '#ffffff');
        once('immun', `IMMUN: ${run.agent(e.agent).name} wirkt nicht gegen ${e.pathogen === 'virus' ? 'Viren' : 'Bazillen'}. Wirkstoff wechseln!`, 3800);
        break;
      case 'resistent':
        if (performance.now() - lastResistPop > 700) { lastResistPop = performance.now(); popAt(e.x, 4.3, e.z, 'RESISTENT', '#ff5a6a'); }
        once('resistent', 'Resistenz über 60 %: Dieser Wirkstoff verliert seine Kraft. Wechseln – oder Fieber-Puls.', 4500);
        break;
      case 'tod':
        killView(e.id);
        ringFx(e.x, e.z, e.pathogen === 'virus' ? 0xff2a3c : 0x27e0ff, 0.5, 3.2, 0.45, 2.0);
        break;
      case 'teilung':
        ringFx(e.x, e.z, 0x27e0ff, 0.3, 1.6, 0.5);
        once('teilung', 'Bazillen teilen sich – wer wartet, kämpft gegen mehr.', 3500);
        break;
      case 'andocken':
        ringFx(boy.position.x, boy.position.z, 0xff2a3c, 0.6, 2.4, 0.5);
        once('dock', touch ? 'Virus angedockt! PULS sprengt es ab.' : 'Virus angedockt! Q = Fieber-Puls sprengt es ab.', 4000);
        break;
      case 'replikation':
        ringFx(e.x, e.z, 0xff2a3c, 0.3, 1.8, 0.5);
        break;
      case 'puls':
        ringFx(e.x, e.z, 0xff8a3c, 0.6, e.radius, 0.45, 1.2);
        ringFx(e.x, e.z, 0xffd0a0, 0.3, e.radius * 0.7, 0.35, 0.4);
        break;
      case 'artefakt': {
        setTable(normalizeTable(run.table));
        const c = e.changes[0];
        hud.toast(c ? `${e.name}: ${c.pathogenName} vs ${c.agentName} ${c.from.toFixed(2)} → ${c.to.toFixed(2)}` : e.name, 4500);
        ringFx(boy.position.x, boy.position.z, 0xffc94a, 0.5, 4, 0.6);
        break;
      }
      case 'welle-geschafft':
        setTable(normalizeTable(e.table));
        progress.bestWave = Math.max(progress.bestWave, e.index + 1);
        writeStore(STORE_PROGRESS, progress);
        break;
      case 'mutation':
        hud.showReport({ index: e.next - 1, waves: run.waveCount, changes: e.changes, unlocked: e.unlocked, table: run.table });
        break;
      case 'sieg':
        progress.wins++;
        writeStore(STORE_PROGRESS, progress);
        hud.banner('LUNGE GESÄUBERT', `Stufe 1 geschafft · Infektion ${Math.round(run.infection)} % · Generation ${run.table.generation}`, '#7dffb0', 4200);
        setTimeout(() => { if (level === 'lung' && run?.phase === 'sieg') hardCut(); }, 4000);
        break;
      case 'niederlage':
        hud.banner('KOLLAPS', 'Infektion 100 %. Der Junge erwacht auf dem Deck.', '#ff2a3c', 3600);
        setTimeout(() => { if (level === 'lung' && run?.phase === 'niederlage') hardCut(); }, 3400);
        break;
      default:
    }
  }
}

function demoMove() {
  if (!demo || level !== 'lung' || !run || cutting) return null;
  const d = botDecide(run, { x: boy.position.x, z: boy.position.z });
  if (d.agent) selectAgent(d.agent, true);
  if (d.pulse) tryPulse();
  demoFire = d.fire;
  return d.move;
}

function updateGame(dt) {
  if (!gameReady) return;
  if (level === 'deck') {
    bodyInfection = Math.max(Math.min(bodyInfection, Math.max(infectionFloor(), bodyInfection - 1.2 * dt)), 0);
    relaxT += dt;
    if (relaxT >= 10) {
      relaxT = 0;
      const r = relax(table, baseTable);
      if (r.changed) {
        setTable(r.table);
        once('relax', 'Ohne Selektionsdruck bildet sich erworbene Resistenz langsam zurück.', 4000);
      }
    }
    if (demo && !cutting && (demoT += dt) > 3) { demoT = 0; hardCut(); }
    return;
  }
  if (!run) return;
  // feste Teilschritte, damit schnelle Projektile auch bei niedriger FPS / Zeitraffer treffen
  for (let left = dt; left > 1e-6 && run; left -= 1 / 30) {
    const wantFire = demo ? demoFire : keys.has(' ') || keys.has('f') || fireHeld;
    if (wantFire && run.phase === 'welle') tryFire();
    handleEvents(run.step(Math.min(left, 1 / 30), { x: boy.position.x, z: boy.position.z }));
  }
}

function syncViews(t, dt) {
  updateFx(dt);
  for (let i = dyingViews.length - 1; i >= 0; i--) {
    const v = dyingViews[i];
    v.userData.dying += dt;
    const k = v.userData.dying / 0.3;
    if (k >= 1) { releasePathogen(v); dyingViews.splice(i, 1); continue; }
    v.scale.setScalar(1 + k * 0.8);
    v.userData.sprite.material.opacity = 1 - k;
  }
  if (!run) return;
  const seen = new Set();
  for (const p of run.pathogens) {
    let v = pathogenViews.get(p.id);
    if (!v) { v = acquirePathogen(p.type); pathogenViews.set(p.id, v); }
    seen.add(p.id);
    const u = v.userData;
    const e = run.entry(p.type);
    const y = p.docked ? 2.3 + Math.sin(t * 6 + p.phase) * 0.15 : 3.0 + Math.sin(t * 2 + p.phase) * 0.35;
    v.position.set(p.x, y, p.z);
    u.armor.material.opacity = Math.min(0.95, e.resistenz * 1.1);
    u.armor.scale.setScalar(1 + e.resistenz * 0.5);
    u.armor.rotation.z = t * (p.type === 'virus' ? 1.5 : -0.8);
    u.flash = Math.max(0, u.flash - dt);
    const f = u.flash / 0.14;
    u.sprite.material.color.copy(WHITE).lerp(u.flashColor, f);
    u.sprite.material.opacity = 0.45 + 0.55 * Math.max(0, p.hp / p.maxHp);
    u.sprite.scale.setScalar(u.baseScale * (1 + f * 0.25) * (p.docked ? 0.75 : 1));
  }
  for (const [id, v] of pathogenViews) if (!seen.has(id)) { pathogenViews.delete(id); releasePathogen(v); }

  seen.clear();
  for (const pr of run.projectiles) {
    let m = projViews.get(pr.id);
    if (!m) { m = acquireProj(agentHex(pr.agent)); projViews.set(pr.id, m); }
    seen.add(pr.id);
    m.position.set(pr.x, 2.1, pr.z);
    m.scale.set(1, 1, pr.homing ? 1.6 : 2.6);
    m.lookAt(pr.x + pr.vx, 2.1, pr.z + pr.vz);
  }
  for (const [id, m] of projViews) if (!seen.has(id)) { projViews.delete(id); m.visible = false; projPool.push(m); }

  seen.clear();
  for (const pk of run.pickups) {
    let g = pickupViews.get(pk.id);
    if (!g) { g = acquirePickup(pk); pickupViews.set(pk.id, g); }
    seen.add(pk.id);
    g.userData.sprite.position.y = 2.6 + Math.sin(t * 2.4) * 0.25;
    g.rotation.y = t;
  }
  for (const [id, g] of pickupViews) if (!seen.has(id)) { pickupViews.delete(id); releasePickup(g); }
}

function hudState() {
  return {
    level, run, table, progress, agent: agentId, infection: currentInfection(),
    waves: table?.wellen.length ?? 5, floor: infectionFloor(),
  };
}

async function copyTable() {
  const text = JSON.stringify(table, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    hud.toast('Resistenz-Tabelle als JSON kopiert.', 2000);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('tablejson'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    hud.toast('Kopieren blockiert – JSON ist markiert (Strg/Cmd + C).', 3000);
  }
}

function resetLivingTable() {
  if (run) { hud.toast('Zurücksetzen geht nur auf dem Deck.', 2000); return; }
  setTable(normalizeTable(baseTable));
  Object.assign(progress, { bestWave: 0, wins: 0, runs: 0 });
  writeStore(STORE_PROGRESS, progress);
  bodyInfection = START_INFECTION;
  hud.toast('Tabelle und Fortschritt zurückgesetzt.', 2000);
}

// =====================================================================
// RESIZE + LOOP
// =====================================================================
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  updateOutlineResolution(scene, innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let frames = 0, fps = 0, fpsT = performance.now(), ready = false;
let walkPhase = 0, speed = 0;
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();

function meshCount() {
  let n = 0;
  scene.traverse((o) => { if ((o.isMesh || o.isSprite) && !o.userData.isInkOutline && o.visible) n++; });
  return n;
}

function turnBoy(want, rate) {
  let diff = want - boy.rotation.y;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  boy.rotation.y += diff * Math.min(1, rate);
}

// ext = Welt-Bewegungsvektor des Autopiloten (?demo), sonst Tastatur/Joystick kamerarelativ.
function updateBoy(dt, ext = null) {
  let dx = 0, dz = 0, target = 0;
  if (ext) {
    target = Math.min(1, Math.hypot(ext.x, ext.z));
    if (target > 0.01) { dx = ext.x / target; dz = ext.z / target; }
  } else {
    let ix = 0, iz = 0;
    if (keys.has('w') || keys.has('arrowup')) iz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) iz += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;
    ix += joy.x; iz += joy.y;
    const len = Math.hypot(ix, iz);
    target = Math.min(len, 1);
    if (len > 0.01) {
      ix /= len; iz /= len;
      // kamerarelativ
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
      const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      dx = fx * -iz + rx * ix; dz = fz * -iz + rz * ix;
    }
  }
  if (target > 0.01 && !cutting) {
    const v = 6.5 * target;
    boy.position.x += dx * v * dt;
    boy.position.z += dz * v * dt;
    if (aimTimer <= 0) turnBoy(Math.atan2(dx, dz), dt * 12);
    walkPhase += dt * 11 * target;
  } else target = 0;
  if (aimTimer > 0) { aimTimer -= dt; turnBoy(aimYaw, dt * 25); }
  speed += (target - speed) * Math.min(1, dt * 10);
  const b = LEVELS[level].bound;
  if (level === 'deck') {
    boy.position.x = THREE.MathUtils.clamp(boy.position.x, -b, b);
    boy.position.z = THREE.MathUtils.clamp(boy.position.z, -13.6, 13.6);
  } else {
    const r = Math.hypot(boy.position.x, boy.position.z);
    if (r > b) { boy.position.x *= b / r; boy.position.z *= b / r; }
  }
  const swing = Math.sin(walkPhase) * 0.6 * speed;
  legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
  boyRig.position.y = Math.abs(Math.sin(walkPhase)) * 0.08 * speed;
  // Wirkstoff-Injektor: rechter Arm schnellt beim Schuss nach vorn
  recoil = Math.max(0, recoil - dt * 6);
  armR.rotation.x = -0.35 - (aimTimer > 0 ? 1.0 : 0) - recoil * 0.25;
}

function updateCamera(dt) {
  const focus = new THREE.Vector3(boy.position.x, boy.position.y + 2.3, boy.position.z);
  const k = (introT / INTRO_TIME) ** 2;
  introT = Math.max(0, introT - dt);
  const dist = camDist + k * 30, pitch = camPitch - k * 0.42;
  const off = new THREE.Vector3(Math.sin(camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(camYaw) * Math.cos(pitch)).multiplyScalar(dist);
  camPos.copy(focus).add(off);
  camera.position.lerp(camPos, Math.min(1, dt * 8));
  camTarget.lerp(focus, Math.min(1, dt * 10));
  camera.lookAt(camTarget);
}
camera.position.set(boy.position.x + 3, 5, boy.position.z + 9);
camTarget.set(boy.position.x, 2.3, boy.position.z);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05) * timeScale;
  const t = clock.elapsedTime;
  updateBoy(dt, demoMove());
  updateGame(dt);
  updateCamera(dt);
  syncViews(t, dt);
  if (level === 'deck') for (const f of deckAnim) f(t);
  if (level === 'lung') {
    for (const d of pulsing) {
      const k = 1 + Math.sin(t * 1.6 + d.userData.phase) * 0.06;
      d.scale.set(k, 1 + (k - 1) * 1.6, k);
    }
    veins.forEach((v, i) => { const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.4 + i)); v.material.opacity = k; v.material.transparent = true; });
    lungUniforms.uTime.value = t;
    nucleus.rotation.y = t * 0.03;
    helix.rotation.y = t * 0.25;
  }
  anchor.rotation.z = t * 0.6;
  anchorInner.rotation.z = -t * 1.1;
  // Visier kippt mit steigender Infektion von Cyan nach Rot
  visorGlow.material.color.setHSL(0.52 * (1 - currentInfection() / 100), 1, 0.5 + Math.sin(t * 5) * 0.1);
  if (gameReady && (hudT -= dt) <= 0) { hudT = 0.1; hud.update(hudState()); }

  camera.updateMatrixWorld();
  syncLightsToCamera(cellMaterials, camera, KEY_DIR, RIM_DIR);
  renderer.render(scene, camera);

  frames++;
  const now = performance.now();
  if (now - fpsT > 500) { fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now; }
  const info = renderer.info;
  statsEl.textContent = `FPS ${fps}\nDrawcalls ${info.render.calls}\nDreiecke ${info.render.triangles}\nObjekte ${meshCount()}\nLevel ${level}`;

  if (!ready && renderer.info.render.frame > 3 && gameReady) {
    ready = true;
    window.__RESISTANCE_READY__ = true;
  }
  window.__RESISTANCE_STATS__ = {
    fps, drawCalls: info.render.calls, triangles: info.render.triangles,
    objects: meshCount(), outlines: outlines.length, cellMaterials: cellMaterials.length,
    shaderVersion: CELL_SHADE_VERSION, level, cutting, vrmLoaded,
    boy: { x: +boy.position.x.toFixed(2), z: +boy.position.z.toFixed(2) },
    pathogens: run ? run.pathogens.map((p) => ({ type: p.type, state: p.state })) : [],
    tableLoaded: !!table, errors: errors.slice(),
    game: {
      demo, phase: run ? run.phase : 'deck', wave: run ? run.wave + 1 : 0, waves: table?.wellen.length ?? 0,
      infection: +currentInfection().toFixed(1), agent: agentId,
      alive: run ? { bacterium: run.count('bacterium'), virus: run.count('virus') } : { bacterium: 0, virus: 0 },
      projectiles: run ? run.projectiles.length : 0, stats: run ? { ...run.stats } : null,
      generation: table?.generation ?? 0, progress: { ...progress },
      resistenz: table ? Object.fromEntries(table.pathogens.map((p) => [p.id, { ...p.resistenzGegen }])) : null,
    },
  };
}
window.__RESISTANCE__ = {
  hardCut, toggleTable, getLevel: () => level, scene, deck, lung, anchorBeacon,
  getRun: () => run, getTable: () => table, selectAgent, fire: tryFire, pulse: tryPulse,
};

await Promise.all([tryLoadVrm(), loadTable()]);
gameReady = true;
onLevelChange(null, level);
hud.update(hudState());
animate();
