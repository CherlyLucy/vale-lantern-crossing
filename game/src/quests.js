// The delivery chain and the vale's small economies: coin, lantern oil,
// glowmotes and shrines. Pure state machine — the HUD reads it, the logic
// tests drive it, and nothing here touches the DOM.
import { DELIVERIES, REWARDS, SHRINES } from './config.js';
import { landmarkById } from './world.js';

export const PHASE_PICKUP = 'pickup';   // go to the giver, take the parcel
export const PHASE_CARRY = 'carry';     // parcel in hand, go to the receiver
export const PHASE_DONE = 'done';       // chain complete, lighthouse lit

export function makeQuestState() {
  return { leg: 0, phase: PHASE_PICKUP, coin: 0, motes: 0, shrinesFound: [],
    deliveriesDone: 0, lighthouseLit: false, startedAt: 0, finishedAt: null };
}

export const currentDelivery = (q) => (q.phase === PHASE_DONE ? null : DELIVERIES[q.leg]);

/** Where the tracker marker points right now, and what it says. */
export function objective(q) {
  const d = currentDelivery(q);
  if (!d) return null;
  const lm = landmarkById(q.phase === PHASE_PICKUP ? d.from : d.to);
  return { x: lm.x, z: lm.z, landmark: lm,
    label: q.phase === PHASE_PICKUP
      ? `Collect ${d.parcel} — ${lm.name}`
      : `Deliver ${d.parcel} — ${lm.name}` };
}

/**
 * Talk to whoever is at (x, z) — the giver or receiver of the current leg.
 * Returns a dialogue event {speaker, text, kind} or null when nobody relevant
 * is in earshot. Collecting and delivering both happen through this one door.
 */
export function talkAt(q, x, z, now = 0) {
  const d = currentDelivery(q);
  if (!d) return null;
  if (q.phase === PHASE_PICKUP) {
    const lm = landmarkById(d.from);
    if (Math.hypot(x - lm.x, z - lm.z) > 70) return null;
    q.phase = PHASE_CARRY;
    if (q.leg === 0 && q.startedAt === 0) q.startedAt = now;
    return { speaker: d.giver, text: d.ask, kind: 'pickup' };
  }
  const lm = landmarkById(d.to);
  if (Math.hypot(x - lm.x, z - lm.z) > 70) return null;
  q.coin += REWARDS.coin;
  q.deliveriesDone += 1;
  const event = { speaker: d.receiver, text: d.thanks, kind: 'deliver',
    coin: REWARDS.coin, oil: REWARDS.oil };
  if (q.leg >= DELIVERIES.length - 1) {
    q.phase = PHASE_DONE;
    q.lighthouseLit = true;
    q.finishedAt = now;
    event.kind = 'finale';
  } else {
    q.leg += 1;
    q.phase = PHASE_PICKUP;
  }
  return event;
}

/** Pick up any glowmote within reach. Returns how many were gathered. */
export function gatherMotes(q, motes, x, z, radius = 22) {
  let got = 0;
  for (const m of motes) {
    if (!m.taken && Math.hypot(x - m.x, z - m.z) < radius) {
      m.taken = true; q.motes += 1; q.coin += REWARDS.moteCoin; got += 1;
    }
  }
  return got;
}

/** Step into a shrine circle. Returns the shrine the first time only. */
export function visitShrine(q, x, z) {
  for (const s of SHRINES) {
    if (!q.shrinesFound.includes(s.name) && Math.hypot(x - s.x, z - s.z) < 46) {
      q.shrinesFound.push(s.name);
      q.coin += REWARDS.shrineCoin;
      return s;
    }
  }
  return null;
}

/** Seconds the chain took, once finished. */
export const completionSeconds = (q) =>
  q.finishedAt === null ? null : Math.max(0, q.finishedAt - q.startedAt);
