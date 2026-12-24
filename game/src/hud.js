// Everything drawn over the 3D view: quest tracker, compass, minimap, the
// full map (M), dialogue, title / pause / help / victory screens. The map
// and minimap are painted from the same heightfield and route polyline as
// the 3D world, so they cannot disagree with what you see.
import { WORLD, LANDMARKS, ROUTE, BRANCH, SHRINES, FONT, DELIVERIES } from './config.js';
import { biomeAt, BIOME_COLORS } from './world.js';
import { objective as questObjective } from './quests.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** World (x, z) to a point inside a map rectangle. North (-Z) is up. */
export function mapXY(x, z, rect) {
  return [rect.x + ((x - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * rect.w,
          rect.y + ((z - WORLD.minZ) / (WORLD.maxZ - WORLD.minZ)) * rect.h];
}

let terrainCache = null;
/** Pre-rendered biome map of the whole vale, painted once. */
export function terrainImage() {
  if (terrainCache) return terrainCache;
  const c = document.createElement('canvas');
  c.width = 450; c.height = 325;
  const g = c.getContext('2d');
  const cell = 4;
  for (let px = 0; px < c.width; px += cell) {
    for (let py = 0; py < c.height; py += cell) {
      const x = WORLD.minX + (px / c.width) * (WORLD.maxX - WORLD.minX);
      const z = WORLD.minZ + (py / c.height) * (WORLD.maxZ - WORLD.minZ);
      g.fillStyle = BIOME_COLORS[biomeAt(x, z)];
      g.fillRect(px, py, cell, cell);
    }
  }
  terrainCache = c;
  return c;
}

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(13,22,30,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.35)';
  ctx.lineWidth = 1.5; ctx.stroke();
}

function drawRoute(ctx, rect, route, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  route.forEach(([x, z], i) => {
    const [mx, my] = mapXY(x, z, rect);
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.stroke();
}

function drawMapContents(ctx, state, rect, detailed) {
  ctx.save();
  ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12); ctx.clip();
  ctx.drawImage(terrainImage(), rect.x, rect.y, rect.w, rect.h);
  drawRoute(ctx, rect, BRANCH, detailed ? 5 : 2.5, 'rgba(255,247,230,0.75)');
  drawRoute(ctx, rect, ROUTE, detailed ? 9 : 4.5, 'rgba(90,60,20,0.55)');
  drawRoute(ctx, rect, ROUTE, detailed ? 5.5 : 2.8, '#ffd166');
  // Glowmotes still out there.
  ctx.fillStyle = '#ffe27a';
  for (const m of state.motes) {
    if (m.taken) continue;
    const [mx, my] = mapXY(m.x, m.z, rect);
    ctx.beginPath(); ctx.arc(mx, my, detailed ? 3.4 : 2, 0, 7); ctx.fill();
  }
  for (const s of SHRINES) {
    const [mx, my] = mapXY(s.x, s.z, rect);
    ctx.fillStyle = state.quest.shrinesFound.includes(s.name) ? '#ffd166' : 'rgba(255,255,255,0.85)';
    ctx.font = `800 ${detailed ? 19 : 12}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('?', mx, my + (detailed ? 7 : 4));
  }
  // Landmarks: icon disc + (on the full map) name.
  for (const lm of LANDMARKS) {
    const [mx, my] = mapXY(lm.x, lm.z, rect);
    ctx.fillStyle = 'rgba(13,22,30,0.82)';
    ctx.beginPath(); ctx.arc(mx, my, detailed ? 17 : 10, 0, 7); ctx.fill();
    ctx.strokeStyle = lm.color; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = `${detailed ? 18 : 11}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(lm.icon, mx, my + (detailed ? 6.5 : 4));
    if (detailed) {
      ctx.font = `800 17px ${FONT}`;
      const tw = ctx.measureText(lm.name).width;
      ctx.fillStyle = 'rgba(13,22,30,0.72)';
      ctx.beginPath(); ctx.roundRect(mx - tw / 2 - 8, my + 20, tw + 16, 25, 7); ctx.fill();
      ctx.fillStyle = '#fff7e6';
      ctx.fillText(lm.name, mx, my + 38);
    }
  }
  // Objective ring.
  const obj = questObjective(state.quest);
  if (obj) {
    const [mx, my] = mapXY(obj.x, obj.z, rect);
    const pulse = 1 + 0.18 * Math.sin(state.time * 4);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = detailed ? 4 : 2.5;
    ctx.beginPath(); ctx.arc(mx, my, (detailed ? 30 : 17) * pulse, 0, 7); ctx.stroke();
  }
  // The courier (or her skiff) as a heading arrow.
  const focus = state.aboard ? state.boat : state.courier;
  const heading = state.aboard ? state.boat.heading : state.courier.heading;
  const [px, py] = mapXY(focus.x, focus.z, rect);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(Math.atan2(Math.sin(heading), -Math.cos(heading)));
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  const s = detailed ? 15 : 9;
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.68, s * 0.8); ctx.lineTo(0, s * 0.38); ctx.lineTo(-s * 0.68, s * 0.8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12); ctx.stroke();
}

export function drawFullMap(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(8,14,20,0.78)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff7e6';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText('🗺️  Map of Lantern Vale', w / 2, 58);
  ctx.font = `600 19px ${FONT}`;
  ctx.fillStyle = '#ffd166';
  ctx.fillText('The gold line is the Lantern Road · dark blue is deep water, the fast sailing line · ? are shrines', w / 2, 90);
  const rect = { x: w / 2 - 470, y: 112, w: 940, h: 560 };
  drawMapContents(ctx, state, rect, true);
  // Compass rose + scale + close hint.
  ctx.fillStyle = 'rgba(13,22,30,0.8)';
  ctx.beginPath(); ctx.roundRect(rect.x + rect.w - 72, rect.y + 12, 58, 34, 9); ctx.fill();
  ctx.fillStyle = '#fff7e6';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText('N ↑', rect.x + rect.w - 43, rect.y + 37);
  ctx.font = `600 17px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('Vale: 3.6 km × 2.6 km', rect.x + 6, rect.y + rect.h + 34);
  ctx.textAlign = 'right';
  ctx.fillText('M / Esc — close map', rect.x + rect.w - 6, rect.y + rect.h + 34);
}

function drawCompass(ctx, state, w) {
  const cw = 430, x = w / 2 - cw / 2, y = 16;
  panel(ctx, x, y, cw, 44, 0.5);
  const dirs = [['N', Math.PI], ['NE', Math.PI * 0.75], ['E', Math.PI / 2], ['SE', Math.PI * 0.25],
    ['S', 0], ['SW', -Math.PI * 0.25], ['W', -Math.PI / 2], ['NW', -Math.PI * 0.75]];
  ctx.textAlign = 'center';
  for (const [label, bearing] of dirs) {
    let diff = bearing - state.camYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 1.15) continue;
    const px = w / 2 - diff * (cw / 2.3);
    ctx.font = `800 ${label.length === 1 ? 21 : 15}px ${FONT}`;
    ctx.fillStyle = label === 'N' ? '#ff7a59' : '#fff7e6';
    ctx.fillText(label, px, y + 30);
  }
  // Landmark ticks on the compass: landmarks pull you forward.
  const focus = state.aboard ? state.boat : state.courier;
  for (const lm of LANDMARKS) {
    const bearing = Math.atan2(lm.x - focus.x, lm.z - focus.z);
    let diff = bearing - state.camYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 1.15) continue;
    const px = w / 2 - diff * (cw / 2.3);
    ctx.fillStyle = lm.color;
    ctx.beginPath();
    ctx.moveTo(px, y + 40); ctx.lineTo(px - 5, y + 32); ctx.lineTo(px + 5, y + 32);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(w / 2, y + 4); ctx.lineTo(w / 2 - 7, y + 14); ctx.lineTo(w / 2 + 7, y + 14);
  ctx.closePath(); ctx.fill();
}

export function drawHUD(ctx, state, w, h) {
  const q = state.quest;
  const obj = questObjective(q);
  const focus = state.aboard ? state.boat : state.courier;
  // Quest tracker, top-left.
  panel(ctx, 18, 16, 408, obj ? 118 : 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText(q.phase === 'done' ? '🏮 THE VALE IS LIT' : `📦 DELIVERY ${q.leg + 1} OF ${DELIVERIES.length}`, 36, 44);
  ctx.fillStyle = '#fff7e6';
  ctx.font = `700 20px ${FONT}`;
  if (obj) {
    const dist = Math.round(Math.hypot(obj.x - focus.x, obj.z - focus.z));
    wrapText(ctx, obj.label, 36, 72, 372, 24, 2);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = '#a8e6cf';
    ctx.fillText(`➤ ${dist} m · follow the gold beacon`, 36, 122);
  } else {
    ctx.fillText('Free roam — the lighthouse burns.', 36, 74);
    ctx.font = `600 17px ${FONT}`; ctx.fillStyle = '#a8e6cf';
    ctx.fillText('Hunt the last glowmotes and shrines.', 36, 100);
  }
  drawCompass(ctx, state, w);
  // Minimap, top-right: the whole vale, always.
  const rect = { x: w - 282, y: 16, w: 264, h: 191 };
  drawMapContents(ctx, state, rect, false);
  ctx.textAlign = 'right';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = 'rgba(255,247,230,0.92)';
  ctx.fillText('M — full map', w - 24, rect.y + rect.h + 22);

  // Bottom-left: stamina / oil + purse.
  panel(ctx, 18, h - 104, 330, 86, 0.55);
  const bar = (label, frac, color, yy) => {
    ctx.textAlign = 'left';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = '#fff7e6';
    ctx.fillText(label, 36, yy + 5);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.roundRect(142, yy - 8, 172, 15, 7); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(142, yy - 8, 172 * clamp(frac, 0, 1), 15, 7); ctx.fill();
  };
  if (state.aboard) {
    bar('🔥 Oil', state.boat.oil / 100, '#ffb84d', h - 72);
    ctx.font = `700 16px ${FONT}`; ctx.fillStyle = '#a8e6cf'; ctx.textAlign = 'left';
    ctx.fillText(`⛵ ${Math.abs(state.boat.speed).toFixed(0)} m/s${state.boat.grounded ? ' · AGROUND — S to back off' : ''}`, 36, h - 36);
  } else {
    bar('⚡ Stamina', state.courier.stamina / 100, '#7fe388', h - 72);
    ctx.font = `700 16px ${FONT}`; ctx.fillStyle = '#a8e6cf'; ctx.textAlign = 'left';
    ctx.fillText(state.courier.swimming ? '🏊 Swimming — the skiff is faster' : '🏃 Shift sprint · Space jump', 36, h - 36);
  }
  ctx.textAlign = 'right';
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = '#fff7e6';
  ctx.fillText(`🪙 ${q.coin}   ✨ ${q.motes}/24   ✦ ${q.shrinesFound.length}/3`, w - 24, h - 26);

  // Context prompt.
  if (state.prompt) {
    ctx.font = `800 21px ${FONT}`;
    const tw = ctx.measureText(state.prompt).width;
    panel(ctx, w / 2 - tw / 2 - 22, h - 92, tw + 44, 48, 0.72);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(state.prompt, w / 2, h - 60);
  }
  // Toast.
  if (state.toast && state.time < state.toast.until) {
    ctx.font = `800 24px ${FONT}`;
    const tw = ctx.measureText(state.toast.text).width;
    panel(ctx, w / 2 - tw / 2 - 24, 78, tw + 48, 52, 0.75);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(state.toast.text, w / 2, 112);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawDialogue(ctx, state, w, h) {
  const d = state.dialogue;
  if (!d) return;
  panel(ctx, w / 2 - 430, h - 208, 860, 132, 0.85);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(d.speaker, w / 2 - 396, h - 168);
  ctx.fillStyle = '#fff7e6';
  ctx.font = `600 20px ${FONT}`;
  wrapText(ctx, d.text, w / 2 - 396, h - 136, 792, 27, 3);
  ctx.textAlign = 'right';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = '#a8e6cf';
  ctx.fillText('E / Enter — continue', w / 2 + 396, h - 92);
}

const CONTROLS = [
  ['W A S D', 'Move / sail'], ['Shift', 'Sprint (stamina)'], ['Space', 'Jump'],
  ['E', 'Talk · collect · board / leave skiff'], ['Mouse drag / ← →', 'Look around'],
  ['Wheel', 'Camera distance'], ['M', 'Full map'], ['H / Esc', 'Help / pause'],
];

export function drawTitle(ctx, state, w, h) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(10,18,34,0.30)');
  grad.addColorStop(0.62, 'rgba(10,18,34,0.55)');
  grad.addColorStop(1, 'rgba(10,18,34,0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText('🏮  A COURIER OF THE FLOODED VALE  🏮', w / 2, 118);
  ctx.fillStyle = '#fff7e6';
  ctx.font = `900 104px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  ctx.fillText('LANTERN VALE', w / 2, 224);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.font = `600 24px ${FONT}`;
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText('Carry five parcels across a drowned valley — on foot, by skiff, by lantern light —', w / 2, 272);
  ctx.fillText('and relight the Ember Lighthouse.', w / 2, 304);
  const chips = ['🗺️ 3.6 km open vale', '⛵ Sail the lakes', '📦 5 deliveries', '✨ 24 glowmotes', '🌗 Day, night & rain'];
  ctx.font = `700 18px ${FONT}`;
  let total = 0;
  const widths = chips.map((c) => ctx.measureText(c).width + 34);
  total = widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 12;
  let cx = w / 2 - total / 2;
  chips.forEach((chip, i) => {
    panel(ctx, cx, 338, widths[i], 42, 0.66);
    ctx.fillStyle = '#fff7e6';
    ctx.fillText(chip, cx + widths[i] / 2, 366);
    cx += widths[i] + 12;
  });
  panel(ctx, w / 2 - 330, 420, 660, 196, 0.72);
  ctx.font = `700 19px ${FONT}`;
  CONTROLS.slice(0, 6).forEach(([key, what], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = w / 2 - 300 + col * 330, y = 462 + row * 48;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(key, x, y);
    ctx.fillStyle = '#fff7e6';
    ctx.fillText(what, x + 138, y);
  });
  ctx.textAlign = 'center';
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 3);
  ctx.fillStyle = `rgba(255,209,102,${pulse})`;
  ctx.font = `900 32px ${FONT}`;
  ctx.fillText('▶  Press ENTER or click to start delivering', w / 2, 688);
}

