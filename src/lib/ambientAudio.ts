import type {
  AmbientChannelId,
  AmbientChannelState,
  AmbientMixerConfig,
} from "../types";

export const AMBIENT_MIXER_STORAGE_KEY = "airroom-ambient-mixer-v1";

export interface AmbientChannelMeta {
  id: AmbientChannelId;
  label: string;
  description: string;
  defaultVolume: number;
}

export const AMBIENT_CHANNELS: AmbientChannelMeta[] = [
  {
    id: "rain",
    label: "Rain",
    description: "Steady gentle window rainfall",
    defaultVolume: 0.52,
  },
  {
    id: "coffee-shop",
    label: "Coffee Shop",
    description: "Warm café murmur and soft clinks",
    defaultVolume: 0.42,
  },
  {
    id: "vinyl-crackle",
    label: "Vinyl Crackle",
    description: "Analog turntable warmth and dust pops",
    defaultVolume: 0.34,
  },
  {
    id: "library",
    label: "Library",
    description: "Quiet reading room hush and faint pages",
    defaultVolume: 0.48,
  },
  {
    id: "fireplace",
    label: "Fireplace",
    description: "Cozy low hearth rumble and wood snaps",
    defaultVolume: 0.46,
  },
];

export interface AmbientMixPreset {
  id: string;
  label: string;
  channels: Partial<Record<AmbientChannelId, number>>;
}

export const AMBIENT_MIX_PRESETS: AmbientMixPreset[] = [
  {
    id: "rainy-cafe",
    label: "Rainy Café",
    channels: {
      rain: 0.55,
      "coffee-shop": 0.42,
      "vinyl-crackle": 0.24,
    },
  },
  {
    id: "quiet-library",
    label: "Quiet Library",
    channels: {
      library: 0.58,
      rain: 0.3,
    },
  },
  {
    id: "hearth-vinyl",
    label: "Warm Hearth",
    channels: {
      fireplace: 0.55,
      "vinyl-crackle": 0.35,
      rain: 0.22,
    },
  },
];

export const DEFAULT_AMBIENT_MIXER_CONFIG: AmbientMixerConfig = {
  enabled: false,
  masterVolume: 0.72,
  channels: {
    rain: { enabled: true, volume: 0.52 },
    "coffee-shop": { enabled: false, volume: 0.42 },
    "vinyl-crackle": { enabled: true, volume: 0.34 },
    library: { enabled: false, volume: 0.48 },
    fireplace: { enabled: false, volume: 0.46 },
  },
};

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, Number(value.toFixed(2))));
}

export function sanitizeAmbientMixerConfig(raw: unknown): AmbientMixerConfig {
  const input =
    raw && typeof raw === "object" ? (raw as Partial<AmbientMixerConfig>) : {};
  const rawChannels =
    input.channels && typeof input.channels === "object"
      ? (input.channels as Partial<Record<AmbientChannelId, Partial<AmbientChannelState>>>)
      : {};

  const channels = {} as Record<AmbientChannelId, AmbientChannelState>;
  for (const meta of AMBIENT_CHANNELS) {
    const defaults = DEFAULT_AMBIENT_MIXER_CONFIG.channels[meta.id];
    const ch = rawChannels[meta.id];
    channels[meta.id] = {
      enabled: typeof ch?.enabled === "boolean" ? ch.enabled : defaults.enabled,
      volume: clampUnit(ch?.volume, defaults.volume),
    };
  }

  return {
    enabled:
      typeof input.enabled === "boolean"
        ? input.enabled
        : DEFAULT_AMBIENT_MIXER_CONFIG.enabled,
    masterVolume: clampUnit(
      input.masterVolume,
      DEFAULT_AMBIENT_MIXER_CONFIG.masterVolume,
    ),
    channels,
  };
}

export function loadAmbientMixerConfig(): AmbientMixerConfig {
  if (typeof window === "undefined") return DEFAULT_AMBIENT_MIXER_CONFIG;
  try {
    const raw = window.localStorage.getItem(AMBIENT_MIXER_STORAGE_KEY);
    if (!raw) return DEFAULT_AMBIENT_MIXER_CONFIG;
    return sanitizeAmbientMixerConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_AMBIENT_MIXER_CONFIG;
  }
}

