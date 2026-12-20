// The storm: a diagonal front sweeping up the coast behind the mail run.
// It is a line in world space (front value F = z + 0.5x); everything south-
// west of the line is inside the weather. Flying in it shakes the plane,
// tears at the hull and throws gusts into every pouch drop.

import { clamp, makeRng } from './rng.js';

export function frontValue(x, z) {
  return z + 0.5 * x;
}

export function createStorm(difficulty, seed) {
  return {
    front: -950,
    speed: difficulty.stormSpeed,
    rng: makeRng(seed * 17 + 5),
    lightningAt: 3.5,
    flash: 0,
    gustPhase: 0,
  };
}

export function stormDistance(storm, plane) {
  return (frontValue(plane.x, plane.z) - storm.front) / 1.118;
}

export function stepStorm(storm, dt, time) {
  storm.front += storm.speed * dt;
  storm.gustPhase += dt;
  if (storm.flash > 0) storm.flash = Math.max(0, storm.flash - dt);
  if (time >= storm.lightningAt) {
    storm.flash = 0.14;
    storm.lightningAt = time + 3.5 + storm.rng() * 5.5;
  }
}

export function stormEnv(storm, plane) {
  const distance = stormDistance(storm, plane);
  const inside = distance < 70;
  const near = clamp(1 - Math.max(0, distance) / 900, 0, 1);
  const gustBank = Math.sin(storm.gustPhase * 2.3) * 0.7 + Math.sin(storm.gustPhase * 5.1) * 0.3;
  const gustPitch = Math.sin(storm.gustPhase * 3.1 + 1.3) * 0.6;
  return {
    distance,
    inside,
    near,
    turbulence: inside ? 1 : near * 0.35,
    gustBank,
    gustPitch,
    rain: inside ? 1 : near > 0.55 ? (near - 0.55) * 1.4 : 0,
  };
}