export function drawHelp(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,14,20,0.72)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 380, 96, 760, 560, 0.9);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText('🏮 Lantern Vale — Help', w / 2, 158);
  ctx.fillStyle = '#fff7e6';
  ctx.font = `600 20px ${FONT}`;
  wrapText(ctx, 'You are the vale\'s lantern courier. Collect each parcel, carry it along the Lantern Road (or sail the deep water — it is faster), and deliver it. Five deliveries relight the Ember Lighthouse. Glowmotes and hidden shrines reward detours; lantern oil keeps the skiff under sail.', w / 2 - 330, 204, 660, 28, 4);
  ctx.font = `700 20px ${FONT}`;
  CONTROLS.forEach(([key, what], i) => {
    const y = 356 + i * 34;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(key, w / 2 - 24, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff7e6';
    ctx.fillText(what, w / 2 + 24, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a8e6cf';
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('H / Esc — back to the vale', w / 2, 632);
}

export function drawVictory(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 400, 150, 800, 430, 0.9);
  ctx.textAlign = 'center';
  ctx.font = `64px ${FONT}`;
  ctx.fillText('🗼', w / 2, 248);
  ctx.fillStyle = '#ffd166';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText('THE VALE IS LIT AGAIN', w / 2, 322);
  ctx.fillStyle = '#fff7e6';
  ctx.font = `600 23px ${FONT}`;
  const mins = state.completionSeconds !== null
    ? `${Math.floor(state.completionSeconds / 60)} min ${Math.round(state.completionSeconds % 60)} s` : '—';
  ctx.fillText(`5 deliveries in ${mins} · 🪙 ${state.quest.coin} coin`, w / 2, 372);
  ctx.fillText(`✨ ${state.quest.motes}/24 glowmotes · ✦ ${state.quest.shrinesFound.length}/3 shrines found`, w / 2, 410);
  ctx.fillStyle = '#a8e6cf';
  ctx.font = `700 21px ${FONT}`;
  ctx.fillText('Enter — keep roaming the vale      R — new courier run', w / 2, 492);
}
