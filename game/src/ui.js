// Interface: HUD, survey log, minimap, discovery cards, the chart map, and
// the title and end screens. Click targets are registered on game.buttons
// each frame so mouse and keyboard drive the same actions.
import { VIEW_W, VIEW_H, LOG_W, FRAGMENTS_NEEDED, CHART_NEEDED, SITE_KINDS, UPGRADES, upgradeCost } from './config.js';
import { fmtClock, clamp } from './random.js';
import { chartedCount, chartableSites } from './world.js';
import { choicesFor, siteFlavor, gateHint } from './discovery.js';
import { shipSpeed } from './ship.js';

const INK = '#e8f2ff';
const DIM = '#9db8d8';
const ACCENT = '#8affc1';
const GOLD = '#ffd76a';
const PANEL = 'rgba(8,13,28,0.86)';
const PANEL_LINE = 'rgba(120,170,230,0.35)';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function button(ctx, game, x, y, w, h, id, label, opts) {
  const o = opts || {};
  const hover = game.mouse.x >= x && game.mouse.x <= x + w && game.mouse.y >= y && game.mouse.y <= y + h;
  ctx.fillStyle = o.disabled ? 'rgba(40,52,78,0.7)' : hover ? 'rgba(60,110,90,0.95)' : 'rgba(24,44,72,0.95)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = o.disabled ? 'rgba(120,140,170,0.3)' : ACCENT;
  ctx.lineWidth = hover && !o.disabled ? 2 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = o.disabled ? '#6d80a0' : INK;
  ctx.font = '600 ' + (o.font || 15) + 'px system-ui, sans-serif';
  ctx.textAlign = o.align || 'center';
  ctx.fillText(label, o.align === 'left' ? x + 12 : x + w / 2, y + h / 2 + 5);
  if (o.hint) {
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = o.disabled ? '#5c6e8c' : DIM;
    ctx.fillText(o.hint, o.align === 'left' ? x + 12 : x + w / 2, y + h / 2 + 22);
  }
  game.buttons.push({ x, y, w, h, id, data: o.data, disabled: !!o.disabled });
}

function bar(ctx, x, y, w, frac, color, label, value) {
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText(label, x, y - 4);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.fillText(value, x + w, y - 4);
  ctx.fillStyle = 'rgba(30,44,72,0.9)';
  ctx.fillRect(x, y, w, 10);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), 10);
  ctx.strokeStyle = PANEL_LINE;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 9);
}

export function objectiveText(game) {
  const ship = game.ship;
  const charted = chartedCount(game.world);
  if (ship.fragments < FRAGMENTS_NEEDED) {
    return 'Find ' + FRAGMENTS_NEEDED + ' artifact fragments (' + ship.fragments + '/' + FRAGMENTS_NEEDED + ') and chart ' + CHART_NEEDED + ' sites (' + charted + '/' + CHART_NEEDED + ')';
  }
  if (charted < CHART_NEEDED) {
    return 'Fragments complete. Chart ' + (CHART_NEEDED - charted) + ' more sites, then take the Exit Gate';
  }
  return 'The Exit Gate is open. Fly to it before the reactor window closes';
}

