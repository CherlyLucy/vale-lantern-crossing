// The vale itself: terrain height, biomes, the Lantern Road, and everything
// scattered on it (trees, rocks, houses, glowmotes, villagers). Pure math and
// seeded generation only — no DOM — so the logic tests can import it in Node.
import { WORLD, WATER_Y, LANDMARKS, ROUTE, BRANCH, SHRINES } from './config.js';

/** Deterministic RNG (mulberry32) so the vale is the same every visit. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** Elliptical lake basin: pulls the ground down inside the ellipse. */
function basin(x, z, cx, cz, rx, rz, depth) {
  const d = Math.hypot((x - cx) / rx, (z - cz) / rz);
  return d >= 1 ? 0 : -depth * smooth(1 - d);
}

/**
 * Terrain height at (x, z). Rolling hills, a ring of border mountains, three
 * flooded basins (the great lake, the harbour bay, the north mere), a river
 * band, and a flattened plateau under every landmark and shrine.
 */
export function heightAt(x, z) {
  let h = 15
    + 10 * Math.sin(x * 0.0016 + 1.3) * Math.cos(z * 0.0019 - 0.4)
    + 7 * Math.sin((x + z) * 0.0031)
    + 4 * Math.sin(x * 0.007) * Math.sin(z * 0.006);
  // Border mountains: the vale is a bowl, so the horizon always has peaks.
  const edge = Math.max(Math.abs(x) / WORLD.maxX, Math.abs(z) / WORLD.maxZ);
  h += 68 * Math.pow(smooth((edge - 0.78) / 0.22), 1.6);
  // Flooded basins.
  h += basin(x, z, 320, 300, 820, 470, 30);    // the great lake
  h += basin(x, z, -1020, 560, 460, 330, 26);  // harbour bay
  h += basin(x, z, -260, -980, 620, 330, 24);  // north mere
  h += basin(x, z, 1420, 520, 480, 420, 22);   // south-east lagoon
  // The river that feeds the lake, snaking west to east.
  const riverZ = 300 * Math.sin(x * 0.0011) + 120;
  const rd = Math.abs(z - riverZ);
  if (rd < 210) h -= 15 * smooth(1 - rd / 210);
  // Landmark and shrine plateaus: dry ground to stand and build on.
  for (const lm of LANDMARKS) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < 300) h = h * (1 - smooth(1 - d / 300)) + lm.plateau * smooth(1 - d / 300);
  }
  for (const s of SHRINES) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < 170) h = h * (1 - smooth(1 - d / 170)) + 12 * smooth(1 - d / 170);
  }
  return h;
}

export const isWater = (x, z) => heightAt(x, z) < WATER_Y;
/** Deep enough for the skiff to sail at full speed. */
export const isDeep = (x, z) => heightAt(x, z) < WATER_Y - 3.2;

/** Moisture noise in [0,1]: drives forest vs meadow. */
export function moistureAt(x, z) {
  return 0.5 + 0.5 * Math.sin(x * 0.0021 + 4.0) * Math.cos(z * 0.0017 - 2.0)
       + 0.18 * Math.sin((x - z) * 0.005);
}

/** Biome name at a point — also the minimap's colour key. */
export function biomeAt(x, z) { return biomeFromHeight(heightAt(x, z), x, z); }

export function biomeFromHeight(h, x, z) {
  if (h < WATER_Y - 3.2) return 'deep';
  if (h < WATER_Y) return 'shallow';
  if (h < 3.2) return 'sand';
  if (h > 54) return 'snow';
  if (h > 36) return 'rock';
  if (h < 6 && moistureAt(x, z) > 0.55) return 'marsh';
  if (moistureAt(x, z) > 0.62) return 'forest';
  return 'meadow';
}

export const BIOME_COLORS = {
  deep: '#1d5f7a', shallow: '#3f9db8', sand: '#e8d29a', marsh: '#7fae6d',
  meadow: '#69b455', forest: '#3e8a4c', rock: '#8d8578', snow: '#f4f7fa',
};

