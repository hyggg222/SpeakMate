import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { PARTS } from "@/lib/drill/framework";
import type { Audio, Recorder, StoryRef } from "@/lib/drill/types";
import { fmt } from "./DrillApp";

const PHRASE_KEYS = [
  "drill.phrase.1",
  "drill.phrase.2",
  "drill.phrase.3",
  "drill.phrase.4",
] as const;

type Props = {
  question: string;
  folder: string;
  n: number;
  pinned?: string;
  recorder: Recorder;
  onDone: (audio: Audio) => void;
  onBack: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onRecordingChange?: (recording: boolean) => void;
  stories?: StoryRef[];
  storyId?: string;
  storyTitle?: string;
  onStoryChange?: (storyId?: string, storyTitle?: string) => void;
};

const TARGET = 120;

// Formats seconds as m:ss.
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Records one take with the answer plan beside it; only the user's Stop ends it.
export function Answer(p: Props) {
  const { t } = useLanguage();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const recordingRef = useRef(false);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const recorderRef = useRef(p.recorder);
  const onRecordingChangeRef = useRef(p.onRecordingChange);
  useEffect(() => {
    recorderRef.current = p.recorder;
    onRecordingChangeRef.current = p.onRecordingChange;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recordingRef.current) {
        recordingRef.current = false;
        onRecordingChangeRef.current?.(false);
        void recorderRef.current.stop().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - started) / 1000), 250);
    return () => clearInterval(timer);
  }, [recording]);

  async function start() {
    if (startingRef.current || recordingRef.current) return;
    startingRef.current = true;
    setError("");
    try {
      await p.recorder.start();
      if (!mountedRef.current) {
        void p.recorder.stop().catch(() => {});
        return;
      }
      recordingRef.current = true;
      setSeconds(0);
      setRecording(true);
      p.onRecordingChange?.(true);
    } catch (e) {
      if (mountedRef.current) {
        setError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? t("drill.answer.micBlocked")
            : fmt(t("drill.answer.startError"), {
                msg: e instanceof Error ? e.message : String(e),
              }),
        );
      }
    } finally {
      startingRef.current = false;
    }
  }

  async function stop() {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    setRecording(false);
    p.onRecordingChange?.(false);
    p.onDone(await p.recorder.stop());
  }

  // Space starts and stops recording, except while typing or on a focused button.
  const toggle = useRef(() => {});
  useEffect(() => {
    toggle.current = () => void (recording ? stop() : start());
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const el = e.target as HTMLElement;
      if (e.code !== "Space" && e.key !== " ") return;
      if (el.closest("input, textarea, button, summary, a")) return;
      e.preventDefault();
      toggle.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <section className="space-y-4">
      <nav
        aria-label={t("drill.answer.breadcrumb")}
        className="text-xs text-slate-500 flex items-center gap-1.5"
      >
        <button
          className="font-semibold underline disabled:opacity-50 cursor-pointer"
          style={{ color: "var(--teal)" }}
          onClick={p.onBack}
          disabled={recording}
        >
          {t("drill.nav.library")}
        </button>
        <span>›</span>
        <span>{p.folder}</span>
        <span>›</span>
        <span>{fmt(t("drill.answer.takeCrumb"), { n: p.n })}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 py-3 border-b border-slate-200">
            <span
              className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold text-white shrink-0"
              style={{ backgroundColor: "var(--teal)" }}
            >
              2
            </span>
            <h2 className="flex-1 text-base font-semibold text-slate-800">
              {fmt(t("drill.answer.title"), { n: p.n })}
            </h2>
            <button
              className="px-3 py-1.5 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              aria-label={t("drill.answer.prev")}
              onClick={p.onPrev}
              disabled={!p.onPrev || recording}
            >
              ‹
            </button>
            <button
              className="px-3 py-1.5 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              aria-label={t("drill.answer.next")}
              onClick={p.onNext}
              disabled={!p.onNext || recording}
            >
              ›
            </button>
          </div>
          <div className="p-5 space-y-5">
            <p className="text-lg font-semibold text-slate-800">{p.question}</p>
            <p
              className="pl-3 py-1 border-l-[3px] text-sm font-semibold text-slate-800"
              style={{ borderColor: "var(--teal)" }}
            >
              {p.pinned
                ? fmt(t("drill.answer.mainFix"), { fix: p.pinned })
                : t("drill.answer.defaultFocus")}
            </p>
            <div className="flex items-center gap-4">
              {recording ? (
                <button
                  className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shrink-0 cursor-pointer"
                  onClick={stop}
                >
                  {t("drill.answer.stop")}
                </button>
              ) : (
                <button
                  className="w-16 h-16 rounded-full text-white text-sm font-semibold shrink-0 cursor-pointer"
                  style={{ backgroundColor: "var(--teal)" }}
                  onClick={start}
                >
                  {t("drill.answer.record")}
                </button>
              )}
              <div className="space-y-1">
                <div className="text-2xl font-semibold text-slate-800 tabular-nums">
                  {clock(seconds)}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    {fmt(t("drill.answer.target"), { time: clock(TARGET) })}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {t("drill.answer.press")}{" "}
                  <kbd className="px-1.5 py-0.5 text-[11px] font-semibold border border-slate-300 border-b-2 rounded">
                    Space
                  </kbd>{" "}
                  {recording ? t("drill.answer.toStop") : t("drill.answer.toStart")}
                </div>
              </div>
            </div>
            {error && (
              <p role="alert" className="text-sm font-medium text-red-600">
                {error}
              </p>
            )}
          </div>
        </div>

        <section
          aria-labelledby="plan"
          className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-slate-200">
            <h2 id="plan" className="text-base font-semibold text-slate-800">
              {t("drill.answer.planTitle")}
            </h2>
          </div>
          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-600">{t("drill.opener")}</p>
            <ol className="space-y-2 list-none p-0 m-0">
              {PARTS.map((part) => (
                <li
                  key={part.name}
                  className="grid grid-cols-[64px_minmax(0,1fr)] gap-2 text-sm text-slate-700"
                >
                  <span className="text-xs font-bold" style={{ color: "var(--teal)" }}>
                    {part.step}
                  </span>
                  <span>
                    <b className="text-slate-800">{part.name}</b> · {t(`drill.part.${part.name}.cue`)}{" "}
                    <span className="text-xs text-slate-500">{t(`drill.part.${part.name}.time`)}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-slate-500">{t("drill.answer.planRules")}</p>
            <details className="text-sm">
              <summary
                className="font-semibold cursor-pointer"
                style={{ color: "var(--teal)" }}
              >
                {t("drill.answer.phrases")}
              </summary>
              <ul className="mt-2 pl-5 space-y-1 list-disc">
                {PHRASE_KEYS.map((key) => (
                  <li key={key} className="text-xs text-slate-600">
                    {t(key)}
                  </li>
                ))}
              </ul>
            </details>
            <p className="text-xs text-slate-500">{t("drill.answer.sampleAfter")}</p>
            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              {(() => {
                const loaded = p.stories ?? [];
                const missing = p.storyId && !loaded.some((s) => s.id === p.storyId);
                const options = missing
                  ? [{ id: p.storyId!, title: p.storyTitle ?? "" }, ...loaded]
                  : loaded;
                if (options.length === 0) {
                  return (
                    <p className="text-xs text-slate-500">
                      <Link
                        href="/stories"
                        className="font-semibold underline"
                        style={{ color: "var(--teal)" }}
                      >
                        {t("drill.story.empty")}
                      </Link>
                    </p>
                  );
                }
                return (
                  <>
                    <label htmlFor="story" className="block text-xs font-semibold text-slate-500">
                      {t("drill.story.label")}
                    </label>
                    <select
                      id="story"
                      value={p.storyId ?? ""}
                      onChange={(e) => {
                        const id = e.target.value || undefined;
                        const title = id ? options.find((s) => s.id === id)?.title : undefined;
                        p.onStoryChange?.(id, title);
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
                    >
                      <option value="">{t("drill.story.none")}</option>
                      {options.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </>
                );
              })()}
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
