import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
} from "@mediapipe/tasks-vision";
import {
  HAND_MODEL_URL,
  MAX_HANDS,
  MIN_HAND_DETECTION_CONFIDENCE,
  MIN_HAND_PRESENCE_CONFIDENCE,
  MIN_TRACKING_CONFIDENCE,
  WASM_BASE_URL,
} from "./config";

import { VideoLightEnhancer, type LightMode } from "./lighting";

export type ActiveDelegate = "GPU" | "CPU";

export class HandVisionController {
  private lastVideoTime = -1;
  private lastTimestampMs = 0;
  public readonly lightEnhancer = new VideoLightEnhancer();

  private constructor(
    private readonly landmarker: HandLandmarker,
    public readonly delegate: ActiveDelegate,
  ) {}

  static async create(): Promise<HandVisionController> {
    const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);

    const createWith = (delegate: ActiveDelegate) =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate,
        },
        runningMode: "VIDEO",
        numHands: MAX_HANDS,
        minHandDetectionConfidence: MIN_HAND_DETECTION_CONFIDENCE,
        minHandPresenceConfidence: MIN_HAND_PRESENCE_CONFIDENCE,
        minTrackingConfidence: MIN_TRACKING_CONFIDENCE,
      });

    try {
      const instance = await createWith("GPU");
      return new HandVisionController(instance, "GPU");
    } catch (gpuError) {
      console.warn("HandLandmarker GPU delegate gagal, fallback ke CPU:", gpuError);
      const instance = await createWith("CPU");
      return new HandVisionController(instance, "CPU");
    }
  }

  detectFrame(video: HTMLVideoElement): HandLandmarkerResult | null {
    if (
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      video.currentTime === this.lastVideoTime
    ) {
      return null;
    }

    this.lastVideoTime = video.currentTime;
    const now = performance.now();
    const timestampMs = now > this.lastTimestampMs ? now : this.lastTimestampMs + 0.001;
    this.lastTimestampMs = timestampMs;

    const source = this.lightEnhancer.prepareSource(video, now);
    return this.landmarker.detectForVideo(source, timestampMs);
  }

  setLightMode(mode: LightMode, video?: HTMLVideoElement | null): void {
    this.lightEnhancer.setMode(mode, video);
  }

  close(): void {
    this.landmarker.close();
  }
}
