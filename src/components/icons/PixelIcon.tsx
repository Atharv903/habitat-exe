import React from 'react';
import type { PixelIconName } from '../../types/habitat';

interface PixelIconProps {
  name: PixelIconName | 'computer' | 'sync' | 'offline' | 'warning' | 'info' | 'check' | 'trophy' | 'calendar' | 'chart' | 'settings' | 'plus';
  size?: 16 | 24 | 32;
  className?: string;
}

/**
 * Crisp 16x16 pixel-art SVG icon set with image-rendering: pixelated.
 * Zero external icon libraries — every icon is drawn on a strict 16x16 grid.
 */
export const PixelIcon: React.FC<PixelIconProps> = ({
  name,
  size = 16,
  className = '',
}) => {
  const renderGrid = () => {
    switch (name) {
      case 'sun':
        return (
          <>
            <rect x="6" y="5" width="4" height="6" fill="#FFD43B" />
            <rect x="5" y="6" width="6" height="4" fill="#FFD43B" />
            <rect x="7" y="2" width="2" height="2" fill="#FF922B" />
            <rect x="7" y="12" width="2" height="2" fill="#FF922B" />
            <rect x="2" y="7" width="2" height="2" fill="#FF922B" />
            <rect x="12" y="7" width="2" height="2" fill="#FF922B" />
            <rect x="3" y="3" width="2" height="2" fill="#FFD43B" />
            <rect x="11" y="3" width="2" height="2" fill="#FFD43B" />
            <rect x="3" y="11" width="2" height="2" fill="#FFD43B" />
            <rect x="11" y="11" width="2" height="2" fill="#FFD43B" />
          </>
        );
      case 'moon':
        return (
          <>
            <path
              d="M6 2h4v1H8v2H7v5h1v2h2v1H6V12H4V4h2V2z"
              fill="#FFE066"
            />
            <rect x="11" y="4" width="1" height="1" fill="#FFF3BF" />
            <rect x="12" y="7" width="1" height="1" fill="#FFF3BF" />
          </>
        );
      case 'water':
        return (
          <>
            <path
              d="M7 2h2v2h1v2h2v4h-1v2H9v1H7v-1H5v-2H4V6h2V4h1V2z"
              fill="#339AF0"
            />
            <rect x="6" y="7" width="1" height="3" fill="#A5D8FF" />
          </>
        );
      case 'book':
        return (
          <>
            <rect x="2" y="3" width="12" height="10" fill="#1864AB" />
            <rect x="3" y="4" width="4" height="8" fill="#F8F9FA" />
            <rect x="9" y="4" width="4" height="8" fill="#E9ECEF" />
            <rect x="7" y="3" width="2" height="10" fill="#0B3D6B" />
            <rect x="4" y="6" width="2" height="1" fill="#868E96" />
            <rect x="10" y="6" width="2" height="1" fill="#868E96" />
          </>
        );
      case 'heart':
        return (
          <>
            <rect x="3" y="4" width="4" height="3" fill="#E03131" />
            <rect x="9" y="4" width="4" height="3" fill="#E03131" />
            <rect x="2" y="5" width="12" height="4" fill="#E03131" />
            <rect x="4" y="9" width="8" height="2" fill="#E03131" />
            <rect x="6" y="11" width="4" height="2" fill="#E03131" />
            <rect x="7" y="13" width="2" height="1" fill="#E03131" />
            <rect x="4" y="5" width="2" height="1" fill="#FFA8A8" />
          </>
        );
      case 'terminal':
        return (
          <>
            <rect x="2" y="3" width="12" height="10" fill="#111111" />
            <rect x="2" y="3" width="12" height="1" fill="#808080" />
            <rect x="4" y="6" width="1" height="1" fill="#33FF66" />
            <rect x="5" y="7" width="1" height="1" fill="#33FF66" />
            <rect x="4" y="8" width="1" height="1" fill="#33FF66" />
            <rect x="7" y="9" width="4" height="1" fill="#33FF66" />
          </>
        );
      case 'clock':
        return (
          <>
            <rect x="4" y="2" width="8" height="12" fill="#495057" />
            <rect x="2" y="4" width="12" height="8" fill="#495057" />
            <rect x="4" y="4" width="8" height="8" fill="#FFFFFF" />
            <rect x="7" y="5" width="1" height="4" fill="#111111" />
            <rect x="8" y="8" width="3" height="1" fill="#E03131" />
          </>
        );
      case 'walk':
        return (
          <>
            <rect x="7" y="2" width="2" height="2" fill="#FFD8A8" />
            <rect x="6" y="4" width="3" height="4" fill="#1971C2" />
            <rect x="5" y="8" width="2" height="3" fill="#343A40" />
            <rect x="8" y="8" width="2" height="3" fill="#343A40" />
            <rect x="4" y="11" width="2" height="2" fill="#212529" />
            <rect x="9" y="11" width="2" height="2" fill="#212529" />
          </>
        );
      case 'leaf':
        return (
          <>
            <rect x="5" y="4" width="7" height="6" fill="#2B8A3E" />
            <rect x="4" y="6" width="6" height="5" fill="#40C057" />
            <rect x="3" y="11" width="2" height="2" fill="#5C4033" />
            <rect x="6" y="7" width="4" height="1" fill="#B2F2BB" />
          </>
        );
      case 'pill':
        return (
          <>
            <rect x="3" y="5" width="5" height="6" fill="#E03131" />
            <rect x="8" y="5" width="5" height="6" fill="#FFFFFF" />
            <rect x="3" y="5" width="10" height="1" fill="#404040" />
            <rect x="3" y="10" width="10" height="1" fill="#404040" />
          </>
        );
      case 'coffee':
        return (
          <>
            <rect x="3" y="6" width="8" height="7" fill="#FFFFFF" />
            <rect x="4" y="7" width="6" height="2" fill="#6F4E37" />
            <rect x="11" y="7" width="2" height="4" fill="#DEE2E6" />
            <rect x="5" y="3" width="1" height="2" fill="#ADB5BD" />
            <rect x="8" y="2" width="1" height="3" fill="#ADB5BD" />
          </>
        );
      case 'ban':
        return (
          <>
            <rect x="4" y="2" width="8" height="2" fill="#C92A2A" />
            <rect x="4" y="12" width="8" height="2" fill="#C92A2A" />
            <rect x="2" y="4" width="2" height="8" fill="#C92A2A" />
            <rect x="12" y="4" width="2" height="8" fill="#C92A2A" />
            <rect x="5" y="5" width="2" height="2" fill="#C92A2A" />
            <rect x="7" y="7" width="2" height="2" fill="#C92A2A" />
            <rect x="9" y="9" width="2" height="2" fill="#C92A2A" />
          </>
        );
      case 'star':
        return (
          <>
            <rect x="7" y="2" width="2" height="11" fill="#FCC419" />
            <rect x="2" y="6" width="12" height="2" fill="#FCC419" />
            <rect x="5" y="4" width="6" height="6" fill="#FCC419" />
            <rect x="4" y="10" width="2" height="3" fill="#FCC419" />
            <rect x="10" y="10" width="2" height="3" fill="#FCC419" />
          </>
        );
      case 'floppy':
        return (
          <>
            <rect x="2" y="2" width="12" height="12" fill="#1C7ED6" />
            <rect x="4" y="2" width="7" height="4" fill="#E9ECEF" />
            <rect x="8" y="3" width="2" height="2" fill="#495057" />
            <rect x="4" y="8" width="8" height="5" fill="#F8F9FA" />
            <rect x="5" y="10" width="6" height="1" fill="#ADB5BD" />
          </>
        );
      case 'key':
        return (
          <>
            <rect x="2" y="5" width="5" height="5" fill="#FCC419" />
            <rect x="3" y="6" width="3" height="3" fill="#404040" />
            <rect x="7" y="7" width="7" height="2" fill="#FCC419" />
            <rect x="11" y="9" width="1" height="2" fill="#FCC419" />
            <rect x="13" y="9" width="1" height="2" fill="#FCC419" />
          </>
        );
      case 'door':
        return (
          <>
            <rect x="4" y="2" width="8" height="12" fill="#8B5A2B" />
            <rect x="5" y="3" width="6" height="10" fill="#A06B3B" />
            <rect x="9" y="8" width="1" height="2" fill="#FFD43B" />
          </>
        );
      case 'computer':
        return (
          <>
            <rect x="2" y="2" width="12" height="8" fill="#868E96" />
            <rect x="3" y="3" width="10" height="6" fill="#008080" />
            <rect x="6" y="10" width="4" height="2" fill="#495057" />
            <rect x="4" y="12" width="8" height="2" fill="#ADB5BD" />
          </>
        );
      case 'sync':
        return (
          <>
            <rect x="4" y="3" width="8" height="2" fill="#2B8A3E" />
            <rect x="10" y="5" width="2" height="3" fill="#2B8A3E" />
            <rect x="4" y="11" width="8" height="2" fill="#1864AB" />
            <rect x="4" y="8" width="2" height="3" fill="#1864AB" />
          </>
        );
      case 'offline':
        return (
          <>
            <rect x="3" y="3" width="10" height="10" fill="#495057" />
            <rect x="4" y="4" width="8" height="8" fill="#CED4DA" />
            <rect x="5" y="5" width="2" height="2" fill="#C92A2A" />
            <rect x="7" y="7" width="2" height="2" fill="#C92A2A" />
            <rect x="9" y="9" width="2" height="2" fill="#C92A2A" />
          </>
        );
      case 'warning':
        return (
          <>
            <rect x="7" y="2" width="2" height="2" fill="#FCC419" />
            <rect x="5" y="4" width="6" height="3" fill="#FCC419" />
            <rect x="3" y="7" width="10" height="3" fill="#FCC419" />
            <rect x="2" y="10" width="12" height="3" fill="#FCC419" />
            <rect x="7" y="5" width="2" height="4" fill="#111111" />
            <rect x="7" y="10" width="2" height="2" fill="#111111" />
          </>
        );
      case 'info':
        return (
          <>
            <rect x="3" y="2" width="10" height="12" fill="#1971C2" />
            <rect x="7" y="4" width="2" height="2" fill="#FFFFFF" />
            <rect x="7" y="7" width="2" height="5" fill="#FFFFFF" />
          </>
        );
      case 'check':
        return (
          <>
            <rect x="11" y="4" width="2" height="2" fill="#2B8A3E" />
            <rect x="9" y="6" width="2" height="2" fill="#2B8A3E" />
            <rect x="7" y="8" width="2" height="2" fill="#2B8A3E" />
            <rect x="5" y="10" width="2" height="2" fill="#2B8A3E" />
            <rect x="3" y="8" width="2" height="2" fill="#2B8A3E" />
          </>
        );
      case 'trophy':
        return (
          <>
            <rect x="4" y="2" width="8" height="6" fill="#FCC419" />
            <rect x="2" y="3" width="2" height="3" fill="#F59F00" />
            <rect x="12" y="3" width="2" height="3" fill="#F59F00" />
            <rect x="6" y="8" width="4" height="3" fill="#F59F00" />
            <rect x="4" y="11" width="8" height="2" fill="#495057" />
          </>
        );
      case 'calendar':
        return (
          <>
            <rect x="2" y="3" width="12" height="11" fill="#FFFFFF" />
            <rect x="2" y="3" width="12" height="3" fill="#C92A2A" />
            <rect x="4" y="8" width="2" height="2" fill="#495057" />
            <rect x="7" y="8" width="2" height="2" fill="#495057" />
            <rect x="10" y="8" width="2" height="2" fill="#1971C2" />
            <rect x="4" y="11" width="2" height="2" fill="#495057" />
          </>
        );
      case 'chart':
        return (
          <>
            <rect x="2" y="2" width="12" height="12" fill="#0A0F0A" />
            <rect x="4" y="9" width="2" height="3" fill="#33FF66" />
            <rect x="7" y="6" width="2" height="6" fill="#33FF66" />
            <rect x="10" y="4" width="2" height="8" fill="#33FF66" />
          </>
        );
      case 'settings':
        return (
          <>
            <rect x="6" y="2" width="4" height="12" fill="#868E96" />
            <rect x="2" y="6" width="12" height="4" fill="#868E96" />
            <rect x="4" y="4" width="8" height="8" fill="#ADB5BD" />
            <rect x="6" y="6" width="4" height="4" fill="#495057" />
          </>
        );
      case 'plus':
        return (
          <>
            <rect x="7" y="3" width="2" height="10" fill="#111111" />
            <rect x="3" y="7" width="10" height="2" fill="#111111" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className={`pixelated ${className}`}
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      {renderGrid()}
    </svg>
  );
};

export const PIXEL_ICON_OPTIONS: { name: PixelIconName; label: string }[] = [
  { name: 'sun', label: 'Sun' },
  { name: 'moon', label: 'Moon' },
  { name: 'water', label: 'Water' },
  { name: 'book', label: 'Book' },
  { name: 'heart', label: 'Health' },
  { name: 'terminal', label: 'Code' },
  { name: 'clock', label: 'Timer' },
  { name: 'walk', label: 'Move' },
  { name: 'leaf', label: 'Calm' },
  { name: 'pill', label: 'Med' },
  { name: 'coffee', label: 'Focus' },
  { name: 'ban', label: 'Quit' },
  { name: 'star', label: 'Goal' },
  { name: 'floppy', label: 'Save' },
  { name: 'key', label: 'Key' },
  { name: 'door', label: 'Hallway' },
];
