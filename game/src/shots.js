// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from a
// fresh world for a fixed number of steps, steered by a simple autopilot (thrust toward the
// nearest unscanned world, brake when close, scan when in range), so the frame is what a short
// game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
/** How far ahead, in seconds, the autopilot checks each way it could move: the play scene's pilot
 * looks well ahead and keeps all its lives; the end scene's looks only a moment ahead, so it is
 * caught out once the asteroids speed up, as a hurried player is. */
const HORIZON_PLAY = 0.7;
const HORIZON_END = 0.25;
const SAMPLE = 1 / 30;
/** The sidestep directions the pilot considers when its preferred heading is unsafe. */
const SIDESTEPS = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
  { x: 0.7, y: 0.7 }, { x: -0.7, y: -0.7 },
];
/** Extra room, each side, it keeps between the ship and an asteroid. */
const MARGIN = 10;

/** Seconds until moving in `direction` runs the ship into an asteroid; Infinity when it never does. */
function timeToHit(state, direction, horizon) {
  const ship = state.ship;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = ship.x + direction.x * 200 * t;
    const y = ship.y + direction.y * 200 * t;
    for (let index = 0; index < state.asteroids.length; index += 1) {
      const a = state.asteroids[index];
      const ax = a.x + a.vx * t;
      const ay = a.y + a.vy * t;
      const dx = ax - x;
      const dy = ay - y;
      const minDist = a.r + 14 + MARGIN;
      if (dx * dx + dy * dy < minDist * minDist) return t;
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the nearest unscanned world (or the centre); else the one that is hit last. */
function autopilot(state, horizon) {
  const ship = state.ship;
  let target = null;
  let bestDist = Infinity;
  for (const p of state.planets) {
    if (p.hidden && !state.discovery.riftCharted) continue;
    if (p.scanned && p.landed) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      target = p;
    }
  }
  const tx = target === null ? 1600 : target.x;
  const ty = target === null ? 1200 : target.y;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  // The pilot thrusts along the shortest way to its target; the asteroid check below only decides
  // whether a sidestep is worth it, so the vertical component stays as computed.
  const wanted = { x: dx / len, y: dy / len };
  let best = wanted;
  let bestTime = timeToHit(state, wanted, horizon);
  for (let index = 0; index < SIDESTEPS.length && bestTime !== Infinity; index += 1) {
    const time = timeToHit(state, SIDESTEPS[index], horizon);
    if (time > bestTime) {
      bestTime = time;
      best = SIDESTEPS[index];
    }
  }
  return best;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, null, false, 0);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state, horizon), false, 0) & EVENT_OVER) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}