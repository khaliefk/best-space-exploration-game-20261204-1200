// HOLLOW CHART tuning constants. One place for every number the game balances on.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LOG_W = 308; // right survey-log panel width
export const WORLD_W = 5600;
export const WORLD_H = 5600;

export const MISSION_SECONDS = 300; // reactor window: five minutes, tight enough that the route matters
export const FRAGMENTS_NEEDED = 5;
export const CHART_NEEDED = 8; // sites charted before the gate will open

export const SHIP = {
  thrust: 150, // px/s^2 at engine level 0
  boostMult: 2.25,
  damping: 0.14, // per second, low on purpose so drift reads clearly
  turnRate: 9, // how fast the nose swings to the thrust direction
  radius: 13,
};

export const ECONOMY = {
  startFuel: 100,
  startHull: 100,
  startScrap: 12,
  burnThrust: 1.65, // fuel per second while thrusting
  burnBoost: 5.6,
  scanCost: 2,
  scanRadius: 950,
  interactRange: 150, // extra px beyond a site's own radius
  emergencyScrap: 20, // scrap converted by the F key
  emergencyFuel: 16,
};

export const UPGRADES = [
  { id: 'tank', name: 'Tank', desc: '+40 fuel capacity', base: 30 },
  { id: 'engine', name: 'Engine', desc: '+18% thrust, gentler burn', base: 35 },
  { id: 'scanner', name: 'Scanner', desc: '+45% scan radius', base: 30 },
  { id: 'plating', name: 'Plating', desc: '+30 max hull, repair now', base: 35 },
];

export function upgradeCost(level, base) {
  return Math.round(base * (1 + level * 0.9));
}

// Site kinds the sector generator can place. valueScale grows with distance
// from the home beacon, so pushing outward pays better.
export const SITE_KINDS = {
  rocky: { label: 'Rocky planet', color: '#c98a5a' },
  gas: { label: 'Gas giant', color: '#7fb2e5' },
  ice: { label: 'Ice world', color: '#bfe8f2' },
  jungle: { label: 'Jungle world', color: '#6fce7e' },
  lava: { label: 'Lava world', color: '#ff7a3c' },
  station: { label: 'Station', color: '#ffd76a' },
  derelict: { label: 'Derelict', color: '#b8c4d4' },
  pulsar: { label: 'Pulsar', color: '#9be7ff' },
  blackhole: { label: 'Black hole', color: '#c9a7ff' },
  nebula: { label: 'Nebula', color: '#ff9ad5' },
  asteroid: { label: 'Asteroid field', color: '#d8c9a3' },
  comet: { label: 'Comet', color: '#aef3ff' },
  gate: { label: 'Exit Gate', color: '#8affc1' },
};

export const SITE_NAMES = [
  'Vesskar', 'Ondine Minor', 'Tallow', 'Mireth', 'Cinder Vale', 'Pale Harrow',
  'Sorn', 'Ithaca Drift', 'Bracken', 'Loom', 'Hesper', 'Tarnwick', 'Ostrov',
  'Fenlight', 'Copper Psalm', 'Vardo', 'Ninth Bell', 'Kestrel Deep', 'Amberfall',
  'Sable Reach', 'Wren', 'Gloam', 'Port Sorrow', 'Elowen', 'Mica',
];

export const FRAGMENT_SITES = ['derelict', 'lava', 'ice', 'pulsar', 'comet'];
