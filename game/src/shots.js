// Screenshot staging and the autopilot. The autopilot flies the real ship
// with the same thrust model a player uses: aim a desired velocity at the
// target, thrust toward it, brake by thrusting against the drift. Shot
// staging runs it synchronously to a named moment, then freezes the frame.
import { dist, clamp } from './random.js';
import { shipSpeed } from './ship.js';
import { chartedCount } from './world.js';

function steerInput(game, tx, ty) {
  const ship = game.ship;
  const d = dist(ship.x, ship.y, tx, ty);
  const desiredSpeed = clamp(d * 0.5, 0, 300);
  let dx = d > 0 ? ((tx - ship.x) / d) * desiredSpeed : 0;
  let dy = d > 0 ? ((ty - ship.y) / d) * desiredSpeed : 0;
  // Nudge around rocks the way a pilot would instead of pressing into one.
  for (const site of game.world.sites) {
    if (site.kind !== 'asteroid') continue;
    if (dist(ship.x, ship.y, site.x, site.y) > site.radius + 160) continue;
    for (const rock of site.rocks) {
      const rx = site.x + rock.x;
      const ry = site.y + rock.y;
      const rd = dist(ship.x, ship.y, rx, ry);
      const clear = rock.r + 85;
      if (rd < clear && rd > 1) {
        const push = ((clear - rd) / clear) * 220;
        dx += ((ship.x - rx) / rd) * push;
        dy += ((ship.y - ry) / rd) * push;
      }
    }
  }
  const diffX = dx - ship.vx;
  const diffY = dy - ship.vy;
  const diff = Math.hypot(diffX, diffY);
  if (diff < 16) return { x: 0, y: 0, boost: false };
  return {
    x: diffX / diff,
    y: diffY / diff,
    boost: d > 1300 && diff > 120,
  };
}

// Flies until the ship sits inside survey range of the site, or gives up.
export function flyTo(game, site, maxSteps) {
  const limit = maxSteps || 60 * 90;
  for (let i = 0; i < limit; i++) {
    const d = dist(game.ship.x, game.ship.y, site.x, site.y);
    if (d < site.radius + 80 && shipSpeed(game.ship) < 90) return true;
    game.step(1 / 60, steerInput(game, site.x, site.y));
    if (game.state !== 'play') return false;
  }
  return dist(game.ship.x, game.ship.y, site.x, site.y) < site.radius + 160;
}

function dockAndChoose(game, site, choiceId) {
  // Asteroid fields are surveyed from the edge, the way a careful pilot
  // would: flying to the field centre means sitting among the rocks.
  if (site.kind === 'asteroid') {
    const d = dist(game.ship.x, game.ship.y, site.x, site.y) || 1;
    const edgeX = site.x + ((game.ship.x - site.x) / d) * (site.radius + 100);
    const edgeY = site.y + ((game.ship.y - site.y) / d) * (site.radius + 100);
    // Arrive the way a player does: inside survey range (radius + 150)
    // at a survivable speed, not parked on a point among the rocks.
    let arrived = false;
    for (let i = 0; i < 60 * 45; i++) {
      const dc = dist(game.ship.x, game.ship.y, site.x, site.y);
      if (dc < site.radius + 130 && shipSpeed(game.ship) < 170) { arrived = true; break; }
      game.step(1 / 60, steerInput(game, edgeX, edgeY));
      if (game.state !== 'play') return false;
    }
    if (!arrived) return false;
  } else if (!flyTo(game, site)) return false;
  game.openCard(site);
  game.choose(choiceId);
  game.closeCard();
  return true;
}

