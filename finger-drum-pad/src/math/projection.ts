export type FitMode = "cover" | "contain";

export interface ViewportRect {
  videoWidth: number;
  videoHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  fit: FitMode;
  mirrored: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

/** Projects normalized [0,1] MediaPipe coordinates into viewport CSS pixels. */
export function projectNormalizedPoint(
  nx: number,
  ny: number,
  rect: ViewportRect,
): Point2D | null {
  if (
    !Number.isFinite(nx) ||
    !Number.isFinite(ny) ||
    rect.videoWidth <= 0 ||
    rect.videoHeight <= 0 ||
    rect.viewportWidth <= 0 ||
    rect.viewportHeight <= 0
  ) {
    return null;
  }

  const mx = rect.mirrored ? 1 - nx : nx;
  const scaleX = rect.viewportWidth / rect.videoWidth;
  const scaleY = rect.viewportHeight / rect.videoHeight;
  const scale = rect.fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);

  const drawnWidth = rect.videoWidth * scale;
  const drawnHeight = rect.videoHeight * scale;
  const offsetX = (rect.viewportWidth - drawnWidth) * 0.5;
  const offsetY = (rect.viewportHeight - drawnHeight) * 0.5;

  return {
    x: offsetX + mx * drawnWidth,
    y: offsetY + ny * drawnHeight,
  };
}
