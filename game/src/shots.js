// First Snow — the deterministic screenshot scenes behind
// ?shot=start|play|goal|end. Each one plays the real rules forward from a fresh
// match for a fixed script, steered by the autopilot, so the frame is what a
// real game looks like and the same seed always gives the same frame.

import { GOAL_CELEBRATION_SECONDS, HALFTIME_SECONDS, HALF_SECONDS, PITCH, STEP, clockMinute } from './config.js';
import { createMatch, registerGoal, resetForKickoff, teamPlayers } from './players.js';
import { EVENT_GOAL, completeRestart, giveBall, shootBall, stepBall } from './physics.js';
import { autopilotStep, stepAllAi } from './ai.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY } from './render.js';

/** Confetti falls, the crowd settles and the shake fades — shared by shots and play. */
export function stepCelebration(match, dt) {
  for (const piece of match.confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 60 * dt;
    piece.spin += dt * 3;
    if (piece.y > 720) {
      piece.y = -10;
      piece.x = 320 + match.random() * 640;
    }
  }
  match.crowdJump = Math.max(0, match.crowdJump - dt * 0.45);
  match.crowdExcitement = Math.max(0.25, match.crowdExcitement - dt * 0.12);
  match.shake = Math.max(0, match.shake - dt * 14);
}

/** Advance the clock and the world one fixed step of open play. */
function stepOpenPlay(match, dt, useAutopilot) {
  let events;
  if (useAutopilot) events = autopilotStep(match, dt);
  else events = stepAllAi(match, dt);
  match.clock += dt;
  if (match.throwInTeam || match.goalKickTeam) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) completeRestart(match);
  }
  stepCelebration(match, dt);
  return events;
}

