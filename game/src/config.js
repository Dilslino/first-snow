// First Snow — every tuning number, colour and team fact in one place.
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
  shootSpeed: 780,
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
  wolves: {
    key: 'wolves',
    name: 'Alpine Wolves',
    short: 'WOL',
    shirt: '#4a90d9',
    trim: '#f4f8ff',
    shorts: '#1d3a5f',
    attackRight: true,
    players: [
      { number: 1, name: 'Bram', role: 'GK' },
      { number: 4, name: 'Alder', role: 'DF' },
      { number: 5, name: 'Sorrel', role: 'DF' },
      { number: 8, name: 'Wren', role: 'MF' },
      { number: 9, name: 'Ash', role: 'FW' },
    ],
  },
  rams: {
    key: 'rams',
    name: 'Highland Rams',
    short: 'RAM',
    shirt: '#7a1f2b',
    trim: '#f2e6c9',
    shorts: '#2b0f14',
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

export const STADIUM = 'Snowline Bowl';

export const PALETTE = {
  night: '#1a2436',
  standTop: '#232f45',
  standBottom: '#1c2739',
  grassA: '#edf1f6',
  grassB: '#e2e9f2',
  line: '#1d3a5f',
  board: '#0d1526',
  boardEdge: '#2b3a55',
  text: '#f4f7f2',
  muted: '#9fb2c8',
  gold: '#f2c94c',
  wolves: '#4a90d9',
  rams: '#7a1f2b',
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
