import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Answers } from "./api";
import Intro from "./components/Intro";
import Survey from "./components/Survey";
import Result from "./components/Result";
import { Logo } from "./components/ui";

type View = { name: "intro" } | { name: "survey" } | { name: "result"; answers: Answers };

const page = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.25, 1, 0.5, 1] as const } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

export default function App() {
  const [view, setView] = useState<View>({ name: "intro" });
  const go = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="mx-auto w-full max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between">
        <button onClick={() => go({ name: "intro" })} className="flex items-center gap-2" aria-label="На главную">
          <Logo />
        </button>
        {view.name !== "survey" && (
          <button
            onClick={() => go({ name: "survey" })}
            className="text-sm font-medium text-ink-2 hover:text-ink transition-colors"
          >
            {view.name === "result" ? "Пройти заново" : "Пройти тест"}
          </button>
        )}
      </header>

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div key={view.name} {...page}>
            {view.name === "intro" && <Intro onStart={() => go({ name: "survey" })} />}
            {view.name === "survey" && <Survey onDone={(answers) => go({ name: "result", answers })} />}
            {view.name === "result" && <Result answers={view.answers} />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-5 sm:px-8 py-10 text-sm text-ink-3 flex flex-col sm:flex-row gap-2 justify-between">
        <span>PetFit · Machine Learning System Design, KBTU 2026</span>
        <span>Не заменяет консультацию ветеринара</span>
      </footer>
    </div>
  );
}
