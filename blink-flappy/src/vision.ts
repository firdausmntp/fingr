import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from "@mediapipe/tasks-vision";
import {
  FACE_MODEL_URL,
  MIN_FACE_DETECTION_CONFIDENCE,
  MIN_FACE_PRESENCE_CONFIDENCE,
  MIN_TRACKING_CONFIDENCE,
  WASM_BASE_URL,
} from "./config";

import { VideoLightEnhancer, type LightMode } from "./lighting";

export type ActiveDelegate = "GPU" | "CPU";

export class FaceVisionController {
  private lastVideoTime = -1;
  private lastTimestampMs = 0;
  public readonly lightEnhancer = new VideoLightEnhancer();

  private constructor(
    private readonly landmarker: FaceLandmarker,
    public readonly delegate: ActiveDelegate,
  ) {}

  static async create(): Promise<FaceVisionController> {
    const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);

    const createWith = (delegate: ActiveDelegate) =>
      FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: FACE_MODEL_URL,
          delegate,
        },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: MIN_FACE_DETECTION_CONFIDENCE,
        minFacePresenceConfidence: MIN_FACE_PRESENCE_CONFIDENCE,
        minTrackingConfidence: MIN_TRACKING_CONFIDENCE,
      });

    try {
      const instance = await createWith("GPU");
      return new FaceVisionController(instance, "GPU");
    } catch (gpuError) {
      console.warn("FaceLandmarker GPU delegate gagal, fallback ke CPU:", gpuError);
      const instance = await createWith("CPU");
      return new FaceVisionController(instance, "CPU");
    }
  }

  detectFrame(video: HTMLVideoElement): FaceLandmarkerResult | null {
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
