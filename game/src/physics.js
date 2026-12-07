// First Snow — ball physics: rolling and flying, friction, post bounces,
// goal detection, throw-ins and goal kicks, plus passing, shooting and tackling.
// The ball is either loose (physics owns it) or held by a player (it dribbles).

import { BALL, PITCH, PLAYER, clamp, distance } from './config.js';
import { allPlayers, goalkeeperOf, nearestPlayer, opponentOf, registerGoal, teamPlayers } from './players.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_OUT = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;

function goalPosts() {
  const top = PITCH.goalMouthTop;
  const bottom = PITCH.goalMouthBottom;
  return [
    { x: PITCH.x, y: top },
    { x: PITCH.x, y: bottom },
    { x: PITCH.x + PITCH.width, y: top },
    { x: PITCH.x + PITCH.width, y: bottom },
  ];
}

/** Loose-ball step: move, apply friction and gravity, bounce off posts, spot goals. */
export function stepBall(match, dt) {
  const ball = match.ball;
  if (ball.holder) {
    const holder = ball.holder;
    ball.x = holder.x + Math.cos(holder.facing) * BALL.dribbleGap;
    ball.y = holder.y + Math.sin(holder.facing) * BALL.dribbleGap;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return EVENT_NONE;
  }

  // While a restart is pending the ball is dead: it does not move and it
  // cannot re-trigger the restart every step (that would reset its timer).
  if (match.throwInTeam || match.goalKickTeam) return EVENT_NONE;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 950 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 60 ? -ball.vz * 0.45 : 0;
    }
  }
  const drag = Math.exp(-BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }

  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();

  // Post bounces: each post is a small circle the ball rebounds from.
  for (const post of goalPosts()) {
    const d = distance(ball.x, ball.y, post.x, post.y);
    const minDistance = BALL.radius + 6;
    if (ball.z < PITCH.crossbarZ && d < minDistance && d > 0.001) {
      const nx = (ball.x - post.x) / d;
      const ny = (ball.y - post.y) / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.82;
        ball.vy *= 0.82;
      }
      ball.x = post.x + nx * minDistance;
      ball.y = post.y + ny * minDistance;
    }
  }

  // Goals: the ball must cross the line inside the mouth and under the bar.
  if (ball.x - BALL.radius <= PITCH.x && ball.y > PITCH.goalMouthTop && ball.y < PITCH.goalMouthBottom && ball.z < PITCH.crossbarZ) {
    registerGoal(match, 'rams', ball.lastTouchPlayer);
    return EVENT_GOAL;
  }
  if (ball.x + BALL.radius >= PITCH.x + PITCH.width && ball.y > PITCH.goalMouthTop && ball.y < PITCH.goalMouthBottom && ball.z < PITCH.crossbarZ) {
    registerGoal(match, 'wolves', ball.lastTouchPlayer);
    return EVENT_GOAL;
  }

  // Out of play: sides are throw-ins, behind the goal line is a goal kick.
  if (ball.y < PITCH.y || ball.y > PITCH.y + PITCH.height) {
    startThrowIn(match);
    return EVENT_OUT;
  }
  if (ball.x < PITCH.x || ball.x > PITCH.x + PITCH.width) {
    startGoalKick(match);
    return EVENT_OUT;
  }
  return EVENT_NONE;
}

function startThrowIn(match) {
  const ball = match.ball;
  ball.y = clamp(ball.y, PITCH.y + 4, PITCH.y + PITCH.height - 4);
  ball.x = clamp(ball.x, PITCH.x + 10, PITCH.x + PITCH.width - 10);
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  match.throwInTeam = opponentOf(ball.lastTouch);
  match.throwInPoint = { x: ball.x, y: ball.y };
  match.phaseTimer = 0.8;
  match.ticker = `Throw-in — ${match.throwInTeam === 'wolves' ? 'Alpine Wolves' : 'Highland Rams'} ball.`;
  match.tickerTimer = 3;
}

function startGoalKick(match) {
  const ball = match.ball;
  const defending = ball.x < PITCH.x + PITCH.width / 2 ? 'wolves' : 'rams';
  match.goalKickTeam = defending;
  match.phaseTimer = 0.8;
  match.ticker = `Goal kick — ${defending === 'wolves' ? 'Alpine Wolves' : 'Highland Rams'} restart.`;
  match.tickerTimer = 3;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

/** After the short pause, hand the ball to the throw-in / goal-kick taker. */
export function completeRestart(match) {
  const ball = match.ball;
  if (match.throwInTeam) {
    const taker = nearestPlayer(match, match.throwInTeam, match.throwInPoint.x, match.throwInPoint.y, true);
    if (taker) {
      taker.x = match.throwInPoint.x;
      taker.y = match.throwInPoint.y;
      giveBall(match, taker);
    }
    match.throwInTeam = null;
    match.throwInPoint = null;
    return;
  }
  if (match.goalKickTeam) {
    const keeper = goalkeeperOf(match, match.goalKickTeam);
    if (keeper) {
      keeper.x = PITCH.x + (match.goalKickTeam === 'wolves' ? 90 : PITCH.width - 90);
      keeper.y = PITCH.y + PITCH.height / 2;
      giveBall(match, keeper);
    }
    match.goalKickTeam = null;
  }
}

/** Give the ball to a player (they now dribble it). */
export function giveBall(match, player) {
  const ball = match.ball;
  if (ball.holder) ball.holder.hasBall = false;
  ball.holder = player;
  ball.lastTouch = player.team;
  ball.lastTouchPlayer = player;
  player.hasBall = true;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.length = 0;
}

/** Loose ball: let the ball go with a velocity and a little lift. */
export function kickBall(match, fromPlayer, targetX, targetY, speed, lift) {
  const ball = match.ball;
  if (ball.holder) ball.holder.hasBall = false;
  ball.holder = null;
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const length = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / length) * speed;
  ball.vy = (dy / length) * speed;
  ball.vz = lift;
  ball.lastTouch = fromPlayer.team;
  ball.lastTouchPlayer = fromPlayer;
  ball.lastKickAt = match.time;
  ball.trail.length = 0;
  return EVENT_KICK;
}

