// First Snow — the brains: teammates opening space, opponents pressing and
// marking, goalkeepers holding their line and diving at hard shots, plus the
// autopilot that steers scripted attacks for the deterministic screenshots.

import { PITCH, PLAYER, clamp, distance } from './config.js';
import { allPlayers, goalkeeperOf, nearestPlayer, opponentOf, playerTopSpeed, teamPlayers, updateStamina } from './players.js';
import { movePlayer, passBall, resolveChallenges, shootBall, stepBall } from './physics.js';

/** Where a player stands when their team has the ball: anchor shifted toward play. */
function supportSpot(match, player) {
  const ball = match.ball;
  const attackRight = player.team === 'wolves';
  const sign = attackRight ? 1 : -1;
  const shift = clamp((ball.x - (PITCH.x + PITCH.width / 2)) / (PITCH.width / 2), -1, 1) * 130;
  let x = player.homeX + shift * 0.7;
  let y = player.homeY + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.22;
  if (player.role === 'FW') x = player.homeX + shift + sign * 60;
  if (player.role === 'MF') x = player.homeX + shift;
  return { x, y };
}

/** Where a player stands when the opponents have the ball: goal-side and compact. */
function defensiveSpot(match, player) {
  const ball = match.ball;
  const ownGoalX = player.team === 'wolves' ? PITCH.x : PITCH.x + PITCH.width;
  const t = clamp(Math.abs(ball.x - ownGoalX) / PITCH.width, 0, 1);
  const x = player.homeX + (ownGoalX - player.homeX) * (1 - t) * 0.45;
  const y = player.homeY + (ball.y - player.homeY) * 0.3;
  return { x, y };
}

/** Steer a player toward a point at their top speed, easing in as they arrive. */
function steerToward(player, targetX, targetY, topSpeed, dt) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    player.vx *= 0.8;
    player.vy *= 0.8;
    return;
  }
  const speed = Math.min(topSpeed, d * 6);
  const wantX = (dx / d) * speed;
  const wantY = (dy / d) * speed;
  player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
}

/** The keeper's line: a step off the goal line, tracking the ball's height. */
function keeperSpot(match, keeper) {
  const ball = match.ball;
  const ownGoalX = keeper.team === 'wolves' ? PITCH.x : PITCH.x + PITCH.width;
  const out = keeper.team === 'wolves' ? 34 : -34;
  const y = clamp(ball.y, PITCH.goalMouthTop + 12, PITCH.goalMouthBottom - 12);
  return { x: ownGoalX + out, y };
}

/** Decide one AI player's move for this step; returns nothing, moves the player. */
export function stepAiPlayer(match, player, dt) {
  const ball = match.ball;
  const topSpeed = playerTopSpeed(player, false);
  updateStamina(player, false, Math.hypot(player.vx, player.vy) > 30, dt);

  if (player.role === 'GK') {
    stepGoalkeeper(match, player, dt);
    movePlayer(player, dt);
    return;
  }

  const ourBall = ball.holder && ball.holder.team === player.team;
  const loose = !ball.holder;
  const nearestOurs = nearestPlayer(match, player.team, ball.x, ball.y, true);

  if (ball.holder === player) {
    // Dribble at the goal, swerving away from the nearest defender.
    const attackRight = player.team === 'wolves';
    const goalX = attackRight ? PITCH.x + PITCH.width : PITCH.x;
    const goalY = PITCH.y + PITCH.height / 2;
    let aimY = goalY + (player.y < goalY ? -40 : 40);
    const presser = nearestPlayer(match, opponentOf(player.team), player.x, player.y, true);
    if (presser && distance(presser.x, presser.y, player.x, player.y) < 70) {
      aimY = player.y + (player.y < goalY ? -90 : 90);
    }
    const goalDistance = distance(player.x, player.y, goalX, goalY);
    steerToward(player, goalX, aimY, playerTopSpeed(player, goalDistance > 150), dt);
    if (goalDistance < 300 && match.random() < dt * 1.2) {
      shootBall(match, player, 0.5 + match.random() * 0.5);
    } else if (presser && distance(presser.x, presser.y, player.x, player.y) < 46 && match.random() < dt * 2.2) {
      passBall(match, player, goalX, goalY);
    }
    movePlayer(player, dt);
    return;
  }

  if (ourBall || loose) {
    if (nearestOurs === player) {
      // Closest to the ball goes and gets it.
      steerToward(player, ball.x, ball.y, topSpeed * 1.08, dt);
    } else if (ourBall) {
      const spot = supportSpot(match, player);
      steerToward(player, spot.x, spot.y, topSpeed * 0.85, dt);
    } else {
      const spot = defensiveSpot(match, player);
      steerToward(player, spot.x, spot.y, topSpeed * 0.85, dt);
    }
    movePlayer(player, dt);
    return;
  }

  // Opponents have it: nearest presses the carrier, the rest fall back goal-side.
  const carrier = ball.holder;
  if (nearestOurs === player && carrier) {
    steerToward(player, carrier.x, carrier.y, topSpeed * 1.1, dt);
  } else {
    const spot = defensiveSpot(match, player);
    steerToward(player, spot.x, spot.y, topSpeed * 0.85, dt);
  }
  movePlayer(player, dt);
}