export function saveAmbientMixerConfig(config: AmbientMixerConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      AMBIENT_MIXER_STORAGE_KEY,
      JSON.stringify(config),
    );
  } catch {
    // Ignore storage errors
  }
}

export function hasAudibleAmbientChannel(config: AmbientMixerConfig): boolean {
  if (!config.enabled || config.masterVolume <= 0.005) return false;
  return AMBIENT_CHANNELS.some((meta) => {
    const ch = config.channels[meta.id];
    return ch?.enabled && ch.volume > 0.005;
  });
}

// Deterministic pseudo-random helper for repeatable organic sound buffers
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function applySeamlessCrossfade(
  data: Float32Array,
  sampleRate: number,
  fadeSeconds = 0.2,
): void {
  const fadeSamples = Math.min(
    Math.floor(data.length / 4),
    Math.floor(sampleRate * fadeSeconds),
  );
  if (fadeSamples <= 1) return;

  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    const gainIn = Math.sin(t * Math.PI * 0.5);
    const gainOut = Math.cos(t * Math.PI * 0.5);
    const tailIdx = data.length - fadeSamples + i;
    const blended = data[i] * gainIn + data[tailIdx] * gainOut;
    data[i] = blended;
    data[tailIdx] = blended * 0.96;
  }
}

function buildRainBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 8);
  const buffer = ctx.createBuffer(2, length, sr);
  const rng = createRng(104729);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let lp = 0;
    let droplet = 0;
    const phaseShift = ch * 1.4;

    for (let i = 0; i < length; i++) {
      const white = rng() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const pink = b0 + b1 + b2 + white * 0.09;

      // Smooth warm rainfall tone
      lp = lp * 0.84 + pink * 0.16;

      // Gentle falling-drop shimmer
      if (rng() < 0.00055) {
        droplet += (rng() * 0.45 + 0.15) * (rng() < 0.5 ? -1 : 1);
      }
      droplet *= 0.988;

      const swell =
        0.86 +
        0.14 * Math.sin((i / sr) * Math.PI * 2 * (1 / 8) + phaseShift);
      out[i] = Math.max(-0.9, Math.min(0.9, (lp * 0.55 + droplet * 0.25) * swell));
    }

    applySeamlessCrossfade(out, sr, 0.25);
  }
  return buffer;
}

function buildCoffeeShopBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 9);
  const buffer = ctx.createBuffer(2, length, sr);
  const rng = createRng(48271);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let bpLow = 0;
    let bpState = 0;
    let clinkEnv = 0;
    let clinkFreq = 2150;
    let clinkPhase = 0;
    const panOffset = ch === 0 ? 0 : 2.1;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const white = rng() * 2 - 1;
      b0 = 0.996 * b0 + white * 0.036;
      b1 = 0.975 * b1 + white * 0.045;
      const warmNoise = b0 + b1;

      // Muffled café chatter band (~240Hz-620Hz warmth)
      bpLow = bpLow * 0.93 + warmNoise * 0.07;
      bpState = bpState * 0.982 + (warmNoise - bpLow) * 0.018;

      const murmurA = 0.65 + 0.35 * Math.sin(t * 1.15 + panOffset);
      const murmurB = 0.72 + 0.28 * Math.sin(t * 2.05 + panOffset * 1.7);
      const chatterBed = (bpLow * 0.8 + bpState * 1.65) * murmurA * murmurB;

      // Sparse distant cup / spoon clink
      if (rng() < 0.000042) {
        clinkEnv = 0.14 + rng() * 0.08;
        clinkFreq = 1850 + rng() * 950;
        clinkPhase = 0;
      }
      let clink = 0;
      if (clinkEnv > 0.0004) {
        clinkPhase += (2 * Math.PI * clinkFreq) / sr;
        clink =
          (Math.sin(clinkPhase) + 0.45 * Math.sin(clinkPhase * 1.52)) *
          clinkEnv;
        clinkEnv *= 0.9987;
      }

      out[i] = Math.max(-0.9, Math.min(0.9, chatterBed * 0.95 + clink));
    }

    applySeamlessCrossfade(out, sr, 0.3);
  }
  return buffer;
}

function buildVinylCrackleBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 7);
  const buffer = ctx.createBuffer(2, length, sr);
  const rng = createRng(99137);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let brown = 0;
    let dustTick = 0;
    let warmPop = 0;

    for (let i = 0; i < length; i++) {
      const white = rng() * 2 - 1;
      brown = (brown + 0.025 * white) / 1.025;

      // Tiny surface crackle
      if (rng() < 0.0018) {
        dustTick += (rng() < 0.5 ? 1 : -1) * (0.14 + rng() * 0.32);
      }
      dustTick *= 0.89;

      // Occasional deeper warm needle pop
      if (rng() < 0.00018) {
        warmPop += (rng() < 0.5 ? 1 : -1) * (0.28 + rng() * 0.25);
      }
      warmPop *= 0.97;

      const sample = brown * 0.28 + dustTick * 0.58 + warmPop * 0.36;
      out[i] = Math.max(-0.85, Math.min(0.85, sample));
    }

    applySeamlessCrossfade(out, sr, 0.2);
  }
  return buffer;
}

function buildLibraryBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 9);
  const buffer = ctx.createBuffer(2, length, sr);
  const rng = createRng(63419);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let roomAir = 0;
    let hush = 0;
    let pageEnv = 0;
    let pageBrush = 0;

    for (let i = 0; i < length; i++) {
      const white = rng() * 2 - 1;
      roomAir = roomAir * 0.992 + white * 0.008;
      hush = hush * 0.94 + roomAir * 0.06;

      // Gentle occasional distant page turn rustle
      if (rng() < 0.000035 && pageEnv < 0.01) {
        pageEnv = 0.24 + rng() * 0.14;
      }
      let page = 0;
      if (pageEnv > 0.001) {
        pageBrush = pageBrush * 0.72 + white * 0.28;
        page = pageBrush * pageEnv;
        pageEnv *= 0.9993;
      }

      out[i] = Math.max(-0.85, Math.min(0.85, hush * 1.4 + page * 0.42));
    }

    applySeamlessCrossfade(out, sr, 0.3);
  }
  return buffer;
}

function buildFireplaceBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 8);
  const buffer = ctx.createBuffer(2, length, sr);
  const rng = createRng(77513);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let roar = 0;
    let roarSmooth = 0;
    let crackle = 0;
    let snap = 0;
    const flickerOffset = ch * 1.8;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const white = rng() * 2 - 1;

      // Warm low hearth draft
      roar = (roar + 0.032 * white) / 1.032;
      roarSmooth = roarSmooth * 0.95 + roar * 0.05;

      const flicker =
        0.74 +
        0.16 * Math.sin(t * 2.3 + flickerOffset) +
        0.1 * Math.sin(t * 5.1 + flickerOffset);

      // Dry ember crackles
      if (rng() < 0.0013) {
        crackle += (rng() < 0.5 ? 1 : -1) * (0.2 + rng() * 0.42);
      }
      crackle *= 0.92;

      // Occasional sharp wood pop
      if (rng() < 0.00014) {
        snap += (rng() < 0.5 ? 1 : -1) * (0.45 + rng() * 0.35);
      }
      snap *= 0.955;

      const sample = roarSmooth * 1.25 * flicker + crackle * 0.4 + snap * 0.46;
      out[i] = Math.max(-0.9, Math.min(0.9, sample));
    }

    applySeamlessCrossfade(out, sr, 0.25);
  }
  return buffer;
}

interface ChannelGraph {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private channels = new Map<AmbientChannelId, ChannelGraph>();
  private suspendTimer: number | null = null;
  private lastConfig: AmbientMixerConfig = DEFAULT_AMBIENT_MIXER_CONFIG;
  private lastOutsideBooth = true;
  private waitingForGesture = false;
  private statusListeners = new Set<() => void>();

