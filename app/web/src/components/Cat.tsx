import { AnimatePresence, motion } from "motion/react";
import { EASE } from "./ui";
import { CALM, SCARED } from "./catShapes";
import type { CatColor } from "../api";
import { PALETTE, useCatColor } from "../catColor";

/**
 * PetFit's cat, drawn in SVG and animated with Motion. Black by default; the fur colour comes from
 * the survey answer through CatColorContext (or the `color` prop).
 * `chub` 0..1 is how round the body is. Mood "scared" switches to the puffed-up pose and the cat jumps;
 * change `bump` to make it jump again.
 */
export type Mood = "idle" | "happy" | "eat" | "play" | "sleepy" | "scared";

const PUPIL = "#111";
type Pal = (typeof PALETTE)[CatColor];
const EYE = "#f5c518";
const NOSE = "#c9a3ab";

const loop = (duration: number, delay = 0) => ({ duration, repeat: Infinity, ease: "easeInOut" as const, delay });
const spring = { type: "spring" as const, bounce: 0.3, duration: 0.8 };

/* ---------- shapes traced from the reference pictures ---------- */

type Pt = [number, number];
const pairs = (a: number[]): Pt[] => Array.from({ length: a.length / 2 }, (_, i) => [a[2 * i], a[2 * i + 1]]);
const CALM_PTS = pairs(CALM);
const SCARED_PTS = pairs(SCARED);

