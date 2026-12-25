import { useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { fmt } from "./DrillApp";

type Props = {
  first: boolean;
  resume: string;
  fileName?: string;
  readPdf: (file: File) => Promise<string>;
  onSave: (text: string, fileName?: string) => boolean;
};

const RESUME_MAX = 20000;

// One-time resume upload, editable later from the drill navigation bar.
export function Profile(p: Props) {
  const { t } = useLanguage();
  const [text, setText] = useState(p.resume);
  const [file, setFile] = useState(p.fileName);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);

  // Reads the chosen PDF into the text box for checking.
  async function upload(f: File | undefined) {
    if (!f) return;
    setError("");
    setNotice("");
    setReading(true);
    try {
      const out = (await p.readPdf(f)).trim();
      if (!out) {
        setError(t("drill.profile.pdfEmpty"));
      } else {
        if (out.length > RESUME_MAX) {
          setText(out.slice(0, RESUME_MAX));
          setNotice(t("drill.profile.pdfTruncated"));
        } else {
          setText(out);
        }
        setFile(f.name);
      }
    } catch {
      setError(t("drill.profile.pdfError"));
    } finally {
      setReading(false);
    }
  }

  return (
    <section className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-200">
        <span
          className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold text-white shrink-0"
          style={{ backgroundColor: "var(--teal)" }}
        >
          P
        </span>
        <h2 className="text-base font-semibold text-slate-800">{t("drill.profile.title")}</h2>
      </div>
      <div className="p-5 space-y-4">
        <p className="text-sm text-slate-600">
          {p.first ? t("drill.profile.firstDesc") : t("drill.profile.editDesc")}
        </p>
        <div className="space-y-1.5">
          <label htmlFor="pdf" className="block text-sm font-medium text-slate-700">
            {t("drill.profile.pdfLabel")}
          </label>
          <input
            id="pdf"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => upload(e.target.files?.[0])}
            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
          />
        </div>
        {reading && <p className="text-sm text-slate-500">{t("drill.profile.reading")}</p>}
        {p.fileName && (
          <p className="text-sm text-slate-500">
            {fmt(t("drill.profile.savedFrom"), { file: p.fileName })}
          </p>
        )}
        {notice && <p className="text-sm text-slate-600">{notice}</p>}
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        <div className="space-y-1.5">
          <label htmlFor="resume" className="block text-sm font-medium text-slate-700">
            {t("drill.profile.resumeLabel")}
          </label>
          <textarea
            id="resume"
            rows={12}
            maxLength={RESUME_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--teal)]/30"
          />
          <p className="text-xs text-slate-500">{t("drill.profile.resumeHint")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="px-5 py-2.5 rounded-xl text-sm font-medium text-white shadow-sm cursor-pointer"
            style={{ backgroundColor: "var(--teal)" }}
            onClick={() => setError(p.onSave(text, file) ? "" : t("drill.profile.emptyError"))}
          >
            {t("drill.profile.save")}
          </button>
        </div>
      </div>
    </section>
  );
}
