export type AvatarTonePreset = 'normal' | 'bw' | 'warm' | 'cool';

export interface AvatarEditParams {
  zoom: number; // 1.0 .. 3.0
  offsetX: number; // -maxOffsetX .. +maxOffsetX in preview box coords (normalized fraction -1..1 of overflow? Wait: we clamp by exact pixel bounds!)
  offsetY: number;
  rotation: 0 | 90 | 180 | 270;
  flipX: boolean;
  brightness: number; // 60 .. 140 (%)
  contrast: number; // 60 .. 140 (%)
  tone: AvatarTonePreset;
}

export const DEFAULT_AVATAR_EDITS: AvatarEditParams = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  flipX: false,
  brightness: 100,
  contrast: 100,
  tone: 'normal',
};

export interface CoverDrawRect {
  drawW: number;
  drawH: number;
  clampedX: number;
  clampedY: number;
  maxOffsetX: number;
  maxOffsetY: number;
}

export function validateAvatarFile(file: File): void {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, WebP, GIF).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image must be 8 MB or smaller.');
  }
}

/**
 * Computes cover-fit dimensions for an image (accounting for rotation swap at 90/270)
 * inside a square `boxSize` viewport, clamping pan offsets so edges never expose empty space.
 */
export function computeCoverDrawRect(
  imgW: number,
  imgH: number,
  boxSize: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): CoverDrawRect {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const safeZoom = Math.max(1, Math.min(3, zoom));
  const baseScale = Math.max(boxSize / safeW, boxSize / safeH);
  const scale = baseScale * safeZoom;
  const drawW = safeW * scale;
  const drawH = safeH * scale;
  const maxOffsetX = Math.max(0, (drawW - boxSize) / 2);
  const maxOffsetY = Math.max(0, (drawH - boxSize) / 2);
  const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX));
  const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY));
  return {
    drawW,
    drawH,
    clampedX,
    clampedY,
    maxOffsetX,
    maxOffsetY,
  };
}

export function buildAvatarFilterString(
  brightness: number,
  contrast: number,
  tone: AvatarTonePreset
): string {
  const b = Math.max(50, Math.min(160, Math.round(brightness)));
  const c = Math.max(50, Math.min(160, Math.round(contrast)));
  const parts = [`brightness(${b}%)`, `contrast(${c}%)`];
  if (tone === 'bw') parts.push('grayscale(100%)');
  else if (tone === 'warm') parts.push('sepia(24%)', 'saturate(112%)');
  else if (tone === 'cool') parts.push('hue-rotate(-10deg)', 'saturate(95%)');
  return parts.join(' ');
}

/**
 * Renders the rotated, flipped, filtered, zoomed, and panned source image cleanly onto
 * a square `boxSize x boxSize` canvas context. Notice `edits.offsetX`/`offsetY` are scaled
 * proportionally if `boxSize` differs from the preview box size (`previewBoxSize`).
 */
export function renderEditedAvatarToCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxSize: number,
  edits: AvatarEditParams,
  previewBoxSize = boxSize
): void {
  const rawW = img.naturalWidth || img.width;
  const rawH = img.naturalHeight || img.height;
  const swapped = edits.rotation === 90 || edits.rotation === 270;
  const effW = swapped ? rawH : rawW;
  const effH = swapped ? rawW : rawH;
  const ratio = previewBoxSize > 0 ? boxSize / previewBoxSize : 1;

  const rect = computeCoverDrawRect(
    effW,
    effH,
    boxSize,
    edits.zoom,
    edits.offsetX * ratio,
    edits.offsetY * ratio
  );

  // When rotated 90/270 degrees, drawW/drawH computed for effW/effH need un-swapping for drawImage
  const drawWPreRotate = swapped ? rect.drawH : rect.drawW;
  const drawHPreRotate = swapped ? rect.drawW : rect.drawH;

  ctx.clearRect(0, 0, boxSize, boxSize);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = buildAvatarFilterString(
    edits.brightness,
    edits.contrast,
    edits.tone
  );
  ctx.translate(boxSize / 2 + rect.clampedX, boxSize / 2 + rect.clampedY);
  if (edits.rotation !== 0) {
    ctx.rotate((edits.rotation * Math.PI) / 180);
  }
  if (edits.flipX) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(
    img,
    -drawWPreRotate / 2,
    -drawHPreRotate / 2,
    drawWPreRotate,
    drawHPreRotate
  );
  ctx.restore();
}

export function exportCroppedAvatarDataUrl(
  img: HTMLImageElement,
  edits: AvatarEditParams,
  previewBoxSize = 220
): string {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  renderEditedAvatarToCanvas(ctx, img, size, edits, previewBoxSize);
  let out = canvas.toDataURL('image/jpeg', 0.86);
  if (out.length > 60000) {
    out = canvas.toDataURL('image/jpeg', 0.72);
  }
  return out;
}
