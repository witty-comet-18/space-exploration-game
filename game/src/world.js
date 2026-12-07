// The game's rules and state, with no drawing and no browser in it: the ship's drift physics,
// the planets, the asteroid belts, the scanner, fuel, the captain's log and the win condition.
// step() advances one fixed step and returns what happened as bit flags. Nothing here allocates
// after createWorld returns except the captain's log entries, which are few and grow on purpose.

import { ADRIFT, BELTS, FIELD, FUEL, GOAL, HULL, LANDING, PLANETS, SCORE, SCAN, SHIP, WORLD } from './config.js';
import { ACTION_JUMP } from './input.js';

export const EVENT_LANDED = 1;     // a landing completed (first or repeat)
export const EVENT_SCAN_DONE = 2;  // a scan finished and revealed a world
export const EVENT_OVER = 4;        // the run ended, won or lost
export const EVENT_WIN = 8;         // ... and it was the win

/** What a planet knows once scanned; before that the scanner panel shows "???" for the unknowns. */
function unknownProfile(planet) {
  return { composition: 'Unknown', hazard: '?', note: 'Not yet scanned.' };
}

export function createWorld(random) {
  // ---- the star map: planets get a runtime profile (scanned or not) and landing state ----
  const planets = PLANETS.map((p) => ({
    ...p,
    profile: p.kind === 'anomaly' ? { composition: 'Unknown. Instruments disagree.', hazard: '?', note: 'Something folds light here.' } : unknownProfile(p),
    scanned: false,
    landed: false,
    visits: 0,
    deposit: p.deposit,
    ringAngle: random() * Math.PI * 2,
    moon: p.kind === 'gas' || p.kind === 'ocean',
    moonAngle: random() * Math.PI * 2,
  }));
  const byId = new Map(planets.map((p) => [p.id, p]));

  // ---- asteroid belts, scattered by the seeded random so a seed gives the same sky ----
  const asteroids = [];
  for (const belt of BELTS) {
    for (let i = 0; i < belt.count; i += 1) {
      asteroids.push({
        x: belt.x + random() * belt.w,
        y: belt.y + random() * belt.h,
        r: 8 + random() * 14,
        vx: (random() - 0.5) * 40,
        vy: (random() - 0.5) * 40,
        spin: random() * Math.PI * 2,
        spinSpeed: (random() - 0.5) * 2,
        seed: random() * 1000,
      });
    }
  }

  // ---- background stars: fixed positions, generated once ----
  const stars = [];
  for (let i = 0; i < 220; i += 1) {
    stars.push({ x: random() * WORLD.width, y: random() * WORLD.height, size: random() < 0.85 ? 1 : 2, bright: 0.4 + random() * 0.6 });
  }

  // ---- the ship ----
  const ship = {
    x: byId.get('home').x + 90,
    y: byId.get('home').y,
    vx: 0, vy: 0,
    angle: 0,               // facing, radians; thrust pushes along it
    fuel: FUEL.start,
    hull: HULL.start,
    hitTimer: 0,
    alive: true,
  };

  // ---- run state ----
  const state = {
    ship,
    planets,
    asteroids,
    stars,
    byId,
    camera: { x: 0, y: 0 },
    thrusting: false,
    scanTarget: null,       // planet id being scanned, or null
    scanProgress: 0,        // 0..1
    scannedCount: 0,
    landedCount: 0,          // distinct worlds landed on
    elapsed: 0,
    driftTimer: ADRIFT.seconds,
    fuelFlash: 0,            // seconds of "out of fuel" warning left
    hullFlash: 0,
    messages: [],            // the captain's log, newest last
    over: false,
    won: false,
    score: 0,
    discovery: {
      fuelCaches: false,     // Nox: deposits on all worlds +25%
      chartedLanes: false,   // The Forge: asteroid damage halved
      stormCurrents: false,  // Halcyon: FTL jumps cost less fuel
      riftCharted: false,    // The Rift revealed
    },
    thrustCount: 0,          // seconds thrust, for the end screen's flight statistics
    jumpCount: 0,
    scanCount: 0,
  };

  function log(text) {
    state.messages.push(text);
    if (state.messages.length > 60) state.messages.shift();
  }

  // ---- helpers the physics needs ----
  function clampToShipBounds() {
    // The map's edge is a bulkhead: bounce the ship back inside rather than losing it.
    const r = SHIP.radius;
    if (ship.x < r) { ship.x = r; ship.vx = Math.abs(ship.vx) * 0.6; }
    if (ship.x > WORLD.width - r) { ship.x = WORLD.width - r; ship.vx = -Math.abs(ship.vx) * 0.6; }
    if (ship.y < r) { ship.y = r; ship.vy = Math.abs(ship.vy) * 0.6; }
    if (ship.y > WORLD.height - r) { ship.y = WORLD.height - r; ship.vy = -Math.abs(ship.vy) * 0.6; }
  }

  /** The nearest world whose *surface* is within maxDist of (x, y), or null. */
  function nearestPlanet(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const p of planets) {
      if (p.hidden && !state.discovery.riftCharted && p.id === 'rift') continue;
      const d = Math.max(0, Math.hypot(p.x - x, p.y - y) - p.r);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function planetById(id) {
    return byId.get(id) ?? null;
  }

  // ---- the discoveries: each one changes a later rule, and the log says so ----
  function applyDiscovery(planetId) {
    const d = state.discovery;
    if (planetId === 'nox' && !d.fuelCaches) {
      d.fuelCaches = true;
      for (const p of planets) if (p.deposit > 0) p.deposit = Math.round(p.deposit * 1.25);
      log('Discovery: Nox hides fuel caches. Every world now yields more fuel on a first landing (+25%).');
      return true;
    }
    if (planetId === 'forge' && !d.chartedLanes) {
      d.chartedLanes = true;
      log('Discovery: The Forge\'s mining lanes are charted. Asteroid strikes now cost half the hull.');
      return true;
    }
    if (planetId === 'halcyon' && !d.stormCurrents) {
      d.stormCurrents = true;
      log('Discovery: Halcyon\'s storm currents ride the FTL drive. Jumps now cost less fuel.');
      return true;
    }
    if (planetId === 'rift') {
      if (!d.riftCharted) {
        d.riftCharted = true;
        log('Discovery: The Rift folds light. A hidden world has joined the star map.');
      }
      return true;
    }
    return false;
  }

  // ---- landing ----
  function tryLand() {
    const p = nearestPlanet(ship.x, ship.y, LANDING.reach + 40);
    if (p === null) return false;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > LANDING.speed) return false;

    const first = !p.landed;
    p.landed = true;
    p.visits += 1;
    // A first landing pays its full deposit and its science; a repeat landing only half a deposit.
    state.ship.fuel = Math.min(FUEL.max, state.ship.fuel + (first ? p.deposit : Math.round(p.deposit * 0.5)));
    if (first) {
      state.landedCount += 1;
      state.score += p.science;
      if (p.deposit > 0) log(`Landed at ${p.name}. Fuel caches recovered: +${p.deposit} fuel. Survey data filed: +${p.science} score.`);
      else log(`Docked at ${p.name}. Tanks topped off.`);
      applyDiscovery(p.id);
      // The goal: six worlds surveyed, then dock at Meridian Station to finish the run.
      if (p.id === 'home' && state.landedCount >= GOAL.worlds) {
        state.won = true;
        state.over = true;
      }
    }
    // Landing anywhere resets the drift countdown: the tanks are being refilled.
    state.driftTimer = ADRIFT.seconds;
    // Slow the ship to a stop on the surface: landing is a commitment.
    ship.vx = 0;
    ship.vy = 0;
    return true;
  }

  // ---- scanning ----
  /**
   * The scanner runs only while the scan key is held and the ship is in range of a world it has
   * not scanned yet. It costs fuel, spent pro rata: an empty tank stalls the scan where it is.
   * Returns true on the step a scan completes.
   */
  function updateScan(dt, scanning) {
    const p = nearestPlanet(ship.x, ship.y, SCAN.range);
    if (p === null || !scanning || p.scanned) {
      state.scanTarget = null;
      state.scanProgress = 0;
      return false;
    }
    if (state.scanTarget !== p.id) {
      state.scanTarget = p.id;
      state.scanProgress = 0;
    }
    if (ship.fuel <= 0) return false;
    ship.fuel = Math.max(0, ship.fuel - FUEL.scan * dt);
    state.scanProgress += dt / SCAN.time;
    if (state.scanProgress >= 1) {
      state.scanProgress = 0;
      p.scanned = true;
      state.scanCount += 1;
      state.scannedCount += 1;
      state.score += SCORE.scan;
      const hazardText = p.hazard >= 4 ? 'high' : p.hazard >= 3 ? 'moderate' : 'low';
      log(`Scan complete: ${p.name}. Composition: ${p.composition}. Hazard: ${hazardText}. +${SCORE.scan} score.`);
      applyDiscovery(p.id);
      // Four scans and the scanner picks up a folded signal: The Rift joins the map.
      if (state.scanCount >= 4 && !state.discovery.riftCharted) applyDiscovery('rift');
      return true;
    }
    return false;
  }

  // ---- the physics step: thrust-and-drift, gravity, asteroids, belts ----
  function stepShip(dt) {
    // Gravity from every planet: accel = grav * (r/d)^2 toward it, capped close in.
    for (const p of planets) {
      if (p.hidden && !state.discovery.riftCharted && p.id === 'rift') continue;
      const dx = p.x - ship.x;
      const dy = p.y - ship.y;
      const d = Math.max(20, Math.hypot(dx, dy));
      const a = Math.min(900, (p.grav * p.r * p.r) / (d * d));
      ship.vx += (dx / d) * a * dt;
      ship.vy += (dy / d) * a * dt;
    }

    // Thrust: accelerate along the facing; the burn costs fuel.
    state.thrusting = false;
    if (ship.fuel > 0 && state.thrustInput) {
      const angle = Math.atan2(state.thrustInput.y, state.thrustInput.x);
      ship.angle = angle;
      ship.vx += Math.cos(angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(angle) * SHIP.thrust * dt;
      const burn = FUEL.thrustBurn * dt;
      ship.fuel = Math.max(0, ship.fuel - burn);
      state.thrustCount += dt;
      state.thrusting = true;
      if (ship.fuel === 0) {
        state.fuelFlash = 2;
        log('Fuel exhausted. The ship drifts on inertia — land somewhere to resupply.');
      }
    } else if (state.thrustInput) {
      // No fuel: the ship still turns to face the thrust direction, but pushes nothing.
      ship.angle = Math.atan2(state.thrustInput.y, state.thrustInput.x);
      if (state.fuelFlash <= 0) state.fuelFlash = 1.5;
    }

    // Soft speed ceiling: beyond maxSpeed the drag bites, so long burns stay controllable.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      const k = Math.max(SHIP.maxSpeed / speed, 1 - dt * 2);
      ship.vx *= k;
      ship.vy *= k;
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    clampToShipBounds();
    if (ship.hitTimer > 0) ship.hitTimer -= dt;
  }

  function collidePlanets() {
    for (const p of planets) {
      if (p.hidden && !state.discovery.riftCharted && p.id === 'rift') continue;
      const dx = ship.x - p.x;
      const dy = ship.y - p.y;
      const d = Math.hypot(dx, dy);
      const minDist = p.r + SHIP.radius;
      if (d >= minDist || d === 0) continue;
      // Push out and reflect the velocity along the normal, losing energy: a soft landing bounce.
      const nx = dx / d;
      const ny = dy / d;
      const approach = -(ship.vx * nx + ship.vy * ny);
      ship.x = p.x + nx * minDist;
      ship.y = p.y + ny * minDist;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= (1 + HULL.restitution) * vn * nx;
        ship.vy -= (1 + HULL.restitution) * vn * ny;
      }
      if (approach > HULL.impactSpeed && ship.hitTimer <= 0) {
        const damage = state.discovery.chartedLanes ? Math.round(HULL.impact / 2) : HULL.impact;
        ship.hull = Math.max(0, ship.hull - damage);
        ship.hitTimer = SHIP.hitCooldown;
        state.hullFlash = 1;
        log(`Hard impact with ${p.name}: -${damage} hull.`);
        if (ship.hull <= 0) endRun(false);
      }
    }
  }

  function collideAsteroids(dt) {
    for (const a of asteroids) {
      // Drift, wrapping inside the belt's rectangle.
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.spin += a.spinSpeed * dt;
      for (const belt of BELTS) {
        if (a.x < belt.x) a.x += belt.w;
        if (a.x > belt.x + belt.w) a.x -= belt.w;
        if (a.y < belt.y) a.y += belt.h;
        if (a.y > belt.y + belt.h) a.y -= belt.h;
      }
      if (ship.hitTimer > 0) continue;
      const dx = ship.x - a.x;
      const dy = ship.y - a.y;
      const minDist = a.r + SHIP.radius;
      if (dx * dx + dy * dy >= minDist * minDist) continue;
      const damage = state.discovery.chartedLanes ? Math.round(HULL.asteroid / 2) : HULL.asteroid;
      ship.hull = Math.max(0, ship.hull - damage);
      ship.hitTimer = SHIP.hitCooldown;
      state.hullFlash = 1;
      // Knock the ship away from the rock, and the rock away from the ship.
      const d = Math.max(1, Math.hypot(dx, dy));
      ship.vx += (dx / d) * 120;
      ship.vy += (dy / d) * 120;
      a.vx -= (dx / d) * 30;
      a.vy -= (dy / d) * 30;
      log(`Asteroid strike: -${damage} hull.`);
      if (ship.hull <= 0) endRun(false);
    }
  }

  function endRun(won) {
    state.over = true;
    state.won = won;
    if (won) {
      state.score += SCORE.rift;
      log('Run complete: Meridian Station docks the survey. The captain\'s log is sealed.');
    } else {
      log('The survey ship is lost. The log ends here.');
    }
  }

  // ---- the FTL jump ----
  function jump() {
    if (state.over) return false;
    const cost = state.discovery.stormCurrents ? FUEL.jumpCharted : FUEL.jump;
    if (ship.fuel < cost) {
      state.fuelFlash = 1.5;
      log(`FTL jump refused: ${cost} fuel required, tank holds ${Math.floor(ship.fuel)}.`);
      return false;
    }
    ship.fuel -= cost;
    state.jumpCount += 1;
    // The jump adds impulse in the facing direction: the ship lurches, it does not teleport.
    ship.vx += Math.cos(ship.angle) * SHIP.jumpImpulse;
    ship.vy += Math.sin(ship.angle) * SHIP.jumpImpulse;
    log(`FTL jump ${state.jumpCount}: -${cost} fuel.`);
    return true;
  }

  // ---- the drift countdown: an empty tank is a slow death unless a landing resets it ----
  function updateDrift(dt) {
    if (state.over) return;
    if (ship.fuel <= 0 && state.landedCount > 0) {
      state.driftTimer -= dt;
      if (state.driftTimer <= 0) endRun(false);
    }
  }

  function reset() {
    const home = byId.get('home');
    ship.x = home.x + 90;
    ship.y = home.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.fuel = FUEL.start;
    ship.hull = HULL.start;
    ship.hitTimer = 0;
    ship.alive = true;
    for (const p of planets) {
      p.landed = false;
      p.visits = 0;
      p.scanned = false;
      p.deposit = PLANETS.find((src) => src.id === p.id).deposit;
      p.profile = p.kind === 'anomaly' ? { composition: 'Unknown. Instruments disagree.', hazard: '?', note: 'Something folds light here.' } : unknownProfile(p);
    }
    state.camera.x = 0;
    state.camera.y = 0;
    state.scanTarget = null;
    state.scanProgress = 0;
    state.scannedCount = 0;
    state.landedCount = 0;
    state.elapsed = 0;
    state.driftTimer = ADRIFT.seconds;
    state.fuelFlash = 0;
    state.hullFlash = 0;
    state.messages.length = 0;
    state.over = false;
    state.won = false;
    state.score = 0;
    state.discovery.fuelCaches = false;
    state.discovery.chartedLanes = false;
    state.discovery.stormCurrents = false;
    state.discovery.riftCharted = false;
    state.thrustCount = 0;
    state.jumpCount = 0;
    state.scanCount = 0;
    log(`Survey begins at ${home.name}. Goal: scan and land on ${GOAL.worlds} worlds, then dock here.`);
  }

  /** The input object the loop passes in: {x, y} thrust direction, or null for none. */
  state.thrustInput = null;

  /**
   * One fixed step. `input` is { x, y } (thrust direction, -1..1 each) or null, `scanning` is
   * whether the scan key is held, `actions` the ACTION_* bit flags from the input module.
   * Returns EVENT_* flags for the caller to react to.
   */
  function step(dt, input, scanning, actions) {
    if (state.over) return 0;
    state.elapsed += dt;
    state.thrustInput = input;
    let events = 0;

    if (actions & ACTION_JUMP) jump();

    stepShip(dt);
    collidePlanets();
    collideAsteroids(dt);
    updateDrift(dt);

    if (updateScan(dt, scanning)) events |= EVENT_SCAN_DONE;
    if (state.fuelFlash > 0) state.fuelFlash -= dt;
    if (state.hullFlash > 0) state.hullFlash -= dt;

    // Landing is checked continuously: close, slow, and the tanks connect.
    if (tryLand()) {
      events |= EVENT_LANDED;
      if (state.won) events |= EVENT_OVER | EVENT_WIN;
    }

    // The camera follows the ship, clamped to the world's bounds.
    state.camera.x = Math.min(Math.max(0, ship.x - FIELD.width / 2), Math.max(0, WORLD.width - FIELD.width));
    state.camera.y = Math.min(Math.max(0, ship.y - FIELD.height / 2), Math.max(0, WORLD.height - FIELD.height));

    // The drift countdown or a destroyed hull ends the run from inside the physics.
    if (state.over) events |= EVENT_OVER;
    return events;
  }

  reset();
  return { state, reset, step };
}