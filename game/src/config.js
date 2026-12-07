// Every tuning number, planet and colour in one place. The viewport is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size. The
// star map itself is WORLD wide — the camera follows the ship across it.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The star map: the ship is clamped inside these bounds (they bounce it back). */
export const WORLD = { width: 3200, height: 2400 };

export const SHIP = {
  radius: 14,
  thrust: 250,          // px/s^2 while a thrust key is held
  maxSpeed: 720,        // px/s, soft ceiling so long burns stay controllable
  jumpImpulse: 260,     // px/s added by an FTL jump, in the ship's facing
  hitCooldown: 1.2,     // seconds of mercy after an asteroid strike
};

/** Fuel is the core resource: thrust burns it, FTL jumps and scans spend it, landings cost it. */
export const FUEL = {
  start: 100,
  max: 200,
  thrustBurn: 5,        // per second of thrusting
  jump: 8,              // per FTL jump (Halcyon's discovery charts it down to 5)
  jumpCharted: 5,       // after the storm-currents discovery
  scan: 6,              // per completed planet scan, spent pro rata while scanning
  landing: 6,            // per landing (never taken below zero: an empty tank may still land)
};

export const HULL = {
  start: 100,
  asteroid: 10,          // per asteroid strike
  asteroidCharted: 5,    // after The Forge's mining-lanes discovery
  impact: 6,              // per hard planet impact
  impactSpeed: 320,       // px/s of closing speed before an impact hurts
  restitution: 0.55,       // planet-surface bounciness
};

/** The scanner: hold the scan key beside a world to reveal its data. */
export const SCAN = { time: 2.2, range: 190 };

/** Landing: close enough and slow enough. */
export const LANDING = { speed: 150, reach: 34 };

/** With an empty tank, this countdown runs; landing on any world resets it. */
export const ADRIFT = { seconds: 25 };

/** The goal: survey this many outer worlds, then dock at Meridian Station to finish. */
export const GOAL = { worlds: 6 };

/** Score events. */
export const SCORE = { scan: 50, rift: 1000 };

/**
 * The star map's locations. `grav` is the surface-pull strength (accel = grav * (r/d)^2),
 * `deposit` the one-time fuel a first landing yields, `science` the score a first landing pays.
 * `hidden` worlds only join the map once a discovery reveals them.
 */
export const PLANETS = [
  {
    id: 'home', name: 'Meridian Station', kind: 'station', x: 400, y: 1200, r: 30,
    grav: 60, deposit: 0, science: 0, hazard: 1,
    composition: 'Fleet forward base, crewed', note: 'Docking here tops the tanks off.',
    color: '#5fd3d0', color2: '#1d5e66',
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'rocky', x: 1050, y: 500, r: 42,
    grav: 150, deposit: 35, science: 120, hazard: 3,
    composition: 'Dead rock, iron core, lava tubes', note: 'Thermal vents under the crust.',
    color: '#e2703a', color2: '#6e2a18',
  },
  {
    id: 'thalassa', name: 'Thalassa', kind: 'ocean', x: 1750, y: 1750, r: 46,
    grav: 160, deposit: 20, science: 200, hazard: 2,
    composition: 'Deep ocean, one continent, warm', note: 'Life signs below the waves.',
    color: '#2e6fd8', color2: '#123a7a',
  },
  {
    id: 'vergil', name: 'Vergil', kind: 'green', x: 2350, y: 900, r: 44,
    grav: 150, deposit: 25, science: 180, hazard: 1,
    composition: 'Living canopy, breathable air', note: 'The flora maps itself kindly.',
    color: '#3fae5a', color2: '#1d5c33',
  },
  {
    id: 'halcyon', name: 'Halcyon', kind: 'gas', x: 2850, y: 1950, r: 64,
    grav: 220, deposit: 30, science: 160, hazard: 4,
    composition: 'Gas giant, banded storms', note: 'The currents run in rings.',
    color: '#d8a35c', color2: '#8a5a30',
  },
  {
    id: 'nox', name: 'Nox', kind: 'ice', x: 1250, y: 2150, r: 38,
    grav: 130, deposit: 55, science: 140, hazard: 2,
    composition: 'Ice shell over a dark sea', note: 'Crevasses hide old caches.',
    color: '#bcd8e8', color2: '#5f83a0',
  },
  {
    id: 'forge', name: 'The Forge', kind: 'industrial', x: 2100, y: 350, r: 36,
    grav: 140, deposit: 40, science: 150, hazard: 5,
    composition: 'Strip-mined world, orbital rigs', note: 'The belt around it is busy.',
    color: '#9aa0ab', color2: '#4a4e57',
  },
  {
    id: 'rift', name: 'The Rift', kind: 'anomaly', x: 600, y: 350, r: 30,
    grav: 400, deposit: 100, science: 0, hazard: 5, hidden: true,
    composition: 'Unknown. Instruments disagree.', note: 'Something folds light here.',
    color: '#a06cff', color2: '#2a0a4a',
  },
];

/** Asteroid belts: rectangles of drifting rock, scattered by the seeded random at boot. */
export const BELTS = [
  { x: 1450, y: 1000, w: 520, h: 420, count: 12 },
  { x: 2480, y: 560, w: 420, h: 420, count: 8 },
  { x: 680, y: 1680, w: 420, h: 420, count: 8 },
];

export const PALETTE = {
  backdrop: '#05070d',
  space: '#0a0e18',
  nebula: ['#3a1d5e', '#12365e', '#5e1d3a'],
  ship: '#4fc3f7',
  shipDark: '#1d5e80',
  flame: '#ffb347',
  fuel: '#f2c94c',
  hull: '#6fe08b',
  hullLow: '#e5534b',
  panel: 'rgba(16, 22, 34, 0.88)',
  panelEdge: 'rgba(79, 195, 247, 0.35)',
  text: '#eef1f5',
  muted: '#8b93a3',
  warn: '#e5534b',
  goal: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'outer-reach.best';