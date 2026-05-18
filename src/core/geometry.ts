// Geometry primitives — pure functions over pixel coordinates.
// Image-space convention: x grows right, y grows DOWN.

import type { Vec2 } from "./types";

const TO_DEG = 180 / Math.PI;

export function sub(a: Vec2, b: Vec2): Vec2 {
  return [a[0] - b[0], a[1] - b[1]];
}

export function norm(v: Vec2): number {
  return Math.hypot(v[0], v[1]);
}

export function dot(a: Vec2, b: Vec2): number {
  return a[0] * b[0] + a[1] * b[1];
}

/** Angle at point b formed by a-b-c, in degrees, clamped to [0, 180]. */
export function angle3pt(a: Vec2, b: Vec2, c: Vec2): number {
  const ba = sub(a, b);
  const bc = sub(c, b);
  const denom = norm(ba) * norm(bc);
  if (denom < 1e-9) return NaN;
  let cosang = dot(ba, bc) / denom;
  if (cosang > 1) cosang = 1;
  else if (cosang < -1) cosang = -1;
  return Math.acos(cosang) * TO_DEG;
}

/**
 * Magnitude of the angle between segment (pBot → pTop) and the upward
 * vertical direction, in degrees. Image y grows down so "up" is -y.
 */
export function angleFromVertical(pTop: Vec2, pBot: Vec2): number {
  const v = sub(pTop, pBot);
  const denom = norm(v);
  if (denom < 1e-9) return NaN;
  // Up vector in image coords is [0, -1].
  let cosang = -v[1] / denom;
  if (cosang > 1) cosang = 1;
  else if (cosang < -1) cosang = -1;
  return Math.acos(cosang) * TO_DEG;
}

/**
 * Angle of the segment (from → to) measured from horizontal, [0, 90].
 * 90° means the segment is vertical, 0° means horizontal.
 * Used for the back angle (hip → bar): upright lifter ≈ 90°.
 */
export function angleFromHorizontal(from: Vec2, to: Vec2): number {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1]; // image y grows down
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return NaN;
  // -dy because we want "up is positive"; abs(dx) so direction doesn't flip sign.
  const ang = Math.atan2(-dy, Math.abs(dx) || 1e-6) * TO_DEG;
  return ang;
}
