import type { HostDuo, HostPersona, HostVoiceName } from "../types";

export type HostVoiceGender = "male" | "female";

export type GeminiPrebuiltVoice = "Charon" | "Zephyr" | "Puck" | "Kore" | "Fenrir";

export interface HostVoiceOption {
  value: HostVoiceName;
  gender: HostVoiceGender;
  geminiVoice: GeminiPrebuiltVoice;
  voiceStyle: string;
  label: string;
  description: string;
  browserPitch: number;
  browserRate: number;
  neuralVoices: Array<{ voice: string; lang: string }>;
  preferredKeywords: string[];
  excludedKeywords: string[];
}

export const HOST_VOICE_OPTIONS: HostVoiceOption[] = [
  {
    value: "Charon",
    gender: "male",
    geminiVoice: "Charon",
    voiceStyle:
      "Warm American studio FM host, relaxed unhurried storytelling, natural conversational inflection, close-mic clarity",
    label: "Andrew · Warm Studio (Male · US)",
    description: "Relaxed FM storyteller tone",
    browserPitch: 0.94,
    browserRate: 0.97,
    neuralVoices: [
      { voice: "en-US-AndrewMultilingualNeural", lang: "en-US" },
      { voice: "en-US-BrianMultilingualNeural", lang: "en-US" },
      { voice: "en-US-SteffanNeural", lang: "en-US" },
      { voice: "en-US-GuyNeural", lang: "en-US" },
    ],
    preferredKeywords: [
      "andrew",
      "brian",
      "daniel",
      "guy",
      "oliver",
      "ryan",
      "george",
      "david",
      "mark",
      "google uk english male",
      "male",
    ],
    excludedKeywords: [
      "aria",
      "jenny",
      "ava",
      "emma",
      "michelle",
      "samantha",
      "zira",
      "hazel",
      "susan",
      "sonia",
      "libby",
      "karen",
      "moira",
      "serena",
      "google us english",
      "google uk english female",
      "female",
    ],
  },
  {
    value: "Zephyr",
    gender: "female",
    geminiVoice: "Zephyr",
    voiceStyle:
      "Bright natural American radio co-host, breezy upbeat timing, warm smile in the voice, effortless conversational flow",
    label: "Ava · Bright & Natural (Female · US)",
    description: "Easygoing, upbeat studio banter",
    browserPitch: 1.03,
    browserRate: 0.99,
    neuralVoices: [
      { voice: "en-US-AvaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-EmmaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-JennyNeural", lang: "en-US" },
      { voice: "en-US-AriaNeural", lang: "en-US" },
    ],
    preferredKeywords: [
      "emma",
      "aria",
      "jenny",
      "ava",
      "libby",
      "samantha",
      "hazel",
      "zira",
      "google uk english female",
      "google us english",
      "female",
    ],
    excludedKeywords: [
      "andrew",
      "brian",
      "daniel",
      "guy",
      "oliver",
      "ryan",
      "george",
      "david",
      "mark",
      "roger",
      "eric",
      "steffan",
      "christopher",
      "google uk english male",
      "male",
    ],
  },
  {
    value: "Puck",
    gender: "male",
    geminiVoice: "Puck",
    voiceStyle:
      "Quick-witted energetic American DJ, playful crisp delivery, lively banter timing without sounding shouty",
    label: "Brian · Energetic & Playful (Male · US)",
    description: "Quick-witted, lively host energy",
    browserPitch: 0.97,
    browserRate: 1.01,
    neuralVoices: [
      { voice: "en-US-BrianMultilingualNeural", lang: "en-US" },
      { voice: "en-US-AndrewMultilingualNeural", lang: "en-US" },
      { voice: "en-US-SteffanNeural", lang: "en-US" },
      { voice: "en-GB-RyanNeural", lang: "en-GB" },
    ],
    preferredKeywords: [
      "ryan",
      "steffan",
      "eric",
      "guy",
      "oliver",
      "mark",
      "daniel",
      "david",
      "google uk english male",
      "male",
    ],
    excludedKeywords: [
      "aria",
      "jenny",
      "ava",
      "emma",
      "michelle",
      "samantha",
      "zira",
      "hazel",
      "susan",
      "sonia",
      "libby",
      "karen",
      "moira",
      "serena",
      "google us english",
      "google uk english female",
      "female",
    ],
  },
  {
    value: "Kore",
    gender: "female",
    geminiVoice: "Kore",
    voiceStyle:
      "Smooth expressive late-night FM co-host, velvet conversational tone, thoughtful pacing with genuine warmth",
    label: "Emma · Smooth & Expressive (Female · US)",
    description: "Velvet late-night radio warmth",
    browserPitch: 1.01,
    browserRate: 0.96,
    neuralVoices: [
      { voice: "en-US-EmmaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-AvaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-MichelleNeural", lang: "en-US" },
      { voice: "en-GB-SoniaNeural", lang: "en-GB" },
    ],
    preferredKeywords: [
      "ava",
      "michelle",
      "serena",
      "moira",
      "sonia",
      "samantha",
      "karen",
      "aria",
      "jenny",
      "zira",
      "hazel",
      "google uk english female",
      "google us english",
      "female",
    ],
    excludedKeywords: [
      "andrew",
      "brian",
      "daniel",
      "guy",
      "oliver",
      "ryan",
      "george",
      "david",
      "mark",
      "roger",
      "eric",
      "steffan",
      "christopher",
      "google uk english male",
      "male",
    ],
  },
  {
    value: "Fenrir",
    gender: "male",
    geminiVoice: "Fenrir",
    voiceStyle:
      "Rich grounded baritone music historian, dry deadpan wit, relaxed late-night studio authority",
    label: "Guy · Rich Baritone (Male · US)",
    description: "Grounded, vinyl-historian cadence",
    browserPitch: 0.91,
    browserRate: 0.95,
    neuralVoices: [
      { voice: "en-US-BrianMultilingualNeural", lang: "en-US" },
      { voice: "en-US-AndrewMultilingualNeural", lang: "en-US" },
      { voice: "en-US-GuyNeural", lang: "en-US" },
      { voice: "en-US-RogerNeural", lang: "en-US" },
    ],
    preferredKeywords: [
      "roger",
      "brian",
      "george",
      "eric",
      "daniel",
      "andrew",
      "david",
      "oliver",
      "google uk english male",
      "male",
    ],
    excludedKeywords: [
      "aria",
      "jenny",
      "ava",
      "emma",
      "michelle",
      "samantha",
      "zira",
      "hazel",
      "susan",
      "sonia",
      "libby",
      "karen",
      "moira",
      "serena",
      "google us english",
      "google uk english female",
      "female",
    ],
  },
  {
    value: "Aria",
    gender: "female",
    geminiVoice: "Zephyr",
    voiceStyle:
      "Crisp witty pop-culture host, expressive sparkling inflection, agile comedic timing",
    label: "Aria · Crisp & Witty (Female · US)",
    description: "Dynamic, expressive studio spark",
    browserPitch: 1.04,
    browserRate: 1.0,
    neuralVoices: [
      { voice: "en-US-AvaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-EmmaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-AriaNeural", lang: "en-US" },
      { voice: "en-US-JennyNeural", lang: "en-US" },
    ],
    preferredKeywords: ["aria", "ava", "jenny", "emma", "female"],
    excludedKeywords: ["andrew", "brian", "guy", "ryan", "male"],
  },
  {
    value: "Jenny",
    gender: "female",
    geminiVoice: "Kore",
    voiceStyle:
      "Warm candid American morning-show host, sunny conversational energy, natural approachable phrasing",
    label: "Jenny · Upbeat Morning Host (Female · US)",
    description: "Warm, sunny conversational flow",
    browserPitch: 1.03,
    browserRate: 1.0,
    neuralVoices: [
      { voice: "en-US-EmmaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-AvaMultilingualNeural", lang: "en-US" },
      { voice: "en-US-JennyNeural", lang: "en-US" },
      { voice: "en-US-MichelleNeural", lang: "en-US" },
    ],
    preferredKeywords: ["jenny", "michelle", "ava", "samantha", "female"],
    excludedKeywords: ["andrew", "brian", "guy", "ryan", "male"],
  },
  {
    value: "Steffan",
    gender: "male",
    geminiVoice: "Charon",
    voiceStyle:
      "Smooth modern indie night-shift radio host, understated cool warmth, close-mic conversational rhythm",
    label: "Steffan · Indie Night Host (Male · US)",
    description: "Smooth, modern late-night delivery",
    browserPitch: 0.95,
    browserRate: 0.97,
    neuralVoices: [
      { voice: "en-US-AndrewMultilingualNeural", lang: "en-US" },
      { voice: "en-US-SteffanNeural", lang: "en-US" },
      { voice: "en-US-BrianMultilingualNeural", lang: "en-US" },
      { voice: "en-US-ChristopherNeural", lang: "en-US" },
    ],
    preferredKeywords: ["steffan", "christopher", "eric", "andrew", "male"],
    excludedKeywords: ["aria", "jenny", "ava", "emma", "female"],
  },
  {
    value: "Sonia",
    gender: "female",
    geminiVoice: "Kore",
    voiceStyle:
      "Polished British London radio host with subtle UK accent, poised articulate wit, crisp studio warmth",
    label: "Sonia · Polished British FM (Female · UK)",
    description: "Crisp London booth sophistication",
    browserPitch: 1.02,
    browserRate: 0.98,
    neuralVoices: [
      { voice: "en-GB-SoniaNeural", lang: "en-GB" },
      { voice: "en-GB-LibbyNeural", lang: "en-GB" },
      { voice: "en-US-EmmaMultilingualNeural", lang: "en-US" },
    ],
    preferredKeywords: ["sonia", "libby", "google uk english female", "female"],
    excludedKeywords: ["ryan", "thomas", "george", "google uk english male", "male"],
  },
  {
    value: "Ryan",
    gender: "male",
    geminiVoice: "Puck",
    voiceStyle:
      "Charismatic British music-nerd host with natural UK accent, sharp dry humor, nimble conversational pacing",
    label: "Ryan · Charismatic British (Male · UK)",
    description: "Sharp UK music-nerd banter",
    browserPitch: 0.96,
    browserRate: 0.99,
    neuralVoices: [
      { voice: "en-GB-RyanNeural", lang: "en-GB" },
      { voice: "en-GB-ThomasNeural", lang: "en-GB" },
      { voice: "en-US-BrianMultilingualNeural", lang: "en-US" },
    ],
    preferredKeywords: ["ryan", "thomas", "daniel", "oliver", "google uk english male", "male"],
    excludedKeywords: ["sonia", "libby", "google uk english female", "female"],
  },
  {
    value: "Natasha",
    gender: "female",
    geminiVoice: "Zephyr",
    voiceStyle:
      "Sunny Australian coastal radio host with natural Australian accent, breezy candid storytelling, warm laugh",
    label: "Natasha · Sunny Australian (Female · AU)",
    description: "Breezy, candid coastal radio",
    browserPitch: 1.02,
    browserRate: 0.99,
    neuralVoices: [
      { voice: "en-AU-NatashaNeural", lang: "en-AU" },
      { voice: "en-CA-ClaraNeural", lang: "en-CA" },
      { voice: "en-US-AvaMultilingualNeural", lang: "en-US" },
    ],
    preferredKeywords: ["natasha", "karen", "clara", "female"],
    excludedKeywords: ["william", "liam", "andrew", "male"],
  },
  {
    value: "William",
    gender: "male",
    geminiVoice: "Fenrir",
    voiceStyle:
      "Laid-back Australian crate digger with relaxed Melbourne accent, friendly rhythm, warm easygoing banter",
    label: "William · Laid-back Aussie (Male · AU)",
    description: "Easygoing Melbourne crate digger",
    browserPitch: 0.94,
    browserRate: 0.97,
    neuralVoices: [
      { voice: "en-AU-WilliamNeural", lang: "en-AU" },
      { voice: "en-CA-LiamNeural", lang: "en-CA" },
      { voice: "en-US-AndrewMultilingualNeural", lang: "en-US" },
    ],
    preferredKeywords: ["william", "liam", "george", "daniel", "male"],
    excludedKeywords: ["natasha", "karen", "clara", "female"],
  },
];

