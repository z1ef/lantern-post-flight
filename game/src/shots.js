// Deterministic screenshot scenes (?shot=cover|drop|storm|landing).
// Each scene stages a real mid-sortie moment — plane placed, pouches in
// the air, storm positioned — then plays the true simulation forward a
// fixed number of steps under a simple steering autopilot, so the frame
// is one the game itself produces and the same seed always repeats it.

import { STEP } from './config.js';
import { dropPouch, stepPouch } from './pouch.js';
import { clamp, wrapAngle } from './rng.js';
import { frontValue } from './storm.js';
import { groundAt, VILLAGES } from './terrain.js';

export function steerTo(world, targetX, targetZ, heightAboveGround) {
  const plane = world.plane;
  const bearing = Math.atan2(targetX - plane.x, targetZ - plane.z);
  const relative = wrapAngle(bearing - plane.heading);
  const bankIn = clamp(relative * 1.8, -1, 1);
  const desiredAlt = groundAt(plane.x, plane.z) + heightAboveGround;
  const pitchIn = clamp((desiredAlt - plane.alt) * 0.02 - plane.vy * 0.01, -1, 1);
  const throttleDelta = plane.speed < 54 ? 0.4 : plane.speed > 62 ? -0.4 : 0;
  return { pitchIn, bankIn, throttleDelta };
}

function placePlane(world, x, z, heightAbove, speed, throttle) {
  const plane = world.plane;
  plane.x = x;
  plane.z = z;
  plane.alt = groundAt(x, z) + heightAbove;
  plane.speed = speed;
  plane.throttle = throttle;
  plane.grounded = false;
  plane.vy = 0;
  return plane;
}

function aimAt(world, targetX, targetZ, bank) {
  const plane = world.plane;
  plane.heading = Math.atan2(targetX - plane.x, targetZ - plane.z);
  plane.bank = bank;
  plane.pitch = 0.05;
}

function setStormDistance(world, metres) {
  world.storm.front = frontValue(world.plane.x, world.plane.z) - metres * 1.118;
  world.storm.flash = 0;
}

function runSteps(world, stepWorld, steps, targetX, targetZ, heightAbove) {
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, steerTo(world, targetX, targetZ, heightAbove), STEP, null);
  }
}

function finish(world, message, clockSeconds) {
  world.time = clockSeconds;
  world.message = message;
  world.messageUntil = clockSeconds + 999;
  world.screen = 'play';
}

export function stageShot(name, world, stepWorld) {
  world.difficultyIndex = 1;
  world.difficulty = world.difficulties[1];
  world.wind = { x: world.difficulty.windX, z: world.difficulty.windZ };

  if (name === 'drop') {
    const village = VILLAGES[3];
    world.delivered = [true, true, true, false, false, false, false];
    world.deliveredCount = 3;
    world.activeIndex = 3;
    world.score = 1250;
    world.pouchesLeft = 4;
    const plane = placePlane(world, village.x + 215, village.z - 250, 84, 49, 0.55);
    plane.fuel = 58;
    plane.hull = 96;
    aimAt(world, village.x, village.z, 0.32);
    const pouch = dropPouch(plane);
    pouch.x = village.x - 34;
    pouch.z = village.z - 46;
    pouch.y = groundAt(village.x, village.z) + 58;
    pouch.vx = 14;
    pouch.vz = 19;
    pouch.vy = -7.2;
    pouch.age = 1.3;
    pouch.chuteOpen = true;
    world.pouches = [pouch];
    setStormDistance(world, 1450);
    runSteps(world, stepWorld, 26, village.x, village.z, 84);
    finish(world, 'Moth Bay — pouch away!', 196);
    return;
  }

  if (name === 'storm') {
    const village = VILLAGES[5];
    world.delivered = [true, true, true, true, true, false, false];
    world.deliveredCount = 5;
    world.activeIndex = 5;
    world.score = 2320;
    world.pouchesLeft = 2;
    const plane = placePlane(world, village.x + 330, village.z - 420, 96, 63, 0.78);
    plane.fuel = 29;
    plane.hull = 71;
    aimAt(world, village.x, village.z, -0.68);
    plane.pitch = 0.12;
    setStormDistance(world, 118);
    runSteps(world, stepWorld, 22, village.x, village.z, 96);
    world.storm.flash = 0.13;
    world.storm.lightningAt = 1e9;
    finish(world, 'STORM ON YOUR TAIL — STAY AHEAD OF THE FRONT', 274);
    return;
  }

  if (name === 'landing') {
    world.delivered = [true, true, true, true, true, true, true];
    world.deliveredCount = 7;
    world.activeIndex = 7;
    world.score = 3380;
    world.pouchesLeft = 1;
    const plane = placePlane(world, 7, 7720, 35, 42, 0.3);
    plane.heading = 0.02;
    plane.bank = 0.05;
    plane.pitch = -0.05;
    plane.fuel = 22;
    plane.hull = 88;
    setStormDistance(world, 980);
    runSteps(world, stepWorld, 20, 0, 8150, 30);
    finish(world, 'North Field — land gently, under 95 kt', 341);
    return;
  }

  const village = VILLAGES[1];
  world.delivered = [true, false, false, false, false, false, false];
  world.deliveredCount = 1;
  world.activeIndex = 1;
  world.score = 350;
  world.pouchesLeft = 7;
  const plane = placePlane(world, village.x + 265, village.z - 435, 118, 57, 0.68);
  plane.fuel = 76;
  plane.hull = 100;
  aimAt(world, village.x, village.z, -0.44);
  plane.heading += 0.13;
  const pouch = dropPouch(plane);
  for (let i = 0; i < 27; i += 1) stepPouch(pouch, STEP, world.wind);
  world.pouches = [pouch];
  setStormDistance(world, 640);
  runSteps(world, stepWorld, 26, village.x, village.z, 112);
  finish(world, 'Tern Hollow ahead — drop on the ring', 143);
}
