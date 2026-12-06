export type LightMode = "auto" | "boost" | "night" | "normal";

export interface LightingProfile {
  filterCss: string;
  needsBoost: boolean;
  badge: string;
}

export function computeAverageLuma(rgba: ArrayLike<number>, width = 0, height = 0): number {
  const len = rgba.length - (rgba.length % 4);
  if (len <= 0) return 128;
  const totalPixels = len / 4;
  const useRegionWeight = width > 0 && height > 0 && width * height === totalPixels;

  let weightedSum = 0;
  let weightTotal = 0;
  for (let p = 0; p < totalPixels; p += 1) {
    const i = p * 4;
    const luma = 0.2126 * (rgba[i] ?? 0) + 0.7152 * (rgba[i + 1] ?? 0) + 0.0722 * (rgba[i + 2] ?? 0);
    let w = 1;
    if (useRegionWeight) {
      const col = (p % width) / width;
      const row = Math.floor(p / width) / height;
      if (col >= 0.18 && col <= 0.82 && row >= 0.25 && row <= 0.96) w = 3;
    }
    weightedSum += luma * w;
    weightTotal += w;
  }
  const avg = weightTotal > 0 ? weightedSum / weightTotal : 128;
  return Number.isFinite(avg) ? Math.max(0, Math.min(255, avg)) : 128;
}

export function resolveLightingProfile(
  mode: LightMode,
  avgLuma: number,
  prevBadge = "",
): LightingProfile {
  if (mode === "normal") return { filterCss: "none", needsBoost: false, badge: "" };
  if (mode === "boost") {
    return { filterCss: "brightness(1.46) contrast(1.18) saturate(1.08)", needsBoost: true, badge: "Terang" };
  }
  if (mode === "night") {
    return { filterCss: "brightness(1.92) contrast(1.30) saturate(1.12)", needsBoost: true, badge: "Malam" };
  }
  const nightCap = prevBadge === "Auto Malam" ? 76 : 66;
  if (avgLuma < nightCap) {
    return { filterCss: "brightness(1.88) contrast(1.28) saturate(1.12)", needsBoost: true, badge: "Auto Malam" };
  }
  const boostCap = prevBadge !== "" ? 122 : 110;
  if (avgLuma < boostCap) {
    return { filterCss: "brightness(1.44) contrast(1.16) saturate(1.08)", needsBoost: true, badge: "Auto Terang" };
  }
  return { filterCss: "none", needsBoost: false, badge: "" };
}

export class VideoLightEnhancer {
  private mode: LightMode = "auto";
  private avgLuma = 96;
  private activeBadge = "";
  private activeProfile: LightingProfile = resolveLightingProfile("auto", 96, "");
  private lastSampleMs = -Infinity;
  private holdBoostUntilMs = -Infinity;
  private sampleCanvas: HTMLCanvasElement | null = null;
  private sampleCtx: CanvasRenderingContext2D | null = null;
  private procCanvas: HTMLCanvasElement | null = null;
  private procCtx: CanvasRenderingContext2D | null = null;
  private appliedCss = "none";

  setMode(mode: LightMode, video?: HTMLVideoElement | null): void {
    this.mode = mode;
    this.lastSampleMs = -Infinity;
    this.holdBoostUntilMs = -Infinity;
    const profile = resolveLightingProfile(this.mode, this.avgLuma, this.activeBadge);
    this.activeProfile = profile;
    this.activeBadge = profile.badge;
    if (video) this.syncVideoStyle(video, profile);
  }

  getActiveBadge(): string {
    return this.activeBadge;
  }

  getAppliedFilterCss(): string {
    return this.appliedCss;
  }

  prepareSource(video: HTMLVideoElement, nowMs: number): HTMLVideoElement | HTMLCanvasElement {
    if (this.mode === "auto" && nowMs - this.lastSampleMs >= 1200) {
      this.lastSampleMs = nowMs;
      this.sampleLuma(video);
      const next = resolveLightingProfile(this.mode, this.avgLuma, this.activeBadge);
      if (next.needsBoost) {
        this.activeProfile = next;
        this.activeBadge = next.badge;
        this.holdBoostUntilMs = nowMs + 2500;
      } else if (nowMs >= this.holdBoostUntilMs) {
        this.activeProfile = next;
        this.activeBadge = next.badge;
      }
    } else if (this.mode !== "auto") {
      this.activeProfile = resolveLightingProfile(this.mode, this.avgLuma, this.activeBadge);
      this.activeBadge = this.activeProfile.badge;
    }

    const profile = this.activeProfile;
    this.syncVideoStyle(video, profile);
    if (!profile.needsBoost) return video;

    const targetW = Math.min(960, video.videoWidth);
    const targetH = Math.max(1, Math.round((targetW * video.videoHeight) / video.videoWidth));
    if (!this.procCanvas) {
      this.procCanvas = document.createElement("canvas");
      this.procCtx = this.procCanvas.getContext("2d");
    }
    if (!this.procCtx || !this.procCanvas) return video;
    if (this.procCanvas.width !== targetW || this.procCanvas.height !== targetH) {
      this.procCanvas.width = targetW;
      this.procCanvas.height = targetH;
    }
    this.procCtx.filter = profile.filterCss;
    this.procCtx.drawImage(video, 0, 0, targetW, targetH);
    return this.procCanvas;
  }

  reset(video?: HTMLVideoElement | null): void {
    this.avgLuma = 96;
    this.activeBadge = "";
    this.lastSampleMs = -Infinity;
    this.holdBoostUntilMs = -Infinity;
    this.activeProfile = resolveLightingProfile(this.mode, this.avgLuma, "");
    if (video && this.appliedCss !== "none") {
      video.style.filter = "";
      this.appliedCss = "none";
    }
  }

  private syncVideoStyle(video: HTMLVideoElement, profile: LightingProfile): void {
    const next = profile.needsBoost ? profile.filterCss : "none";
    if (next !== this.appliedCss) {
      video.style.filter = next === "none" ? "" : next;
      this.appliedCss = next;
    }
  }

  private sampleLuma(video: HTMLVideoElement): void {
    try {
      if (!this.sampleCanvas) {
        this.sampleCanvas = document.createElement("canvas");
        this.sampleCanvas.width = 16;
        this.sampleCanvas.height = 12;
        this.sampleCtx = this.sampleCanvas.getContext("2d", { willReadFrequently: true });
      }
      if (!this.sampleCtx) return;
      this.sampleCtx.drawImage(video, 0, 0, 16, 12);
      const data = this.sampleCtx.getImageData(0, 0, 16, 12).data;
      this.avgLuma = computeAverageLuma(data, 16, 12);
    } catch {
      // Ignore transient frame read error
    }
  }
}
