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

function compactInternalDeadAir(
  buffer: AudioBuffer,
  decodeCtx: OfflineAudioContext,
  isBackupNeural: boolean,
): AudioBuffer {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = Math.max(8000, buffer.sampleRate || 24000);
  const length = buffer.length;
  if (numChannels === 0 || length < sampleRate * 0.4) {
    return buffer;
  }

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  const silenceThreshold = 0.0045;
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

  if (firstActive === -1 || lastActive - firstActive < sampleRate * 0.35) {
    return buffer;
  }

  // Neural MP3s concatenated across turns have ~350-650ms dead gaps from encoder padding;
  // tighten long internal silences to a brisk, natural 145ms co-host turnaround beat.
  const minSpanFrames = Math.floor(sampleRate * (isBackupNeural ? 0.21 : 0.48));
  const targetGapFrames = Math.floor(sampleRate * (isBackupNeural ? 0.145 : 0.28));
  const fadeFrames = Math.max(16, Math.floor(sampleRate * 0.012));

  interface SpanCut {
    start: number;
    end: number;
  }
  const cuts: SpanCut[] = [];
  let quietStart = -1;

  for (let i = firstActive; i <= lastActive; i++) {
    let peak = 0;
    for (let ch = 0; ch < numChannels; ch++) {
      const a = Math.abs(channels[ch][i]);
      if (a > peak) peak = a;
    }
    if (peak < silenceThreshold) {
      if (quietStart === -1) quietStart = i;
    } else {
      if (quietStart !== -1 && i - quietStart >= minSpanFrames) {
        cuts.push({ start: quietStart, end: i });
      }
      quietStart = -1;
    }
  }

  if (cuts.length === 0) {
    return buffer;
  }

  const segments: Array<{ start: number; end: number; fadeIn?: boolean; fadeOut?: boolean }> = [];
  let cursor = 0;
  for (const cut of cuts) {
    const keepHead = Math.floor(targetGapFrames * 0.55);
    const keepTail = Math.max(1, targetGapFrames - keepHead);
    const cutHeadEnd = Math.min(cut.end, cut.start + keepHead);
    const cutTailStart = Math.max(cutHeadEnd, cut.end - keepTail);

    if (cutHeadEnd > cursor) {
      segments.push({ start: cursor, end: cutHeadEnd, fadeOut: true });
    }
    cursor = cutTailStart;
    segments.push({
      start: cursor,
      end: cut.end,
      fadeIn: true,
    });
    cursor = cut.end;
  }
  if (cursor < length) {
    segments.push({ start: cursor, end: length });
  }

  const totalFrames = segments.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
  if (totalFrames <= Math.floor(sampleRate * 0.2) || totalFrames >= length) {
    return buffer;
  }

  const compacted = decodeCtx.createBuffer(numChannels, totalFrames, sampleRate);
  for (let ch = 0; ch < numChannels; ch++) {
    const src = channels[ch];
    const dst = compacted.getChannelData(ch);
    let writeIdx = 0;
    for (const seg of segments) {
      const segLen = seg.end - seg.start;
      for (let k = 0; k < segLen; k++) {
        let g = 1;
        if (seg.fadeIn && k < fadeFrames) {
          g = 0.5 * (1 - Math.cos((Math.PI * k) / fadeFrames));
        }
        if (seg.fadeOut && segLen - 1 - k < fadeFrames) {
          const rem = segLen - 1 - k;
          g *= 0.5 * (1 - Math.cos((Math.PI * rem) / fadeFrames));
        }
        dst[writeIdx++] = src[seg.start + k] * g;
      }
    }
  }

  return compacted;
}

function createAnalogWarmthCurve(drive = 1.65, blend = 0.18): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const curve = new Float32Array(new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT));
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const saturated = Math.tanh(x * drive) / norm;
    curve[i] = (1 - blend) * x + blend * saturated;
  }
  return curve;
}

