/**
 * Procedurally generates a stereo impulse response modeling a small, empty,
 * carpeted office room (~1.2s tail, 15ms pre-delay, dark low-passed decay).
 */
export function createOfficeReverbIR(
  sampleRate: number,
  durationSec = 1.2,
  preDelaySec = 0.015
): AudioBuffer {
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const preDelaySamples = Math.floor(sampleRate * preDelaySec);
  const buffer = new AudioBuffer({
    numberOfChannels: 2,
    length,
    sampleRate,
  });

  // Deterministic PRNG so the room character is consistent across sessions
  let seed = 0x517cc1b7;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lpState = 0;
    let lpState2 = 0;

    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      // Fast early decay + warm carpeted mid-tail
      const env = Math.pow(1 - t, 3.2) * (0.65 + 0.35 * Math.exp(-t * 9));
      const white = rand();

      // Two-pole dark low-pass darkening as the tail decays
      const cutoffAlpha = 0.28 * (1 - t * 0.72) + 0.04;
      lpState += cutoffAlpha * (white - lpState);
      lpState2 += cutoffAlpha * (lpState - lpState2);

      // Subtle early-reflection taps at 24ms, 41ms, 67ms
      let early = 0;
      if (i === preDelaySamples + Math.floor(sampleRate * 0.024)) early = 0.35;
      if (i === preDelaySamples + Math.floor(sampleRate * 0.041)) early = -0.22;
      if (i === preDelaySamples + Math.floor(sampleRate * 0.067)) early = 0.14;

      data[i] = (lpState2 * env + early) * 0.55;
    }
  }

  return buffer;
}
