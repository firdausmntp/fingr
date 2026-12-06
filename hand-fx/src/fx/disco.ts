import { projectNormalizedPoint } from "../math/projection";
import type { PersonMaskFrame } from "../vision";

const LASER_COLORS = [
  "#22C55E",
  "#EF4444",
  "#06B6D4",
  "#EC4899",
  "#FACC15",
] as const;

export class DiscoEffect {
  private intensity = 0;
  private personCanvas: HTMLCanvasElement | null = null;
  private personCtx: CanvasRenderingContext2D | null = null;
  private maskCanvas: HTMLCanvasElement | null = null;
  private maskCtx: CanvasRenderingContext2D | null = null;
  private maskImageData: ImageData | null = null;

  private ensureBuffers(w: number, h: number, maskW: number, maskH: number): void {
    if (!this.personCanvas) {
      this.personCanvas = document.createElement("canvas");
      this.personCtx = this.personCanvas.getContext("2d");
    }
    const iw = Math.max(1, Math.round(w));
    const ih = Math.max(1, Math.round(h));
    if (this.personCanvas.width !== iw || this.personCanvas.height !== ih) {
      this.personCanvas.width = iw;
      this.personCanvas.height = ih;
    }

    if (!this.maskCanvas) {
      this.maskCanvas = document.createElement("canvas");
      this.maskCtx = this.maskCanvas.getContext("2d");
    }
    if (this.maskCanvas.width !== maskW || this.maskCanvas.height !== maskH) {
      this.maskCanvas.width = maskW;
      this.maskCanvas.height = maskH;
      this.maskImageData = this.maskCtx?.createImageData(maskW, maskH) ?? null;
    }
  }

