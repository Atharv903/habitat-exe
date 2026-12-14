import React, { useEffect, useRef, useState } from 'react';
import {
  type AvatarEditParams,
  type AvatarTonePreset,
  DEFAULT_AVATAR_EDITS,
  computeCoverDrawRect,
  exportCroppedAvatarDataUrl,
  renderEditedAvatarToCanvas,
} from '../../lib/avatarEditor';
import { Button, Dialog, SegmentedControl, Slider } from '../../ui';

interface AvatarCropDialogProps {
  open: boolean;
  imageSrc: string | null;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

const PREVIEW_SIZE = 220;

export const AvatarCropDialog: React.FC<AvatarCropDialogProps> = ({
  open,
  imageSrc,
  onCancel,
  onApply,
}) => {
  const [edits, setEdits] = useState<AvatarEditParams>(DEFAULT_AVATAR_EDITS);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    if (!open || !imageSrc) {
      setLoadedImg(null);
      setLoadError(null);
      return;
    }
    setEdits(DEFAULT_AVATAR_EDITS);
    setLoadError(null);
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setLoadedImg(img);
    };
    img.onerror = () => {
      if (active) setLoadError('Could not load selected image.');
    };
    img.src = imageSrc;
    return () => {
      active = false;
    };
  }, [imageSrc, open]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImg || !open) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderEditedAvatarToCanvas(ctx, loadedImg, PREVIEW_SIZE, edits, PREVIEW_SIZE);
  }, [edits, loadedImg, open]);

  const clampAndSetOffset = (nextX: number, nextY: number, baseEdits = edits) => {
    if (!loadedImg) return;
    const rawW = loadedImg.naturalWidth || loadedImg.width;
    const rawH = loadedImg.naturalHeight || loadedImg.height;
    const swapped = baseEdits.rotation === 90 || baseEdits.rotation === 270;
    const rect = computeCoverDrawRect(
      swapped ? rawH : rawW,
      swapped ? rawW : rawH,
      PREVIEW_SIZE,
      baseEdits.zoom,
      nextX,
      nextY
    );
    setEdits((cur) => ({
      ...cur,
      offsetX: rect.clampedX,
      offsetY: rect.clampedY,
    }));
  };

  const rotateBy = (delta: 90 | 270) => {
    setEdits((cur) => ({
      ...cur,
      rotation: ((cur.rotation + delta) % 360) as 0 | 90 | 180 | 270,
      offsetX: 0,
      offsetY: 0,
    }));
  };

  const handleApply = () => {
    if (!loadedImg) return;
    try {
      const dataUrl = exportCroppedAvatarDataUrl(loadedImg, edits, PREVIEW_SIZE);
      onApply(dataUrl);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not apply photo edits.'
      );
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title="Crop & Edit Photo"
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!loadedImg || Boolean(loadError)}
            onClick={handleApply}
          >
            Apply Photo
          </Button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
        {/* Square Interactive Crop Viewport */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'var(--sp-1)',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: PREVIEW_SIZE,
              height: PREVIEW_SIZE,
              background: 'var(--bg-well)',
              boxShadow: 'var(--elev-sunken)',
              overflow: 'hidden',
              cursor: loadedImg ? 'grab' : 'default',
              touchAction: 'none',
            }}
            onPointerDown={(e) => {
              if (!loadedImg) return;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore if pointer capture is unavailable
              }
              dragRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                origX: edits.offsetX,
                origY: edits.offsetY,
              };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.startX;
              const dy = e.clientY - dragRef.current.startY;
              clampAndSetOffset(
                dragRef.current.origX + dx,
                dragRef.current.origY + dy
              );
            }}
            onPointerUp={() => {
              dragRef.current.active = false;
            }}
            onPointerCancel={() => {
              dragRef.current.active = false;
            }}
          >
            <canvas
              ref={canvasRef}
              width={PREVIEW_SIZE}
              height={PREVIEW_SIZE}
              aria-label="Photo crop preview"
              style={{ display: 'block', width: '100%', height: '100%', imageRendering: 'auto' }}
            />
            {/* Rule-of-thirds frame lines */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gridTemplateRows: 'repeat(3, 1fr)',
              }}
            >
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  style={{
                    border: '1px solid var(--border-shadow)',
                    opacity: 0.35,
                  }}
                />
              ))}
            </div>
          </div>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--fs-xs)',
              color: 'var(--text-muted)',
            }}
          >
            {loadError ? loadError : 'Drag image to reposition inside square crop'}
          </span>
        </div>

        {/* Transform Buttons */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)', justifyContent: 'center' }}>
          <Button compact onClick={() => rotateBy(270)}>
            Rotate -90°
          </Button>
          <Button compact onClick={() => rotateBy(90)}>
            Rotate +90°
          </Button>
          <Button
            compact
            variant={edits.flipX ? 'primary' : 'secondary'}
            onClick={() => setEdits((c) => ({ ...c, flipX: !c.flipX }))}
          >
            Flip
          </Button>
          <Button
            compact
            onClick={() => setEdits(DEFAULT_AVATAR_EDITS)}
          >
            Reset
          </Button>
        </div>

        {/* Zoom + Light Adjustments */}
        <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
          <Slider
            label="Zoom"
            value={Math.round(edits.zoom * 100)}
            min={100}
            max={300}
            step={5}
            unit="%"
            onChange={(v) => {
              const nextZoom = v / 100;
              setEdits((cur) => {
                if (!loadedImg) return { ...cur, zoom: nextZoom };
                const rawW = loadedImg.naturalWidth || loadedImg.width;
                const rawH = loadedImg.naturalHeight || loadedImg.height;
                const swapped = cur.rotation === 90 || cur.rotation === 270;
                const rect = computeCoverDrawRect(
                  swapped ? rawH : rawW,
                  swapped ? rawW : rawH,
                  PREVIEW_SIZE,
                  nextZoom,
                  cur.offsetX,
                  cur.offsetY
                );
                return {
                  ...cur,
                  zoom: nextZoom,
                  offsetX: rect.clampedX,
                  offsetY: rect.clampedY,
                };
              });
            }}
          />
          <Slider
            label="Brightness"
            value={edits.brightness}
            min={60}
            max={140}
            step={5}
            unit="%"
            onChange={(brightness) => setEdits((c) => ({ ...c, brightness }))}
          />
          <Slider
            label="Contrast"
            value={edits.contrast}
            min={60}
            max={140}
            step={5}
            unit="%"
            onChange={(contrast) => setEdits((c) => ({ ...c, contrast }))}
          />
        </div>

        {/* Tone Presets */}
        <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--fs-xs)',
              color: 'var(--text-muted)',
            }}
          >
            Color Tone
          </span>
          <SegmentedControl
            ariaLabel="Photo color tone"
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'bw', label: 'B&W' },
              { value: 'warm', label: 'Warm' },
              { value: 'cool', label: 'Cool' },
            ]}
            value={edits.tone}
            onChange={(tone: AvatarTonePreset) =>
              setEdits((c) => ({ ...c, tone }))
            }
          />
        </div>
      </div>
    </Dialog>
  );
};
