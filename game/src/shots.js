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
  const dx = d > 0 ? ((tx - ship.x) / d) * desiredSpeed : 0;
  const dy = d > 0 ? ((ty - ship.y) / d) * desiredSpeed : 0;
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
  if (!flyTo(game, site)) return false;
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
    // Park the rocky planet and the ship right of the title panel so the
    // backdrop shows the Deep, not just stars.
    const rocky = byKind('rocky');
    game.ship.x = rocky.x - 4;
    game.ship.y = rocky.y + 128;
    game.ship.angle = -0.7;
    game.cam.x = rocky.x - 398;
    game.cam.y = rocky.y + 180;
    game.doScanVisual();
    for (let i = 0; i < 40; i++) game.stepVisual(1 / 60);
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
    // Head for the gas giant and freeze mid-flight beside it, thrust on.
    // The approach point sits up and left of the planet so both the ship
    // and the whole disc stay in frame.
    const gas = byKind('gas');
    game.setWaypoint(byKind('derelict'));
    const approachX = gas.x - (gas.radius + 185);
    const approachY = gas.y - (gas.radius + 105);
    for (let i = 0; i < 60 * 40; i++) {
      const d = dist(game.ship.x, game.ship.y, approachX, approachY);
      if (d < 60 && shipSpeed(game.ship) < 120) break;
      game.step(1 / 60, steerInput(game, approachX, approachY));
    }
    game.doScan();
    // Drift while the pulse finishes, then burn briefly so the frame
    // catches the ship under thrust with its particle trail behind it.
    for (let i = 0; i < 40; i++) game.step(1 / 60, { x: 0, y: 0, boost: false });
    for (let i = 0; i < 15; i++) game.step(1 / 60, { x: 0.55, y: -0.83, boost: true });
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
