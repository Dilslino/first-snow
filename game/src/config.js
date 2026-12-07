// Midnight Derby — every tuning number, colour and team fact in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The pitch rectangle, in logical pixels. Goals sit on its left and right edges. */
export const PITCH = {
  x: 70,
  y: 110,
  width: 1140,
  height: 540,
  goalMouthTop: 300,
  goalMouthBottom: 460,
  goalDepth: 26,
  crossbarZ: 30,
};

/** Seconds of play per half; a full match is two halves plus a short break. */
export const HALF_SECONDS = 60;
export const HALFTIME_SECONDS = 4;
export const GOAL_CELEBRATION_SECONDS = 2.6;
export const THROWIN_PAUSE_SECONDS = 0.8;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BALL = {
  radius: 8,
  friction: 1.35,
  maxSpeed: 980,
  passSpeed: 540,
  shootSpeed: 820,
  shootLift: 300,
  dribbleGap: 17,
};

export const PLAYER = {
  radius: 13,
  baseSpeed: 205,
  sprintSpeed: 292,
  accel: 1500,
  tackleRange: 21,
  trapRange: 24,
  staminaDrain: 26,
  staminaRegen: 15,
};

export const TEAMS = {
  foxes: {
    key: 'foxes',
    name: 'Ember Foxes',
    short: 'FOX',
    shirt: '#ff7a1a',
    trim: '#7a1f00',
    shorts: '#3a1503',
    attackRight: true,
    players: [
      { number: 1, name: 'Bram', role: 'GK' },
      { number: 4, name: 'Alder', role: 'DF' },
      { number: 5, name: 'Sorrel', role: 'DF' },
      { number: 8, name: 'Wren', role: 'MF' },
      { number: 9, name: 'Ash', role: 'FW' },
    ],
  },
  gulls: {
    key: 'gulls',
    name: 'Harbor Gulls',
    short: 'GUL',
    shirt: '#17b6a4',
    trim: '#f2f7f5',
    shorts: '#0b3f3a',
    attackRight: false,
    players: [
      { number: 1, name: 'Marlow', role: 'GK' },
      { number: 3, name: 'Drift', role: 'DF' },
      { number: 6, name: 'Kelp', role: 'DF' },
      { number: 7, name: 'Pip', role: 'MF' },
      { number: 10, name: 'Sable', role: 'FW' },
    ],
  },
};

export const STADIUM = 'Lantern Park';

export const PALETTE = {
  night: '#0a1220',
  standTop: '#131c2e',
  standBottom: '#101827',
  grassA: '#2e7d32',
  grassB: '#2a7030',
  line: '#eef7ee',
  board: '#0d1526',
  boardEdge: '#2b3a55',
  text: '#f4f7f2',
  muted: '#9fb2c8',
  gold: '#f2c94c',
  foxes: '#ff7a1a',
  gulls: '#17b6a4',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** A small deterministic generator (mulberry32) so a seed always replays the same match. */
export function createSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Match clock seconds (0..120) shown as a 90-minute soccer minute. */
export function clockMinute(clockSeconds) {
  return Math.min(90, Math.floor((clockSeconds / (HALF_SECONDS * 2)) * 90) + 1);
}

/** "MM:SS" of the clock inside the current half. */
export function clockText(clockSeconds, half) {
  const within = half === 1 ? clockSeconds : clockSeconds - HALF_SECONDS;
  const total = Math.max(0, Math.floor(within));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
