// Drawing the vale: sky and day cycle, terrain, water, the Lantern Road,
// every landmark as a big readable silhouette, villagers, critters, the
// courier and her skiff. Everything goes into one PolySoup so the painter's
// sort interleaves terrain, water and buildings correctly.
import { WORLD, WATER_Y, LANDMARKS, ROUTE, BRANCH, SHRINES, FONT } from './config.js';
import { heightAt, biomeFromHeight, BIOME_COLORS, crittersAt, VILLAGERS } from './world.js';
import { PolySoup, makeCamera, hexRgb, mix, shade, rgbCss,
  addBox, addCone, addCylinder, addBlob, addRibbon } from './render3d.js';

const C = (hex) => hexRgb(hex);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Day-cycle keyframes: phase 0 = midnight, 0.5 = noon.
const SKY_KEYS = [
  { t: 0.00, top: '#0b1026', horizon: '#1d2a4a', fog: '#16213c', ambient: 0.42, sun: -0.5 },
  { t: 0.24, top: '#2c3e6b', horizon: '#e8906f', fog: '#8a6a72', ambient: 0.62, sun: 0.02 },
  { t: 0.34, top: '#4a90d9', horizon: '#cfe8f2', fog: '#b9d9e8', ambient: 1.0, sun: 0.45 },
  { t: 0.50, top: '#3d8fd1', horizon: '#d8f0f7', fog: '#c4e2ee', ambient: 1.05, sun: 0.95 },
  { t: 0.68, top: '#4a7fc4', horizon: '#f7d9a0', fog: '#e3cfa8', ambient: 0.98, sun: 0.4 },
  { t: 0.76, top: '#3a4470', horizon: '#ff9e5e', fog: '#b98a78', ambient: 0.78, sun: 0.05 },
  { t: 0.84, top: '#141b38', horizon: '#4a3a5e', fog: '#2c2c4a', ambient: 0.5, sun: -0.3 },
  { t: 1.00, top: '#0b1026', horizon: '#1d2a4a', fog: '#16213c', ambient: 0.42, sun: -0.5 },
];

export function skyAt(phase) {
  const p = ((phase % 1) + 1) % 1;
  let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++)
    if (p >= SKY_KEYS[i].t && p <= SKY_KEYS[i + 1].t) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
  const t = (p - a.t) / Math.max(0.0001, b.t - a.t);
  return {
    top: mix(C(a.top), C(b.top), t), horizon: mix(C(a.horizon), C(b.horizon), t),
    fog: mix(C(a.fog), C(b.fog), t), ambient: a.ambient + (b.ambient - a.ambient) * t,
    sun: a.sun + (b.sun - a.sun) * t, phase: p,
  };
}

const heightCache = new Map();
function gridHeight(x, z) {
  const key = x * 100000 + z;
  let h = heightCache.get(key);
  if (h === undefined) { h = heightAt(x, z); heightCache.set(key, h); }
  return h;
}

const hash2 = (x, z) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function addShadow(soup, x, z, r) {
  const y = Math.max(heightAt(x, z), WATER_Y) + 0.35;
  soup.add([[x - r, y, z - r * 0.6], [x + r, y, z - r * 0.6],
            [x + r, y, z + r * 0.6], [x - r, y, z + r * 0.6]], C('#1a2b1a'), 0.32);
}

/** Local (right, up, forward) point of an entity facing `heading`, to world. */
function local(x, y, z, heading, r, u, f) {
  const s = Math.sin(heading), c = Math.cos(heading);
  return [x - r * c + f * s, y + u, z + r * s + f * c];
}

