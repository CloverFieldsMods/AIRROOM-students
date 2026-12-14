import { AnimatePresence, motion } from "motion/react";

export type BoothNoteMascotScene = "coffee" | "vinyl";

interface BoothNoteLoadingScreenProps {
  open: boolean;
  scene: BoothNoteMascotScene;
  showName: string;
  hostLabel: string;
  openingTrackTitle?: string | null;
  openingTrackArtist?: string | null;
  prefersReducedMotion?: boolean;
}

function CoffeeNoteSvg() {
  return (
    <svg
      viewBox="0 0 220 176"
      className="w-52 h-42 sm:w-60 sm:h-48 select-none overflow-visible"
      aria-hidden="true"
    >
      {/* Cozy desk ground hairline */}
      <line
        x1="28"
        y1="150"
        x2="192"
        y2="150"
        stroke="var(--ps-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.32"
      />
      <line
        x1="54"
        y1="158"
        x2="166"
        y2="158"
        stroke="var(--ps-ink)"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.16"
      />

      {/* Little coffee coaster / saucer resting beside the note */}
      <ellipse
        cx="148"
        cy="146"
        rx="24"
        ry="4.5"
        fill="var(--ps-accent-2)"
        stroke="var(--ps-ink)"
        strokeWidth="2.2"
      />

      {/* Main swaying eighth-note character */}
      <g className="booth-note-coffee-body">
        {/* Soft shadow directly beneath the note */}
        <ellipse
          cx="90"
          cy="148"
          rx="25"
          ry="4.5"
          fill="var(--ps-ink)"
          opacity="0.12"
        />

        {/* Subtle acoustic aura ring */}
        <circle
          cx="86"
          cy="118"
          r="30"
          fill="var(--ps-accent)"
          opacity="0.12"
        />

        {/* Stem + flowing top flag */}
        <path
          d="M 103 112 L 103 32 C 117 37 132 45 135 61 C 136.5 68 131 74 126 71 C 122 61 114 55 103 52"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Flat-ink accent flag fill */}
        <path
          d="M 103 33 C 118 39 131 48 134 62 C 124 55 113 51 103 49 Z"
          fill="var(--ps-accent)"
          stroke="var(--ps-ink)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Notehead body */}
        <ellipse
          cx="84"
          cy="119"
          rx="27"
          ry="21"
          transform="rotate(-14 84 119)"
          fill="var(--ps-ink)"
        />

        {/* Cozy left arm tucked warmly */}
        <path
          d="M 60 118 C 51 124 53 135 64 134"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* Expressive eyes + tiny relaxed smile */}
        <g className="booth-note-eyes">
          <circle cx="76" cy="115" r="3.4" fill="var(--ps-canvas)" />
          <circle cx="92" cy="112" r="3.4" fill="var(--ps-canvas)" />
          <circle cx="77" cy="115" r="1.4" fill="var(--ps-accent)" />
          <circle cx="93" cy="112" r="1.4" fill="var(--ps-accent)" />
        </g>
        <path
          d="M 80 124 Q 85 128 91 123"
          fill="none"
          stroke="var(--ps-canvas)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <ellipse cx="68" cy="122" rx="3.4" ry="2" fill="var(--ps-accent)" opacity="0.7" />
        <ellipse cx="99" cy="118" rx="3.4" ry="2" fill="var(--ps-accent)" opacity="0.7" />

        {/* Right arm + warm coffee mug lifting to sip */}
        <g className="booth-note-coffee-mug">
          {/* Arm reaching to mug handle */}
          <path
            d="M 104 116 C 114 117 121 113 125 107"
            fill="none"
            stroke="var(--ps-ink)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />

          {/* Rising steam curls */}
          <path
            d="M 135 83 C 132 77 138 72 135 66"
            fill="none"
            stroke="var(--ps-accent)"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="booth-note-steam-1"
          />
          <path
            d="M 144 82 C 147 75 141 70 144 63"
            fill="none"
            stroke="var(--ps-ink)"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.55"
            className="booth-note-steam-2"
          />
          <path
            d="M 152 84 C 149 78 154 73 151 67"
            fill="none"
            stroke="var(--ps-accent)"
            strokeWidth="1.9"
            strokeLinecap="round"
            opacity="0.75"
            className="booth-note-steam-3"
          />

          {/* Mug handle */}
          <path
            d="M 157 96 C 166 96 166 112 157 112"
            fill="none"
            stroke="var(--ps-ink)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Mug body */}
          <path
            d="M 129 91 L 158 91 L 155 117 C 154.5 121 151 124 143.5 124 C 136 124 132.5 121 132 117 Z"
            fill="var(--ps-canvas)"
            stroke="var(--ps-ink)"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Cozy band on mug */}
          <path
            d="M 131 101 L 156 101 L 155 111 L 132 111 Z"
            fill="var(--ps-accent)"
            opacity="0.88"
          />
          {/* Rim highlight & coffee surface */}
          <ellipse
            cx="143.5"
            cy="91"
            rx="14.5"
            ry="3.6"
            fill="var(--ps-ink)"
          />
          <ellipse
            cx="143.5"
            cy="91.4"
            rx="10.5"
            ry="2"
            fill="var(--ps-accent)"
            opacity="0.65"
          />
        </g>
      </g>
    </svg>
  );
}

