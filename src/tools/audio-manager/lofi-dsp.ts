import { nextFrame } from "../shared/files";

export type LofiPresetId = "classic" | "study" | "vaporwave" | "cassette" | "ambient";
export type LofiBitCrush = "off" | "12bit" | "10bit";

export interface LofiSettings {
  speed: number; // 0.60 - 1.10
  lowpassHz: number; // 900 - 8000
  highpassHz: number; // 20 - 240
  bassGainDb: number; // 0 - 10
  reverbMix: number; // 0 - 0.90
  reverbDecaySec: number; // 0.6 - 5.0
  vinylLevel: number; // 0 - 0.30
  tapeWarmth: number; // 0 - 1
  wowFlutter: number; // 0 - 1
  bitCrush: LofiBitCrush;
  fadeSec: number; // 0 - 5
  normalize: boolean;
}

export interface LofiPreset {
  id: LofiPresetId;
  label: string;
  tagline: string;
  settings: LofiSettings;
}

export const LOFI_PRESETS: LofiPreset[] = [
  {
    id: "classic",
    label: "Slowed + Reverb",
    tagline: "0.85x · Warm 2.6 kHz · Spacious tail",
    settings: {
      speed: 0.85,
      lowpassHz: 2600,
      highpassHz: 40,
      bassGainDb: 3.5,
      reverbMix: 0.44,
      reverbDecaySec: 2.6,
      vinylLevel: 0.08,
      tapeWarmth: 0.35,
      wowFlutter: 0.22,
      bitCrush: "off",
      fadeSec: 1.5,
      normalize: true,
    },
  },
  {
    id: "study",
    label: "Late Night Study",
    tagline: "0.88x · Cozy 2.1 kHz · Vinyl warmth",
    settings: {
      speed: 0.88,
      lowpassHz: 2100,
      highpassHz: 55,
      bassGainDb: 4.0,
      reverbMix: 0.34,
      reverbDecaySec: 2.0,
      vinylLevel: 0.13,
      tapeWarmth: 0.45,
      wowFlutter: 0.25,
      bitCrush: "off",
      fadeSec: 2.0,
      normalize: true,
    },
  },
  {
    id: "vaporwave",
    label: "Dreamy Vapor",
    tagline: "0.76x · Deep slow · 65% cathedral hall",
    settings: {
      speed: 0.76,
      lowpassHz: 2400,
      highpassHz: 30,
      bassGainDb: 5.0,
      reverbMix: 0.65,
      reverbDecaySec: 4.0,
      vinylLevel: 0.05,
      tapeWarmth: 0.3,
      wowFlutter: 0.35,
      bitCrush: "off",
      fadeSec: 2.0,
      normalize: true,
    },
  },
  {
    id: "cassette",
    label: "Dusty Cassette",
    tagline: "0.90x · Analog saturation · 12-bit grit",
    settings: {
      speed: 0.9,
      lowpassHz: 1850,
      highpassHz: 90,
      bassGainDb: 3.0,
      reverbMix: 0.28,
      reverbDecaySec: 1.6,
      vinylLevel: 0.18,
      tapeWarmth: 0.72,
      wowFlutter: 0.6,
      bitCrush: "12bit",
      fadeSec: 1.0,
      normalize: true,
    },
  },
  {
    id: "ambient",
    label: "Cloud Ambient",
    tagline: "0.81x · Smooth silk · Long lush wash",
    settings: {
      speed: 0.81,
      lowpassHz: 3200,
      highpassHz: 35,
      bassGainDb: 2.5,
      reverbMix: 0.56,
      reverbDecaySec: 3.5,
      vinylLevel: 0.04,
      tapeWarmth: 0.2,
      wowFlutter: 0.18,
      bitCrush: "off",
      fadeSec: 2.5,
      normalize: true,
    },
  },
];

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/** Builds a dark, smooth stereo reverb impulse response suited for Lofi & Slowed mixes. */
export function createLofiImpulseResponse(ctx: BaseAudioContext, decaySec: number): AudioBuffer {
  const safeDecay = Math.max(0.4, Math.min(6, decaySec));
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * safeDecay));
  const ir = ctx.createBuffer(2, length, rate);
  const rand = createSeededRandom(Math.round(safeDecay * 1000) + 1337);
  const preDelaySamples = Math.floor(rate * 0.018); // 18ms smooth pre-delay

  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lpState = 0;
    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        data[i] = 0;
        continue;
      }
      const progress = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
      // Warm exponential decay with gentle attack ramp over initial 15ms
      const attack = Math.min(1, (i - preDelaySamples) / Math.max(1, rate * 0.015));
      const envelope = attack * Math.pow(1 - progress, 2.35);
      const white = rand() * 2 - 1;
      // Progressive one-pole lowpass to darken late reflections
      const damp = 0.28 + 0.42 * (1 - progress);
      lpState = lpState + damp * (white - lpState);
      data[i] = lpState * envelope * 0.65;
    }
  }
  return ir;
}

