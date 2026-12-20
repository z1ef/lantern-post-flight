// Instruments and screens: the lit cockpit panel, altitude / speed /
// heading readouts, compass strip, target and drop markers, plus the
// title, pause and end-of-sortie screens drawn over the live scene.

import { DIFFICULTIES, PALETTE, VIEW } from './config.js';
import { airspeedKnots, altitudeFeet, headingDegrees } from './flight.js';
import { predictImpact } from './pouch.js';
import { project } from './render.js';
import { clamp, distance2d, wrapAngle } from './rng.js';
import { groundAt, STRIPS, VILLAGES } from './terrain.js';

function panel(ctx, x, y, w, h, radius = 10) {
  ctx.fillStyle = 'rgba(13,17,28,0.82)';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

function drawGauge(ctx, cx, cy, radius, fraction, label, valueText, dangerBelow = -1) {
  ctx.fillStyle = '#0a0e18';
  ctx.strokeStyle = '#5a6a8a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const start = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  ctx.strokeStyle = '#8fa3c4';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 8; i += 1) {
    const a = start + (sweep * i) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (radius - 5), cy + Math.sin(a) * (radius - 5));
    ctx.lineTo(cx + Math.cos(a) * (radius - 1.5), cy + Math.sin(a) * (radius - 1.5));
    ctx.stroke();
  }
  if (dangerBelow >= 0) {
    ctx.strokeStyle = PALETTE.red;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3.5, start, start + sweep * dangerBelow);
    ctx.stroke();
  }
  const needle = start + sweep * clamp(fraction, 0, 1);
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * (radius - 7), cy + Math.sin(needle) * (radius - 7));
  ctx.stroke();
  ctx.fillStyle = '#d8deea';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + radius * 0.52);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(valueText, cx, cy + radius * 0.52 + 15);
}

function drawArtificialHorizon(ctx, cx, cy, radius, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.85);
  const pitchPx = clamp(plane.pitch * 46, -radius, radius);
  ctx.fillStyle = '#3d6ea8';
  ctx.fillRect(-radius * 1.6, -radius * 1.6 + pitchPx, radius * 3.2, radius * 1.6);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-radius * 1.6, pitchPx, radius * 3.2, radius * 1.6);
  ctx.strokeStyle = '#f4ead2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius * 1.6, pitchPx);
  ctx.lineTo(radius * 1.6, pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#5a6a8a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy);
  ctx.lineTo(cx - 5, cy);
  ctx.moveTo(cx + 5, cy);
  ctx.lineTo(cx + 16, cy);
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + radius + 13);
}

function drawCompassStrip(ctx, plane) {
  const w = 460;
  const x = VIEW.width / 2 - w / 2;
  const y = 14;
  panel(ctx, x, y, w, 34, 8);
  const heading = headingDegrees(plane);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 2, w - 8, 30);
  ctx.clip();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  const firstTick = Math.floor((heading - 95) / 15) * 15;
  for (let tick = firstTick; tick <= heading + 95; tick += 15) {
    const shown = ((tick % 360) + 360) % 360;
    const px = VIEW.width / 2 + (tick - heading) * 2.4;
    ctx.fillRect(px, y + 22, 1.6, shown % 45 === 0 ? 8 : 5);
    if (names[shown]) ctx.fillText(names[shown], px, y + 19);
    else if (shown % 30 === 0) ctx.fillText(String(shown / 10).padStart(2, '0'), px, y + 19);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 6, y + 34);
  ctx.lineTo(VIEW.width / 2 + 6, y + 34);
  ctx.lineTo(VIEW.width / 2, y + 42);
  ctx.closePath();
  ctx.fill();
}

function drawTargetMarker(ctx, cam, world) {
  const plane = world.plane;
  let target = null;
  let label = '';
  if (world.activeIndex < VILLAGES.length) {
    const village = VILLAGES[world.activeIndex];
    target = { x: village.x, y: groundAt(village.x, village.z) + 46, z: village.z };
    label = village.name.toUpperCase();
  } else {
    const strip = STRIPS[1];
    target = { x: strip.x, y: groundAt(strip.x, strip.z) + 40, z: strip.z };
    label = 'NORTH FIELD — LAND';
  }
  const distance = Math.round(distance2d(plane.x, plane.z, target.x, target.z));
  const p = project(cam, target.x, target.y, target.z);
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  const relative = wrapAngle(bearing - plane.heading);
  if (p && Math.abs(relative) < 1.15 && p.x > -80 && p.x < VIEW.width + 80 && p.y > -60 && p.y < VIEW.height + 60) {
    ctx.strokeStyle = PALETTE.ring;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 13);
    ctx.lineTo(p.x + 13, p.y);
    ctx.lineTo(p.x, p.y + 13);
    ctx.lineTo(p.x - 13, p.y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ring;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${label} · ${distance}m`, p.x, p.y - 22);
  } else {
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2 - 40;
    const radius = 210;
    const ax = cx + Math.sin(relative) * radius;
    const ay = cy - Math.cos(relative) * radius * 0.62;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(relative);
    ctx.fillStyle = PALETTE.ring;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(10, 9);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.ring;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${label} · ${distance}m`, ax, ay + 30);
  }
}

