// First Snow — boot and the one loop: input is read every frame, the match
// advances in fixed 1/60 s steps, and the renderer paints what is there. The
// match moves between title, play, goal, half-time and full-time screens.
//
// ?seed=N fixes the random pattern. ?shot=start|play|goal|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { GOAL_CELEBRATION_SECONDS, HALFTIME_SECONDS, HALF_SECONDS, STEP } from './config.js';
import { createMatch, nearestPlayer, playerTopSpeed, resetForKickoff, teamPlayers, updateStamina } from './players.js';
import { EVENT_GOAL, EVENT_KICK, EVENT_SAVE, movePlayer, passBall, resolveChallenges, shootBall, stepBall, completeRestart } from './physics.js';
import { stepAiPlayer, stepAllAi, stepGoalkeeper } from './ai.js';
import { createSoundBoard } from './audio.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_HALFTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { buildShot, stepCelebration } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const sound = createSoundBoard();
const renderer = createRenderer(canvas);
let match = createMatch(seed);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const staged = buildShot(name, seed);
  match = staged.match;
  let painted = 0;
  function paint() {
    renderer.draw(match, staged.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function startMatch() {
    match = createMatch(seed);
    match.phase = 'play';
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.whistleKickoff();
    announce('Playing. Alpine Wolves against Highland Rams, first half.');
  }

  function endHalf() {
    if (match.half === 1) {
      match.half = 2;
      match.phase = 'halftime';
      match.phaseTimer = HALFTIME_SECONDS;
      screen = SCREEN_HALFTIME;
      sound.whistleHalfTime();
      announce('Half time.');
    } else {
      match.phase = 'fulltime';
      match.phaseTimer = 0;
      screen = SCREEN_FULLTIME;
      sound.whistleFullTime();
      sound.setCrowdExcitement(0.5);
      announce(`Full time. Alpine Wolves ${match.score.wolves}, Highland Rams ${match.score.rams}.`);
    }
  }

  /** Pick the Wolves outfield player nearest the ball as the one you control. */
  function pickControlled() {
    const ball = match.ball;
    const controlled = nearestPlayer(match, 'wolves', ball.x, ball.y, true);
    match.controlled = controlled;
    return controlled;
  }

  function stepControlledPlayer(dt) {
    const player = pickControlled();
    if (!player) return;
    const direction = input.moveDirection();
    const sprinting = input.sprinting();
    const moving = direction.x !== 0 || direction.y !== 0;
    updateStamina(player, sprinting, moving, dt);
    const topSpeed = playerTopSpeed(player, sprinting);
    player.vx = direction.x * topSpeed;
    player.vy = direction.y * topSpeed;
    movePlayer(player, dt);
    if (match.ball.holder === player) {
      if (input.takePassTap()) {
        const pointer = input.pointer();
        passBall(match, player, pointer.x, pointer.y);
        sound.kick(0.3);
      } else {
        const clickTarget = input.takeClickPass();
        if (clickTarget) {
          passBall(match, player, clickTarget.x, clickTarget.y);
          sound.kick(0.3);
        } else {
          const power = input.takeShotRelease();
          if (power > 0) {
            shootBall(match, player, 0.25 + power * 0.75);
            sound.kick(0.5 + power * 0.5);
          }
        }
      }
    } else {
      input.takePassTap();
      input.takeClickPass();
      input.takeShotRelease();
    }
  }

  function stepPlay(dt) {
    stepControlledPlayer(dt);
    for (const player of teamPlayers(match, 'wolves')) {
      if (player === match.controlled) continue;
      if (player.role === 'GK') {
        stepGoalkeeper(match, player, dt);
        movePlayer(player, dt);
      } else {
        stepAiPlayer(match, player, dt);
      }
    }
    for (const player of teamPlayers(match, 'rams')) stepAiPlayer(match, player, dt);
    let events = stepBall(match, dt);
    events |= resolveChallenges(match);
    if (events & EVENT_GOAL) {
      screen = SCREEN_GOAL;
      sound.cheer();
      sound.setCrowdExcitement(1);
      announce(match.ticker);
    } else if (events & EVENT_SAVE) {
      sound.setCrowdExcitement(0.7);
      announce(match.ticker);
    } else if (events & EVENT_KICK) {
      sound.kick(0.4);
    }
    if (match.throwInTeam || match.goalKickTeam) {
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) completeRestart(match);
    }
    match.clock += dt;
    if (match.half === 1 && match.clock >= HALF_SECONDS) endHalf();
    else if (match.half === 2 && match.clock >= HALF_SECONDS * 2) endHalf();
  }

  function stepGoalCelebration(dt) {
    stepCelebration(match, dt);
    match.phaseTimer -= dt;
    if (match.phaseTimer > 0) return;
    const conceding = match.goalTeam === 'wolves' ? 'rams' : 'wolves';
    if (match.half === 1 && match.clock >= HALF_SECONDS) endHalf();
    else if (match.half === 2 && match.clock >= HALF_SECONDS * 2) endHalf();
    else {
      resetForKickoff(match, conceding);
      match.phase = 'play';
      screen = SCREEN_PLAY;
      sound.whistleKickoff();
    }
  }

  function stepHalftime(dt) {
    stepCelebration(match, dt);
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      resetForKickoff(match, 'rams');
      match.phase = 'play';
      screen = SCREEN_PLAY;
      sound.whistleKickoff();
      announce('Second half under way.');
    }
  }

  function step() {
    match.time += STEP;
    if (match.tickerTimer > 0) {
      match.tickerTimer -= STEP;
      if (match.tickerTimer <= 0) match.ticker = '';
    }
    if (screen === SCREEN_TITLE) {
      // A quiet demo behind the title: both teams play, goals reset the scene.
      const events = stepAllAi(match, STEP);
      if (events & EVENT_GOAL) {
        resetForKickoff(match, 'wolves');
        match.score = { wolves: 0, rams: 0 };
        match.scorers.length = 0;
        match.phase = 'title';
      }
      stepCelebration(match, STEP);
      return;
    }
    if (screen === SCREEN_PLAY) stepPlay(STEP);
    else if (screen === SCREEN_GOAL) stepGoalCelebration(STEP);
    else if (screen === SCREEN_HALFTIME) stepHalftime(STEP);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_FULLTIME || screen === SCREEN_PLAY)) startMatch();
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startMatch();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_FULLTIME) startMatch();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen !== SCREEN_PAUSED && screen !== SCREEN_FULLTIME) {
      while (accumulator >= STEP && screen !== SCREEN_PAUSED && screen !== SCREEN_FULLTIME) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('First Snow. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
