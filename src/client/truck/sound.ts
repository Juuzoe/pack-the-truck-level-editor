/**
 * Small cartoon sound effects, synthesized with Web Audio so there are no files to load.
 * Browsers only allow audio after a tap or key press, so the context starts on the first one.
 */

const KEY = 'pack-the-truck:sound:v1';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = readSetting();

function readSetting(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSound(on: boolean): void {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Not remembered, but still applies for this visit.
  }
  if (on) unlockAudio();
}

/** Creates or resumes the audio context. Safe to call on every tap. */
export function unlockAudio(): void {
  if (!enabled || typeof AudioContext === 'undefined') return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
    master = null;
  }
}

type Tone = {
  type: OscillatorType;
  /** Seconds from now. */
  at: number;
  dur: number;
  from: number;
  /** Optional pitch to pass through at 40% of the way. */
  peak?: number;
  to?: number;
  /** Vibrato rate in Hz and depth in Hz. */
  vib?: number;
  depth?: number;
  /** Band-pass centre in Hz, for a nasal or throaty colour. */
  band?: number;
  gain?: number;
};

function tone(t: Tone): void {
  if (!ctx || !master) return;
  const start = ctx.currentTime + t.at;
  const end = start + t.dur;
  const level = t.gain ?? 0.5;
  const osc = ctx.createOscillator();
  osc.type = t.type;
  osc.frequency.setValueAtTime(t.from, start);
  if (t.peak) osc.frequency.exponentialRampToValueAtTime(t.peak, start + t.dur * 0.4);
  if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, end);
  if (t.vib) {
    const lfo = ctx.createOscillator();
    const width = ctx.createGain();
    lfo.frequency.value = t.vib;
    width.gain.value = t.depth ?? 10;
    lfo.connect(width).connect(osc.frequency);
    lfo.start(start);
    lfo.stop(end);
  }
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(level, start + 0.02);
  amp.gain.setValueAtTime(level, Math.max(start + 0.02, end - Math.min(0.08, t.dur * 0.3)));
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  let out: AudioNode = osc;
  if (t.band) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = t.band;
    filter.Q.value = 1.2;
    out.connect(filter);
    out = filter;
  }
  out.connect(amp).connect(master);
  osc.start(start);
  osc.stop(end + 0.02);
}