function drawDropMarker(ctx, cam, world) {
  const plane = world.plane;
  if (plane.grounded || world.pouchesLeft <= 0 || world.activeIndex >= VILLAGES.length) return;
  const impact = predictImpact(plane, world.wind);
  const village = VILLAGES[world.activeIndex];
  const miss = distance2d(impact.x, impact.z, village.x, village.z);
  const p = project(cam, impact.x, groundAt(impact.x, impact.z) + 1.5, impact.z);
  if (!p) return;
  const good = miss <= 90;
  const fair = miss <= 150;
  ctx.strokeStyle = good ? PALETTE.green : fair ? PALETTE.amber : 'rgba(244,234,210,0.75)';
  ctx.lineWidth = 2.2;
  const r = clamp(p.scale * 7, 5, 30);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - r - 5, p.y);
  ctx.lineTo(p.x + r + 5, p.y);
  ctx.moveTo(p.x, p.y - r - 5);
  ctx.lineTo(p.x, p.y + r + 5);
  ctx.stroke();
  ctx.fillStyle = good ? PALETTE.green : PALETTE.ink;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(good ? 'DROP!' : 'drop point', p.x, p.y - r - 10);
}

export function drawHud(ctx, cam, world) {
  const plane = world.plane;
  drawCompassStrip(ctx, plane);
  drawTargetMarker(ctx, cam, world);
  drawDropMarker(ctx, cam, world);

  panel(ctx, 16, 14, 252, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(`ALT ${altitudeFeet(plane)} ft`, 30, 44);
  ctx.fillText(`SPD ${airspeedKnots(plane)} kt`, 30, 72);
  ctx.fillText(`HDG ${String(headingDegrees(plane)).padStart(3, '0')}°`, 30, 100);

  panel(ctx, VIEW.width - 268, 14, 252, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(`SCORE ${world.score}`, VIEW.width - 30, 44);
  ctx.fillText(`DROPS ${world.deliveredCount}/7 · POUCH ${world.pouchesLeft}`, VIEW.width - 30, 72);
  const stormText = world.stormInfo.inside ? 'STORM: INSIDE!' : `STORM ${Math.max(0, Math.round(world.stormInfo.distance))}m`;
  ctx.fillStyle = world.stormInfo.inside || world.stormInfo.distance < 350 ? PALETTE.red : PALETTE.ink;
  ctx.fillText(stormText, VIEW.width - 30, 100);

  const panelY = VIEW.height - 118;
  panel(ctx, VIEW.width / 2 - 330, panelY, 660, 104, 14);
  drawGauge(ctx, VIEW.width / 2 - 240, panelY + 50, 38, plane.speed / 96, 'SPEED kt', String(airspeedKnots(plane)), 29 / 96);
  drawArtificialHorizon(ctx, VIEW.width / 2 - 110, panelY + 50, 36, plane);
  drawGauge(ctx, VIEW.width / 2 + 30, panelY + 50, 38, clamp((plane.alt - groundAt(plane.x, plane.z)) / 420, 0, 1), 'ALT ft', String(altitudeFeet(plane)));
  drawGauge(ctx, VIEW.width / 2 + 160, panelY + 50, 38, plane.fuel / 100, 'FUEL', `${Math.round(plane.fuel)}%`, 0.18);

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('THR', VIEW.width / 2 + 226, panelY + 30);
  ctx.fillText('HULL', VIEW.width / 2 + 226, panelY + 66);
  ctx.fillStyle = '#26304a';
  ctx.fillRect(VIEW.width / 2 + 262, panelY + 20, 52, 10);
  ctx.fillRect(VIEW.width / 2 + 262, panelY + 56, 52, 10);
  ctx.fillStyle = PALETTE.amber;
  ctx.fillRect(VIEW.width / 2 + 262, panelY + 20, 52 * plane.throttle, 10);
  ctx.fillStyle = plane.hull > 45 ? PALETTE.green : plane.hull > 20 ? PALETTE.amber : PALETTE.red;
  ctx.fillRect(VIEW.width / 2 + 262, panelY + 56, 52 * clamp(plane.hull / 100, 0, 1), 10);

  const minutes = Math.floor(world.time / 60);
  const seconds = Math.floor(world.time % 60);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${minutes}:${String(seconds).padStart(2, '0')}`, VIEW.width / 2 + 288, panelY + 92);

  if (world.message && world.time < world.messageUntil) {
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,12,20,0.55)';
    const w = ctx.measureText(world.message).width + 36;
    ctx.fillRect(VIEW.width / 2 - w / 2, 118, w, 40);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(world.message, VIEW.width / 2, 147);
  }

  const warnings = [];
  if (plane.stalled && !plane.grounded) warnings.push('STALL — NOSE DOWN, ADD POWER');
  if (plane.fuel <= 18 && plane.fuel > 0) warnings.push('LOW FUEL');
  if (plane.engineOut) warnings.push('ENGINE OUT — GLIDE TO A STRIP');
  if (world.stormInfo.inside) warnings.push('IN THE STORM — HULL TAKING DAMAGE');
  if (Math.abs(plane.x) > 2200 || plane.z > 9600 || plane.z < -700) warnings.push('TURN BACK TO THE COAST');
  if (warnings.length > 0 && Math.sin(world.time * 7) > -0.35) {
    ctx.fillStyle = PALETTE.red;
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(warnings[0], VIEW.width / 2, 196);
  }

  ctx.fillStyle = 'rgba(244,234,210,0.66)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('W/S pitch · A/D bank · SHIFT/CTRL throttle · SPACE drop · hold mouse to steer · P pause', 16, VIEW.height - 10);
}

export function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,22,0.42)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 430, 64, 860, 470, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('LANTERN POST', VIEW.width / 2, 146);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('7 drops · 1 storm · land home before dark', VIEW.width / 2, 184);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,234,210,0.88)';
  ctx.fillText('Fly the dusk mail run up the coast. Drop a pouch into each lit village ring,', VIEW.width / 2, 220);
  ctx.fillText('mind the wind and your fuel, outrun the storm front, then land at North Field.', VIEW.width / 2, 244);

  ctx.textAlign = 'left';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.ink;
  const lines = [
    'W / S or ↑ / ↓ — climb and dive',
    'A / D or ← / → — bank and turn',
    'SHIFT / CTRL — throttle up and down',
    'SPACE — drop the mail pouch',
    'Hold mouse — steer toward the pointer',
    'P — pause · M — mute · ENTER — fly',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2 - 390, 292 + i * 24));
  ctx.fillStyle = 'rgba(244,234,210,0.8)';
  ctx.font = '600 14px system-ui, sans-serif';
  const tips = [
    'The green reticle predicts where',
    'the pouch will land. Bullseye',
    'within 25m scores 500.',
    '',
    'Slow flight stalls. The storm',
    'shreds the hull — stay ahead',
    'of the front line.',
  ];
  tips.forEach((line, i) => ctx.fillText(line, VIEW.width / 2 + 90, 292 + i * 22));

  world.difficultyButtons = [];
  DIFFICULTIES.forEach((difficulty, i) => {
    const x = VIEW.width / 2 - 390 + i * 270;
    const y = 452;
    const selected = world.difficultyIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,179,71,0.24)' : 'rgba(38,48,74,0.7)';
    ctx.strokeStyle = selected ? PALETTE.amber : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, 250, 58, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${i + 1} · ${difficulty.name}`, x + 125, y + 25);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(difficulty.blurb, x + 125, y + 45);
    world.difficultyButtons.push({ x, y, w: 250, h: 58, index: i });
  });

  ctx.fillStyle = PALETTE.amber;
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (Math.sin(world.time * 3.4) > -0.4) ctx.fillText('PRESS ENTER TO TAKE OFF', VIEW.width / 2, 574);
}

export function drawEnd(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,22,0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 360, 110, 720, 440, 18);
  ctx.textAlign = 'center';
  const won = world.endKind === 'won';
  ctx.fillStyle = won ? PALETTE.green : PALETTE.red;
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(won ? 'MAIL DELIVERED' : 'SORTIE LOST', VIEW.width / 2, 182);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(world.endReason, VIEW.width / 2, 220);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const rows = world.endRows;
  rows.forEach((row, i) => {
    ctx.fillText(row[0], VIEW.width / 2 - 300, 272 + i * 30);
    ctx.textAlign = 'right';
    ctx.fillText(row[1], VIEW.width / 2 + 300, 272 + i * 30);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`FINAL SCORE ${world.score} · GRADE ${world.grade}`, VIEW.width / 2, 272 + rows.length * 30 + 26);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('Press ENTER to fly the run again', VIEW.width / 2, 272 + rows.length * 30 + 66);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8,10,22,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Press P to keep flying', VIEW.width / 2, VIEW.height / 2 + 28);
}
