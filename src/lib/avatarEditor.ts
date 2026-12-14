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
  const hasImageMime = file.type.startsWith('image/');
  const hasImageExt = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(
    file.name || ''
  );
  if (!hasImageMime && !hasImageExt) {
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
 * Applies brightness, contrast, and color-tone adjustments directly to RGBA pixel
 * data so edits work identically on every browser (including iOS Safari/WebKit,
 * where CanvasRenderingContext2D.filter is unsupported and silently ignored).
 */
export function applyAvatarAdjustmentsToPixels(
  data: Uint8ClampedArray,
  brightness: number,
  contrast: number,
  tone: AvatarTonePreset
): void {
  const b = Math.max(50, Math.min(160, brightness)) / 100;
  const c = Math.max(50, Math.min(160, contrast)) / 100;
  if (b === 1 && c === 1 && tone === 'normal') return;

  const len = data.length;
  for (let i = 0; i < len; i += 4) {
    let r = data[i] * b;
    let g = data[i + 1] * b;
    let bl = data[i + 2] * b;

    if (c !== 1) {
      r = (r - 128) * c + 128;
      g = (g - 128) * c + 128;
      bl = (bl - 128) * c + 128;
    }

    if (tone === 'bw') {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      r = lum;
      g = lum;
      bl = lum;
    } else if (tone === 'warm') {
      const nr = r * 1.08 + 10;
      const ng = g * 1.01 + 3;
      const nb = bl * 0.86 - 6;
      r = nr;
      g = ng;
      bl = nb;
    } else if (tone === 'cool') {
      const nr = r * 0.9 - 4;
      const ng = g * 0.99 + 2;
      const nb = bl * 1.12 + 10;
      r = nr;
      g = ng;
      bl = nb;
    }

    data[i] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
    data[i + 2] = bl < 0 ? 0 : bl > 255 ? 255 : Math.round(bl);
  }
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

  const needsPixelPass =
    edits.brightness !== 100 || edits.contrast !== 100 || edits.tone !== 'normal';
  if (
    needsPixelPass &&
    typeof ctx.getImageData === 'function' &&
    typeof ctx.putImageData === 'function'
  ) {
    const imageData = ctx.getImageData(0, 0, boxSize, boxSize);
    applyAvatarAdjustmentsToPixels(
      imageData.data,
      edits.brightness,
      edits.contrast,
      edits.tone
    );
    ctx.putImageData(imageData, 0, 0);
  }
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