/** Distance from a point to a polyline, and the closest point on it. */
export function distToRoute(x, z, route = ROUTE) {
  let best = Infinity, bx = route[0][0], bz = route[0][1];
  for (let i = 0; i < route.length - 1; i++) {
    const [ax, az] = route[i], [cx, cz] = route[i + 1];
    const dx = cx - ax, dz = cz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bx = px; bz = pz; }
  }
  return { dist: best, x: bx, z: bz };
}

/** Total length of a polyline, metres. */
export function routeLength(route = ROUTE) {
  let total = 0;
  for (let i = 0; i < route.length - 1; i++)
    total += Math.hypot(route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]);
  return total;
}

/** Point at distance `d` along a polyline (clamped to the ends). */
export function pointAlong(route, d) {
  for (let i = 0; i < route.length - 1; i++) {
    const [ax, az] = route[i], [cx, cz] = route[i + 1];
    const len = Math.hypot(cx - ax, cz - az);
    if (d <= len) { const t = len === 0 ? 0 : d / len; return [ax + (cx - ax) * t, az + (cz - az) * t]; }
    d -= len;
  }
  return route[route.length - 1];
}

export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

/**
 * Everything scattered on the terrain, generated once from the seed: pine and
 * round trees in the forests, rocks on the heights, reeds in the marsh,
 * lantern posts along the road, houses at Port Lumen and the windmill hamlet.
 * Props keep off the road, out of deep water and away from landmark centres.
 */
export function scatterProps(seed = 7) {
  const rand = rng(seed);
  const props = [];
  for (let i = 0; i < 3600 && props.length < 1550; i++) {
    const x = WORLD.minX + rand() * (WORLD.maxX - WORLD.minX);
    const z = WORLD.minZ + rand() * (WORLD.maxZ - WORLD.minZ);
    const h = heightAt(x, z);
    if (distToRoute(x, z).dist < 26 || distToRoute(x, z, BRANCH).dist < 20) continue;
    if (LANDMARKS.some((l) => Math.hypot(x - l.x, z - l.z) < 95)) continue;
    const biome = biomeAt(x, z);
    const r = rand();
    if (biome === 'forest' && r < 0.85) props.push({ kind: 'pine', x, z, s: 0.8 + rand() * 0.9, rot: rand() * 6.28 });
    else if (biome === 'meadow' && r < 0.22) props.push({ kind: 'tree', x, z, s: 0.8 + rand() * 0.8, rot: rand() * 6.28 });
    else if ((biome === 'rock' || biome === 'snow') && r < 0.6) props.push({ kind: 'rock', x, z, s: 0.7 + rand() * 1.6, rot: rand() * 6.28 });
    else if (biome === 'marsh' && r < 0.7) props.push({ kind: 'reeds', x, z, s: 0.8 + rand() * 0.7, rot: rand() * 6.28 });
    else if (biome === 'meadow' && r < 0.62) props.push({ kind: 'tuft', x, z, s: 0.7 + rand() * 0.8, rot: rand() * 6.28 });
    else if (biome === 'sand' && r < 0.25) props.push({ kind: 'rock', x, z, s: 0.5 + rand() * 0.8, rot: rand() * 6.28 });
    void h;
  }
  // Lantern posts along the whole road: the route reads at dusk and at night.
  const total = routeLength();
  for (let d = 60; d < total; d += 150) {
    const [x, z] = pointAlong(ROUTE, d);
    const [nx, nz] = pointAlong(ROUTE, Math.min(total, d + 10));
    const side = (Math.floor(d / 150) % 2 === 0) ? 1 : -1;
    const px = x + (-(nz - z)) * 0.012 * side * 14, pz = z + (nx - x) * 0.012 * side * 14;
    props.push({ kind: 'post', x: px, z: pz, s: 1, rot: 0 });
  }
  // Houses: a harbour village at Port Lumen, a hamlet at the windmill.
  const village = (cx, cz, n, spread) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.5;
      const d = spread * (0.55 + rand() * 0.6);
      props.push({ kind: 'house', x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d * 0.8,
        s: 0.72 + rand() * 0.38, rot: rand() * 6.28, hue: rand() });
    }
  };
  village(-1250, 780, 11, 150);
  village(-720, -80, 5, 130);
  village(1380, -980, 3, 120);
  return props;
}