/** Synthesizes a seamless loopable analog vinyl crackle & warm tape noise texture. */
export function createVinylNoiseBuffer(ctx: BaseAudioContext, durationSec = 4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const buffer = ctx.createBuffer(2, length, rate);
  const rand = createSeededRandom(424242);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let brown = 0;
    let popDecay = 0;
    let popSign = 1;
    for (let i = 0; i < length; i++) {
      const white = rand() * 2 - 1;
      brown = (brown + 0.025 * white) / 1.025;
      // Sparse organic dust ticks
      if (rand() < 0.00045) {
        popDecay = 0.25 + rand() * 0.55;
        popSign = rand() > 0.5 ? 1 : -1;
      } else {
        popDecay *= 0.94;
      }
      const sample = brown * 1.4 + white * 0.03 + popDecay * popSign * 0.42;
      data[i] = Math.max(-1, Math.min(1, sample));
    }
  }
  return buffer;
}

/** Generates a warm soft-clipping tanh saturation curve for analog tape character. */
export function createSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const drive = 1 + Math.max(0, Math.min(1, amount)) * 6.5;
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

export interface LiveLofiGraph {
  input: GainNode;
  updateSettings: (next: LofiSettings) => void;
  startNoiseAndLfo: (when?: number) => void;
  stopNoiseAndLfo: () => void;
}

/**
 * Constructs a shared Web Audio processing graph used for both live interactive
 * preview (AudioContext + AnalyserNode) and deterministic export (OfflineAudioContext).
 */
export function buildLofiAudioGraph(
  ctx: BaseAudioContext,
  settings: LofiSettings,
  destination: AudioNode,
  analyser?: AnalyserNode,
): LiveLofiGraph {
  const input = ctx.createGain();
  input.gain.value = 1;

  const hpFilter = ctx.createBiquadFilter();
  hpFilter.type = "highpass";
  hpFilter.frequency.value = settings.highpassHz;
  hpFilter.Q.value = 0.7;

  const bassShelf = ctx.createBiquadFilter();
  bassShelf.type = "lowshelf";
  bassShelf.frequency.value = 125;
  bassShelf.gain.value = settings.bassGainDb;

  const lpFilter = ctx.createBiquadFilter();
  lpFilter.type = "lowpass";
  lpFilter.frequency.value = settings.lowpassHz;
  lpFilter.Q.value = 0.85;

  const tapeShaper = ctx.createWaveShaper();
  tapeShaper.oversample = "2x";
  tapeShaper.curve = createSaturationCurve(settings.tapeWarmth);

  // Tape wow & flutter via subtle modulated delay
  const wobbleDelay = ctx.createDelay(0.1);
  wobbleDelay.delayTime.value = 0.008;
  const wobbleLfo = ctx.createOscillator();
  wobbleLfo.type = "sine";
  wobbleLfo.frequency.value = 0.62;
  const wobbleDepth = ctx.createGain();
  wobbleDepth.gain.value = settings.wowFlutter * 0.0022;
  wobbleLfo.connect(wobbleDepth);
  wobbleDepth.connect(wobbleDelay.delayTime);

  // Dry / Wet reverb bus
  const dryGain = ctx.createGain();
  dryGain.gain.value = 1 - settings.reverbMix * 0.42;

  const wetSend = ctx.createGain();
  wetSend.gain.value = settings.reverbMix;

  const convolver = ctx.createConvolver();
  convolver.buffer = createLofiImpulseResponse(ctx, settings.reverbDecaySec);

  const wetFilter = ctx.createBiquadFilter();
  wetFilter.type = "lowpass";
  wetFilter.frequency.value = Math.min(4200, settings.lowpassHz + 600);

  // Vinyl dust noise texture
  const vinylBuffer = createVinylNoiseBuffer(ctx, 4);
  const vinylSource = ctx.createBufferSource();
  vinylSource.buffer = vinylBuffer;
  vinylSource.loop = true;

  const vinylFilter = ctx.createBiquadFilter();
  vinylFilter.type = "bandpass";
  vinylFilter.frequency.value = 2400;
  vinylFilter.Q.value = 0.65;

  const vinylGain = ctx.createGain();
  vinylGain.gain.value = settings.vinylLevel * 0.38;

  // Soft glue limiter before destination
  const masterCompressor = ctx.createDynamicsCompressor();
  masterCompressor.threshold.value = -10;
  masterCompressor.knee.value = 18;
  masterCompressor.ratio.value = 3.2;
  masterCompressor.attack.value = 0.012;
  masterCompressor.release.value = 0.22;

  // Wire chain: input -> hp -> bass -> lp -> tape -> wobble -> (dry + wet convolver) -> compressor -> [analyser] -> destination
  input.connect(hpFilter);
  hpFilter.connect(bassShelf);
  bassShelf.connect(lpFilter);
  lpFilter.connect(tapeShaper);
  tapeShaper.connect(wobbleDelay);

  wobbleDelay.connect(dryGain);
  dryGain.connect(masterCompressor);

  wobbleDelay.connect(wetSend);
  wetSend.connect(convolver);
  convolver.connect(wetFilter);
  wetFilter.connect(masterCompressor);

  vinylSource.connect(vinylFilter);
  vinylFilter.connect(vinylGain);
  vinylGain.connect(masterCompressor);

  if (analyser) {
    masterCompressor.connect(analyser);
    analyser.connect(destination);
  } else {
    masterCompressor.connect(destination);
  }

  let currentDecay = settings.reverbDecaySec;
  let currentWarmth = settings.tapeWarmth;
  let started = false;

  const startNoiseAndLfo = (when = 0) => {
    if (started) return;
    started = true;
    wobbleLfo.start(when);
    vinylSource.start(when);
  };

  const stopNoiseAndLfo = () => {
    if (!started) return;
    started = false;
    try {
      wobbleLfo.stop();
    } catch {
      // stopped
    }
    try {
      vinylSource.stop();
    } catch {
      // stopped
    }
  };

  const updateSettings = (next: LofiSettings) => {
    const t = ctx.currentTime;
    hpFilter.frequency.setTargetAtTime(next.highpassHz, t, 0.03);
    bassShelf.gain.setTargetAtTime(next.bassGainDb, t, 0.03);
    lpFilter.frequency.setTargetAtTime(next.lowpassHz, t, 0.03);
    wetFilter.frequency.setTargetAtTime(Math.min(4200, next.lowpassHz + 600), t, 0.03);
    dryGain.gain.setTargetAtTime(1 - next.reverbMix * 0.42, t, 0.03);
    wetSend.gain.setTargetAtTime(next.reverbMix, t, 0.03);
    wobbleDepth.gain.setTargetAtTime(next.wowFlutter * 0.0022, t, 0.03);
    vinylGain.gain.setTargetAtTime(next.vinylLevel * 0.38, t, 0.03);

    if (Math.abs(next.tapeWarmth - currentWarmth) > 0.01) {
      currentWarmth = next.tapeWarmth;
      tapeShaper.curve = createSaturationCurve(next.tapeWarmth);
    }
    if (Math.abs(next.reverbDecaySec - currentDecay) > 0.08) {
      currentDecay = next.reverbDecaySec;
      convolver.buffer = createLofiImpulseResponse(ctx, next.reverbDecaySec);
    }
  };

  return { input, updateSettings, startNoiseAndLfo, stopNoiseAndLfo };
}

