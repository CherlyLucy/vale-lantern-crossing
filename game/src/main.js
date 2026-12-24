// Lantern Vale — game loop and glue. You are the courier of a flooded vale:
// five parcels, one skiff, a lantern road, and a lighthouse to relight.
// This file owns state and rules wiring; drawing lives in render.js/hud.js,
// movement in player.js, the delivery chain in quests.js.
import { STEP, DAY_LENGTH, CAMERA, LANDMARKS } from './config.js';
import { heightAt, scatterProps, scatterMotes, VILLAGERS } from './world.js';
import { makeCourier, stepCourier, makeBoat, stepBoat, canBoard, alightSpot } from './player.js';
import { makeQuestState, talkAt, gatherMotes, visitShrine, objective, completionSeconds, PHASE_CARRY } from './quests.js';
import { drawScene, drawLabels } from './render.js';
import { drawHUD, drawFullMap, drawDialogue, drawTitle, drawHelp, drawVictory } from './hud.js';
import { Input } from './input.js';
import { ValeAudio } from './audio.js';
import { stageShot } from './shots.js';

const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

export function createState() {
  const courier = makeCourier(-1218, 812, 2.6);
  const boat = makeBoat(-1078, 664, 2.2);
  return {
    screen: 'title', // title | play | map | help | victory
    courier, boat, aboard: false,
    quest: makeQuestState(),
    motes: scatterMotes(),
    props: scatterProps(),
    carrying: false, lighthouseLit: false,
    camYaw: 2.6, camDistance: CAMERA.distance, camHeight: CAMERA.height,
    camPitch: CAMERA.pitch, fov: CAMERA.fov,
    phase: 0.36, time: 0, rain: 0,
    dialogue: null, toast: null, prompt: null, objective: null,
    completionSeconds: null, discovered: new Set(['port']),
  };
}

let state = createState();
const input = new Input(canvas);
const audio = new ValeAudio();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(state, shot);

function toast(text, seconds = 3.2) {
  state.toast = { text, until: state.time + seconds };
  if (status) status.textContent = text;
}

