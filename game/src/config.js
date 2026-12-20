// LANTERN POST tuning: canvas size, flight numbers, scoring bands and the
// three difficulty settings the title screen offers.

export const VIEW = { width: 1280, height: 720, fovDeg: 64 };
export const STEP = 1 / 60;

export const PLANE = {
  maxSpeed: 82,
  cruiseSpeed: 56,
  stallSpeed: 29,
  liftSpeed: 28,
  maxBank: 0.95,
  maxPitch: 0.62,
  fuelCapacity: 100,
  hullCapacity: 100,
};

export const POUCH = {
  carried: 9,
  chuteDelay: 0.45,
  chuteSink: 7.5,
  gravity: 9.8,
};

export const SCORE_BANDS = [
  { within: 25, points: 500, label: 'BULLSEYE' },
  { within: 50, points: 350, label: 'ON THE LANTERNS' },
  { within: 90, points: 200, label: 'INSIDE THE RING' },
  { within: 150, points: 80, label: 'VILLAGE EDGE' },
];

export const RING_RADIUS = 90;
export const DELIVER_RADIUS = 150;

export const DIFFICULTIES = [
  { id: 'calm', name: 'CALM DUSK', stormSpeed: 9.5, windX: 2.5, windZ: -1.0, fuelBurn: 0.92, blurb: 'Slow storm, light air' },
  { id: 'breeze', name: 'SEA BREEZE', stormSpeed: 13.5, windX: 5.0, windZ: -2.0, fuelBurn: 1.0, blurb: 'The intended run' },
  { id: 'gale', name: 'GALE WARNING', stormSpeed: 17.5, windX: 8.0, windZ: -3.5, fuelBurn: 1.12, blurb: 'Fast front, hard drift' },
];

export const PALETTE = {
  skyTop: '#131a3d',
  skyMid: '#3a3568',
  skyLow: '#b85c5e',
  horizon: '#f2a65a',
  seaDeep: '#1d3a5f',
  seaLit: '#2e5a86',
  sand: '#c9a06b',
  grassLow: '#4d7a45',
  grassHigh: '#6f9a52',
  rock: '#7a6a5e',
  snow: '#e8e4da',
  ring: '#ffd94d',
  ringDim: '#8a7a3a',
  panel: '#10141f',
  panelEdge: '#3d4a63',
  ink: '#f4ead2',
  amber: '#ffb347',
  red: '#ff5a4d',
  green: '#7ee08a',
};
