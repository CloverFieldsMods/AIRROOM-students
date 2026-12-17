import { useEffect, useMemo, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  getLoadingStageSummary,
  getNextQuoteIndex,
  INSPIRATIONAL_QUOTES,
  pickRandomQuoteIndex,
  type LoadingTaskItem,
} from "../lib/loadingScreen";
import type { BoothNoteScene } from "../lib/boothTiming";

export type BoothNoteMascotScene = BoothNoteScene;

interface BoothNoteLoadingScreenProps {
  open: boolean;
  scene: BoothNoteMascotScene;
  showName: string;
  hostLabel?: string;
  subtitle?: string | null;
  openingTrackTitle?: string | null;
  openingTrackArtist?: string | null;
  tasks?: readonly LoadingTaskItem[];
  prefersReducedMotion?: boolean;
}

function MusicNoteFace({
  cx,
  cy,
  withGlasses = false,
  gentleSmile = false,
}: {
  cx: number;
  cy: number;
  withGlasses?: boolean;
  gentleSmile?: boolean;
}) {
  return (
    <g>
      {/* Soft pastel peach blush cheeks */}
      <ellipse cx={cx - 16} cy={cy + 4.5} rx="4.6" ry="2.6" fill="#EB957D" opacity="0.78" />
      <ellipse cx={cx + 16} cy={cy + 4.5} rx="4.6" ry="2.6" fill="#EB957D" opacity="0.78" />

      {/* Big sparkling storybook eyes */}
      <g className="mascot-eyes">
        <circle cx={cx - 8.5} cy={cy - 1} r="4.1" fill="var(--ps-canvas)" />
        <circle cx={cx + 8.5} cy={cy - 1} r="4.1" fill="var(--ps-canvas)" />
        <circle cx={cx - 7.8} cy={cy - 0.8} r="2.1" fill="var(--ps-accent)" />
        <circle cx={cx + 9.2} cy={cy - 0.8} r="2.1" fill="var(--ps-accent)" />
        <circle cx={cx - 9.4} cy={cy - 2.3} r="1.05" fill="#FFFFFF" opacity="0.95" />
        <circle cx={cx + 7.6} cy={cy - 2.3} r="1.05" fill="#FFFFFF" opacity="0.95" />
      </g>

      {/* Round wire study spectacles */}
      {withGlasses && (
        <g fill="none" stroke="var(--ps-canvas)" strokeWidth="1.75" strokeLinecap="round">
          <circle
            cx={cx - 8.5}
            cy={cy - 1}
            r="6.2"
            fill="#CFE3EB"
            fillOpacity="0.22"
          />
          <circle
            cx={cx + 8.5}
            cy={cy - 1}
            r="6.2"
            fill="#CFE3EB"
            fillOpacity="0.22"
          />
          <path d={`M ${cx - 2.3} ${cy - 1.5} Q ${cx} ${cy - 3.4} ${cx + 2.3} ${cy - 1.5}`} />
          <line x1={cx - 14.7} y1={cy - 1.8} x2={cx - 20.5} y2={cy - 3.4} />
          <line x1={cx + 14.7} y1={cy - 1.8} x2={cx + 20.5} y2={cy - 3.4} />
        </g>
      )}

      {/* Happy curved smile */}
      <path
        d={
          gentleSmile
            ? `M ${cx - 4.2} ${cy + 5.2} Q ${cx} ${cy + 8.4} ${cx + 4.4} ${cy + 5.2}`
            : `M ${cx - 5.2} ${cy + 5} Q ${cx} ${cy + 9.4} ${cx + 5.4} ${cy + 4.8}`
        }
        fill="none"
        stroke="var(--ps-canvas)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </g>
  );
}

