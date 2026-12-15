import React, { useId, useMemo } from "react";
import {
  buildSplatterVisuals,
  createSeededRng,
  hexToRgba,
  type ResolvedVinylAppearance,
} from "../lib/vinylAppearance";

interface VinylDiscSurfaceProps {
  appearance: ResolvedVinylAppearance;
  isSpinning?: boolean;
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

function buildWedgePath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const s = (startDeg * Math.PI) / 180;
  const e = (endDeg * Math.PI) / 180;
  const x1 = (cx + Math.cos(s) * r).toFixed(2);
  const y1 = (cy + Math.sin(s) * r).toFixed(2);
  const x2 = (cx + Math.cos(e) * r).toFixed(2);
  const y2 = (cy + Math.sin(e) * r).toFixed(2);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

function buildSwirlArmPath(
  armAngleDeg: number,
  twistDeg: number,
  widthDeg: number,
): string {
  const toPt = (r: number, deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return `${(100 + Math.cos(rad) * r).toFixed(2)} ${(100 + Math.sin(rad) * r).toFixed(2)}`;
  };
  const r0 = 20;
  const r1 = 54;
  const r2 = 84;
  const r3 = 102;
  const a0 = armAngleDeg;
  const a1 = armAngleDeg + twistDeg * 0.35;
  const a2 = armAngleDeg + twistDeg * 0.72;
  const a3 = armAngleDeg + twistDeg;

  const left0 = toPt(r0, a0 - widthDeg * 0.45);
  const left1 = toPt(r1, a1 - widthDeg * 0.75);
  const left2 = toPt(r2, a2 - widthDeg);
  const left3 = toPt(r3, a3 - widthDeg * 0.88);
  const right3 = toPt(r3, a3 + widthDeg * 0.88);
  const right2 = toPt(r2, a2 + widthDeg);
  const right1 = toPt(r1, a1 + widthDeg * 0.75);
  const right0 = toPt(r0, a0 + widthDeg * 0.45);

  return `M ${left0} Q ${left1} ${left2} L ${left3} L ${right3} Q ${right2} ${right1} L ${right0} Z`;
}

function buildEtchedSnowflakePaths(radius: number): string {
  const arms: string[] = [];
  for (let i = 0; i < 6; i++) {
    const deg = i * 60 - 90;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const px = -sin;
    const py = cos;

    const tipX = (cos * radius).toFixed(2);
    const tipY = (sin * radius).toFixed(2);
    arms.push(`M 0 0 L ${tipX} ${tipY}`);

    const b1 = radius * 0.44;
    const b1Len = radius * 0.28;
    const b1BaseX = cos * b1;
    const b1BaseY = sin * b1;
    arms.push(
      `M ${b1BaseX.toFixed(2)} ${b1BaseY.toFixed(2)} L ${(b1BaseX + (cos * 0.52 + px * 0.85) * b1Len).toFixed(2)} ${(b1BaseY + (sin * 0.52 + py * 0.85) * b1Len).toFixed(2)}`,
    );
    arms.push(
      `M ${b1BaseX.toFixed(2)} ${b1BaseY.toFixed(2)} L ${(b1BaseX + (cos * 0.52 - px * 0.85) * b1Len).toFixed(2)} ${(b1BaseY + (sin * 0.52 - py * 0.85) * b1Len).toFixed(2)}`,
    );

    const b2 = radius * 0.72;
    const b2Len = radius * 0.22;
    const b2BaseX = cos * b2;
    const b2BaseY = sin * b2;
    arms.push(
      `M ${b2BaseX.toFixed(2)} ${b2BaseY.toFixed(2)} L ${(b2BaseX + (cos * 0.62 + px * 0.78) * b2Len).toFixed(2)} ${(b2BaseY + (sin * 0.62 + py * 0.78) * b2Len).toFixed(2)}`,
    );
    arms.push(
      `M ${b2BaseX.toFixed(2)} ${b2BaseY.toFixed(2)} L ${(b2BaseX + (cos * 0.62 - px * 0.78) * b2Len).toFixed(2)} ${(b2BaseY + (sin * 0.62 - py * 0.78) * b2Len).toFixed(2)}`,
    );
  }
  const hexPts: string[] = [];
  const hexR = radius * 0.3;
  for (let i = 0; i < 6; i++) {
    const rad = ((i * 60 - 90) * Math.PI) / 180;
    hexPts.push(
      `${i === 0 ? "M" : "L"} ${(Math.cos(rad) * hexR).toFixed(2)} ${(Math.sin(rad) * hexR).toFixed(2)}`,
    );
  }
  hexPts.push("Z");
  return `${arms.join(" ")} ${hexPts.join(" ")}`;
}

const SNOWFLAKE_MOTIFS = Array.from({ length: 16 }, (_, idx) => {
  const isLarge = idx % 2 === 0;
  const angleDeg = idx * 22.5 - 90;
  const rad = (angleDeg * Math.PI) / 180;
  const ringR = isLarge ? 77 : 61;
  return {
    id: `sf-${idx}`,
    cx: Number((100 + Math.cos(rad) * ringR).toFixed(2)),
    cy: Number((100 + Math.sin(rad) * ringR).toFixed(2)),
    rotate: angleDeg + 90,
    isLarge,
    d: buildEtchedSnowflakePaths(isLarge ? 15.8 : 9.4),
  };
});

const SNOWFLAKE_SPARKS = Array.from({ length: 24 }, (_, idx) => {
  const angleDeg = idx * 15 - 82.5;
  const rad = (angleDeg * Math.PI) / 180;
  const ringR = idx % 3 === 0 ? 89 : idx % 3 === 1 ? 69 : 51;
  return {
    id: `sf-spark-${idx}`,
    cx: Number((100 + Math.cos(rad) * ringR).toFixed(2)),
    cy: Number((100 + Math.sin(rad) * ringR).toFixed(2)),
    r: idx % 2 === 0 ? 1.05 : 0.75,
  };
});

export default function VinylDiscSurface({
  appearance,
  isSpinning = false,
  compact = false,
  className = "",
  style,
  children,
}: VinylDiscSurfaceProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const {
    pressingKind,
    patternType,
    finish,
    baseColor,
    secondaryColor,
    colors,
    splatterColors,
    splatterStyle,
    isLight,
    isTranslucent,
    translucentAlpha,
    pictureDiscUrl,
    seedKey,
  } = appearance;

  const palette = useMemo(
    () => (colors.length > 0 ? colors : [baseColor]),
    [colors, baseColor],
  );

  const splatterVisuals = useMemo(
    () =>
      pressingKind === "splatter"
        ? buildSplatterVisuals(splatterColors, splatterStyle, seedKey, compact)
        : null,
    [pressingKind, splatterColors, splatterStyle, seedKey, compact],
  );

  const marbleVeins = useMemo(() => {
    if (patternType !== "marble" && finish !== "smoke") return null;
    const rng = createSeededRng(seedKey ^ 0x517cc1b7);
    const veinCount = compact ? 7 : 14;
    const accents =
      palette.length > 1
        ? palette.slice(1)
        : finish === "smoke"
          ? ["#111018", "#334155"]
          : [isLightHexOrLight(baseColor, isLight) ? "#64748B" : "#F8FAFC"];
    const wisps: Array<{
      id: string;
      d: string;
      stroke: string;
      width: number;
      opacity: number;
    }> = [];
    const clouds: Array<{
      id: string;
      cx: number;
      cy: number;
      rx: number;
      ry: number;
      rotate: number;
      fill: string;
      opacity: number;
    }> = [];

    for (let i = 0; i < veinCount; i++) {
      const ang = (360 / veinCount) * i + (rng() - 0.5) * 28;
      const rad = (ang * Math.PI) / 180;
      const rStart = 24 + rng() * 18;
      const rEnd = 74 + rng() * 24;
      const midAng = ang + (rng() - 0.5) * 44;
      const midRad = (midAng * Math.PI) / 180;
      const rMid = (rStart + rEnd) * 0.52;

      const x1 = (100 + Math.cos(rad) * rStart).toFixed(1);
      const y1 = (100 + Math.sin(rad) * rStart).toFixed(1);
      const cx = (100 + Math.cos(midRad) * rMid).toFixed(1);
      const cy = (100 + Math.sin(midRad) * rMid).toFixed(1);
      const endAng = midAng + (rng() - 0.5) * 32;
      const endRad = (endAng * Math.PI) / 180;
      const x2 = (100 + Math.cos(endRad) * rEnd).toFixed(1);
      const y2 = (100 + Math.sin(endRad) * rEnd).toFixed(1);

      wisps.push({
        id: `mw-${i}`,
        d: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,
        stroke: accents[i % accents.length],
        width: compact ? 2.5 + rng() * 4.5 : 3 + rng() * 8,
        opacity: finish === "smoke" ? 0.34 + rng() * 0.28 : 0.44 + rng() * 0.34,
      });

      const clDist = 44 + rng() * 40;
      const clAng = (rng() * 360 * Math.PI) / 180;
      clouds.push({
        id: `mc-${i}`,
        cx: Number((100 + Math.cos(clAng) * clDist).toFixed(1)),
        cy: Number((100 + Math.sin(clAng) * clDist).toFixed(1)),
        rx: Number((12 + rng() * 22).toFixed(1)),
        ry: Number((7 + rng() * 14).toFixed(1)),
        rotate: Math.round(rng() * 180),
        fill: accents[i % accents.length],
        opacity: finish === "smoke" ? 0.22 + rng() * 0.2 : 0.26 + rng() * 0.24,
      });
    }

    return { wisps, clouds };
  }, [patternType, finish, palette, seedKey, compact, baseColor, isLight]);

  const glitterSpecks = useMemo(() => {
    if (finish !== "metallic") return [];
    const rng = createSeededRng(seedKey ^ 0x3c6ef372);
    const count = compact ? 22 : 56;
    return Array.from({ length: count }, (_, idx) => {
      const ang = rng() * Math.PI * 2;
      const dist = 34 + rng() * 62;
      return {
        id: `gl-${idx}`,
        cx: Number((100 + Math.cos(ang) * dist).toFixed(1)),
        cy: Number((100 + Math.sin(ang) * dist).toFixed(1)),
        r: Number((0.6 + rng() * 1.15).toFixed(2)),
        opacity: Number((0.35 + rng() * 0.55).toFixed(2)),
      };
    });
  }, [finish, seedKey, compact]);

  const baseFillColor =
    pressingKind === "black"
      ? "#16121F"
      : isTranslucent
        ? hexToRgba(baseColor, translucentAlpha)
        : baseColor;

  const isSplitOrPinwheel = patternType === "pinwheel" || patternType === "split";
  const effectiveTranslucent = isTranslucent || finish === "smoke" || finish === "clear";
  const layerAlpha = effectiveTranslucent ? Math.min(0.9, translucentAlpha + 0.26) : 0.96;

  return (
    <div
      style={{
        background:
          pressingKind === "black"
            ? undefined
            : `
              radial-gradient(
                circle at center,
                rgba(0,0,0,0.14) 36%,
                rgba(255,255,255,0.18) 39%,
                rgba(0,0,0,0.18) 41.5%,
                transparent 42%,
                transparent 56%,
                rgba(0,0,0,0.12) 56.8%,
                transparent 57.6%,
                transparent 74%,
                rgba(0,0,0,0.12) 74.8%,
                transparent 75.6%,
                transparent 93.5%,
                rgba(0,0,0,0.22) 95.8%,
                rgba(255,255,255,0.36) 98.6%,
                rgba(0,0,0,0.26) 100%
              ),
              ${baseFillColor}
            `,
        boxShadow: effectiveTranslucent
          ? "inset 0 0 0 1.5px rgba(255,255,255,0.48), inset 0 0 14px rgba(255,255,255,0.2)"
          : undefined,
        ...style,
      }}
      className={`relative w-full h-full rounded-full vinyl-disc-realistic overflow-hidden flex items-center justify-center ${
        isSpinning ? "vinyl-rotor" : compact ? "" : "vinyl-rotor is-paused"
      } ${className}`}
    >
      {/* Procedural Pressing Pattern Layer */}
      {isSplitOrPinwheel && palette.length > 1 && (
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          {(() => {
            if (patternType === "pinwheel") {
              const count = palette.length <= 2 ? 8 : palette.length * 3;
              const step = 360 / count;
              return Array.from({ length: count }, (_, i) => {
                const fillHex = palette[i % palette.length];
                return (
                  <path
                    key={`pw-${i}`}
                    d={buildWedgePath(100, 100, 102, i * step - 90, (i + 1) * step - 90 + 0.6)}
                    fill={effectiveTranslucent ? hexToRgba(fillHex, layerAlpha) : fillHex}
                  />
                );
              });
            }
            const count = Math.min(3, palette.length);
            const step = 360 / count;
            return Array.from({ length: count }, (_, i) => {
              const fillHex = palette[i % palette.length];
              return (
                <path
                  key={`sp-${i}`}
                  d={buildWedgePath(100, 100, 102, i * step - 90, (i + 1) * step - 90 + 0.8)}
                  fill={effectiveTranslucent ? hexToRgba(fillHex, layerAlpha) : fillHex}
                />
              );
            });
          })()}
        </svg>
      )}

      {patternType === "swirl" && (
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <filter id={`swirlBlur-${uid}`}>
              <feGaussianBlur stdDeviation={compact ? "1.6" : "2.4"} />
            </filter>
          </defs>
          <g filter={`url(#swirlBlur-${uid})`}>
            {(() => {
              const count = Math.max(6, palette.length * 2);
              return Array.from({ length: count }, (_, idx) => {
                const swirlColor = palette[(idx + 1) % palette.length] || secondaryColor || "#FFFFFF";
                return (
                  <path
                    key={`sw-${idx}`}
                    d={buildSwirlArmPath((360 / count) * idx, 54, 15)}
                    fill={swirlColor}
                    opacity={effectiveTranslucent ? 0.65 : 0.82}
                  />
                );
              });
            })()}
          </g>
        </svg>
      )}

      {patternType === "color-in-color" && (
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`cicGrad-${uid}`} cx="50%" cy="50%" r="50%">
              <stop
                offset="52%"
                stopColor={palette[1] || secondaryColor || baseColor}
                stopOpacity={effectiveTranslucent ? 0.84 : 0.96}
              />
              <stop
                offset="63%"
                stopColor={palette[1] || secondaryColor || baseColor}
                stopOpacity={0.25}
              />
              <stop offset="68%" stopColor={baseColor} stopOpacity={0} />
            </radialGradient>
          </defs>
          <circle cx="100" cy="100" r="88" fill={`url(#cicGrad-${uid})`} />
        </svg>
      )}

      {patternType === "snowflake" && (
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`snowDisc-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={secondaryColor || "#0052B6"} stopOpacity="0.96" />
              <stop offset="66%" stopColor={secondaryColor || "#0052B6"} stopOpacity="0.94" />
              <stop offset="69%" stopColor={baseColor || "#044497"} stopOpacity="0.98" />
              <stop offset="97%" stopColor="#023E8A" stopOpacity="0.99" />
              <stop offset="100%" stopColor="#022E6B" stopOpacity="1" />
            </radialGradient>
            <filter id={`snowGlow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation={compact ? "0.55" : "1.1"} result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <circle cx="100" cy="100" r="100" fill={`url(#snowDisc-${uid})`} />
          <circle
            cx="100"
            cy="100"
            r="68"
            fill="none"
            stroke="rgba(224, 242, 254, 0.45)"
            strokeWidth={compact ? "0.95" : "0.85"}
          />
          {SNOWFLAKE_SPARKS.map((sp) => (
            <circle
              key={sp.id}
              cx={sp.cx}
              cy={sp.cy}
              r={compact ? sp.r * 1.15 : sp.r}
              fill="rgba(240, 249, 255, 0.85)"
            />
          ))}
          <g filter={compact ? undefined : `url(#snowGlow-${uid})`}>
            {SNOWFLAKE_MOTIFS.map((sf) => (
              <g
                key={sf.id}
                transform={`translate(${sf.cx} ${sf.cy}) rotate(${sf.rotate})`}
              >
                {/* Etched recess bevel */}
                <path
                  d={sf.d}
                  transform="translate(0.45 0.45)"
                  fill="none"
                  stroke="rgba(2, 18, 56, 0.68)"
                  strokeWidth={sf.isLarge ? (compact ? 2.2 : 1.75) : compact ? 1.75 : 1.35}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Icy cyan halo */}
                <path
                  d={sf.d}
                  fill="none"
                  stroke="rgba(125, 211, 252, 0.62)"
                  strokeWidth={sf.isLarge ? (compact ? 2.35 : 1.9) : compact ? 1.85 : 1.45}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Crisp frosted snow-white crystal etching */}
                <path
                  d={sf.d}
                  fill="none"
                  stroke="rgba(248, 252, 255, 0.96)"
                  strokeWidth={sf.isLarge ? (compact ? 1.45 : 1.15) : compact ? 1.1 : 0.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx="0"
                  cy="0"
                  r={sf.isLarge ? (compact ? 1.8 : 1.55) : compact ? 1.25 : 1.05}
                  fill="rgba(255, 255, 255, 0.98)"
                />
              </g>
            ))}
          </g>
        </svg>
      )}

