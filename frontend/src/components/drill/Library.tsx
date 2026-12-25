import { useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { READY } from "@/lib/drill/framework";
import { label } from "@/lib/drill/store";
import { GENERAL, type Folder, type Question } from "@/lib/drill/types";
import { fmt } from "./DrillApp";

type Props = {
  folders: Folder[];
  folderId: string;
  questions: Question[];
  status: (q: Question) => string;
  trend: (q: Question) => number[];
  bestTake: (q: Question) => number | undefined;
  ready: number;
  today: number;
  onView: (q: Question) => void;
  onOpen: (id: string) => void;
  onAddFolder: (f: Omit<Folder, "id">) => boolean;
  onDeleteFolder: (id: string) => void;
  onAddQuestion: (text: string, sample: string) => boolean;
  onPractise: (q: Question) => void;
};

// Folders per job application and the questions inside the open one.
export function Library(p: Props) {
  const { t } = useLanguage();
  const open = p.folders.find((f) => f.id === p.folderId) ?? GENERAL;
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [jd, setJd] = useState("");
  const [question, setQuestion] = useState("");
  const [sample, setSample] = useState("");
  const [confirm, setConfirm] = useState(false);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          className="text-3xl font-bold font-serif"
          style={{ color: "var(--foreground)" }}
        >
          {t("drill.library.title")}
        </h2>
        <span className="text-sm font-medium text-slate-600">
          {fmt(t(p.today === 1 ? "drill.library.takeOne" : "drill.library.takeMany"), {
            n: p.today,
          })}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] gap-5 items-start">
        <aside className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-800">
            {t("drill.library.folders")}
          </div>
          <div className="p-4 space-y-4">
            <div className="grid gap-2">
              {p.folders.map((f) => {
                const active = f.id === open.id;
                return (
                  <button
                    key={f.id}
                    className={
                      active
                        ? "w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium text-white cursor-pointer"
                        : "w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    }
                    style={active ? { backgroundColor: "var(--teal)" } : undefined}
                    onClick={() => {
                      setConfirm(false);
                      p.onOpen(f.id);
                    }}
                  >
                    {label(f)}
                  </button>
                );
              })}
            </div>

            <form
              className="space-y-2.5 pt-4 border-t border-slate-200"
              onSubmit={(e) => {
                e.preventDefault();
                if (p.onAddFolder({ company, role, jobDescription: jd })) {
                  setCompany("");
                  setRole("");
                  setJd("");
                }
              }}
            >
              <b className="block text-sm font-semibold text-slate-800">
                {t("drill.library.newFolder")}
              </b>
              <div className="space-y-1">
                <label htmlFor="company" className="block text-xs font-medium text-slate-600">
                  {t("drill.library.company")}
                </label>
                <input
                  id="company"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="role" className="block text-xs font-medium text-slate-600">
                  {t("drill.library.role")}
                </label>
                <input
                  id="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="jd" className="block text-xs font-medium text-slate-600">
                  {t("drill.library.jd")}
                </label>
                <textarea
                  id="jd"
                  rows={3}
                  maxLength={10000}
                  value={jd}
                  onChange={(e) => setJd(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t("drill.library.createFolder")}
              </button>
            </form>
          </div>
        </aside>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-slate-200">
            <span className="flex-1 text-sm font-semibold text-slate-800">{label(open)}</span>
            {p.questions.length > 0 && (
              <span className="text-xs text-slate-500">
                {fmt(t("drill.library.readyCount"), {
                  ready: p.ready,
                  total: p.questions.length,
                  mark: READY,
                })}
              </span>
            )}
            {open.id !== GENERAL.id && !confirm && (
              <button
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                onClick={() => setConfirm(true)}
              >
                {t("drill.library.deleteFolder")}
              </button>
            )}
          </div>

          <div className="p-5 space-y-5">
            {confirm && (
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
                <p className="text-sm text-slate-800">
                  {fmt(t("drill.library.deleteConfirm"), { folder: label(open) })}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-red-600 text-red-600 hover:bg-red-50 cursor-pointer"
                    onClick={() => {
                      setConfirm(false);
                      p.onDeleteFolder(open.id);
                    }}
                  >
                    {t("drill.library.yesDelete")}
                  </button>
                  <button
                    className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    onClick={() => setConfirm(false)}
                  >
                    {t("drill.library.cancel")}
                  </button>
                </div>
              </div>
            )}

            {open.jobDescription && (
              <p className="text-xs text-slate-500">{t("drill.library.jdSaved")}</p>
            )}

            {p.questions.length === 0 ? (
              <p className="text-sm text-slate-500">{t("drill.library.empty")}</p>
            ) : (
              <ul className="space-y-3 list-none p-0 m-0">
                {p.questions.map((q) => (
                  <li
                    key={q.id}
                    className="border border-slate-200 rounded-xl p-4 space-y-2 bg-white"
                  >
                    <span className="block font-semibold text-slate-800">{q.text}</span>
                    <span className="block text-xs text-slate-500">{p.status(q)}</span>
                    {p.trend(q).length > 0 && (
                      <span className="block text-xs text-slate-500">
                        {t("drill.library.scoresByTake")}
                        {p
                          .trend(q)
                          .map((n) => `${n}%`)
                          .join(" → ")}
                      </span>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        className="px-4 py-2 rounded-xl text-sm font-medium text-white shadow-sm cursor-pointer"
                        style={{ backgroundColor: "var(--teal)" }}
                        aria-label={fmt(t("drill.library.practiseAria"), { q: q.text })}
                        onClick={() => p.onPractise(q)}
                      >
                        {t("drill.library.practise")}
                      </button>
                      {p.bestTake(q) && (
                        <button
                          className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                          aria-label={fmt(t("drill.library.viewBestAria"), { q: q.text })}
                          onClick={() => p.onView(q)}
                        >
                          {fmt(t("drill.library.viewBest"), { n: p.bestTake(q)! })}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form
              className="space-y-3 pt-4 border-t border-slate-200"
              onSubmit={(e) => {
                e.preventDefault();
                if (p.onAddQuestion(question, sample)) {
                  setQuestion("");
                  setSample("");
                }
              }}
            >
              <b className="block text-sm font-semibold text-slate-800">
                {t("drill.library.addQuestion")}
              </b>
              <div className="space-y-1">
                <label htmlFor="question" className="block text-xs font-medium text-slate-600">
                  {t("drill.library.question")}
                </label>
                <textarea
                  id="question"
                  rows={2}
                  maxLength={2000}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sample" className="block text-xs font-medium text-slate-600">
                  {t("drill.library.sample")}
                </label>
                <textarea
                  id="sample"
                  rows={4}
                  maxLength={5000}
                  value={sample}
                  onChange={(e) => setSample(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
                />
                <span className="block text-xs text-slate-500">
                  {t("drill.library.sampleHint")}
                </span>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t("drill.library.addQuestion")}
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