function MusicNoteStemAndFlag({
  stemX,
  bottomY,
  gradId,
}: {
  stemX: number;
  bottomY: number;
  gradId: string;
}) {
  return (
    <g>
      {/* Sweeping musical stem */}
      <path
        d={`M ${stemX} ${bottomY} L ${stemX} ${bottomY - 76} C ${stemX + 15} ${bottomY - 71} ${stemX + 30} ${bottomY - 62} ${stemX + 33} ${bottomY - 47} C ${stemX + 34} ${bottomY - 40} ${stemX + 29} ${bottomY - 34} ${stemX + 24} ${bottomY - 37} C ${stemX + 20} ${bottomY - 47} ${stemX + 12} ${bottomY - 53} ${stemX} ${bottomY - 56}`}
        fill="none"
        stroke="var(--ps-ink)"
        strokeWidth="6.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Pastel watercolor curved note flag */}
      <path
        d={`M ${stemX} ${bottomY - 75} C ${stemX + 16} ${bottomY - 69} ${stemX + 29} ${bottomY - 60} ${stemX + 32} ${bottomY - 46} C ${stemX + 21} ${bottomY - 53} ${stemX + 11} ${bottomY - 57} ${stemX} ${bottomY - 59} Z`}
        fill={`url(#${gradId})`}
        stroke="var(--ps-ink)"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {/* Delicate light brush sheen on flag */}
      <path
        d={`M ${stemX + 4} ${bottomY - 70} C ${stemX + 14} ${bottomY - 65} ${stemX + 22} ${bottomY - 59} ${stemX + 26} ${bottomY - 51}`}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.45"
      />
    </g>
  );
}

function WatercolorNoteCoffeeSvg() {
  return (
    <svg
      viewBox="0 0 240 190"
      className="w-48 h-38 sm:w-56 sm:h-44 select-none overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <filter id="wc-coffee-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>
        <linearGradient id="wc-coffee-sage" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#B8D8C6" />
          <stop offset="100%" stopColor="#77A994" />
        </linearGradient>
        <linearGradient id="wc-coffee-mug-band" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#A9CEBC" />
          <stop offset="55%" stopColor="#E9B89E" />
          <stop offset="100%" stopColor="#F0D395" />
        </linearGradient>
        <linearGradient id="wc-coffee-saucer" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F3DCC0" />
          <stop offset="100%" stopColor="#DEC0D3" />
        </linearGradient>
      </defs>

      {/* Soft pastel watercolor washes */}
      <g filter="url(#wc-coffee-blur)" opacity="0.44">
        <ellipse cx="90" cy="112" rx="46" ry="34" fill="#B5D6C5" />
        <ellipse cx="164" cy="122" rx="38" ry="28" fill="#F2C8B2" />
        <ellipse cx="128" cy="74" rx="34" ry="22" fill="#F5E1A4" />
      </g>

      {/* Soft sketchy paper desk lines */}
      <line
        x1="28"
        y1="160"
        x2="212"
        y2="160"
        stroke="var(--ps-ink)"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.28"
      />
      <line
        x1="58"
        y1="168"
        x2="182"
        y2="168"
        stroke="var(--ps-ink)"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.14"
      />

      {/* Ceramic saucer */}
      <ellipse
        cx="166"
        cy="155"
        rx="25"
        ry="5.2"
        fill="url(#wc-coffee-saucer)"
        stroke="#2E2C2A"
        strokeWidth="2.1"
      />

      {/* Soft drifting pastel grace note */}
      <g className="mascot-float-note">
        <path
          d="M 140 50 L 140 34 L 150 31 L 150 47"
          fill="none"
          stroke="#7AA995"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="137" cy="51" r="3.3" fill="#E69E87" />
        <circle cx="147" cy="48" r="3.3" fill="#E69E87" />
      </g>

      {/* Animated eighth-note buddy sipping coffee */}
      <g className="mascot-coffee-body">
        {/* Soft shadow pool */}
        <ellipse cx="88" cy="157" rx="28" ry="4.5" fill="var(--ps-ink)" opacity="0.11" />

        <MusicNoteStemAndFlag stemX={106} bottomY={118} gradId="wc-coffee-sage" />

        {/* Plump eighth-note oval body */}
        <ellipse
          cx="86"
          cy="126"
          rx="29"
          ry="22.5"
          transform="rotate(-14 86 126)"
          fill="var(--ps-ink)"
        />
        {/* Gentle watercolor glaze sheen on body */}
        <ellipse
          cx="79"
          cy="117"
          rx="18"
          ry="9"
          transform="rotate(-18 79 117)"
          fill="#FFFFFF"
          opacity="0.09"
        />

        {/* Relaxed left arm */}
        <path
          d="M 60 124 C 50 131 53 142 64 140"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        <MusicNoteFace cx={87} cy={125} />

        {/* Right arm + pastel watercolor mug lifting for a sip */}
        <g className="mascot-coffee-arm-mug">
          <path
            d="M 109 124 C 122 124 134 120 144 114"
            fill="none"
            stroke="var(--ps-ink)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />

          {/* Three rising watercolor steam curls */}
          <path
            d="M 157 90 C 154 83 160 77 157 70"
            fill="none"
            stroke="#8FBBA8"
            strokeWidth="2.1"
            strokeLinecap="round"
            className="mascot-steam-1"
          />
          <path
            d="M 166 89 C 170 81 163 75 167 68"
            fill="none"
            stroke="#E7A791"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.72"
            className="mascot-steam-2"
          />
          <path
            d="M 175 91 C 172 84 178 78 175 72"
            fill="none"
            stroke="#8FBBA8"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.65"
            className="mascot-steam-3"
          />

          {/* Ceramic mug handle */}
          <path
            d="M 181 106 C 190 106 190 123 181 123"
            fill="none"
            stroke="#2E2C2A"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Speckled pastel mug */}
          <path
            d="M 150 99 L 182 99 L 179 128 C 178.5 132 174 135 166 135 C 158 135 153.5 132 153 128 Z"
            fill="#FAF6EE"
            stroke="#2E2C2A"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M 151.5 110 L 180.5 110 L 179.5 120 L 152.5 120 Z"
            fill="url(#wc-coffee-mug-band)"
            opacity="0.92"
          />
          {/* Latte crema rim */}
          <ellipse cx="166" cy="99" rx="16" ry="3.8" fill="#2E2C2A" />
          <ellipse cx="166" cy="99.5" rx="12" ry="2.3" fill="#DCA05C" />
        </g>
      </g>
    </svg>
  );
}