export interface HostDuoPreset {
  id: string;
  title: string;
  tagline: string;
  hosts: HostDuo;
}

export const DEFAULT_HOST_DUO: HostDuo = [
  {
    name: "Alex",
    persona:
      "Sharp-eared studio geek and trivia hoarder who lights up over weird recording accidents, drum tones, and liner-note lore—prone to hilarious rabbit holes until Sam reels him back in.",
    voice: "Charon",
  },
  {
    name: "Sam",
    persona:
      "Quick-witted, deadpan-funny co-host with sharp cultural instincts, affectionate teasing, and vivid slice-of-life stories—keeps Alex grounded and breaks into easy laughs when a joke lands.",
    voice: "Zephyr",
  },
];

export const HOST_DUO_PRESETS: HostDuoPreset[] = [
  {
    id: "alex-sam",
    title: "Alex & Sam",
    tagline: "Studio nerds with sharp banter",
    hosts: DEFAULT_HOST_DUO,
  },
  {
    id: "maya-leo",
    title: "Maya & Leo",
    tagline: "Late-night crate diggers & storytellers",
    hosts: [
      {
        name: "Maya",
        persona:
          "Poetic, razor-smart midnight crate digger with an encyclopedic memory for soul samples, chord changes, and nocturnal stories—dry humor, warm laugh, zero patience for radio clichés.",
        voice: "Kore",
      },
      {
        name: "Leo",
        persona:
          "Velvet-voiced raconteur who collects obscure session folklore, tour-bus myths, and 2am diner memories—unhurried cadence, sly smirk, always finds the human thread between songs.",
        voice: "Steffan",
      },
    ],
  },
  {
    id: "zoe-kai",
    title: "Zoe & Kai",
    tagline: "Chaotic pop-culture besties",
    hosts: [
      {
        name: "Zoe",
        persona:
          "Unfiltered, whip-smart pop obsessive with hyper-specific observations, iconic lyric callouts, and infectious laughs—teases Kai mercilessly about his guilty-pleasure playlists.",
        voice: "Aria",
      },
      {
        name: "Kai",
        persona:
          "Fast-talking DJ and beat-head who spots clever samples, bizarre chart coincidences, and chaotic concert stories—fires back at Zoe with quick one-liners and shameless enthusiasm.",
        voice: "Puck",
      },
    ],
  },
  {
    id: "devon-priya",
    title: "Devon & Priya",
    tagline: "Dry-wit vinyl historians",
    hosts: [
      {
        name: "Devon",
        persona:
          "Dry-humored analog obsessive who knows which mic was taped to which stairwell in 1977—gruff warmth, sneaky deadpan punchlines, and genuine awe for studio craft.",
        voice: "Fenrir",
      },
      {
        name: "Priya",
        persona:
          "Brilliant cultural critic and storyteller who connects musical revolutions, artist rivalries, and turning points with effortless wit, sharp phrasing, and warm bursts of laughter.",
        voice: "Sonia",
      },
    ],
  },
  {
    id: "cleo-jude",
    title: "Cleo & Jude",
    tagline: "Story-first morning show comedy",
    hosts: [
      {
        name: "Cleo",
        persona:
          "Dramatic, hilariously candid storyteller who turns every song into a relatable life confession, laughs easily, and drops unexpectedly sharp cultural takes.",
        voice: "Jenny",
      },
      {
        name: "Jude",
        persona:
          "Deadpan sidekick with impeccable comedic timing, weird music-history fun facts, and playful skepticism—plays straight man to Cleo until he finally cracks up.",
        voice: "Ryan",
      },
    ],
  },
  {
    id: "nora-mateo",
    title: "Nora & Mateo",
    tagline: "Cosmopolitan grooves & tour tales",
    hosts: [
      {
        name: "Nora",
        persona:
          "World-traveling tastemaker who weaves vivid festival memories, backstage tales, and cross-genre connections with effortless warmth and a sly sense of humor.",
        voice: "Natasha",
      },
      {
        name: "Mateo",
        persona:
          "Curious rhythm hunter and percussion nerd who geeks out on basslines, unexpected collaborations, and rhythmic surprises, always bringing upbeat charm and easy laughs.",
        voice: "William",
      },
    ],
  },
];

