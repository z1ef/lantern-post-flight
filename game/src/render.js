// Rendering: a small hand-rolled 3D projector draws the dusk coast, the
// lantern villages, the storm curtain and the mail plane on one canvas.
// The camera rides behind and above the plane; the horizon banks with it.

import { PALETTE, RING_RADIUS, VIEW } from './config.js';
import { clamp, hash2, lerp } from './rng.js';
import { biomeColor, groundAt, heightAt, STRIPS, stripLocal, VILLAGES } from './terrain.js';
import { frontValue } from './storm.js';

const FOCAL = (VIEW.height / 2) / Math.tan(((VIEW.fovDeg / 2) * Math.PI) / 180);

export function makeCamera(plane) {
  const back = 17;
  const up = 5.5;
  const fx = Math.sin(plane.heading);
  const fz = Math.cos(plane.heading);
  const cam = {
    x: plane.x - fx * back,
    y: plane.alt + up,
    z: plane.z - fz * back,
    fx,
    fz,
    rx: fz,
    rz: -fx,
    pitch: plane.pitch * 0.35,
    roll: plane.bank * 0.55,
  };
  cam.fy = Math.sin(cam.pitch);
  const flat = Math.cos(cam.pitch);
  cam.fx *= flat;
  cam.fz *= flat;
  cam.ux = -cam.fx * cam.fy;
  cam.uy = flat;
  cam.uz = -cam.fz * cam.fy;
  return cam;
}

export function project(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  let cx = dx * cam.rx + dz * cam.rz;
  let cy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
  const cz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  const cosR = Math.cos(cam.roll);
  const sinR = Math.sin(cam.roll);
  const rx2 = cx * cosR - cy * sinR;
  const ry2 = cx * sinR + cy * cosR;
  cx = rx2;
  cy = ry2;
  if (cz < 1.2) return null;
  return {
    x: VIEW.width / 2 + (cx / cz) * FOCAL,
    y: VIEW.height / 2 - (cy / cz) * FOCAL,
    cz,
    scale: FOCAL / cz,
  };
}

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

const HAZE = hexToRgb('#6e4f63');
const colorCache = new Map();
function hazed(hex, cz, shade = 1) {
  const key = `${hex}|${Math.round(clamp(cz / 3000, 0, 1) * 12)}|${Math.round(shade * 20)}`;
  let out = colorCache.get(key);
  if (!out) {
    const rgb = hexToRgb(hex);
    const t = clamp(cz / 3000, 0, 1) * 0.8;
    const r = Math.round(clamp(lerp(rgb[0] * shade, HAZE[0], t), 0, 255));
    const g = Math.round(clamp(lerp(rgb[1] * shade, HAZE[1], t), 0, 255));
    const b = Math.round(clamp(lerp(rgb[2] * shade, HAZE[2], t), 0, 255));
    out = `rgb(${r},${g},${b})`;
    colorCache.set(key, out);
  }
  return out;
}

