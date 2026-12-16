import { nextFrame } from "../shared/files";

export const AUDIO_ACCEPT = "audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm";
export const VIDEO_ACCEPT = "video/*,.mp4,.webm,.mov,.m4v,.ogv,.mkv";
export const MEDIA_ACCEPT = `${AUDIO_ACCEPT},${VIDEO_ACCEPT}`;

export function isAudioFile(file: File): boolean {
  return file.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus)$/i.test(file.name);
}

export function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/i.test(file.name);
}

export function isMediaFile(file: File): boolean {
  return isAudioFile(file) || isVideoFile(file);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(1).padStart(4, "0")}`;
}

export async function decodeAudioFile(file: File | Blob): Promise<AudioBuffer> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error("Web Audio API is not supported in this browser.");
  const ctx = new Ctx();
  try {
    const arrayBuffer = await file.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  } finally {
    await ctx.close().catch(() => {});
  }
}

export interface AudioQualityPreset {
  id: string;
  label: string;
  badge: string;
  format: "mp3" | "wav";
  kbps?: number;
  detail: string;
}

export const AUDIO_QUALITY_PRESETS: AudioQualityPreset[] = [
  { id: "mp3-320", label: "320 kbps", badge: "Studio MP3", format: "mp3", kbps: 320, detail: "Maximum MP3 clarity" },
  { id: "mp3-256", label: "256 kbps", badge: "High MP3", format: "mp3", kbps: 256, detail: "Near-transparent quality" },
  { id: "mp3-192", label: "192 kbps", badge: "Standard MP3", format: "mp3", kbps: 192, detail: "Balanced quality & size" },
  { id: "mp3-144", label: "144 kbps", badge: "Balanced MP3", format: "mp3", kbps: 144, detail: "Good voice & music size" },
  { id: "mp3-128", label: "128 kbps", badge: "Compact MP3", format: "mp3", kbps: 128, detail: "Fast web sharing" },
  { id: "mp3-96", label: "96 kbps", badge: "Light MP3", format: "mp3", kbps: 96, detail: "Smallest MP3 footprint" },
  { id: "wav-pcm", label: "Lossless PCM", badge: "WAV 16-bit", format: "wav", detail: "Uncompressed studio audio" },
];

export function encodeAudioBufferToWav(buffer: AudioBuffer, startSec = 0, endSec = buffer.duration): Blob {
  const sampleRate = buffer.sampleRate;
  const startSample = Math.max(0, Math.min(buffer.length, Math.floor(startSec * sampleRate)));
  const endSample = Math.max(startSample, Math.min(buffer.length, Math.floor(endSec * sampleRate)));
  const frameCount = Math.max(1, endSample - startSample);
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const bytesPerSample = 2;
  const dataSize = frameCount * numChannels * bytesPerSample;

  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels = Array.from({ length: numChannels }, (_, ch) =>
    buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1)),
  );

  let offset = 44;
  for (let i = startSample; i < startSample + frameCount; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([out], { type: "audio/wav" });
}

export async function encodeAudioBufferToMp3(
  buffer: AudioBuffer,
  kbps: number,
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const encoder = new Mp3Encoder(channels, buffer.sampleRate, kbps);
  const chunkLen = 1152;
  const totalSamples = buffer.length;

  const leftFloat = buffer.getChannelData(0);
  const rightFloat = channels > 1 ? buffer.getChannelData(1) : leftFloat;
  const leftInt = new Int16Array(chunkLen);
  const rightInt = new Int16Array(chunkLen);
  const mp3Chunks: Uint8Array[] = [];

  for (let offset = 0, block = 0; offset < totalSamples; offset += chunkLen, block++) {
    const count = Math.min(chunkLen, totalSamples - offset);
    const lSlice = count === chunkLen ? leftInt : leftInt.subarray(0, count);
    const rSlice = count === chunkLen ? rightInt : rightInt.subarray(0, count);

    for (let i = 0; i < count; i++) {
      const sl = Math.max(-1, Math.min(1, leftFloat[offset + i] ?? 0));
      lSlice[i] = sl < 0 ? sl * 0x8000 : sl * 0x7fff;
      if (channels > 1) {
        const sr = Math.max(-1, Math.min(1, rightFloat[offset + i] ?? 0));
        rSlice[i] = sr < 0 ? sr * 0x8000 : sr * 0x7fff;
      }
    }

    const encoded = channels > 1 ? encoder.encodeBuffer(lSlice, rSlice) : encoder.encodeBuffer(lSlice);
    if (encoded.length > 0) mp3Chunks.push(new Uint8Array(encoded));

    if (block % 45 === 0) {
      onProgress?.(Math.min(0.96, offset / Math.max(1, totalSamples)));
      await nextFrame();
    }
  }

  const end = encoder.flush();
  if (end.length > 0) mp3Chunks.push(new Uint8Array(end));
  onProgress?.(1);
  return new Blob(mp3Chunks as BlobPart[], { type: "audio/mpeg" });
}

export async function encodeAudioPreset(
  buffer: AudioBuffer,
  preset: AudioQualityPreset,
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  if (preset.format === "wav") {
    onProgress?.(0.5);
    await nextFrame();
    const blob = encodeAudioBufferToWav(buffer);
    onProgress?.(1);
    return blob;
  }
  return encodeAudioBufferToMp3(buffer, preset.kbps ?? 192, onProgress);
}

async function resampleBuffer(buf: AudioBuffer, targetRate: number, targetChannels: number): Promise<AudioBuffer> {
  if (buf.sampleRate === targetRate && buf.numberOfChannels >= targetChannels) return buf;
  const length = Math.max(1, Math.ceil(buf.duration * targetRate));
  const offline = new OfflineAudioContext(targetChannels, length, targetRate);
  const src = offline.createBufferSource();
  src.buffer = buf;
  src.connect(offline.destination);
  src.start(0);
  return offline.startRendering();
}

export interface ProcessAudioOptions {
  startSec: number;
  endSec: number;
  mode?: "keep" | "cut-middle";
  fadeInSec?: number;
  fadeOutSec?: number;
  gain?: number;
  speed?: number;
  normalize?: boolean;
}

/**
 * Applies trim (Keep Selection or Cut Middle), speed scaling, fade in/out,
 * volume gain, and optional peak normalization onto a fresh AudioBuffer.
 */
export async function processAudioBuffer(buffer: AudioBuffer, opts: ProcessAudioOptions): Promise<AudioBuffer> {
  const rate = buffer.sampleRate;
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const startSample = Math.max(0, Math.min(buffer.length, Math.floor(opts.startSec * rate)));
  const endSample = Math.max(startSample + 1, Math.min(buffer.length, Math.floor(opts.endSec * rate)));

  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();

  try {
    let rawSlice: AudioBuffer;
    if (opts.mode === "cut-middle") {
      const partALen = startSample;
      const partBLen = Math.max(0, buffer.length - endSample);
      const total = Math.max(1, partALen + partBLen);
      rawSlice = ctx.createBuffer(channels, total, rate);
      for (let ch = 0; ch < channels; ch++) {
        const src = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
        const dst = rawSlice.getChannelData(ch);
        if (partALen > 0) dst.set(src.subarray(0, partALen), 0);
        if (partBLen > 0) dst.set(src.subarray(endSample), partALen);
      }
    } else {
      const len = Math.max(1, endSample - startSample);
      rawSlice = ctx.createBuffer(channels, len, rate);
      for (let ch = 0; ch < channels; ch++) {
        const src = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
        rawSlice.getChannelData(ch).set(src.subarray(startSample, endSample), 0);
      }
    }

    // Apply playback speed via OfflineAudioContext resampling if != 1
    const speed = opts.speed ?? 1;
    let working = rawSlice;
    if (Math.abs(speed - 1) > 0.01) {
      const outLen = Math.max(1, Math.ceil(rawSlice.length / speed));
      const offline = new OfflineAudioContext(channels, outLen, rate);
      const node = offline.createBufferSource();
      node.buffer = rawSlice;
      node.playbackRate.value = speed;
      node.connect(offline.destination);
      node.start(0);
      working = await offline.startRendering();
    }

    const fadeInSamples = Math.min(Math.floor((opts.fadeInSec ?? 0) * rate), Math.floor(working.length / 2));
    const fadeOutSamples = Math.min(Math.floor((opts.fadeOutSec ?? 0) * rate), Math.floor(working.length / 2));
    const gain = opts.gain ?? 1;

    let peak = 0;
    for (let ch = 0; ch < working.numberOfChannels; ch++) {
      const data = working.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        let s = data[i] * gain;
        if (fadeInSamples > 0 && i < fadeInSamples) s *= i / fadeInSamples;
        if (fadeOutSamples > 0 && i >= data.length - fadeOutSamples) {
          s *= (data.length - 1 - i) / fadeOutSamples;
        }
        data[i] = s;
        const abs = Math.abs(s);
        if (abs > peak) peak = abs;
      }
    }

    if (opts.normalize && peak > 0.001) {
      const targetPeak = 0.95;
      const factor = targetPeak / peak;
      for (let ch = 0; ch < working.numberOfChannels; ch++) {
        const data = working.getChannelData(ch);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.max(-1, Math.min(1, data[i] * factor));
        }
      }
    }

    return working;
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function mergeAudioBuffers(buffers: AudioBuffer[], gapSeconds = 0): Promise<AudioBuffer> {
  return mergeAudioBuffersAdvanced(buffers, { gapSeconds });
}

export async function mergeAudioBuffersAdvanced(
  buffers: AudioBuffer[],
  opts: {
    gapSeconds?: number;
    crossfadeSeconds?: number;
    normalizeTracks?: boolean;
    masterFadeSec?: number;
  } = {},
): Promise<AudioBuffer> {
  if (buffers.length === 0) throw new Error("No audio clips to merge.");
  const targetRate = buffers[0].sampleRate;
  const targetChannels = Math.min(2, Math.max(...buffers.map((b) => b.numberOfChannels)));
  const normalized = await Promise.all(buffers.map((b) => resampleBuffer(b, targetRate, targetChannels)));

  const gapSamples = Math.max(0, Math.round((opts.gapSeconds ?? 0) * targetRate));
  const requestedCrossfade = Math.max(0, Math.round((opts.crossfadeSeconds ?? 0) * targetRate));

  // Optional loudness normalization per clip
  const prepared: Float32Array[][] = normalized.map((clip) => {
    let peak = 0;
    const chArrays = Array.from({ length: targetChannels }, (_, ch) => {
      const copy = new Float32Array(clip.getChannelData(Math.min(ch, clip.numberOfChannels - 1)));
      for (let i = 0; i < copy.length; i++) {
        const a = Math.abs(copy[i]);
        if (a > peak) peak = a;
      }
      return copy;
    });
    if (opts.normalizeTracks && peak > 0.001) {
      const scale = 0.92 / peak;
      for (const arr of chArrays) {
        for (let i = 0; i < arr.length; i++) arr[i] *= scale;
      }
    }
    return chArrays;
  });

  // Compute total length accounting for crossfades or silence gaps
  let totalSamples = 0;
  for (let i = 0; i < prepared.length; i++) {
    const len = prepared[i][0].length;
    if (i === 0) {
      totalSamples += len;
    } else if (requestedCrossfade > 0) {
      const prevLen = prepared[i - 1][0].length;
      const cf = Math.min(requestedCrossfade, Math.floor(prevLen / 2), Math.floor(len / 2));
      totalSamples += len - cf;
    } else {
      totalSamples += gapSamples + len;
    }
  }

  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const out = ctx.createBuffer(targetChannels, Math.max(1, totalSamples), targetRate);
    let cursor = 0;

    for (let idx = 0; idx < prepared.length; idx++) {
      const clip = prepared[idx];
      const len = clip[0].length;
      const prevLen = idx > 0 ? prepared[idx - 1][0].length : 0;
      const cf =
        idx > 0 && requestedCrossfade > 0
          ? Math.min(requestedCrossfade, Math.floor(prevLen / 2), Math.floor(len / 2))
          : 0;

      if (idx > 0) {
        cursor = cf > 0 ? cursor - cf : cursor + gapSamples;
      }

      for (let ch = 0; ch < targetChannels; ch++) {
        const outData = out.getChannelData(ch);
        const srcData = clip[ch];
        for (let i = 0; i < len; i++) {
          let sample = srcData[i];
          if (cf > 0 && i < cf) {
            const alpha = i / cf;
            outData[cursor + i] = outData[cursor + i] * (1 - alpha) + sample * alpha;
          } else {
            outData[cursor + i] = sample;
          }
          sample = outData[cursor + i];
          outData[cursor + i] = Math.max(-1, Math.min(1, sample));
        }
      }

      cursor += len;
    }

    const masterFadeSamples = Math.min(
      Math.round((opts.masterFadeSec ?? 0) * targetRate),
      Math.floor(out.length / 4),
    );
    if (masterFadeSamples > 0) {
      for (let ch = 0; ch < targetChannels; ch++) {
        const d = out.getChannelData(ch);
        for (let i = 0; i < masterFadeSamples; i++) {
          d[i] *= i / masterFadeSamples;
          d[d.length - 1 - i] *= i / masterFadeSamples;
        }
      }
    }

    return out;
  } finally {
    await ctx.close().catch(() => {});
  }
}
