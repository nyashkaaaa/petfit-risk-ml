import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Answers } from "../api";
import { useLang, type Level } from "../i18n";
import { Button, Card, EASE, Icon } from "./ui";

const PLAY_MIN = 15;
const WALK_MIN = 20;
const WEIGH_MIN = 10;
const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/** Suggested play sessions per day: more for a higher risk level. */
const PLAY_DEFAULT: Record<Level, string[]> = {
  low: ["19:00"],
  medium: ["08:30", "19:00"],
  high: ["08:30", "14:00", "20:00"],
};

const pad = (n: number) => String(n).padStart(2, "0");
const icsDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

/** First date from today (Monday = 0) that falls on one of `days` at time `hm` and is still ahead. */
function firstDate(days: number[], hm: string) {
  const [h, m] = hm.split(":").map(Number);
  const now = new Date();
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    const wd = (d.getDay() + 6) % 7;
    if (days.includes(wd) && d > now) return d;
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, m);
}

interface Ev {
  title: string;
  desc: string;
  start: Date;
  minutes: number;
  rule: string;
}

function buildIcs(events: Ev[]) {
  const stamp = icsDate(new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PetFit//Care schedule//EN", "CALSCALE:GREGORIAN"];
  events.forEach((e, i) => {
    const end = new Date(e.start.getTime() + e.minutes * 60000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:petfit-${Date.now()}-${i}@petfit.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(e.start)}`,
      `DTEND:${icsDate(end)}`,
      `RRULE:${e.rule}`,
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc(e.desc)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT10M",
      `DESCRIPTION:${esc(e.title)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function DayChips({ days, onChange, labels, single = false }: { days: number[]; onChange: (d: number[]) => void; labels: string[]; single?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((l, i) => {
        const on = days.includes(i);
        return (
          <button
            key={l}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(single ? [i] : on ? days.filter((d) => d !== i) : [...days, i].sort())}
            className={`size-9 rounded-full text-xs font-medium border transition-colors active:scale-95 ${
              on ? "bg-ink text-paper border-ink" : "border-line bg-card hover:border-ink-3"
            }`}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

function TimeInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      type="time"
      aria-label={label}
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      className="h-10 px-3 rounded-xl border border-line bg-paper text-sm tabular outline-none focus:border-ink"
    />
  );
}

function Row({ dot, title, note, on, onToggle, children, onLabel, offLabel }: {
  dot: string; title: string; note: string; on: boolean; onToggle?: (v: boolean) => void; children: ReactNode; onLabel: string; offLabel: string;
}) {
  return (
    <div className="py-5 first:pt-0 last:pb-0 grid sm:grid-cols-[220px_1fr] gap-3 sm:gap-6">
      <div className="flex items-start gap-3">
        <span className={`mt-1.5 size-3 rounded-full shrink-0 ${dot}`} />
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-sm text-ink-3 text-pretty">{note}</p>
          {onToggle && (
            <button type="button" role="switch" aria-checked={on} onClick={() => onToggle(!on)}
              className="mt-2 text-xs font-medium inline-flex items-center gap-2 text-ink-2 hover:text-ink">
              <span className={`relative w-8 h-[18px] rounded-full transition-colors ${on ? "bg-safe" : "bg-line"}`}>
                <motion.span className="absolute top-0.5 left-0.5 size-[14px] rounded-full bg-card" animate={{ x: on ? 14 : 0 }}
                  transition={{ type: "spring", bounce: 0.3, duration: 0.3 }} />
              </span>
              {on ? onLabel : offLabel}
            </button>
          )}
        </div>
      </div>
      <div className={`flex flex-wrap items-center gap-3 transition-opacity ${on ? "" : "opacity-40 pointer-events-none"}`}>{children}</div>
    </div>
  );
}

export default function Schedule({ level, answers }: { level: Level; answers: Answers }) {
  const { t } = useLang();
  const S = t.schedule;
  const [play, setPlay] = useState<string[]>(PLAY_DEFAULT[level]);
  const [walkOn, setWalkOn] = useState(answers.outdoor === "indoor");
  const [walkDays, setWalkDays] = useState<number[]>([1, 3, 5]);
  const [walkTime, setWalkTime] = useState("18:30");
  const [weighOn, setWeighOn] = useState(true);
  const [weighDay, setWeighDay] = useState<number[]>([6]);
  const [weighTime, setWeighTime] = useState("10:00");
  const [exported, setExported] = useState(false);

  const exportIcs = () => {
    const events: Ev[] = play.map((time) => ({
      title: S.eventPlay(answers.cat_name ?? ""), desc: S.eventPlayDesc, minutes: PLAY_MIN, start: firstDate([0, 1, 2, 3, 4, 5, 6], time), rule: "FREQ=DAILY",
    }));
    if (walkOn && walkDays.length)
      events.push({ title: S.eventWalk(answers.cat_name ?? ""), desc: S.eventWalkDesc, minutes: WALK_MIN, start: firstDate(walkDays, walkTime),
        rule: `FREQ=WEEKLY;BYDAY=${walkDays.map((d) => BYDAY[d]).join(",")}` });
    if (weighOn && weighDay.length)
      events.push({ title: S.eventWeigh(answers.cat_name ?? ""), desc: S.eventWeighDesc, minutes: WEIGH_MIN, start: firstDate(weighDay, weighTime),
        rule: `FREQ=WEEKLY;BYDAY=${BYDAY[weighDay[0]]}` });
    const blob = new Blob([buildIcs(events)], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "petfit-schedule.ics";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExported(true);
    window.setTimeout(() => setExported(false), 2500);
  };

  // week overview: which activities fall on each day
  const week = S.days.map((_, d) => ({
    play: play.length,
    walk: walkOn && walkDays.includes(d),
    weigh: weighOn && weighDay.includes(d),
  }));

  return (
    <section className="mt-20" id="schedule">
      <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">{S.title}</h2>
      <p className="mt-2 text-ink-2 max-w-2xl text-pretty">{S.lead}</p>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-5">
        <Card className="p-6 sm:p-7 divide-y divide-line">
          <Row dot="bg-safe" title={S.play} note={S.playNote(PLAY_MIN)} on onLabel={S.on} offLabel={S.off}>
            <AnimatePresence initial={false}>
              {play.map((time, i) => (
                <motion.span key={i} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.2, ease: EASE }} className="inline-flex items-center gap-1">
                  <TimeInput label={`${S.play} ${i + 1}`} value={time} onChange={(v) => setPlay((p) => p.map((x, j) => (j === i ? v : x)))} />
                  {play.length > 1 && (
                    <button type="button" aria-label={S.remove} onClick={() => setPlay((p) => p.filter((_, j) => j !== i))}
                      className="size-8 grid place-items-center rounded-full text-ink-3 hover:text-ink hover:bg-sand">
                      <Icon name="minus" size={14} />
                    </button>
                  )}
                </motion.span>
              ))}
            </AnimatePresence>
            {play.length < 4 && (
              <button type="button" onClick={() => setPlay((p) => [...p, "21:00"])}
                className="h-10 px-3 rounded-xl border border-dashed border-line text-sm text-ink-2 hover:border-ink-3 hover:text-ink inline-flex items-center gap-1">
                <Icon name="plus" size={14} /> {S.addSession}
              </button>
            )}
          </Row>
          <Row dot="bg-mid" title={S.walk} note={S.walkNote(WALK_MIN)} on={walkOn} onToggle={setWalkOn} onLabel={S.on} offLabel={S.off}>
            <DayChips days={walkDays} onChange={setWalkDays} labels={S.days} />
            <TimeInput label={S.walk} value={walkTime} onChange={setWalkTime} />
          </Row>
          <Row dot="bg-risk" title={S.weigh} note={S.weighNote} on={weighOn} onToggle={setWeighOn} onLabel={S.on} offLabel={S.off}>
            <DayChips days={weighDay} onChange={setWeighDay} labels={S.days} single />
            <TimeInput label={S.weigh} value={weighTime} onChange={setWeighTime} />
          </Row>
        </Card>

        <Card className="p-6 sm:p-7 flex flex-col">
          <p className="text-sm font-medium">{S.week}</p>
          <div className="mt-4 grid grid-cols-7 gap-2">
            {week.map((w, d) => (
              <div key={d} className="flex flex-col items-center gap-1.5">
                <span className="text-xs text-ink-3">{S.days[d]}</span>
                <div className="w-full min-h-28 rounded-xl bg-sand p-1.5 flex flex-col items-center gap-1">
                  {Array.from({ length: w.play }, (_, i) => (
                    <motion.span key={`p${i}`} layout className="w-full h-3 rounded-md bg-safe" />
                  ))}
                  {w.walk && <motion.span layout className="w-full h-3 rounded-md bg-mid" />}
                  {w.weigh && <motion.span layout className="w-full h-3 rounded-md bg-risk" />}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-safe" />{S.play}</span>
            {walkOn && <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-mid" />{S.walk}: {S.perWeek(walkDays.length)}</span>}
            {weighOn && <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-risk" />{S.weigh}</span>}
          </div>
          <div className="mt-auto pt-6">
            <Button onClick={exportIcs} className="w-full">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={exported ? "ok" : "go"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }} className="inline-flex items-center gap-2">
                  {exported ? <><Icon name="check" /> {S.exported}</> : <>{S.export} <Icon name="plus" /></>}
                </motion.span>
              </AnimatePresence>
            </Button>
            <p className="mt-3 text-xs text-ink-3 leading-relaxed text-pretty">{S.exportHint}</p>
          </div>
        </Card>
      </div>
    </section>
  );
}
