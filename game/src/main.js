// HOLLOW CHART: a cartographer run through the Hollow Deep.
// Fly a survey ship across a seeded sector, scan for sites, work them for
// fuel and scrap, recover five artifact fragments, and take the Exit Gate
// before the reactor window closes. Canvas 2D, no libraries, no network.
import { VIEW_W, VIEW_H, LOG_W, MISSION_SECONDS, ECONOMY, FRAGMENTS_NEEDED } from './config.js';
import { makeRng, clamp, dist } from './random.js';
import { buildWorld, updateWorld, chartedCount } from './world.js';
import { makeShip, stepShip, shipSpeed, scanRadius, fuelEstimate } from './ship.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { applyChoice, applyUpgrade, finalScore, gateReady, choicesFor } from './discovery.js';
import { drawWorld, screenToWorld } from './render.js';
import { drawHud, drawLog, drawCard, drawChart, drawTitle, drawEnd, drawPause } from './ui.js';
import { stageShot, runWinRoute } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = makeInput(canvas);
const audio = makeAudio();

const params = new URLSearchParams(location.search);
const fixedSeed = params.has('seed') ? Number(params.get('seed')) : null;
const shotName = params.get('shot');

function newGame(seed) {
  const world = buildWorld(seed);
  const ship = makeShip(world.home.x + 110, world.home.y + 40);
  const game = {
    world,
    ship,
    cam: { x: ship.x, y: ship.y },
    state: 'title', // title | play | won | lost
    t: 0,
    elapsed: 0,
    timeLeft: MISSION_SECONDS,
    log: [],
    particles: [],
    pulses: [],
    waypoint: null,
    nearSite: null,
    card: null,
    cardView: 'choices',
    chartOpen: false,
    paused: false,
    gateReady: false,
    score: 0,
    endTitle: '',
    endLine: '',
    buttons: [],
    mouse: input.mouse,
    rng: makeRng(seed * 31 + 7),
    scanCooldown: 0,
    strandedTimer: 0,
    hurtLogAt: -9,
    lowFuelWarned: false,
  };
  game.logAdd = (text, kind) => {
    game.log.push({ time: game.elapsed, text, kind: kind || 'info' });
    if (game.log.length > 40) game.log.shift();
  };
  game.logAdd('Reactor window open. Five minutes on the clock.', 'info');
  game.logAdd('Chart the Deep, recover 5 fragments, take the Exit Gate.', 'info');
  game.logAdd('Home Beacon behind you. First scan is free of doubt: press Space.', 'good');
  return game;
}

let game = newGame(fixedSeed ?? 1);

function startRun() {
  game.state = 'play';
  audio.start();
  game.logAdd('Survey started. The Deep is uncharted and paying.', 'good');
}

function restart() {
  const seed = fixedSeed ?? (Date.now() % 900000 + 1);
  game = newGame(seed);
  attachApi();
  game.state = 'play';
  audio.start();
  game.logAdd('New survey, seed ' + seed + '. Five minutes.', 'info');
}

function endRun(won, title, line) {
  game.state = won ? 'won' : 'lost';
  game.endTitle = title;
  game.endLine = line;
  game.score = finalScore(game.ship, game.world, game.timeLeft, won);
  game.card = null;
  game.chartOpen = false;
  if (won) audio.win(); else audio.lose();
  game.logAdd(won ? 'Exit Gate taken. The chart is yours.' : title + ': ' + line, won ? 'win' : 'bad');
}

function doScan() {
  if (game.state !== 'play' || game.card || game.scanCooldown > 0) return;
  if (game.ship.fuel < ECONOMY.scanCost) {
    game.logAdd('Scan needs ' + ECONOMY.scanCost + ' fuel. The tank is dry.', 'bad');
    return;
  }
  game.ship.fuel -= ECONOMY.scanCost;
  game.scanCooldown = 1.2;
  game.pulses.push({ x: game.ship.x, y: game.ship.y, r: 12, maxR: scanRadius(game.ship) });
  audio.scanPing();
}

// A scan pulse with no fuel cost, used to dress the title backdrop.
function doScanVisual() {
  game.pulses.push({ x: game.ship.x, y: game.ship.y, r: 12, maxR: 900 });
}

function setWaypoint(site) {
  if (!site) return;
  game.waypoint = { x: site.x, y: site.y, name: site.name, siteId: site.id, fuelEst: 0 };
  game.logAdd('Waypoint set: ' + site.name + '.', 'info');
  audio.click();
}

function openCard(site) {
  game.card = site;
  game.cardView = 'choices';
  site.detected = true;
  audio.discovery();
  if (!site.visited) game.logAdd('Arrived at ' + site.name + '. Survey options open.', 'info');
}

