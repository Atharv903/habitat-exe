import React, { useEffect, useMemo, useState } from 'react';
import { useHabitatStore } from '../../store/useHabitatStore';
import {
  generateBarrelMapDataUrl,
  getClampedScalePx,
} from '../../lib/optics/barrelMap';
import { runOpticsStartupBenchmark } from '../../lib/optics/benchmark';
import { detectLowPowerMode } from '../../lib/lightModel';

interface OpticsRootProps {
  children: React.ReactNode;
}

/**
 * Full-viewport layout & optics root.
 * Because CSS `filter` turns its host into the containing block for `position: fixed`,
 * all fixed UI (taskbar, softkeys, dialogs, toasts) lives inside OpticsRoot.
 */
export const OpticsRoot: React.FC<OpticsRootProps> = ({ children }) => {
  const { user, settings, opticsTier, setOpticsTier } = useHabitatStore();
  const [lowPower, setLowPower] = useState(false);
  const [viewportW, setViewportW] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 390
  );

  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    void detectLowPowerMode().then((isLow) => setLowPower(isLow));
  }, []);

  const lensWanted =
    Boolean(user) &&
    settings.featureFlags.opticsEngine &&
    !settings.cleanMode &&
    !settings.reduceMotion &&
    !(settings.performanceModeAuto && lowPower) &&
    settings.lensPreset !== 'off';

  useEffect(() => {
    if (!lensWanted) {
      setOpticsTier('tier1', null);
      return;
    }
    let active = true;
    void runOpticsStartupBenchmark().then((res) => {
      if (!active) return;
      setOpticsTier(
        res.tier,
        res.downgraded
          ? `Optics tuned to glass silhouette (${res.avgFrameMs}ms/frame)`
          : null
      );
    });
    return () => {
      active = false;
    };
  }, [lensWanted, setOpticsTier]);

  // Dynamic theme-color meta so Android system bars match black bezel when Lens or Amber is active
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    if (lensWanted || settings.theme === 'amber') {
      meta.setAttribute('content', '#050302');
    } else if (settings.theme === 'terminal') {
      meta.setAttribute('content', '#050805');
    } else if (settings.theme === 'fluorescent') {
      meta.setAttribute('content', '#5f6f7a');
    } else {
      meta.setAttribute('content', '#008080');
    }
  }, [lensWanted, settings.theme]);

  const mapUrl = useMemo(() => {
    if (!lensWanted || opticsTier !== 'tier2') return null;
    return generateBarrelMapDataUrl(settings.lensPreset);
  }, [lensWanted, opticsTier, settings.lensPreset]);

  const scalePx = lensWanted
    ? getClampedScalePx(settings.lensPreset, settings.lensStrength, viewportW)
    : 0;

  const useTier2Filter = Boolean(
    lensWanted && opticsTier === 'tier2' && mapUrl && scalePx > 0
  );

  const showGrainOverlay =
    Boolean(user) &&
    settings.grainEnabled &&
    !settings.cleanMode &&
    settings.atmosphereIntensity > 0;
  const lensStrengthFrac = lensWanted
    ? Number((Math.max(0, Math.min(100, settings.lensStrength)) / 100).toFixed(2))
    : 0;

  return (
    <div
      className={`optics-viewport ${lensWanted ? 'optics-lens-active' : ''}`}
      data-optics-tier={lensWanted ? opticsTier : 'off'}
      data-lens-preset={lensWanted ? settings.lensPreset : 'off'}
      style={{ '--lens-strength': String(lensStrengthFrac) } as React.CSSProperties}
    >
      {useTier2Filter && mapUrl && (
        <svg className="sr-only" aria-hidden="true" width="0" height="0">
          <defs>
            <filter
              id="pov120-barrel"
              x="-4%"
              y="-4%"
              width="108%"
              height="108%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={mapUrl}
                result="barrelMap"
                preserveAspectRatio="none"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="barrelMap"
                scale={scalePx}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}

      <div
        className={`optics-surface ${
          lensWanted ? 'optics-surface--barrel' : ''
        } ${opticsTier === 'tier3' && lensWanted ? 'optics-surface--tier3' : ''}`}
        style={useTier2Filter ? { filter: 'url(#pov120-barrel)' } : undefined}
      >
        {children}
      </div>

      {showGrainOverlay && (
        <div className="optics-grain-overlay" aria-hidden="true" />
      )}

      {lensWanted && (
        <>
          <div className="optics-bezel-mask" aria-hidden="true" />
          {settings.bloomEnabled && (
            <div className="optics-halation-overlay" aria-hidden="true" />
          )}
          <div className="optics-glass-reflection" aria-hidden="true" />
        </>
      )}
    </div>
  );
};
