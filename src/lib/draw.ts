// Canvas drawing helpers for the annotated overlay. The same overlay model
// will be reimplemented on React Native using Skia or react-native-svg.

"use client";

import type { FrameMeasurement } from "@/core/types";

export interface JointPixels {
  hip: [number, number];
  knee: [number, number];
  ankle: [number, number];
}

const SEG_COLOR = "#06b6d4"; // cyan
const REF_COLOR = "rgba(180,180,180,0.9)";

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  videoW: number,
  videoH: number,
  m: FrameMeasurement | null,
  joints: JointPixels | null,
  repCount: number,
): void {
  // Title bar.
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(0, 0, videoW, 44);
  ctx.fillStyle = "#ffffff";
  ctx.font = "16px ui-sans-serif, system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "middle";

  if (!m || !joints) {
    ctx.fillStyle = "#ef4444";
    ctx.fillText("No reliable pose", 12, 22);
    return;
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillText(`Side: ${m.side}    Reps: ${repCount}`, 12, 22);

  const bar: [number, number] = [m.barX, m.barY];
  const mid: [number, number] = [m.midfootX, m.midfootY];

  // Body segments: shin, femur, back.
  ctx.lineWidth = 3;
  ctx.strokeStyle = SEG_COLOR;
  ctx.beginPath();
  ctx.moveTo(joints.ankle[0], joints.ankle[1]);
  ctx.lineTo(joints.knee[0], joints.knee[1]);
  ctx.lineTo(joints.hip[0], joints.hip[1]);
  ctx.lineTo(bar[0], bar[1]);
  ctx.stroke();

  ctx.fillStyle = SEG_COLOR;
  for (const p of [joints.ankle, joints.knee, joints.hip]) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bar→midfoot color by deviation from vertical.
  const drift = m.legLength > 1 ? Math.abs(m.barX - m.midfootX) / m.legLength : 0;
  let lineColor = "#10b981"; // green
  if (drift > 0.06) lineColor = "#f59e0b";
  if (drift > 0.12) lineColor = "#ef4444";

  // Dashed perfect-vertical reference dropped from the bar.
  ctx.strokeStyle = REF_COLOR;
  ctx.lineWidth = 1;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(bar[0], bar[1]);
  ctx.lineTo(bar[0], mid[1]);
  ctx.stroke();
  ctx.setLineDash([]);

  // The actual bar→midfoot line.
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bar[0], bar[1]);
  ctx.lineTo(mid[0], mid[1]);
  ctx.stroke();
  ctx.fillStyle = lineColor;
  ctx.beginPath();
  ctx.arc(bar[0], bar[1], 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mid[0], mid[1], 5, 0, Math.PI * 2);
  ctx.fill();
}
