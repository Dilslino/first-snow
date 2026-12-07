// Midnight Derby — everything the eye sees: the floodlit pitch under the night
// sky, the marked areas, both goals with nets, the animated crowd, the players
// and the ball, the scoreboard and clock, and the goal, half-time and full-time
// banners. One draw call paints the whole match state.

import { BALL, FONT, HALF_SECONDS, PALETTE, PITCH, STADIUM, TEAMS, VIEW, clamp, clockMinute, clockText } from './config.js';
import { allPlayers } from './players.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_HALFTIME = 'halftime';
export const SCREEN_FULLTIME = 'fulltime';
export const SCREEN_PAUSED = 'paused';

/** Tiny deterministic generator for the crowd, so the stands never reshuffle. */
function crowdRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLORS = ['#e8e4d8', '#c96f4a', '#7fa8c9', '#d8b13c', '#8a6fb8', '#5da271', '#d8d8d8', '#b8543f', '#4a7a96'];

function buildCrowd() {
  const random = crowdRandom(20261207);
  const dots = [];
  for (let i = 0; i < 520; i += 1) {
    const top = i % 2 === 0;
    dots.push({
      x: 24 + random() * (VIEW.width - 48),
      y: top ? 14 + random() * 74 : 668 + random() * 40,
      r: 2.4 + random() * 2.4,
      color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)],
      phase: random() * Math.PI * 2,
      top,
    });
  }
  return dots;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd();

  function drawStands(match) {
    ctx.fillStyle = PALETTE.night;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.standTop;
    ctx.fillRect(0, 0, VIEW.width, 100);
    ctx.fillStyle = PALETTE.standBottom;
    ctx.fillRect(0, 662, VIEW.width, 58);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let row = 0; row < 4; row += 1) {
      ctx.fillRect(0, 22 + row * 20, VIEW.width, 2);
      ctx.fillRect(0, 670 + row * 10, VIEW.width, 1);
    }
    const jump = match.crowdJump;
    for (const dot of crowd) {
      const bounce = jump > 0.02 ? Math.abs(Math.sin(match.time * 9 + dot.phase)) * 10 * jump : Math.sin(match.time * 1.4 + dot.phase) * 0.8;
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Floodlight masts in the corners, glowing.
    for (const mastX of [36, VIEW.width - 36]) {
      ctx.strokeStyle = '#5a6b84';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(mastX, 0);
      ctx.lineTo(mastX, 58);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(mastX, 62, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,233,168,0.25)';
      ctx.beginPath();
      ctx.arc(mastX, 62, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const { x, y, width, height } = PITCH;
    // Mowing stripes down the pitch.
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(x + (width / 10) * i, y, width / 10, height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.fillStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, width, height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width / 2, y + height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal areas, spots and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 130), y + 120, 130, height - 240);
      ctx.strokeRect(Math.min(gx, gx + dir * 55), y + 190, 55, height - 380);
      ctx.beginPath();
      ctx.arc(gx + dir * 95, y + height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 95, y + height / 2, 62, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, start] of [
      [x, y, 0],
      [x + width, y, Math.PI / 2],
      [x + width, y + height, Math.PI],
      [x, y + height, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    const { x, y, width, goalMouthTop, goalMouthBottom, goalDepth } = PITCH;
    for (const side of [0, 1]) {
      const lineX = side === 0 ? x : x + width;
      const outerX = side === 0 ? lineX - goalDepth : lineX;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(outerX, goalMouthTop, goalDepth, goalMouthBottom - goalMouthTop);
      // Net mesh.
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let gx = outerX; gx <= outerX + goalDepth; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, goalMouthTop);
        ctx.lineTo(gx, goalMouthBottom);
        ctx.stroke();
      }
      for (let gy = goalMouthTop; gy <= goalMouthBottom; gy += 10) {
        ctx.beginPath();
        ctx.moveTo(outerX, gy);
        ctx.lineTo(outerX + goalDepth, gy);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(lineX, goalMouthTop);
      ctx.lineTo(lineX, goalMouthBottom);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lineX, goalMouthTop, 6, 0, Math.PI * 2);
      ctx.arc(lineX, goalMouthBottom, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  }

  function drawShadow(px, py, radius, heightZ) {
    const scale = clamp(1 - heightZ / 260, 0.35, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.32 * scale})`;
    ctx.beginPath();
    ctx.ellipse(px, py, radius * scale, radius * 0.42 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayers(match, screen) {
    const players = [...allPlayers(match)].sort((a, b) => a.y - b.y);
    for (const player of players) {
      const team = TEAMS[player.team];
      drawShadow(player.x, player.y + 10, 15, 0);
      if (match.controlled === player && screen === SCREEN_PLAY) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = `bold 12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(player.name.toUpperCase(), player.x, player.y - 30);
        // Stamina arc under the controlled player.
        ctx.strokeStyle = player.stamina > 30 ? '#7ee787' : '#ff9d5c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 24, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
        ctx.stroke();
      }
      // Body: shirt circle, trim ring, shorts hint, head.
      ctx.fillStyle = team.shorts;
      ctx.beginPath();
      ctx.arc(player.x, player.y + 5, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.shirt;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = player.team === 'foxes' ? '#ffffff' : '#0b3f3a';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.number), player.x, player.y + 0.5);
      // Facing tick: where the player is looking / running.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(player.x + Math.cos(player.facing) * 14, player.y + Math.sin(player.facing) * 14);
      ctx.lineTo(player.x + Math.cos(player.facing) * 19, player.y + Math.sin(player.facing) * 19);
      ctx.stroke();
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawBall(match) {
    const ball = match.ball;
    // Motion trail when the ball is flying fast.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 260 && ball.trail.length > 2) {
      for (let i = 0; i < ball.trail.length; i += 1) {
        const point = ball.trail[i];
        const alpha = (i / ball.trail.length) * 0.35;
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.beginPath();
        ctx.arc(point.x, point.y - point.z * 0.55, BALL.radius * (0.4 + (i / ball.trail.length) * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const lift = ball.z * 0.55;
    drawShadow(ball.x, ball.y + 6, BALL.radius + 2, ball.z);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1c2733';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, BALL.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1c2733';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 2.6, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + 0.6;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(angle) * 5.4, ball.y - lift + Math.sin(angle) * 5.4, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScoreboard(match, screen) {
    const panelW = 560;
    const panelX = (VIEW.width - panelW) / 2;
    ctx.fillStyle = 'rgba(13,21,38,0.92)';
    ctx.strokeStyle = PALETTE.boardEdge;
    ctx.lineWidth = 2;
    roundRect(panelX, 8, panelW, 62, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.foxes;
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText('EMBER FOXES', panelX + 118, 28);
    ctx.fillStyle = PALETTE.gulls;
    ctx.fillText('HARBOR GULLS', panelX + panelW - 118, 28);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${match.score.foxes}  —  ${match.score.gulls}`, panelX + panelW / 2, 29);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 13px ${FONT}`;
    const halfLabel = match.half === 1 ? '1ST HALF' : '2ND HALF';
    const clockLabel = screen === SCREEN_FULLTIME ? 'FULL TIME' : `${halfLabel}  ${clockText(match.clock, match.half)}`;
    ctx.fillText(`${STADIUM.toUpperCase()}  •  ${clockLabel}`, panelX + panelW / 2, 55);
    ctx.textBaseline = 'alphabetic';
    // Ticker under the board.
    if (match.ticker) {
      ctx.fillStyle = 'rgba(13,21,38,0.75)';
      const tickerW = Math.min(680, 40 + match.ticker.length * 7.2);
      roundRect((VIEW.width - tickerW) / 2, 76, tickerW, 24, 8);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.font = `13px ${FONT}`;
      ctx.fillText(match.ticker, VIEW.width / 2, 93);
    }
  }

  function drawHint(match, screen) {
    if (screen !== SCREEN_PLAY) return;
    ctx.fillStyle = 'rgba(10,18,32,0.72)';
    ctx.fillRect(0, VIEW.height - 26, VIEW.width, 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('WASD / arrows — move   •   SPACE tap — pass, hold — charge shot   •   SHIFT — sprint (stamina)   •   CLICK — pass to cursor   •   P — pause', VIEW.width / 2, VIEW.height - 8);
  }

  function drawConfetti(match) {
    for (const piece of match.confetti) {
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.spin);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      ctx.restore();
    }
  }

  function drawGoalBanner(match) {
    ctx.fillStyle = 'rgba(10,18,32,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c94c';
    ctx.font = `bold 96px ${FONT}`;
    ctx.fillText('GOAL!', VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    const scorer = match.goalScorer ? match.goalScorer.name : '';
    const teamName = match.goalTeam ? TEAMS[match.goalTeam].name : '';
    ctx.fillText(`${scorer} — ${teamName}  ${clockMinute(match.clock)}'`, VIEW.width / 2, 388);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(`${TEAMS.foxes.name} ${match.score.foxes} — ${match.score.gulls} ${TEAMS.gulls.name}`, VIEW.width / 2, 428);
  }

  function drawCenterPanel(title, lines, hint) {
    ctx.fillStyle = 'rgba(10,18,32,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(title, VIEW.width / 2, 300);
    ctx.font = `22px ${FONT}`;
    let y = 350;
    for (const line of lines) {
      ctx.fillText(line, VIEW.width / 2, y);
      y += 34;
    }
    if (hint) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(hint, VIEW.width / 2, y + 22);
    }
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(10,18,32,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('LANTERN PARK  •  UNDER THE FLOODLIGHTS', VIEW.width / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('MIDNIGHT DERBY', VIEW.width / 2, 280);
    ctx.fillStyle = PALETTE.foxes;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText('EMBER FOXES', VIEW.width / 2 - 190, 340);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText('vs', VIEW.width / 2, 340);
    ctx.fillStyle = PALETTE.gulls;
    ctx.fillText('HARBOR GULLS', VIEW.width / 2 + 190, 340);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.fillText('5-a-side under the lights  •  two 60-second halves  •  first to the final whistle wins', VIEW.width / 2, 392);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    const blink = Math.sin(match.time * 4) > -0.2;
    if (blink) ctx.fillText('Press ENTER or CLICK to kick off', VIEW.width / 2, 452);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('WASD / arrows move  •  SPACE pass or hold to shoot  •  SHIFT sprint  •  CLICK pass to cursor', VIEW.width / 2, 492);
  }

  function drawFullTime(match) {
    const lines = [
      `${TEAMS.foxes.name} ${match.score.foxes} — ${match.score.gulls} ${TEAMS.gulls.name}`,
      match.scorers.length > 0
        ? `Goals: ${match.scorers.map((s) => `${s.name} ${s.minute}'`).join('   ')}`
        : 'No goals — a goalless draw under the lights.',
      `Passes ${match.stats.passes}  •  Shots ${match.stats.shots}  •  Tackles ${match.stats.tackles}`,
    ];
    drawCenterPanel('FULL TIME', lines, 'Press R to play again');
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawVignette() {
    const gradient = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 300, VIEW.width / 2, VIEW.height / 2, 780);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, 'rgba(2,6,14,0.55)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  return {
    draw(match, screen) {
      ctx.save();
      if (match.shake > 0.3) {
        const magnitude = match.shake;
        ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
      }
      drawStands(match);
      drawPitch();
      drawGoals();
      drawPlayers(match, screen);
      drawBall(match);
      drawConfetti(match);
      ctx.restore();
      drawVignette();
      drawScoreboard(match, screen);
      drawHint(match, screen);
      if (screen === SCREEN_TITLE) drawTitle(match);
      else if (screen === SCREEN_GOAL) drawGoalBanner(match);
      else if (screen === SCREEN_HALFTIME) drawCenterPanel('HALF TIME', [`${TEAMS.foxes.name} ${match.score.foxes} — ${match.score.gulls} ${TEAMS.gulls.name}`, 'Second half kicks off shortly.'], null);
      else if (screen === SCREEN_FULLTIME) drawFullTime(match);
      else if (screen === SCREEN_PAUSED) drawCenterPanel('PAUSED', ['Take a breath under the lights.'], 'Press P to resume');
    },
  };
}
