// The ship: thrust, drift, fuel burn, and the small physics of getting hurt.
// Damping is deliberately low, so the ship keeps sliding after a burn and
// braking is a real decision, not a formality.
import { SHIP, ECONOMY, WORLD_W, WORLD_H } from './config.js';
import { clamp, dist } from './random.js';

export function makeShip(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    angle: -Math.PI / 2,
    fuel: ECONOMY.startFuel,
    fuelMax: ECONOMY.startFuel,
    hull: ECONOMY.startHull,
    hullMax: ECONOMY.startHull,
    scrap: ECONOMY.startScrap,
    fragments: 0,
    upgrades: { tank: 0, engine: 0, scanner: 0, plating: 0 },
    thrusting: false,
    boosting: false,
    thrustLevel: 0, // 0..1, drives particles and the engine sound
    hurtFlash: 0,
    hurtCooldown: 0, // seconds of grace after an asteroid impact
    dead: false,
  };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

export function scanRadius(ship) {
  return ECONOMY.scanRadius * (1 + ship.upgrades.scanner * 0.45);
}

// input: {x, y} thrust direction in -1..1, boost boolean.
// Returns events the caller may log or sonify: 'fuelEmpty', 'hurt'.
export function stepShip(ship, input, dt, world, t) {
  const events = [];
  const engineMult = 1 + ship.upgrades.engine * 0.18;
  const burnMult = 1 - ship.upgrades.engine * 0.08;
  const wantThrust = (input.x !== 0 || input.y !== 0) && ship.fuel > 0;
  ship.thrusting = wantThrust;
  ship.boosting = wantThrust && input.boost;

  if (wantThrust) {
    const len = Math.hypot(input.x, input.y) || 1;
    const ax = (input.x / len) * SHIP.thrust * engineMult * (input.boost ? SHIP.boostMult : 1);
    const ay = (input.y / len) * SHIP.thrust * engineMult * (input.boost ? SHIP.boostMult : 1);
    ship.vx += ax * dt;
    ship.vy += ay * dt;
    ship.fuel -= (input.boost ? ECONOMY.burnBoost : ECONOMY.burnThrust) * burnMult * dt;
    if (ship.fuel <= 0) {
      ship.fuel = 0;
      events.push('fuelEmpty');
    }
    const target = Math.atan2(input.y, input.x);
    let diff = target - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += diff * Math.min(1, SHIP.turnRate * dt);
    ship.thrustLevel = Math.min(1, ship.thrustLevel + dt * 6);
  } else {
    ship.thrustLevel = Math.max(0, ship.thrustLevel - dt * 4);
    if (shipSpeed(ship) > 12) {
      ship.angle = Math.atan2(ship.vy, ship.vx);
    }
  }

  // Black holes pull. Close passes fling the ship: the slingshot.
  for (const site of world.sites) {
    if (site.kind !== 'blackhole') continue;
    const d = dist(ship.x, ship.y, site.x, site.y);
    if (d < 520 && d > 1) {
      const pull = 26000 / (d * d) * 60;
      ship.vx += ((site.x - ship.x) / d) * pull * dt;
      ship.vy += ((site.y - ship.y) / d) * pull * dt;
      if (d < site.radius + 26) {
        ship.hull -= 26 * dt;
        ship.hurtFlash = 0.25;
        events.push('hurt');
      }
    }
  }

  // Asteroid rocks bite at speed. Damage lands once per impact, capped,
  // with a short grace window so a grinding contact cannot shred the hull
  // frame by frame: a 120 u/s scrape costs one ~5.4 hull hit, not 50/s.
  ship.hurtCooldown = Math.max(0, ship.hurtCooldown - dt);
  for (const site of world.sites) {
    if (site.kind !== 'asteroid') continue;
    if (dist(ship.x, ship.y, site.x, site.y) > site.radius + 60) continue;
    for (const rock of site.rocks) {
      const rx = site.x + rock.x;
      const ry = site.y + rock.y;
      if (dist(ship.x, ship.y, rx, ry) < rock.r + SHIP.radius) {
        const sp = shipSpeed(ship);
        const d = Math.max(1, dist(ship.x, ship.y, rx, ry));
        const nx = (ship.x - rx) / d;
        const ny = (ship.y - ry) / d;
        if (sp > 60 && ship.hurtCooldown <= 0) {
          ship.hull -= clamp(sp * 0.04, 2, 7);
          ship.hurtCooldown = 0.6;
          ship.hurtFlash = 0.3;
          events.push('hurt');
          // The kick belongs to the impact that hurt: one shove clear.
          ship.vx += nx * 90;
          ship.vy += ny * 90;
        } else {
          // Grace contact: slide out without a fresh kick, so the ship
          // can escape the field instead of pinballing between rocks.
          const inward = ship.vx * nx + ship.vy * ny;
          if (inward < 0) { ship.vx -= inward * nx; ship.vy -= inward * ny; }
        }
        // Solid rock: rest on the surface, never inside it, so thrust
        // cannot pin the ship against a stone forever.
        const surface = rock.r + SHIP.radius + 1;
        ship.x = rx + nx * surface;
        ship.y = ry + ny * surface;
      }
    }
  }

  // Pulsar beams sweep; crossing one at the wrong moment costs hull.
  for (const site of world.sites) {
    if (site.kind !== 'pulsar') continue;
    const d = dist(ship.x, ship.y, site.x, site.y);
    if (d > 420 || d < 40) continue;
    const beam = (t * 0.9 + site.phase) % Math.PI;
    const mine = ((Math.atan2(ship.y - site.y, ship.x - site.x) % Math.PI) + Math.PI) % Math.PI;
    let gap = Math.abs(beam - mine);
    if (gap > Math.PI / 2) gap = Math.PI - gap;
    if (gap < 0.05) {
      ship.hull -= 9 * dt;
      ship.hurtFlash = 0.2;
      events.push('hurt');
    }
  }

  // Drift: velocity decays slowly, never snaps to zero.
  const damp = Math.exp(-SHIP.damping * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Soft sector rim.
  const margin = 60;
  if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.4; }
  if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.4; }
  if (ship.x > WORLD_W - margin) { ship.x = WORLD_W - margin; ship.vx = -Math.abs(ship.vx) * 0.4; }
  if (ship.y > WORLD_H - margin) { ship.y = WORLD_H - margin; ship.vy = -Math.abs(ship.vy) * 0.4; }

  ship.hurtFlash = Math.max(0, ship.hurtFlash - dt);
  ship.hull = clamp(ship.hull, 0, ship.hullMax);
  ship.fuel = clamp(ship.fuel, 0, ship.fuelMax);
  return events;
}

// Fuel a straight burn would need to cover a distance, for waypoint estimates.
export function fuelEstimate(distance, ship) {
  const cruise = 210; // typical cruise speed under thrust
  const seconds = distance / cruise;
  return seconds * ECONOMY.burnThrust * (1 - ship.upgrades.engine * 0.08) * 1.15;
}
