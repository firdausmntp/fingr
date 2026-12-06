class LowPassFilter {
  private initialized = false;
  private prevRaw = 0;
  private prevFiltered = 0;

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.initialized = true;
      this.prevRaw = value;
      this.prevFiltered = value;
      return value;
    }
    const clampedAlpha = Math.max(0.0001, Math.min(1, alpha));
    const filtered = clampedAlpha * value + (1 - clampedAlpha) * this.prevFiltered;
    this.prevRaw = value;
    this.prevFiltered = filtered;
    return filtered;
  }

  lastRaw(): number {
    return this.prevRaw;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  reset(): void {
    this.initialized = false;
    this.prevRaw = 0;
    this.prevFiltered = 0;
  }
}

export interface OneEuroOptions {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

function smoothingFactor(dtSec: number, cutoffHz: number): number {
  const r = 2 * Math.PI * cutoffHz * dtSec;
  return r / (r + 1);
}

/** 1D One-Euro low-latency adaptive filter. */
export class OneEuroFilter {
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTimestampMs: number | null = null;

  constructor(private readonly options: OneEuroOptions) {}

  filter(value: number, timestampMs: number): number {
    if (!Number.isFinite(value) || !Number.isFinite(timestampMs)) {
      return value;
    }

    if (this.lastTimestampMs === null || timestampMs <= this.lastTimestampMs) {
      this.lastTimestampMs = timestampMs;
      return this.xFilter.filter(value, 1);
    }

    const dtSec = Math.max(1e-4, (timestampMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = timestampMs;

    const prevRaw = this.xFilter.isInitialized() ? this.xFilter.lastRaw() : value;
    const rawDeriv = (value - prevRaw) / dtSec;
    const dAlpha = smoothingFactor(dtSec, this.options.dCutoff);
    const smoothDeriv = this.dxFilter.filter(rawDeriv, dAlpha);

    const cutoff = this.options.minCutoff + this.options.beta * Math.abs(smoothDeriv);
    const xAlpha = smoothingFactor(dtSec, cutoff);
    return this.xFilter.filter(value, xAlpha);
  }

  reset(): void {
    this.lastTimestampMs = null;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}

/** 2D point smoother with automatic reset after tracking dropout. */
export class Point2DFilter {
  private readonly xFilter: OneEuroFilter;
  private readonly yFilter: OneEuroFilter;
  private lastSeenMs: number | null = null;

  constructor(
    options: OneEuroOptions,
    private readonly trackingLostResetMs: number,
  ) {
    this.xFilter = new OneEuroFilter(options);
    this.yFilter = new OneEuroFilter(options);
  }

  filter(x: number, y: number, timestampMs: number): { x: number; y: number } {
    if (
      this.lastSeenMs !== null &&
      timestampMs - this.lastSeenMs > this.trackingLostResetMs
    ) {
      this.reset();
    }
    this.lastSeenMs = timestampMs;
    return {
      x: this.xFilter.filter(x, timestampMs),
      y: this.yFilter.filter(y, timestampMs),
    };
  }

  reset(): void {
    this.lastSeenMs = null;
    this.xFilter.reset();
    this.yFilter.reset();
  }
}