/** Keeper: hold the line, shuffle with the ball, dive at a hard incoming shot. */
export function stepGoalkeeper(match, keeper, dt) {
  const ball = match.ball;
  const spot = keeperSpot(match, keeper);
  if (ball.holder === keeper) {
    // A keeper with the ball must distribute: hold it a beat, then pick out
    // a teammate upfield instead of standing on it forever.
    keeper.holdTime += dt;
    if (keeper.holdTime > 1.1) {
      keeper.holdTime = 0;
      const attackRight = keeper.team === 'wolves';
      const upfieldX = attackRight ? PITCH.x + PITCH.width * 0.75 : PITCH.x + PITCH.width * 0.25;
      passBall(match, keeper, upfieldX, PITCH.y + PITCH.height / 2);
    } else {
      steerToward(keeper, spot.x, spot.y, playerTopSpeed(keeper, false) * 0.5, dt);
    }
    return;
  }
  keeper.holdTime = 0;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const ownGoalX = keeper.team === 'wolves' ? PITCH.x : PITCH.x + PITCH.width;
  const comingAtUs = ballSpeed > 480 && ((keeper.team === 'wolves' && ball.vx < 0) || (keeper.team === 'rams' && ball.vx > 0));
  const nearGoal = Math.abs(ball.x - ownGoalX) < 420;
  if (comingAtUs && nearGoal && !ball.holder) {
    // Dive: an explosive burst straight at the ball's line, not a jog —
    // a keeper starting from rest cannot accelerate into a close-range shot.
    const timeToLine = Math.abs(ball.x - ownGoalX) / Math.max(1, Math.abs(ball.vx));
    const interceptY = clamp(ball.y + ball.vy * timeToLine, PITCH.goalMouthTop, PITCH.goalMouthBottom);
    const targetX = ownGoalX + (keeper.team === 'wolves' ? 8 : -8);
    const dx = targetX - keeper.x;
    const dy = interceptY - keeper.y;
    const length = Math.hypot(dx, dy) || 1;
    keeper.vx = (dx / length) * 380;
    keeper.vy = (dy / length) * 380;
  } else if (ball.holder && ball.holder.team === keeper.team) {
    steerToward(keeper, spot.x, spot.y, playerTopSpeed(keeper, false) * 0.6, dt);
  } else {
    steerToward(keeper, spot.x, spot.y, playerTopSpeed(keeper, false), dt);
  }
}

/**
 * One scripted-attack step for the screenshot scenes: the Wolves push right with
 * simple rules (carry, pass when pressed, shoot in range) while the Rams defend
 * with the normal AI. Returns the physics events of the step.
 */
export function autopilotStep(match, dt) {
  const ball = match.ball;
  // The user side is steered by the same carrier logic as the AI, but always on.
  for (const player of match.wolves) {
    if (player.role === 'GK') {
      stepGoalkeeper(match, player, dt);
      movePlayer(player, dt);
      continue;
    }
    if (ball.holder === player) {
      const goalX = PITCH.x + PITCH.width;
      const goalY = PITCH.y + PITCH.height / 2;
      const goalDistance = distance(player.x, player.y, goalX, goalY);
      steerToward(player, goalX, goalY + (player.y < goalY ? -30 : 30), playerTopSpeed(player, goalDistance > 150), dt);
      if (goalDistance < 300 && match.random() < dt * 1.2) shootBall(match, player, 0.85);
      movePlayer(player, dt);
      continue;
    }
    if (ball.holder && ball.holder.team === 'wolves') {
      const spot = supportSpot(match, player);
      steerToward(player, spot.x, spot.y, playerTopSpeed(player, false), dt);
      movePlayer(player, dt);
      continue;
    }
    stepAiPlayer(match, player, dt);
  }
  for (const player of match.rams) stepAiPlayer(match, player, dt);
  let events = stepBall(match, dt);
  events |= resolveChallenges(match);
  return events;
}

/** Advance every player with the normal AI (both teams computer-controlled). */
export function stepAllAi(match, dt) {
  for (const player of allPlayers(match)) stepAiPlayer(match, player, dt);
  let events = stepBall(match, dt);
  events |= resolveChallenges(match);
  return events;
}
