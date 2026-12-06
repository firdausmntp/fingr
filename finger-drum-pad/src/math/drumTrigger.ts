import type { DrumPadSpec, DrumVoice } from "../config";

export interface PadPixelRect {
  id: DrumVoice;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface StickState {
  prevY: number | null;
  prevTs: number | null;
  activePadId: DrumVoice | null;
  armed: boolean;
  lastTriggerByPad: Partial<Record<DrumVoice, number>>;
}

export interface StrikePhysicsConfig {
  minStrikeVelocityPxPerSec: number;
  velocityForFullGainPxPerSec: number;
  rearmLiftVelocityPxPerSec: number;
  padCooldownMs: number;
  trackingLostResetMs: number;
}

export interface StrikeHit {
  padId: DrumVoice;
  velocity: number;
  vyPxPerSec: number;
  x: number;
  y: number;
}

export function computePadPixelRects(
  pads: readonly DrumPadSpec[],
  viewportWidth: number,
  viewportHeight: number,
): PadPixelRect[] {
  return pads.map((pad) => ({
    id: pad.id,
    left: pad.x * viewportWidth,
    top: pad.y * viewportHeight,
    right: (pad.x + pad.w) * viewportWidth,
    bottom: (pad.y + pad.h) * viewportHeight,
  }));
}

export function createStickState(): StickState {
  return {
    prevY: null,
    prevTs: null,
    activePadId: null,
    armed: true,
    lastTriggerByPad: {},
  };
}

export function resetStickMotion(state: StickState): void {
  state.prevY = null;
  state.prevTs = null;
  state.activePadId = null;
  state.armed = true;
}

function findPadAtPoint(
  x: number,
  y: number,
  pads: readonly PadPixelRect[],
): PadPixelRect | null {
  for (const pad of pads) {
    if (x >= pad.left && x <= pad.right && y >= pad.top && y <= pad.bottom) {
      return pad;
    }
  }
  return null;
}

/**
 * Evaluates a fingertip stick against pad hitboxes using downward strike velocity (vy)
 * plus armed hysteresis and per-pad cooldown so resting fingers don't retrigger.
 */
export function stepStickAgainstPads(
  state: StickState,
  x: number,
  y: number,
  timestampMs: number,
  pads: readonly PadPixelRect[],
  physics: StrikePhysicsConfig,
): StrikeHit | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(timestampMs)) {
    return null;
  }

  if (
    state.prevTs !== null &&
    timestampMs - state.prevTs > physics.trackingLostResetMs
  ) {
    resetStickMotion(state);
  }

  let vy = 0;
  if (state.prevY !== null && state.prevTs !== null && timestampMs > state.prevTs) {
    const dtSec = (timestampMs - state.prevTs) / 1000;
    vy = (y - state.prevY) / dtSec;
  }

  state.prevY = y;
  state.prevTs = timestampMs;

  const hoveredPad = findPadAtPoint(x, y, pads);
  if (!hoveredPad) {
    state.activePadId = null;
    state.armed = true;
    return null;
  }

  if (state.activePadId !== hoveredPad.id) {
    state.activePadId = hoveredPad.id;
    state.armed = true;
  }

  if (!state.armed && vy <= -physics.rearmLiftVelocityPxPerSec) {
    state.armed = true;
  }

  if (!state.armed || vy < physics.minStrikeVelocityPxPerSec) {
    return null;
  }

  const lastHitMs = state.lastTriggerByPad[hoveredPad.id];
  if (lastHitMs !== undefined && timestampMs - lastHitMs < physics.padCooldownMs) {
    return null;
  }

  state.armed = false;
  state.lastTriggerByPad[hoveredPad.id] = timestampMs;

  const span = Math.max(
    1,
    physics.velocityForFullGainPxPerSec - physics.minStrikeVelocityPxPerSec,
  );
  const rawGain = 0.3 + 0.7 * ((vy - physics.minStrikeVelocityPxPerSec) / span);
  const velocity = Math.max(0.25, Math.min(1, rawGain));

  return {
    padId: hoveredPad.id,
    velocity,
    vyPxPerSec: vy,
    x,
    y,
  };
}