function closeCard() {
  game.card = null;
  game.cardView = 'choices';
}

function choose(choiceId) {
  const site = game.card;
  if (!site) return;
  if (choiceId === 'upgrades') {
    game.cardView = 'upgrades';
    audio.click();
    return;
  }
  if (choiceId === 'leave') {
    closeCard();
    return;
  }
  const result = applyChoice(choiceId, site, game.ship, game.world, game.rng, game.t);
  for (const line of result.lines) game.logAdd(line, result.kind);
  if (result.kind === 'fragment') audio.fragment();
  else if (result.kind === 'bad') audio.hurt();
  else if (result.kind === 'good') audio.discovery();
  if (result.kind === 'win') {
    endRun(true, 'CHART COMPLETE', 'Five fragments, a full chart, and out before the window shut.');
    return;
  }
  if (game.ship.hull <= 0) {
    endRun(false, 'HULL BREACH', 'The Deep kept the ship. The chart ends here.');
    return;
  }
  // Station services keep the card open; field work closes it so the
  // clock and the route take over again.
  if (site.kind !== 'station') closeCard();
}

function buyUpgrade(upgradeId) {
  const bought = applyUpgrade(upgradeId, game.ship);
  if (!bought) {
    audio.hurt();
    return;
  }
  audio.upgrade();
  game.logAdd(bought.name + ' upgraded to Lv' + bought.level + ' for ' + bought.cost + ' scrap.', 'good');
}

function spawnThrustParticles(dt) {
  const ship = game.ship;
  if (ship.thrustLevel < 0.1) return;
  const count = Math.round(ship.thrustLevel * (ship.boosting ? 5 : 3));
  for (let i = 0; i < count; i++) {
    const back = ship.angle + Math.PI + (game.rng() - 0.5) * 0.5;
    const speed = 120 + game.rng() * 140 + (ship.boosting ? 120 : 0);
    game.particles.push({
      x: ship.x + Math.cos(ship.angle) * -14,
      y: ship.y + Math.sin(ship.angle) * -14,
      vx: Math.cos(back) * speed + ship.vx * 0.4,
      vy: Math.sin(back) * speed + ship.vy * 0.4,
      life: 0.45 + game.rng() * 0.3,
      maxLife: 0.7,
      size: 2 + game.rng() * 2.6,
      color: game.rng() < 0.5 ? '#ffb347' : '#ff7a3c',
    });
  }
  if (game.particles.length > 420) game.particles.splice(0, game.particles.length - 420);
}

function stepVisual(dt) {
  game.t += dt;
  updatePulses(dt);
  updateParticles(dt);
}

function updatePulses(dt) {
  for (const pulse of game.pulses) {
    const prev = pulse.r;
    pulse.r += 1500 * dt;
    for (const site of game.world.sites) {
      if (site.detected || site.hidden || site.kind === 'gate') continue;
      const d = dist(pulse.x, pulse.y, site.x, site.y);
      if (d >= prev && d <= pulse.r) {
        site.detected = true;
        audio.blip();
        game.logAdd('Scan contact: ' + site.name + ' (' + site.kind + '), ' + Math.round(dist(game.ship.x, game.ship.y, site.x, site.y)) + 'u away.', 'good');
      }
    }
  }
  game.pulses = game.pulses.filter((p) => p.r < p.maxR);
}

