// Headless logic tests for Lantern Vale: terrain/route maths, courier and
// skiff movement, and the full delivery chain. Run: node tests/logic.test.mjs
import assert from 'node:assert/strict';
import { LANDMARKS, ROUTE, DELIVERIES, WATER_Y } from '../game/src/config.js';
import { heightAt, biomeAt, isWater, isDeep, distToRoute, routeLength,
  pointAlong, scatterProps, scatterMotes, landmarkById } from '../game/src/world.js';
import { makeCourier, stepCourier, makeBoat, stepBoat, canBoard, alightSpot } from '../game/src/player.js';
import { makeQuestState, talkAt, objective, gatherMotes, visitShrine,
  PHASE_CARRY, PHASE_DONE, completionSeconds } from '../game/src/quests.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`ok ${passed} - ${name}`); };
const DT = 1 / 60;

check('every landmark stands on dry ground', () => {
  for (const lm of LANDMARKS)
    assert.ok(heightAt(lm.x, lm.z) > WATER_Y + 2, `${lm.name} is flooded`);
});

check('the great lake is deep water and the road crosses it', () => {
  assert.ok(isDeep(320, 300), 'lake centre should be deep');
  assert.ok(isWater(-1020, 560), 'harbour bay should be water');
  let wet = 0;
  for (let d = 0; d < routeLength(); d += 60) {
    const [x, z] = pointAlong(ROUTE, d);
    if (isWater(x, z)) wet++;
  }
  assert.ok(wet > 3, 'road should cross water on causeways (sailing shortcut exists)');
});

check('route maths: length, endpoints, distance', () => {
  const len = routeLength();
  assert.ok(len > 3800 && len < 6500, `route length ${Math.round(len)} m`);
  assert.deepEqual(pointAlong(ROUTE, 0), ROUTE[0]);
  assert.deepEqual(pointAlong(ROUTE, len + 999), ROUTE[ROUTE.length - 1]);
  const port = landmarkById('port');
  assert.ok(distToRoute(port.x, port.z).dist < 1, 'route starts at Port Lumen');
  assert.ok(distToRoute(0, -1200).dist > 400, 'far north is off-route');
});

check('biomes cover the vale', () => {
  const seen = new Set();
  for (let x = -1700; x <= 1700; x += 85)
    for (let z = -1200; z <= 1200; z += 85) seen.add(biomeAt(x, z));
  for (const b of ['deep', 'shallow', 'sand', 'meadow', 'forest', 'rock'])
    assert.ok(seen.has(b), `missing biome ${b}`);
});

check('props and motes scatter deterministically', () => {
  const a = scatterProps(), b = scatterProps();
  assert.equal(a.length, b.length);
  assert.ok(a.length > 500, `only ${a.length} props`);
  assert.ok(a.some((p) => p.kind === 'house') && a.some((p) => p.kind === 'post'));
  assert.equal(scatterMotes().length, 24);
});

check('courier accelerates with weight, sprints, tires, jumps', () => {
  const c = makeCourier(-1250, 780, Math.PI);
  stepCourier(c, { x: 0, z: -1 }, false, false, DT);
  assert.ok(c.speed > 0 && c.speed < 12, 'first step should not be full speed');
  for (let i = 0; i < 180; i++) stepCourier(c, { x: 0, z: -1 }, false, false, DT);
  assert.ok(c.speed > 18, `walk speed ${c.speed.toFixed(1)}`);
  const walked = Math.hypot(c.x + 1250, c.z - 780);
  assert.ok(walked > 40, 'courier actually travelled');
  const sprint = makeCourier(-720, -80, Math.PI / 2); // east off the windmill plateau
  for (let i = 0; i < 120; i++) stepCourier(sprint, { x: 1, z: 0 }, true, false, DT);
  assert.ok(sprint.speed > c.speed + 6, 'sprint is faster than walk');
  assert.ok(sprint.stamina < 70, 'sprint drains stamina');
  let sawExhausted = false;
  for (let i = 0; i < 60 * 8; i++) {
    stepCourier(sprint, { x: 1, z: 0 }, true, false, DT);
    if (sprint.exhausted && !sprint.sprinting) sawExhausted = true;
  }
  assert.ok(sawExhausted, 'empty stamina forces a walk until it recovers');
  const jumper = makeCourier(-1250, 780, 0);
  const groundY = jumper.y;
  stepCourier(jumper, { x: 0, z: 0 }, false, true, DT);
  let peak = jumper.y;
  for (let i = 0; i < 90; i++) { stepCourier(jumper, { x: 0, z: 0 }, false, false, DT); peak = Math.max(peak, jumper.y); }
  assert.ok(peak > groundY + 2, 'jump leaves the ground');
  assert.ok(Math.abs(jumper.y - heightAt(jumper.x, jumper.z)) < 0.6, 'lands back on terrain');
});

