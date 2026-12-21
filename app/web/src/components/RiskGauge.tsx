import { motion } from "motion/react";
import { CountUp, EASE } from "./ui";

const R = 100;
const CX = 120;
const CY = 116;
const LEN = Math.PI * R;
const ARC =`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;

/** Point on the half circle for a probability 0..1 (0 = left end, 1 = right end). */
function at(p: number, r = R) {
  const a = Math.PI * (1 - p);
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) };
}

export default function RiskGauge({
  probability,
  baseline,
  atRisk,
  compact = false,
}: {
  probability: number;
  baseline: number;
  atRisk: boolean;
  compact?: boolean;
}) {
  const color = atRisk ? "var(--color-risk)" : "var(--color-safe)";
  const b1 = at(baseline, R - 14);
  const b2 = at(baseline, R + 14);

  return (
    <div className={`relative mx-auto ${compact ? "max-w-[260px]" : "max-w-[340px]"}`}>
      <svg viewBox="0 0 240 132" className="w-full overflow-visible" role="img"
        aria-label={`Вероятность риска ${Math.round(probability * 100)}%, в среднем по опросу ${Math.round(baseline * 100)}%`}>
        <path d={ARC} fill="none" stroke="var(--color-sand)" strokeWidth="18" strokeLinecap="round" />
        <motion.path
          d={ARC}
          fill="none"
          stroke={color}
          strokeWidth="18"
          strokeLinecap="round"
          // explicit dash (not pathLength): a zero-length dash with a round cap draws a stray dot at the arc end
          strokeDasharray={`${LEN} ${LEN}`}
          initial={{ strokeDashoffset: LEN }}
          animate={{ strokeDashoffset: LEN * (1 - Math.max(probability, 0.01)) }}
          transition={{ duration: 1.1, ease: EASE, delay: 0.15 }}
        />
        <line x1={b1.x} y1={b1.y} x2={b2.x} y2={b2.y} stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className={`${compact ? "text-4xl" : "text-6xl"} font-semibold tracking-tight`}>
          <CountUp value={Math.round(probability * 100)} />
          <span className="text-ink-3">%</span>
        </p>
        <p className={`mt-1 text-sm font-medium ${atRisk ? "text-risk-ink" : "text-safe-ink"}`}>
          {atRisk ? "Есть риск ожирения" : "Риск низкий"}
        </p>
      </div>
    </div>
  );
}
