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
  width: number;
  height: number;
  data: Float32Array;
}

export class JutsuVisionController {
  private lastVideoTime = -1;
  private lastHandTs = 0;
  private lastMaskVideoTime = -1;
  private lastMaskTs = 0;
  private segmenter: ImageSegmenter | null = null;
  private segPromise: Promise<void> | null = null;
  public segDelegate: ActiveDelegate | null = null;
  public readonly lightEnhancer = new VideoLightEnhancer();

  private constructor(
    private readonly hand: HandLandmarker,
    private readonly fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    public readonly handDelegate: ActiveDelegate,
  ) {}

  static async create(): Promise<JutsuVisionController> {
    const fileset = await FilesetResolver.forVisionTasks(WASM_BASE_URL);
    const makeHand = (delegate: ActiveDelegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
        runningMode: "VIDEO",
        numHands: MAX_HANDS,
        minHandDetectionConfidence: MIN_HAND_DETECTION_CONFIDENCE,
        minHandPresenceConfidence: MIN_HAND_PRESENCE_CONFIDENCE,
        minTrackingConfidence: MIN_TRACKING_CONFIDENCE,
      });
    try {
      return new JutsuVisionController(await makeHand("GPU"), fileset, "GPU");
    } catch {
      return new JutsuVisionController(await makeHand("CPU"), fileset, "CPU");
    }
  }

  ensureSegmenterLoading(): void {
    if (this.segmenter || this.segPromise) return;
    this.segPromise = (async () => {
      const makeSeg = (delegate: ActiveDelegate) =>
        ImageSegmenter.createFromOptions(this.fileset, {
          baseOptions: { modelAssetPath: SELFIE_SEGMENTER_MODEL_URL, delegate },
          runningMode: "VIDEO",
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      try {
        this.segmenter = await makeSeg("GPU");
        this.segDelegate = "GPU";
      } catch {
        this.segmenter = await makeSeg("CPU");
        this.segDelegate = "CPU";
      }
    })();
  }

  detectHands(video: HTMLVideoElement): HandLandmarkerResult | null {
    if (
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth === 0 ||
      video.currentTime === this.lastVideoTime
    ) return null;
    this.lastVideoTime = video.currentTime;
    const now = performance.now();
    const ts = now > this.lastHandTs ? now : this.lastHandTs + 0.001;
    this.lastHandTs = ts;
    return this.hand.detectForVideo(this.lightEnhancer.prepareSource(video, now), ts);
  }

  segmentPerson(video: HTMLVideoElement): PersonMaskFrame | null {
    if (!this.segmenter || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) return null;
    if (video.currentTime === this.lastMaskVideoTime) return null;
    this.lastMaskVideoTime = video.currentTime;
    const now = performance.now();
    const ts = now > this.lastMaskTs ? now : this.lastMaskTs + 0.001;
    this.lastMaskTs = ts;
    const res = this.segmenter.segmentForVideo(video, ts);
    const mask = res.confidenceMasks?.[0];
    if (!mask) return null;
    try {
      const data = new Float32Array(mask.getAsFloat32Array());
      return { width: mask.width, height: mask.height, data };
    } finally {
      mask.close();
    }
  }

  setLightMode(mode: LightMode, video?: HTMLVideoElement | null): void {
    this.lightEnhancer.setMode(mode, video);
  }

  getActiveDelegateSummary(): string {
    const b = this.lightEnhancer.getActiveBadge();
    return `${this.handDelegate} Aktif${b ? ` · ${b}` : ""}`;
  }

  close(): void {
    this.hand.close();
    this.segmenter?.close();
    this.segmenter = null;
  }
}