      {marbleVeins && (
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <filter id={`marbleBlur-${uid}`}>
              <feGaussianBlur stdDeviation={compact ? "2.2" : "3.2"} />
            </filter>
          </defs>
          <g filter={`url(#marbleBlur-${uid})`}>
            {marbleVeins.clouds.map((c) => (
              <ellipse
                key={c.id}
                cx={c.cx}
                cy={c.cy}
                rx={c.rx}
                ry={c.ry}
                transform={`rotate(${c.rotate} ${c.cx} ${c.cy})`}
                fill={c.fill}
                opacity={c.opacity}
              />
            ))}
            {marbleVeins.wisps.map((w) => (
              <path
                key={w.id}
                d={w.d}
                fill="none"
                stroke={w.stroke}
                strokeWidth={w.width}
                strokeLinecap="round"
                opacity={w.opacity}
              />
            ))}
          </g>
        </svg>
      )}

      {/* Liquid-Filled Vinyl Chamber */}
      {pressingKind === "liquid" && (() => {
        const fluidColor = secondaryColor || "#38BDF8";
        return (
          <div
            className={`pointer-events-none absolute inset-[6%] rounded-full overflow-hidden ${
              compact
                ? ""
                : isSpinning
                  ? "liquid-vinyl-fluid"
                  : "liquid-vinyl-fluid is-paused"
            }`}
          >
            <svg viewBox="0 0 200 200" className="w-full h-full" aria-hidden="true">
              <defs>
                <radialGradient id={`liqGrad-${uid}`} cx="42%" cy="38%" r="65%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.44" />
                  <stop offset="46%" stopColor={fluidColor} stopOpacity="0.74" />
                  <stop offset="100%" stopColor={fluidColor} stopOpacity="0.9" />
                </radialGradient>
              </defs>
              <path
                d="M 18 106 C 30 58, 86 24, 134 42 C 174 56, 188 102, 168 142 C 148 182, 92 186, 52 166 C 24 152, 10 132, 18 106 Z"
                fill={`url(#liqGrad-${uid})`}
                opacity="0.72"
              />
              <path
                d="M 42 54 C 76 34, 138 46, 156 84 C 172 118, 138 164, 94 162 C 56 160, 26 112, 42 54 Z"
                fill={fluidColor}
                opacity="0.34"
              />
              <circle cx="52" cy="64" r="5" fill="#FFFFFF" opacity="0.58" />
              <circle cx="144" cy="72" r="3.5" fill="#FFFFFF" opacity="0.52" />
              <circle cx="136" cy="146" r="6" fill="#FFFFFF" opacity="0.42" />
              <circle cx="64" cy="138" r="3" fill="#FFFFFF" opacity="0.6" />
              <circle cx="102" cy="40" r="2.6" fill="#FFFFFF" opacity="0.55" />
            </svg>
          </div>
        );
      })()}