function WatercolorNoteStudySvg() {
  return (
    <svg
      viewBox="0 0 240 190"
      className="w-48 h-38 sm:w-56 sm:h-44 select-none overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <filter id="wc-study-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>
        <linearGradient id="wc-study-sage" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#BCDCCA" />
          <stop offset="100%" stopColor="#7BAA96" />
        </linearGradient>
        <linearGradient id="wc-study-lamp" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#B8D7C6" />
          <stop offset="100%" stopColor="#85B39E" />
        </linearGradient>
        <linearGradient id="wc-study-book" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#EBBCAE" />
          <stop offset="100%" stopColor="#D9C5E2" />
        </linearGradient>
        <linearGradient id="wc-study-glow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F8DC88" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#F8DC88" stopOpacity="0.1" />
        </linearGradient>
      </defs>

      {/* Soft watercolor aura */}
      <g filter="url(#wc-study-blur)" opacity="0.44">
        <ellipse cx="64" cy="96" rx="34" ry="38" fill="#F5DFA0" />
        <ellipse cx="106" cy="122" rx="44" ry="30" fill="#BBD9CB" />
        <ellipse cx="168" cy="130" rx="42" ry="26" fill="#E9C7DA" />
      </g>

      {/* Warm breathing lamp light cone */}
      <polygon
        points="55,66 26,158 198,158 83,63"
        fill="url(#wc-study-glow)"
        className="mascot-lamp-glow"
      />

      {/* Sketchy desk baseline */}
      <line
        x1="24"
        y1="160"
        x2="216"
        y2="160"
        stroke="var(--ps-ink)"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.28"
      />
      <line
        x1="54"
        y1="168"
        x2="188"
        y2="168"
        stroke="var(--ps-ink)"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.14"
      />

      {/* Pastel gooseneck desk lamp */}
      <g>
        <path
          d="M 28 158 C 28 151 50 151 50 158 Z"
          fill="url(#wc-study-lamp)"
          stroke="#2E2C2A"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M 39 152 C 33 114 39 73 58 57"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M 50 58 C 56 46 76 47 84 64 L 52 67 Z"
          fill="url(#wc-study-lamp)"
          stroke="#2E2C2A"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <circle cx="69" cy="65" r="3.8" fill="#F8D26A" />
      </g>

      {/* Storybook sparkle */}
      <path
        d="M 192 50 L 194 56 L 200 58 L 194 60 L 192 66 L 190 60 L 184 58 L 190 56 Z"
        fill="#E5A287"
        className="mascot-study-sparkle"
      />

      {/* Open pastel storybook notebook */}
      <g>
        <rect
          x="120"
          y="144"
          width="88"
          height="13"
          rx="3"
          fill="url(#wc-study-book)"
          stroke="#2E2C2A"
          strokeWidth="2.1"
        />
        <path
          d="M 122 143 C 134 135 152 136 164 143 L 164 122 C 152 116 134 115 122 122 Z"
          fill="#FCF9F2"
          stroke="#2E2C2A"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M 164 143 C 176 136 194 135 206 143 L 206 122 C 194 115 176 116 164 122 Z"
          fill="#FCF9F2"
          stroke="#2E2C2A"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        {/* Dusty rose bookmark ribbon */}
        <path
          d="M 161 143 L 161 154 L 164 150.5 L 167 154 L 167 143 Z"
          fill="#E59C87"
          stroke="#2E2C2A"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Delicate handwritten-style lines */}
        <g stroke="#8E8B82" strokeWidth="1.5" strokeLinecap="round" opacity="0.65">
          <line x1="129" y1="126" x2="154" y2="126" />
          <line x1="129" y1="132" x2="150" y2="132" />
          <line x1="173" y1="126" x2="198" y2="126" />
          <line x1="173" y1="132" x2="194" y2="132" />
        </g>

        {/* Animated turning page */}
        <path
          d="M 164 142 C 175 134 189 133 197 138 L 197 118 C 189 113 175 114 164 122 Z"
          fill="#FAF6EC"
          stroke="#2E2C2A"
          strokeWidth="1.9"
          strokeLinejoin="round"
          className="mascot-study-page"
        />
      </g>

      {/* Studying eighth-note buddy */}
      <g className="mascot-study-body">
        <ellipse cx="97" cy="157" rx="28" ry="4.4" fill="var(--ps-ink)" opacity="0.11" />

        <MusicNoteStemAndFlag stemX={116} bottomY={118} gradId="wc-study-sage" />

        {/* Note body */}
        <ellipse
          cx="96"
          cy="126"
          rx="28.5"
          ry="22"
          transform="rotate(-12 96 126)"
          fill="var(--ps-ink)"
        />
        <ellipse
          cx="89"
          cy="117"
          rx="17"
          ry="8.5"
          transform="rotate(-16 89 117)"
          fill="#FFFFFF"
          opacity="0.09"
        />

        {/* Relaxed left arm */}
        <path
          d="M 70 124 C 60 131 63 141 74 140"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* Gently nodding head expression with round spectacles */}
        <g className="mascot-study-head">
          <MusicNoteFace cx={98} cy={125} withGlasses gentleSmile />
        </g>

        {/* Right arm scribbling with pastel wooden pencil */}
        <g className="mascot-study-pencil">
          <path
            d="M 119 125 C 129 127 136 127 142 125"
            fill="none"
            stroke="var(--ps-ink)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g transform="rotate(-32 146 122)">
            <rect
              x="164"
              y="108"
              width="6.5"
              height="5.5"
              rx="1.8"
              fill="#EDA199"
              stroke="#2E2C2A"
              strokeWidth="1.7"
            />
            <rect
              x="145"
              y="108"
              width="20"
              height="5.5"
              fill="#F1C96D"
              stroke="#2E2C2A"
              strokeWidth="1.7"
            />
            <polygon
              points="145,108 138,110.75 145,113.5"
              fill="#FAF3E2"
              stroke="#2E2C2A"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <circle cx="139" cy="110.75" r="1" fill="#2E2C2A" />
          </g>
        </g>
      </g>
    </svg>
  );
}