// ---- landmarks: one builder per silhouette ---------------------------------
function buildLandmark(soup, lm, state) {
  const y = heightAt(lm.x, lm.z);
  const t = state.time;
  if (lm.id === 'port') {
    // Lantern gate over the road + a dock reaching into the bay.
    for (const side of [-1, 1]) {
      addBox(soup, lm.x + side * 26, y, lm.z - 30, 5, 34, 5, C('#7a4a2b'));
      addBlob(soup, lm.x + side * 26, y + 30, lm.z - 30, 3.4, 4.2, 3.4, C('#ffd166'));
    }
    addBox(soup, lm.x, y + 33, lm.z - 30, 60, 4.5, 5, C('#8a5a33'));
    addBlob(soup, lm.x, y + 27, lm.z - 30, 4, 5, 4, C('#ff9e5e'));
    for (let i = 0; i < 6; i++)
      addBox(soup, lm.x + 60 + i * 22, WATER_Y + 1.2, lm.z - 120 - i * 8, 24, 2, 15, C('#9a6b42'), 0.35);
    addCylinder(soup, lm.x - 70, y, lm.z - 60, 7, 5, 46, C('#e8e0cc'), 8,
      [C('#e4572e'), C('#f4ead2'), C('#e4572e'), C('#f4ead2')]);
    addCone(soup, lm.x - 70, y + 46, lm.z - 60, 8, 12, C('#37505c'), 8);
  } else if (lm.id === 'windmill') {
    addCylinder(soup, lm.x, y, lm.z, 19, 13, 84, C('#efe3c8'), 10);
    addCone(soup, lm.x, y + 84, lm.z, 18, 24, C('#b5542d'), 10);
    addBox(soup, lm.x, y, lm.z + 15, 9, 15, 4, C('#6b4423'));
    // Three sails turning slowly, facing the road to the south-west.
    const face = Math.atan2(-0.6, 0.8);
    const hub = local(lm.x, y + 74, lm.z, face, 0, 0, 16);
    for (let i = 0; i < 3; i++) {
      const a = t * 0.35 + (i / 3) * Math.PI * 2;
      const dirR = Math.cos(a), dirU = Math.sin(a);
      const tip = local(hub[0], hub[1], hub[2], face, dirR * 58, dirU * 58, 0);
      const side = local(hub[0], hub[1], hub[2], face, dirR * 58 - dirU * 8, dirU * 58 + dirR * 8, 0);
      const root = local(hub[0], hub[1], hub[2], face, dirR * 9 - dirU * 8, dirU * 9 + dirR * 8, 0);
      soup.add([hub, tip, side, root], C('#f7efdb'));
      soup.add([hub, root, side], C('#e8d9b8'));
    }
    addBlob(soup, hub[0], hub[1], hub[2], 4, 4, 4, C('#6b4423'));
  } else if (lm.id === 'bell') {
    addBox(soup, lm.x, y - 6, lm.z, 34, 100, 34, C('#9aa7b8'));
    addBox(soup, lm.x, y + 86, lm.z, 43, 7, 43, C('#7d8ca3'));
    for (const [dx, dz] of [[-15, -15], [15, -15], [15, 15], [-15, 15]])
      addBox(soup, lm.x + dx * 1.15, y + 93, lm.z + dz * 1.15, 7, 32, 7, C('#aebdd2'));
    addCone(soup, lm.x, y + 123, lm.z, 31, 36, C('#37505c'), 4, Math.PI / 4);
    const swing = Math.sin(t * 0.9) * 3;
    addBlob(soup, lm.x + swing, y + 108, lm.z, 10, 14, 10, C('#d9a441'));
    addBlob(soup, lm.x, y + 40, lm.z + 16, 4.5, 6, 2, C('#ffd166'));
  } else if (lm.id === 'arch') {
    for (const side of [-1, 1]) {
      addCylinder(soup, lm.x + side * 60, WATER_Y - 4, lm.z, 17, 12, 90, C('#cbb99a'), 8);
      addBlob(soup, lm.x + side * 60, WATER_Y + 82, lm.z, 4.5, 5.5, 4.5, C('#7fd4c1'));
    }
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      const ax = lm.x + Math.cos(a) * 60, ay = WATER_Y + 84 + Math.sin(a) * 40;
      addBox(soup, ax, ay - 6, lm.z, 17, 12, 20, C('#d8c6a4'), -a * 0.35);
    }
    // A sheet of falling water through the arch, and hanging lanterns.
    soup.add([[lm.x - 23, WATER_Y + 114, lm.z], [lm.x + 23, WATER_Y + 114, lm.z],
              [lm.x + 26, WATER_Y, lm.z], [lm.x - 26, WATER_Y, lm.z]], C('#bfeaf2'), 0.4);
    for (let i = -2; i <= 2; i++)
      addBlob(soup, lm.x + i * 23, WATER_Y + 108 - Math.abs(i) * 8, lm.z + 13, 3.4, 4.4, 3.4, C('#ffd166'));
  } else if (lm.id === 'spire') {
    const pulse = 0.9 + 0.1 * Math.sin(t * 1.4);
    addCone(soup, lm.x, y, lm.z, 23, 150, shade(C('#9b7ede'), pulse), 6, 0.4);
    addCone(soup, lm.x + 30, y, lm.z + 18, 11, 62, C('#b79cff'), 6, 1.1);
    addCone(soup, lm.x - 28, y, lm.z + 24, 9, 46, C('#8a6fd6'), 6, 2.0);
    addBlob(soup, lm.x, y + 155, lm.z, 7, 10, 7, C('#e6dcff'));
    for (let i = 0; i < 5; i++) {
      const a = t * 0.5 + i * 1.26;
      addBlob(soup, lm.x + Math.cos(a) * 34, y + 52 + Math.sin(t + i) * 8, lm.z + Math.sin(a) * 34,
        3.4, 5, 3.4, C('#cdb4ff'));
    }
  } else if (lm.id === 'lighthouse') {
    addCylinder(soup, lm.x, y, lm.z, 19, 12, 140, C('#f4ead2'), 11,
      [C('#d64533'), C('#f7f0dd'), C('#d64533'), C('#f7f0dd'), C('#d64533')]);
    addCylinder(soup, lm.x, y + 140, lm.z, 16, 16, 6, C('#37505c'), 11);
    addCylinder(soup, lm.x, y + 146, lm.z, 9.5, 9.5, 16,
      state.lighthouseLit ? C('#ffd166') : C('#5a6b7a'), 8);
    addCone(soup, lm.x, y + 162, lm.z, 13, 18, C('#37505c'), 9);
    if (state.lighthouseLit) {
      const a = t * 0.45;
      const tipX = lm.x + Math.sin(a) * 620, tipZ = lm.z + Math.cos(a) * 620;
      soup.add([[lm.x, y + 154, lm.z], [tipX, y + 70, tipZ], [tipX, y + 185, tipZ]],
        C('#ffe9a8'), 0.30);
    }
  } else if (lm.id === 'skyroot') {
    addCylinder(soup, lm.x, y, lm.z, 17, 10, 88, C('#6b4a2f'), 9);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.35;
      addBlob(soup, lm.x + Math.cos(a) * 34, y + 96 + (i % 3) * 13, lm.z + Math.sin(a) * 34,
        40, 26, 40, i % 2 ? C('#4c9a52') : C('#5cab5e'), a);
    }
    addBlob(soup, lm.x, y + 122, lm.z, 46, 30, 46, C('#67b96a'));
    for (let i = 0; i < 8; i++) {
      const a = i * 0.8 + Math.sin(t * 0.8 + i) * 0.05;
      addBlob(soup, lm.x + Math.cos(a) * 52, y + 76 + Math.sin(i * 2.7) * 10, lm.z + Math.sin(a) * 52,
        3, 4, 3, C('#ffd166'));
    }
  }
}