/** Each animal's own yelp. Returns how long it lasts, in seconds. */
const YELPS: Record<string, () => number> = {
  rabbit: () => {
    tone({ type: 'sine', at: 0, dur: 0.07, from: 1700, to: 2600, gain: 0.35 });
    tone({ type: 'sine', at: 0.09, dur: 0.08, from: 1900, to: 2900, gain: 0.35 });
    return 0.18;
  },
  penguin: () => {
    tone({ type: 'square', at: 0, dur: 0.16, from: 520, to: 430, band: 1100, gain: 0.45 });
    tone({ type: 'square', at: 0.2, dur: 0.2, from: 540, to: 400, band: 1100, gain: 0.45 });
    return 0.4;
  },
  sheep: () => {
    tone({ type: 'sawtooth', at: 0, dur: 0.5, from: 420, to: 360, vib: 9, depth: 30, band: 1000, gain: 0.5 });
    return 0.5;
  },
  tortoise: () => {
    tone({ type: 'triangle', at: 0, dur: 0.35, from: 700, to: 480, gain: 0.4 });
    return 0.35;
  },
  crocodile: () => {
    tone({ type: 'sawtooth', at: 0, dur: 0.45, from: 95, to: 70, vib: 22, depth: 25, band: 400, gain: 0.7 });
    return 0.45;
  },
  elephant: () => {
    tone({ type: 'sawtooth', at: 0, dur: 0.7, from: 260, peak: 540, to: 300, vib: 6, depth: 12, band: 1300, gain: 0.55 });
    return 0.7;
  },
  duck: () => {
    tone({ type: 'square', at: 0, dur: 0.14, from: 640, to: 420, band: 1300, gain: 0.45 });
    tone({ type: 'square', at: 0.18, dur: 0.16, from: 620, to: 400, band: 1300, gain: 0.45 });
    return 0.36;
  },
  duckling: () => {
    tone({ type: 'sine', at: 0, dur: 0.08, from: 2600, to: 3200, gain: 0.3 });
    tone({ type: 'sine', at: 0.11, dur: 0.08, from: 2700, to: 3300, gain: 0.3 });
    tone({ type: 'sine', at: 0.22, dur: 0.1, from: 2800, to: 3400, gain: 0.3 });
    return 0.34;
  },
  sloth: () => {
    // A slow, sleepy "huuuh?"
    tone({ type: 'triangle', at: 0, dur: 0.6, from: 260, peak: 340, to: 230, vib: 4, depth: 10, gain: 0.45 });
    return 0.6;
  },
  giraffe: () => {
    tone({ type: 'sine', at: 0, dur: 0.4, from: 200, to: 150, vib: 5, depth: 8, gain: 0.5 });
    return 0.4;
  },
  gorilla: () => {
    // A deep, offended "hoo-hoo".
    tone({ type: 'triangle', at: 0, dur: 0.18, from: 180, to: 150, gain: 0.55 });
    tone({ type: 'triangle', at: 0.22, dur: 0.22, from: 190, to: 140, gain: 0.55 });
    return 0.44;
  },
  goose: () => {
    // Two loud honks.
    tone({ type: 'sawtooth', at: 0, dur: 0.16, from: 620, to: 520, band: 1400, gain: 0.45 });
    tone({ type: 'sawtooth', at: 0.2, dur: 0.18, from: 640, to: 500, band: 1400, gain: 0.45 });
    return 0.38;
  },
  cat: () => {
    // A rising "mrrow?"
    tone({ type: 'sine', at: 0, dur: 0.35, from: 520, peak: 900, to: 640, vib: 6, depth: 20, gain: 0.4 });
    return 0.35;
  },
};

/**
 * An animal fell out of the truck: its yelp, then a falling slide whistle pitched by size,
 * so a rabbit squeals and an elephant groans.
 */
export function playFall(shape: string, heft: number): void {
  if (!enabled) return;
  unlockAudio();
  if (!ctx) return;
  const yelp = YELPS[shape]?.() ?? 0;
  const top = 1500 - 1000 * heft;
  tone({ type: 'sine', at: yelp + 0.02, dur: 0.85, from: top, to: top * 0.3, vib: 7, depth: top * 0.03, gain: 0.3 });
}

/** A bright two-note chime: pieces handed over at a stop on the way. */
export function playChime(): void {
  if (!enabled) return;
  unlockAudio();
  if (!ctx) return;
  tone({ type: 'sine', at: 0, dur: 0.18, from: 880, gain: 0.35 });
  tone({ type: 'sine', at: 0.16, dur: 0.32, from: 1320, gain: 0.3 });
}

/** A short, low grumble: the sloth has been woken up. */
export function playGrumble(): void {
  if (!enabled) return;
  unlockAudio();
  if (!ctx) return;
  tone({ type: 'sawtooth', at: 0, dur: 0.35, from: 150, to: 110, vib: 14, depth: 18, band: 500, gain: 0.5 });
  tone({ type: 'sawtooth', at: 0.4, dur: 0.25, from: 130, to: 95, vib: 14, depth: 18, band: 500, gain: 0.45 });
}

const ICON_ON ='M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12';
const ICON_OFF = 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6';

/** Wires the header's sound toggle and starts audio on the first tap or key press. */
export function bindSound(button: HTMLElement | null): void {
  window.addEventListener('pointerdown', unlockAudio, { capture: true });
  window.addEventListener('keydown', unlockAudio, { capture: true });
  if (!button) return;
  const paint = () => {
    button.setAttribute('aria-pressed', String(enabled));
    button.querySelector('path')?.setAttribute('d', enabled ? ICON_ON : ICON_OFF);
  };
  button.onclick = () => {
    setSound(!enabled);
    paint();
  };
  paint();
}