      {/* Splatter Vinyl Layer */}
      {pressingKind === "splatter" && splatterVisuals && (
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          {splatterVisuals.hasCenterStarburstHalo && (
            <>
              <defs>
                <radialGradient id={`splatHub-${uid}`} cx="50%" cy="50%" r="50%">
                  <stop
                    offset="24%"
                    stopColor={splatterVisuals.starburstHaloColor}
                    stopOpacity="0.64"
                  />
                  <stop
                    offset="54%"
                    stopColor={splatterVisuals.secondaryHaloColor}
                    stopOpacity="0.22"
                  />
                  <stop
                    offset="100%"
                    stopColor={splatterVisuals.secondaryHaloColor}
                    stopOpacity="0"
                  />
                </radialGradient>
              </defs>
              <circle cx="100" cy="100" r="92" fill={`url(#splatHub-${uid})`} />
            </>
          )}
          {splatterVisuals.filaments.map((f) => (
            <path key={f.id} d={f.d} fill={f.color} opacity={f.opacity} />
          ))}
          {splatterVisuals.blobs.map((b) => (
            <ellipse
              key={b.id}
              cx={b.cx}
              cy={b.cy}
              rx={b.rx}
              ry={b.ry}
              transform={`rotate(${b.rotate} ${b.cx} ${b.cy})`}
              fill={b.color}
              opacity={b.opacity}
            />
          ))}
        </svg>
      )}

