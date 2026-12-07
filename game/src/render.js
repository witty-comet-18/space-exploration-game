// Drawing only: the world's state in, pixels out. The 1280x720 viewport is scaled to fit the
// window and centred, the margin filled with the backdrop colour; inside it the camera follows
// the ship across the 3200x2400 star map. Everything is drawn in code: planets are gradients,
// circles, arcs and rotated ellipses; the ship is a polygon; the panels are rectangles and text.
import { FIELD, FONT, PALETTE, SHIP, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 120, line: 30, bottom: 64 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const worldsLabel = cachedLabel('Worlds surveyed ');
  const fuelLabel = cachedLabel('Fuel ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  // ---- the star map ----

  function drawSpace(state, camera) {
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Nebulae: three soft radial washes fixed to the world, so they slide past as you fly.
    for (let i = 0; i < PALETTE.nebula.length; i += 1) {
      const nx = (i * 1100 + 300) % WORLD.width;
      const ny = (i * 700 + 200) % WORLD.height;
      const sx = nx - camera.x;
      const sy = ny - camera.y;
      if (sx < -600 || sx > FIELD.width + 600 || sy < -600 || sy > FIELD.height + 600) continue;
      const g = context.createRadialGradient(sx, sy, 0, sx, sy, 520);
      g.addColorStop(0, PALETTE.nebula[i] + '55');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = g;
      context.fillRect(sx - 520, sy - 520, 1040, 1040);
    }

    // Stars: fixed world positions, a few brighter than others.
    context.fillStyle = '#dfe6f2';
    for (const star of state.stars) {
      const sx = star.x - camera.x;
      const sy = star.y - camera.y;
      if (sx < -4 || sx > FIELD.width + 4 || sy < -4 || sy > FIELD.height + 4) continue;
      context.globalAlpha = star.bright;
      context.fillRect(sx, sy, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  // ---- planets: each kind drawn its own way ----

  function drawPlanet(p, camera, time) {
    const sx = p.x - camera.x;
    const sy = p.y - camera.y;
    const r = p.r;
    if (sx < -r - 200 || sx > FIELD.width + r + 200 || sy < -r - 200 || sy > FIELD.height + r + 200) return;

    // A soft halo first, in the planet's own colour.
    const halo = context.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 2.2);
    halo.addColorStop(0, p.color + '33');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = halo;
    context.fillRect(sx - r * 2.2, sy - r * 2.2, r * 4.4, r * 4.4);

    if (p.kind === 'anomaly') {
      // The Rift: a dark core with a swirling ring of light, folded and wrong.
      context.save();
      context.translate(sx, sy);
      context.rotate(time * 0.4);
      for (let i = 0; i < 3; i += 1) {
        context.strokeStyle = i === 1 ? '#c9a6ff' : p.color;
        context.lineWidth = 3 - i;
        context.beginPath();
        context.ellipse(0, 0, r * (1.6 + i * 0.5), r * (0.5 + i * 0.2), i * 0.9 + time * 0.2, 0, Math.PI * 2);
        context.stroke();
      }
      const core = context.createRadialGradient(0, 0, 0, 0, 0, r);
      core.addColorStop(0, '#000000');
      core.addColorStop(0.7, '#1a0533');
      core.addColorStop(1, p.color2);
      context.fillStyle = core;
      context.beginPath();
      context.arc(0, 0, r, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }

    if (p.kind === 'gas') {
      // Halcyon: banded storms — horizontal stripes clipped to the disc, plus a ring.
      context.save();
      context.beginPath();
      context.arc(sx, sy, r, 0, Math.PI * 2);
      context.clip();
      const g = context.createLinearGradient(sx, sy - r, sx, sy + r);
      g.addColorStop(0, p.color);
      g.addColorStop(0.5, p.color2);
      g.addColorStop(1, p.color);
      context.fillStyle = g;
      context.fillRect(sx - r, sy - r, r * 2, r * 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = -3; i <= 3; i += 2) context.fillRect(sx - r, sy + i * r * 0.28 - r * 0.06, r * 2, r * 0.12);
      // The great spot: a slow-drifting ellipse.
      context.fillStyle = 'rgba(180,60,40,0.5)';
      context.beginPath();
      context.ellipse(sx + Math.sin(time * 0.1) * r * 0.3, sy + r * 0.25, r * 0.28, r * 0.14, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
      drawRing(sx, sy, r, 'rgba(216,163,92,0.5)');
      return;
    }

    if (p.kind === 'station') {
      // Meridian Station: a small hull with rotating solar wings and a dock light.
      context.save();
      context.translate(sx, sy);
      context.rotate(time * 0.15);
      context.fillStyle = p.color2;
      context.fillRect(-r * 1.8, -r * 0.18, r * 3.6, r * 0.36);
      context.fillStyle = p.color;
      context.fillRect(-r * 0.5, -r * 0.5, r, r);
      context.fillStyle = '#f2c94c';
      const blink = Math.floor(time * 2) % 2 === 0;
      if (blink) context.fillRect(-2, -r * 0.5 - 6, 4, 4);
      context.restore();
      return;
    }

    // The round worlds: rocky, ocean, green, ice, industrial — each with its own surface.
    const g = context.createRadialGradient(sx - r * 0.4, sy - r * 0.4, r * 0.1, sx, sy, r);
    g.addColorStop(0, p.color);
    g.addColorStop(1, p.color2);
    context.fillStyle = g;
    context.beginPath();
    context.arc(sx, sy, r, 0, Math.PI * 2);
    context.fill();

    context.save();
    context.beginPath();
    context.arc(sx, sy, r, 0, Math.PI * 2);
    context.clip();
    if (p.kind === 'rocky') {
      // Cinder: dark maria and a glowing lava tube.
      context.fillStyle = 'rgba(40,10,5,0.5)';
      context.beginPath();
      context.arc(sx - r * 0.3, sy + r * 0.2, r * 0.4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(sx + r * 0.35, sy - r * 0.3, r * 0.25, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#ff6a3d';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(sx - r * 0.8, sy + r * 0.5);
      context.quadraticCurveTo(sx, sy + r * 0.1, sx + r * 0.7, sy + r * 0.6);
      context.stroke();
    } else if (p.kind === 'ocean') {
      // Thalassa: one continent and a polar cap.
      context.fillStyle = '#3fae5a';
      context.beginPath();
      context.ellipse(sx + r * 0.2, sy - r * 0.1, r * 0.45, r * 0.3, 0.4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.7)';
      context.beginPath();
      context.ellipse(sx, sy - r * 0.9, r * 0.5, r * 0.18, 0, 0, Math.PI * 2);
      context.fill();
    } else if (p.kind === 'green') {
      // Vergil: canopy patches and a thin atmosphere rim.
      context.fillStyle = 'rgba(20,80,40,0.6)';
      for (let i = 0; i < 5; i += 1) {
        const a = i * 1.7 + 0.5;
        context.beginPath();
        context.ellipse(sx + Math.cos(a) * r * 0.5, sy + Math.sin(a) * r * 0.5, r * 0.3, r * 0.18, a, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = 'rgba(160,220,255,0.35)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(sx, sy, r + 2, 0, Math.PI * 2);
      context.stroke();
    } else if (p.kind === 'ice') {
      // Nox: crevasse lines across a pale shell.
      context.strokeStyle = 'rgba(60,90,120,0.6)';
      context.lineWidth = 1.5;
      for (let i = 0; i < 4; i += 1) {
        const a = i * 1.4 + 0.3;
        context.beginPath();
        context.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
        context.lineTo(sx - Math.cos(a) * r * 0.3, sy - Math.sin(a) * r * 0.6);
        context.stroke();
      }
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.beginPath();
      context.arc(sx - r * 0.3, sy - r * 0.3, r * 0.3, 0, Math.PI * 2);
      context.fill();
    } else if (p.kind === 'industrial') {
      // The Forge: strip-mined bands and a lit mining rig.
      context.fillStyle = 'rgba(30,32,38,0.55)';
      for (let i = -2; i <= 2; i += 2) context.fillRect(sx - r, sy + i * r * 0.3 - r * 0.08, r * 2, r * 0.16);
      context.fillStyle = '#ffb347';
      context.fillRect(sx + r * 0.3, sy - r * 0.15, 3, 3);
      context.fillRect(sx - r * 0.5, sy + r * 0.4, 3, 3);
    }
    // Night side: a shadow wash on the side away from the map's centre.
    const shade = context.createLinearGradient(sx - r, sy, sx + r, sy);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.45)');
    context.fillStyle = shade;
    context.fillRect(sx - r, sy - r, r * 2, r * 2);
    context.restore();

    if (p.moon) {
      // A moon orbiting the gas giant and the ocean world.
      const mx = sx + Math.cos(p.moonAngle + time * 0.3) * (r + 26);
      const my = sy + Math.sin(p.moonAngle + time * 0.3) * (r + 26) * 0.4;
      context.fillStyle = '#aab4c4';
      context.beginPath();
      context.arc(mx, my, 5, 0, Math.PI * 2);
      context.fill();
    }
    if (p.kind === 'ice' || p.kind === 'industrial') drawRing(sx, sy, r, 'rgba(154,160,171,0.35)');
  }

  function drawRing(sx, sy, r, color) {
    context.save();
    context.translate(sx, sy);
    context.rotate(-0.35);
    context.strokeStyle = color;
    context.lineWidth = 4;
    context.beginPath();
    context.ellipse(0, 0, r * 1.7, r * 0.5, 0, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  function drawAsteroid(a, camera) {
    const sx = a.x - camera.x;
    const sy = a.y - camera.y;
    if (sx < -40 || sx > FIELD.width + 40 || sy < -40 || sy > FIELD.height + 40) return;
    context.save();
    context.translate(sx, sy);
    context.rotate(a.spin);
    context.fillStyle = '#6b6f78';
    context.beginPath();
    // A lumpy polygon: seven vertices, each a fixed fraction of the radius.
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      const rad = a.r * (0.7 + 0.3 * Math.sin(a.seed + i * 2.3));
      const px = Math.cos(angle) * rad;
      const py = Math.sin(angle) * rad;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.arc(a.r * 0.25, a.r * 0.15, a.r * 0.3, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawShip(state, camera, time) {
    const ship = state.ship;
    const sx = ship.x - camera.x;
    const sy = ship.y - camera.y;
    context.save();
    context.translate(sx, sy);
    context.rotate(ship.angle);
    // Exhaust flame while thrusting: a flickering triangle behind the hull.
    if (state.thrusting) {
      const flicker = 0.7 + 0.3 * Math.sin(time * 40);
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(-SHIP.radius - 2, -5);
      context.lineTo(-SHIP.radius - 14 * flicker - 6, 0);
      context.lineTo(-SHIP.radius - 2, 5);
      context.closePath();
      context.fill();
    }
    // The hull: a slender survey ship, nose along +x.
    context.fillStyle = ship.hitTimer > 0 && Math.floor(time * 10) % 2 === 1 ? PALETTE.warn : PALETTE.ship;
    context.beginPath();
    context.moveTo(SHIP.radius + 4, 0);
    context.lineTo(-SHIP.radius, -SHIP.radius * 0.7);
    context.lineTo(-SHIP.radius * 0.5, 0);
    context.lineTo(-SHIP.radius, SHIP.radius * 0.7);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipDark;
    context.beginPath();
    context.arc(SHIP.radius * 0.3, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  // ---- HUD ----

  function drawBar(x, y, width, height, fraction, color, label) {
    context.fillStyle = 'rgba(0,0,0,0.5)';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x + 2, y + 2, Math.max(0, (width - 4) * Math.min(1, fraction)), height - 4);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(label, x, y - 6, 13, PALETTE.muted, 'left');
  }

  function drawHud(state) {
    const ship = state.ship;
    // Fuel and hull bars, top left.
    drawBar(24, 30, 260, 16, ship.fuel / 200, ship.fuel <= 20 ? PALETTE.warn : PALETTE.fuel, fuelLabel(Math.floor(ship.fuel)));
    drawBar(24, 70, 260, 16, ship.hull / 100, ship.hull <= 30 ? PALETTE.warn : PALETTE.hull, 'HULL ' + Math.floor(ship.hull));

    // Score and goal, top right.
    text(scoreLabel(state.score), FIELD.width - 24, 34, 24, PALETTE.text, 'right');
    text(worldsLabel(state.landedCount), FIELD.width - 24, 62, 16, PALETTE.muted, 'right');
    text('Goal: land on 6 worlds, then dock at Meridian Station', FIELD.width - 24, 84, 14, PALETTE.goal, 'right');

    // Warnings.
    if (state.fuelFlash > 0) text('OUT OF FUEL — DRIFTING', FIELD.width / 2, 120, 22, PALETTE.warn, 'center');
    if (state.landedCount === 0 && state.elapsed < 12) {
      text('WASD / arrows: thrust · F: FTL jump · E: scan · P: pause', FIELD.width / 2, FIELD.height - 24, 16, PALETTE.muted, 'center');
    }

    // Scan progress ring around the ship while scanning.
    if (state.scanTarget !== null && state.scanProgress > 0) {
      const sx = ship.x - state.camera.x;
      const sy = ship.y - state.camera.y;
      context.strokeStyle = PALETTE.ship;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(sx, sy, SHIP.radius + 10, -Math.PI / 2, -Math.PI / 2 + state.scanProgress * Math.PI * 2);
      context.stroke();
    }

    drawCaptainLog(state);
    drawMinimap(state);
  }

  /** The captain's log: the last few entries, bottom left, fading with age. */
  function drawCaptainLog(state) {
    const entries = state.messages;
    const shown = Math.min(4, entries.length);
    for (let i = 0; i < shown; i += 1) {
      const age = shown - 1 - i; // 0 for the newest
      context.globalAlpha = 1 - age * 0.22;
      text(entries[entries.length - 1 - i], 24, FIELD.height - 24 - age * 22, 15, age === 0 ? PALETTE.text : PALETTE.muted, 'left');
    }
    context.globalAlpha = 1;
  }

  function drawMinimap(state) {
    const mw = 200;
    const mh = 150;
    const mx = FIELD.width - mw - 16;
    const my = FIELD.height - mh - 16;
    context.fillStyle = 'rgba(5,7,13,0.75)';
    context.fillRect(mx, my, mw, mh);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(mx + 0.5, my + 0.5, mw, mh);
    const kx = mw / WORLD.width;
    const ky = mh / WORLD.height;
    for (const p of state.planets) {
      if (p.hidden && !state.discovery.riftCharted) continue;
      context.fillStyle = p.scanned ? p.color : PALETTE.muted;
      const px = mx + p.x * kx;
      const py = my + p.y * ky;
      context.beginPath();
      context.arc(px, py, p.kind === 'gas' ? 4 : 3, 0, Math.PI * 2);
      context.fill();
      if (p.landed) {
        context.strokeStyle = PALETTE.goal;
        context.beginPath();
        context.arc(px, py, 6, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // The ship: a bright dot.
    const ship = state.ship;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(mx + ship.x * kx, my + ship.y * ky, 2.5, 0, Math.PI * 2);
    context.fill();
    text('STAR MAP', mx + 6, my + 12, 11, PALETTE.muted, 'left');
  }

  // ---- panels and screens ----

  function panelBox(title, lines, prompt) {
    const height = Math.min(FIELD.height - 40, PANEL.top + lines.length * PANEL.line + PANEL.bottom);
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, PANEL.width, height);
    text(title, FIELD.width / 2, y + 64, 40, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 19, PALETTE.muted, 'center');
    }
    if (prompt) text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.fuel, 'center');
  }

  const TITLE_LINES = [
    'You drift a lone survey ship across an unmapped quarter of the sky.',
    'Thrust costs fuel. FTL jumps cost fuel. Landings recover it — if there is any to recover.',
    'Scan worlds to reveal their data before you commit. Discoveries change the run.',
    '',
    'WASD / arrows: thrust (the ship keeps drifting — inertia is real)',
    'F: FTL jump · E: scan (hold near a world) · P: pause · land close and slow to dock',
    '',
    'Goal: survey 6 worlds, then dock at Meridian Station.',
  ];
  const PAUSED_LINES = ['The stars will wait for you.'];
  const END_LINES = ['', '', '', '', '', ''];

  function drawEndScreen(state) {
    const ship = state.ship;
    const lines = END_LINES;
    if (state.won) {
      lines[0] = 'The survey is complete. Meridian Station takes the log.';
      lines[1] = `Worlds surveyed: ${state.landedCount} · Scans: ${state.scanCount} · Jumps: ${state.jumpCount}`;
      lines[2] = `Time: ${Math.floor(state.elapsed)} s · Thrust burn: ${state.thrustCount.toFixed(1)} s`;
      lines[3] = `Final score: ${state.score}`;
      lines[4] = `Fuel left: ${Math.floor(ship.fuel)} · Hull left: ${Math.floor(ship.hull)}`;
    } else {
      lines[0] = 'The ship is lost among the stars.';
      lines[1] = `Worlds surveyed: ${state.landedCount} · Scans: ${state.scanCount} · Jumps: ${state.jumpCount}`;
      lines[2] = `Time: ${Math.floor(state.elapsed)} s · Thrust burn: ${state.thrustCount.toFixed(1)} s`;
      lines[3] = `Final score: ${state.score}`;
      lines[4] = `Fuel left: ${Math.floor(ship.fuel)} · Hull left: ${Math.floor(ship.hull)}`;
    }
    panelBox(state.won ? 'Survey complete' : 'Ship lost', lines, 'Press Space or click to fly again');
  }

  /** Paint one frame: the map, the ship, then the HUD or a panel for the current screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const camera = state.camera;
    drawSpace(state, camera);
    for (const p of state.planets) {
      if (p.hidden && !state.discovery.riftCharted) continue;
      drawPlanet(p, camera, state.elapsed);
    }
    for (const a of state.asteroids) drawAsteroid(a, camera);
    drawShip(state, camera, state.elapsed);

    if (screen === SCREEN_TITLE) {
      panelBox('Outer Reach', TITLE_LINES, 'Press Space or click to launch');
      if (best > 0) text('Best score: ' + best, FIELD.width / 2, FIELD.height - 20, 16, PALETTE.muted, 'center');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) panelBox('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) drawEndScreen(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}