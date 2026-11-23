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
  else setEngine(null);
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

/** A second of white noise, made once: the body of every knock, crunch and skid. */
let noiseBuffer: AudioBuffer | null = null;

type Noise = {
  /** Seconds from now. */
  at: number;
  dur: number;
  filter: BiquadFilterType;
  /** The filter's frequency in Hz, sliding to `to` when given. */
  from: number;
  to?: number;
  q?: number;
  gain?: number;
};

function noise(t: Noise): void {
  if (!ctx || !master) return;
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const start = ctx.currentTime + t.at;
  const end = start + t.dur;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = t.filter;
  filter.frequency.setValueAtTime(t.from, start);
  if (t.to) filter.frequency.exponentialRampToValueAtTime(t.to, end);
  filter.Q.value = t.q ?? 0.8;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(t.gain ?? 0.4, start + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(filter).connect(amp).connect(master);
  source.start(start);
  source.stop(end + 0.02);
}

/** When each kind of effect last played, so a pile-up is a few sounds and not a hundred. */
const lastPlayed: Record<string, number> = {};
function ready(kind: string, everyMs: number): boolean {
  if (!enabled) return false;
  const now = performance.now();
  if (now - (lastPlayed[kind] ?? -Infinity) < everyMs) return false;
  lastPlayed[kind] = now;
  unlockAudio();
  return !!ctx;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Something hit something: a thud, lower for a heavy piece and louder for a hard hit.
 * `strength` and `weight` run from 0 to 1.
 */
export function playKnock(strength: number, weight: number): void {
  if (!ready('knock', 70)) return;
  const s = clamp01(strength);
  const top = 170 - 90 * clamp01(weight);
  tone({ type: 'sine', at: 0, dur: 0.13, from: top, to: 45, gain: 0.2 + 0.4 * s });
  noise({ at: 0, dur: 0.09, filter: 'lowpass', from: 1000, to: 220, gain: 0.1 + 0.3 * s });
}

/** A piece broke: glass tinkles, wood cracks, cardboard crumples, and the bomb booms. */
export function playBreak(kind: 'glass' | 'wood' | 'card' | 'boom'): void {
  if (!ready(`break-${kind}`, 120)) return;
  if (kind === 'boom') {
    tone({ type: 'sine', at: 0, dur: 0.7, from: 95, to: 28, gain: 0.8 });
    noise({ at: 0, dur: 0.6, filter: 'lowpass', from: 700, to: 80, gain: 0.55 });
  } else if (kind === 'glass') {
    noise({ at: 0, dur: 0.28, filter: 'highpass', from: 3200, gain: 0.3 });
    tone({ type: 'sine', at: 0.02, dur: 0.09, from: 2700, gain: 0.18 });
    tone({ type: 'sine', at: 0.08, dur: 0.1, from: 3500, gain: 0.15 });
    tone({ type: 'sine', at: 0.15, dur: 0.14, from: 4200, gain: 0.12 });
  } else if (kind === 'wood') {
    noise({ at: 0, dur: 0.22, filter: 'bandpass', from: 950, to: 320, q: 1.4, gain: 0.4 });
    tone({ type: 'square', at: 0, dur: 0.08, from: 190, to: 90, band: 500, gain: 0.3 });
  } else {
    noise({ at: 0, dur: 0.2, filter: 'lowpass', from: 1300, to: 320, gain: 0.32 });
  }
}

/** A piece of cargo went out the back: a short falling whoop. Animals have yelps of their own. */
export function playOut(): void {
  if (!ready('out', 120)) return;
  tone({ type: 'sine', at: 0, dur: 0.26, from: 720, to: 240, gain: 0.2 });
}

/** A piece was put in the truck: a soft pop. */
export function playPlace(): void {
  if (!ready('place', 60)) return;
  tone({ type: 'sine', at: 0, dur: 0.07, from: 500, to: 780, gain: 0.18 });
  noise({ at: 0, dur: 0.03, filter: 'lowpass', from: 1600, gain: 0.08 });
}

/** Glue went on: a short squelch. */
export function playGlue(): void {
  if (!ready('glue', 100)) return;
  noise({ at: 0, dur: 0.2, filter: 'bandpass', from: 380, to: 950, q: 4, gain: 0.3 });
}

/** One more piece counted at the depot: a blip that climbs as the count goes on. */
export function playCount(step: number): void {
  if (!ready('count', 40)) return;
  tone({ type: 'triangle', at: 0, dur: 0.08, from: 620 * 2 ** (Math.min(step, 14) / 12), gain: 0.2 });
}

/** The result: a rising note for each star, or a sinking one for none. */
export function playStars(stars: number): void {
  if (!ready('stars', 500)) return;
  if (stars <= 0) {
    tone({ type: 'triangle', at: 0, dur: 0.45, from: 300, to: 190, gain: 0.3 });
    return;
  }
  [784, 988, 1175].slice(0, stars).forEach((pitch, i) => tone({ type: 'sine', at: i * 0.17, dur: 0.24, from: pitch, gain: 0.3 }));
}

/** The truck is at the depot: two beeps of the horn. */
export function playHorn(): void {
  if (!ready('horn', 500)) return;
  tone({ type: 'square', at: 0, dur: 0.15, from: 370, band: 900, gain: 0.25 });
  tone({ type: 'square', at: 0.21, dur: 0.22, from: 370, band: 900, gain: 0.25 });
}

/** The truck brakes hard for the red light: a short squeal. */
export function playBrake(): void {
  if (!ready('brake', 500)) return;
  noise({ at: 0, dur: 0.5, filter: 'bandpass', from: 2300, to: 1500, q: 7, gain: 0.12 });
}

/**
 * The engine: a low hum that rises with the truck's speed. `level` is the speed from 0 (standing,
 * idling) to 1 (cruising), or null to switch it off. It never starts the audio by itself: until
 * the player's first tap there is no engine sound either.
 */
let engine: { low: OscillatorNode; lower: OscillatorNode; filter: BiquadFilterNode; amp: GainNode } | null = null;

export function setEngine(level: number | null): void {
  if (level === null || !enabled || !ctx || !master) {
    if (!engine || !ctx) return;
    const stopAt = ctx.currentTime + 0.4;
    engine.amp.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    engine.low.stop(stopAt);
    engine.lower.stop(stopAt);
    engine = null;
    return;
  }
  if (!engine) {
    const low = ctx.createOscillator();
    low.type = 'sawtooth';
    const lower = ctx.createOscillator();
    lower.type = 'triangle';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const amp = ctx.createGain();
    amp.gain.value = 0.0001;
    low.connect(filter);
    lower.connect(filter);
    filter.connect(amp).connect(master);
    low.start();
    lower.start();
    engine = { low, lower, filter, amp };
  }
  const v = Math.max(0, Math.min(1.2, level));
  const now = ctx.currentTime;
  engine.low.frequency.setTargetAtTime(46 + 44 * v, now, 0.1);
  engine.lower.frequency.setTargetAtTime(23 + 22 * v, now, 0.1);
  engine.filter.frequency.setTargetAtTime(170 + 260 * v, now, 0.1);
  engine.amp.gain.setTargetAtTime(0.1 + 0.12 * v, now, 0.15);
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
    button.setAttribute('aria-checked', String(enabled));
    button.querySelector('path')?.setAttribute('d', enabled ? ICON_ON : ICON_OFF);
  };
  button.onclick = () => {
    setSound(!enabled);
    paint();
  };
  paint();
}