function updateParticles(dt) {
  for (const pt of game.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

// One fixed simulation step. overrideInput lets the autopilot fly the ship.
function step(dt, overrideInput) {
  game.t += dt;
  if (game.state !== 'play') {
    stepVisual(dt);
    return;
  }
  if (game.paused) return;

  updatePulses(dt);
  updateParticles(dt);

  if (game.card) {
    // Docked: the reactor clock holds, the sector keeps turning.
    updateWorld(game.world, dt, game.t);
    audio.setThrust(0, false);
    return;
  }

  game.elapsed += dt;
  game.timeLeft -= dt;
  game.scanCooldown = Math.max(0, game.scanCooldown - dt);
  updateWorld(game.world, dt, game.t);

  const thrust = game.chartOpen ? { x: 0, y: 0, boost: false } : (overrideInput || input.thrustVector());
  const events = stepShip(game.ship, thrust, dt, game.world, game.t);
  spawnThrustParticles(dt);
  audio.setThrust(game.ship.thrustLevel, game.ship.boosting);

  if (events.includes('hurt') && game.elapsed - game.hurtLogAt > 2.5) {
    game.hurtLogAt = game.elapsed;
    audio.hurt();
    game.logAdd('Hull damage. Integrity at ' + Math.round(game.ship.hull) + '.', 'bad');
  }
  if (events.includes('fuelEmpty')) {
    game.logAdd('Tank dry. Drift, or burn scrap with F if you carry any.', 'bad');
  }
  if (game.ship.fuel < 20 && game.ship.fuel > 0) {
    audio.alarmTick(game.t);
    if (!game.lowFuelWarned) {
      game.lowFuelWarned = true;
      game.logAdd('Fuel low. Harvest, refuel, or shorten the route.', 'bad');
    }
  } else if (game.ship.fuel >= 25) {
    game.lowFuelWarned = false;
  }

  // Camera eases after the ship so drift stays readable.
  game.cam.x += (game.ship.x - game.cam.x) * Math.min(1, dt * 4.5);
  game.cam.y += (game.ship.y - game.cam.y) * Math.min(1, dt * 4.5);

  // Nearest surveyable site.
  game.nearSite = null;
  let bestD = Infinity;
  for (const site of game.world.sites) {
    const d = dist(game.ship.x, game.ship.y, site.x, site.y);
    if (d < site.radius + ECONOMY.interactRange && d < bestD) {
      bestD = d;
      game.nearSite = site;
    }
  }

  // Waypoint bookkeeping: follow the comet, clear on arrival.
  if (game.waypoint) {
    const site = game.world.sites.find((s) => s.id === game.waypoint.siteId);
    if (site) {
      game.waypoint.x = site.x;
      game.waypoint.y = site.y;
    }
    const d = dist(game.ship.x, game.ship.y, game.waypoint.x, game.waypoint.y);
    game.waypoint.fuelEst = fuelEstimate(d, game.ship);
    if (d < 70) {
      game.logAdd('Waypoint reached: ' + game.waypoint.name + '.', 'good');
      game.waypoint = null;
    }
  }

  game.gateReady = gateReady(game.ship, game.world);

  // Endings.
  if (game.ship.hull <= 0) {
    endRun(false, 'HULL BREACH', 'The Deep kept the ship. The chart ends here.');
  } else if (game.timeLeft <= 0) {
    endRun(false, 'WINDOW CLOSED', 'The reactor window shut with the gate still ahead.');
  } else if (game.ship.fuel <= 0 && shipSpeed(game.ship) < 10) {
    game.strandedTimer += dt;
    if (game.strandedTimer > 3) {
      if (game.ship.scrap >= ECONOMY.emergencyScrap) {
        game.logAdd('Stranded, but scrap burns: press F to convert ' + ECONOMY.emergencyScrap + ' scrap into fuel.', 'bad');
        game.strandedTimer = 0;
      } else {
        endRun(false, 'STRANDED', 'No fuel, no scrap, no way home. The beacon keeps blinking.');
      }
    }
  } else {
    game.strandedTimer = 0;
  }
}

// Attach the autopilot-facing API used by shots.js.
function attachApi() {
  game.step = step;
  game.stepVisual = stepVisual;
  game.startRun = startRun;
  game.doScan = doScan;
  game.doScanVisual = doScanVisual;
  game.openCard = openCard;
  game.closeCard = closeCard;
  game.choose = choose;
  game.setWaypoint = setWaypoint;
}
attachApi();

function handleKeys() {
  if (input.consume('KeyM')) {
    audio.setMuted(!audio.muted);
    game.logAdd(audio.muted ? 'Sound muted.' : 'Sound on.', 'info');
  }
  if (game.state === 'title') {
    if (input.consume('Enter')) startRun();
    return;
  }
  if (game.state === 'won' || game.state === 'lost') {
    if (input.consume('KeyR') || input.consume('Enter')) restart();
    return;
  }
  // play state
  if (input.consume('KeyR')) {
    restart();
    return;
  }
  if (input.consume('KeyP')) {
    game.paused = !game.paused;
    return;
  }
  if (game.paused) {
    if (input.consume('Escape')) game.paused = false;
    return;
  }
  if (game.card) {
    if (input.consume('Escape') || input.consume('KeyE')) {
      if (game.cardView === 'upgrades') game.cardView = 'choices';
      else closeCard();
      return;
    }
    const digits = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    for (let i = 0; i < digits.length; i++) {
      if (!input.consume(digits[i])) continue;
      if (game.cardView === 'upgrades') {
        const ids = ['tank', 'engine', 'scanner', 'plating'];
        if (ids[i]) buyUpgrade(ids[i]);
      } else {
        const choices = game.currentChoices || [];
        if (choices[i] && choices[i].enabled) choose(choices[i].id);
      }
    }
    return;
  }
  if (input.consume('Escape')) {
    if (game.chartOpen) game.chartOpen = false;
    else game.paused = true;
    return;
  }
  if (input.consume('KeyC') || input.consume('Tab')) {
    game.chartOpen = !game.chartOpen;
    audio.click();
    return;
  }
  if (game.chartOpen) return;
  if (input.consume('Space')) doScan();
  if (input.consume('KeyE') && game.nearSite) openCard(game.nearSite);
  if (input.consume('KeyF')) {
    if (game.ship.scrap >= ECONOMY.emergencyScrap) {
      game.ship.scrap -= ECONOMY.emergencyScrap;
      game.ship.fuel = clamp(game.ship.fuel + ECONOMY.emergencyFuel, 0, game.ship.fuelMax);
      game.strandedTimer = 0;
      game.logAdd('Emergency burn: ' + ECONOMY.emergencyScrap + ' scrap became ' + ECONOMY.emergencyFuel + ' fuel.', 'good');
      audio.upgrade();
    } else {
      game.logAdd('Emergency burn needs ' + ECONOMY.emergencyScrap + ' scrap. You carry ' + game.ship.scrap + '.', 'bad');
    }
  }
}

function handleClicks() {
  if (!input.mouse.clicked) return;
  const mx = input.mouse.clickX;
  const my = input.mouse.clickY;
  for (let i = game.buttons.length - 1; i >= 0; i--) {
    const b = game.buttons[i];
    if (mx < b.x || mx > b.x + b.w || my < b.y || my > b.y + b.h) continue;
    if (b.disabled) return;
    if (b.id === 'start') startRun();
    else if (b.id === 'restart') restart();
    else if (b.id === 'choice') choose(b.data);
    else if (b.id === 'upgrade') buyUpgrade(b.data);
    else if (b.id === 'back') game.cardView = 'choices';
    else if (b.id === 'close') closeCard();
    else if (b.id === 'chartSite') {
      const site = game.world.sites.find((s) => s.id === b.data);
      if (site) setWaypoint(site);
    }
    return;
  }
  // World click: waypoint to a detected site near the click, else a nav point.
  if (game.state !== 'play' || game.card || game.chartOpen || game.paused) return;
  if (mx > VIEW_W - LOG_W) return;
  const w = screenToWorld(game, mx, my);
  let best = null;
  let bestD = Infinity;
  for (const site of game.world.sites) {
    if (!site.detected && !site.charted && site.kind !== 'gate') continue;
    const d = dist(w.x, w.y, site.x, site.y);
    if (d < site.radius + 40 && d < bestD) {
      bestD = d;
      best = site;
    }
  }
  if (best) {
    setWaypoint(best);
  } else {
    game.waypoint = { x: w.x, y: w.y, name: 'Nav point', siteId: -1, fuelEst: 0 };
    game.logAdd('Nav point set.', 'info');
    audio.click();
  }
}

function render() {
  game.buttons = [];
  drawWorld(ctx, game);
  if (game.state === 'title') {
    drawLog(ctx, game);
    drawTitle(ctx, game);
    return;
  }
  drawHud(ctx, game);
  drawLog(ctx, game);
  // Keep the keyboard choice list in sync with what the card shows.
  if (game.card && game.cardView === 'choices') {
    game.currentChoices = choicesFor(game.card, game.ship, game.t);
  }
  if (game.chartOpen && game.state === 'play') drawChart(ctx, game);
  if (game.card) drawCard(ctx, game);
  if (game.paused) drawPause(ctx, game);
  if (game.state === 'won' || game.state === 'lost') drawEnd(ctx, game);
}

function frame() {
  handleKeys();
  handleClicks();
  step(1 / 60);
  render();
  input.endFrame();
  requestAnimationFrame(frame);
}

// Headless test surface: the same objects the player drives.
window.__game = {
  get game() { return game; },
  runWinRoute: () => runWinRoute(game),
  restart,
  startRun,
  snapshot: () => ({
    state: game.state,
    elapsed: Math.round(game.elapsed),
    timeLeft: Math.round(game.timeLeft),
    fuel: Math.round(game.ship.fuel),
    hull: Math.round(game.ship.hull),
    scrap: game.ship.scrap,
    fragments: game.ship.fragments,
    charted: chartedCount(game.world),
    score: game.score,
    sites: game.world.sites.map((s) => ({ kind: s.kind, name: s.name, x: Math.round(s.x), y: Math.round(s.y), detected: s.detected, charted: s.charted, hasFragment: s.hasFragment })),
  }),
};

if (shotName) {
  stageShot(game, shotName);
  render();
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

export { FRAGMENTS_NEEDED };
