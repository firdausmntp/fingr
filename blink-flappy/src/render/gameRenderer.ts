import { GAME_WORLD } from "../config";
import type { FlappyState, PipePair } from "../math/flappySim";

const STARS: readonly [number, number, number][] = [
  [44, 52, 2], [118, 94, 3], [196, 40, 2], [274, 82, 2],
  [352, 48, 3], [428, 108, 2], [76, 168, 2], [398, 174, 2],
];

const SKYLINE: readonly [number, number][] = [
  [52, 92], [38, 134], [64, 78], [46, 152], [58, 104], [42, 124], [60, 88],
];

export function syncGameCanvas(canvas: HTMLCanvasElement): number {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(GAME_WORLD.width * dpr);
  const targetH = Math.round(GAME_WORLD.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return dpr;
}

function drawArcadePipe(
  ctx: CanvasRenderingContext2D,
  pipe: PipePair,
  floorY: number,
): void {
  const pw = GAME_WORLD.pipeWidth;
  const over = GAME_WORLD.pipeCapOverhang;
  const capH = GAME_WORLD.pipeCapHeight;
  const capX = pipe.x - over;
  const capW = pw + over * 2;

  const shaftGrad = ctx.createLinearGradient(pipe.x, 0, pipe.x + pw, 0);
  shaftGrad.addColorStop(0, "#3f6212");
  shaftGrad.addColorStop(0.24, "#a3e635");
  shaftGrad.addColorStop(0.42, "#ecfccb");
  shaftGrad.addColorStop(0.72, "#65a30d");
  shaftGrad.addColorStop(1, "#29410b");

  const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
  capGrad.addColorStop(0, "#365314");
  capGrad.addColorStop(0.22, "#bef264");
  capGrad.addColorStop(0.45, "#f7fee7");
  capGrad.addColorStop(0.76, "#65a30d");
  capGrad.addColorStop(1, "#1a2e05");

  ctx.lineWidth = 3;
  ctx.strokeStyle = "#12091a";

  // Top pipe shaft + cap
  const topShaftH = Math.max(0, pipe.gapTop - capH);
  if (topShaftH > 0) {
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(pipe.x, -2, pw, topShaftH + 2);
    ctx.strokeRect(pipe.x, -2, pw, topShaftH + 2);
  }
  ctx.fillStyle = capGrad;
  ctx.fillRect(capX, pipe.gapTop - capH, capW, capH);
  ctx.strokeRect(capX, pipe.gapTop - capH, capW, capH);

  // Bottom pipe cap + shaft
  const bottomY = pipe.gapTop + pipe.gapHeight;
  const bottomShaftY = bottomY + capH;
  const bottomShaftH = Math.max(0, floorY - bottomShaftY);
  if (bottomShaftH > 0) {
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(pipe.x, bottomShaftY, pw, bottomShaftH + 2);
    ctx.strokeRect(pipe.x, bottomShaftY, pw, bottomShaftH + 2);
  }
  ctx.fillStyle = capGrad;
  ctx.fillRect(capX, bottomY, capW, capH);
  ctx.strokeRect(capX, bottomY, capW, capH);

  // Rivets on caps
  ctx.fillStyle = "#12091a";
  ctx.fillRect(capX + 6, pipe.gapTop - capH + 9, 4, 5);
  ctx.fillRect(capX + capW - 10, pipe.gapTop - capH + 9, 4, 5);
  ctx.fillRect(capX + 6, bottomY + 10, 4, 5);
  ctx.fillRect(capX + capW - 10, bottomY + 10, 4, 5);
}

function drawBird(
  ctx: CanvasRenderingContext2D,
  gameState: FlappyState,
): void {
  const bob = gameState.phase === "ready" ? Math.sin(gameState.elapsedSec * 5.2) * 6 : 0;
  const by = gameState.birdY + bob;
  const tilt =
    gameState.phase === "ready"
      ? 0
      : gameState.phase === "gameover"
        ? Math.min(1.45, Math.max(0.4, gameState.birdVy / 380))
        : Math.max(-0.48, Math.min(1.05, gameState.birdVy / 500));

  ctx.save();
  ctx.translate(GAME_WORLD.birdX, by);
  ctx.rotate(tilt);

  const r = GAME_WORLD.birdRadius;

  // Tail crest
  ctx.fillStyle = "#c2410c";
  ctx.strokeStyle = "#12091a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-r + 2, -4);
  ctx.lineTo(-r - 9, -8);
  ctx.lineTo(-r - 6, 1);
  ctx.lineTo(-r - 10, 6);
  ctx.lineTo(-r + 2, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main body
  ctx.beginPath();
  ctx.ellipse(0, 0, r + 2, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#ff5a1f";
  ctx.fill();
  ctx.stroke();

  // Warm belly patch + top highlight
  ctx.beginPath();
  ctx.arc(1, 4, r * 0.62, 0.1, Math.PI - 0.1);
  ctx.fillStyle = "#fed7aa";
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(-3, -r * 0.52, 7, 3, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = "#ff8a4c";
  ctx.fill();

  // Two-part beak
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.moveTo(r - 1, -4);
  ctx.lineTo(r + 12, 0);
  ctx.lineTo(r - 1, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#eab308";
  ctx.beginPath();
  ctx.moveTo(r - 1, 3);
  ctx.lineTo(r + 9, 5);
  ctx.lineTo(r - 1, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Expressive eye (X when crashed)
  ctx.beginPath();
  ctx.arc(6, -4, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = "#faf5ff";
  ctx.fill();
  ctx.stroke();

  if (gameState.phase === "gameover") {
    ctx.strokeStyle = "#12091a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, -6);
    ctx.lineTo(8, -2);
    ctx.moveTo(8, -6);
    ctx.lineTo(4, -2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(7.5, -4, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = "#12091a";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(6.5, -5.5, 1.5, 1.5);
  }

  // Animated flapping wing
  const wingFlap =
    gameState.phase === "gameover"
      ? 0.3
      : Math.sin(gameState.elapsedSec * (gameState.phase === "playing" ? 18 : 9)) * 0.45;
  ctx.save();
  ctx.translate(-4, 2);
  ctx.rotate(wingFlap);
  ctx.beginPath();
  ctx.ellipse(0, 2, 8.5, 5.2, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = "#bef264";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "#12091a";
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  gameState: FlappyState,
  bestScore: number,
): void {
  const w = GAME_WORLD.width;
  const h = GAME_WORLD.height;
  const floorY = h - GAME_WORLD.groundHeight;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Aubergine CRT sky
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0, "#12091a");
  sky.addColorStop(0.65, "#1f102c");
  sky.addColorStop(1, "#2d163d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY);

  // Pixel stars
  for (const [sx, sy, sz] of STARS) {
    ctx.fillStyle = sz > 2 ? "#bef264" : "rgba(245, 240, 255, 0.45)";
    ctx.fillRect(sx, sy, sz, sz);
  }

  // Parallax arcade skyline
  const skySpan = SKYLINE.reduce((acc, b) => acc + b[0], 0);
  const skyOff = (gameState.scrollPx * 0.22) % skySpan;
  ctx.fillStyle = "#180c24";
  ctx.strokeStyle = "rgba(190, 242, 100, 0.14)";
  ctx.lineWidth = 1;
  let bx = -skyOff;
  while (bx < w + skySpan) {
    for (const [bw, bh] of SKYLINE) {
      ctx.fillRect(bx, floorY - bh, bw - 2, bh);
      ctx.strokeRect(bx, floorY - bh, bw - 2, bh);
      bx += bw;
    }
  }

  // Pipes (show a preview pipe on the right during ready state so the cabinet feels alive)
  if (gameState.phase === "ready" && gameState.pipes.length === 0) {
    drawArcadePipe(
      ctx,
      { x: 356, gapTop: 148, gapHeight: GAME_WORLD.pipeGap, passed: false },
      floorY,
    );
  }
  for (const pipe of gameState.pipes) {
    drawArcadePipe(ctx, pipe, floorY);
  }

  // Scrolling hazard ground
  ctx.fillStyle = "#1a0e24";
  ctx.fillRect(0, floorY, w, GAME_WORLD.groundHeight);

  ctx.fillStyle = "#bef264";
  ctx.fillRect(0, floorY, w, 6);
  ctx.fillStyle = "#12091a";
  ctx.fillRect(0, floorY + 6, w, 3);

  const stripeStep = 28;
  const stripeOff = gameState.scrollPx % stripeStep;
  ctx.fillStyle = "#ff5a1f";
  for (let x = -stripeStep - stripeOff; x < w + stripeStep; x += stripeStep) {
    ctx.beginPath();
    ctx.moveTo(x, floorY + 9);
    ctx.lineTo(x + 12, floorY + 9);
    ctx.lineTo(x + 4, floorY + 23);
    ctx.lineTo(x - 8, floorY + 23);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#261536";
  ctx.fillRect(0, floorY + 25, w, GAME_WORLD.groundHeight - 25);

  // Bird
  drawBird(ctx, gameState);

  // Live score in Silkscreen
  const scoreTxt = String(gameState.score);
  ctx.textAlign = "center";
  ctx.font = '700 44px "Silkscreen", monospace';
  ctx.fillStyle = "#12091a";
  ctx.fillText(scoreTxt, w * 0.5 + 3, 67);
  ctx.fillStyle = "#bef264";
  ctx.fillText(scoreTxt, w * 0.5, 64);

  // Collision hit flash
  if (gameState.flashAlpha > 0.01) {
    ctx.fillStyle = `rgba(255, 110, 48, ${gameState.flashAlpha * 0.55})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Arcade plate overlay for Ready & Game Over (positioned below hovering bird)
  if (gameState.phase !== "playing") {
    const cardW = 344;
    const cardH = 152;
    const cardX = (w - cardW) * 0.5;
    const cardY = 338;

    ctx.fillStyle = "#bef264";
    ctx.fillRect(cardX + 6, cardY + 6, cardW, cardH);

    ctx.fillStyle = "#190e24";
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#f5f0ff";
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.fillStyle = gameState.phase === "ready" ? "#bef264" : "#ff5a1f";
    ctx.font = '400 24px "Bungee", Impact, sans-serif';
    ctx.fillText(
      gameState.phase === "ready" ? "SIAP TERBANG" : "TABRAKAN!",
      w * 0.5,
      cardY + 42,
    );

    ctx.fillStyle = "#f5f0ff";
    ctx.font = '700 14px "Chivo", sans-serif';
    ctx.fillText(
      gameState.phase === "ready"
        ? "Kedip mata, buka mulut, atau tekan Space"
        : `Skor akhir: ${gameState.score}   Rekor: ${bestScore}`,
      w * 0.5,
      cardY + 76,
    );

    // Button bar inside card
    const btnW = 256;
    const btnX = (w - btnW) * 0.5;
    const btnY = cardY + 96;
    ctx.fillStyle = "#ff5a1f";
    ctx.fillRect(btnX, btnY, btnW, 38);
    ctx.strokeStyle = "#12091a";
    ctx.lineWidth = 2;
    ctx.strokeRect(btnX, btnY, btnW, 38);

    ctx.fillStyle = "#12091a";
    ctx.font = '700 13px "Chivo", sans-serif';
    ctx.fillText(
      gameState.phase === "ready" ? "KLIK ATAU SPACE UNTUK MULAI" : "KLIK ATAU SPACE UNTUK ULANG",
      w * 0.5,
      btnY + 24,
    );
  }
}
