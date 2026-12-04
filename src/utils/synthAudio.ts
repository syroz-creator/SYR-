/**
 * Synthesizes warm, musical polyphonic WAV blobs for the starter personal collection
 * so SYRØ plays real audio immediately out of the box without external streaming APIs.
 */

export interface SynthTrackProfile {
  chords: number[][]; // frequency arrays in Hz
  bpm: number;
  durationSec: number;
  warmth: number; // 0.3 to 1.0
  arpeggio: boolean;
}

export function createMusicalWavBlob(profile: SynthTrackProfile): Blob {
  const sampleRate = 22050;
  const numChannels = 1;
  const bitsPerSample = 16;
  const totalSamples = Math.floor(sampleRate * profile.durationSec);
  const dataSize = totalSamples * numChannels * (bitsPerSample / 8);
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF header
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const chordCount = profile.chords.length;
  const beatsPerChord = 4;
  const chordDurationSec = (60 / profile.bpm) * beatsPerChord;
  const stepSec = 60 / profile.bpm / 2; // eighth note

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / chordDurationSec) % chordCount;
    const chordLocalT = t % chordDurationSec;
    const chord = profile.chords[chordIdx];

    // Smooth crossfade envelope per chord
    const fadeIn = Math.min(1, chordLocalT / 0.35);
    const fadeOut = Math.min(1, (chordDurationSec - chordLocalT) / 0.4);
    const chordEnv = fadeIn * fadeOut;

    // Warm pad voices (fundamental + gentle 2nd harmonic)
    let sample = 0;
    for (let v = 0; v < chord.length; v++) {
      const freq = chord[v];
      const detune = 1 + (v % 2 === 0 ? 0.0025 : -0.0025);
      const voice =
        Math.sin(2 * Math.PI * freq * t) * 0.65 +
        Math.sin(2 * Math.PI * freq * detune * t) * 0.25 +
        Math.sin(2 * Math.PI * (freq * 2) * t) * 0.08 * profile.warmth;
      sample += (voice / chord.length) * 0.38 * chordEnv;
    }

    // Soft sub-bass pulse on root
    const bassFreq = chord[0] / 2;
    const beatT = t % (60 / profile.bpm);
    const bassEnv = Math.exp(-beatT * 2.8);
    sample += Math.sin(2 * Math.PI * bassFreq * t) * 0.22 * bassEnv;

    // Optional delicate Rhodes-like arpeggio bell
    if (profile.arpeggio) {
      const stepIdx = Math.floor(t / stepSec);
      const stepLocalT = t % stepSec;
      const noteFreq = chord[stepIdx % chord.length] * 2;
      const bellEnv = Math.exp(-stepLocalT * 6.5);
      sample +=
        (Math.sin(2 * Math.PI * noteFreq * t) +
          0.25 * Math.sin(2 * Math.PI * noteFreq * 2 * t)) *
        0.13 *
        bellEnv;
    }

    // Master fade-in and fade-out of the track
    const masterIn = Math.min(1, t / 0.5);
    const masterOut = Math.min(1, (profile.durationSec - t) / 0.8);
    const finalSample = Math.max(-0.95, Math.min(0.95, sample * masterIn * masterOut));

    view.setInt16(44 + i * 2, Math.round(finalSample * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function extractDominantColor(
  imageSrc: string | null,
  fallback = '#3B82F6',
): Promise<string> {
  if (!imageSrc || typeof document === 'undefined') return fallback;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;

        let bestR = 59;
        let bestG = 130;
        let bestB = 246;
        let bestScore = -1;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

          // Prefer vivid mid-tones rather than near-black or near-white pixels
          if (lum < 0.14 || lum > 0.88) continue;
          const score = sat * 2.2 + (1 - Math.abs(lum - 0.52));
          if (score > bestScore) {
            bestScore = score;
            bestR = r;
            bestG = g;
            bestB = b;
          }
        }

        const toHex = (v: number) => v.toString(16).padStart(2, '0');
        resolve(`#${toHex(bestR)}${toHex(bestG)}${toHex(bestB)}`);
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = imageSrc;
  });
}

export function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '30, 215, 96';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return '30, 215, 96';
  return `${r}, ${g}, ${b}`;
}

export function getContrastTextForHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#05140A';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0A0B0E' : '#FFFFFF';
}