/** Smooth closed path through the points (Catmull-Rom turned into cubic Beziers). */
function smooth(p: Pt[]) {
  const n = p.length;
  let d = `M ${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + " Z";
}
const jagged = (p: Pt[]) => `M ${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L ")} Z`;

/* ---------- calm, sitting pose (first picture) ---------- */

const NECK_Y = 74; // below this line the body widens with chub
const BELLY_Y = 145;
const BODY_CX = 105;
const TAIL_ROOT: Pt = [148, 168];
const isTail = ([x, y]: Pt) => x > 147 && y > 160;

/** Widen the body for a rounder cat; the head stays the same. The tail follows the back and can swing. */
function calmShape(c: number, tailAngle: number) {
  const k = 0.75 * (c - 0.3);
  const factor = (y: number) => 1 + k * Math.min(1, Math.max(0, (y - NECK_Y) / (BELLY_Y - NECK_Y)));
  const shift = (152 - BODY_CX) * (factor(TAIL_ROOT[1]) - 1);
  const a = (tailAngle * Math.PI) / 180;
  const pts = CALM_PTS.map(([x, y]): Pt => {
    if (isTail([x, y])) {
      const dx = x - TAIL_ROOT[0], dy = y - TAIL_ROOT[1];
      return [TAIL_ROOT[0] + shift + dx * Math.cos(a) - dy * Math.sin(a), TAIL_ROOT[1] + dx * Math.sin(a) + dy * Math.cos(a)];
    }
    return [BODY_CX + (x - BODY_CX) * factor(y), y];
  });
  return smooth(pts);
}

const EYES: Pt[] = [[64, 54], [99.7, 53.7]];

function CalmEyes({ mood, pal }: { mood: Mood; pal: Pal }) {
  const lid = pal.outline ?? EYE; // closed eyes: yellow on dark fur, dark on light fur
  if (mood === "happy" || mood === "play") {
    return (
      <g stroke={lid} strokeWidth="3.2" strokeLinecap="round" fill="none">
        {EYES.map(([x, y]) => <path key={x} d={`M ${x - 7} ${y + 2} q 7 -9 14 0`} />)}
      </g>
    );
  }
  if (mood === "sleepy") {
    return (
      <g stroke={lid} strokeWidth="3" strokeLinecap="round" fill="none">
        {EYES.map(([x, y]) => <path key={x} d={`M ${x - 7} ${y + 1} q 7 5 14 0`} />)}
      </g>
    );
  }
  // yellow ring eyes like the picture; they blink every few seconds
  return (
    <motion.g
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
      animate={{ scaleY: [1, 1, 0.1, 1] }}
      transition={{ duration: 0.35, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 3.4 }}
    >
      {/* thick yellow ring, wider on the outer side; the black pupil sits toward the nose, as in the picture */}
      {EYES.map(([x, y], i) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx="8" ry="8.6" fill={EYE} />
          <ellipse cx={x + (i === 0 ? 1.7 : -1.7)} cy={y + 0.2} rx="4.6" ry="6.2" fill={PUPIL} />
        </g>
      ))}
    </motion.g>
  );
}

function CalmCat({ c, mood, pal }: { c: number; mood: Mood; pal: Pal }) {
  const line = pal.outline ? { stroke: pal.outline, strokeWidth: 1.6, strokeLinejoin: "round" as const } : {};
  const swing = mood === "play" ? 10 : 4;
  const k = 0.75 * (c - 0.3);
  const pawX = (x: number) => BODY_CX + (x - BODY_CX) * (1 + k);
  return (
    <motion.g
      style={{ transformBox: "view-box", transformOrigin: "105px 210px" }}
      animate={{ rotate: mood === "play" ? [0, 2.5, 0, -2, 0] : mood === "sleepy" ? 2 : 0 }}
      transition={mood === "play" ? loop(1.2) : { duration: 0.6, ease: EASE }}
    >
      {/* breathing body; the tail tip swings */}
      <motion.g
        style={{ transformBox: "view-box", transformOrigin: "105px 210px" }}
        animate={{ scaleY: mood === "sleepy" ? [1, 1.025, 1] : [1, 1.012, 1] }}
        transition={loop(mood === "sleepy" ? 2.6 : 1.8)}
      >
        <motion.path
          fill={pal.fur}
          {...line}
          initial={false}
          animate={{ d: [calmShape(c, 0), calmShape(c, -swing), calmShape(c, 0), calmShape(c, swing * 0.4), calmShape(c, 0)] }}
          transition={loop(mood === "play" ? 1 : 3)}
        />
        {/* two round front paws, as in the picture */}
        <motion.ellipse cy="188" rx="10" ry="8" fill={pal.fur} {...line} initial={false} animate={{ cx: pawX(66) }} transition={spring} />
        <motion.ellipse cy="189.5" rx="10" ry="7.5" fill={pal.fur} {...line} initial={false} animate={{ cx: pawX(87) }} transition={spring} />
      </motion.g>
      <CalmEyes mood={mood} pal={pal} />
      <path d="M 80 61 h 4.4 l -2.2 2.6 z" fill={NOSE} />
      {mood === "eat" && (
        <motion.ellipse cx="82" cy="68" rx="3" ry="2.2" fill={NOSE}
          style={{ transformBox: "fill-box", transformOrigin: "top" }}
          animate={{ scaleY: [1, 0.3, 1] }} transition={loop(0.45)} />
      )}
    </motion.g>
  );
}

/* ---------- scared, puffed-up pose (second picture) ---------- */

const SCARED_CX = 112;

function ScaredCat({ c, pal }: { c: number; pal: Pal }) {
  const ring = pal.outline ?? "#fff"; // white eye rings on dark fur, dark rings on light fur
  const f = 1 + 0.55 * (c - 0.3);
  const pts = SCARED_PTS.map(([x, y]): Pt => [SCARED_CX + (x - SCARED_CX) * f, y]);
  const eye = (x: number) => SCARED_CX + (x - SCARED_CX) * f;
  return (
    <motion.g
      // little shiver while scared
      animate={{ x: [-1, 1, -1] }}
      transition={{ duration: 0.12, repeat: Infinity, ease: "linear" }}
    >
      <motion.path fill={pal.scared} stroke={pal.outline} strokeWidth={pal.outline ? 1.6 : 0} initial={false} animate={{ d: jagged(pts) }} transition={spring} />
      {/* ring eyes */}
      <ellipse cx={eye(71.5)} cy={86.5} rx="7.2" ry="12" fill={pal.scared} stroke={ring} strokeWidth="2.8" />
      <ellipse cx={eye(101.4)} cy={86} rx="7.6" ry="12.8" fill={pal.scared} stroke={ring} strokeWidth="2.8" />
      {/* "!" above the head */}
      <motion.text
        x={eye(150)} y="30" fontSize="24" fontWeight="800" fill="var(--color-risk)"
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", bounce: 0.6, duration: 0.5, delay: 0.1 }}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
      >
        !
      </motion.text>
    </motion.g>
  );
}

export default function Cat({
  chub = 0.3,
  mood = "idle",
  size = 220,
  className = "",
  label,
  bump = 0,
  color,
}: {
  chub?: number;
  mood?: Mood;
  size?: number;
  className?: string;
  label?: string;
  bump?: number;
  color?: CatColor;
}) {
  const ctxColor = useCatColor();
  const pal = PALETTE[color ?? ctxColor];
  const c = Math.min(1, Math.max(0, chub));
  const scared = mood === "scared";

  return (
    <svg viewBox="0 0 240 230" width={size} className={`overflow-visible ${className}`} role="img" aria-label={label ?? "cat"}>
      {/* ground shadow grows with the body */}
      <motion.ellipse cx="112" cy="213" ry="5" fill="var(--color-line)" initial={false} animate={{ rx: 62 + c * 34 }} transition={spring} />

      <AnimatePresence mode="wait" initial={false}>
        {scared ? (
          // a new key on every bump remounts the group, so the jump plays again
          <motion.g
            key={`scared-${bump}`}
            initial={{ y: 0, opacity: 1 }}
            animate={{ y: [0, -52, 0, -14, 0] }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.7, times: [0, 0.35, 0.6, 0.8, 1], ease: "easeOut" }}
          >
            <ScaredCat c={c} pal={pal} />
          </motion.g>
        ) : (
          <motion.g key="calm" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.25, ease: EASE }}>
            <CalmCat c={c} mood={mood} pal={pal} />
          </motion.g>
        )}
      </AnimatePresence>

      {/* props for each mood */}
      <AnimatePresence>
        {mood === "eat" && (
          <motion.g key="bowl" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8, transition: { duration: 0.2 } }}
            transition={{ duration: 0.3, ease: EASE }}>
            <g transform="translate(-26 176) scale(1.15)">
              {/* heap of kibble */}
              <path d="M 7 13 Q 12 1 31 0 Q 50 1 55 13 Z" fill="#5a3522" />
              {[[13, 10, "#7a4a2e"], [20, 6, "#8c5a3a"], [27, 4, "#6b3f27"], [35, 4, "#7a4a2e"], [42, 6, "#5e3a24"], [49, 10, "#8c5a3a"],
                [17, 11, "#5e3a24"], [25, 9, "#8c5a3a"], [32, 8, "#7a4a2e"], [39, 9, "#6b3f27"], [46, 11, "#7a4a2e"], [30, 12, "#5e3a24"]].map(([x, y, col], i) => (
                <motion.ellipse key={i} cx={x as number} cy={y as number} rx="3.6" ry="2.6" fill={col as string}
                  animate={{ y: [0, -1.5, 0] }} transition={loop(0.9, i * 0.07)} />
              ))}
              {/* bowl */}
              <path d="M 3 12 H 59 L 54 29 Q 53 31 50.5 31 H 11.5 Q 9 31 8 29 Z" fill="#3a6647" />
              <path d="M 3 12 H 59 L 58 15 H 4 Z" fill="#4b7f59" />
              <path d="M 49 15 L 46 28" stroke="#4b7f59" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
              {/* fish on the bowl */}
              <g fill="#e6ede4">
                <path d="M 21 22 Q 27 16 34 22 Q 27 28 21 22 Z" />
                <path d="M 33.5 22 L 39 18.5 L 37.5 22 L 39 25.5 Z" />
              </g>
              <circle cx="24.5" cy="21.5" r="0.9" fill="#3a6647" />
            </g>
          </motion.g>
        )}
        {mood === "play" && (
          <motion.g key="ball" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
            <motion.g animate={{ x: [0, -10, 0], y: [0, -14, 0], rotate: [0, -180, -360] }} transition={loop(0.7)}
              style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <circle cx="34" cy="200" r="13" fill="var(--color-safe)" stroke="var(--color-ink)" strokeWidth="2.5" />
              <path d="M 23 194 q 11 4 22 0 M 24 205 q 10 -6 20 2" stroke="#e9ebdc" strokeWidth="2" fill="none" />
            </motion.g>
          </motion.g>
        )}
        {mood === "sleepy" && (
          <motion.g key="z" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }} fill="var(--color-ink-2)" fontWeight="700">
            {[0, 1, 2].map((i) => (
              <motion.text key={i} x={135 + i * 12} y={40 - i * 14} fontSize={12 + i * 4}
                animate={{ opacity: [0, 1, 0], y: [0, -10, -20] }} transition={loop(2.4, i * 0.6)}>
                z
              </motion.text>
            ))}
          </motion.g>
        )}
        {mood === "happy" && (
          <motion.path key="heart" d="M 0 4 C -8 -4 -4 -12 0 -6 C 4 -12 8 -4 0 4 Z" fill="var(--color-risk)"
            initial={{ opacity: 0, x: 140, y: 30, scale: 0.6 }}
            animate={{ opacity: [0, 1, 0], y: [30, 12, 0], scale: [0.6, 1.2, 1] }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 0.8 }} />
        )}
      </AnimatePresence>
    </svg>
  );
}

/** Speech bubble next to the cat; the text fades when it changes. */
export function Bubble({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`relative ${className}`} aria-live="polite">
      <AnimatePresence mode="wait">
        <motion.p
          key={text}
          initial={{ opacity: 0, y: 6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.25, ease: EASE }}
          className="relative bg-card border border-line rounded-2xl px-4 py-3 text-sm leading-snug text-pretty shadow-[0_10px_24px_-16px_rgb(43_20_22/0.35)]"
        >
          {text}
          <span className="absolute -bottom-[7px] left-10 size-3 rotate-45 bg-card border-r border-b border-line" aria-hidden />
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
