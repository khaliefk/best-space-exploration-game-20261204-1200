// Discovery: what happens when the ship reaches a site. Each site offers
// real choices with costs, and the good finds change the route: deep scans
// expose hidden sites, the derelict chart names three more, fragments open
// the Exit Gate.
import { UPGRADES, upgradeCost, FRAGMENTS_NEEDED, CHART_NEEDED } from './config.js';
import { chartedCount } from './world.js';
import { clamp } from './random.js';

const FLAVOR = {
  rocky: 'Cratered plains, old river beds, and seams of workable ore.',
  gas: 'Banded storms the size of continents. The scoops love it here.',
  ice: 'A frozen ocean under cracked shell ice. Clean volatiles, plenty of them.',
  jungle: 'Canopy from pole to pole. The air itself is worth bottling.',
  lava: 'Rivers of light on black glass. Rich, and it bites.',
  station: 'Docking arms, a fuel farm, and a workshop that takes scrap.',
  derelict: 'A survey ship that never filed its chart. Its lockers are still shut.',
  pulsar: 'A lighthouse with teeth. The beams sweep on a steady beat.',
  blackhole: 'Light bends around it. So will you, if you plan the pass.',
  nebula: 'Gas and dust thick enough to hide a fleet. Or a fortune.',
  asteroid: 'Tumbled rock, some of it worth more than the ship.',
  comet: 'A dirty snowball on a long ellipse. Catch it and it pays.',
  gate: 'The way out of the Hollow Deep. It wants proof you charted it.',
};

export function siteFlavor(site) {
  return FLAVOR[site.kind] || '';
}

// Pulsar beams sweep with period PI/0.9 seconds; the cache is safe to touch
// while the beam points away from the ship's approach side.
export function pulsarSafe(site, t) {
  const phase = (t * 0.9 + site.phase) % (Math.PI * 2);
  return phase > 1.1 && phase < 4.4;
}