function WatercolorNoteVinylSvg() {
  return (
    <svg
      viewBox="0 0 240 190"
      className="w-48 h-38 sm:w-56 sm:h-44 select-none overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <filter id="wc-vinyl-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>
        <linearGradient id="wc-vinyl-sage" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#B8D8C6" />
          <stop offset="100%" stopColor="#77A994" />
        </linearGradient>
        <linearGradient id="wc-vinyl-honey" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F5DEA2" />
          <stop offset="100%" stopColor="#E4B86F" />
        </linearGradient>
        <linearGradient id="wc-vinyl-lavender" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C9CBE8" />
          <stop offset="100%" stopColor="#9DA6CF" />
        </linearGradient>
        <linearGradient id="wc-vinyl-peach" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F4C7B2" />
          <stop offset="100%" stopColor="#E49F8A" />
        </linearGradient>
      </defs>

      {/* Soft pastel watercolor washes */}
      <g filter="url(#wc-vinyl-blur)" opacity="0.44">
        <ellipse cx="76" cy="118" rx="42" ry="32" fill="#B7D7C7" />
        <ellipse cx="164" cy="108" rx="46" ry="36" fill="#F3D99C" />
        <ellipse cx="168" cy="136" rx="38" ry="26" fill="#D4C7E5" />
      </g>

      {/* Sketchy desk baseline */}
      <line
        x1="24"
        y1="160"
        x2="216"
        y2="160"
        stroke="var(--ps-ink)"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.28"
      />
      <line
        x1="50"
        y1="168"
        x2="190"
        y2="168"
        stroke="var(--ps-ink)"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.14"
      />

      {/* Pastel watercolor wooden record crate */}
      <g>
        <ellipse cx="165" cy="157" rx="39" ry="4.6" fill="var(--ps-ink)" opacity="0.11" />

        <rect
          x="128"
          y="102"
          width="74"
          height="50"
          rx="4"
          fill="url(#wc-vinyl-honey)"
          stroke="#2E2C2A"
          strokeWidth="2.2"
        />

        {/* Back pastel peach sleeve */}
        <g transform="rotate(6 178 138)">
          <rect
            x="160"
            y="69"
            width="34"
            height="54"
            rx="3"
            fill="url(#wc-vinyl-peach)"
            stroke="#2E2C2A"
            strokeWidth="2.1"
          />
          <line
            x1="166"
            y1="79"
            x2="186"
            y2="79"
            stroke="#2E2C2A"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.6"
          />
        </g>

        {/* Middle pastel lavender sleeve */}
        <g className="mascot-crate-sleeve-mid">
          <rect
            x="146"
            y="66"
            width="36"
            height="58"
            rx="3"
            fill="url(#wc-vinyl-lavender)"
            stroke="#2E2C2A"
            strokeWidth="2.2"
          />
          <circle
            cx="164"
            cy="88"
            r="7.5"
            fill="#FAF6EE"
            stroke="#2E2C2A"
            strokeWidth="1.7"
          />
        </g>

        {/* Hero front watercolor jacket + grooved LP disc peeking */}
        <g className="mascot-crate-sleeve-front">
          <g className="mascot-disc-peek">
            <circle cx="151" cy="65" r="17.5" fill="#232220" />
            <circle
              cx="151"
              cy="65"
              r="13.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.85"
              opacity="0.24"
            />
            <circle
              cx="151"
              cy="65"
              r="10"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.85"
              opacity="0.18"
            />
            <circle cx="151" cy="65" r="6.2" fill="url(#wc-vinyl-peach)" />
            <circle cx="151" cy="65" r="2" fill="#FAF6EE" />
          </g>

          <rect
            x="132"
            y="70"
            width="39"
            height="58"
            rx="3"
            fill="#FCF9F2"
            stroke="#2E2C2A"
            strokeWidth="2.3"
          />
          <rect
            x="138"
            y="76"
            width="27"
            height="20"
            rx="2"
            fill="url(#wc-vinyl-sage)"
          />
          <circle cx="151.5" cy="86" r="4.5" fill="#FAF6EE" opacity="0.85" />
          <line
            x1="138"
            y1="104"
            x2="162"
            y2="104"
            stroke="#2E2C2A"
            strokeWidth="1.9"
            strokeLinecap="round"
            opacity="0.58"
          />
          <line
            x1="138"
            y1="110"
            x2="155"
            y2="110"
            stroke="#2E2C2A"
            strokeWidth="1.7"
            strokeLinecap="round"
            opacity="0.36"
          />
        </g>

        {/* Wooden crate front slats */}
        <rect
          x="124"
          y="114"
          width="82"
          height="42"
          rx="4"
          fill="#FAF6EE"
          stroke="#2E2C2A"
          strokeWidth="2.4"
        />
        <line x1="125" y1="127" x2="205" y2="127" stroke="#2E2C2A" strokeWidth="1.9" />
        <line x1="125" y1="140" x2="205" y2="140" stroke="#2E2C2A" strokeWidth="1.9" />
        <rect
          x="149"
          y="130"
          width="32"
          height="7.5"
          rx="2"
          fill="url(#wc-vinyl-sage)"
          stroke="#2E2C2A"
          strokeWidth="1.4"
        />
      </g>

      {/* Playful eighth-note buddy sorting vinyl */}
      <g className="mascot-vinyl-body">
        <ellipse cx="72" cy="157" rx="28" ry="4.4" fill="var(--ps-ink)" opacity="0.11" />

        <MusicNoteStemAndFlag stemX={91} bottomY={118} gradId="wc-vinyl-sage" />

        <ellipse
          cx="71"
          cy="126"
          rx="28.5"
          ry="22"
          transform="rotate(-11 71 126)"
          fill="var(--ps-ink)"
        />
        <ellipse
          cx="65"
          cy="117"
          rx="17"
          ry="8.5"
          transform="rotate(-15 65 117)"
          fill="#FFFFFF"
          opacity="0.09"
        />

        {/* Relaxed left arm */}
        <path
          d="M 46 125 C 37 132 40 142 51 140"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        <MusicNoteFace cx={72} cy={125} />

        {/* Expressive arm reaching to flip the sleeve */}
        <g className="mascot-vinyl-paw">
          <path
            d="M 94 122 C 107 116 118 106 127 95"
            fill="none"
            stroke="var(--ps-ink)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <circle
            cx="128"
            cy="94"
            r="3.8"
            fill="url(#wc-vinyl-peach)"
            stroke="var(--ps-ink)"
            strokeWidth="1.9"
          />
        </g>
      </g>
    </svg>
  );
}