function applyPostProcessing(buffer: AudioBuffer, settings: LofiSettings): void {
  const rate = buffer.sampleRate;
  const channels = buffer.numberOfChannels;
  const fadeSamples = Math.min(Math.round(settings.fadeSec * rate), Math.floor(buffer.length / 4));
  const steps = settings.bitCrush === "12bit" ? 2048 : settings.bitCrush === "10bit" ? 512 : 0;

  let peak = 0;
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      let s = data[i];
      if (steps > 0) {
        s = Math.round(s * steps) / steps;
      }
      if (fadeSamples > 0) {
        if (i < fadeSamples) s *= i / fadeSamples;
        if (i >= data.length - fadeSamples) s *= (data.length - 1 - i) / fadeSamples;
      }
      data[i] = s;
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
    }
  }

  if (settings.normalize && peak > 0.001) {
    const factor = 0.92 / peak;
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.max(-1, Math.min(1, data[i] * factor));
      }
    }
  }
}

/**
 * Renders the merged or single AudioBuffer offline through the Lofi & Slowed+Reverb
 * DSP pipeline, reporting detailed phase progress.
 */
export async function renderLofiMixOffline(
  sourceBuffer: AudioBuffer,
  settings: LofiSettings,
  onProgress?: (stage: string, fraction: number) => void,
): Promise<AudioBuffer> {
  onProgress?.("Building Lofi filter, tape warmth & reverb impulse...", 0.08);
  await nextFrame();

  const rate = sourceBuffer.sampleRate;
  const channels = 2;
  const slowedDuration = sourceBuffer.duration / Math.max(0.5, settings.speed);
  // Leave a short tail if reverb is active so the last note washes out smoothly
  const tailSec = settings.reverbMix > 0.02 ? Math.min(2.2, settings.reverbDecaySec * 0.55) : 0.15;
  const totalSamples = Math.max(1, Math.ceil((slowedDuration + tailSec) * rate));

  const offline = new OfflineAudioContext(channels, totalSamples, rate);
  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;
  src.playbackRate.value = settings.speed;

  const graph = buildLofiAudioGraph(offline, settings, offline.destination);
  src.connect(graph.input);
  src.start(0);
  graph.startNoiseAndLfo(0);

  onProgress?.("Slowing tempo & rendering reverb tail...", 0.25);
  let active = true;
  let sim = 0.25;
  const ticker = window.setInterval(() => {
    if (!active) return;
    sim = Math.min(0.68, sim + 0.04);
    onProgress?.("Processing Lofi EQ, tape wobble & reverb...", sim);
  }, 160);

  let rendered: AudioBuffer;
  try {
    rendered = await offline.startRendering();
  } finally {
    active = false;
    window.clearInterval(ticker);
  }

  onProgress?.("Applying fades, bit warmth & mastering loudness...", 0.78);
  await nextFrame();
  applyPostProcessing(rendered, settings);
  onProgress?.("Lofi mix ready for download.", 1);
  return rendered;
}