export function drawHud(ctx, game) {
  const ship = game.ship;
  panel(ctx, 12, 12, 268, 168);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText('HOLLOW CHART', 24, 34);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('survey ship · sector seed ' + game.world.seed, 24, 50);

  const fuelColor = ship.fuel < 20 ? '#ff7a5c' : '#ffd76a';
  bar(ctx, 24, 72, 244, ship.fuel / ship.fuelMax, fuelColor, 'FUEL', Math.round(ship.fuel) + ' / ' + ship.fuelMax);
  const hullColor = ship.hull < 30 ? '#ff7a5c' : '#8affc1';
  bar(ctx, 24, 104, 244, ship.hull / ship.hullMax, hullColor, 'HULL', Math.round(ship.hull) + ' / ' + ship.hullMax);

  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText('SCRAP', 24, 140);
  ctx.fillStyle = GOLD;
  ctx.fillText(String(ship.scrap), 80, 140);
  ctx.fillStyle = DIM;
  ctx.fillText('CHART', 150, 140);
  ctx.fillStyle = INK;
  const pct = Math.round((chartedCount(game.world) / chartableSites(game.world).length) * 100);
  ctx.fillText(pct + '%', 205, 140);
  ctx.fillStyle = DIM;
  ctx.fillText('SPEED', 24, 164);
  ctx.fillStyle = INK;
  ctx.fillText(Math.round(shipSpeed(ship)) + ' u/s', 80, 164);
  ctx.fillStyle = DIM;
  ctx.fillText('FRAGMENTS', 128, 164);
  for (let i = 0; i < FRAGMENTS_NEEDED; i++) {
    ctx.fillStyle = i < ship.fragments ? ACCENT : 'rgba(90,110,140,0.6)';
    ctx.beginPath();
    ctx.arc(214 + i * 12, 160, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Reactor window timer, top center.
  const timeLeft = game.timeLeft;
  const timerColor = timeLeft < 60 ? '#ff7a5c' : INK;
  panel(ctx, VIEW_W / 2 - 210, 12, 240, 58);
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.fillText('REACTOR WINDOW', VIEW_W / 2 - 90, 32);
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillStyle = timerColor;
  ctx.fillText(fmtClock(timeLeft), VIEW_W / 2 - 90, 60);

  // Objective line under the timer.
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(5,8,18,0.7)';
  const obj = objectiveText(game);
  const ow = ctx.measureText(obj).width + 24;
  ctx.fillRect((VIEW_W - LOG_W) / 2 - ow / 2, 78, ow, 24);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(obj, (VIEW_W - LOG_W) / 2, 95);

  drawMinimap(ctx, game);

  // Controls hint, bottom of the play area.
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(157,184,216,0.9)';
  ctx.fillText('WASD thrust · Shift boost · Space scan · E survey · C chart · F scrap to fuel · P pause · R restart · M mute', (VIEW_W - LOG_W) / 2, VIEW_H - 12);

  // Near-site prompt.
  if (game.nearSite && !game.card && !game.chartOpen && game.state === 'play') {
    const label = 'E: Survey ' + game.nearSite.name + ' (' + SITE_KINDS[game.nearSite.kind].label + ')';
    ctx.font = '700 15px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 36;
    const x = (VIEW_W - LOG_W) / 2 - w / 2;
    panel(ctx, x, VIEW_H - 64, w, 34);
    ctx.fillStyle = ACCENT;
    ctx.fillText(label, (VIEW_W - LOG_W) / 2, VIEW_H - 42);
  }
}

function drawMinimap(ctx, game) {
  const size = 168;
  const x = 12;
  const y = VIEW_H - size - 36;
  panel(ctx, x, y, size, size + 24);
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText('SECTOR', x + 10, y + 16);
  const mx = x + 8;
  const my = y + 22;
  const ms = size - 16;
  ctx.fillStyle = 'rgba(10,16,34,0.9)';
  ctx.fillRect(mx, my, ms, ms);
  const toMap = (wx, wy) => ({ x: mx + (wx / game.world.width) * ms, y: my + (wy / game.world.height) * ms });
  for (const site of game.world.sites) {
    if (!site.detected && !site.charted && site.kind !== 'gate') continue;
    const p = toMap(site.x, site.y);
    ctx.fillStyle = SITE_KINDS[site.kind].color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, site.kind === 'gate' ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (site.hasFragment && !site.fragmentTaken && site.charted) {
      ctx.strokeStyle = ACCENT;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (game.waypoint) {
    const p = toMap(game.waypoint.x, game.waypoint.y);
    ctx.strokeStyle = GOLD;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sp = toMap(game.ship.x, game.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
  ctx.stroke();
}

const LOG_COLORS = { info: '#bfe3ff', good: '#8affc1', bad: '#ff9a7a', fragment: '#ffe9a8', win: '#8affc1' };

export function drawLog(ctx, game) {
  const x = VIEW_W - LOG_W;
  panel(ctx, x, 0, LOG_W, VIEW_H);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText('SURVEY LOG', x + 16, 30);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('mission time T+' + fmtClock(game.elapsed), x + 16, 50);
  ctx.fillText('fragments ' + game.ship.fragments + '/' + FRAGMENTS_NEEDED + ' · charted ' + chartedCount(game.world) + '/' + CHART_NEEDED + ' needed', x + 16, 68);
  ctx.strokeStyle = PANEL_LINE;
  ctx.beginPath();
  ctx.moveTo(x + 16, 80);
  ctx.lineTo(VIEW_W - 16, 80);
  ctx.stroke();

  ctx.font = '12.5px system-ui, sans-serif';
  let y = 104;
  const entries = game.log.slice(-11);
  for (const entry of entries) {
    const color = LOG_COLORS[entry.kind] || LOG_COLORS.info;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 20, y - 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = DIM;
    ctx.fillText('T+' + fmtClock(entry.time), x + 30, y);
    // Wrap the entry text to the panel width.
    const words = entry.text.split(' ');
    let line = '';
    let ly = y + 16;
    ctx.fillStyle = INK;
    for (const word of words) {
      const trial = line ? line + ' ' + word : word;
      if (ctx.measureText(trial).width > LOG_W - 48 && line) {
        ctx.fillText(line, x + 30, ly);
        ly += 16;
        line = word;
      } else line = trial;
    }
    if (line) ctx.fillText(line, x + 30, ly);
    y = ly + 22;
    if (y > VIEW_H - 70) break;
  }

  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Click a detected site to set a waypoint.', x + 16, VIEW_H - 44);
  ctx.fillText('Farther sites pay better. Watch the fuel.', x + 16, VIEW_H - 26);
}

export function drawCard(ctx, game) {
  const site = game.card;
  if (!site) return;
  const w = 540;
  const h = game.cardView === 'upgrades' ? 430 : 372;
  const x = (VIEW_W - LOG_W) / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  ctx.fillStyle = 'rgba(3,5,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W - LOG_W, VIEW_H);
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(site.name, x + 22, y + 36);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = SITE_KINDS[site.kind].color;
  ctx.fillText(SITE_KINDS[site.kind].label + (site.charted ? ' · charted' : ' · uncharted') + ' · yield x' + site.value.toFixed(1), x + 22, y + 58);
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(siteFlavor(site), x + 22, y + 82);
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('Docked: the reactor clock is held while you decide.', x + 22, y + 104);

  if (game.cardView === 'upgrades') {
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText('Workshop · scrap ' + game.ship.scrap, x + 22, y + 134);
    let by = y + 148;
    UPGRADES.forEach((up, i) => {
      const level = game.ship.upgrades[up.id];
      const cost = upgradeCost(level, up.base);
      button(ctx, game, x + 22, by, w - 44, 52, 'upgrade', (i + 1) + '. ' + up.name + ' Lv' + level + ' to Lv' + (level + 1) + ' · ' + cost + ' scrap', {
        align: 'left', font: 14, hint: up.desc, data: up.id, disabled: game.ship.scrap < cost,
      });
      by += 62;
    });
    button(ctx, game, x + 22, by + 2, w - 44, 40, 'back', 'Back (Esc)', { font: 14 });
    return;
  }

  const choices = choicesFor(site, game.ship, game.t);
  let by = y + 122;
  choices.forEach((choice, i) => {
    button(ctx, game, x + 22, by, w - 44, 58, 'choice', (i + 1) + '. ' + choice.label, {
      align: 'left', font: 16, hint: choice.hint, data: choice.id, disabled: !choice.enabled,
    });
    by += 68;
  });
  if (site.kind === 'gate') {
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(gateHint(game.ship), x + 22, by + 8);
    by += 22;
  }
  button(ctx, game, x + 22, by + 4, w - 44, 40, 'close', 'Undock (E or Esc)', { font: 14 });
}

export function drawChart(ctx, game) {
  // Near-opaque: the chart is a working map, and the HUD ghosting through
  // it made both layers harder to read.
  ctx.fillStyle = 'rgba(3,5,12,0.97)';
  ctx.fillRect(0, 0, VIEW_W - LOG_W, VIEW_H);
  const x = 40;
  const y = 36;
  const w = VIEW_W - LOG_W - 80;
  const h = VIEW_H - 110;
  ctx.fillStyle = 'rgba(5,8,18,0.99)';
  ctx.fillRect(x, y, w, h);
  panel(ctx, x, y, w, h);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText('HOLLOW DEEP CHART', x + 20, y + 34);
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Click a site to set a waypoint. The clock keeps running. C or Tab closes.', x + 20, y + 56);

  const mx = x + 24;
  const my = y + 72;
  const mw = w - 48;
  const mh = h - 96;
  const scale = Math.min(mw / game.world.width, mh / game.world.height);
  const ox = mx + (mw - game.world.width * scale) / 2;
  const oy = my + (mh - game.world.height * scale) / 2;
  ctx.fillStyle = 'rgba(10,16,34,0.95)';
  ctx.fillRect(ox, oy, game.world.width * scale, game.world.height * scale);
  ctx.strokeStyle = PANEL_LINE;
  ctx.strokeRect(ox + 0.5, oy + 0.5, game.world.width * scale - 1, game.world.height * scale - 1);
  const toMap = (wx, wy) => ({ x: ox + wx * scale, y: oy + wy * scale });

  // Range rings around home show how far the money sits.
  const home = toMap(game.world.home.x, game.world.home.y);
  ctx.strokeStyle = 'rgba(120,170,230,0.18)';
  for (const r of [1000, 1800, 2600]) {
    ctx.beginPath();
    ctx.arc(home.x, home.y, r * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (game.waypoint) {
    const sp = toMap(game.ship.x, game.ship.y);
    const wp = toMap(game.waypoint.x, game.waypoint.y);
    ctx.strokeStyle = GOLD;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y);
    ctx.lineTo(wp.x, wp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Labels are laid out as blocks and nudged apart until none overlap, so
  // clustered sites stay readable at thumbnail size. YOU never moves;
  // site labels shift around it and keep a leader line to their dot.
  const labels = [];
  const sp0 = toMap(game.ship.x, game.ship.y);
  ctx.font = '600 11px system-ui, sans-serif';
  labels.push({ you: true, p: sp0, name: 'YOU', sub: '', w: ctx.measureText('YOU').width + 10, h: 24, dx: 0, dy: 0, fixed: true });
  for (const site of game.world.sites) {
    const known = site.detected || site.charted || site.kind === 'gate';
    if (!known) continue;
    const p = toMap(site.x, site.y);
    const sub = SITE_KINDS[site.kind].label + (site.charted ? ' · charted' : '');
    ctx.font = '600 12px system-ui, sans-serif';
    const nw = ctx.measureText(site.name).width;
    ctx.font = '10.5px system-ui, sans-serif';
    const sw = ctx.measureText(sub).width;
    labels.push({ site, p, name: site.name, sub, w: Math.max(nw, sw) + 6, h: 34, dx: 0, dy: 0 });
  }
  const boxOf = (l) => ({ x0: l.p.x + l.dx - l.w / 2, x1: l.p.x + l.dx + l.w / 2, y0: l.p.y + l.dy - 24, y1: l.p.y + l.dy - 24 + l.h });
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        const a = boxOf(labels[i]);
        const b = boxOf(labels[j]);
        const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (ox <= 6 || oy <= 6) continue; // keep a clear 6px gutter
        const mover = labels[j].fixed ? labels[i] : labels[j];
        const other = mover === labels[i] ? labels[j] : labels[i];
        // Push along the smaller overlap axis, away from the other label.
        if (oy <= ox) mover.dy += (mover.p.y + mover.dy >= other.p.y + other.dy ? 1 : -1) * (oy + 2);
        else mover.dx += (mover.p.x + mover.dx >= other.p.x + other.dx ? 1 : -1) * (ox + 2);
        moved = true;
      }
    }
    if (!moved) break;
  }

  for (const l of labels) {
    if (l.you) continue;
    const site = l.site;
    const p = l.p;
    ctx.fillStyle = SITE_KINDS[site.kind].color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, site.kind === 'gate' ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    if (site.hasFragment && !site.fragmentTaken && site.charted) {
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (Math.abs(l.dx) > 4 || Math.abs(l.dy) > 4) {
      ctx.strokeStyle = 'rgba(157,184,216,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + l.dx, p.y + l.dy - 6);
      ctx.stroke();
    }
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = site.charted ? '#bfe3ff' : '#ffe9a8';
    ctx.fillText(l.name, p.x + l.dx, p.y - 12 + l.dy);
    ctx.font = '10.5px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(l.sub, p.x + l.dx, p.y + 20 + l.dy);
    game.buttons.push({ x: p.x - 16, y: p.y - 16, w: 32, h: 32, id: 'chartSite', data: site.id });
  }

  const sp = toMap(game.ship.x, game.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('YOU', sp.x, sp.y - 10);

  const unknown = chartableSites(game.world).filter((s) => !s.detected && !s.charted).length;
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText(unknown + ' sites still uncharted. Scan pulses and deep scans find them.', x + 20, y + h - 16);
}

export function drawTitle(ctx, game) {
  const w = 620;
  const h = 470;
  const x = (VIEW_W - LOG_W) / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  ctx.fillStyle = 'rgba(3,5,12,0.45)';
  ctx.fillRect(0, 0, VIEW_W - LOG_W, VIEW_H);
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.font = '700 52px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('HOLLOW CHART', x + w / 2, y + 76);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = ACCENT;
  ctx.fillText('a cartographer run through the Hollow Deep', x + w / 2, y + 104);
  ctx.font = '14.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('The reactor window is open for five minutes. Chart the Deep, recover', x + w / 2, y + 138);
  ctx.fillText('five artifact fragments, and take the Exit Gate before it closes.', x + w / 2, y + 160);
  ctx.fillText('Fuel is route money: farther sites pay better, and every burn counts.', x + w / 2, y + 182);

  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const controls = [
    'WASD / arrows: thrust (the ship drifts, brake with thrust)',
    'Shift: boost · Space: scan pulse · E: survey a site',
    'Click a site: waypoint · C: chart map · F: burn 20 scrap for fuel',
    'P: pause · R: new run · M: mute',
  ];
  controls.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 222 + i * 24));

  button(ctx, game, x + w / 2 - 130, y + 338, 260, 54, 'start', 'START SURVEY', { font: 19 });
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Enter also starts · seed ' + game.world.seed + ' · add ?seed=N for a fixed sector', x + w / 2, y + 424);
}

export function drawEnd(ctx, game) {
  const w = 600;
  const h = 430;
  const x = (VIEW_W - LOG_W) / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  ctx.fillStyle = 'rgba(3,5,12,0.6)';
  ctx.fillRect(0, 0, VIEW_W - LOG_W, VIEW_H);
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  const won = game.state === 'won';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.fillStyle = won ? ACCENT : '#ff9a7a';
  ctx.fillText(won ? 'CHART COMPLETE' : game.endTitle, x + w / 2, y + 66);
  ctx.font = '14.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(game.endLine, x + w / 2, y + 98);

  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const rows = [
    ['Sites charted', chartedCount(game.world) + ' / ' + chartableSites(game.world).length],
    ['Fragments', game.ship.fragments + ' / ' + FRAGMENTS_NEEDED],
    ['Scrap banked', String(game.ship.scrap)],
    ['Hull remaining', Math.round(game.ship.hull) + ' / ' + game.ship.hullMax],
    ['Fuel remaining', Math.round(game.ship.fuel) + ' / ' + game.ship.fuelMax],
    ['Mission time', 'T+' + fmtClock(game.elapsed)],
  ];
  rows.forEach((row, i) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.fillText(row[0], x + 90, y + 146 + i * 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(row[1], x + w - 90, y + 146 + i * 28);
  });
  ctx.textAlign = 'center';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('SCORE ' + game.score, x + w / 2, y + 338);
  button(ctx, game, x + w / 2 - 130, y + 356, 260, 48, 'restart', 'NEW SURVEY (R)', { font: 17 });
}

export function drawPause(ctx, game) {
  ctx.fillStyle = 'rgba(3,5,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W - LOG_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('PAUSED', (VIEW_W - LOG_W) / 2, VIEW_H / 2 - 10);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('P or Esc resumes · R starts a new run', (VIEW_W - LOG_W) / 2, VIEW_H / 2 + 22);
}
