// Deterministic screenshot scenes behind ?shot=1..4. Each stages the real
// game state (real terrain, real quest state, real HUD) at a chosen place
// and hour, so the four frames show exactly what playing looks like:
//   1 cover  — golden-hour vista: courier, skiff, road, landmark horizon
//   2 sail   — under sail on the great lake, running for the Arch of Tides
//   3 map    — the full map: route, landmarks, objective
//   4 night  — Port Lumen after dark, taking the first parcel from Maren
import { heightAt } from './world.js';
import { PHASE_CARRY, PHASE_PICKUP } from './quests.js';

export function stageShot(state, name) {
  const q = state.quest;
  state.time = 42;
  state.rain = 0;
  state.toast = null;
  state.dialogue = null;

  if (name === '2') {
    state.screen = 'play';
    state.phase = 0.40; // bright morning
    state.aboard = true;
    state.boat.x = 302; state.boat.z = 268;
    state.boat.heading = Math.atan2(780 - 302, 170 - 268);
    state.boat.speed = 63; state.boat.wake = 0.82; state.boat.oil = 71;
    state.courier.x = state.boat.x; state.courier.z = state.boat.z;
    q.leg = 2; q.phase = PHASE_CARRY; q.coin = 95; q.motes = 6;
    state.carrying = true;
    state.camYaw = state.boat.heading + 0.20;
    state.camDistance = 86; state.camHeight = 28; state.camPitch = 0.16;
    state.prompt = '⛵ Deep water — full sail · E to leave the skiff';
  } else if (name === '3') {
    state.screen = 'map';
    state.phase = 0.5;
    state.aboard = false;
    state.courier.x = -90; state.courier.z = 470;
    state.courier.y = heightAt(-90, 470);
    state.courier.heading = 1.9;
    state.boat.x = -40; state.boat.z = 560; state.boat.heading = 1.4;
    q.leg = 1; q.phase = PHASE_CARRY; q.coin = 55; q.motes = 4;
    state.carrying = true;
    state.camYaw = 1.9; state.camDistance = 58; state.camHeight = 30; state.camPitch = 0.42;
    state.prompt = null;
  } else if (name === '4') {
    state.screen = 'play';
    state.phase = 0.905; // full night, lanterns lit
    state.aboard = false;
    state.courier.x = -1238; state.courier.z = 798;
    state.courier.y = heightAt(state.courier.x, state.courier.z);
    state.courier.heading = Math.atan2(-1224 - state.courier.x, 762 - state.courier.z);
    state.boat.x = -1064; state.boat.z = 668; state.boat.heading = 2.2;
    q.leg = 0; q.phase = PHASE_PICKUP; q.coin = 0; q.motes = 0;
    state.carrying = false;
    state.camYaw = state.courier.heading;
    state.camDistance = 56; state.camHeight = 25; state.camPitch = 0.30;
    state.prompt = null;
    state.dialogue = {
      speaker: 'Maren the harbourmaster — Port Lumen',
      text: 'Tovin has been out of flour since the flood took the low road. Take the Lantern Road north — or sail the bay and cut across the marsh, if your boots are brave.',
    };
  } else {
    // 1: the cover vista — courier on the causeway's south shore, skiff at
    // anchor in deep water, Arch / Spire / Lighthouse along the horizon.
    state.screen = 'play';
    state.phase = 0.685; // golden hour
    state.aboard = false;
    state.courier.x = 298; state.courier.z = 468;
    state.courier.y = heightAt(state.courier.x, state.courier.z);
    state.courier.heading = 2.42;
    state.courier.stride = 2.1; state.courier.speed = 18;
    state.boat.x = 432; state.boat.z = 298; state.boat.heading = 2.1;
    state.boat.oil = 88;
    q.leg = 2; q.phase = PHASE_CARRY; q.coin = 95; q.motes = 6;
    state.carrying = true;
    state.camYaw = 2.26;
    state.camDistance = 60; state.camHeight = 22; state.camPitch = 0.20;
    state.prompt = 'E — Board the skiff · M — Map';
  }
  state.objective = null; // main recomputes it from the quest state
  return state;
}
