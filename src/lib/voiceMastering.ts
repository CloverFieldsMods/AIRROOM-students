import { computeBufferLoudnessGain, softLimitSample } from "./audioLeveling";

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function findTrimmedSpeechBounds(
  buffer: AudioBuffer,
  padMs = 32,
): { startFrame: number; endFrame: number } {
  const length = buffer.length;
  const sampleRate = Math.max(8000, buffer.sampleRate || 24000);
  const numChannels = Math.min(2, buffer.numberOfChannels);
  if (length === 0 || numChannels === 0) {
    return { startFrame: 0, endFrame: length };
  }

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  // -46 dBFS silence gate (keeps soft breaths/consonants while removing dead-air tails)
  const silenceThreshold = 0.005;
  let firstActive = -1;
  let lastActive = -1;

  for (let i = 0; i < length; i++) {
    let peak = 0;
    for (let ch = 0; ch < numChannels; ch++) {
      const a = Math.abs(channels[ch][i]);
      if (a > peak) peak = a;
    }
    if (peak >= silenceThreshold) {
      if (firstActive === -1) firstActive = i;
      lastActive = i;
    }
  }

  if (firstActive === -1 || lastActive <= firstActive) {
    return { startFrame: 0, endFrame: length };
  }

  const padFrames = Math.floor((padMs / 1000) * sampleRate);
  const startFrame = Math.max(0, firstActive - padFrames);
  const endFrame = Math.min(length, lastActive + padFrames + 1);
  if (endFrame - startFrame < Math.floor(sampleRate * 0.15)) {
    return { startFrame: 0, endFrame: length };
  }
  return { startFrame, endFrame };
}

function encodeMonoOrStereoWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = Math.max(8000, buffer.sampleRate || 24000);
  const { startFrame, endFrame } = findTrimmedSpeechBounds(buffer, 32);
  const numFrames = Math.max(1, endFrame - startFrame);
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const totalBytes = 44 + dataByteLength;

  const arrayBuffer = new ArrayBuffer(totalBytes);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  // Normalize by gated active speech RMS to calibrated studio target
  // so soft and energetic voices stay evenly matched against music.
  const { gain: normScale } = computeBufferLoudnessGain(buffer, "voice");
  const fadeInFrames = Math.min(Math.floor(sampleRate * 0.014), Math.floor(numFrames * 0.15));
  const fadeOutFrames = Math.min(Math.floor(sampleRate * 0.036), Math.floor(numFrames * 0.25));

  let offset = 44;
  for (let rel = 0; rel < numFrames; rel++) {
    const idx = startFrame + rel;
    let edgeGain = 1;
    if (fadeInFrames > 0 && rel < fadeInFrames) {
      edgeGain = rel / fadeInFrames;
    } else if (fadeOutFrames > 0 && numFrames - 1 - rel < fadeOutFrames) {
      edgeGain = Math.max(0, (numFrames - 1 - rel) / fadeOutFrames);
    }

    for (let ch = 0; ch < numChannels; ch++) {
      const amplified = channels[ch][idx] * normScale * edgeGain;
      const sample = Math.max(-1, Math.min(1, softLimitSample(amplified, 0.94, 0.78)));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true,
      );
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

/**
 * Applies a studio broadcast voice mastering chain:
 * sub-bass cleanup + chest warmth + vocal clarity + gentle de-esser + leveling compressor,
 * followed by silence-tail trimming, soft edge ramps, and active-RMS loudness normalization.
 */
export async function masterVoiceAudioToBlobUrl(
  base64: string,
  mimeType: string,
): Promise<string> {
  const rawBytes = base64ToUint8Array(base64);
  const rawBlobUrl = () =>
    URL.createObjectURL(
      new Blob([rawBytes.slice().buffer], { type: mimeType || "audio/mpeg" }),
    );

  if (typeof window === "undefined" || typeof OfflineAudioContext === "undefined") {
    return rawBlobUrl();
  }

  try {
    const decodeOfflineCtx = new OfflineAudioContext(1, 1, 24000);
    const decoded = await decodeOfflineCtx.decodeAudioData(
      rawBytes.slice().buffer,
    );
    if (!decoded || decoded.length === 0) {
      return rawBlobUrl();
    }

    const offlineCtx = new OfflineAudioContext(
      Math.min(2, decoded.numberOfChannels),
      decoded.length,
      decoded.sampleRate,
    );

    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;

    // 1. Clean sub-bass rumble below 85Hz
    const highPass = offlineCtx.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.setValueAtTime(85, 0);
    highPass.Q.setValueAtTime(0.7, 0);

    // 2. Close-mic studio booth chest warmth around 185Hz
    const warmth = offlineCtx.createBiquadFilter();
    warmth.type = "peaking";
    warmth.frequency.setValueAtTime(185, 0);
    warmth.Q.setValueAtTime(0.9, 0);
    warmth.gain.setValueAtTime(1.8, 0);

    // 3. Vocal clarity & intelligibility around 3.0kHz
    const presence = offlineCtx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.setValueAtTime(3000, 0);
    presence.Q.setValueAtTime(1.0, 0);
    presence.gain.setValueAtTime(2.0, 0);

    // 4. Gentle de-esser dip around 6.2kHz to keep sibilance smooth
    const deEss = offlineCtx.createBiquadFilter();
    deEss.type = "peaking";
    deEss.frequency.setValueAtTime(6200, 0);
    deEss.Q.setValueAtTime(1.8, 0);
    deEss.gain.setValueAtTime(-2.2, 0);

    // 5. Condenser mic air shimmer above 10kHz
    const air = offlineCtx.createBiquadFilter();
    air.type = "highshelf";
    air.frequency.setValueAtTime(10000, 0);
    air.gain.setValueAtTime(1.2, 0);

    // 6. Studio vocal compressor to even out syllables and handoffs before RMS leveling
    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-20, 0);
    compressor.knee.setValueAtTime(10, 0);
    compressor.ratio.setValueAtTime(2.8, 0);
    compressor.attack.setValueAtTime(0.004, 0);
    compressor.release.setValueAtTime(0.13, 0);

    const makeup = offlineCtx.createGain();
    makeup.gain.setValueAtTime(1.16, 0);

    source.connect(highPass);
    highPass.connect(warmth);
    warmth.connect(presence);
    presence.connect(deEss);
    deEss.connect(air);
    air.connect(compressor);
    compressor.connect(makeup);
    makeup.connect(offlineCtx.destination);

    source.start(0);
    const rendered = await offlineCtx.startRendering();
    const wavBlob = encodeMonoOrStereoWav(rendered);
    return URL.createObjectURL(wavBlob);
  } catch {
    return rawBlobUrl();
  }
}
