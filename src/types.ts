/** Continuous face parameters extracted from blendshapes, all 0–1 unless noted */
export interface FaceParams {
  // Eyes
  eyeLeftOpen: number;      // 1 = fully open, 0 = closed
  eyeRightOpen: number;
  eyeLeftSquint: number;
  eyeRightSquint: number;

  // Eyebrows
  browLeftY: number;        // 0 = fully down, 1 = fully raised
  browRightY: number;
  browInnerUp: number;      // inner brow raise (worry/surprise)

  // Mouth
  mouthOpen: number;        // jaw openness 0–1
  mouthWidth: number;       // 0 = pursed, 1 = wide
  mouthSmile: number;       // -1 = frown, 0 = neutral, 1 = smile
  mouthPucker: number;
  mouthLeft: number;
  mouthRight: number;

  // Head pose
  headYaw: number;          // -1 left, 0 center, 1 right
  headPitch: number;        // -1 down, 0 center, 1 up
  headRoll: number;         // -1 tilt left, 0 level, 1 tilt right

  // Cheeks/nose
  cheekPuff: number;
  noseSneer: number;
  tongueOut: number;
}

/** Convenience map for blendshape lookup */
export type BlendshapeMap = Map<string, number>;
