// LANTERN POST: fly the dusk mail run up the coast, drop a pouch into
// each of seven lantern-lit village rings, outrun the storm front, and
// land at North Field. This module owns the world state, the sortie
// rules (scoring, endings, grades) and the fixed-step game loop.

import { createAudio } from './audio.js';
import { DIFFICULTIES, POUCH, STEP } from './config.js';
import { createPlane, stepPlane } from './flight.js';
import { drawEnd, drawHud, drawPause, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { dropPouch, scorePouch, stepPouch } from './pouch.js';
import { renderScene } from './render.js';
import { stageShot, steerTo } from './shots.js';
import { createStorm, stepStorm, stormEnv } from './storm.js';
import { buildVillageHouses, STRIPS, VILLAGES } from './terrain.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

function createWorld(seed) {
  const difficulty = DIFFICULTIES[1];
  const world = {
    seed,
    difficulties: DIFFICULTIES,
    difficultyIndex: 1,
    difficulty,
    wind: { x: difficulty.windX, z: difficulty.windZ },
    plane: createPlane(),
    pouches: [],
    pouchesLeft: POUCH.carried,
    delivered: VILLAGES.map(() => false),
    deliveredCount: 0,
    activeIndex: 0,
    score: 0,
    dropScores: [],
    storm: createStorm(difficulty, seed),
    stormInfo: { distance: 900, inside: false, near: 0, turbulence: 0, gustBank: 0, gustPitch: 0, rain: 0 },
    time: 0,
    screen: 'title',
    message: '',
    messageUntil: 0,
    houses: VILLAGES.map((_, i) => buildVillageHouses(i)),
    dropCooldown: 0,
    warnCooldown: 0,
    endKind: '',
    endReason: '',
    endRows: [],
    grade: '',
    difficultyButtons: [],
    demo: true,
  };
  world.plane.x = 120;
  world.plane.z = 420;
  world.plane.alt = 150;
  world.plane.speed = 54;
  world.plane.throttle = 0.62;
  world.plane.grounded = false;
  return world;
}

function say(world, message, seconds = 4.2) {
  world.message = message;
  world.messageUntil = world.time + seconds;
  statusLine.textContent = message;
}

function resetSortie(world) {
  world.difficulty = DIFFICULTIES[world.difficultyIndex];
  world.wind = { x: world.difficulty.windX, z: world.difficulty.windZ };
  world.plane = createPlane();
  world.pouches = [];
  world.pouchesLeft = POUCH.carried;
  world.delivered = VILLAGES.map(() => false);
  world.deliveredCount = 0;
  world.activeIndex = 0;
  world.score = 0;
  world.dropScores = [];
  world.storm = createStorm(world.difficulty, world.seed);
  world.time = 0;
  world.dropCooldown = 0;
  world.demo = false;
  world.screen = 'play';
  say(world, 'Throttle up with SHIFT — lift off past 55 kt', 5);
}

function gradeFor(world) {
  if (world.endKind !== 'won') return world.score >= 2600 ? 'C' : world.score >= 1500 ? 'D' : '—';
  if (world.score >= 4300) return 'S';
  if (world.score >= 3500) return 'A';
  if (world.score >= 2700) return 'B';
  if (world.score >= 1800) return 'C';
  return 'D';
}

function endSortie(world, kind, reason, landingBonus) {
  const plane = world.plane;
  const fuelBonus = kind === 'won' ? Math.round(plane.fuel * 4) : 0;
  const hullBonus = kind === 'won' ? Math.round(plane.hull * 3) : 0;
  const timeBonus = kind === 'won' ? Math.max(0, Math.round(900 - world.time)) : 0;
  world.endRows = [
    ['Villages delivered', `${world.deliveredCount} of 7`],
    ['Drop points', String(world.dropScores.reduce((a, b) => a + b, 0))],
    ['Landing bonus', String(landingBonus)],
    ['Fuel remaining bonus', String(fuelBonus)],
    ['Hull intact bonus', String(hullBonus)],
    ['Time bonus', String(timeBonus)],
  ];
  world.score += landingBonus + fuelBonus + hullBonus + timeBonus;
  world.endKind = kind;
  world.endReason = reason;
  world.grade = gradeFor(world);
  world.screen = 'end';
  statusLine.textContent = `${reason}. Final score ${world.score}, grade ${world.grade}.`;
}

function settlePouch(world, pouch) {
  pouch.counted = true;
  if (world.activeIndex >= VILLAGES.length) return;
  const village = VILLAGES[world.activeIndex];
  const result = scorePouch(pouch, village);
  pouch.score = result.points;
  world.score += result.points;
  world.dropScores.push(result.points);
  if (result.delivered) {
    world.delivered[world.activeIndex] = true;
    world.deliveredCount += 1;
    world.activeIndex += 1;
    if (world.activeIndex >= VILLAGES.length) {
      say(world, `${village.name} delivered +${result.points} — all mail away! Land at North Field`, 6);
    } else {
      say(world, `${village.name} delivered +${result.points} · ${result.label}`, 4.5);
    }
    audio.scored(result.points);
  } else {
    const where = result.distance >= 0 ? ` (${Math.round(result.distance)}m from the ring)` : '';
    say(world, `${result.label}${where} — ${village.name} still waits`, 4.5);
    audio.missed();
  }
  if (world.pouchesLeft === 0 && world.activeIndex < VILLAGES.length && world.pouches.every((p) => p.landed)) {
    world.activeIndex = VILLAGES.length;
    say(world, 'No pouches left — land at North Field with what you delivered', 6);
  }
}

function stepWorld(world, controls, dt, sound) {
  world.time += dt;
  world.dropCooldown = Math.max(0, world.dropCooldown - dt);
  world.warnCooldown = Math.max(0, world.warnCooldown - dt);
  stepStorm(world.storm, dt, world.time);
  world.stormInfo = stormEnv(world.storm, world.plane);

  const env = {
    windX: world.wind.x,
    windZ: world.wind.z,
    fuelBurn: world.difficulty.fuelBurn,
    turbulence: world.stormInfo.turbulence,
    gustBank: world.stormInfo.gustBank,
    gustPitch: world.stormInfo.gustPitch,
  };
  const events = stepPlane(world.plane, controls, dt, env);

  if (world.stormInfo.inside && !world.plane.grounded) {
    world.plane.hull -= 2.6 * dt;
    if (world.plane.hull <= 0) {
      world.plane.hull = 0;
      if (sound) sound.crash();
      endSortie(world, 'lost', 'The storm tore the wing off', 0);
      return;
    }
  }

  for (const pouch of world.pouches) {
    stepPouch(pouch, dt, world.wind);
    if (pouch.landed && !pouch.counted) settlePouch(world, pouch);
  }
  if (world.pouches.length > 4) world.pouches = world.pouches.filter((p) => !p.landed || world.time - (p.landedAt ?? world.time) < 6);
  for (const pouch of world.pouches) if (pouch.landed && pouch.landedAt === undefined) pouch.landedAt = world.time;

  if (world.screen !== 'play' || world.demo) return;

  if (events.tookOff) say(world, `Airborne — ${VILLAGES[0].name} is first, follow the marker`, 4.5);
  if (events.scraped && world.warnCooldown <= 0) {
    say(world, 'You scraped the ground — climb!', 2.5);
    world.warnCooldown = 3;
  }
  if (events.ditched) {
    if (sound) sound.crash();
    endSortie(world, 'lost', 'Ditched in the sea — the mail is soaked', 0);
    return;
  }
  if (events.crashed) {
    if (sound) sound.crash();
    endSortie(world, 'lost', 'Crashed — the lanterns go dark', 0);
    return;
  }
  if (events.landed) {
    if (sound) sound.landed();
    if (events.landed === 'rough') {
      endSortie(world, 'won', `Rough landing in a field with ${world.deliveredCount} of 7 delivered`, 150);
    } else if (events.landed === STRIPS[1]) {
      endSortie(world, 'won', world.deliveredCount === 7 ? 'All seven villages lit — home before dark' : `Home safe with ${world.deliveredCount} of 7 delivered`, 400);
    } else {
      endSortie(world, 'won', `Turned back to Home Strip with ${world.deliveredCount} of 7 delivered`, 250);
    }
  }
}

function tryDrop(world) {
  if (world.plane.grounded) {
    say(world, 'You are still on the strip — take off first', 2.5);
    return;
  }
  if (world.activeIndex >= VILLAGES.length) {
    say(world, 'All mail delivered — land at North Field', 2.5);
    return;
  }
  if (world.pouchesLeft <= 0) {
    say(world, 'No pouches left in the hatch', 2.5);
    return;
  }
  if (world.dropCooldown > 0) return;
  world.pouches.push(dropPouch(world.plane));
  world.pouchesLeft -= 1;
  world.dropCooldown = 0.8;
  audio.drop();
}

function handleActions(world) {
  if (input.consume('mute')) audio.toggleMute();
  if (world.screen === 'title') {
    for (let i = 0; i < 3; i += 1) {
      if (input.consume(`difficulty${i}`)) world.difficultyIndex = i;
    }
    if (input.consume('click')) {
      const rect = canvas.getBoundingClientRect();
      const cx = ((input.clickX ?? 0) / rect.width) * 1280;
      const cy = ((input.clickY ?? 0) / rect.height) * 720;
      for (const button of world.difficultyButtons) {
        if (cx >= button.x && cx <= button.x + button.w && cy >= button.y && cy <= button.y + button.h) {
          world.difficultyIndex = button.index;
        }
      }
    }
    if (input.consume('confirm')) {
      audio.start();
      resetSortie(world);
    }
    input.consume('drop');
    input.consume('pause');
    return;
  }
  if (world.screen === 'end') {
    if (input.consume('confirm')) resetSortie(world);
    if (input.consume('pause')) {
      world.screen = 'title';
      world.demo = true;
      world.plane = createPlane();
      world.plane.x = 120;
      world.plane.z = 420;
      world.plane.alt = 150;
      world.plane.speed = 54;
      world.plane.throttle = 0.62;
      world.plane.grounded = false;
      world.pouches = [];
      world.delivered = VILLAGES.map(() => false);
      world.deliveredCount = 0;
      world.activeIndex = 0;
      world.score = 0;
      world.pouchesLeft = POUCH.carried;
    }
    input.consume('drop');
    input.consume('click');
    return;
  }
  if (input.consume('pause')) {
    world.screen = world.screen === 'pause' ? 'play' : 'pause';
  }
  if (world.screen === 'play' && input.consume('drop')) tryDrop(world);
  input.consume('confirm');
  input.consume('click');
}

function demoControls(world) {
  if (world.demoIndex === undefined) world.demoIndex = 0;
  const village = VILLAGES[world.demoIndex % VILLAGES.length];
  const dx = village.x - world.plane.x;
  const dz = village.z - world.plane.z;
  if (dx * dx + dz * dz < 240 * 240) world.demoIndex += 1;
  return steerTo(world, village.x, village.z, 115);
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;
const world = createWorld(seed);
const shotName = params.get('shot');
let shotMode = false;
if (shotName) {
  shotMode = true;
  stageShot(shotName, world, stepWorld);
  world.stormInfo = stormEnv(world.storm, world.plane);
}

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.12, (now - last) / 1000);
  last = now;

  if (!shotMode) {
    handleActions(world);
    if (world.screen === 'play' || world.screen === 'title') {
      accumulator += elapsed;
      let steps = 0;
      while (accumulator >= STEP && steps < 6) {
        const controls = world.screen === 'title' ? demoControls(world) : input.controls();
        stepWorld(world, controls, STEP, audio);
        accumulator -= STEP;
        steps += 1;
        if (world.screen !== 'play' && world.screen !== 'title') break;
      }
      if (steps === 6) accumulator = 0;
    }
    audio.update(world.plane, world.stormInfo);
  }

  const cam = renderScene(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world);
  else {
    drawHud(ctx, cam, world);
    if (world.screen === 'pause') drawPause(ctx);
    if (world.screen === 'end') drawEnd(ctx, world);
  }
  if (shotMode) window.__shotReady = true;
}
requestAnimationFrame(frame);
window.__lanternWorld = world;
