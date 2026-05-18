// Public surface of the core analysis library. Anything imported from outside
// of core/ should come through this file so the boundary stays explicit.

export * from "./types";
export { angle3pt, angleFromHorizontal, angleFromVertical } from "./geometry";
export { measureFrame } from "./measureFrame";
export type { MeasureFrameInput } from "./measureFrame";
export { segmentReps } from "./repDetection";
export { BarTracker } from "./barTracker";
export type { ImageDataLike, BarTrackerOptions } from "./barTracker";
export { classifyFraming } from "./framingCheck";
export type { FramingFeedback, FramingQuality } from "./framingCheck";