// Choices for the discovery card. Each returns {label, hint, enabled}.
export function choicesFor(site, ship, t) {
  const v = site.value;
  const fuelGain = Math.round(26 * v);
  const scrapGain = Math.round(22 * v);
  switch (site.kind) {
    case 'station':
      return [
        { id: 'refuel', label: 'Refuel', hint: 'Fill the tank, 1 scrap per 4 fuel', enabled: ship.scrap > 0 && ship.fuel < ship.fuelMax },
        { id: 'repair', label: 'Repair hull', hint: 'Patch the hull, 1 scrap per 3 hull', enabled: ship.scrap > 0 && ship.hull < ship.hullMax },
        { id: 'upgrades', label: 'Workshop', hint: 'Tank, engine, scanner, plating', enabled: true },
      ];
    case 'derelict':
      return [
        { id: 'salvage', label: 'Salvage the wreck', hint: '+' + Math.round(34 * v) + ' scrap' + (site.hasFragment && !site.fragmentTaken ? ', and something older' : ''), enabled: site.charges.scrap > 0 },
        { id: 'chart', label: 'Download its chart', hint: 'Names 3 uncharted sites', enabled: site.charges.scan > 0 },
        { id: 'siphon', label: 'Siphon its tanks', hint: '+' + fuelGain + ' fuel', enabled: site.charges.fuel > 0 },
      ];
    case 'pulsar': {
      const safe = pulsarSafe(site, t);
      return [
        { id: 'cells', label: 'Collect charged cells', hint: (safe ? 'Beam is away: ' : 'Beam is near: ') + '+' + fuelGain + ' fuel' + (safe ? '' : ', hull risk'), enabled: site.charges.fuel > 0 },
        { id: 'listen', label: 'Listen to the pulse', hint: 'Chart this site, +data', enabled: site.charges.scan > 0 },
        { id: 'cache', label: 'Open the cache', hint: site.hasFragment && !site.fragmentTaken ? 'A fragment hums inside' : 'Already emptied', enabled: site.hasFragment && !site.fragmentTaken },
      ];
    }
    case 'blackhole':
      return [
        { id: 'slingshot', label: 'Ride the slingshot', hint: 'Big speed, +data, small hull risk', enabled: true },
        { id: 'exotic', label: 'Skim exotic matter', hint: '+' + Math.round(40 * v) + ' scrap, hull risk', enabled: site.charges.scrap > 0 },
        { id: 'observe', label: 'Observe the disk', hint: 'Chart this site, +data', enabled: site.charges.scan > 0 },
      ];
    case 'nebula':
      return [
        { id: 'scoop', label: 'Scoop nebula gas', hint: '+' + fuelGain + ' fuel', enabled: site.charges.fuel > 0 },
        { id: 'deep', label: 'Deep scan the murk', hint: 'May expose a hidden site', enabled: site.charges.scan > 0 },
        { id: 'drift', label: 'Drift and chart', hint: 'Chart this site, +data', enabled: !site.charted },
      ];
    case 'asteroid':
      return [
        { id: 'mine', label: 'Mine the rich rocks', hint: '+' + scrapGain + ' scrap, watch the drift', enabled: site.charges.scrap > 0 },
        { id: 'ice', label: 'Crack ice pockets', hint: '+' + fuelGain + ' fuel', enabled: site.charges.fuel > 0 },
        { id: 'survey', label: 'Survey the field', hint: 'Chart this site, +data', enabled: site.charges.scan > 0 },
      ];
    case 'comet':
      return [
        { id: 'intercept', label: 'Ride the tail', hint: '+' + fuelGain + ' fuel' + (site.hasFragment && !site.fragmentTaken ? ', fragment in the ice' : ''), enabled: site.charges.fuel > 0 },
        { id: 'core', label: 'Sample the core', hint: '+' + scrapGain + ' scrap, +data', enabled: site.charges.scrap > 0 },
        { id: 'track', label: 'Track its orbit', hint: 'Chart this site, +data', enabled: site.charges.scan > 0 },
      ];
    case 'gate':
      return [
        { id: 'enter', label: 'Enter the gate', hint: gateHint(ship), enabled: true },
        { id: 'inspect', label: 'Inspect the gate', hint: 'Read its requirements', enabled: true },
        { id: 'leave', label: 'Leave it for now', hint: 'Close this card', enabled: true },
      ];
    default: {
      // Planets: rocky, gas, ice, jungle, lava.
      const risky = site.kind === 'lava';
      return [
        { id: 'harvest', label: 'Harvest fuel', hint: '+' + fuelGain + ' fuel', enabled: site.charges.fuel > 0 },
        { id: 'extract', label: 'Extract scrap', hint: '+' + scrapGain + ' scrap' + (risky ? ', heat damage risk' : ''), enabled: site.charges.scrap > 0 },
        { id: 'deep', label: 'Deep scan', hint: 'Chart it, +data, may expose a hidden site' + (risky ? ', heat risk' : ''), enabled: site.charges.scan > 0 },
      ];
    }
  }
}

export function gateHint(ship) {
  return ship.fragments >= FRAGMENTS_NEEDED
    ? 'Fragments complete. The gate will open.'
    : 'Needs ' + FRAGMENTS_NEEDED + ' fragments. You carry ' + ship.fragments + '.';
}

export function gateReady(ship, world) {
  return ship.fragments >= FRAGMENTS_NEEDED && chartedCount(world) >= CHART_NEEDED;
}

