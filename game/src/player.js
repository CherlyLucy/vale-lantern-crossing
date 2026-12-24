// Movement with weight: the courier accelerates, leans into sprints, tires,
// swims and jumps; the skiff carries way, turns sluggishly at rest, grounds
// in the shallows and burns lantern oil under sail. Pure state + step
// functions (no DOM), shared by the game loop, the screenshot scenes and the
// Node logic tests.
import { WORLD, WATER_Y, PLAYER, BOAT } from './config.js';
import { heightAt, isDeep } from './world.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function makeCourier(x, z, heading = 0) {
  return { x, z, y: Math.max(heightAt(x, z), WATER_Y), vx: 0, vz: 0, vy: 0,
    heading, stamina: PLAYER.staminaMax, grounded: true, swimming: false,
    sprinting: false, exhausted: false, stride: 0, speed: 0 };
}

/**
 * Advance the courier. `wish` is the wanted travel direction in world XZ
 * (not normalised); `sprint` and `jump` are booleans. Uphill travel is
 * slower, swimming slower still, and sprinting drains stamina — so the road
 * and the skiff both earn their keep against a straight line over the hills.
 */
export function stepCourier(c, wish, sprint, jump, dt) {
  const groundHere = heightAt(c.x, c.z);
  c.swimming = groundHere < WATER_Y - 1.6 && c.y <= WATER_Y + 0.1;
  const mag = Math.hypot(wish.x, wish.z);
  if (c.stamina <= 0) c.exhausted = true;
  if (c.exhausted && c.stamina > 25) c.exhausted = false;
  const wantSprint = sprint && mag > 0.1 && !c.swimming && !c.exhausted && c.stamina > 0;
  c.sprinting = wantSprint;
  if (wantSprint) c.stamina = Math.max(0, c.stamina - PLAYER.staminaDrain * dt);
  else c.stamina = Math.min(PLAYER.staminaMax, c.stamina + PLAYER.staminaRegen * dt);

  let top = c.swimming ? PLAYER.swimSpeed : wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (mag > 0.1 && !c.swimming) {
    // Slope tax: climbing straight up a hillside is slow going.
    const ahead = heightAt(c.x + (wish.x / mag) * 14, c.z + (wish.z / mag) * 14);
    const slope = (ahead - groundHere) / 14;
    if (slope > 0.12) top *= clamp(1 - (slope - 0.12) * 0.9, 0.42, 1);
  }

  if (mag > 0.1) {
    const tx = (wish.x / mag) * top, tz = (wish.z / mag) * top;
    const k = Math.min(1, (PLAYER.accel / Math.max(top, 1)) * dt * 2.4);
    c.vx += (tx - c.vx) * k;
    c.vz += (tz - c.vz) * k;
    // Body swings toward travel; the lantern trails a beat behind.
    const target = Math.atan2(c.vx, c.vz);
    let diff = target - c.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    c.heading += clamp(diff, -PLAYER.turnRate * dt, PLAYER.turnRate * dt);
  } else {
    const damp = Math.exp(-PLAYER.friction * dt);
    c.vx *= damp; c.vz *= damp;
  }

  c.x = clamp(c.x + c.vx * dt, WORLD.minX + 30, WORLD.maxX - 30);
  c.z = clamp(c.z + c.vz * dt, WORLD.minZ + 30, WORLD.maxZ - 30);
  c.speed = Math.hypot(c.vx, c.vz);
  c.stride += c.speed * dt * 0.55;

  const ground = heightAt(c.x, c.z);
  const floor = ground < WATER_Y - 1.6 ? WATER_Y - 2.4 : ground;
  if (jump && c.grounded && !c.swimming) { c.vy = PLAYER.jumpSpeed; c.grounded = false; }
  if (!c.grounded || c.y > floor + 0.01) {
    c.vy -= PLAYER.gravity * dt;
    c.y += c.vy * dt;
    if (c.y <= floor) { c.y = floor; c.vy = 0; c.grounded = true; }
  } else {
    c.y = floor; c.vy = 0; c.grounded = true;
  }
  return c;
}

export function makeBoat(x, z, heading = 0) {
  return { x, z, y: WATER_Y, heading, speed: 0, oil: BOAT.oilMax, wake: 0, grounded: false };
}

/**
 * Advance the skiff. `throttle` is -1..1, `turn` is -1..1. Under sail with
 * oil she flies; out of oil she rows at a crawl; in the shallows she drags;
 * against dry land she stops dead. Deep water is the fast road.
 */
export function stepBoat(b, throttle, turn, dt) {
  const way = clamp(Math.abs(b.speed) / 26, 0.18, 1);
  b.heading += turn * BOAT.turnRate * way * dt * (b.speed < 0 ? -1 : 1);
  const deep = isDeep(b.x, b.z);
  let cap = throttle >= 0 ? BOAT.maxSpeed : BOAT.reverseSpeed;
  if (b.oil <= 0 && throttle > 0) cap = 20;             // rowing home
  if (!deep) cap = Math.min(cap, BOAT.shallowSpeed);    // shallows drag
  if (throttle !== 0) {
    b.speed += throttle * BOAT.accel * dt;
    if (throttle > 0 && b.oil > 0) b.oil = Math.max(0, b.oil - BOAT.oilDrain * dt);
  }
  b.speed -= b.speed * BOAT.drag * dt * (throttle === 0 ? 1 : 0.35);
  b.speed = clamp(b.speed, -BOAT.reverseSpeed, cap);

  const nx = clamp(b.x + Math.sin(b.heading) * b.speed * dt, WORLD.minX + 30, WORLD.maxX - 30);
  const nz = clamp(b.z + Math.cos(b.heading) * b.speed * dt, WORLD.minZ + 30, WORLD.maxZ - 30);
  if (heightAt(nx, nz) > WATER_Y + 1.6) {
    b.grounded = true;
    b.speed = 0; // bow on the bank: back her off with S
  } else {
    b.grounded = false;
    b.x = nx; b.z = nz;
  }
  b.wake = clamp(Math.abs(b.speed) / BOAT.maxSpeed, 0, 1);
  return b;
}

/** Can the courier step aboard from here? */
export const canBoard = (c, b) => Math.hypot(c.x - b.x, c.z - b.z) < 34;

/** Where the courier steps off: the nearest dry-ish side of the boat. */
export function alightSpot(b) {
  for (const side of [1, -1]) {
    const x = b.x - Math.cos(b.heading) * 20 * side;
    const z = b.z + Math.sin(b.heading) * 20 * side;
    if (heightAt(x, z) > WATER_Y - 2) return { x, z };
  }
  return { x: b.x + 20, z: b.z };
}
