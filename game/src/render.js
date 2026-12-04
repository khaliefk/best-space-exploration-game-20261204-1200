// Rendering the Hollow Deep: parallax stars, readable planets, a ship with
// a clear silhouette, scan pulses, and thrust particles. Everything is
// drawn with canvas shapes; there are no image files.
import { VIEW_W, VIEW_H, LOG_W, SITE_KINDS } from './config.js';
import { makeRng, hash2, clamp, dist } from './random.js';
import { shipSpeed } from './ship.js';

export const PLAY_CX = (VIEW_W - LOG_W) / 2;
export const PLAY_CY = VIEW_H / 2;

export function worldToScreen(game, wx, wy) {
  return { x: wx - game.cam.x + PLAY_CX, y: wy - game.cam.y + PLAY_CY };
}

export function screenToWorld(game, sx, sy) {
  return { x: sx - PLAY_CX + game.cam.x, y: sy - PLAY_CY + game.cam.y };
}

function drawStars(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#070b1d');
  grad.addColorStop(0.55, '#05070f');
  grad.addColorStop(1, '#0a0d22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Faint nebula wash fixed to the world so travel feels like travel.
  for (let i = 0; i < 7; i++) {
    const wx = hash2(i, 77, game.world.seed) * game.world.width;
    const wy = hash2(i, 31, game.world.seed) * game.world.height;
    const p = worldToScreen(game, wx, wy);
    const r = 420 + hash2(i, 9, game.world.seed) * 380;
    if (p.x < -r || p.y < -r || p.x > VIEW_W + r || p.y > VIEW_H + r) continue;
    const hues = ['rgba(70,90,180,0.10)', 'rgba(150,70,170,0.08)', 'rgba(40,140,160,0.08)'];
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, hues[i % hues.length]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }

  const layers = [
    { cell: 90, parallax: 0.25, size: 1.2, alpha: 0.55 },
    { cell: 140, parallax: 0.5, size: 1.7, alpha: 0.8 },
    { cell: 210, parallax: 0.8, size: 2.3, alpha: 1 },
  ];
  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li];
    const ox = game.cam.x * layer.parallax;
    const oy = game.cam.y * layer.parallax;
    const x0 = Math.floor(ox / layer.cell) - 1;
    const y0 = Math.floor(oy / layer.cell) - 1;
    const cols = Math.ceil(VIEW_W / layer.cell) + 3;
    const rows = Math.ceil(VIEW_H / layer.cell) + 3;
    for (let cx = x0; cx < x0 + cols; cx++) {
      for (let cy = y0; cy < y0 + rows; cy++) {
        const h = hash2(cx, cy, game.world.seed + li * 101);
        if (h < 0.35) continue;
        const sx = cx * layer.cell + h * layer.cell - ox;
        const sy = cy * layer.cell + hash2(cy, cx, game.world.seed + li * 57) * layer.cell - oy;
        const tw = 0.75 + 0.25 * Math.sin(game.t * 2 + h * 20);
        ctx.globalAlpha = layer.alpha * tw;
        ctx.fillStyle = h > 0.92 ? '#cfe6ff' : '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, layer.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function planetBody(ctx, site, x, y, t) {
  const r = site.radius;
  const rng = makeRng(site.seed);
  const palettes = {
    rocky: ['#e0a878', '#b97a4c', '#7d4f30'],
    gas: ['#a8cdf2', '#6f9fd8', '#3f6ea8'],
    ice: ['#eaf9ff', '#bfe8f2', '#7fb6cc'],
    jungle: ['#9fe8a8', '#4fae62', '#256b3c'],
    lava: ['#ffb37a', '#e25822', '#571f10'],
  };
  const pal = palettes[site.kind] || palettes.rocky;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r * 1.15);
  g.addColorStop(0, pal[0]);
  g.addColorStop(0.6, pal[1]);
  g.addColorStop(1, pal[2]);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  if (site.kind === 'gas') {
    for (let i = 0; i < 7; i++) {
      const yy = y - r + (i / 7) * r * 2 + Math.sin(t * 0.3 + i) * 2;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(30,60,110,0.18)';
      ctx.fillRect(x - r, yy, r * 2, r * 0.16);
    }
    ctx.fillStyle = 'rgba(240,140,90,0.5)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.3, y + r * 0.25, r * 0.22, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'rocky') {
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * r * 0.8;
      const cr = 3 + rng() * r * 0.14;
      ctx.fillStyle = 'rgba(60,35,18,0.35)';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,200,0.25)';
      ctx.stroke();
    }
  } else if (site.kind === 'ice') {
    ctx.strokeStyle = 'rgba(90,150,180,0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 9; i++) {
      let px = x + (rng() - 0.5) * r * 1.5;
      let py = y + (rng() - 0.5) * r * 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        px += (rng() - 0.5) * r * 0.5;
        py += (rng() - 0.5) * r * 0.5;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'jungle') {
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * r * 0.78;
      ctx.fillStyle = i % 3 ? 'rgba(20,90,40,0.4)' : 'rgba(190,255,190,0.25)';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 5 + rng() * r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(90,180,230,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.25, y - r * 0.2, r * 0.3, r * 0.16, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'lava') {
    ctx.strokeStyle = 'rgba(255,190,80,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      let px = x + (rng() - 0.5) * r * 1.4;
      let py = y + (rng() - 0.5) * r * 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        px += (rng() - 0.5) * r * 0.55;
        py += (rng() - 0.5) * r * 0.55;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 1.5);
    glow.addColorStop(0, 'rgba(255,110,40,0.18)');
    glow.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
  }

  // Terminator shadow so the planet reads as a sphere.
  const shade = ctx.createLinearGradient(x - r, y, x + r, y);
  shade.addColorStop(0.55, 'rgba(0,0,10,0)');
  shade.addColorStop(1, 'rgba(0,0,10,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  ctx.strokeStyle = 'rgba(190,225,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawSite(ctx, game, site) {
  const p = worldToScreen(game, site.x, site.y);
  const margin = site.radius + 320;
  if (p.x < -margin || p.y < -margin || p.x > VIEW_W + margin || p.y > VIEW_H + margin) return;
  const t = game.t;
  const known = site.detected || site.charted;

  if (!known && site.kind !== 'gate') {
    // Undiscovered: only a whisper of light when close.
    const d = dist(game.ship.x, game.ship.y, site.x, site.y);
    if (d < 700) {
      ctx.globalAlpha = clamp(1 - d / 700, 0, 0.5);
      ctx.fillStyle = '#9db8d8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    return;
  }

  switch (site.kind) {
    case 'rocky':
    case 'gas':
    case 'ice':
    case 'jungle':
    case 'lava':
      planetBody(ctx, site, p.x, p.y, t);
      break;
    case 'station': {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 0.15);
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      const blink = Math.sin(t * 3) > 0 ? '#8affc1' : '#2c6b4a';
      ctx.fillStyle = blink;
      ctx.beginPath();
      ctx.arc(p.x + 34, p.y, 3, 0, Math.PI * 2);
      ctx.arc(p.x - 34, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'derelict': {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(0.7 + Math.sin(t * 0.2) * 0.03);
      ctx.fillStyle = '#8fa0b5';
      ctx.beginPath();
      ctx.moveTo(-34, -8);
      ctx.lineTo(10, -14);
      ctx.lineTo(30, -4);
      ctx.lineTo(18, 4);
      ctx.lineTo(-20, 10);
      ctx.lineTo(-38, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5d6d82';
      ctx.fillRect(-6, -20, 16, 10);
      ctx.fillStyle = '#39465a';
      ctx.fillRect(22, -2, 14, 6);
      ctx.fillStyle = Math.sin(t * 1.4) > 0.6 ? '#ff9a5c' : '#3a2c22';
      ctx.beginPath();
      ctx.arc(-14, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'pulsar': {
      const beamA = t * 0.9 + site.phase;
      for (const dir of [beamA, beamA + Math.PI]) {
        const grad = ctx.createLinearGradient(p.x, p.y, p.x + Math.cos(dir) * 420, p.y + Math.sin(dir) * 420);
        grad.addColorStop(0, 'rgba(155,231,255,0.5)');
        grad.addColorStop(1, 'rgba(155,231,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(dir - 0.05) * 420, p.y + Math.sin(dir - 0.05) * 420);
        ctx.lineTo(p.x + Math.cos(dir + 0.05) * 420, p.y + Math.sin(dir + 0.05) * 420);
        ctx.closePath();
        ctx.fill();
      }
      const core = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 30);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.4, '#9be7ff');
      core.addColorStop(1, 'rgba(155,231,255,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'blackhole': {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 0.5);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const rr = 52 + Math.sin(t * 2 + i) * 5;
        ctx.fillStyle = i % 3 ? 'rgba(255,170,90,0.75)' : 'rgba(201,167,255,0.75)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.42, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,170,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 36, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'nebula': {
      const rng = makeRng(site.seed);
      for (let i = 0; i < 9; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng() * site.radius * 0.6;
        const rr = site.radius * (0.35 + rng() * 0.4);
        const g = ctx.createRadialGradient(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, rr);
        g.addColorStop(0, i % 2 ? 'rgba(255,120,190,0.16)' : 'rgba(120,140,255,0.16)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'asteroid': {
      for (const rock of site.rocks) {
        ctx.save();
        ctx.translate(p.x + rock.x, p.y + rock.y);
        ctx.rotate(rock.rot);
        ctx.fillStyle = '#a08b62';
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const rr = rock.r * (0.7 + hash2(i, rock.r * 10 | 0, site.seed) * 0.5);
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,45,25,0.6)';
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'comet': {
      const dirx = -Math.sin(site.phase + t * site.orbitSpeed);
      const diry = Math.cos(site.phase + t * site.orbitSpeed) * 0.72;
      const len = Math.hypot(dirx, diry) || 1;
      for (let i = 0; i < 12; i++) {
        const back = i * 13;
        const wob = Math.sin(t * 3 + i) * 3;
        ctx.globalAlpha = 0.5 - i * 0.035;
        ctx.fillStyle = '#aef3ff';
        ctx.beginPath();
        ctx.arc(p.x - (dirx / len) * back + wob, p.y - (diry / len) * back, 12 - i * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#eafcff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'gate': {
      const ready = game.gateReady;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 0.25);
      ctx.strokeStyle = ready ? '#8affc1' : '#4a6b5a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 58;
        const py = Math.sin(a) * 58;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      if (ready) {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 52);
        g.addColorStop(0, 'rgba(138,255,193,0.4)');
        g.addColorStop(1, 'rgba(138,255,193,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 52, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default:
      break;
  }

  // Label for detected sites, with a fragment marker when one waits here.
  if (known || site.kind === 'gate') {
    const labelY = p.y - site.radius - 14;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5,8,18,0.65)';
    const label = site.name;
    const w = ctx.measureText(label).width + 14;
    ctx.fillRect(p.x - w / 2, labelY - 14, w, 20);
    ctx.fillStyle = site.charted ? '#bfe3ff' : '#ffe9a8';
    ctx.fillText(label, p.x, labelY);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(190,215,240,0.85)';
    ctx.fillText(SITE_KINDS[site.kind].label + (site.charted ? ' · charted' : ' · uncharted'), p.x, labelY + 15);
    if (site.hasFragment && !site.fragmentTaken && site.charted) {
      ctx.fillStyle = '#8affc1';
      ctx.beginPath();
      ctx.arc(p.x, labelY - 24, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (game.nearSite === site) {
    ctx.strokeStyle = 'rgba(138,255,193,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, site.radius + 16 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawShip(ctx, game) {
  const ship = game.ship;
  const p = worldToScreen(game, ship.x, ship.y);
  // Velocity vector: a faint line showing where the drift is taking you.
  const sp = shipSpeed(ship);
  if (sp > 20) {
    ctx.strokeStyle = 'rgba(150,200,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + ship.vx * 0.55, p.y + ship.vy * 0.55);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  if (ship.thrustLevel > 0.05) {
    const flame = 16 + ship.thrustLevel * (ship.boosting ? 34 : 22) + Math.sin(game.t * 40) * 3;
    const grad = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
    grad.addColorStop(0, 'rgba(255,240,190,0.95)');
    grad.addColorStop(0.4, 'rgba(255,150,60,0.8)');
    grad.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-11, -5);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-11, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a long survey dart with swept wings.
  ctx.fillStyle = ship.hurtFlash > 0 ? '#ff8a7a' : '#dfe9f5';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(2, -6);
  ctx.lineTo(-8, -15);
  ctx.lineTo(-13, -6);
  ctx.lineTo(-15, 0);
  ctx.lineTo(-13, 6);
  ctx.lineTo(-8, 15);
  ctx.lineTo(2, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5a7ea6';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(8, -3.4);
  ctx.lineTo(8, 3.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath();
  ctx.arc(4, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, game) {
  for (const pt of game.particles) {
    const p = worldToScreen(game, pt.x, pt.y);
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1) * 0.85;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawScanPulses(ctx, game) {
  for (const pulse of game.pulses) {
    const p = worldToScreen(game, pulse.x, pulse.y);
    const frac = pulse.r / pulse.maxR;
    ctx.globalAlpha = (1 - frac) * 0.7;
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pulse.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = (1 - frac) * 0.25;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pulse.r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawWaypoint(ctx, game) {
  if (!game.waypoint) return;
  const shipP = worldToScreen(game, game.ship.x, game.ship.y);
  const target = worldToScreen(game, game.waypoint.x, game.waypoint.y);
  ctx.strokeStyle = 'rgba(255,215,106,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(shipP.x, shipP.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(target.x, target.y, 12 + Math.sin(game.t * 5) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  const d = Math.round(dist(game.ship.x, game.ship.y, game.waypoint.x, game.waypoint.y));
  // Sit above the site's own label, clear of big planet discs.
  const wpSite = game.world.sites.find((s) => s.id === game.waypoint.siteId);
  const lift = wpSite ? wpSite.radius + 34 : 20;
  ctx.fillText(game.waypoint.name + ' · ' + d + 'u · ~' + game.waypoint.fuelEst.toFixed(0) + ' fuel', target.x, target.y - lift);
}

export function drawWorld(ctx, game) {
  drawStars(ctx, game);
  for (const site of game.world.sites) {
    if (site.kind === 'nebula') drawSite(ctx, game, site);
  }
  drawWaypoint(ctx, game);
  for (const site of game.world.sites) {
    if (site.kind !== 'nebula') drawSite(ctx, game, site);
  }
  drawScanPulses(ctx, game);
  drawParticles(ctx, game);
  drawShip(ctx, game);
}
