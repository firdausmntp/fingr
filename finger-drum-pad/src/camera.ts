import { CAMERA_IDEAL_HEIGHT, CAMERA_IDEAL_WIDTH } from "./config";

export function describeCameraError(err: unknown): string {
  if (!window.isSecureContext) {
    return "Kamera memerlukan konteks aman (HTTPS atau localhost).";
  }
  if (err instanceof DOMException) {
    switch (err.name) {
      case "NotAllowedError":
        return "Izin kamera ditolak. Izinkan akses kamera di pengaturan browser.";
      case "NotFoundError":
        return "Perangkat kamera tidak ditemukan.";
      case "NotReadableError":
        return "Kamera sedang digunakan oleh aplikasi lain.";
      default:
        return `Gagal mengakses kamera (${err.name}): ${err.message}`;
    }
  }
  return err instanceof Error ? err.message : "Kesalahan kamera tidak diketahui.";
}

export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new Error("Kamera memerlukan HTTPS atau localhost.");
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Browser ini tidak mendukung navigator.mediaDevices.getUserMedia.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: CAMERA_IDEAL_WIDTH },
      height: { ideal: CAMERA_IDEAL_HEIGHT },
      facingMode: "user",
    },
    audio: false,
  });

  const track = stream.getVideoTracks()[0];
  if (track && "applyConstraints" in track) {
    void track
      .applyConstraints({ advanced: [{ exposureMode: "continuous" } as MediaTrackConstraintSet] })
      .catch(() => {});
  }

  video.srcObject = stream;
  await new Promise<void>((resolve) => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      resolve();
      return;
    }
    video.addEventListener("loadeddata", () => resolve(), { once: true });
  });
  await video.play();
  return stream;
}

export function stopCamera(
  video: HTMLVideoElement,
  stream: MediaStream | null,
): void {
  if (stream) {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
  video.pause();
  video.srcObject = null;
}