const VALID_VOICES = new Set<HostVoiceName>([
  "Charon",
  "Zephyr",
  "Puck",
  "Kore",
  "Fenrir",
  "Aria",
  "Jenny",
  "Steffan",
  "Sonia",
  "Ryan",
  "Natasha",
  "William",
]);

function sanitizeSingleHost(
  candidate: Partial<HostPersona> | undefined,
  fallback: HostPersona,
): HostPersona {
  const rawName =
    typeof candidate?.name === "string"
      ? candidate.name.replace(/[\r\n:[\]*`]/g, " ").replace(/\s+/g, " ").trim()
      : "";
  const name = (rawName || fallback.name).slice(0, 24);

  const rawPersona =
    typeof candidate?.persona === "string"
      ? candidate.persona.replace(/[\r\n]/g, " ").replace(/\s+/g, " ").trim()
      : "";
  const persona = (rawPersona || fallback.persona).slice(0, 260);

  const voice = VALID_VOICES.has(candidate?.voice as HostVoiceName)
    ? (candidate?.voice as HostVoiceName)
    : fallback.voice;

  const rawSpeed =
    typeof candidate?.speed === "number" && Number.isFinite(candidate.speed)
      ? Math.max(0.85, Math.min(1.2, candidate.speed))
      : 1.0;
  const rawPitch =
    typeof candidate?.pitch === "number" && Number.isFinite(candidate.pitch)
      ? Math.max(0.85, Math.min(1.2, candidate.pitch))
      : 1.0;

  return {
    name,
    persona,
    voice,
    speed: Number(rawSpeed.toFixed(2)),
    pitch: Number(rawPitch.toFixed(2)),
  };
}

export function sanitizeHostDuo(raw: unknown): HostDuo {
  const arr = Array.isArray(raw) ? raw : [];
  const hostA = sanitizeSingleHost(
    arr[0] as Partial<HostPersona> | undefined,
    DEFAULT_HOST_DUO[0],
  );
  const hostB = sanitizeSingleHost(
    arr[1] as Partial<HostPersona> | undefined,
    DEFAULT_HOST_DUO[1],
  );

  // Keep both speaker names distinct so multi-speaker TTS & dialogue turns never collide
  if (hostA.name.toLowerCase() === hostB.name.toLowerCase()) {
    hostB.name = `${hostB.name.slice(0, 21)} 2`;
  }

  return [hostA, hostB];
}

export function getVoiceOption(voice: HostVoiceName): HostVoiceOption {
  return (
    HOST_VOICE_OPTIONS.find((opt) => opt.value === voice) ??
    HOST_VOICE_OPTIONS[0]
  );
}

export function buildHostVoiceStyle(host: HostPersona): string {
  const opt = getVoiceOption(host.voice);
  const cues: string[] = [opt.voiceStyle];

  const speed = host.speed ?? 1.0;
  if (speed >= 1.08) {
    cues.push("brisk lively pace");
  } else if (speed <= 0.92) {
    cues.push("calm unhurried pace");
  }

  const pitch = host.pitch ?? 1.0;
  if (pitch >= 1.08) {
    cues.push("slightly brighter tone");
  } else if (pitch <= 0.92) {
    cues.push("slightly deeper warm register");
  }

  const personaSnippet = host.persona
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  if (personaSnippet) {
    cues.push(personaSnippet);
  }

  return cues.join("; ").slice(0, 260);
}

const MALE_VOICE_NAMES = [
  "andrew",
  "brian",
  "daniel",
  "guy",
  "oliver",
  "ryan",
  "george",
  "david",
  "mark",
  "roger",
  "eric",
  "steffan",
  "christopher",
  "arthur",
  "thomas",
  "liam",
  "richard",
  "james",
  "google uk english male",
];

const FEMALE_VOICE_NAMES = [
  "ava",
  "emma",
  "aria",
  "jenny",
  "michelle",
  "samantha",
  "zira",
  "hazel",
  "susan",
  "sonia",
  "libby",
  "karen",
  "moira",
  "serena",
  "victoria",
  "kathy",
  "clara",
  "natasha",
  "tessa",
  "fiona",
  "google us english",
  "google uk english female",
];

const ROBOTIC_VOICE_NAMES = [
  "espeak",
  "festival",
  "mbrola",
  "fred",
  "albert",
  "bad news",
  "bahh",
  "bells",
  "boing",
  "bubbles",
  "cellos",
  "deranged",
  "good news",
  "hysterical",
  "junior",
  "kathy",
  "organ",
  "princess",
  "ralph",
  "trinoids",
  "whisper",
  "zarvox",
];

export function detectBrowserVoiceGender(
  voice: Pick<SpeechSynthesisVoice, "name">,
): HostVoiceGender | "unknown" {
  const lower = voice.name.toLowerCase();
  if (/\bfemale\b/.test(lower)) return "female";
  if (/\bmale\b/.test(lower)) return "male";
  if (FEMALE_VOICE_NAMES.some((kw) => lower.includes(kw))) return "female";
  if (MALE_VOICE_NAMES.some((kw) => lower.includes(kw))) return "male";
  return "unknown";
}

export function scoreBrowserVoiceNaturalness(
  voice: Pick<SpeechSynthesisVoice, "name" | "lang" | "localService">,
): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (lang.startsWith("en-us")) score += 8;
  else if (lang.startsWith("en-gb")) score += 6;
  else if (lang.startsWith("en")) score += 4;

  const naturalBoosts = [
    "natural",
    "neural",
    "online",
    "multilingual",
    "enhanced",
    "premium",
    "google",
    "andrew",
    "ava",
    "brian",
    "emma",
    "aria",
    "jenny",
    "guy",
    "ryan",
    "sonia",
    "samantha",
    "daniel",
    "karen",
    "moira",
    "serena",
    "oliver",
  ];
  for (const kw of naturalBoosts) {
    if (name.includes(kw)) score += 32;
  }

  for (const kw of ROBOTIC_VOICE_NAMES) {
    if (name.includes(kw)) score -= 140;
  }

  if (!voice.localService) score += 14;
  return score;
}

export function scoreBrowserVoiceForHost(
  voice: SpeechSynthesisVoice,
  host: HostPersona,
): number {
  const option = getVoiceOption(host.voice);
  const name = voice.name.toLowerCase();
  let score = scoreBrowserVoiceNaturalness(voice);

  const detectedGender = detectBrowserVoiceGender(voice);
  if (detectedGender === option.gender) {
    score += 180;
  } else if (detectedGender !== "unknown") {
    score -= 220;
  }

  for (const kw of option.preferredKeywords) {
    if (name.includes(kw)) score += 26;
  }
  for (const kw of option.excludedKeywords) {
    if (name.includes(kw)) score -= 110;
  }
  return score;
}

export function pickBrowserSpeechVoice(
  voices: SpeechSynthesisVoice[],
  host: HostPersona,
  avoidVoiceURI?: string,
): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  if (english.length === 0) return null;

  const sorted = [...english].sort(
    (a, b) => scoreBrowserVoiceForHost(b, host) - scoreBrowserVoiceForHost(a, host),
  );
  if (avoidVoiceURI) {
    const distinct = sorted.find((v) => v.voiceURI !== avoidVoiceURI);
    if (distinct) return distinct;
  }
  return sorted[0] ?? null;
}

export function pickBrowserSpeechDuo(
  voices: SpeechSynthesisVoice[],
  hosts: HostDuo,
): {
  voiceA: SpeechSynthesisVoice | null;
  voiceB: SpeechSynthesisVoice | null;
  singleVoice: boolean;
  hasEnglishVoice: boolean;
} {
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  if (english.length === 0) {
    return {
      voiceA: null,
      voiceB: null,
      singleVoice: true,
      hasEnglishVoice: false,
    };
  }

  const voiceA = pickBrowserSpeechVoice(english, hosts[0]);
  const voiceB =
    pickBrowserSpeechVoice(english, hosts[1], voiceA?.voiceURI) ?? voiceA;

  return {
    voiceA,
    voiceB,
    singleVoice: !voiceA || voiceA.voiceURI === voiceB?.voiceURI,
    hasEnglishVoice: true,
  };
}

export function computeBrowserSpeechProsody(
  host: HostPersona,
  chosenVoice: SpeechSynthesisVoice | null,
  singleVoice: boolean,
  slot: "A" | "B",
): { rate: number; pitch: number } {
  const option = getVoiceOption(host.voice);
  const hostSpeed = host.speed ?? 1.0;
  const hostPitch = host.pitch ?? 1.0;

  const baseRate = singleVoice
    ? slot === "A"
      ? 0.96
      : 1.01
    : Math.max(0.93, Math.min(1.03, option.browserRate));
  const rate = Number(
    Math.max(0.84, Math.min(1.22, baseRate * hostSpeed)).toFixed(2),
  );

  const detectedGender = chosenVoice
    ? detectBrowserVoiceGender(chosenVoice)
    : "unknown";
  let basePitch: number;
  if (singleVoice) {
    basePitch = option.gender === "male" ? 0.92 : 1.06;
  } else if (
    detectedGender !== "unknown" &&
    detectedGender !== option.gender
  ) {
    basePitch = option.gender === "male" ? 0.9 : 1.08;
  } else {
    basePitch = option.browserPitch;
  }

  const pitch = Number(
    Math.max(0.82, Math.min(1.22, basePitch * hostPitch)).toFixed(2),
  );

  return { rate, pitch };
}

function escapeRegExpForHost(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripSpeakerTagPrefix(raw: string, hostNames: string[]): string {
  let current = raw.trim();
  const candidates = Array.from(
    new Set(
      hostNames
        .flatMap((name) => {
          const trimmed = name.trim();
          if (!trimmed) return [];
          const firstWord = trimmed.split(/\s+/)[0] ?? "";
          return firstWord.length >= 2 && firstWord.toLowerCase() !== trimmed.toLowerCase()
            ? [trimmed, firstWord]
            : [trimmed];
        })
        .concat(["Host A", "Host B", "Host", "Speaker 1", "Speaker 2", "Speaker A", "Speaker B", "DJ"]),
    ),
  )
    .filter((n) => n.length >= 2)
    .sort((a, b) => b.length - a.length);

  if (candidates.length === 0) return current;
  const namesAlt = candidates.map(escapeRegExpForHost).join("|");
  const prefixRegex = new RegExp(
    `^(?:\\*{1,2}|["'\\[]\\s*)?(?:DJ\\s+)?(?:${namesAlt})(?:\\s*\\])?\\*{0,2}\\s*(?::|(?:\\s*[—–-]\\s+))\\s*["']?`,
    "i",
  );
  for (let pass = 0; pass < 3; pass++) {
    const next = current.replace(prefixRegex, "").trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

/**
 * Converts expressive Gemini voice markup and written liner-note typography into
 * natural, un-robotic spoken prose for neural & browser backup voices.
 */
export function humanizeSpokenCueText(
  text: string,
  hostNames: string[] = [],
): string {
  let cleaned = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    // Remove bracketed stage directions and markdown formatting
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\*+/g, "")
    // Strip leading speaker tags if they leaked in before cues
    .trim();

  cleaned = stripSpeakerTagPrefix(cleaned, hostNames);

  // Never insert robotic literal "Haha, " or "Mm-hmm, " into neural TTS
  cleaned = cleaned
    .replace(/^\s*(?:<(?:laugh|chuckle|breath|sigh)>)\s*/gi, "")
    .replace(/<(?:laugh|chuckle)>/gi, "... ")
    .replace(/^\s*<gasp>\s*(?=(?:oh|wait|whoa|wow|no|hey|really|seriously)\b)/gi, "")
    .replace(/^\s*<gasp>\s*/gi, "Oh... ")
    .replace(/<gasp>/gi, "... ")
    .replace(/<(?:breath|sigh)>/gi, "... ")
    .replace(/\|oh\|\s*(?=oh\b)/gi, "")
    .replace(/\|yeah\|\s*(?=yeah|yep|yes\b)/gi, "")
    .replace(/\|right\|\s*(?=right\b)/gi, "")
    .replace(/\|mhm\|\s*(?=(?:yeah|right|i\b|it\b|that\b|you\b))/gi, "")
    .replace(/\|(yeah|mhm|oh|uh-huh|right)\|/gi, (_m, tok: string) => {
      const lower = tok.toLowerCase();
      if (lower === "mhm") return "Right, ";
      if (lower === "uh-huh") return "Yeah, ";
      return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}, `;
    })
    .replace(/\|([a-zA-Z-]{1,14})\|/g, "$1")
    .replace(/<[^>]+>/g, "");

  // Normalize spoken music & study phrasing
  cleaned = cleaned
    // Unwrap quoted song/album titles so neural voices flow across titles cleanly
    .replace(/(^|[\s(])"([^"\n]{2,90})"([.,!?;:)\s]|$)/g, "$1$2$3")
    // Convert em-dashes / double-hyphens to natural reflective breathing pauses
    .replace(/\s*(?:—|--)\s*/g, "... ")
    .replace(/\s+-\s+/g, "... ")
    // Expand written symbols & music abbreviations for smooth pronunciation
    .replace(/\bR\s*&\s*B\b/gi, "R and B")
    .replace(/\bD\s*&\s*B\b/gi, "drum and bass")
    .replace(/(\w)\s+&\s+(\w)/g, "$1 and $2")
    .replace(/\b(?:feat\.?|ft\.?)\s+/gi, "featuring ")
    .replace(/\bvs\.?\s+/gi, "versus ")
    .replace(/\bw\/\s+/gi, "with ")
    .replace(/\bapprox\.\s+/gi, "about ")
    .replace(/\b'?00s\b/gi, "two thousands")
    // Tighten ellipsis & punctuation spacing
    .replace(/\.{3,}/g, "...")
    .replace(/\.\.\.\s*[,.;]+/g, "...")
    .replace(/\s*,\s*\.\.\./g, "...")
    .replace(/,\s*,+/g, ",")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/^[,.;:\s]+/, "")
    .trim();

  cleaned = stripSpeakerTagPrefix(cleaned, hostNames);

  if (cleaned && !/[.!?]$/.test(cleaned)) {
    cleaned = `${cleaned}.`;
  }
  return cleaned;
}
