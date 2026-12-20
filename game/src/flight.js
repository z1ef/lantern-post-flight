// The mail plane itself: throttle, pitch, bank, stall, fuel and hull.
// Arcade-true rather than simulator-true: every control answers at every
// speed, but climbing bleeds speed, banking sinks, and slow flight stalls.

import { PLANE } from './config.js';
import { clamp, wrapAngle } from './rng.js';
import { groundAt, isSea, onStrip, STRIPS } from './terrain.js';

export function createPlane() {
  const strip = STRIPS[0];
  return {
    x: strip.x,
    z: strip.z - 190,
    alt: groundAt(strip.x, strip.z - 190) + 2.2,
    heading: 0,
    speed: 0,
    pitch: 0,
    bank: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    hull: PLANE.hullCapacity,
    grounded: true,
    engineOut: false,
    stalled: false,
    vy: 0,
    propPhase: 0,
  };
}

export function airspeedKnots(plane) {
  return Math.round(plane.speed * 1.944);
}

export function altitudeFeet(plane) {
  return Math.max(0, Math.round((plane.alt - groundAt(plane.x, plane.z)) * 3.281));
}

export function headingDegrees(plane) {
  const deg = Math.round((plane.heading * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}

function approach(current, target, rate, dt) {
  const step = rate * dt;
  if (current < target) return Math.min(target, current + step);
  return Math.max(target, current - step);
}

/**
 * Advance the plane one step. `controls` carries pitchIn (-1 dive..1 climb),
 * bankIn (-1 left..1 right) and throttleDelta. Returns event flags:
 * { tookOff, landed, crashed, ditched, scraped, stalled }.
 */
export function stepPlane(plane, controls, dt, env) {
  const events = { tookOff: false, landed: null, crashed: false, ditched: false, scraped: false, stalled: false };
  const ground = groundAt(plane.x, plane.z);

  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt, 0, 1);
  if (plane.fuel <= 0) {
    plane.fuel = 0;
    plane.engineOut = true;
    plane.throttle = 0;
  }

  const pitchTarget = controls.pitchIn * PLANE.maxPitch;
  const bankTarget = controls.bankIn * PLANE.maxBank;
  plane.pitch = approach(plane.pitch, pitchTarget, 1.9, dt);
  plane.bank = approach(plane.bank, bankTarget, 2.4, dt);

  if (env.turbulence > 0) {
    plane.bank += env.gustBank * env.turbulence * dt * 2.2;
    plane.pitch += env.gustPitch * env.turbulence * dt * 1.4;
    plane.bank = clamp(plane.bank, -1.25, 1.25);
    plane.pitch = clamp(plane.pitch, -0.85, 0.85);
  }

  const targetSpeed = plane.engineOut ? 33 : 16 + plane.throttle * (PLANE.maxSpeed - 16);
  const accel = clamp((targetSpeed - plane.speed) * 0.35, -11, 7.5);
  const pitchDrag = plane.grounded ? 0 : plane.pitch * 9;
  plane.speed = clamp(plane.speed + (accel - pitchDrag) * dt, 8, 96);
  plane.propPhase += dt * (4 + plane.throttle * 46);

  if (!plane.engineOut && plane.fuel > 0) {
    plane.fuel = Math.max(0, plane.fuel - (0.09 + plane.throttle * 0.27) * env.fuelBurn * dt);
  }

  const wasGrounded = plane.grounded;
  if (plane.grounded) {
    plane.heading += controls.bankIn * 0.35 * dt * clamp(plane.speed / 20, 0, 1);
    plane.alt = ground + 2.2;
    plane.vy = 0;
    if (plane.speed >= PLANE.liftSpeed && plane.pitch > 0.08) {
      plane.grounded = false;
      events.tookOff = true;
    }
  } else {
    const turnRate = (Math.tan(clamp(plane.bank, -1.1, 1.1)) * 9.81) / Math.max(plane.speed, 20) * 1.55;
    plane.heading = wrapAngle(plane.heading + turnRate * dt);
    plane.stalled = plane.speed < PLANE.stallSpeed;
    events.stalled = plane.stalled;
    let sink = plane.stalled ? (PLANE.stallSpeed - plane.speed) * 0.6 + 2.5 : 1.1;
    sink += Math.abs(plane.bank) * 2.0;
    if (plane.engineOut) sink += 1.6;
    plane.vy = plane.pitch * plane.speed * 0.42 - sink;
    plane.alt += plane.vy * dt;
  }

  const windDrift = plane.grounded ? 0 : 0.3;
  plane.x += (Math.sin(plane.heading) * plane.speed + env.windX * windDrift) * dt;
  plane.z += (Math.cos(plane.heading) * plane.speed + env.windZ * windDrift) * dt;

  if (!plane.grounded && !wasGrounded) {
    const floor = groundAt(plane.x, plane.z) + 2.2;
    if (plane.alt <= floor) {
      plane.alt = floor;
      const strip = STRIPS.find((s) => onStrip(s, plane.x, plane.z, 6));
      if (isSea(plane.x, plane.z) && !strip) {
        events.ditched = true;
        plane.hull = 0;
      } else if (strip) {
        const aligned = Math.abs(wrapAngle(plane.heading - strip.heading)) < 0.4 ||
          Math.abs(wrapAngle(plane.heading - strip.heading - Math.PI)) < 0.4;
        if (aligned && plane.speed < 52 && plane.vy > -7.5 && Math.abs(plane.bank) < 0.45) {
          plane.grounded = true;
          events.landed = strip;
        } else {
          events.crashed = true;
          plane.hull = 0;
        }
      } else if (plane.speed < 31 && plane.vy > -4.5 && Math.abs(plane.bank) < 0.3) {
        plane.grounded = true;
        events.landed = 'rough';
        plane.hull = Math.max(1, plane.hull - 22);
      } else if (plane.vy > -3 && plane.speed >= 31) {
        events.scraped = true;
        plane.hull -= 30 * dt;
        plane.alt = floor + 1.2;
        plane.vy = 1.5;
        if (plane.hull <= 0) events.crashed = true;
      } else {
        events.crashed = true;
        plane.hull = 0;
      }
    }
  }

  if (plane.hull < 0) plane.hull = 0;
  return events;
}
