const SIBI_DEMO = [
  { label: "S", hint: "Kepal empat jari, jempol di depan", fingers: [0.35, 0.2, 0.2, 0.2, 0.2], color: "#ff5a1f" },
  { label: "I", hint: "Tegakkan kelingking ke atas", fingers: [0.3, 0.2, 0.2, 0.2, 1], color: "#bef264" },
  { label: "B", hint: "Empat jari tegak rapat, jempol masuk", fingers: [0.25, 1, 1, 1, 1], color: "#22d3ee" },
  { label: "ILY", hint: "Jempol, telunjuk, dan kelingking terbuka", fingers: [0.95, 1, 0.2, 0.2, 1], color: "#facc15" },
];

export function renderAttractSibi(ctx, w, h, nowMs, state) {
  const idx = state.idx % SIBI_DEMO.length;
  const spec = SIBI_DEMO[idx];
  const progress = Math.min(1, ((nowMs - state.lastSwitchMs) % 2400) / 1600);
  if (nowMs - state.lastSwitchMs > 2400) {
    state.idx = (state.idx + 1) % SIBI_DEMO.length;
    state.lastSwitchMs = nowMs;
  }

  const cx = w * 0.34;
  const cy = h * 0.62;
  ctx.save();
  ctx.fillStyle = "#1d102b";
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx - 38, cy - 30, 76, 62, 12);
  ctx.fill();
  ctx.stroke();

  const offsets = [-40, -24, -8, 8, 24];
  for (let i = 0; i < 5; i += 1) {
    const ext = spec.fingers[i];
    const x = cx + offsets[i];
    const y = i === 0 ? cy - 2 : cy - 30;
    const len = 14 + ext * 54;
    ctx.strokeStyle = ext > 0.6 ? spec.color : "#6d5983";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (i === 0) ctx.lineTo(x - ext * 30, y - len * 0.45);
    else ctx.lineTo(x, y - len);
    ctx.stroke();
  }

  ctx.strokeStyle = spec.color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
  ctx.stroke();

  const bx = w * 0.54;
  ctx.fillStyle = spec.color;
  ctx.font = '400 44px "Bungee", sans-serif';
  ctx.fillText(spec.label, bx, h * 0.46);
  ctx.fillStyle = "#faf5ff";
  ctx.font = '700 13px "Chivo", sans-serif';
  ctx.fillText(spec.hint, bx, h * 0.58);
  ctx.fillStyle = "#bef264";
  ctx.font = '700 12px "Silkscreen", monospace';
  ctx.fillText(`COCOK ${Math.round(72 + progress * 27)}%`, bx, h * 0.68);
  ctx.restore();
}

export function renderAttractSynth(ctx, w, h, nowMs, pointer) {
  const notes = ["C3", "D3", "E3", "G3", "A3", "C4", "D4", "E4", "G4"];
  const laneW = w / notes.length;
  const activeLane = Math.min(notes.length - 1, Math.max(0, Math.floor(pointer.x * notes.length)));

  for (let i = 0; i < notes.length; i += 1) {
    const x = i * laneW;
    const active = i === activeLane;
    if (active) {
      ctx.fillStyle = "rgba(190, 242, 100, 0.16)";
      ctx.fillRect(x, 0, laneW, h);
    }
    ctx.strokeStyle = active ? "rgba(190, 242, 100, 0.55)" : "rgba(190, 242, 100, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.fillStyle = active ? "#bef264" : "rgba(255,255,255,0.45)";
    ctx.font = '700 11px "Silkscreen", monospace';
    ctx.textAlign = "center";
    ctx.fillText(notes[i], x + laneW * 0.5, 26);
  }

  const freq = 0.03 + pointer.x * 0.08;
  const amp = (1 - pointer.y * 0.7) * h * 0.24;
  ctx.save();
  ctx.beginPath();
  for (let x = 0; x <= w; x += 4) {
    const y = h * 0.54 + Math.sin(x * freq - nowMs * 0.009) * amp * Math.sin((x / w) * Math.PI);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 3;
  ctx.stroke();

  const px = pointer.x * w;
  const py = pointer.y * h;
  ctx.strokeStyle = "#ff5a1f";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(px, py, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#bef264";
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
