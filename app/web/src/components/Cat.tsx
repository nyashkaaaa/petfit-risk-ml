import { AnimatePresence, motion } from "motion/react";
import { EASE } from "./ui";

/** PetFit's cat, drawn in SVG and animated with Motion. `chub` 0..1 is how round the body is. */
export type Mood = "idle" | "happy" | "eat" | "play" | "sleepy" | "sad";

const FUR = "#d99a5b";
const FUR_DARK = "#b9773c";
const CREAM = "#f6dfc3";
const INK = "var(--color-ink)";

const loop = (duration: number, delay = 0) => ({ duration, repeat: Infinity, ease: "easeInOut" as const, delay });

function Eyes({ mood }: { mood: Mood }) {
  if (mood === "happy" || mood === "play") {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M -20 -2 q 6 -8 12 0" />
        <path d="M 8 -2 q 6 -8 12 0" />
      </g>
    );
  }
  if (mood === "sleepy") {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M -20 -3 q 6 4 12 0" />
        <path d="M 8 -3 q 6 4 12 0" />
      </g>
    );
  }
  // open eyes that blink every few seconds
  return (
    <motion.g
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
      animate={{ scaleY: [1, 1, 0.1, 1] }}
      transition={{ duration: 0.35, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 3.2 }}
    >
      <ellipse cx="-14" cy="-3" rx="5" ry="6.5" fill={INK} />
      <ellipse cx="14" cy="-3" rx="5" ry="6.5" fill={INK} />
      <circle cx="-12.5" cy="-5.5" r="1.7" fill="#fff" />
      <circle cx="15.5" cy="-5.5" r="1.7" fill="#fff" />
      {mood === "sad" && (
        <g stroke={INK} strokeWidth="2.2" strokeLinecap="round">
          <path d="M -21 -11 l 10 -4" />
          <path d="M 21 -11 l -10 -4" />
        </g>
      )}
    </motion.g>
  );
}

function Mouth({ mood }: { mood: Mood }) {
  if (mood === "eat") {
    return (
      <motion.ellipse
        cx="0" cy="14" rx="5" ry="4" fill="var(--color-risk)" stroke={INK} strokeWidth="2"
        style={{ transformBox: "fill-box", transformOrigin: "top" }}
        animate={{ scaleY: [1, 0.3, 1] }}
        transition={loop(0.45)}
      />
    );
  }
  if (mood === "sad") {
    return <path d="M -7 15 q 7 -6 14 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />;
  }
  return <path d="M 0 9 q -4 6 -9 2 M 0 9 q 4 6 9 2" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />;
}