check('courier swims slowly in the lake', () => {
  const c = makeCourier(320, 300, 0);
  for (let i = 0; i < 240; i++) stepCourier(c, { x: 1, z: 0 }, true, false, DT);
  assert.ok(c.swimming, 'should be swimming');
  assert.ok(c.speed < 17, `swim speed ${c.speed.toFixed(1)} must lose to the skiff`);
});

check('skiff sails fast in deep water, burns oil, grounds on land', () => {
  const boat = makeBoat(320, 300, Math.PI / 2); // east across the lake
  for (let i = 0; i < 60 * 6; i++) stepBoat(boat, 1, 0, DT);
  assert.ok(boat.speed > 45, `sail speed ${boat.speed.toFixed(1)}`);
  assert.ok(boat.oil < 100 && boat.oil > 80, 'oil drains under sail');
  assert.ok(boat.x > 520, 'crossed real water');
  const dry = makeBoat(320, 300, Math.PI / 2);
  dry.oil = 0;
  for (let i = 0; i < 60 * 6; i++) stepBoat(dry, 1, 0, DT);
  assert.ok(dry.speed <= 21, 'out of oil she rows at a crawl');
  const beached = makeBoat(-1020, 560, Math.atan2(-1250 + 1020, 780 - 560)); // toward Port Lumen
  let grounded = false;
  for (let i = 0; i < 60 * 40 && !grounded; i++) { stepBoat(beached, 1, 0, DT); grounded = beached.grounded; }
  assert.ok(grounded, 'skiff stops against dry land');
  assert.ok(heightAt(beached.x, beached.z) < WATER_Y + 2.2, 'and stays in the water');
});

check('boarding and alighting', () => {
  const boat = makeBoat(-1078, 664, 2.2);
  const near = makeCourier(-1060, 650, 0);
  const far = makeCourier(0, 0, 0);
  assert.ok(canBoard(near, boat));
  assert.ok(!canBoard(far, boat));
  const spot = alightSpot(boat);
  assert.ok(Math.hypot(spot.x - boat.x, spot.z - boat.z) <= 21);
});

check('the full delivery chain completes and lights the lighthouse', () => {
  const q = makeQuestState();
  let clock = 100;
  for (let leg = 0; leg < DELIVERIES.length; leg++) {
    const obj = objective(q);
    assert.equal(obj.landmark.id, DELIVERIES[leg].from);
    const pickup = talkAt(q, obj.x, obj.z, clock);
    assert.equal(pickup.kind, 'pickup');
    assert.equal(q.phase, PHASE_CARRY);
    assert.equal(talkAt(q, 0, -1200, clock), null, 'no delivery in the empty north');
    const dest = objective(q);
    assert.equal(dest.landmark.id, DELIVERIES[leg].to);
    clock += 240;
    const delivered = talkAt(q, dest.x, dest.z, clock);
    assert.ok(delivered.coin > 0 && delivered.oil > 0, 'paid in coin and oil');
  }
  assert.equal(q.phase, PHASE_DONE);
  assert.equal(q.deliveriesDone, 5);
  assert.ok(q.lighthouseLit);
  assert.equal(q.coin, 200);
  assert.equal(objective(q), null);
  assert.ok(completionSeconds(q) > 0);
});

check('motes and shrines pay out once', () => {
  const q = makeQuestState();
  const motes = scatterMotes();
  const m = motes[0];
  assert.equal(gatherMotes(q, motes, m.x, m.z), 1);
  assert.equal(gatherMotes(q, motes, m.x, m.z), 0, 'no double-dip');
  assert.equal(q.coin, 5);
  const shrine = visitShrine(q, -420, -760);
  assert.ok(shrine && q.coin === 65);
  assert.equal(visitShrine(q, -420, -760), null, 'shrine pays once');
});

console.log(`\n${passed} checks passed`);
