import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { useLang } from "../i18n";

export const EASE = [0.25, 1, 0.5, 1] as const;

/** Authored stroke icons, one weight, instead of unicode arrows. */
const ICONS = {
  right: "M5 12h14M13 6l6 6-6 6",
  left: "M19 12H5M11 6l-6 6 6 6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7",
};
export function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight text-lg">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--color-risk)" />
        <path d="M8 13l3-6 3 5h4l3-5 3 6v6a8 8 0 0 1-16 0z" fill="var(--color-blush)" />
      </svg>
      PetFit
    </span>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" }) {
  const base =
    "inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full font-medium transition-[background-color,color,transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none";
  const look =
    variant === "primary"
      ? "bg-ink text-paper hover:bg-ink/85"
      : "text-ink-2 hover:text-ink hover:bg-sand";
  return (
    <button className={`${base} ${look} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`bg-card rounded-3xl border border-line ${className}`}>{children}</div>;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-3">{children}</p>;
}

/** Number that counts up to its value; jumps straight there when the user prefers reduced motion. */
export function CountUp({ value, decimals = 0, duration = 1.1 }: { value: number; decimals?: number; duration?: number }) {
  const reduce = useReducedMotion();
  const { t } = useLang();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    const controls = animate(shown, value, { duration, ease: EASE, onUpdate: setShown });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);
  return <span className="tabular">{shown.toLocaleString(t.locale, { maximumFractionDigits: decimals, minimumFractionDigits: decimals })}</span>;
}

export interface Option<T> {
  value: T;
  label: string;
  hint?: string;
  /** Optional colour dot shown before the label (used for the fur colour). */
  swatch?: string;
}

/** Single-choice group rendered as pill buttons (radio semantics for screen readers). */
export function Choice<T extends string | number | boolean>({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: Option<T>[];
  value: T | undefined;
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`relative h-11 px-4 rounded-full text-[15px] border transition-colors duration-150 active:scale-[0.97] ${
              active ? "border-ink text-paper" : "border-line bg-card text-ink hover:border-ink-3"
            }`}
          >
            {active && (
              <motion.span
                layoutId={`chip-${name}`}
                className="absolute inset-0 rounded-full bg-ink"
                transition={{ type: "spring", bounce: 0.15, duration: 0.35 }}
              />
            )}
            <span className="relative flex items-center gap-2">
              {o.swatch && <span className="size-4 rounded-full border border-ink-3/60" style={{ background: o.swatch }} aria-hidden />}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  step,
  unit,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  unit: string;
  label: string;
}) {
  const { t } = useLang();
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const btn =
    "size-11 grid place-items-center rounded-full border border-line bg-card hover:border-ink-3 active:scale-[0.94] transition-[transform,border-color] duration-150 disabled:opacity-30";
  return (
    <div className="flex items-center gap-3">
      <button type="button" className={btn} onClick={() => onChange(clamp(value - step))} disabled={value <= min} aria-label={`${label}: ${t.common.less}`}>
        <Icon name="minus" />
      </button>
      <label className="flex items-baseline gap-1.5">
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            const v = parseFloat(e.target.value.replace(",", "."));
            if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
          }}
          className="w-20 text-center text-2xl font-semibold tabular bg-transparent border-b border-line focus:border-ink outline-none py-1 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span className="text-ink-2">{unit}</span>
      </label>
      <button type="button" className={btn} onClick={() => onChange(clamp(value + step))} disabled={value >= max} aria-label={`${label}: ${t.common.more}`}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

/** On / off switch with a label (role="switch" for screen readers). */
export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`w-full flex items-center gap-4 text-left rounded-2xl px-4 py-3 border transition-colors duration-150 ${
        checked ? "border-safe bg-safe-soft" : "border-line bg-card hover:border-ink-3"
      }`}
    >
      <span className={`relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200 ${checked ? "bg-safe" : "bg-line"}`}>
        <motion.span
          className="absolute top-0.5 left-0.5 size-5 rounded-full bg-card shadow"
          animate={{ x: checked ? 20 : 0 }}
          transition={{ type: "spring", bounce: 0.3, duration: 0.3 }}
        />
      </span>
      <span className="flex-1 min-w-0">{children}</span>
    </button>
  );
}
