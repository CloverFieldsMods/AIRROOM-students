function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function scheduleNeedleDrop(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  // Soft low mechanical thump
  const thumpOsc = ctx.createOscillator();
  const thumpGain = ctx.createGain();
  thumpOsc.type = "sine";
  thumpOsc.frequency.setValueAtTime(115, now);
  thumpOsc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
  thumpGain.gain.setValueAtTime(0.001, now);
  thumpGain.gain.linearRampToValueAtTime(0.16, now + 0.012);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  thumpOsc.connect(thumpGain);
  thumpGain.connect(destination);
  thumpOsc.start(now);
  thumpOsc.stop(now + 0.15);

  // Subtle vinyl groove crackle
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.9);
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(2400, now);
  bandpass.Q.setValueAtTime(1.4, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, now);
  noiseGain.gain.linearRampToValueAtTime(0.045, now + 0.04);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);

  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(destination);
  noise.start(now);
  noise.stop(now + 0.9);
}

export function scheduleTonearmLift(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.08, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

  osc.connect(gain);
  gain.connect(destination);
  osc.start(now);
  osc.stop(now + 0.12);
}

export function scheduleRadioChime(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  const notes = [523.25, 659.25, 783.99, 987.77]; // C5 E5 G5 B5 (Cmaj7)

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.075, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.52);

    osc.connect(gain);
    gain.connect(destination);
    osc.start(start);
    osc.stop(start + 0.55);
  });
}

export function scheduleShowIntro(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  // Soft vinyl surface warmth
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 1.35);
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(1900, now);
  bandpass.Q.setValueAtTime(1.1, now);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(0.032, now + 0.12);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(destination);
  noise.start(now);
  noise.stop(now + 1.35);

  // Rising Cmaj9 Rhodes-like FM studio opener
  const notes = [261.63, 329.63, 392.0, 493.88, 587.33]; // C4 E4 G4 B4 D5
  notes.forEach((freq, idx) => {
    const start = now + 0.08 + idx * 0.11;
    const osc = ctx.createOscillator();
    const oscHarmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    oscHarmonic.type = "triangle";
    oscHarmonic.frequency.setValueAtTime(freq * 2, start);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.18, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.068, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.05);

    osc.connect(gain);
    oscHarmonic.connect(harmonicGain);
    harmonicGain.connect(gain);
    gain.connect(destination);

    osc.start(start);
    oscHarmonic.start(start);
    osc.stop(start + 1.08);
    oscHarmonic.stop(start + 1.08);
  });
}

export function scheduleShowOutro(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  // Gentle descending Fmaj7 -> Cmaj7 resolve
  const notes = [659.25, 587.33, 493.88, 392.0, 261.63]; // E5 D5 B4 G4 C4
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.14;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.065, start + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.15);

    osc.connect(gain);
    gain.connect(destination);
    osc.start(start);
    osc.stop(start + 1.2);
  });

  // Subtle tonearm return click near the end of the runout groove
  const clickAt = now + 1.15;
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = "triangle";
  clickOsc.frequency.setValueAtTime(220, clickAt);
  clickOsc.frequency.exponentialRampToValueAtTime(380, clickAt + 0.06);
  clickGain.gain.setValueAtTime(0.001, clickAt);
  clickGain.gain.linearRampToValueAtTime(0.055, clickAt + 0.01);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, clickAt + 0.1);
  clickOsc.connect(clickGain);
  clickGain.connect(destination);
  clickOsc.start(clickAt);
  clickOsc.stop(clickAt + 0.11);
}

function createPinkishNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.18));
  }
  return buffer;
}

let cachedBrassCurve: Float32Array<ArrayBuffer> | null = null;
function getBrassSaturationCurve(): Float32Array<ArrayBuffer> {
  if (cachedBrassCurve) return cachedBrassCurve;
  const samples = 256;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * 2.1);
  }
  cachedBrassCurve = curve;
  return curve;
}

/**
 * Classic triple/quad-trumpet radio DJ airhorn blast:
 * Short primer tap followed by a full clustered brass blast with subtle tail sag.
 */
