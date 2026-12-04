/**
 * Small cartoon sound effects, synthesized with Web Audio so there are no files to load.
 * Browsers only allow audio after a tap or key press, so the context starts on the first one.
 *
 * Every effect plays into one bus. The bus feeds a short room echo, so the knocks and chimes
 * sit in the same yard instead of sounding like a row of bare beeps. Everything then passes a
 * soft ceiling: a quiet sound goes through as it is, and a pile-up of twenty knocks is squeezed
 * under full level instead of crackling. The engine skips the room.
 */

const KEY = 'pack-the-truck:sound:v1';
/** The level of everything, after the ceiling. */
const MASTER = 0.35;
/** How many times a single full-level sound the ceiling takes in before it flattens out. */
const HEADROOM = 4;
/** How much of each effect also goes through the room. */
const ROOM = 0.14;

let ctx: AudioContext | null = null;
/** Where the effects go. */
let bus: GainNode | null = null;
/** Where the engine goes: no room on a steady hum. */
let dry: GainNode | null = null;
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

/** The echo of a small yard: half a second of noise that fades and dulls, different in each ear. */
function roomEcho(c: AudioContext): AudioBuffer {
  const length = Math.floor(c.sampleRate * 0.5);
  const buffer = c.createBuffer(2, length, c.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      low += (Math.random() * 2 - 1 - low) * (0.55 - 0.4 * t);
      data[i] = low * (1 - t) ** 2.4;
    }
  }
  return buffer;
}

/** Creates or resumes the audio context. Safe to call on every tap. */
export function unlockAudio(): void {
  if (!enabled || typeof AudioContext === 'undefined') return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      // The ceiling bends the signal along a tanh curve. It acts at once, so the click of a
      // knock keeps its edge, which a compressor took off.
      const ceiling = ctx.createWaveShaper();
      const curve = new Float32Array(2049);
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * HEADROOM);
      ceiling.curve = curve;
      ceiling.oversample = '2x';
      const into = ctx.createGain();
      into.gain.value = 1 / HEADROOM;
      const out = ctx.createGain();
      out.gain.value = MASTER;
      into.connect(ceiling).connect(out).connect(ctx.destination);
      dry = ctx.createGain();
      dry.connect(into);
      bus = ctx.createGain();
      bus.connect(into);
      const room = ctx.createConvolver();
      room.buffer = roomEcho(ctx);
      const wet = ctx.createGain();
      wet.gain.value = ROOM;
      bus.connect(room).connect(wet).connect(into);
    }
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
  } catch {
    ctx = null;
    bus = null;
    dry = null;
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
  /** Struck, not held: full at once, then dying away over the whole length, like a bell. */
  ring?: boolean;
};

function tone(t: Tone): void {
  if (!ctx || !bus) return;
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
  if (t.ring) {
    // Up in three thousandths of a second, then falling by the same share every moment, as a
    // struck thing does. The last hundredth takes what is left down to nothing.
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(level, start + 0.003);
    amp.gain.setTargetAtTime(0, start + 0.003, t.dur / 4.5);
    amp.gain.setValueAtTime(level * 0.012, end - 0.01);
    amp.gain.linearRampToValueAtTime(0, end);
  } else {
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(level, start + 0.02);
    amp.gain.setValueAtTime(level, Math.max(start + 0.02, end - Math.min(0.08, t.dur * 0.3)));
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
  }
  let out: AudioNode = osc;
  if (t.band) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = t.band;
    filter.Q.value = 1.2;
    out.connect(filter);
    out = filter;
  }
  out.connect(amp).connect(bus);
  osc.start(start);
  osc.stop(end + 0.02);
}