export default function Cat({
  chub = 0.3,
  mood = "idle",
  size = 220,
  className = "",
  label,
}: {
  chub?: number;
  mood?: Mood;
  size?: number;
  className?: string;
  label?: string;
}) {
  const c = Math.min(1, Math.max(0, chub));
  const bodyRx = 40 + c * 30;
  const headRx = 38 + c * 8;
  const paw = 12 + c * 9;
  const spring = { type: "spring" as const, bounce: 0.35, duration: 0.8 };

  return (
    <svg viewBox="0 0 240 230" width={size} className={`overflow-visible ${className}`} role="img" aria-label={label ?? "cat"}>
      {/* ground shadow grows with the body */}
      <motion.ellipse cx="115" cy="214" ry="6" fill="var(--color-line)" animate={{ rx: bodyRx + 12 }} transition={spring} />

      {/* tail behind the body */}
      <motion.g
        animate={{ x: bodyRx - 40 }}
        transition={spring}
      >
        <motion.g
          style={{ transformBox: "view-box", transformOrigin: "142px 196px" }}
          animate={{ rotate: mood === "play" ? [0, 22, -6, 22, 0] : mood === "sleepy" ? 0 : [0, 10, 0, -5, 0] }}
          transition={loop(mood === "play" ? 1.1 : 2.8)}
        >
          <path d="M 142 196 C 182 198, 196 166, 186 136 C 181 122, 170 120, 166 130" fill="none" stroke={INK} strokeWidth="17" strokeLinecap="round" />
          <path d="M 142 196 C 182 198, 196 166, 186 136 C 181 122, 170 120, 166 130" fill="none" stroke={FUR} strokeWidth="12" strokeLinecap="round" />
          <path d="M 184 150 l 7 2 M 189 166 l 7 0" stroke={FUR_DARK} strokeWidth="3" strokeLinecap="round" />
        </motion.g>
      </motion.g>

      {/* breathing body */}
      <motion.g
        style={{ transformBox: "view-box", transformOrigin: "115px 210px" }}
        animate={{ scaleY: mood === "sleepy" ? [1, 1.03, 1] : [1, 1.015, 1] }}
        transition={loop(mood === "sleepy" ? 2.6 : 1.8)}
      >
        <motion.ellipse cx="115" cy="164" ry="46" fill={FUR} stroke={INK} strokeWidth="3" animate={{ rx: bodyRx }} transition={spring} />
        <motion.ellipse cx="115" cy="172" ry="32" fill={CREAM} animate={{ rx: bodyRx * 0.55 }} transition={spring} />
        {/* side stripes */}
        <motion.g animate={{ x: -(bodyRx - 40) }} transition={spring} stroke={FUR_DARK} strokeWidth="3.5" strokeLinecap="round">
          <path d="M 80 150 q 6 2 9 8" />
          <path d="M 78 166 q 6 2 9 8" />
        </motion.g>
        <motion.g animate={{ x: bodyRx - 40 }} transition={spring} stroke={FUR_DARK} strokeWidth="3.5" strokeLinecap="round">
          <path d="M 150 150 q -6 2 -9 8" />
          <path d="M 152 166 q -6 2 -9 8" />
        </motion.g>

        {/* front paws; the right one bats the ball when playing */}
        <motion.ellipse cy="206" rx="12" ry="7.5" fill={FUR} stroke={INK} strokeWidth="3" animate={{ cx: 115 - paw }} transition={spring} />
        <motion.ellipse
          cy="206" rx="12" ry="7.5" fill={FUR} stroke={INK} strokeWidth="3"
          animate={mood === "play" ? { cx: 115 + paw + 6, cy: [206, 190, 206] } : { cx: 115 + paw, cy: 206 }}
          transition={mood === "play" ? { cx: spring, cy: loop(0.7) } : spring}
        />
      </motion.g>

      {/* head */}
      <motion.g
        style={{ transformBox: "view-box", transformOrigin: "115px 120px" }}
        animate={{ rotate: mood === "play" ? [0, 7, 0, -4, 0] : mood === "sad" ? -6 : mood === "sleepy" ? 8 : [0, 2, 0] }}
        transition={mood === "play" ? loop(1.4) : mood === "sad" || mood === "sleepy" ? { duration: 0.6, ease: EASE } : loop(4)}
      >
        <g transform="translate(115 94)">
          {/* ears, the left one twitches now and then */}
          <motion.g
            style={{ transformBox: "view-box", transformOrigin: "-18px -30px" }}
            animate={{ rotate: [0, 0, -14, 0] }}
            transition={{ duration: 0.4, times: [0, 0.3, 0.6, 1], repeat: Infinity, repeatDelay: 4.5 }}
          >
            <path d="M -36 -14 L -30 -52 L -8 -32 Z" fill={FUR} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
            <path d="M -30 -20 L -27 -42 L -15 -31 Z" fill="var(--color-blush)" />
          </motion.g>
          <path d="M 36 -14 L 30 -52 L 8 -32 Z" fill={FUR} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M 30 -20 L 27 -42 L 15 -31 Z" fill="var(--color-blush)" />

          <motion.ellipse cx="0" cy="0" ry="34" fill={FUR} stroke={INK} strokeWidth="3" animate={{ rx: headRx }} transition={spring} />
          <g stroke={FUR_DARK} strokeWidth="3.5" strokeLinecap="round">
            <path d="M -9 -31 l 2 9" />
            <path d="M 0 -33 v 10" />
            <path d="M 9 -31 l -2 9" />
          </g>
          <ellipse cx="0" cy="12" rx="16" ry="11" fill={CREAM} />
          <circle cx="-24" cy="9" r="6" fill="var(--color-blush)" opacity="0.75" />
          <circle cx="24" cy="9" r="6" fill="var(--color-blush)" opacity="0.75" />

          <Eyes mood={mood} />
          <path d="M -4.5 4 h 9 l -4.5 5 z" fill="var(--color-risk)" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
          <Mouth mood={mood} />

          <g stroke={INK} strokeWidth="1.6" strokeLinecap="round" opacity="0.8">
            <path d="M -17 8 L -44 3" />
            <path d="M -17 12 L -44 14" />
            <path d="M 17 8 L 44 3" />
            <path d="M 17 12 L 44 14" />
          </g>
        </g>
      </motion.g>

      {/* props for each mood */}
      <AnimatePresence>
        {mood === "eat" && (
          <motion.g key="bowl" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.3, ease: EASE }}>
            <path d="M 12 196 h 44 l -6 16 h -32 z" fill="var(--color-risk)" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
            {[18, 26, 34, 42, 30, 22, 38].map((x, i) => (
              <motion.circle key={i} cx={x + 2} cy={192 - (i > 3 ? 5 : 0)} r="3.4" fill={FUR_DARK} stroke={INK} strokeWidth="1"
                animate={{ y: [0, -2, 0] }} transition={loop(0.9, i * 0.1)} />
            ))}
          </motion.g>
        )}
        {mood === "play" && (
          <motion.g key="ball" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
            <motion.g animate={{ x: [0, 10, 0], y: [0, -14, 0], rotate: [0, 180, 360] }} transition={loop(0.7)}
              style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <circle cx="214" cy="200" r="13" fill="var(--color-safe)" stroke={INK} strokeWidth="2.5" />
              <path d="M 203 194 q 11 4 22 0 M 204 205 q 10 -6 20 2" stroke="#e9ebdc" strokeWidth="2" fill="none" />
            </motion.g>
          </motion.g>
        )}
        {mood === "sleepy" && (
          <motion.g key="z" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }} fill="var(--color-ink-2)" fontWeight="700">
            {[0, 1, 2].map((i) => (
              <motion.text key={i} x={160 + i * 12} y={60 - i * 14} fontSize={12 + i * 4}
                animate={{ opacity: [0, 1, 0], y: [0, -10, -20] }} transition={loop(2.4, i * 0.6)}>
                z
              </motion.text>
            ))}
          </motion.g>
        )}
        {mood === "happy" && (
          <motion.path key="heart" d="M 0 4 C -8 -4 -4 -12 0 -6 C 4 -12 8 -4 0 4 Z" fill="var(--color-risk)"
            initial={{ opacity: 0, x: 168, y: 54, scale: 0.6 }}
            animate={{ opacity: [0, 1, 0], y: [54, 34, 20], scale: [0.6, 1.2, 1] }}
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
