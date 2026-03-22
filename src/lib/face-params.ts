import type { Classifications, NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { FaceParams, BlendshapeMap } from "../types";

const EMA_ALPHA = 0.4;
const AMP = 1.8;

function toBlendshapeMap(classifications: Classifications): BlendshapeMap {
  const map: BlendshapeMap = new Map();
  for (const cat of classifications.categories) {
    map.set(cat.categoryName, cat.score);
  }
  return map;
}

function get(map: BlendshapeMap, key: string): number {
  return map.get(key) ?? 0;
}

function avg(map: BlendshapeMap, ...keys: string[]): number {
  if (keys.length === 0) return 0;
  let sum = 0;
  for (const key of keys) sum += get(map, key);
  return sum / keys.length;
}

/** Amplify and clamp a value to 0–1 */
function amp(v: number): number {
  return Math.min(1, Math.max(0, v * AMP));
}

/** Amplify and clamp a bipolar value to -1–1 */
function ampBipolar(v: number): number {
  return Math.min(1, Math.max(-1, v * AMP));
}

/**
 * Estimate tongue protrusion from landmarks.
 * MediaPipe's tongueOut blendshape is broken (always 0), so we use
 * a heuristic: when the jaw is open, compare the actual lip-gap from
 * landmarks to the jawOpen blendshape. If the lip gap is significantly
 * larger than jawOpen predicts, the tongue is likely pushing the lower
 * lip down. Also factor in low smile (tongue-out rarely coincides with
 * a big grin) and chin extension.
 *
 * Landmarks used:
 *   13 — upper lip center (top edge)
 *   14 — lower lip center (bottom edge)
 *   78 — left mouth corner
 *  308 — right mouth corner
 *  152 — chin tip
 *   10 — forehead top (for face-height normalization)
 */
function estimateTongueFromLandmarks(
  landmarks: NormalizedLandmark[],
  jawOpen: number,
  smile: number
): number {
  const upperLip = landmarks[13];
  const lowerLip = landmarks[14];
  const chin = landmarks[152];
  const forehead = landmarks[10];
  const mouthL = landmarks[78];
  const mouthR = landmarks[308];

  if (!upperLip || !lowerLip || !chin || !forehead || !mouthL || !mouthR) {
    return 0;
  }

  // Normalize distances by face height so head distance doesn't matter
  const faceHeight = Math.abs(chin.y - forehead.y);
  if (faceHeight < 0.01) return 0;

  // Vertical lip gap (normalized by face height)
  const lipGap = (lowerLip.y - upperLip.y) / faceHeight;

  // Mouth width (normalized)
  const mouthWidth = Math.abs(mouthR.x - mouthL.x) / faceHeight;

  // Aspect ratio: tall narrow opening = more likely tongue
  // Wide opening = more likely yawn/surprise
  const aspect = mouthWidth > 0.001 ? lipGap / mouthWidth : 0;

  // Chin-to-lower-lip distance — tongue out pushes chin down
  const chinDrop = (chin.y - lowerLip.y) / faceHeight;

  // Tongue heuristic: mouth must be open, gap larger than jawOpen alone predicts,
  // narrow aspect ratio, and not a big smile
  if (jawOpen < 0.15 || lipGap < 0.08) return 0;

  // The "excess" gap beyond what jawOpen would explain
  const expectedGap = jawOpen * 0.2; // rough mapping: jawOpen 1.0 → ~0.2 normalised gap
  const excessGap = Math.max(0, lipGap - expectedGap);

  // Favor tall-narrow mouth shapes (tongue out narrows the mouth)
  const aspectBonus = Math.min(1, Math.max(0, (aspect - 0.4) * 3));

  // Penalize big smiles
  const smilePenalty = Math.max(0, 1 - Math.abs(smile) * 1.5);

  // Chin extension bonus
  const chinBonus = Math.min(1, Math.max(0, (chinDrop - 0.15) * 6));

  const raw = (excessGap * 8 + aspectBonus * 0.3 + chinBonus * 0.4) * smilePenalty;

  return Math.min(1, Math.max(0, raw));
}

function extractHeadPose(landmarks: NormalizedLandmark[]): {
  yaw: number;
  pitch: number;
  roll: number;
} {
  // Nose tip: landmark 1, left eye inner: 133, right eye inner: 362
  // Face center approximation from eye midpoint
  const noseTip = landmarks[1];
  const leftEyeInner = landmarks[133];
  const rightEyeInner = landmarks[362];

  if (!noseTip || !leftEyeInner || !rightEyeInner) {
    return { yaw: 0, pitch: 0, roll: 0 };
  }

  const eyeMidX = (leftEyeInner.x + rightEyeInner.x) / 2;
  const eyeMidY = (leftEyeInner.y + rightEyeInner.y) / 2;

  // Yaw: nose tip x offset from eye center (normalized coords 0–1, center ~0.5)
  const yaw = Math.min(1, Math.max(-1, (noseTip.x - eyeMidX) * 8));

  // Pitch: nose tip y offset from eye center
  const pitch = Math.min(1, Math.max(-1, (eyeMidY - noseTip.y) * 8));

  // Roll: angle of line between eyes
  const dx = rightEyeInner.x - leftEyeInner.x;
  const dy = rightEyeInner.y - leftEyeInner.y;
  const roll = Math.min(1, Math.max(-1, Math.atan2(dy, dx) * 4));

  return { yaw, pitch, roll };
}

export interface DebugInfo {
  rawBlendshape: number;
  landmarkEstimate: number;
  finalRaw: number;
  smoothedTongueOut: number;
  allBlendshapeKeys: string[];
}

export class FaceParamExtractor {
  private smoothed: FaceParams | null = null;
  debugInfo: DebugInfo = {
    rawBlendshape: 0,
    landmarkEstimate: 0,
    finalRaw: 0,
    smoothedTongueOut: 0,
    allBlendshapeKeys: [],
  };

  extract(
    blendshapes: Classifications,
    landmarks?: NormalizedLandmark[]
  ): FaceParams {
    const map = toBlendshapeMap(blendshapes);

    if (this.debugInfo.allBlendshapeKeys.length === 0) {
      this.debugInfo.allBlendshapeKeys = [...map.keys()];
    }

    const headPose = landmarks ? extractHeadPose(landmarks) : { yaw: 0, pitch: 0, roll: 0 };

    const jawOpen = get(map, "jawOpen");
    const smile = avg(map, "mouthSmileLeft", "mouthSmileRight") -
      avg(map, "mouthFrownLeft", "mouthFrownRight");

    // Tongue: use landmark heuristic as primary (blendshape is broken),
    // fall back to blendshape if it ever starts working
    const blendshapeTongue = get(map, "tongueOut");
    const landmarkTongue = landmarks
      ? estimateTongueFromLandmarks(landmarks, jawOpen, smile)
      : 0;
    const tongueRaw = Math.max(blendshapeTongue * 3.5, landmarkTongue);

    this.debugInfo.rawBlendshape = blendshapeTongue;
    this.debugInfo.landmarkEstimate = landmarkTongue;
    this.debugInfo.finalRaw = tongueRaw;

    const raw: FaceParams = {
      eyeLeftOpen: amp(1 - get(map, "eyeBlinkLeft")),
      eyeRightOpen: amp(1 - get(map, "eyeBlinkRight")),
      eyeLeftSquint: amp(get(map, "eyeSquintLeft")),
      eyeRightSquint: amp(get(map, "eyeSquintRight")),

      browLeftY: amp(
        (1 - get(map, "browDownLeft")) * 0.5 +
        get(map, "browOuterUpLeft") * 0.5
      ),
      browRightY: amp(
        (1 - get(map, "browDownRight")) * 0.5 +
        get(map, "browOuterUpRight") * 0.5
      ),
      browInnerUp: amp(get(map, "browInnerUp")),

      mouthOpen: amp(jawOpen),
      mouthWidth: amp(avg(map, "mouthStretchLeft", "mouthStretchRight")),
      mouthSmile: ampBipolar(smile),
      mouthPucker: amp(get(map, "mouthPucker")),
      mouthLeft: amp(get(map, "mouthLeft")),
      mouthRight: amp(get(map, "mouthRight")),

      headYaw: headPose.yaw,
      headPitch: headPose.pitch,
      headRoll: headPose.roll,

      cheekPuff: amp(get(map, "cheekPuff")),
      noseSneer: amp(avg(map, "noseSneerLeft", "noseSneerRight")),
      tongueOut: Math.min(1, Math.max(0, tongueRaw)),
    };

    // EMA smoothing
    if (!this.smoothed) {
      this.smoothed = { ...raw };
    } else {
      const keys = Object.keys(raw) as (keyof FaceParams)[];
      for (const key of keys) {
        this.smoothed[key] =
          EMA_ALPHA * raw[key] + (1 - EMA_ALPHA) * this.smoothed[key];
      }
    }

    this.debugInfo.smoothedTongueOut = this.smoothed.tongueOut;

    return { ...this.smoothed };
  }
}
