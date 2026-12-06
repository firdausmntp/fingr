import { GAME_WORLD } from "../config";

export type GamePhase = "ready" | "playing" | "gameover";

export interface PipePair {
  x: number;
  gapTop: number;
  gapHeight: number;
  passed: boolean;
}

export interface FlappyState {
  phase: GamePhase;
  birdY: number;
  birdVy: number;
  score: number;
  pipes: PipePair[];
  spawnTimerSec: number;
  elapsedSec: number;
  scrollPx: number;
  flashAlpha: number;
}

export function createInitialGameState(): FlappyState {
  return {
    phase: "ready",
    birdY: (GAME_WORLD.height - GAME_WORLD.groundHeight) * 0.34,
    birdVy: 0,
    score: 0,
    pipes: [],
    spawnTimerSec: 0.55,
    elapsedSec: 0,
    scrollPx: 0,
    flashAlpha: 0,
  };
}

export function flapBird(state: FlappyState): FlappyState {
  if (state.phase === "gameover") {
    return state;
  }
  return {
    ...state,
    phase: "playing",
    birdVy: GAME_WORLD.flapVelocityPxPerSec,
  };
}

export function circleHitsRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  if (rw <= 0 || rh <= 0) return false;
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

export function checkPipeCollision(
  birdY: number,
  pipes: readonly PipePair[],
): boolean {
  const floorY = GAME_WORLD.height - GAME_WORLD.groundHeight;
  const r = GAME_WORLD.birdHitRadius;
  if (birdY + r >= floorY || birdY - r <= 0) {
    return true;
  }

  const bx = GAME_WORLD.birdX;
  const pw = GAME_WORLD.pipeWidth;
  const capW = pw + GAME_WORLD.pipeCapOverhang * 2;
  const capH = GAME_WORLD.pipeCapHeight;

  for (const pipe of pipes) {
    const capX = pipe.x - GAME_WORLD.pipeCapOverhang;
    if (bx + r < capX || bx - r > capX + capW) continue;

    // Top shaft + top overhanging cap
    const topShaftH = Math.max(0, pipe.gapTop - capH);
    if (circleHitsRect(bx, birdY, r, pipe.x, 0, pw, topShaftH)) return true;
    if (circleHitsRect(bx, birdY, r, capX, pipe.gapTop - capH, capW, capH)) return true;

    // Bottom overhanging cap + bottom shaft
    const bottomY = pipe.gapTop + pipe.gapHeight;
    if (circleHitsRect(bx, birdY, r, capX, bottomY, capW, capH)) return true;
    const bottomShaftY = bottomY + capH;
    if (circleHitsRect(bx, birdY, r, pipe.x, bottomShaftY, pw, floorY - bottomShaftY)) {
      return true;
    }
  }
  return false;
}

export interface StepResult {
  state: FlappyState;
  scored: boolean;
  crashed: boolean;
}

export function stepGame(
  prev: FlappyState,
  rawDtSec: number,
  randomFn: () => number = Math.random,
): StepResult {
  const dtSec = Math.min(0.05, Math.max(0, rawDtSec));
  const floorY = GAME_WORLD.height - GAME_WORLD.groundHeight;

  if (prev.phase === "ready") {
    return {
      state: {
        ...prev,
        elapsedSec: prev.elapsedSec + dtSec,
        scrollPx: prev.scrollPx + GAME_WORLD.pipeSpeedPxPerSec * 0.45 * dtSec,
      },
      scored: false,
      crashed: false,
    };
  }

  if (prev.phase === "gameover") {
    const restingY = floorY - GAME_WORLD.birdRadius;
    let birdVy = prev.birdVy;
    let birdY = prev.birdY;
    if (birdY < restingY) {
      birdVy = prev.birdVy + GAME_WORLD.gravityPxPerSec2 * dtSec;
      birdY = Math.min(restingY, prev.birdY + birdVy * dtSec);
    } else {
      birdVy = 0;
    }
    return {
      state: {
        ...prev,
        birdY,
        birdVy,
        elapsedSec: prev.elapsedSec + dtSec,
        flashAlpha: Math.max(0, prev.flashAlpha - dtSec * 3.4),
      },
      scored: false,
      crashed: false,
    };
  }

  // Sub-step playing simulation (<= 8.3ms per step) so fast motion never tunnels past obstacles
  const steps = Math.max(1, Math.ceil(dtSec / (1 / 120)));
  const subDt = dtSec / steps;

  let birdY = prev.birdY;
  let birdVy = prev.birdVy;
  let pipes = prev.pipes.map((p) => ({ ...p }));
  let spawnTimerSec = prev.spawnTimerSec;
  let score = prev.score;
  let scrollPx = prev.scrollPx;
  let scored = false;
  let crashed = false;

  for (let s = 0; s < steps; s += 1) {
    birdVy += GAME_WORLD.gravityPxPerSec2 * subDt;
    birdY += birdVy * subDt;
    scrollPx += GAME_WORLD.pipeSpeedPxPerSec * subDt;
    spawnTimerSec += subDt;

    const nextPipes: PipePair[] = [];
    for (const pipe of pipes) {
      const nextX = pipe.x - GAME_WORLD.pipeSpeedPxPerSec * subDt;
      if (nextX + GAME_WORLD.pipeWidth + GAME_WORLD.pipeCapOverhang < -12) continue;

      let passed = pipe.passed;
      if (!passed && nextX + GAME_WORLD.pipeWidth * 0.5 < GAME_WORLD.birdX) {
        passed = true;
        score += 1;
        scored = true;
      }
      nextPipes.push({ ...pipe, x: nextX, passed });
    }
    pipes = nextPipes;

    if (spawnTimerSec >= GAME_WORLD.pipeSpawnIntervalSec) {
      spawnTimerSec -= GAME_WORLD.pipeSpawnIntervalSec;
      const playableHeight = floorY;
      const maxGapTop = playableHeight - GAME_WORLD.pipeGap - GAME_WORLD.minPipeTop;
      const u = Math.max(0, Math.min(1, randomFn()));
      const gapTop = GAME_WORLD.minPipeTop + u * Math.max(20, maxGapTop - GAME_WORLD.minPipeTop);

      pipes.push({
        x: GAME_WORLD.width + 24,
        gapTop,
        gapHeight: GAME_WORLD.pipeGap,
        passed: false,
      });
    }

    if (checkPipeCollision(birdY, pipes)) {
      crashed = true;
      birdY = Math.min(floorY - GAME_WORLD.birdRadius, Math.max(GAME_WORLD.birdRadius, birdY));
      birdVy = Math.max(120, birdVy * 0.4);
      break;
    }
  }

  return {
    state: {
      phase: crashed ? "gameover" : "playing",
      birdY,
      birdVy,
      score,
      pipes,
      spawnTimerSec,
      elapsedSec: prev.elapsedSec + dtSec,
      scrollPx,
      flashAlpha: crashed ? 0.85 : 0,
    },
    scored,
    crashed,
  };
}