      {/* Picture Disc Artwork Layer */}
      {patternType === "picture-disc" && pictureDiscUrl && (
        <div className="pointer-events-none absolute inset-[3.5%] rounded-full overflow-hidden shadow-inner">
          <img
            src={pictureDiscUrl}
            alt=""
            className="w-full h-full object-cover"
            style={{
              opacity: effectiveTranslucent
                ? Math.min(0.95, translucentAlpha + 0.35)
                : 1,
            }}
          />
        </div>
      )}

      {/* Metallic / Glitter Shimmer Layer */}
      {glitterSpecks.length > 0 && (
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          {glitterSpecks.map((g) => (
            <circle
              key={g.id}
              cx={g.cx}
              cy={g.cy}
              r={g.r}
              fill="#FFFFFF"
              opacity={g.opacity}
            />
          ))}
        </svg>
      )}

      {/* Frosted / Milky Crystalline Diffusion Overlay */}
      {(finish === "frosted" || finish === "milky") && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background:
              finish === "frosted"
                ? "radial-gradient(circle at 38% 36%, rgba(255,255,255,0.34) 0%, rgba(235,244,255,0.22) 60%, rgba(255,255,255,0.32) 100%)"
                : "radial-gradient(circle at center, rgba(255,250,240,0.28) 0%, rgba(246,242,232,0.18) 70%, rgba(220,214,200,0.26) 100%)",
          }}
        />
      )}

      {/* Translucent Edge Refraction Rim */}
      {effectiveTranslucent && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[1px] rounded-full border border-white/40"
        />
      )}

      {/* Micro-Grooves Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full vinyl-grooves-overlay"
        style={{
          opacity: isLight ? 0.65 : 0.95,
        }}
      />

      {children}
    </div>
  );
}

function isLightHexOrLight(hex: string, fallback: boolean): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return fallback;
  return 0.299 * r + 0.587 * g + 0.114 * b >= 150;
}
