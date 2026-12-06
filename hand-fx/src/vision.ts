import {
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
  type HandLandmarkerResult,
} from "@mediapipe/tasks-vision";
import {
  HAND_MODEL_URL,
  MAX_HANDS,
  MIN_HAND_DETECTION_CONFIDENCE,
  MIN_HAND_PRESENCE_CONFIDENCE,
  MIN_TRACKING_CONFIDENCE,
  SELFIE_SEGMENTER_MODEL_URL,
  WASM_BASE_URL,
} from "./config";

import { VideoLightEnhancer, type LightMode } from "./lighting";

export type ActiveDelegate = "GPU" | "CPU";

export interface PersonMaskFrame {
  data: Float32Array;
  width: number;
  height: number;
}

export class HandFxVision {
  private lastHandVideoTime = -1;
  private lastHandTs = 0;
  public readonly lightEnhancer = new VideoLightEnhancer();

  private segmenter: ImageSegmenter | null = null;
  private segmenterPromise: Promise<ImageSegmenter | null> | null = null;
  private segmenterDelegate: ActiveDelegate | null = null;
  private lastSegVideoTime = -1;
  private lastSegTs = 0;
  private personMaskChannel = 0;

  private constructor(
    private readonly vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    private readonly handLandmarker: HandLandmarker,
    public readonly handDelegate: ActiveDelegate,
  ) {}

  static async create(): Promise<HandFxVision> {
    const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);
    const makeHand = (delegate: ActiveDelegate) =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
        runningMode: "VIDEO",
        numHands: MAX_HANDS,
        minHandDetectionConfidence: MIN_HAND_DETECTION_CONFIDENCE,
        minHandPresenceConfidence: MIN_HAND_PRESENCE_CONFIDENCE,
        minTrackingConfidence: MIN_TRACKING_CONFIDENCE,
      });

    try {
      return new HandFxVision(vision, await makeHand("GPU"), "GPU");
    } catch (gpuError) {
      console.warn("HandLandmarker GPU delegate gagal, fallback ke CPU:", gpuError);
      return new HandFxVision(vision, await makeHand("CPU"), "CPU");
    }
  }

  detectHands(video: HTMLVideoElement): HandLandmarkerResult | null {
    if (
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      video.currentTime === this.lastHandVideoTime
    ) {
      return null;
    }

    this.lastHandVideoTime = video.currentTime;
    const now = performance.now();
    const ts = now > this.lastHandTs ? now : this.lastHandTs + 0.001;
    this.lastHandTs = ts;
    const source = this.lightEnhancer.prepareSource(video, now);
    return this.handLandmarker.detectForVideo(source, ts);
  }

  setLightMode(mode: LightMode, video?: HTMLVideoElement | null): void {
    this.lightEnhancer.setMode(mode, video);
  }

  ensureSegmenterLoading(): void {
    if (this.segmenter || this.segmenterPromise) return;
    this.segmenterPromise = this.createSegmenter();
  }

  private async createSegmenter(): Promise<ImageSegmenter | null> {
    const makeSeg = (delegate: ActiveDelegate) =>
      ImageSegmenter.createFromOptions(this.vision, {
        baseOptions: { modelAssetPath: SELFIE_SEGMENTER_MODEL_URL, delegate },
        runningMode: "VIDEO",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });

    try {
      let seg: ImageSegmenter;
      try {
        seg = await makeSeg("GPU");
        this.segmenterDelegate = "GPU";
      } catch (gpuErr) {
        console.warn("ImageSegmenter GPU gagal, fallback ke CPU:", gpuErr);
        seg = await makeSeg("CPU");
        this.segmenterDelegate = "CPU";
      }
      const labels = seg.getLabels();
      const personIdx = labels.findIndex((l) =>
        /person|selfie|foreground/i.test(l),
      );
      this.personMaskChannel = personIdx >= 0 ? personIdx : labels.length > 1 ? 1 : 0;
      this.segmenter = seg;
      return seg;
    } catch (err) {
      console.warn("ImageSegmenter tidak dapat dimuat:", err);
      this.segmenterPromise = null;
      return null;
    }
  }

  segmentPerson(video: HTMLVideoElement): PersonMaskFrame | null {
    if (!this.segmenter) {
      this.ensureSegmenterLoading();
      return null;
    }
    if (
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      video.currentTime === this.lastSegVideoTime
    ) {
      return null;
    }

    this.lastSegVideoTime = video.currentTime;
    const now = performance.now();
    const ts = now > this.lastSegTs ? now : this.lastSegTs + 0.001;
    this.lastSegTs = ts;

    const source = this.lightEnhancer.prepareSource(video, now);
    const result = this.segmenter.segmentForVideo(source, ts);
    try {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) return null;
      const chosen = masks[this.personMaskChannel] ?? masks[0];
      if (!chosen) return null;

      return {
        data: new Float32Array(chosen.getAsFloat32Array()),
        width: chosen.width,
        height: chosen.height,
      };
    } finally {
      result.close();
    }
  }

  getActiveDelegateSummary(): string {
    const light = this.lightEnhancer.getActiveBadge();
    const suffix = light ? ` (${light})` : "";
    return this.segmenterDelegate
      ? `Hand:${this.handDelegate}, Seg:${this.segmenterDelegate}${suffix}`
      : `Hand:${this.handDelegate}${suffix}`;
  }

  close(): void {
    this.handLandmarker.close();
    this.segmenter?.close();
    this.segmenter = null;
  }
}
