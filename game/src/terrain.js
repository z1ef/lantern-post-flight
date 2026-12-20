// The coast the mail run crosses: a heightfield with sea to the west,
// rolling hills inland, seven lantern villages and two grass strips.
// Heights are pure functions of position, so physics and drawing agree.

import { hash2, lerp, makeRng, smoothstep } from './rng.js';

export const VILLAGES = [
  { name: 'Brinewick', x: 180, z: 950 },
  { name: 'Tern Hollow', x: -320, z: 1950 },
  { name: 'Gorseford', x: 430, z: 2950 },
  { name: 'Moth Bay', x: -140, z: 3950 },
  { name: 'Kittiwake', x: 520, z: 4950 },
  { name: 'Dunmore', x: -460, z: 5950 },
  { name: 'Saltmarsh', x: 120, z: 6950 },
];

export const STRIPS = [
  { name: 'Home Strip', x: 0, z: 0, heading: 0, length: 460, width: 42 },
  { name: 'North Field', x: 0, z: 8150, heading: 0, length: 480, width: 46 },
];

function shoreline(z) {
  return -720 + 260 * Math.sin(z * 0.00035) + 120 * Math.sin(z * 0.0011 + 2.0);
}

function baseHeight(x, z) {
  const hills =
    16 +
    52 * (0.5 + 0.5 * Math.sin(x * 0.0016 + Math.sin(z * 0.0012) * 2.0)) +
    26 * Math.sin(z * 0.0021 + x * 0.0007) +
    14 * Math.sin(x * 0.0042 - z * 0.0018);
  const ridge = Math.min(70, Math.max(0, x - 950) * 0.055);
  const land = Math.max(3, hills + ridge);
  const t = smoothstep(shoreline(z) - 90, shoreline(z) + 190, x);
  return lerp(-7, land, t);
}

const pads = [];
for (const village of VILLAGES) {
  pads.push({ x: village.x, z: village.z, radius: 190, height: Math.max(6, baseHeight(village.x, village.z)) });
}
for (const strip of STRIPS) {
  pads.push({ x: strip.x, z: strip.z, radius: 330, height: Math.max(6, baseHeight(strip.x, strip.z)) });
}

export function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (const pad of pads) {
    const dx = x - pad.x;
    const dz = z - pad.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < pad.radius) {
      const t = smoothstep(pad.radius, pad.radius * 0.35, d);
      h = lerp(h, pad.height, t);
    }
  }
  return h;
}

export function groundAt(x, z) {
  return Math.max(0, heightAt(x, z));
}

export function isSea(x, z) {
  return heightAt(x, z) < 0.5;
}

export function biomeColor(h, slope, x, z, time) {
  if (h < 0.5) {
    const band = 0.5 + 0.5 * Math.sin(x * 0.0075 + z * 0.012 + time * 0.55);
    const sparkle = hash2(Math.floor(x / 46), Math.floor(z / 46) + Math.floor(time * 2));
    if (sparkle > 0.972) return '#6d97bd';
    return band > 0.62 ? '#2a537c' : band > 0.34 ? '#254b72' : '#214368';
  }
  if (h < 3.2) return '#c9a06b';
  if (h > 118) return '#e8e4da';
  if (slope > 0.55 || h > 92) return '#7a6a5e';
  const patch = hash2(Math.floor(x / 140), Math.floor(z / 140));
  return patch > 0.55 ? '#67934e' : '#4d7a45';
}

export function buildVillageHouses(villageIndex) {
  const village = VILLAGES[villageIndex];
  const rng = makeRng(7000 + villageIndex * 131);
  const houses = [];
  const count = 8 + Math.floor(rng() * 4);
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const radius = 46 + rng() * 92;
    const x = village.x + Math.cos(angle) * radius;
    const z = village.z + Math.sin(angle) * radius;
    houses.push({
      x,
      z,
      w: 10 + rng() * 7,
      d: 8 + rng() * 5,
      h: 5 + rng() * 3.5,
      roof: ['#8a4a3a', '#6e4a5e', '#4a5e7a', '#7a5a34'][Math.floor(rng() * 4)],
      wall: ['#d8c9a8', '#c4b294', '#e2d4b8'][Math.floor(rng() * 3)],
      yaw: Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.4,
      lit: 2 + Math.floor(rng() * 3),
    });
  }
  return houses;
}

export function stripLocal(strip, x, z) {
  const dx = x - strip.x;
  const dz = z - strip.z;
  const along = dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading);
  const across = dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading);
  return { along, across };
}

export function onStrip(strip, x, z, margin = 0) {
  const local = stripLocal(strip, x, z);
  return Math.abs(local.along) <= strip.length / 2 + margin && Math.abs(local.across) <= strip.width / 2 + margin;
}
