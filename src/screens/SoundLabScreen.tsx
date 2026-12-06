import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { soundEngine, type SoundAuditItem } from '../lib/audio/SoundEngine';
import { SOUND_CATALOG, type SoundId } from '../lib/audio/recipes';
import { useSound } from '../lib/audio/useSound';
import { useHabitatStore } from '../store/useHabitatStore';

export const SoundLabScreen: React.FC = () => {
  const navigate = useNavigate();
  const { play, unlock, ready } = useSound();
  const theme = useHabitatStore((s) => s.settings.theme);
  const isAmber = theme === 'amber';

  const [selectedId, setSelectedId] = useState<SoundId>('habit_complete');
  const [variation, setVariation] = useState(0);
  const [pitch, setPitch] = useState(1.0);
  const [filterMult, setFilterMult] = useState(1.0);
  const [reverb, setReverb] = useState(0.35);
  const [gainDb, setGainDb] = useState(0);
  const [audit, setAudit] = useState<SoundAuditItem[]>([]);
  const [meter, setMeter] = useState({ peakDb: -96, rmsDb: -96 });

  const scopeRef = useRef<HTMLCanvasElement>(null);
  const specRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    void unlock().then(() => {
      setAudit(soundEngine.auditAllSounds());
    });
  }, [ready, unlock]);

  // Live phosphor-green oscilloscope + FFT spectrum analyzer
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const analyser = soundEngine.getAnalyser();
      const scope = scopeRef.current;
      const spec = specRef.current;

      if (analyser && scope && spec) {
        const timeData = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(timeData);

        let peak = 0;
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = Math.abs(timeData[i]);
          if (v > peak) peak = v;
          sumSq += timeData[i] * timeData[i];
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const peakDb = peak > 0.00001 ? Math.round(20 * Math.log10(peak)) : -96;
        const rmsDb = rms > 0.00001 ? Math.round(20 * Math.log10(rms)) : -96;
        setMeter((prev) =>
          prev.peakDb === peakDb && prev.rmsDb === rmsDb
            ? prev
            : { peakDb, rmsDb }
        );

        // Oscilloscope
        const sCtx = scope.getContext('2d');
        if (sCtx) {
          sCtx.fillStyle = isAmber ? '#FFA81A' : '#070D07';
          sCtx.fillRect(0, 0, scope.width, scope.height);
          sCtx.strokeStyle = isAmber ? '#5A3A00' : '#14381A';
          sCtx.beginPath();
          sCtx.moveTo(0, scope.height / 2);
          sCtx.lineTo(scope.width, scope.height / 2);
          sCtx.stroke();

          sCtx.strokeStyle = isAmber ? '#1A0F00' : '#33FF66';
          sCtx.lineWidth = 1.5;
          sCtx.beginPath();
          const step = scope.width / timeData.length;
          for (let i = 0; i < timeData.length; i++) {
            const y = (0.5 - timeData[i] * 0.45) * scope.height;
            if (i === 0) sCtx.moveTo(0, y);
            else sCtx.lineTo(i * step, y);
          }
          sCtx.stroke();
        }

        // Spectrum Analyzer
        const freqData = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(freqData);
        const fCtx = spec.getContext('2d');
        if (fCtx) {
          fCtx.fillStyle = isAmber ? '#FFA81A' : '#070D07';
          fCtx.fillRect(0, 0, spec.width, spec.height);
          const bars = 32;
          const barW = Math.floor(spec.width / bars);
          for (let b = 0; b < bars; b++) {
            const idx = Math.floor((b / bars) * (freqData.length * 0.45));
            const val = freqData[idx] / 255;
            const h = Math.max(2, Math.floor(val * (spec.height - 4)));
            fCtx.fillStyle = isAmber
              ? '#1A0F00'
              : val > 0.85
                ? '#FFD166'
                : '#33FF66';
            fCtx.fillRect(b * barW + 1, spec.height - h, barW - 2, h);
          }
        }
      }
      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [isAmber]);

  const triggerPreview = (id: SoundId, varIdx = variation) => {
    void unlock().then(() => {
      play(id, {
        variation: varIdx,
        pitchMultiplier: pitch,
        filterMultiplier: filterMult,
        reverbOverride: reverb,
        gainDbOffset: gainDb,
      });
    });
  };

  const selectedMeta = SOUND_CATALOG.find((s) => s.id === selectedId) ?? SOUND_CATALOG[0];
  const warnings = audit.filter(
    (a) => a.clips || a.exceedsTarget || a.missingVariation
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window
        title="Sound Lab — Audio Diagnostics"
        icon="terminal"
        headerRight={
          <RetroButton compact onClick={() => navigate('/settings')}>
            Settings
          </RetroButton>
        }
      >
        <div
          style={{
            background: isAmber ? 'transparent' : '#070D07',
            color: isAmber ? '#1A0F00' : '#33FF66',
            border: isAmber ? '2px solid #1A0F00' : '2px solid #1B6E32',
            padding: 10,
            fontFamily: 'var(--font-mono)',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: isAmber ? '#5A3A00' : '#8BFFA8', marginBottom: 4 }}>
                OSCILLOSCOPE
              </div>
              <canvas
                ref={scopeRef}
                width={260}
                height={76}
                style={{ width: '100%', height: 76, border: isAmber ? '1px solid #1A0F00' : '1px solid #1B6E32' }}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: isAmber ? '#5A3A00' : '#8BFFA8', marginBottom: 4 }}>
                SPECTRUM ANALYZER
              </div>
              <canvas
                ref={specRef}
                width={260}
                height={76}
                style={{ width: '100%', height: 76, border: isAmber ? '1px solid #1A0F00' : '1px solid #1B6E32' }}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              marginTop: 8,
              fontSize: 12,
            }}
          >
            <span>PEAK: {meter.peakDb} dBFS</span>
            <span>RMS: {meter.rmsDb} dBFS</span>
            <span>LIMITER: -1.0 dBTP</span>
            <span>BUFFERS: {ready ? 'READY' : 'RENDERING...'}</span>
          </div>
        </div>
      </Window>

      <Window title={`Live Patch — ${selectedMeta.label}`} icon="settings">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 10,
          }}
        >
          <label style={{ fontSize: 13 }}>
            <div>Pitch ({pitch.toFixed(2)}x)</div>
            <input
              type="range"
              min={0.6}
              max={1.5}
              step={0.02}
              value={pitch}
              onChange={(e) => setPitch(Number(e.target.value))}
              style={{ width: '100%', minHeight: 36 }}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            <div>Filter Cutoff ({filterMult.toFixed(2)}x)</div>
            <input
              type="range"
              min={0.3}
              max={1.6}
              step={0.05}
              value={filterMult}
              onChange={(e) => setFilterMult(Number(e.target.value))}
              style={{ width: '100%', minHeight: 36 }}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            <div>Reverb Send ({Math.round(reverb * 100)}%)</div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={reverb}
              onChange={(e) => setReverb(Number(e.target.value))}
              style={{ width: '100%', minHeight: 36 }}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            <div>Gain ({gainDb >= 0 ? `+${gainDb}` : gainDb} dB)</div>
            <input
              type="range"
              min={-12}
              max={6}
              step={1}
              value={gainDb}
              onChange={(e) => setGainDb(Number(e.target.value))}
              style={{ width: '100%', minHeight: 36 }}
            />
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {Array.from({ length: selectedMeta.variations }).map((_, idx) => (
            <RetroButton
              key={idx}
              compact
              variant={variation === idx ? 'primary' : 'default'}
              onClick={() => {
                setVariation(idx);
                triggerPreview(selectedId, idx);
              }}
            >
              Var #{idx + 1}
            </RetroButton>
          ))}
          <RetroButton
            variant="primary"
            onClick={() => triggerPreview(selectedId)}
          >
            ▶ Play Selected
          </RetroButton>
        </div>
      </Window>

      <Window
        title={`Automated Mix Audit (${warnings.length === 0 ? 'ALL PASS' : `${warnings.length} WARNINGS`})`}
        icon={warnings.length === 0 ? 'check' : 'warning'}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span className="mono-stat" style={{ fontSize: 12 }}>
            {audit.length} sounds checked against -12/-6 dBFS targets &amp; 4x HF variations
          </span>
          <RetroButton
            compact
            onClick={() => setAudit(soundEngine.auditAllSounds())}
          >
            Re-run Audit
          </RetroButton>
        </div>
        {warnings.length > 0 && (
          <div className="retro-sunken" style={{ color: 'var(--danger-red)', fontSize: 12 }}>
            {warnings.map((w) => (
              <div key={w.id}>
                {w.id}: {w.clips ? 'CLIPS ' : ''}
                {w.exceedsTarget ? `PEAK ${w.peakDbfs} > ${w.targetPeakDbfs} ` : ''}
                {w.missingVariation ? 'MISSING VARIATION' : ''}
              </div>
            ))}
          </div>
        )}
      </Window>

      <Window title={`Sound Catalog (${SOUND_CATALOG.length})`} icon="book">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))',
            gap: 6,
          }}
        >
          {SOUND_CATALOG.map((item) => (
            <div
              key={item.id}
              className="retro-sunken"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setVariation(0);
                  setReverb(item.reverbSend);
                  triggerPreview(item.id, 0);
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  textAlign: 'left',
                  cursor: 'pointer',
                  flex: 1,
                  minHeight: 44,
                  padding: '2px 4px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 12 }}>{item.label}</div>
                <div className="mono-stat" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {item.category.toUpperCase()} • {item.variations}v • {item.targetPeakDbfs}dB
                </div>
              </button>
              <RetroButton
                compact
                aria-label={`Play ${item.label}`}
                onClick={() => {
                  setSelectedId(item.id);
                  triggerPreview(item.id, 0);
                }}
              >
                ▶
              </RetroButton>
            </div>
          ))}
        </div>
      </Window>
    </div>
  );
};