export function scheduleAirhorn(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  const hornFreqs = [277.18, 329.63, 415.3, 466.16]; // C#4, E4, G#4, A#4 cluster
  const blasts = [
    { start: now, dur: 0.085, level: 0.16, sag: 0.985 },
    { start: now + 0.115, dur: 0.305, level: 0.2, sag: 0.935 },
  ];

  const shaper = ctx.createWaveShaper();
  shaper.curve = getBrassSaturationCurve();

  const hornFilter = ctx.createBiquadFilter();
  hornFilter.type = "bandpass";
  hornFilter.frequency.setValueAtTime(1780, now);
  hornFilter.Q.setValueAtTime(2.6, now);

  const highTrim = ctx.createBiquadFilter();
  highTrim.type = "lowpass";
  highTrim.frequency.setValueAtTime(4600, now);

  shaper.connect(hornFilter);
  hornFilter.connect(highTrim);
  highTrim.connect(destination);

  for (const blast of blasts) {
    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(0.0001, blast.start);
    blastGain.gain.linearRampToValueAtTime(blast.level, blast.start + 0.016);
    blastGain.gain.setValueAtTime(blast.level * 0.96, blast.start + blast.dur * 0.78);
    blastGain.gain.exponentialRampToValueAtTime(0.0001, blast.start + blast.dur);
    blastGain.connect(shaper);

    hornFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      const detuneFactor = idx === 1 ? 1.003 : idx === 2 ? 0.997 : 1;
      const baseFreq = freq * detuneFactor;
      osc.frequency.setValueAtTime(baseFreq, blast.start);
      osc.frequency.setValueAtTime(baseFreq, blast.start + blast.dur * 0.55);
      osc.frequency.exponentialRampToValueAtTime(
        baseFreq * blast.sag,
        blast.start + blast.dur,
      );

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(idx === 3 ? 0.2 : 0.27, blast.start);
      osc.connect(voiceGain);
      voiceGain.connect(blastGain);

      osc.start(blast.start);
      osc.stop(blast.start + blast.dur + 0.015);
    });
  }
}

/**
 * Two-stroke turntable baby scratch:
 * Combines vinyl groove pitch carrier with swept bandpass needle friction.
 */
export function scheduleVinylScratch(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  const dur = 0.35;

  // 1. Needle-on-vinyl friction noise swept with hand velocity
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, dur + 0.04);

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.Q.setValueAtTime(3.6, now);
  noiseFilter.frequency.setValueAtTime(760, now);
  noiseFilter.frequency.exponentialRampToValueAtTime(3100, now + 0.08);
  noiseFilter.frequency.exponentialRampToValueAtTime(440, now + 0.17);
  noiseFilter.frequency.exponentialRampToValueAtTime(2250, now + 0.25);
  noiseFilter.frequency.exponentialRampToValueAtTime(520, now + dur);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.02);
  noiseGain.gain.linearRampToValueAtTime(0.045, now + 0.085);
  noiseGain.gain.linearRampToValueAtTime(0.13, now + 0.13);
  noiseGain.gain.linearRampToValueAtTime(0.04, now + 0.18);
  noiseGain.gain.linearRampToValueAtTime(0.125, now + 0.22);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(destination);
  noise.start(now);
  noise.stop(now + dur + 0.02);

  // 2. Vinyl groove harmonic pitch carrier (warmed sawtooth + triangle)
  const carrierSaw = ctx.createOscillator();
  const carrierTri = ctx.createOscillator();
  carrierSaw.type = "sawtooth";
  carrierTri.type = "triangle";

  const applyPitchCurve = (param: AudioParam, scale = 1) => {
    param.setValueAtTime(170 * scale, now);
    param.exponentialRampToValueAtTime(760 * scale, now + 0.08); // forward push 1
    param.exponentialRampToValueAtTime(118 * scale, now + 0.17); // pull back 1
    param.exponentialRampToValueAtTime(560 * scale, now + 0.25); // forward push 2
    param.exponentialRampToValueAtTime(92 * scale, now + dur); // pull back rest
  };

  applyPitchCurve(carrierSaw.frequency, 1);
  applyPitchCurve(carrierTri.frequency, 2);

  const triMix = ctx.createGain();
  triMix.gain.setValueAtTime(0.35, now);

  const vinylWarmth = ctx.createBiquadFilter();
  vinylWarmth.type = "lowpass";
  vinylWarmth.frequency.setValueAtTime(3400, now);

  const carrierGain = ctx.createGain();
  carrierGain.gain.setValueAtTime(0.0001, now);
  carrierGain.gain.linearRampToValueAtTime(0.12, now + 0.018);
  carrierGain.gain.linearRampToValueAtTime(0.055, now + 0.085);
  carrierGain.gain.linearRampToValueAtTime(0.115, now + 0.13);
  carrierGain.gain.linearRampToValueAtTime(0.05, now + 0.18);
  carrierGain.gain.linearRampToValueAtTime(0.105, now + 0.22);
  carrierGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  carrierSaw.connect(vinylWarmth);
  carrierTri.connect(triMix);
  triMix.connect(vinylWarmth);
  vinylWarmth.connect(carrierGain);
  carrierGain.connect(destination);

  carrierSaw.start(now);
  carrierTri.start(now);
  carrierSaw.stop(now + dur + 0.02);
  carrierTri.stop(now + dur + 0.02);
}

