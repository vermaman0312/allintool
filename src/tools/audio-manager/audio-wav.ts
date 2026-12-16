export const AUDIO_ACCEPT = "audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm";

export function isAudioFile(file: File): boolean {
  return file.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus)$/i.test(file.name);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(1).padStart(4, "0")}`;
}

export async function decodeAudioFile(file: File): Promise<AudioBuffer> {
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
  view.setUint16(20, 1, true); // PCM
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

export async function mergeAudioBuffers(buffers: AudioBuffer[], gapSeconds = 0): Promise<AudioBuffer> {
  if (buffers.length === 0) throw new Error("No audio clips to merge.");
  const targetRate = buffers[0].sampleRate;
  const targetChannels = Math.min(2, Math.max(...buffers.map((b) => b.numberOfChannels)));
  const normalized = await Promise.all(buffers.map((b) => resampleBuffer(b, targetRate, targetChannels)));

  const gapSamples = Math.max(0, Math.round(gapSeconds * targetRate));
  const totalSamples =
    normalized.reduce((sum, b) => sum + b.length, 0) + Math.max(0, normalized.length - 1) * gapSamples;

  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const out = ctx.createBuffer(targetChannels, Math.max(1, totalSamples), targetRate);
    let cursor = 0;
    for (let idx = 0; idx < normalized.length; idx++) {
      const clip = normalized[idx];
      for (let ch = 0; ch < targetChannels; ch++) {
        const srcData = clip.getChannelData(Math.min(ch, clip.numberOfChannels - 1));
        out.getChannelData(ch).set(srcData, cursor);
      }
      cursor += clip.length + (idx < normalized.length - 1 ? gapSamples : 0);
    }
    return out;
  } finally {
    await ctx.close().catch(() => {});
  }
}