/**
 * Applies a studio broadcast voice mastering chain:
 * - For neural backup audio (MP3): crossfaded turn-gap cleanup + SM7B-inspired warm dynamic-mic EQ
 *   (sub cleanup, chest warmth, boxiness scoop, glare taming, strong de-essing, Nyquist low-pass,
 *   subtle analog saturation, and gentle vocal leveling).
 * - For Studio WAV: transparent broadcast polish + de-essing + active-RMS loudness normalization.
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

  const isBackupNeural = /mpeg|mp3|ogg|opus|webm/i.test(mimeType || "");

  try {
    const decodeOfflineCtx = new OfflineAudioContext(1, 1, 24000);
    const decoded = await decodeOfflineCtx.decodeAudioData(
      rawBytes.slice().buffer,
    );
    if (!decoded || decoded.length === 0) {
      return rawBlobUrl();
    }

    const prepared = compactInternalDeadAir(
      decoded,
      decodeOfflineCtx,
      isBackupNeural,
    );

    const offlineCtx = new OfflineAudioContext(
      Math.min(2, prepared.numberOfChannels),
      prepared.length,
      prepared.sampleRate,
    );

    const source = offlineCtx.createBufferSource();
    source.buffer = prepared;

    if (isBackupNeural) {
      // 1. Clean sub-bass rumble & MP3 thump below 92Hz
      const highPass = offlineCtx.createBiquadFilter();
      highPass.type = "highpass";
      highPass.frequency.setValueAtTime(92, 0);
      highPass.Q.setValueAtTime(0.72, 0);

      // 2. Close-mic studio booth chest warmth around 155Hz
      const warmth = offlineCtx.createBiquadFilter();
      warmth.type = "peaking";
      warmth.frequency.setValueAtTime(155, 0);
      warmth.Q.setValueAtTime(0.75, 0);
      warmth.gain.setValueAtTime(2.8, 0);

      // 3. Anti-boxiness / telephone-midrange cleanup around 435Hz
      const deBox = offlineCtx.createBiquadFilter();
      deBox.type = "peaking";
      deBox.frequency.setValueAtTime(435, 0);
      deBox.Q.setValueAtTime(1.15, 0);
      deBox.gain.setValueAtTime(-1.9, 0);

      // 4. Smooth synthetic upper-mid TTS glare around 3.35kHz
      const deHarsh = offlineCtx.createBiquadFilter();
      deHarsh.type = "peaking";
      deHarsh.frequency.setValueAtTime(3350, 0);
      deHarsh.Q.setValueAtTime(1.05, 0);
      deHarsh.gain.setValueAtTime(-1.7, 0);

      // 5. Targeted broadcast de-esser around 6.05kHz
      const deEss = offlineCtx.createBiquadFilter();
      deEss.type = "peaking";
      deEss.frequency.setValueAtTime(6050, 0);
      deEss.Q.setValueAtTime(1.55, 0);
      deEss.gain.setValueAtTime(-3.4, 0);

      // 6. Warm analog dynamic-mic roll-off to eliminate 24kHz MP3 metallic fizz
      const warmRollOff = offlineCtx.createBiquadFilter();
      warmRollOff.type = "lowpass";
      warmRollOff.frequency.setValueAtTime(9200, 0);
      warmRollOff.Q.setValueAtTime(0.65, 0);

      // 7. Ultra-subtle tube/tape harmonic density
      const tubeWarmth = offlineCtx.createWaveShaper();
      tubeWarmth.curve = createAnalogWarmthCurve(1.65, 0.18);
      tubeWarmth.oversample = "2x";

      // 8. Smooth vocal leveler to glue co-host voices together naturally
      const compressor = offlineCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-21, 0);
      compressor.knee.setValueAtTime(12, 0);
      compressor.ratio.setValueAtTime(2.5, 0);
      compressor.attack.setValueAtTime(0.006, 0);
      compressor.release.setValueAtTime(0.15, 0);

      const makeup = offlineCtx.createGain();
      makeup.gain.setValueAtTime(1.18, 0);

      source.connect(highPass);
      highPass.connect(warmth);
      warmth.connect(deBox);
      deBox.connect(deHarsh);
      deHarsh.connect(deEss);
      deEss.connect(warmRollOff);
      warmRollOff.connect(tubeWarmth);
      tubeWarmth.connect(compressor);
      compressor.connect(makeup);
      makeup.connect(offlineCtx.destination);
    } else {
      // Studio Gemini WAV: transparent broadcast clarity & warm low-end polish
      const highPass = offlineCtx.createBiquadFilter();
      highPass.type = "highpass";
      highPass.frequency.setValueAtTime(85, 0);
      highPass.Q.setValueAtTime(0.7, 0);

      const warmth = offlineCtx.createBiquadFilter();
      warmth.type = "peaking";
      warmth.frequency.setValueAtTime(180, 0);
      warmth.Q.setValueAtTime(0.9, 0);
      warmth.gain.setValueAtTime(1.8, 0);

      const presence = offlineCtx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.setValueAtTime(2950, 0);
      presence.Q.setValueAtTime(1.0, 0);
      presence.gain.setValueAtTime(1.4, 0);

      const deEss = offlineCtx.createBiquadFilter();
      deEss.type = "peaking";
      deEss.frequency.setValueAtTime(6200, 0);
      deEss.Q.setValueAtTime(1.75, 0);
      deEss.gain.setValueAtTime(-2.1, 0);

      const air = offlineCtx.createBiquadFilter();
      air.type = "highshelf";
      air.frequency.setValueAtTime(10500, 0);
      air.gain.setValueAtTime(0.8, 0);

      const compressor = offlineCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-20, 0);
      compressor.knee.setValueAtTime(10, 0);
      compressor.ratio.setValueAtTime(2.7, 0);
      compressor.attack.setValueAtTime(0.004, 0);
      compressor.release.setValueAtTime(0.13, 0);

      const makeup = offlineCtx.createGain();
      makeup.gain.setValueAtTime(1.14, 0);

      source.connect(highPass);
      highPass.connect(warmth);
      warmth.connect(presence);
      presence.connect(deEss);
      deEss.connect(air);
      air.connect(compressor);
      compressor.connect(makeup);
      makeup.connect(offlineCtx.destination);
    }

    source.start(0);
    const rendered = await offlineCtx.startRendering();
    const wavBlob = encodeMonoOrStereoWav(rendered);
    return URL.createObjectURL(wavBlob);
  } catch {
    return rawBlobUrl();
  }
}
