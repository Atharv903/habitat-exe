import React, { useEffect, useState } from 'react';
import type { SyncState } from '../../types/habitat';

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface AmberStatusBarProps {
  syncState: SyncState;
  unreadCount: number;
  completionRatio: number; // 0..1 fallback when Battery API is unavailable
  timeFormat: '12h' | '24h';
  onOpenSync: () => void;
  onOpenMessages: () => void;
}

export const AmberStatusBar: React.FC<AmberStatusBarProps> = ({
  syncState,
  unreadCount,
  completionRatio,
  timeFormat,
  onOpenSync,
  onOpenMessages,
}) => {
  const [clockText, setClockText] = useState('');
  const [deviceBattery, setDeviceBattery] = useState<{
    level: number;
    charging: boolean;
  } | null>(null);

  useEffect(() => {
    const update = () => {
      setClockText(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: timeFormat === '12h',
        })
      );
    };
    update();
    const id = window.setInterval(update, 15000);
    return () => window.clearInterval(id);
  }, [timeFormat]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    if (typeof nav.getBattery !== 'function') return;

    let active = true;
    let batteryRef: BatteryManagerLike | null = null;
    const syncBattery = () => {
      if (!active || !batteryRef) return;
      setDeviceBattery({
        level: Math.max(0, Math.min(1, batteryRef.level)),
        charging: Boolean(batteryRef.charging),
      });
    };

    void nav
      .getBattery()
      .then((bat) => {
        if (!active) return;
        batteryRef = bat;
        syncBattery();
        bat.addEventListener('levelchange', syncBattery);
        bat.addEventListener('chargingchange', syncBattery);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (batteryRef) {
        batteryRef.removeEventListener('levelchange', syncBattery);
        batteryRef.removeEventListener('chargingchange', syncBattery);
      }
    };
  }, []);

  const signalBars =
    syncState === 'synced' ? 4 : syncState === 'syncing' ? 2 : 0;
  const effectiveRatio = deviceBattery ? deviceBattery.level : completionRatio;
  const batteryPct = Math.round(effectiveRatio * 100);
  const batterySegs = Math.max(
    effectiveRatio > 0.04 ? 1 : 0,
    Math.min(4, Math.round(effectiveRatio * 4))
  );
  const batteryLabel = deviceBattery
    ? `Device battery: ${batteryPct}%${deviceBattery.charging ? ' (charging)' : ''}`
    : `Today progress: ${batteryPct}%`;

  return (
    <header className="amber-status-bar" aria-label="Handset status bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {/* Signal Bars (4=synced, 2=syncing, 0+x=offline) */}
        <button
          type="button"
          className="amber-status-btn"
          onClick={onOpenSync}
          aria-label={`Sync signal: ${syncState}`}
          title={`Sync: ${syncState}`}
        >
          <svg
            width="18"
            height="14"
            viewBox="0 0 18 14"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <rect
              x="1"
              y="10"
              width="3"
              height="3"
              fill={signalBars >= 1 ? '#1A0F00' : 'none'}
              stroke="#1A0F00"
            />
            <rect
              x="5"
              y="7"
              width="3"
              height="6"
              fill={signalBars >= 2 ? '#1A0F00' : 'none'}
              stroke="#1A0F00"
            />
            <rect
              x="9"
              y="4"
              width="3"
              height="9"
              fill={signalBars >= 3 ? '#1A0F00' : 'none'}
              stroke="#1A0F00"
            />
            <rect
              x="13"
              y="1"
              width="3"
              height="12"
              fill={signalBars >= 4 ? '#1A0F00' : 'none'}
              stroke="#1A0F00"
            />
            {signalBars === 0 && (
              <>
                <rect x="2" y="2" width="2" height="2" fill="#1A0F00" />
                <rect x="6" y="2" width="2" height="2" fill="#1A0F00" />
                <rect x="4" y="4" width="2" height="2" fill="#1A0F00" />
                <rect x="2" y="6" width="2" height="2" fill="#1A0F00" />
                <rect x="6" y="6" width="2" height="2" fill="#1A0F00" />
              </>
            )}
          </svg>
        </button>

        {/* Unread System Messages Envelope */}
        <button
          type="button"
          className="amber-status-btn"
          onClick={onOpenMessages}
          aria-label={`Messages (${unreadCount} unread)`}
          title="Messages"
        >
          <svg
            width="16"
            height="12"
            viewBox="0 0 16 12"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <rect
              x="1"
              y="1"
              width="14"
              height="10"
              fill="none"
              stroke="#1A0F00"
              strokeWidth="2"
            />
            <path d="M2 2 L8 7 L14 2" fill="none" stroke="#1A0F00" strokeWidth="1.5" />
          </svg>
          {unreadCount > 0 && <span>{unreadCount}</span>}
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span>{clockText}</span>

        {/* Device battery (with fallback to today completion when Battery API unavailable) */}
        <div
          aria-label={batteryLabel}
          title={batteryLabel}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          {deviceBattery && (
            <span style={{ fontSize: 10, fontWeight: 700 }}>
              {deviceBattery.charging ? `+${batteryPct}%` : `${batteryPct}%`}
            </span>
          )}
          <svg
            width="24"
            height="12"
            viewBox="0 0 24 12"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <rect
              x="1"
              y="1"
              width="20"
              height="10"
              fill="none"
              stroke="#1A0F00"
              strokeWidth="2"
            />
            <rect x="21" y="4" width="2" height="4" fill="#1A0F00" />
            {[0, 1, 2, 3].map((i) =>
              i < batterySegs ? (
                <rect
                  key={i}
                  x={3 + i * 4}
                  y="3"
                  width="3"
                  height="6"
                  fill="#1A0F00"
                />
              ) : null
            )}
          </svg>
        </div>
      </div>
    </header>
  );
};
