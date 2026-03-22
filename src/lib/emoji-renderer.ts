import type { FaceParams } from "../types";

const FACE_COLOR = "#FFD93D";
const FACE_STROKE = "#E6B800";
const DARK = "#1A1A2E";
const TONGUE_COLOR = "#FF6B8A";
const TOOTH_COLOR = "#FFFFFF";

/** Dynamic glow color based on face params */
export function getGlowColor(params: FaceParams): string {
  const smile = params.mouthSmile;
  const browDown = 1 - (params.browLeftY + params.browRightY) / 2;
  const surprise =
    params.mouthOpen * 0.5 + params.browInnerUp * 0.5;

  if (smile > 0.4) {
    const a = 0.2 + smile * 0.3;
    return `rgba(255, 220, 50, ${a.toFixed(2)})`;
  }
  if (browDown > 0.5 && smile < -0.2) {
    const a = 0.2 + browDown * 0.3;
    return `rgba(255, 60, 60, ${a.toFixed(2)})`;
  }
  if (surprise > 0.5) {
    const a = 0.2 + surprise * 0.3;
    return `rgba(255, 160, 50, ${a.toFixed(2)})`;
  }
  return "rgba(200, 200, 200, 0.25)";
}

export function drawEmoji(
  ctx: CanvasRenderingContext2D,
  params: FaceParams,
  size: number
): void {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;

  ctx.clearRect(0, 0, size, size);
  ctx.save();

  // Head roll rotation
  ctx.translate(cx, cy);
  ctx.rotate(params.headRoll * 0.25);
  ctx.translate(-cx, -cy);

  // Head yaw/pitch offsets for parallax
  const yawOff = params.headYaw * r * 0.08;
  const pitchOff = -params.headPitch * r * 0.08;

  // Cheek puff expands face slightly
  const puffScale = 1 + params.cheekPuff * 0.08;

  // Face circle
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * puffScale, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = FACE_COLOR;
  ctx.fill();
  ctx.strokeStyle = FACE_STROKE;
  ctx.lineWidth = size * 0.008;
  ctx.stroke();

  // -- Eyebrows --
  drawBrow(ctx, cx - r * 0.35 + yawOff, cy - r * 0.28 + pitchOff, r, params.browLeftY, params.browInnerUp, true);
  drawBrow(ctx, cx + r * 0.35 + yawOff, cy - r * 0.28 + pitchOff, r, params.browRightY, params.browInnerUp, false);

  // -- Eyes --
  drawEye(ctx, cx - r * 0.35 + yawOff, cy - r * 0.1 + pitchOff, r, params.eyeLeftOpen, params.eyeLeftSquint, params.headYaw, params.headPitch);
  drawEye(ctx, cx + r * 0.35 + yawOff, cy - r * 0.1 + pitchOff, r, params.eyeRightOpen, params.eyeRightSquint, params.headYaw, params.headPitch);

  // -- Nose --
  drawNose(ctx, cx + yawOff, cy + r * 0.05 + pitchOff, r, params.noseSneer);

  // -- Mouth --
  drawMouth(ctx, cx + yawOff, cy + r * 0.3 + pitchOff, r, params);

  // -- Cheeks --
  if (params.mouthSmile > 0.4 || params.cheekPuff > 0.2) {
    const blushAlpha = Math.max(params.mouthSmile * 0.4, params.cheekPuff * 0.5);
    ctx.fillStyle = `rgba(255, 130, 100, ${(blushAlpha * 0.4).toFixed(2)})`;
    const blushR = r * (0.1 + params.cheekPuff * 0.06);
    ctx.beginPath();
    ctx.arc(cx - r * 0.5 + yawOff, cy + r * 0.15 + pitchOff, blushR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + r * 0.5 + yawOff, cy + r * 0.15 + pitchOff, blushR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawBrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  r: number,
  browY: number,
  innerUp: number,
  isLeft: boolean
): void {
  // browY: 0 = low (angry), 0.5 = neutral, 1 = raised
  const lift = (browY - 0.5) * r * 0.2;
  const y = baseY - lift;

  // Inner end lift from browInnerUp
  const innerLift = innerUp * r * 0.1;

  const hw = r * 0.14; // half-width
  const innerX = isLeft ? x + hw : x - hw;
  const outerX = isLeft ? x - hw : x + hw;

  ctx.strokeStyle = DARK;
  ctx.lineWidth = r * 0.05;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(outerX, y);
  ctx.quadraticCurveTo(x, y - r * 0.04, innerX, y - innerLift);
  ctx.stroke();
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  openness: number,
  squint: number,
  yaw: number,
  pitch: number
): void {
  const eyeRX = r * 0.13;
  const maxRY = r * 0.11;

  // Combine openness with squint (squint reduces openness)
  const effectiveOpen = Math.max(0, openness - squint * 0.4);
  const eyeRY = maxRY * effectiveOpen;

  if (effectiveOpen < 0.1) {
    // Draw as closed line
    ctx.strokeStyle = DARK;
    ctx.lineWidth = r * 0.04;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - eyeRX, y);
    ctx.quadraticCurveTo(x, y + r * 0.02, x + eyeRX, y);
    ctx.stroke();
    return;
  }

  // White sclera
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.ellipse(x, y, eyeRX, eyeRY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = r * 0.02;
  ctx.stroke();

  // Iris/pupil — offset by head yaw/pitch for "looking" effect
  const pupilR = eyeRY * 0.55;
  const pupilOffX = yaw * eyeRX * 0.3;
  const pupilOffY = -pitch * eyeRY * 0.3;

  ctx.fillStyle = "#3D2B1F";
  ctx.beginPath();
  ctx.arc(x + pupilOffX, y + pupilOffY, pupilR, 0, Math.PI * 2);
  ctx.fill();

  // Pupil dot
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.arc(x + pupilOffX, y + pupilOffY, pupilR * 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Highlight
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath();
  ctx.arc(x + pupilOffX - pupilR * 0.3, y + pupilOffY - pupilR * 0.3, pupilR * 0.25, 0, Math.PI * 2);
  ctx.fill();
}

function drawNose(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sneer: number
): void {
  ctx.strokeStyle = FACE_STROKE;
  ctx.lineWidth = r * 0.025;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(x - r * 0.04, y);
  ctx.quadraticCurveTo(x, y + r * 0.04, x + r * 0.04, y);
  ctx.stroke();

  // Sneer wrinkle lines
  if (sneer > 0.2) {
    const a = (sneer - 0.2) * 1.2;
    ctx.strokeStyle = `rgba(180, 150, 50, ${a.toFixed(2)})`;
    ctx.lineWidth = r * 0.015;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.07, y - r * 0.03);
    ctx.quadraticCurveTo(x, y - r * 0.06, x + r * 0.07, y - r * 0.03);
    ctx.stroke();
  }
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  params: FaceParams
): void {
  const { mouthSmile, mouthWidth, mouthPucker, tongueOut, mouthLeft, mouthRight } = params;

  // Tongue out forces mouth open
  const mouthOpen = Math.max(params.mouthOpen, tongueOut * 0.6);

  // Pucker overrides width
  const effectiveWidth = mouthPucker > 0.3
    ? r * 0.1 * (1 - mouthPucker * 0.6)
    : r * (0.2 + mouthWidth * 0.2);

  // Asymmetric mouth offset
  const asymOffset = (mouthRight - mouthLeft) * r * 0.05;

  // Smile curvature: negative = frown
  const curve = mouthSmile * r * 0.15;

  if (mouthPucker > 0.3) {
    // Pucker/kiss mouth — small circle
    const puckerR = r * (0.06 + (1 - mouthPucker) * 0.04);
    ctx.beginPath();
    ctx.arc(x + asymOffset, y, puckerR, 0, Math.PI * 2);
    ctx.fillStyle = "#D4765B";
    ctx.fill();
    ctx.strokeStyle = DARK;
    ctx.lineWidth = r * 0.02;
    ctx.stroke();
    return;
  }

  const leftX = x - effectiveWidth + asymOffset;
  const rightX = x + effectiveWidth + asymOffset;
  const cpY = y + curve;

  if (mouthOpen < 0.15) {
    // Closed mouth — single bezier curve
    ctx.strokeStyle = DARK;
    ctx.lineWidth = r * 0.05;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.quadraticCurveTo(x + asymOffset, cpY, rightX, y);
    ctx.stroke();
    return;
  }

  // Open mouth
  const openHeight = mouthOpen * r * 0.25;

  // Upper lip
  ctx.beginPath();
  ctx.moveTo(leftX, y);
  ctx.quadraticCurveTo(x + asymOffset, cpY - openHeight * 0.2, rightX, y);
  // Lower lip
  ctx.quadraticCurveTo(x + asymOffset, y + openHeight + curve * 0.5, leftX, y);
  ctx.closePath();

  // Dark mouth interior
  ctx.fillStyle = DARK;
  ctx.fill();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = r * 0.02;
  ctx.stroke();

  // Teeth — show when smiling with mouth open
  if (mouthSmile > 0.3 && mouthOpen > 0.2) {
    const teethHeight = Math.min(openHeight * 0.35, r * 0.06);
    const teethWidth = effectiveWidth * 0.7;
    ctx.fillStyle = TOOTH_COLOR;
    ctx.beginPath();
    ctx.rect(x - teethWidth + asymOffset, y - teethHeight * 0.3, teethWidth * 2, teethHeight);
    ctx.fill();
  }

  // Tongue
  if (tongueOut > 0.1) {
    const tongueLen = tongueOut * r * 0.3;
    const tongueW = effectiveWidth * 0.5;
    const tongueY = y + openHeight * 0.4;
    ctx.fillStyle = TONGUE_COLOR;
    ctx.beginPath();
    ctx.ellipse(x + asymOffset, tongueY + tongueLen * 0.4, tongueW, tongueLen, 0, 0, Math.PI);
    ctx.fill();
    // Tongue center line
    if (tongueOut > 0.3) {
      ctx.strokeStyle = "rgba(200, 70, 100, 0.4)";
      ctx.lineWidth = r * 0.01;
      ctx.beginPath();
      ctx.moveTo(x + asymOffset, tongueY);
      ctx.lineTo(x + asymOffset, tongueY + tongueLen * 0.7);
      ctx.stroke();
    }
  }
}