function drawSky(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, PALETTE.skyMid);
  grad.addColorStop(0.58, PALETTE.skyLow);
  grad.addColorStop(0.66, PALETTE.horizon);
  grad.addColorStop(0.72, '#5a4258');
  grad.addColorStop(1, '#2c2438');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 150; i += 1) {
    const sx = hash2(i, 11) * VIEW.width;
    const sy = hash2(i, 23) * VIEW.height * 0.42;
    ctx.globalAlpha = 0.25 + hash2(i, 37) * 0.65;
    ctx.fillRect(sx, sy, hash2(i, 41) > 0.85 ? 2.4 : 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  const moon = project(cam, cam.x - 1750, cam.y + 1500, cam.z + 4450);
  if (moon) {
    const glow = ctx.createRadialGradient(moon.x, moon.y, 4, moon.x, moon.y, 90);
    glow.addColorStop(0, 'rgba(240,238,220,0.5)');
    glow.addColorStop(1, 'rgba(240,238,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(moon.x - 90, moon.y - 90, 180, 180);
    ctx.fillStyle = '#f2eedd';
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,185,165,0.7)';
    ctx.beginPath();
    ctx.arc(moon.x - 5, moon.y + 3, 3.4, 0, Math.PI * 2);
    ctx.arc(moon.x + 6, moon.y - 4, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const sun = project(cam, cam.x - 4200, cam.y + 330, cam.z + 1950);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 6, sun.x, sun.y, 340);
    glow.addColorStop(0, 'rgba(255,190,110,0.75)');
    glow.addColorStop(0.35, 'rgba(242,140,90,0.32)');
    glow.addColorStop(1, 'rgba(242,140,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
  }
  void time;
}

function drawTerrain(ctx, cam, plane, time) {
  const horizonLeft = project(cam, cam.x + cam.fx * 4200 - cam.rx * 4200, cam.y, cam.z + cam.fz * 4200 - cam.rz * 4200);
  const horizonRight = project(cam, cam.x + cam.fx * 4200 + cam.rx * 4200, cam.y, cam.z + cam.fz * 4200 + cam.rz * 4200);
  if (horizonLeft && horizonRight) {
    const grad = ctx.createLinearGradient(0, Math.min(horizonLeft.y, horizonRight.y), 0, VIEW.height);
    grad.addColorStop(0, '#7a5a68');
    grad.addColorStop(0.4, '#4c4258');
    grad.addColorStop(1, '#2c2438');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-40, horizonLeft.y);
    ctx.lineTo(VIEW.width + 40, horizonRight.y);
    ctx.lineTo(VIEW.width + 40, VIEW.height + 40);
    ctx.lineTo(-40, VIEW.height + 40);
    ctx.closePath();
    ctx.fill();
  }
  const cell = 70;
  const half = 31;
  const originX = Math.floor(plane.x / cell) * cell;
  const originZ = Math.floor(plane.z / cell) * cell;
  const heights = [];
  for (let j = 0; j <= half * 2; j += 1) {
    heights.push([]);
    for (let i = 0; i <= half * 2; i += 1) {
      heights[j].push(heightAt(originX + (i - half) * cell, originZ + (j - half) * cell));
    }
  }
  const quads = [];
  for (let j = 0; j < half * 2; j += 1) {
    for (let i = 0; i < half * 2; i += 1) {
      const x0 = originX + (i - half) * cell;
      const z0 = originZ + (j - half) * cell;
      const corners = [
        [x0, heights[j][i], z0],
        [x0 + cell, heights[j][i + 1], z0],
        [x0 + cell, heights[j + 1][i + 1], z0 + cell],
        [x0, heights[j + 1][i], z0 + cell],
      ];
      const pts = corners.map((c) => project(cam, c[0], Math.max(c[1], 0), c[2]));
      if (pts.some((p) => p === null)) continue;
      const cz = (pts[0].cz + pts[2].cz) / 2;
      if (cz > 3500) continue;
      const hAvg = (heights[j][i] + heights[j][i + 1] + heights[j + 1][i + 1] + heights[j + 1][i]) / 4;
      const slope = Math.abs(heights[j][i + 1] - heights[j][i]) / cell + Math.abs(heights[j + 1][i] - heights[j][i]) / cell;
      const sunShade = clamp(0.94 + (heights[j][i] - heights[j][i + 1]) * 0.016 + (heights[j + 1][i] - heights[j][i]) * 0.006, 0.72, 1.18);
      const patchShade = 0.965 + hash2(i + Math.floor(originX / cell), j + Math.floor(originZ / cell)) * 0.07;
      quads.push({ pts, cz, color: biomeColor(hAvg, slope, x0 + cell / 2, z0 + cell / 2, time), shade: sunShade * patchShade });
    }
  }
  quads.sort((a, b) => b.cz - a.cz);
  for (const quad of quads) {
    ctx.fillStyle = hazed(quad.color, quad.cz, quad.shade);
    ctx.beginPath();
    ctx.moveTo(quad.pts[0].x, quad.pts[0].y);
    for (let k = 1; k < 4; k += 1) ctx.lineTo(quad.pts[k].x, quad.pts[k].y);
    ctx.closePath();
    ctx.fill();
  }
}

function quadPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k].x, pts[k].y);
  ctx.closePath();
}

