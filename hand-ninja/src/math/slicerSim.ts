import { SLICER_CONFIG, type BladeGameMode } from "../config";
import type {
  BladeSegment,
  SlicerPhase,
  SlicerState,
  SlicerStepEvents,
  SlicedHalf,
  TargetKind,
  TargetOrb,
} from "./slicerTypes";

export type {
  BladeSegment,
  SlicerPhase,
  SlicerState,
  SlicerStepEvents,
  SlicedHalf,
  TargetKind,
  TargetOrb,
};

const KIND_COLORS: Record<TargetKind, string> = {
  melon: "#bef264",
  ember: "#ff5a1f",
  prism: "#facc15",
  bomb: "#ef4444",
};

export function segmentHitsCircle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, r: number): boolean {
  if (r <= 0) return false;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / lenSq)) : 0;
  const nx = ax + t * dx;
  const ny = ay + t * dy;
  return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) <= r * r;
}

export function getStartOrbSpec(width: number, height: number): { x: number; y: number; r: number } {
  return { x: width * 0.5, y: Math.min(height - 76, height * 0.5 + 62), r: SLICER_CONFIG.startOrbRadiusPx };
}

export function checkStartOrbSlice(width: number, height: number, segments: readonly BladeSegment[]): boolean {
  const orb = getStartOrbSpec(width, height);
  return segments.some(
    (s) => s.speedPxPerSec >= SLICER_CONFIG.minSliceSpeedPxPerSec && segmentHitsCircle(s.x1, s.y1, s.x2, s.y2, orb.x, orb.y, orb.r + 14),
  );
}

export function createSlicerState(mode: BladeGameMode = "arcade", bestScore = 0): SlicerState {
  return {
    phase: "ready",
    mode,
    score: 0,
    bestScore,
    lives: SLICER_CONFIG.startingLives,
    timeLeftSec: SLICER_CONFIG.zenDurationSec,
    comboCount: 0,
    comboTimerSec: 0,
    flashBomb: 0,
    targets: [],
    halves: [],
    sparks: [],
    callouts: [],
    spawnTimerSec: 0.45,
    nextId: 1,
  };
}

function addSparks(state: SlicerState, x: number, y: number, color: string, count: number, rng: () => number = Math.random): void {
  for (let i = 0; i < count; i += 1) {
    const ang = rng() * Math.PI * 2;
    const spd = 90 + rng() * 240;
    state.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40, color, life: 1, size: 3 + rng() * 4 });
  }
}

export function startSlicerRound(
  state: SlicerState,
  mode?: BladeGameMode,
  burstCenter?: { x: number; y: number },
): void {
  if (mode) state.mode = mode;
  state.phase = "playing";
  state.score = 0;
  state.lives = SLICER_CONFIG.startingLives;
  state.timeLeftSec = SLICER_CONFIG.zenDurationSec;
  state.comboCount = 0;
  state.comboTimerSec = 0;
  state.flashBomb = 0;
  state.targets = [];
  state.halves = [];
  state.sparks = [];
  state.callouts = [];
  state.spawnTimerSec = 0.35;

  if (burstCenter) {
    for (const side of [-1, 1] as const) {
      state.halves.push({
        kind: "melon",
        x: burstCenter.x + side * 8,
        y: burstCenter.y,
        vx: side * 125,
        vy: -120,
        radius: SLICER_CONFIG.startOrbRadiusPx,
        angle: 0.25 * side,
        vrot: side * 4.2,
        side,
        life: 1,
      });
    }
    addSparks(state, burstCenter.x, burstCenter.y, "#bef264", 14);
    state.callouts.push({ text: "MULAI!", x: burstCenter.x, y: burstCenter.y - 18, color: "#bef264", life: 1 });
  }
}