// ---- people and the skiff ---------------------------------------------------
function buildPerson(soup, x, y, z, heading, cloak, opts = {}) {
  const bob = opts.bob ?? 0;
  const swing = Math.sin(opts.stride ?? 0) * (opts.moving ? 1 : 0);
  addShadow(soup, x, z, 4.6);
  // Legs, cloak, head, hat — big shapes that read at a distance.
  for (const side of [-1, 1]) {
    const foot = local(x, y, z, heading, side * 1.5, 0.4, swing * side * 2.6);
    const hip = local(x, y, z, heading, side * 1.3, 3.4 + bob, 0);
    soup.add([foot, local(x, y, z, heading, side * 1.5 + 1.1, 0.4, swing * side * 2.6),
      local(x, y, z, heading, side * 1.3 + 1.1, 3.4 + bob, 0), hip], C('#4a3b31'));
  }
  addCone(soup, x, y + 2.6 + bob, z, 3.1, 4.6, cloak, 8, heading);
  addBlob(soup, x, y + 7.6 + bob, z, 1.75, 1.95, 1.75, C('#f0c297'));
  addCone(soup, x, y + 8.9 + bob, z, 2.45, 1.6, opts.hat ?? C('#e8c872'), 8, heading);
  if (opts.scarf) {
    const tail = local(x, y, z, heading, 0.8, 6.4 + bob, -4.6 - (opts.speed ?? 0) * 0.06);
    const neck = local(x, y, z, heading, 0.8, 7.0 + bob, -0.8);
    soup.add([neck, local(x, y, z, heading, -0.8, 7.0 + bob, -0.8),
      local(x, y, z, heading, -0.8, 6.2 + bob, -4.2), tail], C('#ff7a45'));
  }
  if (opts.parcel) addBox(soup, ...local(x, y, z, heading, 0, 4.4 + bob, -2.4), 2.7, 2.6, 1.9,
    C('#c98f4e'), -heading, C('#e0aa63'));
  if (opts.lantern) {
    const hand = local(x, y, z, heading, 3.4, 5.2 + bob, 1.6);
    const lamp = local(x, y, z, heading, 4.1, 3.9 + bob + Math.sin(opts.stride ?? 0) * 0.35, 2.0);
    soup.add([hand, local(x, y, z, heading, 3.4, 5.6 + bob, 1.6),
      [lamp[0], lamp[1] + 1.6, lamp[2]]], C('#5a4632'));
    addBlob(soup, lamp[0], lamp[1], lamp[2], 1.5, 1.9, 1.5, C('#ffd166'));
  }
}

