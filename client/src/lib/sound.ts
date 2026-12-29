import { useEffect, useState } from 'react';

const MUTE_STORAGE_KEY = 'siuuugames_muted';

type AudioContextCtor = typeof AudioContext;

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unlockRegistered = false;
let mutedState = readStoredMute();
const muteListeners = new Set<(muted: boolean) => void>();

function readStoredMute(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

function ensureUnlockedContext(): AudioContext | null {
  if (mutedState) return null;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }

  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {
      // Ignore autoplay restriction until first pointer/key gesture
    });
  }

  if (audioCtx.state !== 'running') {
    return null;
  }

  return audioCtx;
}

function unlockAudio(): void {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  try {
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
  } catch {
    // Ignore unsupported browsers
  }
}

export function initAudioUnlock(): void {
  if (unlockRegistered || typeof window === 'undefined') return;
  unlockRegistered = true;

  const handleGesture = () => {
    unlockAudio();
    if (audioCtx && audioCtx.state === 'running') {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    }
  };

  window.addEventListener('pointerdown', handleGesture, { passive: true });
  window.addEventListener('keydown', handleGesture, { passive: true });
}

if (typeof window !== 'undefined') {
  initAudioUnlock();
}

export function isMuted(): boolean {
  return mutedState;
}

export function setMuted(muted: boolean): void {
  mutedState = muted;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
  if (!muted) {
    unlockAudio();
  }
  for (const listener of muteListeners) {
    listener(mutedState);
  }
}

export function toggleMuted(): boolean {
  setMuted(!mutedState);
  return mutedState;
}

export function useSoundMute(): [boolean, () => void] {
  const [muted, setLocalMuted] = useState(() => isMuted());

  useEffect(() => {
    const listener = (next: boolean) => setLocalMuted(next);
    muteListeners.add(listener);
    return () => {
      muteListeners.delete(listener);
    };
  }, []);

  return [muted, () => toggleMuted()];
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function playTone(
  ctx: AudioContext,
  opts: {
    type?: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    delay?: number;
    duration: number;
    gain: number;
    attack?: number;
  },
): void {
  const now = ctx.currentTime + (opts.delay ?? 0);
  const attack = opts.attack ?? 0.008;
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freqStart, now);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + opts.duration);
  }

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.linearRampToValueAtTime(opts.gain, now + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

/** Realistic layered playing-card flick + crisp felt-table slap */
export function playCard(): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const buf = getNoiseBuffer(ctx);
  const v = 0.93 + Math.random() * 0.14; // organic pitch/timbre micro-variation
  const slapTime = now + 0.022 + Math.random() * 0.008;

  // 1. Cardstock air-whoosh / slide off fingers
  const slideSrc = ctx.createBufferSource();
  slideSrc.buffer = buf;
  const slideHp = ctx.createBiquadFilter();
  slideHp.type = 'highpass';
  slideHp.frequency.setValueAtTime(1100, now);
  const slideBp = ctx.createBiquadFilter();
  slideBp.type = 'bandpass';
  slideBp.frequency.setValueAtTime(3400 * v, now);
  slideBp.frequency.exponentialRampToValueAtTime(1250 * v, now + 0.055);
  slideBp.Q.value = 1.1;
  const slideGain = ctx.createGain();
  slideGain.gain.setValueAtTime(0.0001, now);
  slideGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
  slideGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);

  slideSrc.connect(slideHp);
  slideHp.connect(slideBp);
  slideBp.connect(slideGain);
  slideGain.connect(ctx.destination);
  slideSrc.start(now, Math.random() * 0.25, 0.075);

  // 2. Crisp cardstock snap on impact
  const snapSrc = ctx.createBufferSource();
  snapSrc.buffer = buf;
  const snapHp = ctx.createBiquadFilter();
  snapHp.type = 'highpass';
  snapHp.frequency.setValueAtTime(1600, slapTime);
  const snapBp = ctx.createBiquadFilter();
  snapBp.type = 'bandpass';
  snapBp.frequency.setValueAtTime(2900 * v, slapTime);
  snapBp.frequency.exponentialRampToValueAtTime(1300 * v, slapTime + 0.028);
  snapBp.Q.value = 1.6;
  const snapGain = ctx.createGain();
  snapGain.gain.setValueAtTime(0.0001, slapTime);
  snapGain.gain.linearRampToValueAtTime(0.26, slapTime + 0.0018);
  snapGain.gain.exponentialRampToValueAtTime(0.0001, slapTime + 0.032);

  snapSrc.connect(snapHp);
  snapHp.connect(snapBp);
  snapBp.connect(snapGain);
  snapGain.connect(ctx.destination);
  snapSrc.start(slapTime, Math.random() * 0.25, 0.045);

  // 3. Warm damped felt-table thump
  const thumpTime = slapTime + 0.001;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160 * v, thumpTime);
  osc.frequency.exponentialRampToValueAtTime(56 * v, thumpTime + 0.045);
  const thumpLp = ctx.createBiquadFilter();
  thumpLp.type = 'lowpass';
  thumpLp.frequency.setValueAtTime(260, thumpTime);
  const thumpGain = ctx.createGain();
  thumpGain.gain.setValueAtTime(0.0001, thumpTime);
  thumpGain.gain.linearRampToValueAtTime(0.16, thumpTime + 0.003);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, thumpTime + 0.048);

  osc.connect(thumpLp);
  thumpLp.connect(thumpGain);
  thumpGain.connect(ctx.destination);
  osc.start(thumpTime);
  osc.stop(thumpTime + 0.06);

  // 4. Soft card-settle rustle on baize
  const settleTime = slapTime + 0.018;
  const settleSrc = ctx.createBufferSource();
  settleSrc.buffer = buf;
  const settleBp = ctx.createBiquadFilter();
  settleBp.type = 'bandpass';
  settleBp.frequency.setValueAtTime(1500 * v, settleTime);
  settleBp.Q.value = 0.9;
  const settleGain = ctx.createGain();
  settleGain.gain.setValueAtTime(0.0001, settleTime);
  settleGain.gain.linearRampToValueAtTime(0.035, settleTime + 0.006);
  settleGain.gain.exponentialRampToValueAtTime(0.0001, settleTime + 0.036);

  settleSrc.connect(settleBp);
  settleBp.connect(settleGain);
  settleGain.connect(ctx.destination);
  settleSrc.start(settleTime, Math.random() * 0.25, 0.05);
}