function drawStrip(ctx, cam, strip, time) {
  const halfL = strip.length / 2;
  const halfW = strip.width / 2;
  const fx = Math.sin(strip.heading);
  const fz = Math.cos(strip.heading);
  const rx = fz;
  const rz = -fx;
  const corner = (along, across) => {
    const x = strip.x + fx * along + rx * across;
    const z = strip.z + fz * along + rz * across;
    return project(cam, x, groundAt(x, z) + 0.4, z);
  };
  const pts = [corner(-halfL, -halfW), corner(-halfL, halfW), corner(halfL, halfW), corner(halfL, -halfW)];
  if (pts.some((p) => p === null)) return;
  ctx.fillStyle = hazed('#3a3f47', pts[0].cz);
  quadPath(ctx, pts);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,210,0.85)';
  ctx.lineWidth = Math.max(1, pts[0].scale * 1.1);
  for (let along = -halfL + 24; along < halfL - 10; along += 42) {
    const a = corner(along, 0);
    const b = corner(along + 20, 0);
    if (a && b) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  for (const end of [-halfL + 8, halfL - 8]) {
    for (let across = -halfW + 5; across < halfW; across += 7) {
      const a = corner(end, across);
      const b = corner(end + (end < 0 ? 14 : -14), across);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
  const blink = 0.65 + 0.35 * Math.sin(time * 3.2);
  for (let along = -halfL; along <= halfL; along += 38) {
    for (const side of [-halfW - 2, halfW + 2]) {
      const p = corner(along, side);
      if (!p) continue;
      ctx.fillStyle = `rgba(255,214,120,${blink})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, p.scale * 1.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const label = corner(halfL + 26, 0);
  if (label && label.cz < 1600) {
    ctx.fillStyle = 'rgba(244,234,210,0.9)';
    ctx.font = `600 ${Math.max(11, label.scale * 9)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(strip.name.toUpperCase(), label.x, label.y);
  }
}

function drawRing(ctx, cam, village, state, time) {
  const ground = groundAt(village.x, village.z);
  const pulse = state === 'active' ? 1 + Math.sin(time * 3.4) * 0.05 : 1;
  const radius = RING_RADIUS * pulse;
  const pts = [];
  for (let i = 0; i <= 44; i += 1) {
    const a = (i / 44) * Math.PI * 2;
    const x = village.x + Math.cos(a) * radius;
    const z = village.z + Math.sin(a) * radius;
    pts.push(project(cam, x, groundAt(x, z) + 1.6, z));
  }
  if (pts.some((p) => p === null)) return;
  const cz = pts[0].cz;
  const width = clamp(340 / cz, 1.2, 7);
  ctx.strokeStyle = state === 'active' ? 'rgba(255,217,77,0.28)' : state === 'done' ? 'rgba(126,224,138,0.2)' : 'rgba(200,170,90,0.16)';
  ctx.lineWidth = width * 3.2;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.strokeStyle = state === 'active' ? PALETTE.ring : state === 'done' ? PALETTE.green : '#a98f4e';
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  if (state === 'active') {
    const base = project(cam, village.x, ground + 1, village.z);
    const top = project(cam, village.x, ground + 240, village.z);
    if (base && top) {
      const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
      grad.addColorStop(0, 'rgba(255,217,77,0.34)');
      grad.addColorStop(1, 'rgba(255,217,77,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = clamp(900 / cz, 2, 16);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
    }
  }
  void ground;
}

function boxCorners(house) {
  const c = Math.cos(house.yaw);
  const s = Math.sin(house.yaw);
  const hw = house.w / 2;
  const hd = house.d / 2;
  const base = groundAt(house.x, house.z);
  const local = [
    [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
  ];
  const bottom = local.map(([lx, lz]) => [house.x + lx * c - lz * s, base, house.z + lx * s + lz * c]);
  const top = bottom.map(([x, , z]) => [x, base + house.h, z]);
  return { bottom, top, base };
}

function drawHouse(ctx, cam, house) {
  const { bottom, top } = boxCorners(house);
  const b = bottom.map((p) => project(cam, p[0], p[1], p[2]));
  const t = top.map((p) => project(cam, p[0], p[1], p[2]));
  if (b.some((p) => p === null) || t.some((p) => p === null)) return;
  const faces = [
    { pts: [b[0], b[1], t[1], t[0]], color: house.wall, normal: [0, -1] },
    { pts: [b[1], b[2], t[2], t[1]], color: house.wall, normal: [1, 0] },
    { pts: [b[2], b[3], t[3], t[2]], color: house.wall, normal: [0, 1] },
    { pts: [b[3], b[0], t[0], t[3]], color: house.wall, normal: [-1, 0] },
  ];
  const c = Math.cos(house.yaw);
  const s = Math.sin(house.yaw);
  const toCamX = cam.x - house.x;
  const toCamZ = cam.z - house.z;
  for (const face of faces) {
    const nx = face.normal[0] * c - face.normal[1] * s;
    const nz = face.normal[0] * s + face.normal[1] * c;
    if (nx * toCamX + nz * toCamZ <= 0) continue;
    ctx.fillStyle = hazed(face.color, face.pts[0].cz);
    quadPath(ctx, face.pts);
    ctx.fill();
    const midX = (face.pts[0].x + face.pts[2].x) / 2;
    const midY = (face.pts[0].y + face.pts[2].y) / 2;
    const size = clamp(face.pts[0].scale * 1.7, 1, 7);
    ctx.fillStyle = 'rgba(255,196,92,0.95)';
    for (let w = 0; w < house.lit; w += 1) {
      ctx.fillRect(midX + (w - 1) * size * 1.9, midY, size, size * 1.25);
    }
  }
  const ridge = [
    project(cam, house.x, house.h + groundAt(house.x, house.z) + 2.6, house.z),
  ];
  ctx.fillStyle = hazed(house.roof, t[0].cz);
  quadPath(ctx, t);
  ctx.fill();
  if (ridge[0]) {
    ctx.strokeStyle = 'rgba(30,22,26,0.55)';
    ctx.lineWidth = Math.max(1, t[0].scale * 0.7);
    ctx.beginPath();
    ctx.moveTo(t[0].x, t[0].y);
    ctx.lineTo(ridge[0].x, ridge[0].y);
    ctx.lineTo(t[2].x, t[2].y);
    ctx.stroke();
  }
}

function drawTree(ctx, cam, x, z, size) {
  const ground = groundAt(x, z);
  const base = project(cam, x, ground, z);
  const tip = project(cam, x, ground + size, z);
  const mid = project(cam, x, ground + size * 0.45, z);
  if (!base || !tip || !mid) return;
  const w = clamp(base.scale * size * 0.34, 1, 26);
  ctx.fillStyle = hazed('#274d33', base.cz);
  ctx.beginPath();
  ctx.moveTo(base.x - w, base.y);
  ctx.lineTo(mid.x, mid.y);
  ctx.lineTo(base.x + w, base.y);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(mid.x - w * 0.68, mid.y + 1);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(mid.x + w * 0.68, mid.y + 1);
  ctx.closePath();
  ctx.fill();
}

function drawStormCurtain(ctx, cam, storm, plane, time) {
  const layers = [
    { offset: 0, alpha: 0.5, top: 560 },
    { offset: -190, alpha: 0.34, top: 680 },
  ];
  for (const layer of layers) {
    const front = storm.front + layer.offset;
    for (let x = plane.x - 2500; x < plane.x + 2500; x += 210) {
      const z = front - 0.5 * x;
      const z2 = front - 0.5 * (x + 210);
      const g1 = groundAt(x, z);
      const g2 = groundAt(x + 210, z2);
      const pts = [
        project(cam, x, g1, z),
        project(cam, x + 210, g2, z2),
        project(cam, x + 210, g2 + layer.top, z2),
        project(cam, x, g1 + layer.top, z),
      ];
      if (pts.some((p) => p === null)) continue;
      const grad = ctx.createLinearGradient(0, pts[3].y, 0, pts[0].y);
      grad.addColorStop(0, `rgba(44,48,74,${layer.alpha + 0.14})`);
      grad.addColorStop(1, `rgba(84,88,118,${layer.alpha * 0.5})`);
      ctx.fillStyle = grad;
      quadPath(ctx, pts);
      ctx.fill();
      ctx.fillStyle = `rgba(40,44,70,${layer.alpha + 0.12})`;
      const puffY = pts[3].y + (hash2(Math.round(x / 210), 7) - 0.5) * clamp(pts[0].scale * 30, 2, 30);
      ctx.beginPath();
      ctx.ellipse((pts[2].x + pts[3].x) / 2, puffY, Math.abs(pts[2].x - pts[3].x) * 0.78, clamp(pts[0].scale * 62, 5, 78), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (storm.flash > 0) {
    const bx = plane.x + Math.sin(plane.heading) * 420 - 260;
    const bz = storm.front - 0.5 * bx;
    let px = bx;
    let py = groundAt(bx, bz) + 520;
    let pz = bz;
    ctx.strokeStyle = 'rgba(240,244,255,0.95)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let first = project(cam, px, py, pz);
    if (first) {
      ctx.moveTo(first.x, first.y);
      for (let i = 0; i < 7; i += 1) {
        px += (hash2(i, Math.floor(time * 7)) - 0.5) * 60;
        py -= 74;
        pz += (hash2(i, 99) - 0.5) * 30;
        const p = project(cam, px, Math.max(py, groundAt(px, pz)), pz);
        if (p) ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(235,240,255,${storm.flash * 1.5})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawPouch(ctx, cam, pouch) {
  const p = project(cam, pouch.x, pouch.y, pouch.z);
  if (!p) return;
  const s = clamp(p.scale, 0.5, 3.4);
  if (pouch.chuteOpen && !pouch.landed) {
    ctx.fillStyle = '#f2e8ce';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 9 * s, 8 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e07b39';
    ctx.fillRect(p.x - 8 * s, p.y - 9.8 * s, 16 * s, 1.6 * s);
    ctx.strokeStyle = 'rgba(240,235,215,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x - 8 * s, p.y - 9 * s);
    ctx.lineTo(p.x, p.y);
    ctx.moveTo(p.x + 8 * s, p.y - 9 * s);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.fillStyle = '#b5814a';
  ctx.fillRect(p.x - 3.4 * s, p.y - 2.4 * s, 6.8 * s, 4.8 * s);
  ctx.fillStyle = '#8a5f34';
  ctx.fillRect(p.x - 3.4 * s, p.y - 0.6 * s, 6.8 * s, 1.2 * s);
  if (pouch.landed) {
    ctx.strokeStyle = pouch.score > 0 ? 'rgba(126,224,138,0.9)' : 'rgba(255,120,100,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9 * s + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPlane(ctx, cam, plane, world) {
  const ground = groundAt(plane.x, plane.z);
  const shadow = project(cam, plane.x, ground + 0.5, plane.z);
  if (shadow && plane.alt - ground < 260) {
    const alpha = clamp(0.4 - (plane.alt - ground) / 700, 0.06, 0.4);
    ctx.fillStyle = `rgba(10,10,18,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, clamp(shadow.scale * 6.4, 3, 60), clamp(shadow.scale * 2.0, 1.5, 20), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const p = project(cam, plane.x, plane.alt, plane.z);
  if (!p) return;
  const s = p.scale;
  ctx.save();
  ctx.translate(p.x, p.y - plane.pitch * 26);
  ctx.rotate(-plane.bank * 0.82);

  const wing = 6.1 * s;
  const body = 2.05 * s;

  ctx.fillStyle = 'rgba(200,210,225,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, -body * 0.35, body * 1.5, body * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,228,240,0.5)';
  ctx.lineWidth = Math.max(1, s * 0.16);
  const blade = plane.propPhase % Math.PI;
  ctx.beginPath();
  ctx.moveTo(Math.cos(blade) * body * 1.45, -body * 0.35 + Math.sin(blade) * body * 0.3);
  ctx.lineTo(-Math.cos(blade) * body * 1.45, -body * 0.35 - Math.sin(blade) * body * 0.3);
  ctx.stroke();

  ctx.fillStyle = '#c94f38';
  ctx.beginPath();
  ctx.moveTo(-wing, body * 0.42);
  ctx.lineTo(-wing * 0.92, body * 0.05);
  ctx.lineTo(-body * 0.55, -body * 0.32);
  ctx.lineTo(body * 0.55, -body * 0.32);
  ctx.lineTo(wing * 0.92, body * 0.05);
  ctx.lineTo(wing, body * 0.42);
  ctx.lineTo(wing * 0.86, body * 0.72);
  ctx.lineTo(-wing * 0.86, body * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a83e2c';
  ctx.fillRect(-wing * 0.86, body * 0.6, wing * 1.72, body * 0.12);
  ctx.fillStyle = '#f2e3c2';
  ctx.fillRect(-wing * 0.62, body * 0.16, wing * 0.2, body * 0.3);
  ctx.fillRect(wing * 0.42, body * 0.16, wing * 0.2, body * 0.3);
  ctx.strokeStyle = 'rgba(90,40,30,0.65)';
  ctx.lineWidth = Math.max(1, s * 0.14);
  ctx.beginPath();
  ctx.moveTo(-body * 0.4, body * 0.62);
  ctx.lineTo(-wing * 0.55, body * 0.34);
  ctx.moveTo(body * 0.4, body * 0.62);
  ctx.lineTo(wing * 0.55, body * 0.34);
  ctx.stroke();

  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.ellipse(0, body * 0.28, body * 0.58, body * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9c9a4';
  ctx.beginPath();
  ctx.ellipse(0, body * 0.95, body * 0.38, body * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c94f38';
  ctx.fillRect(-body * 0.58, body * 0.42, body * 1.16, body * 0.13);

  ctx.fillStyle = '#2c3e57';
  ctx.beginPath();
  ctx.ellipse(0, -body * 0.22, body * 0.29, body * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,215,240,0.75)';
  ctx.beginPath();
  ctx.ellipse(-body * 0.1, -body * 0.36, body * 0.11, body * 0.2, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c94f38';
  ctx.beginPath();
  ctx.moveTo(-body * 1.05, body * 1.32);
  ctx.lineTo(body * 1.05, body * 1.32);
  ctx.lineTo(body * 0.8, body * 1.55);
  ctx.lineTo(-body * 0.8, body * 1.55);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-body * 0.16, body * 0.85);
  ctx.lineTo(body * 0.16, body * 0.85);
  ctx.lineTo(body * 0.3, body * 1.5);
  ctx.lineTo(-body * 0.3, body * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2a65a';
  ctx.fillRect(-body * 0.3, body * 1.34, body * 0.6, body * 0.16);

  if (world.pouchesLeft > 0 && !plane.grounded) {
    ctx.fillStyle = '#b5814a';
    ctx.fillRect(-body * 0.3, body * 0.78, body * 0.6, body * 0.34);
    ctx.fillStyle = '#8a5f34';
    ctx.fillRect(-body * 0.3, body * 0.9, body * 0.6, body * 0.08);
  }

  const blink = Math.sin(world.time * 6) > 0 ? 1 : 0.25;
  ctx.fillStyle = `rgba(255,70,60,${blink})`;
  ctx.beginPath();
  ctx.arc(-wing, body * 0.42, Math.max(1.6, s * 0.22), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(90,255,130,${blink})`;
  ctx.beginPath();
  ctx.arc(wing, body * 0.42, Math.max(1.6, s * 0.22), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,240,0.9)';
  ctx.beginPath();
  ctx.arc(0, body * 1.52, Math.max(1.2, s * 0.16), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCloudsAndObjects(ctx, cam, world) {
  const plane = world.plane;
  const drawables = [];

  for (let vi = 0; vi < VILLAGES.length; vi += 1) {
    const village = VILLAGES[vi];
    const dx = village.x - plane.x;
    const dz = village.z - plane.z;
    if (dx * dx + dz * dz > 2600 * 2600) continue;
    for (const house of world.houses[vi]) {
      const p = project(cam, house.x, groundAt(house.x, house.z) + house.h, house.z);
      if (p) drawables.push({ cz: p.cz, draw: () => drawHouse(ctx, cam, house) });
    }
  }

  const cell = 90;
  const baseI = Math.floor(plane.x / cell);
  const baseJ = Math.floor(plane.z / cell);
  for (let j = baseJ - 18; j <= baseJ + 18; j += 1) {
    for (let i = baseI - 18; i <= baseI + 18; i += 1) {
      if (hash2(i, j) > 0.3) continue;
      const x = i * cell + hash2(i, j + 7) * 50;
      const z = j * cell + hash2(i + 3, j) * 50;
      const h = heightAt(x, z);
      if (h < 3.5 || h > 110) continue;
      let nearPad = false;
      for (const village of VILLAGES) {
        if (Math.abs(x - village.x) < 210 && Math.abs(z - village.z) < 210) nearPad = true;
      }
      for (const strip of STRIPS) {
        const local = stripLocal(strip, x, z);
        if (Math.abs(local.along) < strip.length / 2 + 60 && Math.abs(local.across) < 90) nearPad = true;
      }
      if (nearPad) continue;
      const size = 7 + hash2(i + 9, j + 9) * 6;
      const p = project(cam, x, h + size, z);
      if (p && p.cz < 1900) drawables.push({ cz: p.cz, draw: () => drawTree(ctx, cam, x, z, size) });
    }
  }

  const cloudCell = 750;
  const ci = Math.floor(plane.x / cloudCell);
  const cj = Math.floor(plane.z / cloudCell);
  for (let j = cj - 3; j <= cj + 4; j += 1) {
    for (let i = ci - 3; i <= ci + 3; i += 1) {
      if (hash2(i * 3, j * 5) > 0.34) continue;
      const x = i * cloudCell + hash2(i, j) * 420;
      const z = j * cloudCell + hash2(i + 1, j) * 420;
      const y = 500 + hash2(i, j + 2) * 240;
      const size = 170 + hash2(i + 4, j) * 190;
      const p = project(cam, x, y, z);
      if (!p) continue;
      drawables.push({
        cz: p.cz,
        draw: () => {
          ctx.fillStyle = 'rgba(234,216,206,0.4)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, size * p.scale * 0.5, size * p.scale * 0.13, 0, 0, Math.PI * 2);
          ctx.ellipse(p.x - size * p.scale * 0.22, p.y + 4, size * p.scale * 0.3, size * p.scale * 0.1, 0, 0, Math.PI * 2);
          ctx.ellipse(p.x + size * p.scale * 0.24, p.y + 3, size * p.scale * 0.32, size * p.scale * 0.11, 0, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    }
  }

  drawables.sort((a, b) => b.cz - a.cz);
  for (const item of drawables) item.draw();
}

function drawRain(ctx, rain, time) {
  if (rain <= 0.02) return;
  const count = Math.floor(rain * 190);
  ctx.strokeStyle = 'rgba(190,205,235,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const bucket = Math.floor(time * 24);
  for (let i = 0; i < count; i += 1) {
    const x = hash2(i, bucket) * VIEW.width;
    const y = hash2(i + 40, bucket) * VIEW.height;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

export function renderScene(ctx, world) {
  const cam = makeCamera(world.plane);
  drawSky(ctx, cam, world.time);
  drawTerrain(ctx, cam, world.plane, world.time);
  drawStormCurtain(ctx, cam, world.storm, world.plane, world.time);
  for (const strip of STRIPS) drawStrip(ctx, cam, strip, world.time);
  for (let vi = 0; vi < VILLAGES.length; vi += 1) {
    const state = world.delivered[vi] ? 'done' : vi === world.activeIndex ? 'active' : 'waiting';
    drawRing(ctx, cam, VILLAGES[vi], state, world.time);
  }
  drawCloudsAndObjects(ctx, cam, world);
  for (const pouch of world.pouches) drawPouch(ctx, cam, pouch);
  drawPlane(ctx, cam, world.plane, world);
  drawRain(ctx, world.stormInfo.rain, world.time);
  if (world.stormInfo.inside) {
    ctx.fillStyle = 'rgba(40,46,74,0.18)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  return cam;
}

export function stormFrontAt(storm, x) {
  return storm.front - 0.5 * x;
}

export { frontValue };