/** A struck bell: the note and two quieter overtones, each dying faster than the one below. */
function bell(at: number, pitch: number, dur: number, gain: number): void {
  tone({ type: 'sine', at, dur, from: pitch, gain, ring: true });
  tone({ type: 'sine', at, dur: dur * 0.6, from: pitch * 2, gain: gain * 0.3, ring: true });
  tone({ type: 'sine', at, dur: dur * 0.35, from: pitch * 3.01, gain: gain * 0.12, ring: true });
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
  if (!ctx || !bus) return;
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
  source.connect(filter).connect(amp).connect(bus);
  // A different stretch of the noise each time, so two crunches in a row are not the same crunch.
  source.start(start, Math.random() * 0.9);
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
/** A little off the written pitch, up or down, so a repeated effect never sounds stamped out. */
const about = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** What a piece sounds like when it is hit: cardboard, something soft, wood, metal, glass or stone. */
export type Voice = 'card' | 'soft' | 'wood' | 'metal' | 'glass' | 'stone';

/**
 * Something hit something: a thud, lower for a heavy piece and louder for a hard hit, with the
 * colour of what was hit. `strength` and `weight` run from 0 to 1.
 */
export function playKnock(strength: number, weight: number, voice: Voice = 'card'): void {
  if (!ready('knock', 70)) return;
  const s = clamp01(strength);
  const w = clamp01(weight);
  const off = about(0.08);
  const level = 0.18 + 0.4 * s;
  const low = (170 - 90 * w) * off;
  if (voice === 'soft') {
    // Leather, cloth and rubber: a muffled whump with no edge to it.
    tone({ type: 'sine', at: 0, dur: 0.14, from: low * 0.8, to: 40, gain: level * 0.8 });
    noise({ at: 0, dur: 0.11, filter: 'lowpass', from: 420, to: 150, gain: level * 0.55 });
  } else if (voice === 'wood') {
    // A hollow knock.
    tone({ type: 'sine', at: 0, dur: 0.12, from: low, to: 48, gain: level });
    tone({ type: 'triangle', at: 0, dur: 0.08, from: (520 - 170 * w) * off, to: (360 - 120 * w) * off, gain: level * 0.5, ring: true });
    noise({ at: 0, dur: 0.035, filter: 'bandpass', from: 1700, q: 1.2, gain: level * 0.5 });
  } else if (voice === 'metal') {
    // A clang that rings on, longer the harder the blow.
    const note = (430 - 150 * w) * off;
    const long = 0.5 + 0.7 * s;
    tone({ type: 'sine', at: 0, dur: 0.1, from: low, to: 50, gain: level * 0.8 });
    tone({ type: 'sine', at: 0, dur: 0.42 * long, from: note, gain: level * 0.42, ring: true });
    tone({ type: 'sine', at: 0, dur: 0.3 * long, from: note * 2.76, gain: level * 0.26, ring: true });
    tone({ type: 'sine', at: 0, dur: 0.2 * long, from: note * 5.4, gain: level * 0.14, ring: true });
    noise({ at: 0, dur: 0.03, filter: 'highpass', from: 3000, gain: level * 0.35 });
  } else if (voice === 'glass') {
    // A clink.
    tone({ type: 'sine', at: 0, dur: 0.09, from: low * 1.2, to: 60, gain: level * 0.5 });
    tone({ type: 'sine', at: 0, dur: 0.17, from: (2150 - 600 * w) * off, gain: level * 0.4, ring: true });
    tone({ type: 'sine', at: 0.004, dur: 0.11, from: (3400 - 800 * w) * off, gain: level * 0.2, ring: true });
  } else if (voice === 'stone') {
    // A heavy clack with grit in it.
    tone({ type: 'sine', at: 0, dur: 0.17, from: low * 0.75, to: 36, gain: Math.min(0.75, level * 1.15) });
    noise({ at: 0, dur: 0.07, filter: 'bandpass', from: 950, to: 480, q: 0.9, gain: level * 0.7 });
  } else {
    // Cardboard: a dull thud with a papery slap.
    tone({ type: 'sine', at: 0, dur: 0.13, from: low, to: 45, gain: level });
    noise({ at: 0, dur: 0.09, filter: 'lowpass', from: 1000 * off, to: 220, gain: level * 0.6 });
  }
}

/** A piece broke: glass tinkles, wood cracks, cardboard crumples, metal clangs, stone cracks, cloth rips, and the bomb booms. */
export function playBreak(kind: Voice | 'boom'): void {
  if (!ready(`break-${kind}`, 120)) return;
  if (kind === 'boom') {
    tone({ type: 'sine', at: 0, dur: 0.75, from: 100, to: 26, gain: 0.8 });
    tone({ type: 'triangle', at: 0, dur: 0.18, from: 220, to: 60, gain: 0.45 });
    noise({ at: 0, dur: 0.65, filter: 'lowpass', from: 900, to: 70, gain: 0.55 });
    // Bits coming down afterwards.
    for (let i = 0; i < 6; i++) noise({ at: 0.25 + i * 0.09 + Math.random() * 0.05, dur: 0.05, filter: 'bandpass', from: 500 + Math.random() * 1400, q: 1.5, gain: 0.12 });
  } else if (kind === 'glass') {
    noise({ at: 0, dur: 0.3, filter: 'highpass', from: 3200, gain: 0.3 });
    tone({ type: 'sine', at: 0, dur: 0.05, from: 900, to: 300, gain: 0.25 });
    // Shards landing one after another, each at its own pitch.
    for (let i = 0; i < 7; i++) {
      tone({ type: 'sine', at: 0.015 + i * 0.038 + Math.random() * 0.02, dur: 0.07 + Math.random() * 0.1, from: 2300 + Math.random() * 3600, gain: 0.17 - i * 0.015, ring: true });
    }
  } else if (kind === 'wood') {
    noise({ at: 0, dur: 0.22, filter: 'bandpass', from: 950, to: 320, q: 1.4, gain: 0.4 });
    tone({ type: 'square', at: 0, dur: 0.08, from: 190, to: 90, band: 500, gain: 0.3 });
    // The second snap, as the split runs on.
    noise({ at: 0.07, dur: 0.05, filter: 'bandpass', from: 2100, q: 2, gain: 0.26 });
    tone({ type: 'triangle', at: 0.07, dur: 0.06, from: 420, to: 180, gain: 0.2, ring: true });
  } else if (kind === 'metal') {
    const note = 300 * about(0.06);
    tone({ type: 'sine', at: 0, dur: 0.14, from: 150, to: 45, gain: 0.4 });
    tone({ type: 'sine', at: 0, dur: 0.9, from: note, gain: 0.22, ring: true });
    tone({ type: 'sine', at: 0, dur: 0.7, from: note * 2.76, gain: 0.14, ring: true });
    tone({ type: 'sine', at: 0, dur: 0.45, from: note * 5.4, gain: 0.08, ring: true });
    noise({ at: 0, dur: 0.12, filter: 'highpass', from: 2600, gain: 0.24 });
  } else if (kind === 'stone') {
    tone({ type: 'sine', at: 0, dur: 0.3, from: 120, to: 34, gain: 0.7 });
    noise({ at: 0, dur: 0.16, filter: 'bandpass', from: 1300, to: 380, q: 0.8, gain: 0.5 });
    // Rubble.
    for (let i = 0; i < 5; i++) noise({ at: 0.12 + i * 0.06 + Math.random() * 0.03, dur: 0.045, filter: 'bandpass', from: 380 + Math.random() * 700, q: 1.2, gain: 0.18 });
  } else if (kind === 'soft') {
    // A rip, and the thump of what was inside.
    noise({ at: 0, dur: 0.24, filter: 'bandpass', from: 700, to: 2600, q: 2.5, gain: 0.3 });
    tone({ type: 'sine', at: 0, dur: 0.14, from: 130, to: 50, gain: 0.35 });
  } else {
    // Cardboard caving in: a thud and three crumples.
    tone({ type: 'sine', at: 0, dur: 0.1, from: 150, to: 60, gain: 0.3 });
    noise({ at: 0, dur: 0.12, filter: 'lowpass', from: 1500, to: 400, gain: 0.32 });
    noise({ at: 0.07, dur: 0.08, filter: 'bandpass', from: 1900 * about(0.2), q: 0.9, gain: 0.2 });
    noise({ at: 0.14, dur: 0.1, filter: 'lowpass', from: 1100, to: 300, gain: 0.2 });
  }
}

/** A piece of cargo went out the back: a short falling whoop and the air it leaves. Animals have yelps of their own. */
export function playOut(): void {
  if (!ready('out', 120)) return;
  const off = about(0.07);
  tone({ type: 'sine', at: 0, dur: 0.28, from: 760 * off, to: 230 * off, gain: 0.2 });
  noise({ at: 0, dur: 0.24, filter: 'bandpass', from: 1900, to: 500, q: 1.4, gain: 0.1 });
}

/** A piece was put in the truck: a soft pop and a tap, lower for a heavy piece. `weight` runs from 0 to 1. */
export function playPlace(weight = 0.3): void {
  if (!ready('place', 60)) return;
  const pitch = (1.3 - 0.75 * clamp01(weight)) * about(0.05);
  tone({ type: 'sine', at: 0, dur: 0.07, from: 460 * pitch, to: 720 * pitch, gain: 0.14 });
  tone({ type: 'sine', at: 0, dur: 0.09, from: 150 * pitch, to: 70, gain: 0.1 });
  noise({ at: 0, dur: 0.03, filter: 'lowpass', from: 1600, gain: 0.08 });
}

/** A piece went back to the cargo list: the pop of putting it in, the other way round. */
export function playRemove(): void {
  if (!ready('remove', 60)) return;
  tone({ type: 'sine', at: 0, dur: 0.09, from: 700, to: 380, gain: 0.16 });
}

/** A piece turned one notch: the click of a ratchet. */
export function playTurn(): void {
  if (!ready('turn', 30)) return;
  noise({ at: 0, dur: 0.016, filter: 'highpass', from: 2400, gain: 0.12 });
  tone({ type: 'triangle', at: 0, dur: 0.04, from: 1250 * about(0.04), to: 900, gain: 0.08, ring: true });
}

/** A step of the packing was undone or redone: one quiet tick, down for undo and up for redo. */
export function playStep(back: boolean): void {
  if (!ready('step', 40)) return;
  tone({ type: 'sine', at: 0, dur: 0.07, from: back ? 640 : 520, to: back ? 500 : 660, gain: 0.17 });
}

/** That can't be done: the spot is taken, or the truck isn't loaded yet. Two short low notes. */
export function playRefuse(): void {
  if (!ready('refuse', 250)) return;
  tone({ type: 'triangle', at: 0, dur: 0.08, from: 196, gain: 0.26 });
  tone({ type: 'triangle', at: 0.1, dur: 0.11, from: 156, gain: 0.26 });
}

/** Auto-pack finished: four pieces going in, one after another. */
export function playPacked(): void {
  if (!ready('packed', 300)) return;
  [0, 3, 7, 12].forEach((step, i) => {
    const pitch = 2 ** (step / 12);
    tone({ type: 'sine', at: i * 0.055, dur: 0.07, from: 400 * pitch, to: 620 * pitch, gain: 0.15 });
    noise({ at: i * 0.055, dur: 0.025, filter: 'lowpass', from: 1500, gain: 0.06 });
  });
}

/** Glue went on: a short squelch. */
export function playGlue(): void {
  if (!ready('glue', 100)) return;
  noise({ at: 0, dur: 0.2, filter: 'bandpass', from: 380, to: 950, q: 4, gain: 0.3 });
  tone({ type: 'sine', at: 0.02, dur: 0.1, from: 210, to: 90, gain: 0.2 });
}

/** The notes the count climbs: a scale with no step that clashes, so any run of them is a tune. */
const CLIMB = [0, 2, 4, 7, 9];

/** One more piece counted at the depot: a plucked note that climbs as the count goes on. */
export function playCount(step: number): void {
  if (!ready('count', 40)) return;
  const n = Math.max(0, Math.min(step, 14));
  const semitones = 12 * Math.floor(n / CLIMB.length) + (CLIMB[n % CLIMB.length] ?? 0);
  const pitch = 523.25 * 2 ** (semitones / 12);
  tone({ type: 'triangle', at: 0, dur: 0.14, from: pitch, gain: 0.2, ring: true });
  tone({ type: 'sine', at: 0, dur: 0.09, from: pitch * 2, gain: 0.07, ring: true });
}

/** The result: a bell for each star, with a flourish over all three, or a sinking pair of notes for none. */
export function playStars(stars: number): void {
  if (!ready('stars', 500)) return;
  if (stars <= 0) {
    tone({ type: 'sawtooth', at: 0, dur: 0.3, from: 233, to: 220, vib: 5, depth: 4, band: 700, gain: 0.4 });
    tone({ type: 'sawtooth', at: 0.32, dur: 0.55, from: 196, to: 165, vib: 5, depth: 5, band: 600, gain: 0.4 });
    return;
  }
  const notes = [783.99, 987.77, 1174.66].slice(0, stars);
  notes.forEach((pitch, i) => bell(i * 0.17, pitch, 0.55, 0.26));
  if (stars >= 3) {
    // All three: the chord together an octave up, and a glitter over it.
    const after = 0.17 * 3;
    for (const pitch of notes) bell(after, pitch * 2, 0.8, 0.1);
    for (let i = 0; i < 5; i++) tone({ type: 'sine', at: after + 0.05 + i * 0.05, dur: 0.12, from: 3136 * 2 ** (i / 6), gain: 0.05, ring: true });
  }
}

/** A new paint or outfit was earned: four quick rising bells, `after` seconds from now. */
export function playUnlock(after = 0): void {
  if (!ready('unlock', 800)) return;
  [1046.5, 1318.51, 1567.98, 2093].forEach((pitch, i) => bell(after + i * 0.075, pitch, 0.4, 0.16));
}

/** The truck is at the depot: the brakes let their air go, then two beeps of a two-note horn. */
export function playHorn(): void {
  if (!ready('horn', 500)) return;
  noise({ at: 0, dur: 0.3, filter: 'highpass', from: 4200, to: 2200, gain: 0.1 });
  for (const [at, dur] of [[0.18, 0.15], [0.39, 0.24]] as const) {
    tone({ type: 'square', at, dur, from: 311, band: 900, gain: 0.17 });
    tone({ type: 'sawtooth', at, dur, from: 370, band: 1000, gain: 0.14 });
  }
}

/** The truck brakes hard for the red light: a squeal that sinks, then the hiss of the brakes. */
export function playBrake(): void {
  if (!ready('brake', 500)) return;
  noise({ at: 0, dur: 0.5, filter: 'bandpass', from: 2300, to: 1500, q: 7, gain: 0.5 });
  tone({ type: 'sine', at: 0, dur: 0.45, from: 1900, to: 1450, vib: 30, depth: 25, gain: 0.05 });
  noise({ at: 0.42, dur: 0.28, filter: 'highpass', from: 3800, to: 2400, gain: 0.1 });
}

/** The drive begins: the starter turns over twice and the engine catches. The hum comes from `setEngine`. */
export function playStart(): void {
  if (!ready('start', 800)) return;
  tone({ type: 'sawtooth', at: 0, dur: 0.16, from: 150, to: 190, vib: 26, depth: 30, band: 600, gain: 0.3 });
  tone({ type: 'sawtooth', at: 0.19, dur: 0.2, from: 160, to: 230, vib: 30, depth: 34, band: 650, gain: 0.3 });
  noise({ at: 0.36, dur: 0.22, filter: 'lowpass', from: 500, to: 160, gain: 0.3 });
  tone({ type: 'sine', at: 0.36, dur: 0.25, from: 90, to: 52, gain: 0.4 });
}

/**
 * The engine: a low hum that rises with the truck's speed, chugging at idle and smoothing out
 * as it gets going. `level` is the speed from 0 (standing, idling) to 1 (cruising), or null to
 * switch it off. It never starts the audio by itself: until the player's first tap there is no
 * engine sound either.
 */
type Engine = {
  low: OscillatorNode;
  beside: OscillatorNode;
  lower: OscillatorNode;
  chug: OscillatorNode;
  chugDepth: GainNode;
  filter: BiquadFilterNode;
  amp: GainNode;
};
let engine: Engine | null = null;

export function setEngine(level: number | null): void {
  if (level === null || !enabled || !ctx || !dry) {
    if (!engine || !ctx) return;
    const stopAt = ctx.currentTime + 0.4;
    engine.amp.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    for (const osc of [engine.low, engine.beside, engine.lower, engine.chug]) osc.stop(stopAt);
    engine = null;
    return;
  }
  if (!engine) {
    const low = ctx.createOscillator();
    low.type = 'sawtooth';
    // A second voice a hair sharp of the first: the two drift in and out of step, like cylinders.
    const beside = ctx.createOscillator();
    beside.type = 'sawtooth';
    const lower = ctx.createOscillator();
    lower.type = 'triangle';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    // The chug: the hum swells and sinks a few times a second.
    const pulse = ctx.createGain();
    const chug = ctx.createOscillator();
    chug.type = 'sine';
    const chugDepth = ctx.createGain();
    chugDepth.gain.value = 0.3;
    chug.connect(chugDepth).connect(pulse.gain);
    const amp = ctx.createGain();
    amp.gain.value = 0.0001;
    low.connect(filter);
    beside.connect(filter);
    lower.connect(filter);
    filter.connect(pulse).connect(amp).connect(dry);
    for (const osc of [low, beside, lower, chug]) osc.start();
    engine = { low, beside, lower, chug, chugDepth, filter, amp };
  }
  const v = Math.max(0, Math.min(1.2, level));
  const now = ctx.currentTime;
  engine.low.frequency.setTargetAtTime(46 + 44 * v, now, 0.1);
  engine.beside.frequency.setTargetAtTime((46 + 44 * v) * 1.012, now, 0.1);
  engine.lower.frequency.setTargetAtTime(23 + 22 * v, now, 0.1);
  engine.filter.frequency.setTargetAtTime(170 + 260 * v, now, 0.1);
  engine.chug.frequency.setTargetAtTime(7 + 16 * v, now, 0.15);
  engine.chugDepth.gain.setTargetAtTime(0.38 - 0.24 * Math.min(1, v), now, 0.15);
  engine.amp.gain.setTargetAtTime(0.06 + 0.08 * v, now, 0.15);
}

/** Two bright bells: pieces handed over at a stop on the way. */
export function playChime(): void {
  if (!enabled) return;
  unlockAudio();
  if (!ctx) return;
  bell(0, 880, 0.35, 0.3);
  bell(0.16, 1318.51, 0.6, 0.26);
}

/** A short, low grumble: the sloth has been woken up. */
export function playGrumble(): void {
  if (!enabled) return;
  unlockAudio();
  if (!ctx) return;
  tone({ type: 'sawtooth', at: 0, dur: 0.35, from: 150, to: 110, vib: 14, depth: 18, band: 500, gain: 0.5 });
  tone({ type: 'sawtooth', at: 0.4, dur: 0.25, from: 130, to: 95, vib: 14, depth: 18, band: 500, gain: 0.45 });
}

const ICON_ON = 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12';
const ICON_OFF = 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6';

/** Wires the header's sound toggle and starts audio on the first tap or key press. */
export function bindSound(button: HTMLElement | null): void {
  window.addEventListener('pointerdown', unlockAudio, { capture: true });
  window.addEventListener('keydown', unlockAudio, { capture: true });
  // A tab in the background makes no sound: without this the engine hummed on from a hidden
  // tab, where the game itself stands still.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else if (enabled) void ctx.resume();
  });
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