/** 24 glowmotes: half near the road, half rewarding real detours. */
export function scatterMotes(seed = 11) {
  const rand = rng(seed);
  const motes = [];
  const total = routeLength();
  for (let i = 0; i < 12; i++) {
    const [x, z] = pointAlong(ROUTE, (i + 0.5) / 12 * total);
    motes.push({ x: x + (rand() - 0.5) * 260, z: z + (rand() - 0.5) * 260, taken: false });
  }
  const detours = [[-420, -760], [420, -240], [1500, 420], [-1380, -840], [-260, -980],
    [1420, 520], [-1020, 560], [320, 300], [-1500, 100], [600, -900], [-600, 1000], [1000, 900]];
  for (const [x, z] of detours)
    motes.push({ x: x + (rand() - 0.5) * 220, z: z + (rand() - 0.5) * 220, taken: false });
  for (const m of motes) m.y = Math.max(heightAt(m.x, m.z), WATER_Y) + 5;
  return motes;
}

/** Villagers who live at the landmarks and have something to say. */
export const VILLAGERS = [
  { name: 'Maren', role: 'harbourmaster', at: 'port', dx: 26, dz: -18, color: '#e4572e',
    line: 'Port Lumen, courier. Mind the bay shallows — deep water is the dark blue.' },
  { name: 'Fenn', role: 'net-mender', at: 'port', dx: -40, dz: 30, color: '#2e86ab',
    line: 'Glowmotes drift off the road. Worth coin, if you like wandering.' },
  { name: 'Old Tovin', role: 'miller', at: 'windmill', dx: 30, dz: 22, color: '#a26769',
    line: 'Three sails, and the wind owes me a fourth. Press M — the map never lies.' },
  { name: 'Sister Wren', role: 'bell-keeper', at: 'bell', dx: 24, dz: 26, color: '#5b8e7d',
    line: 'The bell rings over the lake at dusk. Sailors steer by it.' },
  { name: 'Captain Ilo', role: 'tide-reader', at: 'arch', dx: -28, dz: 20, color: '#bc4b51',
    line: 'Under the Arch the current runs kind. Outside it, less so.' },
  { name: 'Pell', role: 'crystal-keeper', at: 'spire', dx: 26, dz: 30, color: '#7d5ba6',
    line: 'Dawn-crystal hums when the sun touches it. So do I, some mornings.' },
  { name: 'Keeper Sable', role: 'lighthouse keeper', at: 'lighthouse', dx: 30, dz: 24, color: '#f2c14e',
    line: 'A dark lighthouse is just a tall house. Light it, courier.' },
  { name: 'Bramble', role: 'root-tender', at: 'skyroot', dx: 34, dz: 10, color: '#588157',
    line: 'The Skyroot was old when the vale was dry. Climb the branch path for the view.' },
];

for (const v of VILLAGERS) {
  const lm = landmarkById(v.at);
  v.x = lm.x + v.dx; v.z = lm.z + v.dz; v.y = heightAt(v.x, v.z);
  v.phase = (v.x * 0.37 + v.z * 0.91) % 6.28;
}

/** Birds wheel over the lake; fish leap in the shallows. Positions are pure
 *  functions of time so screenshots and tests stay deterministic. */
export function crittersAt(t) {
  const birds = [];
  for (let i = 0; i < 9; i++) {
    const cx = [320, -1020, 780][i % 3], cz = [300, 560, 170][i % 3];
    const a = t * (0.11 + i * 0.013) + i * 2.4;
    const r = 190 + (i % 4) * 70;
    birds.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, y: 95 + Math.sin(t * 0.7 + i) * 9,
      heading: a + Math.PI / 2, flap: Math.sin(t * 7 + i * 1.7) });
  }
  const fish = [];
  for (let i = 0; i < 7; i++) {
    const cx = [120, 560, -900, 1300][i % 4], cz = [430, 180, 620, 560][i % 4];
    const cycle = (t * 0.23 + i * 0.37) % 1;
    fish.push({ x: cx + Math.sin(i * 9.1) * 90, z: cz + Math.cos(i * 7.3) * 70,
      y: WATER_Y + Math.sin(cycle * Math.PI) * 6 - 1, leap: cycle });
  }
  return { birds, fish };
}
