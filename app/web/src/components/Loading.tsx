import { motion } from "motion/react";
import { useLang } from "../i18n";
import Cat from "./Cat";

/** Shown while the model scores the answers: the cat steps onto the scales. */
export default function Loading() {
  const { t } = useLang();
  return (
    <div className="mx-auto max-w-xl px-5 py-16 flex flex-col items-center text-center" aria-live="polite">
      <div className="relative">
        <motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}>
          <Cat chub={0.45} mood="idle" size={220} label="PetFit cat" />
        </motion.div>
        {/* bathroom scales under the paws */}
        <svg viewBox="0 0 240 46" className="w-[240px] -mt-7 mx-auto" aria-hidden>
          <rect x="30" y="6" width="180" height="30" rx="10" fill="var(--color-card)" stroke="var(--color-ink)" strokeWidth="3" />
          <rect x="92" y="13" width="56" height="16" rx="4" fill="var(--color-ink)" />
          {[0, 1, 2].map((i) => (
            <motion.circle key={i} cx={108 + i * 12} cy="21" r="2.6" fill="var(--color-blush)"
              animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.2 }} />
          ))}
        </svg>
      </div>
      <h2 className="mt-6 text-2xl font-semibold tracking-tight">{t.loading.title}</h2>
      <p className="mt-2 text-sm text-ink-3">{t.loading.note}</p>
    </div>
  );
}