/** Clean wooden / casino-chip tap */
export function playBid(): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  playTone(ctx, {
    type: 'triangle',
    freqStart: 540,
    freqEnd: 320,
    duration: 0.055,
    gain: 0.09,
    attack: 0.003,
  });
  playTone(ctx, {
    type: 'sine',
    freqStart: 1420,
    freqEnd: 1180,
    duration: 0.028,
    gain: 0.035,
    attack: 0.002,
  });
}

/** Classy shimmering chime on trump reveal */
export function playTrumpReveal(): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  const notes = [659.25, 830.61, 987.77, 1318.51]; // E5, G#5, B5, E6
  notes.forEach((freq, idx) => {
    playTone(ctx, {
      type: idx % 2 === 0 ? 'sine' : 'triangle',
      freqStart: freq,
      delay: idx * 0.045,
      duration: 0.42,
      gain: 0.075 - idx * 0.008,
      attack: 0.01,
    });
  });
}

/** Upbeat 2-note gold chord for automatic Pair bonus */
export function playPairBonus(): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  // Chord 1: G5 + B5
  playTone(ctx, { type: 'triangle', freqStart: 783.99, delay: 0, duration: 0.24, gain: 0.075 });
  playTone(ctx, { type: 'sine', freqStart: 987.77, delay: 0, duration: 0.24, gain: 0.055 });
  // Chord 2: C6 + E6
  playTone(ctx, { type: 'triangle', freqStart: 1046.5, delay: 0.14, duration: 0.46, gain: 0.085 });
  playTone(ctx, { type: 'sine', freqStart: 1318.51, delay: 0.14, duration: 0.46, gain: 0.065 });
}

/** Warm soft pluck/chime on trick win */
export function playTrickWin(isMyTeam: boolean): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  if (isMyTeam) {
    playTone(ctx, { type: 'triangle', freqStart: 587.33, delay: 0, duration: 0.18, gain: 0.075 });
    playTone(ctx, { type: 'sine', freqStart: 880.0, delay: 0.08, duration: 0.28, gain: 0.08 });
  } else {
    playTone(ctx, { type: 'sine', freqStart: 523.25, delay: 0, duration: 0.16, gain: 0.05 });
    playTone(ctx, { type: 'sine', freqStart: 440.0, delay: 0.07, duration: 0.22, gain: 0.045 });
  }
}

/** Gentle notification ping when it becomes my turn */
export function playTurnChime(): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  playTone(ctx, { type: 'sine', freqStart: 880, duration: 0.26, gain: 0.065, attack: 0.01 });
  playTone(ctx, { type: 'sine', freqStart: 1760, duration: 0.16, gain: 0.02, attack: 0.01 });
}

/** Playful double-bell ding for gentle nudge */
export function playNudge(): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  playTone(ctx, { type: 'sine', freqStart: 1046.5, delay: 0, duration: 0.24, gain: 0.095 });
  playTone(ctx, { type: 'triangle', freqStart: 2093.0, delay: 0, duration: 0.12, gain: 0.025 });
  playTone(ctx, { type: 'sine', freqStart: 1318.51, delay: 0.12, duration: 0.3, gain: 0.095 });
  playTone(ctx, { type: 'triangle', freqStart: 2637.02, delay: 0.12, duration: 0.14, gain: 0.025 });
}

/** Short victory fanfare or soft low cadence on round/match end */
export function playRoundEnd(won: boolean): void {
  const ctx = ensureUnlockedContext();
  if (!ctx) return;

  if (won) {
    const fanfare = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    fanfare.forEach((freq, idx) => {
      playTone(ctx, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.085,
        duration: idx === fanfare.length - 1 ? 0.55 : 0.22,
        gain: 0.085,
      });
    });
  } else {
    const cadence = [493.88, 440.0, 392.0]; // B4 A4 G4
    cadence.forEach((freq, idx) => {
      playTone(ctx, {
        type: 'sine',
        freqStart: freq,
        delay: idx * 0.11,
        duration: idx === cadence.length - 1 ? 0.45 : 0.22,
        gain: 0.065,
      });
    });
  }
}
