import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import type { Audio, Deps } from "@/lib/drill/types";

type Props = {
  audio: Audio;
  transcribe: Deps["transcribe"];
  onSubmit: (text: string, audio: Audio) => Promise<void>;
  onAgain: () => void;
};

// Shows the transcript for fixing before anything is scored.
export function CheckTranscript(p: Props) {
  const { t } = useLanguage();
  const { audio, transcribe } = p;
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [transcribeError, setTranscribeError] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef<Audio | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(async () => {
    setTranscribeError("");
    setReviewError("");
    try {
      const result = await transcribe(audio);
      if (!alive.current) return;
      setText(result.transcript);
      setLoaded(true);
    } catch {
      if (!alive.current) return;
      setTranscribeError(t("drill.check.transcribeFailed"));
    }
  }, [audio, transcribe, t]);

  useEffect(() => {
    if (started.current === audio) return;
    started.current = audio;
    void run();
  }, [audio, run]);

  async function submit() {
    setReviewError("");
    setBusy(true);
    try {
      await p.onSubmit(text, audio);
    } catch {
      setReviewError(t("drill.check.reviewFailed"));
      setBusy(false);
    }
  }

  return (
    <section className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-200">
        <span
          className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold text-white shrink-0"
          style={{ backgroundColor: "var(--teal)" }}
        >
          3
        </span>
        <h2 className="text-base font-semibold text-slate-800">{t("drill.check.title")}</h2>
      </div>
      <div className="p-5 space-y-4">
        {transcribeError ? (
          <>
            <p role="alert" className="text-sm font-medium text-red-600">
              {transcribeError}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                className="px-4 py-2 rounded-xl text-sm font-medium text-white shadow-sm cursor-pointer"
                style={{ backgroundColor: "var(--teal)" }}
                onClick={run}
              >
                {t("drill.check.retry")}
              </button>
              <button
                className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                onClick={p.onAgain}
              >
                {t("drill.check.recordAgain")}
              </button>
            </div>
          </>
        ) : !loaded ? (
          <p className="text-sm text-slate-500">{t("drill.check.transcribing")}</p>
        ) : (
          <>
            <div className="space-y-1.5">
              <label htmlFor="transcript" className="block text-sm font-medium text-slate-700">
                {t("drill.check.label")}
              </label>
              <textarea
                id="transcript"
                rows={8}
                maxLength={10000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
              />
              <p className="text-xs text-slate-500">{t("drill.check.hint")}</p>
            </div>
            {reviewError && (
              <p role="alert" className="text-sm font-medium text-red-600">
                {reviewError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {reviewError ? (
                <button
                  className="px-4 py-2 rounded-xl text-sm font-medium text-white shadow-sm disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: "var(--teal)" }}
                  disabled={busy || !text.trim()}
                  onClick={submit}
                >
                  {t("drill.check.retry")}
                </button>
              ) : (
                <button
                  className="px-4 py-2 rounded-xl text-sm font-medium text-white shadow-sm disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: "var(--teal)" }}
                  disabled={busy || !text.trim()}
                  onClick={submit}
                >
                  {busy ? t("drill.check.gettingFeedback") : t("drill.check.getFeedback")}
                </button>
              )}
              <button
                className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                onClick={p.onAgain}
              >
                {t("drill.check.recordAgain")}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