  private drawLasers(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    power: number,
    S: number,
  ): void {
    const emitters: [number, number][] = [
      [0, 0],
      [1, 0],
      [0.5, 0],
    ];
    if (power >= 2) {
      emitters.push([0.25, 0], [0.75, 0]);
    }
    const cx = w * 0.5;
    const cy = h * 0.6;
    const len = 2 * Math.hypot(w, h);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    for (let ei = 0; ei < emitters.length; ei += 1) {
      const em = emitters[ei]!;
      const ox = em[0] * w;
      const oy = em[1] * h;
      const color = LASER_COLORS[ei % LASER_COLORS.length]!;
      const base = Math.atan2(cy - oy, cx - ox);

      for (let k = 0; k < 5; k += 1) {
        const ang =
          base +
          (55 * Math.PI) / 180 * Math.sin(t * 1.7 + k * 0.9 + ei * 1.3);
        const x1 = ox + Math.cos(ang) * len;
        const y1 = oy + Math.sin(ang) * len;

        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x1, y1);
        ctx.globalAlpha = 0.32;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, 8 * S);
        ctx.stroke();

        ctx.globalAlpha = 0.92;
        ctx.lineWidth = Math.max(1, 2.2 * S);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawSegmentedPersonInFront(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    mask: PersonMaskFrame,
    w: number,
    h: number,
    hueDeg: number,
    videoFilterCss: string,
  ): void {
    if (video.videoWidth <= 0 || video.videoHeight <= 0) return;
    this.ensureBuffers(w, h, mask.width, mask.height);
    if (!this.personCanvas || !this.personCtx || !this.maskCanvas || !this.maskCtx || !this.maskImageData) {
      return;
    }

    const pixels = this.maskImageData.data;
    const src = mask.data;
    for (let i = 0; i < src.length; i += 1) {
      const conf = src[i] ?? 0;
      const alpha = conf > 0.35 ? Math.min(255, Math.round(((conf - 0.35) / 0.45) * 255)) : 0;
      const p = i * 4;
      pixels[p] = 255;
      pixels[p + 1] = 255;
      pixels[p + 2] = 255;
      pixels[p + 3] = alpha;
    }
    this.maskCtx.putImageData(this.maskImageData, 0, 0);

    const tl = projectNormalizedPoint(0, 0, {
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      viewportWidth: w,
      viewportHeight: h,
      fit: "cover",
      mirrored: false,
    });
    const br = projectNormalizedPoint(1, 1, {
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      viewportWidth: w,
      viewportHeight: h,
      fit: "cover",
      mirrored: false,
    });
    if (!tl || !br) return;

    const dw = br.x - tl.x;
    const dh = br.y - tl.y;
    const pCtx = this.personCtx;
    const pw = this.personCanvas.width;
    const ph = this.personCanvas.height;

    pCtx.save();
    pCtx.globalCompositeOperation = "source-over";
    pCtx.clearRect(0, 0, pw, ph);
    pCtx.filter = videoFilterCss !== "none" && videoFilterCss ? videoFilterCss : "none";
    // Mirror horizontally to align with CSS scaleX(-1) stage video
    pCtx.translate(pw, 0);
    pCtx.scale(-1, 1);
    pCtx.drawImage(video, tl.x, tl.y, dw, dh);
    pCtx.filter = "none";
    pCtx.fillStyle = `hsla(${Math.round(hueDeg % 360)}, 95%, 60%, 0.16)`;
    pCtx.fillRect(0, 0, pw, ph);

    pCtx.globalCompositeOperation = "destination-in";
    pCtx.drawImage(this.maskCanvas, tl.x, tl.y, dw, dh);
    pCtx.restore();

    ctx.save();
    ctx.globalAlpha = Math.min(1, this.intensity * 1.15);
    ctx.drawImage(this.personCanvas, 0, 0, w, h);
    ctx.restore();
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    active: boolean,
    power: number,
    nowSec: number,
    dtFactor: number,
    video: HTMLVideoElement | null,
    mask: PersonMaskFrame | null,
    videoFilterCss = "none",
  ): void {
    this.intensity += ((active ? 1 : 0) - this.intensity) * Math.min(1, 0.15 * dtFactor);
    const I = this.intensity;
    if (I < 0.02) return;

    const S = w / 640;
    const t = nowSec;

    // Darken club background
    ctx.save();
    ctx.fillStyle = `rgba(4, 6, 16, ${(0.64 * I).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    // Sweeping spotlights & bokeh balls
    ctx.globalCompositeOperation = "lighter";
    const beams = 7;
    for (let i = 0; i < beams; i += 1) {
      const hue = (t * 110 + i * 48) % 360;
      const x0 = ((i + 0.5) * w) / beams;
      const angle = Math.sin(t * 2.2 + i * 1.3) * 0.65;
      const x1 = x0 + Math.tan(angle) * h;

      ctx.beginPath();
      ctx.moveTo(x0 - 8 * S, 0);
      ctx.lineTo(x0 + 8 * S, 0);
      ctx.lineTo(x1 + 105 * S, h);
      ctx.lineTo(x1 - 105 * S, h);
      ctx.closePath();
      ctx.fillStyle = `hsla(${Math.round(hue)}, 95%, 56%, ${(0.18 * I).toFixed(3)})`;
      ctx.fill();
    }

    for (let b = 0; b < 5; b += 1) {
      const bx = ((Math.sin(t * 1.3 + b * 2.1) + 1) * 0.5) * w;
      const by = ((Math.cos(t * 1.1 + b * 1.7) + 1) * 0.5) * h;
      const hue = (t * 140 + b * 70) % 360;
      ctx.beginPath();
      ctx.arc(bx, by, (24 + b * 7) * S, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${Math.round(hue)}, 95%, 60%, ${(0.14 * I).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();

    // Lasers behind the user's silhouette
    ctx.save();
    ctx.globalAlpha = I;
    this.drawLasers(ctx, w, h, t, power, S);

    // Strobe beat & sparkles
    if ((t * 3) % 1 < 0.1) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.16 * I).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    for (let s = 0; s < 16; s += 1) {
      const sx = Math.random() * w;
      const sy = Math.random() * h;
      ctx.beginPath();
      ctx.arc(sx, sy, 1 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.fill();
    }
    ctx.restore();

    if (video && mask) {
      this.drawSegmentedPersonInFront(ctx, video, mask, w, h, t * 90, videoFilterCss);
    }
  }

  clear(): void {
    this.intensity = 0;
  }
}
