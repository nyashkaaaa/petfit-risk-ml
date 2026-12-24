import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Answers } from "./api";
import Intro from "./components/Intro";
import Survey from "./components/Survey";
import Result from "./components/Result";
import { Logo } from "./components/ui";
import { useLang, type Lang } from "./i18n";
import { CatColorContext } from "./catColor";

const LANG_LABEL: Record<Lang, string> = { ru: "RU", kk: "ҚАЗ", en: "EN" };

type View = { name: "intro" } | { name: "survey" } | { name: "result"; answers: Answers };

const page = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.25, 1, 0.5, 1] as const } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

function LangSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <div role="radiogroup" aria-label={t.header.lang} className="flex rounded-full border border-line bg-card p-0.5 text-xs font-medium">
      {(["ru", "kk", "en"] as Lang[]).map((l) => (
        <button
          key={l}
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={`relative h-7 px-3 rounded-full transition-colors ${lang === l ? "text-paper" : "text-ink-2 hover:text-ink"}`}
        >
          {lang === l && (
            <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", bounce: 0.2, duration: 0.3 }} />
          )}
          <span className="relative">{LANG_LABEL[l]}</span>
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const { t } = useLang();
  const [view, setView] = useState<View>({ name: "intro" });
  const answers = useRef<Answers | null>(null); // kept so that Back from the result opens the filled questionnaire
  const go = (v: View) => {
    answers.current = v.name === "result" ? v.answers : null;
    window.history.pushState({ view: v.name, step: 0 }, "");
    setView(v);
    window.scrollTo({ top: 0 });
  };

  // The phone's Back button moves between the screens instead of closing the app.
  useEffect(() => {
    window.history.replaceState({ view: "intro" }, "");
    const onPop = (e: PopStateEvent) => {
      const name = e.state?.view;
      if (name === "survey") setView((v) => (v.name === "survey" ? v : { name: "survey" }));
      else if (name === "result" && answers.current) setView({ name: "result", answers: answers.current });
      else setView({ name: "intro" });
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="mx-auto w-full max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <button onClick={() => go({ name: "intro" })} className="flex items-center gap-2" aria-label={t.header.home}>
          <Logo />
        </button>
        <div className="flex items-center gap-4">
          {view.name !== "survey" && (
            <button
              onClick={() => go({ name: "survey" })}
              className="text-sm font-medium text-ink-2 hover:text-ink transition-colors"
            >
              {view.name === "result" ? t.header.again : t.header.start}
            </button>
          )}
          <LangSwitch />
        </div>
      </header>

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div key={view.name} {...page}>
            {view.name === "intro" && <Intro onStart={() => go({ name: "survey" })} />}
            {view.name === "survey" && <Survey initial={answers.current} onDone={(answers) => go({ name: "result", answers })} />}
            {view.name === "result" && (
              <CatColorContext.Provider value={view.answers.cat_color ?? "black"}>
                <Result answers={view.answers} />
              </CatColorContext.Provider>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className={`mx-auto w-full max-w-6xl px-5 sm:px-8 py-10 text-sm text-ink-3 flex flex-col sm:flex-row gap-2 justify-between ${view.name === "result" ? "max-lg:pb-28" : ""}`}>
        <span>{t.footer.left}</span>
        <span>{t.footer.right}</span>
      </footer>
    </div>
  );
}
