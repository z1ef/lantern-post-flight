// Mail pouches: dropped from the belly hatch, slowed by a small chute,
// pushed by the wind, and scored by how close they land to the lit ring.

import { DELIVER_RADIUS, POUCH, SCORE_BANDS } from './config.js';
import { distance2d } from './rng.js';
import { groundAt, isSea } from './terrain.js';

export function dropPouch(plane) {
  return {
    x: plane.x,
    z: plane.z,
    y: plane.alt - 2,
    vx: Math.sin(plane.heading) * plane.speed,
    vz: Math.cos(plane.heading) * plane.speed,
    vy: Math.min(0, plane.vy),
    age: 0,
    chuteOpen: false,
    landed: false,
    score: 0,
    label: '',
  };
}

export function stepPouch(pouch, dt, wind) {
  if (pouch.landed) return;
  pouch.age += dt;
  if (pouch.age >= POUCH.chuteDelay) pouch.chuteOpen = true;
  if (pouch.chuteOpen) {
    pouch.vy = Math.max(pouch.vy - POUCH.gravity * dt * 0.4, -POUCH.chuteSink);
    pouch.vx += (wind.x - pouch.vx) * 0.55 * dt;
    pouch.vz += (wind.z - pouch.vz) * 0.55 * dt;
  } else {
    pouch.vy -= POUCH.gravity * dt;
  }
  pouch.x += pouch.vx * dt;
  pouch.z += pouch.vz * dt;
  pouch.y += pouch.vy * dt;
  const ground = groundAt(pouch.x, pouch.z);
  if (pouch.y <= ground + 0.6) {
    pouch.y = ground + 0.6;
    pouch.landed = true;
  }
}

export function scorePouch(pouch, village) {
  if (isSea(pouch.x, pouch.z)) {
    return { points: 0, label: 'LOST AT SEA', delivered: false, distance: -1 };
  }
  const distance = distance2d(pouch.x, pouch.z, village.x, village.z);
  for (const band of SCORE_BANDS) {
    if (distance <= band.within) {
      return { points: band.points, label: band.label, delivered: true, distance };
    }
  }
  return { points: 0, label: 'MISSED THE VILLAGE', delivered: false, distance };
}

export function predictImpact(plane, wind) {
  const ghost = dropPouch(plane);
  const dt = 1 / 30;
  for (let i = 0; i < 900 && !ghost.landed; i += 1) stepPouch(ghost, dt, wind);
  return { x: ghost.x, z: ghost.z, within: distance2d(ghost.x, ghost.z, plane.x, plane.z) };
}

export function deliveryRadius() {
  return DELIVER_RADIUS;
}
