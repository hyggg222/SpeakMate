import type { ReactNode } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { PARTS, score, total } from "@/lib/drill/framework";
import type { Take } from "@/lib/drill/types";
import { fmt } from "./DrillApp";

const pips = (n: number) => "●".repeat(n) + "○".repeat(4 - n);

// Feedback for one take: score, then the main fix, then each framework part.
export function FeedbackView(p: { take: Take; previous?: Take; best?: Take; actions: ReactNode }) {
  const { t } = useLanguage();
  const { feedback: f, metrics: m, n } = p.take;
  const before = p.previous;
  const { total: pct, rows } = score(f.checks, m);
  const points = (name: string) => rows.find((r) => r.name === name)!;
  const delivery = rows.slice(PARTS.length);

  return (
    <section className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-200">
        <span
          className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold text-white shrink-0"
          style={{ backgroundColor: "var(--teal)" }}
        >
          4
        </span>
        <h2 className="text-base font-semibold text-slate-800">
          {fmt(t("drill.feedback.title"), { n })}
        </h2>
        <span className="ml-auto text-xs text-slate-500">{m.seconds}s</span>
      </div>
      <div className="p-5 space-y-5">
        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.score")}</h3>
          <b
            className="block text-4xl leading-tight font-bold tabular-nums"
            style={{ color: "var(--teal)" }}
          >
            {pct}%
          </b>
          {p.best && (
            <span className="block text-xs text-slate-500">
              {p.best.id === p.take.id
                ? t("drill.feedback.bestSoFar")
                : fmt(t("drill.feedback.bestOf"), { pct: total(p.best), n: p.best.n })}
            </span>
          )}
        </div>

        {before && (
          <div className="border border-slate-200 rounded-xl p-4 space-y-1">
            <h3 className="text-xs font-semibold text-slate-500">
              {t("drill.feedback.whatChanged")}
            </h3>
            <p className="text-sm text-slate-600">
              {fmt(t("drill.feedback.whatChangedBody"), {
                prevPct: total(before),
                pct,
                prevN: before.n,
                prevFix: before.feedback.mainFix,
                prevWpm: before.metrics.wpm,
                wpm: m.wpm,
                prevFillers: before.metrics.fillersPer100,
                fillers: m.fillersPer100,
              })}
            </p>
          </div>
        )}

        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.mainFix")}</h3>
          <p
            className="pl-3 py-1 border-l-[3px] text-sm font-semibold text-slate-800"
            style={{ borderColor: "var(--teal)" }}
          >
            {f.mainFix}
          </p>
          {f.say && (
            <p className="text-xs text-slate-600">
              {fmt(t("drill.feedback.say"), { say: f.say })}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.framework")}</h3>
          <div className="space-y-2">
            {PARTS.map((part) => {
              const c = f.checks.find((x) => x.name === part.name);
              const r = points(part.name);
              return (
                <div
                  key={part.name}
                  className="grid grid-cols-1 sm:grid-cols-[135px_minmax(0,1fr)] gap-1 sm:gap-3 text-sm text-slate-700"
                >
                  <span className="font-semibold text-slate-800">
                    <span className="text-xs font-normal text-slate-500">{part.step}</span>{" "}
                    {part.name}
                  </span>
                  <span>
                    <span
                      className="tracking-widest font-bold"
                      style={{ color: "var(--teal)" }}
                      aria-hidden
                    >
                      {pips(c?.level ?? 1)}
                    </span>{" "}
                    <b
                      className="text-slate-800"
                      aria-label={fmt(t("drill.feedback.pointsAria"), {
                        name: part.name,
                        points: r.points,
                        max: r.max,
                      })}
                    >
                      {r.points}/{r.max}
                    </b>{" "}
                    · {c?.note ?? t("drill.feedback.missing")}
                    {c?.quote && (
                      <span style={{ color: "var(--teal)" }}> “{c.quote}”</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {f.againstSample && (
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-slate-500">
              {t("drill.feedback.againstSample")}
            </h3>
            <p className="text-sm text-slate-700">{f.againstSample}</p>
          </div>
        )}

        {p.take.story && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">
              {t("drill.story.section")}
            </h3>
            <p className="text-sm font-semibold text-slate-800">
              {p.take.story.title} · {fmt(t("drill.story.coverage"), { pct: p.take.story.coverageScore })}
            </p>
            {p.take.story.feedback && (
              <p className="text-sm text-slate-700">{p.take.story.feedback}</p>
            )}
            {p.take.story.missedParts.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500">{t("drill.story.missed")}</p>
                <ul className="pl-5 space-y-1 list-disc text-sm text-slate-700">
                  {p.take.story.missedParts.map((part) => (
                    <li key={part}>{part}</li>
                  ))}
                </ul>
              </div>
            )}
            {p.take.story.addedParts.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500">{t("drill.story.added")}</p>
                <ul className="pl-5 space-y-1 list-disc text-sm text-slate-700">
                  {p.take.story.addedParts.map((part) => (
                    <li key={part}>{part}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.worked")}</h3>
          <ul className="pl-5 space-y-1 list-disc text-sm text-slate-700">
            {f.worked.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.fixNext")}</h3>
          <ul className="pl-5 space-y-1 list-disc text-sm text-slate-700">
            {f.fixNext.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.delivery")}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            <div className="border border-slate-200 rounded-xl p-3">
              <b className="block text-xl text-slate-800">{m.wpm}</b>
              <span className="text-xs text-slate-500">{t("drill.feedback.wpmHint")}</span>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <b className="block text-xl text-slate-800">{m.fillersPer100}</b>
              <span className="text-xs text-slate-500">{t("drill.feedback.fillersHint")}</span>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <b className="block text-xl text-slate-800">
                {m.we} : {m.i}
              </b>
              <span className="text-xs text-slate-500">{t("drill.feedback.weVsI")}</span>
            </div>
          </div>
          <ul className="list-none p-0 m-0 space-y-1 text-sm text-slate-700 pt-1">
            {delivery.map((r) => (
              <li key={r.name}>
                {r.points > 0 ? "✓" : "✗"} {r.id ? t(`drill.rule.${r.id}`) : r.name} · {r.points}/{r.max}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.improved")}</h3>
          <details className="text-sm text-slate-700">
            <summary className="font-semibold cursor-pointer" style={{ color: "var(--teal)" }}>
              {t("drill.feedback.showImproved")}
            </summary>
            <p className="mt-2">{f.improved}</p>
          </details>
        </div>

        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-500">{t("drill.feedback.followUp")}</h3>
          <p className="text-sm text-slate-700">{f.followUp}</p>
        </div>

        <details className="text-sm">
          <summary className="font-semibold cursor-pointer" style={{ color: "var(--teal)" }}>
            {t("drill.feedback.yourTranscript")}
          </summary>
          <p className="mt-2 text-xs text-slate-600">{p.take.transcript}</p>
        </details>

        {p.actions}
      </div>
    </section>
  );
}