export function spawnVolley(
  state: SlicerState,
  width: number,
  height: number,
  rng: () => number = Math.random,
): void {
  const baseScale = Math.max(0.82, Math.min(1.25, Math.min(width, height) / 540));
  const maxBurst = state.mode === "frenzy" ? 4 : state.score >= 80 ? 3 : 2;
  const count = 1 + Math.floor(rng() * maxBurst);
  let spawnedBomb = false;

  for (let i = 0; i < count; i += 1) {
    let kind: TargetKind = "melon";
    const roll = rng();
    const bombChance = state.mode === "zen" || state.score < 20 ? 0 : state.mode === "frenzy" ? 0.18 : 0.14;
    if (!spawnedBomb && roll < bombChance) {
      kind = "bomb";
      spawnedBomb = true;
    } else if (roll < bombChance + 0.15) {
      kind = "prism";
    } else if (roll < bombChance + 0.48) {
      kind = "ember";
    }

    const radius = Math.round((kind === "prism" ? 28 : kind === "bomb" ? 30 : 35) * baseScale);
    const x = width * (0.18 + rng() * 0.64);
    const startY = height + radius + 10 + i * 20;
    const apexY = height * (0.16 + rng() * 0.26);
    const travelY = Math.max(120, startY - apexY);
    const vy = -Math.sqrt(2 * SLICER_CONFIG.gravityPxPerSec2 * travelY);
    const vx = (width * 0.5 - x) * (0.28 + rng() * 0.28) + (rng() - 0.5) * 70;

    state.targets.push({
      id: state.nextId++,
      kind,
      x,
      y: startY,
      vx,
      vy,
      radius,
      rot: rng() * Math.PI * 2,
      vrot: (rng() - 0.5) * 3.8,
      peaked: false,
    });
  }
}