/** Pass to a teammate: pick the open one nearest the aim direction. */
export function passBall(match, passer, aimX, aimY) {
  const mates = teamPlayers(match, passer.team).filter((player) => player !== passer);
  if (mates.length === 0) return EVENT_NONE;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const length = Math.hypot(dx, dy) || 1;
    const aimDx = aimX - passer.x;
    const aimDy = aimY - passer.y;
    const aimLength = Math.hypot(aimDx, aimDy) || 1;
    const alignment = (dx * aimDx + dy * aimDy) / (length * aimLength);
    const openness = nearestOpponentDistance(match, mate);
    const score = alignment * 2 + Math.min(1, openness / 160) - length / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return EVENT_NONE;
  match.stats.passes += 1;
  return kickBall(match, passer, best.x, best.y, BALL.passSpeed, 40);
}

function nearestOpponentDistance(match, player) {
  let best = Infinity;
  for (const other of teamPlayers(match, opponentOf(player.team))) {
    best = Math.min(best, distance(player.x, player.y, other.x, other.y));
  }
  return best;
}

/** Shoot at the opponents' goal: aim for the far corner from the keeper, with
 *  just enough lift to rise over a defender and dip under the bar on arrival. */
export function shootBall(match, shooter, power) {
  const attackRight = shooter.team === 'wolves';
  const goalX = attackRight ? PITCH.x + PITCH.width : PITCH.x;
  const keeper = goalkeeperOf(match, opponentOf(shooter.team));
  const centerY = PITCH.y + PITCH.height / 2;
  const cornerY = keeper && keeper.y > centerY ? PITCH.goalMouthTop + 26 : PITCH.goalMouthBottom - 26;
  const speed = BALL.shootSpeed * (0.55 + power * 0.55);
  const flightDistance = distance(shooter.x, shooter.y, goalX, cornerY);
  const flightTime = Math.max(0.08, flightDistance / speed);
  const lift = (12 + 475 * flightTime * flightTime) / flightTime;
  match.stats.shots += 1;
  return kickBall(match, shooter, goalX, cornerY, speed, lift);
}

/** A defender close to the carrier can win the ball; the keeper can smother a shot. */
export function resolveChallenges(match) {
  const ball = match.ball;
  let events = EVENT_NONE;
  if (ball.holder) {
    const carrier = ball.holder;
    for (const defender of teamPlayers(match, opponentOf(carrier.team))) {
      if (defender.role === 'GK') continue;
      if (defender.tackleCooldown > 0) continue;
      if (distance(defender.x, defender.y, ball.x, ball.y) < PLAYER.tackleRange) {
        defender.tackleCooldown = 0.9;
        match.stats.tackles += 1;
        if (match.random() < 0.55) {
          giveBall(match, defender);
          match.ticker = `${defender.name} wins it back for ${defender.team === 'wolves' ? 'the Wolves' : 'the Rams'}!`;
          match.tickerTimer = 2.5;
        } else {
          // A poke, not a steal: the ball squirts loose and the scramble is on.
          const dx = carrier.x - defender.x;
          const dy = carrier.y - defender.y;
          const length = Math.hypot(dx, dy) || 1;
          kickBall(match, defender, carrier.x + (dx / length) * 190, carrier.y + (dy / length) * 190, 320, 60);
          match.ticker = `${defender.name} pokes it loose!`;
          match.tickerTimer = 2;
        }
        events |= EVENT_KICK;
        break;
      }
    }
    return events;
  }
  // Loose ball: the keeper dives on a hard shot; anyone else traps a slow ball.
  // The player who just kicked it gets a short grace: they cannot trap or
  // "save" their own pass the instant it leaves their foot.
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const player of allPlayers(match)) {
    if (player === ball.lastTouchPlayer && match.time - ball.lastKickAt < 0.3) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    const reach = player.role === 'GK' ? 34 : PLAYER.trapRange;
    if (d > reach) continue;
    if (speed > 520 && player.role !== 'GK') continue;
    if (ball.z > 26 && player.role !== 'GK') continue;
    if (player.role === 'GK' && speed > 520) {
      // Even a diving keeper does not hold everything: about a third of the
      // hard shots on target beat the dive and fly on into the net.
      if (match.random() < 0.62) {
        ball.vx = -ball.vx * 0.35 + (match.random() - 0.5) * 120;
        ball.vy = (match.random() < 0.5 ? -1 : 1) * (180 + match.random() * 120);
        ball.vz = 240;
        ball.lastTouch = player.team;
        ball.lastTouchPlayer = player;
        match.ticker = `${player.name} gets a glove to it — what a save!`;
        match.tickerTimer = 3;
        return EVENT_SAVE;
      }
      return events;
    }
    giveBall(match, player);
    return events;
  }
  return events;
}

/** Integrate one player's velocity into position, clamped inside the pitch. */
export function movePlayer(player, dt) {
  player.x = clamp(player.x + player.vx * dt, PITCH.x - PITCH.goalDepth - 6, PITCH.x + PITCH.width + PITCH.goalDepth + 6);
  player.y = clamp(player.y + player.vy * dt, PITCH.y - 14, PITCH.y + PITCH.height + 14);
  if (Math.hypot(player.vx, player.vy) > 12) {
    player.facing = Math.atan2(player.vy, player.vx);
  }
}