function VinylSortingNoteSvg() {
  return (
    <svg
      viewBox="0 0 220 176"
      className="w-52 h-42 sm:w-60 sm:h-48 select-none overflow-visible"
      aria-hidden="true"
    >
      {/* Cozy floor hairline */}
      <line
        x1="24"
        y1="150"
        x2="196"
        y2="150"
        stroke="var(--ps-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.32"
      />
      <line
        x1="46"
        y1="158"
        x2="176"
        y2="158"
        stroke="var(--ps-ink)"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.16"
      />

      {/* Vinyl Record Crate (right side) */}
      <g>
        {/* Crate shadow */}
        <ellipse
          cx="151"
          cy="148"
          rx="36"
          ry="4.5"
          fill="var(--ps-ink)"
          opacity="0.12"
        />

        {/* Back crate wall */}
        <rect
          x="120"
          y="96"
          width="62"
          height="46"
          rx="4"
          fill="var(--ps-accent-2)"
          stroke="var(--ps-ink)"
          strokeWidth="2.6"
        />

        {/* Back static sleeve + disc peeking */}
        <g transform="rotate(6 164 134)">
          <rect
            x="145"
            y="67"
            width="28"
            height="48"
            rx="2.5"
            fill="var(--ps-canvas)"
            stroke="var(--ps-ink)"
            strokeWidth="2.2"
          />
          <line
            x1="150"
            y1="76"
            x2="167"
            y2="76"
            stroke="var(--ps-accent)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>

        {/* Middle flipping sleeve */}
        <g className="booth-vinyl-sleeve-mid">
          <rect
            x="133"
            y="64"
            width="31"
            height="54"
            rx="2.5"
            fill="var(--ps-accent)"
            stroke="var(--ps-ink)"
            strokeWidth="2.3"
          />
          <circle
            cx="148.5"
            cy="84"
            r="6.5"
            fill="var(--ps-canvas)"
            stroke="var(--ps-ink)"
            strokeWidth="1.8"
          />
        </g>

        {/* Front flipping sleeve with vinyl disc edge peeking out */}
        <g className="booth-vinyl-sleeve-front">
          {/* Vinyl record peeking from sleeve top */}
          <circle
            cx="138"
            cy="64"
            r="15"
            fill="var(--ps-ink)"
          />
          <circle
            cx="138"
            cy="64"
            r="5.5"
            fill="var(--ps-accent)"
          />
          <circle
            cx="138"
            cy="64"
            r="1.7"
            fill="var(--ps-canvas)"
          />
          {/* Album jacket */}
          <rect
            x="121"
            y="68"
            width="34"
            height="54"
            rx="2.8"
            fill="var(--ps-canvas)"
            stroke="var(--ps-ink)"
            strokeWidth="2.4"
          />
          {/* Artwork geometric detail on jacket */}
          <rect
            x="126"
            y="74"
            width="24"
            height="18"
            rx="1.5"
            fill="var(--ps-accent)"
            opacity="0.86"
          />
          <line
            x1="126"
            y1="99"
            x2="147"
            y2="99"
            stroke="var(--ps-ink)"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.65"
          />
          <line
            x1="126"
            y1="105"
            x2="141"
            y2="105"
            stroke="var(--ps-ink)"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.4"
          />
        </g>

        {/* Front wooden/ink slats of the record crate */}
        <rect
          x="116"
          y="108"
          width="68"
          height="36"
          rx="4"
          fill="var(--ps-canvas)"
          stroke="var(--ps-ink)"
          strokeWidth="2.8"
        />
        <line
          x1="117"
          y1="120"
          x2="183"
          y2="120"
          stroke="var(--ps-ink)"
          strokeWidth="2.1"
        />
        <line
          x1="117"
          y1="132"
          x2="183"
          y2="132"
          stroke="var(--ps-ink)"
          strokeWidth="2.1"
        />
        {/* Crate stencil accent badge */}
        <rect
          x="136"
          y="122.5"
          width="28"
          height="7"
          rx="1.5"
          fill="var(--ps-accent)"
          opacity="0.85"
        />
      </g>

      {/* Music-note character sorting records on the left */}
      <g className="booth-note-vinyl-body">
        <ellipse
          cx="66"
          cy="148"
          rx="25"
          ry="4.5"
          fill="var(--ps-ink)"
          opacity="0.12"
        />
        <circle
          cx="64"
          cy="118"
          r="28"
          fill="var(--ps-accent)"
          opacity="0.12"
        />

        {/* Stem + flowing top flag */}
        <path
          d="M 80 112 L 80 34 C 93 39 107 47 110 61 C 111 67 106 72 102 70 C 98 61 91 55 80 52"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="6.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 80 35 C 94 41 106 49 109 62 C 99 56 89 52 80 50 Z"
          fill="var(--ps-accent)"
          stroke="var(--ps-ink)"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />

        {/* Notehead */}
        <ellipse
          cx="63"
          cy="119"
          rx="26"
          ry="20.5"
          transform="rotate(-11 63 119)"
          fill="var(--ps-ink)"
        />

        {/* Cozy left hand resting on hip */}
        <path
          d="M 41 119 C 33 125 36 135 46 133"
          fill="none"
          stroke="var(--ps-ink)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* Eyes looking attentively toward the record crate */}
        <g className="booth-note-eyes">
          <circle cx="58" cy="114" r="3.4" fill="var(--ps-canvas)" />
          <circle cx="73" cy="112" r="3.4" fill="var(--ps-canvas)" />
          <circle cx="60" cy="114" r="1.4" fill="var(--ps-accent)" />
          <circle cx="75" cy="112" r="1.4" fill="var(--ps-accent)" />
        </g>
        <path
          d="M 62 123 Q 67 126.5 72 122"
          fill="none"
          stroke="var(--ps-canvas)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Animated arm reaching to flip crate sleeves */}
        <g className="booth-note-vinyl-arm">
          <path
            d="M 84 114 C 98 110 110 100 120 88"
            fill="none"
            stroke="var(--ps-ink)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <circle
            cx="121"
            cy="87"
            r="3.8"
            fill="var(--ps-accent)"
            stroke="var(--ps-ink)"
            strokeWidth="2"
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
  openingTrackTitle,
  openingTrackArtist,
  prefersReducedMotion = false,
}: BoothNoteLoadingScreenProps) {
  const sceneCaption =
    scene === "coffee"
      ? `${hostLabel} pouring a fresh cup before opening the mic`
      : `${hostLabel} pulling the opening sleeve from the crate`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="booth-note-loading-screen"
          role="status"
          aria-live="polite"
          aria-label={`Preparing ${showName} broadcast`}
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.05 : 0.22, ease: "easeOut" }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 py-10 overflow-hidden select-none"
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
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.26, ease: "easeOut" }}
            className="relative z-10 flex flex-col items-center text-center max-w-md w-full"
          >
            <div className="mb-3 flex items-center justify-center">
              {scene === "coffee" ? <CoffeeNoteSvg /> : <VinylSortingNoteSvg />}
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ps-ink)] leading-tight">
              {showName}
            </h2>

            <p className="mt-2 text-sm text-[var(--ps-muted)] leading-relaxed">
              {sceneCaption}…
            </p>

            {openingTrackTitle && (
              <p className="mt-4 pt-3 border-t border-[var(--ps-border)] text-xs font-medium text-[var(--ps-muted)] max-w-xs truncate">
                <span className="text-[var(--ps-ink)]">{openingTrackTitle}</span>
                {openingTrackArtist ? ` · ${openingTrackArtist}` : ""}
              </p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default BoothNoteLoadingScreen;

