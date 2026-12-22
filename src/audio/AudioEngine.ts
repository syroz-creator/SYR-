import { appleMobile, requestPlaybackSession } from './appleMobile';
import { EQ_FREQUENCIES, type EqualizerBands } from '../types/music';

type AudioOutputContext = AudioContext & { setSinkId?: (deviceId: string) => Promise<void> };

interface Deck {
  audio: HTMLAudioElement;
  gain: GainNode | null;
  source: MediaElementAudioSourceNode | null;
  objectUrl: string | null;
}

export interface AudioEngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onTrackEnded: () => void;
  onCrossfadeTrigger: () => void;
  onPlayStateChange: (playing: boolean) => void;
  onError: (msg: string) => void;
}

/**
 * Dual-deck Web Audio playback engine supporting:
 * - Real-time 10-band BiquadFilter equalizer
 * - True dual-deck linear/equal-power crossfade
 * - AnalyserNode frequency spectrum data
 * - MediaSession hardware key support
 */
export class AudioEngine {
  private ctx: AudioOutputContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private deckA: Deck;
  private deckB: Deck;
  private activeDeckKey: 'A' | 'B' = 'A';
  private transition = 0;
  private crossfadeSeconds = appleMobile ? 0 : 3;
  private crossfadeFiredForCurrentTrack = false;
  private isCrossfading = false;
  private volume = 0.85;
  private muted = false;
  private callbacks: AudioEngineCallbacks;
  private spectrumData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(32));

  constructor(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
    this.deckA = this.createDeck('A');
    this.deckB = this.createDeck('B');
  }

  private createDeck(key: 'A' | 'B'): Deck {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';

    audio.addEventListener('timeupdate', () => {
      if (this.activeDeckKey !== key) return;
      const cur = audio.currentTime || 0;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.callbacks.onTimeUpdate(cur, dur);

      if (
        !audio.paused &&
        this.crossfadeSeconds > 0 &&
        dur > this.crossfadeSeconds + 1.5 &&
        !this.crossfadeFiredForCurrentTrack &&
        dur - cur <= this.crossfadeSeconds
      ) {
        this.crossfadeFiredForCurrentTrack = true;
        this.callbacks.onCrossfadeTrigger();
      }
    });

    audio.addEventListener('ended', () => {
      if (this.activeDeckKey !== key) return;
      if (!this.crossfadeFiredForCurrentTrack) {
        this.callbacks.onTrackEnded();
      }
    });

    audio.addEventListener('play', () => {
      if (this.activeDeckKey === key) this.callbacks.onPlayStateChange(true);
    });

    audio.addEventListener('pause', () => {
      if (this.activeDeckKey === key && !this.isCrossfading) {
        this.callbacks.onPlayStateChange(false);
      }
    });

    audio.addEventListener('error', () => {
      if (this.activeDeckKey === key && audio.src) {
        this.callbacks.onError('Unable to decode this audio file in the browser.');
      }
    });

    return { audio, gain: null, source: null, objectUrl: null };
  }

  private ensureAudioGraph() {
    // Keep iOS audio on the media element when the screen locks.
    if (appleMobile || this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : this.volume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;

      const filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.2;
        filter.gain.value = 0;
        return filter;
      });

      // Chain: deckGain -> filters[0..9] -> masterGain -> analyser -> destination
      for (let i = 0; i < filters.length - 1; i++) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      const connectDeck = (deck: Deck, initialGain: number) => {
        const gain = ctx.createGain();
        gain.gain.value = initialGain;
        const source = ctx.createMediaElementSource(deck.audio);
        source.connect(gain);
        gain.connect(filters[0]);
        deck.gain = gain;
        deck.source = source;
      };

      connectDeck(this.deckA, 1);
      connectDeck(this.deckB, 0);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.analyser = analyser;
      this.filters = filters;
      this.spectrumData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    } catch {
      // Fallback to native HTMLAudioElement volume if WebAudio fails
    }
  }

  private getActiveDeck(): Deck {
    return this.activeDeckKey === 'A' ? this.deckA : this.deckB;
  }

  private getInactiveDeck(): Deck {
    return this.activeDeckKey === 'A' ? this.deckB : this.deckA;
  }

  public preparePlayback(): void {
    requestPlaybackSession();
    this.ensureAudioGraph();
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  public async loadAndPlayBlob(blob: Blob, useCrossfade = false, position = 0): Promise<void> {
    requestPlaybackSession();
    this.ensureAudioGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }

    const transition = ++this.transition;
    const nextUrl = URL.createObjectURL(blob);
    this.crossfadeFiredForCurrentTrack = false;

    const outgoing = this.getActiveDeck();
    const shouldCrossfade =
      useCrossfade &&
      this.crossfadeSeconds > 0 &&
      !outgoing.audio.paused &&
      outgoing.audio.src.length > 0 &&
      this.ctx !== null &&
      outgoing.gain !== null;

    if (shouldCrossfade && this.ctx) {
      const incoming = this.getInactiveDeck();
      if (incoming.objectUrl) URL.revokeObjectURL(incoming.objectUrl);
      incoming.objectUrl = nextUrl;
      incoming.audio.src = nextUrl;
      incoming.audio.currentTime = 0;

      this.isCrossfading = true;
      this.activeDeckKey = this.activeDeckKey === 'A' ? 'B' : 'A';

      const now = this.ctx.currentTime;
      const fadeDur = Math.min(this.crossfadeSeconds, 8);

      if (incoming.gain && outgoing.gain) {
        incoming.gain.gain.cancelScheduledValues(now);
        incoming.gain.gain.setValueAtTime(0.001, now);
        incoming.gain.gain.linearRampToValueAtTime(1, now + fadeDur);

        outgoing.gain.gain.cancelScheduledValues(now);
        outgoing.gain.gain.setValueAtTime(outgoing.gain.gain.value, now);
        outgoing.gain.gain.linearRampToValueAtTime(0, now + fadeDur);
      }

      await incoming.audio.play();
      window.setTimeout(() => {
        if (transition !== this.transition) return;
        outgoing.audio.pause();
        outgoing.audio.currentTime = 0;
        this.isCrossfading = false;
      }, fadeDur * 1000 + 80);
      return;
    }

    this.isCrossfading = false;
    // Immediate switch on active deck
    this.getInactiveDeck().audio.pause();
    if (outgoing.objectUrl) URL.revokeObjectURL(outgoing.objectUrl);
    outgoing.objectUrl = nextUrl;
    outgoing.audio.src = nextUrl;
    outgoing.audio.currentTime = position;
    outgoing.audio.volume = this.ctx ? 1 : this.muted ? 0 : this.volume;

    if (this.ctx && outgoing.gain) {
      const now = this.ctx.currentTime;
      outgoing.gain.gain.cancelScheduledValues(now);
      outgoing.gain.gain.setValueAtTime(1, now);
      if (this.getInactiveDeck().gain) {
        this.getInactiveDeck().gain!.gain.setValueAtTime(0, now);
      }
    }

    await outgoing.audio.play();
  }

  public async play(): Promise<void> {
    requestPlaybackSession();
    this.ensureAudioGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    const deck = this.getActiveDeck();
    if (deck.audio.src) {
      await deck.audio.play();
    }
  }

  public pause(): void {
    ++this.transition;
    this.isCrossfading = false;
    this.deckA.audio.pause();
    this.deckB.audio.pause();
  }

  public seek(seconds: number): void {
    const deck = this.getActiveDeck();
    if (Number.isFinite(seconds) && deck.audio.src) {
      const max = Number.isFinite(deck.audio.duration) ? deck.audio.duration : seconds;
      deck.audio.currentTime = Math.max(0, Math.min(seconds, max));
    }
  }

  public static supportsOutputSelection(): boolean {
    const prototype: AudioOutputContext | undefined = window.AudioContext?.prototype;
    return typeof prototype?.setSinkId === 'function';
  }

  public async setOutputDevice(deviceId: string): Promise<void> {
    this.ensureAudioGraph();
    if (!this.ctx?.setSinkId) throw new Error('Audio output selection is unavailable.');
    await this.ctx.setSinkId(deviceId);
  }

  public setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    const effective = muted ? 0 : this.volume;

    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.02);
    } else {
      this.deckA.audio.muted = this.deckB.audio.muted = muted;
      this.deckA.audio.volume = effective;
      this.deckB.audio.volume = effective;
    }
  }

  public setCrossfadeSeconds(seconds: number): void {
    this.crossfadeSeconds = appleMobile ? 0 : Math.max(0, Math.min(12, seconds));
  }

  public setEqualizerBands(bands: EqualizerBands): void {
    if (this.filters.length !== 10 || !this.ctx) return;
    bands.forEach((gainDb, idx) => {
      const clamped = Math.max(-12, Math.min(12, gainDb));
      this.filters[idx].gain.setTargetAtTime(clamped, this.ctx!.currentTime, 0.03);
    });
  }

  public getSpectrumBars(barCount = 24): number[] {
    if (!this.analyser) {
      return new Array(barCount).fill(0);
    }
    this.analyser.getByteFrequencyData(this.spectrumData);
    const out: number[] = [];
    for (let i = 0; i < barCount; i++) {
      const bin = Math.min(
        this.spectrumData.length - 1,
        Math.floor((i / barCount) * this.spectrumData.length),
      );
      out.push(this.spectrumData[bin] / 255);
    }
    return out;
  }

  public destroy(): void {
    this.pause();
    if (this.deckA.objectUrl) URL.revokeObjectURL(this.deckA.objectUrl);
    if (this.deckB.objectUrl) URL.revokeObjectURL(this.deckB.objectUrl);
    this.ctx?.close().catch(() => {});
  }
}
