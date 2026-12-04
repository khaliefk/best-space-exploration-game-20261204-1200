// Sector generation: the Hollow Deep, a 5600x5600 chart of sites around the
// home beacon. Sites farther from home carry richer yields, so the map pays
// for going outward. Two sites start hidden and only a deep scan finds them.
import { WORLD_W, WORLD_H, SITE_NAMES } from './config.js';
import { makeRng, rngRange, rngInt, rngPick, dist } from './random.js';

const PLANET_KINDS = ['rocky', 'gas', 'ice', 'jungle', 'lava'];

function makeSite(rng, id, kind, x, y, namePool) {
  const homeDist = dist(x, y, WORLD_W / 2, WORLD_H / 2);
  const far = Math.min(1, homeDist / 2600); // 0 near home, 1 at the rim
  const radius = kind === 'gas' ? rngRange(rng, 90, 130)
    : kind === 'blackhole' ? 46
    : kind === 'pulsar' ? 30
    : kind === 'nebula' ? rngRange(rng, 180, 260)
    : kind === 'asteroid' ? rngRange(rng, 120, 170)
    : kind === 'station' ? 44
    : kind === 'gate' ? 70
    : rngRange(rng, 52, 84);
  return {
    id,
    kind,
    name: namePool.length ? namePool.splice(Math.floor(rng() * namePool.length), 1)[0] : 'Site ' + id,
    x, y,
    radius,
    far,
    value: 0.7 + far * 1.5, // yield multiplier, grows with distance
    detected: false, // seen by a scan pulse
    charted: false, // surveyed up close or worked
    hidden: false, // only a deep scan reveals it
    hasFragment: false,
    fragmentTaken: false,
    charges: { fuel: 2, scrap: 2, scan: 1 },
    seed: Math.floor(rng() * 1e9),
    phase: rng() * Math.PI * 2,
    // comet orbit
    orbitR: 0, orbitSpeed: 0, orbitCx: x, orbitCy: y,
    // asteroid rocks
    rocks: [],
    visited: false,
  };
}

export function buildWorld(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const names = [...SITE_NAMES];
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;
  const sites = [];
  let id = 0;

  const place = (kind, minD, maxD) => {
    for (let tries = 0; tries < 80; tries++) {
      const a = rng() * Math.PI * 2;
      const d = rngRange(rng, minD, maxD);
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      if (x < 320 || y < 320 || x > WORLD_W - 320 || y > WORLD_H - 320) continue;
      if (sites.some((s) => dist(x, y, s.x, s.y) < 620)) continue;
      const site = makeSite(rng, id++, kind, x, y, names);
      sites.push(site);
      return site;
    }
    return null;
  };

  // Home beacon: the station the run starts docked beside.
  const home = makeSite(rng, id++, 'station', cx, cy, names);
  home.name = 'Home Beacon';
  home.detected = true;
  home.charted = true;
  sites.push(home);

  // A friendly first ring so the opening minutes teach the loop.
  place('rocky', 700, 950);
  place('ice', 750, 1050);
  place('asteroid', 800, 1100);

  // The middle chart.
  place('gas', 1200, 1700);
  place('jungle', 1250, 1800);
  place('derelict', 1300, 1850);
  place('nebula', 1400, 1900);
  place('station', 1500, 2000);

  // The rim, where the money is.
  place('lava', 1950, 2500);
  place('pulsar', 2000, 2550);
  place('blackhole', 2050, 2600);
  place('gas', 2100, 2650);
  place('rocky', 2150, 2650);

  // The comet rides a wide ellipse across the sector.
  const comet = place('comet', 1600, 2000);
  if (comet) {
    comet.orbitCx = cx;
    comet.orbitCy = cy;
    comet.orbitR = dist(comet.x, comet.y, cx, cy);
    comet.orbitSpeed = 0.045;
  }

  // Two quiet sites a scan pulse cannot see. Deep scans and the derelict
  // chart give them away.
  const hiddenA = place('jungle', 1500, 2100);
  const hiddenB = place('ice', 1900, 2500);
  if (hiddenA) hiddenA.hidden = true;
  if (hiddenB) hiddenB.hidden = true;

  // The Exit Gate sits far out and stays dark until the fragments are in.
  const gate = place('gate', 2300, 2700) || makeSite(rng, id++, 'gate', cx + 2400, cy - 1800, names);
  gate.name = 'Exit Gate';
  if (!sites.includes(gate)) sites.push(gate);

  // Fragments: one each on the derelict, a lava world, an ice world, the
  // pulsar cache and the comet. Any ice world will do, hidden ones included.
  const fragKinds = ['derelict', 'lava', 'ice', 'pulsar', 'comet'];
  for (const kind of fragKinds) {
    const holder = sites.find((s) => s.kind === kind && !s.hasFragment);
    if (holder) holder.hasFragment = true;
  }

  // Asteroid fields get their rocks once, from the site seed.
  for (const site of sites) {
    if (site.kind !== 'asteroid') continue;
    const rr = makeRng(site.seed);
    for (let i = 0; i < 26; i++) {
      const a = rr() * Math.PI * 2;
      const d = rr() * site.radius;
      site.rocks.push({
        x: Math.cos(a) * d, y: Math.sin(a) * d,
        r: rngRange(rr, 7, 20), rot: rr() * Math.PI, spin: rngRange(rr, -0.4, 0.4),
      });
    }
  }

  return { seed, sites, home, gate, width: WORLD_W, height: WORLD_H };
}

export function chartableSites(world) {
  return world.sites.filter((s) => s.kind !== 'gate');
}

export function chartedCount(world) {
  return chartableSites(world).filter((s) => s.charted).length;
}

export function updateWorld(world, dt, t) {
  for (const site of world.sites) {
    if (site.kind === 'comet') {
      const a = site.phase + t * site.orbitSpeed;
      site.x = site.orbitCx + Math.cos(a) * site.orbitR;
      site.y = site.orbitCy + Math.sin(a) * site.orbitR * 0.72;
    }
    if (site.kind === 'asteroid') {
      for (const rock of site.rocks) rock.rot += rock.spin * dt;
    }
  }
}

export { rngPick, rngInt };