function buildBoat(soup, boat, state) {
  const { x, z, heading } = boat;
  const bobY = WATER_Y + Math.sin(state.time * 1.6) * 0.35;
  const heel = clamp(boat.speed * 0.0012, -0.06, 0.1);
  const L = (r, u, f) => local(x, bobY, z, heading, r, u + r * heel, f);
  // Wake first (under everything else at water level).
  if (boat.wake > 0.04) {
    const len = 30 + boat.wake * 130, wid = 7 + boat.wake * 17;
    soup.add([L(-wid, 0.25, -16 - len), L(wid, 0.25, -16 - len), L(4.5, 0.25, -14), L(-4.5, 0.25, -14)],
      C('#eaf7fa'), 0.5 * boat.wake + 0.1);
  }
  const hull = C('#8a4f2c'), trim = C('#c9713d');
  // Hull: tapered bow, flat stern, raised gunwales.
  const bow = L(0, 3.4, 21), bowLow = L(0, 0.2, 15);
  for (const side of [-1, 1]) {
    soup.add([L(side * 6.4, 4.6, -15), L(side * 7.2, 4.6, 4), bow, L(side * 5.4, 0.4, -15)], shade(hull, side < 0 ? 0.82 : 1));
    soup.add([L(side * 7.2, 4.6, 4), L(side * 5.4, 0.4, -15), bowLow, bow], shade(hull, 0.66));
    soup.add([L(side * 6.4, 4.6, -15), L(side * 7.2, 4.6, 4), L(side * 6.2, 5.6, 4), L(side * 5.6, 5.6, -15)], trim);
  }
  soup.add([L(-6.4, 4.6, -15), L(6.4, 4.6, -15), L(5.4, 0.4, -15), L(-5.4, 0.4, -15)], shade(hull, 0.74));
  soup.add([L(-5.8, 4.4, -14), L(5.8, 4.4, -14), L(6.4, 4.4, 6), L(-6.4, 4.4, 6)], C('#d9b078'));
  // Mast, boom, sail with a lantern emblem, stern lantern, cargo crates.
  soup.add([L(-0.5, 4, 3), L(0.5, 4, 3), L(0.5, 34, 3), L(-0.5, 34, 3)], C('#6b4423'));
  const sailTop = L(0, 33, 3), sailFoot = L(0, 7, -14), sailThroat = L(0, 7, 3);
  soup.add([sailTop, sailFoot, sailThroat], C('#f7efdb'));
  soup.add([L(0.2, 24, -1), L(0.2, 13, -8.5), L(0.2, 13, -1)], C('#e4572e'));
  soup.add([L(0, 34, 3), L(0, 30.5, -6), L(0, 34, -9)], C('#ff7a45'));
  addBlob(soup, ...L(0, 7.6, -15.5), 1.7, 2.1, 1.7, C('#ffd166'));
  addBox(soup, ...L(-3, 4.4, -10), 4.6, 3.6, 4.6, C('#c98f4e'), -heading);
  addBox(soup, ...L(3.2, 4.4, -11), 3.8, 2.8, 3.8, C('#b57f42'), -heading + 0.4);
}

