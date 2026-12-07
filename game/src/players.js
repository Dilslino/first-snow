// First Snow — the match state: two 5-a-side teams, the ball, the score,
// the clock and the celebration. Pure data and placement; no drawing, no input.

import { BALL, GOAL_CELEBRATION_SECONDS, HALF_SECONDS, PITCH, PLAYER, TEAMS, clamp, createSeededRandom } from './config.js';

/** A player on the pitch: position, velocity, stamina, role and home anchor. */
export function createPlayer(teamKey, spec, x, y) {
  return {
    team: teamKey,
    number: spec.number,
    name: spec.name,
    role: spec.role,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: teamKey === 'wolves' ? 0 : Math.PI,
    stamina: 100,
    homeX: x,
    homeY: y,
    tackleCooldown: 0,
    holdTime: 0,
    hasBall: false,
  };
}

/** Kickoff spots for one team. `attackRight` faces the right-hand goal. */
export function kickoffSpots(teamKey, attackRight) {
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const sign = attackRight ? 1 : -1;
  const mirror = (dx) => cx + sign * dx;
  return {
    GK: { x: PITCH.x + (attackRight ? 55 : PITCH.width - 55), y: cy },
    DF: [
      { x: mirror(-330), y: cy - 130 },
      { x: mirror(-330), y: cy + 130 },
    ],
    MF: { x: mirror(-160), y: cy },
    FW: { x: mirror(-45), y: cy + 26 },
  };
}

export function buildTeam(teamKey, attackRight) {
  const team = TEAMS[teamKey];
  const spots = kickoffSpots(teamKey, attackRight);
  const players = [];
  let dfIndex = 0;
  for (const spec of team.players) {
    let spot;
    if (spec.role === 'GK') spot = spots.GK;
    else if (spec.role === 'DF') spot = spots.DF[dfIndex++];
    else if (spec.role === 'MF') spot = spots.MF;
    else spot = spots.FW;
    players.push(createPlayer(teamKey, spec, spot.x, spot.y));
  }
  return players;
}

/** A fresh match: teams placed for kickoff, ball at the centre spot, clock at 0:00. */
export function createMatch(seed) {
  const random = createSeededRandom(seed);
  const match = {
    seed,
    random,
    wolves: buildTeam('wolves', true),
    rams: buildTeam('rams', false),
    ball: {
      x: PITCH.x + PITCH.width / 2,
      y: PITCH.y + PITCH.height / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      holder: null,
      lastTouch: 'wolves',
      lastTouchPlayer: null,
      lastKickAt: -10,
      trail: [],
    },
    score: { wolves: 0, rams: 0 },
    clock: 0,
    half: 1,
    phase: 'title',
    phaseTimer: 0,
    kickoffTeam: 'wolves',
    controlled: null,
    goalScorer: null,
    goalTeam: null,
    scorers: [],
    ticker: 'Welcome to Snowline Bowl in the falling snow.',
    tickerTimer: 0,
    confetti: [],
    shake: 0,
    crowdExcitement: 0.25,
    crowdJump: 0,
    time: 0,
    goalKickTeam: null,
    throwInTeam: null,
    throwInPoint: null,
    stats: { passes: 0, shots: 0, tackles: 0 },
  };
  resetForKickoff(match, 'wolves');
  return match;
}

export function allPlayers(match) {
  return [...match.wolves, ...match.rams];
}

export function teamPlayers(match, teamKey) {
  return teamKey === 'wolves' ? match.wolves : match.rams;
}

export function opponentOf(teamKey) {
  return teamKey === 'wolves' ? 'rams' : 'wolves';
}

export function goalkeeperOf(match, teamKey) {
  return teamPlayers(match, teamKey).find((player) => player.role === 'GK');
}

/** Place both teams for a kickoff and give the ball to the kicking team's forward. */
export function resetForKickoff(match, kickingTeam) {
  match.kickoffTeam = kickingTeam;
  const wolvesSpots = kickoffSpots('wolves', true);
  const ramsSpots = kickoffSpots('rams', false);
  placeTeam(match.wolves, wolvesSpots);
  placeTeam(match.rams, ramsSpots);
  const ball = match.ball;
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.length = 0;
  const forward = teamPlayers(match, kickingTeam).find((player) => player.role === 'FW');
  ball.holder = forward;
  ball.lastTouch = kickingTeam;
  if (forward) forward.hasBall = true;
  match.controlled = null;
  match.goalScorer = null;
  match.goalTeam = null;
  match.throwInTeam = null;
  match.goalKickTeam = null;
  match.shake = 0;
}

function placeTeam(players, spots) {
  let dfIndex = 0;
  for (const player of players) {
    let spot;
    if (player.role === 'GK') spot = spots.GK;
    else if (player.role === 'DF') spot = spots.DF[dfIndex++];
    else if (player.role === 'MF') spot = spots.MF;
    else spot = spots.FW;
    player.x = spot.x;
    player.y = spot.y;
    player.homeX = spot.x;
    player.homeY = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.stamina = Math.max(player.stamina, 60);
    player.hasBall = false;
    player.tackleCooldown = 0;
  }
}

/** Sprint drains stamina, standing still restores it; tired legs run slower. */
export function updateStamina(player, sprinting, moving, dt) {
  if (sprinting && moving) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
}

/** Current top speed for a player: sprinting is fast only while stamina lasts. */
export function playerTopSpeed(player, sprinting) {
  const tired = 0.72 + (player.stamina / 100) * 0.28;
  const base = PLAYER.baseSpeed * tired;
  if (!sprinting || player.stamina <= 1) return base;
  return PLAYER.sprintSpeed * tired;
}

/** The nearest player of a team to a point (goalkeepers count, but last). */
export function nearestPlayer(match, teamKey, x, y, skipGoalkeeper) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of teamPlayers(match, teamKey)) {
    if (skipGoalkeeper && player.role === 'GK') continue;
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Record a goal: score, scorer, banner data, confetti and crowd eruption. */
export function registerGoal(match, scoringTeam, scorer) {
  match.score[scoringTeam] += 1;
  match.goalTeam = scoringTeam;
  match.goalScorer = scorer;
  match.phase = 'goal';
  match.phaseTimer = GOAL_CELEBRATION_SECONDS;
  match.shake = 9;
  match.crowdExcitement = 1;
  match.crowdJump = 1;
  const minute = Math.min(90, Math.floor((match.clock / (HALF_SECONDS * 2)) * 90) + 1);
  match.scorers.push({ team: scoringTeam, name: scorer ? scorer.name : 'Unknown', minute });
  match.ticker = scorer
    ? `${scorer.name} scores for ${TEAMS[scoringTeam].name}! ${minute}' — Snowline Bowl erupts!`
    : `${TEAMS[scoringTeam].name} score! ${minute}'`;
  match.tickerTimer = 6;
  match.confetti.length = 0;
  for (let i = 0; i < 130; i += 1) {
    match.confetti.push({
      x: 320 + match.random() * 640,
      y: 60 + match.random() * 120,
      vx: (match.random() - 0.5) * 160,
      vy: 40 + match.random() * 130,
      size: 4 + match.random() * 6,
      color: ['#ff7a1a', '#17b6a4', '#f2c94c', '#ffffff', '#ff5d8f'][Math.floor(match.random() * 5)],
      spin: match.random() * Math.PI * 2,
    });
  }
  const ball = match.ball;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.holder = null;
  ball.trail.length = 0;
}

export { clamp };