/**
 * Classic radio station sweep (Buildup Whoosh + FM Riser -> Sub-Bass Impact):
 * Follows the broadcast BPT imaging pattern.
 */
export function scheduleStationSweep(
  ctx: BaseAudioContext,
  destination: AudioNode,
  now: number,
) {
  const peakAt = now + 0.54;
  const totalDur = 0.9;

  // 1. Wide bandpass whoosh rising into the impact point
  const whooshNoise = ctx.createBufferSource();
  whooshNoise.buffer = createPinkishNoiseBuffer(ctx, totalDur + 0.05);

  const sweepFilter = ctx.createBiquadFilter();
  sweepFilter.type = "bandpass";
  sweepFilter.Q.setValueAtTime(2.3, now);
  sweepFilter.frequency.setValueAtTime(240, now);
  sweepFilter.frequency.exponentialRampToValueAtTime(4200, peakAt);
  sweepFilter.frequency.exponentialRampToValueAtTime(900, totalDur);

  const whooshGain = ctx.createGain();
  whooshGain.gain.setValueAtTime(0.0001, now);
  whooshGain.gain.linearRampToValueAtTime(0.08, now + 0.16);
  whooshGain.gain.exponentialRampToValueAtTime(0.24, peakAt);
  whooshGain.gain.exponentialRampToValueAtTime(0.0001, totalDur);

  whooshNoise.connect(sweepFilter);
  sweepFilter.connect(whooshGain);
  whooshGain.connect(destination);
  whooshNoise.start(now);
  whooshNoise.stop(now + totalDur + 0.02);

  // 2. Detuned FM riser leading into the peak
  const riserFilter = ctx.createBiquadFilter();
  riserFilter.type = "lowpass";
  riserFilter.frequency.setValueAtTime(380, now);
  riserFilter.frequency.exponentialRampToValueAtTime(3600, peakAt);

  const riserGain = ctx.createGain();
  riserGain.gain.setValueAtTime(0.0001, now);
  riserGain.gain.linearRampToValueAtTime(0.065, peakAt - 0.03);
  riserGain.gain.exponentialRampToValueAtTime(0.0001, peakAt + 0.08);

  riserFilter.connect(riserGain);
  riserGain.connect(destination);

  [155, 156.8].forEach((startFreq) => {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 3.8, peakAt);
    osc.connect(riserFilter);
    osc.start(now);
    osc.stop(peakAt + 0.1);
  });

  // 3. Sub-bass impact drop + transient snap at peak
  const subOsc = ctx.createOscillator();
  subOsc.type = "sine";
  subOsc.frequency.setValueAtTime(112, peakAt);
  subOsc.frequency.exponentialRampToValueAtTime(36, peakAt + 0.25);

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.0001, peakAt);
  subGain.gain.linearRampToValueAtTime(0.22, peakAt + 0.012);
  subGain.gain.exponentialRampToValueAtTime(0.0001, peakAt + 0.3);

  subOsc.connect(subGain);
  subGain.connect(destination);
  subOsc.start(peakAt);
  subOsc.stop(peakAt + 0.32);

  const snapNoise = ctx.createBufferSource();
  snapNoise.buffer = createNoiseBuffer(ctx, 0.16);
  const snapFilter = ctx.createBiquadFilter();
  snapFilter.type = "bandpass";
  snapFilter.frequency.setValueAtTime(1850, peakAt);
  snapFilter.Q.setValueAtTime(1.2, peakAt);
  const snapGain = ctx.createGain();
  snapGain.gain.setValueAtTime(0.0001, peakAt);
  snapGain.gain.linearRampToValueAtTime(0.13, peakAt + 0.008);
  snapGain.gain.exponentialRampToValueAtTime(0.0001, peakAt + 0.15);

  snapNoise.connect(snapFilter);
  snapFilter.connect(snapGain);
  snapGain.connect(destination);
  snapNoise.start(peakAt);
  snapNoise.stop(peakAt + 0.16);
}

class VinylSfxEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(next: boolean) {
    this.enabled = next;
  }

  private getContext(force = false): AudioContext | null {
    if ((!this.enabled && !force) || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // Stylus touching vinyl + gentle warm crackle tail
  public playNeedleDrop(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleNeedleDrop(ctx, ctx.destination, ctx.currentTime);
  }

  // Damped tonearm lift click on pause/skip
  public playTonearmLift(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleTonearmLift(ctx, ctx.destination, ctx.currentTime);
  }

  // Warm pastel FM studio chime when hosts go On Air
  public playRadioChime(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleRadioChime(ctx, ctx.destination, ctx.currentTime);
  }

  // Classic triple-horn radio DJ airhorn blast
  public playAirhorn(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleAirhorn(ctx, ctx.destination, ctx.currentTime);
  }

  // Two-stroke turntable baby scratch
  public playVinylScratch(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleVinylScratch(ctx, ctx.destination, ctx.currentTime);
  }

  // Classic BPT radio station sweep (whoosh riser + sub-bass impact)
  public playStationSweep(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleStationSweep(ctx, ctx.destination, ctx.currentTime);
  }

  // Tactile papery record-sleeve flicks on shuffle
  public playCrateShuffle() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const offsets = [0, 0.065, 0.135];

    offsets.forEach((offset, idx) => {
      const start = now + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.08);

      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(1400 + idx * 350, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.065, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.075);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(start);
      noise.stop(start + 0.08);
    });
  }

  // Mechanical dual-latch + cassette shell flip clack between Side A and Side B
  public playCassetteFlip() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const events = [
      { at: 0, freqFrom: 290, freqTo: 120, dur: 0.065, gain: 0.14 },
      { at: 0.22, freqFrom: 480, freqTo: 190, dur: 0.07, gain: 0.11 },
      { at: 0.44, freqFrom: 240, freqTo: 95, dur: 0.085, gain: 0.17 },
    ];

    for (const evt of events) {
      const start = now + evt.at;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(evt.freqFrom, start);
      osc.frequency.exponentialRampToValueAtTime(evt.freqTo, start + evt.dur);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(evt.gain, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + evt.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + evt.dur + 0.01);

      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.05);
      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.setValueAtTime(1850, start);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, start);
      nGain.gain.linearRampToValueAtTime(0.045, start + 0.006);
      nGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(start);
      noise.stop(start + 0.05);
    }
  }

  // Warm broadcast curtain-raiser jingle at the start of a show
  public playShowIntro(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleShowIntro(ctx, ctx.destination, ctx.currentTime);
  }

  // Warm resolving broadcast sign-off stinger + tonearm lift tail
  public playShowOutro(opts?: { force?: boolean }) {
    const ctx = this.getContext(opts?.force);
    if (!ctx) return;
    scheduleShowOutro(ctx, ctx.destination, ctx.currentTime);
  }

  // Soft tactile switch click
  public playSoftSwitch() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.04);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // Rising musical chime as the listener advances through quiz rounds
  public playQuizTap(stepIndex = 0) {
    const ctx = this.getContext();
    if (!ctx) return;

    const scale = [523.25, 587.33, 659.25, 783.99, 880.0]; // C5 D5 E5 G5 A5
    const freq = scale[Math.abs(stepIndex) % scale.length];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  // Warm resolving shimmer when the curated playlist is revealed
  public playQuizReveal() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 987.77]; // C5 E5 G5 B5
    chord.forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }
}

export const vinylSfx = new VinylSfxEngine();