// ---- props ------------------------------------------------------------------
function buildProp(soup, p, night) {
  const y = heightAt(p.x, p.z);
  if (p.kind === 'pine') {
    addBox(soup, p.x, y, p.z, 1.8 * p.s, 7 * p.s, 1.8 * p.s, C('#6b4a2f'), p.rot);
    addCone(soup, p.x, y + 5 * p.s, p.z, 7.5 * p.s, 17 * p.s, C('#2f6e45'), 7, p.rot);
    addCone(soup, p.x, y + 14 * p.s, p.z, 5.2 * p.s, 13 * p.s, C('#38804f'), 7, p.rot + 0.4);
  } else if (p.kind === 'tree') {
    addBox(soup, p.x, y, p.z, 2 * p.s, 8 * p.s, 2 * p.s, C('#7a5636'), p.rot);
    addBlob(soup, p.x, y + 13 * p.s, p.z, 8.5 * p.s, 7 * p.s, 8.5 * p.s, C('#58a85c'), p.rot);
    addBlob(soup, p.x + 4 * p.s, y + 10 * p.s, p.z + 2 * p.s, 5.5 * p.s, 4.5 * p.s, 5.5 * p.s, C('#6cbb66'), p.rot);
  } else if (p.kind === 'tuft') {
    for (let i = 0; i < 3; i++)
      addCone(soup, p.x + (i - 1) * 1.8, y, p.z + (i % 2) * 1.6, 1.1 * p.s, 3.6 * p.s,
        i === 1 ? C('#a8c256') : C('#5da653'), 4, p.rot + i);
  } else if (p.kind === 'rock') {
    addBlob(soup, p.x, y + 1.6 * p.s, p.z, 5 * p.s, 4 * p.s, 4.4 * p.s, C('#8d8578'), p.rot);
  } else if (p.kind === 'reeds') {
    for (let i = 0; i < 3; i++)
      addCone(soup, p.x + (i - 1) * 2.2, Math.max(y, WATER_Y - 1), p.z + (i % 2) * 2,
        0.9, 8 * p.s, C('#7fae6d'), 4, p.rot + i);
  } else if (p.kind === 'post') {
    addBox(soup, p.x, y, p.z, 1.1, 11, 1.1, C('#5a4632'));
    addBlob(soup, p.x, y + 12, p.z, 1.9, 2.4, 1.9, night > 0.4 ? C('#ffd166') : C('#f2d492'));
    addCone(soup, p.x, y + 14.2, p.z, 2.6, 2, C('#37505c'), 4, Math.PI / 4);
  } else if (p.kind === 'house') {
    const wall = [C('#f2e3c6'), C('#eed9b8'), C('#e8dcc4'), C('#f4ead2')][Math.floor(p.hue * 4) % 4];
    const roof = [C('#b5542d'), C('#37505c'), C('#8a5a33'), C('#a26769')][Math.floor(p.hue * 7) % 4];
    addShadow(soup, p.x, p.z, 13 * p.s);
    addBox(soup, p.x, y, p.z, 17 * p.s, 11 * p.s, 14 * p.s, wall, p.rot);
    addCone(soup, p.x, y + 11 * p.s, p.z, 13.5 * p.s, 8.5 * p.s, roof, 4, p.rot + Math.PI / 4);
    const win = local(p.x, y, p.z, p.rot, 3.5 * p.s, 6.5 * p.s, 7.2 * p.s);
    addBlob(soup, win[0], win[1], win[2], 1.7, 2.1, 0.7, night > 0.35 ? C('#ffd166') : C('#7fb3c8'), p.rot);
    const door = local(p.x, y, p.z, p.rot, -3.5 * p.s, 3.6 * p.s, 7.2 * p.s);
    addBox(soup, door[0], door[1] - 3.6 * p.s, door[2], 3.4 * p.s, 7.2 * p.s, 0.8, C('#6b4423'), p.rot);
  }
}