function nearestStation(game) {
  let best = null;
  let bestD = Infinity;
  for (const s of game.world.sites) {
    if (s.kind !== 'station') continue;
    const d = dist(game.ship.x, game.ship.y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

function maybeRefuel(game) {
  if (game.ship.fuel > 38) return;
  const station = nearestStation(game);
  if (station) dockAndChoose(game, station, 'refuel');
}

// A full winning route through the real mechanics. Used by the headless
// test to prove the sector can be beaten inside the reactor window.
export function runWinRoute(game) {
  game.startRun();
  game.doScan();
  const byKind = (kind) => game.world.sites.find((s) => s.kind === kind);
  const fragSite = (kind) => game.world.sites.find((s) => s.kind === kind && s.hasFragment);

  dockAndChoose(game, fragSite('ice'), 'harvest');
  maybeRefuel(game);
  game.doScan();
  dockAndChoose(game, byKind('derelict'), 'salvage');
  dockAndChoose(game, byKind('derelict'), 'chart');
  maybeRefuel(game);
  dockAndChoose(game, fragSite('lava'), 'extract');
  maybeRefuel(game);
  game.doScan();
  dockAndChoose(game, byKind('pulsar'), 'cache');
  maybeRefuel(game);
  dockAndChoose(game, byKind('comet'), 'intercept');
  maybeRefuel(game);

  // Chart whatever is still missing with survey choices.
  let guard = 0;
  while (chartedCount(game.world) < 9 && guard++ < 8) {
    const target = game.world.sites.find((s) => s.kind !== 'gate' && !s.charted && !s.hidden);
    if (!target) break;
    maybeRefuel(game);
    game.doScan();
    const surveyChoice = { rocky: 'deep', gas: 'deep', ice: 'deep', jungle: 'deep', lava: 'deep', nebula: 'drift', asteroid: 'survey', blackhole: 'observe', station: 'refuel' }[target.kind] || 'deep';
    dockAndChoose(game, target, surveyChoice);
  }

  maybeRefuel(game);
  dockAndChoose(game, game.world.gate, 'enter');
  return {
    state: game.state,
    elapsed: Math.round(game.elapsed),
    fuel: Math.round(game.ship.fuel),
    hull: Math.round(game.ship.hull),
    fragments: game.ship.fragments,
    charted: chartedCount(game.world),
    score: game.score,
  };
}

// Stages one named screenshot moment. Runs the real simulation; nothing is
// mocked, so the frame shows the game as a player would meet it.
export function stageShot(game, name) {
  const byKind = (kind) => game.world.sites.find((s) => s.kind === kind);

  if (name === 'title') {
    // Backdrop: a pulsar in the strip right of the title panel, beams
    // sweeping, with the ship below it and a scan ring still expanding.
    // Screen (486, 360) is the play centre, so world = cam + (sx-486, sy-360).
    const pulsar = byKind('pulsar');
    game.cam.x = pulsar.x - 394; // pulsar lands at screen (880, 300)
    game.cam.y = pulsar.y + 60;
    game.ship.x = game.cam.x + 359; // ship at screen (845, 430)
    game.ship.y = game.cam.y + 70;
    game.ship.angle = -2.2; // nose up-left, toward the pulsar
    game.doScanVisual();
    // 20 steps: the pulse has reached the pulsar (it renders detected,
    // beams and all) and the ring is still on screen at r ~510.
    for (let i = 0; i < 20; i++) game.stepVisual(1 / 60);
    return;
  }

  game.startRun();
  game.doScan();
  for (let i = 0; i < 30; i++) game.step(1 / 60, { x: 0, y: 0, boost: false });

  if (name === 'play') {
    dockAndChoose(game, byKind('rocky'), 'harvest');
    game.doScan();
    dockAndChoose(game, byKind('ice'), 'harvest');
    game.doScan();
    // Cover frame: the ship hangs up-left of the gas giant, close enough
    // that the whole disc fits in frame with its label, the waypoint runs
    // the short hop to the planet itself, and the scan ring is caught
    // mid-expansion around the ship.
    const gas = byKind('gas');
    game.setWaypoint(gas);
    const approachX = gas.x - (gas.radius + 175);
    const approachY = gas.y - (gas.radius + 60);
    for (let i = 0; i < 60 * 40; i++) {
      const d = dist(game.ship.x, game.ship.y, approachX, approachY);
      if (d < 40 && shipSpeed(game.ship) < 70) break;
      game.step(1 / 60, steerInput(game, approachX, approachY));
    }
    // Settle: hold the approach point so the camera finishes easing onto
    // the ship and the drift dies down before the freeze.
    for (let i = 0; i < 110; i++) game.step(1 / 60, steerInput(game, approachX, approachY));
    game.doScan();
    // Burn gently toward the planet while the ring expands: 16 steps puts
    // the pulse at r ~410, still bright, with thrust particles behind us.
    const bd = dist(game.ship.x, game.ship.y, gas.x, gas.y) || 1;
    const burn = { x: (gas.x - game.ship.x) / bd, y: (gas.y - game.ship.y) / bd, boost: false };
    for (let i = 0; i < 16; i++) game.step(1 / 60, burn);
    return;
  }

  if (name === 'discovery') {
    dockAndChoose(game, byKind('rocky'), 'harvest');
    game.doScan();
    const derelict = byKind('derelict');
    // Dock below the wreck, then slide the camera so both the wreck and
    // the ship sit left of the discovery card.
    flyTo(game, { x: derelict.x + 60, y: derelict.y + 170, radius: 0 });
    game.openCard(derelict);
    game.cam.x += 340;
    game.cam.y -= 120;
    return;
  }

  if (name === 'chart') {
    dockAndChoose(game, byKind('rocky'), 'harvest');
    game.doScan();
    dockAndChoose(game, byKind('ice'), 'harvest');
    game.doScan();
    dockAndChoose(game, byKind('derelict'), 'salvage');
    dockAndChoose(game, byKind('derelict'), 'chart');
    game.doScan();
    dockAndChoose(game, byKind('gas'), 'deep');
    game.doScan();
    game.setWaypoint(game.world.gate);
    game.chartOpen = true;
    return;
  }
}