export function BoothNoteLoadingScreen({
  open,
  scene,
  showName,
  hostLabel,
  subtitle,
  openingTrackTitle,
  openingTrackArtist,
  tasks,
  prefersReducedMotion = false,
}: BoothNoteLoadingScreenProps) {
  const [quoteIndex, setQuoteIndex] = useState<number>(() =>
    pickRandomQuoteIndex(),
  );

  useEffect(() => {
    if (!open) return;
    setQuoteIndex((prev) => {
      const picked = pickRandomQuoteIndex();
      return picked === prev ? getNextQuoteIndex(prev) : picked;
    });
    const intervalId = window.setInterval(() => {
      setQuoteIndex((prev) => getNextQuoteIndex(prev));
    }, 6500);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [open]);

  const summary = useMemo(
    () => (tasks && tasks.length > 0 ? getLoadingStageSummary(tasks) : null),
    [tasks],
  );

  const activeQuote =
    INSPIRATIONAL_QUOTES[quoteIndex] ?? INSPIRATIONAL_QUOTES[0];

  const resolvedSubtitle =
    subtitle?.trim() ||
    (hostLabel
      ? scene === "coffee"
        ? `${hostLabel} pouring a fresh cup before opening the mic`
        : scene === "study"
          ? `${hostLabel} opening the study desk notes before going live`
          : `${hostLabel} pulling the opening sleeve from the crate`
      : "Preparing your study room");

  const progressFraction = summary ? Math.max(0.04, summary.percent / 100) : 0.45;
  const statusHeadline = summary
    ? summary.allDone
      ? "Ready for focus"
      : summary.activeLabel || resolvedSubtitle
    : resolvedSubtitle;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="booth-note-loading-screen"
          data-testid="study-loading-screen"
          data-mascot-scene={scene}
          role="status"
          aria-live="polite"
          aria-label={`Loading ${showName}`}
          initial={false}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0.05 : 0.16,
            delay: prefersReducedMotion ? 0 : 0.06,
            ease: "easeOut",
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 py-8 overflow-y-auto select-none"
          style={{
            backgroundColor: "var(--ps-canvas)",
            color: "var(--ps-ink)",
          }}
        >
          {/* Theme-matched atmospheric background gradients */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0"
            style={{
              backgroundImage: [
                "radial-gradient(ellipse 68% 58% at 14% 16%, var(--ps-cloud-1) 0%, transparent 64%)",
                "radial-gradient(ellipse 60% 54% at 86% 24%, var(--ps-cloud-2) 0%, transparent 62%)",
                "radial-gradient(ellipse 72% 52% at 50% 88%, var(--ps-cloud-3) 0%, transparent 66%)",
              ].join(", "),
            }}
          />

          <motion.div
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, y: 8, scale: 0.99 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{
              duration: prefersReducedMotion ? 0.05 : 0.16,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="relative z-10 flex flex-col items-center text-center max-w-md w-full"
          >
            <div className="mb-2 flex items-center justify-center">
              {scene === "coffee" ? (
                <WatercolorNoteCoffeeSvg />
              ) : scene === "study" ? (
                <WatercolorNoteStudySvg />
              ) : (
                <WatercolorNoteVinylSvg />
              )}
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ps-ink)] leading-tight [text-wrap:balance]">
              {showName}
            </h2>

            <p className="mt-1.5 text-sm text-[var(--ps-muted)] leading-relaxed max-w-sm">
              {resolvedSubtitle}
            </p>

            {/* Real progress bar + step list */}
            <div className="mt-6 w-full max-w-sm text-left">
              <div className="flex items-center justify-between gap-3 text-xs mb-2">
                <span className="font-medium text-[var(--ps-ink)] truncate">
                  {statusHeadline}
                </span>
                {summary && (
                  <span
                    data-testid="loading-progress-percent"
                    className="font-mono tabular-nums font-medium text-[var(--ps-muted)] shrink-0"
                  >
                    {summary.percent}%
                  </span>
                )}
              </div>

              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={summary ? summary.percent : undefined}
                aria-label={statusHeadline}
                className="h-1.5 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--ps-border)" }}
              >
                <div
                  className={`h-full w-full rounded-full origin-left ${
                    prefersReducedMotion
                      ? ""
                      : "transition-transform duration-300 ease-out"
                  }`}
                  style={{
                    backgroundColor: "var(--ps-accent)",
                    transform: `scaleX(${progressFraction})`,
                  }}
                />
              </div>

              {tasks && tasks.length > 0 && (
                <ul className="mt-3.5 space-y-1.5" aria-label="Loading checklist">
                  {tasks.map((task) => {
                    const isDone = task.status === "done";
                    const isActive = task.status === "active";
                    return (
                      <li
                        key={task.id}
                        className={`flex items-center gap-2 text-xs leading-snug ${
                          isDone
                            ? "text-[var(--ps-muted)]"
                            : isActive
                              ? "text-[var(--ps-ink)] font-medium"
                              : "text-[var(--ps-muted)] opacity-75"
                        }`}
                      >
                        <span className="w-4 h-4 flex items-center justify-center shrink-0">
                          {isDone ? (
                            <Check
                              className="w-3.5 h-3.5 text-[var(--ps-accent)]"
                              aria-hidden="true"
                            />
                          ) : isActive ? (
                            <Loader2
                              className={`w-3.5 h-3.5 text-[var(--ps-accent)] ${
                                prefersReducedMotion ? "" : "animate-spin"
                              }`}
                              aria-hidden="true"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-0.5 rounded-full bg-current opacity-55"
                            />
                          )}
                        </span>
                        <span className="truncate">
                          {task.detail || task.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {openingTrackTitle && (
              <p className="mt-5 text-xs font-medium text-[var(--ps-muted)] max-w-xs truncate">
                <span className="text-[var(--ps-ink)]">{openingTrackTitle}</span>
                {openingTrackArtist ? ` · ${openingTrackArtist}` : ""}
              </p>
            )}

            {/* Inspirational quote underneath */}
            <div
              data-testid="loading-inspirational-quote"
              className="mt-6 pt-5 border-t border-[var(--ps-border)] w-full max-w-sm text-center min-h-[76px] flex flex-col justify-center"
            >
              <AnimatePresence mode="wait">
                <motion.figure
                  key={quoteIndex}
                  initial={
                    prefersReducedMotion ? false : { opacity: 0, y: 4 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: prefersReducedMotion ? 0.05 : 0.25 }}
                  className="space-y-1.5"
                >
                  <blockquote className="text-[13px] sm:text-sm italic leading-relaxed text-[var(--ps-ink)]/90 [text-wrap:balance]">
                    “{activeQuote.text}”
                  </blockquote>
                  {activeQuote.author && (
                    <figcaption className="text-xs font-medium text-[var(--ps-muted)]">
                      — {activeQuote.author}
                    </figcaption>
                  )}
                </motion.figure>
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default BoothNoteLoadingScreen;