function nearestVillager(x, z) {
  let best = null, bestD = 46;
  for (const v of VILLAGERS) {
    const d = Math.hypot(x - v.x, z - v.z);
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}

function interact() {
  const c = state.courier;
  if (state.aboard) {
    const spot = alightSpot(state.boat);
    state.aboard = false;
    c.x = spot.x; c.z = spot.z;
    c.y = Math.max(heightAt(c.x, c.z), 0.6);
    c.vx = 0; c.vz = 0;
    audio.chime('board');
    toast('⚓ Ashore. The skiff waits where you left her.');
    return;
  }
  // Quest talk first (collect / deliver), then villagers, then the boat.
  const event = talkAt(state.quest, c.x, c.z, state.time);
  if (event) {
    state.dialogue = { speaker: event.speaker, text: event.text };
    state.carrying = state.quest.phase === PHASE_CARRY;
    if (event.oil) state.boat.oil = Math.min(100, state.boat.oil + event.oil);
    if (event.kind === 'deliver') {
      audio.chime('deliver');
      toast(`✅ Delivered! +${event.coin} coin · +${event.oil} lantern oil`);
    } else if (event.kind === 'finale') {
      audio.chime('finale');
      state.lighthouseLit = true;
      state.completionSeconds = completionSeconds(state.quest);
      toast('🗼 The Ember Lighthouse burns again!', 6);
    } else {
      audio.chime('pickup');
      toast('📦 Parcel collected — follow the gold beacon');
    }
    return;
  }
  const v = nearestVillager(c.x, c.z);
  if (v) {
    state.dialogue = { speaker: `${v.name}, ${v.role}`, text: v.line };
    return;
  }
  if (canBoard(c, state.boat)) {
    state.aboard = true;
    audio.chime('board');
    toast('⛵ Under sail — W/S throttle, A/D rudder. Deep water is fast.');
  }
}

function update(dt) {
  state.time += dt;
  state.phase = (state.phase + dt / DAY_LENGTH) % 1;
  // Weather fronts roll through: dry, a shower, dry again.
  const front = Math.sin(state.time * 0.021) + Math.sin(state.time * 0.0077 + 2);
  state.rain += ((front > 1.25 ? 1 : 0) - state.rain) * Math.min(1, dt * 0.25);

  // Camera: drag / arrows to look, wheel to zoom, gentle auto-follow.
  state.camYaw += input.dragYaw;
  if (input.down('arrowleft')) state.camYaw += 1.7 * dt;
  if (input.down('arrowright')) state.camYaw -= 1.7 * dt;
  if (input.wheel) {
    state.camDistance = Math.min(115, Math.max(34, state.camDistance + input.wheel * 9));
    state.camHeight = state.camDistance * 0.52;
  }

  const c = state.courier;
  if (state.aboard) {
    const throttle = (input.down('w', 'arrowup') ? 1 : 0) - (input.down('s', 'arrowdown') ? 1 : 0);
    const turn = (input.down('a') ? 1 : 0) - (input.down('d') ? 1 : 0);
    stepBoat(state.boat, throttle, turn, dt);
    c.x = state.boat.x; c.z = state.boat.z; c.heading = state.boat.heading;
    if (Math.abs(state.boat.speed) > 12) alignCamera(state.boat.heading, dt, 0.55);
  } else {
    const fwd = { x: Math.sin(state.camYaw), z: Math.cos(state.camYaw) };
    const right = { x: -Math.cos(state.camYaw), z: Math.sin(state.camYaw) };
    const wish = { x: 0, z: 0 };
    if (input.down('w', 'arrowup')) { wish.x += fwd.x; wish.z += fwd.z; }
    if (input.down('s', 'arrowdown')) { wish.x -= fwd.x; wish.z -= fwd.z; }
    if (input.down('d')) { wish.x += right.x; wish.z += right.z; }
    if (input.down('a')) { wish.x -= right.x; wish.z -= right.z; }
    stepCourier(c, wish, input.down('shift'), input.hit(' '), dt);
    if (c.speed > 16) alignCamera(c.heading, dt, 0.4);
  }

  // Discoveries, motes, shrines.
  const focus = state.aboard ? state.boat : c;
  for (const lm of LANDMARKS) {
    if (!state.discovered.has(lm.id) && Math.hypot(focus.x - lm.x, focus.z - lm.z) < 260) {
      state.discovered.add(lm.id);
      toast(`${lm.icon} Discovered: ${lm.name}`, 3.6);
    }
  }
  const got = gatherMotes(state.quest, state.motes, focus.x, focus.z, state.aboard ? 30 : 22);
  if (got > 0) { audio.chime('mote'); toast(`✨ Glowmote gathered (+5 coin) — ${state.quest.motes}/24`); }
  const shrine = visitShrine(state.quest, focus.x, focus.z);
  if (shrine) { audio.chime('shrine'); toast(`✦ ${shrine.name} — +60 coin`, 4.5); }

  // Context prompt.
  state.prompt = null;
  if (!state.dialogue) {
    if (state.aboard) state.prompt = 'E — Leave the skiff';
    else if (objective(state.quest) &&
      Math.hypot(c.x - objective(state.quest).x, c.z - objective(state.quest).z) < 70)
      state.prompt = state.carrying ? 'E — Deliver the parcel' : 'E — Collect the parcel';
    else if (nearestVillager(c.x, c.z)) state.prompt = `E — Talk to ${nearestVillager(c.x, c.z).name}`;
    else if (canBoard(c, state.boat)) state.prompt = 'E — Board the skiff ⛵';
  }
  state.objective = objective(state.quest);
  audio.ambience(state.rain, state.aboard ? Math.abs(state.boat.speed) / 78 : c.speed / 46);
  audio.music(state.phase > 0.82 || state.phase < 0.22 ? 1 : 0);
}

function alignCamera(heading, dt, rate) {
  let diff = heading - state.camYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  state.camYaw += diff * Math.min(1, rate * dt);
}

function handleScreens() {
  if (state.screen === 'title') {
    state.time += STEP;
    state.camYaw += STEP * 0.05; // slow pan over the harbour
    if (input.hit('enter', ' ') || input.clicked) {
      state.screen = 'play';
      audio.start();
      toast('📦 Find Maren at Port Lumen — follow the gold beacon');
    }
    return true;
  }
  if (state.screen === 'map') {
    if (input.hit('m', 'escape', 'enter')) state.screen = 'play';
    return true;
  }
  if (state.screen === 'help') {
    if (input.hit('h', 'escape', 'enter')) state.screen = 'play';
    return true;
  }
  if (state.screen === 'victory') {
    if (input.hit('enter')) state.screen = 'play';
    if (input.hit('r')) { state = createState(); state.screen = 'play'; }
    return true;
  }
  // play
  if (input.hit('m')) { state.screen = 'map'; return true; }
  if (input.hit('h', 'escape')) { state.screen = 'help'; return true; }
  if (input.hit('f')) { audio.setMuted(!audio.muted); toast(audio.muted ? '🔇 Sound off' : '🔊 Sound on'); }
  if (state.dialogue) {
    if (input.hit('e', 'enter', ' ')) {
      state.dialogue = null;
      if (state.quest.phase === 'done' && state.completionSeconds !== null) state.screen = 'victory';
    }
    state.time += STEP;
    return true;
  }
  if (input.hit('e', 'enter')) interact();
  return false;
}

function draw() {
  state.objective = objective(state.quest);
  const { cam } = drawScene(ctx, state, W, H);
  if (state.screen !== 'map' && state.screen !== 'title') {
    drawLabels(ctx, cam, state, W, H);
    drawHUD(ctx, state, W, H);
    drawDialogue(ctx, state, W, H);
  }
  if (state.screen === 'title') drawTitle(ctx, state, W, H);
  if (state.screen === 'map') drawFullMap(ctx, state, W, H);
  if (state.screen === 'help') drawHelp(ctx, W, H);
  if (state.screen === 'victory') drawVictory(ctx, state, W, H);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W; canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

if (shot) {
  // Screenshot scenes: one exact frame, no loop, no randomness.
  draw();
  document.title = `Lantern Vale — shot ${shot}`;
} else {
  let last = performance.now(), acc = 0;
  const frame = (now) => {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    const frozen = handleScreens();
    while (acc >= STEP) {
      if (!frozen) update(STEP);
      acc -= STEP;
    }
    draw();
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