export function stepSlicerSim(
  state: SlicerState,
  dtSec: number,
  width: number,
  height: number,
  segments: readonly BladeSegment[],
  rng: () => number = Math.random,
): SlicerStepEvents {
  const dt = Math.min(0.05, Math.max(0, dtSec));
  const events: SlicerStepEvents = {
    slicedCount: 0,
    prismSliced: false,
    bombHit: false,
    comboTriggered: 0,
    lifeLost: false,
  };

  state.flashBomb = Math.max(0, state.flashBomb - dt * 2.4);

  for (let i = state.halves.length - 1; i >= 0; i -= 1) {
    const h = state.halves[i]!;
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.vy += SLICER_CONFIG.gravityPxPerSec2 * dt;
    h.angle += h.vrot * dt;
    h.life -= dt * 1.1;
    if (h.life <= 0 || h.y > height + 120) state.halves.splice(i, 1);
  }

  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const sp = state.sparks[i]!;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 340 * dt;
    sp.life -= dt * 2.0;
    if (sp.life <= 0) state.sparks.splice(i, 1);
  }

  for (let i = state.callouts.length - 1; i >= 0; i -= 1) {
    const c = state.callouts[i]!;
    c.y -= 44 * dt;
    c.life -= dt * 1.3;
    if (c.life <= 0) state.callouts.splice(i, 1);
  }

  if (state.phase !== "playing") {
    for (let i = state.targets.length - 1; i >= 0; i -= 1) {
      const orb = state.targets[i]!;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.vy += SLICER_CONFIG.gravityPxPerSec2 * dt;
      orb.rot += orb.vrot * dt;
      if (orb.y > height + orb.radius + 60) state.targets.splice(i, 1);
    }
    return events;
  }

  if (width <= 0 || height <= 0) return events;

  if (state.comboTimerSec > 0) {
    state.comboTimerSec = Math.max(0, state.comboTimerSec - dt);
    if (state.comboTimerSec === 0) state.comboCount = 0;
  }

  if (state.mode === "zen") {
    state.timeLeftSec = Math.max(0, state.timeLeftSec - dt);
    if (state.timeLeftSec === 0) {
      state.phase = "gameover";
      if (state.score > state.bestScore) state.bestScore = state.score;
      return events;
    }
  }

  state.spawnTimerSec -= dt;
  if (state.spawnTimerSec <= 0) {
    spawnVolley(state, width, height, rng);
    state.spawnTimerSec = state.mode === "frenzy" ? 0.85 + rng() * 0.4 : 1.2 + rng() * 0.5;
  }

  const activeSegs = segments.filter((s) => s.speedPxPerSec >= SLICER_CONFIG.minSliceSpeedPxPerSec);

  for (let i = state.targets.length - 1; i >= 0; i -= 1) {
    const orb = state.targets[i]!;
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    orb.vy += SLICER_CONFIG.gravityPxPerSec2 * dt;
    orb.rot += orb.vrot * dt;
    if (orb.vy >= 0 || orb.y < height * 0.72) orb.peaked = true;

    const hitR = orb.kind === "bomb" ? Math.max(12, orb.radius - 5) : orb.radius + 14;
    const hitSeg = activeSegs.find((seg) =>
      segmentHitsCircle(seg.x1, seg.y1, seg.x2, seg.y2, orb.x, orb.y, hitR),
    );

    if (hitSeg) {
      state.targets.splice(i, 1);
      if (orb.kind === "bomb") {
        events.bombHit = true;
        events.lifeLost = true;
        state.flashBomb = 1;
        state.comboCount = 0;
        state.comboTimerSec = 0;
        addSparks(state, orb.x, orb.y, KIND_COLORS.bomb, 16, rng);
        state.callouts.push({ text: "BOM!", x: orb.x, y: orb.y, color: "#ef4444", life: 1 });
        if (state.mode !== "zen") {
          state.lives = Math.max(0, state.lives - 1);
          if (state.lives === 0) state.phase = "gameover";
        }
        continue;
      }

      events.slicedCount += 1;
      if (orb.kind === "prism") events.prismSliced = true;
      state.comboCount += 1;
      state.comboTimerSec = SLICER_CONFIG.comboWindowSec;
      const pts = orb.kind === "prism" ? 25 : orb.kind === "ember" ? 15 : 10;
      state.score += pts;

      const slashAngle = Math.atan2(hitSeg.y2 - hitSeg.y1, hitSeg.x2 - hitSeg.x1);
      const nx = -Math.sin(slashAngle);
      const ny = Math.cos(slashAngle);
      for (const side of [-1, 1] as const) {
        state.halves.push({
          kind: orb.kind,
          x: orb.x + nx * side * 6,
          y: orb.y + ny * side * 6,
          vx: orb.vx + nx * side * 115,
          vy: Math.min(orb.vy, -80) + ny * side * 65,
          radius: orb.radius,
          angle: slashAngle,
          vrot: side * 4.5,
          side,
          life: 1,
        });
      }

      addSparks(state, orb.x, orb.y, KIND_COLORS[orb.kind], 10, rng);
      state.callouts.push({ text: `+${pts}`, x: orb.x, y: orb.y - 10, color: KIND_COLORS[orb.kind], life: 1 });
      if (state.comboCount >= 3) {
        const bonus = state.comboCount * 5;
        state.score += bonus;
        events.comboTriggered = state.comboCount;
        state.callouts.push({ text: `KOMBO ${state.comboCount}x +${bonus}`, x: orb.x, y: orb.y - 34, color: "#22d3ee", life: 1.15 });
      }
      if (state.score > state.bestScore) state.bestScore = state.score;
      continue;
    }

    if (orb.peaked && orb.y > height + orb.radius + 26) {
      state.targets.splice(i, 1);
      if (orb.kind !== "bomb" && state.mode === "arcade" && state.score > 0) {
        state.lives = Math.max(0, state.lives - 1);
        events.lifeLost = true;
        state.callouts.push({ text: "LOLOS!", x: Math.max(60, Math.min(width - 60, orb.x)), y: height - 36, color: "#ff5a1f", life: 1 });
        if (state.lives === 0) {
          state.phase = "gameover";
          if (state.score > state.bestScore) state.bestScore = state.score;
        }
      }
    }
  }

  return events;
}