// Applies a card choice. Returns {lines: [log text...], kind} for the survey
// log, and mutates ship/site/world. kind: 'info' | 'good' | 'bad' | 'fragment' | 'win'
export function applyChoice(choiceId, site, ship, world, rng, t) {
  const lines = [];
  let kind = 'info';
  const v = site.value;
  const gainFuel = (n) => { ship.fuel = clamp(ship.fuel + n, 0, ship.fuelMax); };
  const gainScrap = (n) => { ship.scrap += n; };
  const hurt = (n) => { ship.hull = clamp(ship.hull - n, 0, ship.hullMax); ship.hurtFlash = 0.4; };
  const takeFragment = () => {
    if (site.hasFragment && !site.fragmentTaken) {
      site.fragmentTaken = true;
      ship.fragments += 1;
      lines.push('Artifact fragment recovered (' + ship.fragments + '/' + FRAGMENTS_NEEDED + ').');
      kind = 'fragment';
    }
  };
  const chartIt = () => {
    if (!site.charted) {
      site.charted = true;
      lines.push(site.name + ' charted. Survey now ' + chartedCount(world) + ' sites.');
    }
  };
  const revealHidden = () => {
    const hidden = world.sites.find((s) => s.hidden && !s.detected);
    if (hidden) {
      hidden.hidden = false;
      hidden.detected = true;
      lines.push('Deep scan exposed a hidden site: ' + hidden.name + '.');
      return true;
    }
    return false;
  };

  switch (choiceId) {
    case 'refuel': {
      const want = ship.fuelMax - ship.fuel;
      const afford = ship.scrap * 4;
      const got = Math.min(want, afford);
      ship.scrap -= Math.ceil(got / 4);
      gainFuel(got);
      lines.push('Refuelled at ' + site.name + ': +' + Math.round(got) + ' fuel.');
      kind = 'good';
      break;
    }
    case 'repair': {
      const want = ship.hullMax - ship.hull;
      const afford = ship.scrap * 3;
      const got = Math.min(want, afford);
      ship.scrap -= Math.ceil(got / 3);
      ship.hull = clamp(ship.hull + got, 0, ship.hullMax);
      lines.push('Hull patched at ' + site.name + ': +' + Math.round(got) + ' hull.');
      kind = 'good';
      break;
    }
    case 'salvage':
      site.charges.scrap -= 1;
      gainScrap(Math.round(34 * v));
      lines.push('Salvaged the derelict ' + site.name + ': +' + Math.round(34 * v) + ' scrap.');
      takeFragment();
      chartIt();
      kind = kind === 'fragment' ? kind : 'good';
      break;
    case 'chart': {
      site.charges.scan -= 1;
      const unknown = world.sites.filter((s) => !s.detected && s.kind !== 'gate').slice(0, 3);
      for (const s of unknown) { s.hidden = false; s.detected = true; }
      lines.push(unknown.length
        ? 'Derelict chart named ' + unknown.length + ' sites: ' + unknown.map((s) => s.name).join(', ') + '.'
        : 'The derelict chart had nothing new.');
      chartIt();
      kind = 'good';
      break;
    }
    case 'siphon':
    case 'harvest':
    case 'scoop':
    case 'ice':
      site.charges.fuel -= 1;
      gainFuel(Math.round(26 * v));
      lines.push('Harvested fuel at ' + site.name + ': +' + Math.round(26 * v) + ' fuel.');
      if (site.kind === 'ice') takeFragment();
      chartIt();
      kind = kind === 'fragment' ? kind : 'good';
      break;
    case 'extract':
    case 'mine':
      site.charges.scrap -= 1;
      gainScrap(Math.round(22 * v));
      lines.push('Extracted scrap at ' + site.name + ': +' + Math.round(22 * v) + ' scrap.');
      if (site.kind === 'lava' && rng() < 0.45) {
        hurt(7);
        lines.push('Heat bloom scorched the hull: -7 hull.');
        kind = 'bad';
      } else kind = 'good';
      if (site.kind === 'lava') takeFragment();
      chartIt();
      break;
    case 'deep': {
      site.charges.scan -= 1;
      chartIt();
      if (!revealHidden()) lines.push('Deep scan of ' + site.name + ' complete. Nothing hidden nearby.');
      if (site.kind === 'lava' && rng() < 0.35) {
        hurt(5);
        lines.push('Radiation spike: -5 hull.');
        kind = 'bad';
      } else kind = 'good';
      takeFragment();
      break;
    }
    case 'cells': {
      site.charges.fuel -= 1;
      gainFuel(Math.round(26 * v));
      lines.push('Collected charged cells at ' + site.name + ': +' + Math.round(26 * v) + ' fuel.');
      if (!pulsarSafe(site, t)) {
        hurt(10);
        lines.push('The beam clipped the ship: -10 hull.');
        kind = 'bad';
      } else kind = 'good';
      chartIt();
      break;
    }
    case 'listen':
    case 'observe':
    case 'survey':
    case 'track':
      site.charges.scan -= 1;
      chartIt();
      lines.push('Surveyed ' + site.name + '. Data banked.');
      kind = 'good';
      break;
    case 'cache':
      takeFragment();
      chartIt();
      lines.push('The pulsar cache opened.');
      break;
    case 'slingshot': {
      const sp = Math.hypot(ship.vx, ship.vy) || 1;
      const boost = 340;
      ship.vx += (ship.vx / sp) * boost;
      ship.vy += (ship.vy / sp) * boost;
      if (rng() < 0.3) {
        hurt(6);
        lines.push('Slingshot at ' + site.name + ': huge speed, -6 hull from tidal stress.');
        kind = 'bad';
      } else {
        lines.push('Slingshot at ' + site.name + ': the ship is flying now.');
        kind = 'good';
      }
      chartIt();
      break;
    }
    case 'exotic':
      site.charges.scrap -= 1;
      gainScrap(Math.round(40 * v));
      lines.push('Skimmed exotic matter at ' + site.name + ': +' + Math.round(40 * v) + ' scrap.');
      if (rng() < 0.4) {
        hurt(8);
        lines.push('The disk fought back: -8 hull.');
        kind = 'bad';
      } else kind = 'good';
      chartIt();
      break;
    case 'drift':
      chartIt();
      lines.push('Drifted through ' + site.name + ' and charted it.');
      kind = 'good';
      break;
    case 'intercept':
      site.charges.fuel -= 1;
      gainFuel(Math.round(26 * v));
      lines.push('Rode the comet tail at ' + site.name + ': +' + Math.round(26 * v) + ' fuel.');
      takeFragment();
      chartIt();
      kind = kind === 'fragment' ? kind : 'good';
      break;
    case 'core':
      site.charges.scrap -= 1;
      gainScrap(Math.round(22 * v));
      lines.push('Sampled the comet core: +' + Math.round(22 * v) + ' scrap.');
      chartIt();
      kind = 'good';
      break;
    case 'enter':
      if (gateReady(ship, world)) {
        lines.push('The Exit Gate opened. Chart complete.');
        kind = 'win';
      } else if (ship.fragments < FRAGMENTS_NEEDED) {
        lines.push('The gate stays dark. It wants ' + FRAGMENTS_NEEDED + ' fragments; you carry ' + ship.fragments + '.');
        kind = 'bad';
      } else {
        lines.push('The gate wants a fuller chart: ' + chartedCount(world) + '/' + CHART_NEEDED + ' sites charted.');
        kind = 'bad';
      }
      break;
    case 'inspect':
      lines.push('Gate inscription: five fragments, ' + CHART_NEEDED + ' charted sites, then passage.');
      break;
    case 'leave':
      break;
    default:
      break;
  }
  site.visited = true;
  site.detected = true;
  return { lines, kind };
}

export function applyUpgrade(upgradeId, ship) {
  const def = UPGRADES.find((u) => u.id === upgradeId);
  if (!def) return null;
  const level = ship.upgrades[upgradeId];
  const cost = upgradeCost(level, def.base);
  if (ship.scrap < cost) return null;
  ship.scrap -= cost;
  ship.upgrades[upgradeId] += 1;
  if (upgradeId === 'tank') {
    ship.fuelMax += 40;
    ship.fuel += 20;
  }
  if (upgradeId === 'plating') {
    ship.hullMax += 30;
    ship.hull = clamp(ship.hull + 30, 0, ship.hullMax);
  }
  return { name: def.name, level: ship.upgrades[upgradeId], cost };
}

export function finalScore(ship, world, timeLeft, won) {
  const charted = chartedCount(world);
  let score = charted * 60 + ship.fragments * 250 + ship.scrap * 2 + Math.round(ship.hull) + Math.round(ship.fuel);
  if (won) score += 1000 + Math.round(timeLeft) * 5;
  return score;
}
