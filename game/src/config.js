// Lantern Vale — every tuning number, landmark and delivery in one place.
// World units are metres. X runs east, Z runs south, Y is up. The vale is
// 3.6 km by 2.6 km of flooded hills ringed by mountains; the water sits at
// WATER_Y and anything lower is lake, bay or river.

export const WORLD = { minX: -1800, maxX: 1800, minZ: -1300, maxZ: 1300 };
export const WATER_Y = 0.6;
export const STEP = 1 / 60;
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const PLAYER = {
  walkSpeed: 26,        // m/s — brisk, the vale is big
  sprintSpeed: 46,
  swimSpeed: 13,
  accel: 90,            // m/s^2 toward the wanted velocity: weight, not teleport
  friction: 4.2,        // exponential damp when no key is held
  turnRate: 9,          // rad/s the body swings toward travel direction
  jumpSpeed: 17,
  gravity: 46,
  staminaMax: 100,
  staminaDrain: 26,     // per second sprinting
  staminaRegen: 20,
  height: 7.2,          // courier is tall on purpose: readable at thumbnail size
};

export const BOAT = {
  maxSpeed: 78,         // far faster than feet across the lakes
  reverseSpeed: 18,
  accel: 26,
  drag: 0.55,
  turnRate: 0.85,       // rad/s at full way; sluggish at rest, like a real skiff
  oilMax: 100,
  oilDrain: 1.15,       // lantern oil per second under sail
  shallowSpeed: 16,     // grounding drag in the shallows: route choice matters
};

export const CAMERA = { distance: 58, height: 27, pitch: 0.30, fov: 920, follow: 5.5 };

// Six named landmarks. `plateau` is the ground height the terrain blends to
// around each one, so every landmark stands on dry, walkable ground (or its
// own island) and reads on the horizon from across the vale.
export const LANDMARKS = [
  { id: 'port',     name: 'Port Lumen',            x: -1250, z: 780,  plateau: 9,  icon: '⚓', color: '#ffb84d' },
  { id: 'windmill', name: 'Windmill of Three Sails', x: -720, z: -80, plateau: 22, icon: '✦', color: '#f2e3c6' },
  { id: 'bell',     name: 'Sunken Bell Tower',     x: 60,   z: 540,  plateau: 7,  icon: '🔔', color: '#c9d6e8' },
  { id: 'arch',     name: 'Arch of Tides',         x: 780,  z: 170,  plateau: 6,  icon: '🌊', color: '#7fd4c1' },
  { id: 'spire',    name: 'Crystal Spire',         x: 1180, z: -620, plateau: 30, icon: '◆', color: '#b79cff' },
  { id: 'lighthouse', name: 'Ember Lighthouse',    x: 1380, z: -980, plateau: 26, icon: '🗼', color: '#ff7a59' },
  { id: 'skyroot',  name: 'The Skyroot',           x: -1380, z: -840, plateau: 24, icon: '🌳', color: '#8fe388' },
];

// The Lantern Road: a causeway of packed earth and lantern posts linking the
// landmarks in delivery order. It is drawn on the terrain, on the minimap and
// on the full map from this one polyline, so the map always matches the world.
export const ROUTE = [
  [-1250, 780], [-1080, 560], [-920, 300], [-800, 90], [-720, -80],
  [-520, 120], [-300, 330], [-90, 470], [60, 540],
  [300, 470], [540, 330], [780, 170],
  [900, -90], [1030, -360], [1180, -620],
  [1290, -800], [1380, -980],
];

// A footpath branch to the Skyroot, for the detour-minded.
export const BRANCH = [[-720, -80], [-950, -360], [-1180, -620], [-1380, -840]];

// The delivery chain. Each leg: pick the parcel up at `from`, carry it to
// `to`, get paid in coin and lantern oil. The last leg lights the lighthouse.
export const DELIVERIES = [
  { from: 'port', to: 'windmill', parcel: 'a sack of star-milled flour',
    giver: 'Maren the harbourmaster', receiver: 'Old Tovin, the miller',
    ask: 'Tovin has been out of flour since the flood took the low road. Take the Lantern Road north — or sail the bay and cut across the marsh, if your boots are brave.',
    thanks: 'Star-milled! The sails will sing tonight. Take this oil, courier — the lake crossing is thirsty work.' },
  { from: 'windmill', to: 'bell', parcel: 'a bronze clapper wrapped in oilcloth',
    giver: 'Old Tovin, the miller', receiver: 'Sister Wren at the bell tower',
    ask: 'The bell lost its voice when the water rose. Carry its clapper east, past the marsh. Mind the shallows — a grounded skiff is a slow skiff.',
    thanks: 'Listen… there it is. The vale can hear itself again. Coin for you, and oil for your lantern.' },
  { from: 'bell', to: 'arch', parcel: 'a tide-chart in a brass tube',
    giver: 'Sister Wren', receiver: 'Captain Ilo under the Arch',
    ask: 'Ilo charts the tides from the Arch of Tides. The causeway floods at the narrows — the skiff is faster, if you keep to deep water.',
    thanks: 'A chart that agrees with the water! Rare cargo. Here — coin, oil, and my thanks.' },
  { from: 'arch', to: 'spire', parcel: 'a crate of uncut dawn-crystal',
    giver: 'Captain Ilo', receiver: 'The crystal-keeper, Pell',
    ask: 'North-east now, up into the pine hills. The road climbs; your legs will feel it. Glowmotes grow along the detours, if you wander.',
    thanks: 'Dawn-crystal, still warm from the tide. The spire will glow for a month. Paid in full, courier.' },
  { from: 'spire', to: 'lighthouse', parcel: 'the Ember Heart, a coal that never cools',
    giver: 'Pell the crystal-keeper', receiver: 'Keeper Sable at the Ember Lighthouse',
    ask: 'Last leg, courier. The lighthouse has been dark since the flood. Carry the Ember Heart north and light it — the whole vale is watching.',
    thanks: 'There. Look at that light. Every boat on every lake just found its way home. You did that.' },
];

export const REWARDS = { coin: 40, oil: 45, moteCoin: 5, shrineCoin: 60 };

// Hidden shrines off the road: detours that pay.
export const SHRINES = [
  { name: 'Shrine of the First Rain', x: -420, z: -760 },
  { name: 'Shrine of Lost Oars', x: 420, z: -240 },
  { name: 'Shrine of the Low Sun', x: 1500, z: 420 },
];

export const DAY_LENGTH = 360; // seconds for a full day/night cycle
