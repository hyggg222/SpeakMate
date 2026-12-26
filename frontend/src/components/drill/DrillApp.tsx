"use client";

import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { best, ready, total } from "@/lib/drill/framework";
import { metrics } from "@/lib/drill/metrics";
import { keepQuotes } from "@/lib/drill/quotes";
import { offerThird } from "@/lib/drill/retry";
import { createStore, label } from "@/lib/drill/store";
import { cleanCompare } from "@/lib/drill/story";
import { createSyncedStorage } from "@/lib/drill/sync";
import {
  GENERAL,
  type Audio,
  type Deps,
  type Question,
  type StoryRef,
  type Take,
} from "@/lib/drill/types";
import { Answer } from "./Answer";
import { CheckTranscript } from "./CheckTranscript";
import { FeedbackView } from "./FeedbackView";
import { Library } from "./Library";
import { Profile } from "./Profile";

type Screen =
  | { kind: "profile" }
  | { kind: "library" }
  | { kind: "answer"; q: Question }
  | { kind: "check"; q: Question; audio: Audio }
  | { kind: "feedback"; q: Question; take: Take };

// Replaces {key} tokens in a translated string.
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

// Runs the interview drill flow: profile, library, answer, check transcript, feedback.
export function DrillApp({ deps }: { deps: Deps }) {
  const { t } = useLanguage();
  const sync = useMemo(() => createSyncedStorage(localStorage, deps.loadState, deps.saveState), []);
  const store = useMemo(() => createStore(sync), [sync]);
  const [screen, setScreen] = useState<Screen>(() =>
    store.profile() ? { kind: "library" } : { kind: "profile" },
  );
  const [folderId, setFolderId] = useState(GENERAL.id);
  const [recording, setRecording] = useState(false);
  const [stories, setStories] = useState<StoryRef[]>([]);
  const [, setTick] = useState(0);
  const refresh = () => setTick((n) => n + 1);
  const hasProfile = store.profile() !== null;

  useEffect(() => {
    let alive = true;
    let starting = false;

    const loadStories = () => {
      deps.listStories().then(
        (list) => {
          if (alive) setStories(list);
        },
        () => {
          if (alive) setStories([]);
        },
      );
    };

    const startSync = () => {
      if (sync.confirmed() || starting) return;
      starting = true;
      sync.start().then((replaced) => {
        starting = false;
        if (!alive || !replaced) return;
        refresh();
        setScreen((s) => {
          if (store.profile()) return s.kind === "profile" ? { kind: "library" } : s;
          return { kind: "profile" };
        });
      });
    };

    startSync();
    loadStories();
    const unsubscribe = deps.onSignIn(() => {
      startSync();
      loadStories();
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [sync, store, deps.listStories, deps.onSignIn]);

  const last = (q: Question) => store.takes(q.id).at(-1);

  // Reviews the confirmed transcript, then compares with the linked story and saves the take.
  async function review(q: Question, transcript: string, audio: Audio) {
    const current = store.questions(q.folderId).find((x) => x.id === q.id) ?? q;
    const folder = store.folders().find((f) => f.id === current.folderId);
    const previous = last(current);
    const raw = await deps.review({
      question: current.text,
      sample: current.sample,
      resume: store.profile()?.resume ?? "",
      jobDescription: folder?.jobDescription,
      transcript,
      previousMainFix: previous?.feedback.mainFix.slice(0, 500),
    });
    const storyId = current.storyId;
    let compared = null;
    if (storyId) {
      try {
        compared = cleanCompare(await deps.compareStory(storyId, transcript));
      } catch {
        compared = null;
      }
    }
    const title = current.storyTitle ?? stories.find((s) => s.id === storyId)?.title ?? "";
    const take = store.addTake(current.id, {
      transcript,
      seconds: audio.seconds,
      metrics: metrics(transcript, audio.seconds),
      feedback: keepQuotes(raw, transcript),
      ...(compared ? { story: { ...compared, title } } : {}),
    });
    setScreen({ kind: "feedback", q: current, take });
  }

  function body() {
    switch (screen.kind) {
      case "profile":
        return (
          <Profile
            first={!hasProfile}
            resume={store.profile()?.resume ?? ""}
            fileName={store.profile()?.fileName}
            readPdf={deps.readPdf}
            onSave={(text, fileName) => {
              const ok = store.saveProfile(text, fileName);
              if (ok) setScreen({ kind: "library" });
              return ok;
            }}
          />
        );
      case "library":
        return (
          <Library
            folders={store.folders()}
            folderId={folderId}
            questions={store.questions(folderId)}
            status={(q) => {
              const takes = store.takes(q.id);
              if (takes.length === 0) return t("drill.library.notPractised");
              const count = fmt(
                t(takes.length === 1 ? "drill.library.countOne" : "drill.library.countMany"),
                { n: takes.length },
              );
              return fmt(t("drill.library.status"), {
                best: total(best(takes)!),
                count,
                fix: takes.at(-1)!.feedback.mainFix,
              });
            }}
            trend={(q) => store.takes(q.id).map(total)}
            bestTake={(q) => best(store.takes(q.id))?.n}
            ready={ready(store.questions(folderId).map((q) => store.takes(q.id)))}
            today={store.takesToday()}
            onView={(q) => {
              const take = best(store.takes(q.id));
              if (take) setScreen({ kind: "feedback", q, take });
            }}
            onOpen={setFolderId}
            onAddFolder={(f) => {
              const folder = store.addFolder(f);
              if (folder) setFolderId(folder.id);
              return folder !== null;
            }}
            onDeleteFolder={(id) => {
              store.deleteFolder(id);
              setFolderId(GENERAL.id);
              refresh();
            }}
            onAddQuestion={(text, sample) => {
              const ok = store.addQuestion(folderId, text, sample) !== null;
              refresh();
              return ok;
            }}
            onPractise={(q) => setScreen({ kind: "answer", q })}
          />
        );
      case "answer": {
        const list = store.questions(screen.q.folderId);
        const q = list.find((x) => x.id === screen.q.id) ?? screen.q;
        const prev = last(q);
        const at = list.findIndex((x) => x.id === q.id);
        const go = (k: number) =>
          list[k] ? () => setScreen({ kind: "answer", q: list[k] }) : undefined;
        const folder = store.folders().find((f) => f.id === q.folderId) ?? GENERAL;
        return (
          <Answer
            key={q.id}
            question={q.text}
            folder={label(folder)}
            onPrev={go(at - 1)}
            onNext={go(at + 1)}
            n={(prev?.n ?? 0) + 1}
            pinned={prev?.feedback.mainFix}
            recorder={deps.recorder}
            onRecordingChange={setRecording}
            stories={stories}
            storyId={q.storyId}
            storyTitle={q.storyTitle}
            onStoryChange={(storyId, storyTitle) => {
              store.setStory(q.id, storyId, storyTitle);
              refresh();
            }}
            onDone={(audio) => setScreen({ kind: "check", q, audio })}
            onBack={() => {
              setFolderId(q.folderId);
              setScreen({ kind: "library" });
            }}
          />
        );
      }
      case "check":
        return (
          <CheckTranscript
            audio={screen.audio}
            transcribe={deps.transcribe}
            onSubmit={(text, audio) => review(screen.q, text, audio)}
            onAgain={() => setScreen({ kind: "answer", q: screen.q })}
          />
        );
      case "feedback": {
        const { q, take } = screen;
        const previous = store.takes(q.id).find((x) => x.n === take.n - 1);
        const again = !previous || offerThird(previous.feedback.mainFix, take.feedback.mainFix);
        return (
          <FeedbackView
            take={take}
            previous={previous}
            best={best(store.takes(q.id))}
            actions={
              <div className="flex flex-wrap items-center gap-2 pt-2">
                {again && (
                  <button
                    className="px-4 py-2 rounded-xl text-sm font-medium text-white shadow-sm cursor-pointer"
                    style={{ backgroundColor: "var(--teal)" }}
                    onClick={() => setScreen({ kind: "answer", q })}
                  >
                    {t("drill.feedback.tryAgain")}
                  </button>
                )}
                <button
                  className={
                    again
                      ? "px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                      : "px-4 py-2 rounded-xl text-sm font-medium text-white shadow-sm cursor-pointer"
                  }
                  style={again ? undefined : { backgroundColor: "var(--teal)" }}
                  onClick={() => {
                    setFolderId(q.folderId);
                    setScreen({ kind: "library" });
                  }}
                >
                  {t("drill.feedback.nextInFolder")}
                </button>
              </div>
            }
          />
        );
      }
    }
  }

  return (
    <div className="space-y-6">
      {(deps.demo || hasProfile) && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {deps.demo && <span className="text-xs text-slate-500 mr-auto">{t("drill.nav.demo")}</span>}
          {hasProfile && (
            <nav className="flex items-center gap-2">
              <button
                className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                disabled={recording}
                onClick={() => setScreen({ kind: "library" })}
              >
                {t("drill.nav.library")}
              </button>
              <button
                className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                disabled={recording}
                onClick={() => setScreen({ kind: "profile" })}
              >
                {t("drill.nav.profile")}
              </button>
            </nav>
          )}
        </div>
      )}
      {body()}
    </div>
  );
}