// ---- the whole frame ---------------------------------------------------------
export function drawScene(ctx, state, w, h) {
  const sky = skyAt(state.phase);
  const night = clamp(1 - sky.ambient, 0, 1);
  // Sky gradient.
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  grad.addColorStop(0, rgbCss(sky.top));
  grad.addColorStop(1, rgbCss(sky.horizon));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = rgbCss(mix(sky.fog, C('#3e7a4c'), 0.35));
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  const focus = state.aboard ? state.boat : state.courier;
  const camDist = state.camDistance;
  const camX = focus.x - Math.sin(state.camYaw) * camDist;
  const camZ = focus.z - Math.cos(state.camYaw) * camDist;
  const camY = Math.max((focus.y ?? WATER_Y) + state.camHeight, heightAt(camX, camZ) + 8);
  const cam = makeCamera(camX, camY, camZ, state.camYaw, state.camPitch, w, h, state.fov);

  // Stars, sun and moon, pinned to the sky by yaw so turning feels real.
  if (night > 0.25) {
    ctx.fillStyle = `rgba(255,255,255,${(night - 0.25) * 1.1})`;
    for (let i = 0; i < 130; i++) {
      const sx = ((hash2(i, 3) * 2 - state.camYaw / Math.PI) % 2 + 2) % 2 / 2 * w;
      const sy = hash2(i, 7) * h * 0.45;
      ctx.fillRect(sx, sy, i % 9 === 0 ? 2.4 : 1.4, i % 9 === 0 ? 2.4 : 1.4);
    }
  }
  const sunAz = (state.phase - 0.25) * Math.PI * 2; // rises east, sets west
  const sunPos = cam.project(camX + Math.sin(sunAz) * 4000, camY + sky.sun * 1500 - 120,
    camZ + Math.cos(sunAz) * 4000);
  if (sunPos && sky.sun > -0.12) {
    const r = 34 + (1 - Math.abs(sky.sun)) * 22;
    const glow = ctx.createRadialGradient(sunPos[0], sunPos[1], 4, sunPos[0], sunPos[1], r * 3.4);
    glow.addColorStop(0, 'rgba(255,214,140,0.85)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunPos[0] - r * 3.4, sunPos[1] - r * 3.4, r * 6.8, r * 6.8);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sunPos[0], sunPos[1], r * 0.55, 0, 7); ctx.fill();
  }
  if (night > 0.3) {
    const moon = cam.project(camX - Math.sin(sunAz) * 4000, camY + 900, camZ - Math.cos(sunAz) * 4000);
    if (moon) {
      ctx.fillStyle = '#eef2ff';
      ctx.beginPath(); ctx.arc(moon[0], moon[1], 21, 0, 7); ctx.fill();
      ctx.fillStyle = rgbCss(sky.top);
      ctx.beginPath(); ctx.arc(moon[0] + 9, moon[1] - 5, 17, 0, 7); ctx.fill();
    }
  }

  const soup = new PolySoup();
  // Terrain tiles, corner heights cached across frames (the vale never moves).
  const step = 48;
  const x0 = Math.max(WORLD.minX, Math.floor((camX - 2500) / step) * step);
  const x1 = Math.min(WORLD.maxX, camX + 2500);
  const z0 = Math.max(WORLD.minZ, Math.floor((camZ - 2500) / step) * step);
  const z1 = Math.min(WORLD.maxZ, camZ + 2500);
  for (let x = x0; x < x1; x += step) {
    for (let z = z0; z < z1; z += step) {
      const cx = x + step / 2, cz = z + step / 2;
      if (cam.depthOf(cx, heightAt(cx, cz), cz) < -80) continue;
      const h00 = gridHeight(x, z), h10 = gridHeight(x + step, z);
      const h11 = gridHeight(x + step, z + step), h01 = gridHeight(x, z + step);
      const biome = biomeFromHeight((h00 + h10 + h11 + h01) / 4, cx, cz);
      let col = (biome === 'deep' || biome === 'shallow')
        ? mix(C(BIOME_COLORS.deep), C('#8a7a52'), 0.3)
        : C(BIOME_COLORS[biome]);
      const vary = 0.955 + hash2(x, z) * 0.09;
      const slopeShade = clamp(1 - ((h10 + h11 - h00 - h01) / step) * 0.55, 0.72, 1.14);
      col = shade(col, vary * slopeShade);
      if (biome === 'meadow' && hash2(z, x) > 0.88) col = mix(col, C('#e8c872'), 0.28);
      soup.add([[x, h00, z], [x + step, h10, z], [x + step, h11, z + step], [x, h01, z + step]], col);
    }
  }
  // Water: translucent tiles over the basins, sparkling by day, dark by night.
  const wStep = 48;
  for (let x = Math.floor(x0 / wStep) * wStep; x < x1; x += wStep) {
    for (let z = Math.floor(z0 / wStep) * wStep; z < z1; z += wStep) {
      const cx = x + wStep / 2, cz = z + wStep / 2;
      if (Math.min(gridHeight(x, z), gridHeight(x + wStep, z),
        gridHeight(x + wStep, z + wStep), gridHeight(x, z + wStep)) > WATER_Y + 0.4) continue;
      if (cam.depthOf(cx, WATER_Y, cz) < -80) continue;
      const deep = gridHeight(cx, cz) < WATER_Y - 3.2;
      const sparkle = 0.94 + 0.12 * Math.sin(state.time * 1.7 + hash2(x, z) * 20);
      const col = shade(C(deep ? BIOME_COLORS.deep : BIOME_COLORS.shallow), sparkle);
      soup.add([[x, WATER_Y, z], [x + wStep, WATER_Y, z],
                [x + wStep, WATER_Y, z + wStep], [x, WATER_Y, z + wStep]], col, 0.86);
    }
  }
  // The Lantern Road and the Skyroot branch.
  addRibbon(soup, ROUTE, 15, C('#d9bd8a'), heightAt, 0.55);
  addRibbon(soup, BRANCH, 9, C('#cdb27e'), heightAt, 0.5);
  // Route buoys where the road crosses water: the sailing line.
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [ax, az] = ROUTE[i], [bx, bz] = ROUTE[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 70; d < len; d += 140) {
      const x = ax + (bx - ax) * d / len, z = az + (bz - az) * d / len;
      if (heightAt(x, z) < WATER_Y - 1)
        addBlob(soup, x, WATER_Y + 2.6 + Math.sin(state.time * 2 + d) * 0.5, z, 2.6, 3.4, 2.6, C('#ff7a45'));
    }
  }

  // Props near the camera; landmarks always (they are the horizon).
  for (const p of state.props) {
    const d2 = (p.x - camX) ** 2 + (p.z - camZ) ** 2;
    if (d2 > 1650 ** 2) continue;
    if (cam.depthOf(p.x, heightAt(p.x, p.z) + 8, p.z) < 4) continue;
    buildProp(soup, p, night);
  }
  for (const lm of LANDMARKS) buildLandmark(soup, lm, state);
  for (const s of SHRINES) {
    const y = heightAt(s.x, s.z);
    addCylinder(soup, s.x, y, s.z, 13, 15, 3, C('#b8ab90'), 9);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      addBox(soup, s.x + Math.cos(a) * 10, y + 3, s.z + Math.sin(a) * 10, 3.4, 15, 3.4, C('#cfc2a4'), a);
    }
    addBlob(soup, s.x, y + 13 + Math.sin(state.time * 1.3) * 1.2, s.z, 4, 5.4, 4, C('#ffd166'));
  }
  // Glowmotes.
  for (const m of state.motes) {
    if (m.taken) continue;
    if ((m.x - camX) ** 2 + (m.z - camZ) ** 2 > 1200 ** 2) continue;
    const bob = Math.sin(state.time * 2.2 + m.x * 0.05) * 1.6;
    addBlob(soup, m.x, m.y + bob, m.z, 2.3, 3.1, 2.3, C('#ffe27a'));
  }
  // Villagers.
  for (const v of VILLAGERS) {
    if ((v.x - camX) ** 2 + (v.z - camZ) ** 2 > 900 ** 2) continue;
    buildPerson(soup, v.x, v.y, v.z, v.phase + Math.sin(state.time * 0.4 + v.phase) * 0.4,
      C(v.color), { bob: Math.abs(Math.sin(state.time * 1.8 + v.phase)) * 0.35, hat: C('#8a6b42') });
  }
  // Critters.
  const { birds, fish } = crittersAt(state.time);
  for (const b of birds) {
    const wing = b.flap * 5;
    const L = (r, u, f) => local(b.x, b.y, b.z, b.heading, r, u, f);
    soup.add([L(0, 0, 5), L(-11, wing, -3), L(0, 0, -4)], C('#33415c'));
    soup.add([L(0, 0, 5), L(0, 0, -4), L(11, wing, -3)], C('#41537a'));
  }
  for (const f of fish) {
    if (f.leap > 0.02 && f.leap < 0.98)
      addBlob(soup, f.x, f.y, f.z, 1.6, 2.2, 4.2, C('#c8d8e2'), f.leap * 3);
  }
  // Boat and courier.
  buildBoat(soup, state.boat, state);
  if (state.aboard) {
    const stern = local(state.boat.x, WATER_Y, state.boat.z, state.boat.heading, 0, 5, -9);
    buildPerson(soup, stern[0], stern[1], stern[2], state.boat.heading, C('#0f766e'),
      { lantern: true, scarf: true, parcel: state.carrying, stride: state.time * 2, speed: state.boat.speed });
  } else {
    const c = state.courier;
    buildPerson(soup, c.x, c.y, c.z, c.heading, C('#0f766e'),
      { lantern: true, scarf: true, parcel: state.carrying, stride: c.stride,
        moving: c.speed > 2, speed: c.speed, bob: Math.abs(Math.sin(c.stride)) * (c.speed > 2 ? 0.55 : 0.08) });
  }
  // Objective beacon: a soft pillar of light over the current goal.
  if (state.objective) {
    const o = state.objective;
    const oy = Math.max(heightAt(o.x, o.z), WATER_Y);
    const beaconDist = Math.hypot(o.x - focus.x, o.z - focus.z);
    const beaconAlpha = 0.20 * clamp((beaconDist - 90) / 260, 0, 1);
    if (beaconAlpha > 0.01)
      soup.add([[o.x - 7, oy, o.z], [o.x + 7, oy, o.z], [o.x + 3, oy + 190, o.z], [o.x - 3, oy + 190, o.z]],
        C('#ffd166'), beaconAlpha);
    addBlob(soup, o.x, oy + 34 + Math.sin(state.time * 2.4) * 4, o.z, 5, 7.5, 5, C('#ffd166'));
  }

  soup.paint(ctx, cam, sky.fog, 950, 4300, sky.ambient);

  // Lantern glow around the courier, stronger at night.
  const glowAt = state.aboard ? state.boat : state.courier;
  const gp = cam.project(glowAt.x, (glowAt.y ?? WATER_Y) + 6, glowAt.z);
  if (gp && night > 0.12) {
    const r = clamp(9000 / gp[2], 40, 260);
    const g = ctx.createRadialGradient(gp[0], gp[1], 4, gp[0], gp[1], r);
    g.addColorStop(0, `rgba(255,190,90,${0.34 * night})`);
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gp[0] - r, gp[1] - r, r * 2, r * 2);
  }
  // Rain.
  if (state.rain > 0.02) {
    ctx.strokeStyle = `rgba(190,220,240,${0.5 * state.rain})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 170 * state.rain; i++) {
      const rx = (hash2(i, 21) * w + state.time * 260) % w;
      const ry = (hash2(i, 33) * h + state.time * 900) % h;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 17);
    }
    ctx.stroke();
  }
  // Fireflies at night near the courier.
  if (night > 0.45) {
    ctx.fillStyle = 'rgba(255,226,122,0.9)';
    for (let i = 0; i < 26; i++) {
      const a = state.time * 0.3 + i * 2.4;
      const fx = glowAt.x + Math.cos(a + Math.sin(state.time + i)) * (26 + (i % 5) * 13);
      const fz = glowAt.z + Math.sin(a) * (26 + (i % 4) * 15);
      const p = cam.project(fx, Math.max(heightAt(fx, fz), WATER_Y) + 6 + Math.sin(state.time * 2 + i) * 2.5, fz);
      if (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 2.2, 0, 7); ctx.fill(); }
    }
  }
  return { cam, sky, night };
}

/** Name pills over landmarks and nearby villagers — the world labels itself. */
export function drawLabels(ctx, cam, state, w, h) {
  ctx.textAlign = 'center';
  for (const lm of LANDMARKS) {
    const labelLift = { port: 64, windmill: 132, bell: 172, arch: 146, spire: 176, lighthouse: 192, skyroot: 168 };
    const y = Math.max(heightAt(lm.x, lm.z), WATER_Y) + (labelLift[lm.id] ?? 110);
    const p = cam.project(lm.x, y, lm.z);
    if (!p || p[2] > 3600 || p[0] < -80 || p[0] > w + 80 || p[1] < 34) continue;
    if (p[1] < 150 && (p[0] < 450 || p[0] > w - 310)) continue; // keep HUD panels clear
    const size = clamp(15000 / p[2], 13, 21);
    ctx.font = `700 ${size}px ${FONT}`;
    const label = `${lm.icon} ${lm.name}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(16,24,32,0.55)';
    ctx.beginPath(); ctx.roundRect(p[0] - tw / 2 - 10, p[1] - size * 0.95, tw + 20, size * 1.5, 9); ctx.fill();
    ctx.fillStyle = '#fff7e6';
    ctx.fillText(label, p[0], p[1] + size * 0.18);
  }
  for (const v of VILLAGERS) {
    const p = cam.project(v.x, v.y + 13.5, v.z);
    if (!p || p[2] > 420) continue;
    ctx.font = `700 16px ${FONT}`;
    const label = `${v.name} · ${v.role}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(16,24,32,0.6)';
    ctx.beginPath(); ctx.roundRect(p[0] - tw / 2 - 9, p[1] - 15, tw + 18, 24, 8); ctx.fill();
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(label, p[0], p[1] + 2);
  }
}