/**
 * Set `match` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, match) {
  if (name === 'goal') return stageGoalShot(match);
  if (name === 'end') return stageEndShot(match);
  if (name === 'play') return stagePlayShot(match);
  return stageStartShot(match);
}

function stageStartShot(match) {
  resetForKickoff(match, 'wolves');
  match.phase = 'play';
  match.clock = 0;
  match.half = 1;
  match.ticker = 'Kick-off at Snowline Bowl — Alpine Wolves get us under way.';
  match.tickerTimer = 10;
  match.time = 0.5;
  return { screen: SCREEN_PLAY };
}

function stagePlayShot(match) {
  resetForKickoff(match, 'wolves');
  match.phase = 'play';
  match.clock = 34;
  match.half = 1;
  match.ticker = 'Wren carries it forward — the Wolves are building an attack.';
  match.tickerTimer = 10;
  // Open play in one-second chunks, Wolves pushing right. Stop as soon as the
  // ball is alive in midfield with the Wolves on it; if a goal sneaks in,
  // restart from kickoff and keep playing. If play stalls deep in either
  // third, reset the attack so the frame stays a midfield move.
  let played = 0;
  let goodFrame = false;
  while (played < 14 && !goodFrame) {
    for (let i = 0; i < 1 / STEP; i += 1) {
      const events = stepOpenPlay(match, STEP, true);
      match.time += STEP;
      if (events & EVENT_GOAL) {
        resetForKickoff(match, match.goalTeam === 'wolves' ? 'rams' : 'wolves');
        match.score = { wolves: 0, rams: 0 };
        match.scorers.length = 0;
        match.phase = 'play';
      }
    }
    played += 1;
    const ball = match.ball;
    const midfield = ball.x > 380 && ball.x < 920;
    const wolvesBall = ball.holder && ball.holder.team === 'wolves';
    const looseMoving = !ball.holder && Math.hypot(ball.vx, ball.vy) > 120;
    goodFrame = midfield && (wolvesBall || looseMoving);
  }
  if (!goodFrame) {
    // Fall back to a staged midfield move through the same state the game
    // itself uses: Wren carrying the ball, support runners around her.
    resetForKickoff(match, 'wolves');
    match.phase = 'play';
    const carrier = teamPlayers(match, 'wolves').find((player) => player.role === 'MF');
    carrier.x = 700;
    carrier.y = 380;
    carrier.facing = 0;
    giveBall(match, carrier);
    const winger = teamPlayers(match, 'wolves').find((player) => player.role === 'FW');
    winger.x = 860;
    winger.y = 300;
    const presser = teamPlayers(match, 'rams').find((player) => player.role === 'MF');
    presser.x = 770;
    presser.y = 420;
  }
  match.time = 7.5;
  return { screen: SCREEN_PLAY };
}

function stageGoalShot(match) {
  resetForKickoff(match, 'wolves');
  match.phase = 'play';
  match.clock = 41;
  match.half = 1;
  match.score = { wolves: 0, rams: 0 };
  match.scorers.length = 0;
  // Script the finish: Ash with the ball on the edge of the area, the keeper
  // drawn to the wrong side, a rising shot for the far corner.
  const shooter = teamPlayers(match, 'wolves').find((player) => player.role === 'FW');
  const keeper = teamPlayers(match, 'rams').find((player) => player.role === 'GK');
  shooter.x = 1005;
  shooter.y = 380;
  shooter.facing = 0;
  keeper.x = PITCH.x + PITCH.width - 26;
  keeper.y = 428;
  giveBall(match, shooter);
  shootBall(match, shooter, 0.9);
  let scored = false;
  for (let i = 0; i < 2.5 / STEP; i += 1) {
    const events = stepOpenPlay(match, STEP, false);
    match.time += STEP;
    if (events & EVENT_GOAL) {
      scored = true;
      break;
    }
  }
  if (!scored) {
    // The keeper got there: put the ball over the line and let the real goal
    // path run — the frame is still the game's own goal state.
    const ball = match.ball;
    ball.holder = null;
    ball.x = PITCH.x + PITCH.width - 5;
    ball.y = PITCH.goalMouthTop + 30;
    ball.z = 0;
    ball.vx = 220;
    ball.vy = 0;
    ball.vz = 0;
    ball.lastTouchPlayer = shooter;
    stepBall(match, STEP);
    if (match.phase !== 'goal') registerGoal(match, 'wolves', shooter);
  }
  // Let the celebration bloom for half a second so confetti and the crowd read.
  match.phase = 'goal';
  match.phaseTimer = GOAL_CELEBRATION_SECONDS;
  match.crowdJump = 1;
  match.crowdExcitement = 1;
  match.shake = 9;
  for (let i = 0; i < 0.5 / STEP; i += 1) {
    stepCelebration(match, STEP);
    match.time += STEP;
  }
  match.ticker = `${shooter.name} scores for Alpine Wolves! ${clockMinute(match.clock)}' — Snowline Bowl erupts!`;
  match.tickerTimer = 10;
  return { screen: SCREEN_GOAL };
}

function stageEndShot(match) {
  resetForKickoff(match, 'wolves');
  match.phase = 'play';
  match.clock = 0;
  match.half = 1;
  match.score = { wolves: 0, rams: 0 };
  match.scorers.length = 0;
  // Play the whole match at full speed: two 60-second halves, Wolves pushing
  // with the autopilot, the Rams defending with the normal AI.
  let guard = 0;
  while (match.half <= 2 && guard < 40000) {
    guard += 1;
    const events = stepOpenPlay(match, STEP, true);
    match.time += STEP;
    if (match.clock >= HALF_SECONDS * 2) break;
    if (events & EVENT_GOAL) {
      const conceding = match.goalTeam === 'wolves' ? 'rams' : 'wolves';
      for (let i = 0; i < GOAL_CELEBRATION_SECONDS / STEP; i += 1) {
        stepCelebration(match, STEP);
        match.time += STEP;
      }
      if (match.clock >= HALFTIME_SECONDS * 2) break;
      if (match.half === 1 && match.clock >= HALFTIME_SECONDS) {
        match.half = 2;
        resetForKickoff(match, 'rams');
        match.phase = 'play';
        continue;
      }
      resetForKickoff(match, conceding);
      match.phase = 'play';
      continue;
    }
    if (match.half === 1 && match.clock >= HALFTIME_SECONDS) {
      match.half = 2;
      resetForKickoff(match, 'rams');
      match.phase = 'play';
    }
  }
  match.clock = HALF_SECONDS * 2;
  match.half = 2;
  match.phase = 'fulltime';
  match.phaseTimer = 0;
  match.ticker = 'Full time at Snowline Bowl.';
  match.tickerTimer = 10;
  match.confetti.length = 0;
  match.crowdJump = 0;
  match.shake = 0;
  return { screen: SCREEN_FULLTIME };
}

/** Build a fresh match for a shot name and stage it. */
export function buildShot(name, seed) {
  const match = createMatch(seed);
  const scene = stageShot(name, match);
  return { match, screen: scene.screen };
}