  public subscribeStatus(listener: () => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.statusListeners) {
      listener();
    }
  }

  public isWaitingForGesture(): boolean {
    return this.waitingForGesture;
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.2;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.compressor = compressor;
    this.masterGain = masterGain;

    ctx.addEventListener("statechange", () => {
      const nextWaiting =
        ctx.state === "suspended" &&
        this.lastOutsideBooth &&
        hasAudibleAmbientChannel(this.lastConfig);
      if (nextWaiting !== this.waitingForGesture) {
        this.waitingForGesture = nextWaiting;
        this.notifyListeners();
      }
    });

    const channelSpecs: Array<{
      id: AmbientChannelId;
      build: (c: AudioContext) => AudioBuffer;
      filterType: BiquadFilterType;
      freq: number;
      q: number;
    }> = [
      {
        id: "rain",
        build: buildRainBuffer,
        filterType: "lowpass",
        freq: 2200,
        q: 0.7,
      },
      {
        id: "coffee-shop",
        build: buildCoffeeShopBuffer,
        filterType: "lowpass",
        freq: 1950,
        q: 0.65,
      },
      {
        id: "vinyl-crackle",
        build: buildVinylCrackleBuffer,
        filterType: "highpass",
        freq: 220,
        q: 0.7,
      },
      {
        id: "library",
        build: buildLibraryBuffer,
        filterType: "lowpass",
        freq: 1450,
        q: 0.6,
      },
      {
        id: "fireplace",
        build: buildFireplaceBuffer,
        filterType: "lowpass",
        freq: 2600,
        q: 0.7,
      },
    ];

    for (const spec of channelSpecs) {
      const buffer = spec.build(ctx);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = spec.filterType;
      filter.frequency.value = spec.freq;
      filter.Q.value = spec.q;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(compressor);
      source.start(0);

      this.channels.set(spec.id, { source, filter, gain });
    }

    return ctx;
  }

  private clearSuspendTimer(): void {
    if (this.suspendTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  public sync(config: AmbientMixerConfig, isOutsideBooth: boolean): void {
    this.lastConfig = config;
    this.lastOutsideBooth = isOutsideBooth;

    const shouldPlay = isOutsideBooth && hasAudibleAmbientChannel(config);

    if (!shouldPlay && !this.ctx) {
      if (this.waitingForGesture) {
        this.waitingForGesture = false;
        this.notifyListeners();
      }
      return;
    }

    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    for (const meta of AMBIENT_CHANNELS) {
      const graph = this.channels.get(meta.id);
      if (!graph) continue;
      const chCfg = config.channels[meta.id];
      const targetChannelGain = chCfg?.enabled
        ? Math.max(0, Math.min(1, chCfg.volume)) * 0.75
        : 0;
      graph.gain.gain.setTargetAtTime(targetChannelGain, now, 0.08);
    }

    if (shouldPlay) {
      this.clearSuspendTimer();
      const targetMaster = Math.max(0, Math.min(1, config.masterVolume)) * 0.85;
      this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.14);

      if (ctx.state === "suspended") {
        void ctx
          .resume()
          .then(() => {
            if (this.waitingForGesture) {
              this.waitingForGesture = false;
              this.notifyListeners();
            }
          })
          .catch(() => {
            if (!this.waitingForGesture) {
              this.waitingForGesture = true;
              this.notifyListeners();
            }
          });

        if (ctx.state === "suspended" && !this.waitingForGesture) {
          this.waitingForGesture = true;
          this.notifyListeners();
        }
      } else if (this.waitingForGesture) {
        this.waitingForGesture = false;
        this.notifyListeners();
      }
    } else {
      if (this.waitingForGesture) {
        this.waitingForGesture = false;
        this.notifyListeners();
      }
      this.masterGain.gain.setTargetAtTime(0, now, 0.12);
      this.clearSuspendTimer();
      if (typeof window !== "undefined") {
        this.suspendTimer = window.setTimeout(() => {
          this.suspendTimer = null;
          if (!this.ctx) return;
          const stillSilent =
            !this.lastOutsideBooth || !hasAudibleAmbientChannel(this.lastConfig);
          if (stillSilent && this.ctx.state === "running") {
            void this.ctx.suspend().catch(() => {});
          }
        }, 520);
      }
    }
  }

  public unlockFromGesture(): void {
    const shouldPlay =
      this.lastOutsideBooth && hasAudibleAmbientChannel(this.lastConfig);
    if (!shouldPlay) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          this.waitingForGesture = false;
          this.notifyListeners();
          this.sync(this.lastConfig, this.lastOutsideBooth);
        })
        .catch(() => {});
    }
  }

  public dispose(): void {
    this.clearSuspendTimer();
    for (const graph of this.channels.values()) {
      try {
        graph.source.stop();
        graph.source.disconnect();
        graph.filter.disconnect();
        graph.gain.disconnect();
      } catch {
        // Ignore already stopped
      }
    }
    this.channels.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.compressor = null;
    this.masterGain = null;
  }
}

export const ambientAudioEngine = new AmbientAudioEngine();
